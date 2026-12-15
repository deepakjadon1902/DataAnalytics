import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { SalesPage } from '../src/pages/SalesPage';
vi.mock('../src/components/charts/Chart',()=>({Chart:({label}:{label:string})=><div role="img" aria-label={label}/>,palette:['blue','green']}));
const payload={kpis:{current:{revenue:1000,orders:10,delivered:9,aov:111.11,on_time_rate:90,delivery_days:5,customers:8},previous:null},trends:[{month:'2018-01',revenue:1000,orders:10}],categories:[{category:'health_beauty',revenue:1000,quantity:12,orders:9,review_score:4}],payments:[{method:'credit_card',value:1100,orders:9}]};
function mount(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});return render(<QueryClientProvider client={client}><MemoryRouter><SalesPage overview/></MemoryRouter></QueryClientProvider>);}
afterEach(()=>vi.unstubAllGlobals());
describe('Dashboard API integration',()=>{
  it('shows loading feedback while a request is pending',()=>{
    vi.stubGlobal('fetch',vi.fn(()=>new Promise(()=>{})));mount();expect(screen.getByRole('status')).toBeInTheDocument();
  });
  it('renders API values and applies an order-status filter',async()=>{
    const fetcher=vi.fn(async(input:string)=>new Response(JSON.stringify({success:true,data:input.includes('/metadata/')?{categories:['health_beauty'],statuses:['delivered'],payments:['credit_card'],regions:['SP']}:payload}),{status:200}));
    vi.stubGlobal('fetch',fetcher);mount();
    expect(await screen.findByRole('heading',{name:'Business overview'})).toBeInTheDocument();
    expect(screen.getByText('Delivered orders').closest('.kpi-card')).toHaveTextContent('9');
    await waitFor(()=>expect(screen.getByRole('option',{name:'Delivered'})).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText('Order status'),{target:{value:'delivered'}});
    await waitFor(()=>expect(fetcher.mock.calls.some(call=>String(call[0]).includes('status=delivered'))).toBe(true));
  });
  it('calculates overview insights from returned months, categories, payments, and cancellation metrics',async()=>{
    const insightsPayload={
      ...payload,
      kpis:{current:{...payload.kpis.current,cancellation_rate:2.5},previous:null},
      trends:[{month:'2018-01',revenue:100,orders:2},{month:'2018-02',revenue:250,orders:3}],
      payments:[{method:'credit_card',value:600,orders:8},{method:'voucher',value:400,orders:5}],
    };
    vi.stubGlobal('fetch',vi.fn(async(input:string)=>new Response(JSON.stringify({success:true,data:input.includes('/metadata/')?{range:{min:'2016-09-04',max:'2018-10-17'},categories:['health_beauty'],statuses:['delivered'],payments:['credit_card'],regions:['SP']}:insightsPayload}),{status:200})));
    mount();
    expect(await screen.findByRole('heading',{name:'Executive business insights'})).toBeInTheDocument();
    expect(screen.getAllByText(/Feb 18/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Health Beauty/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Credit Card/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Up 150.0%/)).toBeInTheDocument();
    expect(screen.getAllByText(/2.50%/).length).toBeGreaterThan(0);
  });
  it('shows useful errors and retries failed requests',async()=>{
    const fetcher=vi.fn(async()=>new Response(JSON.stringify({success:false,error:{message:'Database temporarily unavailable'}}),{status:503}));
    vi.stubGlobal('fetch',fetcher);mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Database temporarily unavailable');
    fetcher.mockImplementation(async(input:string)=>new Response(JSON.stringify({success:true,data:input.includes('/metadata/')?{categories:[],statuses:[],payments:[],regions:[]}:payload}),{status:200}));
    fireEvent.click(screen.getByRole('button',{name:'Try again'}));
    expect(await screen.findByRole('heading',{name:'Business overview'})).toBeInTheDocument();
  });
  it('provides an honest empty state for an empty order cohort',async()=>{
    vi.stubGlobal('fetch',vi.fn(async(input:string)=>new Response(JSON.stringify({success:true,data:input.includes('/metadata/')?{categories:[],statuses:[],payments:[],regions:[]}:{...payload,kpis:{current:{orders:0,revenue:0},previous:null}}}),{status:200})));mount();
    expect(await screen.findByText('No data to display')).toBeInTheDocument();
  });
});
