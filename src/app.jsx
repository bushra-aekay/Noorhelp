import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { store, MIN, uid, pad, timeOfDay, fmtLong, colorOf, PALETTE_SIZE } from './lib.js';
import { Splash, Onboarding } from './welcome.jsx';
import About from './about.jsx';
import Saved from './saved.jsx';
import { CARDS } from './content.js';
import Feed from './feed.jsx';
import EnginePanel from './panel.jsx';
import { pick as enginePick, resolve as engineResolve } from './engine.js';

/* ============================================================
   Time helpers
   ============================================================ */
const HOUR = 3600000;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const overlap = (s, e, a, b) => Math.max(0, Math.min(e, b) - Math.max(s, a));

function greeting(now) {
  const h = new Date(now).getHours();
  if (h >= 4 && h < 11) return 'Morning.';
  if (h >= 11 && h < 16) return 'Afternoon.';
  if (h >= 16 && h < 21) return 'Evening.';
  return 'Late night.';
}

// "42" under a ring: minutes, or h and mm once past an hour
function fmtShort(ms) {
  const m = Math.round(ms / MIN);
  if (m < 1) return ms > 0 ? '<1 min' : '0 min';
  if (m < 60) return m + ' min';
  return Math.floor(m / 60) + 'h ' + pad(m % 60);
}
function fmtClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  return h > 0 ? h + ':' + pad(m) : pad(m) + ':' + pad(s);
}

/* ============================================================
   Areas
   ============================================================ */
// each area keeps a colour index (`shade`) into the palette in CSS
function loadAreas() {
  const v = store.get('areas', null);
  if (Array.isArray(v) && v.every((a) => a && typeof a.id === 'string' && typeof a.name === 'string')) return v;
  return [];
}
function loadBlocks() {
  const v = store.get('blocks', []);
  return Array.isArray(v) ? v.filter((b) => b && typeof b.start === 'number' && typeof b.end === 'number') : [];
}
function nextShade(areas) {
  const used = new Set(areas.map((a) => a.shade));
  for (let i = 0; i < PALETTE_SIZE; i++) if (!used.has(i)) return i;
  return areas.length % PALETTE_SIZE;
}

/* ============================================================
   Active session. Stored as timestamps so it keeps running while
   the app is closed. Focus time lives in segments; breaks sit
   between them and are never counted.
   ============================================================ */
const focusMsOf = (a, now) => a.segs.reduce((t, [s, e]) => t + Math.max(0, (e == null ? now : e) - s), 0);
const breakMsOf = (a, now) => a.breakMs + (a.breakStart ? Math.max(0, now - a.breakStart) : 0);
function closeSeg(segs, at) {
  const out = segs.map((x) => x.slice());
  const last = out[out.length - 1];
  if (last && last[1] == null) last[1] = Math.max(last[0], at);
  return out;
}
const startBreak = (a, at) => ({ ...a, segs: closeSeg(a.segs, at), breakStart: at, leftAt: null });
const resumeSession = (a, at) => ({
  ...a,
  breakMs: a.breakMs + Math.max(0, at - (a.breakStart || at)),
  breakStart: null,
  segs: [...a.segs, [at, null]],
});
function loadActive() {
  const a = store.get('active', null);
  return a && typeof a.areaId === 'string' && Array.isArray(a.segs) ? a : null;
}

/* ============================================================
   Small pieces
   ============================================================ */
function Icon({ d, size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.split('|').map((p, i) => <path key={i} d={p} />)}
    </svg>
  );
}
const ICON = { left: 'm15 18-6-6 6-6', right: 'm9 18 6-6-6-6' };

// tap and hold, without a tap firing after a hold or a scroll
function usePress({ onTap, onLong, ms = 550 }) {
  const st = useRef({ t: null, x: 0, y: 0, active: false });
  const clear = () => { clearTimeout(st.current.t); st.current.active = false; };
  return {
    onPointerDown: (e) => {
      clearTimeout(st.current.t);
      st.current = {
        x: e.clientX, y: e.clientY, active: true,
        t: setTimeout(() => { if (st.current.active) { st.current.active = false; onLong && onLong(); } }, ms),
      };
    },
    onPointerMove: (e) => {
      if (st.current.active && Math.hypot(e.clientX - st.current.x, e.clientY - st.current.y) > 10) clear();
    },
    onPointerUp: () => { if (st.current.active) { clear(); onTap && onTap(); } },
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e) => e.preventDefault(),
    onClick: (e) => { if (e.detail === 0 && onTap) onTap(); }, // keyboard
  };
}

function Ring({ area, ms }) {
  const R = 24, C = 2 * Math.PI * R;
  const hasTarget = !!area.target;
  const frac = hasTarget ? Math.min(1, ms / (area.target * MIN)) : ms > 0 ? 1 : 0;
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
      <circle cx="26" cy="26" r={R} fill="none" stroke="var(--line)" strokeWidth="4" />
      <circle
        cx="26" cy="26" r={R} fill="none" strokeWidth="4" strokeLinecap="round"
        stroke={colorOf(area.shade)}
        strokeOpacity={hasTarget ? 1 : 0.6}
        strokeDasharray={C} strokeDashoffset={C * (1 - frac)}
        style={{ transition: 'stroke-dashoffset .45s ease-out', opacity: frac === 0 ? 0 : 1 }}
      />
    </svg>
  );
}

function RingItem({ area, ms, onStart, onEdit }) {
  const press = usePress({ onTap: onStart, onLong: onEdit });
  return (
    <button {...press} className="noselect flex flex-col items-center text-center" style={{ touchAction: 'manipulation' }} aria-label={'Start ' + area.name}>
      <Ring area={area} ms={ms} />
      <span className="mt-2 text-[13px] leading-tight w-full truncate">{area.name}</span>
      <span className="label mt-0.5" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtShort(ms)}</span>
    </button>
  );
}

function Swatch({ shade }) {
  return <span style={{ width: 10, height: 10, background: colorOf(shade), display: 'inline-block', borderRadius: 9999 }} />;
}

function Sheet({ children, onClose }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40">
      <div className="absolute inset-0 fade-in" style={{ background: 'rgba(20,16,10,0.4)' }} onClick={onClose} />
      <div className="absolute bottom-0 inset-x-0 bg-paper border-t border-line sheet-in px-6 pt-6 overflow-y-auto" style={{ maxHeight: '88%', paddingBottom: 'max(env(safe-area-inset-bottom), 24px)' }}>
        <div className="mx-auto" style={{ maxWidth: 480 }}>{children}</div>
      </div>
    </div>
  );
}

function Switch({ on, onChange, label }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
      style={{ width: 44, height: 24, borderRadius: 9999, border: '1px solid ' + (on ? 'var(--gold)' : 'var(--mute)'), background: on ? 'var(--gold)' : 'transparent', position: 'relative', flex: 'none', transition: 'background-color .3s ease-out, border-color .3s ease-out' }}>
      <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 16, height: 16, borderRadius: 9999, background: on ? 'var(--on-gold)' : 'var(--mute)', transition: 'left .3s ease-out' }} />
    </button>
  );
}

/* ============================================================
   Sheets: area, log time, summary, engine placeholder
   ============================================================ */
function AreaSheet({ area, areas, onSave, onDelete, onMove, onClose }) {
  const [name, setName] = useState(area ? area.name : '');
  const [target, setTarget] = useState(area ? (area.target ? String(area.target) : '') : '60');
  const [awayOk, setAwayOk] = useState(area ? area.awayOk : false);
  const [confirm, setConfirm] = useState(false);
  const idx = area ? areas.findIndex((a) => a.id === area.id) : -1;
  const save = () => {
    const n = name.trim();
    if (!n) return;
    const t = parseInt(target, 10);
    onSave({ ...(area || { id: uid(), shade: nextShade(areas) }), name: n, target: t > 0 ? Math.min(t, 1440) : null, awayOk });
  };
  return (
    <Sheet onClose={onClose}>
      <p className="label">{area ? 'Edit area' : 'New area'}</p>
      <input className="field serif mt-3" style={{ fontSize: 28, lineHeight: 1.3 }} value={name} maxLength={14} placeholder="Name" aria-label="Name"
        onChange={(e) => setName(e.target.value)} autoFocus={!area} />
      <div className="mt-6">
        <p className="label">Daily target, in minutes</p>
        <input className="field mt-1" inputMode="numeric" pattern="[0-9]*" value={target} placeholder="None" aria-label="Daily target in minutes"
          onChange={(e) => setTarget(e.target.value.replace(/[^0-9]/g, '').slice(0, 4))} />
      </div>
      <div className="mt-6 flex items-center justify-between gap-6">
        <span>Away from screen is fine</span>
        <Switch on={awayOk} onChange={setAwayOk} label="Away from screen is fine" />
      </div>
      {area && !confirm && (
        <div className="mt-6 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <button className="btn-text flex items-center gap-1 disabled:opacity-30" disabled={idx <= 0} onClick={() => onMove(area.id, -1)}><Icon d={ICON.left} size={16} />Earlier</button>
            <button className="btn-text flex items-center gap-1 disabled:opacity-30" disabled={idx >= areas.length - 1} onClick={() => onMove(area.id, 1)}>Later<Icon d={ICON.right} size={16} /></button>
          </div>
          <button className="btn-text" onClick={() => setConfirm(true)}>Delete</button>
        </div>
      )}
      {confirm ? (
        <div className="mt-8">
          <p>Delete {area.name} and its history.</p>
          <div className="mt-4 flex items-center gap-4">
            <button className="btn-outline" onClick={() => onDelete(area.id)}>Delete</button>
            <button className="btn-text" onClick={() => setConfirm(false)}>Keep</button>
          </div>
        </div>
      ) : (
        <div className="mt-8 flex items-center justify-between">
          <button className="btn-text" onClick={onClose}>Close</button>
          <button className="btn-primary disabled:opacity-40" disabled={!name.trim()} onClick={save}>Save</button>
        </div>
      )}
    </Sheet>
  );
}

function LogSheet({ areas, now, onSave, onClose }) {
  const end0 = Math.floor(now / (5 * MIN)) * 5 * MIN;
  const start0 = Math.max(startOfDay(now), end0 - HOUR);
  const toHM = (t) => { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  const [areaId, setAreaId] = useState(areas[0] ? areas[0].id : '');
  const [yesterday, setYesterday] = useState(false);
  const [from, setFrom] = useState(toHM(start0));
  const [to, setTo] = useState(toHM(end0));
  const base = yesterday ? addDays(startOfDay(now), -1) : startOfDay(now);
  const at = (hm) => { const [h, m] = hm.split(':').map(Number); const d = new Date(base); d.setHours(h || 0, m || 0, 0, 0); return d.getTime(); };
  const s = at(from);
  let e = at(to);
  const overnight = !!from && !!to && e < s; // sleep, travel: runs past midnight
  if (overnight) e += 24 * HOUR;
  let problem = '';
  if (!from || !to) problem = 'Pick both times.';
  else if (e === s) problem = 'Start and end are the same.';
  else if (e > now) problem = 'That time has not come yet.';
  return (
    <Sheet onClose={onClose}>
      <p className="label">Log time</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {areas.map((a) => (
          <button key={a.id} onClick={() => setAreaId(a.id)} className="rounded-full px-4 py-1.5 text-[14px]"
            style={{ border: '1px solid ' + (a.id === areaId ? 'var(--ink)' : 'var(--line)'), color: a.id === areaId ? 'var(--ink)' : 'var(--mute)' }}>{a.name}</button>
        ))}
      </div>
      <div className="mt-6 flex gap-6">
        {[['Today', false], ['Yesterday', true]].map(([t, y]) => (
          <button key={t} onClick={() => setYesterday(y)} className="text-[14px] pb-1" style={{ color: yesterday === y ? 'var(--ink)' : 'var(--mute)', borderBottom: '1px solid ' + (yesterday === y ? 'var(--ink)' : 'transparent') }}>{t}</button>
        ))}
      </div>
      <div className="mt-6 flex gap-8">
        <label className="flex-1"><span className="label">Start</span>
          <input type="time" className="field serif" style={{ fontSize: 28 }} value={from} onChange={(ev) => setFrom(ev.target.value)} /></label>
        <label className="flex-1"><span className="label">End</span>
          <input type="time" className="field serif" style={{ fontSize: 28 }} value={to} onChange={(ev) => setTo(ev.target.value)} /></label>
      </div>
      <p className="label mt-3" style={{ minHeight: 20 }}>{problem || fmtLong(e - s) + (overnight ? ', past midnight' : '')}</p>
      <div className="mt-6 flex items-center justify-between">
        <button className="btn-text" onClick={onClose}>Close</button>
        <button className="btn-primary disabled:opacity-40" disabled={!!problem || !areaId} onClick={() => onSave({ id: uid(), areaId, start: s, end: e, kind: 'logged' })}>Log</button>
      </div>
    </Sheet>
  );
}

function SummarySheet({ summary, onDone }) {
  return (
    <Sheet onClose={onDone}>
      <p className="serif" style={{ fontSize: 32, lineHeight: 1.25 }}>{summary.name}, {fmtLong(summary.ms)}.</p>
      <div className="mt-8 flex justify-end"><button className="btn-primary" onClick={onDone}>Done</button></div>
    </Sheet>
  );
}

/* ============================================================
   Timeline (Day / Week / Month)
   ============================================================ */
function buildDays(blocks, n, now) {
  const today = startOfDay(now), out = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = addDays(today, -i), e = addDays(s, 1), per = {};
    let total = 0;
    for (const b of blocks) {
      const o = overlap(b.start, b.end, s, e);
      if (o) { per[b.areaId] = (per[b.areaId] || 0) + o; total += o; }
    }
    out.push({ start: s, per, total });
  }
  return out;
}

function DayBar({ blocks, areas, now }) {
  const s = startOfDay(now), e = addDays(s, 1), span = e - s;
  const byId = Object.fromEntries(areas.map((a) => [a.id, a]));
  const today = blocks.filter((b) => byId[b.areaId] && overlap(b.start, b.end, s, e) > 0);
  return (
    <div>
      <div className="relative" style={{ height: 32, border: '1px solid var(--line)' }}>
        {[25, 50, 75].map((p) => <span key={p} style={{ position: 'absolute', left: p + '%', top: 0, bottom: 0, width: 1, background: 'var(--line)' }} />)}
        {today.map((b) => {
          const l = (Math.max(b.start, s) - s) / span * 100;
          const w = Math.max(overlap(b.start, b.end, s, e) / span * 100, 0.4);
          return <span key={b.id} style={{ position: 'absolute', left: l + '%', width: w + '%', top: 0, bottom: 0, background: colorOf(byId[b.areaId].shade), borderLeft: '1px solid var(--bg)' }} />;
        })}
        <span style={{ position: 'absolute', left: ((now - s) / span * 100) + '%', top: -4, bottom: -4, width: 1, background: 'var(--gold)' }} />
      </div>
      <div className="flex justify-between label mt-2"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>
    </div>
  );
}

function StackChart({ days, areas, month }) {
  const H = 112;
  const scale = Math.max(2 * HOUR, ...days.map((d) => d.total));
  const today = days[days.length - 1].start;
  return (
    <div>
      <div className="flex items-end" style={{ height: H, gap: month ? 2 : 10, borderBottom: '1px solid var(--line)' }}>
        {days.map((d) => (
          <div key={d.start} className="flex-1 flex flex-col-reverse" style={{ minWidth: 0 }}>
            {areas.map((a) => {
              const ms = d.per[a.id] || 0;
              if (!ms) return null;
              return <span key={a.id} style={{ height: Math.max(1, ms / scale * H), background: colorOf(a.shade), borderTop: '1px solid var(--bg)' }} />;
            })}
          </div>
        ))}
      </div>
      <div className="flex mt-2" style={{ gap: month ? 2 : 10 }}>
        {days.map((d, i) => {
          const dt = new Date(d.start);
          const show = month ? (i % 5 === 0 || i === days.length - 1) : true;
          const label = month ? dt.getDate() : dt.toLocaleDateString(undefined, { weekday: 'narrow' });
          return (
            <span key={d.start} className="flex-1 text-center label" style={{ minWidth: 0, color: d.start === today ? 'var(--ink)' : 'var(--mute)', overflow: 'visible', whiteSpace: 'nowrap', fontSize: month ? 11 : 12.5 }}>{show ? label : ''}</span>
          );
        })}
      </div>
    </div>
  );
}

function Timeline({ blocks, areas, now }) {
  const [tab, setTab] = useState('Day');
  const n = tab === 'Day' ? 1 : tab === 'Week' ? 7 : 30;
  const days = useMemo(() => buildDays(blocks, n, now), [blocks, n, Math.floor(now / MIN)]);
  const totals = areas.map((a) => ({ a, ms: days.reduce((t, d) => t + (d.per[a.id] || 0), 0) })).filter((x) => x.ms > 0);
  const all = totals.reduce((t, x) => t + x.ms, 0);
  const title = tab === 'Day' ? 'Today' : tab === 'Week' ? 'Last 7 days' : 'Last 30 days';
  return (
    <section>
      <div className="flex items-baseline justify-between">
        <h2 className="serif font-normal" style={{ fontSize: 24, lineHeight: 1.3 }}>{title}</h2>
        <div className="flex gap-4">
          {['Day', 'Week', 'Month'].map((t) => (
            <button key={t} onClick={() => setTab(t)} className="text-[14px] pb-0.5" style={{ color: tab === t ? 'var(--ink)' : 'var(--mute)', borderBottom: '1px solid ' + (tab === t ? 'var(--ink)' : 'transparent') }}>{t}</button>
          ))}
        </div>
      </div>
      <div className="mt-5">
        {tab === 'Day' ? <DayBar blocks={blocks} areas={areas} now={now} /> : <StackChart days={days} areas={areas} month={tab === 'Month'} />}
      </div>
      {totals.length === 0 ? (
        <p className="label mt-6">Your day will fill in here.</p>
      ) : (
        <ul className="mt-6" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {totals.map(({ a, ms }) => (
            <li key={a.id} className="flex items-center justify-between py-2" style={{ borderTop: '1px solid var(--line)' }}>
              <span className="flex items-center gap-3"><Swatch shade={a.shade} />{a.name}</span>
              <span className="serif">{fmtShort(ms)}</span>
            </li>
          ))}
          {totals.length > 1 && (
            <li className="flex items-center justify-between py-2" style={{ borderTop: '1px solid var(--line)' }}>
              <span className="label">Total</span><span className="serif">{fmtShort(all)}</span>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/* ============================================================
   HOME
   ============================================================ */

function Home({ name, onAbout, onSaved, alarm, hook, areas, blocks, now, onStart, onEditArea, onAddArea, onLog, onOpenHook, onEngine }) {
  const today = startOfDay(now), tomorrow = addDays(today, 1);
  const todayMs = (id) => blocks.reduce((t, b) => (b.areaId === id ? t + overlap(b.start, b.end, today, tomorrow) : t), 0);
  const namePress = usePress({ onLong: onEngine, ms: 1000 });
  return (
    <div className="fade-in absolute inset-0 overflow-y-auto">
      <main className="mx-auto px-6" style={{ maxWidth: 520, paddingTop: 'max(env(safe-area-inset-top), 24px)', paddingBottom: alarm ? 48 : 190 }}>
        <div className="flex items-center justify-between">
          <button {...namePress} className="noselect label" style={{ touchAction: 'manipulation' }}>NoorHelp</button>
          <div className="flex items-center gap-4">
          <button className="btn-text" onClick={onSaved}>Saved</button>
          <button onClick={onAbout} aria-label="About" className="label" style={{ width: 28, height: 28, borderRadius: 9999, border: '1px solid var(--mute)', fontFamily: "'Newsreader', serif", fontStyle: 'italic', fontSize: 15, lineHeight: '26px' }}>i</button>
          </div>
        </div>
        <h1 className="serif font-normal mt-8" style={{ fontSize: 40, lineHeight: 1.15 }}>{greeting(now).replace('.', '')}{name ? ', ' + name : ''}.</h1>
        <p className="label mt-2" style={{ fontSize: 13 }}>{new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>

        {alarm && (
          <button onClick={onOpenHook} className="block w-full text-left mt-10 pt-6 pb-6 fade-in" style={{ borderTop: '1px solid var(--line)', borderBottom: '1px solid var(--line)' }}>
            <span className="serif block" style={{ fontSize: 28, lineHeight: 1.25 }}>{hook.hook}</span>
            <span className="hint inline-block mt-3">Tap to dig in</span>
          </button>
        )}

        <section className="mt-12">
          {areas.length === 0 ? (
            <p className="label">Nothing to track yet. Add an area to begin.</p>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(64px, 1fr))', gap: '20px 8px' }}>
              {areas.map((a) => <RingItem key={a.id} area={a} ms={todayMs(a.id)} onStart={() => onStart(a.id)} onEdit={() => onEditArea(a.id)} />)}
            </div>
          )}
          <div className="mt-6 flex items-center justify-between">
            <button className="btn-text" onClick={onLog}>+ log time</button>
            <button className="btn-text" onClick={onAddArea}>+ area</button>
          </div>
          <p className="label">Tap a ring to begin. Press and hold to change it.</p>
        </section>

        <div className="mt-12"><Timeline blocks={blocks} areas={areas} now={now} /></div>
      </main>

      {!alarm && <div className="fixed bottom-0 inset-x-0 bg-paper" style={{ borderTop: '1px solid var(--line)', paddingBottom: 'max(env(safe-area-inset-bottom), 16px)' }}>
        <button onClick={onOpenHook} className="block w-full text-left mx-auto px-6 pt-5 pb-1" style={{ maxWidth: 520 }}>
          <span className="serif block" style={{ fontSize: 21, lineHeight: 1.3 }}>{hook.hook}</span>
          <span className="hint inline-block mt-2">Tap to dig in</span>
        </button>
      </div>}
    </div>
  );
}

/* ============================================================
   SESSION
   ============================================================ */
function Session({ active, area, gestures, onBreak, onEnd, onGesture }) {
  const [, setTick] = useState(0);
  const [dy, setDy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef(null);
  const cb = useRef({});
  cb.current = { onBreak, onEnd, onGesture };

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const k = (e) => {
      if (e.key === 'ArrowUp') { cb.current.onGesture('up'); cb.current.onBreak(); }
      if (e.key === 'ArrowDown') { cb.current.onGesture('down'); cb.current.onEnd(); }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const now = Date.now();
  const focus = focusMsOf(active, now);
  const breaks = breakMsOf(active, now);
  const rise = Math.min(60, 2 + focus / MIN); // about 1% of the screen per minute, up to 60%

  const down = (e) => {
    if (e.target.closest('button')) return;
    drag.current = { x: e.clientX, y: e.clientY };
    setDragging(true);
  };
  const move = (e) => {
    if (!drag.current) return;
    setDy(Math.max(-60, Math.min(60, e.clientY - drag.current.y)));
  };
  const up = (e) => {
    const d = drag.current;
    drag.current = null; setDragging(false); setDy(0);
    if (!d) return;
    const ddy = e.clientY - d.y, ddx = e.clientX - d.x;
    if (Math.abs(ddy) > 70 && Math.abs(ddy) > Math.abs(ddx) * 1.5) {
      if (ddy < 0) { onGesture('up'); onBreak(); } else { onGesture('down'); onEnd(); }
    }
  };
  const cancel = () => { drag.current = null; setDragging(false); setDy(0); };

  const showUp = (gestures.up || 0) < 3, showDown = (gestures.down || 0) < 3;
  return (
    <div className="fixed inset-0 fade-in noselect" style={{ touchAction: 'none', background: 'var(--bg)', overflow: 'hidden' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
      <div aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: rise + '%', transition: 'height 1s linear', background: 'linear-gradient(to top, rgba(var(--gold-rgb), 0.34), rgba(var(--gold-rgb), 0))' }} />
      <div className="absolute inset-0 flex flex-col items-center" style={{ transform: 'translateY(' + dy * 0.4 + 'px)', transition: dragging ? 'none' : 'transform .4s ease-out', paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}>
        <p className="label" style={{ opacity: showDown ? 0.8 : 0, transition: 'opacity .4s ease-out' }}>swipe down when you're done</p>
        <p className="mt-4" style={{ fontSize: 14, letterSpacing: '0.02em' }}>{area.name}</p>

        <div className="flex-1 flex flex-col items-center justify-center">
          <p className="serif" style={{ fontSize: 80, fontWeight: 300, lineHeight: 1, letterSpacing: '-0.01em' }}>{fmtClock(focus)}</p>
          <p className="label mt-4" style={{ minHeight: 20 }}>{breaks >= MIN ? 'Break ' + fmtLong(breaks) : ''}</p>
        </div>

        <p className="label" style={{ opacity: showUp ? 0.8 : 0, transition: 'opacity .4s ease-out' }}>swipe up when you need a break</p>
        <div className="mt-3 flex w-full justify-between px-6" style={{ maxWidth: 520 }}>
          <button className="btn-text" onClick={onEnd}>End</button>
          <button className="btn-text" onClick={onBreak}>Break</button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   APP
   ============================================================ */
// ?from=instagram opens the feed, ?from=alarm opens Home with the hook card first.
// Read once, then take it off the address so a refresh does not repeat it.
const FROM = (() => {
  let v = null;
  try { v = new URLSearchParams(window.location.search).get('from'); } catch (e) { /* ignore */ }
  try {
    const u = new URL(window.location.href);
    if (u.searchParams.has('from')) { u.searchParams.delete('from'); window.history.replaceState(null, '', u.pathname + u.search + u.hash); }
  } catch (e) { /* ignore */ }
  return v === 'instagram' || v === 'alarm' ? v : null;
})();
const readFrom = () => FROM;

function App() {
  const [areas, setAreas] = useState(loadAreas);
  const [blocks, setBlocks] = useState(loadBlocks);
  const [active, setActive] = useState(loadActive);
  const [gestures, setGestures] = useState(() => store.get('gestures', { up: 0, down: 0 }));
  const [now, setNow] = useState(Date.now());
  const [sheet, setSheet] = useState(null);
  const [splash, setSplash] = useState(true);
  const [about, setAbout] = useState(false);
  const [savedOpen, setSavedOpen] = useState(false);
  const [profile, setProfileS] = useState(() => {
    const p = store.get('profile', null);
    if (p && typeof p === 'object') return p;
    // someone who already had areas before the welcome screen existed skips it
    return loadAreas().length ? { name: '', done: true } : { name: '', done: false };
  });
  const [prefs, setPrefsS] = useState(() => { const p = store.get('prefs', null); return p && p.theme ? p : { theme: 'auto' }; });
  const setProfile = (p) => { setProfileS(p); store.set('profile', p); };
  const setPrefs = (p) => { setPrefsS(p); store.set('prefs', p); };
  const [summary, setSummary] = useState(null);
  const [banner, setBanner] = useState(null);
  const [trigger, setTrigger] = useState(() => readFrom() || 'opened');
  const [feed, setFeed] = useState(() => {
    const from = readFrom(), a = loadActive();
    if (a && a.breakStart) return { trigger: 'break' };
    if (from === 'instagram') return { trigger: 'instagram' };
    return null;
  });

  // the hook card on Home: the engine's top snippet for this moment
  const [hook] = useState(() => enginePick({ trigger: FROM === 'alarm' ? 'alarm' : 'opened', hookOnly: true, note: 'hook card on Home' }).card);

  const activeRef = useRef(active);
  const areasRef = useRef(areas);
  areasRef.current = areas;
  const commit = (next) => { activeRef.current = next; setActive(next); store.set('active', next); };

  useEffect(() => { store.set('areas', areas); }, [areas]);
  useEffect(() => { store.set('blocks', blocks); }, [blocks]);

  // clock for greeting, date and night mode
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(id); }, []);

  // light, dark, or whatever the phone is set to
  const [sysDark, setSysDark] = useState(() => { try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; } });
  useEffect(() => {
    let mq;
    try { mq = window.matchMedia('(prefers-color-scheme: dark)'); } catch (e) { return; }
    const f = () => setSysDark(mq.matches);
    mq.addEventListener ? mq.addEventListener('change', f) : mq.addListener(f);
    return () => { mq.removeEventListener ? mq.removeEventListener('change', f) : mq.removeListener(f); };
  }, []);
  const night = prefs.theme === 'dark' || (prefs.theme === 'auto' && sysDark);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', night ? 'night' : 'day');
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', night ? '#1D1915' : '#F6F1E7');
  }, [night]);

  // away detection
  const bannerTimer = useRef(null);
  useEffect(() => {
    const check = () => {
      const a = activeRef.current;
      if (!a) return;
      if (document.hidden) {
        const area = areasRef.current.find((x) => x.id === a.areaId);
        if (!a.breakStart && !a.leftAt && area && !area.awayOk) commit({ ...a, leftAt: Date.now() });
      } else if (a.leftAt) {
        const t = Date.now(), gap = t - a.leftAt;
        if (gap > 2 * MIN && !a.breakStart) {
          // the time away was not focus: the break starts the moment they left
          commit(startBreak(a, a.leftAt));
          setBanner('Away ' + fmtLong(gap) + '.');
          clearTimeout(bannerTimer.current);
          bannerTimer.current = setTimeout(() => setBanner(null), 6000);
          setTrigger('returned');
          setFeed({ trigger: 'returned' });
        } else {
          commit({ ...a, leftAt: null });
        }
      }
    };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    check();
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('pageshow', check); };
  }, []);

  // arriving from Instagram in the middle of a session counts as a break
  useEffect(() => {
    const a = activeRef.current;
    if (FROM === 'instagram' && a && !a.breakStart) commit(startBreak(a, Date.now()));
  }, []);

  // session actions
  const startSession = (areaId) => {
    engineResolve('success', 'started a session');
    const t = Date.now();
    commit({ areaId, startedAt: t, segs: [[t, null]], breakStart: null, breakMs: 0, leftAt: null });
  };
  const takeBreak = () => {
    const a = activeRef.current;
    if (!a || a.breakStart) return;
    commit(startBreak(a, Date.now()));
    setTrigger('break');
    setFeed({ trigger: 'break' });
  };
  const resume = () => {
    const a = activeRef.current;
    if (a && a.breakStart) commit(resumeSession(a, Date.now()));
    setFeed(null);
  };
  const endSession = () => {
    const a = activeRef.current;
    if (!a) return;
    const t = Date.now();
    const segs = closeSeg(a.segs, t);
    const fresh = segs.filter(([s, e]) => e - s >= 1000).map(([s, e]) => ({ id: uid(), areaId: a.areaId, start: s, end: e, kind: 'focus' }));
    if (fresh.length) setBlocks((b) => [...b, ...fresh]);
    const area = areasRef.current.find((x) => x.id === a.areaId);
    setSummary({ name: area ? area.name : 'Session', ms: segs.reduce((n, [s, e]) => n + (e - s), 0) });
    commit(null);
    setFeed(null);
  };
  const countGesture = (kind) => {
    setGestures((g) => { const n = { ...g, [kind]: (g[kind] || 0) + 1 }; store.set('gestures', n); return n; });
  };

  // area actions
  const saveArea = (area) => {
    setAreas((list) => (list.some((x) => x.id === area.id) ? list.map((x) => (x.id === area.id ? area : x)) : [...list, area]));
    setSheet(null);
  };
  const deleteArea = (id) => {
    setAreas((list) => list.filter((x) => x.id !== id));
    setBlocks((b) => b.filter((x) => x.areaId !== id));
    setSheet(null);
  };
  const moveArea = (id, dir) => {
    setAreas((list) => {
      const i = list.findIndex((x) => x.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return list;
      const n = list.slice(); [n[i], n[j]] = [n[j], n[i]]; return n;
    });
  };

  const activeArea = active ? areas.find((a) => a.id === active.areaId) : null;
  // an unknown area cannot be resumed, so drop the dangling session
  useEffect(() => { if (active && !activeArea) commit(null); }, [active, activeArea]);

  const sheetArea = sheet && sheet.type === 'area' && sheet.id ? areas.find((a) => a.id === sheet.id) : null;

  // time spent today in an area, counting the session that is running
  const todayFor = (areaId) => {
    const d0 = startOfDay(Date.now()), d1 = addDays(d0, 1);
    let t = blocks.reduce((n, b) => (b.areaId === areaId ? n + overlap(b.start, b.end, d0, d1) : n), 0);
    const a = activeRef.current;
    if (a && a.areaId === areaId) for (const [s0, e0] of a.segs) t += overlap(s0, e0 == null ? Date.now() : e0, d0, d1);
    return t;
  };
  const finishOnboarding = ({ name, areas: made }) => {
    setAreas(made);
    setProfile({ name, done: true });
  };

  return (
    <div id="frame">
      {banner && (
        <div className="fixed top-0 inset-x-0 z-50 fade-in text-center bg-paper" style={{ borderBottom: '1px solid var(--line)', padding: 'max(env(safe-area-inset-top), 12px) 24px 12px', fontSize: 14 }}>{banner}</div>
      )}

      {feed ? (
        <Feed trigger={feed.trigger} firstId={feed.firstId} active={!!(active && activeArea)} areaName={activeArea ? activeArea.name : ''}
          breakStart={active ? active.breakStart : null} todayMs={() => (activeArea ? todayFor(activeArea.id) : 0)}
          focusMs={() => (active ? focusMsOf(active, Date.now()) : 0)} onBack={resume} onEnd={endSession} onClose={() => setFeed(null)} />
      ) : active && activeArea ? (
        <Session active={active} area={activeArea} gestures={gestures} onBreak={takeBreak} onEnd={endSession} onGesture={countGesture} />
      ) : (
        <Home name={profile.name} onAbout={() => setAbout(true)} onSaved={() => setSavedOpen(true)} alarm={FROM === 'alarm'} hook={hook} areas={areas} blocks={blocks} now={now} onStart={startSession}
          onEditArea={(id) => setSheet({ type: 'area', id })} onAddArea={() => setSheet({ type: 'area', id: null })}
          onLog={() => setSheet({ type: 'log' })}
          onOpenHook={() => { setTrigger('opened'); setFeed({ trigger: 'opened', firstId: hook.id }); }}
          onEngine={() => setSheet({ type: 'engine' })} />
      )}

      {!active && sheet && sheet.type === 'area' && (sheet.id === null || sheetArea) && (
        <AreaSheet key={sheet.id || 'new'} area={sheetArea} areas={areas} onSave={saveArea} onDelete={deleteArea} onMove={moveArea} onClose={() => setSheet(null)} />
      )}
      {!active && sheet && sheet.type === 'log' && (
        <LogSheet areas={areas} now={Date.now()} onClose={() => setSheet(null)}
          onSave={(b) => { setBlocks((list) => [...list, b]); setSheet(null); }} />
      )}
      {!active && sheet && sheet.type === 'engine' && <EnginePanel trigger={trigger} onClose={() => setSheet(null)} />}
      {!active && !feed && summary && <SummarySheet summary={summary} onDone={() => setSummary(null)} />}
      {savedOpen && <Saved onClose={() => setSavedOpen(false)} />}
      {about && <About profile={profile} prefs={prefs} onProfile={setProfile} onPrefs={setPrefs} onClose={() => setAbout(false)} />}
      {!profile.done && <Onboarding onFinish={finishOnboarding} />}
      {splash && <Splash onDone={() => setSplash(false)} />}
    </div>
  );
}

// on a desktop the phone frame is a fixed 390 x 844 and is scaled to fit the window, so it
// looks the same on every screen instead of filling whatever height there is
const fit = () => {
  const h = window.innerHeight - 32, w = window.innerWidth - 32;
  document.documentElement.style.setProperty('--fit', String(Math.max(0.5, Math.min(0.9, h / 844, w / 390))));
};
fit(); window.addEventListener('resize', fit);
createRoot(document.getElementById('root')).render(<App />);
