import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/dates.js';
import { parseTask } from '../js/parse.js';
import * as S from '../js/store.js';
import * as M from '../js/merge.js';
import * as G from '../js/google.js';
import { guessArea, iconFor, isMust, LIBRARY } from '../js/library.js';
import { ICONS } from '../js/icons.js';

const now = '2026-12-28'; // a Monday
const p = (s, date) => parseTask(s, { now, date });
const pick = (o, ...keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

test('dates: weeks start on Monday and months clamp', () => {
  assert.equal(D.weekStart('2027-01-03'), '2026-12-28');
  assert.equal(D.addMonths('2027-01-31', 1), '2027-02-28');
  assert.equal(D.monthGrid('2027-02-10').length, 28);
  assert.equal(D.monthGrid('2026-12-10').length, 35);
  assert.equal(D.isISO('2026-02-30'), false);
});

test('dates: monthly repeats do not drift after a short month', () => {
  assert.equal(D.nextOccurrence('monthly', '2027-01-31', '2027-01-31'), '2027-02-28');
  assert.equal(D.nextOccurrence('monthly', '2027-01-31', '2027-02-28'), '2027-03-31');
  assert.equal(D.nextOccurrence('weekdays', '2027-01-01', '2027-01-01'), '2027-01-04');
});

test('parse: day, time and length', () => {
  assert.deepEqual(pick(p('Gym tomorrow 7am for 45 min'), 'title', 'date', 'time', 'dur'),
    { title: 'Gym', date: '2026-12-29', time: '07:00', dur: 45 });
  assert.deepEqual(pick(p('Call Asha at 5 on friday !'), 'title', 'date', 'time', 'important'),
    { title: 'Call Asha', date: '2027-01-01', time: '17:00', important: true });
  assert.deepEqual(pick(p('Deep work 14:30 1h30m'), 'title', 'time', 'dur'),
    { title: 'Deep work', time: '14:30', dur: 90 });
  assert.equal(p('Lunch 12pm').time, '12:00');
  assert.equal(p('Flight 12:15 am').time, '00:15');
});

test('parse: weeks, months, named dates and repeats', () => {
  assert.deepEqual(pick(p('Finish report this week'), 'title', 'scope', 'date'),
    { title: 'Finish report', scope: 'week', date: '2026-12-28' });
  assert.deepEqual(pick(p('Plan trip next month'), 'scope', 'date'), { scope: 'month', date: '2027-01-01' });
  assert.equal(p('Pay rent 5 jan').date, '2027-01-05');
  assert.equal(p('Review march 3rd').date, '2027-03-03');
  assert.equal(p('Meet next monday').date, '2027-01-04');
  assert.deepEqual(pick(p('Team sync every tuesday 10am'), 'title', 'repeat', 'date'),
    { title: 'Team sync', repeat: 'weekly', date: '2026-12-29' });
});

test('parse: ordinary words are left alone', () => {
  assert.equal(p('Buy 2 march calendars').title.includes('calendars'), true);
  assert.equal(p('Read chapter 7').title, 'Read chapter 7');
  assert.equal(p('Read chapter 7').time, null);
  assert.equal(p('Sit in the sun').title, 'Sit in the sun');
  assert.equal(p('tomorrow').title, 'tomorrow');
  assert.equal(p('Buy milk', '2027-01-09').date, '2027-01-09');
});

test('repeating task: completing creates the next one, undoing removes it', () => {
  S.replaceState({ tasks: [{ id: 'a', title: 'Bins', date: '2026-12-21', repeat: 'weekly' }] });
  S.carryForward('2026-12-30'); // done late, on a Wednesday
  assert.equal(S.getTask('a').date, '2026-12-30');
  S.toggleTask('a', '2026-12-30');
  assert.equal(S.state.tasks.length, 2);
  assert.equal(S.state.tasks[1].date, '2027-01-04'); // back to Monday
  S.toggleTask('a', '2026-12-30');
  assert.equal(S.state.tasks.length, 1);
});

test('unfinished work moves to the current day, week and month', () => {
  S.replaceState({ tasks: [
    { id: 'd', date: '2026-12-20' }, { id: 'w', scope: 'week', date: '2026-12-14' },
    { id: 'm', scope: 'month', date: '2026-11-01' }, { id: 'x', date: '2026-12-20', done: true },
    { id: 'n', scope: 'none' }, { id: 'ok', scope: 'month', date: '2026-12-01' },
  ] });
  assert.equal(S.carryForward(now), 3);
  assert.deepEqual(['d', 'w', 'm'].map((i) => S.getTask(i).date), [now, '2026-12-28', '2026-12-01']);
  assert.equal(S.getTask('x').date, '2026-12-20');
});

test('habit streaks skip rest days and wait for today', () => {
  const h = S.makeHabit({ name: 'Run', days: [1, 3, 5], created: '2026-12-01',
    log: { '2026-12-25': 1, '2026-12-23': 1, '2026-12-21': 1 } });
  assert.equal(S.streak(h, now), 3); // Monday not ticked yet, streak still alive
  h.log[now] = 1;
  assert.equal(S.streak(h, now), 4);
  assert.equal(S.streak(h, '2026-12-31'), 0); // missed Wednesday
});

test('overlapping tasks get their own lanes', () => {
  const t = (id, time, dur) => S.makeTask({ id, time, dur, date: now });
  const r = S.layoutLanes([t('a', '09:00', 60), t('b', '09:30', 60), t('c', '10:00', 30), t('d', '12:00', 30)]);
  const by = Object.fromEntries(r.map((i) => [i.t.id, [i.lane, i.lanes]]));
  assert.deepEqual(by, { a: [0, 2], b: [1, 2], c: [0, 2], d: [0, 1] });
});

test('imported junk is cleaned, not trusted', () => {
  S.replaceState({ tasks: [null, 5, { title: 9, date: 'nope', time: '99:99', repeat: 'x' }], habits: 'no', goals: [{}] });
  assert.equal(S.state.tasks.length, 1);
  assert.equal(S.state.tasks[0].time, null);
  assert.deepEqual(S.state.habits, []);
  S.replaceState(null);
  assert.deepEqual(S.state.tasks, []);
});

test('deleting a goal keeps its tasks', () => {
  S.replaceState({ goals: [{ id: 'g', title: 'G' }], tasks: [{ id: 'a', goalId: 'g' }] });
  S.removeGoal('g');
  assert.equal(S.getTask('a').goalId, null);
});

test('notes keep a chosen colour and get a steady one otherwise', () => {
  assert.equal(S.makeTask({ color: 'pink' }).color, 'pink');
  assert.equal(S.makeTask({ id: 'a', color: 'x"><b>' }).color, S.makeTask({ id: 'a' }).color);
});

test('plans saved under the old name carry over', () => {
  const box = { 'dayrung.v1': JSON.stringify({ tasks: [{ title: 'Kept' }] }) };
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; }, removeItem: (k) => { delete box[k]; } };
  S.load();
  assert.equal(S.state.tasks[0].title, 'Kept');
  S.save();
  assert.ok(box['ladder.v1']);
  delete globalThis.localStorage;
});

const T = (over) => S.makeTask({ id: 'a', title: 'A', date: now, color: 'blue', ...over });
const K = 'tasks:a';

test('sync: edits to different parts of a note on two devices both survive', () => {
  const r = M.applyRemote({ [K]: T({ title: 'New name' }) }, { [K]: T() }, [[K, T({ done: true })]]);
  assert.equal(r.local[K].title, 'New name');
  assert.equal(r.local[K].done, true);
  assert.deepEqual(M.outgoing(r.local, r.shadow).map(([k]) => k), [K]);
});

test('sync: habit ticks from two devices combine, and unticking sticks', () => {
  const h = (log) => S.makeHabit({ id: 'h', name: 'H', created: '2026-12-01', log });
  const r = M.applyRemote({ 'habits:h': h({ '2026-12-02': 1 }) }, { 'habits:h': h({ '2026-12-01': 1 }) },
    [['habits:h', h({ '2026-12-01': 1, '2026-12-03': 1 })]]);
  assert.deepEqual(Object.keys(r.local['habits:h'].log).sort(), ['2026-12-02', '2026-12-03']);
});

test('sync: deletions travel, but never destroy a newer edit', () => {
  const base = { [K]: T() };
  assert.equal(M.applyRemote({ [K]: T() }, base, [[K, null]]).local[K], undefined);
  const edited = M.applyRemote({ [K]: T({ title: 'Edited' }) }, base, [[K, null]]);
  assert.equal(edited.local[K].title, 'Edited');
  assert.equal(M.outgoing(edited.local, edited.shadow).length, 1);
  assert.deepEqual(M.outgoing({}, base), [[K, null]]);
  assert.equal(M.applyRemote({}, base, [[K, T()]]).local[K], undefined);
  assert.equal(M.applyRemote({}, base, [[K, T({ title: 'Edited there' })]]).local[K].title, 'Edited there');
});

test('sync: signing in on a new device restores everything and sends nothing back', () => {
  const r = M.applyRemote({}, {}, [[K, JSON.parse(M.canon(T()))]]);
  assert.deepEqual(M.fromRecords(r.local).tasks[0], T());
  assert.deepEqual(M.outgoing(r.local, r.shadow), []);
});

test('sync: losing the notes on a device is not mistaken for deleting them', () => {
  const box = { 'ladder.sync': '{"uid":"u","cursor":9,"shadow":{"tasks:a":{}}}' };
  globalThis.localStorage = { getItem: (k) => box[k] ?? null, setItem: (k, v) => { box[k] = v; } };
  S.load();
  assert.deepEqual(JSON.parse(box['ladder.sync']), { uid: 'u', cursor: 0, shadow: {} });
  delete globalThis.localStorage;
});

test('google login: only an answer this browser asked for is accepted', () => {
  const token = (nonce) => `h.${Buffer.from(JSON.stringify({ nonce, name: 'चंद्र' })).toString('base64url')}.s`;
  const trip = { state: 's', nonce: 'n', at: 1000 };
  const read = (hash, saved = trip, now = 2000) => G.readAnswer(hash, saved, now);
  assert.equal(read('#week/2026-12-28'), null);
  assert.equal(read(''), null);
  assert.equal(read(`#state=s&id_token=${token('n')}`).token, token('n'));
  assert.equal(read(`#state=x&id_token=${token('n')}`).error, 'mismatch');
  assert.equal(read(`#state=s&id_token=${token('other')}`).error, 'mismatch');
  assert.equal(read(`#state=s&id_token=${token('n')}`, null).error, 'mismatch');
  assert.equal(read(`#state=s&id_token=${token('n')}`, trip, 1e9).error, 'mismatch');
  assert.equal(read('#state=s&error=access_denied').error, 'access_denied');
});

test('google login: browsers inside other apps are recognised', () => {
  assert.equal(G.inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Mobile/15E148 Instagram 300'), true);
  assert.equal(G.inAppBrowser('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36'), false);
  assert.equal(G.inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605 Version/18.0 Mobile/15E148 Safari/604.1'), false);
});

test('wins: this week and days in a row count tasks and habits', () => {
  S.replaceState({
    tasks: [{ id: 'a', done: true, doneOn: '2026-12-28' }, { id: 'b', done: true, doneOn: '2026-12-26' }, { id: 'c' }],
    habits: [{ id: 'h', log: { '2026-12-27': 1, '2026-12-28': 1, '2026-12-24': 1 } }],
  });
  assert.deepEqual(S.wins('2026-12-28'), { row: 3, best: 3, week: 2, lastWeek: 3, total: 5 });
  assert.equal(S.wins('2026-12-29').row, 3); // nothing yet today: still alive
  assert.equal(S.wins('2026-12-30').row, 0);
});

test('celebration and theme choices stay on the device', () => {
  S.replaceState({ theme: 'dark', cheer: 'small', sound: true });
  S.replaceState({ tasks: [], ...S.prefs() });
  assert.deepEqual(S.prefs(), { theme: 'dark', cheer: 'small', sound: true });
});

test('library: every ready-made item has a picture and its texts are unique', () => {
  for (const c of LIBRARY) {
    assert.ok(ICONS[c.icon], c.icon);
    for (const kind of ['habit', 'task', 'goal']) {
      assert.ok(c[kind].length >= 2, `${c.id} ${kind}`);
      assert.equal(new Set(c[kind].map((x) => x.text)).size, c[kind].length);
      for (const x of c[kind]) assert.ok(ICONS[x.icon] && x.text, `${c.id}: ${x.icon} ${x.text}`);
    }
    for (const g of c.goal) assert.ok(g.steps.length >= 3 && g.steps.every(Boolean));
  }
});

test('library: typed text gets a fitting picture, and a chosen one wins', () => {
  const words = { 'Take tablet after dinner': 'pill', 'Morning 5km walk': 'person-simple-walk', 'Solve LeetCode 12': 'code', 'Buy bread': 'shopping-cart', Xyz: 'check-circle' };
  for (const [title, icon] of Object.entries(words)) assert.equal(iconFor({ title }), icon, title);
  assert.equal(iconFor({ title: 'Morning walk', icon: 'dog' }), 'dog');
  assert.equal(iconFor({ title: 'Xyz', icon: 'not-real' }), 'check-circle');
  assert.equal(S.makeTask({ icon: '"><script>' }).icon, '');
});

test('longest habit streak survives a later miss and skips rest days', () => {
  const h = S.makeHabit({ days: [1, 3, 5], created: '2026-12-01', log: { '2026-12-14': 1, '2026-12-16': 1, '2026-12-18': 1, '2026-12-23': 1 } });
  assert.equal(S.bestStreak(h, '2026-12-28'), 3);
  assert.equal(S.bestStreak(S.makeHabit({}), now), 0);
});

test('white is the default look', () => {
  S.replaceState({ theme: 'auto' });
  assert.equal(S.state.theme, 'light');
});

test('sections: work and personal are told apart, and medicines and bills are not to be missed', () => {
  const work = ['Fix all the mismatches in FAAS', 'Solve LeetCode problem 3', 'Team meeting', 'Prepare a roadMap for Prinica enterprices', 'Prepare Java video', 'Client call'];
  const personal = ['Apply hair serum morning', 'Buy groceries', 'Morning 5km walk', 'Call my parents', 'Pay the rent'];
  for (const title of work) assert.equal(guessArea({ title }), 'work', title);
  for (const title of personal) assert.equal(guessArea({ title }), 'personal', title);
  for (const name of ['Take Dutandro tablet after dinner', 'Pay the electricity bill', 'Take 1 table spoon husk of Isabgol before sleeping']) assert.equal(isMust({ name }), true, name);
  assert.equal(isMust({ name: 'Morning walk' }), false);
  assert.equal(isMust({ name: 'Take tablet', must: false }), false);
  assert.equal(S.makeHabit({ time: '25:00', area: 'x', must: 'yes' }).must, null);
});

test('goal plan: steps spread over the chosen days and each ends its own stretch', () => {
  const week = { start: '2027-01-04', end: '2027-01-17', days: [1, 3, 5] };
  const p2 = S.planDays(['A', 'B'], week);
  assert.deepEqual(p2.map((x) => x.date), ['2027-01-04', '2027-01-06', '2027-01-08', '2027-01-11', '2027-01-13', '2027-01-15']);
  assert.deepEqual(p2.map((x) => x.step), [0, 0, 0, 1, 1, 1]);
  assert.deepEqual(p2.map((x) => x.last), [false, false, true, false, false, true]);
  const tight = S.planDays(['A', 'B', 'C', 'D'], { start: '2027-01-04', end: '2027-01-05', days: [1, 2] });
  assert.deepEqual(tight.map((x) => x.date), ['2027-01-04', '2027-01-04', '2027-01-05', '2027-01-05']);
  assert.deepEqual(S.planDays(['A'], { start: '2027-01-05', end: '2027-01-04', days: [1] }), []);
  for (let k = 1; k < 9; k++) assert.equal(S.planDays(Array(k).fill('x'), week).filter((x) => x.last).length, k);
});
