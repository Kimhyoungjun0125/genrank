// GenRank.com API v2 를 서버에서만 부른다. 키(GENRANK_API_KEY)는 브라우저로 나가지 않는다.
// 순위는 주 1회 바뀌므로 응답을 6시간 저장해 호출 수를 아낀다.
import { mockCategories, mockRace } from './mock.js';

const BASE = 'https://www.genrank.com/api/v2';
const TTL = 6 * 60 * 60 * 1000;
const RUNNERS = 6;
const cache = new Map();

export const hasKey = () => Boolean(process.env.GENRANK_API_KEY);

async function call(path) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const r = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` },
  });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    const e = new Error(body.error || `GenRank API ${r.status}`);
    e.status = r.status;
    e.code = body.code;
    if (hit) return hit.v; // 한도 초과 등: 저장해 둔 지난 응답으로 버틴다
    throw e;
  }
  const v = await r.json();
  cache.set(path, { t: Date.now(), v });
  return v;
}

export async function categories() {
  if (!hasKey()) return { mock: true, categories: mockCategories() };
  const d = await call('/categories?language=ko');
  return {
    mock: false,
    categories: d.categories
      // 사람을 선수로 세우지 않는다(인물 카테고리 제외). 좁은 카테고리부터 보여 준다.
      .filter((c) => c.brands >= 3 && !c.key.startsWith('people'))
      .sort((x, y) => y.level - x.level)
      .map((c) => ({ key: c.key, name: c.name_ko, level: c.level, parent: c.parent_key, brands: c.brands })),
  };
}

export async function race(key) {
  if (!/^[a-z0-9-]{2,80}$/.test(key || '')) {
    const e = new Error('카테고리 키가 올바르지 않습니다.');
    e.status = 400;
    throw e;
  }
  if (!hasKey()) return mockRace(key);
  const k = encodeURIComponent(key);
  const [rk, hs, mx] = await Promise.all([
    call(`/categories/${k}/rankings?language=ko&limit=${RUNNERS}`),
    call(`/categories/${k}/history?language=ko&weeks=8&top=10`),
    call(`/categories/${k}/matrix?language=ko&limit=${RUNNERS}`).catch(() => null),
  ]);
  const weeks = (hs.weeks || []).map((w) => w.week_start);
  const runners = (rk.rankings || []).slice(0, RUNNERS).map((r) => ({
    id: r.id,
    name: r.name,
    rank: r.rank,
    previous_rank: r.previous_rank ?? null,
    score: r.score,
    // 주차별 순위. 그 주에 10위 밖이면 null
    ranks: weeks.map((w) => (hs.points || []).find((p) => p.entity_id === r.id && p.week_start === w)?.rank ?? null),
  }));
  let surfaces = [];
  if (mx) {
    surfaces = (mx.surfaces || []).map((s) => ({
      name: s.name,
      mentions: Object.fromEntries(
        (mx.rows || []).map((row) => [row.id, row.cells.find((c) => c.model_id === s.model_id)?.mentions ?? 0]),
      ),
      trials: mx.rows?.[0]?.cells.find((c) => c.model_id === s.model_id)?.trials ?? 0,
    }));
  }
  return {
    mock: false,
    category: { key: rk.category.key, name: rk.category.name_ko },
    week_start: rk.week_start,
    previous_week: rk.previous_week ?? null,
    weeks,
    runners,
    surfaces,
    source: `https://www.genrank.com/ko-kr/c/${rk.category.key}`,
  };
}
