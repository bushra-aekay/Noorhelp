import React, { useState } from 'react';
import { store } from './lib.js';

/* Everything the user saved from the feed, newest first. Opens from "Saved" on Home. */
export default function Saved({ onClose }) {
  const [items, setItems] = useState(() => { const s = store.get('savedItems', []); return Array.isArray(s) ? s.filter((x) => x && x.id) : []; });
  const remove = (id) => {
    const n = items.filter((x) => x.id !== id);
    setItems(n); store.set('savedItems', n);
    const ids = store.get('saved', []); store.set('saved', (Array.isArray(ids) ? ids : []).filter((x) => x !== id));
  };
  return (
    <div className="absolute inset-0 z-50 fade-in overflow-y-auto" style={{ background: 'var(--bg)' }}>
      <div className="mx-auto px-6" style={{ maxWidth: 480, paddingTop: 'max(env(safe-area-inset-top), 20px)', paddingBottom: 48 }}>
        <div className="flex items-center justify-between">
          <span className="label">Saved</span>
          <button className="btn-text" onClick={onClose}>Done</button>
        </div>
        {items.length === 0 ? (
          <p className="serif mt-10" style={{ fontSize: 26, lineHeight: 1.3 }}>Nothing saved yet.<br /><span style={{ color: 'var(--mute)' }}>Tap Save on any card in the feed and it waits here.</span></p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, margin: '24px 0 0' }}>
            {items.map((x) => (
              <li key={x.id} className="py-5" style={{ borderTop: '1px solid var(--line)' }}>
                <p className="serif" style={{ fontSize: 22, lineHeight: 1.3 }}>{x.text}</p>
                {x.ref && <p className="label mt-1">{x.ref}</p>}
                <div className="flex gap-6 mt-3">
                  {x.surah && <a className="btn-text" style={{ textDecoration: 'underline', textUnderlineOffset: 4 }} href={'https://quran.com/' + x.surah + '/' + String(x.ayahs).split('-')[0]} target="_blank" rel="noopener noreferrer">Read on Quran.com</a>}
                  {x.key && !x.surah && <a className="btn-text" style={{ textDecoration: 'underline', textUnderlineOffset: 4 }} href={'https://quran.com/' + x.key.replace(':', '/')} target="_blank" rel="noopener noreferrer">Read on Quran.com</a>}
                  <button className="btn-text" onClick={() => remove(x.id)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
