import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,within,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {getAccountLocks,unlockAccount,unlockAllAccounts} from '@/lib/api/connect-central/access';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{user:{id:'u'},company:{id:'c',timezone:'Asia/Karachi'}}})}));
vi.mock('@/lib/api/connect-central/access',()=>({getAccountLocks:vi.fn(),unlockAccount:vi.fn(),unlockAllAccounts:vi.fn()}));
vi.mock('@/components/shared/listing-ui',async importOriginal=>{const original=await importOriginal<typeof import('@/components/shared/listing-ui')>();return {...original,ListingActions:({actions}:{actions:{label:string;onSelect:()=>void}[]})=><div>{actions.map(action=><button key={action.label} onClick={action.onSelect}>{action.label}</button>)}</div>};});
const row={uuid:'lock-1',user:{id:1,name:'Ali',email:'ali@example.com'},lock_reason:'admin_action' as const,lock_notes:'Review requested',locked_at:'2026-12-01T09:00:00+05:00',auto_unlock_at:null,failed_attempt_count:1,is_high_risk:true};
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(getAccountLocks).mockResolvedValue([row]);vi.mocked(unlockAccount).mockResolvedValue(row);vi.mocked(unlockAllAccounts).mockResolvedValue({unlocked_count:1});});
afterEach(()=>{cleanup();client.clear();});
it('uses the API risk flag and shows recorded lock details',async()=>{mount();await screen.findByText('Ali');expect(screen.getByText('High risk')).toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'View details'}));expect(within(screen.getByRole('dialog')).getByText('Review requested')).toBeInTheDocument();expect(unlockAccount).not.toHaveBeenCalled();});
it('requires confirmation and sends optional unlock notes',async()=>{mount();await screen.findByText('Ali');fireEvent.click(screen.getByRole('button',{name:'Unlock account'}));expect(unlockAccount).not.toHaveBeenCalled();const dialog=screen.getByRole('dialog');fireEvent.change(within(dialog).getByLabelText('Unlock notes (optional)'),{target:{value:'Identity verified'}});fireEvent.click(within(dialog).getByRole('button',{name:'Confirm unlock'}));await waitFor(()=>expect(unlockAccount).toHaveBeenCalledWith('lock-1','Identity verified'));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());});
it('keeps a rejected bulk unlock open with the backend error',async()=>{vi.mocked(unlockAllAccounts).mockRejectedValue(new Error('Unlock denied'));mount();await screen.findByText('Ali');fireEvent.click(screen.getByRole('button',{name:'Unlock all (1)'}));expect(unlockAllAccounts).not.toHaveBeenCalled();fireEvent.click(within(screen.getByRole('dialog')).getByRole('button',{name:'Confirm unlock all'}));await screen.findByRole('alert');expect(screen.getByRole('dialog')).toBeInTheDocument();expect(unlockAllAccounts).toHaveBeenCalledTimes(1);});
