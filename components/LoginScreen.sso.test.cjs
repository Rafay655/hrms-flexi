const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');

// Exercise the actual LoginScreen -> Google callback -> MFA state transitions.
function login(){
 let googleProps;const updates=[],dispatches=[];let hook=0;
 const marker=()=>null;
 const stub=new Proxy({__esModule:true,default:marker},{get:(obj,key)=>key in obj?obj[key]:marker});
 const jsx=(type,props)=>{if(type===marker && props?.onSuccess)googleProps=props;return {type,props};};
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(__dirname+'/LoginScreen.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code,{exports,setTimeout:()=>1,require:name=>{
  if(name==='react')return {__esModule:true,default:{},useEffect:()=>{},useMemo:fn=>fn(),useState:value=>{const index=hook++;return [value,next=>updates.push([index,next])];}};
  if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
  if(name==='next/navigation')return {useRouter:()=>({push:()=>{},replace:()=>{}})};
  if(name==='@tanstack/react-query')return {useMutation:()=>({isPending:false})};
  if(name==='@/store/hooks')return {useAppDispatch:()=>action=>dispatches.push(action)};
  if(name==='@/store/authSlice')return {setAuth:value=>value};
  if(name==='framer-motion')return {motion:new Proxy({},{get:()=>marker}),AnimatePresence:marker};
  return stub;
 }});
 exports.default();assert.ok(googleProps,'Google component is mounted');return {complete:googleProps.onSuccess,updates,dispatches};
}
test('Google MFA-required response opens verification and does not show full login success',()=>{
 const x=login();x.complete({token:'limited',user:{id:'employee'},requires_2fa:true,'2fa_setup_required':false});
 assert.ok(x.updates.some(([index,value])=>index===6&&value===true));
 assert.equal(x.updates.some(([index,value])=>index===4&&value===true),false);
});
test('Google forced enrollment response opens setup rather than success',()=>{
 const x=login();x.complete({token:'limited',user:{id:'employee'},requires_2fa:true,'2fa_setup_required':true});
 assert.ok(x.updates.some(([index,value])=>index===5&&value===true));
 assert.equal(x.updates.some(([index,value])=>index===4&&value===true),false);
});
