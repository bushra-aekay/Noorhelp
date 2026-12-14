import React, { useState, useEffect } from 'react';
import { PRESET_AREAS, uid, PALETTE_SIZE } from './lib.js';

/* Opening screen: a ring draws itself, then the name settles. */
export function Splash({ onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 1700); return () => clearTimeout(t); }, []);
  const R = 34, C = 2 * Math.PI * R;
  return (
    <div className="absolute inset-0 z-[60] flex flex-col items-center justify-center" style={{ background: 'var(--bg)', animation: 'splashOut .5s ease-out 1.2s both' }}>
      <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}>
        <circle cx="44" cy="44" r={R} fill="none" stroke="var(--line)" strokeWidth="4" />
        <circle cx="44" cy="44" r={R} fill="none" stroke="var(--gold)" strokeWidth="4" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C} style={{ animation: 'ringDraw 1.1s ease-out .15s forwards', ['--len']: C }} />
      </svg>
      <p className="serif mt-8" style={{ fontSize: 30, fontWeight: 400, animation: 'fadeIn .8s ease-out .5s both' }}>NoorHelp</p>
    </div>
  );
}

function Toggle({ on }) {
  return (
    <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 9999, border: '1px solid ' + (on ? 'var(--gold)' : 'var(--mute)'), background: on ? 'var(--gold)' : 'transparent', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none', transition: 'background-color .3s ease-out' }}>
      {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--on-gold)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 5 5L20 7" /></svg>}
    </span>
  );
}

const fmtH = (m) => (m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + (m % 60) + 'm' : '') : m + 'm');

/* First run: name, what to track, a daily amount for each. */
export function Onboarding({ onFinish }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [rows, setRows] = useState(() => PRESET_AREAS.map((a) => ({ ...a })));
  const [custom, setCustom] = useState('');
  const chosen = rows.filter((r) => r.on);
  const flip = (i) => setRows((l) => l.map((r, j) => (j === i ? { ...r, on: !r.on } : r)));
  const set = (i, patch) => setRows((l) => l.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const addCustom = () => {
    const n = custom.trim().slice(0, 14);
    if (!n || rows.some((r) => r.name.toLowerCase() === n.toLowerCase())) return;
    setRows((l) => [...l, { name: n, target: 60, awayOk: false, on: true }]);
    setCustom('');
  };
  const finish = () => {
    const areas = chosen.map((r, i) => ({ id: uid(), name: r.name, target: r.target > 0 ? r.target : null, awayOk: r.awayOk, shade: i % PALETTE_SIZE }));
    onFinish({ name: name.trim(), areas });
  };
  return (
    <div className="absolute inset-0 z-50 fade-in overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="mx-auto px-6 flex flex-col" style={{ maxWidth: 480, minHeight: '100%', paddingTop: 'max(env(safe-area-inset-top), 40px)', paddingBottom: 'max(env(safe-area-inset-bottom), 32px)' }}>
        <p className="label">{step + 1} of 3</p>

        {step === 0 && (
          <div className="flex-1 flex flex-col fade-in" key="a">
            <h1 className="serif font-normal mt-10" style={{ fontSize: 40, lineHeight: 1.15 }}>Salaam.</h1>
            <p className="mt-4" style={{ color: 'var(--mute)' }}>NoorHelp shows you where your day goes, and offers something better than a scroll when you need a break. What should we call you?</p>
            <input className="field serif mt-10" style={{ fontSize: 30 }} value={name} maxLength={20} placeholder="Your name" aria-label="Your name" autoFocus
              onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') setStep(1); }} />
            <div className="flex-1" />
            <div className="mt-10 flex items-center justify-between">
              <button className="btn-text" onClick={() => setStep(1)}>Skip</button>
              <button className="btn-primary" onClick={() => setStep(1)}>Next</button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="flex-1 flex flex-col fade-in" key="b">
            <h1 className="serif font-normal mt-10" style={{ fontSize: 34, lineHeight: 1.2 }}>What do you want to track?</h1>
            <p className="mt-3" style={{ color: 'var(--mute)' }}>Each one becomes a ring. You can change them any time.</p>
            <ul className="mt-8" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {rows.map((r, i) => (
                <li key={r.name} style={{ borderTop: '1px solid var(--line)' }}>
                  <button className="w-full flex items-center justify-between py-3" onClick={() => flip(i)} aria-pressed={r.on}>
                    <span style={{ fontSize: 18 }}>{r.name}</span><Toggle on={r.on} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex items-end gap-4 mt-4" style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
              <input className="field" value={custom} maxLength={14} placeholder="Something else" aria-label="Something else"
                onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addCustom(); }} />
              <button className="btn-text" onClick={addCustom}>Add</button>
            </div>
            <div className="flex-1" />
            <div className="mt-10 flex items-center justify-between">
              <button className="btn-text" onClick={() => setStep(0)}>Back</button>
              <button className="btn-primary disabled:opacity-40" disabled={chosen.length === 0} onClick={() => setStep(2)}>Next</button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="flex-1 flex flex-col fade-in" key="c">
            <h1 className="serif font-normal mt-10" style={{ fontSize: 34, lineHeight: 1.2 }}>How much, on a usual day?</h1>
            <p className="mt-3" style={{ color: 'var(--mute)' }}>This is what fills each ring. Leave it empty for no goal.</p>
            <ul className="mt-8" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
              {rows.map((r, i) => r.on && (
                <li key={r.name} className="py-3" style={{ borderTop: '1px solid var(--line)' }}>
                  <div className="flex items-center justify-between gap-4">
                    <span style={{ fontSize: 18 }}>{r.name}</span>
                    <span className="flex items-baseline gap-2">
                      <input className="field serif text-right" style={{ width: 64, fontSize: 22, padding: '2px 0' }} inputMode="numeric" value={r.target || ''} placeholder="none" aria-label={r.name + ' minutes per day'}
                        onChange={(e) => set(i, { target: parseInt(e.target.value.replace(/[^0-9]/g, '').slice(0, 4), 10) || 0 })} />
                      <span className="label" style={{ width: 40 }}>min</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between mt-1">
                    <span className="label">{r.target ? fmtH(r.target) + ' a day' : 'No goal'}</span>
                    <button className="label flex items-center gap-2" onClick={() => set(i, { awayOk: !r.awayOk })} aria-pressed={r.awayOk}>
                      Away from screen is fine <Toggle on={r.awayOk} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex-1" />
            <div className="mt-10 flex items-center justify-between">
              <button className="btn-text" onClick={() => setStep(1)}>Back</button>
              <button className="btn-primary" onClick={finish}>Start</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
