// ログイン失敗の回数制限（総当たり対策）。
// 失敗したときだけ KV に回数を書き、一定回数を超えた接続元・ID からの試行を 429 で止める。
// KV は結果整合のため厳密な回数ではないが、総当たりの速度を大きく落とせる。
export const AUTH_FAIL_WINDOW_SECONDS = 15 * 60;

function clientIp(request) {
  return String(request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown')
    .split(',')[0].trim().slice(0, 64) || 'unknown';
}

function failKeys(scope, request, loginId) {
  const keys = [`authfail:${scope}:ip:${clientIp(request)}`];
  if (loginId) keys.push(`authfail:${scope}:id:${String(loginId).slice(0, 64)}`);
  return keys;
}

async function readCount(kv, key) {
  const v = await kv.get(key);
  const n = Number.parseInt(v || '0', 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// limits: { ip: 接続元ごとの上限, id: ID ごとの上限 }
export async function authLimited(kv, scope, request, loginId, limits) {
  const keys = failKeys(scope, request, loginId);
  const caps = [limits.ip, limits.id];
  for (let i = 0; i < keys.length; i++) {
    if ((await readCount(kv, keys[i])) >= caps[i]) return true;
  }
  return false;
}

export async function recordAuthFailure(kv, scope, request, loginId) {
  for (const key of failKeys(scope, request, loginId)) {
    const n = await readCount(kv, key);
    await kv.put(key, String(n + 1), { expirationTtl: AUTH_FAIL_WINDOW_SECONDS });
  }
}

export function tooManyAttempts(json) {
  return json(
    { error: 'ログインの失敗が続いたため、しばらく受け付けを止めています。15分ほど待ってから試してください。' },
    { status: 429, headers: { 'retry-after': String(AUTH_FAIL_WINDOW_SECONDS) } }
  );
}

// 文字列を時間が一定になるように比較する（長さの違いも同じ手順で扱う）。
export async function timingSafeEqualText(a, b) {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(String(a ?? ''))),
    crypto.subtle.digest('SHA-256', enc.encode(String(b ?? ''))),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
