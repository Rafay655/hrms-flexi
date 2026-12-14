import {expect,it,vi} from 'vitest';
vi.mock('@/lib/api',()=>({api:{get:vi.fn(),put:vi.fn()}}));
import {readEffectiveModules,readModuleDirectory} from './module-visibility.service';
it('preserves an explicitly empty effective selection',()=>{expect(readEffectiveModules({success:true,data:{configured:true,version:2,catalogue_version:1,module_ids:[],default_module_id:null}}).module_ids).toEqual([]);});
it('does not interpret failed or malformed reads as a valid empty catalogue',()=>{expect(()=>readModuleDirectory({success:false,message:'Denied'})).toThrow();expect(()=>readModuleDirectory({success:true,data:{}})).toThrow();});
it('requires the landing module to be in the effective selection',()=>{expect(()=>readEffectiveModules({success:true,data:{configured:true,version:2,catalogue_version:1,module_ids:[40],default_module_id:9}})).toThrow();});
