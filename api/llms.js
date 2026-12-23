// 에이전트가 처음 읽는 안내문. 주소를 이 사이트의 실제 주소로 채워서 준다.
import { send, site } from '../lib/send.js';
import { NAME, TAGLINE } from '../lib/page.js';
export default (req, res) => send(res, async () => { const o = site(req); return `# ${NAME}

> ${TAGLINE}. GenRank.com(AI 서비스 6곳이 답변에서 추천한 이름을 매주 세는 지수)의 순위에서 이번 주에 바뀐 것을 찾아, 유튜브 쇼츠 한 편을 만드는 데 필요한 것을 한 장으로 준다.

모든 주소는 GET, 키와 가입이 필요 없다. 순위는 매주 일요일(한국 시간)에 바뀐다.

## 쓰는 순서

1. ${o}/api/hot — 이번 주에 순위가 크게 움직인 카테고리. 항목마다 \`brief\` 주소가 들어 있다.
   원하는 주제가 따로 있으면 ${o}/api/categories?q=낱말 로 카테고리 키를 찾는다.
2. ${o}/api/brief?key=<카테고리 키>&format=md — 기획서. 기획 3~4개마다 써도 되는 사실, 첫 문장 후보, 제목 후보, 장면표, 되감기 지점이 있다. \`format\` 을 빼면 JSON.
3. 기획 하나를 골라 대본을 쓴다. 숫자와 이름은 기획서에 있는 것만 쓴다.
4. ${o}/api/check?key=<카테고리 키> 에 \`{"title","thumb","hook","script"}\` 를 POST 한다. \`facts\` 에 \`bad\` 가 있으면 데이터와 다른 곳이니 고친다. \`warn\` 은 읽는 사람이 오해할 수 있는 표현이다.

## 반드시 지킬 것

- 이 순위는 AI 서비스가 답변에서 이름을 꺼낸 횟수다. "인기 1위", "판매 1위", "가장 좋은"이라고 쓰지 않는다.
- 화면과 설명에 "출처: GenRank.com"을 넣는다.
- 순위가 왜 바뀌었는지는 데이터에 없다. 이유를 지어내지 않는다.
- 점검 점수는 규칙을 지켰는지 보는 것이고 조회수를 예측하지 않는다.

## 그 밖의 주소

- MCP 서버: ${o}/api/mcp (Streamable HTTP. 도구: hot_topics, find_category, shorts_brief, check_draft)
- Claude 스킬 파일: ${o}/skill/SKILL.md
- 사람이 보는 기획서: ${o}/c/<카테고리 키>
- 데이터 원본: https://www.genrank.com/ko-kr/c/<카테고리 키>
- 소스 코드: https://github.com/Kimhyoungjun0125/genrank
`; }, { type: 'text/markdown; charset=utf-8' });
