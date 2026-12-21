import { race } from '../lib/genrank.js';
import { send } from '../lib/send.js';
export default (req, res) => {
  const key = new URL(req.url, 'http://x').searchParams.get('key');
  return send(res, () => race(key));
};
