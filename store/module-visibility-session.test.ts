import {beforeEach,expect,it} from 'vitest';
import reducer,{setAuth,setModuleVisibility,type AuthUser} from './authSlice';
const data={configured:true,version:1,catalogue_version:1,module_ids:[40],default_module_id:40};
const user={id:'u1',company:{id:'c1'},tenant:{id:'t1'},roles:[],permissions:[],module_visibility:data} as unknown as AuthUser;
beforeEach(()=>localStorage.clear());
it('persists the login module visibility with its original scope',()=>{const state=reducer(undefined,setAuth({token:'token',user}));expect(state.user?.module_visibility).toEqual(data);expect(state.user?.module_visibility_scope).toBe('t1:u1:c1');});
it('does not apply an obsolete response after switching company',()=>{const state=reducer(undefined,setAuth({token:'token',user}));localStorage.setItem('companyId','c2');const changed=reducer(state,setModuleVisibility({userId:'u1',companyId:'c1',tenantId:'t1',data:{...data,version:2,module_ids:[],default_module_id:null}}));expect(changed.user?.module_visibility?.version).toBe(1);});
it('stores the new selected company snapshot while preserving permission grants',()=>{const state=reducer(undefined,setAuth({token:'token',user}));localStorage.setItem('companyId','c2');const changed=reducer(state,setModuleVisibility({userId:'u1',companyId:'c2',tenantId:'t1',data:{...data,version:2,module_ids:[],default_module_id:null}}));expect(changed.user?.module_visibility_scope).toBe('t1:u1:c2');expect(changed.user?.module_visibility?.module_ids).toEqual([]);expect(changed.permissions).toEqual(state.permissions);});
