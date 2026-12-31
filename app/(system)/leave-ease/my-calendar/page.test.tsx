import React from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,within} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page,{eventDuration} from './page';
import {leaveRequestService as service} from '@/services/leave-request.service';
import type {LeaveCalendarEvent} from '@/types/leave-request';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{company:{id:'company',timezone:'Asia/Karachi'},user:{id:'user'}}})}));
vi.mock('@/lib/web-punch',()=>({companyDate:()=> '2026-12-14'}));
vi.mock('@/services/leave-request.service',()=>({leaveRequestService:{calendar:vi.fn()}}));
const event:LeaveCalendarEvent={id:'leave:one',uuid:'one',event_type:'leave',title:'Cross-month leave',leave_type:{uuid:'type',name:'Annual leave',code:'AL'},status:'pending',status_label:'Pending',start_date:'2026-11-30',end_date:'2026-12-02',visible_dates:['2026-12-02'],request_unit:'days',quantity:'3.00',is_half_day:false,half_day_session:null,start_time:null,end_time:null,reason:null,note:null,can_view_request:true};
let client:QueryClient;
afterEach(()=>{cleanup();client?.clear();vi.clearAllMocks();});
it('places events only on server visible dates and retains agenda-only events and original dates',async()=>{
 vi.mocked(service.calendar).mockResolvedValue({employee:{uuid:'emp',name:'Employee',employee_code:'E1'},month:'2026-12',from:'2026-12-01',to:'2026-12-31',today:'2026-12-14',timezone:'Asia/Karachi',generated_at:'2026-12-14T10:00:00+05:00',filters:{statuses:[{value:'pending',label:'Pending'}],event_types:[{value:'leave',label:'Leave'}]},events:[event,{...event,id:'leave:two',uuid:'two',title:'Agenda only',visible_dates:[]}]});
 client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);
 const cell=await screen.findByRole('button',{name:'Cross-month leave, 2 Dec 2026, Pending'});
 expect(screen.queryByRole('button',{name:'Cross-month leave, 1 Dec 2026, Pending'})).not.toBeInTheDocument();
 expect(screen.getByText('Agenda only')).toBeInTheDocument();expect(screen.getByText('2 events')).toBeInTheDocument();
 fireEvent.click(cell);const dialog=screen.getByRole('dialog');expect(within(dialog).getByText('30 Nov 2026')).toBeInTheDocument();expect(within(dialog).getByText('3 days')).toBeInTheDocument();
 fireEvent.click(within(dialog).getAllByRole('button',{name:'Close'})[0]);fireEvent.click(screen.getByRole('button',{name:'Next month'}));expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('distinguishes zero, unknown and minute quantities',()=>{
 expect(eventDuration({...event,quantity:'0.00'})).toBe('0 days');expect(eventDuration({...event,quantity:null})).toBe('Duration unknown');expect(eventDuration({...event,quantity:'30.50',request_unit:'minutes'})).toBe('30.5 minutes');
});
