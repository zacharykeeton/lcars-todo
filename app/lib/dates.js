// Dates, recurrence and time formatting. Pure functions: nothing here reads the app's state.
// A day is a local 'YYYY-MM-DD' string (compare as strings); a time is minutes since local midnight.
// Imported as `cal` (logic files already use "dates" as a variable name).
export const WD = ['Su', 'M', 'Tu', 'W', 'Th', 'F', 'Sa']; // indexed by Date.getDay()

export function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
export function parse(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
export function shift(s, n) { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
export function todayIso() { return iso(new Date()); }
export function addInt(s, r) { const d = parse(s), n = r.every || 1; if (r.unit === 'day') d.setDate(d.getDate() + n); else if (r.unit === 'week') d.setDate(d.getDate() + 7 * n); else if (r.unit === 'month') d.setMonth(d.getMonth() + n); else d.setFullYear(d.getFullYear() + n); return iso(d); }
export function wkStart(s) { const x = parse(s); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
export function occurs(r, D) {
  if (!r?.days?.includes(parse(D).getDay())) return false;
  if (!(r.wk > 1) || !r.from) return true;
  if (D < r.from) return false;
  return Math.round((wkStart(D) - wkStart(r.from)) / 6048e5) % r.wk === 0;
}
export function nextOcc(r, from, n) { const out = []; let d = from; for (let i = 0; i < 400 && out.length < n; i++, d = shift(d, 1)) if (occurs(r, d)) out.push(d); return out; }
export function daysTo(s, from) { return Math.round((parse(s) - parse(from)) / 864e5); }
export function short(s) { const r = rel(s); return r ?? parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }); }
export function rel(s) { const n = daysTo(s, todayIso()); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : null; }
export function nextOn(days, D) { for (let k = 1; k <= 7; k++) { const x = shift(D, k); if (days.includes(parse(x).getDay())) return x; } return null; }
export function repLabel(r) {
  if (!r) return '';
  if (r.days) { const d = [...r.days].sort(), wk = r.wk > 1 ? ` /${r.wk}wk` : ''; if (!d.length) return 'No days'; if (d.length === 7) return 'Daily' + wk; if (d.join() === '1,2,3,4,5') return 'Weekdays' + wk; return d.map(x => WD[x]).join(' ') + wk; }
  const n = r.every || 1;
  if (n === 1) return { day: 'Every day', week: 'Weekly', month: 'Monthly', year: 'Yearly' }[r.unit];
  return `Every ${n} ${r.unit}s`;
}
export function fmt(m) { m = Math.round(m); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`; }
export function dur(m) { return m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ' ' + (m % 60) + 'm' : ''}` : `${m}m`; }
export function hm(m) { return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; }
export function weekOf(D) { const off = (parse(D).getDay() + 6) % 7, s = shift(D, -off); return [0, 1, 2, 3, 4, 5, 6].map(k => shift(s, k)); }
