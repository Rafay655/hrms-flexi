const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function widget({expired=false,fail=false}={}){
 let effect,config;const calls=[],errors=[];
 const google={initialize:value=>{config=value;},renderButton:()=>{},cancel:()=>{}};
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(__dirname+'/GoogleIdentityButton.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code,{exports,window:{google:{accounts:{id:google}},setTimeout:()=>1,clearTimeout:()=>{}},require:name=>{
  if(name==='react')return {useRef:value=>({current:value===null?{replaceChildren:()=>{}}:value}),useState:()=>[false,()=>{}],useEffect:fn=>{effect=fn;}};
  if(name==='react/jsx-runtime')return {jsx:()=>null,jsxs:()=>null};
  assert.fail(name);
 }});
 exports.default({challenge:{client_id:'company-client',nonce:'server-nonce',expires_at:new Date(Date.now()+(expired?-1000:60000)).toISOString()},onError:message=>errors.push(message),onCredential:async proof=>{calls.push(proof);if(fail)throw new Error('sensitive transport details');}});
 const cleanup=effect();return {get config(){return config;},cleanup,calls,errors};
}
test('Google widget binds company client and nonce and disables automatic sign-in',async()=>{
 const w=widget();await flush();assert.equal(w.config.client_id,'company-client');assert.equal(w.config.nonce,'server-nonce');assert.equal(w.config.auto_select,false);assert.equal(w.config.ux_mode,'popup');w.cleanup();
});
test('duplicate identity callbacks produce only one completion',async()=>{
 const w=widget();await flush();w.config.callback({credential:'proof'});w.config.callback({credential:'replayed'});await flush();assert.deepEqual(w.calls,['proof']);w.cleanup();
});
test('cancelled component ignores late Google credentials',async()=>{
 const w=widget();await flush();w.cleanup();w.config.callback({credential:'late'});await flush();assert.equal(w.calls.length,0);
});
test('expired challenge cannot initialize Google sign-in',async()=>{
 const w=widget({expired:true});await flush();assert.equal(w.config,undefined);assert.match(w.errors[0],/expired/);
});
test('completion failure reports safe retry text without transport details',async()=>{
 const w=widget({fail:true});await flush();w.config.callback({credential:'proof'});await flush();assert.equal(w.errors.length,1);assert.doesNotMatch(w.errors[0],/sensitive transport/);w.cleanup();
});
