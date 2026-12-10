// 公開してよいパスの一覧。出力フォルダがリポジトリ直下のため、
// README・wrangler.toml・tests などの内部ファイルはここで 404 にする。
const PUBLIC_FILES = new Set([
  '/',
  '/index.html',
  '/index',
  '/CHANGELOG.md',
  '/robots.txt',
  '/sitemap.xml',
  '/favicon.ico',
  '/dev-question-review.html',
  '/dev-question-review',
  '/ce',
  '/ce/'
]);
const PUBLIC_PREFIXES = ['/api/', '/Date/', '/assets/'];

export function isPublicPath(pathname) {
  const path = String(pathname || '/');
  if (PUBLIC_FILES.has(path)) return true;
  if (path.includes('..')) return false;
  return PUBLIC_PREFIXES.some(prefix => path.startsWith(prefix));
}

export function notFoundResponse(request) {
  return new Response(request.method === 'HEAD' ? null : 'Not Found', {
    status: 404,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff'
    }
  });
}
