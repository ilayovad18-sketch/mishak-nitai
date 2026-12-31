const { JSDOM, VirtualConsole } = require('/home/user/tools/node_modules/jsdom');
const fs = require('fs');
const errors = [];
const vc = new VirtualConsole();
vc.on('error', (e) => errors.push('console.error: ' + (e && e.stack || e)));
vc.on('jsdomError', (e) => { if (!/Not implemented|getContext/.test(String(e))) errors.push('jsdomError: ' + (e.stack || e)); });
vc.on('warn', (e) => {});
const html = fs.readFileSync('/mnt/project-files/fc-game/index.html', 'utf8').replace(/<script type="module"[^>]*><\/script>/, '').replace(/<script type="importmap">.*?<\/script>/, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://example.test/', virtualConsole: vc });
const w = dom.window;
w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {} });
w.HTMLCanvasElement.prototype.getContext = function () { return null; };
w.speechSynthesis = { getVoices: () => [], speak() {}, cancel() {} };
w.eval(fs.readFileSync('/tmp/bundle-iife.js', 'utf8'));
// auto-guest: the game now opens on the sign-in screen
w.__authSeen = !!w.document.querySelector('.auth-card'); { const g = w.document.querySelector('[data-act=guest]'); if (g) g.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); }
const d = w.document;
const $ = (s) => d.querySelector(s);
const click = (el) => { if (!el) throw new Error('missing element'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) errors.push('FAIL ' + m); };
(async () => {
  await wait(50);
  click($('[data-act=career]')); await wait(5); click($('[data-c=manager]')); await wait(15);
  click($('#st-start')); await wait(30);
  click($('[data-tab=m_calendar]')); await wait(5);
  ok(d.querySelectorAll('.rd-m').length === 7, 'round 1 has 7 matches');
  ok(/26 מחזורים/.test($('#view').textContent) && /פלייאוף/.test($('#view').textContent), 'explains split');
  ok(!!$('.rd-m.mine'), 'my match highlighted');
  click($('#rd-next')); await wait(5); ok(/מחזור 2/.test($('#view').textContent), 'next round');
  ok(d.querySelectorAll('.mini-tbl tbody tr').length === 14, 'live table 14 rows');
  click($('[data-tab=m_match]')); await wait(5);
  let played = 0;
  for (let i = 0; i < 400 && played < 40; i++) {
    d.querySelectorAll('.modal-wrap').forEach((m) => { const o = m.querySelector('[data-dec]'); if (o) click(o); m.remove(); });
    const jump = $('#btn-jump'); if (jump && !jump.disabled) click(jump);
    await wait(1);
    const skip = $('#btn-skip'); if (!skip) break; if (skip.disabled) continue;
    click(skip); played++; await wait(1);
  }
  d.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  click($('[data-tab=m_calendar]')); await wait(5);
  console.log(' played', played, 'header:', $('.mini-tbl')?.closest('.card').querySelector('h3').textContent);
  ok(played >= 33, 'played up to the playoff end: ' + played);
  ok(!!$('.mini-tbl tr.sep'), 'table split into top and bottom playoff');
  ok(/🏆/.test($('.mini-tbl').closest('.card').querySelector('h3').textContent), 'champion shown at the end');
  console.log('ERRORS:', errors.length, errors.slice(0, 4));
})();
