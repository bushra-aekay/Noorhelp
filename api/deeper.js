/* /api/deeper?word=<arabic word>&verse=2:186
 *
 * Searches classical sources with the Qaf API (POST https://api.qaf.ai/v1/search) and returns
 * up to 3 of the passages it finds, with book and author. Nothing is generated: the text is
 * what Qaf returns, shortened for the screen. The key is QAF_API_KEY, read only here and never
 * sent to the browser. Answers are cached in memory and by the CDN, because searches count
 * against the account's weekly allowance. Errors are logged here; the browser only ever sees
 * "unavailable". Search by Qaf. */
const ENDPOINT = 'https://api.qaf.ai/v1/search';
const VERSE = /^\d{1,3}:\d{1,3}$/;
const memory = new Map();

// Arabic matches best, and the printed text carries vowels in some editions and not in others
const bare = (t) => String(t || '').replace(/[ً-ٰٟۖ-ۭـ]/g, '').replace(/[ٱ]/g, 'ا').trim();

const excerpt = (t, max = 520) => {
  const s = String(t || '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return cut.replace(/\s+\S*$/, '') + ' …';
};

module.exports = async (req, res) => {
  const word = bare((req.query || {}).word);
  const verse = String((req.query || {}).verse || '');
  if (!word || word.length > 60 || !VERSE.test(verse)) { res.status(400).json({ error: 'bad request' }); return; }
  const id = word + '|' + verse;
  try {
    let body = memory.get(id);
    if (!body) {
      const key = process.env.QAF_API_KEY;
      if (!key) throw new Error('QAF_API_KEY is not set');
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 9000);
      let r;
      try {
        r = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
          body: JSON.stringify({ query: word + ' ' + verse, limit: 3, locale: 'en' }),
          signal: ctl.signal,
        });
      } finally { clearTimeout(timer); }
      if (!r.ok) throw new Error('Qaf answered ' + r.status + ' (request ' + (r.headers.get('x-request-id') || 'unknown') + ')');
      const data = await r.json();
      const results = Array.isArray(data.results) ? data.results.slice(0, 3) : [];
      body = {
        passages: results.map((p) => ({
          id: p.id,
          book: p.book && p.book.title,
          bookArabic: p.book && p.book.titleArabic,
          author: p.author && p.author.name,
          authorArabic: p.author && p.author.nameArabic,
          pages: Array.isArray(p.pages) && p.pages[0] ? { vol: p.pages[0].vol, page: p.pages[0].page } : null,
          text: excerpt(p.text),
          url: p.url,
        })).filter((p) => p.id && p.text && p.book && p.author),
      };
      memory.set(id, body);
    }
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400');
    res.status(200).json(body);
  } catch (e) {
    console.error('[api/deeper]', id, e && e.message); // the key is never part of this message
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: 'unavailable' });
  }
};
module.exports._test = { bare, excerpt };
