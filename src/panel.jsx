import React, { useState } from 'react';
import { ARMS, getState, getStats, sampleFor, bucketOf, reset } from './engine.js';

const MONO = 'ui-monospace, Menlo, Consolas, monospace';
const n1 = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const f3 = (x) => x.toFixed(3);
const col = (v, w) => String(v).padEnd(w);
const hm = (t) => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

export default function EnginePanel({ trigger, onClose }) {
  const [, setN] = useState(0);
  const [sure, setSure] = useState(false);
  const bucket = bucketOf(trigger);
  const E = getState();
  // a fresh draw for every card, in the current bucket
  const rows = ARMS.map((c) => { const { s, f } = getStats(bucket, c.id); return { c, s, f, mean: (1 + s) / (2 + s + f), sample: sampleFor(bucket, c.id) }; })
    .sort((a, b) => b.sample - a.sample);
  const w = E.lastPick;
  const buckets = Object.keys(E.stats);
  return (
    <div className="fixed inset-0 z-50 fade-in overflow-y-auto" style={{ background: 'var(--bg)', fontFamily: MONO, fontSize: 12, lineHeight: 1.7 }}>
      <div className="mx-auto px-6" style={{ maxWidth: 560, paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 48 }}>
        <div className="flex items-center justify-between" style={{ fontFamily: "'Instrument Sans', sans-serif" }}>
          <span className="label">Engine</span>
          <button className="btn-text" onClick={onClose}>Close</button>
        </div>
        <pre style={{ margin: '16px 0 0', whiteSpace: 'pre-wrap' }}>{`context   ${bucket}
buckets   ${buckets.length ? buckets.join('  ') : 'none yet'}
window    10 min; staying = success
nudges    ${(E.checkpoints && E.checkpoints[bucket] ? E.checkpoints[bucket].returned : 0)} returned, ${(E.checkpoints && E.checkpoints[bucket] ? E.checkpoints[bucket].passed : 0)} swiped past`}</pre>

        <p className="label mt-8" style={{ fontFamily: MONO }}>cards in this context, best draw first</p>
        <div style={{ overflowX: 'auto' }}>
          <pre style={{ margin: '8px 0 0', whiteSpace: 'pre' }}>{col('card', 15) + col('type', 8) + col('s', 4) + col('f', 4) + col('mean', 6) + 'sample\n' +
            rows.map((r) => col(r.c.id, 15) + col(r.c.type, 8) + col(n1(r.s), 4) + col(n1(r.f), 4) + col(f3(r.mean), 6) + f3(r.sample)).join('\n')}</pre>
        </div>

        <p className="label mt-8" style={{ fontFamily: MONO }}>why this card, last pick</p>
        {w ? (
          <pre style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{[
            `card      ${w.id} (${w.type})`,
            `context   ${w.bucket}`,
            `draw      ${f3(w.sample)} from Beta(${n1(w.a)}, ${n1(w.b)})`,
            `history   ${n1(w.s)} success, ${n1(w.f)} fail`,
            `eligible  ${w.eligible} cards`,
            w.runners.length ? `next best  ${w.runners.map((r) => r.id + ' ' + f3(r.sample)).join(', ')}` : null,
            w.note ? `note      ${w.note}` : null,
          ].filter(Boolean).join('\n')}</pre>
        ) : <pre style={{ margin: '8px 0 0' }}>no pick yet</pre>}

        <p className="label mt-8" style={{ fontFamily: MONO }}>recent outcomes</p>
        <pre style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{E.events.length
          ? E.events.slice(-10).reverse().map((e) => `${hm(e.t)}  ${col(e.id, 14)}${col(e.outcome, 8)}${e.reason}`).join('\n')
          : 'none yet'}{E.pending.length ? `\n\nwaiting   ${E.pending.map((p) => p.cardId).join(', ')}` : ''}</pre>

        <div className="mt-8 flex items-center gap-6" style={{ fontFamily: "'Instrument Sans', sans-serif" }}>
          <button className="btn-text" onClick={() => setN((x) => x + 1)}>Draw again</button>
          {sure
            ? <button className="btn-text" style={{ color: 'var(--ink)' }} onClick={() => { reset(); setSure(false); }}>Forget everything</button>
            : <button className="btn-text" onClick={() => setSure(true)}>Reset</button>}
        </div>
      </div>
    </div>
  );
}
