// בדיקות לפעולות החדשות: כדור עומק, בעיטה מסובבת ולחץ
import { Sim } from '../js/match/sim.js';
import { buildClub, CLUB_TEMPLATES, pickBestXI } from '../js/data.js';
import { DIFFICULTY } from '../js/career.js';
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const A = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Real Madrid'), 1);
const B = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Barcelona'), 2);
const xi = (club) => { const byId = Object.fromEntries(club.players.map((p) => [p.id, p])); return pickBestXI(club.players, '433').map((id) => ({ ...byId[id] })); };
const NOIN = { mx: 0, mz: 0, sprint: false, kickPressed: false, kickReleased: false, kickCharge: 0, passPressed: false, skillPressed: false, heightPressed: false, switchPressed: false, throughPressed: false, finessePressed: false, pressHeld: false, aim: null };
const mk = (ev = {}) => new Sim({ teams: [{ players: xi(A), formation: '433' }, { players: xi(B), formation: '433' }], diff: DIFFICULTY.medium, onEvent: (t, d) => { ev[t] = (ev[t] || 0) + 1; if (t === 'shot') ev.lastShot = d; } });
const clearOpp = (sim) => { for (const p of sim.players) if (p.team === 1 && !p.isGK) { p.x = 52; p.z = 32; p.stun = 99; } };

// כדור עומק: הכדור נוחת לפני השחקן, רחוק יותר ממסירה רגילה
{
  let deeper = 0, N = 20, arrive = 0;
  for (let k = 0; k < N; k++) {
    const res = [];
    for (const kind of ['passPressed', 'throughPressed']) {
      const ev = {}; const sim = mk(ev); sim.state = 'play'; clearOpp(sim);
      const c = sim.controlled; c.x = -5; c.z = 0;
      const mate = sim.players.find((p) => p.team === 0 && p !== c && !p.isGK && p.role === 'A') || sim.players.find((p) => p.team === 0 && p !== c && !p.isGK);
      mate.x = 12 + (k % 4); mate.z = (k % 3 - 1) * 5;
      sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
      sim.step(1 / 60, { ...NOIN, mx: 1, [kind]: true });
      let maxX = sim.ball.x, owner = null;
      for (let i = 0; i < 200 && !owner; i++) { sim.step(1 / 60, NOIN); maxX = Math.max(maxX, sim.ball.x); if (sim.ball.owner && sim.ball.owner !== c) owner = sim.ball.owner; }
      res.push({ maxX, owner, ev });
    }
    if (res[1].maxX > res[0].maxX + 2) deeper++;
    if (res[1].ev.through && res[1].owner && res[1].owner.team === 0) arrive++;
  }
  ok(deeper / N >= 0.8, `כדור עומק עובר רחוק יותר ממסירה רגילה: ${deeper}/${N}`);
  ok(arrive / N >= 0.6, `כדורי עומק שהגיעו לחבר לקבוצה: ${arrive}/${N}`);
}
// בעיטה מסובבת: יוצאת עם סיבוב ונמוכה
{
  let curl = 0, onT = 0, N = 30;
  for (let k = 0; k < N; k++) {
    const ev = {}; const sim = mk(ev); sim.state = 'play'; clearOpp(sim);
    const c = sim.controlled; c.x = 42; c.z = (k % 5 - 2) * 3;
    sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
    sim.step(1 / 60, { ...NOIN, mx: 1, finessePressed: true, aim: { x: 64, z: k % 2 ? 3 : -3 } });
    if (ev.lastShot && ev.lastShot.finesse && sim.ball.spin !== 0) curl++;
    for (let i = 0; i < 180 && sim.state === 'play'; i++) sim.step(1 / 60, NOIN);
    if (ev.goal || ev.save || ev.post) onT++;
  }
  ok(curl === N, `בעיטה מסובבת עם סיבוב: ${curl}/${N}`);
  ok(onT / N >= 0.55, `בעיטות מסובבות למסגרת: ${onT}/${N}`);
}
// לחץ: בלי לגעת בכיוון, השחקן מתקרב לכדור
{
  const sim = mk(); sim.state = 'play';
  sim.fixedControl = true; const c = sim.controlled; c.x = 0; c.z = 0;
  const opp = sim.players.find((p) => p.team === 1 && !p.isGK); opp.x = 15; opp.z = 8; sim.ball.owner = opp; sim.ball.x = opp.x; sim.ball.z = opp.z;
  const d0 = Math.hypot(opp.x - c.x, opp.z - c.z);
  for (let i = 0; i < 45; i++) sim.step(1 / 60, { ...NOIN, pressHeld: true });
  const b = sim.ball.owner || sim.ball;
  const d1 = Math.hypot(b.x - c.x, b.z - c.z);
  ok(d1 < d0 - 3, `לחץ מקרב את השחקן לכדור: ${d0.toFixed(1)} → ${d1.toFixed(1)} מ'`);
}
// נבדל: שחקן מאחורי ההגנה מקבל מסירה, הדגל מונף ובעיטה חופשית ליריבה
{
  const ev = {}; const sim = mk(ev); sim.state = 'play';
  const c = sim.controlled; c.x = 0; c.z = 0;
  const defs = sim.players.filter((p) => p.team === 1);
  defs.forEach((p) => { if (!p.isGK) { p.x = 20; p.stun = 99; } });
  const mate = sim.players.find((p) => p.team === 0 && p !== c && !p.isGK && p.role === 'A'); mate.x = 28; mate.z = 4; mate.stun = 0;
  sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
  sim.pass(c, mate, false);
  for (let i = 0; i < 200 && !ev.offside; i++) sim.step(1 / 60, NOIN);
  ok(ev.offside === 1 && sim.state === 'restart' && sim.restart.kind === 'freekick' && sim.restart.team === 1, `נבדל ברור נשרק: ${ev.offside || 0}, ${sim.state}`);
}
// אין נבדל כשהשחקן לפני ההגנה
{
  const ev = {}; const sim = mk(ev); sim.state = 'play';
  const c = sim.controlled; c.x = 0; c.z = 0;
  sim.players.filter((p) => p.team === 1 && !p.isGK).forEach((p) => { p.x = 30; p.stun = 99; });
  const mate = sim.players.find((p) => p.team === 0 && p !== c && !p.isGK && p.role === 'A'); mate.x = 22; mate.z = 4;
  sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
  sim.pass(c, mate, false);
  for (let i = 0; i < 200 && !(sim.ball.owner === mate); i++) sim.step(1 / 60, NOIN);
  ok(!ev.offside && sim.ball.owner === mate, 'שחקן בעמדה חוקית מקבל את הכדור');
}
// VAR: נבדל צמוד שלא נשרק, ואז שער, נפסל אחרי בדיקה
{
  const ev = {}; const sim = mk(ev); sim.state = 'play';
  const c = sim.controlled; c.x = 10; c.z = 0;
  sim.players.filter((p) => p.team === 1 && !p.isGK).forEach((p) => { p.x = 40; p.z = 25; p.stun = 99; });
  const mate = sim.players.find((p) => p.team === 0 && p !== c && !p.isGK && p.role === 'A'); mate.x = 40.4; mate.z = 0;
  sim.ball.owner = c; sim.ball.x = c.x; sim.ball.z = c.z;
  sim.pass(c, mate, false);
  for (let i = 0; i < 200 && sim.ball.owner !== mate; i++) sim.step(1 / 60, NOIN);
  ok(!ev.offside && sim.varPending && sim.varPending.offside, `נבדל צמוד של ${sim.varPending ? sim.varPending.margin.toFixed(2) : '?'} מ' לא נשרק מיד`);
  sim.setControlled(mate); sim.fixedControl = true;
  sim.step(1 / 60, { ...NOIN, kickReleased: true, kickCharge: 0.7, aim: { x: 64, z: 3 } });
  const gk = sim.players.find((p) => p.team === 1 && p.isGK); gk.stun = 99; gk.z = -20;
  for (let i = 0; i < 240 && sim.state === 'play'; i++) sim.step(1 / 60, NOIN);
  ok(ev.var === 1 && sim.score[0] === 0 && sim.state === 'var', `VAR פסל את השער: var=${ev.var || 0} score=${sim.score} state=${sim.state}`);
  sim.resumeAfterVar();
  ok(sim.state === 'restart' && sim.restart.team === 1, 'בעיטה חופשית להגנה אחרי ה-VAR');
}
console.log(fails ? `${fails} FAILED` : 'ALL PASS');
process.exit(fails ? 1 : 0);
