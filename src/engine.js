/* ============================================================
   The engine. A contextual bandit with Thompson sampling.
   No model, no network: counts in localStorage and a Beta draw.

   context bucket = timeOfDay + '+' + trigger   e.g. "evening+break"
   each card keeps Beta(1 + successes, 1 + fails) per bucket
   ============================================================ */
import { store, MIN, timeOfDay } from './lib.js';
import { CARDS } from './content.js';

export const WINDOW = 10 * MIN;
const fresh = () => ({ stats: {}, pending: [], events: [], lastPick: null, lastShown: null });

let E = (() => {
  const v = store.get('engine', null);
  return v && v.stats && Array.isArray(v.pending) ? { ...fresh(), ...v } : fresh();
})();
const persist = () => store.set('engine', E);

export const bucketOf = (trigger, now = Date.now()) => timeOfDay(now) + '+' + trigger;
export const getStats = (bucket, id) => (E.stats[bucket] && E.stats[bucket][id]) || { s: 0, f: 0 };
export const getState = () => E;

/* ---- sampling ---- */
function gauss() {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function gamma(a) { // Marsaglia and Tsang, valid for a >= 1
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { x = gauss(); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    const u = Math.random();
    if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
export function sampleBeta(a, b) { const x = gamma(a), y = gamma(b); return x / (x + y); }
export const sampleFor = (bucket, id) => { const { s, f } = getStats(bucket, id); return sampleBeta(1 + s, 1 + f); };

/* ---- choosing ---- */
// seq: cards already chosen for this break. only: restrict to one card type.
export function pick({ trigger, seq = [], firstId = null, only = null, note = '' }) {
  const bucket = bucketOf(trigger);
  if (firstId && seq.length === 0) {
    const c = CARDS.find((x) => x.id === firstId);
    if (c) return finish(bucket, c, 'the card offered on Home', 1);
  }
  const prev = seq.length ? seq[seq.length - 1].card.id : E.lastShown;
  const typeCount = (t) => seq.filter((x) => x.card.type === t).length;
  const eligible = CARDS.filter((c) =>
    (!only || c.type === only) &&
    c.id !== prev &&                                // never the same card twice in a row
    !seq.some((x) => x.card.id === c.id) &&         // not twice in one break
    typeCount(c.type) < 2);                         // never more than 2 of a type per break
  const pool = eligible.length ? eligible : CARDS.filter((c) => c.id !== prev);
  const drawn = pool.map((c) => ({ card: c, sample: sampleFor(bucket, c.id) })).sort((a, b) => b.sample - a.sample);
  return finish(bucket, drawn[0].card, note, drawn[0].sample, drawn, pool.length);
}
function finish(bucket, card, note, sample, drawn = [], eligible = 1) {
  const { s, f } = getStats(bucket, card.id);
  const why = {
    t: Date.now(), bucket, id: card.id, type: card.type, sample, s, f, a: 1 + s, b: 1 + f, eligible, note,
    runners: drawn.slice(1, 4).map((d) => ({ id: d.card.id, sample: d.sample })),
  };
  E.lastPick = why; persist();
  return { card, why };
}

/* ---- learning ---- */
function bump(bucket, id, kind, amount) {
  const b = E.stats[bucket] || (E.stats[bucket] = {});
  const r = b[id] || (b[id] = { s: 0, f: 0 });
  r[kind] += amount;
}
function event(bucket, id, outcome, reason) {
  E.events = [...E.events, { t: Date.now(), bucket, id, outcome, reason }].slice(-40);
}
function expire(now = Date.now()) {
  const keep = [];
  for (const p of E.pending) {
    if (now - p.t > WINDOW) { bump(p.bucket, p.cardId, 's', 1); event(p.bucket, p.cardId, 'success', 'stayed in the app'); }
    else keep.push(p);
  }
  E.pending = keep;
}

// Called as a card is left. Fast skips fail at once; huh or save is half a success at once.
// Everything else waits for the 10 minute outcome.
export function cardDone({ cardId, bucket, fast, huh, save }) {
  expire();
  E.lastShown = cardId;
  if (fast) { bump(bucket, cardId, 'f', 1); event(bucket, cardId, 'fail', 'skipped fast'); }
  else E.pending.push({ cardId, bucket, t: Date.now() });
  if (huh || save) { bump(bucket, cardId, 's', 0.5); event(bucket, cardId, 'half', huh && save ? 'huh and save' : huh ? 'huh' : 'save'); }
  persist();
}

// success: they resumed or started a session. fail: they left for somewhere else.
export function resolve(outcome, reason) {
  expire();
  for (const p of E.pending) {
    bump(p.bucket, p.cardId, outcome === 'success' ? 's' : 'f', 1);
    event(p.bucket, p.cardId, outcome, reason || (outcome === 'success' ? 'went back' : 'left the app'));
  }
  E.pending = [];
  persist();
}

export function reset() { E = fresh(); persist(); }

// leaving the app inside the window is a fail for whatever is still waiting
let beforeHidden = null;
export const setBeforeHidden = (fn) => { beforeHidden = fn; };
try {
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    try { beforeHidden && beforeHidden(); } catch (e) { /* ignore */ }
    resolve('fail', 'left the app');
  });
  expire(); persist();
} catch (e) { /* ignore */ }
