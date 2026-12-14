import {type ReactNode} from 'react';
import {it,expect,vi,beforeEach} from 'vitest';
import {render,screen,within,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {LiveEssDashboard} from './live-dashboard';
const svc=vi.hoisted(()=>({get:vi.fn(),live:vi.fn()}));
vi.mock('@/services/ess-dashboard.service',()=>({essDashboardService:svc}));
vi.mock('@/hooks/use-module-visibility',()=>({useModuleScope:()=>({scope:'user:company'})}));
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(s:unknown)=>unknown)=>fn({auth:{user:{id:'u',name:'Employee'},company:{id:'c'}}})}));
vi.mock('@/components/people-hub/employee-avatar',()=>({EmployeeAvatar:()=>null}));
vi.mock('./workspace',()=>({Panel:({title,children,action}:{title:string;children:ReactNode;action?:ReactNode})=><section><h2>{title}</h2>{action}{children}</section>}));
vi.mock('./dashboard-layout',()=>({EssLayoutProvider:({children}:{children:ReactNode})=><div>{children}</div>,EssCustomizeButton:()=>null,EssLayout:({widgets}:{widgets:{id:string;content:ReactNode}[]})=><div>{widgets.map(widget=><div key={widget.id}>{widget.content}</div>)}</div>}));
vi.mock('./employee-services',()=>({EmployeeServices:()=>null,QuickShortcuts:()=>null}));
vi.mock('./attendance-summary',()=>({AttendanceSummary:()=>null}));
beforeEach(()=>{cleanup();vi.clearAllMocks();});
function mount(available:boolean){svc.get.mockResolvedValue({employee:{name:'Employee'},attention_count:1,attention:[{id:'action',title:'Sign contract',can_act:false}],money:{expenses:{pending_count:1,pending_amount:'18500.00',currency:'PKR'}},assets_tickets:{assigned_assets_count:4,pending_acknowledgments_count:1,open_tickets_count:2},availability:{needs_attention:{available,reason:'Source unavailable'},money_compliance:{available,reason:'Source unavailable'},assets_tickets:{available,reason:'Source unavailable'}}});render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><LiveEssDashboard/></QueryClientProvider>);}
it('renders the three supplied dashboard sections when the backend makes them available',async()=>{mount(true);expect(await screen.findByText('Sign contract')).toBeInTheDocument();expect(screen.getByText('PKR 18,500')).toBeInTheDocument();expect(screen.getByText('Assigned assets')).toBeInTheDocument();expect(screen.getByText('Open tickets')).toBeInTheDocument();});
it('honors explicit unavailable flags instead of showing hidden source values',async()=>{mount(false);const heading=await screen.findByRole('heading',{name:'Money & benefits'});expect(within(heading.closest('section')!).getByText('Source unavailable')).toBeInTheDocument();expect(screen.queryByText('PKR 18,500')).not.toBeInTheDocument();expect(screen.queryByText('Sign contract')).not.toBeInTheDocument();});
