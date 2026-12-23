import { hotList } from '../lib/page.js';
import { send, site } from '../lib/send.js';
export default (req, res) => send(res, async () => {
  const h = await hotList();
  if (!h) { const e = new Error('이번 주 목록이 아직 없습니다.'); e.status = 404; throw e; }
  return { ...h, hot: h.hot.map((x) => ({ ...x, brief: `${site(req)}/api/brief?key=${x.key}&format=md`, page: `${site(req)}/c/${x.key}` })) };
});
