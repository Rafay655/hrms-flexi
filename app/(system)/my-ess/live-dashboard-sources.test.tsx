import {type ReactNode} from 'react';
import {it,expect,vi,beforeEach} from 'vitest';
import {render,screen,within,cleanup,fireEvent,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {LiveEssDashboard} from './live-dashboard';
const svc=vi.hoisted(()=>({get:vi.fn(),live:vi.fn()}));
vi.mock('@/components/people-hub/CelebrationCards',()=>({CelebrationCards:({fallback}:{fallback?:ReactNode})=><>{fallback}</>}));
vi.mock('../time-sync/punch-attendance/components/camera-capture',()=>({CameraCapture:({onCapture,onCancel}:{onCapture:(file:File)=>void;onCancel:()=>void})=><div role="dialog"><button onClick={()=>onCapture(new File(['photo'],'camera.jpg',{type:'image/jpeg'}))}>Capture photo</button><button onClick={onCancel}>Cancel camera</button></div>}));
const punch=vi.hoisted(()=>({submit:vi.fn(),locate:vi.fn()}));
vi.mock('@/services/web-punch.service',()=>({webPunchService:{submit:punch.submit}}));
vi.mock('@/lib/web-punch',async original=>({...await original<typeof import('@/lib/web-punch')>(),acquireLocation:punch.locate}));
vi.mock('@/services/ess-dashboard.service',()=>({essDashboardService:svc}));
vi.mock('@/hooks/use-module-visibility',()=>({useModuleScope:()=>({scope:'user:company'})}));
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(s:unknown)=>unknown)=>fn({auth:{user:{id:'u',name:'Employee'},company:{id:'c'}}})}));
vi.mock('@/components/people-hub/employee-avatar',()=>({EmployeeAvatar:({name,photo}:{name:string;photo?:string})=><img alt={name} src={photo}/>}));
vi.mock('./workspace',()=>({Panel:({title,children,action}:{title:string;children:ReactNode;action?:ReactNode})=><section><h2>{title}</h2>{action}{children}</section>}));
vi.mock('./dashboard-layout',()=>({EssLayoutProvider:({children}:{children:ReactNode})=><div>{children}</div>,EssCustomizeButton:()=>null,EssLayout:({widgets}:{widgets:{id:string;content:ReactNode}[]})=><div>{widgets.map(widget=><div key={widget.id}>{widget.content}</div>)}</div>}));
vi.mock('./employee-services',()=>({EmployeeServices:()=>null,QuickShortcuts:()=>null}));
vi.mock('./attendance-summary',()=>({AttendanceSummary:({children}:{children:ReactNode})=><>{children}</>}));
beforeEach(()=>{cleanup();vi.clearAllMocks();});
function mount(available:boolean,employee:{uuid?:string;name:string;employee_code?:string;avatar_url?:string}={name:'Employee'}){svc.get.mockResolvedValue({employee,attention_count:1,attention:[{id:'action',title:'Sign contract',can_act:false}],money:{expenses:{pending_count:1,pending_amount:'18500.00',currency:'PKR'}},assets_tickets:{assigned_assets_count:4,pending_acknowledgments_count:1,open_tickets_count:2},availability:{needs_attention:{available,reason:'Source unavailable'},money_compliance:{available,reason:'Source unavailable'},assets_tickets:{available,reason:'Source unavailable'}}});render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><LiveEssDashboard/></QueryClientProvider>);}
it('renders the three supplied dashboard sections when the backend makes them available',async()=>{mount(true);expect(await screen.findByText('Sign contract')).toBeInTheDocument();expect(screen.getByText('PKR 18,500')).toBeInTheDocument();expect(screen.getByText('Assigned assets')).toBeInTheDocument();expect(screen.getByText('Open tickets')).toBeInTheDocument();});
it('honors explicit unavailable flags instead of showing hidden source values',async()=>{mount(false);const heading=await screen.findByRole('heading',{name:'Money & benefits'});expect(within(heading.closest('section')!).getByText('Source unavailable')).toBeInTheDocument();expect(screen.queryByText('PKR 18,500')).not.toBeInTheDocument();expect(screen.queryByText('Sign contract')).not.toBeInTheDocument();});
it('shows the dashboard employee name, code and photo in the welcome card',async()=>{
 const photo='/api/v1/people-hub/ess/dashboard/employee-photo';
 mount(true,{uuid:'employee',name:'Majid Noor',employee_code:'HRPSP/RD/0044',avatar_url:photo});
 const welcome=await screen.findByRole('heading',{name:'Welcome back, Majid Noor'});
 const card=within(welcome.closest('section')!);
 expect(card.getByText('Employee ID HRPSP/RD/0044')).toBeInTheDocument();
 expect(card.getByRole('img',{name:'Majid Noor'})).toHaveAttribute('src',photo);
 expect(within(screen.getByRole('banner')).queryByText('Employee ID HRPSP/RD/0044')).not.toBeInTheDocument();
});
it('opens the camera before clock in and submits only a captured image',async()=>{
 svc.get.mockResolvedValue({attendance:{live_endpoint:'/today'}});svc.live.mockResolvedValue({actions:{can_punch_in:true}});punch.locate.mockResolvedValue({lat:24.8,lng:67,accuracy_meters:10});punch.submit.mockResolvedValue({});
 const view=render(<QueryClientProvider client={new QueryClient()}><LiveEssDashboard/></QueryClientProvider>);
 fireEvent.click(await screen.findByRole('button',{name:'Clock in'}));expect(screen.getByRole('dialog')).toBeInTheDocument();expect(punch.submit).not.toHaveBeenCalled();expect(view.container.querySelector('input[type=file]')).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'Capture photo'}));await waitFor(()=>expect(punch.submit).toHaveBeenCalledWith(expect.objectContaining({selfie:expect.any(File),punch_type:'in'})));
});
it('cancelling the clock out camera does not send an attendance punch',async()=>{
 svc.get.mockResolvedValue({attendance:{live_endpoint:'/today'}});svc.live.mockResolvedValue({actions:{can_punch_out:true}});
 render(<QueryClientProvider client={new QueryClient()}><LiveEssDashboard/></QueryClientProvider>);fireEvent.click(await screen.findByRole('button',{name:'Clock out'}));fireEvent.click(screen.getByRole('button',{name:'Cancel camera'}));expect(punch.submit).not.toHaveBeenCalled();expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
