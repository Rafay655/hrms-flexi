import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,within,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {notifyProService as service} from '@/services/notify-pro.service';
const {grants}=vi.hoisted(()=>({grants:['view-notification-log','manage-notifications']}));
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{user:{id:'u'},company:{id:'c'},permissions:grants}})}));
vi.mock('@/services/notify-pro.service',()=>({notifyProService:{getDeliveryLog:vi.fn(),getDashboard:vi.fn(),retryDelivery:vi.fn(),exportDeliveryLog:vi.fn(),getExportStatus:vi.fn()}}));
vi.mock('@/components/shared/listing-ui',async original=>{const ui=await original<typeof import('@/components/shared/listing-ui')>();return {...ui,ListingActions:({actions}:{actions:{label:string;onSelect:()=>void;disabled?:boolean}[]})=><div>{actions.map(action=><button key={action.label} disabled={action.disabled} onClick={action.onSelect}>{action.label}</button>)}</div>};});
const row={uuid:'delivery-1',template_key:'leave.approved',channel:'email' as const,status:'failed' as const,recipient_address:'a***@example.com',error_message:'Transport unavailable',is_retry:false,created_at:'2026-12-07T09:00:00Z'};
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();grants.splice(0,grants.length,'view-notification-log','manage-notifications');vi.mocked(service.getDeliveryLog).mockResolvedValue({data:[row],meta:{current_page:1,last_page:2,per_page:20,total:21}});vi.mocked(service.getDashboard).mockResolvedValue({sent_24h:0,failed_24h:1,in_app_unread_company:0,delivery_rate_7d:0} as Awaited<ReturnType<typeof service.getDashboard>>);});
afterEach(()=>{cleanup();client.clear();});
it('loads server pages, shows full errors and confirms retries',async()=>{vi.mocked(service.retryDelivery).mockRejectedValue(new Error('Retry denied'));mount();await screen.findByText('leave.approved');fireEvent.click(screen.getByRole('button',{name:'Next page'}));await waitFor(()=>expect(service.getDeliveryLog).toHaveBeenCalledWith(expect.objectContaining({page:2,per_page:20}),expect.any(AbortSignal)));fireEvent.click(await screen.findByRole('button',{name:'View details'}));expect(within(screen.getByRole('dialog')).getByText('Transport unavailable')).toBeInTheDocument();fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Retry delivery'}));expect(service.retryDelivery).not.toHaveBeenCalled();fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Queue retry'}));await within(screen.getByRole('dialog')).findByRole('alert');expect(service.retryDelivery).toHaveBeenCalledWith('delivery-1');expect(screen.getByRole('dialog')).toBeInTheDocument();});
it('does not fetch logs when view permission is missing',()=>{grants.splice(0);mount();expect(screen.getByRole('alert')).toHaveTextContent('do not have permission');expect(service.getDeliveryLog).not.toHaveBeenCalled();expect(service.getDashboard).not.toHaveBeenCalled();});
