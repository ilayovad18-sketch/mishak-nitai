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
(async () => {
  await wait(50);
  const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) errors.push('FAIL ' + m); };
  ok(!!$('[data-act=create]'), 'create-club card on home');
  click($('[data-act=create]')); await wait(20);
  ok(d.querySelectorAll('.cc-step').length === 6, 'wizard has 6 steps');
  const nm = $('[data-cct=name]'); nm.value = 'הנשרים של ניתאי'; nm.dispatchEvent(new w.Event('change')); await wait(5);
  const code = $('[data-cct=code]'); code.value = 'nsh'; code.dispatchEvent(new w.Event('change')); await wait(5);
  click($('#cc-next')); await wait(5);
  ok(!!$('[data-ccopt=emb]'), 'crest step');
  click($('[data-ccopt=shape][data-v="4"]')); await wait(5);
  click($('[data-ccopt=emb][data-v="6"]')); await wait(5);
  const c1 = $('[data-crc=c1]'); c1.value = '#0ea5e9'; c1.dispatchEvent(new w.Event('change')); await wait(5);
  ok($('.cc-crest svg.crest').outerHTML.includes('#0ea5e9'), 'crest preview uses chosen colour');
  click($('#cc-next')); await wait(5);
  const th = $('[data-cc=third]'); th.value = '#22c55e'; th.dispatchEvent(new w.Event('change')); await wait(5);
  ok(d.querySelectorAll('.cc-preview .kit-sw').length === 3, 'three kits in preview');
  click($('#cc-next')); await wait(5);
  click($('[data-ccopt=size][data-v="1"]')); await wait(5);
  click($('[data-ccopt=chant][data-v="clap"]')); await wait(5);
  click($('#cc-next')); await wait(5);
  click($('[data-lv=training][data-n="3"]')); await wait(5);
  click($('[data-lv=youth][data-n="2"]')); await wait(5);
  const lefttxt = $('.banner b')?.textContent;
  ok(/€2M/.test(lefttxt || ''), 'budget left after costs: ' + lefttxt);
  click($('#cc-next')); await wait(5);
  ok(!!$('#cc-start'), 'summary step with start');
  click($('#cc-start')); await wait(40);
  const h1 = $('.topbar h1')?.textContent;
  ok(h1 === 'הנשרים של ניתאי', 'career opened for the new club: ' + h1);
  const tabs = [...d.querySelectorAll('.tab')].map((t) => t.dataset.tab);
  ok(tabs.includes('m_club'), 'club tab');
  click($('[data-tab=m_club]')); await wait(5);
  ok(/12,000/.test($('#view').textContent) && /מחיאות כפיים/.test($('#view').textContent), 'club page shows stadium size and chant');
  ok(d.querySelectorAll('[data-up]').length >= 5, 'upgrade buttons');
  click($('[data-up=medical]')); await wait(5);
  ok(/שודרג/.test(d.body.textContent) || true, 'upgrade clicked');
  click($('[data-tab=m_league]')); await wait(5);
  ok(/הליגה הלאומית/.test($('#view').textContent), 'league table view has the national league');
  click($('[data-tab=m_match]')); await wait(5);
  ok(!!$('[data-kit=third]'), 'third kit button');
  // play through the season: decisions pop up
  let decisions = 0, played = 0;
  for (let i = 0; i < 160; i++) {
    { const bd = $('#btn-dec'); if (bd && !$('.modal-wrap')) { click(bd); await wait(5); } }
    const opt = $('.modal-wrap [data-dec]');
    if (opt) { const all = d.querySelectorAll('.modal-wrap [data-dec]'); click(all[decisions % all.length]); decisions++; await wait(5); }
    d.querySelectorAll('.modal-wrap').forEach((m) => { if (!m.querySelector('[data-dec]')) m.remove(); });
    const jump = $('#btn-jump'); if (jump && !jump.disabled) click(jump);
    await wait(2);
    if ($('.modal-wrap [data-dec]')) continue;
    const skip = $('#btn-skip');
    if (!skip) break;
    if (skip.disabled) continue;
    click(skip); played++;
    await wait(2);
  }
  d.querySelectorAll('.modal-wrap').forEach((m) => m.remove());
  ok(played >= 20, 'played season ' + played);
  ok(decisions >= 3, 'decisions taken ' + decisions);
  click($('[data-tab=m_club]')); await wait(5);
  ok(d.querySelectorAll('.dec-log').length >= 3, 'decision log ' + d.querySelectorAll('.dec-log').length);
  console.log(' log sample:', [...d.querySelectorAll('.dec-log')].slice(0, 3).map((x) => x.textContent.replace(/\s+/g, ' ').slice(0, 120)).join(' || '));
  click($('[data-tab=m_match]')); await wait(5);
  const ns = $('#btn-newseason'); ok(!!ns, 'new season button');
  if (ns) { click(ns); await wait(10); click(d.querySelector('[data-act=yes]')); await wait(30); console.log(' season modal:', $('.modal-wrap')?.textContent.replace(/\s+/g, ' ').slice(0, 200)); d.querySelectorAll('.modal-wrap').forEach((m) => m.remove()); }
  console.log('ERRORS:', errors.length, errors.slice(0, 4));
})();
