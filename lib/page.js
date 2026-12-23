// 사람이 보는 화면을 서버에서 완성된 HTML로 만든다. 검색엔진과 AI 검색이 스크립트를 돌리지 않고도 내용을 읽을 수 있다.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { rankWord } from '../public/story.js';

export const NAME = '큐시트';
export const TAGLINE = 'AI 추천 순위로 쓰는 이번 주 쇼츠 기획서';
const e = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const json = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

export async function hotList() {
  try { return JSON.parse(await readFile(join(import.meta.dirname, '../public/data/hot.json'), 'utf8')); } catch { return null; }
}

function shell({ title, desc, path, origin, body, data, ld }) {
  const url = origin + path;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(title)}</title>
<meta name="description" content="${e(desc)}">
<link rel="canonical" href="${e(url)}">
<meta property="og:type" content="website">
<meta property="og:title" content="${e(title)}">
<meta property="og:description" content="${e(desc)}">
<meta property="og:url" content="${e(url)}">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary">
<link rel="alternate" type="text/markdown" href="${e(origin)}/llms.txt" title="에이전트용 안내">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2316130f'/%3E%3Cpath d='M8 10h16M8 16h10M8 22h13' stroke='%23f4f1ea' stroke-width='3' stroke-linecap='round'/%3E%3Ccircle cx='24' cy='16' r='3' fill='%23e5391f'/%3E%3C/svg%3E">
<link rel="stylesheet" href="/cue.css">
${ld ? `<script type="application/ld+json">${json(ld)}</script>` : ''}
</head>
<body>
<header class="top">
  <a class="mark" href="/"><span class="dot"></span>${NAME}</a>
  <nav><a href="/#hot">이번 주 움직임</a><a href="/#find">카테고리 찾기</a><a href="/#agent">에이전트 연결</a></nav>
  <a class="src" href="https://www.genrank.com" rel="noopener">출처: GenRank.com</a>
</header>
${body}
<footer class="foot">
  <p>이 사이트의 순위와 숫자는 <a href="https://www.genrank.com" rel="noopener">GenRank.com</a> API에서 가져옵니다. GenRank 순위는 AI 서비스가 답변에서 이름을 꺼낸 횟수를 모은 것이고, 품질이나 판매량 순위가 아닙니다.</p>
  <p>제목과 첫 문장 규칙은 <a href="https://github.com/Jakeschincariol/youtube-agent-skill" rel="noopener">youtube-agent-skill</a>(MIT)을 한국어에 맞게 옮긴 것입니다. 점수는 규칙을 지켰는지 보는 것이고 조회수를 맞히지 않습니다. <a href="https://github.com/Kimhyoungjun0125/genrank" rel="noopener">소스 코드</a></p>
</footer>
${data ? `<script type="application/json" id="data">${json(data)}</script>` : ''}
<script type="module" src="/cue.js"></script>
</body>
</html>`;
}

const bar = (v) => `<span class="bar" aria-hidden="true"><i style="width:${Math.max(4, v)}%"></i></span>`;

// 8주 순위 꺾은선. 1위가 맨 위.
function spark(ranks) {
  const n = ranks.length, W = 120, H = 28;
  const pts = ranks.map((r, i) => (r == null ? null : [n > 1 ? (i / (n - 1)) * (W - 6) + 3 : W / 2, ((Math.min(r, 10) - 1) / 9) * (H - 8) + 4]));
  const d = pts.filter(Boolean).map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  const last = pts.filter(Boolean).at(-1);
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 ${n}주 순위: ${ranks.map(rankWord).join(', ')}"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>${last ? `<circle cx="${last[0].toFixed(1)}" cy="${last[1].toFixed(1)}" r="2.6" fill="var(--red)"/>` : ''}</svg>`;
}

export function homePage({ origin, hot, mock }) {
  const list = hot?.hot || [];
  const body = `
<main class="home">
  <section class="hero">
    <p class="kicker">${hot?.week ? `${e(hot.week)} 주 · ` : ''}매주 일요일 갱신</p>
    <h1>이번 주 쇼츠,<br>무엇을 찍을지 <em>순위가</em> 정해 줍니다.</h1>
    <p class="lead">AI 서비스 6곳이 추천한 이름을 세는 GenRank.com 순위에서 이번 주에 바뀐 것을 찾아, 첫 문장·제목·장면표·써도 되는 숫자까지 한 장으로 만듭니다. 사람은 화면으로, AI 에이전트는 주소 하나로 읽습니다.</p>
    <ol class="how">
      <li><b>고른다</b> 순위가 움직인 카테고리</li>
      <li><b>받는다</b> 기획 3~4개와 장면표</li>
      <li><b>점검한다</b> 내 초안의 숫자가 데이터와 맞는지</li>
    </ol>
    ${mock ? '<p class="warn">지금은 <b>예시 데이터</b>로 움직입니다. 이름과 숫자는 지어낸 것입니다.</p>' : ''}
  </section>

  <section id="hot">
    <h2>이번 주 움직인 순위</h2>
    <p class="sub">${hot ? `중간 크기 카테고리 ${hot.scanned}개의 지난주와 이번 주를 견주어, 크게 바뀐 곳만 골랐습니다.` : '아직 이번 주 목록을 만들지 않았습니다. 아래에서 카테고리를 찾아 주세요.'}</p>
    <ul class="hot">
      ${list.map((h) => `<li><a href="/c/${e(h.key)}"><span class="tag t-${h.kind === '1위 교체' ? 'a' : h.kind === '급상승' ? 'b' : 'c'}">${e(h.kind)}</span><b>${e(h.name)}</b><span class="line">${e(h.line)}</span></a></li>`).join('\n      ')}
    </ul>
  </section>

  <section id="find">
    <h2>카테고리 찾기</h2>
    <p class="sub">GenRank.com이 재는 카테고리 전부에서 찾습니다. 좁은 주제일수록 영상 한 편에 담기 쉽습니다.</p>
    <label class="search"><span class="vh">카테고리 이름</span><input id="q" type="search" placeholder="예: 치킨, 치과, 러닝화, 트로트" autocomplete="off"></label>
    <ul id="cats" class="cats" aria-live="polite"></ul>
  </section>

  <section id="agent">
    <h2>에이전트 연결</h2>
    <p class="sub">대본을 쓰는 AI 에이전트에게 아래 주소를 주면 됩니다. 키나 가입은 필요 없습니다.</p>
    <dl class="api">
      <dt>기획서 (마크다운)</dt><dd><code>${e(origin)}/api/brief?key=<i>카테고리 키</i>&amp;format=md</code></dd>
      <dt>기획서 (JSON)</dt><dd><code>${e(origin)}/api/brief?key=<i>카테고리 키</i></code></dd>
      <dt>이번 주 움직인 순위</dt><dd><code>${e(origin)}/api/hot</code></dd>
      <dt>카테고리 찾기</dt><dd><code>${e(origin)}/api/categories?q=<i>낱말</i></code></dd>
      <dt>초안 점검</dt><dd><code>POST ${e(origin)}/api/check?key=<i>카테고리 키</i></code> 본문에 <code>{"title","thumb","hook","script"}</code></dd>
      <dt>MCP 서버</dt><dd><code>${e(origin)}/api/mcp</code> <span class="muted">도구 4개: hot_topics, find_category, shorts_brief, check_draft</span></dd>
      <dt>안내문</dt><dd><a href="/llms.txt">/llms.txt</a> · <a href="/skill/SKILL.md">Claude 스킬 파일</a></dd>
    </dl>
    <div class="prompt">
      <p class="cap">에이전트에게 그대로 붙여 넣는 말</p>
      <pre id="agentPrompt">${e(origin)}/llms.txt 를 읽고, 이번 주에 순위가 움직인 카테고리 하나를 골라 30초 쇼츠 대본을 써 줘. 숫자는 기획서에 있는 것만 쓰고, 다 쓴 뒤 /api/check 로 점검해서 틀린 곳을 고쳐 줘.</pre>
      <button class="btn" data-copy="#agentPrompt">복사</button>
    </div>
  </section>
</main>`;
  return shell({
    origin, path: '/', title: `${NAME} | ${TAGLINE}`,
    desc: 'GenRank.com의 AI 추천 순위에서 이번 주에 바뀐 것을 찾아 쇼츠 기획서로 만듭니다. 첫 문장, 제목, 장면표, 써도 되는 숫자, 초안 사실 확인. 출처: GenRank.com',
    body,
    ld: { '@context': 'https://schema.org', '@type': 'WebApplication', name: NAME, description: TAGLINE, url: origin + '/', applicationCategory: 'MultimediaApplication', operatingSystem: 'Web', inLanguage: 'ko', offers: { '@type': 'Offer', price: '0', priceCurrency: 'KRW' }, isBasedOn: 'https://www.genrank.com' },
  });
}

function angleHtml(a, i) {
  return `
  <article class="angle" id="a${i + 1}" data-angle="${i}">
    <header><span class="num">기획 ${i + 1}</span><h3>${e(a.label)}</h3></header>
    <p class="what">${e(a.what)}</p>
    <div class="grid2">
      <div>
        <h4>첫 문장 후보</h4>
        <ol class="scored">${a.hooks.slice(0, 4).map((h) => `<li><span class="pts">${h.verdict}</span><span class="txt">${e(h.hook)}<small>${e(h.formula || '공식 없음')} · 약한 곳: ${e(h.weakest)}</small></span>${bar(h.verdict)}</li>`).join('')}</ol>
      </div>
      <div>
        <h4>제목 후보</h4>
        <ol class="scored">${a.titles.slice(0, 3).map((t) => `<li><span class="pts">${t.score}</span><span class="txt">${e(t.title)}<small>${t.chars}자${t.issues.length ? ' · ' + e(t.issues.map((x) => x[1]).join(' / ')) : ''}</small></span>${bar(t.score)}</li>`).join('')}</ol>
        <p class="pair"><span>첫 2초 화면 글자 <b>${e(a.onscreen)}</b></span><span>썸네일 글자 <b>${e(a.thumb)}</b></span></p>
      </div>
    </div>
    <h4>장면표</h4>
    <div class="scroll"><table class="cue"><thead><tr><th>시간</th><th>말</th><th>화면</th></tr></thead><tbody>
      ${a.beats.map((b) => `<tr><td class="tc">${e(b.t)}</td><td>${e(b.say)}</td><td class="scr">${e(b.screen)}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="loop"><b>되감기</b> ${e(a.loop)}</p>
    <details><summary>이 기획에서 써도 되는 사실 ${a.facts.length}개</summary><dl class="facts">${a.facts.map(([k, v]) => `<dt>${e(k)}</dt><dd>${e(v)}</dd>`).join('')}</dl></details>
    <p class="acts"><button class="btn" data-use="${i}">이 기획으로 점검기 채우기</button><button class="btn ghost" data-copyangle="${i}">대본만 복사</button></p>
  </article>`;
}

export function briefPage({ origin, b, d, md }) {
  const yt = b.youtube;
  const body = `
<main class="brief">
  <nav class="crumb"><a href="/">${NAME}</a> / ${e(b.name)}</nav>
  <header class="bhead">
    <p class="kicker">${e(b.weekLabel)} · 최근 ${b.weeks}주${b.total ? ` · ${b.total}곳 가운데` : ''}</p>
    <h1>${e(b.name)} <span>쇼츠 기획서</span></h1>
    <p class="lead">${e(b.summary)}</p>
    ${b.mock ? '<p class="warn">지금은 <b>예시 데이터</b>입니다. 이름과 숫자는 지어낸 것이고 실제 순위가 아닙니다.</p>' : ''}
    <p class="links"><a class="btn" href="${e(b.source)}" rel="noopener">GenRank.com에서 이 순위 원본 보기</a><a class="btn ghost" href="/api/brief?key=${e(b.key)}&format=md">에이전트용 마크다운</a>${d.category.key.startsWith('people') ? '' : `<a class="btn ghost" href="/race.html?key=${e(b.key)}">경주 영상으로 미리 보기</a>`}</p>
  </header>

  <section class="board" aria-label="이번 주 순위">
    <table class="rank"><thead><tr><th>이번 주</th><th>이름</th><th>지난주</th><th>최근 ${b.weeks}주</th></tr></thead><tbody>
      ${b.ranking.map((r) => { const dlt = r.previous_rank == null ? null : r.previous_rank - r.rank; return `<tr><td class="rk">${r.rank}</td><td>${e(r.name)}</td><td class="${dlt > 0 ? 'up' : dlt < 0 ? 'down' : ''}">${rankWord(r.previous_rank)}${dlt > 0 ? ` <span>▲${dlt}</span>` : dlt < 0 ? ` <span>▼${-dlt}</span>` : ''}</td><td>${spark(r.ranks)}</td></tr>`; }).join('')}
    </tbody></table>
    <ul class="rules">${b.cautions.map((c) => `<li>${e(c)}</li>`).join('')}</ul>
  </section>

  <nav class="tabs" aria-label="기획">${b.angles.map((a, i) => `<a href="#a${i + 1}"><span>기획 ${i + 1}</span>${e(a.label)}</a>`).join('')}<a href="#check"><span>초안</span>점검기</a></nav>
  ${b.angles.map(angleHtml).join('')}

  <section class="two">
    ${b.queries.length ? `<div><h2>사람들이 AI에 묻는 말</h2><p class="sub">GenRank.com이 이 카테고리에서 AI에 묻는 질문입니다. 제목과 설명 첫 두 줄에 이 말이 들어가면 찾는 사람이 쓰는 말과 맞습니다.</p><ul class="qs">${b.queries.map((q) => `<li>${e(q)}</li>`).join('')}</ul></div>` : ''}
    ${yt ? `<div><h2>AI가 출처로 든 곳</h2><p class="sub">${e(yt.note)}</p>
      <ul class="cites">${yt.top.map((t) => `<li><span>${e(t.domain)}</span>${bar(Math.round((t.responses / Math.max(1, yt.top[0].responses)) * 100))}<b>${t.responses}</b></li>`).join('')}</ul>
      ${yt.videos.length ? `<p class="cap">AI가 인용한 유튜브 영상</p><ul class="vids">${yt.videos.map((v) => `<li><a href="${e(v.url)}" rel="noopener nofollow">${e(v.title || v.url)}</a></li>`).join('')}</ul>` : ''}</div>` : ''}
  </section>

  <section id="check" class="check">
    <h2>초안 점검기</h2>
    <p class="sub">쓴 것을 붙여 넣으면 규칙으로 바로 채점하고, 글 속 순위와 숫자를 이번 주 데이터와 맞춰 봅니다. 여기까지는 AI 키가 필요 없고 아무것도 서버로 보내지 않습니다.</p>
    <div class="form">
      <label>제목<input id="fTitle" type="text" maxlength="120"></label>
      <label>썸네일 글자<input id="fThumb" type="text" maxlength="40"></label>
      <label class="wide">대본 <span class="muted">첫 줄이 첫 문장입니다. 장면은 줄을 바꿔 적고, 화면은 [화면: …]으로 적습니다.</span><textarea id="fScript" rows="9"></textarea></label>
    </div>
    <div id="report" class="report" aria-live="polite"></div>

    <details class="ai" id="ai">
      <summary>AI에게 고쳐 달라고 하기 <span class="muted">내 Claude 또는 OpenAI 키 사용</span></summary>
      <p class="sub">키는 이 브라우저 탭에만 두고, 이 사이트 서버로는 보내지 않습니다. 요청은 브라우저에서 AI 회사로 바로 갑니다. 탭을 닫으면 키가 지워집니다. 사용료는 키 주인의 계정에 청구됩니다.</p>
      <div class="form">
        <label>AI 회사<select id="aiVendor"><option value="anthropic">Claude (Anthropic)</option><option value="openai">OpenAI</option></select></label>
        <label>모델 이름<input id="aiModel" type="text" autocomplete="off" spellcheck="false"></label>
        <label class="wide">API 키<input id="aiKey" type="password" autocomplete="off" spellcheck="false" placeholder="이 탭에만 보관"></label>
      </div>
      <p class="acts"><button class="btn" id="aiReview">내 초안 평가받기</button><button class="btn ghost" id="aiWrite">이 기획으로 대본 새로 쓰기</button></p>
      <pre id="aiOut" class="aiout" aria-live="polite" hidden></pre>
      <p id="aiNote" class="muted" hidden>AI가 쓴 글도 위 점검기에 넣어 숫자를 다시 맞춰 보세요.</p>
    </details>
  </section>

  <section class="desc">
    <h2>영상 설명 글</h2>
    <pre id="descText">${e(b.description)}</pre>
    <button class="btn" data-copy="#descText">복사</button>
  </section>
</main>`;
  return shell({
    origin, path: `/c/${b.key}`,
    title: `${b.name} 쇼츠 기획서 (${b.weekLabel}) | ${NAME}`,
    desc: `${b.summary} AI 추천 순위로 쓰는 ${b.name} 쇼츠 첫 문장, 제목, 장면표. 출처: GenRank.com`,
    body, data: { d: { category: d.category, weeks: d.weeks, runners: d.runners, top10: d.top10, surfaces: d.surfaces.map((s) => ({ name: s.name })) }, angles: b.angles.map((a) => ({ label: a.label, hook: a.pick.hook, title: a.pick.title, thumb: a.thumb, beats: a.beats })), md },
    ld: { '@context': 'https://schema.org', '@type': 'Article', headline: `${b.name} 쇼츠 기획서 (${b.weekLabel})`, description: b.summary, inLanguage: 'ko', dateModified: b.week, isBasedOn: b.source, publisher: { '@type': 'Organization', name: NAME } },
  });
}

export function errorPage({ origin, path, status, message }) {
  return shell({ origin, path, title: `찾을 수 없습니다 | ${NAME}`, desc: message, body: `<main class="home"><section class="hero"><p class="kicker">${status}</p><h1>기획서를 만들지 못했습니다.</h1><p class="lead">${e(message)}</p><p><a class="btn" href="/">처음으로</a></p></section></main>` });
}
