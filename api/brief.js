import { brief } from '../lib/genrank.js';
import { buildBrief, toMarkdown } from '../public/brief.js';
import { send, site, query } from '../lib/send.js';
export default (req, res) => {
  const q = query(req), md = q.get('format') === 'md';
  return send(res, async () => { const b = buildBrief(await brief(q.get('key'))); return md ? toMarkdown(b, site(req)) : b; }, md ? { type: 'text/markdown; charset=utf-8' } : {});
};
