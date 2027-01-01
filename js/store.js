// State, rules and storage. No DOM in here, so it can be tested with plain Node.
import {
  addDays, isISO, monthStart, nextOccurrence, occursOn, periodKey, today, toMinutes, weekday, weekStart,
} from './dates.js';

const KEY = 'ladder.v1';
const OLD_KEY = 'dayrung.v1'; // the app's first name; plans saved then are carried over
const LIGHT = ['yellow', 'pink', 'green']; // new notes start in the white shades
export const COLORS = ['yellow', 'pink', 'green', 'blue', 'orange', 'lilac'];
const SCOPES = ['day', 'week', 'month', 'none'];
const REPEATS = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const str = (v, max = 2000) => (typeof v === 'string' ? v.slice(0, max) : '');
const area = (v) => (['work', 'personal'].includes(v) ? v : ''); // empty means: guess it from the words
const yesNo = (v) => (typeof v === 'boolean' ? v : null); // null means: guess it
const clock = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v || '') ? v : null);
const iconName = (v) => (/^[a-z-]{1,40}$/.test(v || '') ? v : ''); // empty means: guess it from the words
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

/** A steady number from an id, for note colour and tilt. */
export const hash = (id) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

export function makeTask(t = {}) {
  const id = str(t.id, 40) || uid();
  const scope = SCOPES.includes(t.scope) ? t.scope : 'day';
  const date = scope === 'none' ? null : periodKey(scope, isISO(t.date) ? t.date : today());
  const isDay = scope === 'day';
  const repeat = isDay && REPEATS.includes(t.repeat) ? t.repeat : 'none';
  return {
    id,
    color: COLORS.includes(t.color) ? t.color : LIGHT[hash(id) % LIGHT.length],
    icon: iconName(t.icon),
    area: area(t.area),
    must: yesNo(t.must),
    planned: t.planned === true, // made by a goal's day-by-day plan
    title: str(t.title, 300).trim() || 'Untitled',
    notes: str(t.notes),
    scope,
    date,
    time: isDay && /^([01]\d|2[0-3]):[0-5]\d$/.test(t.time || '') ? t.time : null,
    dur: Math.min(Math.max(Number(t.dur) || 30, 5), 720),
    important: !!t.important,
    goalId: str(t.goalId, 40) || null,
    repeat,
    anchor: repeat === 'none' ? null : isISO(t.anchor) ? t.anchor : date,
    nextId: str(t.nextId, 40) || null,
    done: !!t.done,
    doneOn: isISO(t.doneOn) ? t.doneOn : null,
  };
}

export function makeHabit(h = {}) {
  const days = (Array.isArray(h.days) ? h.days : [0, 1, 2, 3, 4, 5, 6]).filter((d) => d >= 0 && d <= 6);
  const log = {};
  for (const d of Object.keys(h.log || {})) if (isISO(d) && h.log[d]) log[d] = 1;
  return {
    id: str(h.id, 40) || uid(),
    name: str(h.name, 120).trim() || 'Untitled habit',
    icon: iconName(h.icon),
    area: area(h.area),
    must: yesNo(h.must),
    time: clock(h.time),
    days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
    goalId: str(h.goalId, 40) || null,
    created: isISO(h.created) ? h.created : today(),
    log,
  };
}

export const makeGoal = (g = {}) => ({
  id: str(g.id, 40) || uid(),
  title: str(g.title, 200).trim() || 'Untitled goal',
  icon: iconName(g.icon),
  area: area(g.area),
  why: str(g.why, 600),
  due: isISO(g.due) ? g.due : null,
  done: !!g.done,
});

export function normalise(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    version: 1,
    tasks: list(r.tasks).map(makeTask),
    habits: list(r.habits).map(makeHabit),
    goals: list(r.goals).map(makeGoal),
    theme: ['light', 'dark', 'device'].includes(r.theme) ? r.theme : 'light', // white unless someone chooses otherwise
    cheer: r.cheer === 'small' ? 'small' : 'full',
    sound: r.sound === true,
  };
}

export let state = normalise({});
/** Choices that belong to this device, not to the notes. */
export const prefs = () => ({ theme: state.theme, cheer: state.cheer, sound: state.sound });
export const replaceState = (raw) => { state = normalise(raw); };

export function load() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? localStorage.getItem(OLD_KEY));
  } catch { /* unreadable: start clean */ }
  // With no notes on this device, forget what was last backed up, so everything is
  // fetched again. Otherwise the missing notes would look like deletions.
  if (!raw) {
    try {
      const { uid } = JSON.parse(localStorage.getItem('ladder.sync')) || {};
      if (uid) localStorage.setItem('ladder.sync', JSON.stringify({ uid, cursor: 0, shadow: {} }));
    } catch { /* storage is off or unreadable */ }
  }
  replaceState(raw);
}

export let saved = true; // false while the browser refuses to store changes
export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saved = true;
  } catch {
    saved = false;
  }
  return saved;
}

export const isStorageKey = (k) => k === KEY;
export const snapshot = () => JSON.stringify(state);

// ---------- Tasks ----------

export const getTask = (id) => state.tasks.find((t) => t.id === id);

const order = (a, b) =>
  a.done - b.done || (a.time || '99').localeCompare(b.time || '99') || b.important - a.important;

export const tasksFor = (scope, iso) => {
  const key = periodKey(scope, iso);
  return state.tasks.filter((t) => t.scope === scope && t.date === key).sort(order);
};

/** Future repeats of open tasks: shown as a preview, not yet real tasks. */
export const upcomingRepeats = (iso) =>
  state.tasks
    .filter((t) => t.repeat !== 'none' && !t.done && t.date < iso && iso > today() && occursOn(t.repeat, t.anchor, iso))
    .sort(order);

export function toggleTask(id, now = today()) {
  const t = getTask(id);
  if (!t) return;
  t.done = !t.done;
  t.doneOn = t.done ? now : null;
  if (t.repeat === 'none') return;
  if (t.done) {
    const yesterday = addDays(now, -1);
    const date = nextOccurrence(t.repeat, t.anchor, t.date > yesterday ? t.date : yesterday);
    if (!date) return;
    // Same id on every device, so ticking it off twice cannot create two copies
    const id = `${t.id.split('~')[0]}~${date}`;
    if (!getTask(id)) state.tasks.push(makeTask({ ...t, id, date, done: false, doneOn: null, nextId: null }));
    t.nextId = id;
  } else {
    const next = getTask(t.nextId);
    if (next && !next.done) removeTask(next.id);
    t.nextId = null;
  }
}

export const removeTask = (id) => { state.tasks = state.tasks.filter((t) => t.id !== id); };

/** Move one task to a new period. A repeating task keeps its original rhythm. */
export function moveTask(id, scope, iso, time) {
  const t = getTask(id);
  if (!t) return;
  const repeat = scope === 'day' ? t.repeat : 'none';
  Object.assign(t, makeTask({ ...t, scope, date: iso, repeat, time: time === undefined ? t.time : time }));
}

export const overdue = (now = today()) =>
  state.tasks.filter(
    (t) => !t.done && t.scope !== 'none' && t.date < periodKey(t.scope, now),
  );

export function carryForward(now = today()) {
  const late = overdue(now);
  for (const t of late) moveTask(t.id, t.scope, now);
  return late.length;
}

/** Side-by-side lanes for tasks whose times overlap. */
export function layoutLanes(tasks) {
  const items = tasks
    .map((t) => ({ t, start: toMinutes(t.time), end: toMinutes(t.time) + Math.max(t.dur, 30) }))
    .sort((a, b) => a.start - b.start || b.end - a.end);
  let group = [];
  let groupEnd = -1;
  const close = () => {
    const lanes = Math.max(0, ...group.map((i) => i.lane + 1));
    group.forEach((i) => { i.lanes = lanes; });
    group = [];
  };
  for (const item of items) {
    if (item.start >= groupEnd) close();
    const busy = new Set(group.filter((i) => i.end > item.start).map((i) => i.lane));
    item.lane = 0;
    while (busy.has(item.lane)) item.lane++;
    group.push(item);
    groupEnd = Math.max(group.length > 1 ? groupEnd : -1, item.end);
  }
  close();
  return items;
}

// ---------- Habits ----------

export const isDue = (h, iso) => h.days.includes(weekday(iso));
export const habitsFor = (iso) => state.habits.filter((h) => isDue(h, iso) && (h.created <= iso || h.log[iso]));

export function toggleHabit(id, iso) {
  const h = state.habits.find((x) => x.id === id);
  if (!h) return;
  if (h.log[iso]) delete h.log[iso];
  else h.log[iso] = 1;
}

/** Scheduled days in a row, ending today. Today only counts once it is ticked. */
export function streak(h, now = today()) {
  let n = 0;
  let d = h.log[now] || !isDue(h, now) ? now : addDays(now, -1);
  for (let i = 0; i < 3660; i++, d = addDays(d, -1)) {
    if (h.log[d]) n++;
    else if (isDue(h, d)) break;
  }
  return n;
}

export function habitRate(h, days = 28, now = today()) {
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const d = addDays(now, -i);
    const ticked = !!h.log[d];
    if (!ticked && (d < h.created || !isDue(h, d) || d === now)) continue;
    due++;
    if (ticked) done++;
  }
  return { due, done, pct: due ? Math.round((done / due) * 100) : 0 };
}

// ---------- A goal, day by day ----------

/**
 * Spreads a goal's steps over the chosen weekdays. Each step is finished on the last
 * day of its stretch; the days before it are practice. Returns [{ date, step, last }].
 */
export function planDays(steps, { start, end, days }, limit = 120) {
  const dates = [];
  for (let d = start; d <= end && dates.length < limit; d = addDays(d, 1)) if (days.includes(weekday(d))) dates.push(d);
  const n = dates.length;
  const k = steps.length;
  if (!n || !k) return [];
  if (n < k) return steps.map((_, s) => ({ date: dates[Math.floor((s * n) / k)], step: s, last: true }));
  const out = [];
  let from = 0;
  for (let s = 0; s < k; s++) {
    const to = Math.ceil(((s + 1) * n) / k);
    for (let i = from; i < to; i++) out.push({ date: dates[i], step: s, last: i === to - 1 });
    from = to;
  }
  return out;
}

// ---------- Goals and progress ----------

export const goalSteps = (id) => state.tasks.filter((t) => t.goalId === id);

export function removeGoal(id) {
  state.goals = state.goals.filter((g) => g.id !== id);
  for (const x of [...state.tasks, ...state.habits]) if (x.goalId === id) x.goalId = null;
}

export function dayProgress(iso, keep = () => true) {
  const items = [
    ...tasksFor('day', iso).filter(keep).map((t) => t.done),
    ...habitsFor(iso).filter(keep).map((h) => !!h.log[iso]),
  ];
  return { total: items.length, done: items.filter(Boolean).length };
}

/** What was finished on each day: { '2027-01-01': { tasks, habits } }. */
export function finished(now = today()) {
  const days = {};
  const add = (d, kind) => {
    if (!d || d > now) return;
    days[d] ??= { tasks: 0, habits: 0 };
    days[d][kind]++;
  };
  for (const t of state.tasks) if (t.done) add(t.doneOn, 'tasks');
  for (const h of state.habits) for (const d of Object.keys(h.log)) add(d, 'habits');
  return days;
}

/** Days in a row with something finished, and how the weeks compare. */
export function wins(now = today()) {
  const days = finished(now);
  const from = weekStart(now);
  const sum = (a, b) => Object.entries(days).reduce((n, [d, c]) => n + (d >= a && d <= b ? c.tasks + c.habits : 0), 0);
  let row = 0;
  for (let d = days[now] ? now : addDays(now, -1); days[d]; d = addDays(d, -1)) row++;
  let best = 0;
  let run = 0;
  let last = null;
  for (const d of Object.keys(days).sort()) {
    run = last && addDays(last, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    last = d;
  }
  return { row, best, week: sum(from, now), lastWeek: sum(addDays(from, -7), addDays(from, -1)), total: sum('0000', now) };
}

/** The longest a habit was ever kept without missing a scheduled day. */
export function bestStreak(h, now = today()) {
  const dates = Object.keys(h.log).sort();
  if (!dates.length) return 0;
  let best = 0;
  let run = 0;
  for (let d = dates[0]; d <= now; d = addDays(d, 1)) {
    if (h.log[d]) best = Math.max(best, ++run);
    else if (isDue(h, d) && d !== now) run = 0;
  }
  return best;
}

/** The weekday with the highest average over the last eight weeks, once there is enough to go on. */
export function strongestDay(now = today()) {
  const days = finished(now);
  const from = addDays(now, -55);
  const recent = Object.keys(days).filter((d) => d >= from);
  if (recent.length < 10) return null;
  const first = recent.sort()[0];
  const sum = Array(7).fill(0);
  const count = Array(7).fill(0);
  for (let d = first; d <= now; d = addDays(d, 1)) {
    count[weekday(d)]++;
    if (days[d]) sum[weekday(d)] += days[d].tasks + days[d].habits;
  }
  const average = sum.map((n, i) => (count[i] ? n / count[i] : 0));
  const day = average.indexOf(Math.max(...average));
  return { day, average: Math.round(average[day]) };
}

export { weekStart, monthStart };
