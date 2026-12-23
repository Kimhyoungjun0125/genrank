// 순위 데이터를 쇼츠 기획서로 바꾼다. 브라우저, 서버, 에이전트용 주소가 함께 쓴다.
// 여기서 쓰는 숫자는 모두 GenRank 응답에서 센 것이고, 지어낸 숫자는 없다.
import { findStory, aiPicks, wk, catName, rankWord } from './story.js';
import { lintTitle, scoreHook } from './lint.js';

const uniq = (a) => [...new Set(a.filter(Boolean))];
const rankHooks = (list, d) => uniq(list).map((h) => scoreHook(h, d)).sort((a, b) => b.verdict - a.verdict);
const rankTitles = (list, thumb, d) => uniq(list).map((t) => lintTitle(t, thumb, d)).sort((a, b) => b.score - a.score);
const short = (s) => s;
// 받침에 따라 조사를 고른다. 한글이 아니면 끝 글자의 소리로 짐작한다(BBQ는 "큐", 7은 "칠").
export function josa(word, withBatchim, without) {
  const w = word.replace(/\s*\([^)]*\)\s*$/, '').trim(), c = w.at(-1) || '';
  let b;
  if (/[가-힣]/.test(c)) b = (c.charCodeAt(0) - 0xac00) % 28 !== 0;
  else if (/\d/.test(c)) b = '013678'.includes(c);
  else b = /[lmnLMN]$/.test(w) || /(ng|ck|ok|op|ip|up|et|it|ot|le)$/i.test(w);
  return word + (b ? withBatchim : without);
}
const J = (w, pair) => josa(w, ...pair.split('/'));

// 장면표: 30초 안팎. 스킬(yt-script, yt-shorts)의 순서를 따른다 — 첫 문장, 무엇을 할지 한 줄, 한 장면에 하나, 약속한 것 보여 주기, 부탁은 하나.
const beats = (rows) => rows.filter(Boolean).map(([t, say, screen]) => ({ t, say, screen }));
const SRC = 'AI가 추천한 횟수를 모은 순위입니다. 출처는 젠랭크 닷컴.';

function rankAngle(d, st, cat, S) {
  const n = d.weeks.length, w = st.win, top = d.runners.slice(0, 3);
  const podium = `1위 ${top[0]?.name}, 2위 ${top[1]?.name}, 3위 ${top[2]?.name}`;
  const fresh = (d.top10 || []).find((r) => r.previous_rank == null && r.rank <= 6 && d.previous_week);
  const base = { id: 'rank', facts: [['이번 주', wk(d.week_start)], ...top.map((r) => [`${r.rank}위`, `${r.name} (지난주 ${rankWord(r.previous_rank)})`])] };
  if (st.kind === 'upset') {
    const p = st.prev, now = rankWord(p.ranks.at(-1));
    return { ...base, label: '1위가 바뀌었다', what: `최근 ${n}주 중 ${st.prevRun}주 1위였던 ${p.name}, 지금은 ${now}. 이번 주 1위는 ${w.name}.`,
      hooks: [`${n}주 중 ${st.prevRun}주 AI 추천 1위였던 ${p.name}, 누가 제쳤는지 아세요?`, `AI 추천 1위가 바뀌었다. ${p.name} 다음은 누구?`, `${p.name} 아니었다. 이번 주 AI가 가장 많이 추천한 ${J(cat, '은/는')}?`, `AI ${S}곳에 물었더니 ${cat} 1위가 뒤집혔다`, `${n}주 중 ${st.prevRun}주 1위, 그런데 이번 주는 ${now}`],
      titles: [`${st.prevRun}주 1위 ${p.name}, AI 추천 1위 내줬다`, `AI ${S}곳이 추천한 ${cat} 1위가 바뀌었다`, `${p.name} 제친 AI 추천 1위는? (${wk(d.week_start)})`, `AI가 추천하는 ${cat} 순위, ${n}주 만에 뒤집힘`],
      thumb: '자리 바뀜', onscreen: `${st.prevRun}주 1위 → ${now}`,
      beats: beats([['0-2초', `최근 ${n}주 중 ${st.prevRun}주 AI 추천 1위였던 ${p.name}, 누가 제쳤을까?`, `${p.name} 이름 위에 "1위" 딱지가 떨어지는 장면. 글자: ${st.prevRun}주 1위 → ${now}`], ['2-8초', `AI 서비스 ${S}곳에 매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개가 차례로 뜸`], ['8-18초', `${J(p.name, '은/는')} 최근 ${n}주 가운데 ${st.prevRun}주 동안 1위였습니다.`, `${n}주 순위 그래프. ${p.name} 선이 1위에 머무는 구간 강조`], ['18-26초', `그런데 이번 주 1위는 ${w.name}. ${J(p.name, '은/는')} ${now}입니다.`, `${w.name} 선이 올라와 교차하는 순간에서 멈춤. 이번 주 순위표: ${podium}`], ['26-30초', `다음 주에는 누가 1위일까요? ${SRC}`, '글자: 출처: GenRank.com']]),
      loop: `마지막 물음 "다음 주에는 누가 1위일까요?"가 첫 문장 "누가 제쳤을까?"로 다시 이어집니다.` };
  }
  if (st.kind === 'climb' || fresh) {
    const c = st.kind === 'climb' ? st.climber.r : null;
    if (c) return { ...base, label: '급상승', what: `${c.name}, ${n}주 사이 ${c.ranks[0]}위에서 ${c.ranks.at(-1)}위로. 이번 주 1위는 ${w.name}.`,
      hooks: [`${n}주 만에 ${c.ranks[0]}위에서 ${c.ranks.at(-1)}위. AI가 갑자기 추천하기 시작한 ${J(cat, '은/는')}?`, `${c.name}, AI 추천 순위 ${c.ranks[0]}위에서 ${c.ranks.at(-1)}위로 올라섰다`, `AI ${S}곳의 추천이 바뀌었다. ${st.climber.gain}계단 오른 곳은 어디?`, `${c.ranks[0]}위였던 곳이 ${n}주 만에 ${c.ranks.at(-1)}위. 누구게요?`],
      titles: [`${c.name}, AI 추천 ${c.ranks[0]}위에서 ${c.ranks.at(-1)}위로 (${n}주)`, `AI가 추천하는 ${cat}, ${n}주 사이 ${st.climber.gain}계단 오른 곳`, `${n}주 만에 ${st.climber.gain}계단. AI 추천 순위 급상승 ${cat}`],
      thumb: `${st.climber.gain}계단 상승`, onscreen: `${c.ranks[0]}위 → ${c.ranks.at(-1)}위`,
      beats: beats([['0-2초', `${n}주 만에 ${c.ranks[0]}위에서 ${c.ranks.at(-1)}위. AI가 갑자기 추천하기 시작한 ${J(cat, '은/는')}?`, `순위표에서 한 줄이 위로 치고 올라가는 장면. 글자: ${c.ranks[0]}위 → ${c.ranks.at(-1)}위`], ['2-8초', `AI 서비스 ${S}곳에 매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개`], ['8-20초', `${wk(d.weeks[0])}에는 ${c.ranks[0]}위였습니다. 그리고 이번 주, ${c.ranks.at(-1)}위.`, `${n}주 순위 그래프에서 ${c.name} 선만 색칠`], ['20-26초', `주인공은 ${c.name}. 이번 주 1위는 ${w.name}.`, `이번 주 순위표: ${podium}`], ['26-30초', `다음 주에도 오를까요? ${SRC}`, '글자: 출처: GenRank.com']]),
      loop: `"다음 주에도 오를까요?"에서 첫 장면의 치고 올라가는 순위표로 돌아갑니다.` };
    return { ...base, label: '새로 들어온 곳', what: `${fresh.name}, 지난주 순위에 없다가 이번 주 ${fresh.rank}위. 이번 주 1위는 ${w.name}.`,
      hooks: [`지난주엔 순위에 없었다. 이번 주 AI 추천 ${fresh.rank}위에 처음 뜬 ${J(cat, '은/는')}?`, `AI ${S}곳이 이번 주 처음 추천하기 시작한 곳, 어디일까요?`, `${fresh.name}, 이번 주 AI 추천 순위에 ${fresh.rank}위로 등장`],
      titles: [`지난주엔 없던 ${fresh.name}, AI 추천 ${fresh.rank}위`, `AI가 이번 주 새로 추천한 ${cat} (${wk(d.week_start)})`, `AI 추천 순위에 새로 뜬 곳, ${fresh.rank}위 ${fresh.name}`],
      thumb: '신규 진입', onscreen: `없음 → ${fresh.rank}위`,
      beats: beats([['0-2초', `지난주엔 순위에 없었다. 이번 주 AI 추천 ${fresh.rank}위에 처음 뜬 ${J(cat, '은/는')}?`, `순위표 ${fresh.rank}위 칸이 비어 있다가 이름이 채워짐`], ['2-8초', `AI 서비스 ${S}곳에 매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개`], ['8-22초', `이번 주 ${fresh.rank}위는 ${fresh.name}. 지난주 순위에는 없던 이름입니다.`, `지난주 순위표와 이번 주 순위표를 나란히`], ['22-27초', `1위는 ${w.name}.`, `이번 주 순위표: ${podium}`], ['27-30초', `다음 주에도 남아 있을까요? ${SRC}`, '글자: 출처: GenRank.com']]),
      loop: `"다음 주에도 남아 있을까요?"에서 빈칸이 채워지는 첫 장면으로 돌아갑니다.` };
  }
  if (st.kind === 'reign') return { ...base, label: '안 내려오는 1위', what: `${w.name}, ${n}주 내내 1위.`,
    hooks: [`${n}주 내내 AI 추천 1위. ${cat}에서 한 번도 안 내려온 곳은?`, `AI ${S}곳에 ${n}주 동안 물었다. 1위는 한 번도 안 바뀌었다`, `${w.name}, AI 추천 순위 ${n}주 연속 1위`, `2위는 계속 바뀌는데 1위는 ${n}주째 그대로. 어디일까요?`],
    titles: [`${n}주 연속 AI 추천 1위, ${w.name}`, `AI ${S}곳이 ${n}주 내내 1위로 꼽은 ${cat}`, `AI 추천 ${cat} 순위, ${n}주째 안 바뀐 1위`],
    thumb: `${n}주째 그대로`, onscreen: `${n}주 연속`,
    beats: beats([['0-2초', `${n}주 내내 AI 추천 1위. ${cat}에서 한 번도 안 내려온 곳은?`, `달력 ${n}칸에 "1위" 도장이 연달아 찍힘`], ['2-8초', `AI 서비스 ${S}곳에 매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개`], ['8-20초', `2위와 3위는 주마다 바뀌었습니다. 이번 주는 2위 ${top[1]?.name}, 3위 ${top[2]?.name}.`, `${n}주 순위 그래프. 아래쪽 선들이 엇갈림`], ['20-26초', `그런데 1위는 ${n}주 동안 ${w.name}. 한 번도 바뀌지 않았습니다.`, `맨 윗줄만 곧게 이어지는 선 강조`], ['26-30초', `언제 바뀔까요? ${SRC}`, '글자: 출처: GenRank.com']]),
    loop: `"언제 바뀔까요?"에서 도장이 찍히는 달력으로 돌아갑니다.` };
  return { ...base, label: '이번 주 순위', what: `이번 주 ${podium}.`,
    hooks: [`AI ${S}곳에 물었다. ${cat} 추천 1위는 어디일까요?`, `AI한테 ${cat} 추천해 달라고 하면 어디가 제일 많이 나올까?`, `이번 주 AI 추천 ${cat}, 1위 ${w.name} 2위 ${top[1]?.name}`],
    titles: [`AI ${S}곳이 추천한 ${cat} 1위는? (${wk(d.week_start)})`, `AI가 가장 많이 추천한 ${cat} TOP 3`, `${w.name} 1위. AI 추천 ${cat} 순위`],
    thumb: 'AI의 선택', onscreen: `AI ${S}곳의 답`,
    beats: beats([['0-2초', `AI ${S}곳에 물었다. ${cat} 추천 1위는 어디일까요?`, `질문이 입력되는 화면`], ['2-8초', `매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개`], ['8-22초', `3위 ${top[2]?.name}, 2위 ${top[1]?.name}.`, '3위부터 한 줄씩 공개'], ['22-27초', `1위는 ${w.name}.`, '1위 공개'], ['27-30초', `다음 주에는 바뀔까요? ${SRC}`, '글자: 출처: GenRank.com']]),
    loop: `"다음 주에는 바뀔까요?"에서 질문 입력 화면으로 돌아갑니다.` };
}

// 한 주 사이에 가장 많이 오른 곳. 순위 기획의 주인공과 겹치면 만들지 않는다.
function moverAngle(d, st, cat, S, taken) {
  const m = (d.top10 || []).filter((r) => r.previous_rank != null && r.previous_rank - r.rank >= 2 && !taken.includes(r.name)).sort((a, b) => (b.previous_rank - b.rank) - (a.previous_rank - a.rank) || a.rank - b.rank)[0];
  if (!m) return null;
  const g = m.previous_rank - m.rank, passed = (d.top10 || []).filter((r) => r.previous_rank != null && r.previous_rank < m.previous_rank && r.rank > m.rank).map((r) => r.name).slice(0, 3);
  return { id: 'mover', label: '한 주 만에 오른 곳', what: `${m.name}, 지난주 ${m.previous_rank}위에서 이번 주 ${m.rank}위로.${passed.length ? ` 제친 곳: ${passed.join(', ')}.` : ''}`,
    facts: [['이번 주', `${m.name} ${m.rank}위`], ['지난주', `${m.previous_rank}위`], ...(passed.length ? [['이번 주에 앞지른 곳', passed.join(', ')]] : [])],
    hooks: [`한 주 만에 ${m.previous_rank}위에서 ${m.rank}위. AI가 이번 주 갑자기 더 추천한 ${J(cat, '은/는')} 어디일까요?`, `지난주 ${m.previous_rank}위, 이번 주 ${m.rank}위. 일주일 사이 AI 추천이 바뀐 곳 아세요?`, passed.length ? `${passed[0]} 제쳤다. 이번 주 AI 추천 ${m.rank}위에 오른 곳은 누구?` : null, `${m.name}, AI 추천 순위 한 주 만에 ${g}계단 올랐다`],
    titles: [`${m.name}, 한 주 만에 AI 추천 ${m.previous_rank}위에서 ${m.rank}위`, `일주일 사이 ${g}계단. AI가 더 추천하기 시작한 ${cat}`, passed.length ? `${passed[0]} 제친 ${m.name}, AI 추천 ${m.rank}위` : null],
    thumb: '껑충', onscreen: `${m.previous_rank}위 → ${m.rank}위`,
    beats: beats([['0-2초', `한 주 만에 ${m.previous_rank}위에서 ${m.rank}위. AI가 이번 주 갑자기 더 추천한 ${J(cat, '은/는')} 어디일까요?`, `순위표 한 줄이 위로 뛰어오름. 글자: ${m.previous_rank}위 → ${m.rank}위`], ['2-8초', `AI 서비스 ${S}곳에 매주 같은 질문을 하고, 답에 나온 곳을 센 순위입니다.`, `AI 서비스 이름 ${S}개`], ['8-18초', `지난주 순위표입니다. ${m.previous_rank}위에 있던 이름을 보세요.`, `지난주 순위표, ${m.previous_rank}위 줄 강조`], ['18-26초', `이번 주 ${m.rank}위, ${m.name}.${passed.length ? ` ${passed.join(', ')} 앞으로 올라섰습니다.` : ''}`, '이번 주 순위표로 바뀌며 줄이 올라감'], ['26-30초', `다음 주에는 1위까지 갈까요? ${SRC}`, '글자: 출처: GenRank.com']]),
    loop: `"다음 주에는 1위까지 갈까요?"에서 줄이 뛰어오르는 첫 장면으로 돌아갑니다.` };
}

function splitAngle(d, picks, cat) {
  if (picks.length < 2) return null;
  const solo = picks.filter((p) => !p.tie);
  const distinct = uniq(solo.map((p) => p.r.name));
  const facts = picks.map((p) => [short(p.name), `${p.r.name}${p.tie ? ' (공동)' : ''} — 답변 ${p.trials}개 중 ${p.m}개에서 언급`]);
  const win = d.window ? `${wk(d.window.from_week)}부터 ${wk(d.window.to_week)}까지 4주` : '최근 4주';
  if (distinct.length >= 2 && solo.length >= 2) {
    const a = solo[0], b = solo.find((p) => p.r.name !== a.r.name);
    return { id: 'split', label: 'AI마다 답이 다르다', what: `${J(short(a.name), '은/는')} ${a.r.name}, ${J(short(b.name), '은/는')} ${J(b.r.name, '을/를')} 가장 많이 언급 (${win}).`, facts,
      hooks: [`같은 질문인데 AI마다 답이 달랐다. ${cat}, 누구 말이 맞을까?`, `${J(short(a.name), '은/는')} ${a.r.name}, ${J(short(b.name), '은/는')} ${b.r.name}. AI끼리 추천이 갈렸다`, `AI ${picks.length}곳에 ${J(cat, '을/를')} 물었더니 ${distinct.length}곳으로 갈렸다`, `당신이 쓰는 AI는 어디를 추천할까요? ${cat} 편`],
      titles: [`${J(short(a.name), '은/는')} ${a.r.name}, ${J(short(b.name), '은/는')} ${b.r.name}? AI마다 다른 ${cat} 추천`, `AI ${picks.length}곳에 물었더니 ${distinct.length}곳으로 갈린 ${cat}`, `내가 쓰는 AI는 어디를 추천할까? ${cat} 편`],
      thumb: 'AI끼리 싸움', onscreen: `${distinct.length}곳으로 갈림`,
      beats: beats([['0-2초', `같은 질문인데 AI마다 답이 달랐다. ${cat}, 누구 말이 맞을까?`, `AI 로고 둘이 서로 다른 이름을 들고 마주 봄. 글자: ${distinct.length}곳으로 갈림`], ['2-8초', `AI 서비스 ${picks.length}곳에 같은 질문을 하고, 누구를 가장 많이 언급했는지 셌습니다.`, `AI 서비스 이름 ${picks.length}개`], ['8-22초', picks.slice(0, 4).map((p) => `${J(short(p.name), '은/는')} ${p.r.name}.`).join(' '), 'AI마다 한 줄씩, 이름 옆에 언급 횟수 막대'], ['22-27초', `${distinct.length === picks.length ? '한 곳도 겹치지 않았습니다.' : `${distinct.length}곳으로 갈렸습니다.`} 그래서 순위는 여러 AI를 합쳐서 봅니다.`, '합친 순위표'], ['27-30초', `당신이 쓰는 AI는 어디를 추천하나요? ${SRC}`, '글자: 출처: GenRank.com']]),
      loop: `"당신이 쓰는 AI는 어디를 추천하나요?"가 첫 문장 "AI마다 답이 달랐다"로 이어집니다.` };
  }
  if (distinct.length === 1 && solo.length === picks.length) {
    const x = solo[0].r.name;
    return { id: 'split', label: 'AI가 한목소리', what: `AI ${picks.length}곳 모두 ${J(x, '을/를')} 가장 많이 언급 (${win}).`, facts,
      hooks: [`AI ${picks.length}곳이 전부 같은 곳을 꼽았다. ${cat}에서 어디일까요?`, `AI끼리 의견이 갈리는 일이 많은데, ${J(cat, '은/는')} ${picks.length}곳이 똑같았다`, `${x}, AI ${picks.length}곳 모두가 가장 많이 언급한 ${cat}`],
      titles: [`AI ${picks.length}곳이 전부 꼽은 ${cat} 한 곳`, `AI ${picks.length}곳 만장일치, ${J(cat, '은/는')} ${x}`, `AI끼리 안 갈린 ${cat} 추천 (${picks.length}곳 모두 같은 답)`],
      thumb: '만장일치', onscreen: `${picks.length}곳 모두`,
      beats: beats([['0-2초', `AI ${picks.length}곳이 전부 같은 곳을 꼽았다. ${cat}에서 어디일까요?`, `AI 로고 ${picks.length}개가 같은 쪽을 가리킴`], ['2-8초', `AI 서비스 ${picks.length}곳에 같은 질문을 하고, 누구를 가장 많이 언급했는지 셌습니다.`, `AI 서비스 이름 ${picks.length}개`], ['8-22초', `보통은 AI마다 답이 갈립니다. 그런데 이번에는 ${picks.length}곳이 모두 같았습니다.`, 'AI마다 한 줄씩 같은 이름이 채워짐'], ['22-27초', `바로 ${x}.`, '이름 공개, 언급 횟수 막대'], ['27-30초', `당신 생각과 같나요? ${SRC}`, '글자: 출처: GenRank.com']]),
      loop: `"당신 생각과 같나요?"에서 로고들이 한쪽을 가리키는 첫 장면으로 돌아갑니다.` };
  }
  return null;
}

function askAngle(d, cat) {
  const a = d.asked;
  if (!a || a.answers.length < 3) return null;
  const firsts = uniq(a.answers.map((x) => x.first));
  const cnt = new Map(); a.answers.forEach((x) => cnt.set(x.first, (cnt.get(x.first) || 0) + 1));
  const [top, k] = [...cnt.entries()].sort((x, y) => y[1] - x[1])[0];
  const N = a.answers.length, q = a.text;
  return { id: 'ask', label: '같은 질문, AI의 첫마디', what: `"${q}"에 AI ${N}곳이 맨 먼저 꼽은 곳은 ${firsts.length}가지. ${k > 1 ? `${J(top, '이/가')} ${k}곳으로 가장 많음.` : '한 곳도 겹치지 않음.'}`,
    facts: [['질문', q], ...a.answers.map((x) => [short(x.ai), `맨 먼저 ${x.first} (모두 ${x.named}곳 언급)`])],
    hooks: [`"${q}" AI ${N}곳에 똑같이 물었습니다. 첫마디가 같았을까요?`, `AI ${N}곳에 같은 질문을 했더니 첫 번째로 나온 이름이 ${firsts.length}가지였다`, k > 1 ? `AI ${N}곳 중 ${k}곳이 맨 먼저 꼽은 곳, 어디일까요?` : `AI ${N}곳이 맨 먼저 꼽은 곳이 전부 달랐다`, `AI한테 물으면 맨 먼저 나오는 이름, 맞혀 보세요`],
    titles: [`"${q}" AI ${N}곳에 물었더니`, `AI ${N}곳의 첫마디는 ${firsts.length}가지였다: ${q}`, k > 1 ? `AI ${N}곳 중 ${k}곳이 맨 먼저 말한 이름` : `AI ${N}곳이 전부 다르게 답한 질문`],
    thumb: '첫마디 대결', onscreen: `AI ${N}곳에 질문`,
    beats: beats([['0-2초', `"${q}" AI ${N}곳에 똑같이 물었습니다. 첫마디가 같았을까요?`, `질문이 채팅창에 입력됨. 글자: AI ${N}곳에 질문`], ['2-6초', `답에서 맨 먼저 나온 이름만 봅니다.`, `AI 서비스 이름 ${N}개`], ['6-22초', a.answers.map((x) => `${short(x.ai)}, ${x.first}.`).join(' '), 'AI마다 한 줄씩 첫 번째 이름 공개'], ['22-27초', k > 1 ? `${N}곳 중 ${k}곳이 ${J(top, '을/를')} 맨 먼저 말했습니다.` : `${N}곳이 모두 다른 이름을 맨 먼저 말했습니다.`, '같은 이름끼리 묶어 보여 줌'], ['27-30초', `당신이라면 어디를 먼저 말할까요? ${SRC}`, '글자: 출처: GenRank.com']]),
    loop: `"당신이라면 어디를 먼저 말할까요?"에서 질문이 입력되는 첫 장면으로 돌아갑니다.` };
}

export function buildBrief(d) {
  const cat = catName(d), st = findStory(d), picks = aiPicks(d), S = d.surfaces.length || 6;
  const first = rankAngle(d, st, cat, S);
  const taken = [st.kind === 'climb' ? st.climber.r.name : null, st.kind === 'upset' ? st.win.name : null].filter(Boolean);
  const angles = [first, splitAngle(d, picks, cat), askAngle(d, cat), moverAngle(d, st, cat, S, taken)].filter(Boolean).slice(0, 4).map((a) => {
    const hooks = rankHooks(a.hooks, d), titles = rankTitles(a.titles, a.thumb, d);
    return { ...a, hooks, titles, pick: { hook: hooks[0]?.hook, title: titles[0]?.title } };
  });
  const cites = d.cites, yt = cites?.youtube;
  const youtube = cites ? {
    week: cites.week, answers: cites.answers, cited: cites.cited, responses: yt.responses, by: yt.by, videos: yt.videos, top: cites.top,
    note: yt.responses === 0
      ? `이번 주 이 카테고리의 AI 답변 ${cites.answers}개 가운데 유튜브 영상을 출처로 든 답변은 없었습니다.`
      : `이번 주 이 카테고리의 AI 답변 ${cites.answers}개 가운데 ${yt.responses}개가 유튜브 영상을 출처로 들었습니다.`,
  } : null;
  const queries = d.questions.slice(0, 5).map((q) => q.text);
  const tags = uniq(['#젠랭크', '#GenRank', `#${cat.replace(/[^0-9A-Za-z가-힣]/g, '')}`, '#AI추천', '#쇼츠']);
  return {
    key: d.category.key, name: cat, mock: d.mock, week: d.week_start, weekLabel: wk(d.week_start), weeks: d.weeks.length, total: d.total, surfaces: d.surfaces.map((s) => s.name),
    source: d.source, summary: angles[0].what, angles, queries, youtube,
    ranking: d.runners.map((r) => ({ rank: r.rank, name: r.name, previous_rank: r.previous_rank, ranks: r.ranks })),
    description: `${angles[0].what}\nAI 서비스 ${S}곳에 매주 같은 질문을 하고, 답변에 나온 이름을 세어 만든 순위입니다. 품질이나 판매량 순위가 아닙니다.\n출처: GenRank.com (${d.source})\n${tags.join(' ')}`,
    tags,
    cautions: [
      '이 순위는 AI 서비스가 답변에서 이름을 꺼낸 횟수입니다. "인기 1위", "판매 1위", "가장 좋은"이라고 말하지 마세요.',
      '화면과 설명에 "출처: GenRank.com"을 넣으세요.',
      `숫자는 ${wk(d.week_start)} 기준입니다. 순위는 매주 일요일에 바뀌니 올리기 전에 다시 확인하세요.`,
      '왜 순위가 바뀌었는지는 이 데이터에 없습니다. 이유를 지어내지 마세요.',
      ...(/health|medical|financ|insurance|legal|pharma/.test(d.category.key) ? ['건강·금융·법률 주제입니다. 효과나 수익을 단정하거나 특정 업체를 권하는 말로 쓰지 마세요.'] : []),
      ...(d.category.key.startsWith('people') ? ['실제 인물의 순위입니다. 사람을 평가하거나 깎아내리는 말로 쓰지 마세요.'] : []),
    ],
  };
}

// 에이전트가 읽는 마크다운. 이 글 하나로 대본을 쓸 수 있게 한다.
export function toMarkdown(b, origin = '') {
  const L = [];
  L.push(`# ${b.name} 쇼츠 기획서 (${b.weekLabel})`, '', `> ${b.summary}`, '', `- 데이터: GenRank.com 주간 순위, ${b.week} 주. AI 서비스 ${b.surfaces.length}곳(${b.surfaces.join(', ')})의 답변에 나온 이름을 센 것.`, `- 원본: ${b.source}`, b.mock ? '- 주의: 지금은 예시 데이터입니다. 이름과 숫자는 지어낸 것입니다.' : null, '');
  L.push('## 지켜야 할 것', ...b.cautions.map((c) => `- ${c}`), '');
  L.push('## 이번 주 순위', '| 순위 | 이름 | 지난주 |', '|---|---|---|', ...b.ranking.map((r) => `| ${r.rank} | ${r.name} | ${rankWord(r.previous_rank)} |`), '');
  b.angles.forEach((a, i) => {
    L.push(`## 기획 ${i + 1}. ${a.label}`, a.what, '', '### 써도 되는 사실', ...a.facts.map(([k, v]) => `- ${k}: ${v}`), '', '### 첫 문장 후보 (점수 높은 순)', ...a.hooks.map((h) => `- [${h.verdict}점] ${h.hook}`), '', '### 제목 후보 (점수 높은 순)', ...a.titles.map((t) => `- [${t.score}점] ${t.title}`), '', `### 첫 2초 화면 글자\n${a.onscreen}`, '', `### 썸네일 글자 (세 낱말 이내, 제목과 다른 말)\n${a.thumb}`, '', '### 장면표', '| 시간 | 말 | 화면 |', '|---|---|---|', ...a.beats.map((x) => `| ${x.t} | ${x.say} | ${x.screen} |`), '', `### 되감기 지점\n${a.loop}`, '');
  });
  if (b.queries.length) L.push('## 사람들이 AI에 묻는 질문', '제목과 설명 첫 두 줄에 이 말들이 들어가면 검색하는 사람이 쓰는 말과 맞습니다.', ...b.queries.map((q) => `- ${q}`), '');
  if (b.youtube) {
    L.push('## AI가 출처로 든 곳', b.youtube.note, ...b.youtube.top.map((t) => `- ${t.domain}: 답변 ${t.responses}개`), '');
    if (b.youtube.videos.length) L.push('### AI가 인용한 유튜브 영상', ...b.youtube.videos.map((v) => `- ${v.title || '(제목 없음)'} ${v.url}`), '');
  }
  L.push('## 영상 설명 글', '```', b.description, '```', '');
  if (origin) L.push('## 초안을 쓴 뒤', `초안의 숫자를 데이터와 맞춰 보려면: \`${origin}/api/check?key=${b.key}&title=...&hook=...\` 또는 대본 전체를 POST 본문으로 보내세요.`, '');
  return L.filter((x) => x != null).join('\n');
}
