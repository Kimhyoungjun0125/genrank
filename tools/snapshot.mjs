// 이번 주에 순위가 크게 움직인 카테고리를 찾아 public/data/hot.json 에 적는다.
//   node --env-file=.env tools/snapshot.mjs
// 카테고리마다 순위를 한 번씩 읽으므로(약 140번) 일주일에 한 번만 돌린다. 분당 한도를 넘지 않게 천천히 부른다.
// 적어 두는 것은 "무슨 일이 있었나" 한 줄과 상위 세 곳뿐이고, 순위 전체를 옮겨 싣지 않는다.
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { josa } from '../public/brief.js';

const BASE = 'https://www.genrank.com/api/v2';
const H = { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(path) {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(BASE + path, { headers: H });
    if (r.status === 429 || r.status === 503) { await sleep((+r.headers.get('retry-after') || 30) * 1000 + 500); continue; }
    if (!r.ok) throw new Error(`${path} ${r.status}`);
    return r.json();
  }
  throw new Error(`${path} 계속 거절됨`);
}
if (!process.env.GENRANK_API_KEY) { console.error('GENRANK_API_KEY 가 없습니다.'); process.exit(1); }

const cats = (await get('/categories?language=ko')).categories.filter((c) => c.level === 2 && c.brands >= 10 && !/politic/.test(c.key)); // 정치인 순위는 주제 추천에서 뺀다
const out = [];
let week = null;
for (const [i, c] of cats.entries()) {
  try {
    const d = await get(`/categories/${encodeURIComponent(c.key)}/rankings?language=ko&limit=10`);
    week = d.week_start;
    const R = d.rankings || [];
    if (R.length < 3 || !d.previous_week) continue;
    const top = R[0];
    const mover = R.filter((r) => r.previous_rank != null).sort((a, b) => (b.previous_rank - b.rank) - (a.previous_rank - a.rank))[0];
    const gain = mover ? mover.previous_rank - mover.rank : 0;
    const fresh = R.find((r) => r.previous_rank == null && r.rank <= 5);
    let kind, line, heat;
    if (top.previous_rank != null && top.previous_rank !== 1) {
      const old = R.find((r) => r.previous_rank === 1);
      kind = '1위 교체'; heat = 100 + (top.previous_rank - 1) * 5;
      line = `${top.name}, 지난주 ${top.previous_rank}위에서 1위로.${old ? ` 지난주 1위 ${josa(old.name, '은', '는')} ${old.rank}위.` : ''}`;
    } else if (gain >= 3) { kind = '급상승'; heat = 40 + gain * 8; line = `${mover.name}, 한 주 만에 ${mover.previous_rank}위에서 ${mover.rank}위로.`; }
    else if (fresh) { kind = '새로 들어옴'; heat = 45 - fresh.rank * 3; line = `${fresh.name}, 지난주 순위에 없다가 ${fresh.rank}위.`; }
    else continue;
    out.push({ key: c.key, name: c.name_ko, people: c.key.startsWith('people'), kind, line, heat, top3: R.slice(0, 3).map((r) => r.name) });
  } catch (e) { console.error(c.key, e.message); }
  if (i % 20 === 19) console.log(`${i + 1}/${cats.length}`);
  await sleep(2300); // 분당 26번쯤
}
out.sort((a, b) => b.heat - a.heat);
await writeFile(join(import.meta.dirname, '../public/data/hot.json'), JSON.stringify({ week, made: new Date().toISOString(), scanned: cats.length, source: 'https://www.genrank.com', hot: out.slice(0, 36) }, null, 1));
console.log(`${out.length}개 가운데 ${Math.min(36, out.length)}개를 적었습니다. 주: ${week}`);
