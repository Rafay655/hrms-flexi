import React from 'react';
import {it,expect,vi,afterEach,beforeEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page,{DelegationDialog} from './page';
import {leaveDelegationService as service} from '@/services/leave-delegation.service';
import type {ManualLeaveDelegation} from '@/types/leave-delegation';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{company:{id:'company'},user:{id:'user'}}})}));
vi.mock('@/services/leave-delegation.service',()=>({leaveDelegationService:{list:vi.fn(),detail:vi.fn(),eligible:vi.fn(),create:vi.fn(),update:vi.fn(),revoke:vi.fn()}}));
vi.mock('@/components/ui/searchable-select',()=>({default:(props:{'aria-label'?:string;value:string;options:{value:string;label:string}[];onChange:(v:string)=>void})=><select aria-label={props['aria-label']} value={props.value} onChange={event=>props.onChange(event.target.value)}><option value="">Select</option>{props.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}));
const employee={uuid:'employee',name:'Sara Ahmed',employee_code:'EMP-2'};
const row={uuid:'record',delegate:employee,delegator:{uuid:'manager',name:'Ali',employee_code:'EMP-1'},from_date:'2027-01-01',to_date:'2027-01-03',status:'scheduled',status_label:'Scheduled',module:'leave',origin:'manual',reason:'Original reason',revision:7,timezone:'Asia/Karachi',created_at:'2027-01-01T10:00:00+05:00',updated_at:'2027-01-01T10:00:00+05:00',revoked_at:null,revocation_reason:null,capabilities:{can_view:true,can_edit:true,can_revoke:true}} satisfies ManualLeaveDelegation;
beforeEach(()=>{vi.stubGlobal('ResizeObserver',class{observe(){} unobserve(){} disconnect(){}});});
let client:QueryClient;
function mount(element:React.ReactNode){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);}
afterEach(()=>{cleanup();client.clear();vi.clearAllMocks();vi.unstubAllGlobals();});
it('shows live records and gates creation using backend capabilities',async()=>{
 vi.mocked(service.list).mockResolvedValue({success:true,message:'OK',data:[row],meta:{current_page:1,last_page:1,per_page:20,total:1,from:1,to:1},filters:{statuses:[]},capabilities:{can_create:false}});mount(<Page/>);expect(await screen.findByText('Sara Ahmed')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Add delegation'})).not.toBeInTheDocument();expect(screen.queryByText('Design preview')).not.toBeInTheDocument();
});
it('fetches a fresh revision before editing and submits only changed assignment fields',async()=>{
 vi.mocked(service.detail).mockResolvedValue(row);vi.mocked(service.eligible).mockResolvedValue({success:true,message:'OK',data:[employee],meta:{current_page:1,last_page:1,per_page:20,total:1,from:1,to:1}});vi.mocked(service.update).mockResolvedValue({...row,revision:8});const close=vi.fn();
 mount(<DelegationDialog mode="edit" uuid="record" scope={['company','user']} onClose={close}/>);await screen.findByLabelText('To date *');fireEvent.change(screen.getByLabelText('To date *'),{target:{value:'2027-01-04'}});fireEvent.change(screen.getByLabelText('Audit reason *'),{target:{value:'Coverage dates verified'}});fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await waitFor(()=>expect(service.update).toHaveBeenCalledWith('record',{expected_revision:7,to_date:'2027-01-04',reason:'Coverage dates verified'}));expect(service.detail).toHaveBeenCalledWith('record',expect.any(AbortSignal));
});
it('reloads a conflict and requires a fresh review and confirmation without retrying the write',async()=>{
 vi.mocked(service.detail).mockResolvedValue(row);vi.mocked(service.revoke).mockRejectedValue({response:{status:409,data:{error:{message:'Revision changed'}}}});mount(<DelegationDialog mode="revoke" uuid="record" scope={['company','user']} onClose={()=>{}}/>);await screen.findByLabelText('Revocation reason *');fireEvent.change(screen.getByLabelText('Revocation reason *'),{target:{value:'Manager returned early'}});fireEvent.click(screen.getByRole('checkbox',{name:'Confirm current delegation'}));fireEvent.click(screen.getByRole('button',{name:'Revoke delegation'}));await screen.findByRole('button',{name:'Review updated record'});expect(service.revoke).toHaveBeenCalledTimes(1);expect(service.detail).toHaveBeenCalledTimes(2);fireEvent.click(screen.getByRole('button',{name:'Review updated record'}));expect(await screen.findByRole('checkbox',{name:'Confirm current delegation'})).not.toBeChecked();expect(screen.getByLabelText('Revocation reason *')).toHaveValue('');
});
