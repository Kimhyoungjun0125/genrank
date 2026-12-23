// 순위 데이터에서 이야깃거리, 대본, 시간표를 만든다. 브라우저와 목소리 만드는 도구가 함께 쓴다.
export const rk = (r) => (r == null ? 11 : Math.min(r, 11));
export const rankWord = (r) => (r == null ? '10위 밖' : `${r}위`);
export const wk = (s) => { const [, m, d] = s.split('-'); return `${+m}월 ${+d}일 주`; };
export const catName = (d) => d.category.name.replace(' (예시)', '');

// 데이터에서 이번 경주의 이야깃거리를 찾는다. 숫자는 모두 받은 순위에서 센 것이다.
export function findStory(d) {
  const n = d.weeks.length, last = n - 1;
  const win = d.runners.find((r) => r.rank === 1) || d.runners[0];
  let streak = 0;
  for (let i = last; i >= 0 && win.ranks[i] === 1; i--) streak++;
  // 지금 1위가 올라서기 직전까지 1위였던 선수와 그 연속 주 수
  let prev = null, prevRun = 0;
  const before = last - streak;
  if (before >= 0) {
    prev = d.runners.find((r) => r !== win && r.ranks[before] === 1) || null;
    // 받은 주들 가운데 1위였던 주를 모두 센다(이어지지 않아도). "최근 n주 중 k주 1위"라는 말과 맞아야 한다.
    if (prev) prevRun = prev.ranks.filter((x) => x === 1).length;
  }
  let climber = null;
  for (const r of d.runners) {
    if (r.ranks[0] == null || r.ranks[last] == null) continue;
    const gain = r.ranks[0] - r.ranks[last];
    if (gain > 0 && (!climber || gain > climber.gain)) climber = { r, gain };
  }
  let hook, kind;
  if (prev && prevRun >= 3 && streak < n) { kind = 'upset'; hook = `최근 ${n}주 중 ${prevRun}주 1위였던 ${prev.name}, 자리를 내줬다`; }
  else if (climber && climber.gain >= 3) { kind = 'climb'; hook = `${climber.r.name}, ${n}주 만에 ${climber.r.ranks[0]}위에서 ${climber.r.ranks[last]}위로`; }
  else if (streak === n && n >= 3) { kind = 'reign'; hook = `${n}주 내내 1위, ${win.name}`; }
  else { kind = 'plain'; hook = `이번 주 AI 추천 1위는 어디?`; }
  return { win, streak, prev, prevRun, climber, hook, kind };
}

// AI 서비스마다 여섯 선수 가운데 누구를 가장 많이 언급했는지
export function aiPicks(d) {
  return d.surfaces.filter((s) => s.trials > 0).slice(0, 6).map((s) => {
    let best = null, tie = false;
    for (const r of d.runners) {
      const m = s.mentions[r.id] || 0;
      if (!best || m > best.m) { best = { r, m }; tie = false; } else if (m === best.m) tie = true;
    }
    return { name: s.name, trials: s.trials, r: best.r, m: best.m, tie };
  }).filter((p) => p.m > 0);
}

// 시간표와 대본을 만든다. durs 는 목소리 파일 길이(초)로, 있으면 말이 겹치지 않게 장면 길이를 늘린다.
// 자막 한 줄: t 시작 시각, text 화면 글, say 읽을 글, hidden 이면 화면 자막 없이 목소리만.
export function buildTimeline(d, durs = null) {
  const n = d.weeks.length;
  const story = findStory(d), picks = aiPicks(d);
  const lines = [];
  lines.push({ at: 'hook', text: story.hook, say: `${story.hook}.`, hidden: true });
  const leader0 = [...d.runners].sort((a, b) => rk(a.ranks[0]) - rk(b.ranks[0]))[0];
  lines.push({ at: 'start', text: `출발! 처음 선두는 ${leader0.name}` });
  for (let i = 1; i < n; i++) {
    let best = null;
    for (const r of d.runners) {
      const gain = rk(r.ranks[i - 1]) - rk(r.ranks[i]);
      // 1위 탈환을 가장 먼저, 그다음 많이 오른 순서로 중계한다
      const w = gain + (r.ranks[i] === 1 && gain > 0 ? 100 : 0);
      if (gain > 0 && (!best || w > best.w)) best = { r, gain, w };
    }
    if (!best) continue;
    lines.push({ at: 'week', i, text: best.r.ranks[i] === 1 ? `${best.r.name}, ${rankWord(best.r.ranks[i - 1])}에서 선두로 나섭니다!` : `${best.r.name}, ${rankWord(best.r.ranks[i - 1])}에서 ${rankWord(best.r.ranks[i])}로 올라섭니다!` });
  }
  lines.push({ at: 'finish', text: `결승선 통과! 이번 주 1위는 ${story.win.name}` });
  if (picks.length) {
    // 단독 최다 언급이 가장 많이 겹친 선수
    const cnt = new Map();
    picks.filter((p) => !p.tie).forEach((p) => cnt.set(p.r, (cnt.get(p.r) || 0) + 1));
    const [fav, k] = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0];
    lines.push({ at: 'picks', text: k === picks.length ? `AI ${k}곳 모두, 최다 언급은 ${fav.name}` : k * 2 > picks.length ? `AI ${picks.length}곳 중 ${k}곳의 최다 언급은 ${fav.name}` : 'AI마다 가장 많이 언급한 곳이 달랐습니다' });
  }
  lines.push({ at: 'outro', text: '다음 주에는 누가 앞설까요?', say: '다음 주에는 누가 앞설까요? AI가 추천한 횟수를 모은 순위이고, 출처는 젠랭크 닷컴입니다.', hidden: true });
  lines.forEach((l, i) => { l.say ??= l.text; l.dur = durs?.[i] ?? 0; });

  const dur = (at) => Math.max(0, ...lines.filter((l) => l.at === at).map((l) => l.dur));
  const base = n > 1 ? Math.min(2.4, 17 / (n - 1)) : 0;
  const seg = n > 1 ? Math.max(base, Math.min(dur('week') + 0.25, 3.4)) : 0;
  const T0 = Math.max(4, 0.3 + dur('hook') + 0.5);
  const T1 = T0 + Math.max(seg * (n - 1), 3);
  const TP = T1 + Math.max(5.2, dur('finish') + 1.2);
  const T2 = TP + (picks.length ? Math.max(5.5, dur('picks') + 1.5) : 0);
  const T3 = T2 + Math.max(3.8, dur('outro') + 0.6);
  const when = { hook: 0.3, start: T0, finish: T1, picks: TP, outro: T2 + 0.2 };
  let caps = lines.map((l) => ({ ...l, t: l.at === 'week' ? T0 + seg * (l.i - 1) + seg * 0.15 : when[l.at] }));
  // 말이 겹치지 않게: 앞 줄이 끝나기 전에 시작하는 경주 중계 줄은 뺀다
  const keep = [];
  for (const c of caps) {
    const prev = keep.at(-1);
    if (c.at === 'week' && prev && c.t < prev.t + Math.max(prev.dur + 0.1, 1.6)) continue;
    keep.push(c);
  }
  caps = keep;
  const boosts = caps.filter((c) => c.at === 'week').map((c) => c.t);
  return { n, seg, T0, T1, TP, T2, T3, lines, caps, boosts, story, picks, win: story.win, voiced: Boolean(durs), lanes: [...d.runners].sort((a, b) => rk(a.ranks[0]) - rk(b.ranks[0]) || a.rank - b.rank) };
}
