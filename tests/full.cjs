const { JSDOM, VirtualConsole } = require('/home/user/tools/node_modules/jsdom');
const fs = require('fs');
const errors = [];
const vc = new VirtualConsole();
vc.on('error', (e) => errors.push('console.error: ' + (e && e.stack || e)));
vc.on('jsdomError', (e) => errors.push('jsdomError: ' + (e.stack || e)));
const html = fs.readFileSync('/mnt/project-files/fc-game/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '').replace(/<script type="importmap">.*?<\/script>/, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/', virtualConsole: vc });
const w = dom.window; const noop = () => {};
const ctxProxy = () => new Proxy({}, { get(t, k) { if (k === 'getImageData') return (x, y, ww, hh) => ({ data: new Uint8ClampedArray(ww * hh * 4) }); if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop: noop }); if (k in t) return t[k]; return noop; }, set(t, k, v) { t[k] = v; return true; } });
w.HTMLCanvasElement.prototype.getContext = function () { return ctxProxy(); };
w.speechSynthesis = { getVoices: () => [], speak() {}, cancel() {} };
w.eval(fs.readFileSync('/tmp/full-bundle.js', 'utf8'));
// auto-guest: the game now opens on the sign-in screen
w.__authSeen = !!w.document.querySelector('.auth-card'); { const g = w.document.querySelector('[data-act=guest]'); if (g) g.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }
const d = w.document, $ = (s) => d.querySelector(s);
const click = (el) => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await wait(50);
  const mode = process.argv[2] || 'manager';
  if (mode === 'create') {
    click($('[data-act=create]')); await wait(10);
    for (let i = 0; i < 5; i++) { click($('#cc-next')); await wait(5); }
    click($('#cc-start')); await wait(30);
    click($('[data-kit=third]')); await wait(5);
  } else { click($("[data-act=career]")); await wait(5); click($(`[data-c=${mode}]`)); await wait(10); click($('#st-start')); await wait(20); }
  for (let k = 0; k < 4; k++) { d.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); click($('#btn-jump')); await wait(5); if (!$('#btn-play').disabled) break; }
  d.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  const before = JSON.parse(w.localStorage.getItem('champ_soccer_v5'))[0].matchHistory.length;
  click($('#btn-play')); await wait(30); { const go = $('[data-pm=go]'); if (go) click(go); } await wait(200);
  const g = w.__fcGame; if (!g) throw new Error('no game');
  if (mode === 'create') console.log(' my club', g.myClub.name, 'chant', g.myClub.chant, 'crest', !!g.myClub.crest, 'kit', JSON.stringify(g.kits ? g.kits.mine : null));
  w.requestAnimationFrame = () => 0;
  let now = performance.now();
  for (let i = 0; i < 60 * 200 && !g.ended; i++) {
    now += 1000 / 60;
    if (g.phase === 'live' && i % 900 === 450) { const S = g.sim; const c = S.controlled; c.x = 52; c.z = 0; S.ball.owner = c; S.players.find(p=>p.team===1&&p.isGK).z = 5; S.shoot(c, 0.5, { x: 64, z: -3 }, true); }
    if (g.phase === 'ceremony' && g.phaseT > 3) g.endCeremony();
    if (g.celebWindow) { const b = d.querySelector('[data-cel="0"]'); if (b) click(b); }
    if (g.phase === 'replay' && g.phaseT > 1) g.skipReplay();
    g.loop(now);
    const rc = d.querySelector('#res-cont'); if (rc) click(rc);
  }
  await wait(50);
  console.log(mode, 'match root gone', !d.querySelector('#match-root'), 'result modal', d.querySelector('.modal h2') && d.querySelector('.modal h2').textContent, 'body', d.querySelector('.modal') && d.querySelector('.modal').textContent.replace(/\s+/g,' ').slice(0,160));
  const after = JSON.parse(w.localStorage.getItem('champ_soccer_v5'))[0];
  console.log(' history', before, '->', after.matchHistory.length, after.matchHistory[0], 'form', after.playerForm, 'budget', after.budgetM);
  console.log('ERRORS', errors.length); errors.slice(0, 6).forEach((e) => console.log(String(e).slice(0, 600)));
  process.exit(0);
})().catch((e) => { console.log('FAIL', e.stack, errors.slice(0,3)); process.exit(1); });
