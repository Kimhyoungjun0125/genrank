// 내 컴퓨터에서 돌려 보는 작은 서버. 배포(Vercel)에서는 api/ 폴더의 함수와 vercel.json 의 주소 규칙이 같은 일을 한다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PUB = join(import.meta.dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.m4a': 'audio/mp4' };
const PORT = process.env.PORT || 4173;
const API = ['brief', 'categories', 'check', 'hot', 'llms', 'mcp', 'page', 'race', 'sitemap'];
const fns = Object.fromEntries(await Promise.all(API.map(async (n) => [n, (await import(`./api/${n}.js`)).default])));
// vercel.json 의 rewrites 와 같은 규칙
const rewrite = (path) => {
  if (path === '/') return ['page', ''];
  const c = path.match(/^\/c\/([a-z0-9-]+)$/);
  if (c) return ['page', `key=${c[1]}`];
  if (path === '/llms.txt') return ['llms', ''];
  if (path === '/sitemap.xml') return ['sitemap', ''];
  const a = path.match(/^\/api\/([a-z]+)$/);
  return a && fns[a[1]] ? [a[1], null] : null;
};

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const hit = rewrite(u.pathname);
  if (hit) {
    if (hit[1] != null) req.url = `/api/${hit[0]}?${hit[1]}`;
    return fns[hit[0]](req, res);
  }
  const file = normalize(join(PUB, u.pathname));
  if (!file.startsWith(PUB)) { res.statusCode = 403; return res.end(); }
  try {
    const buf = await readFile(file);
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(buf);
  } catch { res.statusCode = 404; res.end('not found'); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}  (API 키 ${process.env.GENRANK_API_KEY ? '있음' : '없음: 예시 데이터'})`));
