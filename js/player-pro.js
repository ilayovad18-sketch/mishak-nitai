// קריירת שחקן: משימות למשחק ולעונה, כסף לשחקן, וחנות לשיפור עצמי ולציוד.
// הכסף נשמר באלפי אירו (K), כל הנתונים בתוך הקריירה עצמה, כך שהם נשמרים במכשיר ובענן עם השמירה הרגילה.
import { clamp } from './util.js';

const ATT = ['ST', 'LW', 'RW', 'CAM'], MID = ['CM', 'CDM'], DEF = ['CB', 'LB', 'RB'];
const role = (pos) => (pos === 'GK' ? 'gk' : ATT.includes(pos) ? 'att' : MID.includes(pos) ? 'mid' : DEF.includes(pos) ? 'def' : 'mid');

export function kFmt(k) { return '€' + Math.round(k).toLocaleString('en-US') + 'K'; }

// משימות למשחק: נבחרות לפי העמדה ולפי מה שכבר הושלם
const MATCH_POOL = {
  att: [['goal', 'תבקיע שער', 18], ['brace', 'צמד: שני שערים', 40], ['assist', 'תבשל שער', 12], ['r75', 'ציון 7.5 ומעלה', 12], ['win', 'ניצחון', 8]],
  mid: [['assist', 'תבשל שער', 15], ['r75', 'ציון 7.5 ומעלה', 12], ['goal', 'תבקיע שער', 22], ['win', 'ניצחון', 8], ['r85', 'ציון 8.5 ומעלה', 28]],
  def: [['clean', 'שער נקי', 15], ['win', 'ניצחון', 8], ['r75', 'ציון 7.5 ומעלה', 12], ['assist', 'תבשל שער', 22], ['goal', 'תבקיע שער', 35]],
  gk: [['clean', 'שער נקי', 20], ['win', 'ניצחון', 8], ['r75', 'ציון 7.5 ומעלה', 12], ['r85', 'ציון 8.5 ומעלה', 28]],
};
function matchOk(kind, m) {
  if (kind === 'goal') return m.goals >= 1;
  if (kind === 'brace') return m.goals >= 2;
  if (kind === 'assist') return m.assists >= 1;
  if (kind === 'r75') return m.rating >= 7.5;
  if (kind === 'r85') return m.rating >= 8.5;
  if (kind === 'win') return m.res === 'W';
  if (kind === 'clean') return m.conceded === 0;
  return false;
}
function seasonMissions(pos) {
  const r = role(pos);
  const goals = { att: 12, mid: 6, def: 2, gk: 0 }[r], assists = { att: 6, mid: 8, def: 3, gk: 0 }[r];
  const list = [];
  if (goals) list.push({ id: 'sg', kind: 'goals', label: `${goals} שערים בעונה`, target: goals, reward: goals >= 10 ? 180 : 120 });
  if (assists) list.push({ id: 'sa', kind: 'assists', label: `${assists} בישולים בעונה`, target: assists, reward: 120 });
  if (r === 'def' || r === 'gk') list.push({ id: 'sc', kind: 'cleans', label: '8 שערים נקיים בעונה', target: 8, reward: 140 });
  list.push({ id: 'sp', kind: 'apps', label: '20 הופעות בעונה', target: 20, reward: 90 });
  list.push({ id: 'sr', kind: 'avg', label: 'ממוצע ציונים 7.2 ומעלה (אחרי 10 משחקים)', target: 7.2, reward: 160 });
  return list.map((m) => ({ ...m, progress: 0, done: false }));
}

export function ensurePro(career) {
  if (career.mode !== 'player') return null;
  if (!career.pro) career.pro = { cash: 40, earned: 0, match: null, season: null, seasonNo: null, cleans: 0, apps: 0, owned: { boots: ['base'], gloves: ['none'] }, equipped: { boots: 'base', gloves: 'none' }, trained: 0, log: [] };
  const pro = career.pro;
  const me = userOf(career);
  if (me && (!pro.season || pro.seasonNo !== career.season)) { pro.season = seasonMissions(me.pos); pro.seasonNo = career.season; pro.cleans = 0; pro.apps = 0; pro.sGoals = 0; pro.sAssists = 0; pro.sRatings = 0; }
  if (me && !pro.match) pro.match = pickMatchMissions(me.pos);
  return pro;
}
function userOf(career) { const c = career.clubs[career.club]; return c && c.players.find((p) => p.id === career.userPlayerId); }
function pickMatchMissions(pos) {
  const pool = MATCH_POOL[role(pos)].slice();
  const out = [];
  while (out.length < 3 && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out.map(([kind, label, reward]) => ({ kind, label, reward }));
}

// אחרי כל משחק של השחקן: שכר, בונוסים ומשימות
export function payAfterMatch(career, m) {
  const pro = ensurePro(career);
  if (!pro) return [];
  const notes = [];
  const salaryK = 8 + Math.sqrt((career.playerContract && career.playerContract.salaryM) || 0.5) * 10;
  let total = salaryK;
  const parts = [`שכר ${kFmt(salaryK)}`];
  if (m.played) {
    if (m.goals) { total += m.goals * 10; parts.push(`שערים ${kFmt(m.goals * 10)}`); }
    if (m.assists) { total += m.assists * 6; parts.push(`בישולים ${kFmt(m.assists * 6)}`); }
    if (m.rating >= 8) { total += 8; parts.push(`ציון גבוה ${kFmt(8)}`); }
    if (m.res === 'W') { total += 4; parts.push(`ניצחון ${kFmt(4)}`); }
    // משימות המשחק
    for (const ms of pro.match || []) if (matchOk(ms.kind, m)) { total += ms.reward; notes.push(`✅ משימה: ${ms.label} (+${kFmt(ms.reward)})`); }
    // משימות העונה
    pro.apps++;
    if (m.conceded === 0) pro.cleans++;
    pro.sGoals = (pro.sGoals || 0) + (m.goals || 0); pro.sAssists = (pro.sAssists || 0) + (m.assists || 0); pro.sRatings = (pro.sRatings || 0) + (m.rating || 0);
    const avg = pro.apps ? pro.sRatings / pro.apps : 0;
    for (const s of pro.season || []) {
      if (s.done) continue;
      s.progress = s.kind === 'goals' ? pro.sGoals : s.kind === 'assists' ? pro.sAssists : s.kind === 'cleans' ? pro.cleans : s.kind === 'apps' ? pro.apps : Math.round(avg * 10) / 10;
      const ok = s.kind === 'avg' ? pro.apps >= 10 && avg >= s.target : s.progress >= s.target;
      if (ok) { s.done = true; total += s.reward; notes.push(`🏅 משימת עונה: ${s.label} (+${kFmt(s.reward)})`); }
    }
    pro.match = null;
  }
  total = Math.round(total * 10) / 10;
  pro.cash = Math.round((pro.cash + total) * 10) / 10;
  pro.earned = Math.round((pro.earned + total) * 10) / 10;
  pro.log.unshift({ day: career.day, k: total, why: parts.join(' • ') });
  pro.log = pro.log.slice(0, 12);
  notes.unshift(`💰 הרווחת ${kFmt(total)} (${parts.join(', ')})`);
  ensurePro(career);
  return notes;
}

// ---------- חנות ----------
export const STAT_NAMES = ['מהירות', 'בעיטה', 'מסירה', 'כדרור', 'הגנה', 'פיזיות'];
export const STAT_NAMES_GK = ['צלילה', 'תפיסה', 'בעיטה', 'רפלקסים', 'מהירות', 'מיקום'];
export function trainCost(stat) { return Math.round(15 + Math.max(0, stat - 55) * 1.6 + Math.max(0, stat - 80) * 3); }
export function statCap(me) { return clamp((me.pot || me.ovr) + 6, 60, 99); }

export function buyTraining(career, i) {
  const pro = ensurePro(career); const me = userOf(career);
  if (!pro || !me) return { ok: false, msg: 'אין שחקן' };
  const s = me.stats[i];
  if (s >= statCap(me)) return { ok: false, msg: 'הגעת לתקרה של התכונה הזאת לפי הפוטנציאל שלך' };
  const cost = trainCost(s);
  if (pro.cash < cost) return { ok: false, msg: `חסר לך ${kFmt(cost - pro.cash)}` };
  pro.cash = Math.round((pro.cash - cost) * 10) / 10;
  me.stats[i] = s + 1;
  pro.trained++;
  let up = false;
  // כל 6 נקודות אימון מעלות את הדירוג הכללי בנקודה
  if (pro.trained % 6 === 0 && me.ovr < 97) { me.ovr++; up = true; }
  const nm = (me.pos === 'GK' ? STAT_NAMES_GK : STAT_NAMES)[i];
  return { ok: true, msg: up ? `${nm} עלתה ל-${s + 1}, והדירוג שלך עלה ל-${me.ovr}!` : `${nm} עלתה ל-${s + 1}`, up };
}

export const GEAR = {
  boots: [
    ['base', 'הנעליים שלך', 0, null], ['black', 'שחור קלאסי', 20, '#111827'], ['white', 'לבן נקי', 20, '#f8fafc'], ['red', 'אדום לוהט', 30, '#dc2626'],
    ['blue', 'כחול חשמלי', 30, '#0ea5e9'], ['lime', 'ירוק זרחני', 40, '#a3e635'], ['pink', 'ורוד ניאון', 40, '#f472b6'], ['gold', 'זהב של אלופים', 150, '#facc15'],
  ],
  gloves: [['none', 'בלי כפפות', 0, null], ['black', 'כפפות חורף שחורות', 15, '#1f2937'], ['white', 'כפפות חורף לבנות', 15, '#f1f5f9'], ['club', 'כפפות בצבע המועדון', 25, 'club']],
};
export function buyGear(career, kind, id) {
  const pro = ensurePro(career);
  const item = (GEAR[kind] || []).find((g) => g[0] === id);
  if (!pro || !item) return { ok: false, msg: 'לא נמצא' };
  if (!pro.owned[kind].includes(id)) {
    if (pro.cash < item[2]) return { ok: false, msg: `חסר לך ${kFmt(item[2] - pro.cash)}` };
    pro.cash = Math.round((pro.cash - item[2]) * 10) / 10;
    pro.owned[kind].push(id);
  }
  pro.equipped[kind] = id;
  if (kind === 'boots') { if (!pro.baseBoots) pro.baseBoots = career.look.boots; career.look.boots = id === 'base' ? pro.baseBoots : item[3]; }
  return { ok: true, msg: `${item[1]} עליך עכשיו` };
}
// צבע הכפפות לשחקן במגרש (או null)
export function glovesColor(career, club) {
  const pro = career.pro;
  if (!pro || career.mode !== 'player') return null;
  const g = GEAR.gloves.find((x) => x[0] === pro.equipped.gloves);
  if (!g || !g[3]) return null;
  return g[3] === 'club' ? (club && club.homeColor) || '#1f2937' : g[3];
}
// פריטים חד-פעמיים
export const BOOSTS = [
  ['form', 'סשן עם מאמן מנטלי: כושר +15%', 35],
  ['rest', 'יום ספא והתאוששות: כושר גופני מלא למשחק הבא', 25],
];
export function buyBoost(career, id) {
  const pro = ensurePro(career); const me = userOf(career);
  const b = BOOSTS.find((x) => x[0] === id);
  if (!pro || !b || !me) return { ok: false, msg: 'לא נמצא' };
  if (pro.cash < b[2]) return { ok: false, msg: `חסר לך ${kFmt(b[2] - pro.cash)}` };
  pro.cash = Math.round((pro.cash - b[2]) * 10) / 10;
  if (id === 'form') career.playerForm = clamp(career.playerForm + 15, 0, 100);
  if (id === 'rest') me.stamina = 100;
  return { ok: true, msg: id === 'form' ? 'הכושר שלך עלה ב-15%' : 'אתה רענן לגמרי למשחק הבא' };
}
