// 초안 점검. 화면의 점검기와 같은 규칙을 주소로도 쓸 수 있게 한다.
import { brief } from './genrank.js';
import { lintTitle, scoreHook, lintScript, factCheck } from '../public/lint.js';

const clip = (s, n) => String(s ?? '').slice(0, n);
export async function check(key, { title = '', thumb = '', hook = '', script = '' } = {}) {
  title = clip(title, 200); thumb = clip(thumb, 80); hook = clip(hook, 300); script = clip(script, 6000);
  if (!title && !hook && !script) { const e = new Error('title, hook, script 가운데 하나는 있어야 합니다.'); e.status = 400; throw e; }
  const d = key ? await brief(key) : null;
  const out = { category: d ? { key: d.category.key, name: d.category.name, week: d.week_start } : null, mock: d?.mock || false };
  if (title) out.title = lintTitle(title, thumb, d);
  if (hook) out.hook = scoreHook(hook, d);
  if (script) out.script = lintScript(script, d);
  else if (d && (title || hook)) out.facts = factCheck([title, hook].filter(Boolean).join('\n'), d);
  out.note = '점수는 규칙을 지켰는지 보는 것이고 조회수를 맞히지 않습니다. facts 의 bad 는 GenRank 데이터와 다른 곳입니다.';
  out.source = d?.source || 'https://www.genrank.com';
  return out;
}
