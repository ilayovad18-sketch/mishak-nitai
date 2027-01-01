// החנות של המשחק: מדים, סמלים, שירי שער, אצטדיונים, חגיגות ושחקני אגדה.
// קונים רק במטבעות שמרוויחים במשחק (לא כסף אמיתי). כל הפריטים מקוריים.
// מחובר לחשבון: הקנייה נשמרת בשרת והמטבעות יורדים שם. אורח: הכול נשמר במכשיר.
import * as Account from './account.js';
import { loadProfile, saveProfile } from './profile.js';

export const CATEGORIES = [['kit', '👕', 'מדים'], ['crest', '🛡️', 'סמלים'], ['song', '🎵', 'שירי שער'], ['stadium', '🏟️', 'אצטדיונים'], ['cel', '🕺', 'חגיגות ומהלכים'], ['legend', '⭐', 'שחקני אגדה']];

export const ITEMS = {
  kit_goldblack: { cat: 'kit', name: 'שחור וזהב', price: 900, shirt: '#111827', shorts: '#facc15' },
  kit_neon: { cat: 'kit', name: 'ניאון ירוק', price: 900, shirt: '#a3e635', shorts: '#0f172a' },
  kit_ice: { cat: 'kit', name: 'כחול קרח', price: 700, shirt: '#7dd3fc', shorts: '#f8fafc' },
  kit_royal: { cat: 'kit', name: 'סגול מלכותי', price: 700, shirt: '#6d28d9', shorts: '#fde68a' },
  kit_lava: { cat: 'kit', name: 'אדום לבה', price: 1100, shirt: '#b91c1c', shorts: '#111827' },
  kit_platinum: { cat: 'kit', name: 'לבן פלטינה', price: 1500, shirt: '#f1f5f9', shorts: '#94a3b8' },
  crest_lion: { cat: 'crest', name: 'מגן הכוכב', price: 600, crest: { shape: 0, pat: 1, emb: 1 } },
  crest_star: { cat: 'crest', name: 'עיגול הכדור', price: 600, crest: { shape: 4, pat: 0, emb: 0 } },
  crest_crown: { cat: 'crest', name: 'כתר המלכים', price: 900, crest: { shape: 2, pat: 3, emb: 2 } },
  crest_shield: { cat: 'crest', name: 'מגדל העיר', price: 500, crest: { shape: 1, pat: 2, emb: 3 } },
  crest_bolt: { cat: 'crest', name: 'ברק', price: 800, crest: { shape: 3, pat: 4, emb: 4 } },
  crest_eagle: { cat: 'crest', name: 'כנפי הניצחון', price: 1200, crest: { shape: 0, pat: 5, emb: 6 } },
  song_anthem: { cat: 'song', name: 'המנון הניצחון', price: 500 },
  song_drums: { cat: 'song', name: 'תופי היציע', price: 400 },
  song_rock: { cat: 'song', name: 'רוק של שער', price: 700 },
  song_choir: { cat: 'song', name: 'מקהלת האוהדים', price: 900 },
  stadium_mega: { cat: 'stadium', name: 'הארנה הענקית: 95 אלף מקומות', price: 2500 },
  stadium_neon: { cat: 'stadium', name: 'ארנת הניאון: משחק לילה עם אורות צבעוניים', price: 2000 },
  cel_plane: { cat: 'cel', name: 'מטוס', price: 700 },
  cel_salute: { cat: 'cel', name: 'הצדעה', price: 700 },
  cel_flex: { cat: 'cel', name: 'שרירים', price: 900 },
  cel_backflip: { cat: 'cel', name: 'סלטה לאחור', price: 1500 },
  legend_st: { cat: 'legend', name: 'אלון שחר', price: 4000, player: { pos: 'ST', ovr: 89, age: 29, nation: 'ISR', stats: [88, 92, 80, 87, 40, 82] } },
  legend_cam: { cat: 'legend', name: 'ניר אלמוג', price: 3500, player: { pos: 'CAM', ovr: 88, age: 27, nation: 'ISR', stats: [83, 84, 91, 90, 55, 70] } },
  legend_cb: { cat: 'legend', name: 'יובל ברזל', price: 3000, player: { pos: 'CB', ovr: 87, age: 30, nation: 'ISR', stats: [76, 50, 70, 66, 90, 88] } },
  legend_gk: { cat: 'legend', name: 'עומר הקיר', price: 2500, player: { pos: 'GK', ovr: 87, age: 31, nation: 'ISR', stats: [88, 86, 80, 89, 55, 87] } },
  kit_tiger: { cat: 'kit', name: 'כתום נמר', price: 800, shirt: '#f97316', shorts: '#111827', isNew: 1 },
  kit_ocean: { cat: 'kit', name: 'טורקיז אוקיינוס', price: 800, shirt: '#0d9488', shorts: '#f8fafc', isNew: 1 },
  kit_sunset: { cat: 'kit', name: 'שקיעה ורודה', price: 1000, shirt: '#ec4899', shorts: '#fb923c', isNew: 1 },
  kit_forest: { cat: 'kit', name: 'יער וזהב', price: 900, shirt: '#14532d', shorts: '#facc15', isNew: 1 },
  kit_cherry: { cat: 'kit', name: 'בורדו קלאסי', price: 700, shirt: '#7f1d1d', shorts: '#f8fafc', isNew: 1 },
  kit_sky: { cat: 'kit', name: 'תכלת ים', price: 600, shirt: '#38bdf8', shorts: '#1e3a8a', isNew: 1 },
  kit_carbon: { cat: 'kit', name: 'קרבון וליים', price: 1300, shirt: '#27272a', shorts: '#a3e635', isNew: 1 },
  kit_desert: { cat: 'kit', name: 'חול מדבר', price: 700, shirt: '#d6b98c', shorts: '#78350f', isNew: 1 },
  kit_berry: { cat: 'kit', name: 'פטל ושחור', price: 900, shirt: '#be185d', shorts: '#0f172a', isNew: 1 },
  kit_mint: { cat: 'kit', name: 'מנטה', price: 600, shirt: '#6ee7b7', shorts: '#f8fafc', isNew: 1 },
  kit_fire: { cat: 'kit', name: 'אש', price: 1200, shirt: '#dc2626', shorts: '#f59e0b', isNew: 1 },
  kit_galaxy: { cat: 'kit', name: 'גלקסיה', price: 2000, shirt: '#3b0764', shorts: '#22d3ee', isNew: 1 },
  crest_north: { cat: 'crest', name: 'מגן הצפון', price: 700, crest: { shape: 1, pat: 5, emb: 2 }, isNew: 1 },
  crest_wave: { cat: 'crest', name: 'גל כחול', price: 600, crest: { shape: 4, pat: 2, emb: 5 }, isNew: 1 },
  crest_flame: { cat: 'crest', name: 'להבה', price: 900, crest: { shape: 3, pat: 1, emb: 6 }, isNew: 1 },
  crest_goldtower: { cat: 'crest', name: 'מגדל הזהב', price: 1100, crest: { shape: 2, pat: 4, emb: 3 }, isNew: 1 },
  crest_comet: { cat: 'crest', name: 'שביט', price: 800, crest: { shape: 0, pat: 3, emb: 4 }, isNew: 1 },
  crest_diamond: { cat: 'crest', name: 'יהלום', price: 1400, crest: { shape: 3, pat: 0, emb: 1 }, isNew: 1 },
  crest_oak: { cat: 'crest', name: 'עוז', price: 500, crest: { shape: 1, pat: 1, emb: 0 }, isNew: 1 },
  crest_sun: { cat: 'crest', name: 'שמש', price: 700, crest: { shape: 4, pat: 5, emb: 2 }, isNew: 1 },
  song_salsa: { cat: 'song', name: 'סלסה של שער', price: 600, isNew: 1 },
  song_trumpet: { cat: 'song', name: 'חצוצרות היציע', price: 700, isNew: 1 },
  song_techno: { cat: 'song', name: 'טכנו בלילה', price: 800, isNew: 1 },
  song_march: { cat: 'song', name: 'מצעד האלופים', price: 900, isNew: 1 },
  song_clap: { cat: 'song', name: 'מחיאות כפיים', price: 400, isNew: 1 },
  song_epic: { cat: 'song', name: 'אפי של גמר', price: 1500, isNew: 1 },
  cel_robot: { cat: 'cel', name: 'רובוט', price: 800, isNew: 1 },
  cel_windmill: { cat: 'cel', name: 'טחנת רוח', price: 900, isNew: 1 },
  cel_shush: { cat: 'cel', name: 'ששש לקהל', price: 700, isNew: 1 },
  cel_bow: { cat: 'cel', name: 'קידה', price: 600, isNew: 1 },
  cel_fist: { cat: 'cel', name: 'אגרוף לשמיים', price: 500, isNew: 1 },
  cel_phone: { cat: 'cel', name: 'שיחת טלפון', price: 800, isNew: 1 },
  cel_sleep: { cat: 'cel', name: 'תנומה על הדשא', price: 1200, isNew: 1 },
  legend_lw: { cat: 'legend', name: 'רון הברק', price: 3500, player: { pos: 'LW', ovr: 88, age: 26, nation: 'ISR', stats: [93, 85, 84, 91, 38, 72] }, isNew: 1 },
  legend_cdm: { cat: 'legend', name: 'גיל החומה', price: 3000, player: { pos: 'CDM', ovr: 87, age: 29, nation: 'ISR', stats: [72, 70, 86, 80, 88, 86] }, isNew: 1 },
  legend_rb: { cat: 'legend', name: 'תום הרכבת', price: 2500, player: { pos: 'RB', ovr: 86, age: 27, nation: 'ISR', stats: [91, 60, 80, 84, 84, 80] }, isNew: 1 },
};
export const FREE = { song: 'song_classic', stadium: 'stadium_club' };
// רמת הפריט לפי המחיר: רגיל, נדיר, אפי ואגדי
export function rarityOf(it) { const p = it.price || 0; return p >= 3000 ? ['legend', 'אגדי'] : p >= 1500 ? ['epic', 'אפי'] : p >= 900 ? ['rare', 'נדיר'] : ['common', 'רגיל']; }
export const FREE_NAMES = { song_classic: 'שיר השער הרגיל', stadium_club: 'האצטדיון של הקבוצה' };

// ---------- מצב ----------
let serverInv = null; // מהשרת, כשמחוברים
function prof() { const p = loadProfile(); if (!p.store) p.store = { owned: {}, equip: {} }; return p; }
export function equipped(cat) { return (prof().store.equip || {})[cat] || FREE[cat] || null; }
export function owns(id) {
  if (FREE_NAMES[id]) return true;
  if (Account.signedIn() && serverInv) return !!serverInv[id];
  return !!prof().store.owned[id];
}
export function ownedOf(cat) { return Object.keys(ITEMS).filter((id) => ITEMS[id].cat === cat && owns(id)); }
export function balance() {
  if (Account.signedIn()) { const a = Account.current(); return a ? a.coins || 0 : 0; }
  return prof().coins || 0;
}
export async function refresh() {
  if (!Account.signedIn()) { serverInv = null; return; }
  try {
    const r = await Account.call('nitai_store');
    if (r) { serverInv = r.inventory || {}; const a = Account.current(); if (a && typeof r.coins === 'number') Account.setProfile({ ...a, coins: r.coins }); }
  } catch (e) { /* offline: keep what we have */ }
}
export async function buy(id) {
  const it = ITEMS[id];
  if (!it) return { ok: false, msg: 'הפריט לא נמצא' };
  if (owns(id)) { equip(id); return { ok: true, msg: `${it.name} בשימוש עכשיו` }; }
  if (Account.signedIn()) {
    try {
      const r = await Account.call('nitai_store_buy', { item: id });
      serverInv = r.inventory || {};
      const a = Account.current(); if (a) Account.setProfile({ ...a, coins: r.coins });
    } catch (e) {
      const m = String(e && e.message || '');
      return { ok: false, msg: m === 'no_coins' ? 'אין מספיק מטבעות' : m === 'offline' ? 'אין חיבור לשרת. נסה שוב בעוד רגע' : 'הקנייה לא הצליחה. נסה שוב' };
    }
  } else {
    const p = prof();
    if ((p.coins || 0) < it.price) return { ok: false, msg: `חסרים לך ${it.price - (p.coins || 0)} מטבעות` };
    p.coins -= it.price; p.store.owned[id] = new Date().toISOString().slice(0, 10); saveProfile(p);
  }
  equip(id);
  return { ok: true, msg: `קנית: ${it.name}!`, bought: true };
}
export function equip(id) {
  const cat = ITEMS[id] ? ITEMS[id].cat : id === 'song_classic' ? 'song' : id === 'stadium_club' ? 'stadium' : null;
  if (!cat || !owns(id) || cat === 'cel' || cat === 'legend') return;
  const p = prof(); p.store.equip = { ...(p.store.equip || {}), [cat]: id }; saveProfile(p);
}

// ---------- שימוש בפריטים ----------
export function kitOf(id) { const it = ITEMS[id]; return it && it.cat === 'kit' ? { shirt: it.shirt, shorts: it.shorts } : null; }
export function crestFor(id, club) { const it = ITEMS[id]; return it && it.cat === 'crest' ? { ...it.crest, c1: club.homeColor, c2: club.homeShorts || '#ffffff' } : null; }
export function songMelody() { return equipped('song'); }
export function stadiumStyle() { return equipped('stadium'); }
export function ownedCelebs() { return ownedOf('cel').map((id) => [id, ITEMS[id].name]); }
// שחקני אגדה שנקנו נכנסים לקבוצה שלי (Ultimate)
export function applyLegends(career) {
  if (!career || !career.ultimate) return 0;
  const club = career.clubs[career.club];
  if (!club) return 0;
  let n = 0;
  for (const id of ownedOf('legend')) {
    const it = ITEMS[id];
    const pid = 'legend_' + id;
    if (club.players.some((p) => p.id === pid)) continue;
    const used = new Set(club.players.map((p) => p.num));
    let num = { ST: 9, CAM: 10, CB: 4, GK: 1 }[it.player.pos] || 7; while (used.has(num)) num = (num % 98) + 1;
    const pl = it.player;
    club.players.push({ id: pid, name: it.name, pos: pl.pos, ovr: pl.ovr, pot: pl.ovr, age: pl.age, nation: pl.nation, stats: pl.stats.slice(), styles: ['finesse'], num, club: club.name, valueM: 0, salaryM: 0, skin: 'tan', hair: 'short', hairColor: '#1c1917', youth: false, stamina: 100, legend: true });
    n++;
  }
  return n;
}
