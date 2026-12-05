import React from 'react';
import {it,expect,vi,beforeEach,afterEach} from 'vitest';
import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import Page from './page';
import {getPasswordPolicy,updatePasswordPolicy} from '@/lib/api/connect-central/policies';
vi.mock('@/store/hooks',()=>({useAppSelector:(select:(state:unknown)=>unknown)=>select({auth:{user:{id:'u'},company:{id:'c'}}})}));
vi.mock('@/lib/api/connect-central/policies',()=>({getPasswordPolicy:vi.fn(),updatePasswordPolicy:vi.fn()}));
vi.mock('@/components/ui/switch',()=>({Switch:({id,checked,onCheckedChange}:{id:string;checked:boolean;onCheckedChange:(value:boolean)=>void})=><input id={id} type="checkbox" role="switch" checked={checked} onChange={event=>onCheckedChange(event.target.checked)}/>}));
const policy={id:10,company_id:20,min_length:12,require_uppercase:true,require_lowercase:true,require_numbers:true,require_symbols:false,history_count:0,expiry_days:90,min_age_days:1,max_failed_attempts:5,lockout_duration_minutes:30,max_login_attempts_per_minute:10,is_active:false};
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});render(<QueryClientProvider client={client}><Page/></QueryClientProvider>);}
beforeEach(()=>{vi.clearAllMocks();vi.mocked(getPasswordPolicy).mockResolvedValue(policy);vi.mocked(updatePasswordPolicy).mockResolvedValue({...policy,min_length:16});});
afterEach(()=>{cleanup();client.clear();});
it('saves edited requirements without server-managed fields and preserves inactive status',async()=>{mount();const input=await screen.findByLabelText('Minimum length');fireEvent.change(input,{target:{value:'16'}});fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await waitFor(()=>expect(updatePasswordPolicy).toHaveBeenCalledWith(expect.objectContaining({min_length:16,is_active:false,history_count:0})));const payload=vi.mocked(updatePasswordPolicy).mock.calls[0][0];expect(payload).not.toHaveProperty('company_id');expect(payload).not.toHaveProperty('id');await screen.findByText('Password policy saved successfully.');});
it('discards edits back to saved values without a request',async()=>{mount();const input=await screen.findByLabelText('Minimum length');fireEvent.change(input,{target:{value:'16'}});fireEvent.click(screen.getByRole('button',{name:'Discard changes'}));expect(input).toHaveValue(12);expect(updatePasswordPolicy).not.toHaveBeenCalled();});
it('keeps edited values visible after a rejected save',async()=>{vi.mocked(updatePasswordPolicy).mockRejectedValue(new Error('Policy could not be saved'));mount();const input=await screen.findByLabelText('Minimum length');fireEvent.change(input,{target:{value:'16'}});fireEvent.click(screen.getByRole('button',{name:'Save changes'}));await screen.findByRole('alert');expect(input).toHaveValue(16);expect(screen.getByRole('button',{name:'Save changes'})).toBeEnabled();});
