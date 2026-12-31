// החלטות בקריירה: מצבים שמגיעים במהלך העונה, ולכל בחירה יש תוצאה מיידית ותוצאה שמגיעה בהמשך.
import { lineupPlayers, playerValue, rankClubs, LEAGUES } from './data.js';
import { mulberry32, rint, clamp, money } from './util.js';
import { ensureMgmt, wageOf } from './club.js';

const DAYS_TO_DECIDE = 7;

function rng(career, salt) { return mulberry32((career.seed ^ (career.season * 7919)) + career.day * 131 + salt); }
function short(p) { return p.name.split(' ').slice(-1)[0]; }
function myClub(career) { return career.clubs[career.club]; }
function findP(career, id) { return myClub(career).players.find((p) => p.id === id); }
function m1(x) { return Math.round(x * 10) / 10; }
function bump(career, key, d) { career[key] = clamp((career[key] ?? 60) + d, 0, 100); }
function news(career, text) { career.news.unshift({ day: career.day, text }); career.news = career.news.slice(0, 40); }

function schedule(career, eff) { career.effects.push({ id: 'e' + Math.floor(Math.random() * 1e9).toString(36), ...eff }); }

// בוחרים שחקנים לפי מצב הסגל
function stars(club) { return club.players.filter((p) => !p.isUser && !p.onLoan).sort((a, b) => b.ovr - a.ovr); }

// ---- הקטלוג ----
// כל סוג מחזיר החלטה או null אם הוא לא מתאים עכשיו
const KINDS = {
  contract(career, r) {
    const c = myClub(career);
    const p = stars(c).filter((x) => x.age <= 30 && !x.contractDone && !x.unhappy).slice(0, 3)[rint(0, 2, r)];
    if (!p) return null;
    const raise = m1(Math.max(0.3, wageOf(p) * 1.6));
    const bonus = m1(Math.max(0.5, p.valueM * 0.08));
    return {
      kind: 'contract', icon: '✍️', who: p.id, title: `${p.name} רוצה חוזה חדש`,
      text: `הסוכן של ${p.name} (דירוג ${p.ovr}) אומר שהוא מצפה לחוזה משופר, אחרת הוא יתחיל לחפש קבוצה אחרת.`,
      data: { raise, bonus },
      options: [
        { key: 'big', label: 'חוזה משופר ל-4 שנים', short: `מענק חתימה ${money(bonus)} עכשיו, והוא שמח`, long: `עוד ${money(raise)} בשכר בכל אחת מ-3 העונות הבאות` },
        { key: 'fair', label: 'הצעה מאוזנת', short: 'אין עלות עכשיו', long: 'אם הוא יקבל, יעלה לך מעט בשכר. אם לא, הוא יבקש לעזוב בקיץ' },
        { key: 'no', label: 'לסרב', short: 'הוא מאוכזב ומוראל הקבוצה יורד', long: 'אם לא תשנה דעה, הוא יימכר בזול בסוף העונה' },
      ],
      def: 'fair',
    };
  },
  sellStar(career, r) {
    const c = myClub(career);
    const p = stars(c)[rint(0, 1, r)];
    if (!p || p.ovr < 60) return null;
    // קונה הגיוני: קבוצה מליגה אחרת שהשחקן יתאים לרמה שלה
    const fits = Object.values(career.clubs).filter((x) => x.name !== career.club && x.league !== c.league && x.strength >= p.ovr - 3 && x.strength <= p.ovr + 7).map((x) => x.name);
    const buyer = fits[rint(0, Math.max(0, fits.length - 1), r)];
    if (!buyer) return null;
    const fee = m1(p.valueM * (1.5 + r() * 0.4));
    return {
      kind: 'sellStar', icon: '💰', who: p.id, title: `${buyer} מציעה ${money(fee)} על ${p.name}`,
      text: `${buyer} שלחה הצעה רשמית על ${p.name}, השחקן הכי חשוב שלך (דירוג ${p.ovr}). השוק מעריך אותו ב-${money(p.valueM)}.`,
      data: { buyer, fee },
      options: [
        { key: 'sell', label: `למכור ב-${money(fee)}`, short: `${money(fee)} לתקציב, אבל הקהל והחדר כועסים`, long: 'הקבוצה חלשה יותר עד שתמצא מחליף' },
        { key: 'counter', label: `לבקש ${money(fee * 1.3)}`, short: 'אין שינוי עכשיו', long: 'אם הם יסכימו תקבל יותר. אם לא, הם יוותרו והשחקן מאוכזב' },
        { key: 'keep', label: 'לסרב ולהשאיר אותו', short: 'הקהל מריע', long: 'הוא נשאר, ויש סיכוי שהוא לא יהיה מרוצה כמה משחקים' },
      ],
      def: 'keep',
    };
  },
  youth(career) {
    const m = ensureMgmt(career);
    if (m.facilities.youth >= 5) return null;
    const cost = 2 + m.facilities.youth;
    return {
      kind: 'youth', icon: '🌱', title: 'ההנהלה מציעה להשקיע במחלקת הנוער',
      text: `מנהל האקדמיה מבקש ${money(cost)} כדי לשדרג את מחלקת הנוער ולפתוח בית ספר לכדורגל באזור.`,
      data: { cost },
      options: [
        { key: 'invest', label: `להשקיע ${money(cost)}`, short: `${money(cost)} יוצאים מהתקציב, ומחלקת הנוער עולה רמה`, long: 'בעונה הבאה יגיע לאקדמיה כישרון עם פוטנציאל גבוה מאוד' },
        { key: 'small', label: 'מסע סקאוטינג קטן ב-€1M', short: '€1M מהתקציב', long: 'כישרון אחד באקדמיה מקבל פוטנציאל גבוה יותר כבר עכשיו' },
        { key: 'skip', label: 'לא עכשיו', short: 'התקציב נשאר', long: 'מחלקת הנוער נשארת באותה רמה' },
      ],
      def: 'skip',
    };
  },
  style(career, r) {
    const c = myClub(career);
    const want = r() < 0.5 ? 'attack' : 'solid';
    return {
      kind: 'style', icon: '🎯', title: want === 'attack' ? 'האוהדים רוצים כדורגל התקפי' : 'ההנהלה רוצה קבוצה יציבה בהגנה',
      text: want === 'attack' ? `ביציעים של ${c.name} שרים "קדימה להתקפה". האוהדים רוצים לראות יותר שערים.` : 'ההנהלה חוששת מספיגות ורוצה שהקבוצה תהיה קשה לניצחון.',
      data: { want },
      options: [
        { key: 'attack', label: 'לשחק בלחץ גבוה ובהתקפה', short: 'המערך עובר ללחץ גבוה, הקהל מתלהב', long: 'אחרי 6 משחקים: אם הבקעתם הרבה הקהל מאושר, ואם ספגתם הרבה ההנהלה מתעצבנת' },
        { key: 'solid', label: 'לשחק במתפרצות ובזהירות', short: 'המערך עובר למתפרצות, ההנהלה מרוצה', long: 'אחרי 6 משחקים: אם ספגתם מעט ההנהלה מרוצה, ואם הבקעתם מעט הקהל מתלונן' },
        { key: 'own', label: 'להמשיך בדרך שלי', short: 'שום דבר לא משתנה', long: want === 'attack' ? 'הקהל קצת מאוכזב' : 'ההנהלה קצת מאוכזבת' },
      ],
      def: 'own',
    };
  },
  unhappy(career) {
    const c = myClub(career);
    const bench = c.players.filter((p) => !c.lineup.includes(p.id) && !p.isUser && !p.onLoan && !p.injured && p.pos !== 'GK').sort((a, b) => b.ovr - a.ovr);
    const p = bench[0];
    if (!p) return null;
    return {
      kind: 'unhappy', icon: '😠', who: p.id, title: `${p.name} לא מרוצה מהספסל`,
      text: `${p.name} (דירוג ${p.ovr}, ${p.pos}) דפק על הדלת של המשרד: "אני צריך לשחק. אם לא, תמכור אותי."`,
      options: [
        { key: 'promise', label: 'להבטיח לו מקום בהרכב', short: 'הוא נכנס להרכב עכשיו', long: 'אם הוא יפתח לפחות 3 מתוך 5 המשחקים הבאים הוא נרגע. אם לא, הוא יבקש לעזוב והחדר יאבד אמון' },
        { key: 'loan', label: 'להשאיל אותו לעונה', short: 'הוא עוזב לשאר העונה', long: 'בתחילת העונה הבאה הוא חוזר עם ניסיון ודירוג גבוה יותר' },
        { key: 'ignore', label: 'להתעלם', short: 'מוראל הקבוצה יורד', long: 'הוא ממשיך להיות מתוסכל, הדירוג והשווי שלו יורדים' },
      ],
      def: 'ignore',
    };
  },
  budget(career) {
    const c = myClub(career);
    const m = ensureMgmt(career);
    const st = m1(3 + c.capacity / 8000);
    return {
      kind: 'budget', icon: '🏦', title: 'ההנהלה שואלת איך להשתמש בכסף',
      text: 'הבעלים מוכן לאשר אחת מתוך שלוש תוכניות לשנה הקרובה.',
      data: { st },
      options: [
        { key: 'stadium', label: `להגדיל את האצטדיון (${money(st)})`, short: `${money(st)} מהתקציב`, long: 'בעוד 30 יום יש עוד 25% מקומות, ויותר הכנסות מכל משחק בית' },
        { key: 'funds', label: 'לקבל €5M לרכש עכשיו', short: '€5M לתקציב', long: 'ההנהלה מצפה לסיים בחצי העליון. אם לא, תקציב העונה הבאה יקטן' },
        { key: 'train', label: `לשדרג את מתקני האימון (${money(2 + m.facilities.training)})`, short: 'מתקני האימון עולים רמה', long: 'כל השחקנים משתפרים מהר יותר מעכשיו' },
      ],
      def: 'funds',
    };
  },
  injury(career, r) {
    const c = myClub(career);
    const p = c.players.filter((x) => x.injured >= 2 && !x.isUser && x.injAsked !== x.injuredAt).sort((a, b) => b.ovr - a.ovr)[0];
    if (!p) return null;
    p.injAsked = p.injuredAt;
    return {
      kind: 'injury', icon: '🩹', who: p.id, title: `${p.name} רוצה לחזור מפציעה מוקדם`,
      text: `${p.name} אמור לחסר עוד ${p.injured} משחקים, אבל הוא מרגיש טוב ומבקש לשחק כבר עכשיו. הרופא ממליץ לחכות.`,
      data: { risk: r() < 0.45 },
      options: [
        { key: 'rush', label: 'להחזיר אותו עכשיו', short: 'הוא זמין למשחק הבא', long: 'יש סיכון שהוא ייפצע שוב, לתקופה ארוכה יותר' },
        { key: 'wait', label: 'לחכות להחלמה מלאה', short: `הוא חסר עוד ${p.injured} משחקים`, long: 'הוא חוזר בריא לגמרי' },
        { key: 'clinic', label: 'טיפול מיוחד ב-€1M', short: '€1M מהתקציב', long: 'ההחלמה מתקצרת לחצי בלי סיכון' },
      ],
      def: 'wait',
    };
  },
  veteran(career) {
    const c = myClub(career);
    const p = c.players.filter((x) => x.age >= 32 && !x.isUser && !x.vetDone).sort((a, b) => b.age - a.age)[0];
    if (!p) return null;
    return {
      kind: 'veteran', icon: '🧓', who: p.id, title: `מה העתיד של ${p.name}?`,
      text: `${p.name} בן ${p.age} ודירוגו ${p.ovr}. החוזה שלו נגמר בקיץ, והוא שואל מה התוכנית שלך.`,
      options: [
        { key: 'renew', label: 'עוד עונה אחת', short: 'מוראל הקבוצה עולה', long: `עוד ${money(wageOf(p))} בשכר בעונה הבאה, והדירוג שלו ימשיך לרדת` },
        { key: 'coach', label: 'למנות אותו לעוזר מאמן', short: 'הוא פורש מיד ומצטרף לצוות', long: 'עוזר המאמן עולה רמה, והקהל אוהב את זה' },
        { key: 'release', label: 'לשחרר אותו בסוף העונה', short: 'הוא משחק עד הקיץ', long: 'חוסכים את השכר שלו, אבל חלק מהאוהדים מאוכזבים' },
      ],
      def: 'release',
    };
  },
};
export const KIND_ORDER = ['contract', 'sellStar', 'youth', 'style', 'unhappy', 'budget', 'injury', 'veteran'];

// ---- יצירת החלטה חדשה ----
export function tickDecisions(career) {
  if (career.mode !== 'manager') return null;
  const D = career.decisions || (career.decisions = { pending: null, next: career.day + 6, log: [], count: 0 });
  if (!career.effects) career.effects = [];
  if (D.pending) {
    if (career.day > D.pending.deadline) resolveDecision(career, D.pending.def, true);
    return null;
  }
  // פציעה של שחקן מרכזי מקבלת החלטה מיד
  const injured = myClub(career).players.some((p) => p.injured >= 2 && p.ovr >= 60 && !p.isUser && p.injuredAt >= career.day - 1 && p.injAsked !== p.injuredAt);
  if (career.day < D.next && !injured) return null;
  const r = rng(career, D.count);
  const recent = D.log.slice(0, 4).map((x) => x.kind);
  let order = KIND_ORDER.filter((k) => !recent.includes(k));
  if (injured) order = ['injury', ...order];
  else order = order.sort(() => r() - 0.5);
  for (const k of order) {
    const d = KINDS[k](career, r);
    if (!d) continue;
    D.count++;
    D.pending = { id: 'd' + D.count, day: career.day, deadline: career.day + DAYS_TO_DECIDE, ...d };
    D.next = career.day + rint(18, 30, r);
    news(career, `${d.icon} החלטה מחכה לך: ${d.title}`);
    return D.pending;
  }
  D.next = career.day + 5;
  return null;
}

// ---- החלה של בחירה ----
export function resolveDecision(career, key, auto = false) {
  const D = career.decisions;
  const d = D && D.pending;
  if (!d) return null;
  const opt = d.options.find((o) => o.key === key) || d.options.find((o) => o.key === d.def);
  const r = rng(career, D.count * 17 + 3);
  const p = d.who ? findP(career, d.who) : null;
  const res = APPLY[d.kind](career, d, opt.key, p, r) || {};
  const entry = { id: d.id, kind: d.kind, icon: d.icon, title: d.title, choice: opt.label, season: career.season, day: career.day, now: res.now || opt.short, later: opt.long, outcome: res.outcome || null, auto };
  D.log.unshift(entry);
  D.log = D.log.slice(0, 30);
  D.pending = null;
  if (auto) news(career, `⌛ לא הוחלט בזמן: ${d.title}. נבחר "${opt.label}".`);
  return entry;
}

function logOutcome(career, decisionId, text) {
  const e = career.decisions?.log.find((x) => x.id === decisionId);
  if (e) e.outcome = text;
  news(career, text);
}

const APPLY = {
  contract(career, d, key, p, r) {
    if (!p) return { now: 'השחקן כבר לא בקבוצה' };
    p.contractDone = true;
    if (key === 'big') {
      career.budgetM = m1(career.budgetM - d.data.bonus);
      p.happy = true; p.unhappy = false;
      p.ovr = Math.min(99, p.ovr + 1);
      schedule(career, { kind: 'wage', seasonsLeft: 3, amount: d.data.raise, decisionId: d.id, text: `שכר משופר ל${p.name}` });
      bump(career, 'morale', 3);
      return { now: `${p.name} חתם ל-4 שנים ושיפר את הדירוג ל-${p.ovr}` };
    }
    if (key === 'fair') {
      const yes = r() < (p.ovr >= 75 ? 0.45 : 0.7);
      if (yes) {
        schedule(career, { kind: 'wage', seasonsLeft: 2, amount: m1(d.data.raise / 2), decisionId: d.id, text: `שכר משופר ל${p.name}` });
        return { now: `${p.name} הסכים להצעה`, outcome: 'הוא נשאר בקבוצה בשכר מתון' };
      }
      p.unhappy = true;
      schedule(career, { kind: 'leave', atSeason: career.season + 1, pid: p.id, factor: 0.85, decisionId: d.id });
      bump(career, 'morale', -3);
      return { now: `${p.name} דחה את ההצעה וביקש לעזוב בקיץ` };
    }
    p.unhappy = true;
    bump(career, 'morale', -5);
    schedule(career, { kind: 'leave', atSeason: career.season + 1, pid: p.id, factor: 0.6, decisionId: d.id });
    return { now: `${p.name} מאוכזב, ומוראל הקבוצה ירד` };
  },
  sellStar(career, d, key, p, r) {
    if (!p) return { now: 'השחקן כבר לא בקבוצה' };
    const sell = (fee) => {
      const c = myClub(career);
      const buyer = career.clubs[d.data.buyer];
      c.players = c.players.filter((x) => x.id !== p.id);
      c.lineup = c.lineup.filter((id) => id !== p.id);
      if (buyer) { p.club = buyer.name; buyer.players.push(p); }
      while (c.lineup.length < 11) {
        const b = c.players.find((x) => !c.lineup.includes(x.id) && !x.injured);
        if (!b) break; c.lineup.push(b.id);
      }
      career.budgetM = m1(career.budgetM + fee);
      const o = career.objectives?.find((x) => x.id === 'profit'); if (o) o.progress = m1((o.progress || 0) + fee);
      bump(career, 'fans', -10); bump(career, 'morale', -6); bump(career, 'board', 6);
    };
    if (key === 'sell') { sell(d.data.fee); return { now: `${p.name} נמכר ל${d.data.buyer} ב-${money(d.data.fee)}` }; }
    if (key === 'counter') {
      if (r() < 0.5) { sell(m1(d.data.fee * 1.3)); return { now: `${d.data.buyer} הסכימה! ${p.name} נמכר ב-${money(d.data.fee * 1.3)}` }; }
      p.unhappy = true; p.unhappyUntil = (career.matchday || 0) + 4;
      schedule(career, { kind: 'mood', matches: 4, pid: p.id, decisionId: d.id });
      return { now: `${d.data.buyer} ויתרה. ${p.name} מאוכזב שהעסקה לא נסגרה` };
    }
    bump(career, 'fans', 6);
    if (r() < 0.4) {
      p.unhappy = true;
      schedule(career, { kind: 'mood', matches: 4, pid: p.id, decisionId: d.id });
      return { now: `הקהל שמח, אבל ${p.name} קצת מאוכזב` };
    }
    return { now: `${p.name} נשאר והקהל מריע`, outcome: 'הוא שמח להישאר' };
  },
  youth(career, d, key, p, r) {
    const m = ensureMgmt(career);
    if (key === 'invest') {
      career.budgetM = m1(career.budgetM - d.data.cost);
      m.facilities.youth = Math.min(5, m.facilities.youth + 1);
      schedule(career, { kind: 'prodigy', atSeason: career.season + 1, decisionId: d.id });
      bump(career, 'board', 3);
      return { now: `מחלקת הנוער עלתה לרמה ${m.facilities.youth}` };
    }
    if (key === 'small') {
      const c = myClub(career);
      career.budgetM = m1(career.budgetM - 1);
      const y = c.academy.slice().sort((a, b) => b.pot - a.pot)[0];
      if (y) { y.pot = Math.min(94, y.pot + rint(4, 7, r)); return { now: `הפוטנציאל של ${y.name} עלה ל-${y.pot}` }; }
      return { now: 'לא נמצא כישרון באקדמיה' };
    }
    return { now: 'מחלקת הנוער נשארה כמו שהיא' };
  },
  style(career, d, key) {
    const c = myClub(career);
    if (key === 'own') { bump(career, d.data.want === 'attack' ? 'fans' : 'board', -4); return {}; }
    c.style = key === 'attack' ? 'highpress' : 'counter';
    c.tactics = { ...(c.tactics || {}), pressure: key === 'attack' ? 1.35 : 0.8, line: key === 'attack' ? 1 : -1, style: c.style };
    bump(career, key === 'attack' ? 'fans' : 'board', 6);
    schedule(career, { kind: 'styleCheck', matches: 6, gf: 0, ga: 0, n: 0, style: key, decisionId: d.id });
    return { now: key === 'attack' ? 'הקבוצה עברה ללחץ גבוה' : 'הקבוצה עברה למשחק מתפרצות' };
  },
  unhappy(career, d, key, p) {
    if (!p) return { now: 'השחקן כבר לא בקבוצה' };
    const c = myClub(career);
    if (key === 'promise') {
      const xi = lineupPlayers(c);
      let i = xi.findIndex((q) => q.pos === p.pos);
      if (i < 0) i = xi.findIndex((q) => q.pos !== 'GK' && q.ovr <= p.ovr);
      if (i < 0) i = 10;
      c.lineup[i] = p.id;
      p.promise = { starts: 0 };
      schedule(career, { kind: 'promise', matches: 5, pid: p.id, decisionId: d.id });
      return { now: `${p.name} נכנס להרכב הפותח` };
    }
    if (key === 'loan') {
      p.onLoan = true;
      c.lineup = c.lineup.filter((id) => id !== p.id);
      schedule(career, { kind: 'loanBack', atSeason: career.season + 1, pid: p.id, decisionId: d.id });
      return { now: `${p.name} יצא להשאלה עד סוף העונה` };
    }
    p.unhappy = true;
    p.ovr = Math.max(45, p.ovr - 2); p.valueM = playerValue(p.ovr, p.age) * 0.8;
    bump(career, 'morale', -5);
    return { now: `${p.name} מתוסכל והדירוג שלו ירד ל-${p.ovr}` };
  },
  budget(career, d, key) {
    const m = ensureMgmt(career);
    if (key === 'stadium') {
      career.budgetM = m1(career.budgetM - d.data.st);
      schedule(career, { kind: 'stadium', atDay: career.day + 30, season: career.season, decisionId: d.id });
      return { now: 'עבודות ההרחבה התחילו' };
    }
    if (key === 'funds') {
      career.budgetM = m1(career.budgetM + 5);
      schedule(career, { kind: 'expect', atSeason: career.season + 1, decisionId: d.id });
      return { now: '€5M נוספו לתקציב הרכש' };
    }
    const cost = 2 + m.facilities.training;
    career.budgetM = m1(career.budgetM - cost);
    m.facilities.training = Math.min(5, m.facilities.training + 1);
    return { now: `מתקני האימון עלו לרמה ${m.facilities.training}` };
  },
  injury(career, d, key, p) {
    if (!p) return { now: 'השחקן כבר לא בקבוצה' };
    if (key === 'rush') {
      const was = p.injured;
      p.injured = 0;
      if (d.data.risk) schedule(career, { kind: 'reinjure', matches: 1, pid: p.id, days: was * 2 + 1, decisionId: d.id });
      else schedule(career, { kind: 'note', matches: 2, decisionId: d.id, text: `🙌 ${p.name} חזר מוקדם בלי בעיות` });
      return { now: `${p.name} חזר לסגל` };
    }
    if (key === 'clinic') {
      career.budgetM = m1(career.budgetM - 1);
      p.injured = Math.max(1, Math.floor(p.injured / 2));
      return { now: `ההחלמה של ${p.name} התקצרה, הוא חסר עוד ${p.injured} משחקים` };
    }
    return { now: `${p.name} ממשיך בהחלמה` };
  },
  veteran(career, d, key, p) {
    if (!p) return { now: 'השחקן כבר לא בקבוצה' };
    p.vetDone = true;
    if (key === 'renew') {
      bump(career, 'morale', 4);
      schedule(career, { kind: 'wage', seasonsLeft: 1, amount: m1(wageOf(p)), decisionId: d.id, text: `שכר ל${p.name}` });
      return { now: `${p.name} חתם לעוד עונה` };
    }
    if (key === 'coach') {
      const c = myClub(career);
      c.players = c.players.filter((x) => x.id !== p.id);
      c.lineup = c.lineup.filter((id) => id !== p.id);
      while (c.lineup.length < 11) { const b = c.players.find((x) => !c.lineup.includes(x.id) && !x.injured); if (!b) break; c.lineup.push(b.id); }
      const m = ensureMgmt(career);
      m.staff.assistant = Math.min(5, m.staff.assistant + 1);
      bump(career, 'fans', 6);
      return { now: `${p.name} פרש והצטרף לצוות. עוזר המאמן ברמה ${m.staff.assistant}` };
    }
    schedule(career, { kind: 'leave', atSeason: career.season + 1, pid: p.id, factor: 0, free: true, decisionId: d.id });
    bump(career, 'fans', -3);
    return { now: `${p.name} ישוחרר בקיץ` };
  },
};

// ---- תוצאות שמגיעות אחרי משחק ----
export function effectsAfterMatch(career, myGoals, oppGoals) {
  if (!career.effects) return [];
  const notes = [];
  const c = myClub(career);
  for (const e of career.effects.slice()) {
    if (e.matches == null) continue;
    const p = e.pid ? findP(career, e.pid) : null;
    if (e.kind === 'promise' && p && c.lineup.includes(p.id)) p.promise = { starts: (p.promise?.starts || 0) + 1 };
    if (e.kind === 'styleCheck') { e.gf += myGoals; e.ga += oppGoals; e.n++; }
    e.matches--;
    if (e.matches > 0) continue;
    career.effects = career.effects.filter((x) => x !== e);
    if (e.kind === 'promise') {
      if (!p) continue;
      if ((p.promise?.starts || 0) >= 3) { p.unhappy = false; logOutcome(career, e.decisionId, `🤝 ההבטחה נשמרה: ${p.name} מרוצה`); }
      else {
        p.unhappy = true; bump(career, 'morale', -6);
        schedule(career, { kind: 'leave', atSeason: career.season + 1, pid: p.id, factor: 0.75, decisionId: e.decisionId });
        logOutcome(career, e.decisionId, `💔 ההבטחה ל${p.name} לא נשמרה. הוא ביקש לעזוב והחדר איבד אמון`);
      }
    } else if (e.kind === 'styleCheck') {
      const gf = e.gf / Math.max(1, e.n), ga = e.ga / Math.max(1, e.n);
      let t;
      if (e.style === 'attack') {
        if (gf >= 1.6) { bump(career, 'fans', 10); t = `🔥 הכדורגל ההתקפי עובד: ${e.gf} שערים ב-${e.n} משחקים, והקהל בעננים`; }
        else { bump(career, 'fans', -4); t = `😕 הלחץ הגבוה לא הביא שערים (${e.gf} ב-${e.n} משחקים)`; }
        if (ga >= 1.8) { bump(career, 'board', -8); t += '. ההנהלה מודאגת מהספיגות'; }
      } else {
        if (ga <= 1) { bump(career, 'board', 10); t = `🧱 ההגנה מחזיקה: רק ${e.ga} ספיגות ב-${e.n} משחקים, וההנהלה מרוצה`; }
        else { bump(career, 'board', -4); t = `😕 המשחק הזהיר לא עצר את הספיגות (${e.ga} ב-${e.n} משחקים)`; }
        if (gf < 1) { bump(career, 'fans', -8); t += '. הקהל משתעמם'; }
      }
      logOutcome(career, e.decisionId, t);
    } else if (e.kind === 'reinjure') {
      if (!p) continue;
      p.injured = e.days; p.injuredAt = career.day;
      if (c.lineup.includes(p.id)) { const b = c.players.find((x) => !c.lineup.includes(x.id) && !x.injured && x.pos === p.pos) || c.players.find((x) => !c.lineup.includes(x.id) && !x.injured && x.pos !== 'GK'); if (b) c.lineup[c.lineup.indexOf(p.id)] = b.id; }
      logOutcome(career, e.decisionId, `🤕 ${p.name} נפצע שוב אחרי החזרה המוקדמת ויחסר ${p.injured} משחקים`);
      notes.push(`🤕 ${p.name} נפצע שוב`);
    } else if (e.kind === 'mood') {
      if (p) { p.unhappy = false; logOutcome(career, e.decisionId, `🙂 ${p.name} התגבר על האכזבה`); }
    } else if (e.kind === 'note') {
      logOutcome(career, e.decisionId, e.text);
    }
  }
  return notes;
}

// ---- תוצאות שמגיעות ביום מסוים ----
export function effectsOnDay(career) {
  if (!career.effects) return;
  for (const e of career.effects.slice()) {
    if (e.atDay == null || e.season !== career.season || career.day < e.atDay) continue;
    career.effects = career.effects.filter((x) => x !== e);
    if (e.kind === 'stadium') {
      const c = myClub(career);
      const add = Math.round(c.capacity * 0.25 / 100) * 100;
      c.capacity += add;
      logOutcome(career, e.decisionId, `🏟️ ההרחבה הסתיימה: ${c.stadium} מחזיק עכשיו ${c.capacity.toLocaleString('he-IL')} צופים`);
    }
  }
}

// ---- תוצאות של סוף עונה ----
export function effectsNewSeason(career, myPos, leagueSize) {
  if (!career.effects) career.effects = [];
  const c = myClub(career);
  const lines = [];
  for (const e of career.effects.slice()) {
    if (e.kind === 'wage') {
      career.budgetM = m1(career.budgetM - e.amount);
      lines.push(`${e.text}: ${money(e.amount)}`);
      e.seasonsLeft--;
      if (e.seasonsLeft <= 0) career.effects = career.effects.filter((x) => x !== e);
      continue;
    }
    if (e.atSeason == null || career.season < e.atSeason) continue;
    career.effects = career.effects.filter((x) => x !== e);
    const p = e.pid ? findP(career, e.pid) : null;
    if (e.kind === 'leave') {
      if (!p) continue;
      if (!e.free && !p.unhappy) { logOutcome(career, e.decisionId, `🤝 ${p.name} נשאר בסוף, כי הוא כבר מרוצה`); continue; }
      c.players = c.players.filter((x) => x.id !== p.id);
      c.lineup = c.lineup.filter((id) => id !== p.id);
      const fee = m1(p.valueM * e.factor);
      if (!e.free) career.budgetM = m1(career.budgetM + fee);
      const dest = rankClubs(career.clubs).filter((n) => n !== career.club)[rint(3, 30, mulberry32(career.seed + career.season))];
      if (dest && career.clubs[dest]) { p.club = dest; p.unhappy = false; career.clubs[dest].players.push(p); }
      logOutcome(career, e.decisionId, e.free ? `👋 ${p.name} עזב בתום החוזה` : `👋 ${p.name} עזב ל${dest} ב-${money(fee)}`);
    } else if (e.kind === 'loanBack') {
      if (!p) continue;
      p.onLoan = false; p.ovr = Math.min(99, p.ovr + rint(1, 3, mulberry32(career.seed + 9))); p.valueM = playerValue(p.ovr, p.age); p.unhappy = false;
      logOutcome(career, e.decisionId, `🔁 ${p.name} חזר מההשאלה עם דירוג ${p.ovr}`);
    } else if (e.kind === 'prodigy') {
      const r = mulberry32(career.seed + career.season * 3);
      const y = c.academy.slice().sort((a, b) => a.pot - b.pot)[0];
      if (y) { y.pot = rint(84, 90, r); y.ovr = Math.max(y.ovr, rint(54, 60, r)); y.prodigy = true; logOutcome(career, e.decisionId, `⭐ ההשקעה בנוער השתלמה: ${y.name} הגיע לאקדמיה עם פוטנציאל ${y.pot}`); }
    } else if (e.kind === 'expect') {
      const ok = myPos > 0 && myPos <= Math.ceil(leagueSize / 2);
      if (ok) { bump(career, 'board', 8); logOutcome(career, e.decisionId, `✅ עמדת בציפיות של ההנהלה אחרי תוספת הרכש (מקום ${myPos})`); }
      else { career.budgetM = m1(career.budgetM - 5); bump(career, 'board', -12); logOutcome(career, e.decisionId, `📉 ההנהלה לא מרוצה (מקום ${myPos}) והורידה €5M מהתקציב`); }
    }
  }
  return lines;
}

// מצב ההנהלה והקהל במילים
export function moodWord(v) { return v >= 80 ? 'מצוין' : v >= 60 ? 'טוב' : v >= 40 ? 'בינוני' : v >= 20 ? 'חלש' : 'במשבר'; }
export { LEAGUES };
