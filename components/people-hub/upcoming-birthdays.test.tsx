import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {render,screen,waitFor,cleanup} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {UpcomingBirthdays} from './upcoming-birthdays';
import {getUpcomingBirthdays} from '@/services/people-celebrations.service';
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(state:unknown)=>unknown)=>fn({auth:{user:{id:'user'},company:{id:'company'}}})}));
vi.mock('@/services/people-celebrations.service',()=>({getUpcomingBirthdays:vi.fn()}));
vi.mock('@/lib/api-error',()=>({parseApiError:(error:Error&{status?:number})=>({status:error.status,message:error.message})}));
let client:QueryClient;
function mount(){client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><UpcomingBirthdays/></QueryClientProvider>);}
beforeEach(()=>vi.clearAllMocks());afterEach(()=>{cleanup();client.clear();});
it('renders returned calendar dates unchanged and scopes the request',async()=>{vi.mocked(getUpcomingBirthdays).mockResolvedValue({date:'2027-01-01',days:30,birthdays:[{employee_uuid:'employee',name:'Ali Khan',date:'2027-01-02'}]});mount();expect(await screen.findByText('Ali Khan')).toBeInTheDocument();expect(screen.getByText('2027-01-02')).toHaveAttribute('datetime','2027-01-02');expect(client.getQueryCache().getAll()[0].queryKey).toEqual(['people-hub','upcoming-birthdays','user','company',30]);expect(getUpcomingBirthdays).toHaveBeenCalledWith(expect.any(AbortSignal));});
it('hides the HR widget on 403',async()=>{vi.mocked(getUpcomingBirthdays).mockRejectedValue(Object.assign(new Error('Forbidden'),{status:403}));mount();await waitFor(()=>expect(client.getQueryCache().getAll()[0].state.status).toBe('error'));await waitFor(()=>expect(screen.queryByRole('region',{name:'Upcoming birthdays'})).not.toBeInTheDocument());});
