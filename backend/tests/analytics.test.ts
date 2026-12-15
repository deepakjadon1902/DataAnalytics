import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { getDatabase, closeDatabase } from '../src/database/client.js';

const app=createApp({frontendUrl:'http://localhost:8081',logging:false});
let directory:string;
beforeAll(async()=>{
  directory=await mkdtemp(join(tmpdir(),'ecommerce-test-')); process.env.LOCAL_DATABASE_PATH=directory;
  process.env.DATABASE_URL='';
  const db=await getDatabase();
  await db.query(`INSERT INTO customers(customer_id,customer_unique_id,customer_state) VALUES('c1','u1','SP'),('c2','u1','SP'),('c3','u2','RJ'),('c4','u3','RJ')`);
  await db.query(`INSERT INTO product_categories VALUES('a','alpha'),('b','beta')`);
  await db.query(`INSERT INTO products(product_id,product_category_name) VALUES('p1','a'),('p2','b')`);
  await db.query(`INSERT INTO sellers(seller_id,seller_state) VALUES('s1','SP')`);
  await db.query(`INSERT INTO orders(order_id,customer_id,order_status,order_purchase_timestamp,order_delivered_carrier_date,order_delivered_customer_date,order_estimated_delivery_date) VALUES
    ('o1','c1','delivered','2018-01-01','2018-01-02','2018-01-04','2018-01-05'),
    ('o2','c2','delivered','2018-02-01','2018-01-31','2018-02-10','2018-02-09'),
    ('o3','c3','canceled','2018-02-12',NULL,NULL,'2018-03-01'),
    ('o4','c4','delivered','2018-02-15','2018-03-01',NULL,'2018-03-15')`);
  await db.query(`INSERT INTO order_items(order_id,order_item_id,product_id,seller_id,price,freight_value) VALUES('o1',1,'p1','s1',100,10),('o1',2,'p2','s1',50,5),('o2',1,'p1','s1',200,20),('o4',1,'p2','s1',80,5)`);
  await db.query(`INSERT INTO payments VALUES('o1',1,'credit_card',1,100),('o1',2,'voucher',1,65),('o2',1,'credit_card',1,220),('o4',1,'boleto',1,85)`);
  await db.query(`INSERT INTO reviews(review_id,order_id,review_score,review_creation_date) VALUES('r1','o1',2,'2018-01-06'),('r2','o1',5,'2018-01-08'),('r3','o2',1,'2018-02-11')`);
  await db.query('REFRESH MATERIALIZED VIEW analytics_orders');
},60000);
afterAll(async()=>{await closeDatabase(); if(directory && resolve(directory).startsWith(resolve(tmpdir())+'\\ecommerce-test-'))await rm(directory,{recursive:true,force:true});});

describe('Database-derived analytics',()=>{
  it('avoids multiplying revenue by items or split payments',async()=>{
    const {body}=await request(app).get('/api/overview/kpis').expect(200);
    expect(body.data.current).toMatchObject({revenue:430,orders:4,delivered:3,cancelled:1,cancellation_rate:25,eligible_deliveries:2,on_time_deliveries:1,delayed_deliveries:1,on_time_rate:50});
    expect(body.data.current.aov).toBeCloseTo(430/3);expect(body.data.current.delivery_days).toBe(6);
    expect(body.data.current.review_score).toBe(3);
  });
  it('uses inclusive end dates and filters by purchase date',async()=>{
    const {body}=await request(app).get('/api/overview/kpis?from=2018-02-01&to=2018-02-15').expect(200);
    expect(body.data.current).toMatchObject({orders:3,revenue:280});
  });
  it('validates actual calendar dates and date ordering',async()=>{
    await request(app).get('/api/overview/kpis?from=2018-02-30').expect(400);
    await request(app).get('/api/overview/kpis?from=2018-03-01&to=2018-01-01').expect(400);
  });
  it('applies category and payment order-cohort filters',async()=>{
    const category=await request(app).get('/api/overview/kpis?category=beta').expect(200);
    expect(category.body.data.current).toMatchObject({orders:2,revenue:230});
    const payment=await request(app).get('/api/overview/kpis?payment=voucher').expect(200);
    expect(payment.body.data.current).toMatchObject({orders:1,revenue:150});
    const state=await request(app).get('/api/overview/kpis?state=RJ').expect(200);
    expect(state.body.data.current).toMatchObject({orders:2,revenue:80});
    const combined=await request(app).get('/api/overview/kpis?from=2018-01-01&to=2018-02-15&category=beta&payment=voucher&state=SP&status=delivered').expect(200);
    expect(combined.body.data.current).toMatchObject({orders:1,revenue:150,delivered:1,cancelled:0});
    const injection=await request(app).get('/api/overview/kpis').query({category:"beta' OR 1=1 --"}).expect(200);
    expect(injection.body.data.current.orders).toBe(0);
  });
  it('uses unique cross-order customer identities',async()=>{
    const {body}=await request(app).get('/api/customers/metrics').expect(200);
    expect(body.data.metrics).toMatchObject({customers:2,repeat_customers:1,repeat_rate:50,orders_per_customer:1.5});
  });
  it('exposes dashboard-ready customer and operations contracts',async()=>{
    const customers=await request(app).get('/api/customers/top').expect(200);
    expect(customers.body.data[0]).toHaveProperty('customer_unique_id');
    const regions=await request(app).get('/api/operations/regions').expect(200);
    expect(regions.body.data[0]).toHaveProperty('on_time_rate');
    const sellers=await request(app).get('/api/operations/sellers').expect(200);
    expect(Array.isArray(sellers.body.data)).toBe(true);
  });
  it('reports missing delivery dates and retained carrier timestamp anomalies',async()=>{
    const {body}=await request(app).get('/api/dashboard/operations').expect(200);
    expect(body.data.quality).toEqual({missing_delivery_timestamps:1,carrier_before_purchase:1});
    expect(body.data.kpis.current).toMatchObject({eligible_deliveries:2,on_time_deliveries:1,delayed_deliveries:1});
    const status=await request(app).get('/api/data/status').expect(200);
    expect(status.body.data.timestampQuality).toEqual({missing_delivery_timestamps:1,carrier_before_purchase:1});
    const db=await getDatabase();
    await db.query('INSERT INTO import_runs(source,report) VALUES($1,$2::jsonb)', ['test', JSON.stringify({sourceDirectory:'C:\\private\\dataset',tables:[]})]);
    const latest=await request(app).get('/api/data/status').expect(200);
    expect(latest.body.data.lastImport.report).not.toHaveProperty('sourceDirectory');
  });
  it('paginates products deterministically and validates the limit',async()=>{
    const {body}=await request(app).get('/api/products/performance?limit=1&page=2').expect(200);
    expect(body.data.rows).toHaveLength(1);expect(body.data.total).toBe(2);
    await request(app).get('/api/products/performance?limit=1000').expect(400);
  });
  it('ranks products by revenue or quantity from server-side aggregations',async()=>{
    const db=await getDatabase();
    await db.query(`INSERT INTO products(product_id,product_category_name) VALUES('p3','a')`);
    await db.query(`INSERT INTO orders(order_id,customer_id,order_status,order_purchase_timestamp,order_delivered_customer_date,order_estimated_delivery_date)
      VALUES('o5','c4','delivered','2018-03-01','2018-03-03','2018-03-05')`);
    await db.query(`INSERT INTO order_items(order_id,order_item_id,product_id,seller_id,price,freight_value) VALUES('o5',1,'p3','s1',500,10)`);
    await db.query('REFRESH MATERIALIZED VIEW analytics_orders');
    const revenue=await request(app).get('/api/products/performance?limit=100&productSort=revenue').expect(200);
    const quantity=await request(app).get('/api/products/performance?limit=100&productSort=quantity').expect(200);
    expect(revenue.body.data.rows[0].product).toBe('p3');
    expect(quantity.body.data.rows[0].product).toBe('p1');
    await request(app).get('/api/products/performance?productSort=profit').expect(400);
  });
  it('exports filtered CSV rows with the correct content type',async()=>{
    const response=await request(app).get('/api/export/orders?region=RJ').expect(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.text).toContain('o3');expect(response.text).toContain('o4');expect(response.text).not.toContain('"o1"');
  });
  it('only executes catalog queries and rejects unknown IDs',async()=>{
    const {body}=await request(app).get('/api/insights/queries').expect(200);
    expect(body.data).toHaveLength(25);
    for(const entry of body.data){await request(app).get('/api/insights/queries/'+entry.id).expect(200);}
    await request(app).get('/api/insights/queries/unknown').expect(404);
  },60000);
  it('calculates delivery analysis percentages from full-precision count ratios',async()=>{
    const db=await getDatabase();
    const additions=Array.from({length:50},(_,offset)=>{
      const index=offset+1;
      const stateCustomer=index===50?'c3':'c1';
      const purchase=`2018-04-${String(Math.ceil(index/2)).padStart(2,'0')} 10:00:00`;
      const delivery=index===49?'2018-05-10 10:00:00':`${purchase.slice(0,10)} 12:00:00`;
      const estimate=index===49?'2018-05-09 10:00:00':`${purchase.slice(0,10)} 18:00:00`;
      return {index,customer:stateCustomer,purchase,delivery,estimate};
    });
    const orderParams=additions.flatMap(({index,customer,purchase,delivery,estimate})=>[
      `pct-${index}`,customer,'delivered',purchase,delivery,estimate,
    ]);
    const orderValues=additions.map((_,index)=>{
      const start=index*6;
      return `($${start+1},$${start+2},$${start+3},$${start+4},$${start+5},$${start+6})`;
    }).join(',');
    await db.query(`INSERT INTO orders(order_id,customer_id,order_status,order_purchase_timestamp,order_delivered_customer_date,order_estimated_delivery_date) VALUES ${orderValues}`,orderParams);
    const reviewed=additions.filter(({index})=>index<=49);
    const reviewParams=reviewed.flatMap(({index,purchase})=>[
      `pct-review-${index}`,`pct-${index}`,index===1?2:5,`${purchase.slice(0,10)} 20:00:00`,
    ]);
    const reviewValues=reviewed.map((_,index)=>{
      const start=index*4;
      return `($${start+1},$${start+2},$${start+3},$${start+4})`;
    }).join(',');
    await db.query(`INSERT INTO reviews(review_id,order_id,review_score,review_creation_date) VALUES ${reviewValues}`,reviewParams);
    await db.query('REFRESH MATERIALIZED VIEW analytics_orders');

    const onTime=(await request(app).get('/api/insights/queries/17-on-time-delivery').expect(200)).body.data.rows[0];
    // The preceding product-ranking test adds one delivered on-time order (o5).
    expect(onTime).toMatchObject({eligible_deliveries:53,on_time_deliveries:51,delayed_deliveries:2,on_time_pct:96.23});
    expect(onTime.on_time_pct).toBe(Number((100*onTime.on_time_deliveries/onTime.eligible_deliveries).toFixed(2)));

    const stateRows=(await request(app).get('/api/insights/queries/18-delayed-delivery-by-state').expect(200)).body.data.rows;
    const sp=stateRows.find((row:{state:string})=>row.state==='SP');
    expect(sp).toMatchObject({eligible_deliveries:51,delayed_deliveries:2,delay_pct:3.92});
    expect(sp.delay_pct).toBe(Number((100*sp.delayed_deliveries/sp.eligible_deliveries).toFixed(2)));

    const reviewRows=(await request(app).get('/api/insights/queries/20-delivery-review-relationship').expect(200)).body.data.rows;
    expect(reviewRows).toHaveLength(2);
    for(const row of reviewRows){
      expect(row.low_score_pct).toBe(Number((100*row.low_score_orders/row.reviewed_orders).toFixed(2)));
    }
    expect(reviewRows.find((row:{delivery_outcome:string})=>row.delivery_outcome==='On time')).toMatchObject({reviewed_orders:49,low_score_orders:1,low_score_pct:2.04});
    expect(reviewRows.find((row:{delivery_outcome:string})=>row.delivery_outcome==='Delayed')).toMatchObject({reviewed_orders:2,low_score_orders:1,low_score_pct:50});
  },60000);
});
