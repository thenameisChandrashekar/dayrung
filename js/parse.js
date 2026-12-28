// Turns "Gym tomorrow 7am for 45 min" into a task.
import { addDays, addMonths, isISO, monthStart, periodKey, toTime, weekday, weekStart } from './dates.js';

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAY_RE = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
const MONTH_RE =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const nextWeekday = (from, name, includeToday) => {
  const gap = (DAYS.indexOf(name) - weekday(from) + 7) % 7;
  return addDays(from, gap || (includeToday ? 0 : 7));
};

export function parseTask(input, { now, date = now }) {
  let text = ` ${input.trim()} `;
  const out = { title: '', scope: 'day', date, time: null, dur: 30, important: false, repeat: 'none' };
  let dated = false;

  // Tries a pattern; if the handler accepts the match, removes it from the title.
  const take = (re, fn) => {
    const m = text.match(re);
    if (!m || fn(m) === false) return false;
    text = text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length);
    return true;
  };
  const setDate = (d) => { out.date = d; dated = true; };

  take(/\s!+(?=\s)/, () => { out.important = true; });

  // Repeats
  take(/\s(?:every\s?day|daily)(?=\s)/i, () => { out.repeat = 'daily'; }) ||
    take(/\severy\s+weekday(?=\s)/i, () => {
      out.repeat = 'weekdays';
      if ([0, 6].includes(weekday(out.date))) setDate(nextWeekday(out.date, 'monday', true));
    }) ||
    take(new RegExp(`\\severy\\s+${DAY_RE}(?=\\s)`, 'i'), (m) => {
      out.repeat = 'weekly';
      setDate(nextWeekday(now, m[1].toLowerCase(), true));
    }) ||
    take(/\s(?:every\s+week|weekly)(?=\s)/i, () => { out.repeat = 'weekly'; }) ||
    take(/\s(?:every\s+month|monthly)(?=\s)/i, () => { out.repeat = 'monthly'; });

  // Length
  take(/\s(?:for\s+)?(\d{1,2})\s?h(?:(?:ou)?rs?)?\s?(\d{1,2})\s?m(?:in(?:ute)?s?)?(?=\s)/i, (m) => {
    out.dur = Number(m[1]) * 60 + Number(m[2]);
  }) ||
    take(/\s(?:for\s+)?(\d{1,2}(?:\.\d+)?)\s?(?:h|hrs?|hours?)(?=\s)/i, (m) => {
      out.dur = Math.round(Number(m[1]) * 60);
    }) ||
    take(/\s(?:for\s+(\d{1,3})\s?m|(?:for\s+)?(\d{1,3})\s?min(?:ute)?s?)(?=\s)/i, (m) => {
      out.dur = Number(m[1] || m[2]);
    });
  out.dur = Math.min(Math.max(out.dur || 30, 5), 720);

  // Date
  take(/\s(\d{4}-\d{2}-\d{2})(?=\s)/, (m) => (isISO(m[1]) ? setDate(m[1]) : false)) ||
    take(/\s(?:day after tomorrow)(?=\s)/i, () => setDate(addDays(now, 2))) ||
    take(/\s(?:tomorrow|tmrw)(?=\s)/i, () => setDate(addDays(now, 1))) ||
    take(/\s(?:today|tonight)(?=\s)/i, () => setDate(now)) ||
    take(/\sin\s+(\d{1,3})\s+days?(?=\s)/i, (m) => setDate(addDays(now, Number(m[1])))) ||
    take(/\s(this|next)\s+(week|month)(?=\s)/i, (m) => {
      const step = m[1].toLowerCase() === 'next' ? 1 : 0;
      out.scope = m[2].toLowerCase();
      setDate(out.scope === 'week' ? addDays(weekStart(now), 7 * step) : addMonths(monthStart(now), step));
    }) ||
    take(new RegExp(`\\s(?:on\\s+)?(next\\s+)?${DAY_RE}(?=\\s)`, 'i'), (m) => {
      const name = m[2].toLowerCase();
      setDate(m[1] ? nextWeekday(addDays(weekStart(now), 7), name, true) : nextWeekday(now, name, false));
    }) ||
    take(new RegExp(`\\s(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONTH_RE}(?=\\s)`, 'i'), (m) => named(m[1], m[2])) ||
    take(new RegExp(`\\s(?:on\\s+)?${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?=\\s)`, 'i'), (m) => named(m[2], m[1]));

  function named(day, month) {
    const mm = String(MONTHS.indexOf(month.slice(0, 3).toLowerCase()) + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    const year = Number(now.slice(0, 4));
    // Up to four years ahead, so 29 February always finds one
    for (let y = year; y <= year + 8; y++) {
      const iso = `${y}-${mm}-${dd}`;
      if (isISO(iso) && iso >= now) return setDate(iso);
    }
    return false;
  }

  // Time
  const setTime = (h, m = 0) => {
    if (h > 23 || m > 59) return false;
    out.time = toTime(h * 60 + m);
  };
  take(/\s(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s?(am|pm)(?=\s)/i, (m) => {
    const h = Number(m[1]);
    if (h < 1 || h > 12) return false;
    return setTime((h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0), Number(m[2] || 0));
  }) ||
    take(/\s(?:at\s+)?(\d{1,2}):(\d{2})(?=\s)/, (m) => setTime(Number(m[1]), Number(m[2]))) ||
    take(/\sat\s+noon(?=\s)/i, () => setTime(12)) ||
    take(/\sat\s+(\d{1,2})(?=\s)/i, (m) => {
      const h = Number(m[1]);
      return setTime(h >= 1 && h <= 6 ? h + 12 : h); // "at 5" means the afternoon
    });

  // A clock time or a repeat only makes sense on a specific day
  if (out.scope !== 'day') {
    out.time = null;
    out.repeat = 'none';
  }
  out.date = periodKey(out.scope, out.date);
  out.title = text.replace(/\s+/g, ' ').trim() || input.trim();
  out.dated = dated;
  return out;
}
