// מנוע הקריירה: יצירה, לוח שנה, משחקים, טבלאות, עצי נוקאאוט, כלכלה וחוקי התקדמות.
import { updateForm } from './form.js';
import { LEAGUES, LEAGUE_KEYS, buildWorld, makeFreeAgents, makeScoutPool, teamStrength, lineupPlayers, makePlayer, playerValue, playerSalary, rankClubs, COMPS, pickBestXI, formationOf } from './data.js';
import { mulberry32, rint, clamp, pick, shuffle, colorDist, uid, money } from './util.js';
import { ensureMgmt, lvl, gateIncome, afterMatchInjuries, applyPromotion, migrateWorld, installCustomClub, BUDGET_PRESETS, setupCost, clearInjuredFromLineup } from './club.js';
import { tickDecisions, effectsAfterMatch, effectsOnDay, effectsNewSeason } from './decisions.js';
import { payAfterMatch } from './player-pro.js';

export const YEAR = 2027;
export const MONTHS_HE = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
export const DAYS_HE = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
export const ROUND_HE = ['שמינית גמר', 'רבע גמר', 'חצי גמר', 'גמר'];

export const DIFFICULTY = {
  beginner: { label: 'מתחיל', aiSpeed: 0.66, pressure: 0.55, tackle: 0.28, shotAcc: 0.42, gkSave: 0.48, gkSpeed: 7.4, gkReach: 2.8, playerSpeed: 1.04 },
  amateur: { label: 'חובבן', aiSpeed: 0.74, pressure: 0.64, tackle: 0.35, shotAcc: 0.5, gkSave: 0.55, gkSpeed: 8.0, gkReach: 2.95, playerSpeed: 1.02 },
  easy: { label: 'חצי מקצועי', aiSpeed: 0.80, pressure: 0.72, tackle: 0.42, shotAcc: 0.56, gkSave: 0.60, gkSpeed: 8.6, gkReach: 3.10, playerSpeed: 1.00 },
  medium: { label: 'מקצועי', aiSpeed: 0.96, pressure: 0.96, tackle: 0.64, shotAcc: 0.72, gkSave: 0.70, gkSpeed: 10.6, gkReach: 3.55, playerSpeed: 0.98 },
  hard: { label: 'רמה עולמית', aiSpeed: 1.06, pressure: 1.15, tackle: 0.78, shotAcc: 0.83, gkSave: 0.77, gkSpeed: 12.0, gkReach: 3.90, playerSpeed: 0.95 },
  legendary: { label: 'אגדי', aiSpeed: 1.13, pressure: 1.28, tackle: 0.88, shotAcc: 0.90, gkSave: 0.82, gkSpeed: 13.4, gkReach: 4.15, playerSpeed: 0.93 },
};

export function dayDate(day) { return new Date(YEAR, 0, day); }
export function dayLabel(day) { const d = dayDate(day); return `${d.getDate()} ב${MONTHS_HE[d.getMonth()]}`; }
export function monthOfDay(day) { return dayDate(day).getMonth(); }
export function daysInMonth(m) { return new Date(YEAR, m + 1, 0).getDate(); }
export function firstDayOfMonth(m) { return Math.round((new Date(YEAR, m, 1) - new Date(YEAR, 0, 1)) / 86400000) + 1; }
export function weekdayOf(day) { return dayDate(day).getDay(); }

const SAT0 = 2; // 2 בינואר 2027 הוא שבת
const WED0 = 6; // 6 בינואר 2027 הוא יום רביעי
const UCL_DAYS = [WED0 + 7 * 8, WED0 + 7 * 15, WED0 + 7 * 22, WED0 + 7 * 28];
const CWC_DAYS = [WED0 + 7 * 31, WED0 + 7 * 36, WED0 + 7 * 40, WED0 + 7 * 44];
// הגביע היבשתי: הגביע השני, ביום חמישי בשבוע שאחרי גביע האלופות
const ECL_DAYS = [WED0 + 1 + 7 * 9, WED0 + 1 + 7 * 16, WED0 + 1 + 7 * 23, WED0 + 1 + 7 * 29];
export const CUP_KEYS = ['ucl', 'ecl', 'cwc'];

export function transferWindowOpen(day) { return (day >= 1 && day <= 45) || (day >= 166 && day <= 243); }
// כמה ימים נשארו עד שהחלון נסגר (0 ביום הסגירה). null כשהחלון סגור
export function daysToDeadline(day) { if (!transferWindowOpen(day)) return null; return (day <= 45 ? 45 : 243) - day; }
export function windowLabel(day) {
  if (transferWindowOpen(day)) return day <= 45 ? 'חלון ינואר פתוח עד 14 בפברואר' : 'חלון הקיץ פתוח עד 31 באוגוסט';
  return day < 166 ? 'החלון סגור • נפתח ב-15 ביוני' : 'החלון סגור • נפתח בינואר הבא';
}

function roundRobin(teams, r) {
  const t = shuffle(teams, r);
  if (t.length % 2) t.push(null);
  const n = t.length;
  const rounds = [];
  const arr = t.slice();
  for (let k = 0; k < n - 1; k++) {
    const m = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i], b = arr[n - 1 - i];
      if (a && b) m.push(k % 2 ? [b, a] : [a, b]);
    }
    rounds.push(m);
    arr.splice(1, 0, arr.pop());
  }
  return rounds.concat(rounds.map((m) => m.map(([a, b]) => [b, a])));
}

// פלייאוף בסגנון ליגת העל: אחרי העונה הסדירה 6 הראשונות משחקות זו מול זו פעמיים, ו-8 האחרונות פעם אחת. הנקודות נשמרות
export const PLAYOFF_LEAGUES = { israel: { top: 6 } };
export function maybeBuildPlayoff(career) {
  career.playoff = career.playoff || {};
  for (const lk of Object.keys(PLAYOFF_LEAGUES)) {
    const sch = career.schedule[lk];
    if (!sch || !sch.length || career.playoff[lk] || !career.splitSeason) continue;
    if (sch.some((rd) => !rd.po && rd.matches.some((m) => m.hs == null))) continue;
    const tbl = sortedTable(career, lk).map((x) => x.name);
    const n = PLAYOFF_LEAGUES[lk].top;
    const top = tbl.slice(0, n), bottom = tbl.slice(n);
    const rr = (teams, twice) => {
      const t = teams.slice(); if (t.length % 2) t.push(null);
      const k = t.length, out = [];
      for (let j = 0; j < k - 1; j++) { const m = []; for (let i = 0; i < k / 2; i++) { const a = t[i], b = t[k - 1 - i]; if (a && b) m.push(j % 2 ? [b, a] : [a, b]); } out.push(m); t.splice(1, 0, t.pop()); }
      return twice ? out.concat(out.map((m) => m.map(([a, b]) => [b, a]))) : out;
    };
    const lastDay = Math.max(...sch.map((x) => x.day));
    const up = rr(top, true), dn = rr(bottom, false);
    const R = Math.max(up.length, dn.length);
    let rdNo = sch.length;
    for (let i = 0; i < R; i++) {
      const day = lastDay + 14 + 7 * i;
      const matches = [...(up[i] || []).map(([h, a]) => ({ h, a, hs: null, as: null, po: 'top' })), ...(dn[i] || []).map(([h, a]) => ({ h, a, hs: null, as: null, po: 'bottom' }))];
      if (matches.length) sch.push({ day, rd: ++rdNo, po: true, matches });
    }
    career.playoff[lk] = { top, bottom };
    if (career.league === lk) {
      const inTop = top.includes(career.club);
      addNews(career, inTop ? `🏆 העונה הסדירה נגמרה! ${career.club} בפלייאוף העליון ונאבקת על האליפות.` : `⚔️ העונה הסדירה נגמרה. ${career.club} בפלייאוף התחתון ונאבקת להישאר בליגה.`);
      rebuildFixtures(career);
    }
  }
}

function buildLeagueSchedule(career, r) {
  const sched = {};
  for (const lk of LEAGUE_KEYS) {
    const teams = Object.values(career.clubs).filter((c) => c.league === lk).map((c) => c.name);
    if (teams.length < 2) { sched[lk] = []; continue; }
    const rounds = roundRobin(teams, r);
    const R = rounds.length;
    // בליגת העל העונה הסדירה קצרה יותר, כדי שיהיה מקום לפלייאוף העליון והתחתון
    const span = PLAYOFF_LEAGUES[lk] ? 30 : 45;
    sched[lk] = rounds.map((m, i) => ({ day: SAT0 + 7 * Math.round(1 + (i * span) / Math.max(1, R - 1)), rd: i + 1, matches: m.map(([h, a]) => ({ h, a, hs: null, as: null })) }));
  }
  return sched;
}

function emptyStandings(career) {
  const st = {};
  for (const lk of LEAGUE_KEYS) {
    st[lk] = {};
    for (const c of Object.values(career.clubs)) if (c.league === lk) st[lk][c.name] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
  }
  return st;
}

function buildBracket(names, days, label, r) {
  const seeded = shuffle(names, r);
  const r16 = [];
  for (let i = 0; i < 16; i += 2) r16.push({ h: seeded[i], a: seeded[i + 1], hs: null, as: null, pens: null, winner: null });
  return { label, roundIdx: 0, days, rounds: [r16, [], [], []], champion: null };
}

function buildBrackets(career, r) {
  const ranked = rankClubs(career.clubs);
  // קבוצה מליגה שנייה לא נכנסת לגביע האלופות ולמונדיאל
  const top = (LEAGUES[career.clubs[career.club].league].level || 1) >= 0.85;
  let ucl = ranked.slice(0, 16);
  // הקבוצה שלך משחקת בגביע האלופות אם היא בין 16 החזקות, ואחרת בגביע היבשתי
  const strongMine = ranked.indexOf(career.club) >= 0 && ranked.indexOf(career.club) < 24;
  if (top && strongMine && !ucl.includes(career.club)) ucl[15] = career.club;
  const firstTier = ranked.filter((n) => (LEAGUES[career.clubs[n].league].level || 1) >= 0.85);
  const ecl = firstTier.filter((n) => !ucl.includes(n) && n !== career.club).slice(0, 16);
  if (top && !ucl.includes(career.club)) ecl[15] = career.club;
  const perLeague = [];
  for (const lk of LEAGUE_KEYS) perLeague.push(...ranked.filter((n) => career.clubs[n].league === lk).slice(0, 3));
  let cwc = perLeague.slice(0, 15);
  if (top && !cwc.includes(career.club)) cwc.push(career.club);
  else cwc.push(ranked.find((n) => !cwc.includes(n)));
  return { ucl: buildBracket(ucl, UCL_DAYS, COMPS.ucl.label, r), ecl: buildBracket(ecl, ECL_DAYS, COMPS.ecl.label, r), cwc: buildBracket(cwc, CWC_DAYS, COMPS.cwc.label, r) };
}

export function rebuildFixtures(career) {
  const fx = [];
  const club = career.club;
  for (const rd of career.schedule[career.league]) {
    for (const m of rd.matches) {
      if (m.h === club || m.a === club) {
        fx.push({ day: rd.day, comp: 'league', compLabel: LEAGUES[career.league].name, opponent: m.h === club ? m.a : m.h, home: m.h === club, played: m.hs != null, score: m.hs != null ? (m.h === club ? `${m.hs}-${m.as}` : `${m.as}-${m.hs}`) : null });
      }
    }
  }
  for (const key of CUP_KEYS) {
    const b = career.brackets[key];
    if (!b) continue;
    b.rounds.forEach((round, ri) => {
      for (const t of round) {
        if (t.h === club || t.a === club) {
          fx.push({ day: b.days[ri], comp: key, compLabel: `${b.label} • ${ROUND_HE[ri]}`, opponent: t.h === club ? t.a : t.h, home: t.h === club, played: t.hs != null, round: ri, score: t.hs != null ? (t.h === club ? `${t.hs}-${t.as}` : `${t.as}-${t.hs}`) : null });
        }
      }
    });
  }
  fx.sort((a, b) => a.day - b.day);
  career.fixtures = fx;
}

export function nextFixture(career) {
  return career.fixtures.find((f) => !f.played) || null;
}

function makeObjectives(career) {
  const st = teamStrength(career.clubs[career.club]);
  const rank = Object.values(career.clubs).filter((c) => c.league === career.league).sort((a, b) => teamStrength(b) - teamStrength(a)).findIndex((c) => c.name === career.club) + 1;
  if (LEAGUES[career.league].second) {
    const n = Object.values(career.clubs).filter((c) => c.league === career.league).length;
    const up = rank <= 4 || career.budgetPreset === 'big';
    return [
      { id: 'table', text: up ? 'לעלות לליגת העל (שני המקומות הראשונים)' : 'לסיים בחצי העליון של הטבלה', target: up ? 2 : Math.ceil(n / 2), done: false },
      { id: 'youth', text: 'לקדם לפחות כישרון נוער אחד לסגל הבוגר', target: 1, progress: 0, done: false },
      { id: 'profit', text: 'להרוויח €1M ממכירות שחקנים', target: 1, progress: 0, done: false },
    ];
  }
  return [
    { id: 'table', text: rank <= 2 ? 'לזכות באליפות הליגה' : rank <= 4 ? 'לסיים בשלושת המקומות הראשונים' : 'לסיים בחצי העליון של הטבלה', target: rank <= 2 ? 1 : rank <= 4 ? 3 : 3, done: false },
    { id: 'youth', text: 'לקדם לפחות כישרון נוער אחד לסגל הבוגר', target: 1, progress: 0, done: false },
    { id: 'profit', text: st > 80 ? 'להרוויח €10M ממכירות שחקנים' : 'להרוויח €4M ממכירות שחקנים', target: st > 80 ? 10 : 4, progress: 0, done: false },
  ];
}

export function createCareer(opts) {
  const seed = Math.floor(Math.random() * 1e9);
  const r = mulberry32(seed);
  const clubs = buildWorld(seed);
  if (opts.ultimate) opts = { ...opts, club: installUltimateClub(clubs, opts, r) };
  if (opts.custom) opts = { ...opts, mode: 'manager', league: opts.custom.league || 'leumit', club: installCustomClub(clubs, { ...opts, seed }, r) };
  const career = {
    id: 'career_' + Date.now(),
    version: 5,
    seed,
    name: opts.name || 'איתי כהן',
    mode: opts.mode,
    league: opts.league,
    club: opts.club,
    difficulty: opts.difficulty || 'medium',
    season: 1,
    day: 1,
    matchday: 1,
    budgetM: clubs[opts.club].budgetM,
    selectedKit: 'home',
    opponentKit: 'auto',
    activeTab: 'm_match',
    calendarMonthIdx: 0,
    tableView: opts.league,
    commentary: opts.commentary !== false,
    look: { skin: opts.skin || 'tan', hair: opts.hair || 'short', boots: opts.boots || '#22c55e' },
    playerForm: 72,
    playerBenched: false,
    playerBenchMatches: 0,
    playerTrialMatches: 0,
    playerRatingSum: 0,
    playerRatingCount: 0,
    playerContract: null,
    playerOffers: [],
    userPlayerId: null,
    clubs,
    standings: null,
    brackets: null,
    schedule: null,
    fixtures: [],
    purchasedIds: [],
    signedFreeAgentIds: [],
    soldIds: [],
    freeAgents: makeFreeAgents(seed),
    scoutPool: makeScoutPool(seed),
    matchHistory: [],
    talkPartner: '',
    talkLog: [],
    morale: 70,
    objectives: [],
    trophies: [],
    loans: [],
    news: [],
    stats: { goals: 0, assists: 0, apps: 0 },
    ultimate: !!opts.ultimate,
    packsOpened: 0,
    training: { focus: 'balanced', intensity: 2, log: [] },
    created: !!opts.custom,
    board: 60,
    fans: 60,
    decisions: { pending: null, next: 9, log: [], count: 0 },
    effects: [],
  };
  if (opts.ultimate) career.budgetM = 25;
  if (opts.mode === 'manager') ensureMgmt(career);
  if (opts.custom) {
    const cfg = opts.custom;
    const pre = BUDGET_PRESETS[cfg.budget] || BUDGET_PRESETS.normal;
    const lv = { training: 1, youth: 1, medical: 1, assistant: 1, fitness: 1, scout: 1, ...(cfg.levels || {}) };
    career.mgmt = { facilities: { training: lv.training, youth: lv.youth, medical: lv.medical }, staff: { assistant: lv.assistant, fitness: lv.fitness, scout: lv.scout } };
    career.budgetM = Math.max(0.5, Math.round((pre.budgetM - setupCost(lv) - (cfg.stadiumCost || 0)) * 10) / 10);
    career.board = pre.board; career.fans = 55;
    career.budgetPreset = cfg.budget || 'normal';
  }
  const club = clubs[opts.club];
  if (opts.mode === 'player') {
    const p = makePlayer({ pos: opts.pos || 'ST', ovr: 70, age: 18, nation: LEAGUES[opts.league].nation, r, club: club.name, idPrefix: 'u' });
    p.name = career.name;
    p.num = clamp(parseInt(opts.num, 10) || 9, 1, 99);
    p.skin = career.look.skin; p.hair = career.look.hair; p.boots = career.look.boots;
    p.pot = 92; p.isUser = true;
    p.stats = p.stats.map((s) => clamp(s + 2, 30, 99));
    club.players.forEach((q) => { if (q.num === p.num) q.num = 30 + rint(0, 60, r); });
    club.players.push(p);
    // מכניסים את השחקן להרכב במקום שחקן באותה עמדה (או עמדה דומה)
    const lp = lineupPlayers(club);
    const near = { ST: ['ST'], LW: ['LW', 'RW'], RW: ['RW', 'LW'], CAM: ['CM', 'CDM'], CM: ['CM', 'CDM'] }[p.pos] || ['ST'];
    let idx = lp.findIndex((q) => near.includes(q.pos));
    if (idx < 0) idx = 9;
    club.lineup[idx] = p.id;
    career.userPlayerId = p.id;
    career.playerContract = { club: club.name, yearsLeft: 3, salaryM: 0.6 };
    career.talkPartner = club.coach;
    career.talkLog = [{ sender: 'npc', author: club.coach, text: `ברוך הבא ל${club.name}, ${career.name}! אני ${club.coach}, המאמן שלך. תעבוד קשה באימונים ותקבל דקות.` }];
  } else if (opts.custom) {
    career.talkPartner = 'יו״ר המועדון';
    career.talkLog = [{ sender: 'npc', author: 'יו״ר המועדון', text: `${career.name}, ברוך הבא ל${club.name}! המועדון נולד היום ומתחיל ב${LEAGUES[career.league].name}. ${(BUDGET_PRESETS[career.budgetPreset] || BUDGET_PRESETS.normal).text}. יש לך ${money(career.budgetM)} לרכש.` }];
  } else if (opts.ultimate) {
    career.talkPartner = 'המנהל המקצועי';
    career.talkLog = [{ sender: 'npc', author: 'המנהל המקצועי', text: `${career.name}, הקבוצה החדשה שלך ${club.name} מוכנה! יש לך €25M לחבילות, קניות ומכירות. תבנה סגל של אלופים.` }];
  } else {
    career.talkPartner = 'המנהל המקצועי';
    career.talkLog = [{ sender: 'npc', author: 'המנהל המקצועי', text: `שלום ${career.name}, ברוך הבא לתפקיד המאמן של ${club.name}. התקציב שלך ${club.budgetM} מיליון אירו. ההנהלה סומכת עליך.` }];
  }
  career.schedule = buildLeagueSchedule(career, r);
  career.splitSeason = true; career.playoff = {};
  career.standings = emptyStandings(career);
  career.brackets = buildBrackets(career, r);
  career.objectives = opts.mode === 'manager' ? makeObjectives(career) : [];
  rebuildFixtures(career);
  addNews(career, `העונה נפתחת! ${club.name} מתחילה את הדרך ב${LEAGUES[career.league].name}.`);
  return career;
}

export function addNews(career, text) {
  career.news.unshift({ day: career.day, text });
  career.news = career.news.slice(0, 30);
}

// ---- סימולציה ----
function poisson(l, r) {
  const L = Math.exp(-l);
  let k = 0, p = 1;
  do { k++; p *= r(); } while (p > L && k < 12);
  return k - 1;
}

export function clubPower(career, name) {
  const c = career.clubs[name];
  let s = teamStrength(c) * (LEAGUES[c.league].level * 0.5 + 0.5);
  if (name === career.club && career.mode === 'manager') s += (career.morale - 60) / 20 + (lvl(career, 'assistant') - 3) * 0.3;
  return s;
}

export function simScore(career, h, a, r = Math.random, knockout = false) {
  const sh = clubPower(career, h), sa = clubPower(career, a);
  const lh = clamp(1.3 + (sh - sa) * 0.085 + 0.18, 0.15, 4.2);
  const la = clamp(1.1 + (sa - sh) * 0.085, 0.15, 4.2);
  const hs = poisson(lh, r), as = poisson(la, r);
  let pens = null;
  if (knockout && hs === as) {
    let ph = 0, pa = 0;
    for (let i = 0; i < 5; i++) { if (r() < 0.76) ph++; if (r() < 0.76) pa++; }
    while (ph === pa) { if (r() < 0.76) ph++; if (r() < 0.74) pa++; }
    pens = [ph, pa];
  }
  return { hs, as, pens };
}

function applyLeague(career, lk, h, a, hs, as) {
  const t = career.standings[lk];
  const H = t[h], A = t[a];
  if (!H || !A) return;
  H.p++; A.p++; H.gf += hs; H.ga += as; A.gf += as; A.ga += hs;
  if (hs > as) { H.w++; A.l++; H.pts += 3; }
  else if (hs < as) { A.w++; H.l++; A.pts += 3; }
  else { H.d++; A.d++; H.pts++; A.pts++; }
}

export function sortedTable(career, lk) {
  const po = career.playoff && career.playoff[lk];
  const grp = (n) => (po ? (po.top.includes(n) ? 0 : 1) : 0);
  return Object.entries(career.standings[lk] || {}).map(([name, s]) => ({ name, ...s, gd: s.gf - s.ga, group: po ? (grp(name) ? 'bottom' : 'top') : null }))
    .sort((x, y) => grp(x.name) - grp(y.name) || y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.name.localeCompare(y.name, 'he'));
}

function advanceBracket(career, key) {
  const b = career.brackets[key];
  const round = b.rounds[b.roundIdx];
  if (!round.length || round.some((t) => !t.winner)) return;
  if (b.roundIdx === 3) {
    b.champion = round[0].winner;
    addNews(career, `🏆 ${b.champion} זוכה ב${b.label}!`);
    if (b.champion === career.club) {
      career.trophies.push({ season: career.season, name: b.label });
      if (career.mode === 'manager') career.budgetM += 8;
    }
    return;
  }
  const next = [];
  for (let i = 0; i < round.length; i += 2) next.push({ h: round[i].winner, a: round[i + 1].winner, hs: null, as: null, pens: null, winner: null });
  b.roundIdx++;
  b.rounds[b.roundIdx] = next;
}

function resolveTie(t, hs, as, pens) {
  t.hs = hs; t.as = as; t.pens = pens;
  t.winner = hs > as ? t.h : as > hs ? t.a : pens ? (pens[0] > pens[1] ? t.h : t.a) : t.h;
}

// מסמלץ את כל המשחקים שאינם של המשתמש ביום נתון
// תוצאות קבועות מראש למשחקים המקבילים באותו מחזור, עם הדקות של השערים, כדי להציג אותם בשידור
export function prepareParallel(career, fx) {
  if (!fx || fx.comp !== 'league') return [];
  const rd = (career.schedule[career.league] || []).find((x) => x.day === fx.day);
  if (!rd) return [];
  return rd.matches.filter((m) => m.hs == null && m.h !== career.club && m.a !== career.club).slice(0, 6).map((m) => {
    if (!m.pre) {
      const s = simScore(career, m.h, m.a);
      const goals = [];
      for (let i = 0; i < s.hs; i++) goals.push({ side: 'h', min: 1 + Math.floor(Math.random() * 89) });
      for (let i = 0; i < s.as; i++) goals.push({ side: 'a', min: 1 + Math.floor(Math.random() * 89) });
      m.pre = { hs: s.hs, as: s.as, goals: goals.sort((x, y) => x.min - y.min) };
    }
    return { h: m.h, a: m.a, goals: m.pre.goals };
  });
}

export function processDay(career, d) {
  for (const lk of LEAGUE_KEYS) {
    for (const rd of career.schedule[lk] || []) {
      if (rd.day !== d) continue;
      for (const m of rd.matches) {
        if (m.hs != null || m.h === career.club || m.a === career.club) continue;
        // תוצאה שכבר הוצגה בשידור בזמן משחק המשתמש
        const s = m.pre ? { hs: m.pre.hs, as: m.pre.as } : simScore(career, m.h, m.a);
        delete m.pre;
        m.hs = s.hs; m.as = s.as;
        applyLeague(career, lk, m.h, m.a, s.hs, s.as);
      }
    }
  }
  maybeBuildPlayoff(career);
  for (const key of CUP_KEYS) {
    const b = career.brackets[key];
    if (!b || b.champion) continue;
    if (b.days[b.roundIdx] !== d) continue;
    for (const t of b.rounds[b.roundIdx]) {
      if (t.winner || t.h === career.club || t.a === career.club) continue;
      const s = simScore(career, t.h, t.a, Math.random, true);
      resolveTie(t, s.hs, s.as, s.pens);
    }
    advanceBracket(career, key);
  }
}

export function todaysUserMatch(career) {
  const f = nextFixture(career);
  return f && f.day === career.day ? f : null;
}

// קידום יום. מחזיר אובייקט {ok, reason}
export function advanceDay(career) {
  if (todaysUserMatch(career)) return { ok: false, reason: 'match' };
  if (career.day >= 365) return { ok: false, reason: 'season' };
  processDay(career, career.day);
  rebuildFixtures(career);
  career.day++;
  career.calendarMonthIdx = monthOfDay(career.day);
  dailyEvents(career);
  return { ok: true };
}

export function jumpToNextMatch(career) {
  const f = nextFixture(career);
  if (!f) return { ok: false, reason: 'none' };
  let guard = 0;
  while (career.day < f.day && guard++ < 400) {
    const r = advanceDay(career); if (!r.ok) break;
    // עוצרים כשמגיעה החלטה חדשה, או ביום האחרון להחליט
    const d = career.decisions && career.decisions.pending;
    if (d && (d.day === career.day || career.day >= d.deadline)) { if (career.day >= d.deadline) d.seen = false; return { ok: true, stoppedFor: 'decision' }; }
  }
  return { ok: true };
}

function dailyEvents(career) {
  // הצעות לשחקן מופיעות לפעמים גם בימים רגילים
  if (career.mode === 'player' && career.day % 9 === 0 && career.playerForm >= 74 && Math.random() < 0.35) generateOffer(career);
  if (career.day === 166) addNews(career, 'חלון ההעברות של הקיץ נפתח!');
  if (career.day === 46) addNews(career, 'חלון ההעברות של ינואר נסגר.');
  if (career.day === 244) addNews(career, 'חלון ההעברות של הקיץ נסגר.');
  const dl = daysToDeadline(career.day);
  if (dl === 3) addNews(career, '⏰ עוד 3 ימים נסגר חלון ההעברות');
  if (dl === 0) addNews(career, '⏰ היום יום הסגירה של חלון ההעברות! הקבוצות ממהרות לסגור עסקאות');
  // העברות בין הקבוצות האחרות: בזמן החלון, והרבה יותר ביום הסגירה
  if (dl != null) { const n = dl === 0 ? 4 + Math.floor(Math.random() * 3) : Math.random() < 0.28 ? 1 : 0; for (let i = 0; i < n; i++) aiTransfer(career, dl === 0); }
  if (career.mode === 'manager') { effectsOnDay(career); tickDecisions(career); }
}

// קבוצה אחרת קונה שחקן מקבוצה חלשה או עשירה פחות. לא נוגעים בקבוצה של המשתמש
function aiTransfer(career, deadline = false) {
  const names = Object.keys(career.clubs).filter((n) => n !== career.club && !career.clubs[n].custom);
  if (names.length < 4) return null;
  const ranked = rankClubs(career.clubs).filter((n) => names.includes(n));
  const buyer = ranked[Math.floor(Math.pow(Math.random(), 1.6) * ranked.length)];
  const bc = career.clubs[buyer];
  const bStr = teamStrength(bc);
  const sellers = ranked.filter((n) => n !== buyer && teamStrength(career.clubs[n]) < bStr + 1 && career.clubs[n].players.length > 18);
  if (!sellers.length || bc.players.length >= 30) return null;
  const sc = career.clubs[sellers[Math.floor(Math.random() * sellers.length)]];
  // שחקן שמשפר את הקונה, בגיל סביר
  const pool = sc.players.filter((p) => !p.onLoan && !p.injured && p.age <= 31 && p.ovr >= bStr - 6 && p.ovr <= bStr + 6);
  if (!pool.length) return null;
  const p = pool[Math.floor(Math.random() * pool.length)];
  const fee = Math.round(playerValue(p.ovr, p.age) * (deadline ? 1.25 : 1.05) * (0.9 + Math.random() * 0.3) * 10) / 10;
  sc.players = sc.players.filter((q) => q !== p);
  const used = new Set(bc.players.map((q) => q.num));
  if (used.has(p.num)) { let n = p.num || 2; while (used.has(n)) n = (n % 98) + 1; p.num = n; }
  p.club = buyer;
  p.stamina = 100;
  bc.players.push(p);
  for (const c of [bc, sc]) c.lineup = pickBestXI(c.players, c.formation || '433');
  if (!career.transferLog) career.transferLog = [];
  career.transferLog.unshift({ day: career.day, name: p.name, pos: p.pos, ovr: p.ovr, from: sc.name, to: buyer, fee, deadline });
  career.transferLog = career.transferLog.slice(0, 40);
  if (p.ovr >= 80 || deadline) addNews(career, `${deadline ? '⏰ ' : '🔁 '}${p.name} עובר מ${sc.name} ל${buyer} תמורת ${fee} מיליון אירו`);
  return p;
}

export function generateOffer(career) {
  const active = career.playerOffers.filter((o) => !o.declined);
  if (active.length >= 3) return null;
  const mine = career.club;
  const ranked = rankClubs(career.clubs).filter((n) => n !== mine && !active.some((o) => o.club === n));
  const pool = ranked.slice(0, 12);
  const name = pick(pool);
  if (!name) return null;
  const c = career.clubs[name];
  const up = career.clubs[career.userPlayerId ? mine : mine].players.find((p) => p.id === career.userPlayerId);
  const base = Math.max(1, playerSalary(up ? up.ovr : 70) * (1.3 + Math.random()));
  const offer = {
    id: uid('offer'), club: name, coach: c.coach, salaryM: Math.round(base * 10) / 10, years: rint(2, 5), declined: false, day: career.day,
    message: pick([
      `ראיתי את המשחקים האחרונים שלך. אני רוצה אותך בתור חלק מרכזי בפרויקט של ${name}.`,
      `אנחנו מחפשים בדיוק שחקן כמוך. ב${name} תשחק כל שבוע.`,
      `המעריצים שלנו כבר שרים את השם שלך. בוא ל${name} ונזכה בתארים ביחד.`,
    ]),
  };
  career.playerOffers.unshift(offer);
  addNews(career, `📩 הצעה חדשה מ${name}!`);
  return offer;
}

// ---- תוצאת משחק של המשתמש ----
export function recordUserResult(career, fx, myGoals, oppGoals, extra = {}) {
  const club = career.club;
  const opp = fx.opponent;
  const h = fx.home ? club : opp, a = fx.home ? opp : club;
  const hs = fx.home ? myGoals : oppGoals, as = fx.home ? oppGoals : myGoals;
  let pens = extra.pens || null;
  if (fx.comp === 'league') {
    const rd = career.schedule[career.league].find((x) => x.day === fx.day);
    const m = rd && rd.matches.find((x) => x.h === h && x.a === a);
    if (m) { m.hs = hs; m.as = as; }
    applyLeague(career, career.league, h, a, hs, as);
    career.matchday++;
  } else if (CUP_KEYS.includes(fx.comp)) {
    const b = career.brackets[fx.comp];
    const t = b.rounds[fx.round].find((x) => x.h === h && x.a === a);
    if (hs === as && !pens) {
      let ph = 0, pa = 0;
      for (let i = 0; i < 5; i++) { if (Math.random() < 0.78) ph++; if (Math.random() < 0.74) pa++; }
      while (ph === pa) { if (Math.random() < 0.78) ph++; if (Math.random() < 0.72) pa++; }
      pens = fx.home ? [ph, pa] : [pa, ph];
    }
    if (t) resolveTie(t, hs, as, pens);
  }
  const won = myGoals > oppGoals || (pens && ((fx.home && pens[0] > pens[1]) || (!fx.home && pens[1] > pens[0])));
  const drew = myGoals === oppGoals && !pens;
  const res = won ? 'W' : drew ? 'D' : 'L';
  career.matchHistory.unshift({ comp: fx.compLabel, home: h, away: a, score: `${hs}-${as}`, pens: pens ? `${pens[0]}-${pens[1]}` : null, day: fx.day, res });
  career.matchHistory = career.matchHistory.slice(0, 40);
  const out = { res, reward: 0, formDelta: 0, rating: extra.rating || null, notes: [] };
  try { updateForm(career.clubs[career.club], { ratings: extra.ratings || null, my: myGoals, op: oppGoals, userId: career.mode === 'player' ? career.userPlayerId : null, userRating: extra.rating ?? null }); } catch (e) { /* ignore */ }
  if (career.mode === 'manager') {
    const cup = fx.comp !== 'league';
    out.reward = won ? (cup ? 8 : 4) : drew ? 2 : 1;
    // בליגה שנייה פרסי הכסף קטנים בהרבה
    if (LEAGUES[career.clubs[club].league].second) out.reward = Math.round(out.reward * 0.3 * 10) / 10;
    // משחק בית: הכנסות מכרטיסים לפי גודל האצטדיון והקהל
    if (fx.home) { out.gate = gateIncome(career, career.clubs[club]); out.reward = Math.round((out.reward + out.gate) * 10) / 10; }
    career.budgetM = Math.round((career.budgetM + out.reward) * 10) / 10;
    career.fans = clamp((career.fans ?? 60) + (won ? 2 : drew ? 0 : -2), 0, 100);
    career.board = clamp((career.board ?? 60) + (won ? 1 : drew ? 0 : -1), 0, 100);
    career.morale = clamp(career.morale + (won ? 6 : drew ? 0 : -7), 10, 100);
    if (cup && won) out.notes.push('עלייה לשלב הבא!');
  } else {
    applyPlayerForm(career, res, out, extra);
    // כסף ומשימות לשחקן
    for (const n of payAfterMatch(career, { played: extra.rating != null, goals: extra.goals || 0, assists: extra.assists || 0, rating: extra.rating || 0, res, conceded: oppGoals })) out.notes.push(n);
  }
  // עייפות: מי ששיחק מגיע למשחק הבא עייף יותר, ומי שנח מתאושש. כך צריך רוטציה
  const myClub = career.clubs[club];
  const fit = career.mode === 'manager' ? (lvl(career, 'fitness') - 3) * 2 : 0;
  const gap = Math.max(2, fx.day - (career.lastMatchDay ?? fx.day - 4));
  career.lastMatchDay = fx.day;
  const endSt = (extra.fitness && extra.fitness.stamina) || {};
  myClub.players.forEach((p) => {
    const played = endSt[p.id] != null || myClub.lineup.includes(p.id);
    const end = endSt[p.id] != null ? endSt[p.id] : played ? (p.stamina ?? 100) - rint(22, 34) : (p.stamina ?? 100);
    const rec = played ? 5.5 * gap * 0.6 + fit : 14 + fit + gap * 2;
    p.stamina = clamp(Math.round(end + rec), 35, 100);
  });
  // פציעות שקרו במשחק עצמו
  const inj = (extra.fitness && extra.fitness.injured) || {};
  for (const [pid, games] of Object.entries(inj)) {
    const p = myClub.players.find((q) => String(q.id) === String(pid));
    if (!p || p.isUser) continue;
    const med = career.mode === 'manager' ? lvl(career, 'medical') : 3;
    p.injured = clamp(games + (med <= 2 ? 1 : 0) - (med >= 5 ? 1 : 0), 1, 8) + 1;
    p.injuredAt = career.day;
    out.notes.push(`🩹 ${p.name} נפצע במשחק ויחסר ${p.injured - 1} משחקים`);
  }
  fx.played = true;
  // הרחקה במשחק: השחקן מושעה למשחק הבא
  for (const p of myClub.players) if (p.suspended > 0) p.suspended--;
  for (const cd of extra.cards || []) {
    if (cd.team !== 0 || cd.color !== 'red') continue;
    const p = myClub.players.find((q) => q.id === cd.pid);
    if (p) { p.suspended = 1; out.notes.push(`🟥 ${p.name} הורחק ויחסר במשחק הבא`); if (myClub.lineup.includes(p.id)) clearInjuredFromLineup(myClub); }
  }
  for (const n of afterMatchInjuries(career)) out.notes.push(n);
  if (career.mode === 'manager') {
    for (const n of effectsAfterMatch(career, myGoals, oppGoals)) out.notes.push(n);
    if (out.gate) out.notes.push(`🎟️ הכנסות מכרטיסים: ${money(out.gate)}`);
  }
  const tr = applyTraining(career);
  if (tr.length) out.notes.push(`🏋️ אימונים: ${tr.slice(0, 3).join(', ')}${tr.length > 3 ? ` ועוד ${tr.length - 3}` : ''}`);
  // לאחר המשחק מסמלצים את שאר המשחקים של אותו יום
  processDay(career, fx.day);
  maybeBuildPlayoff(career);
  rebuildFixtures(career);
  checkObjectives(career);
  return out;
}

function applyPlayerForm(career, res, out, extra) {
  const before = career.playerForm;
  let d = res === 'W' ? rint(10, 18) : res === 'D' ? 1 : -12;
  if (extra.rating) d += Math.round((extra.rating - 6.5) * 2);
  career.playerForm = clamp(career.playerForm + d, 0, 100);
  out.formDelta = career.playerForm - before;
  const club = career.clubs[career.club];
  const me = club.players.find((p) => p.id === career.userPlayerId);
  if (extra.rating) { career.playerRatingSum += extra.rating; career.playerRatingCount++; }
  if (extra.goals) career.stats.goals += extra.goals;
  if (extra.assists) career.stats.assists += extra.assists;
  if (!extra.trial) career.stats.apps++;
  if (extra.trial) {
    career.playerTrialMatches++;
    if (res !== 'L' && career.playerForm >= 45) {
      career.playerBenched = false;
      career.playerBenchMatches = 0;
      putUserInLineup(career);
      out.notes.push('עברת את משחק המבחן! חזרת להרכב הפותח.');
      addNews(career, `${career.name} חוזר להרכב אחרי משחק מבחן מוצלח.`);
    } else out.notes.push('משחק המבחן לא הספיק. צריך תיקו או ניצחון וכושר 45% ומעלה.');
  } else if (career.playerForm < 35 && !career.playerBenched) {
    career.playerBenched = true;
    career.playerBenchMatches = 0;
    club.lineup = club.lineup.map((id) => (id === career.userPlayerId ? bestBenchFor(club, me.pos) : id));
    out.notes.push('הכושר ירד מתחת ל-35%. המאמן הוריד אותך לספסל.');
    addNews(career, `${career.name} יורד לספסל אחרי ירידה בכושר.`);
  }
  if (me && extra.rating && extra.rating >= 8 && me.ovr < me.pot) { me.ovr++; me.stats = me.stats.map((s) => clamp(s + 1, 30, 99)); out.notes.push(`הדירוג שלך עלה ל-${me.ovr}!`); }
  if (me) { me.valueM = playerValue(me.ovr, me.age); }
  if (res === 'W' && career.playerForm >= 70 && Math.random() < 0.4) generateOffer(career);
}

function bestBenchFor(club, pos) {
  const bench = club.players.filter((p) => !club.lineup.includes(p.id) && !p.isUser);
  bench.sort((a, b) => (b.pos === pos) - (a.pos === pos) || b.ovr - a.ovr);
  return bench[0] ? bench[0].id : club.lineup[0];
}

export function putUserInLineup(career) {
  const club = career.clubs[career.club];
  const me = club.players.find((p) => p.id === career.userPlayerId);
  if (!me || club.lineup.includes(me.id)) return;
  const lp = lineupPlayers(club);
  let idx = lp.findIndex((q) => q.pos === me.pos);
  if (idx < 0) idx = formationOf(club.formation).slots.indexOf(me.pos);
  if (idx < 0) idx = 9;
  club.lineup[idx] = me.id;
}

export function skipUserMatch(career, fx) {
  const club = career.club;
  const h = fx.home ? club : fx.opponent, a = fx.home ? fx.opponent : club;
  const s = simScore(career, h, a, Math.random, fx.comp !== 'league');
  const my = fx.home ? s.hs : s.as, op = fx.home ? s.as : s.hs;
  const rating = career.mode === 'player' && !career.playerBenched ? clamp(6 + Math.random() * 2.2 + (my - op) * 0.35, 4.5, 9.6) : null;
  const goals = rating && rating > 7.6 && my > 0 ? 1 : 0;
  return { ...recordUserResult(career, fx, my, op, { pens: s.pens, rating: rating ? Math.round(rating * 10) / 10 : null, goals }), my, op, pens: s.pens };
}

// משחק מבחן לשחקן שירד לספסל: הליגה ממשיכה בלעדיו
export function simBenchedLeagueMatch(career, fx) {
  const club = career.club;
  const h = fx.home ? club : fx.opponent, a = fx.home ? fx.opponent : club;
  const s = simScore(career, h, a, Math.random, fx.comp !== 'league');
  const my = fx.home ? s.hs : s.as, op = fx.home ? s.as : s.hs;
  // תוצאת הקבוצה לא משנה את הכושר האישי כשהשחקן בספסל
  const savedForm = career.playerForm;
  const out = recordUserResult(career, fx, my, op, { pens: s.pens });
  career.playerForm = savedForm;
  career.playerBenchMatches++;
  return { ...out, my, op };
}

export function checkObjectives(career) {
  if (career.mode !== 'manager') return;
  for (const o of career.objectives) {
    if (o.id === 'youth') o.done = (o.progress || 0) >= o.target;
    if (o.id === 'profit') o.done = (o.progress || 0) >= o.target;
    if (o.id === 'table') { const pos = sortedTable(career, career.league).findIndex((r) => r.name === career.club) + 1; o.progress = pos; o.done = pos > 0 && pos <= o.target && career.matchday > 3; }
  }
}

export function seasonFinished(career) {
  return career.fixtures.every((f) => f.played) && CUP_KEYS.every((k) => !career.brackets[k] || career.brackets[k].champion);
}

export function finishRemaining(career) {
  // מסיים את כל משחקי העונה (לשימוש בסוף עונה)
  let guard = 0;
  while (career.day < 365 && guard++ < 400) {
    if (todaysUserMatch(career)) break;
    processDay(career, career.day); career.day++;
  }
  for (let d = 1; d <= 365; d++) processDay(career, d);
}

// כדור הזהב: פעם בעונה, לשחקן הכי טוב בעולם לפי הדירוג, העונה של הקבוצה והצורה שלו
export function ballonDor(career) {
  const r = mulberry32(career.seed + career.season * 31337);
  const champs = new Set(LEAGUE_KEYS.map((lk) => sortedTable(career, lk)[0]?.name).filter(Boolean));
  const top3 = new Set(); for (const lk of LEAGUE_KEYS) sortedTable(career, lk).slice(0, 3).forEach((x) => top3.add(x.name));
  const cups = Object.values(career.brackets || {}).map((b) => b && b.champion).filter(Boolean);
  const list = [];
  for (const c of Object.values(career.clubs)) {
    for (const p of c.players) {
      if (p.ovr < 78 && !p.isUser) continue;
      let sc = p.ovr + (['ST', 'LW', 'RW', 'CAM'].includes(p.pos) ? 1.6 : p.pos === 'GK' ? -2.5 : 0);
      if (champs.has(c.name)) sc += 3; else if (top3.has(c.name)) sc += 1.2;
      if (cups.includes(c.name)) sc += 2.5;
      const h = p.formHist || [];
      if (h.length) sc += (h.reduce((t, v) => t + v, 0) / h.length - 6.6) * 2.2;
      if (p.isUser && career.mode === 'player') {
        const st = career.stats || {}, s0 = career.statsSeason0 || { goals: 0, assists: 0, apps: 0 };
        const g = (st.goals || 0) - s0.goals, as = (st.assists || 0) - s0.assists;
        sc += g * 0.22 + as * 0.12;
      }
      sc += (r() - 0.5) * 2.4;
      list.push({ id: p.id, name: p.name, club: c.name, pos: p.pos, nation: p.nation, ovr: p.ovr, isUser: !!p.isUser, mine: c.name === career.club, score: Math.round(sc * 10) / 10 });
    }
  }
  list.sort((x, y) => y.score - x.score);
  const top = list.slice(0, 5);
  const res = { season: career.season, top, winner: top[0] || null };
  career.ballonHistory = [...(career.ballonHistory || []), { season: career.season, name: res.winner?.name, club: res.winner?.club }].slice(-20);
  if (res.winner && res.winner.isUser) {
    career.trophies.push({ season: career.season, name: 'כדור הזהב' });
    if (career.pro) career.pro.cash = (career.pro.cash || 0) + 500;
  }
  if (res.winner) addNews(career, `🏆 ${res.winner.name} (${res.winner.club}) זכה בכדור הזהב של עונה ${career.season}`);
  return res;
}

export function newSeason(career) {
  let ballon = null;
  try { ballon = ballonDor(career); } catch (e) { ballon = null; }
  const summary = {};
  for (const lk of LEAGUE_KEYS) summary[lk] = sortedTable(career, lk)[0]?.name;
  const myPos = sortedTable(career, career.league).findIndex((r) => r.name === career.club) + 1;
  if (summary[career.league] === career.club) career.trophies.push({ season: career.season, name: LEAGUES[career.league].name });
  const leagueSize = sortedTable(career, career.league).length;
  const oldLeague = career.league;
  // סיכום ההנהלה לפי היעד בטבלה
  if (career.mode === 'manager') {
    const tObj = (career.objectives || []).find((o) => o.id === 'table');
    if (tObj) career.board = clamp((career.board ?? 60) + (myPos > 0 && myPos <= tObj.target ? 12 : -10), 0, 100);
  }
  const promo = applyPromotion(career, sortedTable, addNews);
  const r = mulberry32(career.seed + career.season * 977);
  for (const c of Object.values(career.clubs)) {
    for (const p of c.players) {
      p.age++;
      if (p.age <= 23 && p.ovr < p.pot) p.ovr = Math.min(p.pot, p.ovr + rint(1, 4, r));
      else if (p.age >= 32) p.ovr = Math.max(50, p.ovr - rint(0, 3, r));
      p.valueM = playerValue(p.ovr, p.age);
      p.stamina = 100;
    }
    c.academy = c.academy.filter(Boolean);
    const mine = c.name === career.club && career.mode === 'manager';
    const yl = mine ? lvl(career, 'youth') : 3;
    while (c.academy.length < (mine && yl >= 4 ? 5 : 4)) {
      const y = makePlayer({ pos: pick(['ST', 'CM', 'CB', 'LW', 'RW', 'GK'], r), ovr: clamp(c.strength - rint(14, 22, r), 45, 70), age: 16, nation: LEAGUES[c.league].nation, r, club: c.name, idPrefix: 'y' });
      y.pot = clamp(y.ovr + rint(12, 26, r) + (yl - 3) * 2, y.ovr + 8, 93);
      c.academy.push(y);
    }
  }
  if (career.playerContract) career.playerContract.yearsLeft = Math.max(0, career.playerContract.yearsLeft - 1);
  career.season++;
  career.statsSeason0 = { ...(career.stats || { goals: 0, assists: 0, apps: 0 }) };
  career.day = 1; career.matchday = 1; career.calendarMonthIdx = 0;
  career.schedule = buildLeagueSchedule(career, r);
  career.splitSeason = true; career.playoff = {};
  career.standings = emptyStandings(career);
  career.brackets = buildBrackets(career, r);
  career.freeAgents = makeFreeAgents(career.seed + career.season);
  const keep = career.scoutPool.filter((s) => s.revealed && !career.purchasedIds.includes(s.id));
  career.scoutPool = keep.concat(makeScoutPool(career.seed + career.season, 8 - Math.min(keep.length, 4)));
  let wages = [];
  if (career.mode === 'manager') {
    wages = effectsNewSeason(career, myPos, leagueSize);
    // בקיץ הקהל וההנהלה נרגעים חלקית לקראת עונה חדשה
    career.fans = Math.round((career.fans ?? 60) + (55 - (career.fans ?? 60)) * 0.35);
    career.objectives = makeObjectives(career);
    // תקציב העונה מההנהלה: לפי רמת הליגה ולפי האמון שלה בך
    const grant = Math.round(15 * (LEAGUES[career.league].level || 0.8) * (0.6 + (career.board ?? 60) / 125) * 10) / 10;
    career.budgetM = Math.round((career.budgetM + grant) * 10) / 10;
    if ((career.board ?? 60) < 20) addNews(career, '⚠️ ההנהלה מאבדת סבלנות. עונה חלשה נוספת ותהיה בבעיה.');
  }
  rebuildFixtures(career);
  addNews(career, `עונה ${career.season} יוצאת לדרך! בעונה שעברה סיימת במקום ${myPos}.`);
  return { summary, myPos, promoted: promo.mine && promo.mine.up ? LEAGUES[career.league].name : null, relegated: promo.mine && !promo.mine.up ? LEAGUES[career.league].name : null, oldLeague, wages, ballon };
}

// ---- מדים ומניעת התנגשות ----
export function kitColors(club, kit) {
  // מדים מהחנות: sp:חולצה:מכנסיים
  if (typeof kit === 'string' && kit.startsWith('sp:')) { const [, shirt, shorts] = kit.split(':'); if (/^#[0-9a-f]{6}$/i.test(shirt) && /^#[0-9a-f]{6}$/i.test(shorts)) return { shirt, shorts }; }
  if (kit === 'third' && club.thirdColor) return { shirt: club.thirdColor, shorts: club.thirdShorts || club.homeShorts };
  return kit === 'away' ? { shirt: club.awayColor, shorts: club.awayShorts } : { shirt: club.homeColor, shorts: club.homeShorts };
}

export function resolveKits(career, fx) {
  const me = career.clubs[career.club];
  const opp = career.clubs[fx.opponent];
  const mine = kitColors(me, career.selectedKit);
  let oppKit = career.opponentKit;
  let autoSwitched = false;
  if (oppKit === 'auto') {
    oppKit = fx.home ? 'away' : 'home';
    if (fx.home) oppKit = colorDist(mine.shirt, opp.homeColor) < 160 ? 'away' : 'home';
    else oppKit = 'home';
    if (colorDist(mine.shirt, kitColors(opp, oppKit).shirt) < 160) { oppKit = oppKit === 'home' ? 'away' : 'home'; autoSwitched = true; }
    else if (oppKit === 'away' && fx.home) autoSwitched = true;
  }
  let theirs = kitColors(opp, oppKit);
  let alt = false;
  if (colorDist(mine.shirt, theirs.shirt) < 120) { theirs = { shirt: '#f8fafc', shorts: '#0f172a' }; if (colorDist(mine.shirt, '#f8fafc') < 160) theirs = { shirt: '#0f172a', shorts: '#f8fafc' }; alt = true; }
  return { mine, theirs, oppKit, autoSwitched, alt };
}

// ---- העברות ----
export function squadOf(career) { return career.clubs[career.club]; }

export function allMarketPlayers(career) {
  const out = [];
  for (const c of Object.values(career.clubs)) {
    if (c.name === career.club) continue;
    for (const p of c.players) out.push({ p, club: c.name });
  }
  for (const s of career.scoutPool) if (s.revealed && !career.purchasedIds.includes(s.id)) out.push({ p: s, club: 'סקאוטינג' });
  return out;
}

export function completeTransfer(career, kind, player, fromClub, deal) {
  const my = squadOf(career);
  if (kind === 'buy' || kind === 'free') {
    if (fromClub && career.clubs[fromClub]) {
      const src = career.clubs[fromClub];
      src.players = src.players.filter((q) => q.id !== player.id);
      if (src.lineup.includes(player.id)) {
        const rep = src.players.filter((q) => !src.lineup.includes(q.id)).sort((a, b) => (b.pos === player.pos) - (a.pos === player.pos) || b.ovr - a.ovr)[0];
        src.lineup = src.lineup.map((id) => (id === player.id ? (rep ? rep.id : id) : id));
      }
      src.budgetM += deal.priceM;
    }
    if (kind === 'free') career.freeAgents = career.freeAgents.filter((q) => q.id !== player.id);
    const used = new Set(my.players.map((q) => q.num));
    let n = player.num || 0;
    if (!n || used.has(n)) { n = 2; while (used.has(n)) n++; }
    player.num = n;
    player.club = my.name;
    player.salaryM = deal.salaryM;
    player.contractYears = deal.years;
    player.squadRole = deal.role;
    if (deal.loan) { player.onLoan = true; career.loans.push({ id: player.id, from: fromClub, optionM: deal.optionM, until: career.season }); }
    my.players.push(player);
    career.budgetM -= deal.upfrontM;
    (kind === 'buy' ? career.purchasedIds : career.signedFreeAgentIds).push(player.id);
    addNews(career, `✍️ ${player.name} חתם ב${my.name}${deal.loan ? ' בהשאלה עם אופציה' : ''}!`);
  } else if (kind === 'sell') {
    my.players = my.players.filter((q) => q.id !== player.id);
    if (my.lineup.includes(player.id)) {
      const rep = my.players.filter((q) => !my.lineup.includes(q.id)).sort((a, b) => (b.pos === player.pos) - (a.pos === player.pos) || b.ovr - a.ovr)[0];
      my.lineup = my.lineup.map((id) => (id === player.id ? (rep ? rep.id : id) : id));
    }
    const buyer = deal.buyer && career.clubs[deal.buyer];
    if (buyer) { player.club = buyer.name; buyer.players.push(player); buyer.budgetM -= deal.priceM; }
    career.budgetM += deal.upfrontM;
    career.soldIds.push(player.id);
    const o = career.objectives.find((x) => x.id === 'profit');
    if (o) o.progress = (o.progress || 0) + deal.priceM;
    addNews(career, `💰 ${player.name} נמכר ל${deal.buyer || 'קבוצה אחרת'} תמורת €${deal.priceM}M.`);
  } else if (kind === 'move') {
    // מעבר מועדון בקריירת שחקן
    const me = my.players.find((q) => q.id === career.userPlayerId);
    my.players = my.players.filter((q) => q.id !== me.id);
    my.lineup = my.lineup.map((id) => (id === me.id ? bestBenchFor(my, me.pos) : id));
    const dest = career.clubs[deal.club];
    me.club = dest.name;
    const used = new Set(dest.players.map((q) => q.num));
    if (used.has(me.num)) { let n = me.num; while (used.has(n)) n = (n % 98) + 1; me.num = n; }
    dest.players.push(me);
    const oldLeague = career.league;
    career.club = dest.name;
    career.league = dest.league;
    career.tableView = dest.league;
    career.playerContract = { club: dest.name, yearsLeft: deal.years, salaryM: deal.salaryM };
    career.playerBenched = false;
    career.playerOffers = career.playerOffers.filter((o) => o.club !== dest.name);
    putUserInLineup(career);
    career.talkPartner = dest.coach;
    career.talkLog.push({ sender: 'npc', author: dest.coach, text: `${career.name}, ברוך הבא ל${dest.name}! אני ${dest.coach}. אתה בהרכב הפותח כבר במשחק הבא.` });
    // המשחקים שכבר שוחקו נשארים; לוח המשחקים מתעדכן למועדון החדש
    if (oldLeague !== dest.league) addNews(career, `${career.name} עובר ל${LEAGUES[dest.league].name}!`);
    addNews(career, `✈️ ${career.name} חתם ב${dest.name} ל-${deal.years} שנים.`);
    ensureCupEntry(career);
    rebuildFixtures(career);
  }
}

function ensureCupEntry(career) {
  // מועדון חדש שלא בגביע: המשתמש ממשיך רק במשחקים שעוד מחכים לו
  for (const key of ['ucl', 'cwc']) {
    const b = career.brackets[key];
    if (!b || b.champion || b.roundIdx > 0) continue;
    const r16 = b.rounds[0];
    if (r16.some((t) => t.h === career.club || t.a === career.club)) continue;
    const t = r16.find((x) => !x.winner);
    if (t) t.a = career.club;
  }
}

export function sellableCount(career) { return squadOf(career).players.length; }

export function academyTrain(career, yid) {
  const c = squadOf(career);
  const y = c.academy.find((p) => p.id === yid);
  if (!y) return { ok: false, reason: 'none' };
  if (y.ovr >= y.pot) return { ok: false, reason: 'max' };
  if (career.budgetM < 1) return { ok: false, reason: 'budget' };
  career.budgetM -= 1;
  y.ovr++; y.stats = y.stats.map((s) => clamp(s + 1, 25, 99)); y.valueM = playerValue(y.ovr, y.age);
  return { ok: true };
}

export function academyPromote(career, yid) {
  const c = squadOf(career);
  const y = c.academy.find((p) => p.id === yid);
  if (!y) return false;
  c.academy = c.academy.filter((p) => p.id !== yid);
  y.youth = true;
  const used = new Set(c.players.map((q) => q.num));
  let n = 31; while (used.has(n)) n++; y.num = n;
  y.salaryM = 0.2;
  c.players.push(y);
  const o = career.objectives.find((x) => x.id === 'youth');
  if (o) o.progress = (o.progress || 0) + 1;
  checkObjectives(career);
  addNews(career, `🌱 ${y.name} קודם מהאקדמיה לסגל הבוגר!`);
  return true;
}

export function scoutReveal(career, sid) {
  const s = career.scoutPool.find((p) => p.id === sid);
  if (!s || s.revealed) return { ok: false };
  const cost = career.mode === 'manager' ? Math.max(1, s.scoutCostM - (lvl(career, 'scout') >= 4 ? 1 : 0)) : s.scoutCostM;
  if (career.budgetM < cost) return { ok: false, reason: 'budget' };
  career.budgetM -= cost;
  s.revealed = true;
  return { ok: true, player: s };
}

export function exerciseLoanOption(career, pid) {
  const l = career.loans.find((x) => x.id === pid);
  if (!l) return { ok: false };
  if (career.budgetM < l.optionM) return { ok: false, reason: 'budget' };
  career.budgetM -= l.optionM;
  const p = squadOf(career).players.find((q) => q.id === pid);
  if (p) p.onLoan = false;
  career.loans = career.loans.filter((x) => x.id !== pid);
  addNews(career, `${p ? p.name : 'השחקן'} נרכש לצמיתות אחרי מימוש האופציה.`);
  return { ok: true };
}

// ---- שיחה עם מאמן / מנהל ----
export function talkReply(career, text) {
  const t = text.toLowerCase();
  const club = squadOf(career);
  const isPlayer = career.mode === 'player';
  const me = isPlayer ? club.players.find((p) => p.id === career.userPlayerId) : null;
  const avg = career.playerRatingCount ? (career.playerRatingSum / career.playerRatingCount).toFixed(1) : '—';
  if (/שכר|כסף|משכורת|העלאה/.test(t)) {
    if (isPlayer) return career.playerForm >= 75 ? `אתה בכושר מצוין (${career.playerForm}%). אדבר עם ההנהלה על שיפור בשכר בסוף העונה.` : `שכר מרוויחים על המגרש. תעלה את הכושר מעל 75% ונדבר שוב. כרגע אתה ב-${career.playerForm}%.`;
    return `התקציב הנוכחי שלך הוא €${career.budgetM}M. ניצחון בליגה מכניס €4M, תיקו €2M והפסד €1M. זכייה בגביע שווה €8M.`;
  }
  if (/חוזה|הארכה|שנים/.test(t)) {
    if (isPlayer) return `החוזה שלך ב${career.playerContract.club}: עוד ${career.playerContract.yearsLeft} שנים, שכר של €${career.playerContract.salaryM}M בשנה.`;
    return 'ההנהלה מרוצה מהעבודה שלך. נשב על הארכת חוזה אחרי שנעמוד ביעדים של העונה.';
  }
  if (/דקות|לשחק|ספסל|משחק/.test(t)) {
    if (isPlayer) return career.playerBenched ? 'כרגע אתה בספסל. תעבור משחק מבחן (תיקו או ניצחון וכושר 45% ומעלה) ותחזור להרכב.' : `אתה בהרכב הפותח. ממוצע הציונים שלך הוא ${avg}. תמשיך ככה.`;
    return `הסגל שלך כולל ${club.players.length} שחקנים. שחקנים עייפים מאבדים חדות, אז תעשה רוטציה בלשונית ההרכב.`;
  }
  if (/הרכב|מערך|טקטיקה|עמדה/.test(t)) {
    if (isPlayer) return `אני משחק 4-3-3 ואתה מתוכנן ב${me ? me.pos : 'התקפה'}. במשחק עצמו תוכל לבקש פס בלחיצה על K.`;
    return 'המערך הוא 4-3-3. בלשונית ההרכב לחיצה כפולה על שחקן ואז על אחר מחליפה ביניהם.';
  }
  if (/שלום|היי|מה נשמע|אהלן/.test(t)) return `היי ${career.name}! במה אפשר לעזור? אפשר לשאול על שכר, חוזה, דקות משחק או הרכב.`;
  if (/תודה/.test(t)) return 'בכיף. בהצלחה במשחק הבא!';
  return pick([
    'נקודה מעניינת. תתמקד במשחק הבא, זה מה שחשוב עכשיו.',
    'אני שומע אותך. אפשר לשאול אותי על שכר, חוזה, דקות משחק או הרכב.',
    'המעריצים מאמינים בנו. נמשיך לעבוד קשה.',
  ]);
}

// ---- מסיבת עיתונאים ----
export const PRESS_QUESTIONS = [
  { q: 'איך אתה מסביר את התוצאה האחרונה?', a: [['השחקנים נתנו הכל, אני גאה בהם', 6], ['יש לנו עוד הרבה עבודה', 2], ['השופט לא עזר לנו', -5]] },
  { q: 'יש שמועות שאתה רוצה לחזק את הסגל. זה נכון?', a: [['הסגל הזה מספיק טוב כדי לזכות', 5], ['אנחנו תמיד בודקים אפשרויות', 1], ['בלי חיזוקים לא נגיע רחוק', -6]] },
  { q: 'מה המטרה שלך לעונה הזאת?', a: [['לזכות בכל תואר אפשרי', 4], ['להשתפר ממשחק למשחק', 3], ['קשה לי להבטיח משהו', -4]] },
];


// ===================== הקבוצה שלי (בסגנון אולטימייט) =====================
const ULT_SHAPE = ['GK', 'GK', 'CB', 'CB', 'CB', 'CB', 'LB', 'LB', 'RB', 'RB', 'CDM', 'CDM', 'CM', 'CM', 'CM', 'CAM', 'LW', 'LW', 'RW', 'RW', 'ST', 'ST'];
let cardSeq = 0;
function cardCopy(p, clubName) {
  return { ...p, id: `c${Date.now().toString(36)}${(cardSeq++).toString(36)}`, stats: p.stats.slice(), styles: (p.styles || []).slice(), club: clubName, realClub: p.club, card: true, num: 0, stamina: 100, onLoan: false };
}
function realPool(clubs, exclude) {
  const out = [];
  for (const c of Object.values(clubs)) if (c.name !== exclude) for (const p of c.players) if (p.real) out.push(p);
  return out;
}
function giveNumber(club, p) {
  const used = new Set(club.players.map((q) => q.num));
  const pref = { GK: [1, 13, 23], LB: [3, 12], CB: [4, 5, 15], RB: [2, 22], CDM: [6, 16], CM: [8, 14], CAM: [10, 18], LW: [11, 7], RW: [7, 17], ST: [9, 19] }[p.pos] || [];
  for (const n of pref) if (!used.has(n)) { p.num = n; return; }
  let n = 20; while (used.has(n)) n++; p.num = n;
}
export function installUltimateClub(clubs, opts, r) {
  const league = opts.league;
  const inLeague = Object.values(clubs).filter((c) => c.league === league).sort((a, b) => a.strength - b.strength);
  const out = inLeague[0];
  delete clubs[out.name];
  let name = (opts.clubName || 'הקבוצה שלי').trim().slice(0, 24) || 'הקבוצה שלי';
  if (clubs[name]) name += ' FC';
  const club = {
    name, en: name, code: (opts.clubCode || 'MYT').toUpperCase().slice(0, 4), league, coach: opts.name || 'המאמן',
    homeColor: opts.home || '#7c3aed', homeShorts: opts.homeShorts || '#ffffff', awayColor: opts.away || '#f8fafc', awayShorts: opts.awayShorts || '#7c3aed',
    budgetM: 25, strength: 68, players: [], lineup: [], academy: out.academy || [], custom: true,
    stadium: (opts.stadiumName || '').trim() || `${name} ארנה`, capacity: 30000,
  };
  const pool = realPool(clubs, name).filter((p) => p.ovr >= 62 && p.ovr <= 73 && p.age <= 33);
  const used = new Set();
  for (const pos of ULT_SHAPE) {
    const cand = pool.filter((p) => p.pos === pos && !used.has(p.name));
    const pickP = cand.length ? cand[Math.floor(r() * cand.length)] : pool[Math.floor(r() * pool.length)];
    used.add(pickP.name);
    const c = cardCopy(pickP, name);
    giveNumber(club, c);
    club.players.push(c);
  }
  club.academy.forEach((p) => { p.club = name; });
  club.formation = club.formation || '433'; club.tactics = club.tactics || { pressure: 1, line: 0 };
  club.lineup = pickBestXI(club.players, club.formation);
  club.strength = Math.round(teamStrength(club));
  clubs[name] = club;
  return name;
}

export const PACKS = {
  bronze: { label: 'חבילת ארד', price: 1.5, n: 3, min: 58, max: 68, boost: null, cls: 'silver', icon: '🥉' },
  silver: { label: 'חבילת כסף', price: 4, n: 3, min: 66, max: 75, boost: [74, 1], cls: 'silver', icon: '🥈' },
  gold: { label: 'חבילת זהב', price: 10, n: 3, min: 74, max: 81, boost: [80, 1], cls: 'gold', icon: '🥇' },
  premium: { label: 'חבילת אלופים', price: 24, n: 4, min: 76, max: 84, boost: [83, 1], cls: 'toty', icon: '💎' },
};
export function openPack(career, kind, rng = Math.random) {
  const P = PACKS[kind];
  if (!P) return { ok: false, reason: 'אין חבילה כזאת' };
  if (career.budgetM < P.price) return { ok: false, reason: `חסר תקציב: החבילה עולה ${money(P.price)}` };
  const my = squadOf(career);
  if (my.players.length + P.n > 40) return { ok: false, reason: 'הסגל מלא (40 שחקנים). מכור או שחרר שחקנים קודם.' };
  career.budgetM = Math.round((career.budgetM - P.price) * 10) / 10;
  const pool = realPool(career.clubs, my.name);
  const owned = new Set(my.players.map((p) => p.name));
  const got = [];
  for (let i = 0; i < P.n; i++) {
    let lo = P.min, hi = P.max;
    if (P.boost && i === 0) lo = P.boost[0];
    // סיכוי קטן לכוכב-על
    if (rng() < (kind === 'premium' ? 0.12 : kind === 'gold' ? 0.05 : 0.01)) { lo = Math.max(lo, 84); hi = 95; }
    let cand = pool.filter((p) => p.ovr >= lo && p.ovr <= hi && !owned.has(p.name));
    if (!cand.length) cand = pool.filter((p) => !owned.has(p.name));
    const pickP = cand[Math.floor(rng() * cand.length)];
    owned.add(pickP.name);
    const c = cardCopy(pickP, my.name);
    giveNumber(my, c);
    c.contractYears = 3; c.squadRole = 'rotation';
    my.players.push(c);
    got.push(c);
  }
  got.sort((a, b) => b.ovr - a.ovr);
  career.packsOpened = (career.packsOpened || 0) + 1;
  addNews(career, `📦 נפתחה ${P.label}: ${got.map((p) => `${p.name} (${p.ovr})`).join(', ')}`);
  return { ok: true, players: got };
}
export function quickSellValue(p) { return Math.max(0.1, Math.round(playerValue(p.ovr, p.age) * 0.3 * 10) / 10); }
export function quickSell(career, pid) {
  const my = squadOf(career);
  const p = my.players.find((q) => q.id === pid);
  if (!p || p.isUser) return null;
  if (my.players.length <= 16) return { ok: false, reason: 'צריך לפחות 16 שחקנים בסגל' };
  const v = quickSellValue(p);
  my.players = my.players.filter((q) => q.id !== pid);
  if (my.lineup.includes(pid)) { my.lineup = pickBestXI(my.players, my.formation); }
  career.budgetM = Math.round((career.budgetM + v) * 10) / 10;
  addNews(career, `⚡ מכירה מהירה: ${p.name} תמורת ${money(v)}`);
  return { ok: true, value: v };
}

// ===================== אימונים =====================
export const TRAINING_FOCUS = {
  balanced: { label: 'מאוזן', icon: '⚖️', stats: [0, 1, 2, 3, 4, 5] },
  attack: { label: 'סיומת והתקפה', icon: '🎯', stats: [1, 3] },
  passing: { label: 'מסירות ובניית משחק', icon: '🧠', stats: [2, 3] },
  defense: { label: 'הגנה ותיקולים', icon: '🛡️', stats: [4, 5] },
  fitness: { label: 'כושר ומהירות', icon: '🏃', stats: [0, 5] },
  keepers: { label: 'אימון שוערים', icon: '🧤', stats: [0, 1, 3] },
};
export const TRAINING_INTENSITY = { 1: { label: 'קל', gain: 0.6, stam: 6 }, 2: { label: 'רגיל', gain: 1, stam: 0 }, 3: { label: 'אינטנסיבי', gain: 1.6, stam: -10 } };
export function applyTraining(career) {
  const t = career.training || (career.training = { focus: 'balanced', intensity: 2, log: [] });
  const F = TRAINING_FOCUS[t.focus] || TRAINING_FOCUS.balanced;
  const I = TRAINING_INTENSITY[t.intensity] || TRAINING_INTENSITY[2];
  const club = squadOf(career);
  const improved = [];
  const targets = career.mode === 'player' ? club.players.filter((p) => p.id === career.userPlayerId) : club.players;
  for (const p of targets) {
    if (p.onLoan) continue;
    const gk = p.pos === 'GK';
    if (t.focus === 'keepers' && !gk) continue;
    if (gk && t.focus !== 'keepers' && t.focus !== 'balanced' && t.focus !== 'fitness') continue;
    const room = (p.pot || p.ovr) - p.ovr;
    if (room <= 0 && p.age > 23) continue;
    const ageF = p.age <= 20 ? 1.6 : p.age <= 23 ? 1.25 : p.age <= 27 ? 0.8 : p.age <= 30 ? 0.45 : 0.2;
    const userF = p.isUser ? 1.3 : 1;
    const facF = career.mode === 'manager' ? 0.8 + 0.1 * lvl(career, 'training') : 1;
    p.trainProg = (p.trainProg || 0) + 0.075 * I.gain * facF * ageF * userF * (room > 0 ? 1 : 0.3) * (0.7 + Math.random() * 0.6);
    if (p.trainProg >= 1) {
      p.trainProg -= 1;
      for (const i of F.stats) p.stats[i] = clamp(p.stats[i] + (F.stats.length <= 2 ? 2 : 1), 25, 99);
      const avg = Math.round(p.stats.reduce((a, b) => a + b, 0) / p.stats.length);
      if (p.ovr < 99 && (avg > p.ovr - (gk ? 2 : 6) || F.stats.length > 2)) p.ovr++;
      p.valueM = playerValue(p.ovr, p.age);
      improved.push(`${p.name.split(' ').slice(-1)[0]} ${p.ovr}`);
    }
  }
  for (const p of club.players) p.stamina = clamp((p.stamina ?? 100) + I.stam, 35, 100);
  if (career.mode === 'player' && t.intensity === 3) career.playerForm = clamp(career.playerForm + 2, 0, 100);
  t.log = [`${dayLabel(career.day)}: ${F.label} (${I.label})${improved.length ? ` • השתפרו: ${improved.join(', ')}` : ''}`, ...(t.log || [])].slice(0, 12);
  return improved;
}

// מערך וטקטיקה של קבוצת המשתמש
export function setFormation(career, key) {
  const club = career.clubs[career.club];
  if (!formationOf(key) || club.formation === key) return false;
  const keep = new Set(club.lineup);
  club.formation = key;
  // מעדיפים את השחקנים שכבר בהרכב, ומסדרים אותם במשבצות של המערך החדש
  const pool = [...club.players.filter((p) => keep.has(p.id)), ...club.players.filter((p) => !keep.has(p.id)).map((p) => ({ ...p, ovr: p.ovr - 6 }))];
  club.lineup = pickBestXI(pool, key);
  return true;
}
export function autoLineup(career) {
  const club = career.clubs[career.club];
  club.lineup = pickBestXI(club.players, club.formation || '433');
}
export function setTactics(career, t) {
  const club = career.clubs[career.club];
  club.tactics = { pressure: 1, line: 0, ...(club.tactics || {}), ...t };
}

// עדכון קריירה שנשמרה בגרסה קודמת: הליגה הלאומית, ניהול המועדון וההחלטות
export function migrateCareer(career) {
  let changed = migrateWorld(career, simScore, applyLeague, SAT0);
  // קריירה ישנה בלי הגביע היבשתי: מוסיפים אותו, ומשלימים סיבובים שהתאריך שלהם כבר עבר
  if (career.brackets && !career.brackets.ecl) {
    const inCups = new Set(['ucl', 'cwc'].flatMap((k) => (career.brackets[k] ? career.brackets[k].rounds[0].flatMap((t) => [t.h, t.a]) : [])));
    const ranked = rankClubs(career.clubs).filter((n) => (LEAGUES[career.clubs[n].league].level || 1) >= 0.85);
    const late = career.day > ECL_DAYS[0];
    const names = ranked.filter((n) => !inCups.has(n) && (late ? n !== career.club : true)).slice(0, 16);
    if (names.length === 16) {
      career.brackets.ecl = buildBracket(names, ECL_DAYS, COMPS.ecl.label, Math.random);
      const b = career.brackets.ecl;
      while (!b.champion && b.days[b.roundIdx] < career.day) {
        for (const t of b.rounds[b.roundIdx]) if (!t.winner) { const sc = simScore(career, t.h, t.a, Math.random, true); resolveTie(t, sc.hs, sc.as, sc.pens); }
        advanceBracket(career, 'ecl');
      }
      rebuildFixtures(career);
      changed = true;
    }
  }
  if (career.mode === 'manager') clearInjuredFromLineup(career.clubs[career.club]);
  return changed;
}
export function matchReady(career) { clearInjuredFromLineup(career.clubs[career.club]); }
