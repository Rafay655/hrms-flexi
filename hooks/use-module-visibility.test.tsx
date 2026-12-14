import {beforeEach,expect,it,vi} from 'vitest';
import {renderHook,waitFor} from '@testing-library/react';
import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {useModuleVisibility} from './use-module-visibility';
const fixtures=vi.hoisted(()=>({read:vi.fn(),dispatch:vi.fn(),auth:{token:'token',company:{id:'c1'},user:{id:'u1',company:{id:'c1'},tenant:{id:'t1'}}}}));
vi.mock('@/store/hooks',()=>({useAppSelector:(fn:(s:unknown)=>unknown)=>fn({auth:fixtures.auth}),useAppDispatch:()=>fixtures.dispatch}));
vi.mock('@/services/module-visibility.service',async original=>({...await original<typeof import('@/services/module-visibility.service')>(),moduleVisibilityService:{effective:fixtures.read}}));
vi.mock('@/lib/api',()=>({api:{}}));
beforeEach(()=>{localStorage.clear();localStorage.setItem('companyId','c1');vi.clearAllMocks();fixtures.read.mockResolvedValue({configured:true,version:1,catalogue_version:1,module_ids:[40],default_module_id:40});});
function setup(){const client=new QueryClient({defaultOptions:{queries:{retry:false}}});const wrapper=({children}:{children:ReactNode})=><QueryClientProvider client={client}>{children}</QueryClientProvider>;return renderHook(()=>useModuleVisibility(),{wrapper});}
it('filters from server IDs and ignores old browser role rules',async()=>{localStorage.setItem('flexi:role-module-preview:c1',JSON.stringify({employee:[9]}));const {result}=setup();await waitFor(()=>expect(result.current.ready).toBe(true));expect(result.current.visible.map(module=>module.id)).toEqual([40]);expect(fixtures.read).toHaveBeenCalledWith(expect.any(AbortSignal),{token:'token',companyId:'c1'});});
it('keeps configured empty selections empty',async()=>{fixtures.read.mockResolvedValue({configured:true,version:1,catalogue_version:1,module_ids:[],default_module_id:null});const {result}=setup();await waitFor(()=>expect(result.current.ready).toBe(true));expect(result.current.visible).toEqual([]);});
it('clears previous company data while the selected company is loading',async()=>{const {result,rerender}=setup();await waitFor(()=>expect(result.current.ready).toBe(true));fixtures.read.mockImplementation(()=>new Promise(()=>{}));localStorage.setItem('companyId','c2');rerender();await waitFor(()=>expect(result.current.company).toBe('c2'));expect(result.current.ready).toBe(false);expect(result.current.visible).toEqual([]);expect(fixtures.read).toHaveBeenLastCalledWith(expect.any(AbortSignal),{token:'token',companyId:'c2'});});
