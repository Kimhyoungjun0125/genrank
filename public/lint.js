// 제목, 첫 문장, 대본을 규칙으로 점검한다. AI 키 없이 브라우저와 서버에서 똑같이 돈다.
// 제목과 첫 문장 규칙은 youtube-agent-skill(MIT, Jake Schincariol)의 title.py, hookscore.py 를
// 한국어에 맞게 옮긴 것이다. 원본은 영어 낱말을 세므로 낱말 목록과 길이 기준은 새로 정했다.
// 사실 확인(factCheck)은 이 작품에서 새로 만든 것으로, 글 속 숫자를 GenRank 데이터와 맞춰 본다.

const DESKTOP = 60, MOBILE = 40, HARD = 100;
const VAGUE = ['대박', '충격', '역대급', '미친', '미쳤', '레전드', '소름', '놀라운', '엄청난', '어마어마', '무조건', '완벽', '끝판왕', '실화', '경악',
  'amazing', 'incredible', 'insane', 'crazy', 'huge', 'ultimate', 'secret', 'epic', 'perfect'];
const FILLER = ['안녕하세요', '여러분', '오늘은', '오늘', '이번 영상', '구독', '좋아요', '채널', '그냥', '진짜', '정말', '약간', '사실', '일단', '아무튼'];
const STOP = new Set(['이', '그', '저', '및', '또', '더', '의', '를', '을', '은', '는', '가', '에', '와', '과', 'the', 'a', 'of', 'to', 'in', 'and', 'is']);

const words = (t) => t.toLowerCase().match(/[0-9a-z가-힣%]+/g) || [];
const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
const has = (t, list) => list.filter((w) => t.toLowerCase().includes(w));
const names = (d) => (d ? [...new Set([...(d.runners || []), ...(d.top10 || [])].map((r) => r.name))] : []);

// ── 제목과 썸네일 글자 ──
export function lintTitle(title, thumb = '', d = null) {
  const t = title.trim(), n = [...t].length, issues = [], good = [];
  if (!t) return { title: t, chars: 0, score: 0, issues: [['empty', '제목이 비어 있습니다']], good: [] };
  if (n > HARD) issues.push(['length', `${n}자. 유튜브 제목은 ${HARD}자까지입니다`]);
  else if (n > DESKTOP) issues.push(['length', `${n}자. PC 검색 결과에서 ${DESKTOP}자 근처에서 잘립니다`]);
  else good.push(`${n}자. PC 검색 결과에서 잘리지 않는 길이`);
  if (n > MOBILE) issues.push(['mobile', `휴대전화 홈에서는 "${[...t].slice(0, MOBILE).join('').trim()}…"까지만 보일 수 있습니다. 주인공이 그 안에 있는지 보세요`]);
  const caps = t.split(/\s+/).filter((w) => /^[A-Z]{3,}$/.test(w.replace(/[^A-Za-z]/g, '')) && !names(d).some((x) => w.includes(x)));
  if (caps.length > 2) issues.push(['shouting', `전부 대문자인 낱말이 ${caps.length}개. 둘을 넘으면 낚시 글처럼 보입니다`]);
  if (/[!?]{2,}|ㅋㅋ|ㄷㄷ/.test(t)) issues.push(['shouting', '느낌표나 물음표를 겹쳐 썼습니다. 하나면 됩니다']);
  const v = has(t, VAGUE);
  if (v.length) issues.push(['vague', `"${v.join(', ')}" 같은 말 대신 숫자, 이름, 날짜를 쓰세요`]);
  const nm = names(d).filter((x) => t.includes(x));
  const nums = t.match(/\d[\d,.]*\s?(%|위|주|곳|개|번|배|월|일)?/g) || [];
  if (nums.length || nm.length) good.push(`구체적인 것이 들어 있음 (${[...nums.slice(0, 3).map((x) => x.trim()), ...nm.slice(0, 2)].join(', ')})`);
  else issues.push(['no-number', '숫자, 날짜, 이름이 없습니다. 하나만 넣어도 가장 크게 좋아집니다']);
  if (/\?$/.test(t)) good.push('질문으로 끝나 궁금증을 남김');
  const front = [...t].slice(0, 14).join('');
  if (has(front, FILLER).length && !nums.length) issues.push(['front-load', '앞머리가 군말입니다. 주인공을 앞으로 옮기세요']);
  if (thumb.trim()) {
    const tw = new Set(words(t).filter((w) => !STOP.has(w))), hw = words(thumb).filter((w) => !STOP.has(w));
    const shared = hw.filter((w) => tw.has(w));
    if (shared.length) issues.push(['duplicate', `썸네일 글자가 제목과 겹칩니다 (${shared.join(', ')}). 썸네일은 제목이 안 한 말을 해야 합니다`]);
    else good.push('썸네일과 제목이 서로 다른 말을 함');
    if (words(thumb).length > 3) issues.push(['thumb-length', `썸네일 글자가 ${words(thumb).length}낱말. 작은 화면에서는 셋까지만 읽힙니다`]);
  }
  return { title: t, chars: n, score: clamp(100 - 14 * issues.length + 4 * good.length), issues, good };
}

// ── 첫 문장(후킹) ──
const CONCRETE = /\d[\d,.]*\s?(%|위|주|곳|개|번|배|명|년|월|일|초|분|만|천)?/g;
const YOU = /당신|여러분|너희|너는|네가|님들|우리 동네|내 |나만|셨나요|시나요|하세요\?|아세요|있나요|인가요|일까요|겠어요|맞히|맞혀/g;
const STAKE = /뺏|내줬|내주|밀려|밀렸|탈락|떨어|잃|놓치|손해|실패|망|사라|추월|역전|뒤집|무너|위기|빠졌|제쳤|제치|바뀌|바뀐|바꿨|처음으로|한 번도/g;
const CURIOUS = /왜|어떻게|누가|누구|어디|뭐|무엇|몇|과연|알고 보니|그런데|하지만|아니었|정체|따로 있/g;
const CLOSED = /때문|그래서|덕분에|이유는/;
const PROPS = { SPECIFICITY: '구체성', ADDRESS: '시청자에게 말 걸기', STAKES: '걸린 것', CURIOSITY: '궁금증', BREVITY: '길이' };
const FIX = {
  SPECIFICITY: '꾸미는 말 하나를 숫자, 이름, 날짜로 바꾸세요',
  ADDRESS: '보는 사람에게 묻는 말로 바꾸세요 (예: …맞혀 보세요, …아세요?)',
  STAKES: '무엇이 바뀌었는지, 누가 밀려났는지를 넣으세요',
  CURIOSITY: '답을 문장 안에서 말하지 말고 물음으로 남기세요',
  BREVITY: '공백 빼고 12~45자가 한 호흡입니다. 소리 내 읽고 숨이 차는 곳에서 끊으세요',
};
// 스킬의 21개 후킹 공식 가운데 순위 데이터로 쓸 수 있는 것만 한국어 패턴으로 옮겼다
const FORMULAS = [
  ['통계 (The Statistic)', [/\d+\s?%/, /\d+\s?곳 중 \d+\s?곳/, /\d+\s?(번|회) 중/]],
  ['전과 후 (Before and After)', [/\d+위에서 \d+위/, /에서 .{1,12}(으)?로/, /\d+주 만에/]],
  ['비교 (The Comparison)', [/vs|대 /i, /(은|는) .{1,14}, .{1,14}(은|는)/, /마다 (답이 )?달/]],
  ['최고·최저 (The Superlative)', [/1위/, /가장 많이/, /내내/]],
  ['질문 (The Question)', [/\?$/, /물었|물어/, /추천해|알려 ?줘/]],
  ['뒤집기 (Contrarian Flip)', [/아니었/, /인 줄 알았/, /알고 보니/, /따로 있/]],
  ['공개 (The Reveal)', [/보여 ?드|공개/, /직접 물/, /결과는/]],
  ['직접 부르기 (The Direct Address)', [/맞혀|맞히/, /아세요|아시나요/, /당신|여러분/]],
];

export function scoreHook(text, d = null) {
  const t = text.trim(), bare = t.replace(/\s/g, '');
  if (!t) return { hook: t, verdict: 0, band: '약함', parts: {}, formula: null, weakest: null, fix: null };
  const nm = names(d).filter((x) => t.includes(x)).length;
  const nums = (t.match(CONCRETE) || []).length;
  const parts = {
    SPECIFICITY: clamp(34 + nums * 22 + Math.min(24, nm * 12) - has(t, VAGUE).length * 16 - has(t, FILLER).length * 8),
    ADDRESS: clamp(26 + (t.match(YOU) || []).length * 26 + (/\?/.test(t) ? 18 : 0)),
    STAKES: clamp(22 + (t.match(STAKE) || []).length * 26 + (nums ? 14 : 0)),
    CURIOSITY: clamp(24 + (t.match(CURIOUS) || []).length * 17 + (/\?$/.test(t) ? 18 : 0) - (CLOSED.test(t) ? 18 : 0)),
    BREVITY: bare.length >= 12 && bare.length <= 45 ? 100 : bare.length < 12 ? clamp(100 - (12 - bare.length) * 9) : clamp(100 - (bare.length - 45) * 4),
  };
  const vals = Object.values(parts);
  const verdict = Math.round(0.6 * (vals.reduce((a, b) => a + b, 0) / vals.length) + 0.4 * Math.min(...vals));
  let formula = null, hits = 0;
  for (const [name, pats] of FORMULAS) { const k = pats.filter((p) => p.test(t)).length; if (k > hits) { formula = name; hits = k; } }
  const weakest = Object.keys(parts).reduce((a, b) => (parts[b] < parts[a] ? b : a));
  return {
    hook: t, verdict, band: verdict >= 72 ? '강함' : verdict >= 55 ? '쓸 만함' : '약함',
    parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [PROPS[k], v])),
    formula, weakest: PROPS[weakest], fix: FIX[weakest],
  };
}

// ── 사실 확인: 글 속 순위와 숫자를 GenRank 데이터와 맞춰 본다 ──
const OVERCLAIM = [
  [/(인기|판매|매출|점유율|선호도|만족도)\s?(순위\s?)?\d*\s?1위/, '인기·판매 1위'],
  [/(제일|가장)\s?(맛있|좋은|싼|저렴|유명|잘 ?나가|잘 ?팔)/, '가장 맛있다·좋다'],
  [/국민\s?[가-힣]+|검증된|보장|무조건 여기|믿고 (먹|사|쓰)/, '품질을 보증하는 말'],
  [/최고의|넘버원|No\.?\s?1/i, '최고라는 말'],
];
export function factCheck(text, d) {
  const out = [];
  if (!d || !text.trim()) return out;
  const n = d.weeks.length, S = d.surfaces.length;
  const all = [...d.runners];
  for (const r of d.top10 || []) if (!all.some((x) => x.id === r.id)) all.push({ ...r, ranks: [] });
  const sentences = text.split(/(?<=[.!?。\n])/).map((s) => s.trim()).filter(Boolean);
  for (const s of sentences) {
    const here = all.filter((r) => s.includes(r.name)).sort((a, b) => b.name.length - a.name.length);
    for (const r of here) {
      // "N위 이름"(순위가 앞)과 "이름 … N위"(순위가 뒤)를 모두 본다. 뒤쪽은 이름 뒤 20자 안, 다른 이름이 나오기 전까지만.
      const at = s.indexOf(r.name), found = [];
      const before = s.slice(Math.max(0, at - 8), at).match(/(\d+)\s?위(는|은)?\s*$/);
      if (before) found.push(+before[1]);
      const rest = s.slice(at + r.name.length), tail = rest.slice(0, 20);
      const stop = here.filter((x) => x !== r).map((x) => tail.indexOf(x.name)).filter((i) => i >= 0);
      const scope = stop.length ? tail.slice(0, Math.min(...stop)) : tail;
      for (const m of scope.matchAll(/(\d+)\s?위(는|은)?\s*/g)) {
        // 바로 뒤에 다른 이름이 오면 그 이름의 순위다 ("2위 서울대병원, 3위 삼성병원")
        const next = rest.slice(m.index + m[0].length);
        if (all.some((x) => x !== r && next.startsWith(x.name))) continue;
        found.push(+m[1]);
      }
      for (const k of found) {
        const seen = new Set([r.rank, r.previous_rank, ...(r.ranks || [])].filter((x) => x != null));
        if (k === r.rank) out.push(['ok', `${r.name} ${k}위: 이번 주 순위와 같음`]);
        else if (seen.has(k)) out.push(['ok', `${r.name} ${k}위: 최근 ${n}주 안에 있던 순위 (이번 주는 ${r.rank}위)`]);
        else out.push(['bad', `${r.name} ${k}위: 데이터에 없는 순위입니다. 이번 주는 ${r.rank}위`]);
      }
      const st = s.match(/(\d+)\s?주\s?(연속|째|내내|동안)/);
      if (st && r.ranks?.length && /1위/.test(s)) {
        const firsts = r.ranks.filter((x) => x === 1).length;
        let run = 0; for (let i = r.ranks.length - 1; i >= 0 && r.ranks[i] === 1; i--) run++;
        const k = +st[1];
        if (k === run || k === firsts) out.push(['ok', `${r.name} ${k}주 1위: 데이터와 같음`]);
        else out.push(['bad', `${r.name} ${k}주 1위: 데이터로는 최근 ${n}주 중 1위 ${firsts}주, 지금 연속 ${run}주`]);
        break;
      }
    }
    const ai = s.match(/AI\s?(서비스\s?)?(\d+)\s?(곳|개|군데)/);
    if (ai && S && +ai[2] > S) out.push(['bad', `AI ${ai[2]}곳: GenRank가 이 카테고리에서 물은 AI 서비스는 ${S}곳입니다`]);
  }
  // 따옴표 안은 남의 말(질문 인용)이므로 과장 검사에서 뺀다
  for (const own of text.replace(/["“][^"”\n]*["”]/g, '').split(/(?<=[.!?\n])/).map((x) => x.trim()).filter(Boolean)) {
    for (const [re, label] of OVERCLAIM) if (re.test(own)) out.push(['warn', `${label}로 읽히는 표현: "${own.slice(0, 40)}". 이 순위는 AI가 답변에서 추천한 횟수이고 품질·판매 순위가 아닙니다`]);
  }
  if (/1위|순위|랭킹/.test(text) && !/AI|인공지능|에이아이/i.test(text)) out.push(['warn', 'AI가 추천한 순위라는 말이 없습니다. 인기 순위로 오해될 수 있습니다']);
  if (!/genrank|젠랭크/i.test(text)) out.push(['warn', '출처가 없습니다. "출처: GenRank.com"을 넣으세요']);
  else out.push(['ok', '출처 표기 있음']);
  const seenMsg = new Set();
  return out.filter(([k, m]) => !seenMsg.has(k + m) && seenMsg.add(k + m));
}

// ── 대본 전체 점검 ──
export function lintScript(text, d = null) {
  const t = text.trim();
  const lines = t.split(/\n+/).map((l) => l.replace(/^\s*(\[[^\]]*\]|\d+[.)]|[-*])\s*/, '').trim()).filter(Boolean);
  const spoken = lines.join(' ').replace(/\[[^\]]*\]/g, '');
  const syl = spoken.replace(/[^0-9a-zA-Z가-힣]/g, '').length;
  const secs = Math.round(syl / 5.5); // 또박또박 읽는 내레이션 기준 1초에 약 5.5자
  const issues = [], good = [];
  const hook = scoreHook(lines[0] || '', d);
  if (hook.verdict < 55) issues.push(['hook', `첫 문장이 약합니다 (${hook.verdict}점). ${hook.fix}`]);
  else good.push(`첫 문장 ${hook.verdict}점 (${hook.band})`);
  if (has((lines[0] || '') + (lines[1] || ''), ['안녕하세요', '구독', '채널', '시작하기 전에']).length) issues.push(['intro', '인사, 채널 소개, 구독 부탁으로 시작합니다. 30초 영상에서는 이 자리에서 떠납니다']);
  if (secs > 58) issues.push(['length', `읽으면 약 ${secs}초. 쇼츠는 60초 안에 끝나야 하고, 한 장면은 20~55초가 알맞습니다`]);
  else if (secs < 12) issues.push(['length', `읽으면 약 ${secs}초. 주장 하나와 뒤집는 한 줄이 들어가기엔 짧습니다`]);
  else good.push(`읽으면 약 ${secs}초`);
  const asks = (t.match(/구독|좋아요|댓글|알림|팔로우/g) || []).length;
  if (asks > 1) issues.push(['close', `부탁이 ${asks}번 나옵니다. 끝에 하나만 하세요`]);
  if (lines.length >= 3 && !/\[(화면|ON SCREEN)[^\]]*\]/i.test(t)) issues.push(['screen', '장면마다 화면에 무엇이 보이는지 적지 않았습니다. [화면: …]으로 적으세요']);
  const last = lines.at(-1) || '';
  if (/입니다\.?$|였습니다\.?$/.test(last) && !/\?/.test(last) && !/젠랭크|GenRank/i.test(last)) issues.push(['ending', '마지막이 설명으로 흐려집니다. 한 줄로 끊거나 첫 문장으로 이어지는 물음으로 끝내세요']);
  const facts = factCheck(t, d);
  const bad = facts.filter((f) => f[0] === 'bad').length, warn = facts.filter((f) => f[0] === 'warn').length;
  return { seconds: secs, hook, issues, good, facts, score: clamp(100 - 12 * issues.length - 18 * bad - 6 * warn + 3 * good.length) };
}
