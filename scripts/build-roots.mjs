/* Turns the Quranic Universal Library morphology JSON into a small file for the app.
 *   in : data/qul-morphology.json   (download it from QUL and drop it here)
 *   out: dist/data/roots.json       { v: { "1:1": ["", "سمو", ...] }, r: { "سمو": [count, forms] } }
 * v[verse][position - 1] is the root of that word ("" for particles). r holds, for each root,
 * how often it occurs and how many different forms it takes, which the app uses to pick the
 * most interesting word of a generated card. */
import fs from 'fs';

const IN = process.argv[2] || 'data/qul-morphology.json';
const OUT = process.argv[3] || 'dist/data/roots.json';
if (!fs.existsSync(IN)) { console.log('roots: ' + IN + ' not found, skipping (cards fall back to hand written roots)'); process.exit(0); }

const raw = JSON.parse(fs.readFileSync(IN, 'utf8'));
const str = (x) => (typeof x === 'string' ? x : x && typeof x === 'object' ? str(x.arabic || x.text || x.name || x.value || '') : '');
const pickRoot = (r) => str(r.root ?? r.root_name ?? r.root_arabic ?? r.root_text ?? (r.morphology && r.morphology.root) ?? '');
const pickLemma = (r) => str(r.lemma ?? r.lemma_text ?? r.lemma_arabic ?? r.stem ?? '');

function locate(r, keyHint) {
  const loc = r.location || r.word_location || r.key || r.word_key || keyHint;
  if (typeof loc === 'string' && /^\d+:\d+:\d+$/.test(loc)) return loc.split(':').map(Number);
  const v = r.verse_key || r.verseKey;
  const w = r.word_number ?? r.position ?? r.word_index ?? r.index;
  if (typeof v === 'string' && /^\d+:\d+$/.test(v) && w != null) return [...v.split(':').map(Number), Number(w)];
  const s = r.chapter_id ?? r.chapter ?? r.surah ?? r.sura, a = r.verse_number ?? r.verse ?? r.ayah ?? r.aya;
  if (s != null && a != null && w != null) return [Number(s), Number(a), Number(w)];
  return null;
}

const rows = [];
(function walk(node, hint) {
  if (Array.isArray(node)) { node.forEach((n) => walk(n, undefined)); return; }
  if (!node || typeof node !== 'object') return;
  const at = locate(node, hint);
  if (at && (pickRoot(node) || pickLemma(node) || 'root' in node)) { rows.push({ at, root: pickRoot(node), lemma: pickLemma(node) }); return; }
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'string' && /^\d+:\d+:\d+$/.test(hint || k) === false && /^\d+:\d+:\d+$/.test(k)) rows.push({ at: k.split(':').map(Number), root: v, lemma: '' });
    else walk(v, k);
  }
})(raw);

if (!rows.length) {
  console.error('roots: could not read any words from ' + IN + '. First part of the file:\n' + JSON.stringify(raw).slice(0, 600));
  process.exit(1);
}

const spaced = (r) => [...r.replace(/[\sً-ٰٟـ-]/g, '')].join(' ');
const v = {}, count = {}, forms = {};
for (const { at, root, lemma } of rows) {
  const [s, a, w] = at;
  const key = s + ':' + a;
  const r = spaced(root || '');
  (v[key] = v[key] || [])[w - 1] = r;
  if (r) { count[r] = (count[r] || 0) + 1; (forms[r] = forms[r] || new Set()).add(lemma || String(at)); }
}
for (const k of Object.keys(v)) for (let i = 0; i < v[k].length; i++) if (!v[k][i]) v[k][i] = '';
const r = Object.fromEntries(Object.keys(count).map((k) => [k, [count[k], forms[k].size]]));
fs.mkdirSync(OUT.replace(/\/[^/]*$/, ''), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ v, r }));
console.log('roots: ' + rows.length + ' words, ' + Object.keys(r).length + ' roots, ' + (fs.statSync(OUT).size / 1024).toFixed(0) + ' KB');
