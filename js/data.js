// נתוני העולם: 6 ליגות אמיתיות עם הסגלים של עונת 2026-27, מאגרי שמות לשחקני נוער ויצירת שחקנים.
import { FORMATIONS, FORMATION_KEYS, formationOf, FORMATION_HINT, STYLES, styleOf } from './formations.js';
import { mulberry32, hashStr, pick, rint, clamp, shuffle } from './util.js';

import PREMIER from './leagues/premier.js';
import LALIGA from './leagues/laliga.js';
import SERIEA from './leagues/seriea.js';
import LIGUE1 from './leagues/ligue1.js';
import BUNDESLIGA from './leagues/bundesliga.js';
import ISRAEL from './leagues/israel.js';
import LEUMIT from './leagues/leumit.js';
import ICONS from './leagues/icons.js';
import { STADIUMS } from './leagues/stadiums.js';

export const LEAGUES = {
  israel: { key: 'israel', name: 'ליגת העל', short: 'ישראל', nation: 'ISR', level: 0.86, flag: ['#ffffff', '#1d4ed8'] },
  premier: { key: 'premier', name: 'הפרמייר ליג', short: 'אנגליה', nation: 'ENG', level: 1.0, flag: ['#ffffff', '#c8102e'] },
  laliga: { key: 'laliga', name: 'לה ליגה', short: 'ספרד', nation: 'ESP', level: 0.99, flag: ['#c60b1e', '#ffc400'] },
  seriea: { key: 'seriea', name: 'הסרייה א׳', short: 'איטליה', nation: 'ITA', level: 0.97, flag: ['#009246', '#ce2b37'] },
  bundesliga: { key: 'bundesliga', name: 'הבונדסליגה', short: 'גרמניה', nation: 'GER', level: 0.97, flag: ['#111111', '#dd0000'] },
  ligue1: { key: 'ligue1', name: 'הליגה הצרפתית', short: 'צרפת', nation: 'FRA', level: 0.95, flag: ['#002395', '#ed2939'] },
  leumit: { key: 'leumit', name: 'הליגה הלאומית', short: 'ישראל 2', nation: 'ISR', level: 0.74, flag: ['#1d4ed8', '#ffffff'], second: 'israel' },
};
// עלייה וירידה: שתי הראשונות בליגה השנייה מחליפות את שתי האחרונות בליגה שמעליה
export const PROMOTION = [{ upper: 'israel', lower: 'leumit', n: 2 }];
export const LEAGUE_KEYS = Object.keys(LEAGUES);
// קבוצות האייקונים: רק במשחק מהיר, לא בקריירה ולא בגביע
LEAGUES.icons = { key: 'icons', name: 'אייקונים', short: 'אייקונים', nation: 'ICN', level: 1.05, flag: ['#d4af37', '#111111'], icons: true };
export const QUICK_LEAGUE_KEYS = [...LEAGUE_KEYS, 'icons'];
export const DATA_NOTE = 'סגלים אמיתיים לעונת 2026-27 לפי ויקיפדיה (נבדק 30.12.2026). הדירוגים, הגילים, המחירים והסמלים הם של המשחק ולא רשמיים.';

export const COMPS = {
  league: { label: 'ליגה', cls: 'c-league' },
  ucl: { label: 'גביע האלופות', cls: 'c-ucl' },
  ecl: { label: 'הגביע היבשתי', cls: 'c-ecl' },
  cwc: { label: 'מונדיאל המועדונים', cls: 'c-cwc' },
  trial: { label: 'משחק מבחן', cls: 'c-trial' },
  friendly: { label: 'משחק ידידות', cls: 'c-trial' },
};

const RAW = { israel: ISRAEL, premier: PREMIER, laliga: LALIGA, seriea: SERIEA, bundesliga: BUNDESLIGA, ligue1: LIGUE1 };

function parseSquad(str) {
  return str.split(';').map((row) => {
    const [name, pos, nation, ovr, age] = row.split(',');
    return { name: name.trim(), pos, nation, ovr: +ovr, age: +age };
  }).filter((p) => p.name && p.ovr > 1);
}

// ממוצע 11 הטובים לפי 4-3-3 בערך
function squadStrength(sq) {
  const s = sq.slice().sort((a, b) => b.ovr - a.ovr);
  const gk = s.find((p) => p.pos === 'GK');
  const outs = s.filter((p) => p.pos !== 'GK').slice(0, 10);
  const all = gk ? [gk, ...outs] : outs;
  return Math.round(all.reduce((t, p) => t + p.ovr, 0) / Math.max(1, all.length));
}

export const CLUB_TEMPLATES = [];
for (const lk of Object.keys(RAW)) {
  for (const c of RAW[lk]) {
    const squad = parseSquad(c.p);
    CLUB_TEMPLATES.push({
      name: c.he, en: c.n, code: c.code, league: lk, coach: c.coach,
      homeColor: c.c[0], homeShorts: c.c[1], awayColor: c.c[2], awayShorts: c.c[3],
      budgetM: c.b, strength: squadStrength(squad), squad,
      stadium: (STADIUMS[c.n] || [`אצטדיון ${c.he}`, 25000])[0], capacity: (STADIUMS[c.n] || [0, 25000])[1],
    });
  }
}

export const NATIONS = {
  ISR: 'ישראל', ENG: 'אנגליה', ESP: 'ספרד', ITA: 'איטליה', GER: 'גרמניה', BRA: 'ברזיל', FRA: 'צרפת', ARG: 'ארגנטינה', POR: 'פורטוגל',
  NED: 'הולנד', NGA: 'ניגריה', JPN: 'יפן', SEN: 'סנגל', URU: 'אורוגוואי', BEL: 'בלגיה', ALB: 'אלבניה', ALG: 'אלג׳יריה', ANG: 'אנגולה',
  ARM: 'ארמניה', AUS: 'אוסטרליה', AUT: 'אוסטריה', BDI: 'בורונדי', BEN: 'בנין', BFA: 'בורקינה פאסו', BIH: 'בוסניה', BUL: 'בולגריה',
  CAF: 'הרפובליקה המרכז-אפריקאית', CTA: 'הרפובליקה המרכז-אפריקאית', CAN: 'קנדה', CGO: 'קונגו', CHI: 'צ׳ילה', CIV: 'חוף השנהב', CMR: 'קמרון',
  COD: 'הרפובליקה הדמוקרטית של קונגו', COL: 'קולומביה', COM: 'קומורו', CPV: 'כף ורדה', CRC: 'קוסטה ריקה', CRO: 'קרואטיה', CUW: 'קוראסאו',
  CYP: 'קפריסין', CZE: 'צ׳כיה', DEN: 'דנמרק', DOM: 'הרפובליקה הדומיניקנית', ECU: 'אקוודור', EGY: 'מצרים', EST: 'אסטוניה', FIN: 'פינלנד',
  GAB: 'גבון', GAM: 'גמביה', GEO: 'גאורגיה', GEQ: 'גינאה המשוונית', GHA: 'גאנה', GLP: 'גוואדלופ', GNB: 'גינאה ביסאו', GRE: 'יוון', GUI: 'גינאה',
  HAI: 'האיטי', HUN: 'הונגריה', IDN: 'אינדונזיה', IRL: 'אירלנד', ISL: 'איסלנד', JAM: 'ג׳מייקה', JOR: 'ירדן', KOR: 'דרום קוריאה', KOS: 'קוסובו',
  KVX: 'קוסובו', KSA: 'ערב הסעודית', LTU: 'ליטא', MAD: 'מדגסקר', MAR: 'מרוקו', MDA: 'מולדובה', MEX: 'מקסיקו', MKD: 'צפון מקדוניה', MLI: 'מאלי',
  MNE: 'מונטנגרו', MOZ: 'מוזמביק', MTN: 'מאוריטניה', MTQ: 'מרטיניק', NIG: 'ניז׳ר', NGR: 'ניגריה', NIR: 'צפון אירלנד', NOR: 'נורווגיה',
  NZL: 'ניו זילנד', PAR: 'פרגוואי', PER: 'פרו', PHI: 'הפיליפינים', POL: 'פולין', ROU: 'רומניה', RUS: 'רוסיה', SCO: 'סקוטלנד', SLO: 'סלובניה',
  SVN: 'סלובניה', SRB: 'סרביה', SUI: 'שווייץ', SUR: 'סורינאם', SVK: 'סלובקיה', SWE: 'שוודיה', TAN: 'טנזניה', THA: 'תאילנד', TOG: 'טוגו',
  TUN: 'תוניסיה', TUR: 'טורקיה', UKR: 'אוקראינה', USA: 'ארצות הברית', UZB: 'אוזבקיסטן', VEN: 'ונצואלה', WAL: 'ויילס', ZAM: 'זמביה', LUX: 'לוקסמבורג',
};
export const NATION_ADJ = {
  ISR: 'ישראלי', ENG: 'אנגלי', ESP: 'ספרדי', ITA: 'איטלקי', GER: 'גרמני', BRA: 'ברזילאי', FRA: 'צרפתי',
  ARG: 'ארגנטינאי', POR: 'פורטוגלי', NED: 'הולנדי', NGA: 'ניגרי', JPN: 'יפני', SEN: 'סנגלי', URU: 'אורוגוואי', BEL: 'בלגי',
};

const FIRST = {
  ISR: ['עומר', 'נועם', 'איתי', 'דור', 'יונתן', 'אלון', 'רועי', 'עידו', 'שי', 'אורי', 'ליאור', 'תומר', 'אביב', 'נדב', 'גל', 'עמית', 'יואב', 'בן', 'אריאל', 'מתן'],
  ENG: ['ג׳ק', 'הארי', 'אוליבר', 'צ׳רלי', 'ג׳ורג׳', 'תומאס', 'ג׳יימס', 'אלפי', 'ריס', 'מייסון', 'קונור', 'לואי', 'ניית׳ן', 'ג׳ו'],
  ESP: ['פבלו', 'חאבי', 'דייגו', 'אלברו', 'אדריאן', 'סרחיו', 'מריו', 'איקר', 'רובן', 'אנדרס', 'גונסאלו', 'מרקוס'],
  ITA: ['לורנצו', 'מאטאו', 'אלסנדרו', 'פדריקו', 'ריקרדו', 'אנדראה', 'דוידה', 'ניקולו', 'פייטרו', 'סימונה', 'טומאסו'],
  GER: ['לוקאס', 'יונאס', 'לאון', 'פליקס', 'מקסימיליאן', 'פאול', 'יאניק', 'טימו', 'ניקלאס', 'קאי', 'פלוריאן'],
  BRA: ['גבריאל', 'ויניסיוס', 'רודריגו', 'פליפה', 'ג׳ואאו', 'ראפיניה', 'דניאלו', 'מתאוס', 'קאיו', 'אנדרסון', 'לוקאס'],
  FRA: ['אנטואן', 'טאו', 'קיליאן', 'נתן', 'הוגו', 'לוקה', 'רפאל', 'אדריאן', 'מאלו', 'בנזי'],
  ARG: ['לאוטרו', 'אנחל', 'אנסו', 'חוליאן', 'ניקולס', 'רודריגו', 'מתיאס', 'אלכסיס', 'פאקו'],
  POR: ['ז׳ואאו', 'רפאל', 'דיוגו', 'גונסאלו', 'בנו', 'רובן', 'ויטיניה', 'פדרו'],
  NED: ['פרנקי', 'מתיס', 'קודי', 'ג׳וריאן', 'שבי', 'דני', 'טיג׳אני', 'סטפן'],
  NGA: ['ויקטור', 'סמואל', 'אדמולה', 'קלווין', 'אמקה', 'טאיו', 'צ׳ידי'],
  JPN: ['טאקה', 'קאורו', 'ריטסו', 'דאיצ׳י', 'הירו', 'יוטו', 'קנטו'],
  SEN: ['סאדיו', 'איסמאילה', 'פאפה', 'כאליל', 'אמאדו', 'בובאקר'],
  URU: ['פדריקו', 'רונלד', 'מנואל', 'דרווין', 'רודריגו', 'מתיאס'],
  BEL: ['קווין', 'יורי', 'לאנדרו', 'ארתור', 'אמאדו', 'צ׳רלס'],
};
const LAST = {
  ISR: ['כהן', 'לוי', 'מזרחי', 'פרץ', 'ביטון', 'אברהם', 'פרידמן', 'שפירא', 'אזולאי', 'גבאי', 'דהן', 'חדד', 'סויסה', 'רוזן', 'עמר', 'בן חיים', 'ברק', 'אלמוג'],
  ENG: ['האריסון', 'קולינס', 'בייקר', 'וורד', 'פלמינג', 'הייז', 'קרטר', 'בנט', 'פוסטר', 'רידלי', 'סאטון', 'מורלנד'],
  ESP: ['גרסיה', 'רומרו', 'נבארו', 'מורנו', 'אלונסו', 'קסטרו', 'טורס', 'רויס', 'סאנז', 'מולינה', 'בגה'],
  ITA: ['ריצי', 'ברונו', 'קולומבו', 'מוראטי', 'פראנקו', 'גאלו', 'קונטה', 'ספינלי', 'ביאנקי', 'ריינרי'],
  GER: ['מילר', 'שמידט', 'וובר', 'שולץ', 'ברגר', 'קרויס', 'לינדנר', 'האס', 'זומר', 'רויטר'],
  BRA: ['סילבה', 'סאנטוס', 'סוזה', 'אוליביירה', 'פריירה', 'קוסטה', 'אלמיידה', 'ריביירו', 'ברבוסה'],
  FRA: ['דובואה', 'מורו', 'לורן', 'ברנאר', 'פטי', 'רוסו', 'פונטן', 'שבלייה', 'מרסייה'],
  ARG: ['פרננדס', 'גומס', 'לופס', 'דיאס', 'אקוניה', 'פאס', 'מדינה', 'רומרו'],
  POR: ['פרירה', 'מנדס', 'נבס', 'קרבליו', 'פינטו', 'קוריאה', 'טאבארס'],
  NED: ['דה ויין', 'ואן דייק', 'ברגמן', 'פאן הוטן', 'קלאסן', 'מולדר', 'ויסר'],
  NGA: ['אוקונקוו', 'אדבאיו', 'אוסימה', 'אדיבו', 'צ׳וקוו', 'אווניי'],
  JPN: ['טנאקה', 'סוזוקי', 'נאקאמורה', 'יאמאדה', 'קובאיאשי', 'מורי'],
  SEN: ['דיופ', 'נדיאיי', 'סאר', 'פאל', 'סיסה', 'גאיה'],
  URU: ['סוארס', 'קבאני', 'ולברדה', 'גימנס', 'אראוחו', 'אולגין'],
  BEL: ['פרמאנס', 'ונדרבלט', 'יאנסנס', 'מרטנס', 'ויטסל', 'דה קוק'],
};

const LEAGUE_NATION_MIX = {
  israel: ['ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'NGA', 'BRA', 'POR', 'SEN', 'URU'],
  premier: ['ENG', 'ENG', 'ENG', 'FRA', 'BRA', 'NED', 'BEL', 'POR', 'NGA', 'ARG', 'ESP', 'JPN'],
  laliga: ['ESP', 'ESP', 'ESP', 'ESP', 'BRA', 'ARG', 'URU', 'FRA', 'POR', 'NED'],
  seriea: ['ITA', 'ITA', 'ITA', 'ITA', 'ARG', 'BRA', 'FRA', 'SEN', 'NED', 'URU'],
  bundesliga: ['GER', 'GER', 'GER', 'GER', 'FRA', 'NED', 'JPN', 'BEL', 'NGA', 'ENG'],
  ligue1: ['FRA', 'FRA', 'FRA', 'FRA', 'SEN', 'CIV', 'ALG', 'MAR', 'BRA', 'POR'],
  leumit: ['ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'NGA', 'SEN', 'BRA', 'POR'],
  icons: ['BRA', 'ITA', 'GER', 'FRA', 'ESP', 'NED', 'ARG', 'ISR'],
};

export const POSITIONS = ['GK', 'LB', 'CB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
export const POS_HE = {
  GK: 'שוער', LB: 'מגן שמאלי', CB: 'בלם', RB: 'מגן ימני', CDM: 'קשר אחורי', CM: 'קשר', CAM: 'קשר התקפי',
  LW: 'כנף שמאל', RW: 'כנף ימין', ST: 'חלוץ',
};
// סדר ההרכב 4-3-3 (משבצות במגרש)
export const FORMATION_433 = FORMATIONS['433'].slots;
// מיקומי משבצות על מגרש דו-ממדי (x: 0 שמאל..100 ימין, y: 0 חלוץ..100 שוער)
export const SLOT_XY = FORMATIONS['433'].xy;
export { FORMATIONS, FORMATION_KEYS, formationOf, FORMATION_HINT, STYLES, styleOf };

export const STAT_LABELS = ['מהי', 'בעי', 'מסי', 'כדר', 'הגנ', 'פיז'];
export const STAT_LABELS_GK = ['צלי', 'תפי', 'בעי', 'רפל', 'מהי', 'מיק'];

export const PLAYSTYLES = {
  finesse: { name: 'בעיטה מסובבת', icon: '↺' },
  rapid: { name: 'ספרינט מתפרץ', icon: '»' },
  incisive: { name: 'מסירת עומק חדה', icon: '➚' },
  footwork: { name: '1-על-1 שוער', icon: '✋' },
  power: { name: 'בעיטת עוצמה', icon: '✸' },
  anticipate: { name: 'קריאת משחק', icon: '◎' },
};

const POS_WEIGHTS = {
  // [pac, sho, pas, dri, def, phy] סטייה מה-OVR
  GK: [0, 0, 0, 0, 0, 0],
  CB: [-8, -25, -10, -14, 6, 5], LB: [6, -18, -2, -2, 0, -4], RB: [6, -18, -2, -2, 0, -4],
  CDM: [-8, -10, 2, -2, 4, 5], CM: [-4, -4, 5, 3, -6, 0], CAM: [0, 2, 5, 6, -24, -8],
  LW: [8, 0, -2, 6, -30, -10], RW: [8, 0, -2, 6, -30, -10], ST: [5, 7, -6, 2, -32, 3],
};

export function playerValue(ovr, age) {
  let v = 0.4 * Math.pow(1.165, ovr - 60);
  if (age <= 21) v *= 1.45; else if (age <= 24) v *= 1.25; else if (age >= 33) v *= 0.45; else if (age >= 30) v *= 0.7;
  return Math.max(0.2, Math.round(v * 10) / 10);
}
export function playerSalary(ovr) {
  return Math.max(0.2, Math.round(0.035 * Math.pow(1.13, ovr - 60) * 10) / 10);
}

export function makeName(nation, r) {
  return pick(FIRST[nation] || FIRST.ENG, r) + ' ' + pick(LAST[nation] || LAST.ENG, r);
}

export function computeStats(pos, ovr, r) {
  const w = POS_WEIGHTS[pos] || POS_WEIGHTS.CM;
  if (pos === 'GK') return [0, 1, 2, 3, 4, 5].map((i) => clamp(ovr + rint(-5, 5, r) + (i === 2 ? -8 : 0) + (i === 4 ? -15 : 0), 30, 99));
  return w.map((d) => clamp(ovr + d + rint(-5, 5, r), 25, 99));
}

let pidCounter = 0;
export function makePlayer({ pos, ovr, age, nation, r, club, idPrefix = 'p' }) {
  const name = makeName(nation, r);
  const stats = computeStats(pos, ovr, r);
  const pot = clamp(ovr + (age < 23 ? rint(4, 14, r) : age < 27 ? rint(0, 5, r) : 0), ovr, 95);
  const styles = [];
  const roll = r();
  if (ovr >= 78 || roll < 0.25) {
    const opts = pos === 'GK' ? ['footwork'] : pos === 'CB' || pos === 'CDM' ? ['anticipate', 'power'] : pos === 'ST' ? ['finesse', 'power', 'rapid'] : ['finesse', 'rapid', 'incisive'];
    styles.push(pick(opts, r));
    if (ovr >= 85 && opts.length > 1) { const s2 = pick(opts, r); if (!styles.includes(s2)) styles.push(s2); }
  }
  return {
    id: `${idPrefix}${(pidCounter++).toString(36)}_${Math.floor(r() * 1e6).toString(36)}`,
    name, pos, ovr, pot, age, nation, stats, styles,
    num: 0,
    club: club || null,
    valueM: playerValue(ovr, age),
    salaryM: playerSalary(ovr),
    skin: pick(['light', 'tan', 'med', 'dark'], r),
    hair: pick(['short', 'spikes', 'afro', 'shaved'], r),
    hairColor: pick(['#1c1917', '#3f2a1d', '#78350f', '#a16207', '#0f172a', '#d6d3d1'], r),
    youth: false,
    stamina: 100,
  };
}

// אילו עמדות יכולות למלא כל משבצת ב-4-3-3 (לפי סדר העדפה)
const SLOT_FIT = {
  GK: ['GK'], LB: ['LB', 'CB', 'RB', 'CDM'], CB: ['CB', 'CDM', 'LB', 'RB'], RB: ['RB', 'CB', 'LB', 'CDM'],
  CDM: ['CDM', 'CM', 'CB'], CM: ['CM', 'CDM', 'CAM'], CAM: ['CAM', 'CM', 'LW', 'RW', 'ST'], LW: ['LW', 'RW', 'CAM', 'ST'], RW: ['RW', 'LW', 'CAM', 'ST'], ST: ['ST', 'LW', 'RW', 'CAM'],
};
export function formationFit(players, fkey) {
  const F = formationOf(fkey);
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const xi = pickBestXI(players, fkey).map((id) => byId[id]);
  return xi.reduce((s, p, i) => s + (p && p.pos === F.slots[i] ? 1 : 0), 0);
}
export function bestFormationFor(players) {
  const bias = { '433': 0.6, '4231': 0.5, '442': 0.2, '352': 0, '532': -0.3, '4141': 0.1, '451': -0.2 };
  let best = '433', bs = -1;
  for (const k of FORMATION_KEYS) { const sc = formationFit(players, k) + (bias[k] ?? -1); if (sc > bs) { bs = sc; best = k; } }
  return best;
}

export function pickBestXI(players, fkey = '433') {
  const F = formationOf(fkey);
  const FORM = F.slots;
  const used = new Set();
  const slots = new Array(11).fill(null);
  const rank = { GK: 0, CB: 1, CDM: 2, ST: 3, LB: 4, RB: 4, CM: 5, CAM: 6, LW: 7, RW: 7 };
  const order = FORM.map((_, i) => i).sort((a, b) => rank[FORM[a]] - rank[FORM[b]]);
  const avail = players.filter((p) => !p.injured && !p.suspended);
  for (let pass = 0; pass < 4; pass++) {
    for (const i of order) {
      if (slots[i]) continue;
      const pos = SLOT_FIT[FORM[i]][pass];
      if (!pos) continue;
      let best = null;
      // שחקן עייף מאוד שווה פחות בבחירה האוטומטית, כדי שתהיה רוטציה
      const eff = (p) => p.ovr - ((p.stamina ?? 100) < 60 ? (60 - (p.stamina ?? 100)) * 0.35 : 0);
      for (const p of avail) if (!used.has(p.id) && p.pos === pos && (!best || eff(p) > eff(best))) best = p;
      if (best) { used.add(best.id); slots[i] = best.id; }
    }
  }
  for (let i = 0; i < 11; i++) {
    if (slots[i]) continue;
    let best = null;
    for (const p of [...avail, ...players]) if (!used.has(p.id) && (FORM[i] === 'GK') === (p.pos === 'GK') && (!best || p.ovr > best.ovr)) best = p;
    if (!best) for (const p of players) if (!used.has(p.id) && (!best || p.ovr > best.ovr)) best = p;
    if (best) { used.add(best.id); slots[i] = best.id; }
  }
  return slots.filter(Boolean);
}

function looksFor(name, nation, r) {
  const africa = ['NGA', 'NGR', 'SEN', 'CIV', 'GHA', 'CMR', 'MLI', 'COD', 'CGO', 'GUI', 'BFA', 'TOG', 'BEN', 'GAB', 'GAM', 'ANG', 'CPV', 'GNB', 'BDI', 'TAN', 'ZAM', 'MOZ', 'MAD', 'CAF', 'CTA', 'NIG', 'GEQ', 'COM', 'HAI', 'JAM', 'GLP', 'MTQ', 'SUR', 'CUW'];
  const tan = ['BRA', 'ARG', 'URU', 'COL', 'ECU', 'PER', 'VEN', 'PAR', 'CHI', 'MEX', 'MAR', 'ALG', 'TUN', 'EGY', 'TUR', 'ESP', 'POR', 'ITA', 'ISR', 'KSA', 'JOR', 'CRC', 'DOM', 'IDN', 'PHI', 'THA'];
  let skin;
  if (africa.includes(nation)) skin = r() < 0.85 ? 'dark' : 'med';
  else if (tan.includes(nation)) skin = pick(['light', 'tan', 'tan', 'med', 'med', 'dark'], r);
  else skin = pick(['light', 'light', 'light', 'tan', 'med', 'dark'], r);
  const hair = skin === 'dark' ? pick(['short', 'afro', 'shaved', 'spikes', 'afro', 'curly', 'mohawk'], r) : pick(['short', 'short', 'spikes', 'shaved', 'long', 'curly', 'bun', 'bald'], r);
  const hairColor = skin === 'light' && r() < 0.35 ? pick(['#a16207', '#d6b25e', '#78350f'], r) : pick(['#1c1917', '#1c1917', '#3f2a1d', '#0f172a'], r);
  return { skin, hair, hairColor };
}

const PREF_NUMS = { GK: [1, 13, 23, 31], LB: [3, 12, 21], CB: [4, 5, 15, 6, 24], RB: [2, 22, 26], CDM: [6, 16, 18], CM: [8, 14, 16, 20], CAM: [10, 18, 28], LW: [11, 7, 27], RW: [7, 17, 19], ST: [9, 19, 20, 29] };

// האצטדיון של קבוצה, גם בקריירות ששמורות מלפני שנוסף השדה
// סגל מומצא לקבוצה (ליגה שנייה או מועדון חדש): 22 שחקנים סביב דירוג נתון
const GEN_SHAPE = ['GK', 'GK', 'LB', 'LB', 'CB', 'CB', 'CB', 'CB', 'RB', 'RB', 'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST'];
export function genSquad(seedKey, level, nations, r0) {
  const r = r0 || mulberry32(hashStr(seedKey) ^ 0x1e0);
  return GEN_SHAPE.map((pos, i) => {
    const nation = nations ? pick(nations, r) : 'ISR';
    const top = i % 7 === 0 ? 3 : 0;
    return { name: makeName(NATIONS[nation] ? nation : 'ISR', r), pos, nation, ovr: clamp(level + rint(-5, 3, r) + top, 45, 80), age: rint(18, 33, r) };
  });
}
for (const c of LEUMIT) {
  if (CLUB_TEMPLATES.some((t) => t.en === c.n)) continue;
  const squad = genSquad(c.n, c.s, LEAGUE_NATION_MIX.leumit);
  CLUB_TEMPLATES.push({
    name: c.he, en: c.n, code: c.code, league: 'leumit', coach: c.coach, fictional: true,
    homeColor: c.c[0], homeShorts: c.c[1], awayColor: c.c[2], awayShorts: c.c[3],
    budgetM: c.b, strength: squadStrength(squad), squad, stadium: c.st[0], capacity: c.st[1],
  });
}

for (const c of ICONS) {
  const squad = parseSquad(c.p);
  CLUB_TEMPLATES.push({
    name: c.he, en: c.n, code: c.code, league: 'icons', coach: c.coach, icons: true,
    homeColor: c.c[0], homeShorts: c.c[1], awayColor: c.c[2], awayShorts: c.c[3],
    budgetM: c.b, strength: squadStrength(squad), squad, stadium: c.st[0], capacity: c.st[1],
  });
}
// קבוצות של הקריירה בלבד (בלי האייקונים)
export const CAREER_TEMPLATES = CLUB_TEMPLATES.filter((t) => !t.icons);

export function venueOf(club) {
  if (!club) return { stadium: '', capacity: 30000 };
  if (club.stadium) return { stadium: club.stadium, capacity: club.capacity || 30000 };
  const s = STADIUMS[club.en];
  return s ? { stadium: s[0], capacity: s[1] } : { stadium: `${club.name} ארנה`, capacity: 30000 };
}

export function buildClub(t, seed) {
  const r = mulberry32(hashStr(t.name) ^ seed);
  const mix = LEAGUE_NATION_MIX[t.league];
  const usedNums = new Set();
  const numFor = (pos) => {
    for (const n of PREF_NUMS[pos] || []) if (!usedNums.has(n)) { usedNums.add(n); return n; }
    let n = 21; while (usedNums.has(n)) n++; usedNums.add(n); return n;
  };
  // סגל אמיתי: עד 25 שחקנים, הטובים קודם, לפחות 2 שוערים
  let squad = t.squad.slice().sort((a, b) => b.ovr - a.ovr);
  const gks = squad.filter((p) => p.pos === 'GK').slice(0, 3);
  squad = [...gks, ...squad.filter((p) => p.pos !== 'GK').slice(0, 25 - gks.length)];
  const players = squad.map((sp) => {
    const pr = mulberry32(hashStr(sp.name) ^ 0x51ed);
    const p = makePlayer({ pos: sp.pos, ovr: sp.ovr, age: sp.age, nation: sp.nation, r: pr, club: t.name });
    p.name = sp.name;
    p.real = true;
    Object.assign(p, looksFor(sp.name, sp.nation, pr));
    return p;
  });
  // מערך: זה שמתאים הכי טוב לעמדות הטבעיות של הסגל
  const formation = bestFormationFor(players);
  // מספרי חולצה: קודם להרכב
  const xi = pickBestXI(players, formation);
  const ordered = [...xi.map((id) => players.find((p) => p.id === id)), ...players.filter((p) => !xi.includes(p.id))];
  for (const p of ordered) p.num = numFor(p.pos);
  const academy = [];
  for (let i = 0; i < 4; i++) {
    const pos = pick(['ST', 'CM', 'CB', 'LW', 'RW', 'CAM', 'GK', 'RB'], r);
    const ovr = clamp(t.strength - rint(16, 24, r), 42, 70);
    const p = makePlayer({ pos, ovr, age: rint(16, 18, r), nation: mix[0], r, club: t.name, idPrefix: 'y' });
    p.pot = clamp(ovr + rint(12, 26, r), ovr + 8, 93);
    academy.push(p);
  }
  return {
    name: t.name, en: t.en, code: t.code, league: t.league, coach: t.coach,
    homeColor: t.homeColor, homeShorts: t.homeShorts, awayColor: t.awayColor, awayShorts: t.awayShorts,
    budgetM: t.budgetM, strength: t.strength, stadium: t.stadium, capacity: t.capacity, formation, tactics: { pressure: 1, line: 0 },
    players: ordered, lineup: xi, academy,
  };
}

export function buildWorld(seed) {
  const clubs = {};
  for (const t of CLUB_TEMPLATES) if (!t.icons) clubs[t.name] = buildClub(t, seed);
  return clubs;
}

export function makeFreeAgents(seed, n = 14) {
  const r = mulberry32(seed ^ 0xabc);
  const out = [];
  for (let i = 0; i < n; i++) {
    const nation = pick(Object.keys(NATIONS), r);
    const p = makePlayer({ pos: pick(POSITIONS, r), ovr: rint(62, 79, r), age: rint(24, 35, r), nation, r, idPrefix: 'f' });
    p.valueM = 0;
    out.push(p);
  }
  return out;
}

export function makeScoutPool(seed, n = 8) {
  const r = mulberry32(seed ^ 0x5c0);
  const out = [];
  const counter = {};
  const nations = ['BRA', 'ARG', 'FRA', 'NGA', 'POR', 'JPN', 'SEN', 'URU', 'NED', 'BEL'];
  for (let i = 0; i < n; i++) {
    const nation = pick(nations, r);
    counter[nation] = (counter[nation] || 0) + 1;
    const p = makePlayer({ pos: pick(['ST', 'LW', 'RW', 'CAM', 'CM', 'CB', 'GK'], r), ovr: rint(70, 84, r), age: rint(17, 22, r), nation, r, idPrefix: 's' });
    p.pot = clamp(p.ovr + rint(6, 14, r), p.ovr + 4, 94);
    p.valueM = playerValue(p.ovr, p.age);
    p.codeName = `כישרון ${NATION_ADJ[nation]} #${counter[nation]}`;
    p.revealed = false;
    p.scoutCostM = rint(2, 3, r);
    out.push(p);
  }
  return out;
}

export function rankClubs(clubs) {
  return Object.values(clubs).map((c) => ({ c, s: teamStrength(c) })).sort((a, b) => b.s - a.s).map((x) => x.c.name);
}

export function lineupPlayers(club) {
  const byId = Object.fromEntries(club.players.map((p) => [p.id, p]));
  return club.lineup.map((id) => byId[id]).filter(Boolean);
}

export function teamStrength(club) {
  const lp = lineupPlayers(club);
  if (!lp.length) return club.strength || 70;
  return lp.reduce((s, p) => s + p.ovr, 0) / lp.length;
}

export function cardTier(p) {
  if (p.youth) return 'youth';
  if (p.ovr >= 88) return 'toty';
  if (p.ovr >= 82) return 'rare';
  if (p.ovr >= 75) return 'gold';
  return 'silver';
}
export const TIER_HE = { toty: 'כוכב על', rare: 'זהב נדיר', gold: 'זהב', silver: 'כסף', youth: 'פרומו נוער' };

export { shuffle };
