// 규칙과 기획서가 숫자를 지어내지 않는지 본다. 네트워크 없이 예시 데이터로 돈다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mockRace } from '../lib/mock.js';
import { buildBrief, toMarkdown, josa } from '../public/brief.js';
import { lintTitle, scoreHook, factCheck, lintScript } from '../public/lint.js';

const d = { ...mockRace('mock-chicken'), questions: [], cites: null, asked: null };
d.top10 ??= d.runners.map(({ id, name, rank, previous_rank }) => ({ id, name, rank, previous_rank }));
const first = d.runners.find((r) => r.rank === 1), third = d.runners.find((r) => r.rank === 3);

test('조사는 받침을 따른다', () => {
  assert.equal(josa('맘스터치', '은', '는'), '맘스터치는');
  assert.equal(josa('버거킹', '은', '는'), '버거킹은');
  assert.equal(josa('BBQ', '이', '가'), 'BBQ가');
  assert.equal(josa('60계치킨', '을', '를'), '60계치킨을');
});

test('기획서의 장면표 순위는 사실 확인을 통과한다', () => {
  const b = buildBrief(d);
  assert.ok(b.angles.length >= 1);
  for (const a of b.angles) {
    const script = a.beats.map((x) => `${x.say}\n[화면: ${x.screen}]`).join('\n'); // 점검기에 채워지는 글과 같다
    const bad = factCheck(script, d).filter((f) => f[0] === 'bad');
    assert.deepEqual(bad, [], `${a.label}: ${JSON.stringify(bad)}`);
    assert.match(script, /젠랭크|GenRank/);
  }
  assert.match(toMarkdown(b), /출처: GenRank\.com/);
});

test('데이터에 없는 순위와 과장 표현을 잡는다', () => {
  const wrong = first.rank === 1 ? 9 : 1;
  const f = factCheck(`${third.name} ${wrong}위. ${first.name} 인기 1위입니다.`, d);
  assert.ok(f.some((x) => x[0] === 'bad' && x[1].includes(third.name)));
  assert.ok(f.some((x) => x[0] === 'warn' && x[1].includes('인기')));
  assert.ok(f.some((x) => x[0] === 'warn' && x[1].includes('출처')));
  assert.ok(factCheck(`AI 추천 ${first.name} 1위. 출처: GenRank.com`, d).every((x) => x[0] === 'ok'));
});

test('순위가 이름 앞에 와도 제 이름에 붙인다', () => {
  const [a, b, c] = [1, 2, 3].map((k) => d.runners.find((r) => r.rank === k));
  const f = factCheck(`AI 추천 순위표: 1위 ${a.name}, 2위 ${b.name}, 3위 ${c.name}. 출처: GenRank.com`, d);
  assert.deepEqual(f.filter((x) => x[0] !== 'ok'), []);
  assert.ok(factCheck(`AI 추천 9위 ${a.name}. 출처: GenRank.com`, d).some((x) => x[0] === 'bad'));
});

test('제목과 첫 문장 점수', () => {
  assert.ok(lintTitle('대박 역대급 영상!!').score < lintTitle(`AI 6곳이 추천한 치킨 1위는 ${first.name}`, '', d).score);
  assert.ok(lintTitle('가'.repeat(70)).issues.some((i) => i[0] === 'length'));
  assert.ok(lintTitle('AI 추천 1위', '1위 추천').issues.some((i) => i[0] === 'duplicate'));
  assert.ok(scoreHook('안녕하세요 여러분 오늘은 치킨 이야기를 해 보겠습니다').verdict < scoreHook('5주 동안 AI 추천 1위였던 곳, 누가 제쳤는지 아세요?').verdict);
  assert.ok(lintScript('안녕하세요 구독 부탁드립니다.\n치킨 이야기입니다.', d).issues.some((i) => i[0] === 'intro'));
});
