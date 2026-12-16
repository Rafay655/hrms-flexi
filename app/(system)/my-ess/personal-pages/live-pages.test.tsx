import {beforeEach,it,expect,vi} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {EssPayslipPage} from './payslip';
import {EssDocumentsPage} from './documents';
import {EssAssetsPage} from './assets';
const svc=vi.hoisted(()=>({assets:vi.fn(),payslips:vi.fn(),payslip:vi.fn(),amounts:vi.fn(),documents:vi.fn(),document:vi.fn(),downloadPayslip:vi.fn(),downloadDocument:vi.fn()}));
const selection=vi.hoisted(()=>({company:'company'}));
vi.mock('@/services/ess-personal.service',()=>({essPersonalService:svc,saveAttachment:vi.fn()}));
vi.mock('@/hooks/use-module-visibility',()=>({useModuleScope:()=>({scope:`user:${selection.company}`,company:selection.company,token:'session',user:{id:'user'}})}));
const slip={uuid:'slip',reference:'slip',period:'2026-11',period_label:'November 2026',status:'paid',paid_at:null,payment_method:null,currency:'PKR',can_reveal:true,can_download:false};
const meta={current_page:1,per_page:15,last_page:2,total:16};
beforeEach(()=>{cleanup();vi.clearAllMocks();svc.payslips.mockResolvedValue({employee:{uuid:'employee',name:'Employee'},latest:slip,summary:{currency:'PKR'},filters:{years:[2026]},items:[slip],meta});svc.amounts.mockResolvedValue({uuid:'slip',currency:'PKR',earnings:[],deductions:[],gross_pay:'100.00',total_deductions:null,net_pay:'100.00'});svc.documents.mockResolvedValue({success:true,data:[{uuid:null,requirement_key:'passport',name:'Passport',category:'identity',status:'missing',can_view:false}],meta,filters:{categories:[],statuses:[]},capabilities:{can_request_document:false,can_upload:false}});});
function mount(node:React.ReactNode){render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}>{node}</QueryClientProvider>);}
it('never loads financial amounts until revealed and clears them on hide',async()=>{mount(<EssPayslipPage/>);await screen.findAllByText('November 2026');expect(svc.amounts).not.toHaveBeenCalled();expect(screen.queryByText('Sample data')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Show amounts'}));await waitFor(()=>expect(svc.amounts).toHaveBeenCalledWith('slip',expect.any(AbortSignal)));await screen.findAllByText('PKR 100.00');fireEvent.click(screen.getByRole('button',{name:'Hide amounts'}));expect(screen.queryByText('PKR 100.00')).not.toBeInTheDocument();expect(screen.getByRole('button',{name:'Download payslip'})).toBeDisabled();});
it('sends search and server pagination instead of filtering a sample list',async()=>{mount(<EssPayslipPage/>);await screen.findAllByText('November 2026');fireEvent.change(screen.getByPlaceholderText('Search my payslip…'),{target:{value:'November'}});await waitFor(()=>expect(svc.payslips).toHaveBeenLastCalledWith(expect.objectContaining({search:'November',page:1,per_page:15}),expect.any(AbortSignal)));});
it('shows missing requirements without download or unsupported request actions',async()=>{mount(<EssDocumentsPage/>);expect(await screen.findByText('Passport')).toBeInTheDocument();expect(screen.getByText('Required file missing')).toBeInTheDocument();expect(screen.queryByRole('button',{name:'Request a document'})).not.toBeInTheDocument();expect(svc.downloadDocument).not.toHaveBeenCalled();});
it('shows a real API error without inserting dummy employee documents',async()=>{svc.documents.mockRejectedValue(new Error('Documents unavailable'));mount(<EssDocumentsPage/>);await screen.findAllByText('Documents unavailable');expect(screen.queryByText('Employment contract')).not.toBeInTheDocument();});
it('uses the backend title, missing requirement count and existing signing flow',async()=>{
 selection.company='company';
 svc.documents.mockResolvedValue({
  success:true,
  data:[{uuid:'letter',title:'Published letter',name:'Legacy title',category:'letters',status:'published',can_view:true,requires_signature:true}],
  meta,
  summary:{documents:10,available:3,verified:2,missing_requirements:0},
 });
 mount(<EssDocumentsPage/>);
 expect(await screen.findByText('Published letter')).toBeInTheDocument();
 expect(screen.queryByText('Legacy title')).not.toBeInTheDocument();
 expect(screen.getByText('0')).toBeInTheDocument();
 expect(screen.getByRole('link',{name:'Open pending signatures'})).toHaveAttribute('href','/document-ms/pending-signatures');
});
it('loads real asset assignments and resets server pagination when searching',async()=>{
 selection.company='company';
 const session={token:'session',companyId:'company'};
 svc.assets.mockImplementation(async ({page})=>({
  items:[{uuid:'assignment',asset_tag:'AST-0041',name:'ThinkPad T14',status_label:'Awaiting acknowledgment'}],
  summary:{assigned_assets_count:1,pending_acknowledgments_count:0,return_requests_count:null,support_team:null},
  capabilities:{can_acknowledge:false,can_report_fault:false,can_request_return:false},
  meta:{...meta,current_page:page},
 }));
 mount(<EssAssetsPage/>);
 expect(await screen.findByText('ThinkPad T14')).toBeInTheDocument();
 expect(screen.getByText('0')).toBeInTheDocument();
 expect(screen.getAllByText('Unavailable')).toHaveLength(2);
 expect(screen.getByRole('button',{name:'Acknowledge equipment'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Next page'}));
 await waitFor(()=>expect(svc.assets).toHaveBeenLastCalledWith(expect.objectContaining({page:2}),session,expect.any(AbortSignal)));
 fireEvent.change(screen.getByPlaceholderText('Search my assets…'),{target:{value:'laptop'}});
 await waitFor(()=>expect(svc.assets).toHaveBeenLastCalledWith({search:'laptop',status:undefined,page:1,per_page:15},session,expect.any(AbortSignal)));
});
it('cancels a stale asset request when the selected company changes',async()=>{
 selection.company='company';
 const empty={items:[],summary:{assigned_assets_count:0,pending_acknowledgments_count:0,return_requests_count:null,support_team:null},meta:{...meta,last_page:1,total:0}};
 svc.assets.mockImplementation((_params,session)=>session.companyId==='company'
  ? new Promise(()=>{})
  : Promise.resolve(empty));
 const client=new QueryClient();
 const page=()=> <QueryClientProvider client={client}><EssAssetsPage/></QueryClientProvider>;
 const {rerender}=render(page());
 await waitFor(()=>expect(svc.assets).toHaveBeenCalledTimes(1));
 const signal=svc.assets.mock.calls[0][2];
 selection.company='other-company';
 rerender(page());
 expect(await screen.findByText('You have no assigned assets.')).toBeInTheDocument();
 expect(signal.aborted).toBe(true);
 expect(svc.assets).toHaveBeenLastCalledWith(expect.objectContaining({page:1}),{token:'session',companyId:'other-company'},expect.any(AbortSignal));
});
