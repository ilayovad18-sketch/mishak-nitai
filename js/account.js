// חשבון משתמש: כניסה, הרשמה, פרופיל מהשרת ורישום משחקים לדירוג.
// הסיסמה לא יוצאת מהמכשיר כמו שהיא: שולחים טביעה שלה (SHA-256), והשרת שומר עליה הצפנה נוספת.
import { safeGetStorage, safeSetStorage, setScope, adoptGuestCareers, guestCareers } from './storage.js';
import { rpc, setAuthToken, connect } from './cloud.js';

const SESSION = 'mishak_nitai_session_v1';
const GUEST = 'mishak_nitai_guest_v1';

let session = null; // { token, profile }
const listeners = new Set();
export function onAccount(f) { listeners.add(f); return () => listeners.delete(f); }
function emit() { listeners.forEach((f) => { try { f(session); } catch (e) { /* ignore */ } }); }

export function current() { return session ? session.profile : null; }
export function isAdmin() { return !!(session && session.profile && session.profile.is_admin); }
export function token() { return session ? session.token : null; }
export function signedIn() { return !!session; }
export function chosenGuest() { return !!safeGetStorage(GUEST, false); }

function apply(s) {
  session = s;
  setAuthToken(s ? s.token : null);
  setScope(s && s.profile ? s.profile.id : '');
  if (s) safeSetStorage(SESSION, s); else safeSetStorage(SESSION, null);
  emit();
}

// טעינת חיבור שמור במכשיר, בלי לחכות לשרת
export function restore() {
  const s = safeGetStorage(SESSION, null);
  if (s && typeof s.token === 'string' && s.token.length >= 32 && s.profile && s.profile.id) { apply(s); return true; }
  return false;
}

export const ERR_HE = {
  bad_username: 'שם המשתמש צריך 3 עד 16 תווים: אותיות, ספרות או קו תחתון, בלי רווחים',
  bad_password: 'הסיסמה צריכה לפחות 6 תווים',
  username_taken: 'שם המשתמש הזה כבר תפוס. נסה שם אחר',
  bad_login: 'שם משתמש או סיסמה לא נכונים',
  locked: 'היו יותר מדי ניסיונות. אפשר לנסות שוב בעוד 15 דקות',
  not_signed_in: 'החיבור פג. צריך להתחבר שוב',
  offline: 'אין כאן חיבור לשרת המשחק, אז אפשר לשחק כאורח',
  timeout: 'השרת לא ענה בזמן. נסה שוב',
  no_such_user: 'אין משתמש בשם הזה',
  self: 'אי אפשר לשלוח בקשת חברות לעצמך',
  too_many: 'יש יותר מדי בקשות שממתינות לתשובה',
  too_many_saves: 'אפשר לשמור עד 20 קריירות בחשבון',
  not_yours: 'השמירה הזאת שייכת למשתמש אחר',
  duplicate_match: 'המשחק הזה כבר נספר',
  too_fast: 'המשחק לא נספר לדירוג, כי הוא הגיע מהר מדי אחרי המשחק הקודם',
  too_short: 'המשחק היה קצר מדי כדי להיספר לדירוג',
  bad_score: 'התוצאה לא נראתה תקינה, אז המשחק לא נספר',
  server: 'משהו השתבש בשרת. נסה שוב',
  not_accepting: 'המשתמש הזה לא מקבל כרגע בקשות חברות',
  bad_code: 'הקוד מאפליקציית האימות לא נכון. נסה את הקוד שמופיע עכשיו',
  confirm_needed: 'כדי למחוק צריך לכתוב את המילה מחק',
  already_on: 'האימות הדו-שלבי כבר פעיל',
  no_setup: 'צריך להתחיל את ההגדרה מחדש',
  bad_device: 'המכשיר לא נמצא',
  pending: 'החשבון עוד מחכה לאישור של מנהל המשחק. אחרי האישור אפשר להיכנס',
  blocked: 'החשבון הזה נחסם על ידי מנהל המשחק',
  not_admin: 'רק מנהל המשחק יכול לעשות את זה',
  is_admin: 'אי אפשר לשנות חשבון של מנהל אחר',
  bad_action: 'הפעולה לא מוכרת',
};
export const errText = (e) => ERR_HE[(e && e.message) || e] || ERR_HE.server;

// ---------- טביעת סיסמה ----------
function sha256Fallback(str) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const bytes = Array.from(new TextEncoder().encode(str));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
  let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    const w = new Array(64);
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const t1 = (h + S1 + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const t2 = (S0 + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H = [H[0] + a, H[1] + b, H[2] + c, H[3] + d, H[4] + e, H[5] + f, H[6] + g, H[7] + h].map((x) => x | 0);
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
export async function passPrint(username, password) {
  const s = `mishak-nitai|${String(username).trim().toLowerCase()}|${password}`;
  try {
    if (globalThis.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch (e) { /* fallback */ }
  return sha256Fallback(s);
}

export const USERNAME_RE = /^[A-Za-z0-9_\u05D0-\u05EA]{3,16}$/;

// ---------- פעולות ----------
export async function available() { try { return (await connect()) !== 'none'; } catch (e) { return false; } }

export async function register({ username, password, displayName, country, favoriteTeam, avatar }) {
  if (!USERNAME_RE.test(username || '')) throw new Error('bad_username');
  if (!password || password.length < 6) throw new Error('bad_password');
  const pw = await passPrint(username, password);
  const r = await rpc('nitai_register', { username, password: pw, device: deviceLabel(), display_name: displayName || username, country: country || 'ISR', favorite_team: favoriteTeam || '', avatar: avatar || {} });
  // כשיש מנהל, חשבון חדש מחכה לאישור ולא מתחבר מיד
  if (r && r.pending) return { pending: true, username: r.username || username };
  apply({ token: r.token, profile: r.profile });
  safeSetStorage(GUEST, false);
  return r.profile;
}

export function deviceLabel() {
  const ua = (globalThis.navigator && navigator.userAgent) || '';
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'אנדרואיד' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'מכשיר';
  const br = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'דפדפן';
  return `${br} • ${os}`;
}

// כניסה. אם יש אימות דו-שלבי ולא נשלח קוד, מחזירים { needCode: true }
export async function login(username, password, code = '') {
  if (!username || !password) throw new Error('bad_login');
  const pw = await passPrint(username, password);
  const r = await rpc('nitai_login', { username, password: pw, code: code || '', device: deviceLabel() });
  if (r && r.need_code && !r.error) return { needCode: true };
  if (!r || r.error) throw new Error((r && r.error) || 'bad_login');
  apply({ token: r.token, profile: r.profile });
  safeSetStorage(GUEST, false);
  return r.profile;
}

// אחרי מחיקת חשבון: מנקים את החיבור במכשיר בלי לפנות לשרת
export function forget() { apply(null); safeSetStorage(GUEST, false); }

export function playAsGuest() { safeSetStorage(GUEST, true); apply(null); }

export async function logout() {
  const t = token();
  apply(null);
  safeSetStorage(GUEST, false);
  if (t) { try { await rpc('nitai_logout', { token: t }); } catch (e) { /* ignore */ } }
}

// קריאה לשרת עם החיבור הנוכחי. אם החיבור פג, מנתקים.
export async function call(fn, p = {}) {
  try {
    return await rpc(fn, { ...p, token: token() });
  } catch (e) {
    if (e && ['not_signed_in', 'blocked', 'pending'].includes(e.message) && session) apply(null);
    throw e;
  }
}

export async function refresh() {
  if (!session) return null;
  const prof = await call('nitai_me');
  if (prof && session) { session = { ...session, profile: prof }; safeSetStorage(SESSION, session); emit(); }
  return prof;
}
export function setProfile(prof) { if (session && prof) { if (prof.is_admin === undefined && session.profile) prof = { ...prof, is_admin: session.profile.is_admin, pending_count: session.profile.pending_count }; session = { ...session, profile: prof }; safeSetStorage(SESSION, session); emit(); } }

export function guestCareerCount() { return guestCareers().length; }
export function adoptGuest() { return adoptGuestCareers(); }

function uuid() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) { /* ignore */ }
  const b = new Uint8Array(16);
  try { crypto.getRandomValues(b); } catch (e) { for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); }
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// רישום משחק בשרת. info: { mode, difficulty, myTeam, oppTeam, myStrength, oppStrength, home, cupRound, cupWon }
export async function reportMatch(res, info) {
  if (!session || !res || res.aborted) return null;
  const t = res.team || {}, o = res.oppTeam || {};
  const pens = res.pens ? (info.home ? res.pens : [res.pens[1], res.pens[0]]) : null;
  const payload = {
    match_id: uuid(), mode: info.mode, difficulty: info.difficulty || 'medium',
    my_goals: res.my, opp_goals: res.op, duration_s: Math.max(0, res.realSeconds || 0),
    my_team: info.myTeam || '', opp_team: info.oppTeam || '', my_strength: info.myStrength || 70, opp_strength: info.oppStrength || 70,
    pens,
    stats: {
      possession: t.possession, pass_acc: t.passAcc, shots: t.shots, on_target: t.onTarget, passes: t.passes, tackles: t.tackles, saves: t.saves,
      assists: res.userAssists || 0, opp_shots: o.shots, opp_on_target: o.onTarget, opp_possession: o.possession,
      home: !!info.home, comeback: !!res.comeback, cup_won: !!info.cupWon, cup_round: info.cupRound == null ? null : info.cupRound,
    },
  };
  const r = await call('nitai_record_match', payload);
  if (r && r.profile) setProfile(r.profile);
  return r;
}

// ---------- תוויות ----------
export const DIVISIONS = {
  bronze: { he: 'ארד', color: '#c2773b', icon: '🥉', min: 0 },
  silver: { he: 'כסף', color: '#cbd5e1', icon: '🥈', min: 1000 },
  gold: { he: 'זהב', color: '#facc15', icon: '🥇', min: 1150 },
  platinum: { he: 'פלטינה', color: '#67e8f9', icon: '💠', min: 1300 },
  diamond: { he: 'יהלום', color: '#60a5fa', icon: '💎', min: 1450 },
  elite: { he: 'עילית', color: '#c084fc', icon: '⚜️', min: 1600 },
  champion: { he: 'אלופים', color: '#f97316', icon: '👑', min: 1750 },
};
export const DIV_ORDER = ['bronze', 'silver', 'gold', 'platinum', 'diamond', 'elite', 'champion'];
export function nextDivision(div) { const i = DIV_ORDER.indexOf(div); return i >= 0 && i < DIV_ORDER.length - 1 ? DIV_ORDER[i + 1] : null; }
export const MODE_HE = { quick: 'משחק מהיר', career: 'קריירה', cup: 'גביע עובד', training: 'אימון', ultimate: 'הקבוצה שלי' };
export const COUNTRIES = [
  ['ISR', 'ישראל'], ['USA', 'ארצות הברית'], ['GBR', 'בריטניה'], ['ESP', 'ספרד'], ['ITA', 'איטליה'], ['DEU', 'גרמניה'], ['FRA', 'צרפת'],
  ['NLD', 'הולנד'], ['POR', 'פורטוגל'], ['BRA', 'ברזיל'], ['ARG', 'ארגנטינה'], ['CAN', 'קנדה'], ['AUS', 'אוסטרליה'], ['OTH', 'אחר'],
];
export const countryHe = (c) => (COUNTRIES.find((x) => x[0] === c) || [c, c])[1];
