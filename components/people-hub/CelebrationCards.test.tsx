import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {render,screen,cleanup,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import {CelebrationCards} from './CelebrationCards';
import {getEssCelebrations} from '@/services/people-celebrations.service';
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(state:unknown)=>unknown)=>fn({auth:{user:{id:'u'},company:{id:'c'}}})}));
vi.mock('@/services/people-celebrations.service',()=>({getEssCelebrations:vi.fn()}));
vi.mock('./employee-avatar',()=>({EmployeeAvatar:({photo,name}:{photo?:string;name:string})=><img src={photo} alt={name}/>}));
let client:QueryClient;beforeEach(()=>vi.clearAllMocks());afterEach(()=>{cleanup();client.clear();});
function mount(embedded=false){client=new QueryClient({defaultOptions:{queries:{retry:false}}});render(<QueryClientProvider client={client}><CelebrationCards name="Ali" photo="/photo" employeeCode="EMP-1" fallback={<h2>Welcome back, Ali</h2>} embedded={embedded}/></QueryClientProvider>);}
it('renders API wording and profile photo with separate event labels',async()=>{vi.mocked(getEssCelebrations).mockResolvedValue([{event_type:'birthday',title:'Happy birthday, Ali!',message:'Company birthday message'},{event_type:'work_anniversary',title:'Thank you, Ali',message:'Company anniversary message',years_of_service:3}]);mount();expect(await screen.findByText('Happy birthday, Ali!')).toBeInTheDocument();expect(screen.getByText('Company anniversary message')).toBeInTheDocument();expect(screen.getByText('3 years together')).toBeInTheDocument();expect(screen.getAllByAltText('Ali')[0]).toHaveAttribute('src','/photo');expect(client.getQueryCache().getAll()[0].queryKey).toEqual(['ess-celebrations','u','c']);});
it('hides the section for an empty cards response',async()=>{vi.mocked(getEssCelebrations).mockResolvedValue([]);mount();await waitFor(()=>expect(client.getQueryCache().getAll()[0].state.status).toBe('success'));expect(screen.queryByRole('region',{name:'Your celebrations'})).not.toBeInTheDocument();});

it('embeds wishes in the welcome banner without duplicating the profile photo',async()=>{vi.mocked(getEssCelebrations).mockResolvedValue([{event_type:'birthday',title:'Happy birthday, Ali!',message:'Have a wonderful day'}]);mount(true);expect(await screen.findByRole('heading',{name:'Happy birthday, Ali!',level:2})).toBeInTheDocument();expect(screen.queryByAltText('Ali')).not.toBeInTheDocument();expect(screen.queryByText('Welcome back, Ali')).not.toBeInTheDocument();expect(screen.getByText('Employee ID EMP-1')).toBeInTheDocument();});

it('shows the normal welcome greeting when the API returns no celebrations',async()=>{vi.mocked(getEssCelebrations).mockResolvedValue([]);mount(true);await waitFor(()=>expect(client.getQueryCache().getAll()[0].state.status).toBe('success'));expect(screen.getByText('Welcome back, Ali')).toBeInTheDocument();});
