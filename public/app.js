// 순위 경주 중계: 화면(캔버스)에 경주를 그리고, 그대로 영상 파일로 녹화한다.
const W = 1080, H = 1920, FPS = 30;
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const $ = (id) => document.getElementById(id);
const FONT = '"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif';
const INK = '#4A3728';
const SPRITES = ['rabbit', 'turtle', 'hedgehog', 'squirrel', 'frog', 'sparrow'];
const SPRITE_H = { rabbit: 170, turtle: 110, hedgehog: 160, squirrel: 160, frog: 110, sparrow: 105 };
const JERSEY = ['#FF7A3D', '#3D9BFF', '#8A63E8', '#F2B01E', '#34B27B', '#F0568C'];

const img = {};
const FRAMES = { rabbit: 2, turtle: 2 };
await Promise.all(SPRITES.flatMap((n) => Array.from({ length: FRAMES[n] || 1 }, (_, i) => new Promise((ok) => {
  const im = new Image();
  im.onload = () => { img[n + i] = im; ok(); };
  im.onerror = ok;
  im.src = `sprites/${n}${i}.png`;
}))));

let race = null, tl = null, raf = 0;

// ---------- 시간표와 대본 ----------
const rk = (r) => (r == null ? 11 : Math.min(r, 11));
const rankWord = (r) => (r == null ? '10위 밖' : `${r}위`);
const wk = (s) => { const [, m, d] = s.split('-'); return `${+m}월 ${+d}일 주`; };
const catName = (d) => d.category.name.replace(' (예시)', '');

// 데이터에서 이번 경주의 이야깃거리를 찾는다. 숫자는 모두 받은 순위에서 센 것이다.
function findStory(d) {
  const n = d.weeks.length, last = n - 1;
  const win = d.runners.find((r) => r.rank === 1) || d.runners[0];
  let streak = 0;
  for (let i = last; i >= 0 && win.ranks[i] === 1; i--) streak++;
  // 지금 1위가 올라서기 직전까지 1위였던 선수와 그 연속 주 수
  let prev = null, prevRun = 0;
  const before = last - streak;
  if (before >= 0) {
    prev = d.runners.find((r) => r !== win && r.ranks[before] === 1) || null;
    if (prev) { let i = before; while (i >= 0 && prev.ranks[i] === 1) { prevRun++; i--; } }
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
function aiPicks(d) {
  return d.surfaces.filter((s) => s.trials > 0).slice(0, 6).map((s) => {
    let best = null, tie = false;
    for (const r of d.runners) {
      const m = s.mentions[r.id] || 0;
      if (!best || m > best.m) { best = { r, m }; tie = false; } else if (m === best.m) tie = true;
    }
    return { name: s.name, trials: s.trials, r: best.r, m: best.m, tie };
  }).filter((p) => p.m > 0);
}

function buildTimeline(d) {
  const n = d.weeks.length;
  const seg = n > 1 ? Math.min(2.4, 17 / (n - 1)) : 0;
  const story = findStory(d), picks = aiPicks(d);
  const T0 = 4, T1 = T0 + Math.max(seg * (n - 1), 3), TP = T1 + 5.2, T2 = TP + (picks.length ? 5.5 : 0), T3 = T2 + 3.8;
  const caps = [];
  const leader0 = [...d.runners].sort((a, b) => rk(a.ranks[0]) - rk(b.ranks[0]))[0];
  caps.push({ t: T0, text: `출발! 처음 선두는 ${leader0.name}` });
  const boosts = [];
  for (let i = 1; i < n; i++) {
    let best = null;
    for (const r of d.runners) {
      const gain = rk(r.ranks[i - 1]) - rk(r.ranks[i]);
      // 1위 탈환을 가장 먼저, 그다음 많이 오른 순서로 중계한다
      const w = gain + (r.ranks[i] === 1 && gain > 0 ? 100 : 0);
      if (gain > 0 && (!best || w > best.w)) best = { r, gain, w };
    }
    if (!best) continue;
    const t = T0 + seg * (i - 1) + seg * 0.35;
    boosts.push(t);
    caps.push({ t, text: best.r.ranks[i] === 1 ? `${best.r.name}, ${rankWord(best.r.ranks[i - 1])}에서 선두로 나섭니다!` : `${best.r.name}, ${rankWord(best.r.ranks[i - 1])}에서 ${rankWord(best.r.ranks[i])}로 올라섭니다!` });
  }
  caps.push({ t: T1, text: `결승선 통과! 이번 주 1위는 ${story.win.name}` });
  if (picks.length) {
    // 단독 최다 언급이 가장 많이 겹친 선수
    const cnt = new Map();
    picks.filter((p) => !p.tie).forEach((p) => cnt.set(p.r, (cnt.get(p.r) || 0) + 1));
    const [fav, k] = [...cnt.entries()].sort((a, b) => b[1] - a[1])[0] || [null, 0];
    caps.push({ t: TP, text: k === picks.length ? `AI ${k}곳 모두, 최다 언급은 ${fav.name}` : k * 2 > picks.length ? `AI ${picks.length}곳 중 ${k}곳의 최다 언급은 ${fav.name}` : 'AI마다 가장 많이 언급한 곳이 달랐습니다' });
  }
  // 말이 겹치지 않게: 앞 자막과 1.6초 안쪽이면 뒤 자막을 뺀다 (결승 뒤 자막은 남긴다)
  const keep = [];
  for (const c of caps) { if (!keep.length || c.t - keep.at(-1).t >= 1.6 || c.t >= T1) keep.push(c); }
  return { n, seg, T0, T1, TP, T2, T3, caps: keep, boosts, story, picks, win: story.win, lanes: [...d.runners].sort((a, b) => rk(a.ranks[0]) - rk(b.ranks[0]) || a.rank - b.rank) };
}

// ---------- 그리기 도구 ----------
const ease = (x) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
const pop = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 0.35 * Math.sin(x * Math.PI) * (1 - x) - (1 - x) ** 3);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rnd = (i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
function text(s, x, y, size, color = INK, align = 'center', weight = 800, maxW = 0) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  if (maxW) { const w = ctx.measureText(s).width; if (w > maxW) ctx.font = `${weight} ${Math.floor(size * maxW / w)}px ${FONT}`; }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillText(s, x, y);
}
function pill(x, y, w, h, fill, r = h / 2) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill(); }
function wrap(s, size, maxW, weight = 800) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const out = []; let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (ctx.measureText(t).width > maxW && line) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function crown(cx, y, s = 1) {
  ctx.save(); ctx.translate(cx, y); ctx.scale(s, s);
  ctx.fillStyle = '#FFC61A'; ctx.strokeStyle = '#E09A00'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-34, -30); ctx.lineTo(-15, -14); ctx.lineTo(0, -38); ctx.lineTo(15, -14); ctx.lineTo(34, -30); ctx.lineTo(30, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#FF5E7A'; ctx.beginPath(); ctx.arc(0, -10, 5, 0, 7); ctx.fill();
  ctx.restore();
}
// 선수 한 명. lean: 앞으로 기울기, 돌아온 값은 머리 꼭대기 y
function sprite(i, cx, footY, h, t, run = true, lean = 0) {
  const name = SPRITES[i % SPRITES.length];
  const frame = run && img[name + 1] && Math.floor(t * 6) % 2 ? name + 1 : name + 0;
  const im = img[frame] || img[name + 0];
  if (!im) return footY - h;
  const w = im.width * h / im.height;
  const hop = run ? Math.abs(Math.sin(t * 9 + i * 1.3)) * 14 : 0;
  ctx.fillStyle = 'rgba(74,55,40,.16)';
  ctx.beginPath(); ctx.ellipse(cx, footY + 4, w * 0.42 * (1 - hop / 60), 12, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.translate(cx, footY - hop); ctx.rotate((run ? Math.sin(t * 9 + i * 1.3) * 0.05 : 0) + lean);
  ctx.drawImage(im, -w / 2, -h, w, h); ctx.restore();
  return footY - hop - h;
}
function backdrop(t, speed) {
  const g = ctx.createLinearGradient(0, 0, 0, 620); g.addColorStop(0, '#9FD8FF'); g.addColorStop(1, '#DDF2FF');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#FFE680'; ctx.beginPath(); ctx.arc(900, 290, 80, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,128,.35)'; ctx.beginPath(); ctx.arc(900, 290, 110 + Math.sin(t * 2) * 8, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff';
  for (const [x, y, s] of [[160, 360, 1], [640, 250, 0.7], [980, 450, 0.8]]) {
    const cx = ((x - t * 12 * speed) % (W + 300) + W + 300) % (W + 300) - 150;
    ctx.beginPath(); ctx.ellipse(cx, y, 90 * s, 34 * s, 0, 0, 7); ctx.ellipse(cx - 50 * s, y + 10, 60 * s, 26 * s, 0, 0, 7); ctx.ellipse(cx + 55 * s, y + 8, 64 * s, 28 * s, 0, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#C4E79A'; ctx.beginPath(); ctx.moveTo(0, 560); ctx.quadraticCurveTo(300, 440, 620, 540); ctx.quadraticCurveTo(880, 460, W, 550); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.fill();
  ctx.fillStyle = '#A8D86E'; ctx.fillRect(0, 600, W, H - 600);
}
// 응원석: 색색 관중이 들썩이고 깃발 줄이 걸린다
function crowd(t, cheer) {
  const off = (t * 520 * (cheer ? 0.25 : 0)) % 54;
  for (let row = 0; row < 2; row++) for (let i = -1; i < 22; i++) {
    const k = i + row * 31, x = i * 54 + row * 27 - off, y = 548 + row * 30 - Math.abs(Math.sin(t * (cheer ? 7 : 2.5) + k * 1.7)) * (cheer ? 14 : 5);
    ctx.fillStyle = ['#FF9D7A', '#7AB8FF', '#B79AF0', '#F7CF5E', '#7FD6A8', '#F58FB4'][Math.floor(rnd(k) * 6)];
    ctx.beginPath(); ctx.arc(x, y, 19, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.roundRect(x - 19, y + 12, 38, 34, 12); ctx.fill();
  }
  ctx.fillStyle = '#8FCB5A'; ctx.fillRect(0, 590, W, 14);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4; ctx.beginPath();
  for (let x = 0; x <= W; x += 90) { ctx.moveTo(x, 470); ctx.quadraticCurveTo(x + 45, 494, x + 90, 470); }
  ctx.stroke();
  for (let i = 0; i < 24; i++) { const x = i * 45 + 22, y = 478 + (i % 2 ? 6 : 12); ctx.fillStyle = JERSEY[i % 6]; ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x + 14, y); ctx.lineTo(x, y + 30 + Math.sin(t * 5 + i) * 3); ctx.fill(); }
}
function confetti(t, t0) {
  const dt = t - t0; if (dt < 0) return;
  for (let i = 0; i < 90; i++) {
    const x = (rnd(i) * W + Math.sin(dt * 2 + i) * 40 + W) % W, y = ((rnd(i + 200) * H + dt * (260 + rnd(i + 400) * 320)) % (H + 80)) - 60;
    if (y < dt * 900 - 200 || dt > 1.2) {
      ctx.save(); ctx.translate(x, y); ctx.rotate(dt * (2 + rnd(i + 600) * 5) + i); ctx.fillStyle = ['#FF7A3D', '#3D9BFF', '#FFD23F', '#34B27B', '#F0568C', '#8A63E8'][i % 6];
      ctx.fillRect(-9, -5, 18, 10); ctx.restore();
    }
  }
}
function footer(d) {
  // 쇼츠 화면 아래쪽은 버튼과 제목에 가려지므로 출처는 위에 둔다
  pill(W / 2 - 190, 56, 380, 56, 'rgba(255,255,255,.95)');
  text('출처: GenRank.com', W / 2, 85, 30, INK);
  if (d.mock) { pill(W / 2 - 300, 124, 600, 56, '#FFB020'); text('예시 데이터 · 실제 순위 아님', W / 2, 153, 30, '#3a2500'); }
}
function caption(tlx, t) {
  let c = null;
  for (const k of tlx.caps) if (k.t <= t) c = k;
  if (!c) return;
  const a = clamp((t - c.t) / 0.22, 0, 1), s = 0.9 + 0.1 * pop(a);
  const lines = wrap(c.text, 50, 880);
  const h = lines.length * 66 + 48;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(W / 2, CAP_Y); ctx.scale(s, s);
  pill(-W / 2 + 54, -h / 2 + 6, W - 108, h, 'rgba(74,55,40,.25)', 36);
  pill(-W / 2 + 54, -h / 2, W - 108, h, '#4A3728', 36);
  lines.forEach((l, i) => text(l, 0, -(lines.length - 1) * 33 + i * 66, 50, '#fff'));
  ctx.restore();
}

// ---------- 장면 ----------
const LANE_Y = 620, LANE_H = 140, CAP_Y = 1570;
function draw(t) {
  const d = race, x = tl;
  const racing = t >= x.T0 && t < x.T1;
  backdrop(t, racing ? 5 : 1);
  if (t < x.T1 + 0.6) { crowd(t, racing); sceneRace(d, x, t); }
  if (t >= x.T1 + 0.6 && t < x.TP + 0.5) scenePodium(d, x, t);
  if (x.picks.length && t >= x.TP && t < x.T2 + 0.5) scenePicks(d, x, t);
  if (t < x.T0) sceneHook(d, x, t);
  if (t >= x.T2) sceneOutro(d, x, t);
  if (t < x.T2) caption(x, t);
  footer(d);
}

function sceneHook(d, x, t) {
  const out = 1 - ease((t - x.T0 + 0.45) / 0.45), s = pop(clamp(t / 0.35, 0, 1));
  const lines = wrap(x.story.hook, 76, 800, 900);
  const h = 190 + lines.length * 96;
  ctx.save(); ctx.globalAlpha = out; ctx.translate(W / 2, 210 + h / 2); ctx.scale(s, s); ctx.translate(-W / 2, -h / 2);
  pill(70, 10, W - 140, h, 'rgba(74,55,40,.18)', 48);
  pill(70, 0, W - 140, h, '#fff', 48);
  pill(W / 2 - 250, 34, 500, 58, '#EAF6DD'); text(`AI가 많이 추천한 ${catName(d)}`, W / 2, 64, 32, '#3E8E3A', 'center', 800, 460);
  lines.forEach((l, i) => text(l, W / 2, 156 + i * 96, 76, i === lines.length - 1 ? '#FF6A2B' : INK, 'center', 900, 820));
  text(`최근 ${x.n}주 순위 경주 중계`, W / 2, h - 44, 34, '#7a6657', 'center', 700);
  ctx.restore();
  // 출발 카운트다운
  const left = x.T0 - t;
  if (left < 3 && left > 0) {
    const n = Math.ceil(left), f = 1 - (left - Math.floor(left));
    ctx.save(); ctx.globalAlpha = out * (1 - f * 0.6); ctx.translate(W / 2, 1570); ctx.scale(1 + (1 - f) * 0.5, 1 + (1 - f) * 0.5);
    ctx.fillStyle = '#FF6A2B'; ctx.beginPath(); ctx.arc(0, 0, 84, 0, 7); ctx.fill(); text(String(n), 0, 4, 100, '#fff', 'center', 900); ctx.restore();
  }
}

function sceneRace(d, x, t) {
  const lanes = x.lanes, racing = t >= x.T0 && t < x.T1;
  const p = x.seg ? clamp((t - x.T0) / x.seg, 0, x.n - 1) : 0;
  const i0 = Math.floor(p), i1 = Math.min(i0 + 1, x.n - 1), f = ease(p - i0);
  const stripe = (racing ? (t - x.T0) * 520 : 0) % 160;
  // 트랙
  ctx.fillStyle = '#E9CD98'; ctx.fillRect(0, LANE_Y - 22, W, LANE_H * lanes.length + 44);
  for (let i = 0; i < lanes.length; i++) { ctx.fillStyle = i % 2 ? '#F3DDB0' : '#F7E5BF'; ctx.fillRect(0, LANE_Y + i * LANE_H, W, LANE_H); }
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.setLineDash([60, 100]); ctx.lineDashOffset = stripe;
  for (let i = 0; i <= lanes.length; i++) { ctx.beginPath(); ctx.moveTo(0, LANE_Y + i * LANE_H); ctx.lineTo(W, LANE_Y + i * LANE_H); ctx.stroke(); }
  ctx.setLineDash([]);
  // 결승선: 마지막 구간에서 오른쪽에서 들어온다
  const fin = x.T1 - t;
  if (fin < 1.6) {
    const fx = 930 + Math.max(fin, 0) * 520;
    for (let y = 0; y < LANE_H * lanes.length; y += 30) for (let k = 0; k < 2; k++) { ctx.fillStyle = (y / 30 + k) % 2 ? '#fff' : INK; ctx.fillRect(fx + k * 30, LANE_Y + y, 30, 30); }
  }
  // 주차 표시
  if (t >= x.T0 - 0.45) {
    const wi = Math.round(p), a = ease((t - x.T0 + 0.45) / 0.45);
    ctx.globalAlpha = a;
    pill(W / 2 - 250, 226, 500, 150, 'rgba(74,55,40,.15)', 40);
    pill(W / 2 - 250, 220, 500, 150, '#fff', 40);
    text(wi === x.n - 1 ? '이번 주' : `${x.n - 1 - wi}주 전`, W / 2, 270, 58, wi === x.n - 1 ? '#FF6A2B' : INK, 'center', 900);
    text(wk(d.weeks[wi]), W / 2, 332, 32, '#7a6657', 'center', 600);
    for (let i = 0; i < x.n; i++) { ctx.fillStyle = i <= wi ? '#FF7A3D' : '#fff'; ctx.beginPath(); ctx.arc(W / 2 - (x.n - 1) * 22 + i * 44, 420, i === wi ? 13 : 9, 0, 7); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  lanes.forEach((r, li) => {
    const ci = d.runners.indexOf(r);
    const a = rk(r.ranks[i0] ?? r.rank), b = rk(r.ranks[i1] ?? r.rank);
    const pos = a + (b - a) * f, moving = racing && a !== b && f > 0.04 && f < 0.96;
    const cx = 860 - (pos - 1) * 62, foot = LANE_Y + li * LANE_H + LANE_H - 22;
    const shown = f < 0.5 ? r.ranks[i0] : r.ranks[i1];
    const h = SPRITE_H[SPRITES[ci]] * 0.76, up = moving && b < a;
    // 달리는 먼지와 추월 바람
    if (racing) for (let k = 0; k < 3; k++) {
      const ph = (t * 2.2 + k / 3 + ci * 0.37) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.55 * (1 - ph)})`;
      ctx.beginPath(); ctx.arc(cx - 50 - ph * 70, foot - 6 - ph * 22, 8 + ph * 12, 0, 7); ctx.fill();
    }
    if (up) { ctx.strokeStyle = JERSEY[ci]; ctx.lineWidth = 7; ctx.lineCap = 'round';
      for (let k = 0; k < 3; k++) { const ph = (t * 3 + k / 3) % 1, y = foot - 30 - k * 30; ctx.globalAlpha = 0.8 * (1 - ph); ctx.beginPath(); ctx.moveTo(cx - 80 - ph * 120, y); ctx.lineTo(cx - 150 - ph * 120, y); ctx.stroke(); }
      ctx.globalAlpha = 1; }
    // 이름표
    const nx = cx - 104;
    ctx.font = `800 34px ${FONT}`; const nw = Math.min(ctx.measureText(r.name).width, 300) + 96;
    pill(nx - nw, foot - 82, nw, 60, 'rgba(74,55,40,.14)');
    pill(nx - nw, foot - 86, nw, 60, '#fff');
    const pulse = moving ? 1 + 0.25 * Math.sin(f * Math.PI) : 1;
    ctx.fillStyle = JERSEY[ci]; ctx.beginPath(); ctx.arc(nx - nw + 30, foot - 56, 22 * pulse, 0, 7); ctx.fill();
    text(shown == null ? '-' : String(shown), nx - nw + 30, foot - 55, 26 * pulse, '#fff');
    text(r.name, nx - 22, foot - 55, 34, INK, 'right', 800, 300);
    const top = sprite(ci, cx, foot, h, t, t >= x.T0, up ? 0.16 : moving ? -0.08 : racing ? 0.05 : 0);
    if (shown === 1) crown(cx, top + 14, 0.8);
    if (moving) {
      const c = up ? '#E0452B' : '#2B6FE0', yy = top - 20 - Math.sin(f * Math.PI) * 14;
      pill(cx + 40, yy - 24, 92, 48, c);
      text(`${up ? '▲' : '▼'} ${Math.abs(a - b)}`, cx + 86, yy + 1, 28, '#fff');
    }
  });
}

function scenePodium(d, x, t) {
  const a = ease((t - x.T1 - 0.6) / 0.5) * (1 - ease((t - x.TP) / 0.5));
  ctx.globalAlpha = a;
  pill(120, 226, W - 240, 150, 'rgba(74,55,40,.15)', 40);
  pill(120, 220, W - 240, 150, '#fff', 40);
  text('이번 주 AI 추천 순위', W / 2, 268, 40, '#3E8E3A');
  text(catName(d), W / 2, 326, 50, INK, 'center', 900, W - 320);
  // 뒤에서 퍼지는 빛
  ctx.save(); ctx.translate(W / 2, 880); ctx.rotate(t * 0.3);
  for (let i = 0; i < 12; i++) { ctx.rotate(Math.PI / 6); ctx.fillStyle = 'rgba(255,240,170,.35)'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-70, -700); ctx.lineTo(70, -700); ctx.fill(); }
  ctx.restore();
  const top3 = d.runners.filter((r) => r.rank <= 3).sort((p, q) => p.rank - q.rank);
  const spot = [[W / 2, 1000, '#FFD23F', '#E8B400'], [230, 1090, '#D9DEE5', '#B9C0CA'], [850, 1130, '#E3A66B', '#C98848']];
  [2, 1, 0].forEach((k) => {
    const r = top3[k]; if (!r) return;
    const [cx, top, col, dark] = spot[k], ci = d.runners.indexOf(r);
    const rise = pop(clamp((t - x.T1 - 0.8 - (2 - k) * 0.35) / 0.6, 0, 1));
    const y = top + (1 - rise) * 600;
    ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(cx - 150, y + 14, 300, 600, 28); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(cx - 150, y, 300, 600, 28); ctx.fill();
    text(String(r.rank), cx, y + 90, 120, '#fff', 'center', 900);
    const sh = SPRITE_H[SPRITES[ci]] * 1.35;
    const head = sprite(ci, cx, y + 6, sh, t, k === 0);
    if (k === 0) crown(cx, head + 20, 1.5);
    const ly = y - sh - (k === 0 ? 240 : 170);
    pill(cx - 160, ly, 320, 110, '#fff', 30);
    text(r.name, cx, ly + 38, 40, INK, 'center', 900, 290);
    const dlt = r.previous_rank == null ? '새로 진입' : r.previous_rank > r.rank ? `▲ ${r.previous_rank - r.rank}` : r.previous_rank < r.rank ? `▼ ${r.rank - r.previous_rank}` : '변동 없음';
    text(`지난주 대비 ${dlt}`, cx, ly + 84, 26, dlt[0] === '▲' ? '#E0452B' : dlt[0] === '▼' ? '#2B6FE0' : '#7a6657', 'center', 700);
  });
  ctx.fillStyle = '#A8D86E'; ctx.fillRect(0, 1420, W, H - 1420);
  confetti(t, x.T1 + 0.9);
  ctx.globalAlpha = 1;
}

// AI 서비스마다 누구를 가장 많이 언급했는지 보여 주는 장면
function scenePicks(d, x, t) {
  const a = ease((t - x.TP) / 0.5) * (1 - ease((t - x.T2) / 0.5));
  ctx.globalAlpha = a; ctx.fillStyle = '#FFF6DA'; ctx.fillRect(0, 0, W, H);
  text('AI마다 누구를', W / 2, 270, 64, INK, 'center', 900);
  text('가장 많이 언급했을까?', W / 2, 350, 64, '#FF6A2B', 'center', 900);
  const rows = x.picks, rh = Math.min(170, 1020 / rows.length), axis = Math.max(...rows.map((p) => p.m)) * 1.5;
  rows.forEach((p, i) => {
    const y = 440 + i * rh, ci = d.runners.indexOf(p.r), k = ease((t - x.TP - 0.4 - i * 0.18) / 0.6);
    ctx.globalAlpha = a * clamp((t - x.TP - 0.3 - i * 0.18) / 0.3, 0, 1);
    pill(60, y, W - 120, rh - 18, '#fff', 28);
    text(p.name, 96, y + 38, 32, '#7a6657', 'left', 700, 520);
    text(`${p.trials}번 중 ${p.m}번${p.tie ? ' (공동)' : ''}`, W - 250, y + 38, 28, '#7a6657', 'right', 600);
    pill(96, y + 70, W - 450, 44, '#F1E7D2');
    pill(96, y + 70, Math.max(44, (W - 450) * (p.m / axis) * k), 44, JERSEY[ci]);
    { const bw = Math.max(44, (W - 450) * (p.m / axis) * k); text(p.r.name, 116 + bw, y + 93, 34, INK, 'left', 900, Math.max(120, W - 450 - bw - 30)); }
    sprite(ci, W - 150, y + rh - 30, Math.min(SPRITE_H[SPRITES[ci]] * 0.7, rh - 44), t, false);
  });
  ctx.globalAlpha = 1;
}

function sceneOutro(d, x, t) {
  const a = ease((t - x.T2) / 0.5);
  ctx.globalAlpha = a; ctx.fillStyle = '#FFF3C4'; ctx.fillRect(0, 0, W, H);
  sprite(2, W / 2, 900, 320 * pop(clamp((t - x.T2) / 0.5, 0, 1)), t, false);
  text('다음 주에는 누가 앞설까요?', W / 2, 1030, 60, INK);
  text('GenRank.com', W / 2, 1150, 104, '#FF6A2B', 'center', 900);
  text('매주 바뀌는 AI 추천 순위', W / 2, 1250, 40, '#7a6657', 'center', 700);
  pill(90, 1330, W - 180, 170, '#fff', 30);
  wrap('AI 서비스가 답변에서 브랜드를 추천한 횟수를 모은 순위입니다. 품질이나 판매 순위가 아닙니다.', 34, 820, 600)
    .forEach((l, i) => text(l, W / 2, 1390 + i * 50, 34, '#7a6657', 'center', 600));
  ctx.globalAlpha = 1;
}

// ---------- 소리: 실로폰 배경음과 효과음을 즉석에서 만든다 ----------
function score(ac, dest, x) {
  const note = (f, at, len = 0.35, vol = 0.12, type = 'triangle', to = 0) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, at + len);
    o.connect(g).connect(dest); o.start(at); o.stop(at + len + 0.05);
  };
  const t0 = ac.currentTime + 0.05;
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  const beat = 0.3;
  for (let i = 0; i * beat < x.T3 - 0.6; i++) {
    const at = t0 + i * beat, inRace = i * beat >= x.T0 && i * beat < x.T1;
    const pat = inRace ? [0, 2, 3, 2, 4, 3, 2, 1] : [0, -1, 2, -1, 3, -1, 2, -1];
    const n = pat[i % 8];
    if (n >= 0) note(scale[n], at, 0.4, 0.1);
    if (i % 4 === 0) note(scale[0] / 4 * (i % 16 === 8 ? 1.5 : 1), at, 0.5, 0.14, 'sine');
    if (inRace && i % 2 === 1) note(2400, at, 0.05, 0.03, 'square');
  }
  [3, 2, 1].forEach((k) => note(660, t0 + x.T0 - k, 0.18, 0.14, 'sine'));          // 카운트다운
  note(990, t0 + x.T0, 0.55, 0.2, 'square');                                         // 출발
  x.boosts.forEach((b) => note(500, t0 + b, 0.28, 0.1, 'sawtooth', 1500));          // 추월 바람 소리
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => note(f, t0 + x.T1 + i * 0.12, 0.9, 0.16)); // 결승 팡파르
  x.picks.forEach((_, i) => note(scale[i % 6] * 2, t0 + x.TP + 0.4 + i * 0.18, 0.3, 0.1)); // 비교 막대
  return t0;
}

// ---------- 재생과 녹화 ----------
function stop() { cancelAnimationFrame(raf); }
function play(onEnd, clock) {
  stop();
  const start = performance.now();
  const tick = () => {
    const t = clock ? clock() : (performance.now() - start) / 1000;
    draw(Math.min(t, tl.T3));
    if (t < tl.T3) raf = requestAnimationFrame(tick); else onEnd?.();
  };
  tick();
}
let ac = null;
function preview() {
  ac?.close(); ac = new AudioContext();
  const t0 = score(ac, ac.destination, tl);
  play(null, () => ac.currentTime - t0);
}
async function record() {
  const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
  if (!mime) { $('status').textContent = '이 브라우저는 영상 녹화를 지원하지 않습니다. 크롬이나 엣지에서 열어 주세요.'; return; }
  ac?.close(); ac = new AudioContext();
  const out = ac.createMediaStreamDestination();
  const mix = ac.createGain(); mix.connect(out); mix.connect(ac.destination);
  const stream = new MediaStream([...cv.captureStream(FPS).getVideoTracks(), ...out.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  $('save').disabled = $('play').disabled = true;
  $('status').textContent = `녹화하는 중입니다. 약 ${Math.round(tl.T3)}초 걸립니다. 이 탭을 그대로 열어 두세요.`;
  const done = new Promise((ok) => (rec.onstop = ok));
  draw(0); rec.start();
  const t0 = score(ac, mix, tl);
  await new Promise((ok) => play(ok, () => ac.currentTime - t0));
  await new Promise((ok) => setTimeout(ok, 300));
  rec.stop(); await done;
  $('save').disabled = $('play').disabled = false;
  return { blob: new Blob(chunks, { type: mime.split(';')[0] }), ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' };
}
async function save() {
  const out = await record();
  if (!out) return;
  const { blob, ext } = out;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `순위경주_${race.category.key}_${race.week_start}.${ext}`;
  a.click();
  $('status').textContent = `저장했습니다 (${ext} 파일).`;
}

// ---------- 화면 ----------
let all = [];
function listCats() {
  const q = $('q').value.trim().toLowerCase();
  const show = all.filter((c) => !q || c.name.toLowerCase().includes(q) || c.key.includes(q)).slice(0, 40);
  $('cats').replaceChildren(...show.map((c) => {
    const li = document.createElement('li'), b = document.createElement('button');
    b.textContent = c.name; b.setAttribute('aria-pressed', String(race?.category.key === c.key));
    b.onclick = () => load(c.key);
    li.append(b); return li;
  }));
  if (!show.length) $('cats').textContent = '찾는 카테고리가 없습니다. 다른 낱말로 찾아 보세요.';
}
async function load(key) {
  stop(); $('status').textContent = '순위를 불러오는 중입니다.';
  const r = await fetch(`/api/race?key=${encodeURIComponent(key)}`);
  const d = await r.json();
  if (!r.ok) { $('status').textContent = `순위를 불러오지 못했습니다: ${d.error}`; return; }
  if (d.runners.length < 3 || !d.weeks.length) { $('status').textContent = '이 카테고리는 순위에 오른 브랜드가 3곳보다 적어 경주를 만들 수 없습니다.'; return; }
  race = d; tl = buildTimeline(d);
  $('script').replaceChildren(...tl.caps.map((c) => Object.assign(document.createElement('li'), { textContent: c.text })));
  const name = d.category.name.replace(' (예시)', '');
  $('desc').value = `이번 주 AI가 많이 추천한 ${name} 순위를 경주로 보여 드립니다. (${d.week_start} 주 기준)\n` +
    `AI 서비스가 답변에서 브랜드를 추천한 횟수를 모은 순위이며, 품질이나 판매 순위가 아닙니다.\n\n출처: GenRank.com\n#젠랭크 #GenRank`;
  $('src').href = d.source; $('src').hidden = d.mock;
  const st = tl.story;
  const titles = [st.hook, `AI가 많이 추천한 ${name} 1위는? ${tl.n}주 순위 경주`, `${st.win.name} 1위! AI 추천 ${name} 순위 경주 중계`]
    .map((x) => `${x} #Shorts`);
  $('titles').replaceChildren(...titles.map((x) => Object.assign(document.createElement('li'), { textContent: `${x} (${[...x].length}자)` })));
  $('play').disabled = $('save').disabled = false;
  $('status').textContent = `${wk(d.week_start)} 순위를 불러왔습니다. 영상 길이는 약 ${Math.round(tl.T3)}초입니다.`;
  listCats(); draw(1.5);
}
$('q').oninput = listCats;
$('play').onclick = preview;
$('save').onclick = save;
$('copy').onclick = async () => { await navigator.clipboard.writeText($('desc').value); $('status').textContent = '설명 글을 복사했습니다.'; };

try {
  const c = await (await fetch('/api/categories')).json();
  if (c.error) throw new Error(c.error);
  all = c.categories; $('mockNote').hidden = !c.mock; listCats();
  if (all[0]) load(new URLSearchParams(location.search).get('key') || (all.find((x) => x.key === 'services-restaurant-brands') || all[0]).key);
} catch (e) { $('status').textContent = `카테고리를 불러오지 못했습니다: ${e.message}`; }
window.__race = { draw, record, get tl() { return tl; } }; // 점검용: 원하는 시각의 장면을 그려 본다
