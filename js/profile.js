// פרופיל המשתמש במסך הבית: רמה, מטבעות, משחק אחרון, הישגים ואתגר יומי. נשמר בדפדפן.
import { scoped } from './storage.js';
const KEY_BASE = 'mishak_nitai_profile_v1';
const KEY = () => scoped(KEY_BASE);

const DEFAULT = { name: 'ניתאי', avatar: { skin: 'tan', hair: 'short', hairColor: '#1c1917' }, xp: 0, coins: 500, matches: 0, wins: 0, draws: 0, goals: 0, last: null, lastTeam: null, achievements: [], daily: {}, seenNews: 0 };

export function loadProfile() {
  try { const p = JSON.parse(localStorage.getItem(KEY()) || 'null'); return { ...DEFAULT, ...(p || {}) }; } catch (e) { return { ...DEFAULT }; }
}
export function saveProfile(p) { try { localStorage.setItem(KEY(), JSON.stringify(p)); } catch (e) { /* ignore */ } }

export const XP_PER_LEVEL = 300;
export function levelOf(p) { return Math.floor(p.xp / XP_PER_LEVEL) + 1; }
export function levelProgress(p) { return (p.xp % XP_PER_LEVEL) / XP_PER_LEVEL; }

export const ACHIEVEMENTS = {
  first_match: { icon: '⚽', name: 'משחק ראשון', text: 'שיחקת את המשחק הראשון שלך' },
  first_win: { icon: '🏆', name: 'ניצחון ראשון', text: 'ניצחת משחק בפעם הראשונה' },
  hat_trick: { icon: '🎩', name: 'שלושער', text: 'הבקעת 3 שערים או יותר במשחק אחד' },
  clean_sheet: { icon: '🧤', name: 'רשת נקייה', text: 'ניצחת בלי לספוג שער' },
  ten_matches: { icon: '🔟', name: 'ותיק', text: 'שיחקת 10 משחקים' },
  cup_winner: { icon: '🥇', name: 'זוכה הגביע', text: 'זכית בגביע ניתאי' },
  daily_done: { icon: '📅', name: 'אתגר יומי', text: 'השלמת אתגר יומי' },
  underdog: { icon: '🦁', name: 'הפתעה', text: 'ניצחת קבוצה חזקה ממך' },
};

// אתגר יומי שמתחלף כל יום
const DAILY = [
  { id: 'win', text: 'נצח במשחק אחד', test: (r) => r.my > r.op, reward: 250 },
  { id: 'score3', text: 'הבקע 3 שערים במשחק', test: (r) => r.my >= 3, reward: 350 },
  { id: 'clean', text: 'נצח בלי לספוג שער', test: (r) => r.my > r.op && r.op === 0, reward: 300 },
  { id: 'israel', text: 'נצח עם קבוצה מליגת העל', test: (r) => r.my > r.op && r.league === 'israel', reward: 300 },
  { id: 'margin2', text: 'נצח בהפרש של 2 שערים לפחות', test: (r) => r.my - r.op >= 2, reward: 350 },
  { id: 'underdog', text: 'נצח קבוצה עם דירוג גבוה משלך', test: (r) => r.my > r.op && r.oppStrength > r.myStrength, reward: 400 },
  { id: 'cup', text: 'עלה לחצי הגמר בגביע ניתאי', test: (r) => r.cupRound >= 2 && r.my >= r.op, reward: 400 },
];
export function todayKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
export function dailyChallenge(d = new Date()) {
  const k = todayKey(d);
  let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return { ...DAILY[h % DAILY.length], key: k };
}

// רישום משחק: מחזיר מה הרוויח המשתמש, כדי להציג במסך התוצאה
export function recordMatch(res) {
  const p = loadProfile();
  const won = res.my > res.op, draw = res.my === res.op && !res.pensLost;
  const before = levelOf(p);
  const xp = (won ? 90 : draw ? 45 : 20) + res.my * 10 + (res.kind === 'cup' ? 20 : 0);
  const coins = won ? 150 : draw ? 70 : 30;
  p.xp += xp; p.coins += coins; p.matches++; if (won) p.wins++; else if (draw) p.draws++; p.goals += res.my;
  p.last = { home: res.homeName, away: res.awayName, hs: res.hs, as: res.as, mine: res.mineName, kind: res.kind || 'quick', at: Date.now() };
  p.lastTeam = res.mineName;
  const gained = [];
  const give = (id) => { if (!p.achievements.some((a) => a.id === id)) { p.achievements.unshift({ id, at: Date.now() }); gained.push(id); } };
  give('first_match');
  if (won) give('first_win');
  if (res.my >= 3) give('hat_trick');
  if (won && res.op === 0) give('clean_sheet');
  if (p.matches >= 10) give('ten_matches');
  if (won && res.oppStrength > res.myStrength + 2) give('underdog');
  if (res.cupWon) give('cup_winner');
  const dc = dailyChallenge();
  let daily = null;
  if (!p.daily[dc.key] && dc.test(res)) { p.daily = { [dc.key]: true }; p.coins += dc.reward; daily = dc; give('daily_done'); }
  saveProfile(p);
  return { xp, coins, levelUp: levelOf(p) > before ? levelOf(p) : 0, achievements: gained, daily };
}

// עדכונים אחרונים במשחק (מוצגים בהתראות ובתוכן המומלץ)
export const NEWS = [
  { icon: '🏟️', title: 'אצטדיונים אמיתיים', text: 'לכל 110 הקבוצות יש עכשיו את האצטדיון והקיבולת האמיתיים שלהן.' },
  { icon: '📋', title: '12 מערכים ו-6 סגנונות', text: 'בוחרים מערך, לחץ וקו הגנה לפני המשחק ובאמצע המשחק.' },
  { icon: '🛡️', title: 'סמלים חדשים', text: 'סמל מקורי ומפורט לכל קבוצה, בצבעי המועדון.' },
  { icon: '🥇', title: 'גביע ניתאי', text: 'טורניר נוקאאוט חדש של 8 קבוצות עם רבע גמר, חצי גמר וגמר.' },
  { icon: '🎯', title: 'מגרש אימונים', text: 'לומדים את המקשים ומשחקים משחק אימון בלי לחץ.' },
];
