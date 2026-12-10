import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet, onRequestPost } from '../functions/api/progress.js';

const kv = (opts = {}) => {
  const m = new Map();
  return {
    m,
    async get(k, t) { if (!m.has(k)) return null; const v = m.get(k); return t === 'json' ? JSON.parse(v) : v; },
    async put(k, v) { m.set(k, v); },
    async delete(k) { if (opts.failDelete) throw new Error('delete failed'); m.delete(k); },
    async list({ prefix }) { return { keys: [...m.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })) }; },
  };
};
const headers = { 'X-ME2-Guest-Id': 'guest-abcdef12', 'X-ME2-Guest-Token': 'token-1234567890', 'content-type': 'application/json' };
const post = (env, body) => onRequestPost({ request: new Request('https://example.com/api/progress', { method: 'POST', headers, body: JSON.stringify(body) }), env });
const history = async env => (await (await onRequestGet({ request: new Request('https://example.com/api/progress?type=history&examId=39&part=am', { headers }), env })).json()).data;
const attempt = (id, t) => ({ attemptId: id, examId: '39', part: 'am', startedAt: t, completedAt: t, finished: true, answers: [1, 2], correct: 1 });

test('重複整理のあとも、残すべき履歴は消えない', async () => {
  const env = { ME2_PROGRESS: kv() };
  await post(env, { type: 'attempt', examId: '39', part: 'am', data: attempt('a1', '2026-12-01T00:00:00Z') });
  await post(env, { type: 'attempt', examId: '39', part: 'am', data: attempt('a2', '2026-12-02T00:00:00Z') });
  const before = (await history(env)).length;
  const r = await post(env, { type: 'historyDedupe', examId: '39', part: 'am' });
  assert.equal(r.status, 200);
  assert.equal((await history(env)).length, before);
});

test('書き戻しの途中で失敗しても、履歴は消えない', async () => {
  const store = kv();
  const env = { ME2_PROGRESS: store };
  await post(env, { type: 'attempt', examId: '39', part: 'am', data: attempt('b1', '2026-12-03T00:00:00Z') });
  const before = (await history(env)).length;
  const failing = { ME2_PROGRESS: { get: store.get, list: store.list, delete: store.delete, async put() { throw new Error('put failed'); } } };
  await post(failing, { type: 'historyDedupe', examId: '39', part: 'am' }).catch(() => {});
  assert.equal((await history(env)).length, before);
});
