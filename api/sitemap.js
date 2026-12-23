import { hotList } from '../lib/page.js';
import { send, site } from '../lib/send.js';
export default (req, res) => send(res, async () => {
  const o = site(req), h = await hotList();
  const urls = [`${o}/`, ...(h?.hot || []).map((x) => `${o}/c/${x.key}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc>${h?.week ? `<lastmod>${h.week}</lastmod>` : ''}<changefreq>weekly</changefreq></url>`).join('\n')}\n</urlset>\n`;
}, { type: 'application/xml; charset=utf-8' });
