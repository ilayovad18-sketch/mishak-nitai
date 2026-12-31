import { Sim } from '/mnt/project-files/fc-game/js/match/sim.js';
import { buildClub, CLUB_TEMPLATES, lineupPlayers } from '/mnt/project-files/fc-game/js/data.js';
import { DIFFICULTY } from '/mnt/project-files/fc-game/js/career.js';
const A = buildClub(CLUB_TEMPLATES[0], 1), B = buildClub(CLUB_TEMPLATES[1], 2);
const sim = new Sim({ teams: [{ players: lineupPlayers(A) }, { players: lineupPlayers(B) }], diff: DIFFICULTY.medium, twoPlayer: true, onEvent: () => {} });
const inp = (mx, mz) => ({ mx, mz, sprint: false, aim: null });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
ok(sim.ctrl[0] && sim.ctrl[1] && sim.ctrl[0].team === 0 && sim.ctrl[1].team === 1, 'two controlled players');
for (let i = 0; i < 60; i++) sim.step(1 / 60, inp(0, 0), inp(0, 0));
const c1 = sim.ctrl[1]; const z0 = c1.z;
for (let i = 0; i < 90; i++) sim.step(1 / 60, inp(0, 0), inp(0, 1));
ok(sim.ctrl[1].z - z0 > 4 || sim.ctrl[1] !== c1, 'player 2 moves by its own input dz=' + (sim.ctrl[1].z - z0).toFixed(1));
let goals = 0, t = 0;
while (sim.state !== 'end' && t < 200) { sim.step(1 / 60, inp(1, 0), inp(-1, 0)); t += 1 / 60; if (sim.state === 'goal') { goals++; sim.kickoff(sim.goalInfo.team === 0 ? 1 : 0); } if (sim.state === 'halftime') sim.kickoff(1); }
ok(sim.state === 'end', 'match finishes with two players, goals ' + sim.score.join('-'));
console.log(fails ? 'ERRORS ' + fails : 'ALL PASS');
