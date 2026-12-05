import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {api} from '@/lib/api';
const push=vi.hoisted(()=>vi.fn());
vi.mock('next/navigation',()=>({useRouter:()=>({push})}));
vi.mock('@/lib/api',()=>({api:{get:vi.fn()}}));
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{company:{id:'company'},user:{id:'user'}}})}));
vi.mock('@/components/ui/searchable-select',()=>({default:({value,onChange,options,...props}:{value:string;onChange:(value:string)=>void;options:{value:string;label:string}[];'aria-label'?:string})=><select aria-label={props['aria-label']} value={value} onChange={event=>onChange(event.target.value)}>{options.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}</select>}));
const clients:QueryClient[]=[];
beforeEach(()=>{vi.clearAllMocks();vi.mocked(api.get).mockImplementation(async(_url,config)=>({data:{success:true,data:{meta:{current_page:(config?.params as {page?:number}|undefined)?.page,last_page:2,per_page:20,total:21},data:[{uuid:'request',module_type:'career_event',sub_type:'promotion',status:'pending',current_step:1,total_steps:1,progress_percent:0,employee:{uuid:'employee',name:'Ayesha Khan',employee_code:'EMP-1',designation:'Engineer',department:'IT'},steps:[],approvable:null,created_at:'2026-12-04T10:00:00+05:00'}]}}}));});
afterEach(()=>{cleanup();clients.splice(0).forEach(client=>client.clear());});
function mount(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});clients.push(client);render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);return client;}
it('renders shared listing and requests server pages with scoped cache keys',async()=>{const client=mount();await screen.findByText('Ayesha Khan');expect(screen.getByRole('table')).toHaveAttribute('data-table-layout','custom');fireEvent.click(screen.getByRole('button',{name:'Next page'}));await waitFor(()=>expect(api.get).toHaveBeenLastCalledWith('/people-hub/approvals',expect.objectContaining({params:expect.objectContaining({page:2,per_page:20}),signal:expect.any(AbortSignal)})));expect(client.getQueryCache().getAll().every(query=>query.queryKey.includes('company')&&query.queryKey.includes('user'))).toBe(true);});
it('keeps module filtering server-side and resets page',async()=>{mount();await screen.findByText('Ayesha Khan');fireEvent.click(screen.getByRole('button',{name:'Filter'}));fireEvent.change(screen.getByRole('combobox',{name:'Approval module'}),{target:{value:'exit'}});await waitFor(()=>expect(api.get).toHaveBeenLastCalledWith('/people-hub/approvals',expect.objectContaining({params:expect.objectContaining({page:1,module_type:'exit'})})));});
it('shows request failures without presenting an empty success state',async()=>{vi.mocked(api.get).mockRejectedValue(new Error('Approvals service unavailable'));mount();expect(await screen.findByRole('alert')).toHaveTextContent('Approvals service unavailable');expect(screen.getByText('Approvals could not be loaded. Use Refresh to try again.')).toBeInTheDocument();});
