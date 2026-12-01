const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH||'typescript');
function load(file,api){
 const exports={};
 const source=ts.transpileModule(fs.readFileSync(path.join(__dirname,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(source,{exports,require:name=>{assert.equal(name,'@/lib/api');return {api};}});return exports;
}
test('company sessions preserve server pagination and send filters for the whole result set',async()=>{
 const meta={current_page:2,last_page:5,per_page:10,total:49};
 const s=load('sessions.ts',{get:async(url,options)=>{
  assert.equal(url,'/connect-central/company-sessions');assert.equal(options.params.page,2);assert.equal(options.params.search,'198.51.100');assert.equal(options.params.role,'company-reviewer');
  return {data:{data:[{uuid:'page-two'}],meta}};
 }});
 const page=await s.getCompanySessions({page:2,search:'198.51.100',role:'company-reviewer'});
 assert.equal(page.meta,meta);assert.equal(page.data[0].uuid,'page-two');
});
test('an empty session page keeps zero total rather than inventing a row count',async()=>{
 const s=load('sessions.ts',{get:async()=>({data:{data:[],meta:{current_page:1,last_page:1,per_page:10,total:0}}})});
 const page=await s.getCompanySessions();assert.equal(page.meta.total,0);assert.equal(page.data.length,0);
});
test('missing pagination is a contract error rather than a silently complete first page',async()=>{
 const s=load('sessions.ts',{get:async()=>({data:{data:[{uuid:'incomplete'}]}})});
 await assert.rejects(()=>s.getCompanySessions(),/pagination/);
});
test('company policy creation calls the real POST endpoint',async()=>{
 const payload={role:'company-reviewer',session_timeout_minutes:30,max_concurrent_sessions:2,require_mfa:true};
 const p=load('policies.ts',{post:async(url,body)=>{assert.equal(url,'/connect-central/session-policies');assert.equal(body,payload);return {data:{data:{...body,uuid:'persisted'}}};}});
 assert.equal((await p.createSessionPolicy(payload)).uuid,'persisted');
});
test('policy creation rejection remains a failure for the open editor',async()=>{
 const error=new Error('Role already configured');const p=load('policies.ts',{post:async()=>{throw error;}});
 await assert.rejects(()=>p.createSessionPolicy({}),e=>e===error);
});
test('LDAP status does not infer completion from an old timestamp',async()=>{
 const p=load('oauth.ts',{get:async url=>{assert.equal(url,'/connect-central/oauth/provider/sync-status');return {data:{data:{status:'idle',last_run_at:'2026-10-01T00:00:00Z',users_synced:0,error:null}}};}});
 assert.equal((await p.syncStatusLdap('provider')).status,'idle');
});
test('LDAP status preserves actual completed state and persisted counts',async()=>{
 const p=load('oauth.ts',{get:async()=>({data:{data:{status:'completed',last_run_at:'2026-10-29T00:00:00Z',users_synced:23,error:null}}})});
 const state=await p.syncStatusLdap('provider');assert.equal(state.status,'completed');assert.equal(state.synced_users,23);
});
test('LDAP queue acknowledgement remains explicit',async()=>{
 const p=load('oauth.ts',{post:async url=>{assert.equal(url,'/connect-central/oauth/provider/sync');return {data:{data:{queued:true}}};}});
 assert.equal((await p.syncLdap('provider')).queued,true);
});
