// GenRank.com API v2 를 서버에서만 부른다. 키(GENRANK_API_KEY)는 브라우저로 나가지 않는다.
// 순위는 주 1회 바뀌므로 응답을 6시간 저장해 호출 수를 아낀다.
import { mockCategories, mockRace } from './mock.js';

const BASE = 'https://www.genrank.com/api/v2';
const TTL = 6 * 60 * 60 * 1000;
const RUNNERS = 6;
const cache = new Map();
// 사람들이 부르는 서비스 이름. GenRank 공모전 안내가 쓰는 이름과 같다. 모르는 모델은 API가 준 이름 그대로 쓴다.
const SERVICE = [[/^openai\//, 'ChatGPT'], [/^anthropic\//, 'Claude'], [/naver-ai-overview/, '네이버 AI 브리핑'], [/naver-ai-mode/, '네이버 AI탭'], [/google-ai-overview/, '구글 AI 개요'], [/^google\//, 'Gemini']];
const service = (id, name) => SERVICE.find(([re]) => re.test(id))?.[1] || name;

export const hasKey = () => Boolean(process.env.GENRANK_API_KEY);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function call(path, again = true) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.t < TTL) return hit.v;
  const r = await fetch(BASE + path, {
    headers: { Authorization: `Bearer ${process.env.GENRANK_API_KEY}` },
  });
  if (!r.ok) {
    if (hit) return hit.v; // 한도 초과 등: 저장해 둔 지난 응답으로 버틴다
    const body = await r.json().catch(() => ({}));
    // 분당 한도에 걸리면 알려 준 만큼 기다렸다가 한 번만 다시 부른다. 바로 다시 부르면 그것도 한도에 센다.
    const wait = +r.headers.get('retry-after') || body.retry_after_seconds || 0;
    if (r.status === 429 && body.code === 'RATE_LIMITED' && again && wait <= 20) { await sleep(wait * 1000 + 300); return call(path, false); }
    const e = new Error(r.status === 429 ? '지금 찾는 사람이 많아 GenRank.com 호출 한도에 닿았습니다. 잠시 뒤에 다시 열어 주세요.' : body.error || `GenRank API ${r.status}`);
    e.status = r.status;
    e.code = body.code;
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
      .filter((c) => c.brands >= 3)
      .sort((x, y) => y.level - x.level)
      // people: 인물 카테고리. 경주 영상에서는 사람을 동물 선수로 세우지 않으려고 뺀다.
      .map((c) => ({ key: c.key, name: c.name_ko, level: c.level, parent: c.parent_key, brands: c.brands, people: c.key.startsWith('people'), leaders: (c.leaders || []).map((l) => l.name) })),
  };
}

const slim = (c, match) => ({ key: c.key, name: c.name_ko, level: c.level, parent: c.parent_key, brands: c.brands, people: c.key.startsWith('people'), leaders: (c.leaders || []).map((l) => l.name), ...(match ? { match } : {}) });
// 낱말로 찾기. GenRank가 이름뿐 아니라 그 카테고리에서 AI에 묻는 질문 글에서도 찾아 준다("치킨" → 외식 프랜차이즈).
export async function findCategories(q) {
  q = String(q || '').trim().slice(0, 40);
  if (q.length < 2) return { mock: !hasKey(), categories: [] };
  if (!hasKey()) return { mock: true, categories: mockCategories().filter((c) => c.name.includes(q)) };
  const d = await call(`/categories?language=ko&limit=20&q=${encodeURIComponent(q)}`);
  return { mock: false, categories: (d.categories || []).filter((c) => c.brands >= 3).map((c) => slim(c, c.match?.kind === 'question' ? '질문 글' : '이름')) };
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
    call(`/categories/${k}/rankings?language=ko&limit=10`),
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
      id: s.model_id,
      name: service(s.model_id, s.name),
      model: s.name,
      mentions: Object.fromEntries(
        (mx.rows || []).map((row) => [row.id, row.cells.find((c) => c.model_id === s.model_id)?.mentions ?? 0]),
      ),
      trials: mx.rows?.[0]?.cells.find((c) => c.model_id === s.model_id)?.trials ?? 0,
    }));
  }
  return {
    mock: false,
    category: { key: rk.category.key, name: rk.category.name_ko, level: rk.category.level },
    total: rk.total ?? null,
    // 10위까지: 새로 들어온 곳과 밀려난 곳을 찾는 데 쓴다
    top10: (rk.rankings || []).map((r) => ({ id: r.id, name: r.name, rank: r.rank, previous_rank: r.previous_rank ?? null })),
    window: mx?.window ?? null,
    week_start: rk.week_start,
    previous_week: rk.previous_week ?? null,
    weeks,
    runners,
    surfaces,
    source: `https://www.genrank.com/ko-kr/c/${rk.category.key}`,
  };
}

// 쇼츠 기획서에 쓸 데이터. 경주 데이터에 질문, 인용 출처, 대표 질문의 AI별 답을 더한다.
// 덧붙이는 세 가지는 하나가 실패해도 나머지로 기획서를 만든다.
export async function brief(key) {
  const d = await race(key);
  if (d.mock) return { ...d, questions: [], cites: null, asked: null };
  const k = encodeURIComponent(key);
  const [qs, ct] = await Promise.all([
    call(`/categories/${k}/questions?language=ko&limit=12`).catch(() => null),
    call(`/categories/${k}/citations?language=ko&limit=50&urls=3`).catch(() => null),
  ]);
  const questions = (qs?.questions || []).filter((q) => q.status === 'active' && !q.region_id).map((q) => ({
    slug: q.slug, text: q.text, intent: q.intent, weeks: q.weeks_measured ?? null,
    // 검색량 신호는 있는 질문에만 온다
    search: q.signals ? { naver: (q.signals.naver_pc || 0) + (q.signals.naver_mobile || 0), google: q.signals.google || 0 } : null,
  }));
  let cites = null;
  if (ct?.week_start) {
    const name = (id) => d.surfaces.find((s) => s.id === id)?.name || id;
    const yt = (ct.domains || []).find((x) => /(^|\.)youtube\.com$|^youtu\.be$/.test(x.domain));
    cites = {
      week: ct.week_start,
      answers: (ct.answers || []).reduce((s, a) => s + a.answers, 0),
      cited: (ct.answers || []).reduce((s, a) => s + a.cited_answers, 0),
      youtube: yt ? {
        responses: yt.responses, questions: yt.questions,
        by: (yt.by_model || []).filter((m) => m.responses > 0).map((m) => ({ name: name(m.model_id), responses: m.responses })),
        videos: (yt.urls || []).filter((u) => /^https:\/\/(www\.)?youtube\.com\/|^https:\/\/youtu\.be\//.test(u.url)).map((u) => ({ url: u.url, title: u.title, responses: u.responses })),
      } : { responses: 0, questions: 0, by: [], videos: [] },
      top: (ct.domains || []).slice(0, 6).map((x) => ({ domain: x.domain, type: x.type, responses: x.responses })),
    };
  }
  // 대표 질문 하나에 AI마다 맨 먼저 꼽은 곳
  let asked = null;
  const q0 = questions[0];
  if (q0) {
    const r = await call(`/questions/${encodeURIComponent(q0.slug)}/results?language=ko`).catch(() => null);
    if (r?.responses) {
      asked = {
        text: r.question.text, week: r.week_start,
        answers: r.responses.filter((x) => x.status === 'ok').map((x) => {
          const first = [...(x.entities || [])].sort((a, b) => a.rank - b.rank)[0];
          return { ai: service(x.model_id, r.models.find((m) => m.model_id === x.model_id)?.name || x.model_id), first: first?.name || null, named: (x.entities || []).length };
        }).filter((x) => x.first),
      };
    }
  }
  return { ...d, questions, cites, asked };
}
