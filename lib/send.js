export async function send(res, fn) {
  try {
    const body = await fn();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    // 순위는 주 1회 바뀐다. CDN에 6시간 저장해 GenRank 호출을 줄인다.
    res.setHeader('Cache-Control', body.mock ? 'no-store' : 'public, s-maxage=21600, stale-while-revalidate=86400');
    res.end(JSON.stringify(body));
  } catch (e) {
    res.statusCode = e.status && e.status < 500 ? e.status : 502;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: e.message, code: e.code || null }));
  }
}
