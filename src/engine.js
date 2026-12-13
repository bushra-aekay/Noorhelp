/* ============================================================
   The engine. A contextual bandit with Thompson sampling.
   No model, no network: counts in localStorage and a Beta draw.

   context bucket = timeOfDay + '+' + trigger   e.g. "evening+break"
   each card keeps Beta(1 + successes, 1 + fails) per bucket
   ============================================================ */
import { store, MIN, timeOfDay } from './lib.js';
import { CARDS } from './content.js';
import { autoAllowed } from './quran.js';

export const WINDOW = 10 * MIN;
const fresh = () => ({ stats: {}, pending: [], events: [], lastPick: null, lastShown: null, checkpoints: {} });

/* ---- the arms ----
   Every hand written card is an arm. The generated verses are grouped by surah,
   one arm per surah, so a verse we have never shown does not beat what we have learned. */
export const AUTO_GROUPS = [
  { surah: 1, name: 'Al-Fatihah', from: 1, to: 7 },
  { surah: 13, name: "Ar-Ra'd", from: 1, to: 43 },
  { surah: 55, name: 'Ar-Rahman', from: 1, to: 78 },
  { surah: 93, name: 'Ad-Duha', from: 1, to: 11 },
  { surah: 94, name: 'Ash-Sharh', from: 1, to: 8 },
  { surah: 103, name: "Al-'Asr", from: 1, to: 3 },
  { surah: 2, name: 'Al-Baqarah', from: 1, to: 20 },
];
export const ARMS = [
  ...CARDS.map((c) => ({ id: c.id, type: c.type })),
  ...AUTO_GROUPS.map((g) => ({ id: 'auto-' + g.surah, type: 'auto', group: g })),
];
export const armOf = (card) => card.arm || card.id;
function makeAuto(g, avoid) {
  let ayah, key, tries = 0;
  do { ayah = g.from + Math.floor(Math.random() * (g.to - g.from + 1)); key = g.surah + ':' + ayah; tries++; } while (avoid.includes(key) && tries < 12);
  return { id: 'auto:' + key, arm: 'auto-' + g.surah, type: 'snippet', auto: true, surah: g.surah, ayahs: String(ayah), key, ref: g.name + ' ' + key };
}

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
// seq: card entries already chosen in this feed. hookOnly: a hand written snippet, for the Home hook.
export function pick({ trigger, seq = [], firstId = null, hookOnly = false, note = '' }) {
  const bucket = bucketOf(trigger);
  if (firstId && seq.length === 0) {
    const c = CARDS.find((x) => x.id === firstId);
    if (c) return finish(bucket, c, 'the card offered on Home', 1);
  }
  const prevArm = seq.length ? armOf(seq[seq.length - 1].card) : E.lastShown;
  const recentArms = seq.slice(-10).map((x) => armOf(x.card));
  const last2 = seq.slice(-2).map((x) => x.card.type === 'snippet' || x.card.type === undefined ? 'snippet' : x.card.type);
  const blockedType = last2.length === 2 && last2[0] === last2[1] ? last2[0] : null; // never more than 2 of a type in a row
  const autoOk = !hookOnly && autoAllowed();
  const arms = ARMS.filter((a) => {
    if (a.id === prevArm) return false;                        // never the same card twice in a row
    if (hookOnly) return !a.group && CARDS.find((c) => c.id === a.id).type === 'snippet';
    if (a.group) return autoOk && !blockedType;                // generated verses are snippets
    if (recentArms.includes(a.id)) return false;               // not again within the last 10
    return a.type !== blockedType;
  });
  const pool = arms.length ? arms : ARMS.filter((a) => a.id !== prevArm && (hookOnly ? !a.group : !a.group || autoOk));
  const drawn = pool.map((a) => ({ arm: a, sample: sampleFor(bucket, a.id) })).sort((x, y) => y.sample - x.sample);
  const top = drawn[0];
  const card = top.arm.group
    ? makeAuto(top.arm.group, seq.map((x) => x.card.key).filter(Boolean))
    : CARDS.find((c) => c.id === top.arm.id);
  return finish(bucket, card, note, top.sample, drawn.map((d) => ({ card: { id: d.arm.id }, sample: d.sample })), pool.length);
}
function finish(bucket, card, note, sample, drawn = [], eligible = 1) {
  const { s, f } = getStats(bucket, armOf(card));
  const why = {
    t: Date.now(), bucket, id: card.id, type: card.auto ? 'auto' : card.type, sample, s, f, a: 1 + s, b: 1 + f, eligible, note,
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

// A checkpoint is the nudge back, shown every 6 cards or 10 minutes. Returned or swiped past.
// Swiping past one that offered a way back means the cards before it kept the person here: they fail.
// A checkpoint with no way back (the feed was not opened from a session) is only counted.
export function checkpoint(trigger, outcome, withButton) {
  const bucket = bucketOf(trigger);
  const c = E.checkpoints || (E.checkpoints = {});
  const r = c[bucket] || (c[bucket] = { returned: 0, passed: 0 });
  r[outcome] += 1;
  event(bucket, 'checkpoint', outcome === 'returned' ? 'success' : 'passed', outcome === 'returned' ? 'went back at the checkpoint' : withButton ? 'swiped past it' : 'swiped past, no way back');
  if (outcome === 'passed' && withButton) resolve('fail', 'swiped past the checkpoint');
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
