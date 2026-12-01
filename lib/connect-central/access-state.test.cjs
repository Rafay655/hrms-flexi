const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require(process.env.TYPESCRIPT_COMPILER_PATH || 'typescript');
const loaded={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(__dirname+'/access-state.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports:loaded});
const {reconcilePermissionDraft,savePermissionDrafts}=loaded;
const map=(roles)=>new Map(Object.entries(roles).map(([name,permissions])=>[name,new Set(permissions)]));
test('fresh roles populate immediately and deleted roles do not remain as editable ghosts',()=>{
  const result=reconcilePermissionDraft(map({old:['view']}),map({old:['view']}),[{name:'new',permissions:['edit']}]);
  assert.equal(result.current.has('old'),false);assert.deepEqual([...result.current.get('new')],['edit']);
});
test('background refresh preserves local edits and unrelated server permission changes',()=>{
  const result=reconcilePermissionDraft(map({hr:['local']}),map({hr:['removed']}),[{name:'hr',permissions:['removed','server']}]);
  assert.deepEqual([...result.current.get('hr')].sort(),['local','server']);
  assert.deepEqual([...result.baseline.get('hr')].sort(),['removed','server']);
});
test('partial save reports each acknowledged role and each failed role separately',async()=>{
  const result=await savePermissionDrafts([{name:'saved',permissions:['view']},{name:'failed',permissions:['edit']}],async request=>{if(request.role==='failed')throw Error('Forbidden');return {permissions:request.permissions};});
  assert.equal(result.saved.length,1);assert.equal(result.saved[0].role,'saved');assert.equal(result.failed.length,1);assert.equal(result.failed[0].role,'failed');
});
test('save does not report success before every requested role settles',async()=>{
  let release;let settled=false;
  const pending=savePermissionDrafts([{name:'hr',permissions:['view']}],()=>new Promise(resolve=>{release=()=>resolve({permissions:['view']});})).then(result=>{settled=true;return result;});
  await Promise.resolve();assert.equal(settled,false);release();assert.equal((await pending).saved.length,1);
});
test('missing server confirmation remains a failure rather than a false saved state',async()=>{
  const result=await savePermissionDrafts([{name:'hr',permissions:['view']}],async()=>({}));
  assert.equal(result.saved.length,0);assert.equal(result.failed.length,1);
});
