import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { onRequestPost as authPost } from '../functions/api/auth.js';
import { onRequestPost as devPost } from '../functions/api/dev-auth.js';

const kv = () => {
  const m = new Map();
  return {
    m,
    async get(k, type) { if (!m.has(k)) return null; const v = m.get(k); return type === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { m.delete(k); },
  };
};
const req = (path, body, ip = '203.0.113.5') => new Request(`https://example.com${path}`, {
  method: 'POST', headers: { 'content-type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify(body),
});
const login = (env, loginId, password, ip) => authPost({ request: req('/api/auth', { action: 'login', loginId, password }, ip), env });
const PEPPER = 'test-pepper-0123456789abcdef';

test('Secret なしの登録は v3（既定値）で、ログインできる', async () => {
  const env = { ME2_PROGRESS: kv() };
  const r = await authPost({ request: req('/api/auth', { action: 'register', loginId: 'alice', password: 'pass-word-1' }), env });
  assert.equal(r.status, 200);
  assert.equal(JSON.parse(env.ME2_PROGRESS.m.get('account:alice')).passwordVersion, 3);
  assert.equal((await login(env, 'alice', 'pass-word-1')).status, 200);
});

test('Secret を設定すると v3 の利用者はログイン成功時に v4 へ移り、その後もログインできる', async () => {
  const store = kv();
  await authPost({ request: req('/api/auth', { action: 'register', loginId: 'bob', password: 'pass-word-2' }), env: { ME2_PROGRESS: store } });
  const env = { ME2_PROGRESS: store, ME2_AUTH_PEPPER: PEPPER };
  assert.equal((await login(env, 'bob', 'pass-word-2')).status, 200);
  const acc = JSON.parse(store.m.get('account:bob'));
  assert.equal(acc.passwordVersion, 4);
  assert.ok(acc.passwordHashV4);
  assert.equal(acc.passwordHashV3, undefined);
  assert.equal((await login(env, 'bob', 'pass-word-2')).status, 200);
  assert.equal((await login(env, 'bob', 'wrong-pass-2')).status, 401);
  // Secret を失うと v4 は照合できないので 503（誤った 401 にしない）
  assert.equal((await login({ ME2_PROGRESS: store }, 'bob', 'pass-word-2')).status, 503);
});

test('旧 SHA-256 形式（v1）も照合でき、v4 へ移る', async () => {
  const store = kv();
  const h = createHash('sha256').update('carol:pass-word-3:me2-default-pepper-change-me').digest('hex');
  store.m.set('account:carol', JSON.stringify({ loginId: 'carol', displayName: 'carol', passwordHash: h }));
  const env = { ME2_PROGRESS: store, ME2_AUTH_PEPPER: PEPPER };
  assert.equal((await login(env, 'carol', 'pass-word-3')).status, 200);
  const acc = JSON.parse(store.m.get('account:carol'));
  assert.equal(acc.passwordVersion, 4);
  assert.equal(acc.passwordHash, undefined);
});

test('同じ接続元から 10 回失敗すると、正しいパスワードでも 429', async () => {
  const env = { ME2_PROGRESS: kv(), ME2_AUTH_PEPPER: PEPPER };
  await authPost({ request: req('/api/auth', { action: 'register', loginId: 'dave', password: 'pass-word-4' }), env });
  for (let i = 0; i < 10; i++) assert.equal((await login(env, 'dave', 'bad-pass-' + i)).status, 401);
  const r = await login(env, 'dave', 'pass-word-4');
  assert.equal(r.status, 429);
  assert.equal(r.headers.get('retry-after'), '900');
  // 別の接続元・別の ID には影響しない
  assert.equal((await login(env, 'dave', 'pass-word-4', '198.51.100.7')).status, 200);
});

test('同じ ID への失敗が 20 回を超えると、接続元が変わっても 429', async () => {
  const env = { ME2_PROGRESS: kv(), ME2_AUTH_PEPPER: PEPPER };
  await authPost({ request: req('/api/auth', { action: 'register', loginId: 'erin', password: 'pass-word-5' }), env });
  for (let i = 0; i < 20; i++) await login(env, 'erin', 'bad-pass-x', `192.0.2.${i}`);
  assert.equal((await login(env, 'erin', 'pass-word-5', '192.0.2.200')).status, 429);
});

test('開発者ログインは 5 回失敗で 429、それまでは正しい値で 200', async () => {
  const env = { ME2_PROGRESS: kv(), ME2_DEV_ID: 'devuser', ME2_DEV_PASSWORD: 'dev-pass-123' };
  const dev = (id, password) => devPost({ request: req('/api/dev-auth', { action: 'login', id, password }), env });
  assert.equal((await dev('devuser', 'dev-pass-123')).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await dev('devuser', 'wrong-pass-' + i)).status, 401);
  assert.equal((await dev('devuser', 'dev-pass-123')).status, 429);
});
