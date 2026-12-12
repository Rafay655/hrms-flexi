import React from 'react';
import {it,expect,vi,afterEach} from 'vitest';
import {render,screen,fireEvent,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {EssDashboard} from './workspace';
import {essDashboardService} from '@/services/ess-dashboard.service';
import {essServicesService} from '@/services/ess-services.service';
import {essLayoutService} from '@/services/ess-layout.service';
import {defaultEssLayout,ESS_WIDGET_IDS} from '@/lib/my-ess/dashboard-layout';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{user:{id:'1'},company:{id:'2'}}})}));
vi.mock('@/services/ess-dashboard.service',()=>({essDashboardService:{get:vi.fn(),amounts:vi.fn(),download:vi.fn()}}));
vi.mock('@/services/ess-layout.service',()=>({essLayoutService:{load:vi.fn(),save:vi.fn(),reset:vi.fn()}}));
vi.mock('@/services/ess-services.service',()=>({essServicesService:{catalogue:vi.fn(),shortcuts:vi.fn(),save:vi.fn()}}));
afterEach(()=>{cleanup();vi.clearAllMocks();});
function setup(){vi.mocked(essServicesService.catalogue).mockResolvedValue({catalogue_version:1,items:[]});vi.mocked(essServicesService.shortcuts).mockResolvedValue({version:0,catalogue_version:1,max_items:8,items:[]});vi.mocked(essDashboardService.get).mockResolvedValue({employee:{name:'Rafay'},leave:{balances:[{name:'Annual',available_days:0}]},payslip:{uuid:'paid-slip',can_reveal:true},requests:{total_pending:0,items:[]}});const layout=defaultEssLayout();vi.mocked(essLayoutService.load).mockResolvedValue({schema_version:1,catalogue_version:1,version:0,source:'default',widgets:ESS_WIDGET_IDS.map(id=>({id,label:id})),layout,defaults:layout,can_customize:true,updated_at:null});render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false}}})}><EssDashboard/></QueryClientProvider>);}
it('reveals pay only on demand and clears it on hide without sample content',async()=>{vi.mocked(essDashboardService.amounts).mockResolvedValue({net_pay:1250,currency:'PKR'});setup();await screen.findByText('Welcome back, Rafay');expect(essDashboardService.amounts).not.toHaveBeenCalled();expect(screen.queryByText('PKR 18,500')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Reveal net pay'}));await screen.findByText('PKR 1,250');fireEvent.click(screen.getByRole('button',{name:'Hide net pay'}));expect(screen.queryByText('PKR 1,250')).not.toBeInTheDocument();expect(screen.getByText('0 pending')).toBeInTheDocument();});
it('does not persist a reset before Apply and cancels cleanly',async()=>{setup();await screen.findByText('Welcome back, Rafay');await waitFor(()=>expect(essLayoutService.load).toHaveBeenCalled());fireEvent.click(screen.getByRole('button',{name:'Customize dashboard'}));await screen.findByRole('dialog');fireEvent.click(screen.getByRole('button',{name:'Reset to default'}));expect(essLayoutService.reset).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Cancel'}));expect(essLayoutService.save).not.toHaveBeenCalled();expect(essLayoutService.reset).not.toHaveBeenCalled();});
