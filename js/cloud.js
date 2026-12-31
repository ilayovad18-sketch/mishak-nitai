// שמירה בענן ל"משחק ניתאי" בפרויקט Supabase נפרד שמשמש רק את המשחק.
// כל מכשיר מקבל קוד סנכרון סודי. עם אותו קוד אפשר לראות את אותן קריירות במחשב ובטלפון.
// שתי דרכים להגיע לענן:
//   1. ישירות (REST) כשהמשחק רץ מכתובת משלו, למשל מהמאגר ב-GitHub.
//   2. דרך החיבור ל-Supabase בחשבון Claude של מי שמשחק, כשהמשחק פתוח כדף ב-claude.ai (שם הדפדפן חוסם פניות ישירות).
// אם שתיהן לא זמינות, המשחק ממשיך לשמור רק בדפדפן.
import { safeGetStorage, safeSetStorage, packCareer, unpackCareer } from './storage.js';

const PROJECT = 'wzdkhzhrzecodypjlivi';
const API = 'https://wzdkhzhrzecodypjlivi.supabase.co/rest/v1';
const PUBLISHABLE = 'sb_publishable_fCN_nJmuHkbGr_hjOd8-dw_lco9voZe';
const KEY_STORE = 'mishak_nitai_sync_key_v1';
const NAME_STORE = 'mishak_nitai_profile_name_v1';

let transport = null; // 'rest' | 'mcp' | 'none'
let mcpNs = null;
let profileId = null;
let status = { state: 'idle', at: 0, error: '' };
const listeners = new Set();
function setStatus(s) { status = { ...status, ...s }; listeners.forEach((f) => { try { f(status); } catch (e) { /* ignore */ } }); }
export function onCloudStatus(f) { listeners.add(f); f(status); return () => listeners.delete(f); }
export function cloudStatus() { return status; }

function randomKey() {
  const a = new Uint8Array(18);
  try { crypto.getRandomValues(a); } catch (e) { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); }
  return 'NITAI-' + Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
}
export function syncKey() {
  let k = safeGetStorage(KEY_STORE, null);
  if (!k || typeof k !== 'string' || k.length < 24) { k = randomKey(); safeSetStorage(KEY_STORE, k); }
  return k;
}
export function setSyncKey(k) {
  const v = String(k || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!/^NITAI-[0-9A-F]{24,64}$/.test(v)) return false;
  safeSetStorage(KEY_STORE, v);
  profileId = null;
  return true;
}
export function profileName() { return safeGetStorage(NAME_STORE, '') || ''; }
export function setProfileName(n) { safeSetStorage(NAME_STORE, String(n || '').slice(0, 30)); }

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

// ---------- REST ----------
function headers(extra = {}) {
  return { apikey: PUBLISHABLE, 'x-nitai-key': syncKey(), 'Content-Type': 'application/json', ...extra };
}
async function rest(path, opts = {}) {
  const r = await withTimeout(fetch(API + path, { ...opts, headers: headers(opts.headers || {}) }), 12000);
  if (!r.ok) throw new Error('rest ' + r.status);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

// ---------- דרך החיבור ל-Supabase ----------
function dq(s) {
  const str = String(s == null ? '' : s);
  let tag;
  do { tag = 'nz' + Math.random().toString(36).slice(2, 8); } while (str.includes(tag));
  return `$${tag}$${str}$${tag}$`;
}
function parseSqlResult(res) {
  let text = '';
  const p = res && res.payload;
  if (typeof p === 'string') text = p;
  else if (p && typeof p.result === 'string') text = p.result;
  else if (Array.isArray(p)) return p;
  else if (res && Array.isArray(res.content)) text = res.content.map((c) => c.text || '').join('\n');
  const inner = text.match(/<untrusted-data-[^>]*>\s*([\s\S]*?)\s*<\/untrusted-data-/);
  const body = inner ? inner[1] : text;
  const i = body.indexOf('[');
  if (i < 0) return [];
  return JSON.parse(body.slice(i, body.lastIndexOf(']') + 1));
}
async function sql(query) {
  const res = await withTimeout(mcpNs.callTool('Supabase', 'execute_sql', { project_id: PROJECT, query }), 30000);
  return parseSqlResult(res);
}

// ---------- פונקציות השרת של מערכת המשתמשים ----------
// כל הפעולות של משתמש מחובר עוברות דרך פונקציות במסד שבודקות את המשתמש ואת הנתונים.
let authToken = null;
export function setAuthToken(t) { authToken = t || null; }
function sqlErrorOf(x) {
  let text = '';
  if (typeof x === 'string') text = x;
  else if (x && x.message) text = x.message;
  else if (x && x.isError && Array.isArray(x.content)) text = x.content.map((c) => c.text || '').join(' ');
  else if (x && x.payload && typeof x.payload === 'object' && x.payload.error) text = JSON.stringify(x.payload.error);
  else if (x && x.error) text = typeof x.error === 'string' ? x.error : JSON.stringify(x.error);
  if (!text) return '';
  const m = text.match(/P0001:\s*([a-z_]+)/) || text.match(/ERROR:\s*([a-z_]+)\b/);
  return m ? m[1] : (/timeout/i.test(text) ? 'timeout' : 'server');
}
export async function rpc(fn, p = {}) {
  if (!/^nitai_[a-z0-9_]+$/.test(fn)) throw new Error('bad_fn');
  const t = await connect();
  if (t === 'none') throw new Error('offline');
  if (t === 'rest') {
    const r = await withTimeout(fetch(API + '/rpc/' + fn, { method: 'POST', headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' }, body: JSON.stringify({ p }) }), 15000);
    const txt = await r.text();
    let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { j = null; }
    if (!r.ok) throw new Error((j && (/^[a-z_]+$/.test(j.message || '') ? j.message : sqlErrorOf(j.message || ''))) || 'server');
    return j;
  }
  let res;
  try {
    res = await withTimeout(mcpNs.callTool('Supabase', 'execute_sql', { project_id: PROJECT, query: `select public.${fn}(${dq(JSON.stringify(p))}::jsonb) as r;` }), 30000);
  } catch (e) { throw new Error(sqlErrorOf(e) || 'server'); }
  if (res && res.isError) throw new Error(sqlErrorOf(res));
  let rows;
  try { rows = parseSqlResult(res); } catch (e) { throw new Error(sqlErrorOf(res) || 'server'); }
  if (!rows.length) { const er = sqlErrorOf(res); if (er && er !== 'server') throw new Error(er); }
  const v = rows[0] ? rows[0].r : null;
  return typeof v === 'string' ? JSON.parse(v) : v;
}

// ---------- בחירת דרך ----------
export async function connect() {
  if (transport && transport !== 'none') return transport;
  setStatus({ state: 'connecting' });
  try {
    // בדיקה קלה מול פונקציה ציבורית של המשחק, שלא תלויה בטבלה מסוימת
    const r = await withTimeout(fetch(API + '/rpc/nitai_leaderboard', { method: 'POST', headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: { kind: 'global', limit: 5 } }) }), 8000);
    if (!r.ok) throw new Error('rest ' + r.status);
    transport = 'rest';
  } catch (e) {
    try {
      const use = window.claude && window.claude.use;
      mcpNs = use ? await withTimeout(use.call(window.claude, 'mcp'), 9000) : null;
    } catch (e2) { mcpNs = null; }
    transport = mcpNs ? 'mcp' : 'none';
  }
  setStatus({ state: transport === 'none' ? 'offline' : 'ready', via: transport });
  return transport;
}

async function ensureProfile() {
  if (profileId) return profileId;
  const key = syncKey();
  const name = profileName() || 'שחקן';
  if (transport === 'rest') {
    let rows = await rest(`/profiles?select=id&sync_key=eq.${encodeURIComponent(key)}`);
    if (!rows.length) rows = await rest('/profiles', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ sync_key: key, name }) });
    profileId = rows[0].id;
  } else {
    const rows = await sql(`insert into public.profiles (sync_key, name) values (${dq(key)}, ${dq(name)}) on conflict (sync_key) do update set updated_at = now() returning id;`);
    profileId = rows[0].id;
  }
  return profileId;
}

// ---------- פעולות ----------
export async function pushCareer(career) {
  if (!career || career.quick) return false;
  try {
    if ((await connect()) === 'none') return false;
    setStatus({ state: 'saving' });
    if (authToken) {
      const packedA = packCareer(JSON.parse(JSON.stringify(career)));
      await rpc('nitai_save_career', { token: authToken, id: career.id, mode: career.ultimate ? 'ultimate' : career.mode, club: career.club, player_name: career.name, season: career.season || 1, data: packedA });
      setStatus({ state: 'saved', at: Date.now(), error: '' });
      return true;
    }
    const pid = await ensureProfile();
    const packed = packCareer(JSON.parse(JSON.stringify(career)));
    const row = { id: career.id, profile_id: pid, mode: career.ultimate ? 'ultimate' : career.mode, club: career.club, player_name: career.name, season: career.season || 1, data: packed, saved_at: new Date().toISOString() };
    if (transport === 'rest') {
      await rest('/saves?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(row) });
    } else {
      await sql(`insert into public.saves (id, profile_id, mode, club, player_name, season, data, saved_at)
        select ${dq(row.id)}, p.id, ${dq(row.mode)}, ${dq(row.club)}, ${dq(row.player_name)}, ${Number(row.season) | 0}, ${dq(JSON.stringify(packed))}::jsonb, now()
        from public.profiles p where p.sync_key = ${dq(syncKey())}
        on conflict (id) do update set mode = excluded.mode, club = excluded.club, player_name = excluded.player_name, season = excluded.season, data = excluded.data, saved_at = now()
        where public.saves.profile_id = excluded.profile_id;`);
    }
    setStatus({ state: 'saved', at: Date.now(), error: '' });
    return true;
  } catch (e) {
    setStatus({ state: 'error', error: String(e && e.message || e) });
    return false;
  }
}

export async function listCloud() {
  if ((await connect()) === 'none') return null;
  if (authToken) return rpc('nitai_list_saves', { token: authToken });
  await ensureProfile();
  if (transport === 'rest') return rest('/saves?select=id,mode,club,player_name,season,saved_at&order=saved_at.desc');
  return sql(`select s.id, s.mode, s.club, s.player_name, s.season, s.saved_at from public.saves s join public.profiles p on p.id = s.profile_id where p.sync_key = ${dq(syncKey())} order by s.saved_at desc;`);
}

export async function pullCareer(id) {
  if ((await connect()) === 'none') return null;
  if (authToken) { const r = await rpc('nitai_load_save', { token: authToken, id }); return r && r.data ? unpackCareer(typeof r.data === 'string' ? JSON.parse(r.data) : r.data) : null; }
  let rows;
  if (transport === 'rest') rows = await rest(`/saves?select=data&id=eq.${encodeURIComponent(id)}`);
  else rows = await sql(`select s.data from public.saves s join public.profiles p on p.id = s.profile_id where p.sync_key = ${dq(syncKey())} and s.id = ${dq(id)};`);
  if (!rows || !rows.length) return null;
  const d = typeof rows[0].data === 'string' ? JSON.parse(rows[0].data) : rows[0].data;
  return unpackCareer(d);
}

export async function deleteCloud(id) {
  if ((await connect()) === 'none') return false;
  if (authToken) { await rpc('nitai_delete_save', { token: authToken, id }); return true; }
  if (transport === 'rest') await rest(`/saves?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  else await sql(`delete from public.saves s using public.profiles p where p.id = s.profile_id and p.sync_key = ${dq(syncKey())} and s.id = ${dq(id)};`);
  return true;
}

// ביטול גיבוי שמחכה, כשהקריירה נמחקת
export function cancelBackup(id) { if (pending && pending.id === id) { pending = null; if (timer) { clearTimeout(timer); timer = null; } } }

// גיבוי אוטומטי: לכל היותר פעם בדקה וחצי, ומיד בסוף משחק
let pending = null, timer = null, lastPush = 0;
export function queueBackup(career, now = false) {
  if (!career || career.quick) return;
  pending = career;
  if (timer) clearTimeout(timer);
  const wait = now ? 200 : Math.max(2000, 90000 - (Date.now() - lastPush));
  timer = setTimeout(async () => { timer = null; const c = pending; pending = null; lastPush = Date.now(); await pushCareer(c); }, wait);
}
