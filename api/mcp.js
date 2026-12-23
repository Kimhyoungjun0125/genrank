// MCP 서버(Streamable HTTP, 상태 없음). Claude 같은 에이전트가 주소 하나로 도구 네 개를 쓴다.
// 요청 하나에 JSON 응답 하나만 돌려주고, 세션과 스트림은 쓰지 않는다.
import { brief, findCategories } from '../lib/genrank.js';
import { buildBrief, toMarkdown } from '../public/brief.js';
import { check } from '../lib/check.js';
import { hotList } from '../lib/page.js';
import { site, readBody, write } from '../lib/send.js';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const str = (description) => ({ type: 'string', description });
const TOOLS = [
  { name: 'hot_topics', title: '이번 주 움직인 순위', description: 'GenRank.com의 AI 추천 순위에서 이번 주에 1위가 바뀌었거나 크게 오른 카테고리 목록. 쇼츠 주제를 고를 때 먼저 부른다.', inputSchema: { type: 'object', properties: {} } },
  { name: 'find_category', title: '카테고리 찾기', description: '낱말로 카테고리 키를 찾는다. 이름과, 그 카테고리에서 AI에 묻는 질문 글에서 찾는다. 예: 치킨, 치과, 러닝화.', inputSchema: { type: 'object', properties: { q: str('찾을 낱말 (한국어)') }, required: ['q'] } },
  { name: 'shorts_brief', title: '쇼츠 기획서', description: '카테고리 하나의 이번 주 쇼츠 기획서(마크다운). 기획마다 써도 되는 사실, 첫 문장·제목 후보와 점수, 30초 장면표가 있다. 대본의 숫자는 여기 있는 것만 쓴다.', inputSchema: { type: 'object', properties: { key: str('카테고리 키. hot_topics 나 find_category 가 준다') }, required: ['key'] } },
  { name: 'check_draft', title: '초안 점검', description: '제목, 썸네일 글자, 첫 문장, 대본을 규칙으로 채점하고 글 속 순위와 숫자를 GenRank 데이터와 맞춰 본다. facts 의 bad 는 데이터와 다른 곳이다.', inputSchema: { type: 'object', properties: { key: str('카테고리 키'), title: str('제목'), thumb: str('썸네일 글자'), hook: str('첫 문장'), script: str('대본 전체. 장면마다 줄을 바꾼다') }, required: ['key'] } },
];
const READ = { readOnlyHint: true, openWorldHint: true };
TOOLS.forEach((t) => { t.annotations = READ; });

async function run(name, a, origin) {
  if (name === 'hot_topics') { const h = await hotList(); return h ? { week: h.week, hot: h.hot.map(({ key, name: n, kind, line }) => ({ key, name: n, kind, line })) } : { hot: [], note: '이번 주 목록이 아직 없습니다. find_category 를 쓰세요.' }; }
  if (name === 'find_category') return (await findCategories(a.q)).categories.map(({ key, name: n, brands, leaders, match }) => ({ key, name: n, brands, leaders, match }));
  if (name === 'shorts_brief') return toMarkdown(buildBrief(await brief(a.key)), origin);
  if (name === 'check_draft') return check(a.key, a);
  const e = new Error(`모르는 도구: ${name}`); e.rpc = -32602; throw e;
}

export default async function mcp(req, res) {
  const J = 'application/json; charset=utf-8';
  if (req.method === 'OPTIONS') { res.setHeader('Access-Control-Allow-Headers', 'content-type, accept, mcp-protocol-version, mcp-session-id, authorization'); res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS'); return write(res, 204, J, ''); }
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST, OPTIONS'); return write(res, 405, J, JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message: 'POST 만 받습니다.' } })); }
  let m;
  try { m = JSON.parse(await readBody(req)); } catch { return write(res, 400, J, JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON 이 아닙니다.' } })); }
  if (Array.isArray(m) || m?.jsonrpc !== '2.0' || typeof m.method !== 'string') return write(res, 400, J, JSON.stringify({ jsonrpc: '2.0', id: m?.id ?? null, error: { code: -32600, message: '요청 하나를 JSON-RPC 2.0 으로 보내세요.' } }));
  if (m.id === undefined) return write(res, 202, J, ''); // 알림에는 본문 없이 202
  const ok = (result) => write(res, 200, J, JSON.stringify({ jsonrpc: '2.0', id: m.id, result }));
  const err = (code, message) => write(res, 200, J, JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code, message } }));
  const serverInfo = { name: 'cuesheet-genrank', title: '큐시트: AI 추천 순위로 쓰는 쇼츠 기획서', version: '1.0.0' };
  try {
    if (m.method === 'initialize') {
      const want = m.params?.protocolVersion;
      return ok({ protocolVersion: VERSIONS.includes(want) ? want : VERSIONS[0], capabilities: { tools: {} }, serverInfo, instructions: '쇼츠 주제는 hot_topics, 기획은 shorts_brief, 다 쓴 뒤에는 check_draft. 숫자는 기획서에 있는 것만 쓰고 화면에 "출처: GenRank.com"을 넣는다. 이 순위는 AI가 추천한 횟수이고 인기·판매 순위가 아니다.' });
    }
    if (m.method === 'ping') return ok({});
    if (m.method === 'tools/list') return ok({ tools: TOOLS });
    if (m.method === 'tools/call') {
      const { name, arguments: args = {} } = m.params || {};
      try {
        const out = await run(name, args, site(req));
        return ok({ content: [{ type: 'text', text: typeof out === 'string' ? out : JSON.stringify(out, null, 1) }], isError: false });
      } catch (e) {
        if (e.rpc) return err(e.rpc, e.message);
        return ok({ content: [{ type: 'text', text: `실패: ${e.message}` }], isError: true }); // 도구 안의 실패는 모델이 읽고 고칠 수 있게 결과로 돌려준다
      }
    }
    return err(-32601, `지원하지 않는 메서드: ${m.method}`);
  } catch (e) { return err(-32603, e.message); }
}
