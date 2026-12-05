const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');
function editor(creating=false){
 const policy={uuid:'existing',label:'Company policy',role:null,company_id:123,session_timeout_minutes:30,absolute_timeout_minutes:null,max_concurrent_sessions:3,require_mfa:false,enforce_single_device:false,enforce_ip_whitelist:false,is_active:false,block_on_limit:false,allowed_devices:[],blocked_devices:[]};
 const calls=[];let state=0,mutation;
 const node=(type,props)=>({type,props});const marker=()=>null;
 const stub=new Proxy({__esModule:true,default:marker},{get:(o,k)=>k in o?o[k]:marker});
 const exports={};
 const source=ts.transpileModule(fs.readFileSync(__dirname+'/page.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(source,{exports,require:name=>{
  if(name==='react')return {useMemo:fn=>fn(),useState:initial=>{const index=state++;return [index===5?(creating?'new':'existing'):index===6?policy:initial,()=>{}];}};
  if(name==='@/store/hooks')return {useAppSelector:select=>select({auth:{user:{id:'user'},company:{id:'company'}}})};
  if(name==='react/jsx-runtime')return {jsx:node,jsxs:node};
  if(name==='@tanstack/react-query')return {useQuery:()=>({data:[policy],isLoading:false}),useQueryClient:()=>({invalidateQueries:()=>{}}),useMutation:options=>{mutation=options;return {isPending:false,mutate:vars=>options.mutationFn(vars)};}};
  if(name==='@/lib/api/connect-central/policies')return {getSessionPolicies:()=>{},createSessionPolicy:async payload=>calls.push({method:'POST',payload}),updateSessionPolicy:async(uuid,payload)=>calls.push({method:'PUT',uuid,payload})};
  if(name==='framer-motion')return {motion:new Proxy({},{get:()=>marker}),AnimatePresence:marker,useReducedMotion:()=>true};
  return stub;
 }});
 const root=exports.default();
 const tree=root.type(root.props);
 function find(value){
  if(!value||typeof value!=='object')return null;
  if(value.props?.children==='Save policy')return value;
  for(const child of Object.values(value)){if(Array.isArray(child)){for(const c of child){const r=find(c);if(r)return r;}}else{const r=find(child);if(r)return r;}}
  return null;
 }
 const save=find(tree);assert.ok(save,'actual Save Policy control is present');
 return {save:save.props.onClick,calls};
}
test('editing a policy preserves inactive state and an unlimited absolute timeout',async()=>{
 const e=editor();await e.save();assert.equal(e.calls[0].method,'PUT');assert.equal(e.calls[0].uuid,'existing');assert.equal(e.calls[0].payload.is_active,false);assert.equal(e.calls[0].payload.absolute_timeout_minutes,null);
});
test('new policy save uses creation instead of a fabricated update UUID',async()=>{
 const e=editor(true);await e.save();assert.equal(e.calls[0].method,'POST');assert.equal('uuid' in e.calls[0].payload,false);
});
