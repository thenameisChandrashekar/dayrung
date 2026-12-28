// Dates are plain local "YYYY-MM-DD" strings, so nothing shifts across time zones.

const pad = (n) => String(n).padStart(2, '0');

export const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromISO = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids daylight-saving edges
};
export const today = () => toISO(new Date());

export const isISO = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISO(fromISO(s)) === s;

export function addDays(iso, n) {
  const d = fromISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function addMonths(iso, n) {
  const d = fromISO(iso);
  const day = d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISO(target);
}

export const diffDays = (a, b) => Math.round((fromISO(b) - fromISO(a)) / 864e5);
export const weekday = (iso) => fromISO(iso).getDay(); // 0 = Sunday
export const weekStart = (iso) => addDays(iso, -((weekday(iso) + 6) % 7)); // Monday
export const monthStart = (iso) => iso.slice(0, 8) + '01';
export const weekDays = (iso) => Array.from({ length: 7 }, (_, i) => addDays(weekStart(iso), i));

export function monthGrid(iso) {
  const first = weekStart(monthStart(iso));
  const nextMonth = addMonths(monthStart(iso), 1);
  const days = [];
  for (let d = first; d < nextMonth || days.length % 7; d = addDays(d, 1)) days.push(d);
  return days;
}

/** The date a task is filed under: the day, its Monday, or the first of its month. */
export function periodKey(scope, iso) {
  if (scope === 'week') return weekStart(iso);
  if (scope === 'month') return monthStart(iso);
  return iso;
}

/** Does a repeating series that began on `anchor` land on `iso`? */
export function occursOn(repeat, anchor, iso) {
  if (iso < anchor) return false;
  if (repeat === 'daily') return true;
  if (repeat === 'weekdays') return ![0, 6].includes(weekday(iso));
  if (repeat === 'weekly') return diffDays(anchor, iso) % 7 === 0;
  if (repeat === 'monthly') {
    const months =
      (Number(iso.slice(0, 4)) - Number(anchor.slice(0, 4))) * 12 +
      Number(iso.slice(5, 7)) - Number(anchor.slice(5, 7));
    return addMonths(anchor, months) === iso;
  }
  return false;
}

/** First date in the series strictly after `after`. */
export function nextOccurrence(repeat, anchor, after) {
  let d = after < anchor ? anchor : addDays(after, 1);
  for (let i = 0; i < 70; i++, d = addDays(d, 1)) if (occursOn(repeat, anchor, d)) return d;
  return null;
}

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
export const toTime = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;

export function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return `${h % 12 || 12}${m ? ':' + pad(m) : ''} ${h < 12 ? 'am' : 'pm'}`;
}

export function fmtDuration(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ');
}

const f = (opts) => new Intl.DateTimeFormat('en-GB', opts);
const LONG = f({ weekday: 'long', day: 'numeric', month: 'long' });
const SHORT = f({ day: 'numeric', month: 'short' });
const MONTH = f({ month: 'long', year: 'numeric' });
const DOW = f({ weekday: 'short' });
const FULLDOW = f({ weekday: 'long' });
export const fmtLong = (iso) => LONG.format(fromISO(iso)).replace(',', '');
export const fmtShort = (iso) => SHORT.format(fromISO(iso));
export const fmtMonth = (iso) => MONTH.format(fromISO(iso));
export const fmtDow = (iso) => DOW.format(fromISO(iso));

export function fmtRelative(iso, now = today()) {
  const n = diffDays(now, iso);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return FULLDOW.format(fromISO(iso));
  return fmtShort(iso) + (iso.slice(0, 4) === now.slice(0, 4) ? '' : ' ' + iso.slice(0, 4));
}
