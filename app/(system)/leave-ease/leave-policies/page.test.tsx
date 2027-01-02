import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,within,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
const mocks=vi.hoisted(()=>({create:vi.fn(),update:vi.fn(),remove:vi.fn(),reset:vi.fn()}));
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{company:{id:'company',timezone:'Asia/Karachi'},user:{id:'user',permissions:['leave-policies.manage']},permissions:['leave-policies.manage']}})}));
vi.mock('@/hooks/useLeaveTypes',()=>({useLeaveTypes:()=>({data:{data:{data:[{uuid:'type',name:'Annual leave',code:'AL'}]}},isLoading:false})}));
vi.mock('@/hooks/useGradeBands',()=>({useGradeBands:()=>({data:{data:[]},isLoading:false})}));
vi.mock('@/hooks/useDepartments',()=>({useDepartments:()=>({data:{data:[]},isLoading:false})}));
vi.mock('@/services/leave-type.service',()=>({leaveTypeService:{getById:vi.fn().mockResolvedValue({carry_forward_allowed:true,is_encashable:true})}}));
vi.mock('@/hooks/useLeavePolicies',()=>({useLeavePolicies:()=>({data:{data:{data:[],meta:{current_page:1,last_page:1,total:0}}},isLoading:false,isFetching:false,refetch:vi.fn()}),useCreateLeavePolicy:()=>({mutate:mocks.create,reset:mocks.reset,isPending:false,error:null}),useUpdateLeavePolicy:()=>({mutate:mocks.update,reset:mocks.reset,isPending:false,error:null}),useDeleteLeavePolicy:()=>({mutate:mocks.remove,reset:mocks.reset,isPending:false,error:null})}));
vi.mock('@/components/ui/searchable-select',()=>({default:(props:{id?:string;value:string;options:{value:string;label:string}[];onChange:(value:string)=>void;disabled?:boolean})=><select id={props.id} value={props.value} disabled={props.disabled} onChange={event=>props.onChange(event.target.value)}><option value="">Select</option>{props.options.filter(option=>option.value).map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}));
let client:QueryClient;
beforeEach(()=>{vi.clearAllMocks();vi.stubGlobal('ResizeObserver',class{observe(){} unobserve(){} disconnect(){}});});afterEach(()=>{cleanup();client.clear();vi.unstubAllGlobals();});
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
it('uses the shared listing and displays validation beside the required leave type',()=>{
 mount();expect(screen.getByRole('navigation',{name:'Listing pagination'})).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Create policy'}));const dialog=screen.getByRole('dialog');fireEvent.click(within(dialog).getByRole('button',{name:'Create policy'}));expect(within(dialog).getByText('Select a leave type.')).toBeInTheDocument();expect(mocks.create).not.toHaveBeenCalled();
});
it('keeps numeric policy validation inside the form without submitting invalid limits',()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'Create policy'}));const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Leave Type *'),{target:{value:'type'}});fireEvent.change(within(dialog).getByLabelText('Annual Entitlement *'),{target:{value:'-1'}});fireEvent.click(within(dialog).getByRole('button',{name:'Create policy'}));expect(within(dialog).getByText('Annual entitlement must be between 0 and 999.9.')).toBeInTheDocument();expect(within(dialog).getByLabelText('Annual Entitlement *')).toHaveAttribute('aria-invalid','true');expect(mocks.create).not.toHaveBeenCalled();
});
