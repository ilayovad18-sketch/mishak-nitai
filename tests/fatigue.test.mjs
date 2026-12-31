import { Sim } from '/mnt/project-files/fc-game/js/match/sim.js';
import { buildClub, CLUB_TEMPLATES, lineupPlayers } from '/mnt/project-files/fc-game/js/data.js';
import { DIFFICULTY } from '/mnt/project-files/fc-game/js/career.js';
const A = buildClub(CLUB_TEMPLATES[0], 1), B = buildClub(CLUB_TEMPLATES[1], 2);
const N = +process.argv[2] || 12; let inj = 0, avgEnd = 0, minEnd = 100;
for (let m = 0; m < N; m++) {
  const sim = new Sim({ teams: [{ players: lineupPlayers(A) }, { players: lineupPlayers(B) }], diff: DIFFICULTY.medium, onEvent: () => {} });
  let t = 0, g = 0;
  while (sim.state !== 'end' && t < 400) { sim.step(1 / 60, null); t += 1 / 60; if (sim.state === 'goal') { g += 1 / 60; if (g > 2) { g = 0; sim.kickoff(sim.goalInfo.team === 0 ? 1 : 0); } } if (sim.state === 'halftime') sim.kickoff(1); }
  const out = sim.players.filter((p) => !p.isGK).map((p) => p.stamina);
  const a = out.reduce((x, y) => x + y, 0) / out.length; avgEnd += a; minEnd = Math.min(minEnd, ...out);
  inj += sim.injuries.length;
  const rep = sim.fitnessReport(0);
  if (Object.keys(rep.stamina).length < 11) { console.log('FAIL report'); process.exit(1); }
}
console.log('avg end stamina', (avgEnd / N).toFixed(1), 'min', minEnd.toFixed(1), 'injuries/match', (inj / N).toFixed(2));
const ok = avgEnd / N > 50 && avgEnd / N < 85 && inj / N < 0.8;
console.log(ok ? 'PASS fatigue' : 'FAIL fatigue');
