/* /api/quran
 *   ?verse=1:3   Arabic (Uthmani), English (Sahih International) and word by word
 *   ?tafsir=1:3  English tafsir (Ibn Kathir, abridged) for that ayah
 *
 * Talks to the Quran Foundation content API directly (client credentials, granular scopes). The client id and secret
 * come from QF_CLIENT_ID and QF_CLIENT_SECRET (Vercel environment variables) and
 * never leave this function. Answers are cached in memory while the function is warm
 * and by the CDN through Cache-Control. Errors are logged here and the browser only
 * ever sees a plain "unavailable". */

const TRANSLATION_ID = Number(process.env.QF_TRANSLATION_ID || 20); // Sahih International
const TAFSIR_ID = Number(process.env.QF_TAFSIR_ID || 169);          // Tafsir Ibn Kathir (abridged), English
const KEY = /^\d{1,3}:\d{1,3}$/;

const memory = new Map();

// Vercel values are sometimes pasted with spaces, a trailing newline or wrapping quotes.
const clean = (v) => String(v == null ? '' : v).trim().replace(/^["'`\u201c\u2018]+|["'`\u201d\u2019]+$/g, '').trim();

// Production hosts of the Quran Foundation API. The SDK is not used for requests: its
// default scope ("content") is not granted to this client, so we ask for the granular
// scopes ourselves.
const TOKEN_URL = 'https://oauth2.quran.foundation/oauth2/token';
const CONTENT_BASE = 'https://apis.quran.foundation/content/api/v4';
const SCOPE = 'content.quran.read content.translations.read content.tafsirs.read content.hadith.read content.reflections.read';
const TOKEN_MS = 55 * 60 * 1000;

let token = null; // { value, exp } kept while the function is warm, only ever from a 200
const creds = () => {
  const id = clean(process.env.QF_CLIENT_ID), secret = clean(process.env.QF_CLIENT_SECRET);
  if (!id || !secret) throw new Error('QF_CLIENT_ID or QF_CLIENT_SECRET is not set');
  return { id, secret };
};

async function getToken(force) {
  if (!force && token && token.exp > Date.now()) return token.value;
  const { id, secret } = creds();
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: 'Basic ' + Buffer.from(id + ':' + secret).toString('base64'),
    },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: SCOPE }).toString(),
  });
  if (!res.ok) {
    let text = ''; try { text = (await res.text()).slice(0, 500); } catch (e) { /* ignore */ }
    // URL, status and body only: never the id, the secret or the Authorization header
    console.error('[api/quran] token request failed', { url: TOKEN_URL, status: res.status, body: text });
    token = null;
    throw new Error('token request failed: ' + res.status);
  }
  const j = await res.json();
  if (!j.access_token) throw new Error('token response had no access_token');
  token = { value: j.access_token, exp: Date.now() + TOKEN_MS };
  return token.value;
}

async function qf(path, params, retried) {
  const { id } = creds();
  const url = CONTENT_BASE + path + '?' + new URLSearchParams(params).toString();
  const res = await fetch(url, { headers: { Accept: 'application/json', 'x-auth-token': await getToken(!!retried), 'x-client-id': id } });
  if (res.status === 401 && !retried) { token = null; return qf(path, params, true); }
  if (!res.ok) {
    let text = ''; try { text = (await res.text()).slice(0, 300); } catch (e) { /* ignore */ }
    console.error('[api/quran] api request failed', { url, status: res.status, body: text });
    throw new Error('api request failed: ' + res.status);
  }
  return res.json();
}

const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ', '&rsquo;': '’', '&lsquo;': '‘', '&ldquo;': '“', '&rdquo;': '”' };
const decode = (t) => t.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&[a-z]+;|&#39;/gi, (m) => ENTITIES[m.toLowerCase()] || ' ');

// translations carry footnote markers like <sup foot_note=123>1</sup>
const plain = (html) => decode(String(html || '').replace(/<sup[^>]*>.*?<\/sup>/gis, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const paragraphs = (html) => String(html || '')
  .replace(/<\/(p|div|h[1-6]|li|blockquote)>|<br\s*\/?>/gi, '\n\n')
  .split(/\n\s*\n/).map(plain).filter((t) => t.length > 0);

async function getVerse(key) {
  const { verse: v } = await qf('/verses/by_key/' + key, { language: 'en', words: 'true', translations: String(TRANSLATION_ID), fields: 'text_uthmani', word_fields: 'text_uthmani' });
  const words = ((v && v.words) || [])
    .filter((w) => !w.char_type_name || w.char_type_name === 'word')
    .map((w) => ({ pos: w.position, ar: w.text_uthmani || w.text || '', tr: plain(w.transliteration && w.transliteration.text), en: plain(w.translation && w.translation.text) }));
  const t = (v && v.translations && v.translations[0] && v.translations[0].text) || '';
  if (!v || !v.text_uthmani || !t) throw new Error('verse ' + key + ' came back empty');
  return { key, arabic: v.text_uthmani, translation: plain(t), translationName: 'Sahih International', words };
}

async function getTafsir(key) {
  const { verse: v } = await qf('/verses/by_key/' + key, { language: 'en', tafsirs: String(TAFSIR_ID) });
  const t = v && v.tafsirs && v.tafsirs[0];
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
module.exports._test = { plain, paragraphs, clean, getToken, SCOPE };
