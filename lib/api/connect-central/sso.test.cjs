const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');
function load(api){
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(path.join(__dirname,'sso.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,require:name=>{assert.equal(name,'@/lib/api');return {api};}});return exports;
}
test('employee connections use the self-service endpoint rather than admin configuration',async()=>{
 const expected={providers:[],mfa_enabled:false};const s=load({get:async url=>{assert.equal(url,'/connect-central/sso/connections');return {data:{data:expected}};}});
 assert.equal(await s.getSsoConnections(),expected);
});
test('link start sends configuration and local MFA proof without an email matching condition',async()=>{
 const s=load({post:async(url,body)=>{assert.equal(url,'/connect-central/sso/google/start');assert.deepEqual(JSON.parse(JSON.stringify(body)),{configuration_uuid:'config',password:'test-password',recovery_code:'test-recovery'});return {data:{data:{challenge_uuid:'challenge'}}};}});
 assert.equal((await s.startGoogleLink('config',{password:'test-password',recovery_code:'test-recovery'})).challenge_uuid,'challenge');
});
test('link completion sends credential only in the POST body',async()=>{
 const s=load({post:async(url,body)=>{assert.equal(url,'/connect-central/sso/google/complete');assert.equal(body.credential,'test-proof');assert.equal(body.challenge_uuid,'one-use');}});
 await s.completeGoogleLink('one-use','test-proof');
});
test('disconnect uses DELETE body with password and factor proof',async()=>{
 const s=load({delete:async(url,options)=>{assert.equal(url,'/connect-central/sso/google/connection');assert.equal(options.data.password,'local');assert.equal(options.data.code,'123456');}});
 await s.disconnectGoogle({password:'local',code:'123456'});
});
test('Google login forwards browser binding and preserves MFA flags',async()=>{
 const result={token:'limited-test-token',requires_2fa:true,'2fa_setup_required':false,user:{id:'employee'}};
 const s=load({post:async(url,body)=>{
  if(url.endsWith('/start')){assert.equal(body.company_uuid,'company');return {data:{data:{challenge_uuid:'challenge',browser_secret:'browser',nonce:'nonce',client_id:'client',expires_at:'expiry'}}};}
  assert.equal(url,'/auth/sso/google/complete');assert.deepEqual(JSON.parse(JSON.stringify(body)),{challenge_uuid:'challenge',browser_secret:'browser',credential:'test-proof'});return {data:{data:result}};
 }});
 assert.equal(await s.completeGoogleLogin(await s.startGoogleLogin('company'),'test-proof'),result);
});
test('provider rejection remains a rejected completion',async()=>{
 const rejected=new Error('Rejected');const s=load({post:async()=>{throw rejected;}});
 await assert.rejects(()=>s.completeGoogleLink('challenge','test-proof'),e=>e===rejected);
});
