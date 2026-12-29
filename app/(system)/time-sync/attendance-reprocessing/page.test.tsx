import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {attendanceReprocessService} from '@/services/attendance-reprocess.service';
import {employeeService} from '@/services/employee.service';
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(state:unknown)=>unknown)=>fn({auth:{company:{id:'company',timezone:'Asia/Karachi'},user:{id:'user'}}})}));
vi.mock('@/services/employee.service',()=>({employeeService:{getAllForBatches:vi.fn()}}));
vi.mock('@/services/attendance-reprocess.service',()=>({attendanceReprocessService:{run:vi.fn()}}));
vi.mock('@/components/ui/searchable-select',()=>({default:(props:{id:string;multiple:boolean;value:string[];options:{value:string;label:string}[];onChange:(value:string[])=>void})=><select id={props.id} multiple value={props.value} onChange={event=>props.onChange([...event.target.selectedOptions].map(option=>option.value))}>{props.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}</select>}));
let client:QueryClient;const employee='877f0a7c-001a-4000-a000-000000000001';
beforeEach(()=>{vi.clearAllMocks();vi.mocked(employeeService.getAllForBatches).mockResolvedValue([{id:1,uuid:employee,name:'Ali Khan',employee_code:'E01'}]);vi.mocked(attendanceReprocessService.run).mockResolvedValue({success:true,message:'Done',data:{status:'completed',from_date:'2026-12-01',to_date:'2026-12-02',employees:1,processed:2,locked:0,skipped:0,by_status:{present:2}}});});
afterEach(()=>{cleanup();client.clear();});
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
it('requires explicit confirmation before processing all employees without fetching the employee directory',async()=>{
 mount();expect(employeeService.getAllForBatches).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Review & reprocess'}));expect(screen.getByRole('dialog')).toHaveTextContent('All employees in this company');expect(attendanceReprocessService.run).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Start reprocessing'}));await waitFor(()=>expect(attendanceReprocessService.run).toHaveBeenCalledOnce());expect(vi.mocked(attendanceReprocessService.run).mock.calls[0][0].employee_id).toEqual([]);expect(await screen.findByText('Reprocessing results')).toBeInTheDocument();
});
it('does not turn an empty selected-employee scope into an all-company request',async()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'Selected employees'}));await screen.findByRole('option',{name:'Ali Khan · E01'});fireEvent.click(screen.getByRole('button',{name:'Review & reprocess'}));expect(screen.getByRole('alert')).toHaveTextContent('Select at least one employee');expect(attendanceReprocessService.run).not.toHaveBeenCalled();
 fireEvent.change(screen.getByLabelText('Select employees *'),{target:{value:employee}});fireEvent.click(screen.getByRole('button',{name:'Review & reprocess'}));expect(screen.getByRole('dialog')).toHaveTextContent('1 selected employee');fireEvent.click(screen.getByRole('button',{name:'Start reprocessing'}));await waitFor(()=>expect(attendanceReprocessService.run).toHaveBeenCalledWith(expect.objectContaining({employee_id:[employee]}),expect.anything()));
});
it('rejects reversed dates before sending any request',()=>{
 mount();fireEvent.change(screen.getByLabelText('From date *'),{target:{value:'2026-12-20'}});fireEvent.change(screen.getByLabelText('To date *'),{target:{value:'2026-12-01'}});fireEvent.click(screen.getByRole('button',{name:'Review & reprocess'}));expect(screen.getByRole('alert')).toHaveTextContent('From date must be on or before');expect(attendanceReprocessService.run).not.toHaveBeenCalled();
});
