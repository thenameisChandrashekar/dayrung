// Google login as a full-page trip: to Google and back, with the result after the #.
// Pop-ups are blocked or lost on many phones, and in apps added to the home screen.
const KEY = 'ladder.google';
const MAX_AGE = 15 * 60 * 1000;

const random = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

export function googleUrl(clientId, redirect, { state, nonce }) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
    client_id: clientId, redirect_uri: redirect, response_type: 'id_token', scope: 'openid email profile',
    state, nonce, prompt: 'select_account',
  })}`;
}

function claims(token) {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch {
    return {};
  }
}

/** Reads Google's answer. Null when this is an ordinary visit; accepted only if this browser asked for it. */
export function readAnswer(hash, saved, now = Date.now()) {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  if (!p.has('state') || !(p.has('id_token') || p.has('error'))) return null;
  if (!saved || p.get('state') !== saved.state || now - saved.at > MAX_AGE) return { error: 'mismatch' };
  if (p.has('error')) return { error: p.get('error') };
  return claims(p.get('id_token')).nonce === saved.nonce ? { token: p.get('id_token') } : { error: 'mismatch' };
}

export function goToGoogle(clientId) {
  const trip = { state: random(), nonce: random(), at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(trip));
  location.assign(googleUrl(clientId, location.origin + location.pathname.replace(/index\.html$/, ''), trip));
}

/** Call once at start-up, before anything else reads the address. */
export function returnedFromGoogle() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* treated as no trip */ }
  const answer = readAnswer(location.hash, saved);
  if (!answer) return null;
  localStorage.removeItem(KEY);
  history.replaceState(null, '', location.pathname); // keep the token out of the address and history
  return answer;
}

/** Google refuses to log people in inside the browsers built into other apps. */
export const inAppBrowser = (ua) => /FBAN|FBAV|FB_IAB|Instagram|Line\/|LinkedInApp|Snapchat|Twitter|MicroMessenger|GSA\/|; wv\)/i.test(ua);
