import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,within,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {notifyProService as service} from '@/services/notify-pro.service';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{user:{id:'u'},company:{id:'c'}}})}));
vi.mock('@/services/notify-pro.service',()=>({notifyProService:{getInbox:vi.fn(),getUnreadCount:vi.fn(),markRead:vi.fn(),markAllRead:vi.fn(),deleteNotification:vi.fn()}}));
vi.mock('@/components/shared/listing-ui',async original=>{const ui=await original<typeof import('@/components/shared/listing-ui')>();return {...ui,ListingActions:({actions}:{actions:{label:string;onSelect:()=>void;disabled?:boolean}[]})=><div>{actions.map(action=><button key={action.label} disabled={action.disabled} onClick={action.onSelect}>{action.label}</button>)}</div>};});
const notification={uuid:'notice-1',title:'Approval needed',body:'Please review your request.',is_read:false,read_at:null,category:'approval' as const,action_url:'/people-hub/approvals',created_at:'2026-12-07T09:00:00Z'};
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(service.getInbox).mockResolvedValue({data:[notification],meta:{current_page:1,last_page:2,per_page:20,total:21}});vi.mocked(service.getUnreadCount).mockResolvedValue(4);vi.mocked(service.markRead).mockResolvedValue();vi.mocked(service.markAllRead).mockResolvedValue();});
afterEach(()=>{cleanup();client.clear();});
it('keeps inbox details and explicit mark-read action without summary cards',async()=>{mount();await screen.findByText('Approval needed');expect(screen.queryByText('Matching notifications')).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'View details'}));const dialog=screen.getByRole('dialog');expect(within(dialog).getByText('Please review your request.')).toBeInTheDocument();expect(service.markRead).not.toHaveBeenCalled();fireEvent.click(within(dialog).getByRole('button',{name:'Mark as read'}));await waitFor(()=>expect(service.markRead).toHaveBeenCalledWith('notice-1'));});
it('requires deletion confirmation and retains a rejected deletion',async()=>{vi.mocked(service.deleteNotification).mockRejectedValue(new Error('Delete denied'));mount();await screen.findByText('Approval needed');fireEvent.click(screen.getByRole('button',{name:'Delete notification'}));expect(service.deleteNotification).not.toHaveBeenCalled();fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Delete notification'}));await within(screen.getByRole('dialog')).findByRole('alert');expect(screen.getByRole('dialog')).toBeInTheDocument();expect(service.deleteNotification).toHaveBeenCalledWith('notice-1');});
