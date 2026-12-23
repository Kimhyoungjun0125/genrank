// 사람이 보는 화면. / 은 첫 화면, /c/<키> 는 기획서.
import { brief, hasKey } from '../lib/genrank.js';
import { buildBrief, toMarkdown } from '../public/brief.js';
import { homePage, briefPage, errorPage, hotList } from '../lib/page.js';
import { send, site, query } from '../lib/send.js';
const HTML = { type: 'text/html; charset=utf-8' };
export default (req, res) => {
  const key = query(req).get('key'), origin = site(req);
  if (!key) return send(res, async () => homePage({ origin, hot: await hotList(), mock: !hasKey() }), HTML);
  return send(res, async () => { const d = await brief(key); const b = buildBrief(d); return briefPage({ origin, b, d, md: toMarkdown(b, origin) }); },
    { ...HTML, onError: (status, message) => errorPage({ origin, path: `/c/${key}`, status, message }) });
};
