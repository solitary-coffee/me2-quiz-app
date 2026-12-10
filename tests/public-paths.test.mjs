import test from 'node:test';
import assert from 'node:assert/strict';
import { isPublicPath, notFoundResponse } from '../functions/_shared/public-paths.js';

test('サイトの表示に必要なパスは公開する', () => {
  for (const p of ['/', '/index.html', '/CHANGELOG.md', '/robots.txt', '/sitemap.xml', '/api/progress',
    '/Date/Ques/exams_index.json', '/Date/img/46/46_am_p01.jpg', '/assets/mobile.css', '/dev-question-review.html', '/ce/']) {
    assert.equal(isPublicPath(p), true, p);
  }
});

test('内部ファイルは公開しない', () => {
  for (const p of ['/README.md', '/wrangler.toml', '/package.json', '/tests/maintenance.test.mjs', '/functions/api/auth.js',
    '/src/worker.js', '/User_deta/progress_sample.json', '/question_data_audit.json', '/app_script_check.js',
    '/VERSION.json', '/MAINTENANCE.md', '/.git/config', '/Date/../wrangler.toml']) {
    assert.equal(isPublicPath(p), false, p);
  }
});

test('非公開のパスは本文なしの 404', async () => {
  const r = notFoundResponse(new Request('https://example.com/README.md'));
  assert.equal(r.status, 404);
  assert.equal(r.headers.get('cache-control'), 'no-store');
});
