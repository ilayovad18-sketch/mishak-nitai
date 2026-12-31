// ניהול המועדון: מתקנים, צוות, קהל והנהלה, פציעות, עלייה וירידה, ויצירת מועדון מאפס.
import { LEAGUES, CLUB_TEMPLATES, PROMOTION, buildClub, genSquad, makePlayer, pickBestXI, teamStrength, lineupPlayers, playerValue, playerSalary } from './data.js';
import { mulberry32, rint, clamp, pick, hashStr } from './util.js';

export const FACILITIES = {
  training: { label: 'מתקני אימון', icon: '🏋️', help: 'שחקנים משתפרים מהר יותר באימונים' },
  youth: { label: 'מחלקת נוער', icon: '🌱', help: 'כישרונות עם פוטנציאל גבוה יותר באקדמיה' },
  medical: { label: 'מרכז רפואי', icon: '🩺', help: 'פחות פציעות והחלמה מהירה יותר' },
};
export const STAFF = {
  assistant: { label: 'עוזר מאמן', icon: '📋', help: 'הקבוצה חזקה יותר במשחקים שמדלגים עליהם' },
  fitness: { label: 'מאמן כושר', icon: '🏃', help: 'השחקנים מתאוששים מהר יותר בין משחקים' },
  scout: { label: 'סקאוט ראשי', icon: '🔭', help: 'גילוי כישרונות זול יותר' },
};
export const LEVEL_HE = ['', 'בסיסי', 'סביר', 'טוב', 'מצוין', 'עולמי'];
export const CHANTS = { song: 'שירת יציע', clap: 'מחיאות כפיים בקצב', wave: 'גל ושאגות' };
export const BUDGET_PRESETS = {
  small: { label: 'צנוע', budgetM: 6, board: 70, text: 'ההנהלה סבלנית ומצפה רק להישאר בליגה' },
  normal: { label: 'רגיל', budgetM: 10, board: 60, text: 'ההנהלה מצפה לחצי העליון של הטבלה' },
  big: { label: 'משקיע עשיר', budgetM: 18, board: 50, text: 'המשקיע מצפה לעלות ליגה כבר בעונה הראשונה' },
};

// מחיר שדרוג מתקן או איש צוות לרמה הבאה (במיליוני אירו)
export function upgradeCost(level) { return [0, 1.5, 3, 5, 8, 0][level] || 0; }
export function setupCost(levels) {
  // בעת יצירת מועדון: כל רמה מעל 1 עולה כמו שדרוג
  let t = 0;
  for (const lv of Object.values(levels)) for (let l = 1; l < lv; l++) t += upgradeCost(l);
  return Math.round(t * 10) / 10;
}

export function ensureMgmt(career) {
  if (career.mgmt) return career.mgmt;
  const c = career.clubs[career.club];
  const lv = clamp(Math.round((c.budgetM || 10) / 45) + 2, 1, 5);
  career.mgmt = {
    facilities: { training: lv, youth: lv, medical: lv },
    staff: { assistant: lv, fitness: lv, scout: lv },
  };
  if (career.board == null) career.board = 60;
  if (career.fans == null) career.fans = 60;
  return career.mgmt;
}

export function lvl(career, key) {
  const m = ensureMgmt(career);
  return m.facilities[key] || m.staff[key] || 1;
}

export function upgrade(career, key) {
  const m = ensureMgmt(career);
  const group = m.facilities[key] != null ? m.facilities : m.staff[key] != null ? m.staff : null;
  if (!group) return { ok: false };
  const cur = group[key];
  if (cur >= 5) return { ok: false, reason: 'max' };
  const cost = upgradeCost(cur);
  if (career.budgetM < cost) return { ok: false, reason: 'budget', cost };
  career.budgetM = Math.round((career.budgetM - cost) * 10) / 10;
  group[key] = cur + 1;
  return { ok: true, cost, level: cur + 1 };
}

// הכנסות מכרטיסים במשחק בית: לפי גודל האצטדיון ומצב הרוח של הקהל
export function gateIncome(career, club) {
  const cap = club.capacity || 20000;
  const fans = career.fans ?? 60;
  const fill = clamp(0.45 + fans / 150, 0.4, 1);
  return Math.round(cap * fill * 22 * (LEAGUES[club.league].level || 0.8) / 1e5) / 10;
}

// ---- פציעות ----
export function injuryLabel(p) { return p.injured ? `פצוע עוד ${p.injured} משחקים` : ''; }

function swapOutOfLineup(club, p) {
  const i = club.lineup.indexOf(p.id);
  if (i < 0) return;
  const bench = club.players.filter((q) => !club.lineup.includes(q.id) && !q.injured && !q.suspended && !q.isUser && !q.onLoan);
  const gk = p.pos === 'GK';
  bench.sort((a, b) => ((b.pos === 'GK') === gk) - ((a.pos === 'GK') === gk) || (b.pos === p.pos) - (a.pos === p.pos) || b.ovr - a.ovr);
  if (bench[0]) club.lineup[i] = bench[0].id;
}

export function clearInjuredFromLineup(club) {
  for (const p of lineupPlayers(club)) if ((p.injured || p.suspended) && !p.isUser) swapOutOfLineup(club, p);
}

// אחרי כל משחק של המשתמש: מי שהחלים חוזר, ולפעמים מישהו נפצע
export function afterMatchInjuries(career, r = Math.random) {
  const club = career.clubs[career.club];
  const notes = [];
  for (const p of club.players) {
    if (p.injured > 0) {
      p.injured--;
      if (!p.injured) { p.injured = 0; notes.push(`✅ ${p.name} החלים וחזר לאימונים`); }
    }
  }
  const med = career.mode === 'manager' ? lvl(career, 'medical') : 3;
  const chance = 0.05 * (1.35 - med * 0.12);
  for (const p of lineupPlayers(club)) {
    if (p.isUser || p.injured) continue;
    // שחקן עייף נפצע בקלות רבה יותר
    const tired = (p.stamina ?? 100) < 55 ? 2.2 : (p.stamina ?? 100) < 70 ? 1.4 : 1;
    if (r() < chance * 0.6 * tired) {
      p.injured = clamp(rint(1, 4, r) + (med <= 2 ? 1 : 0) - (med >= 5 ? 1 : 0), 1, 6);
      p.injuredAt = career.day;
      notes.push(`🤕 ${p.name} נפצע ויחסר ${p.injured} משחקים`);
    }
  }
  clearInjuredFromLineup(club);
  return notes;
}

// ---- עלייה וירידה ----
export function applyPromotion(career, sortedTable, addNews) {
  const moves = [];
  for (const rule of PROMOTION) {
    const up = sortedTable(career, rule.lower).slice(0, rule.n).map((x) => x.name);
    const tbl = sortedTable(career, rule.upper);
    const down = tbl.slice(Math.max(0, tbl.length - rule.n)).map((x) => x.name);
    if (up.length < rule.n || down.length < rule.n) continue;
    for (const n of up) { career.clubs[n].league = rule.upper; moves.push({ name: n, to: rule.upper, up: true }); }
    for (const n of down) { career.clubs[n].league = rule.lower; moves.push({ name: n, to: rule.lower, up: false }); }
    addNews(career, `⬆️ עלו לליגת העל: ${up.join(', ')}. ⬇️ ירדו לליגה הלאומית: ${down.join(', ')}.`);
  }
  const mine = moves.find((m) => m.name === career.club);
  if (mine) {
    career.league = mine.to;
    career.tableView = mine.to;
    if (mine.up) {
      career.trophies.push({ season: career.season, name: `עלייה ל${LEAGUES[mine.to].name}` });
      career.board = clamp((career.board ?? 60) + 20, 0, 100);
      career.fans = clamp((career.fans ?? 60) + 15, 0, 100);
    } else {
      career.board = clamp((career.board ?? 60) - 20, 0, 100);
      career.fans = clamp((career.fans ?? 60) - 12, 0, 100);
    }
  }
  return { moves, mine };
}

// ---- עדכון קריירות ישנות: מוסיפים את הליגה הלאומית ----
export function migrateWorld(career, simScore, applyLeague, SAT0) {
  const lks = Object.keys(LEAGUES);
  let changed = false;
  for (const lk of lks) {
    if (Object.values(career.clubs).some((c) => c.league === lk)) continue;
    const temps = CLUB_TEMPLATES.filter((t) => t.league === lk && !career.clubs[t.name]);
    if (!temps.length) continue;
    for (const t of temps) career.clubs[t.name] = buildClub(t, career.seed);
    const r = mulberry32(career.seed ^ hashStr(lk));
    const names = temps.map((t) => t.name);
    // לוח משחקים פשוט: כל קבוצה פוגשת כל קבוצה פעמיים
    const rounds = [];
    const arr = names.slice(); if (arr.length % 2) arr.push(null);
    const n = arr.length;
    for (let k = 0; k < n - 1; k++) {
      const m = [];
      for (let i = 0; i < n / 2; i++) { const a = arr[i], b = arr[n - 1 - i]; if (a && b) m.push(k % 2 ? [b, a] : [a, b]); }
      rounds.push(m); arr.splice(1, 0, arr.pop());
    }
    const all = rounds.concat(rounds.map((m) => m.map(([a, b]) => [b, a])));
    career.schedule[lk] = all.map((m, i) => ({ day: SAT0 + 7 * Math.round(1 + (i * 45) / Math.max(1, all.length - 1)), matches: m.map(([h, a]) => ({ h, a, hs: null, as: null })) }));
    career.standings[lk] = {};
    for (const nm of names) career.standings[lk][nm] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 };
    for (const rd of career.schedule[lk]) {
      if (rd.day >= career.day) continue;
      for (const m of rd.matches) { const s = simScore(career, m.h, m.a, r); m.hs = s.hs; m.as = s.as; applyLeague(career, lk, m.h, m.a, s.hs, s.as); }
    }
    changed = true;
  }
  if (career.mode === 'manager') ensureMgmt(career);
  if (!career.decisions) career.decisions = { pending: null, next: career.day + 6, log: [], count: 0 };
  if (!career.effects) career.effects = [];
  return changed;
}

// ---- יצירת מועדון מאפס ----
export function installCustomClub(clubs, opts, r) {
  const cfg = opts.custom;
  const league = cfg.league || 'leumit';
  const inLeague = Object.values(clubs).filter((c) => c.league === league).sort((a, b) => a.strength - b.strength);
  const out = inLeague[0];
  if (out) delete clubs[out.name];
  let name = (cfg.name || 'המועדון שלי').trim().slice(0, 24) || 'המועדון שלי';
  while (clubs[name]) name += ' FC';
  const base = league === 'leumit' ? 63 : 67;
  const squad = genSquad(name + (opts.seed || ''), base, ['ISR', 'ISR', 'ISR', 'ISR', 'ISR', 'NGA', 'BRA', 'POR', 'SEN'], r);
  const club = {
    name, en: name, code: (cfg.code || 'NEW').toUpperCase().slice(0, 4), league, coach: opts.name || 'המאמן', custom: true, created: true,
    homeColor: cfg.home, homeShorts: cfg.homeShorts, awayColor: cfg.away, awayShorts: cfg.awayShorts, thirdColor: cfg.third, thirdShorts: cfg.thirdShorts,
    crest: cfg.crest, chant: cfg.chant || 'song',
    history: { founded: cfg.founded || 2027, nickname: (cfg.nickname || '').slice(0, 28), motto: (cfg.motto || '').slice(0, 60), city: (cfg.city || '').slice(0, 24) },
    budgetM: 0, strength: base, players: [], lineup: [], academy: [],
    stadium: (cfg.stadium || '').trim().slice(0, 30) || `אצטדיון ${name}`, capacity: clamp(parseInt(cfg.capacity, 10) || 8000, 3000, 60000),
    formation: '433', tactics: { pressure: 1, line: 0 },
  };
  const used = new Set();
  for (const sp of squad) {
    const p = makePlayer({ pos: sp.pos, ovr: sp.ovr, age: sp.age, nation: sp.nation, r, club: name, idPrefix: 'n' });
    p.name = sp.name;
    let num = { GK: 1, CB: 4, LB: 3, RB: 2, CDM: 6, CM: 8, CAM: 10, LW: 11, RW: 7, ST: 9 }[sp.pos] || 14;
    while (used.has(num)) num = num < 40 ? num + 12 : num + 1;
    used.add(num); p.num = num;
    club.players.push(p);
  }
  const yLv = cfg.levels?.youth || 1;
  for (let i = 0; i < 3 + (yLv >= 3 ? 1 : 0); i++) {
    const y = makePlayer({ pos: pick(['ST', 'CM', 'CB', 'LW', 'RW', 'GK'], r), ovr: rint(46, 54, r), age: 16, nation: 'ISR', r, club: name, idPrefix: 'y' });
    y.pot = clamp(y.ovr + rint(14, 22, r) + (yLv - 1) * 2, y.ovr + 10, 90);
    club.academy.push(y);
  }
  club.lineup = pickBestXI(club.players, club.formation);
  club.strength = Math.round(teamStrength(club));
  clubs[name] = club;
  return name;
}

// שווי וסכום השכר של שחקן (לשימוש ההחלטות)
export function wageOf(p) { return p.salaryM || playerSalary(p.ovr); }
export function refreshValue(p) { p.valueM = playerValue(p.ovr, p.age); }
