const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');

// Exercise the actual header mutation callbacks without rendering unrelated UI.
function header(){
  const effects={dispatch:[],redirect:[],errors:[],requests:[]};let mutation;
  const exports={};
  const stub=new Proxy({default:()=>null},{get:(_,key)=>key==='__esModule'?true:()=>null});
  const source=ts.transpileModule(fs.readFileSync(__dirname+'/DashboardHeader.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(source,{exports,require:name=>{
    if(name==='react')return {default:{useState:value=>[value,()=>{}]},useMemo:fn=>fn()};
    if(name==='react/jsx-runtime')return {jsx:()=>null,jsxs:()=>null};
    if(name==='next/navigation')return {useRouter:()=>({replace:path=>effects.redirect.push(path)})};
    if(name==='@tanstack/react-query')return {useMutation:options=>{mutation=options;return {mutate:()=>{},isPending:false};}};
    if(name==='@/store/hooks')return {useAppDispatch:()=>action=>effects.dispatch.push(action),useAppSelector:select=>select({auth:{user:{name:'QA',user_type:'employee'},roles:[]},sidebar:{activeModuleId:1}})};
    if(name==='@/hooks/use-module-visibility')return {useModuleVisibility:()=>({visible:[],ready:true})};
    if(name==='@/store/authSlice')return {clearAuth:()=>({type:'auth/clear'})};
    if(name==='@/lib/sidebarData')return {modules:[]};
    if(name==='@/lib/api')return {api:{post:async path=>{effects.requests.push(path);return {data:{success:true}};}}};
    if(name==='@/lib/error-toast')return {showApiError:error=>effects.errors.push(error)};
    return stub;
  }});
  exports.default({onMenuClick:()=>{},sidebarOpen:true});
  return {effects,mutation};
}

test('logout calls the actual endpoint and clears authentication only on confirmation',async()=>{
 const {effects,mutation}=header();await mutation.mutationFn();assert.equal(effects.requests[0],'/auth/logout');assert.equal(effects.dispatch.length,0);mutation.onSuccess();assert.equal(effects.dispatch.length,1);assert.equal(effects.redirect[0],'/auth/login');
});
test('logout network failures preserve the local session and report an unconfirmed result',()=>{
 const {effects,mutation}=header();const error=new Error('Network unavailable');mutation.onError(error);assert.equal(effects.dispatch.length,0);assert.equal(effects.redirect.length,0);assert.equal(effects.errors[0],error);
});
test('an already invalid logout credential returns the user to sign-in',()=>{
 const {effects,mutation}=header();mutation.onError({response:{status:401}});assert.equal(effects.dispatch.length,1);assert.equal(effects.redirect[0],'/auth/login');
});
