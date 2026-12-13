/* /api/quran
 *   ?verse=1:3   Arabic (Uthmani), English (Sahih International) and word by word
 *   ?tafsir=1:3  English tafsir (Ibn Kathir, abridged) for that ayah
 *
 * Talks to the Quran Foundation API through @quranjs/api. The client id and secret
 * come from QF_CLIENT_ID and QF_CLIENT_SECRET (Vercel environment variables) and
 * never leave this function. Answers are cached in memory while the function is warm
 * and by the CDN through Cache-Control. Errors are logged here and the browser only
 * ever sees a plain "unavailable". */
const { createServerClient } = require('@quranjs/api/server');

const TRANSLATION_ID = Number(process.env.QF_TRANSLATION_ID || 20); // Sahih International
const TAFSIR_ID = Number(process.env.QF_TAFSIR_ID || 169);          // Tafsir Ibn Kathir (abridged), English
const KEY = /^\d{1,3}:\d{1,3}$/;

const memory = new Map();
let client = null;
const getClient = () => {
  if (!process.env.QF_CLIENT_ID || !process.env.QF_CLIENT_SECRET) throw new Error('QF_CLIENT_ID or QF_CLIENT_SECRET is not set');
  if (!client) {
    client = createServerClient({
      clientId: process.env.QF_CLIENT_ID,
      clientSecret: process.env.QF_CLIENT_SECRET,
      defaults: { language: 'en' },
    });
  }
  return client;
};

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”' };
const decode = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m.toLowerCase()] || ' ');

// translations carry footnote markers like <sup foot_note=123>1</sup>
const plain = (html) => decode(String(html || '').replace(/<sup[^>]*>.*?<\/sup>/gis, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const paragraphs = (html) => String(html || '')
  .replace(/<\/(p|div|h[1-6]|li|blockquote)>|<br\s*\/?>/gi, '\n\n')
  .split(/\n\s*\n/).map(plain).filter((t) => t.length > 0);

async function getVerse(key) {
  const v = await getClient().verses.findByKey(key, {
    words: true,
    translations: [TRANSLATION_ID],
    fields: { textUthmani: true },
    wordFields: { textUthmani: true },
  });
  const words = (v.words || [])
    .filter((w) => !w.charTypeName || w.charTypeName === 'word')
    .map((w) => ({ pos: w.position, ar: w.textUthmani || w.text || '', tr: plain(w.transliteration && w.transliteration.text), en: plain(w.translation && w.translation.text) }));
  const t = (v.translations && v.translations[0] && v.translations[0].text) || '';
  if (!v.textUthmani || !t) throw new Error('verse ' + key + ' came back empty');
  return { key, arabic: v.textUthmani, translation: plain(t), translationName: 'Sahih International', words };
}

async function getTafsir(key) {
  const v = await getClient().verses.findByKey(key, { tafsirs: [TAFSIR_ID] });
  const t = v.tafsirs && v.tafsirs[0];
  const paras = paragraphs(t && t.text);
  if (!paras.length) throw new Error('tafsir for ' + key + ' came back empty');
  return { key, name: 'Tafsir Ibn Kathir (abridged)', paragraphs: paras.slice(0, 8) };
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const kind = q.verse ? 'verse' : q.tafsir ? 'tafsir' : null;
  const key = String(q.verse || q.tafsir || '');
  if (!kind || !KEY.test(key)) { res.status(400).json({ error: 'bad request' }); return; }
  const id = kind + ':' + key;
  try {
    let body = memory.get(id);
    if (!body) {
      body = kind === 'verse' ? await getVerse(key) : await getTafsir(key);
      memory.set(id, body);
    }
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
    res.status(200).json(body);
  } catch (e) {
    console.error('[api/quran]', id, e && e.message); // the secret is never in this message
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'unavailable' });
  }
};
module.exports._test = { plain, paragraphs, setClient: (c) => { client = c; process.env.QF_CLIENT_ID ||= 'x'; process.env.QF_CLIENT_SECRET ||= 'x'; } };
