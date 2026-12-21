// API 키가 없을 때 쓰는 예시 데이터. 브랜드 이름과 숫자는 모두 지어낸 것이며 화면에 "예시 데이터"로 표시된다.
const CATS = [
  ['mock-chicken', '치킨 브랜드 (예시)', ['가나치킨', '다라통닭', '마바치킨', '사아닭집', '자차치킨', '카타통닭', '파하치킨', '모모닭']],
  ['mock-coffee', '커피 전문점 (예시)', ['하늘커피', '바다로스터스', '숲속다방', '달빛카페', '구름커피', '별빛원두', '노을카페', '새벽커피']],
  ['mock-english', '어린이 영어 학습 (예시)', ['토토잉글리시', '루루영어', '키키톡', '나나리딩', '포포파닉스', '두두영어', '미미잉글', '보보톡']],
];
const SURFACES = ['ChatGPT', 'Claude', 'Gemini', '네이버 AI 브리핑', '네이버 AI탭', '구글 AI 개요'];

function rng(seed) {
  let s = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const sundays = (n) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return Array.from({ length: n }, (_, i) => {
    const x = new Date(d); x.setUTCDate(d.getUTCDate() - 7 * (n - 1 - i));
    return x.toISOString().slice(0, 10);
  });
};

export const mockCategories = () =>
  CATS.map(([key, name, b]) => ({ key, name, level: 2, parent: null, brands: b.length }));

export function mockRace(key) {
  const cat = CATS.find((c) => c[0] === key) || CATS[0];
  const rand = rng(cat[0]);
  const weeks = sundays(8);
  let order = cat[2].map((_, i) => i);
  const perWeek = weeks.map(() => {
    for (let i = 0; i < order.length - 1; i++) if (rand() < 0.3) [order[i], order[i + 1]] = [order[i + 1], order[i]];
    return [...order];
  });
  const last = perWeek.at(-1), prev = perWeek.at(-2);
  const runners = last.slice(0, 6).map((b, i) => ({
    id: `mock-${b}`,
    name: cat[2][b],
    rank: i + 1,
    previous_rank: prev.indexOf(b) + 1,
    score: Math.round((60 - i * 7 + rand() * 4) * 10) / 10,
    ranks: perWeek.map((o) => o.indexOf(b) + 1),
  }));
  const surfaces = SURFACES.map((name) => ({
    name,
    trials: 40,
    mentions: Object.fromEntries(runners.map((r) => [r.id, Math.max(0, Math.round(34 - r.rank * 4 + rand() * 8))])),
  }));
  return {
    mock: true,
    category: { key: cat[0], name: cat[1] },
    week_start: weeks.at(-1),
    previous_week: weeks.at(-2),
    weeks, runners, surfaces,
    source: 'https://www.genrank.com',
  };
}
