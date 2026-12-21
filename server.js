// 내 컴퓨터에서 돌려 보는 작은 서버. 배포(Vercel)에서는 api/ 폴더의 함수가 같은 일을 한다.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import categories from './api/categories.js';
import race from './api/race.js';

const PUB = join(import.meta.dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
const PORT = process.env.PORT || 4173;

http.createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/categories') return categories(req, res);
  if (path === '/api/race') return race(req, res);
  const file = normalize(join(PUB, path === '/' ? 'index.html' : path));
  if (!file.startsWith(PUB)) { res.statusCode = 403; return res.end(); }
  try {
    const buf = await readFile(file);
    res.setHeader('Content-Type', TYPES[extname(file)] || 'application/octet-stream');
    res.end(buf);
  } catch { res.statusCode = 404; res.end('not found'); }
}).listen(PORT, () => console.log(`http://localhost:${PORT}  (API 키 ${process.env.GENRANK_API_KEY ? '있음' : '없음: 예시 데이터'})`));
