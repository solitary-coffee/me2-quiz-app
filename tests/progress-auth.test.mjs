import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/progress.js';

const kv = () => { const m = new Map(); return { async get(k){ return m.has(k) ? JSON.parse(m.get(k)) : null; }, async put(k,v){ m.set(k,v); }, async delete(k){ m.delete(k); }, async list(){ return { keys: [] }; } }; };
const forged = 'x.' + Buffer.from(JSON.stringify({ email: 'victim@example.invalid' })).toString('base64url') + '.y';

test('署名のない Access JWT では認証されない', async () => {
  const req = new Request('https://example.com/api/progress', { headers: { 'Cf-Access-Jwt-Assertion': forged, 'Cf-Access-Authenticated-User-Email': 'victim@example.invalid' } });
  const res = await onRequestGet({ request: req, env: { ME2_PROGRESS: kv() } });
  assert.equal(res.status, 401);
});

const guest = { 'X-ME2-Guest-Id': 'guest-abcdef12', 'X-ME2-Guest-Token': 'token-1234567890', 'content-type': 'application/json' };
test('許可していない種類の保存は 400', async () => {
  const req = new Request('https://example.com/api/progress', { method: 'POST', headers: guest, body: JSON.stringify({ type: 'anything', examId: '39', part: 'am', data: {} }) });
  assert.equal((await onRequestPost({ request: req, env: { ME2_PROGRESS: kv() } })).status, 400);
});
test('大きすぎる保存は 413、通常の保存は 200', async () => {
  const env = { ME2_PROGRESS: kv() };
  const big = new Request('https://example.com/api/progress', { method: 'POST', headers: guest, body: JSON.stringify({ type: 'state', examId: '39', part: 'am', data: 'x'.repeat(300 * 1024) }) });
  assert.equal((await onRequestPost({ request: big, env })).status, 413);
  const ok = new Request('https://example.com/api/progress', { method: 'POST', headers: guest, body: JSON.stringify({ type: 'state', examId: '39', part: 'am', data: { index: 1 } }) });
  assert.equal((await onRequestPost({ request: ok, env })).status, 200);
});
