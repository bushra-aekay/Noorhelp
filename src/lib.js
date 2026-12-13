/* Shared helpers: storage, time, formatting. */
const mem = {};
export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem('noorhelp:' + key);
      if (raw !== null) return JSON.parse(raw);
    } catch (e) { /* ignore */ }
    return key in mem ? mem[key] : fallback;
  },
  set(key, value) {
    mem[key] = value;
    try { localStorage.setItem('noorhelp:' + key, JSON.stringify(value)); } catch (e) { /* ignore */ }
  },
};
export const MIN = 60000;
export const uid = () => Math.random().toString(36).slice(2, 9);
export const pad = (n) => String(n).padStart(2, '0');
export function timeOfDay(now) {
  const h = new Date(now).getHours();
  if (h >= 4 && h < 11) return 'morning';
  if (h >= 11 && h < 16) return 'afternoon';
  if (h >= 16 && h < 21) return 'evening';
  return 'late';
}
export function fmtLong(ms) {
  const m = Math.round(ms / MIN);
  if (m < 1) return 'under a minute';
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60), r = m % 60;
  return r ? h + ' h ' + r + ' min' : h + ' h';
}

/* Ring colours: earthy, ours. Values live in CSS (--c0 .. --c6) and change with the theme. */
export const PALETTE_SIZE = 7;
export const colorOf = (shade) => 'var(--c' + (((shade || 0) % PALETTE_SIZE + PALETTE_SIZE) % PALETTE_SIZE) + ')';

/* Starting areas offered on first run: name, daily minutes, away from screen is fine */
export const PRESET_AREAS = [
  { name: 'Work', target: 480, awayOk: true, on: true },
  { name: 'Study', target: 120, awayOk: false, on: true },
  { name: 'Gym', target: 60, awayOk: true, on: true },
  { name: 'Quran', target: 30, awayOk: false, on: true },
  { name: 'Lunch', target: 45, awayOk: true, on: true },
  { name: 'Sleep', target: 480, awayOk: true, on: true },
  { name: 'Travel', target: 60, awayOk: true, on: false },
  { name: 'Misc', target: 60, awayOk: true, on: true },
];
