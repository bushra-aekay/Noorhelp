import React, { useState, useEffect, useRef } from 'react';
import { store, MIN, pad, timeOfDay, fmtLong } from './lib.js';
import { pick, bucketOf, cardDone, resolve, setBeforeHidden, checkpoint, armOf } from './engine.js';
import { loadSnippet, getDeeper } from './quran.js';

const CHECKPOINT_EVERY = 6;            // cards
const CHECKPOINT_MINUTES = 10;         // of break, whichever comes first

const MONO = 'ui-monospace, Menlo, Consolas, monospace';

/* Choosing a card is the engine's job: see engine.js */
const pickCard = ({ seq, firstId, trigger }) => pick({ trigger, seq, firstId });

/* ============================================================
   Small controls
   ============================================================ */
const Svg = ({ d, size = 22, fill = 'none' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.split('|').map((p, i) => <path key={i} d={p} />)}
  </svg>
);
const BOOKMARK = 'm19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z';
const HEART = 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z';
const ARROW = 'M15 18l-6-6 6-6';
const MIC = 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z|M19 10v2a7 7 0 0 1-14 0v-2|M12 19v3';

function Source({ children }) {
  return <p className="label" style={{ color: 'var(--mute)', opacity: 0.85, fontSize: 12 }}>{children}</p>;
}

/* ============================================================
   a) SNIPPET: one hook line, then layers you scroll into.
   Hand written: hook, key word, meaning, thread. From the API: ayah,
   translation, tafsir. From QUL: the root. If the API fails the
   hand written layers still show, with one quiet line.
   ============================================================ */
const Q = 'Quran.com / Quran Foundation';
const QUL = 'Quranic Universal Library (Tarteel)';

function Layer({ label, source, children }) {
  return (
    <div data-layer style={{ height: '100%', scrollSnapAlign: 'start', position: 'relative', padding: '88px 24px 96px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
      <p className="label" style={{ position: 'absolute', top: 72, left: 24, right: 24 }}>{label}</p>
      <div className="mx-auto w-full" style={{ maxWidth: 480 }}>{children}</div>
      <div style={{ position: 'absolute', left: 24, right: 120, bottom: 'max(env(safe-area-inset-bottom), 32px)' }}><Source>{source}</Source></div>
    </div>
  );
}

const Quiet = ({ children }) => <p className="label" style={{ fontSize: 14 }}>{children}</p>;

/* More from classical sources: whatever Qaf's search returns for the key word, nothing written by us */
function Deeper({ word, verse, onClose }) {
  const [state, setState] = useState({ status: 'loading', passages: [] });
  useEffect(() => {
    let live = true;
    getDeeper(word, verse).then((d) => { if (live) setState({ status: 'ok', passages: d.passages }); }).catch(() => { if (live) setState({ status: 'fail', passages: [] }); });
    return () => { live = false; };
  }, [word, verse]);
  return (
    <div className="absolute inset-0 fade-in" style={{ background: 'var(--bg)', zIndex: 4 }}>
      <button className="btn-text flex items-center gap-1" style={{ position: 'absolute', top: 'max(env(safe-area-inset-top), 20px)', left: 18, zIndex: 5 }} onClick={onClose}><Svg d={ARROW} size={18} />Back to the passage</button>
      <div data-scroller style={{ height: '100%', overflowY: 'auto', touchAction: 'pan-y', overscrollBehavior: 'contain', padding: '88px 24px 96px' }}>
        <div className="mx-auto" style={{ maxWidth: 480 }}>
          <p className="label">More from classical sources</p>
          {state.status === 'loading' && <p className="label mt-8" style={{ fontSize: 14 }}>Searching.</p>}
          {state.status === 'fail' && <p className="label mt-8" style={{ fontSize: 14 }}>Couldn't load that right now.</p>}
          {state.status === 'ok' && state.passages.length === 0 && <p className="label mt-8" style={{ fontSize: 14 }}>Nothing found for this word.</p>}
          {state.passages.map((p) => (
            <article key={p.id} className="mt-8 pt-6" style={{ borderTop: '1px solid var(--line)' }}>
              <p className="serif" style={{ fontSize: 22, lineHeight: 1.3 }}>{p.book}</p>
              <p className="label mt-1">{p.author}{p.pages ? ' · ' + (p.pages.vol ? 'vol. ' + p.pages.vol + ', ' : '') + 'p. ' + p.pages.page : ''}</p>
              <p dir="rtl" className="mt-4" style={{ fontFamily: "'Amiri Quran', serif", fontSize: 20, lineHeight: 2, textAlign: 'right' }}>{p.text}</p>
              {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer" className="label inline-block mt-2" style={{ color: 'var(--ink)', textDecoration: 'underline', textUnderlineOffset: 4, fontSize: 13 }}>Read on Qaf</a>}
            </article>
          ))}
          <p className="label mt-10" style={{ fontSize: 12 }}>Search by Qaf</p>
        </div>
      </div>
    </div>
  );
}

function Snippet({ card, active, openToken, onLayer, onOverlay, onDig }) {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState(null); // null while loading
  const [deeper, setDeeper] = useState(false);
  const sc = useRef(null);
  const reached = useRef(0);
  const tok = useRef(openToken);

  // starts as soon as the card is on the page, so it is ready by the time it is opened
  useEffect(() => {
    let live = true;
    loadSnippet(card).then((d) => { if (live) setData(d); });
    return () => { live = false; };
  }, [card.id]);

  useEffect(() => { if (active && openToken !== tok.current) setOpen(true); tok.current = openToken; }, [openToken, active]);
  useEffect(() => { if (open) { reached.current = Math.max(reached.current, 1); onLayer(reached.current); } }, [open]);
  useEffect(() => { if (!active) { setOpen(false); setDeeper(false); } }, [active]);

  useEffect(() => { if (onOverlay) onOverlay(deeper); }, [deeper]);
  useEffect(() => { if (onDig) onDig(open); }, [open]);

  const onScroll = () => {
    const el = sc.current; if (!el) return;
    const n = Math.round(el.scrollTop / el.clientHeight) + 1;
    if (n > reached.current) { reached.current = n; onLayer(n); }
  };
  const url = 'https://quran.com/' + card.surah + '/' + card.ayahs;
  const failed = data && data.ayahFailed;
  // a generated card with nothing to show has nothing to offer: it says so, once
  const hook = card.auto ? (data && data.ayah ? data.ayah.translation : card.ref) : card.hook;
  const hookSize = hook && hook.length > 150 ? 24 : hook && hook.length > 90 ? 28 : 32;

  if (!open) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center" onClick={() => setOpen(true)} style={{ cursor: 'pointer' }}>
        <p className="serif" style={{ fontSize: hookSize, lineHeight: 1.25, maxWidth: 440 }}>{hook}</p>
        {card.auto && <p className="label mt-4">{card.ref}</p>}
        <p className="absolute" style={{ bottom: 'max(env(safe-area-inset-bottom), 36px)', left: 0, right: 120, paddingLeft: 24, textAlign: 'left' }}><span className="hint" title="Swipe right, or tap the card">Swipe right to dig deeper</span></p>
      </div>
    );
  }

  // layers, in order, only the ones there is something to put in
  const layers = [];
  if (!failed) {
    layers.push({
      label: 'The ayah · ' + card.ref, source: Q + (data && data.ayah ? ' · ' + data.ayah.translationName : ''),
      body: !data ? <Quiet>Loading.</Quiet> : (
        <>
          <p dir="rtl" style={{ fontFamily: "'Amiri Quran', serif", fontSize: data.ayah.arabic.length > 160 ? 28 : 34, lineHeight: 2, textAlign: 'right' }}>{data.ayah.arabic}</p>
          <p className="mt-6" style={{ fontSize: 17, lineHeight: 1.6 }}>{data.ayah.translation}</p>
        </>
      ),
    });
  }
  const words = data ? data.words : card.auto ? [] : card.words;
  if (words.length) {
    const fromQul = words.some((w) => w.fromQul);
    layers.push({
      label: 'The word',
      source: [card.auto ? Q : 'Written for NoorHelp', fromQul ? QUL : null].filter(Boolean).join(' · ') + (fromQul ? ' (roots)' : ''),
      body: words.map((w, i) => (
        <div key={i} className={i ? 'mt-10' : ''}>
          <p dir="rtl" style={{ fontFamily: "'Amiri Quran', serif", fontSize: words.length > 1 ? 48 : 64, lineHeight: 1.8, textAlign: 'right' }}>{w.arabic}</p>
          {w.translit && <p className="serif" style={{ fontSize: 26, lineHeight: 1.3 }}>{w.translit}</p>}
          {w.root && <p className="label mt-2">Root {w.root}{w.rootLatin ? ' (' + w.rootLatin + ')' : ''}</p>}
          <p className="mt-3" style={{ fontSize: 17 }}>{w.meaning}</p>
        </div>
      )),
    });
  }
  if (data && data.context) {
    layers.push({
      label: 'The context', source: Q + ' · ' + data.context.name,
      body: <p style={{ fontSize: 17, lineHeight: 1.7 }}>{data.context.text}</p>,
    });
  }
  if (!card.auto && card.thread) {
    layers.push({ label: 'The thread', source: 'Written for NoorHelp', body: <p className="serif" style={{ fontSize: 30, lineHeight: 1.3 }}>{card.thread}</p> });
  }
  if (layers.length === 0) layers.push({ label: card.ref, source: Q, body: <Quiet>Couldn't load the ayah right now.</Quiet> });
  const last = layers.length - 1;
  const keyWord = words.length ? String(words[0].arabic || '') : '';
  const verseKey = card.auto ? card.key : card.surah + ':' + String(card.ayahs).split('-')[0];
  const link = (
    <div className="mt-8 flex flex-col items-start gap-3">
      <a href={url} target="_blank" rel="noopener noreferrer" className="label inline-block" style={{ color: 'var(--ink)', textDecoration: 'underline', textUnderlineOffset: 4, fontSize: 14 }}>Read the full ayah on Quran.com</a>
      {keyWord && <button className="label" style={{ color: 'var(--mute)', textDecoration: 'underline', textUnderlineOffset: 4, fontSize: 14 }} onClick={() => setDeeper(true)}>More from classical sources</button>}
    </div>
  );

  return (
    <div className="absolute inset-0 fade-in">
      <button className="btn-text flex items-center gap-1" style={{ position: 'absolute', top: 'max(env(safe-area-inset-top), 20px)', left: 18, zIndex: 3 }} onClick={() => setOpen(false)}><Svg d={ARROW} size={18} />Back to the card</button>
      <div ref={sc} data-scroller onScroll={onScroll} style={{ height: '100%', overflowY: 'auto', scrollSnapType: 'y mandatory', touchAction: 'pan-y', overscrollBehavior: 'contain' }}>
        {layers.map((l, i) => (
          <Layer key={l.label} label={l.label} source={l.source}>
            {i === 0 && failed && <div className="mb-6"><Quiet>Couldn't load the ayah right now.</Quiet></div>}
            {l.body}
            {i === last && link}
          </Layer>
        ))}
      </div>
      {deeper && <Deeper word={keyWord} verse={verseKey} onClose={() => setDeeper(false)} />}
    </div>
  );
}

/* ============================================================
   b) DHIKR
   ============================================================ */
function Dhikr({ card, active }) {
  const [n, setN] = useState(0);
  useEffect(() => { if (!active) setN(0); }, [active]);
  const R = 108, C = 2 * Math.PI * R;
  const tap = () => {
    setN((v) => v + 1);
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* ignore */ }
  };
  return (
    <div className="absolute inset-0 flex flex-col items-center px-6 text-center" style={{ paddingTop: 88, paddingBottom: 96 }}>
      <p dir="rtl" style={{ fontFamily: "'Amiri Quran', serif", fontSize: card.arabic.length > 24 ? 30 : 36, lineHeight: 2 }}>{card.arabic}</p>
      <p className="serif" style={{ fontSize: 24, lineHeight: 1.3 }}>{card.translit}</p>
      <p className="mt-2" style={{ fontSize: 16 }}>{card.meaning}</p>
      <p className="label mt-4" style={{ maxWidth: 360, fontSize: 13.5, lineHeight: 1.5 }}>{card.fact}</p>
      <div className="flex-1 flex flex-col items-center justify-center">
        <div style={{ position: 'relative', width: 224, height: 224 }}>
          <svg width="224" height="224" viewBox="0 0 224 224" aria-hidden="true" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            <circle cx="112" cy="112" r={R} fill="none" stroke="var(--line)" strokeWidth="2" />
            <circle cx="112" cy="112" r={R} fill="none" stroke="var(--gold)" strokeWidth="2" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, n / 33))} style={{ transition: 'stroke-dashoffset .3s ease-out' }} />
          </svg>
          <button onClick={tap} aria-label="Count" style={{ position: 'absolute', inset: 12, borderRadius: 9999, WebkitTapHighlightColor: 'transparent' }} />
        </div>
        <p className="label mt-4" style={{ fontVariantNumeric: 'tabular-nums' }}>{n}</p>
      </div>
    </div>
  );
}

/* ============================================================
   c) TALK TO HIM
   ============================================================ */
function Talk({ card, active }) {
  const [text, setText] = useState('');
  const [kept, setKept] = useState(false);
  const [listening, setListening] = useState(false);
  const rec = useRef(null);
  const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
  const stop = () => { try { rec.current && rec.current.stop(); } catch (e) { /* ignore */ } rec.current = null; setListening(false); };
  useEffect(() => { if (!active) { stop(); setText(''); setKept(false); } }, [active]); // nothing stays unless kept
  const mic = () => {
    if (listening) return stop();
    try {
      const r = new SR(); r.lang = 'en-US'; r.continuous = true; r.interimResults = false;
      r.onresult = (e) => { let add = ''; for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add += e.results[i][0].transcript; if (add) setText((t) => (t ? t + ' ' : '') + add.trim()); };
      r.onerror = () => stop(); r.onend = () => setListening(false);
      r.start(); rec.current = r; setListening(true);
    } catch (e) { stop(); }
  };
  const keep = () => {
    const list = store.get('kept', []);
    store.set('kept', [...(Array.isArray(list) ? list : []), { t: Date.now(), text }]);
    setKept(true);
  };
  return (
    <div className="absolute inset-0 flex flex-col px-6" style={{ paddingTop: 96, paddingBottom: 96 }}>
      <div className="mx-auto w-full flex-1 flex flex-col" style={{ maxWidth: 480 }}>
        <p className="serif" style={{ fontSize: 34, lineHeight: 1.25 }}>He is near.</p>
        <p className="label mt-1">{card.ref}</p>
        <textarea value={text} onChange={(e) => { setText(e.target.value); setKept(false); }} placeholder="Say it here." aria-label="Say it here"
          className="flex-1 mt-8" style={{ width: '100%', resize: 'none', border: 0, outline: 'none', fontSize: 18, lineHeight: 1.7, background: 'transparent', userSelect: 'text', WebkitUserSelect: 'text' }} />
        <div className="flex items-center justify-between" style={{ minHeight: 40 }}>
          {SR ? <button onClick={mic} aria-label="Speak" style={{ color: listening ? 'var(--gold)' : 'var(--mute)' }}><Svg d={MIC} /></button> : <span />}
          {text.trim() && <button className="btn-text" onClick={keep}>{kept ? 'Kept' : 'Keep'}</button>}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   d) MOVE
   ============================================================ */
function Move({ card, active }) {
  const [t0, setT0] = useState(null);
  const [el, setEl] = useState(0);
  const per = card.seconds * 1000, total = per * card.stretches.length;
  useEffect(() => { if (!active) { setT0(null); setEl(0); } }, [active]);
  useEffect(() => {
    if (!t0 || !active) return;
    const id = setInterval(() => setEl(Math.min(total, Date.now() - t0)), 250);
    return () => clearInterval(id);
  }, [t0, active]);
  const done = t0 && el >= total;
  const step = Math.min(card.stretches.length - 1, Math.floor(el / per));
  const cur = card.stretches[step];
  const left = Math.max(0, Math.ceil((per - (el - step * per)) / 1000));
  return (
    <div className="absolute inset-0 flex flex-col px-6" style={{ paddingTop: 96, paddingBottom: 96 }}>
      <div className="mx-auto w-full flex-1 flex flex-col" style={{ maxWidth: 480 }}>
        <p className="serif" style={{ fontSize: 34, lineHeight: 1.25 }}>Three minutes.</p>
        <div className="flex-1 flex flex-col justify-center">
          {!t0 ? (
            <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {card.stretches.map((s, i) => (
                <li key={s.name} className="py-3" style={{ borderTop: i ? '1px solid var(--line)' : 0 }}>
                  <span className="serif" style={{ fontSize: 22 }}>{s.name}</span>
                  <span className="label block">{card.seconds} seconds</span>
                </li>
              ))}
            </ol>
          ) : done ? (
            <p className="serif" style={{ fontSize: 28 }}>That is all.</p>
          ) : (
            <div className="fade-in" key={step}>
              <p className="label">{step + 1} of {card.stretches.length}</p>
              <p className="serif mt-2" style={{ fontSize: 34, lineHeight: 1.2 }}>{cur.name}</p>
              <p className="mt-3" style={{ fontSize: 17 }}>{cur.line}</p>
              <p className="serif mt-6" style={{ fontSize: 48, fontWeight: 300 }}>{left}</p>
            </div>
          )}
        </div>
        <div style={{ height: 2, background: 'var(--line)' }}><div style={{ height: 2, width: (t0 ? el / total * 100 : 0) + '%', background: 'var(--ink)', transition: 'width .3s linear' }} /></div>
        <div className="mt-6 flex justify-center" style={{ minHeight: 48 }}>
          {!t0 && <button className="btn-outline" onClick={() => { setT0(Date.now()); setEl(0); }}>Start</button>}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   e) PUZZLE: 4x4 mini sudoku, unique solution
   ============================================================ */
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function countSolutions(g, limit = 2) {
  const i = g.indexOf(0);
  if (i < 0) return 1;
  const r = Math.floor(i / 4), c = i % 4, br = r - (r % 2), bc = c - (c % 2);
  let n = 0;
  for (let v = 1; v <= 4 && n < limit; v++) {
    let ok = true;
    for (let k = 0; k < 4 && ok; k++) if (g[r * 4 + k] === v || g[k * 4 + c] === v) ok = false;
    for (let a = 0; a < 2 && ok; a++) for (let b = 0; b < 2; b++) if (g[(br + a) * 4 + bc + b] === v) ok = false;
    if (!ok) continue;
    g[i] = v; n += countSolutions(g, limit - n); g[i] = 0;
  }
  return n;
}
function makePuzzle() {
  const digits = shuffle([1, 2, 3, 4]);
  const cols = Math.random() < 0.5 ? shuffle([0, 1]).concat(shuffle([2, 3])) : shuffle([2, 3]).concat(shuffle([0, 1]));
  const rowOrder = Math.random() < 0.5 ? shuffle([0, 1]).concat(shuffle([2, 3])) : shuffle([2, 3]).concat(shuffle([0, 1]));
  const sol = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
    const base = ((2 * (rowOrder[r] % 2) + Math.floor(rowOrder[r] / 2) + cols[c]) % 4);
    sol.push(digits[base]);
  }
  const puz = sol.slice();
  let givens = 16;
  for (const i of shuffle([...Array(16).keys()])) {
    if (givens <= 6) break;
    const keep = puz[i]; puz[i] = 0;
    if (countSolutions(puz.slice()) === 1) givens--; else puz[i] = keep;
  }
  return { sol, puz };
}

function Puzzle({ active }) {
  const [p] = useState(makePuzzle);
  const [g, setG] = useState(p.puz);
  const solved = g.every((v, i) => v === p.sol[i]);
  const tap = (i) => { if (p.puz[i] || solved) return; setG((a) => { const b = a.slice(); b[i] = (b[i] + 1) % 5; return b; }); };
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 64px)', gridTemplateRows: 'repeat(4, 64px)', outline: '1px solid ' + (solved ? 'var(--gold)' : 'var(--ink)'), outlineOffset: 6, transition: 'outline-color .45s ease-out' }}>
        {g.map((v, i) => {
          const r = Math.floor(i / 4), c = i % 4;
          return (
            <button key={i} onClick={() => tap(i)} aria-label={'Cell ' + (r + 1) + ',' + (c + 1)} className="serif"
              style={{ fontSize: 30, color: p.puz[i] ? 'var(--ink)' : 'var(--mute)', borderRight: c === 3 ? 0 : '1px solid ' + (c === 1 ? 'var(--ink)' : 'var(--line)'), borderBottom: r === 3 ? 0 : '1px solid ' + (r === 1 ? 'var(--ink)' : 'var(--line)') }}>
              {v || ''}
            </button>
          );
        })}
      </div>
      <p className="label mt-10" style={{ minHeight: 20 }}>{solved ? 'Solved.' : 'Tap a square to change it.'}</p>
    </div>
  );
}

/* ============================================================
   Card switch, controls, and the Feed itself
   ============================================================ */
function CardBody({ card, active, openToken, onLayer, onOverlay, onDig }) {
  switch (card.type) {
    case 'snippet': return <Snippet card={card} active={active} openToken={openToken} onLayer={onLayer} onOverlay={onOverlay} onDig={onDig} />;
    case 'dhikr': return <Dhikr card={card} active={active} />;
    case 'talk': return <Talk card={card} active={active} />;
    case 'move': return <Move card={card} active={active} />;
    case 'puzzle': return <Puzzle active={active} />;
    default: return null;
  }
}

/* The nudge back. Every 6 cards or 10 minutes of break, whichever comes first. */
function Checkpoint({ inSession, areaName, breakStart, feedStart, todayMs, onBack, active }) {
  const [, setTick] = useState(0);
  useEffect(() => { if (!active) return; const id = setInterval(() => setTick((t) => t + 1), 15000); return () => clearInterval(id); }, [active]);
  const now = Date.now();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
      {inSession ? (
        <>
          <p className="serif" style={{ fontSize: 34, lineHeight: 1.2 }}>On break {fmtLong(now - (breakStart || feedStart))}.</p>
          <p className="mt-3" style={{ fontSize: 18, color: 'var(--mute)' }}>{areaName}, {fmtLong(todayMs())} today.</p>
          <button className="btn-primary mt-10" onClick={onBack}>Back to {areaName}</button>
        </>
      ) : (
        <p className="serif" style={{ fontSize: 34, lineHeight: 1.2 }}>{fmtLong(now - feedStart)} here.</p>
      )}
      <p className="label" style={{ position: 'absolute', bottom: 'max(env(safe-area-inset-bottom), 36px)', left: 0, right: 0 }}>Swipe up if you want more.</p>
    </div>
  );
}

export default function Feed({ trigger, firstId, active: inSession, areaName, breakStart, todayMs, focusMs, onBack, onEnd, onClose }) {
  const feedStart = useRef(Date.now());
  const cpAt = useRef(Date.now());     // when the last checkpoint appeared
  const counter = useRef(0);
  const cardsOf = (list) => list.filter((x) => x.kind === 'card');
  const makeCard = (list) => ({ id: 'c' + counter.current++, kind: 'card', ...pickCard({ seq: cardsOf(list), firstId, trigger }) });
  const dueAt = (list) => {
    // would the item after `list` be a checkpoint?
    if (list.length && list[list.length - 1].kind === 'cp') return false;
    const lastCp = list.map((x) => x.kind).lastIndexOf('cp');
    const n = cardsOf(list.slice(lastCp + 1)).length;
    return n >= CHECKPOINT_EVERY || Date.now() - cpAt.current >= CHECKPOINT_MINUTES * MIN;
  };
  const nextItem = (list) => (dueAt(list) ? { id: 'k' + counter.current++, kind: 'cp' } : makeCard(list));

  const [items, setItems] = useState(() => { const a = makeCard([]); return [a, makeCard([a])]; });
  const [cur, setCur] = useState(0);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [openToken, setOpenToken] = useState(0);
  const [overlay, setOverlay] = useState(false); // a panel is open over the card: hide huh and save
  const [dig, setDig] = useState(false);       // a snippet is open: its own back button takes over
  const [huh, setHuh] = useState({});
  const [saved, setSaved] = useState(() => { const s = store.get('saved', []); return Array.isArray(s) ? s : []; });
  const rec = useRef({});         // per item id: layers, huh, save, done
  const shownAt = useRef(Date.now());
  const curRef = useRef(0); curRef.current = cur;
  const itemsRef = useRef(items); itemsRef.current = items;
  const g = useRef(null);
  const suppress = useRef(false);
  const lock = useRef(0);

  const itemAt = (i) => itemsRef.current[i];

  // log what happened with a card as it is left
  const finalize = (i) => {
    const e = itemAt(i);
    if (!e || e.kind !== 'card') return;
    const r = rec.current[e.id] || {};
    if (r.done) return;
    rec.current[e.id] = { ...r, done: true };
    const dwell = Date.now() - shownAt.current;
    const fast = dwell < 3000;
    const log = store.get('feedlog', []);
    const entry = { cardId: e.card.id, type: e.card.type, trigger, ctx: timeOfDay(Date.now()), t: Date.now(), dwell, fast, layers: r.layers || 0, huh: !!r.huh, save: !!r.save, sample: e.why ? e.why.sample : null };
    store.set('feedlog', [...(Array.isArray(log) ? log : []), entry].slice(-500));
    cardDone({ cardId: armOf(e.card), bucket: bucketOf(trigger), fast, huh: !!r.huh, save: !!r.save });
  };
  const settleCheckpoint = (i, outcome) => {
    const e = itemAt(i);
    if (!e || e.kind !== 'cp') return;
    const r = rec.current[e.id] || {};
    if (r.cpDone) return;
    rec.current[e.id] = { ...r, cpDone: true };
    checkpoint(trigger, outcome, inSession);
  };
  // leaving the app while the feed is open ends this card and fails what is waiting
  useEffect(() => { setBeforeHidden(() => finalize(curRef.current)); return () => setBeforeHidden(null); }, []);
  // leaving the feed: the way out decides the outcome
  const leave = (outcome, fn) => () => {
    finalize(curRef.current);
    if (outcome === 'success') settleCheckpoint(curRef.current, 'returned');
    if (outcome) resolve(outcome, 'went back');
    fn();
  };
  useEffect(() => () => finalize(curRef.current), []);

  const go = (to) => {
    const i = curRef.current;
    if (to < 0 || to === i) return;
    if (Date.now() < lock.current) return;
    lock.current = Date.now() + 380;
    finalize(i);
    let list = itemsRef.current;
    if (to > i) {
      settleCheckpoint(i, 'passed');
      // time may have run out while this card was on screen
      if (to === list.length - 1 && list[to].kind === 'card' && dueAt(list.slice(0, to))) list = list.slice(0, to);
      else list = list.slice(0, to + 1);
      if (list.length <= to) list = [...list, { id: 'k' + counter.current++, kind: 'cp' }];
    }
    // pick ahead so the next one is already on the page when it slides in
    while (list.length < to + 2) list = [...list, nextItem(list)];
    if (list[to].kind === 'cp') cpAt.current = Date.now();
    itemsRef.current = list; setItems(list);
    shownAt.current = Date.now();
    setCur(to);
  };
  const next = () => go(curRef.current + 1);
  const prev = () => go(curRef.current - 1);

  // keyboard and wheel for desktop
  useEffect(() => {
    const k = (e) => {
      if (/^(TEXTAREA|INPUT)$/.test((e.target && e.target.tagName) || '')) return;
      if (e.key === 'ArrowDown') next();
      if (e.key === 'ArrowUp') prev();
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const onWheel = (e) => {
    if (e.target.closest('[data-scroller],textarea')) return;
    if (Math.abs(e.deltaY) > 30) (e.deltaY > 0 ? next : prev)();
  };

  /* swipe: touch and mouse share one path */
  const begin = (x, y, target) => {
    if (target.closest('textarea,input')) { g.current = null; return; }
    const sc = target.closest('[data-scroller]');
    g.current = { x, y, sc, atEnd: !!sc && sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2, top0: sc ? sc.scrollTop : 0, vertical: false };
  };
  const move = (x, y) => {
    const s = g.current; if (!s || s.sc) return;
    const ddy = y - s.y, ddx = x - s.x;
    if (!s.vertical && Math.abs(ddy) > 12 && Math.abs(ddy) > Math.abs(ddx)) { s.vertical = true; setDragging(true); }
    if (s.vertical) {
      let d = ddy * 0.6;
      if (curRef.current === 0 && d > 0) d *= 0.2;
      setDy(Math.max(-160, Math.min(160, d)));
    }
  };
  const end = (x, y) => {
    const s = g.current; g.current = null;
    setDragging(false); setDy(0);
    if (!s) return;
    const ddy = y - s.y, ddx = x - s.x;
    const swipe = Math.abs(ddy) > 60 || Math.abs(ddx) > 60;
    if (swipe) { suppress.current = true; setTimeout(() => { suppress.current = false; }, 60); }
    if (Math.abs(ddy) > 60 && Math.abs(ddy) > Math.abs(ddx) * 1.3) {
      if (s.sc) {
        if (ddy < 0 && s.atEnd && s.sc.scrollTop === s.top0) next();
      } else if (ddy < 0) next(); else prev();
    } else if (ddx > 60 && ddx > Math.abs(ddy) * 1.3 && !s.sc) {
      setOpenToken((n) => n + 1);
    }
  };
  const touch = {
    onTouchStart: (e) => { const t = e.touches[0]; begin(t.clientX, t.clientY, e.target); },
    onTouchMove: (e) => { const t = e.touches[0]; move(t.clientX, t.clientY); },
    onTouchEnd: (e) => { const t = e.changedTouches[0]; end(t.clientX, t.clientY); },
    onTouchCancel: () => { g.current = null; setDragging(false); setDy(0); },
    onPointerDown: (e) => { if (e.pointerType === 'mouse') begin(e.clientX, e.clientY, e.target); },
    onPointerMove: (e) => { if (e.pointerType === 'mouse' && g.current) move(e.clientX, e.clientY); },
    onPointerUp: (e) => { if (e.pointerType === 'mouse' && g.current) end(e.clientX, e.clientY); },
  };

  const here = items[cur];
  const onCard = here && here.kind === 'card';
  const mark = (id, patch) => { rec.current[id] = { ...(rec.current[id] || {}), ...patch }; };
  const toggleHuh = () => { const v = !huh[here.id]; setHuh((h) => ({ ...h, [here.id]: v })); mark(here.id, { huh: v }); };
  const isSaved = onCard ? saved.includes(here.card.id) : false;
  const toggleSave = () => {
    const c = here.card;
    const n = isSaved ? saved.filter((x) => x !== c.id) : [...saved, c.id];
    setSaved(n); store.set('saved', n); mark(here.id, { save: !isSaved });
    // what the Saved list on Home shows: enough to recognise the card again
    const list = store.get('savedItems', []).filter((x) => x && x.id !== c.id);
    if (!isSaved) {
      const text = c.type === 'snippet' ? (c.auto ? c.ref : c.hook) : (c.type === 'dhikr' ? c.translit + ' · ' + c.meaning : c.type === 'talk' ? 'Talk to Allah' : c.type === 'move' ? 'A short stretch' : 'Sudoku');
      list.unshift({ id: c.id, type: c.type, text: String(text || c.type), ref: c.ref || null, surah: c.surah || null, ayahs: c.ayahs || null, key: c.key || null, t: Date.now() });
    }
    store.set('savedItems', list);
  };

  const win = [];
  for (let i = Math.max(0, cur - 1); i <= Math.min(items.length - 1, cur + 1); i++) win.push(i);
  const backLabel = inSession ? 'Back to ' + areaName : 'Home';
  const goBack = inSession ? leave('success', onBack) : leave(null, onClose);

  return (
    <div className="fixed inset-0 noselect" style={{ background: 'var(--bg)', overflow: 'hidden', touchAction: 'none' }}
      onWheel={onWheel} onClickCapture={(e) => { if (suppress.current) { e.stopPropagation(); e.preventDefault(); } }} {...touch}>
      {win.map((i) => {
        const e = items[i];
        const off = (i - cur) * 100;
        return (
          <section key={e.id} aria-hidden={i !== cur}
            style={{ position: 'absolute', inset: 0, transform: 'translate3d(0, calc(' + off + '% + ' + dy + 'px), 0)', transition: dragging ? 'none' : 'transform .4s ease-out', willChange: 'transform' }}>
            {e.kind === 'cp' ? (
              <Checkpoint inSession={inSession} areaName={areaName} breakStart={breakStart} feedStart={feedStart.current} todayMs={todayMs} active={i === cur} onBack={leave('success', onBack)} />
            ) : (
              <CardBody card={e.card} active={i === cur} openToken={openToken} onLayer={(n) => mark(e.id, { layers: Math.max((rec.current[e.id] || {}).layers || 0, n) })} onOverlay={i === cur ? setOverlay : undefined} onDig={i === cur ? setDig : undefined} />
            )}
          </section>
        );
      })}

      {/* the way out of the feed, top left. While a snippet is open, that snippet has its own way back instead */}
      {!(dig && onCard) && (
        <div style={{ position: 'absolute', top: 0, left: 0, padding: 'max(env(safe-area-inset-top), 20px) 18px 0', zIndex: 5 }}>
          <button className="btn-text flex items-center gap-1" onClick={goBack}><Svg d={ARROW} size={18} />{backLabel}</button>
        </div>
      )}

      {/* two quiet marks, bottom right. The heart tells NoorHelp to show more like this; the bookmark keeps the card in Saved on Home */}
      {onCard && !overlay && (
        <div className="flex items-center gap-2" style={{ position: 'absolute', right: 18, bottom: 'max(env(safe-area-inset-bottom), 24px)', zIndex: 5 }}>
          <button onClick={toggleHuh} aria-pressed={!!huh[here.id]} aria-label="I like this" title="I like this" className="mark" style={{ width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: huh[here.id] ? 'var(--gold)' : 'var(--mute)' }}>
            <Svg d={HEART} size={24} fill={huh[here.id] ? 'currentColor' : 'none'} />
          </button>
          <button onClick={toggleSave} aria-pressed={isSaved} aria-label={isSaved ? 'Saved' : 'Save'} title={isSaved ? 'Saved' : 'Save for later'} className="mark" style={{ width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', color: isSaved ? 'var(--gold)' : 'var(--mute)' }}>
            <Svg d={BOOKMARK} size={24} fill={isSaved ? 'currentColor' : 'none'} />
          </button>
        </div>
      )}
    </div>
  );
}
