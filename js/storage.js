// שמירה מקומית בטוחה: localStorage עם נפילה לזיכרון פנימי אם האחסון חסום.

export const KEYS = {
  careers: 'champ_soccer_v5',
  settings: 'champ_soccer_settings_v5',
  photos: 'champ_soccer_custom_photos_v1',
  portraits: 'champ_soccer_wiki_portraits_v1',
  logos: 'champ_soccer_club_logos_v2',
};

// כל משתמש מחובר מקבל אזור שמירה משלו במכשיר. אורח משתמש באזור הרגיל.
let SCOPE = '';
export function setScope(id) { SCOPE = id ? String(id).replace(/[^a-zA-Z0-9-]/g, '') : ''; }
export function getScope() { return SCOPE; }
export function scoped(key) { return SCOPE ? `${key}__u_${SCOPE}` : key; }
const CK = () => scoped(KEYS.careers);
// קריירות מהמכשיר שנשמרו לפני הכניסה לחשבון
export function guestCareers() { const l = safeGetStorage(KEYS.careers, []); return Array.isArray(l) ? l : []; }
export function adoptGuestCareers() {
  if (!SCOPE) return 0;
  const mine = safeGetStorage(CK(), []) || [];
  const add = guestCareers().filter((c) => !mine.some((m) => m.id === c.id));
  if (!add.length) return 0;
  safeSetStorage(CK(), mine.concat(add));
  return add.length;
}

const memoryStore = new Map();
let storageOk = null;

function canUse() {
  if (storageOk !== null) return storageOk;
  try {
    const k = '__cs_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    storageOk = true;
  } catch (e) {
    storageOk = false;
  }
  return storageOk;
}

export function safeGetStorage(key, fallback = null) {
  let raw = null;
  if (canUse()) {
    try { raw = localStorage.getItem(key); } catch (e) { raw = null; }
  }
  if (raw == null && memoryStore.has(key)) raw = memoryStore.get(key);
  if (raw == null) return fallback;
  try { return JSON.parse(raw); } catch (e) { return fallback; }
}

export function safeSetStorage(key, value) {
  const raw = JSON.stringify(value);
  memoryStore.set(key, raw);
  if (!canUse()) return false;
  try {
    localStorage.setItem(key, raw);
    return true;
  } catch (e) {
    return false;
  }
}

export function isPersistent() { return canUse(); }

// ---- הגדרות ----
export const DEFAULT_SETTINGS = {
  controlMode: 'auto', // auto | desktop | mobile
  joystickSide: 'left', // left | right
  touchSize: 'normal', // normal | large
  sound: true,
  commentary: true,
  difficulty: 'medium',
  quality: 'auto', // auto | high | low
  camera: 'broadcast', // broadcast | far | close
  ceremony: true,
  bigText: false,
  contrast: false,
  reduceMotion: false,
  apiKey: '',
};

export function loadSettings() {
  return { ...DEFAULT_SETTINGS, ...(safeGetStorage(KEYS.settings, {}) || {}) };
}
export function saveSettings(s) { safeSetStorage(KEYS.settings, s); }

// ---- קריירות ----
// דחיסה: שחקנים נשמרים כמערכים בלי שמות שדות (כ-110 קבוצות אמיתיות = הרבה שחקנים)
const PK = ['id', 'name', 'pos', 'ovr', 'pot', 'age', 'nation', 'stats', 'styles', 'num', 'club', 'valueM', 'salaryM', 'skin', 'hair', 'hairColor', 'youth', 'stamina', 'real'];
function packPlayer(p) {
  const row = PK.map((k) => (p[k] === undefined ? null : p[k]));
  const extra = {};
  let has = false;
  for (const k of Object.keys(p)) if (!PK.includes(k)) { extra[k] = p[k]; has = true; }
  if (has) row.push(extra);
  return row;
}
function unpackPlayer(row) {
  if (!Array.isArray(row)) return row;
  const p = {};
  PK.forEach((k, i) => { if (row[i] !== null) p[k] = row[i]; });
  if (row.length > PK.length) Object.assign(p, row[PK.length]);
  return p;
}
export function packCareer(c) {
  if (!c || !c.clubs || c.packed) return c;
  const clubs = {};
  for (const [n, club] of Object.entries(c.clubs)) clubs[n] = { ...club, players: club.players.map(packPlayer), academy: (club.academy || []).map(packPlayer) };
  return { ...c, clubs, packed: 1 };
}
export function unpackCareer(c) {
  if (!c || !c.packed) return c;
  for (const club of Object.values(c.clubs)) { club.players = club.players.map(unpackPlayer); club.academy = (club.academy || []).map(unpackPlayer); }
  delete c.packed;
  return c;
}

export function countCareers() {
  const list = safeGetStorage(CK(), []);
  return Array.isArray(list) ? list.length : 0;
}

export function loadCareers() {
  const list = safeGetStorage(CK(), null);
  if (Array.isArray(list)) {
    const out = [];
    for (const c of list) { try { out.push(unpackCareer(c)); } catch (e) { const b = c && backupOf(c.id); if (b) out.push(b); } }
    return out;
  }
  // הרשימה נפגמה: משחזרים מהגיבויים
  const bk = safeGetStorage(BK(), {}) || {};
  return Object.values(bk).map((c) => { try { return unpackCareer(c); } catch (e) { return null; } }).filter(Boolean);
}

// שמירה עם גיבוי: הגרסה הקודמת של הקריירה נשמרת בצד, כדי לשחזר אם משהו השתבש
const BK = () => CK() + '_bak';
let lastSave = { at: 0, ok: true, error: '' };
export function lastSaveInfo() { return { ...lastSave }; }
export function saveCareer(career) {
  const list = safeGetStorage(CK(), []) || [];
  const copy = packCareer(JSON.parse(JSON.stringify(career)));
  if (copy.match) { copy.match.running = false; copy.match.paused = false; }
  copy.savedAt = Date.now();
  const i = list.findIndex((c) => c.id === copy.id);
  if (i >= 0) {
    const prev = list[i];
    // גיבוי לגרסה הקודמת, לכל היותר פעם בשתי דקות כדי שיהיה לאן לחזור
    const bk = safeGetStorage(BK(), {}) || {};
    if (!bk[copy.id] || copy.savedAt - (bk[copy.id].savedAt || 0) > 120000) { bk[copy.id] = prev; if (!safeSetStorage(BK(), bk)) safeSetStorage(BK(), { [copy.id]: prev }); }
    list[i] = copy;
  } else list.push(copy);
  let ok = safeSetStorage(CK(), list);
  if (!ok && canUse()) {
    // אין מקום: מפנים את הגיבויים ומנסים שוב
    try { localStorage.removeItem(BK()); } catch (e) { /* ignore */ }
    ok = safeSetStorage(CK(), list);
  }
  lastSave = { at: copy.savedAt, ok, error: ok ? '' : canUse() ? 'full' : 'blocked' };
  return ok;
}
export function backupOf(id) { const bk = safeGetStorage(BK(), {}) || {}; return bk[id] ? unpackCareer(bk[id]) : null; }
export function restoreBackup(id) {
  const b = backupOf(id);
  if (!b) return false;
  const list = (safeGetStorage(CK(), []) || []).filter((c) => c.id !== id);
  list.push(packCareer(JSON.parse(JSON.stringify(b))));
  return safeSetStorage(CK(), list);
}

export function deleteCareer(id) {
  safeSetStorage(CK(), (safeGetStorage(CK(), []) || []).filter((c) => c.id !== id));
  const bk = safeGetStorage(BK(), {}) || {};
  if (bk[id]) { delete bk[id]; safeSetStorage(BK(), bk); }
}

// ---- תמונות ----
export function loadPhotos() { return safeGetStorage(KEYS.photos, {}) || {}; }
export function savePhoto(name, dataUrl) {
  const p = loadPhotos();
  if (dataUrl) p[name] = dataUrl; else delete p[name];
  safeSetStorage(KEYS.photos, p);
}

export function cacheGet(key, name) {
  const m = safeGetStorage(key, {}) || {};
  return m[name] || null;
}
export function cacheSet(key, name, val) {
  const m = safeGetStorage(key, {}) || {};
  m[name] = val;
  safeSetStorage(key, m);
}
