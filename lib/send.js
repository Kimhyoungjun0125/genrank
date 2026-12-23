const origin = (req) => `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers['x-forwarded-host'] || req.headers.host}`;
export const site = (req) => process.env.SITE_URL || origin(req);
export const query = (req) => new URL(req.url, 'http://x').searchParams;
// 순위는 주 1회 바뀐다. CDN에 6시간 저장해 GenRank 호출을 줄인다.
const CACHE = 'public, s-maxage=21600, stale-while-revalidate=86400';

export function write(res, status, type, body, cache = 'no-store') {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.setHeader('Cache-Control', cache);
  // 에이전트와 다른 사이트의 스크립트가 읽을 수 있게 한다. 쓰기 기능과 로그인 정보가 없는 공개 읽기 전용이다.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.end(body);
}

export async function send(res, fn, { type = 'application/json; charset=utf-8', onError } = {}) {
  try {
    const body = await fn();
    const mock = typeof body === 'object' ? body.mock : false;
    write(res, 200, type, typeof body === 'string' ? body : JSON.stringify(body), mock ? 'no-store' : CACHE);
  } catch (e) {
    const status = e.status && e.status < 500 ? e.status : 502;
    if (onError) return write(res, status, type, onError(status, e.message));
    write(res, status, 'application/json; charset=utf-8', JSON.stringify({ error: e.message, code: e.code || null }));
  }
}

export async function readBody(req, limit = 20000) {
  if (req.body !== undefined) return typeof req.body === 'string' ? req.body : JSON.stringify(req.body); // Vercel이 미리 읽어 준 경우
  let s = '';
  for await (const c of req) { s += c; if (s.length > limit) { const e = new Error('본문이 너무 깁니다.'); e.status = 413; throw e; } }
  return s;
}
