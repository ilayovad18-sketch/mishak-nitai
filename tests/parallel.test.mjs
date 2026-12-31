import * as C from '../js/career.js';
const car = C.createCareer({ mode: 'manager', league: 'premier', club: 'ארסנל', name: 'בודק', pos: 'ST', num: 9 });
let f = C.nextFixture(car); while (f && f.comp !== 'league') { C.jumpToNextMatch(car); C.skipUserMatch(car, f); f = C.nextFixture(car); }
C.jumpToNextMatch(car); f = C.nextFixture(car);
const par = C.prepareParallel(car, f);
const expect = par.map((m) => `${m.h}|${m.a}|${m.goals.filter((g) => g.side === 'h').length}-${m.goals.filter((g) => g.side === 'a').length}`);
C.recordUserResult(car, f, 2, 1, {});
C.processDay(car, f.day);
const rd = car.schedule[car.league].find((x) => x.day === f.day);
const got = par.map((m) => { const x = rd.matches.find((y) => y.h === m.h && y.a === m.a); return `${x.h}|${x.a}|${x.hs}-${x.as}`; });
const same = expect.every((e, i) => e === got[i]);
console.log(same && par.length ? 'PASS' : 'FAIL', 'parallel results match the broadcast', par.length, expect[0], got[0], rd.matches.some((m) => m.pre) ? 'pre left over' : 'clean');
