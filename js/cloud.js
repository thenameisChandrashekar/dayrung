// Sign-in and backup. The Firebase library loads only when someone signs in.
import config from './firebase-config.js';
import * as S from './store.js';
import { goToGoogle, returnedFromGoogle } from './google.js';
import { applyRemote, canon, fromRecords, outgoing, toRecords } from './merge.js';

const META = 'ladder.sync';
const OVERLAP = 120; // seconds re-read each time, so a slow write from another device is not missed

export const available = !!config;
const answer = available ? returnedFromGoogle() : null; // set when this visit is the trip back from Google
// status: out, busy, saved, offline, error, expired
export const account = { user: null, status: available ? 'out' : 'off', profile: null, savedAt: null };
const PROFILE = 'ladder.profile'; // shown straight away on the next visit, before the login is confirmed
let fb, auth, db, onChange = () => {}, timer, lastSync = 0, running = null, again = false;

function setProfile(user) {
  if (!user) {
    account.profile = null;
    account.savedAt = null;
    localStorage.removeItem(PROFILE);
    return;
  }
  account.profile = {
    name: user.displayName || '',
    email: user.email || '',
    photo: user.photoURL || '',
    since: user.metadata.creationTime || '',
    google: user.providerData.some((p) => p.providerId === 'google.com'),
  };
  storeProfile();
}
const storeProfile = () => {
  try { localStorage.setItem(PROFILE, JSON.stringify({ ...account.profile, savedAt: account.savedAt })); } catch { /* only a cache */ }
};
const setStatus = (s) => { account.status = s; onChange(false); };

function readMeta() {
  try { return JSON.parse(localStorage.getItem(META)) || {}; } catch { return {}; }
}
const writeMeta = (m) => localStorage.setItem(META, JSON.stringify(m));

export function start(callback, onLogin) {
  onChange = callback;
  if (!available) return;
  if (answer) finishGoogle().then(() => onLogin(null), (e) => onLogin(e));
  if (readMeta().uid) {
    account.status = 'busy';
    try {
      const { savedAt = null, ...profile } = JSON.parse(localStorage.getItem(PROFILE)) || {};
      if (profile.email) Object.assign(account, { profile, savedAt });
    } catch { /* it will be fetched again */ }
    onChange(false);
  }
  if (readMeta().uid) connect().catch(() => setStatus('offline'));
  addEventListener('online', () => sync());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (timer) sync(); } else if (Date.now() - lastSync > 20000) sync();
  });
  setInterval(() => { if (!document.hidden) sync(); }, 120000);
}

let connecting;
export function connect() {
  connecting ??= (async () => {
    fb = await import('./vendor/firebase.js');
    const app = fb.initializeApp(config);
    auth = fb.initializeAuth(app, {
      persistence: [fb.indexedDBLocalPersistence, fb.browserLocalPersistence],
    });
    db = fb.getFirestore(app);
    if (config.emulator) {
      fb.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      fb.connectFirestoreEmulator(db, '127.0.0.1', 8088);
    }
    fb.onAuthStateChanged(auth, (user) => {
      account.user = user;
      setProfile(user);
      if (!user) return setStatus(readMeta().uid ? 'expired' : 'out');
      claimDevice(user.uid);
      sync();
    });
    await auth.authStateReady();
  })().catch((e) => { connecting = null; throw e; });
  return connecting;
}

/** If someone else's notes are on this device, set them aside rather than mixing accounts. */
function claimDevice(uid) {
  const meta = readMeta();
  if (meta.uid === uid) return;
  if (meta.uid) {
    localStorage.setItem(`ladder.aside.${meta.uid}`, JSON.stringify({ meta, state: S.state }));
    const { theme } = S.state;
    const aside = JSON.parse(localStorage.getItem(`ladder.aside.${uid}`) || 'null');
    S.replaceState(aside ? aside.state : { theme });
    localStorage.removeItem(`ladder.aside.${uid}`);
    writeMeta(aside ? aside.meta : { uid, cursor: 0, shadow: {} });
  } else writeMeta({ uid, cursor: 0, shadow: {} });
  S.save();
  onChange(true);
}

export function soon() {
  if (!account.user) return;
  clearTimeout(timer);
  timer = setTimeout(sync, 1500);
}

export function sync() {
  if (!account.user) return Promise.resolve(false);
  clearTimeout(timer);
  timer = null;
  if (running) { again = true; return running; }
  setStatus('busy');
  const job = () => syncOnce(account.user.uid);
  running = (navigator.locks ? navigator.locks.request('ladder-sync', job) : job())
    .then(() => { lastSync = Date.now(); account.savedAt = lastSync; if (account.profile) storeProfile(); setStatus('saved'); return true; })
    .catch((e) => {
      console.warn('Backup failed', e);
      setStatus(navigator.onLine && /permission|unauth|quota|exhausted|argument/.test(e.code || '') ? 'error' : 'offline');
      return false;
    })
    .finally(() => { running = null; if (again) { again = false; soon(); } });
  return running;
}

async function syncOnce(uid) {
  const items = fb.collection(db, 'users', uid, 'items');

  // 1. Fetch what changed since last time
  const { cursor = 0 } = readMeta();
  let from = new fb.Timestamp(Math.max(0, cursor - OVERLAP), 0);
  let newest = cursor;
  let last = null;
  const changes = [];
  for (;;) {
    const page = await fb.getDocs(fb.query(items, fb.where('updated', '>', from), fb.orderBy('updated'),
      ...(last ? [fb.startAfter(last)] : []), fb.limit(500)));
    for (const d of page.docs) {
      const { key, data, updated } = d.data();
      changes.push([key, data === null ? null : JSON.parse(data)]);
      newest = Math.max(newest, updated.seconds);
    }
    if (page.size < 500) break;
    last = page.docs[page.docs.length - 1];
  }
  if (account.user?.uid !== uid) return;

  // 2. Combine. Everything here is synchronous, so no edit can slip in between.
  if (S.saved) S.load(); // another tab may have written since
  const meta = readMeta();
  if (meta.uid !== uid) return;
  const before = toRecords(S.state);
  const merged = applyRemote(before, meta.shadow || {}, changes);
  if (canon(merged.local) !== canon(before)) {
    S.replaceState({ ...fromRecords(merged.local), theme: S.state.theme });
    if (!S.save()) throw new Error('This device could not save');
    onChange(true);
  }
  writeMeta({ uid, cursor: newest, shadow: merged.shadow });

  // 3. Send what is new here
  const pending = outgoing(toRecords(S.state), merged.shadow).map(([key, x]) => [key, x && canon(x)]);
  for (let i = 0; i < pending.length; i += 400) {
    const part = pending.slice(i, i + 400);
    const batch = fb.writeBatch(db);
    for (const [key, data] of part) batch.set(fb.doc(items, encodeURIComponent(key)), { key, data, updated: fb.serverTimestamp() });
    await batch.commit();
    const now = readMeta();
    if (now.uid !== uid) return;
    for (const [key, data] of part) if (data === null) delete now.shadow[key]; else now.shadow[key] = JSON.parse(data);
    writeMeta(now);
  }
}

// ---------- Signing in and out ----------

async function finishGoogle() {
  if (answer.error) throw { code: `google/${answer.error}` };
  setStatus('busy');
  try {
    await connect();
    await fb.signInWithCredential(auth, fb.GoogleAuthProvider.credential(answer.token));
  } catch (e) {
    if (!account.user) setStatus(readMeta().uid ? 'expired' : 'out');
    throw e;
  }
}

const MESSAGES = {
  'auth/invalid-credential': 'That email and password do not match. If you signed up with Google, use the Google button.',
  'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'There is no account with that email yet. Create one instead.',
  'auth/email-already-in-use': 'That email already has an account. Log in instead, or use Google if you signed up that way.',
  'auth/invalid-email': 'Check the email address.',
  'auth/missing-password': 'Enter a password.',
  'auth/weak-password': 'Use a password with at least 6 characters.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, or reset your password.',
  'auth/network-request-failed': 'You seem to be offline. Connect and try again.',
  'google/access_denied': 'Google login was cancelled. You can try again, or use email and password.',
  'google/mismatch': 'That Google login took too long or started in a different browser. Try again from here.',
  'auth/unauthorized-domain': 'Google login is not switched on for this web address yet.',
};
export const explain = (e) => MESSAGES[e.code] || `Logging in did not work. Try again in a minute. (${e.code || 'unknown problem'})`;

export const google = () => goToGoogle(config.googleClientId);
export const signIn = (email, password) => fb.signInWithEmailAndPassword(auth, email, password);
export async function signUp(email, password) {
  const { user } = await fb.createUserWithEmailAndPassword(auth, email, password);
  fb.sendEmailVerification(user).catch(() => {});
}
export async function rename(name) {
  await fb.updateProfile(account.user, { displayName: name });
  setProfile(account.user);
  onChange(false);
}
export const resetPassword = (email) => fb.sendPasswordResetEmail(auth, email).catch((e) => {
  if (e.code !== 'auth/user-not-found') throw e;
});

/** Leaves the device clean, but only once everything is safely in the account. */
export async function signOut() {
  if (running) await running;
  if (!(await sync()) || outgoing(toRecords(S.state), readMeta().shadow || {}).length) return false;
  await fb.signOut(auth);
  localStorage.removeItem(META);
  S.replaceState({ theme: S.state.theme });
  S.save();
  account.user = null;
  setProfile(null);
  account.status = 'out';
  onChange(true);
  return true;
}
