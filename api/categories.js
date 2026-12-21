import { categories } from '../lib/genrank.js';
import { send } from '../lib/send.js';
export default (req, res) => send(res, () => categories());
