// בדיקות משחקיות: תנועה, מסירה, בעיטה, כל המערכים, והשפעת היכולת של השחקנים
import { Sim } from '../js/match/sim.js';
import { buildClub, CLUB_TEMPLATES, lineupPlayers, pickBestXI } from '../js/data.js';
import { FORMATION_KEYS, formationOf } from '../js/formations.js';
import { DIFFICULTY } from '../js/career.js';

let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const A = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Real Madrid'), 1);
const B = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Barcelona'), 2);
const xi = (club, f) => { const byId = Object.fromEntries(club.players.map((p) => [p.id, p])); return pickBestXI(club.players, f).map((id) => ({ ...byId[id] })); };
const NOIN = { mx: 0, mz: 0, sprint: false, kickPressed: false, kickReleased: false, kickCharge: 0, passPressed: false, skillPressed: false, heightPressed: false, switchPressed: false, aim: null };
const mk = (fa = '433', fb = '433', ev = {}) => new Sim({ teams: [{ players: xi(A, fa), formation: fa }, { players: xi(B, fb), formation: fb }], diff: DIFFICULTY.medium, onEvent: (t) => { ev[t] = (ev[t] || 0) + 1; } });
const clearOpp = (sim) => { for (const p of sim.players) if (p.team === 1 && !p.isGK) { p.x = -45; p.z = 30; p.stun = 99; } };

// 1. תנועה: ריצה וספרינט
{
  const sim = mk(); sim.state = 'play'; clearOpp(sim);
  sim.fixedControl = true; const c = sim.controlled; c.x = 0; c.z = 0; sim.ball.owner = null; sim.ball.x = -30; sim.ball.z = -30;
  for (let i = 0; i < 60; i++) sim.step(1 / 60, { ...NOIN, mx: 1 });
  const walk = c.x;
  c.x = 0; c.z = 0; c.vx = c.vz = 0;
  for (let i = 0; i < 60; i++) sim.step(1 / 60, { ...NOIN, mx: 1, sprint: true });
  ok(walk > 4 && walk < 10, `ריצה רגילה בשנייה: ${walk.toFixed(1)} מ'`);
  ok(c.x > walk * 1.1, `ספרינט מהיר יותר: ${c.x.toFixed(1)} מ'`);
  ok(Math.abs(c.z) < 0.5, 'הולך ישר לכיוון הלחיצה');
}

// 2. מסירה: הכדור מגיע לשחקן מאותה קבוצה
{
  let got = 0, N = 40;
  for (let k = 0; k < N; k++) {
    const ev = {}; const sim = mk('433', '433', ev); sim.state = 'play'; clearOpp(sim);
    const c = sim.controlled; c.x = -10; c.z = 0; c.heading = Math.PI / 2;
    const mate = sim.players.find((p) => p.team === 0 && p.slot === 6); mate.x = -10 + 8 + k % 10; mate.z = (k % 3 - 1) * 6;
    sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
    const dx = mate.x - c.x, dz = mate.z - c.z, l = Math.hypot(dx, dz);
    sim.step(1 / 60, { ...NOIN, mx: dx / l, mz: dz / l, passPressed: true });
    let recv = null;
    for (let i = 0; i < 180 && !recv; i++) { sim.step(1 / 60, NOIN); if (sim.ball.owner && sim.ball.owner !== c) recv = sim.ball.owner; }
    if (recv && recv.team === 0 && ev.pass) got++;
  }
  ok(got / N >= 0.85, `מסירות קצרות בלי לחץ שהגיעו לחבר לקבוצה: ${got}/${N}`);
}

// 3. בעיטה: לכיוון השער, ורוב הבעיטות למסגרת
{
  let onTarget = 0, goals = 0, N = 40;
  for (let k = 0; k < N; k++) {
    const ev = {}; const sim = mk('433', '433', ev); sim.state = 'play'; clearOpp(sim);
    const c = sim.controlled; c.x = 40; c.z = (k % 5 - 2) * 4; c.heading = Math.PI / 2;
    sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
    sim.step(1 / 60, { ...NOIN, mx: 1, kickReleased: true, kickCharge: 0.6, aim: { x: 64, z: (k % 3 - 1) * 2 } });
    let reached = false;
    for (let i = 0; i < 180 && sim.state === 'play'; i++) { sim.step(1 / 60, NOIN); if (sim.ball.x > 50) reached = true; }
    if (ev.shot && (ev.goal || ev.save || ev.post)) onTarget++;
    if (ev.goal) goals++;
    if (!reached && !ev.save) { /* נחסמה */ }
  }
  ok(onTarget / N >= 0.6, `בעיטות מ-24 מ' עם כוונה טובה: ${onTarget}/${N} למסגרת, ${goals} שערים`);
  ok(goals > 0 && goals < N, 'השוער עוצר חלק מהבעיטות ולא את כולן');
}

// 4. כל המערכים: משחק מלא, מבנה נכון, בלי שגיאות
for (const f of FORMATION_KEYS) {
  const ev = {}; const sim = mk(f, '433', ev);
  const F = formationOf(f);
  const sumU = { D: [0, 0], M: [0, 0], A: [0, 0] };
  let t = 0, bad = false;
  sim.kickoff(0);
  while (sim.state !== 'end' && t < 400) {
    sim.step(1 / 60, null); t += 1 / 60;
    if (![sim.ball.x, sim.ball.z].every(Number.isFinite)) { bad = true; break; }
    if (sim.state === 'goal' && sim.stateT > 2) sim.kickoff(1 - sim.goalInfo.team);
    if (sim.state === 'halftime') sim.kickoff(1);
    if (sim.state === 'play') for (const p of sim.players) if (p.team === 0 && sumU[p.role]) { sumU[p.role][0] += p.x; sumU[p.role][1]++; }
  }
  const avg = (r) => sumU[r][0] / Math.max(1, sumU[r][1]);
  ok(!bad && sim.state === 'end', `${F.name}: משחק שלם, תוצאה ${sim.score.join('-')}, בעיטות ${ev.shot || 0}, מסירות ${ev.pass || 0}`);
  ok(avg('D') < avg('M') && avg('M') < avg('A'), `${F.name}: הגנה מאחורי הקישור והקישור מאחורי ההתקפה (${avg('D').toFixed(0)} / ${avg('M').toFixed(0)} / ${avg('A').toFixed(0)})`);
}

// 5. יכולת: קבוצה חזקה בהרבה מנצחת ברוב המשחקים
{
  let strongWins = 0, weakWins = 0;
  const strong = xi(A, '433').map((p) => ({ ...p, ovr: 90, stats: p.stats.map(() => 90) }));
  const weak = xi(B, '433').map((p) => ({ ...p, ovr: 60, stats: p.stats.map(() => 60) }));
  for (let g = 0; g < 12; g++) {
    const sim = new Sim({ teams: [{ players: strong.map((p) => ({ ...p })), formation: '433' }, { players: weak.map((p) => ({ ...p })), formation: '433' }], diff: DIFFICULTY.medium });
    let t = 0; sim.kickoff(g % 2);
    while (sim.state !== 'end' && t < 400) { sim.step(1 / 60, null); t += 1 / 60; if (sim.state === 'goal' && sim.stateT > 2) sim.kickoff(1 - sim.goalInfo.team); if (sim.state === 'halftime') sim.kickoff(1); }
    if (sim.score[0] > sim.score[1]) strongWins++; else if (sim.score[1] > sim.score[0]) weakWins++;
  }
  ok(strongWins > weakWins * 2, `קבוצה בדירוג 90 מול קבוצה בדירוג 60: ${strongWins} ניצחונות מול ${weakWins}`);
}

console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
