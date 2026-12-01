const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require(process.env.TYPESCRIPT_COMPILER_PATH || 'typescript');

function load(file, api = {}) {
  const source = fs.readFileSync(path.resolve(__dirname, file), 'utf8');
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(output, { exports, require: name => {
    if (name === '@/lib/api') return { api };
    if (name === '@/lib/error-toast') return { showApiError: () => assert.fail('Unexpected toast') };
    if (name === '@tanstack/react-query') return {};
    if (name === 'react-hot-toast') return { toast: {} };
    assert.fail('Unexpected dependency: ' + name);
  } });
  return exports;
}

test('MFA disable sends password and exactly the selected authenticator proof', async () => {
  let sent;
  const auth = load('auth.ts', { delete: async (...args) => { sent = args; } });
  await auth.disable2FA({ password: 'disposable-only', code: '123456' });
  assert.equal(sent[0], '/connect-central/2fa/disable');
  assert.equal(JSON.stringify(sent[1]), JSON.stringify({ data: { password: 'disposable-only', code: '123456' } }));
});

test('MFA disable supports recovery proof without an empty authenticator field', async () => {
  let body;
  const auth = load('auth.ts', { delete: async (_, options) => { body = options.data; } });
  await auth.disable2FA({ password: 'disposable-only', recovery_code: 'recovery-qa' });
  assert.equal(body.recovery_code, 'recovery-qa');
  assert.equal('code' in body, false);
});

test('regeneration forwards proof and exposes new recovery codes for one-time display', async () => {
  let sent;
  const auth = load('auth.ts', { post: async (...args) => { sent = args; return { data: { data: { codes: ['one', 'two'] } } }; } });
  const result = await auth.regenerateRecoveryCodes({ password: 'disposable-only', code: '123456' });
  assert.equal(sent[0], '/connect-central/2fa/recovery-codes/regenerate');
  assert.equal(sent[1].code, '123456');
  assert.equal(result.count, 2);
  assert.equal(result.plain_codes.join(','), 'one,two');
});

test('API proof failures propagate to the open dialog instead of becoming a success', async () => {
  const denied = Object.assign(new Error('Proof rejected'), { response: { status: 422 } });
  const auth = load('auth.ts', { post: async () => { throw denied; } });
  await assert.rejects(() => auth.regenerateRecoveryCodes({ password: 'wrong', code: '123456' }), error => error === denied);
});

test('voluntary enrollment keeps the existing full token when the API returns null', () => {
  const { resolveMfaAuth } = load('../../connect-central/mfa-session.ts');
  const user = { id: 'qa-user' };
  const auth = resolveMfaAuth({ token: null, user }, 'existing-full-session');
  assert.equal(auth.token, 'existing-full-session');
  assert.equal(auth.user, user);
});

test('forced enrollment and login verification reject a missing replacement token', () => {
  const { resolveMfaAuth } = load('../../connect-central/mfa-session.ts');
  assert.throws(() => resolveMfaAuth({ token: null, user: { id: 'qa-user' } }), /valid session/);
  assert.throws(() => resolveMfaAuth({ token: '', user: { id: 'qa-user' } }, 'existing'), /valid session/);
  assert.throws(() => resolveMfaAuth({ token: 'new', user: null }), /valid session/);
});

test('successful MFA login uses the newly issued full token', () => {
  const { resolveMfaAuth } = load('../../connect-central/mfa-session.ts');
  assert.equal(resolveMfaAuth({ token: 'new-full-session', user: { id: 'qa-user' } }, 'old').token, 'new-full-session');
});

test('confirmation preserves the nullable-token response and returned recovery codes', async () => {
  const auth = load('auth.ts', { post: async () => ({ data: { data: { token: null, user: { id: 'qa-user' }, recovery_codes: ['once'] } } }) });
  const result = await auth.confirm2FA('123456');
  assert.equal(result.token, null);
  assert.equal(result.recovery_codes[0], 'once');
});

test('role metadata requests omit permissions and use the target role identifier', async () => {
  let sent;
  const access = load('access.ts', { put: async (...args) => { sent = args; return { data: { data: { id: 9 } } }; } });
  await access.updateRole({ id: 9, display_name: 'QA reviewer', description: 'Metadata only' });
  assert.equal(sent[0], '/connect-central/access/roles/9');
  assert.equal(sent[1].description, 'Metadata only');
  assert.equal('permissions' in sent[1], false);
  assert.equal('id' in sent[1], false);
});

test('permission sync accepts the actual applied-count envelope and reads persisted grants before success', async () => {
  const calls=[];
  const access=load('access.ts',{
    put:async(url)=>{calls.push(url);return {data:{data:{applied:0,changes:{added:[],removed:['view-users']}}}};},
    get:async(url)=>{calls.push(url);return {data:{data:{roles:[{name:'qa-reader',permissions:[]}]}}};}
  });
  const role=await access.updateRolePermissions({role:'qa-reader',permissions:[]});
  assert.deepEqual(calls,['/connect-central/access/permissions-sync','/connect-central/access/matrix']);
  assert.equal(role.permissions.length,0);
});

test('an applied write with a failed verification read remains unconfirmed',async()=>{
  const failure=new Error('Read unavailable');
  const access=load('access.ts',{put:async()=>({data:{data:{applied:0}}}),get:async()=>{throw failure;}});
  await assert.rejects(()=>access.updateRolePermissions({role:'qa-reader',permissions:[]}),error=>error===failure);
});

test('a concurrent grant change is reported instead of confirming a different result',async()=>{
  const access=load('access.ts',{put:async()=>({data:{data:{applied:1}}}),get:async()=>({data:{data:{roles:[{name:'qa-reader',permissions:['different-grant']}]}}})});
  await assert.rejects(()=>access.updateRolePermissions({role:'qa-reader',permissions:['view-users']}),/could not be confirmed/);
});

test('a malformed permission acknowledgement does not become a saved state',async()=>{
  const access=load('access.ts',{put:async()=>({data:{data:{}}}),get:async()=>assert.fail('Unexpected confirmation read')});
  await assert.rejects(()=>access.updateRolePermissions({role:'qa-reader',permissions:[]}),/not acknowledged/);
});
