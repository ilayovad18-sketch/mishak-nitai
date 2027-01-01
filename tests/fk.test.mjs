// בדיקות לפעולות החדשות: כדור עומק, בעיטה מסובבת ולחץ
import { Sim } from '/mnt/project-files/fc-game/js/match/sim.js';
import { buildClub, CLUB_TEMPLATES, pickBestXI } from '/mnt/project-files/fc-game/js/data.js';
import { DIFFICULTY } from '/mnt/project-files/fc-game/js/career.js';
let fails = 0;
const ok = (c, msg) => { console.log((c ? 'PASS ' : 'FAIL ') + msg); if (!c) fails++; };
const A = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Real Madrid'), 1);
const B = buildClub(CLUB_TEMPLATES.find((t) => t.en === 'Barcelona'), 2);
const xi = (club) => { const byId = Object.fromEntries(club.players.map((p) => [p.id, p])); return pickBestXI(club.players, '433').map((id) => ({ ...byId[id] })); };
const NOIN = { mx: 0, mz: 0, sprint: false, kickPressed: false, kickReleased: false, kickCharge: 0, passPressed: false, skillPressed: false, heightPressed: false, switchPressed: false, throughPressed: false, finessePressed: false, pressHeld: false, aim: null };
const mk = (ev = {}) => new Sim({ teams: [{ players: xi(A), formation: '433' }, { players: xi(B), formation: '433' }], diff: DIFFICULTY.medium, onEvent: (t, d) => { ev[t] = (ev[t] || 0) + 1; if (t === 'shot') ev.lastShot = d; } });
const clearOpp = (sim) => { for (const p of sim.players) if (p.team === 1 && !p.isGK) { p.x = 52; p.z = 32; p.stun = 99; } };
// בעיטה חופשית: המשתמש יכול לבעוט לשער ולא רק למסור, ויש לו זמן לכוון
{
  let shots = 0, passes = 0, waited = 0, N = 10;
  for (let k = 0; k < N; k++) {
    for (const mode of ['kick', 'pass']) {
      const ev = {}; const sim = mk(ev);
      sim.state = 'play';
      sim.beginRestart('freekick', 0, 40, (k % 5 - 2) * 4);
      const c = sim.controlled;
      if (sim.restart.taker !== c) continue;
      // מחכה 2.5 שניות כמו מישהו שמכוון: לא אמורה לצאת מסירה אוטומטית
      for (let i = 0; i < 150; i++) sim.step(1 / 60, { ...NOIN, mz: 0.2 });
      if (sim.state === 'restart') waited++;
      if (mode === 'kick') {
        for (let i = 0; i < 30; i++) sim.step(1 / 60, { ...NOIN, kickHeld: true, kickCharge: i / 40 });
        sim.step(1 / 60, { ...NOIN, kickReleased: true, kickCharge: 0.75, aim: { x: 64, z: 2 } });
      } else sim.step(1 / 60, { ...NOIN, passPressed: true });
      for (let i = 0; i < 20; i++) sim.step(1 / 60, NOIN);
      const st = sim.stats[c.id];
      if (mode === 'kick' && st.shots > 0) shots++;
      if (mode === 'pass' && st.passes > 0) passes++;
    }
  }
  ok(waited >= N * 2 - 1, `אין מסירה אוטומטית בזמן הכיוון: ${waited}/${N * 2}`);
  ok(shots >= N - 1, `בעיטה חופשית לשער: ${shots}/${N}`);
  ok(passes >= N - 1, `בעיטה חופשית במסירה: ${passes}/${N}`);
}
// קריירת שחקן: השחקן שלך בועט כשהעבירה לידו
{
  const sim = mk({}); sim.state = 'play'; sim.fixedControl = true;
  const me = sim.controlled; me.x = 38; me.z = 3;
  sim.beginRestart('freekick', 0, 40, 2);
  ok(sim.restart.taker === me, 'בקריירת שחקן השחקן שלך לוקח את הבעיטה החופשית לידו');
}
console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
