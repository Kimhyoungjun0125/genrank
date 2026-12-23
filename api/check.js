import { check } from '../lib/check.js';
import { send, query, readBody } from '../lib/send.js';
export default (req, res) => {
  const q = query(req);
  return send(res, async () => {
    let input = Object.fromEntries(['title', 'thumb', 'hook', 'script'].map((k) => [k, q.get(k) || '']));
    if (req.method === 'POST') {
      const raw = await readBody(req);
      try { input = { ...input, ...JSON.parse(raw) }; } catch { input.script = raw; } // JSON이 아니면 본문 전체를 대본으로 본다
    }
    return { ...(await check(q.get('key'), input)), mock: false };
  });
};
