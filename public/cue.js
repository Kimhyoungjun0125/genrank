// 화면 동작: 복사, 카테고리 찾기, 초안 점검기, 내 키로 AI 부르기.
import { lintTitle, lintScript } from './lint.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, kids = []) => { const n = Object.assign(document.createElement(tag), props); kids.forEach((k) => n.append(k)); return n; };
const DATA = JSON.parse($('#data')?.textContent || 'null');

// ── 복사 ──
async function copy(text, btn) {
  try { await navigator.clipboard.writeText(text); } catch { return; }
  const old = btn.textContent; btn.textContent = '복사했습니다'; setTimeout(() => { btn.textContent = old; }, 1400);
}
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('button'); if (!b) return;
  if (b.dataset.copy) copy($(b.dataset.copy).textContent, b);
  if (b.dataset.copyangle) copy(scriptOf(DATA.angles[+b.dataset.copyangle]), b);
  if (b.dataset.use) { fill(DATA.angles[+b.dataset.use]); $('#check').scrollIntoView(); }
});

// ── 첫 화면: 카테고리 찾기 ──
const q = $('#q');
if (q) {
  let all = null;
  let timer = 0, seq = 0;
  const paint = (list, note) => {
    const box = $('#cats');
    box.replaceChildren(...list.map((c) => el('li', {}, [el('a', { href: `/c/${c.key}`, textContent: c.name }, [el('small', { textContent: `${c.brands}곳` })])])));
    if (note) box.append(el('li', { className: 'muted', textContent: note }));
  };
  const show = () => {
    const s = q.value.trim().toLowerCase();
    const list = (s ? all.filter((c) => c.name.toLowerCase().includes(s) || c.key.includes(s)) : all.filter((c) => c.level === 2)).slice(0, 60);
    clearTimeout(timer);
    if (list.length || s.length < 2) return paint(list, list.length ? '' : '');
    // 이름에 없으면 질문 글에서 찾는다("치킨" → 외식 프랜차이즈). 타자를 멈춘 뒤 한 번만 묻는다.
    paint([], '질문 글에서 찾는 중…');
    const mine = ++seq;
    timer = setTimeout(async () => {
      let found = [];
      try { found = (await (await fetch(`/api/categories?q=${encodeURIComponent(s)}`)).json()).categories || []; } catch { /* 아래 안내로 넘어간다 */ }
      if (mine === seq) paint(found, found.length ? '' : '맞는 카테고리가 없습니다. 더 짧은 낱말로 찾아 보세요.');
    }, 600);
  };
  const load = async () => { if (all) return; all = []; try { all = (await (await fetch('/api/categories')).json()).categories || []; } catch { all = []; } show(); };
  q.addEventListener('focus', load, { once: true });
  q.addEventListener('input', () => { if (all) show(); else load(); });
  if ('requestIdleCallback' in window) requestIdleCallback(load); else setTimeout(load, 600);
}

// ── 기획서: 초안 점검기 ──
const scriptOf = (a) => a.beats.map((b) => `${b.say}\n[화면: ${b.screen}]`).join('\n');
function fill(a) {
  $('#fTitle').value = a.title; $('#fThumb').value = a.thumb; $('#fScript').value = scriptOf(a);
  current = DATA.angles.indexOf(a); report();
}
let current = 0;
const card = (title, score, rows) => el('div', { className: 'rc' }, [
  el('h3', {}, [title, el('b', { className: score < 55 ? 'lo' : '', textContent: score == null ? '' : String(score) })]),
  el('ul', {}, rows.map(([cls, text]) => el('li', { className: cls, textContent: text }))),
]);
function report() {
  const box = $('#report'), title = $('#fTitle').value, thumb = $('#fThumb').value, script = $('#fScript').value;
  const out = [];
  if (title.trim()) { const t = lintTitle(title, thumb, DATA.d); out.push(card('제목', t.score, [...t.issues.map((i) => ['fix', i[1]]), ...t.good.map((g) => ['ok', g])])); }
  if (script.trim()) {
    const s = lintScript(script, DATA.d), h = s.hook;
    out.push(card('첫 문장', h.verdict, [...Object.entries(h.parts).map(([k, v]) => [v >= 55 ? 'ok' : 'fix', `${k} ${v}`]), ['fix', `가장 약한 곳: ${h.weakest}. ${h.fix}`], ...(h.formula ? [['ok', `후킹 공식: ${h.formula}`]] : [])]));
    out.push(card('대본', s.score, [...s.issues.map((i) => ['fix', i[1]]), ...s.good.map((g) => ['ok', g])]));
    const f = [title, script].join('\n'); void f;
    out.push(card('사실 확인', null, s.facts.length ? s.facts.map(([k, m]) => [k, m]) : [['ok', '맞춰 볼 순위나 숫자가 없습니다']]));
  }
  box.replaceChildren(...out);
}
if ($('#check') && DATA) {
  ['#fTitle', '#fThumb', '#fScript'].forEach((s) => $(s).addEventListener('input', report));
  fill(DATA.angles[0]);
}

// ── 내 키로 AI 부르기. 키는 이 탭(sessionStorage)에만 두고 이 사이트 서버로는 보내지 않는다. ──
const RULES = `당신은 한국어 유튜브 쇼츠 대본 편집자입니다. 아래 규칙으로만 판단합니다.
- 첫 문장: 제목이 약속한 것을 확인하고, 보는 사람이 스스로 닫을 수 없는 물음을 남기고, 답이 영상 안에 있음을 보여 준다. 인사, 채널 소개, 구독 부탁으로 시작하지 않는다.
- 한 장면에 하나만 말한다. 장면마다 화면에 무엇이 보이는지 [화면: …]으로 적는다.
- 첫 문장이 약속한 것을 분명히 보여 주고 끝낸다. 부탁은 하나만 한다. 마지막 줄은 첫 문장으로 이어지게 한다.
- 꾸미는 말 대신 숫자, 이름, 날짜를 쓴다. 제목은 60자 안, 썸네일 글자는 세 낱말 안이고 제목과 다른 말이어야 한다.
- 숫자, 순위, 이름은 기획서에 있는 것만 쓴다. 없는 숫자와 순위가 바뀐 이유를 지어내지 않는다.
- 이 순위는 AI 서비스가 답변에서 이름을 꺼낸 횟수다. 인기, 판매, 품질 순위처럼 말하지 않는다. "출처: GenRank.com"을 넣는다.
- 읽어서 20~55초 분량으로 쓴다.`;
const DEFAULTS = { anthropic: 'claude-opus-5-6', openai: '' };
async function askAI(vendor, model, key, system, user) {
  if (vendor === 'anthropic') {
    // 브라우저에서 Claude API를 바로 부르려면 이 헤더가 있어야 한다(Anthropic 인증 문서). 키가 브라우저에 있으므로 자기 키를 넣는 경우에만 쓴다.
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model, max_tokens: 16000, system, messages: [{ role: 'user', content: user }] }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || `Claude API ${r.status}`);
    if (j.stop_reason === 'refusal') throw new Error('AI가 이 요청에 답하지 않았습니다.');
    const text = (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n');
    return j.stop_reason === 'max_tokens' ? `${text}\n\n(답이 길어 중간에 끊겼습니다.)` : text;
  }
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || `OpenAI API ${r.status}`);
  return j.choices?.[0]?.message?.content || '';
}
if ($('#ai')) {
  const vendor = $('#aiVendor'), model = $('#aiModel'), key = $('#aiKey'), out = $('#aiOut');
  const store = (k, v) => { try { v == null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch { /* 저장이 막힌 브라우저에서는 입력 칸에만 둔다 */ } };
  const read = (k) => { try { return sessionStorage.getItem(k) || ''; } catch { return ''; } };
  const sync = () => { model.value = read(`cue.model.${vendor.value}`) || DEFAULTS[vendor.value]; key.value = read(`cue.key.${vendor.value}`); model.placeholder = vendor.value === 'openai' ? '쓰시는 OpenAI 모델 이름' : ''; };
  vendor.addEventListener('change', sync); sync();
  const run = async (btn, user) => {
    if (!key.value.trim() || !model.value.trim()) { out.hidden = false; out.textContent = 'API 키와 모델 이름을 넣어 주세요.'; return; }
    store(`cue.key.${vendor.value}`, key.value.trim()); store(`cue.model.${vendor.value}`, model.value.trim());
    const old = btn.textContent; btn.disabled = true; btn.textContent = 'AI가 쓰는 중…'; out.hidden = false; out.textContent = '기다리는 중입니다. 길면 1분쯤 걸립니다.';
    try { out.textContent = await askAI(vendor.value, model.value.trim(), key.value.trim(), `${RULES}\n\n# 기획서\n${DATA.md}`, user); $('#aiNote').hidden = false; }
    catch (e) { out.textContent = `실패했습니다: ${e.message}`; }
    finally { btn.disabled = false; btn.textContent = old; }
  };
  $('#aiReview').addEventListener('click', (ev) => run(ev.currentTarget, `아래 초안을 규칙에 비추어 평가해 주세요. 먼저 틀린 사실(기획서와 다른 숫자, 순위)을 짚고, 그다음 첫 문장, 장면 구성, 마무리를 짧게 평가한 뒤, 고친 대본 전체를 써 주세요.\n\n제목: ${$('#fTitle').value}\n썸네일 글자: ${$('#fThumb').value}\n대본:\n${$('#fScript').value}`));
  $('#aiWrite').addEventListener('click', (ev) => run(ev.currentTarget, `기획서의 "기획 ${current + 1}. ${DATA.angles[current].label}"로 30초 쇼츠 대본을 새로 써 주세요. 제목 후보 3개, 썸네일 글자, 그리고 장면마다 말과 [화면: …]을 줄을 바꿔 적어 주세요. 기획서의 장면표를 그대로 베끼지 말고 더 좋은 흐름을 찾아 주세요.`));
}
