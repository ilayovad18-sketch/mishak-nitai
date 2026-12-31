const { JSDOM, VirtualConsole } = require('/home/user/tools/node_modules/jsdom');
const fs = require('fs');
const errors = [];
const vc = new VirtualConsole();
vc.on('error', (e) => errors.push('console.error: ' + (e && e.stack || e)));
vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.stack || e)));
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root" style="width:1200px;height:700px"></div></body></html>', { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/', virtualConsole: vc });
const w = dom.window;
const noop = () => {};
const ctxProxy = () => new Proxy({}, { get(t, k) { if (k === 'getImageData') return (x, y, ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4) }); if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop }); if (k === 'measureText') return () => ({ width: 10 }); if (k in t) return t[k]; return noop; }, set(t, k, v) { t[k] = v; return true; } });
w.HTMLCanvasElement.prototype.getContext = function () { return ctxProxy(); };
w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
w.speechSynthesis = { getVoices: () => [], speak() {}, cancel() {} };
w.eval(fs.readFileSync('/tmp/gl-bundle.js', 'utf8'));
const { startMatch, createBackdrop, C } = w.__T;
const mode = process.argv[2] || 'manager';
const car = C.createCareer({ mode, league: 'laliga', club: 'ריאל מדריד', name: 'איתי', pos: 'ST', num: 9 });
let fx = C.nextFixture(car);
// force a knockout fixture to test shootout path when asked
if (process.argv[3] === 'ko') fx = car.fixtures.find((f) => f.comp === 'ucl') || fx;
if (process.env.WX) { fx = { ...fx, weather: process.env.WX, time: process.env.TM || 'night' }; }
if (process.env.TWO) { fx = { ...fx, twoPlayer: true }; }
const kits = C.resolveKits(car, fx);
const root = w.document.getElementById('root');
let result = null;
const settings = { controlMode: process.argv[4] || 'desktop', joystickSide: 'left', touchSize: 'normal', sound: true, commentary: true, quality: 'auto' };
if (process.env.STORE) { w.localStorage.setItem('mishak_nitai_profile_v1', JSON.stringify({ coins: 0, store: { owned: { cel_backflip: 1, cel_plane: 1, stadium_neon: 1, song_rock: 1 }, equip: { stadium: 'stadium_neon', song: 'song_rock' } } })); fx = { ...fx, home: true }; }
const g = startMatch({ root, career: car, fixture: fx, kits, trial: false, settings, difficulty: C.DIFFICULTY.easy, onEnd: (r) => { result = r; } });
// drive frames manually
let now = 1000, frames = 0, phases = {};
const origRAF = w.requestAnimationFrame;
w.requestAnimationFrame = () => 0;
const press = (key, type) => w.dispatchEvent(new w.KeyboardEvent(type, { key, bubbles: true }));
for (let i = 0; i < 60 * 260 && !result; i++) {
  now += 1000 / 60;
  // simple human-like input: hold D, sprint, occasionally kick
  if (i === 300) { press('d', 'keydown'); press('Shift', 'keydown'); }
  const quiet = process.env.REPLAY && g.phase === 'replay';
  if (!quiet && i % 200 === 100) press('j', 'keydown');
  if (i % 200 === 150) press('j', 'keyup');
  if (!quiet && i % 97 === 0) { press('k', 'keydown'); press('k', 'keyup'); }
  if (!quiet && i % 151 === 0) { press(' ', 'keydown'); press(' ', 'keyup'); }
  if (!quiet && i % 173 === 0) { press('f', 'keydown'); press('f', 'keyup'); }
  if (process.env.VAR && g.phase === 'live' && i === 1500) { const S = g.sim; const rc = S.players.find((p) => p.team === 0 && !p.isGK && p.role === 'A'); S.state = 'var'; S.varInfo = { team: 0, side: 1, recv: rc, offside: true, margin: 0.38, lineX: 40, recvX: 40.38, recvZ: 2, x: 40.4, z: 2, t: S.clock }; g.onEvent('var', S.varInfo); }
  if (process.env.VAR && i === 1500 + 30) console.log('var phase', g.phase, !!g.root.querySelector('.var-tag'));
  if (process.env.VAR && i === 1500 + 300) console.log('var lines', !!g.varLines, g.root.querySelector('.var-tag') && g.root.querySelector('.var-tag').textContent.slice(0, 60));
  if (process.env.VAR && i === 1500 + 520) console.log('after var', g.phase, g.sim.state, g.sim.restart && g.sim.restart.kind, 'lines', !!g.varLines);
  if (!process.env.NOSHOT && g.phase === 'live' && (i === 1000 || i === 4200)) { const S = g.sim; const c = S.controlled; c.x = 52; c.z = 0; S.ball.owner = c; const gk = S.players.find(p=>p.team===1&&p.isGK); gk.x = 62; gk.z = 5; S.shoot(c, 0.5, { x: 64, z: -3 }, true); }
  if (!process.env.NOSHOT && g.phase === 'live' && i === 2600) { const S = g.sim; const c = S.players.find(p=>p.team===1&&p.slot===9); c.x = -52; c.z = 0; S.ball.owner = c; const gk = S.players.find(p=>p.team===0&&p.isGK); gk.x = -62; gk.z = 5; S.shoot(c, 0.5, { x: -64, z: -3 }, false); }
  g.loop(now);
  if (g.sim && !g.__addedLog && g.sim.added && g.sim.added[0] != null && root.querySelector('#sb-clock')) { g.__addedLog = 1; console.log('added h1', g.sim.added[0], 'board', !!root.querySelector('.added-board')); }
  if (g.sim && g.sim.half === 2 && g.sim.min > 90.5 && !g.__a2) { g.__a2 = 1; console.log('added h2', g.sim.added[1], 'clock', root.querySelector('#sb-clock') && root.querySelector('#sb-clock').textContent, 'officials', !!g.officials, 'tag', !!root.querySelector('.ctrl-tag')); }
  if (i === 1200 && root.querySelector('#twheel-btn')) { const PE = w.PointerEvent || w.MouseEvent; const wb = root.querySelector('#twheel-btn'); wb.setPointerCapture = () => {}; wb.dispatchEvent(new PE('pointerdown', { bubbles: true, pointerId: 3 })); const open = root.querySelector('#twheel').classList.contains('open'); root.querySelector('.wopt[data-w=height]').dispatchEvent(new PE('pointerdown', { bubbles: true, pointerId: 4 })); console.log('wheel open', open, 'height fired', !!g.input.heightPressed, 'closed', !root.querySelector('#twheel').classList.contains('open'), 'buttons', root.querySelectorAll('.tbtn').length); }
  if (process.env.FOUL && g.phase === 'live' && i === 1700) { const S = g.sim; const att = S.on.find((p) => p.team === 0 && p.role === 'A'); const df = S.on.find((p) => p.team === 1 && !p.isGK && p.role !== 'A'); att.x = 54; att.z = 2; att.heading = Math.PI / 2; S.ball.owner = att; df.x = 53; df.z = 2; S.state = 'play'; S.callFoul(df, att, { behind: 1, sp: 1, slide: true }); console.log('foul ->', S.restart && S.restart.kind, 'card', S.cards.map((c) => c.color).join(','), 'refcard', !!root.querySelector('.ref-card'), 'notify', root.querySelectorAll('.nt').length); }
  if (process.env.FOUL && i === 1760) console.log('pen cam', g.camera.position.x.toFixed(1), g.camera.position.y.toFixed(1), 'restart', g.sim.restart && g.sim.restart.kind);
  if (process.env.FOUL && i === 2500) { const S = g.sim; const v = S.on.find((p) => p.team === 1 && !p.isGK); S.sendOff(v); console.log('after red: on', S.on.length, 'model hidden', !g.models[v.id].group.visible || 'pending'); }
  if (process.env.FOUL && i === 2510) { const v = g.sim.players.find((p) => p.off); console.log('model hidden', v && !g.models[v.id].group.visible); }
  frames++;
  if (process.env.HT && g.phase === 'halftime' && g.statsEl && !g.__ht) { const b = root.querySelector('[data-subs]'); if (b) { b.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); g.__ht = i; console.log('HT subs open', !!g.tacticsEl, 'rows', root.querySelectorAll('.sub-row').length, 'pct', root.querySelectorAll('.sub-st').length); } }
  if (process.env.HT && g.__ht && i === g.__ht + 1800) { console.log('HT after 30s phase', g.phase); const h2 = root.querySelector('[data-h2]'); if (h2) h2.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }
  if (process.env.HT && g.__ht && i === g.__ht + 1830) console.log('HT after go phase', g.phase, 'tactics', !!g.tacticsEl);
  if (process.env.CEL && g.celebWindow) { g.chooseCeleb(+process.env.CEL); phases.celForced = (phases.celForced || 0) + 1; }
  phases[g.phase] = (phases[g.phase] || 0) + 1; phases['s_'+g.sim.state] = (phases['s_'+g.sim.state]||0)+1; if (i % 1500 === 0) console.log(i, g.phase, g.sim.state, g.sim.clock.toFixed(1), g.sim.restart && g.sim.restart.kind, g.sim.ball.owner && (g.sim.ball.owner.team+':'+g.sim.ball.owner.slot), g.sim.controlled.slot);
  if (g.phase === 'replay' && g.replaySeg != null) { phases['seg' + g.replaySeg] = (phases['seg' + g.replaySeg] || 0) + 1; }
  if (i === 2000) { const pb = root.querySelector('#btn-pause'); pb.click(); g.loop(now += 16); const t = root.querySelector('[data-p=tactics]'); if (t) t.click(); else root.querySelector('[data-p=resume]').click(); const sr = root.querySelector('[data-slot="4"]'); if (sr) sr.click(); const bb = root.querySelector('[data-bench]:not([disabled])'); if (bb) bb.click(); const x = root.querySelector('[data-x]'); if (x) x.click(); }
  if (g.celebWindow && Math.random() < 0.05) { const b = root.querySelector('[data-cel]'); if (b) b.click(); }
  const rc = root.querySelector('#res-cont'); if (rc) rc.click();
}
console.log(mode, 'celebs', g.celebs && g.celebs.length, 'style', g.stadiumStyle, 'neon', !!(g.cond && g.cond.neon), 'two', !!g.two, 'ctrl1', g.sim.ctrl && !!g.sim.ctrl[1], 'tag2', !!root.querySelector('.ctrl-tag.p2'), 'cond', JSON.stringify(g.cond), 'pitch', !!g.sim.pitch, 'frames', frames, 'phases', JSON.stringify(phases), 'result', JSON.stringify(result), 'score', g.sim.score, 'subs', g.sim.subsUsed);
console.log('renders', g.renderer && g.renderer.renders, 'hud score', root.querySelector('#sb-score') ? root.querySelector('#sb-score').textContent : '(removed)');
// backdrop
const host = w.document.createElement('div'); w.document.body.appendChild(host);
const bd = createBackdrop({}); bd.attach(host); bd.detach();
console.log('ERRORS', errors.length); errors.slice(0, 8).forEach((e) => console.log(String(e).slice(0, 700)));
process.exit(0);
