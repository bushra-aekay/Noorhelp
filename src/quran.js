/* The client side of the Quran data: /api/quran, the QUL roots file, and the work of
   turning them into the layers of a snippet card. Nothing here throws at the person;
   a failure becomes a flag the card turns into one quiet line. */
import { store, MIN } from './lib.js';

/* ---- /api/quran with a memory cache and a localStorage cache ---- */
const mem = new Map();
const health = { fails: 0, at: 0 };
// after two failures in a row, stop picking generated verses for 5 minutes
export const autoAllowed = () => !(health.fails >= 2 && Date.now() - health.at < 5 * MIN);

async function api(kind, key) {
  const id = kind + ':' + key;
  if (mem.has(id)) return mem.get(id);
  const saved = store.get('q:' + id, null);
  if (saved) { mem.set(id, saved); return saved; }
  const p = (async () => {
    const r = await fetch('/api/quran?' + kind + '=' + encodeURIComponent(key));
    if (!r.ok) throw new Error('unavailable');
    const body = await r.json();
    if (!body || body.error) throw new Error('unavailable');
    store.set('q:' + id, body);
    health.fails = 0;
    return body;
  })();
  mem.set(id, p);
  try { return await p; } catch (e) { mem.delete(id); health.fails += 1; health.at = Date.now(); throw e; }
}
export const getVerse = (key) => api('verse', key);
export const getTafsir = (key) => api('tafsir', key);

/* ---- roots (Quranic Universal Library): public/data/word-roots.json and root-stats.json,
   made from QUL's word-root.db by scripts/build-word-roots.mjs ---- */
let rootsP = null;
export const loadRoots = () => (rootsP = rootsP || Promise.all([fetch('/data/word-roots.json'), fetch('/data/root-stats.json')])
  .then(async ([a, b]) => (a.ok ? { map: await a.json(), stats: b.ok ? await b.json() : {} } : null))
  .catch(() => null));
const rootAt = (roots, vk, pos) => (roots && roots.map && roots.map[vk + ':' + pos]) || '';

const LATIN = { 'ء': 'ʾ', 'أ': 'ʾ', 'إ': 'ʾ', 'ؤ': 'ʾ', 'ئ': 'ʾ', 'ا': 'ʾ', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'j', 'ح': 'ḥ', 'خ': 'kh', 'د': 'd', 'ذ': 'dh', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 'ṣ', 'ض': 'ḍ', 'ط': 'ṭ', 'ظ': 'ẓ', 'ع': 'ʿ', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w', 'ي': 'y', 'ى': 'y' };
export const rootLatin = (root) => root.split(' ').map((c) => LATIN[c] || c).join('-');

/* ---- matching a hand written word to a word of the verse ---- */
const skeleton = (t) => String(t || '')
  .replace(/[ً-ٰٟۖ-ۭـ]/g, '')   // vowels, signs, tatweel
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/ا/g, '');                                        // alef is written or not, so ignore it
function findWord(words, arabic) {
  const target = skeleton(arabic);
  if (!target) return null;
  return words.find((w) => skeleton(w.ar) === target) || words.find((w) => { const s = skeleton(w.ar); return s && (s.includes(target) || target.includes(s)); }) || null;
}

/* ---- the root with the most to say: a big family of words, not a word used everywhere ---- */
function interesting(roots, words, vk) {
  const scored = words.map((w) => {
    const root = rootAt(roots, vk(w), w.pos);
    if (!root) return null;
    const st = (roots.stats && roots.stats[root]) || [0, 0];
    const [freq, forms] = st;
    return { w, root, score: forms - (freq > 400 ? 12 : 0) + Math.random() * 3 };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  return scored[0] || null;
}

/* first paragraph worth reading, kept to a few sentences */
function firstParagraph(paras) {
  const p = paras.find((t) => t.length > 60) || paras[0] || '';
  if (p.length <= 620) return p;
  const cut = p.slice(0, 620);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '));
  return end > 200 ? cut.slice(0, end + 1) : cut.replace(/\s+\S*$/, '') + '…';
}

export function verseKeys(card) {
  if (card.auto) return [card.key];
  const m = String(card.ayahs).match(/^(\d+)(?:-(\d+))?$/);
  if (!m) return [];
  const a = Number(m[1]), b = Number(m[2] || m[1]);
  const out = [];
  for (let i = a; i <= b && out.length < 6; i++) out.push(card.surah + ':' + i);
  return out;
}

/* Everything a snippet needs beyond its hand written text.
   Returns { ayahFailed, ayah, words, context } and never throws. */
const done = new Map();
export function loadSnippet(card) {
  if (done.has(card.id)) return done.get(card.id);
  const p = (async () => {
    const keys = verseKeys(card);
    const [vs, tf, roots] = await Promise.all([
      Promise.allSettled(keys.map(getVerse)),
      Promise.allSettled([getTafsir(keys[0])]),
      loadRoots(),
    ]);
    const verses = vs.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const tafsir = tf[0].status === 'fulfilled' ? tf[0].value : null;
    const out = { ayahFailed: verses.length === 0, ayah: null, words: [], context: null, rootsLoaded: !!roots };
    if (verses.length) {
      out.ayah = {
        arabic: verses.map((v) => v.arabic).join(' '),
        translation: verses.map((v) => v.translation).join(' '),
        translationName: verses[0].translationName,
      };
    }
    if (tafsir) out.context = { text: firstParagraph(tafsir.paragraphs), name: tafsir.name };

    const all = verses.flatMap((v) => v.words.map((w) => ({ ...w, vk: v.key })));
    if (!card.auto) {
      // the words are hand written; the root comes from QUL when it can be found
      out.words = card.words.map((hw) => {
        const m = findWord(all, hw.arabic);
        const qul = m ? rootAt(roots, m.vk, m.pos) : '';
        return { arabic: hw.arabic, translit: hw.translit, meaning: hw.meaning, root: qul || hw.root || '', rootLatin: qul ? rootLatin(qul) : '', fromQul: !!qul };
      });
    } else if (all.length) {
      const best = roots ? interesting(roots, all, (w) => w.vk) : null;
      const w = best ? best.w : all.slice().sort((a, b) => skeleton(b.ar).length - skeleton(a.ar).length)[0];
      const qul = best ? best.root : '';
      out.words = [{ arabic: w.ar, translit: w.tr, meaning: w.en, root: qul, rootLatin: qul ? rootLatin(qul) : '', fromQul: !!qul, fromApi: true }];
    }
    return out;
  })().catch(() => ({ ayahFailed: true, ayah: null, words: card.auto ? [] : (card.words || []).map((w) => ({ ...w, fromQul: false })), context: null }));
  done.set(card.id, p);
  // a failed load should be tried again next time the card appears
  p.then((r) => { if (r.ayahFailed) done.delete(card.id); });
  return p;
}

/* ---- more from classical sources: /api/deeper, which searches Qaf ---- */
export async function getDeeper(word, verse) {
  const id = 'deeper:' + word + '|' + verse;
  if (mem.has(id)) return mem.get(id);
  const saved = store.get('q:' + id, null);
  if (saved) { mem.set(id, saved); return saved; }
  const r = await fetch('/api/deeper?word=' + encodeURIComponent(word) + '&verse=' + encodeURIComponent(verse));
  if (!r.ok) throw new Error('unavailable');
  const body = await r.json();
  if (!body || !Array.isArray(body.passages)) throw new Error('unavailable');
  store.set('q:' + id, body); // searches are limited, so a result is kept
  mem.set(id, body);
  return body;
}
