import { test, expect } from '@playwright/test';

test('all analytics pages load from the real backend without browser errors',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  for(const [path,heading] of [['/overview','Business overview'],['/sales','Sales analytics'],['/customers','Customers & products'],['/operations','Operations & delivery'],['/data','Data management'],['/sql','SQL insights'],['/documentation','Documentation']]){
    await page.goto(path);await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible({timeout:90000});
    await expect(page.locator('.state-panel[role="alert"]')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('date and status filters update API results and CSV export works',async({page})=>{
  await page.goto('/sales');await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await page.locator('.date-filter > button').click();await page.getByRole('button',{name:'2017',exact:true}).click();
  await expect(page).toHaveURL(/from=2017-01-01/);await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await page.getByLabel('Order status',{exact:true}).selectOption('canceled');
  await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await expect(page.locator('.kpi-card').first()).toContainText('R$0');
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Export report'}).click();
  expect((await download).suggestedFilename()).toBe('ecommerce-orders.csv');
  await page.getByRole('link',{name:'Customers & products',exact:true}).click();await expect(page).toHaveURL(/status=canceled/);
});

test('clear all resets date and categorical filters together',async({page})=>{
  await page.goto('/sales');await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await page.locator('.date-filter > button').click();await page.getByRole('button',{name:'2017',exact:true}).click();
  await page.getByLabel('Order status',{exact:true}).selectOption('canceled');
  await expect(page).toHaveURL(/from=2017-01-01/);
  await page.getByRole('button',{name:'Clear all filters'}).click();
  await expect(page).not.toHaveURL(/from=|to=|status=|category=|payment=|state=/);
});

test('category, state, status, and payment filters combine in the shared URL',async({page})=>{
  await page.goto('/sales');
  await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  const selected:Record<string,string>={};
  for(const label of ['Product category','Customer state','Order status','Payment method']){
    const select=page.getByLabel(label,{exact:true});
    await expect(select.locator('option').nth(1)).toBeAttached({timeout:30000});
    const value=await select.locator('option').nth(1).getAttribute('value');
    expect(value).toBeTruthy();
    selected[label]=value!;
    await select.selectOption(value!);
  }
  const url=new URL(page.url());
  expect(url.searchParams.get('category')).toBe(selected['Product category']);
  expect(url.searchParams.get('state')).toBe(selected['Customer state']);
  expect(url.searchParams.get('status')).toBe(selected['Order status']);
  expect(url.searchParams.get('payment')).toBe(selected['Payment method']);
  await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible();
  await expect(page.locator('.state-panel[role="alert"]')).toHaveCount(0);
});

test('rejects a reversed date range and shows an empty result state',async({page})=>{
  await page.goto('/sales');
  await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await page.locator('.date-filter > button').click();
  await page.getByLabel('Start date').fill('2018-10-01');
  await page.getByLabel('End date').fill('2016-10-01');
  await page.getByRole('button',{name:'Apply date range'}).click();
  await expect(page.getByRole('alert')).toContainText('on or before');
  expect(new URL(page.url()).searchParams.has('from')).toBe(false);
  await page.goto('/sales?category=phase33-no-matching-category');
  await expect(page.getByText('No data to display')).toBeVisible({timeout:90000});
});

test('product ranking switches to server-side unit volume',async({page})=>{
  await page.goto('/customers');await expect(page.getByRole('heading',{name:'Customers & products',exact:true})).toBeVisible({timeout:90000});
  const sortedResponse=page.waitForResponse(response=>response.url().includes('/products/performance')&&response.url().includes('productSort=quantity')&&response.ok(),{timeout:90000});
  await page.getByLabel('Rank products by').selectOption('quantity');
  await sortedResponse;
  await expect(page.getByText(/Top products by units sold/)).toBeVisible();
});

test('payment chart has an accessible label and shows a hover tooltip',async({page})=>{
  await page.goto('/sales');
  await expect(page.getByRole('heading',{name:'Sales analytics',exact:true})).toBeVisible({timeout:90000});
  await page.locator('canvas').first().waitFor();
  const chart=page.locator('.donut-wrap').getByRole('img',{name:/Pie chart/});
  await expect(chart).toBeVisible();
  const bounds=await chart.boundingBox();
  expect(bounds).not.toBeNull();
  const tooltip=chart.locator('.chart-tooltip');
  for(let step=0;step<8;step++){
    const angle=step*Math.PI/4;
    await page.mouse.move(bounds!.x+bounds!.width/2+Math.cos(angle)*72,bounds!.y+bounds!.height/2+Math.sin(angle)*72);
    await page.waitForTimeout(120);
    if(await tooltip.isVisible())break;
  }
  await expect(tooltip).toBeVisible({timeout:5000});
  await expect(tooltip).toContainText('BRL');
});

test('mobile navigation works without horizontal overflow',async({page})=>{
  await page.setViewportSize({width:390,height:844});await page.goto('/overview');
  await expect(page.getByRole('heading',{name:'Business overview',exact:true})).toBeVisible({timeout:90000});
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  await page.getByRole('link',{name:'Operations & delivery',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Operations & delivery',exact:true})).toBeVisible({timeout:90000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  await page.setViewportSize({width:768,height:1024});
  await page.goto('/customers');
  await expect(page.getByRole('heading',{name:'Customers & products',exact:true})).toBeVisible({timeout:90000});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('capture the executive and analytics dashboard screenshots',async({page})=>{
  for(const [path,heading] of [['overview','Business overview'],['sales','Sales analytics'],['customers','Customers & products'],['operations','Operations & delivery']]){
    await page.goto('/'+path);await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible({timeout:90000});
    await page.locator('canvas').first().waitFor();await page.screenshot({path:'../docs/screenshots/'+path+'.png',fullPage:true});
  }
});
