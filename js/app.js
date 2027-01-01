import * as D from './dates.js';
import * as S from './store.js';
import { parseTask } from './parse.js';
import * as Cloud from './cloud.js';
import { inAppBrowser } from './google.js';
import { ICONS } from './icons.js';
import { guessArea, iconFor, isMust, LIBRARY, picture } from './library.js';
import { buzz, chime, confetti } from './cheer.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

const HOUR = 56; // height of one hour on the ladder, in px
const VIEWS = { day: 'Day', week: 'Week', month: 'Month', habits: 'Habits', goals: 'Goals', streaks: 'Streaks' };
const NAV_ICONS = { day: 'sun', week: 'calendar-dots', month: 'calendar-blank', habits: 'repeat', goals: 'target', streaks: 'fire' };
const REPEAT = { none: 'Does not repeat', daily: 'Every day', weekdays: 'Every weekday', weekly: 'Every week', monthly: 'Every month' };
// Notes are stored under their first colour names; these are the shades people see
const COLOR_NAMES = { yellow: 'White', pink: 'Mist', green: 'Mint', orange: 'Grey', blue: 'Black', lilac: 'Forest' };
const DOW = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];

let drag = null; // the note being dragged
let submitted = null; // the goal-step form just sent, so its text is not kept
const ui = { view: 'day', date: D.today(), section: 'all', month: D.monthStart(D.today()) };

// ---------- Sections: everything, work, personal, don't miss ----------

const SECTIONS = { all: ['Everything', 'squares-four'], work: ['Work', 'briefcase'], personal: ['Personal', 'user'], must: ['Don’t miss', 'bell-ringing'] };
const areaOf = (x) => {
  if (x.area) return x.area;
  const goal = x.goalId && S.state.goals.find((g) => g.id === x.goalId);
  return goal ? areaOf(goal) : guessArea(x);
};
const inSection = (x, section = ui.section) =>
  section === 'all' || (section === 'must' ? isMust(x) : areaOf(x) === section);
/** What a new item should carry when it is added from this section. */
const placeHere = () => (ui.section === 'must' ? { must: true } : ui.section === 'all' ? {} : { area: ui.section });
let lastToday = D.today();

// ---------- Routing: #day/2026-12-28 ----------

function readHash() {
  const [view, date] = location.hash.slice(1).split('/');
  if (view === 'main') return;
  const changed = view !== ui.view;
  ui.view = VIEWS[view] ? view : 'day';
  ui.date = D.isISO(date) ? date : D.today();
  render();
  if (changed) window.scrollTo(0, 0);
}
const link = (view, date) => `#${view}${date && date !== D.today() ? '/' + date : ''}`;

// ---------- Saving ----------

function commit() {
  if (!S.save()) toast('This browser is not letting Ladder save. Download a backup from Settings.');
  render();
  Cloud.soon();
}

let toastTimer;
function toast(message, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(message)}</span>${undo ? '<button type="button">Undo</button>' : ''}`;
  if (undo) $('button', el).onclick = () => { S.replaceState(JSON.parse(undo)); el.className = ''; commit(); };
  el.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, undo ? 7000 : 4500);
}

// ---------- Shared pieces ----------

const goalOf = (t) => S.state.goals.find((g) => g.id === t.goalId);

function taskRow(t, { showDate = false, ghost = false } = {}) {
  const goal = goalOf(t);
  const meta = [
    showDate && t.scope !== 'none' && periodLabel(t),
    t.time && D.fmtTime(t.time),
    t.repeat !== 'none' && REPEAT[t.repeat],
    goal && ui.view !== 'goals' && goal.title,
    ui.section === 'all' && ['week', 'month'].includes(ui.view) && SECTIONS[areaOf(t)][0],
  ].filter(Boolean);
  const body = `${t.important ? '<span class="sr">Important: </span>' : ''}${picture(iconFor(t))}<span class="title">${esc(t.title)}</span>
    ${meta.length ? `<span class="meta">${meta.map((m) => `<span>${esc(m)}</span>`).join('')}</span>` : ''}`;
  if (ghost) return `<li class="note ghost"><button class="open" data-act="edit" data-id="${esc(t.id)}">${body}</button></li>`;
  const tilt = ((S.hash(t.id) % 5) - 2) * 0.5; // a slight, steady lean per note
  return `<li class="note ${t.color} ${t.done ? 'done' : ''} ${t.important ? 'pinned' : ''}" style="--tilt:${tilt}deg" draggable="true" data-drag="${esc(t.id)}">
    <button class="open" data-act="edit" data-id="${esc(t.id)}">${body}</button>
    <button class="check" role="checkbox" aria-checked="${t.done}" aria-label="${esc(t.title)}" data-act="toggle" data-id="${esc(t.id)}"></button>
  </li>`;
}

/** An empty note at the end of a board, for adding one. */
const blankNote = (scope, date, area = '') =>
  `<li class="note blank"><button class="open" data-act="add-on" data-scope="${scope}" data-date="${date}" data-area="${area}">${picture('plus')}Add a note</button></li>`;

function periodLabel(t) {
  if (t.scope === 'week') return `Week of ${D.fmtShort(t.date)}`;
  if (t.scope === 'month') return D.fmtMonth(t.date);
  return D.fmtRelative(t.date);
}

const board = (tasks, scope, date, ghosts = [], area = '') =>
  `<ul class="notes">${tasks.map((t) => taskRow(t)).join('')}${ghosts.map((t) => taskRow(t, { ghost: true })).join('')}${blankNote(scope, date, area)}</ul>`;

function header(title, sub, prev, next, isNow) {
  return `<header class="head">
    <div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    <div class="pager">
      <a href="${link(ui.view, prev)}" aria-label="Previous ${ui.view}">‹</a>
      <a href="#${ui.view}" class="now" ${isNow ? 'aria-current="date"' : ''}>${ui.view === 'day' ? 'Today' : `This ${ui.view}`}</a>
      <a href="${link(ui.view, next)}" aria-label="Next ${ui.view}">›</a>
    </div>
  </header>`;
}

function lateBanner() {
  const n = S.overdue().length;
  return n
    ? `<div class="late"><p>${plural(n, 'task')} left unfinished from earlier.</p>
        <button data-act="carry">Move ${n === 1 ? 'it' : 'them'} to now</button>
        <button class="quiet" data-act="review-late">Look through ${n === 1 ? 'it' : 'them'}</button></div>`
    : '';
}

const addHabitTile = (area = '') => `<li class="add-tile"><button data-act="new-habit" data-area="${area}">${picture('plus')}<span>Add a habit</span></button></li>`;

const habitTiles = (habits, iso, area) => `<ul class="ticks">${habits.map((h) => {
  const n = S.streak(h);
  return `<li><button role="checkbox" aria-checked="${!!h.log[iso]}" ${iso > D.today() ? 'disabled' : ''} data-act="habit" data-id="${esc(h.id)}" data-date="${iso}">
      ${picture(iconFor(h))}<span>${esc(h.name)}</span><small>${[h.time && D.fmtTime(h.time), n > 1 && `${n} in a row`].filter(Boolean).join(', ')}</small><i aria-hidden="true"></i></button></li>`;
}).join('')}${addHabitTile(area)}</ul>`;

// ---------- Don't miss ----------

const CAL_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
/** A ready-filled repeating event, so the phone's own calendar can ring when Ladder is closed. */
function calendarLink(h) {
  const day = [0, 1, 2, 3, 4, 5, 6].map((n) => D.addDays(D.today(), n)).find((d) => h.days.includes(D.weekday(d)));
  const stamp = (t) => `${day.replaceAll('-', '')}T${t.replace(':', '')}00`;
  const end = D.toTime(Math.min(D.toMinutes(h.time) + 10, 1439));
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE', text: h.name, dates: `${stamp(h.time)}/${stamp(end)}`, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    recur: h.days.length === 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${h.days.map((d) => CAL_DAYS[d]).join(',')}`,
  })}`;
}

function mustSection(habits, tasks, iso) {
  const now = D.today();
  const isToday = iso === now;
  const clock = new Date().toTimeString().slice(0, 5);
  const rows = [
    ...habits.map((h) => ({ x: h, name: h.name, done: !!h.log[iso], habit: true })),
    ...tasks.map((t) => ({ x: t, name: t.title, done: t.done })),
  ].sort((a, b) => a.done - b.done || (a.x.time || '99').localeCompare(b.x.time || '99'));
  if (!rows.length && ui.section !== 'must') return '';
  const left = rows.filter((x) => !x.done).length;
  const before = D.addDays(iso, -1);
  return `<section class="must ${left ? '' : 'clear'}"><div class="must-head">${picture('bell-ringing')}<h2>Don’t miss</h2>
      <p>${!rows.length ? 'Add medicines, bills and anything else you must not forget.' : left ? `${left} still to do${isToday ? ' today' : ''}` : 'All taken care of'}</p></div>
    <ul>${rows.map(({ x, name, done, habit }) => {
      const late = isToday && !done && x.time && x.time < clock;
      const missed = habit && isToday && S.isDue(x, before) && x.created <= before && !x.log[before];
      return `<li class="${done ? 'done' : ''} ${late ? 'late-now' : ''}"><button class="row-check" role="checkbox" aria-checked="${done}" ${habit && iso > now ? 'disabled' : ''} data-act="${habit ? 'habit' : 'toggle'}" data-id="${esc(x.id)}" data-date="${iso}"><i aria-hidden="true"></i>${picture(iconFor(x))}
          <span><b>${esc(name)}</b><small>${late ? `Was due at ${D.fmtTime(x.time)}` : x.time ? D.fmtTime(x.time) : 'Any time'}</small></span></button>
        <span class="extras">${missed ? `<span>Not ticked yesterday</span><button data-act="habit" data-id="${esc(x.id)}" data-date="${before}">I did it</button>` : ''}
          ${habit && x.time ? `<a href="${esc(calendarLink(x))}" target="_blank" rel="noopener">Phone reminder</a>` : ''}
          <button data-act="${habit ? 'edit-habit' : 'edit'}" data-id="${esc(x.id)}">${x.time ? 'Edit' : 'Set a time'}</button></span></li>`;
    }).join('')}</ul>
    <button class="must-add" data-act="browse-must" data-date="${iso}">${picture('plus')}Add something I must not miss</button></section>`;
}

// ---------- Progress: the day as a climb ----------

const FLAG = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M4 23V2"/><path class="cloth" d="M4 3h13l-4 4.5 4 4.5H4z"/></svg>';

function progress(iso) {
  const { done, total } = S.dayProgress(iso, (x) => inSection(x));
  if (!total || iso > D.today()) return '';
  const { week, row } = S.wins();
  const left = total - done;
  const text = !left ? 'You reached the top' : done ? `${done} of ${total} done, ${left} to go` : `${plural(total, 'rung')} to climb`;
  const facts = [row > 1 && `${row} days in a row`, week && `${week} finished this week`].filter(Boolean);
  return `<section class="progress ${left ? '' : 'top-reached'}" aria-label="Progress">
    <div class="track" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i class="${i < done ? 'lit' : ''}"></i>`).join('')}${FLAG}</div>
    <p><b>${text}</b>${facts.length ? `<span>${facts.join(', ')}</span>` : ''}</p></section>`;
}

// ---------- Day ----------

/** Titles used before, most often first, then a few from the library. */
function usedBefore(area) {
  const seen = new Map();
  for (const t of S.state.tasks) {
    if (t.planned || (area && areaOf(t) !== area)) continue;
    const key = t.title.toLowerCase();
    const x = seen.get(key) || { text: t.title, icon: t.icon, dur: t.dur, n: 0 };
    x.n++;
    seen.set(key, x);
  }
  return [...seen.values()].reverse().sort((a, b) => b.n - a.n);
}

const PICKS = { work: ['work', 'meetings', 'coding'], personal: ['home', 'people', 'fitness', 'money', 'learning'] };
function quickPicks(tasks, iso, area) {
  const here = new Set(tasks.map((t) => t.title.toLowerCase()));
  const mine = usedBefore(area).filter((x) => x.n > 1).slice(0, 3);
  const ready = [0, 1].flatMap((n) => PICKS[area].map((id) => LIBRARY.find((c) => c.id === id).task[n]));
  const picks = [...mine, ...ready].filter((x) => !here.has(x.text.toLowerCase())).slice(0, 4);
  return `<ul class="picks">${picks.map((x) => `<li><button data-act="quick-pick" data-text="${esc(x.text)}" data-dur="${x.dur}" data-date="${iso}" data-area="${area}">${picture(iconFor({ title: x.text, icon: x.icon }))}${esc(x.text)}</button></li>`).join('')}
    <li><button class="more-picks" data-act="add-on" data-scope="day" data-date="${iso}" data-area="${area}">See all</button></li></ul>`;
}

function daySection(area, { loose, ghosts, habits, all, iso }) {
  const here = (x) => areaOf(x) === area;
  const notes = loose.filter(here);
  const tiles = habits.filter(here);
  const p = S.dayProgress(iso, (x) => here(x) && !isMust(x));
  return `<section class="area drop" data-drop="day" data-date="${iso}" data-untimed="1" data-area="${area}">
    <div class="area-head">${picture(SECTIONS[area][1])}<h2>${SECTIONS[area][0]}</h2><p>${p.total ? `${p.done} of ${p.total} done` : 'Nothing here yet'}</p></div>
    ${board(notes, 'day', iso, ghosts.filter((t) => !t.time && here(t)), area)}
    ${iso >= D.today() ? quickPicks(all, iso, area) : ''}
    ${tiles.length || area === 'personal' ? `<h3>Habits</h3>${habitTiles(tiles, iso, area)}` : `<button class="text add-first" data-act="new-habit" data-area="${area}">Add a ${area} habit</button>`}
  </section>`;
}

function dayView() {
  const iso = ui.date;
  const all = S.tasksFor('day', iso).filter((t) => inSection(t));
  const habits = S.habitsFor(iso).filter((h) => inSection(h));
  const timed = all.filter((t) => t.time);
  const ghosts = S.upcomingRepeats(iso).filter((t) => inSection(t));
  const week = S.tasksFor('week', iso).filter((t) => !t.done && inSection(t));
  const isToday = iso === D.today();
  const planned = timed.reduce((sum, t) => sum + t.dur, 0);
  const rel = D.fmtRelative(iso);
  const sub = [
    ['Today', 'Tomorrow', 'Yesterday'].includes(rel) && !isToday ? rel : '',
    all.length ? `${all.filter((t) => t.done).length} of ${plural(all.length, 'task')} done` : 'No tasks planned yet',
    planned ? `${D.fmtDuration(planned)} scheduled` : '',
  ].filter(Boolean).join(', ');
  const rest = { loose: all.filter((t) => !t.time && !isMust(t)), ghosts, habits: habits.filter((h) => !isMust(h)), all, iso };
  const areas = { all: ['work', 'personal'], work: ['work'], personal: ['personal'], must: [] }[ui.section];

  return `${header(D.fmtLong(iso), sub, D.addDays(iso, -1), D.addDays(iso, 1), isToday)}
    ${progress(iso)}
    ${isToday ? lateBanner() : ''}
    <div class="day">
      <div class="day-side">
        ${mustSection(habits.filter(isMust), all.filter(isMust), iso)}
        ${areas.map((a) => daySection(a, rest)).join('')}
        ${week.length ? `<section><h2>Still open this week</h2>
          <ul class="notes">${week.map((t) => taskRow(t)).join('')}</ul></section>` : ''}
      </div>
      <section class="ladder-wrap" aria-label="Schedule"><h2>By the hour</h2>${ladder(iso, timed, ghosts.filter((t) => t.time), isToday)}</section>
    </div>`;
}

function ladder(iso, timed, ghosts, isToday) {
  const items = S.layoutLanes(timed);
  const starts = [...items.map((i) => i.start), ...ghosts.map((t) => D.toMinutes(t.time))];
  const from = Math.min(6, ...starts.map((m) => Math.floor(m / 60)));
  const to = 24;
  const top = (min) => ((min - from * 60) / 60) * HOUR;
  const rungs = Array.from({ length: to - from }, (_, i) => {
    const time = D.toTime((from + i) * 60);
    return `<button class="rung" style="top:${i * HOUR}px" data-act="add-at" data-time="${time}" aria-label="Add a task at ${D.fmtTime(time)}"><span>${D.fmtTime(time)}</span></button>`;
  }).join('');
  const planks = items.map(({ t, start, lane, lanes }) => {
    const height = Math.max(28, Math.min((t.dur / 60) * HOUR, (to - from) * HOUR - top(start)) - 3);
    return `<div class="plank ${t.color} ${t.done ? 'done' : ''} ${t.important ? 'important' : ''} ${height < 40 ? 'short' : ''} ${lanes > 1 ? 'shared' : ''}" draggable="true" data-drag="${esc(t.id)}"
      style="top:${top(start) + 1}px;height:${height}px;left:${(lane / lanes) * 100}%;width:calc(${100 / lanes}% - 4px)">
      <button class="check" role="checkbox" aria-checked="${t.done}" aria-label="${esc(t.title)}" data-act="toggle" data-id="${esc(t.id)}"></button>
      <button class="open" data-act="edit" data-id="${esc(t.id)}"><span class="title">${picture(iconFor(t))}${esc(t.title)}</span>
        <span class="meta">${D.fmtTime(t.time)}, ${D.fmtDuration(t.dur)}</span></button></div>`;
  }).join('');
  const previews = ghosts.map((t) => `<div class="plank ghost" style="top:${top(D.toMinutes(t.time)) + 1}px;height:${Math.max(28, (t.dur / 60) * HOUR - 3)}px;left:0;width:calc(100% - 4px)">
      <button class="open" data-act="edit" data-id="${esc(t.id)}"><span class="title">${esc(t.title)}</span></button></div>`).join('');
  return `<div class="ladder" data-drop="ladder" data-date="${iso}" data-from="${from}" style="height:${(to - from) * HOUR}px">
    ${rungs}<div class="planks">${previews}${planks}</div>
    ${isToday ? `<div class="now-line" data-from="${from}" aria-hidden="true"></div>` : ''}</div>`;
}

function placeNowLine() {
  const el = $('.now-line');
  if (!el) return;
  const d = new Date();
  const y = ((d.getHours() * 60 + d.getMinutes() - el.dataset.from * 60) / 60) * HOUR;
  el.hidden = y < 0;
  el.style.top = `${y}px`;
}

// ---------- Week ----------

function weekView() {
  const days = D.weekDays(ui.date);
  const now = D.today();
  const list = S.tasksFor('week', ui.date).filter((t) => inSection(t));
  const title = `${D.fmtShort(days[0])} to ${D.fmtShort(days[6])}`;
  const tasks = days.flatMap((d) => S.tasksFor('day', d)).filter((t) => inSection(t));
  const sub = tasks.length ? `${tasks.filter((t) => t.done).length} of ${plural(tasks.length, 'task')} done` : '';
  return `${header(title, sub, D.addDays(days[0], -7), D.addDays(days[0], 7), days.includes(now))}
    ${days.includes(now) ? lateBanner() : ''}
    <section class="drop focus" data-drop="week" data-date="${days[0]}">
      <h2>To do some time this week</h2>
      <p class="empty">Stick the week’s must-dos here first, then drag each one onto a day, or open it to pick a date.</p>
      ${board(list, 'week', days[0])}
    </section>
    <div class="week">${days.map((d) => {
      const items = S.tasksFor('day', d).filter((t) => inSection(t));
      const ghosts = S.upcomingRepeats(d).filter((t) => inSection(t));
      return `<section class="drop ${d === now ? 'is-today' : ''} ${d < now ? 'past' : ''}" data-drop="day" data-date="${d}">
        <h2><a href="${link('day', d)}">${D.fmtDow(d)} <b>${Number(d.slice(8))}</b></a></h2>
        <ul class="notes">${items.map((t) => taskRow(t)).join('')}${ghosts.map((t) => taskRow(t, { ghost: true })).join('')}</ul>
        <button class="add" data-act="add-on" data-scope="day" data-date="${d}" aria-label="Add a task on ${D.fmtLong(d)}">Add</button>
      </section>`;
    }).join('')}</div>`;
}

// ---------- Month ----------

function monthView() {
  const days = D.monthGrid(ui.date);
  const month = ui.date.slice(0, 7);
  const now = D.today();
  const list = S.tasksFor('month', ui.date).filter((t) => inSection(t));
  return `${header(D.fmtMonth(ui.date), '', D.addMonths(D.monthStart(ui.date), -1), D.addMonths(D.monthStart(ui.date), 1), now.startsWith(month))}
    <section class="drop focus" data-drop="month" data-date="${D.monthStart(ui.date)}">
      <h2>To do some time this month</h2>
      <p class="empty">What is this month for? Once you know the date, drag a note there or open it to pick one.</p>
      ${board(list, 'month', D.monthStart(ui.date))}
    </section>
    <div class="month">
      ${DOW.map(([, n]) => `<div class="dow">${n}</div>`).join('')}
      ${days.map((d) => {
        const items = [...S.tasksFor('day', d), ...S.upcomingRepeats(d).map((t) => ({ ...t, ghost: true }))].filter((t) => inSection(t));
        return `<div class="cell drop ${d.startsWith(month) ? '' : 'out'} ${d === now ? 'is-today' : ''}" data-drop="day" data-date="${d}">
          <a href="${link('day', d)}" aria-label="${D.fmtLong(d)}, ${plural(items.length, 'task')}"><b>${Number(d.slice(8))}</b></a>
          ${items.slice(0, 3).map((t) => `<button class="chip ${t.color} ${t.done ? 'done' : ''} ${t.ghost ? 'ghost' : ''} ${t.important ? 'important' : ''}" ${t.ghost ? '' : `draggable="true" data-drag="${esc(t.id)}"`} data-act="edit" data-id="${esc(t.id)}">${esc(t.title)}</button>`).join('')}
          ${items.length > 3 ? `<a class="more" href="${link('day', d)}">${items.length - 3} more</a>` : ''}
          ${items.length ? `<span class="count" aria-hidden="true">${items.length}</span>` : ''}
        </div>`;
      }).join('')}
    </div>`;
}

// ---------- Habits ----------

/** The first choice from several categories, for an empty page. */
const starters = (kind) => `<ul class="starters">${LIBRARY.filter((c) => !c.must && (ui.section === 'all' || ui.section === 'must' || c.area === ui.section)).slice(0, 8).map((c) => `<li><button data-act="browse" data-kind="${kind}" data-cat="${c.id}">${picture(c.icon)}<span>${esc(c.name)}</span></button></li>`).join('')}</ul>`;

/** One month as a real calendar, with the date in every square. `cell` returns { cls, attrs, tag }. */
function monthCalendar(month, cell) {
  const blanks = (D.weekday(month) + 6) % 7;
  const days = D.diffDays(month, D.addMonths(month, 1));
  return `<div class="cal"><h4>${D.fmtMonth(month)}</h4><div class="cal-grid">
    ${DOW.map(([, n]) => `<span class="cal-dow">${n.slice(0, 2)}</span>`).join('')}${'<span></span>'.repeat(blanks)}
    ${Array.from({ length: days }, (_, i) => {
      const d = D.addDays(month, i);
      const { cls = '', attrs = '', tag = 'span' } = cell(d);
      return `<${tag} class="cal-day ${cls} ${d === D.today() ? 'cal-today' : ''}" ${attrs}>${i + 1}</${tag}>`;
    }).join('')}</div></div>`;
}

function habitsView() {
  const now = D.today();
  const habits = S.state.habits.filter((h) => inSection(h));
  const months = [D.addMonths(ui.month, -1), ui.month];
  return `<header class="head"><div><h1>Habits</h1></div><button class="primary" data-act="new-habit" data-area="">Add a habit</button></header>
    ${S.state.habits.length ? '' : `<p class="empty big">A habit is something you want to keep doing, on the days you choose. Tick it off each day and Ladder counts how many you’ve kept in a row. Pick one that takes five minutes to start.</p>${starters('habit')}`}
    ${S.state.habits.length && !habits.length ? '<p class="empty big">No habits in this section yet.</p>' : ''}
    ${habits.length ? `<div class="month-nav"><button data-act="month" data-step="-1" aria-label="Earlier month">‹</button><b>${D.fmtMonth(ui.month)}</b><button data-act="month" data-step="1" aria-label="Later month" ${ui.month >= D.monthStart(now) ? 'disabled' : ''}>›</button><span>Tap a date to tick it</span></div>` : ''}
    <div class="habits">${habits.map((h) => {
      const rate = S.habitRate(h);
      const n = S.streak(h);
      const goal = goalOf(h);
      return `<article class="habit">
        <span class="tile">${picture(iconFor(h))}</span><div class="habit-name"><h2><button data-act="edit-habit" data-id="${esc(h.id)}">${esc(h.name)}</button></h2>
          <p>${n ? `${plural(n, 'day')} in a row` : 'No streak yet'}${rate.due ? `. Kept ${rate.pct}% of the last 4 weeks` : ''}${goal ? `. For ${esc(goal.title)}` : ''}</p>
          <p class="tags"><span>${SECTIONS[areaOf(h)][0]}</span>${isMust(h) ? '<span class="tag-must">Don’t miss</span>' : ''}${h.time ? `<span>${D.fmtTime(h.time)}</span>` : ''}</p></div>
        <div class="cals">${months.map((m) => monthCalendar(m, (d) => ({
          tag: 'button',
          cls: h.log[d] ? 'on' : d > now ? 'ahead' : S.isDue(h, d) && d >= h.created && d < now ? 'missed' : S.isDue(h, d) ? '' : 'rest',
          attrs: `role="checkbox" aria-checked="${!!h.log[d]}" ${d > now ? 'disabled' : ''} data-act="habit" data-id="${esc(h.id)}" data-date="${d}" aria-label="${esc(h.name)}, ${D.fmtLong(d)}"`,
        }))).join('')}</div>
      </article>`;
    }).join('')}</div>`;
}

// ---------- Goals ----------

function goalsView() {
  const now = D.today();
  const goals = S.state.goals.filter((g) => ui.section === 'must' || inSection(g)).sort((a, b) => a.done - b.done || (a.due || '9').localeCompare(b.due || '9'));
  return `<header class="head"><div><h1>Goals</h1></div><button class="primary" data-act="new-goal">Add a goal</button></header>
    ${S.state.goals.length ? '' : `<p class="empty big">Pick a goal, choose your days, and Ladder turns it into a small thing to do each day.</p>${starters('goal')}`}
    ${S.state.goals.length && !goals.length ? '<p class="empty big">No goals in this section yet.</p>' : ''}
    <div class="goals">${goals.map((g) => {
      const steps = S.goalSteps(g.id).sort((a, b) => a.done - b.done || (a.date || '9').localeCompare(b.date || '9'));
      const plan = steps.filter((t) => t.planned);
      const done = steps.filter((t) => t.done).length;
      const habits = S.state.habits.filter((h) => h.goalId === g.id);
      const count = Math.min(steps.length, 12);
      const lit = steps.length ? Math.floor((done / steps.length) * count) : 0;
      const left = g.due ? D.diffDays(now, g.due) : null;
      const due = g.done ? 'Reached' : left === null ? '' : left < 0 ? `${plural(-left, 'day')} past the date` : left === 0 ? 'Due today' : `${plural(left, 'day')} left`;
      const open = steps.filter((t) => !t.done);
      const soon = plan.length ? open.slice(0, 4) : steps;
      return `<article class="goal ${g.done ? 'reached' : ''}">
        <div class="goal-ladder" role="img" aria-label="${done} of ${plural(steps.length, 'step')} done">
          ${Array.from({ length: count || 5 }, (_, i) => `<i class="${i < lit || g.done ? 'lit' : ''}"></i>`).reverse().join('')}</div>
        <div class="goal-body">
          <div class="goal-head"><span class="tile">${picture(iconFor(g, 'target'))}</span><div>
          <h2><button data-act="edit-goal" data-id="${esc(g.id)}">${esc(g.title)}</button></h2>
          <p class="goal-meta">${[SECTIONS[areaOf(g)][0], steps.length ? `${done} of ${steps.length} done` : 'No steps yet', due].filter(Boolean).join(', ')}</p></div></div>
          ${g.why ? `<p class="why">${esc(g.why)}</p>` : ''}
          ${g.done ? '' : `<button class="${plan.length ? 'plan-again' : 'primary plan-make'}" data-act="plan" data-id="${esc(g.id)}">${plan.length ? 'Change my daily plan' : 'Make my day-by-day plan'}</button>`}
          ${plan.length ? goalCalendar(steps) : ''}
          ${soon.length ? `${plan.length ? '<h3>Next up</h3>' : ''}<ul class="notes">${soon.map((t) => taskRow(t, { showDate: true })).join('')}</ul>` : ''}
          ${steps.length > soon.length ? `<details class="all-steps"><summary>See all ${steps.length}</summary><ul class="notes">${steps.filter((t) => !soon.includes(t)).map((t) => taskRow(t, { showDate: true })).join('')}</ul></details>` : ''}
          ${habits.length ? `<p class="goal-habits">Kept up by ${habits.map((h) => `${esc(h.name)} (${S.habitRate(h).pct}%)`).join(', ')}</p>` : ''}
          <form class="step" data-goal="${esc(g.id)}"><input name="title" maxlength="300" aria-label="Next step for ${esc(g.title)}" placeholder="Add a step, like “Outline chapter one friday”" autocomplete="off"><button>Add step</button></form>
          <button class="text" data-act="goal-done" data-id="${esc(g.id)}">${g.done ? 'Reopen this goal' : 'Mark as reached'}</button>
        </div></article>`;
    }).join('')}</div>`;
}

/** The plan on a calendar: outlined days to do, green days done, a flag on each finished stage. */
function goalCalendar(steps) {
  const byDay = {};
  for (const t of steps) if (t.scope === 'day' && t.date) (byDay[t.date] ??= []).push(t);
  const dates = Object.keys(byDay).sort();
  const months = [];
  for (let m = D.monthStart(dates[0] > D.today() ? dates[0] : D.today()); m <= dates[dates.length - 1] && months.length < 3; m = D.addMonths(m, 1)) months.push(m);
  if (!months.length) months.push(D.monthStart(dates[dates.length - 1]));
  return `<div class="cals">${months.map((m) => monthCalendar(m, (d) => {
    const list = byDay[d];
    if (!list) return {};
    const all = list.every((t) => t.done);
    return { tag: 'a', cls: `${all ? 'on' : d < D.today() ? 'missed' : 'due'} ${list.some((t) => !t.planned) ? 'stage' : ''}`, attrs: `href="#day/${d}" data-tip="${esc(`${D.fmtShort(d)}: ${list.map((t) => t.title).join(', ')}`)}"` };
  })).join('')}</div>
    <p class="key"><span><i class="due"></i>Planned</span><span><i class="on"></i>Done</span><span><i class="due stage"></i>Finish a step</span></p>`;
}

// ---------- Streaks ----------

const MEDALS = [3, 7, 14, 21, 30, 50, 100, 200, 365];

function streaksView() {
  const now = D.today();
  const w = S.wins();
  const days = S.finished();
  const heading = '<header class="head"><div><h1>Streaks</h1></div></header>';
  if (!w.total) {
    return `${heading}<div class="first-streak">${picture('fire')}<div><h2>Your first streak starts today</h2>
      <p>Finish one task or habit and this page starts counting: days in a row, medals, and how each week compares.</p>
      <a class="primary" href="#day">Go to today</a></div></div>`;
  }
  const safe = !!days[now];
  const next = MEDALS.find((m) => m > w.row);
  const say = w.row
    ? `${safe ? 'Today is counted.' : 'Finish one thing today to keep it going.'} ${next ? `${plural(next - w.row, 'more day')} to your ${next}-day medal.` : 'You have every medal.'}`
    : 'Finish one thing today to start a new streak.';
  const change = w.week - w.lastWeek;
  const strong = S.strongestDay();
  const dayName = strong && ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][strong.day];
  return `${heading}
    <section class="flame ${w.row ? '' : 'cold'}">${picture('fire')}
      <div><h2>${w.row ? `${plural(w.row, 'day')} in a row` : 'No streak right now'}</h2><p>${say}</p></div></section>
    <section><h2>Medals</h2><ul class="medals">${MEDALS.map((m) => `<li class="${w.best >= m ? 'won' : ''}">${picture('medal')}<span>${m} days</span><span class="sr">${w.best >= m ? 'earned' : 'not earned yet'}</span></li>`).join('')}</ul></section>
    <dl class="facts">
      <div><dt>Longest streak</dt><dd>${plural(w.best, 'day')}</dd></div>
      <div><dt>Finished this week</dt><dd>${w.week}</dd><p>${change === 0 ? 'Same as last week' : `${Math.abs(change)} ${change > 0 ? 'more' : 'fewer'} than all of last week`}</p></div>
      <div><dt>Finished in total</dt><dd>${w.total}</dd></div>
      ${strong ? `<div><dt>Strongest day</dt><dd>${dayName}</dd><p>About ${strong.average} finished each ${dayName}</p></div>` : ''}
    </dl>
    ${dailyChart(days, now)}
    ${calendarChart(days, now)}
    ${habitTable()}`;
}

function dailyChart(days, now) {
  const dates = Array.from({ length: 28 }, (_, i) => D.addDays(now, i - 27));
  const at = (d) => days[d] || { tasks: 0, habits: 0 };
  const most = Math.max(4, ...dates.map((d) => at(d).tasks + at(d).habits));
  const top = Math.ceil(most / 2) * 2;
  return `<section class="chart"><div class="chart-head"><h2>Finished each day, last 4 weeks</h2>
      <p class="legend"><span><i class="k-tasks"></i>Tasks</span><span><i class="k-habits"></i>Habits</span></p></div>
    <div class="bars"><div class="axis" aria-hidden="true"><span>${top}</span><span>${top / 2}</span><span>0</span></div>
      <ol>${dates.map((d) => {
        const { tasks, habits } = at(d);
        return `<li tabindex="0" data-tip="${esc(`${D.fmtDow(d)} ${D.fmtShort(d)}: ${plural(tasks, 'task')}, ${plural(habits, 'habit')}`)}" aria-label="${esc(`${D.fmtLong(d)}: ${plural(tasks, 'task')}, ${plural(habits, 'habit')}`)}">
          <span class="stack">${habits ? `<b class="k-habits" style="height:${(habits / top) * 100}%"></b>` : ''}${tasks ? `<b class="k-tasks" style="height:${(tasks / top) * 100}%"></b>` : ''}</span>
          ${D.weekday(d) === 1 ? `<small>${D.fmtShort(d)}</small>` : ''}</li>`;
      }).join('')}</ol></div>
    <details><summary>Show as a table</summary><table><thead><tr><th>Day</th><th>Tasks</th><th>Habits</th></tr></thead><tbody>${[...dates].reverse().map((d) => `<tr><td>${D.fmtDow(d)} ${D.fmtShort(d)}</td><td>${at(d).tasks}</td><td>${at(d).habits}</td></tr>`).join('')}</tbody></table></details></section>`;
}

function calendarChart(days, now) {
  const level = (n) => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 9 ? 3 : 4);
  const months = Array.from({ length: 6 }, (_, i) => D.addMonths(D.monthStart(now), i - 5));
  return `<section class="chart"><div class="chart-head"><h2>The last 6 months</h2>
      <p class="legend">Fewer <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More</p></div>
    <div class="cals six">${months.map((m) => monthCalendar(m, (d) => {
      if (d > now) return { cls: 'ahead' };
      const n = days[d] ? days[d].tasks + days[d].habits : 0;
      return { tag: 'a', cls: `l${level(n)}`, attrs: `href="#day/${d}" data-tip="${D.fmtDow(d)} ${D.fmtShort(d)}: ${n} finished" aria-label="${D.fmtLong(d)}: ${n} finished"` };
    })).join('')}</div></section>`;
}

function habitTable() {
  const rows = S.state.habits.map((h) => ({ h, n: S.streak(h), best: S.bestStreak(h), rate: S.habitRate(h) })).sort((a, b) => b.n - a.n || b.rate.pct - a.rate.pct);
  if (!rows.length) return '';
  return `<section><h2>Habit by habit</h2><div class="scroll"><table class="by-habit"><thead><tr><th>Habit</th><th>In a row</th><th>Best</th><th>Kept in the last 4 weeks</th></tr></thead>
    <tbody>${rows.map(({ h, n, best, rate }) => `<tr><th scope="row">${picture(iconFor(h))}<span>${esc(h.name)}</span></th><td>${n}</td><td>${best}</td>
      <td>${rate.due ? `<span class="meter" aria-hidden="true"><i style="width:${rate.pct}%"></i></span>${rate.pct}%` : 'Just started'}</td></tr>`).join('')}</tbody></table></div></section>`;
}

// One small label that follows whichever bar or square is pointed at, tapped or focused
const tip = document.createElement('div');
tip.id = 'tip';
document.body.append(tip);
function showTip(e) {
  const el = e.target.closest?.('[data-tip]');
  tip.className = el ? 'show' : '';
  if (!el) return;
  tip.textContent = el.dataset.tip;
  const b = el.getBoundingClientRect();
  const half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(Math.max(b.left + b.width / 2, half + 8), innerWidth - half - 8)}px`;
  tip.style.top = `${(el.querySelector('.stack b:last-child')?.getBoundingClientRect() || b).top - 8}px`;
}
document.addEventListener('pointerover', showTip);
document.addEventListener('focusin', showTip);
addEventListener('scroll', () => { tip.className = ''; }, { passive: true });

// ---------- The week as a ladder on its side ----------

function climb() {
  const now = D.today();
  return `<ol>${D.weekDays(ui.date).map((d) => {
    const p = S.dayProgress(d, (x) => inSection(x));
    const pct = p.total ? (p.done / p.total) * 100 : 0;
    return `<li class="${d === now ? 'is-today' : ''} ${p.total && p.done === p.total ? 'full' : ''}"><a href="${link('day', d)}" ${d === ui.date ? 'aria-current="date"' : ''} aria-label="${D.fmtLong(d)}, ${p.done} of ${p.total} done">
      <span>${d === now ? '<em>Today</em>' : D.fmtDow(d)}</span><b>${Number(d.slice(8))}</b><i style="--p:${pct}%"></i></a></li>`;
  }).join('')}</ol>`;
}

// ---------- Render ----------

const RENDER = { day: dayView, week: weekView, month: monthView, habits: habitsView, goals: goalsView, streaks: streaksView };

let renderLater = false;
function render() {
  if (drag) { renderLater = true; return; } // redrawing would cancel the drag
  const typing = [...document.querySelectorAll('form.step')].filter((f) => f.elements.title.value && f !== submitted)
    .map((f) => [f.dataset.goal, f.elements.title.value]);
  const typingIn = document.activeElement?.closest?.('form.step')?.dataset.goal;
  const active = document.activeElement?.closest?.('#view [data-act], #headline [data-act]');
  const refocus = active && { ...active.dataset };
  document.documentElement.dataset.theme = S.state.theme === 'device' ? 'auto' : S.state.theme;
  document.title = ui.view === 'day' ? 'Ladder' : `${VIEWS[ui.view]} | Ladder`;
  $('#nav').innerHTML = Object.entries(VIEWS)
    .map(([k, label]) => `<a href="#${k}" ${k === ui.view ? 'aria-current="page"' : ''}>${picture(NAV_ICONS[k])}<span>${label}</span></a>`).join('');
  const pending = [...S.habitsFor(D.today()).filter((h) => isMust(h) && !h.log[D.today()]), ...S.tasksFor('day', D.today()).filter((t) => isMust(t) && !t.done)].length;
  $('#sections').hidden = ui.view === 'streaks';
  $('#sections').innerHTML = Object.entries(SECTIONS).map(([k, [label, icon]]) =>
    `<button data-act="section" data-section="${k}" aria-pressed="${k === ui.section}">${picture(icon)}<span>${label}</span>${k === 'must' && pending ? `<b aria-label="${pending} left today">${pending}</b>` : ''}</button>`).join('');
  $('#climb').hidden = ui.view !== 'day'; // the other pages show their own dates
  $('#climb').innerHTML = climb();
  $('#quick').hidden = ['habits', 'goals', 'streaks'].includes(ui.view);
  $('#view').className = `view-${ui.view}`;
  // Every page starts with its own heading, which sits beside the quick-add box
  const page = RENDER[ui.view]();
  const cut = page.indexOf('</header>') + 9;
  $('#headline').innerHTML = page.slice(0, cut);
  $('#view').innerHTML = page.slice(cut);
  for (const f of document.querySelectorAll('form.step')) {
    const kept = typing.find(([g]) => g === f.dataset.goal);
    if (kept) f.elements.title.value = kept[1];
    if (typingIn === f.dataset.goal) f.elements.title.focus({ preventScroll: true });
  }
  placeNowLine();
  hint();
  // Keep keyboard focus on the same control after the list redraws
  if (refocus) {
    [...document.querySelectorAll(`main [data-act="${refocus.act}"]`)]
      .find((el) => Object.entries(refocus).every(([k, v]) => el.dataset[k] === v))?.focus({ preventScroll: true });
  }
}

// ---------- Quick add ----------

function parseQuick(text) {
  const now = D.today();
  const inDay = ui.view === 'day';
  let area = placeHere().area || '';
  const tagged = text.replace(/(^|\s)#(work|personal)\b/i, (_, a, b) => { area = b.toLowerCase(); return a; });
  const t = { ...parseTask(tagged, { now, date: inDay ? ui.date : now }), ...placeHere(), area };
  // On the week and month pages, an undated task belongs to that week or month
  if (!t.dated && !t.time && t.repeat === 'none' && ['week', 'month'].includes(ui.view)) {
    t.scope = ui.view;
    t.date = D.periodKey(ui.view, ui.date);
  }
  return t;
}

const describe = (t) => [
  periodLabel(t),
  t.time && `${D.fmtTime(t.time)} for ${D.fmtDuration(t.dur)}`,
  t.repeat !== 'none' && REPEAT[t.repeat].toLowerCase(),
  t.important && 'important',
  SECTIONS[areaOf(t)][0],
  isMust(t) && 'don’t miss',
].filter(Boolean).join(', ');

function hint() {
  const text = $('#quick-input').value.trim();
  $('#quick-hint').textContent = text ? `${parseQuick(text).title}: ${describe(parseQuick(text))}` : '';
}

$('#quick-input').addEventListener('input', hint);
$('#quick').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('#quick-input');
  if (!input.value.trim()) return input.focus();
  const t = S.makeTask(parseQuick(input.value));
  S.state.tasks.push(t);
  input.value = '';
  commit();
  toast(`Added for ${describe(t)}`);
});

// ---------- Dialogs ----------

const dialog = $('#dialog');
let onSubmit = null;

function openDialog(title, body, { submit = 'Save', remove, onSave }) {
  dialog.innerHTML = `<form method="dialog" novalidate>
    <h2 id="dlg-title">${esc(title)}</h2>${body}
    <p class="error" role="alert"></p>
    <footer>${remove ? `<button type="button" class="danger" data-act="${remove.act}" data-id="${esc(remove.id)}">Delete</button>` : ''}
      <span></span><button type="button" class="quiet" data-act="close">Cancel</button>${submit ? `<button type="submit" class="primary">${submit}</button>` : ''}</footer>
  </form>`;
  dialog.className = '';
  dialog.setAttribute('aria-labelledby', 'dlg-title');
  onSubmit = onSave;
  dialog.showModal();
}

dialog.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  const problem = onSubmit?.(new FormData(form), form);
  if (problem) { $('.error', form).textContent = problem; return; }
  dialog.close();
  commit();
});
dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) dialog.close(); });

const field = (label, control, cls = '') => `<label class="field ${cls}"><span>${label}</span>${control}</label>`;
const options = (pairs, value) => pairs.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(value ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');
const goalSelect = (value) => S.state.goals.length
  ? field('Goal', `<select name="goalId">${options([['', 'No goal'], ...S.state.goals.map((g) => [g.id, g.title])], value)}</select>`) : '';

const areaField = (item, withMust = true) => `<fieldset class="days"><legend>Section</legend>${['work', 'personal'].map((a) => `<label><input type="radio" name="area" value="${a}" ${areaOf(item) === a ? 'checked' : ''}><span>${SECTIONS[a][0]}</span></label>`).join('')}</fieldset>
  ${withMust ? `<label class="tick"><input type="checkbox" name="must" ${isMust(item) ? 'checked' : ''}> Don’t miss: keep it at the top until it’s done</label>` : ''}`;
const pictureField = (item, fallback) => `<details class="choose-picture"><summary>${picture(iconFor(item, fallback))}<span>Change picture</span></summary>
  <div>${[['', 'Choose for me'], ...Object.keys(ICONS).filter((n) => n !== 'plus').map((n) => [n, n.replaceAll('-', ' ')])].map(([n, label]) => `<label title="${label}"><input type="radio" name="icon" value="${n}" ${n === (item.icon || '') ? 'checked' : ''}><span>${n ? picture(n) : 'Auto'}</span><b class="sr">${label}</b></label>`).join('')}</div></details>`;
dialog.addEventListener('change', (e) => {
  if (e.target.name !== 'icon') return;
  const text = e.target.form.elements.title || e.target.form.elements.name;
  $('.choose-picture summary svg', dialog).outerHTML = picture(iconFor({ icon: e.target.value, title: text?.value }));
});

// ---------- Ready-made picker ----------

const KINDS = {
  task: { title: 'Add to your plan', own: 'Write my own task', one: 'task' },
  habit: { title: 'Add habits', own: 'Write my own habit', one: 'habit' },
  goal: { title: 'Add a goal', own: 'Write my own goal', one: 'goal' },
};
let pick = null;

function pickerDialog(kind, place = {}, cat) {
  const only = ui.section === 'work' || place.area === 'work' ? 'work' : ui.section === 'personal' || place.area === 'personal' ? 'personal' : '';
  const shelf = LIBRARY.filter((c) => (place.must ? c.must || ['health', 'money'].includes(c.id) : !only || c.area === only || (only === 'work' && ['learning', 'create'].includes(c.id))));
  const mine = kind === 'task' && !place.must ? usedBefore(only).slice(0, 12) : [];
  const cats = [...(mine.length > 2 ? [{ id: 'mine', name: 'Used before', icon: 'clock-counter-clockwise', task: mine }] : []), ...(place.must ? shelf : [...shelf.filter((c) => !c.must), ...shelf.filter((c) => c.must)])];
  pick = { kind, place, cats, cat: cat || cats[0].id, chosen: new Map() };
  openDialog(KINDS[kind].title, `<div class="cats" role="group" aria-label="Categories"></div><div class="choices"></div>
    <button type="button" class="own" data-act="own">${picture('note-pencil')}<span>${KINDS[kind].own}</span></button>`, {
    submit: 'Add',
    onSave() {
      if (!pick.chosen.size) return `Tap a ${KINDS[kind].one} to choose it, or write your own.`;
      addChosen();
      return '';
    },
  });
  dialog.classList.add('wide-dialog');
  drawPicker();
  $('.cats [aria-pressed="true"]', dialog).scrollIntoView({ block: 'nearest', inline: 'center' });
}

function drawPicker() {
  const { kind, cats, cat, chosen } = pick;
  const have = new Set((kind === 'habit' ? S.state.habits.map((h) => h.name) : kind === 'goal' ? S.state.goals.map((g) => g.title) : []).map((x) => x.toLowerCase()));
  const focused = document.activeElement?.dataset;
  const key = focused?.cat || focused?.text;
  const scroll = $('.cats', dialog).scrollLeft;
  $('.cats', dialog).innerHTML = cats.map((c) => `<button type="button" data-act="pick-cat" data-cat="${c.id}" aria-pressed="${c.id === cat}">${picture(c.icon)}<span>${esc(c.name)}</span></button>`).join('');
  $('.cats', dialog).scrollLeft = scroll;
  $('.choices', dialog).innerHTML = cats.find((c) => c.id === cat)[kind].map((x) => {
    const added = have.has(x.text.toLowerCase());
    return `<button type="button" data-act="pick-one" data-text="${esc(x.text)}" aria-pressed="${chosen.has(x.text)}" ${added ? 'disabled' : ''}>${picture(iconFor({ title: x.text, icon: x.icon }))}<span>${esc(x.text)}</span>
      <small>${added ? 'Already added' : x.steps ? `${x.steps.length} steps included` : ''}</small></button>`;
  }).join('');
  $('footer .primary', dialog).textContent = chosen.size ? `Add ${plural(chosen.size, KINDS[kind].one)}` : 'Add';
  $('.error', dialog).textContent = '';
  if (key) [...dialog.querySelectorAll('[data-cat], [data-text]')].find((b) => (b.dataset.cat || b.dataset.text) === key)?.focus({ preventScroll: true });
}

function addChosen() {
  const { kind, place, chosen } = pick;
  const before = S.snapshot();
  const all = [...chosen.values()];
  let start = place.time ? D.toMinutes(place.time) : null;
  let firstGoal = null;
  for (const x of all) {
    const mark = { area: place.area || x.area, must: place.must || x.must ? true : null };
    if (kind === 'habit') S.state.habits.push(S.makeHabit({ name: x.text, icon: x.icon, ...mark }));
    if (kind === 'goal') {
      const g = S.makeGoal({ title: x.text, icon: x.icon, area: mark.area });
      S.state.goals.push(g);
      firstGoal ??= g;
      for (const step of x.steps) S.state.tasks.push(S.makeTask({ title: step, scope: 'none', goalId: g.id }));
    }
    if (kind === 'task') {
      S.state.tasks.push(S.makeTask({ title: x.text, icon: x.icon, dur: x.dur, scope: place.scope || 'day', date: place.date || ui.date, time: start === null ? null : D.toTime(start), ...mark }));
      if (start !== null) start = Math.min(start + x.dur, 23 * 60 + 30); // one after another
    }
  }
  toast(all.length === 1 ? `Added “${all[0].text}”` : `Added ${plural(all.length, KINDS[kind].one)}`, before);
  if (firstGoal) setTimeout(() => planDialog(firstGoal.id)); // the next step is choosing the days
}

function taskDialog(t, isNew) {
  const durations = [...new Set([15, 30, 45, 60, 90, 120, 180, 240, t.dur])].sort((a, b) => a - b);
  openDialog(isNew ? 'New note' : 'Edit note', `
    ${field('What needs doing', `<input name="title" value="${isNew ? '' : esc(t.title)}" maxlength="300" required autofocus>`)}
    ${pictureField(isNew ? {} : t)}
    ${areaField(isNew ? { title: '', area: t.area || placeHere().area, must: t.must ?? placeHere().must ?? false } : t)}
    <fieldset class="swatches"><legend>Note colour</legend>${S.COLORS.map((c) => `<label title="${COLOR_NAMES[c]}"><input type="radio" name="color" value="${c}" ${c === t.color ? 'checked' : ''}><span class="${c}"><b class="sr">${COLOR_NAMES[c]}</b></span></label>`).join('')}</fieldset>
    <div class="row">
      ${field('Plan it for', `<select name="scope">${options([['day', 'A day'], ['week', 'Some time in a week'], ['month', 'Some time in a month'], ['none', 'No date yet']], t.scope)}</select>`)}
      ${field('Date', `<input type="date" name="date" value="${t.date || ui.date}">`, 'has-date')}
    </div>
    <div class="row only-day">
      ${field('Start time', `<input type="time" name="time" value="${t.time || ''}">`)}
      ${field('How long', `<select name="dur">${options(durations.map((d) => [d, D.fmtDuration(d)]), t.dur)}</select>`)}
    </div>
    <div class="row">
      ${field('Repeat', `<select name="repeat">${options(Object.entries(REPEAT), t.repeat)}</select>`, 'only-day')}
      ${goalSelect(t.goalId)}
    </div>
    ${field('Notes', `<textarea name="notes" rows="3" maxlength="2000">${esc(t.notes)}</textarea>`)}
    <label class="tick"><input type="checkbox" name="important" ${t.important ? 'checked' : ''}> Important, pin it</label>`, {
    submit: isNew ? 'Add task' : 'Save',
    remove: isNew ? null : { act: 'delete-task', id: t.id },
    onSave(data) {
      const v = Object.fromEntries(data);
      if (!v.title.trim()) return 'Give the task a name.';
      if (v.scope !== 'none' && !D.isISO(v.date)) return 'Pick a date.';
      const sameRhythm = v.repeat === t.repeat && v.date === t.date;
      const next = S.makeTask({ ...t, ...v, goalId: v.goalId ?? t.goalId, important: data.has('important'), must: data.has('must'), anchor: sameRhythm ? t.anchor : null });
      if (isNew) S.state.tasks.push(next);
      else if (S.getTask(t.id)) Object.assign(S.getTask(t.id), next);
      else S.state.tasks.push(next);
      toast(isNew ? 'Task added' : 'Task saved');
    },
  });
  const form = $('form', dialog);
  const sync = () => { form.dataset.scope = form.scope.value; form.className = `on-note ${form.color.value}`; };
  form.addEventListener('change', sync);
  sync();
}
const newTask = (over) => taskDialog({ ...S.makeTask({ date: ui.date }), ...over }, true);

function habitDialog(h, place = {}) {
  const cur = h || S.makeHabit({ area: place.area, must: !!place.must });
  openDialog(h ? 'Edit habit' : 'New habit', `
    ${field('Habit', `<input name="name" value="${h ? esc(h.name) : ''}" maxlength="120" placeholder="Read for ten minutes" autofocus>`)}
    ${pictureField(h || {})}
    ${areaField(h || { name: '', area: cur.area, must: cur.must })}
    ${field('What time (optional)', `<input type="time" name="time" value="${cur.time || ''}">`)}
    <fieldset class="days"><legend>Which days</legend>${DOW.map(([n, l]) => `<label><input type="checkbox" name="days" value="${n}" ${cur.days.includes(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
    ${goalSelect(cur.goalId)}`, {
    submit: h ? 'Save' : 'Add habit',
    remove: h && { act: 'delete-habit', id: h.id },
    onSave(data) {
      const days = data.getAll('days').map(Number);
      if (!data.get('name').trim()) return 'Give the habit a name.';
      if (!days.length) return 'Pick at least one day.';
      const next = S.makeHabit({ ...cur, name: data.get('name'), icon: data.get('icon'), days, goalId: data.get('goalId'), area: data.get('area'), must: data.has('must'), time: data.get('time') });
      // Look it up again: a sync may have replaced it while this was open
      const now = h && S.state.habits.find((x) => x.id === h.id);
      if (now) Object.assign(now, next, { log: now.log }); else S.state.habits.push(next);
      toast(h ? 'Habit saved' : 'Habit added');
    },
  });
}

// ---------- A goal's day-by-day plan ----------

function planDialog(id) {
  const g = S.state.goals.find((x) => x.id === id);
  if (!g) return;
  const now = D.today();
  const old = S.goalSteps(id).filter((t) => t.planned);
  const steps = S.goalSteps(id).filter((t) => !t.planned && !t.done);
  const names = steps.length ? steps.map((t) => t.title) : [g.title];
  const last = [...old, ...steps].filter((t) => t.date).map((t) => t.date).sort().pop();
  const end = g.due && g.due > now ? g.due : last && last > now ? last : D.addDays(now, 27);
  const wasDays = new Set(old.map((t) => D.weekday(t.date)));
  const sample = old.find((t) => !t.done) || {};
  const own = {}; // days worded by hand in the current plan keep their words
  for (const t of old) if (!t.done && !/^(Practise|Work on): /.test(t.title) && t.title !== g.title) own[t.date] = t.title;
  const edits = {}; // text typed for a date survives changes to the other choices
  let rows = [];
  openDialog(`Plan “${g.title}”`, `<p>Choose your days. Each one gets something small to do, and it shows up on that day by itself.</p>
    <div class="row">${field('Start', `<input type="date" name="start" value="${now}" min="${now}">`)}${field('Reach it by', `<input type="date" name="end" value="${end}" min="${now}">`)}</div>
    <fieldset class="days"><legend>My days</legend>${DOW.map(([n, l]) => `<label><input type="checkbox" name="days" value="${n}" ${!wasDays.size || wasDays.has(n) ? 'checked' : ''}><span>${l}</span></label>`).join('')}</fieldset>
    <div class="row">${field('What time (optional)', `<input type="time" name="time" value="${sample.time || ''}">`)}${field('How long each day', `<select name="dur">${options([10, 15, 30, 45, 60, 90, 120].map((d) => [d, D.fmtDuration(d)]), sample.dur || 30)}</select>`)}</div>
    <h3 class="plan-count"></h3><ol class="plan-rows"></ol>`, {
    submit: 'Save my plan',
    onSave(data) {
      if (!rows.length) return 'Pick at least one day before the end date.';
      const before = S.snapshot();
      const goal = S.state.goals.find((x) => x.id === id);
      S.state.tasks = S.state.tasks.filter((t) => !(t.goalId === id && t.planned && !t.done));
      goal.due = data.get('end');
      const at = { scope: 'day', time: data.get('time'), dur: data.get('dur'), goalId: id };
      for (const row of rows) {
        const text = row.text.trim();
        if (!text) continue; // an emptied day is a day off
        const step = row.last && steps[row.step] && S.getTask(steps[row.step].id);
        if (step) Object.assign(step, S.makeTask({ ...step, ...at, title: text, date: row.date }));
        else S.state.tasks.push(S.makeTask({ ...at, title: text, date: row.date, icon: goal.icon || iconFor(goal, 'target'), planned: true }));
      }
      if (!S.goalSteps(id).some((t) => t.planned)) S.goalSteps(id).forEach((t) => { if (!t.done) t.planned = true; });
      toast(`Planned ${plural(rows.filter((x) => x.text.trim()).length, 'day')}. They will show up on your Day page.`, before);
      return '';
    },
  });
  dialog.classList.add('wide-dialog');
  const form = $('form', dialog);
  const verb = ['person-simple-run', 'barbell', 'book-open', 'books', 'translate', 'graduation-cap', 'code', 'certificate', 'mountains', 'flower-lotus'].includes(iconFor(g, 'target')) ? 'Practise' : 'Work on';
  const draw = () => {
    const data = new FormData(form);
    const [start, stop] = [data.get('start'), data.get('end')];
    const ok = D.isISO(start) && D.isISO(stop) && start <= stop;
    const made = ok ? S.planDays(names, { start, end: stop, days: data.getAll('days').map(Number) }) : [];
    rows = made.map((x) => ({ ...x, text: edits[`${x.date}/${x.step}`] ?? (x.last ? undefined : own[x.date]) ?? (x.last && steps.length ? names[x.step] : steps.length ? `${verb}: ${names[x.step]}` : g.title) }));
    $('.plan-count', form).textContent = rows.length ? `${plural(new Set(rows.map((x) => x.date)).size, 'day')}. Change any of them, or clear one to take it off.` : 'No days fit yet. Check the dates and the days.';
    $('.plan-rows', form).innerHTML = rows.map((x, i) => `<li class="${x.last && steps.length ? 'stage' : ''}"><span class="date"><b>${Number(x.date.slice(8))}</b>${D.fmtDow(x.date)}<small>${D.fmtShort(x.date).split(' ')[1]}</small></span>
      <input data-row="${i}" value="${esc(x.text)}" maxlength="300" aria-label="${D.fmtLong(x.date)}">${x.last && steps.length ? '<em>Finish step</em>' : ''}</li>`).join('');
  };
  form.addEventListener('change', (e) => { if (e.target.dataset.row === undefined) draw(); });
  form.addEventListener('input', (e) => {
    const row = rows[e.target.dataset.row];
    if (!row) return;
    row.text = e.target.value;
    edits[`${row.date}/${row.step}`] = e.target.value;
  });
  draw();
}

function goalDialog(g, place = {}) {
  openDialog(g ? 'Edit goal' : 'New goal', `
    ${field('Goal', `<input name="title" value="${esc(g?.title)}" maxlength="200" placeholder="Run a half marathon" autofocus>`)}
    ${pictureField(g || {}, 'target')}
    ${areaField(g || { title: '', area: place.area }, false)}
    ${field('Why it matters to you (optional)', `<textarea name="why" rows="2" maxlength="600">${esc(g?.why)}</textarea>`)}
    ${field('Reach it by (optional)', `<input type="date" name="due" value="${g?.due || ''}">`)}`, {
    submit: g ? 'Save' : 'Add goal',
    remove: g && { act: 'delete-goal', id: g.id },
    onSave(data) {
      if (!data.get('title').trim()) return 'Give the goal a name.';
      const next = S.makeGoal({ ...g, ...Object.fromEntries(data) });
      const now = g && S.state.goals.find((x) => x.id === g.id);
      if (now) Object.assign(now, next); else S.state.goals.push(next);
      toast(g ? 'Goal saved' : 'Goal added');
      if (!g) setTimeout(() => planDialog(next.id));
    },
  });
}

function settingsDialog() {
  openDialog('Settings and backup', `
    ${field('Appearance', `<select name="theme">${options([['light', 'White'], ['dark', 'Black'], ['device', 'Match my device']], S.state.theme)}</select>`)}
    ${field('When I finish something', `<select name="cheer">${options([['full', 'Celebrate with confetti'], ['small', 'Just a short message']], S.state.cheer)}</select>`)}
    <label class="tick"><input type="checkbox" name="sound" ${S.state.sound ? 'checked' : ''}> Play a short chime too</label>
    <h3>Backup</h3>
    <p>${Cloud.account.user ? `Your notes are saved to ${esc(Cloud.account.user.email)}. A downloaded copy is optional.` : `Your notes are saved only in this browser. Clearing site data erases them.${Cloud.available ? ' Log in to keep them safe and use them on other devices.' : ' Download a backup now and then.'}`}</p>
    <div class="row"><button type="button" data-act="export">Download backup</button>
      <label class="file"><input type="file" accept="application/json,.json" id="import"><span>Restore a backup</span></label></div>
    <h3>Shortcuts</h3>
    <p><kbd>N</kbd> new task, <kbd>T</kbd> today, <kbd>D</kbd> day, <kbd>W</kbd> week, <kbd>M</kbd> month</p>`, {
    onSave(data) {
      S.state.theme = data.get('theme');
      S.state.cheer = data.get('cheer');
      S.state.sound = data.has('sound');
    },
  });
  $('#import').addEventListener('change', restore);
}

// ---------- Account ----------

const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c.8-4.6 4-7 8-7s7.2 2.4 8 7"/></svg>';
const loggedIn = () => !!(Cloud.account.user || (Cloud.account.profile && Cloud.account.status !== 'expired' && Cloud.account.status !== 'out'));
const profileName = (p) => p.name || p.email.split('@')[0];
const avatar = (p) => `<span class="avatar">${p ? `<b>${esc(profileName(p)[0].toUpperCase())}</b>${p.photo.startsWith('https://') ? `<img src="${esc(p.photo)}" alt="" referrerpolicy="no-referrer">` : ''}` : PERSON}</span>`;
// A photo that cannot load (offline, say) gives way to the initial behind it
document.addEventListener('error', (e) => { if (e.target.closest?.('.avatar')) e.target.remove(); }, true);

const SAVE_STATE = { busy: 'saving…', saved: 'all saved', offline: 'offline', error: 'backup problem' };

function accountButton() {
  const el = $('#account');
  const { status, profile } = Cloud.account;
  el.hidden = !Cloud.available;
  el.dataset.status = status;
  const html = loggedIn() && profile
    ? `${avatar(profile)}<span><b class="who">${esc(profileName(profile))}</b><small>Logged in<i>, ${SAVE_STATE[status] || ''}</i></small></span>`
    : `${avatar(null)}<span><b class="who">Log in</b><small>Logged out<i>, ${status === 'expired' ? 'please log in again' : 'not backed up'}</i></small></span>`;
  if (el.innerHTML !== html) el.innerHTML = html;
  const live = $('#save-state');
  if (live) live.textContent = saveLine();
}

function saveLine() {
  const { status, savedAt } = Cloud.account;
  const when = savedAt ? `${D.fmtRelative(D.toISO(new Date(savedAt)))}, ${D.fmtTime(new Date(savedAt).toTimeString().slice(0, 5))}` : 'Not yet';
  if (status === 'busy') return 'Saving now…';
  if (status === 'offline') return `${when}. You are offline, so newer changes will save later`;
  if (status === 'error') return `${when}. The latest backup failed; your notes are still on this device`;
  return when;
}

function accountDialog() {
  if (loggedIn() && Cloud.account.profile) return profileDialog(Cloud.account.profile);
  openDialog('Log in', `<p class="login-state"><b>You are logged out.</b> Your notes are only on this device. Log in to save them to your account and get them back anywhere.</p>
    <button type="button" class="wide" data-act="google">Continue with Google</button>
    ${field('Email', '<input type="email" name="email" autocomplete="email" required>')}
    ${field('Password', '<input type="password" name="password" autocomplete="current-password" minlength="6" required>')}
    <div class="row"><button type="button" data-act="sign-up">Create account</button><button type="button" data-act="reset">Forgot password</button></div>`, {
    submit: 'Log in',
    onSave(data) { signInWith(() => Cloud.signIn(data.get('email').trim(), data.get('password'))); return ' '; },
  });
  Cloud.connect().catch(() => { $('.error', dialog).textContent = 'Could not reach the login service. Check your connection.'; });
}

function profileDialog(p) {
  const { tasks, habits, goals } = S.state;
  const facts = [
    ['Email', esc(p.email)],
    ['Logged in with', p.google ? 'Google' : 'Email and password'],
    ['Member since', p.since ? `${D.fmtShort(D.toISO(new Date(p.since)))} ${new Date(p.since).getFullYear()}` : ''],
    ['Last saved', `<span id="save-state">${esc(saveLine())}</span>`],
    ['In your account', [plural(tasks.length, 'note'), plural(habits.length, 'habit'), plural(goals.length, 'goal')].join(', ')],
  ].filter(([, v]) => v);
  openDialog('Your profile', `<div class="profile">${avatar(p)}<div><b>${esc(profileName(p))}</b><span class="live">Logged in</span></div></div>
    <dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
    ${field('Your name', `<input name="name" value="${esc(p.name)}" maxlength="60" autocomplete="name" placeholder="${esc(profileName(p))}">`)}
    <div class="row"><button type="button" data-act="sync-now">Save now</button><button type="button" data-act="sign-out">Log out</button></div>
    <p class="fine">Logging out saves everything first, then clears the notes from this device. Log in with the same email to get them back.</p>`, {
    submit: 'Save name',
    onSave(data) {
      const name = data.get('name').trim();
      if (name === p.name) return '';
      if (!Cloud.account.user) return 'Still connecting. Try again in a moment.';
      Cloud.rename(name).then(() => toast('Name saved'), () => toast('Could not save your name. Check your connection and try again.'));
      return '';
    },
  });
}

async function signInWith(fn) {
  const err = $('.error', dialog);
  err.textContent = '';
  try {
    await Cloud.connect();
    await fn();
    dialog.close();
    toast(`Logged in as ${Cloud.account.user?.email || 'you'}. Your notes are being saved.`);
  } catch (e) {
    err.textContent = Cloud.explain(e);
  }
}
const typed = () => { const f = $('form', dialog).elements; return [f.email.value.trim(), f.password.value]; };

function exportData() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(S.state, null, 2)], { type: 'application/json' }));
  Object.assign(document.createElement('a'), { href: url, download: `ladder-backup-${D.today()}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restore(e) {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const raw = JSON.parse(await file.text());
    if (!Array.isArray(raw?.tasks)) throw new Error('not a backup');
    const before = S.snapshot();
    S.replaceState(raw);
    dialog.close();
    commit();
    toast(`Restored ${plural(S.state.tasks.length, 'task')}, replacing what was here`, before);
  } catch {
    $('.error', dialog).textContent = 'That file is not a Ladder backup. Choose a file named ladder-backup.';
    e.target.value = '';
  }
}

function lateDialog() {
  const late = S.overdue().sort((a, b) => a.date.localeCompare(b.date));
  openDialog('Unfinished from earlier', `<ul class="notes">${late.map((t) => taskRow(t, { showDate: true })).join('')}</ul>`, { submit: '' });
}

// ---------- Celebrating ----------

const middle = (el) => {
  const b = el.getBoundingClientRect();
  return [b.left + b.width / 2, b.top + b.height / 2];
};
const PRAISE = ['Done!', 'Nice work!', 'One rung higher!', 'Well done!', 'You did it!', 'That’s how it’s done!'];
let praised = Math.floor(Math.random() * PRAISE.length);
const praise = () => PRAISE[praised++ % PRAISE.length];
const MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100, 150, 200, 250, 300, 365];

function burst([x, y], count, power) {
  buzz(count > 60 ? [30, 40, 60] : 25);
  if (S.state.sound) chime(count > 60 ? 4 : 2);
  if (S.state.cheer === 'full') confetti(x, y, count, { power });
  const lit = document.querySelectorAll('.track .lit');
  lit[lit.length - 1]?.classList.add('pop');
}

function cheerTask(t, from) {
  const now = D.today();
  document.querySelectorAll(`[data-drag="${CSS.escape(t.id)}"]`).forEach((el) => el.classList.add('just-done'));
  burst(from, 55, 1);
  if (t.scope === 'day' && t.date === now && dayMoment()) return;
  const steps = t.goalId ? S.goalSteps(t.goalId) : [];
  if (steps.length > 1 && steps.every((x) => x.done)) { toast(`${praise()} Every step of “${goalOf(t).title}” is finished.`); return; }
  const tasks = S.tasksFor('day', now);
  const done = tasks.filter((x) => x.done).length;
  toast(t.scope === 'day' && t.date === now ? `${praise()} ${done} of ${plural(tasks.length, 'task')} done today.` : `${praise()} “${t.title}” is finished.`);
}

function cheerHabit(h, date, from) {
  const now = D.today();
  const n = S.streak(h, now);
  const milestone = date === now && MILESTONES.includes(n);
  burst(from, milestone ? 110 : 28, milestone ? 1.2 : 0.75);
  if (date === now && dayMoment()) return;
  toast(milestone ? `${n} in a row for “${h.name}”. Keep it going!` : `${praise()} “${h.name}” is ticked off.`);
}

/** The whole day, or all its tasks, just got finished. Each is marked once a day. */
function dayMoment() {
  const now = D.today();
  const day = S.dayProgress(now);
  const tasks = S.tasksFor('day', now);
  const first = S.finished()[now];
  const medal = first && first.tasks + first.habits === 1 && MEDALS.includes(S.wins().row);
  const kind = medal ? 'medal' : day.total > 1 && day.done === day.total ? 'perfect' : tasks.length > 1 && tasks.every((t) => t.done) ? 'tasks' : '';
  if (!kind) return false;
  const KEY = 'ladder.cheered';
  let seen = {};
  try { seen = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* first time */ }
  if (seen.date !== now) seen = { date: now };
  if (seen[kind]) return false;
  seen[kind] = true;
  try { localStorage.setItem(KEY, JSON.stringify(seen)); } catch { /* it may show twice */ }
  bigMoment(kind);
  return true;
}

function bigMoment(kind, goal) {
  const day = S.dayProgress(D.today());
  const { week, row } = S.wins();
  const left = day.total - day.done;
  const [title, line] = {
    perfect: ['You finished everything today', 'Every task and every habit. Enjoy the view from the top.'],
    tasks: ['All of today’s tasks are done', left ? `${plural(left, 'habit')} left for a perfect day.` : 'Nothing left on your list.'],
    goal: ['You reached your goal', goal?.title],
    medal: [`${row} days in a row`, `You earned your ${row}-day medal. See it on the Streaks page.`],
  }[kind];
  if (S.state.cheer !== 'full') { toast(`${title}. ${line}`); return; }
  const facts = [
    kind === 'goal' ? S.goalSteps(goal.id).filter((t) => t.done).length && `${plural(S.goalSteps(goal.id).filter((t) => t.done).length, 'step')} finished` : `${plural(day.done, 'thing')} finished today`,
    week && `${week} this week`,
    row > 1 && kind !== 'medal' && `${row} days in a row`,
  ].filter(Boolean);
  const rungs = 7;
  const box = $('#cheer');
  box.innerHTML = `<div class="summit">
    <div class="tall" aria-hidden="true">${FLAG}<div>${Array.from({ length: rungs }, (_, i) => `<i style="--i:${rungs - 1 - i}"></i>`).join('')}</div></div>
    <div><h2 id="cheer-title">${esc(title)}</h2><p>${esc(line)}</p>
      <ul>${facts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
      <button type="button" autofocus>${kind === 'goal' ? 'Back to my goals' : 'Back to my day'}</button></div></div>`;
  $('button', box).onclick = () => box.close();
  setTimeout(() => {
    if (dialog.open || box.open) return;
    $('#toast').className = '';
    box.showModal();
    if (S.state.sound) chime(5);
    buzz([40, 60, 40, 60, 120]);
    const w = innerWidth;
    const h = innerHeight;
    [[0.15, 0], [0.85, 250], [0.5, 550]].forEach(([x, wait]) => setTimeout(() => {
      if (box.open) confetti(w * x, h * 0.75, 90, { host: box, power: Math.min(1.9, Math.max(1.2, h / 520)) });
    }, wait + 350));
  }, 650); // let the note get its stamp first
}

// ---------- Actions ----------

function withUndo(message, fn) {
  const before = S.snapshot();
  fn();
  if (dialog.open) dialog.close();
  commit();
  toast(message, before);
}

const ACTIONS = {
  toggle: ({ id }, el) => {
    const from = middle(el);
    S.toggleTask(id);
    if (dialog.open) dialog.close();
    commit();
    const t = S.getTask(id);
    if (t?.done) cheerTask(t, from);
  },
  edit: ({ id }) => { const t = S.getTask(id); if (dialog.open) dialog.close(); if (t) taskDialog(t, false); },
  'add-at': ({ time }) => pickerDialog('task', { scope: 'day', date: ui.date, time, ...placeHere() }),
  'add-on': ({ scope, date, area }) => pickerDialog('task', { scope, date, ...placeHere(), ...(area ? { area } : {}) }),
  'browse-must': ({ date }) => pickerDialog('habit', { must: true, date }),
  section: ({ section }) => { ui.section = section; render(); },
  month: ({ step }) => { ui.month = D.addMonths(ui.month, Number(step)); render(); },
  plan: ({ id }) => planDialog(id),
  browse: ({ kind, cat }) => pickerDialog(kind, placeHere(), cat),
  'pick-cat': ({ cat }) => { pick.cat = cat; drawPicker(); },
  'pick-one': ({ text }) => {
    if (pick.chosen.has(text)) pick.chosen.delete(text);
    else {
      const from = pick.cats.find((c) => c.id === pick.cat);
      pick.chosen.set(text, { ...from[pick.kind].find((x) => x.text === text), area: from.area || '', must: from.must });
    }
    drawPicker();
  },
  own: () => {
    const { kind, place } = pick;
    dialog.close();
    if (kind === 'task') newTask(place); else if (kind === 'habit') habitDialog(null, place); else goalDialog(null, place);
  },
  'quick-pick': ({ text, dur, date, area }) => withUndo(`Added “${text}”`, () => S.state.tasks.push(S.makeTask({ title: text, dur, date, area }))),
  'delete-task': ({ id }) => withUndo('Task deleted', () => S.removeTask(id)),
  carry: () => withUndo('Moved to now', () => S.carryForward()),
  'review-late': lateDialog,
  habit: ({ id, date }, el) => {
    const from = middle(el.querySelector('.pic') || el);
    S.toggleHabit(id, date);
    commit();
    const h = S.state.habits.find((x) => x.id === id);
    if (h?.log[date]) cheerHabit(h, date, from);
  },
  'new-habit': ({ area }) => pickerDialog('habit', { ...placeHere(), ...(area ? { area } : {}) }),
  'edit-habit': ({ id }) => habitDialog(S.state.habits.find((h) => h.id === id)),
  'delete-habit': ({ id }) => withUndo('Habit deleted', () => { S.state.habits = S.state.habits.filter((h) => h.id !== id); }),
  'new-goal': () => pickerDialog('goal', ui.section === 'must' ? {} : placeHere()),
  'edit-goal': ({ id }) => goalDialog(S.state.goals.find((g) => g.id === id)),
  'goal-done': ({ id }) => { const g = S.state.goals.find((x) => x.id === id); g.done = !g.done; commit(); if (g.done) bigMoment('goal', g); },
  'delete-goal': ({ id }) => withUndo('Goal deleted. Its steps are kept as tasks.', () => S.removeGoal(id)),
  settings: settingsDialog,
  account: accountDialog,
  google: () => {
    if (inAppBrowser(navigator.userAgent)) {
      $('.error', dialog).textContent = 'Google does not allow logging in inside another app’s browser. Open this page in Chrome or Safari and try again.';
      return;
    }
    $('[data-act=google]', dialog).textContent = 'Opening Google…';
    Cloud.google();
  },
  'sign-up': () => signInWith(() => Cloud.signUp(...typed())),
  reset: async () => {
    const err = $('.error', dialog);
    if (!typed()[0]) { err.textContent = 'Enter your email above, then press this again.'; return; }
    try {
      await Cloud.connect();
      await Cloud.resetPassword(typed()[0]);
      err.textContent = 'If that email has an account, a reset link is on its way. Check spam too.';
    } catch (e) { err.textContent = Cloud.explain(e); }
  },
  'sync-now': async () => { dialog.close(); toast(await Cloud.sync() ? 'Everything is saved to your account' : 'Could not save right now. Your notes are safe on this device.'); },
  'sign-out': async () => {
    if (await Cloud.signOut()) { dialog.close(); toast('Logged out. Your notes are safe in your account.'); }
    else $('.error', dialog).textContent = 'Not logged out: some notes are not saved to your account yet. Connect to the internet and try again.';
  },
  export: exportData,
  close: () => dialog.close(),
};

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) ACTIONS[el.dataset.act]?.(el.dataset, el);
});

document.addEventListener('submit', (e) => {
  const form = e.target.closest('form.step');
  if (!form) return;
  e.preventDefault();
  const value = form.elements.title.value.trim();
  if (!value) return;
  const goalId = form.dataset.goal;
  const t = parseTask(value, { now: D.today() });
  if (!t.dated && !t.time && t.repeat === 'none') t.scope = 'none';
  S.state.tasks.push(S.makeTask({ ...t, goalId }));
  submitted = form;
  commit();
  [...document.querySelectorAll('form.step')].find((f) => f.dataset.goal === goalId)?.elements.title.focus();
});

document.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || dialog.open || $('#cheer').open || e.target.matches('input, textarea, select')) return;
  const key = e.key.toLowerCase();
  if (key === 'n') {
    e.preventDefault();
    if ($('#quick').hidden) pickerDialog('task', { scope: 'day', date: D.today(), ...placeHere() }); else $('#quick-input').focus();
  } else if (key === 't') location.hash = '#day';
  else if (key === 'd' || key === 'w' || key === 'm') {
    location.hash = link({ d: 'day', w: 'week', m: 'month' }[key], ui.date);
  }
});

// ---------- Drag and drop (mouse; touch uses the edit form) ----------

document.addEventListener('dragstart', (e) => {
  const el = e.target.closest?.('[data-drag]');
  if (!el) return;
  drag = { id: el.dataset.drag, grab: el.classList.contains('plank') ? e.clientY - el.getBoundingClientRect().top : 0 };
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', drag.id);
  setTimeout(() => { if (drag) document.body.classList.add('dragging'); });
});
document.addEventListener('dragover', (e) => {
  const zone = drag && e.target.closest?.('[data-drop]');
  document.querySelectorAll('.over').forEach((z) => z !== zone && z.classList.remove('over'));
  if (!zone) return;
  e.preventDefault();
  zone.classList.add('over');
});
document.addEventListener('drop', (e) => {
  const zone = drag && e.target.closest?.('[data-drop]');
  if (!zone) return;
  e.preventDefault();
  const { drop, date, from, untimed, area } = zone.dataset;
  const { id, grab } = drag;
  const before = S.snapshot();
  endDrag(); // redrawing removes the dragged element, so its own dragend may never reach us
  if (drop === 'ladder') {
    const y = e.clientY - grab - zone.getBoundingClientRect().top;
    const min = Math.round((y / HOUR) * 4) * 15 + from * 60;
    S.moveTask(id, 'day', date, D.toTime(Math.min(Math.max(min, 0), 23 * 60 + 45)));
  } else S.moveTask(id, drop, date, untimed ? null : undefined);
  const t = S.getTask(id);
  if (t && area) t.area = area;
  commit();
  if (t && S.snapshot() !== before) toast(`Moved to ${describe(t)}`, before);
});
function endDrag() {
  drag = null;
  document.body.classList.remove('dragging');
  if (renderLater) { renderLater = false; render(); }
  document.querySelectorAll('.over').forEach((z) => z.classList.remove('over'));
}
document.addEventListener('dragend', endDrag);

// ---------- Start ----------

function tick() {
  const now = D.today();
  if (now !== lastToday && !dialog.open) { // midnight passed while open
    if (ui.date === lastToday) ui.date = now;
    lastToday = now;
    render();
  }
  placeNowLine();
}
setInterval(tick, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
window.addEventListener('hashchange', readHash);
window.addEventListener('storage', (e) => {
  if (S.isStorageKey(e.key)) { S.load(); render(); } // changed in another tab
});

S.load();
readHash();
accountButton();
Cloud.start((changed) => {
  accountButton();
  if (Cloud.account.user && dialog.open && $('[name=password]', dialog)) dialog.close(); // already signed in
  if (!changed) return;
  if ($('#toast button')) $('#toast').className = ''; // an older Undo would also undo what just arrived
  render();
}, (problem) => {
  if (!problem) { toast(`Logged in as ${Cloud.account.user?.email || 'you'}. Your notes are being saved.`); return; }
  accountDialog();
  const err = $('.error', dialog);
  if (err) err.textContent = Cloud.explain(problem);
});
navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
