import { categories, findCategories } from '../lib/genrank.js';
import { send, query } from '../lib/send.js';
// q 가 있으면 이름이나 질문 글에 그 말이 든 카테고리를 준다
export default (req, res) => send(res, () => { const q = query(req).get('q'); return q ? findCategories(q) : categories(); });
