// Pure rules for combining this device's notes with the copy in the account.
// `shadow` is what both sides last agreed on, so a difference from it is a real edit.
import { makeGoal, makeHabit, makeTask } from './store.js';

const MAKE = { tasks: makeTask, habits: makeHabit, goals: makeGoal };

/** JSON with sorted keys, so equal records always compare equal. */
export const canon = (v) => JSON.stringify(v, (_, x) =>
  x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x);
const same = (a, b) => canon(a) === canon(b);

export function toRecords(state) {
  const out = {};
  for (const kind of Object.keys(MAKE)) for (const x of state[kind]) out[`${kind}:${x.id}`] = x;
  return out;
}

export function fromRecords(records) {
  const out = { tasks: [], habits: [], goals: [] };
  for (const [key, x] of Object.entries(records)) out[key.slice(0, key.indexOf(':'))]?.push(x);
  return out;
}

export function cleanRecord(key, raw) {
  const kind = key.slice(0, key.indexOf(':'));
  return MAKE[kind] ? MAKE[kind]({ ...raw, id: key.slice(kind.length + 1) }) : null;
}

/** Field by field: this device wins where it made a change, otherwise the account does. */
function merge3(base, local, remote) {
  const out = { ...remote };
  for (const f of Object.keys(local)) if (f !== 'log' && !same(local[f], base[f])) out[f] = local[f];
  if (local.log) { // habit ticks merge day by day
    out.log = { ...remote.log };
    for (const d of new Set([...Object.keys(local.log), ...Object.keys(base.log || {})])) {
      if (!!local.log[d] === !!base.log?.[d]) continue;
      if (local.log[d]) out.log[d] = 1; else delete out.log[d];
    }
  }
  return out;
}

/** Apply changes from the account. `changes` is [key, record or null when deleted]. */
export function applyRemote(local, shadow, changes) {
  const nextLocal = { ...local };
  const nextShadow = { ...shadow };
  for (const [key, raw] of changes) {
    const base = shadow[key];
    const mine = local[key];
    if (raw === null) {
      delete nextShadow[key];
      if (mine && base && same(mine, base)) delete nextLocal[key]; // an edit here outlives a delete there
      continue;
    }
    const theirs = cleanRecord(key, raw);
    if (!theirs) continue;
    nextShadow[key] = theirs;
    if (!mine) {
      if (!base || !same(theirs, base)) nextLocal[key] = theirs; // unless deleted here and untouched there
    } else if (!base) {
      nextLocal[key] = mine.log ? { ...theirs, log: { ...mine.log, ...theirs.log } } : theirs;
    } else nextLocal[key] = merge3(base, mine, theirs);
  }
  return { local: nextLocal, shadow: nextShadow };
}

/** What still has to be sent: [key, record or null for a deletion]. */
export function outgoing(local, shadow) {
  const out = [];
  for (const [key, x] of Object.entries(local)) if (!shadow[key] || !same(x, shadow[key])) out.push([key, x]);
  for (const key of Object.keys(shadow)) if (!local[key]) out.push([key, null]);
  return out;
}
