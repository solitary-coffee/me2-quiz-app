// 存在しない /api/ の URL は、トップページの HTML ではなく 404 を返す（廃止した share・github を含む）。
export function onRequest() {
  return new Response(JSON.stringify({ error: 'not found' }), {
    status: 404,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
