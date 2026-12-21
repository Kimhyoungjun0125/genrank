// 한 카테고리의 이번 주 중계 목소리를 만든다. 내 컴퓨터에서만 돌린다 (ffmpeg, python3 필요).
// 사용법: node --env-file=.env tools/make_voice.mjs <카테고리 키> <gemini_tts.py 가 있는 폴더> [목소리=Leda] [빠르기=1.3]
// 목소리는 Google Gemini TTS 로 만든다. 요청은 카테고리 하나에 한 번이고, 받은 원본이 있으면 다시 요청하지 않는다.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { race } from '../lib/genrank.js';
import { buildTimeline } from '../public/story.js';

const [key, ttsDir, voiceName = 'Leda', tempo = '1.3'] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!key || !ttsDir) { console.error('사용법: make_voice.mjs <카테고리 키> <gemini_tts.py 폴더> [목소리] [빠르기]'); process.exit(1); }
const d = await race(key);
if (d.mock) { console.error('GENRANK_API_KEY 가 없어 예시 데이터입니다. 목소리를 만들지 않습니다.'); process.exit(1); }
const lines = buildTimeline(d).lines.map((l) => l.say);
const out = join(import.meta.dirname, '..', 'public', 'voice', d.category.key, d.week_start);
const raw = join(out, '_raw');
const whole = join(raw, '_whole.wav');
mkdirSync(raw, { recursive: true });
writeFileSync(join(raw, 'lines.txt'), lines.join('\n') + '\n');
if (!existsSync(whole)) execFileSync('python3', [join(ttsDir, 'gemini_tts.py'), 'script', join(raw, 'lines.txt'), raw, voiceName], { stdio: 'inherit' });

// ---- 문장 경계 찾기 ----
// 쉬는 구간 가운데, 글자 수로 어림한 문장 길이와 가장 잘 맞는 조합을 고른다.
// 느낌표나 쉼표 뒤의 짧은 쉼을 문장 끝으로 잘못 자르지 않기 위해서다.
const det = spawnSync('ffmpeg', ['-hide_banner', '-i', whole, '-af', 'silencedetect=n=-40dB:d=0.12', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
const total = Number(/Duration: (\d+):(\d+):([\d.]+)/.exec(det).slice(1).reduce((a, x) => a * 60 + Number(x), 0));
let sil = [...det.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map((m) => ({ s: m[1] - m[2], e: Number(m[1]) }));
sil = sil.reduce((a, x) => { const p = a.at(-1); if (p && x.s - p.e < 0.05) p.e = x.e; else a.push({ ...x }); return a; }, []); // 붙은 쉼은 하나로
const head = sil[0]?.s < 0.05 ? sil.shift().e : 0.03;                         // 맨 앞 튀는 소리와 무음
const tail = sil.at(-1)?.e > total - 0.05 ? sil.pop().s : total;
const cand = sil.filter((x) => x.e - x.s >= 0.25);
const L = lines.length;
if (cand.length < L - 1) { console.error(`쉬는 구간이 ${cand.length}곳뿐이라 ${L}줄로 자를 수 없습니다.`); process.exit(1); }
const chars = lines.map((x) => x.replace(/\s/g, '').length), sum = chars.reduce((a, b) => a + b, 0);
const speech = tail - head - cand.reduce((a, x) => a + (x.e - x.s), 0);
const want = chars.map((c) => (c / sum) * speech);
// best[k][j]: k번째 문장이 j번째 쉼에서 끝날 때의 가장 작은 어긋남
const cost = (from, to, k) => { const len = to - from - cand.filter((x) => x.s > from && x.e < to).reduce((a, x) => a + (x.e - x.s), 0); return (len - want[k]) ** 2; };
const best = [cand.map((x) => ({ c: cost(head, x.s, 0), p: -1 }))];
for (let k = 1; k < L - 1; k++) best.push(cand.map((x, j) => {
  let r = { c: Infinity, p: -1 };
  for (let i = 0; i < j; i++) { const c = best[k - 1][i].c + cost(cand[i].e, x.s, k); if (c < r.c) r = { c, p: i }; }
  return r;
}));
let end = -1, bc = Infinity;
cand.forEach((x, j) => { const c = best[L - 2][j].c + cost(x.e, tail, L - 1); if (c < bc) { bc = c; end = j; } });
const cuts = [];
for (let k = L - 2, j = end; k >= 0; j = best[k][j].p, k--) cuts.unshift(cand[j]);
const segs = lines.map((_, k) => [k ? cuts[k - 1].e : head, k < L - 1 ? cuts[k].s : tail]);

const files = segs.map(([a, b], i) => {
  const f = `${String(i + 1).padStart(2, '0')}.m4a`;
  // 앞뒤를 살짝 줄여 딸깍 소리를 막고 → 빠르기 → 음량 맞춤 → 튀는 소리 막기
  const len = (b - a + 0.06) / tempo;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(Math.max(0, a - 0.03)), '-to', String(b + 0.03), '-i', whole, '-af',
    `atempo=${tempo},afade=t=in:d=0.02,afade=t=out:st=${(len - 0.05).toFixed(3)}:d=0.05,loudnorm=I=-16:TP=-2,alimiter=limit=0.9`,
    '-ar', '44100', '-ac', '1', '-c:a', 'aac', '-b:a', '96k', join(out, f)]);
  console.log(f, `${(b - a).toFixed(2)}초 → ${len.toFixed(2)}초`, lines[i]);
  return f;
});
writeFileSync(join(out, 'manifest.json'), JSON.stringify({ category: d.category.key, week_start: d.week_start, voice: `Gemini TTS ${voiceName}`, lines, files }, null, 1));
if (process.argv.includes('--clean')) rmSync(raw, { recursive: true });
console.log(`목소리 ${files.length}줄 → ${out}`);
