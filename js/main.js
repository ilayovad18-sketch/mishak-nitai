// נקודת הכניסה: מסך בית, סטודיו יצירה, טעינת קריירות, הגדרות והפעלת משחק.
import * as Store from './store.js';
import { escapeHtml, money, $, $$ } from './util.js';
import { LEAGUES, LEAGUE_KEYS, QUICK_LEAGUE_KEYS, CAREER_TEMPLATES, CLUB_TEMPLATES, POS_HE, buildClub, pickBestXI, FORMATIONS, FORMATION_KEYS, STYLES } from './data.js';
import * as C from './career.js';
import { crestImg, kitSwatch, portraitSvg, SKIN, CREST_EMBLEMS } from './art.js';
import * as ClubM from './club.js';
import * as Pick from './pick-ui.js';
import { loadSettings, saveSettings, loadCareers, countCareers, deleteCareer, isPersistent, saveCareer, backupOf, restoreBackup } from './storage.js';
import { openModal, toast, confirmBox } from './ui-kit.js';
import { mountCareer, renderShell, save, getCareer, showResultModal, afterMatch } from './ui.js';
import { goalSong } from './audio.js';
import { unlock, chant, setSound, setSpeech, sfx, startMenuMusic, stopMenuMusic, menuMusicOn, CHANNELS, setVolumes, getVolumes, hebrewVoices, setVoicePref, setSpeechRate, testVoice, voiceName } from './audio.js';
import { renderHome, logoSvg } from './home.js';
import { recordMatch, loadProfile, ACHIEVEMENTS } from './profile.js';
import * as Cloud from './cloud.js';
import * as Account from './account.js';
import { showAuth, showDashboard, showLeaderboards, showFriends, divisionBadge, toastServerResult } from './account-ui.js';

let settings = loadSettings();
let backdrop = null;

function isTouch() { return 'ontouchstart' in window || navigator.maxTouchPoints > 0; }
export function controlMode() {
  if (settings.controlMode === 'desktop' || settings.controlMode === 'mobile') return settings.controlMode;
  return isTouch() && Math.min(screen.width, screen.height) < 900 ? 'mobile' : 'desktop';
}

function applySettings() {
  const b = document.body;
  b.classList.toggle('mode-mobile', controlMode() === 'mobile');
  b.classList.toggle('mode-desktop', controlMode() === 'desktop');
  b.classList.toggle('joy-right', settings.joystickSide === 'right');
  b.classList.toggle('touch-large', settings.touchSize === 'large');
  b.classList.toggle('sound-off', !settings.sound);
  b.classList.toggle('big-text', !!settings.bigText);
  b.classList.toggle('hi-contrast', !!settings.contrast);
  b.classList.toggle('reduce-motion', !!settings.reduceMotion);
  setSound(settings.sound);
  setSpeech(settings.commentary);
  setVolumes(settings.volumes || {});
  setVoicePref(settings.voice || '');
  setSpeechRate(settings.speechRate || 1);
  saveSettings(settings);
}

// ===================== מסך בית =====================
let musicWanted = true;
function showEntry() {
  $('#app').classList.add('hidden');
  $('#app').innerHTML = '';
  const entry = $('#entry');
  entry.classList.remove('hidden');
  const saves = countCareers();
  const latest = saves ? loadCareers().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0] : null;
  renderHome(entry, {
    saves, latestSave: latest, allSaves: saves ? loadCareers().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)) : [], dev: controlMode(), persistent: isPersistent(),
    account: Account.current(), divBadge: Account.current() ? divisionBadge(Account.current().division) : '',
    diffOptions: Object.entries(C.DIFFICULTY).map(([k, d]) => `<option value="${k}" ${settings.difficulty === k ? 'selected' : ''}>${d.label}</option>`).join(''),
    musicOn: musicWanted && settings.sound,
    openModal, refresh: showEntry,
    setHero: (look) => { heroLook = look; if (backdrop) backdrop.setHero(look); },
    onDevice: (d) => { settings.controlMode = d; applySettings(); sfx('click'); showEntry(); },
    onDifficulty: (v) => { settings.difficulty = v; applySettings(); },
    onMusic: () => { unlock(); musicWanted = !(musicWanted && menuMusicOn()); if (musicWanted) { if (!settings.sound) { settings.sound = true; applySettings(); } startMenuMusic(); } else stopMenuMusic(); showEntry(); },
    actions: {
      kickoff: () => { go(); showQuickMatch(); },
      career: () => { go(); chooseCareer(); },
      ultimate: () => { go(); showStudio('ultimate'); },
      create: () => { go(); showCreateClub(); },
      tournament: () => { go(); showTournament(); },
      training: () => { go(); showTraining(); },
      clubs: () => { go(); showQuickMatch({ two: true }); },
      store: () => openStore(),
      online: () => { go(); comingSoon('אונליין', 'משחק מול שחקנים אחרים ברשת צריך שרתי משחק, ואותם עוד לא בנינו. בינתיים אפשר לשחק נגד המחשב בכל המצבים.'); },
      settings: () => openSettings(),
      load: () => showLoad(),
      openSave: (id) => { const c = loadCareers().find((x) => x.id === id); if (c) { go(); openCareer(c); } },
      deleteSave: async (id) => { const c = loadCareers().find((x) => x.id === id); if (!c) return; if (await askDeleteCareer(c)) showEntry(); },
      dashboard: (t) => { go(); openDashboard(t); },
      leaders: () => { go(); openLeaders(showEntry); },
      friends: () => { go(); openFriends(showEntry); },
      signin: () => { go(); openAuth(); },
      continue: () => { if (latest) openCareer(latest); },
      quickWith: (h, a, side, instant) => { go(); if (instant && h && a) startQuick({ h, a, side: side || 'home', ceremony: settings.ceremony !== false }); else showQuickMatch({ h, a, side }); },
    },
  });
  if (musicWanted && settings.sound) { const kick = () => { unlock(); startMenuMusic(); }; window.addEventListener('pointerdown', kick, { once: true }); window.addEventListener('keydown', kick, { once: true }); startMenuMusic(); }
  startBackdrop();
}
// ===================== חשבון =====================
function openAuth() {
  stopBackdrop();
  const entry = $('#entry');
  $('#app').classList.add('hidden'); $('#app').innerHTML = '';
  entry.classList.remove('hidden');
  showAuth(entry, { logoSvg, onDone: (prof) => { showEntry(); if (prof) afterSignIn(); } });
}
async function afterSignIn() {
  const guestN = Account.guestCareerCount();
  if (guestN && countCareers() === 0) {
    const ok = await confirmBox('קריירות מהמכשיר', `יש במכשיר ${guestN} קריירות ששיחקת כאורח. לצרף אותן למשתמש שלך?`, { ok: 'צרף', cancel: 'לא עכשיו' });
    if (ok) { const k = Account.adoptGuest(); (async () => { for (const c of loadCareers()) { try { await Cloud.pushCareer(c); } catch (e) { /* ignore */ } } })(); toast(`צירפתי ${k} קריירות למשתמש`, 'ok'); showEntry(); }
  }
  syncFromCloud();
}
// מוריד מהשרת קריירות שנשמרו במכשיר אחר ועוד לא נמצאות כאן
async function syncFromCloud() {
  if (!Account.signedIn()) return;
  try {
    const rows = await Cloud.listCloud();
    if (!rows || !rows.length) return;
    const local = new Map(loadCareers().map((c) => [c.id, c.savedAt || 0]));
    const need = rows.filter((r) => !local.has(r.id) || new Date(r.saved_at).getTime() > local.get(r.id) + 60000).slice(0, 3);
    let got = 0;
    for (const r of need) {
      const c = await Cloud.pullCareer(r.id);
      if (c) { saveCareer(c); got++; }
    }
    if (got) { toast(`עודכנו ${got} קריירות מהמשתמש שלך`, 'ok'); if (!$('#entry').classList.contains('hidden') && $('#entry .home')) showEntry(); }
  } catch (e) { /* ignore */ }
}
function screenEntry() {
  stopBackdrop();
  const entry = $('#entry');
  $('#app').classList.add('hidden'); $('#app').innerHTML = '';
  entry.classList.remove('hidden');
  return entry;
}
function openDashboard(startTab) {
  if (!Account.signedIn()) return openAuth();
  showDashboard(screenEntry(), { logoSvg, startTab, back: showEntry, onOpenLeaders: () => openLeaders(() => openDashboard()), onOpenFriends: () => openFriends(() => openDashboard()), onLogout: () => openAuth() });
}
function openLeaders(back) { showLeaderboards(screenEntry(), { back }); }
function openFriends(back) { if (!Account.signedIn()) return openAuth(); showFriends(screenEntry(), { back }); }
// רישום משחק בשרת אחרי שהסתיים. ההודעה מגיעה כשהשרת עונה.
function reportOnline(res, info) {
  if (!Account.signedIn() || !res || res.aborted) return false;
  Account.reportMatch(res, info).then((r) => { toastServerResult(r); }).catch((e) => {
    const m = e && e.message;
    if (m === 'offline') toast('המשחק נשמר במכשיר. אין כרגע חיבור לשרת, אז הוא לא נספר לדירוג');
    else toast(Account.errText(e), m === 'too_short' || m === 'too_fast' ? '' : 'err');
  });
  return true;
}

let heroLook = null;
function go() { sfx('click'); unlock(); }
// מסכי משנה (סטודיו, משחק מהיר) נבנים בתוך מעטפת קבועה עם רקע
function shellOf(entry) {
  let sh = entry.querySelector('.entry-shell');
  if (!sh || entry.querySelector('.home')) { entry.innerHTML = '<div id="entry-bg"></div><div class="home-vignette sub"></div><div class="entry-shell"></div>'; sh = entry.querySelector('.entry-shell'); }
  return sh;
}

function chooseCareer() {
  const md = openModal(`<h2>🏆 קריירה</h2><p class="muted" style="text-align:center">איזה מסע מתחילים?</p>
    <div class="career-pick"><button class="mode-card m-blue" data-c="manager"><svg class="mode-art" viewBox="0 0 300 160" aria-hidden="true"><rect x="96" y="40" width="108" height="80" rx="10" fill="#0b1220" opacity=".55"/><path d="M110 104 l18-24 16 12 22-30 26 18" stroke="#4ade80" stroke-width="6" fill="none" stroke-linecap="round"/></svg><span class="mode-tag">MANAGER</span><span class="mode-txt"><b>קריירת מאמן</b><span>סגל, תקציב, העברות, אקדמיה וסקאוטים</span></span></button>
    <button class="mode-card m-green" data-c="player"><svg class="mode-art" viewBox="0 0 300 160" aria-hidden="true"><circle cx="150" cy="56" r="20" fill="#f8fafc"/><path d="M118 132 q0-48 32-48 q32 0 32 48 Z" fill="#f8fafc"/><circle cx="214" cy="120" r="14" fill="#fff"/></svg><span class="mode-tag">PLAYER</span><span class="mode-txt"><b>קריירת שחקן</b><span>כוכב משלך, כושר, הרכב והצעות מקבוצות</span></span></button></div>`);
  md.m.querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => { md.close(); showStudio(b.dataset.c); }));
}

function comingSoon(title, text) {
  openModal(`<h2>${escapeHtml(title)}</h2><p style="text-align:center">${escapeHtml(text)}</p><div class="row" style="justify-content:center;gap:10px"><button class="btn btn-primary" data-qm>⚽ משחק מהיר</button><button class="btn btn-ghost" data-close>סגור</button></div>`).m.querySelector('[data-qm]').onclick = function () { this.closest('.modal-wrap').remove(); showQuickMatch(); };
}

// ===================== מגרש אימונים =====================
function showTraining() {
  const mobile = controlMode() === 'mobile';
  const keys = mobile
    ? [['ג׳ויסטיק', 'תנועה'], ['כפתור בעיטה', 'החזקה = עוצמה, שחרור = בעיטה'], ['מסירה', 'מסירה קצרה לחבר'], ['עומק', 'מסירת עומק לרץ'], ['כדרור', 'מהלך הטעיה'], ['ספרינט', 'ריצה מהירה']]
    : [['W A S D / חצים', 'תנועה'], ['Shift', 'ספרינט'], ['רווח', 'החזקה = עוצמה, שחרור = בעיטה'], ['S / X', 'מסירה קצרה'], ['W / C', 'הגבהה או הקפצה מעל השוער'], ['E', 'מהלך כדרור'], ['Q', 'החלפת שחקן'], ['Esc', 'עצירה, חילופים וטקטיקה']];
  const md = openModal(`<h2>🎯 מגרש אימונים</h2><p class="muted" style="text-align:center">המקשים במשחק. אחרי זה משחק אימון קצר נגד קבוצה חלשה, בלי טקס ובלי לחץ.</p>
    <div class="keys-grid">${keys.map(([k, v]) => `<div><kbd>${escapeHtml(k)}</kbd><span>${escapeHtml(v)}</span></div>`).join('')}</div>
    <div class="row" style="justify-content:center;gap:10px;margin-top:12px"><label class="f" style="width:auto">מתאמן עם<select id="tr-club">${CLUB_TEMPLATES.slice().sort((a, b) => b.strength - a.strength).map((c) => `<option value="${escapeHtml(c.name)}" ${(loadProfile().lastTeam || 'מכבי תל אביב') === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</select></label>
    <button class="btn btn-primary btn-lg" id="tr-go">▶ למשחק אימון</button></div>
    <div class="tr-drills"><b>או תרגול לבד מול שוער:</b><div class="row" style="gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn btn-gold" data-drill="shoot">🎯 בעיטות לשער</button><button class="btn btn-gold" data-drill="freekick">🚩 בעיטות חופשיות</button><button class="btn btn-gold" data-drill="penalty">⚽ פנדלים</button></div><p class="muted" style="margin:4px 0 0;font-size:12.5px;text-align:center">10 ניסיונות בכל סבב. בבעיטות חופשיות קו צהוב מראה את הכיוון והגובה.</p></div>`);
  md.m.querySelectorAll('[data-drill]').forEach((b) => (b.onclick = () => {
    const h = md.m.querySelector('#tr-club').value;
    const weak = CLUB_TEMPLATES.slice().sort((a, c) => a.strength - c.strength).find((c) => c.name !== h);
    md.close();
    startQuick({ h, a: weak.name, side: 'home', ceremony: false, training: true, drill: b.dataset.drill });
  }));
  md.m.querySelector('#tr-go').onclick = () => {
    const h = md.m.querySelector('#tr-club').value;
    const weak = CLUB_TEMPLATES.slice().sort((a, b) => a.strength - b.strength).find((c) => c.name !== h);
    md.close();
    startQuick({ h, a: weak.name, side: 'home', ceremony: false, training: true });
  };
}

// ===================== גביע עובד: נוקאאוט של 8 קבוצות =====================
const ROUND_HE = ['רבע הגמר', 'חצי הגמר', 'הגמר'];
function showTournament() {
  const st = { lk: 'israel', club: null };
  const entry = $('#entry');
  stopBackdrop();
  const render = () => {
    const list = CLUB_TEMPLATES.filter((c) => c.league === st.lk).sort((x, y) => y.strength - x.strength);
    if (!st.club || !list.some((c) => c.name === st.club)) st.club = list[0].name;
    entry.innerHTML = `<div id="entry-bg"></div><div class="entry-shell" style="max-width:860px">
      <div class="row" style="margin-bottom:14px"><button class="btn btn-ghost btn-sm" id="tr-back">→ חזרה</button><h2 style="font-size:24px;font-weight:900">🥇 גביע עובד</h2></div>
      <div class="card"><p class="muted" style="margin-top:0">8 קבוצות, רבע גמר, חצי גמר וגמר. המשחקים שלך חיים בתלת-ממד, והשאר מחושבים. בתיקו יש פנדלים.</p>
      <div class="row" style="gap:12px;flex-wrap:wrap"><label class="f" style="width:auto">ליגה<select id="tr-l">${LEAGUE_KEYS.map((k) => `<option value="${k}" ${st.lk === k ? 'selected' : ''}>${escapeHtml(LEAGUES[k].name)}</option>`).join('')}</select></label>
      <label class="f" style="width:auto">הקבוצה שלי<select id="tr-c">${list.map((c) => `<option value="${escapeHtml(c.name)}" ${st.club === c.name ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('')}</select></label>
      <span class="sp"></span><button class="btn btn-gold btn-lg" id="tr-start">🏆 התחל את הגביע</button></div></div></div>`;
    $('#tr-back', entry).onclick = () => showEntry();
    $('#tr-l', entry).onchange = (e) => { st.lk = e.target.value; st.club = null; render(); };
    $('#tr-c', entry).onchange = (e) => { st.club = e.target.value; };
    $('#tr-start', entry).onclick = () => startTournament(st.club);
  };
  render();
}
function startTournament(myName) {
  const pool = CAREER_TEMPLATES.filter((c) => c.name !== myName).sort((a, b) => b.strength - a.strength).slice(0, 30);
  const picks = [];
  while (picks.length < 7) { const c = pool[Math.floor(Math.random() * pool.length)]; if (!picks.includes(c)) picks.push(c); }
  const teams = [myName, ...picks.map((c) => c.name)].sort(() => Math.random() - 0.5);
  const T = { teams, round: 0, bracket: [teams], results: [], my: myName };
  showBracket(T);
}
function cupSim(a, b) {
  const seed = Math.floor(Math.random() * 1e9);
  const A = buildClub(CLUB_TEMPLATES.find((c) => c.name === a), seed), B = buildClub(CLUB_TEMPLATES.find((c) => c.name === b), seed + 3);
  const car = { clubs: { [a]: A, [b]: B }, club: '', mode: 'tour' };
  const r = C.simScore(car, a, b, Math.random, true);
  const winner = r.hs > r.as ? a : r.as > r.hs ? b : (r.pens[0] > r.pens[1] ? a : b);
  return { h: a, a: b, hs: r.hs, as: r.as, pens: r.pens, winner };
}
function showBracket(T) {
  const entry = $('#entry');
  const cur = T.bracket[T.round];
  const pairs = []; for (let i = 0; i < cur.length; i += 2) pairs.push([cur[i], cur[i + 1]]);
  const tpl = (n) => CLUB_TEMPLATES.find((c) => c.name === n);
  const crest = (n) => { const t = tpl(n); return t ? crestImg({ name: t.name, en: t.en, code: t.code, homeColor: t.homeColor, homeShorts: t.homeShorts, awayColor: t.awayColor }, 30) : ''; };
  const resFor = (r, i) => (T.results[r] || [])[i];
  const col = (r) => {
    const teams = T.bracket[r]; if (!teams) return `<div class="br-col"><h4>${ROUND_HE[r]}</h4><div class="br-empty">?</div></div>`;
    const ps = []; for (let i = 0; i < teams.length; i += 2) ps.push([teams[i], teams[i + 1]]);
    return `<div class="br-col"><h4>${ROUND_HE[r]}</h4>${ps.map(([a, b], i) => { const x = resFor(r, i); const line = (n, g) => `<div class="br-team ${x && x.winner === n ? 'win' : x ? 'lose' : ''} ${n === T.my ? 'me' : ''}">${crest(n)}<span>${escapeHtml(n)}</span><b class="num">${x ? g : ''}</b></div>`; return `<div class="br-match">${line(a, x ? (x.h === a ? x.hs : x.as) : '')}${line(b, x ? (x.h === b ? x.hs : x.as) : '')}${x && x.pens ? `<div class="br-pen">פנדלים <bdi class="num">${x.pens[0]}-${x.pens[1]}</bdi></div>` : ''}</div>`; }).join('')}</div>`;
  };
  const myPair = pairs.find((p) => p.includes(T.my));
  const champion = T.champion;
  entry.innerHTML = `<div id="entry-bg"></div><div class="entry-shell" style="max-width:1000px">
    <div class="row" style="margin-bottom:12px"><button class="btn btn-ghost btn-sm" id="br-back">→ לבית</button><h2 style="font-size:24px;font-weight:900">🥇 גביע עובד</h2></div>
    <div class="bracket">${[0, 1, 2].map(col).join('')}</div>
    <div class="card" style="margin-top:14px;text-align:center">${champion ? `<h2>${champion === T.my ? '🏆 זכית בגביע עובד!' : `🏆 ${escapeHtml(champion)} זכתה בגביע`}</h2><button class="btn btn-primary" id="br-new">גביע חדש</button>`
      : myPair ? `<b>${ROUND_HE[T.round]}:</b> ${escapeHtml(myPair[0])} נגד ${escapeHtml(myPair[1])}<div class="row" style="justify-content:center;margin-top:10px"><button class="btn btn-gold btn-lg" id="br-play">▶ שחק את ${ROUND_HE[T.round]}</button></div>`
      : `<b>הודחת מהגביע.</b><div class="row" style="justify-content:center;margin-top:10px"><button class="btn btn-ghost" id="br-sim">המשך לראות את התוצאות</button></div>`}</div></div>`;
  $('#br-back', entry).onclick = () => showEntry();
  const nb = $('#br-new', entry); if (nb) nb.onclick = () => showTournament();
  const finishRound = (myRes) => {
    const res = pairs.map(([a, b]) => (myRes && (a === T.my || b === T.my) ? myRes : cupSim(a, b)));
    T.results[T.round] = res;
    const next = res.map((r) => r.winner);
    if (next.length === 1) T.champion = next[0]; else { T.bracket[T.round + 1] = next; T.round++; }
    showBracket(T);
  };
  const sb = $('#br-sim', entry); if (sb) sb.onclick = () => finishRound(null);
  const pb = $('#br-play', entry); if (pb) pb.onclick = () => {
    const opp = myPair[0] === T.my ? myPair[1] : myPair[0];
    const home = myPair[0] === T.my;
    startQuick({ h: home ? T.my : opp, a: home ? opp : T.my, side: home ? 'home' : 'away', ceremony: T.round === 2 && settings.ceremony !== false, cup: { round: T.round, label: `גביע עובד • ${ROUND_HE[T.round]}` } }, (res) => {
      const hs = home ? res.my : res.op, as = home ? res.op : res.my;
      let pens = null, winner;
      if (res.pens) { pens = res.pens; winner = (home ? res.pens[0] > res.pens[1] : res.pens[1] > res.pens[0]) ? (home ? T.my : opp) : (home ? opp : T.my); }
      else winner = res.my > res.op ? T.my : opp;
      if (res.aborted) { showBracket(T); return; }
      const won = winner === T.my;
      const award = recordMatch({ my: res.my, op: res.op, hs, as, homeName: myPair[0], awayName: myPair[1], mineName: T.my, kind: 'cup', cupRound: T.round, cupWon: won && T.round === 2, myStrength: 0, oppStrength: 0, league: (CLUB_TEMPLATES.find((c) => c.name === T.my) || {}).league });
      const tm = CLUB_TEMPLATES.find((c) => c.name === T.my), to = CLUB_TEMPLATES.find((c) => c.name === opp);
      if (!reportOnline(res, { mode: 'cup', difficulty: settings.difficulty, myTeam: T.my, oppTeam: opp, myStrength: tm && tm.strength, oppStrength: to && to.strength, home, cupRound: T.round, cupWon: won && T.round === 2 })) toastAward(award);
      finishRound({ h: myPair[0], a: myPair[1], hs, as, pens, winner });
    });
  };
}
function toastAward(a) {
  if (!a) return;
  toast(`+${a.xp} נקודות • +${a.coins} 🪙${a.levelUp ? ` • עלית לרמה ${a.levelUp}!` : ''}`, 'ok');
  if (a.daily) setTimeout(() => toast(`🎯 השלמת את האתגר היומי! +${a.daily.reward} 🪙`, 'ok'), 900);
  a.achievements.forEach((id, i) => setTimeout(() => toast(`🏅 הישג חדש: ${ACHIEVEMENTS[id].name}`, 'ok'), 1700 + i * 800));
}

let backdropTimer = 0;
function startBackdrop() {
  // הרקע התלת-ממדי נטען רק אחרי שהמסך כבר מוצג, וכך מסך הבית עולה מיד. בטלפון ובהפחתת תנועה נשאר רקע קל.
  clearTimeout(backdropTimer);
  if (settings.reduceMotion || settings.quality === 'low') return;
  const go = () => { backdropTimer = 0; loadBackdrop(); };
  backdropTimer = setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 1500 }) : go()), 700);
}
async function loadBackdrop() {
  const host = $('#entry-bg');
  if (!host) return;
  try {
    if (!backdrop) {
      const mod = await import('./match/backdrop.js');
      backdrop = mod.createBackdrop({ ...settings, controlMode: controlMode() });
      if (heroLook) backdrop.setHero(heroLook);
      window.__fcBackdrop = backdrop;
    }
    if (!$('#entry-bg')) return;
    backdrop.attach($('#entry-bg'));
  } catch (e) { console.warn('backdrop', e); }
}
function stopBackdrop() { clearTimeout(backdropTimer); if (backdrop) backdrop.detach(); }

// מחיקת קריירה מהמכשיר, מהגיבוי ומהענן
async function removeCareerEverywhere(id) {
  deleteCareer(id);
  Cloud.cancelBackup(id);
  try { await Cloud.deleteCloud(id); } catch (e) { /* הענן לא זמין: נמחק רק מהמכשיר */ }
}
async function askDeleteCareer(c) {
  const what = c.mode === 'manager' ? 'קריירת המאמן' : 'קריירת השחקן';
  const ok = await confirmBox('מחיקת קריירה', `${what} עם ${c.club || 'הקבוצה'} תימחק לצמיתות מהמכשיר ומהענן. אי אפשר לבטל את זה. להמשיך?`, { ok: 'מחק', danger: true });
  if (!ok) return false;
  await removeCareerEverywhere(c.id);
  toast('הקריירה נמחקה. אפשר לפתוח קריירה חדשה', 'ok');
  return true;
}

function showLoad() {
  const saves = loadCareers().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  const md = openModal(`<h2>📂 קריירות שמורות</h2><div class="save-list">${saves.map((s) => {
    const club = s.clubs && s.clubs[s.club];
    return `<div class="save-item">${club ? crestImg(club, 42) : ''}<div style="flex:1"><b>${escapeHtml(s.name)}</b> <span class="chip ${s.mode === 'manager' ? 'g' : 'b'}">${s.mode === 'manager' ? 'מאמן' : 'שחקן'}</span><div class="muted" style="font-size:12.5px">${escapeHtml(s.club)} • עונה <bdi class="num">${s.season || 1}</bdi> • ${escapeHtml(C.dayLabel(s.day))} • ${escapeHtml(C.DIFFICULTY[s.difficulty]?.label || '')}</div><div class="muted" style="font-size:12px">נשמר לאחרונה: ${s.savedAt ? escapeHtml(new Date(s.savedAt).toLocaleString('he-IL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) : 'לא ידוע'}</div></div><button class="btn btn-primary btn-sm" data-load="${escapeHtml(s.id)}">טען</button>${backupOf(s.id) ? `<button class="btn btn-ghost btn-sm" data-restore="${escapeHtml(s.id)}" title="חזרה לגרסה הקודמת שנשמרה">↩ גרסה קודמת</button>` : ''}<button class="btn btn-danger btn-sm" data-del="${escapeHtml(s.id)}" aria-label="מחק">🗑</button></div>`;
  }).join('') || '<p class="muted">אין קריירות שמורות במכשיר הזה.</p>'}</div>
  <div class="cloud-box"><div class="row"><b>☁️ שמירות בענן</b><span class="sp"></span><button class="btn btn-ghost btn-sm" id="cloud-refresh">רענן</button></div><div id="cloud-list" class="muted" style="font-size:13.5px">בודק...</div></div>
  <div class="foot"><button class="btn btn-ghost" data-close>סגור</button></div>`);
  const cl = $('#cloud-list', md.m);
  const loadCloud = async () => {
    cl.textContent = 'מתחבר לענן...';
    try {
      const rows = await Cloud.listCloud();
      if (rows === null) { cl.textContent = 'השמירה בענן לא זמינה כאן. הקריירות נשמרות בדפדפן של המכשיר הזה.'; return; }
      const local = new Set(loadCareers().map((x) => x.id));
      if (!rows.length) { cl.textContent = 'אין עדיין שמירות בענן לקוד הסנכרון הזה. אחרי המשחק הבא הקריירה תגובה אוטומטית.'; return; }
      cl.innerHTML = rows.map((r) => `<div class="save-item"><div style="flex:1"><b>${escapeHtml(r.player_name || '')}</b> <span class="chip">${r.mode === 'ultimate' ? 'הקבוצה שלי' : r.mode === 'manager' ? 'מאמן' : 'שחקן'}</span><div class="muted" style="font-size:12.5px">${escapeHtml(r.club || '')} • עונה <bdi class="num">${Number(r.season) || 1}</bdi>${local.has(r.id) ? ' • גם במכשיר הזה' : ''}</div></div><button class="btn btn-blue btn-sm" data-pull="${escapeHtml(r.id)}">${local.has(r.id) ? 'טען מהענן' : 'הורד ושחק'}</button><button class="btn btn-danger btn-sm" data-cdel="${escapeHtml(r.id)}" aria-label="מחק מהענן">🗑</button></div>`).join('');
      $$('[data-cdel]', cl).forEach((b) => b.addEventListener('click', async () => {
        const r = rows.find((x) => x.id === b.dataset.cdel) || {};
        if (!(await askDeleteCareer({ id: b.dataset.cdel, mode: r.mode, club: r.club || r.club_name }))) return;
        loadCloud();
      }));
      $$('[data-pull]', cl).forEach((b) => b.addEventListener('click', async () => {
        b.disabled = true; b.textContent = 'מוריד...';
        try {
          const c = await Cloud.pullCareer(b.dataset.pull);
          if (!c) { toast('לא מצאתי את השמירה', 'err'); b.disabled = false; return; }
          md.close(); openCareer(c); toast('הקריירה נטענה מהענן', 'ok');
        } catch (e) { toast('ההורדה מהענן נכשלה', 'err'); b.disabled = false; b.textContent = 'נסה שוב'; }
      }));
    } catch (e) { cl.textContent = 'לא הצלחתי להתחבר לענן כרגע. נסה שוב בעוד רגע.'; }
  };
  $('#cloud-refresh', md.m).onclick = loadCloud;
  loadCloud();
  $$('[data-load]', md.m).forEach((b) => b.addEventListener('click', () => {
    const c = loadCareers().find((x) => x.id === b.dataset.load);
    if (!c) return;
    md.close(); openCareer(c);
  }));
  $$('[data-restore]', md.m).forEach((b) => b.addEventListener('click', async () => {
    const bk = backupOf(b.dataset.restore);
    const when = bk && bk.savedAt ? new Date(bk.savedAt).toLocaleString('he-IL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
    const ok = await confirmBox('שחזור גרסה קודמת', `הקריירה תחזור לגרסה שנשמרה${when ? ` ב-${when}` : ''}. מה ששיחקת מאז יימחק.`, { ok: 'שחזר' });
    if (!ok) return;
    if (restoreBackup(b.dataset.restore)) { toast('הגרסה הקודמת שוחזרה', 'ok'); md.close(); showLoad(); } else toast('השחזור נכשל', 'err');
  }));
  $$('[data-del]', md.m).forEach((b) => b.addEventListener('click', async () => {
    const c = loadCareers().find((x) => x.id === b.dataset.del) || { id: b.dataset.del };
    if (!(await askDeleteCareer(c))) return;
    md.close(); showEntry(); if (loadCareers().length) showLoad();
  }));
}

// ===================== סטודיו =====================
const OUTFITS = [['בצבעי המועדון', ''], ['חליפה כהה', '#111827'], ['חולצה לבנה', '#f1f5f9'], ['אימונית אפורה', '#475569']];
function showStudio(mode) {
  const ult = mode === 'ultimate';
  if (ult) mode = 'manager';
  const st = { mode, ultimate: ult, name: 'איתי כהן', league: 'israel', club: null, pos: 'ST', num: 9, skin: 'tan', hair: 'short', boots: '#22c55e', commentary: settings.commentary, clubName: 'הכוכבים של איתי', clubCode: 'ITY', home: '#7c3aed', homeShorts: '#ffffff', away: '#f8fafc', awayShorts: '#7c3aed' };
  const entry = $('#entry');
  const render = () => {
    const clubs = CLUB_TEMPLATES.filter((c) => c.league === st.league);
    if (!st.club || !clubs.some((c) => c.name === st.club)) st.club = clubs[0].name;
    const preview = { skin: st.skin, hair: st.hair, hairColor: '#1c1917', name: '__preview__' };
    const club = st.ultimate ? { name: st.clubName, code: st.clubCode, homeColor: st.home, homeShorts: st.homeShorts, awayColor: st.away, awayShorts: st.awayShorts } : CLUB_TEMPLATES.find((c) => c.name === st.club);
    const weakest = clubs.slice().sort((a, b) => a.strength - b.strength)[0];
    shellOf(entry).innerHTML = `
      <div class="row" style="margin-bottom:14px"><button class="btn btn-ghost btn-sm" id="st-back">→ חזרה</button><h2 style="font-size:24px;font-weight:900">${st.ultimate ? '📦 בונים את הקבוצה שלך' : mode === 'manager' ? '👔 סטודיו קריירת מאמן' : '⚡ סטודיו קריירת שחקן'}</h2></div>
      <div class="studio">
        <div class="grid" style="gap:12px">
          <div class="row" style="align-items:end">
            <label class="f" style="flex:1.4">שם מלא<input type="text" id="st-name" maxlength="28" value="${escapeHtml(st.name)}"></label>
            <label class="f" style="flex:1">ליגה<select id="st-league">${LEAGUE_KEYS.map((k) => `<option value="${k}" ${st.league === k ? 'selected' : ''}>${LEAGUES[k].name}</option>`).join('')}</select></label>
          </div>
          ${st.ultimate ? `<div class="grid" style="gap:10px">
            <div class="row" style="align-items:end"><label class="f" style="flex:2">שם הקבוצה<input type="text" id="st-cname" maxlength="24" value="${escapeHtml(st.clubName)}"></label><label class="f" style="flex:1">קיצור (3 אותיות)<input type="text" id="st-ccode" maxlength="4" value="${escapeHtml(st.clubCode)}" dir="ltr"></label></div>
            <div class="row">${[['home', 'חולצת בית'], ['homeShorts', 'מכנסי בית'], ['away', 'חולצת חוץ'], ['awayShorts', 'מכנסי חוץ']].map(([k, l]) => `<label class="row" style="gap:6px;font-weight:700;font-size:13px">${l}<input type="color" data-col="${k}" value="${st[k]}" style="width:42px;height:32px;border:0;background:none;padding:0"></label>`).join('')}</div>
            <p class="muted" style="margin:0;font-size:13px">הקבוצה שלך תיכנס ל${escapeHtml(LEAGUES[st.league].name)} במקום ${escapeHtml(weakest.name)}, עם סגל של 22 שחקנים אמיתיים בדירוג 62 עד 73 ו-€25M לחבילות ולקניות.</p>
          </div>` : `<div class="pk-stage pk-single">${Pick.pickCardHtml('s', st.league, club, mode === 'manager' ? '👔 המועדון שתאמן' : '⚡ המועדון שלך', `<span class="muted"> • תקציב <bdi class="num">${money(club.budgetM)}</bdi> • 🏟️ ${escapeHtml(club.stadium)}</span>`)}</div>
          <div><b style="font-size:13px;color:#cbd5e1">כל הקבוצות ב${escapeHtml(LEAGUES[st.league].name)}</b><div class="club-strip" style="margin-top:6px">${clubs.map((c) => `<button class="club-opt mini ${c.name === st.club ? 'selected' : ''}" data-club="${escapeHtml(c.name)}" title="${escapeHtml(c.name)}">${crestImg(c, 34)}<b>${escapeHtml(c.name)}</b></button>`).join('')}</div></div>
          ${mode === 'manager' ? `<div><b style="font-size:13px;color:#cbd5e1">המאמנים בליגה: בחר את המאמן שתחליף</b>${Pick.coachGridHtml(st.league, st.club)}</div>` : ''}`}
          ${mode === 'player' ? `<div class="row" style="align-items:end"><div style="flex:2"><b style="font-size:13px;color:#cbd5e1">עמדה</b><div class="opt-row" style="margin-top:5px">${['ST', 'LW', 'RW', 'CAM', 'CM'].map((p) => `<button class="opt ${st.pos === p ? 'on' : ''}" data-pos="${p}" title="${POS_HE[p]}"><bdi class="num">${p}</bdi></button>`).join('')}</div></div><label class="f" style="flex:1">מספר חולצה (1–99)<input type="number" id="st-num" min="1" max="99" value="${st.num}"></label></div>` : ''}
          <div><b style="font-size:13px;color:#cbd5e1">${mode === 'player' ? 'מראה השחקן' : 'מראה המאמן (על הקווים)'}</b>
            <div class="opt-row" style="margin-top:5px">${[['light', 'בהיר'], ['tan', 'שזוף'], ['med', 'ים-תיכוני'], ['dark', 'כהה']].map(([k, l]) => `<button class="opt ${st.skin === k ? 'on' : ''}" data-skin="${k}"><span style="display:inline-block;width:14px;height:14px;border-radius:50%;background:${SKIN[k]};vertical-align:-2px"></span> ${l}</button>`).join('')}</div>
            <div class="opt-row" style="margin-top:6px">${[['short', 'קצר'], ['spikes', 'קוצים'], ['afro', 'אפרו'], ['long', 'ארוך'], ['bun', 'קוקו'], ['shaved', 'גלח']].map(([k, l]) => `<button class="opt ${st.hair === k ? 'on' : ''}" data-hair="${k}">${l}</button>`).join('')}</div>
            <div class="row" style="margin-top:8px"><label class="row" style="gap:8px;font-weight:700">צבע נעליים <input type="color" id="st-boots" value="${st.boots}" style="width:46px;height:34px;border:0;background:none;padding:0"></label><bdi class="num muted">${escapeHtml(st.boots)}</bdi><span class="sp"></span><label class="check"><input type="checkbox" id="st-comm" ${st.commentary ? 'checked' : ''}> שדרנות בעברית</label></div>
          </div>
        </div>
        <div class="grid" style="gap:12px;align-content:start">
          <div class="card preview-card pk-hero"><div class="pk-hero-face" style="border-color:${st.boots}">${portraitSvg(preview, OUTFITS[st.outfit || 0][1] || club.homeColor)}</div>${mode === 'manager' ? `<button class="btn btn-ghost btn-sm" id="st-outfit" style="margin-top:6px">👔 שנה תלבושת: ${OUTFITS[st.outfit || 0][0]}</button>` : ''}<b style="margin-top:8px;font-size:18px">${escapeHtml(st.name || 'ללא שם')}</b><span class="muted">${mode === 'player' ? `${POS_HE[st.pos]} • #<bdi class="num">${st.num}</bdi>` : 'המאמן הראשי'} • ${escapeHtml(st.ultimate ? st.clubName : st.club)}</span><div class="row" style="margin-top:8px">${crestImg(club, 50)}${kitSwatch(club.homeColor, club.homeShorts, 36)}${kitSwatch(club.awayColor, club.awayShorts, 36)}</div></div>
          <div class="card" style="font-size:14px"><b>רמת קושי:</b> ${escapeHtml(C.DIFFICULTY[settings.difficulty].label)} <span class="muted">(אפשר לשנות במסך הבית)</span><br><b>מכשיר:</b> ${controlMode() === 'mobile' ? 'טלפון (מגע)' : 'מחשב (מקלדת ועכבר)'}</div>
          <button class="btn btn-primary btn-lg" id="st-start">🚀 ${st.ultimate ? 'צור את הקבוצה' : 'התחל קריירה'}</button>
        </div>
      </div>`;
    const sh = entry.querySelector('.entry-shell');
    $('#st-back', sh).onclick = () => showEntry();
    $('#st-name', sh).addEventListener('change', (e) => { st.name = e.target.value.trim() || 'איתי כהן'; render(); });
    $('#st-league', sh).addEventListener('change', (e) => { st.league = e.target.value; st.club = null; render(); });
    $$('[data-club]', sh).forEach((b) => b.addEventListener('click', () => { st.club = b.dataset.club; sfx('click'); render(); }));
    Pick.bindPick(sh, {
      onLeague: (k, d) => { st.league = Pick.stepLeague(st.league, d); st.club = null; sfx('click'); render(); },
      onClub: (k, d) => { st.club = Pick.stepClub(st.league, st.club, d); sfx('click'); render(); },
      onCoach: (name) => { st.club = name; sfx('click'); render(); },
    });
    $$('[data-pos]', sh).forEach((b) => b.addEventListener('click', () => { st.pos = b.dataset.pos; render(); }));
    $$('[data-skin]', sh).forEach((b) => b.addEventListener('click', () => { st.skin = b.dataset.skin; render(); }));
    $$('[data-hair]', sh).forEach((b) => b.addEventListener('click', () => { st.hair = b.dataset.hair; render(); }));
    const num = $('#st-num', sh); if (num) num.addEventListener('change', () => { st.num = Math.max(1, Math.min(99, parseInt(num.value, 10) || 9)); render(); });
    $('#st-boots', sh).addEventListener('change', (e) => { st.boots = e.target.value; render(); });
    const so = $('#st-outfit', sh); if (so) so.onclick = () => { st.outfit = ((st.outfit || 0) + 1) % OUTFITS.length; sfx('click'); render(); };
    $('#st-comm', sh).addEventListener('change', (e) => { st.commentary = e.target.checked; });
    const cn = $('#st-cname', sh); if (cn) cn.addEventListener('change', () => { st.clubName = cn.value.trim() || 'הקבוצה שלי'; render(); });
    const cc = $('#st-ccode', sh); if (cc) cc.addEventListener('change', () => { st.clubCode = (cc.value.trim() || 'MYT').toUpperCase().slice(0, 4); render(); });
    $$('[data-col]', sh).forEach((inp) => inp.addEventListener('change', () => { st[inp.dataset.col] = inp.value; render(); }));
    $('#st-start', sh).addEventListener('click', () => {
      st.name = ($('#st-name', sh).value || '').trim() || 'איתי כהן';
      if (cn) st.clubName = cn.value.trim() || 'הקבוצה שלי';
      if (cc) st.clubCode = (cc.value.trim() || 'MYT').toUpperCase().slice(0, 4);
      settings.commentary = st.commentary; applySettings();
      const career = C.createCareer({ ...st, difficulty: settings.difficulty });
      sfx('reveal');
      openCareer(career);
      toast(`הקריירה של ${career.name} התחילה!`, 'ok');
    });
  };
  render();
}

// ===================== יצירת מועדון מאפס =====================
const CC_STEPS = [['id', '🪪', 'זהות'], ['crest', '🛡️', 'סמל'], ['kits', '👕', 'תלבושות'], ['stadium', '🏟️', 'אצטדיון וקהל'], ['money', '💰', 'תקציב וצוות'], ['go', '🚀', 'סיכום']];
const STADIUM_SIZES = [[5000, 0, 'מגרש קטן'], [12000, 2, 'אצטדיון עירוני'], [20000, 5, 'אצטדיון מודרני']];
function showCreateClub() {
  const st = {
    step: 'id', manager: 'איתי כהן', name: 'הכוכבים של ניתאי', code: 'NIT', nickname: 'הסגולים', city: 'עמק השלום', founded: 2027, motto: 'ביחד עד הסוף',
    crest: { shape: 0, pat: 2, emb: 1, c1: '#7c3aed', c2: '#facc15' },
    home: '#7c3aed', homeShorts: '#ffffff', away: '#f8fafc', awayShorts: '#7c3aed', third: '#111827', thirdShorts: '#facc15',
    stadium: 'ארנת הכוכבים', size: 0, chant: 'song', budget: 'normal', league: 'leumit',
    levels: { training: 1, youth: 1, medical: 1, assistant: 1, fitness: 1, scout: 1 },
  };
  const entry = $('#entry');
  const preview = () => ({ name: st.name, en: st.name, code: st.code, homeColor: st.home, homeShorts: st.homeShorts, awayColor: st.away, awayShorts: st.awayShorts, crest: st.crest });
  const spent = () => Math.round((ClubM.setupCost(st.levels) + STADIUM_SIZES[st.size][1]) * 10) / 10;
  const left = () => Math.round(((ClubM.BUDGET_PRESETS[st.budget].budgetM) - spent()) * 10) / 10;
  const colorRow = (pairs) => `<div class="row" style="flex-wrap:wrap;gap:10px">${pairs.map(([k, l]) => `<label class="row" style="gap:6px;font-weight:700;font-size:13px">${l}<input type="color" data-cc="${k}" value="${st[k]}" style="width:44px;height:34px;border:0;background:none;padding:0"></label>`).join('')}</div>`;
  const optRow = (key, list, cur) => `<div class="opt-row">${list.map(([v, l]) => `<button class="opt ${String(cur) === String(v) ? 'on' : ''}" data-ccopt="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const body = () => {
    if (st.step === 'id') return `<div class="grid" style="gap:10px">
      <div class="row" style="align-items:end"><label class="f" style="flex:2">שם המועדון<input type="text" data-cct="name" maxlength="24" value="${escapeHtml(st.name)}"></label><label class="f" style="flex:1">קיצור (3 אותיות)<input type="text" data-cct="code" maxlength="4" dir="ltr" value="${escapeHtml(st.code)}"></label></div>
      <div class="row" style="align-items:end"><label class="f" style="flex:1">כינוי<input type="text" data-cct="nickname" maxlength="28" value="${escapeHtml(st.nickname)}"></label><label class="f" style="flex:1">עיר<input type="text" data-cct="city" maxlength="24" value="${escapeHtml(st.city)}"></label><label class="f" style="flex:0.7">שנת הקמה<input type="number" data-cct="founded" min="1880" max="2027" value="${st.founded}"></label></div>
      <label class="f">המוטו של המועדון<input type="text" data-cct="motto" maxlength="60" value="${escapeHtml(st.motto)}"></label>
      <label class="f">שם המאמן (אתה)<input type="text" data-cct="manager" maxlength="28" value="${escapeHtml(st.manager)}"></label></div>`;
    if (st.step === 'crest') return `<div class="grid" style="gap:12px">
      <div><b class="lbl">צורה</b>${optRow('shape', [[0, 'מגן קלאסי'], [1, 'מגן מעוגל'], [3, 'מגן ישר'], [4, 'תג עגול']], st.crest.shape)}</div>
      <div><b class="lbl">דוגמה</b>${optRow('pat', [[0, 'פסים'], [1, 'חצוי'], [2, 'אלכסון'], [3, 'ראש צבעוני'], [4, 'משבצות'], [5, 'חלק']], st.crest.pat)}</div>
      <div><b class="lbl">סמליל</b>${optRow('emb', CREST_EMBLEMS.map((n, i) => [i, n]), st.crest.emb)}</div>
      <div><b class="lbl">צבעים</b><div class="row" style="gap:10px"><label class="row" style="gap:6px;font-weight:700;font-size:13px">ראשי<input type="color" data-crc="c1" value="${st.crest.c1}" style="width:44px;height:34px;border:0;background:none;padding:0"></label><label class="row" style="gap:6px;font-weight:700;font-size:13px">משני<input type="color" data-crc="c2" value="${st.crest.c2}" style="width:44px;height:34px;border:0;background:none;padding:0"></label></div></div></div>`;
    if (st.step === 'kits') return `<div class="grid" style="gap:12px">
      <div><b class="lbl">תלבושת בית</b>${colorRow([['home', 'חולצה'], ['homeShorts', 'מכנסיים']])}</div>
      <div><b class="lbl">תלבושת חוץ</b>${colorRow([['away', 'חולצה'], ['awayShorts', 'מכנסיים']])}</div>
      <div><b class="lbl">תלבושת שלישית</b>${colorRow([['third', 'חולצה'], ['thirdShorts', 'מכנסיים']])}</div>
      <div class="row" style="gap:16px;justify-content:center">${[['home', 'homeShorts', 'בית'], ['away', 'awayShorts', 'חוץ'], ['third', 'thirdShorts', 'שלישית']].map(([a, b, l]) => `<div class="grid" style="justify-items:center;gap:4px">${kitSwatch(st[a], st[b], 64)}<span class="muted">${l}</span></div>`).join('')}</div></div>`;
    if (st.step === 'stadium') return `<div class="grid" style="gap:12px">
      <label class="f">שם האצטדיון<input type="text" data-cct="stadium" maxlength="30" value="${escapeHtml(st.stadium)}"></label>
      <div><b class="lbl">גודל</b>${optRow('size', STADIUM_SIZES.map(([cap, cost, l], i) => [i, `${l} • ${cap.toLocaleString('he-IL')} מקומות${cost ? ` • ${money(cost)}` : ' • חינם'}`]), st.size)}<p class="muted" style="margin:6px 0 0;font-size:13px">אצטדיון גדול יותר מכניס יותר כסף מכל משחק בית.</p></div>
      <div><b class="lbl">השיר של הקהל</b>${optRow('chant', Object.entries(ClubM.CHANTS), st.chant)}<button class="btn btn-ghost btn-sm" id="cc-hear" style="margin-top:6px">🔊 לשמוע</button></div></div>`;
    if (st.step === 'money') {
      const lvRow = (group) => Object.entries(group).map(([k, f]) => `<div class="cc-lv"><span>${f.icon} <b>${f.label}</b><br><span class="muted" style="font-size:12px">${f.help}</span></span><span class="sp"></span>${[1, 2, 3, 4, 5].map((n) => `<button class="lv-dot ${st.levels[k] >= n ? 'on' : ''}" data-lv="${k}" data-n="${n}" aria-label="רמה ${n}">${n}</button>`).join('')}</div>`).join('');
      return `<div class="grid" style="gap:12px">
      <div><b class="lbl">תקציב פתיחה</b>${optRow('budget', Object.entries(ClubM.BUDGET_PRESETS).map(([k, b]) => [k, `${b.label} • ${money(b.budgetM)}`]), st.budget)}<p class="muted" style="margin:6px 0 0;font-size:13px">${escapeHtml(ClubM.BUDGET_PRESETS[st.budget].text)}.</p></div>
      <div><b class="lbl">מתקנים</b>${lvRow(ClubM.FACILITIES)}</div>
      <div><b class="lbl">צוות מקצועי</b>${lvRow(ClubM.STAFF)}</div>
      <div class="banner ${left() < 0.5 ? 'warn' : 'info'}">כל רמה מעל 1 עולה כסף מתקציב הפתיחה. נשאר לרכש: <b><bdi class="num">${money(Math.max(0.5, left()))}</bdi></b></div></div>`;
    }
    return `<div class="grid" style="gap:10px">
      <div><b class="lbl">באיזו ליגה מתחילים?</b>${optRow('league', [['leumit', 'הליגה הלאומית (מומלץ)'], ['israel', 'ליגת העל (קשה)']], st.league)}<p class="muted" style="margin:6px 0 0;font-size:13px">${st.league === 'leumit' ? 'שתי הראשונות עולות לליגת העל בסוף העונה.' : 'הקבוצה מחליפה את החלשה בליגה, ושתי האחרונות יורדות.'}</p></div>
      <div class="card" style="font-size:14px;line-height:1.7"><b>${escapeHtml(st.name)}</b> (${escapeHtml(st.code)}) • ${escapeHtml(st.nickname)} • ${escapeHtml(st.city)} • נוסד <bdi class="num">${st.founded}</bdi><br>"${escapeHtml(st.motto)}"<br>🏟️ ${escapeHtml(st.stadium)} • <bdi class="num">${STADIUM_SIZES[st.size][0].toLocaleString('he-IL')}</bdi> מקומות • ${escapeHtml(ClubM.CHANTS[st.chant])}<br>💰 נשאר לרכש <bdi class="num">${money(Math.max(0.5, left()))}</bdi> • 22 שחקנים חדשים ו-${st.levels.youth >= 3 ? 4 : 3} כישרונות באקדמיה</div></div>`;
  };
  const render = () => {
    const pv = preview();
    const i = CC_STEPS.findIndex((s) => s[0] === st.step);
    shellOf(entry).innerHTML = `
      <div class="row" style="margin-bottom:12px"><button class="btn btn-ghost btn-sm" id="cc-back">→ חזרה</button><h2 style="font-size:24px;font-weight:900">🏗️ מועדון חדש מאפס</h2></div>
      <nav class="cc-steps">${CC_STEPS.map(([k, ic, l], j) => `<button class="cc-step ${k === st.step ? 'on' : ''} ${j < i ? 'done' : ''}" data-step="${k}">${ic} ${l}</button>`).join('')}</nav>
      <div class="studio"><div class="card">${body()}</div>
        <div class="grid" style="gap:12px;align-content:start"><div class="card preview-card cc-preview"><div class="cc-crest">${crestImg(pv, 132)}</div><b style="font-size:20px">${escapeHtml(st.name)}</b><span class="muted">${escapeHtml(st.nickname || '')}</span><div class="row" style="margin-top:8px;justify-content:center">${kitSwatch(st.home, st.homeShorts, 38)}${kitSwatch(st.away, st.awayShorts, 38)}${kitSwatch(st.third, st.thirdShorts, 38)}</div><span class="muted" style="font-size:12.5px;margin-top:6px">🏟️ ${escapeHtml(st.stadium)} • <bdi class="num">${STADIUM_SIZES[st.size][0].toLocaleString('he-IL')}</bdi></span></div>
          <div class="row">${i > 0 ? '<button class="btn btn-ghost" id="cc-prev">הקודם</button>' : ''}<span class="sp"></span>${i < CC_STEPS.length - 1 ? '<button class="btn btn-blue" id="cc-next">הבא ←</button>' : '<button class="btn btn-primary btn-lg" id="cc-start">🚀 הקם את המועדון</button>'}</div></div></div>`;
    const sh = entry.querySelector('.entry-shell');
    $('#cc-back', sh).onclick = () => showEntry();
    $$('[data-step]', sh).forEach((b) => b.addEventListener('click', () => { st.step = b.dataset.step; sfx('click'); render(); }));
    const prev = $('#cc-prev', sh); if (prev) prev.onclick = () => { st.step = CC_STEPS[i - 1][0]; render(); };
    const next = $('#cc-next', sh); if (next) next.onclick = () => { st.step = CC_STEPS[i + 1][0]; sfx('click'); render(); };
    $$('[data-cct]', sh).forEach((inp) => inp.addEventListener('change', () => {
      const k = inp.dataset.cct; let v = inp.value.trim();
      if (k === 'code') v = (v || 'NEW').toUpperCase().slice(0, 4);
      if (k === 'founded') v = Math.max(1880, Math.min(2027, parseInt(v, 10) || 2027));
      if (k === 'name' && !v) v = 'המועדון שלי';
      st[k] = v; render();
    }));
    $$('[data-cc]', sh).forEach((inp) => inp.addEventListener('change', () => { st[inp.dataset.cc] = inp.value; render(); }));
    $$('[data-crc]', sh).forEach((inp) => inp.addEventListener('change', () => { st.crest = { ...st.crest, [inp.dataset.crc]: inp.value }; render(); }));
    $$('[data-ccopt]', sh).forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.ccopt, v = b.dataset.v;
      if (['shape', 'pat', 'emb'].includes(k)) st.crest = { ...st.crest, [k]: +v };
      else if (k === 'size') st.size = +v;
      else st[k] = v;
      sfx('click'); render();
    }));
    $$('[data-lv]', sh).forEach((b) => b.addEventListener('click', () => { st.levels = { ...st.levels, [b.dataset.lv]: +b.dataset.n }; sfx('click'); render(); }));
    const hear = $('#cc-hear', sh); if (hear) hear.onclick = () => { unlock(); chant(st.chant); };
    const go = $('#cc-start', sh); if (go) go.addEventListener('click', () => {
      const custom = { name: st.name, code: st.code, nickname: st.nickname, city: st.city, founded: st.founded, motto: st.motto, crest: st.crest, home: st.home, homeShorts: st.homeShorts, away: st.away, awayShorts: st.awayShorts, third: st.third, thirdShorts: st.thirdShorts, stadium: st.stadium, capacity: STADIUM_SIZES[st.size][0], stadiumCost: STADIUM_SIZES[st.size][1], chant: st.chant, budget: st.budget, league: st.league, levels: st.levels };
      const career = C.createCareer({ name: st.manager || 'איתי כהן', mode: 'manager', custom, difficulty: settings.difficulty, commentary: settings.commentary, skin: 'tan', hair: 'short' });
      sfx('reveal');
      openCareer(career);
      toast(`${career.club} נולד! בהצלחה ב${LEAGUES[career.league].name}`, 'ok');
    });
  };
  render();
}

// ===================== משחק מהיר =====================
function showQuickMatch(pre = {}) {
  stopBackdrop();
  const tH = pre.h && CLUB_TEMPLATES.find((c) => c.name === pre.h), tA = pre.a && CLUB_TEMPLATES.find((c) => c.name === pre.a);
  const q = { hl: tH ? tH.league : 'israel', h: tH ? tH.name : null, al: tA ? tA.league : 'premier', a: tA ? tA.name : null, side: pre.side || 'home', ceremony: settings.ceremony !== false, two: !!pre.two };
  const entry = $('#entry');
  const pickClub = (lk, cur, avoid) => {
    const list = CLUB_TEMPLATES.filter((c) => c.league === lk).sort((x, y) => y.strength - x.strength);
    return list.some((c) => c.name === cur && c.name !== avoid) ? cur : (list.find((c) => c.name !== avoid) || list[0]).name;
  };
  const sideHtml = (key, lk, cur, label) => {
    const list = Pick.clubsOf(lk);
    const c = CLUB_TEMPLATES.find((x) => x.name === cur);
    const sel = `<div class="pk-selects"><select data-ql="${key}" aria-label="ליגה">${QUICK_LEAGUE_KEYS.map((k) => `<option value="${k}" ${k === lk ? 'selected' : ''}>${LEAGUES[k].name}</option>`).join('')}</select><select data-qc="${key}" aria-label="קבוצה">${list.map((x) => `<option value="${escapeHtml(x.name)}" ${x.name === cur ? 'selected' : ''}>${escapeHtml(x.name)} (${x.strength})</option>`).join('')}</select></div>`;
    return Pick.pickCardHtml(key, lk, c, label, sel);
  };
  const render = () => {
    q.h = pickClub(q.hl, q.h, null);
    q.a = pickClub(q.al, q.a, q.h);
    shellOf(entry).innerHTML = `
      <div class="row" style="margin-bottom:14px"><button class="btn btn-ghost btn-sm" id="qm-back">→ חזרה</button><h2 style="font-size:24px;font-weight:900">🎮 משחק מהיר</h2></div>
      <div class="pk-stage qm-grid">${sideHtml('h', q.hl, q.h, `🏠 קבוצת הבית${q.side === 'home' ? ' • אני' : ''}`)}<div class="qm-vs"><span>VS</span><button class="pk-swap" id="qm-swap" aria-label="החלפת צדדים">⇄</button><span class="pk-mine">${q.two ? 'שחקן 1 בבית • שחקן 2 בחוץ' : q.side === 'home' ? 'אני בבית' : 'אני בחוץ'}</span><button class="pk-ready" id="qm-ready">מוכן ✔</button></div>${sideHtml('a', q.al, q.a, `✈️ קבוצת החוץ${q.side === 'away' ? ' • אני' : ''}`)}</div>
      <div class="card" style="margin-top:12px"><div class="row" style="flex-wrap:wrap;gap:12px">
        <div><b style="font-size:13px;color:#cbd5e1">אני משחק עם</b><div class="opt-row" style="margin-top:5px"><button class="opt ${q.side === 'home' ? 'on' : ''}" data-side="home">קבוצת הבית</button><button class="opt ${q.side === 'away' ? 'on' : ''}" data-side="away">קבוצת החוץ</button></div></div>
        <label class="f" style="width:auto">רמת קושי<select id="qm-diff">${Object.entries(C.DIFFICULTY).map(([k, d]) => `<option value="${k}" ${settings.difficulty === k ? 'selected' : ''}>${d.label}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">המערך שלי<select id="qm-form"><option value="">אוטומטי</option>${FORMATION_KEYS.map((k) => `<option value="${k}" ${q.form === k ? 'selected' : ''}>${FORMATIONS[k].name}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">סגנון<select id="qm-style">${Object.entries(STYLES).map(([k, s]) => `<option value="${k}" ${(q.style || 'balanced') === k ? 'selected' : ''}>${s.name}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">המדים שלי<select id="qm-kit"><option value="home" ${q.kit !== 'away' ? 'selected' : ''}>בית</option><option value="away" ${q.kit === 'away' ? 'selected' : ''}>חוץ</option>${Store.ownedOf('kit').map((id) => { const k = Store.kitOf(id); const v = `sp:${k.shirt}:${k.shorts}`; return `<option value="${v}" ${q.kit === v ? 'selected' : ''}>⭐ ${escapeHtml(Store.ITEMS[id].name)}</option>`; }).join('')}</select></label>
        <label class="f" style="width:auto">אצטדיון<select id="qm-stad"><option value="">של קבוצת הבית</option>${[...new Map(CLUB_TEMPLATES.map((c) => [c.stadium, c])).values()].sort((x, y) => y.capacity - x.capacity).map((c) => `<option value="${escapeHtml(c.name)}" ${q.stad === c.name ? 'selected' : ''}>${escapeHtml(c.stadium)} (${Math.round(c.capacity / 1000)} אלף)</option>`).join('')}</select></label>
        <label class="f" style="width:auto">⏱ אורך המשחק<select id="qm-len">${[['quick', 'דקה וחצי'], ['m3', '3 דקות'], ['normal', '4 דקות'], ['m5', '5 דקות'], ['long', '8 דקות'], ['m10', '10 דקות']].map(([k, l]) => `<option value="${k}" ${(settings.matchLen || 'quick') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">מזג אוויר<select id="qm-wx">${[['auto', 'אקראי'], ['clear', '☀️ בהיר'], ['rain', '🌧️ גשם'], ['snow', '❄️ שלג'], ['fog', '🌫️ ערפל'], ['wind', '💨 רוח חזקה']].map(([k, l]) => `<option value="${k}" ${(q.weather || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">שעה<select id="qm-time">${[['auto', 'אקראי'], ['day', 'יום'], ['evening', 'ערב'], ['night', '🌙 לילה']].map(([k, l]) => `<option value="${k}" ${(q.time || 'auto') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" id="qm-cer" ${q.ceremony ? 'checked' : ''}> טקס פתיחה עם התקווה</label>
        <label class="check qm-two"><input type="checkbox" id="qm-two" ${q.two ? 'checked' : ''}> 👥 שני שחקנים על אותו מכשיר</label>
        ${q.two ? `<div class="qm-two-help"><div><b>שחקן 1 (בית)</b> W A S D לתנועה • J בעיטה (להחזיק) • K מסירה • I עומק • L הגבהה • Shift שמאלי ספרינט • Q החלפה</div><div><b>שחקן 2 (חוץ)</b> החצים לתנועה • / בעיטה (להחזיק) • . מסירה • ; עומק • ' הגבהה • Shift ימני ספרינט • Enter החלפה</div><div class="muted">אפשר גם שני שלטי משחק: השלט הראשון לבית והשני לחוץ. בטלפון בלי מקלדת או שלטים, רק שחקן 1 משחק.</div></div>` : ''}
        <span class="sp"></span><button class="btn btn-ghost" id="qm-rand">🎲 הגרל</button><button class="btn btn-primary btn-lg" id="qm-go">⚽ שחק עכשיו</button>
      </div></div>`;
    const sh = entry.querySelector('.entry-shell');
    $('#qm-back', sh).onclick = () => showEntry();
    $$('[data-ql]', sh).forEach((el) => el.addEventListener('change', () => { q[el.dataset.ql + 'l'] = el.value; q[el.dataset.ql] = null; render(); }));
    $$('[data-qc]', sh).forEach((el) => el.addEventListener('change', () => { q[el.dataset.qc] = el.value; if (q.h === q.a) q[el.dataset.qc === 'h' ? 'a' : 'h'] = null; render(); }));
    $$('[data-side]', sh).forEach((b) => b.addEventListener('click', () => { q.side = b.dataset.side; render(); }));
    Pick.bindPick(sh, {
      onLeague: (k, d) => { q[k + 'l'] = Pick.stepLeague(q[k + 'l'], d, QUICK_LEAGUE_KEYS); q[k] = null; sfx('click'); render(); },
      onClub: (k, d) => { q[k] = Pick.stepClub(q[k + 'l'], q[k], d, q[k === 'h' ? 'a' : 'h']); sfx('click'); render(); },
    });
    $('#qm-swap', sh).onclick = () => { q.side = q.side === 'home' ? 'away' : 'home'; sfx('click'); render(); };
    $('#qm-cer', sh).addEventListener('change', (e) => { q.ceremony = e.target.checked; });
    $('#qm-two', sh).addEventListener('change', (e) => { q.two = e.target.checked; if (q.two) q.side = 'home'; render(); });
    $('#qm-wx', sh).addEventListener('change', (e) => { q.weather = e.target.value; });
    $('#qm-len', sh).addEventListener('change', (e) => { settings.matchLen = e.target.value; applySettings(); });
    $('#qm-time', sh).addEventListener('change', (e) => { q.time = e.target.value; });
    $('#qm-form', sh).addEventListener('change', (e) => { q.form = e.target.value; });
    $('#qm-style', sh).addEventListener('change', (e) => { q.style = e.target.value; });
    $('#qm-kit', sh).addEventListener('change', (e) => { q.kit = e.target.value; });
    $('#qm-stad', sh).addEventListener('change', (e) => { q.stad = e.target.value; });
    $('#qm-diff', sh).addEventListener('change', (e) => { settings.difficulty = e.target.value; applySettings(); });
    $('#qm-rand', sh).onclick = () => { const all = CLUB_TEMPLATES; const x = all[Math.floor(Math.random() * all.length)]; let y = x; while (y === x) y = all[Math.floor(Math.random() * all.length)]; q.hl = x.league; q.h = x.name; q.al = y.league; q.a = y.name; sfx('click'); render(); };
    $('#qm-go', sh).onclick = () => startQuick(q);
    $('#qm-ready', sh).onclick = () => startQuick(q);
  };
  render();
}

function startQuick(q, after = null) {
  const seed = Math.floor(Math.random() * 1e9);
  const H = buildClub(CLUB_TEMPLATES.find((c) => c.name === q.h), seed);
  const A = buildClub(CLUB_TEMPLATES.find((c) => c.name === q.a), seed + 7);
  const mine = q.side === 'home' ? H : A, opp = q.side === 'home' ? A : H;
  if (q.form) { mine.formation = q.form; mine.lineup = pickBestXI(mine.players, q.form); }
  const st = STYLES[q.style || 'balanced']; mine.tactics = { style: q.style || 'balanced', pressure: st.pressure, line: st.line };
  if (q.stad) { const t = CLUB_TEMPLATES.find((c) => c.name === q.stad); if (t) { H.stadium = t.stadium; H.capacity = t.capacity; } }
  const qc = { id: 'quick', quick: true, mode: 'manager', name: 'אני', clubs: { [H.name]: H, [A.name]: A }, club: mine.name, league: mine.league, difficulty: settings.difficulty, commentary: settings.commentary, selectedKit: q.kit && q.kit.startsWith('sp:') ? q.kit : q.kit === 'away' ? 'away' : 'home', opponentKit: 'auto', look: { skin: 'tan', hair: 'short', boots: '#22c55e' } };
  if (q.training) opp.players.forEach((p) => { p.ovr = Math.max(40, p.ovr - 12); p.stats = p.stats.map((x) => Math.max(30, x - 12)); });
  const fx = { opponent: opp.name, home: q.side === 'home', comp: 'friendly', compLabel: q.cup ? q.cup.label : q.training ? 'משחק אימון' : 'משחק ידידות', day: 1 + Math.floor(Math.random() * 300), knockout: !!q.cup, weather: q.weather || 'auto', time: q.time || 'auto', twoPlayer: !!q.two, drill: q.drill || null };
  playQuick(qc, fx, q, after);
}

async function playQuick(qc, fx, q, after = null) {
  if (matchRunning) return;
  matchRunning = true;
  stopBackdrop();
  stopMenuMusic();
  const root = openMatchRoot();
  try {
    const mod = await import('./match/engine.js');
    const kits = C.resolveKits(qc, fx);
    mod.startMatch({
      root, career: qc, fixture: fx, kits, trial: false, settings: { ...settings, ceremony: q.ceremony, controlMode: controlMode() },
      difficulty: C.DIFFICULTY[settings.difficulty] || C.DIFFICULTY.medium,
      onEnd: (res) => {
        root.remove();
        document.body.style.overflow = '';
        matchRunning = false; if (musicWanted && settings.sound) startMenuMusic();
        if (after) { after(res); return; }
        startBackdrop();
        if (res.drill) { toast(`סיום האימון: ${res.drill.goals} שערים מתוך ${res.drill.total}`, 'ok'); showTraining(); return; }
        if (res.aborted) { toast('יצאת מהמשחק'); return; }
        { const mine = qc.clubs[qc.club], op = qc.clubs[fx.opponent];
          const award = recordMatch({ my: res.my, op: res.op, hs: fx.home ? res.my : res.op, as: fx.home ? res.op : res.my, homeName: fx.home ? qc.club : fx.opponent, awayName: fx.home ? fx.opponent : qc.club, mineName: qc.club, kind: q.training ? 'training' : 'quick', league: mine.league, myStrength: mine.strength, oppStrength: op.strength });
          if (!reportOnline(res, { mode: q.training ? 'training' : 'quick', difficulty: settings.difficulty, myTeam: qc.club, oppTeam: fx.opponent, myStrength: mine.strength, oppStrength: op.strength, home: fx.home })) toastAward(award); }
        const hs = fx.home ? res.my : res.op, as = fx.home ? res.op : res.my;
        const homeName = fx.home ? qc.club : fx.opponent, awayName = fx.home ? fx.opponent : qc.club;
        const verdict = res.my > res.op ? '🏆 ניצחת!' : res.my === res.op ? '🤝 תיקו' : '😔 הפסד';
        const md = openModal(`<h2>${verdict}</h2><p style="font-size:22px;font-weight:900;text-align:center"><bdi>${escapeHtml(homeName)}</bdi> <bdi class="num">${hs} - ${as}</bdi> <bdi>${escapeHtml(awayName)}</bdi></p>${res.pens ? `<p class="muted" style="text-align:center">פנדלים <bdi class="num">${res.pens[0]}-${res.pens[1]}</bdi></p>` : ''}<div class="foot"><button class="btn btn-ghost" data-act="menu">🏠 תפריט</button><button class="btn btn-primary" data-act="again">🔁 עוד משחק</button></div>`);
        md.m.querySelector('[data-act=menu]').onclick = () => { md.close(); showEntry(); };
        md.m.querySelector('[data-act=again]').onclick = () => { md.close(); startQuick(q); };
      },
    });
  } catch (e) {
    root.remove(); document.body.style.overflow = ''; document.body.classList.remove('in-match'); matchRunning = false; if (musicWanted && settings.sound) startMenuMusic();
    toast('לא הצלחתי לטעון את המשחק', 'err');
  }
}

// ===================== קריירה =====================
function openCareer(career) {
  if (musicWanted && settings.sound) { unlock(); startMenuMusic(); }
  // תיקון קריירות ישנות
  if (!career.look) career.look = { skin: 'tan', hair: 'short', boots: '#22c55e' };
  if (!career.news) career.news = [];
  if (!career.trophies) career.trophies = [];
  if (!career.loans) career.loans = [];
  if (!career.stats) career.stats = { goals: 0, assists: 0, apps: 0 };
  C.rebuildFixtures(career);
  stopBackdrop();
  $('#entry').classList.add('hidden');
  $('#entry').innerHTML = '';
  mountCareer(career, { openSettings, exit: showEntry, deleteCareer: async (c) => { if (await askDeleteCareer(c)) showEntry(); }, playMatch, remount: () => renderShell(), get matchLen() { return settings.matchLen; } });
}

let matchRunning = false;
// מסך המשחק תמיד עולה מעל כל התפריטים, וכל חלון שנשאר פתוח נסגר
function openMatchRoot() {
  document.querySelectorAll('.modal-wrap, #pack-walkout-overlay').forEach((el) => el.remove());
  const old = document.getElementById('match-root'); if (old) old.remove();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  const root = document.createElement('div');
  root.id = 'match-root';
  root.tabIndex = -1;
  root.innerHTML = '<div class="loading">⚽ טוען את האצטדיון...</div>';
  document.body.appendChild(root);
  document.body.style.overflow = 'hidden';
  document.body.classList.add('in-match');
  document.documentElement.scrollTop = 0;
  try { root.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  return root;
}
async function playMatch(fx) {
  if (matchRunning) return;
  matchRunning = true;
  const career = getCareer();
  const root = openMatchRoot();
  try {
    const mod = await import('./match/engine.js');
    const kits = C.resolveKits(career, fx);
    const trial = career.mode === 'player' && career.playerBenched;
    if (!trial) { try { fx.parallel = C.prepareParallel(career, fx); save(); } catch (e) { fx.parallel = []; } }
    mod.startMatch({
      root, career, fixture: fx, kits, trial, settings: { ...settings, controlMode: controlMode() },
      difficulty: C.DIFFICULTY[career.difficulty] || C.DIFFICULTY.medium,
      onEnd: (res) => {
        root.remove();
        document.body.style.overflow = '';
        matchRunning = false; if (musicWanted && settings.sound) startMenuMusic();
        if (res.aborted) { toast('יצאת מהמשחק. המשחק לא נספר.'); renderShell(); return; }
        let out;
        if (trial) {
          // משחק מבחן: הליגה עצמה מסומלצת והמבחן משפיע על הכושר
          const league = C.simBenchedLeagueMatch(career, fx);
          const won = res.my > res.op ? 'W' : res.my === res.op ? 'D' : 'L';
          out = { res: won, formDelta: 0, notes: [], reward: 0 };
          const before = career.playerForm;
          const d = won === 'W' ? 14 : won === 'D' ? 1 : -12;
          career.playerForm = Math.max(0, Math.min(100, career.playerForm + d + Math.round(((res.rating || 6.5) - 6.5) * 2)));
          out.formDelta = career.playerForm - before;
          career.playerTrialMatches++;
          if (won !== 'L' && career.playerForm >= 45) { career.playerBenched = false; career.playerBenchMatches = 0; C.putUserInLineup(career); out.notes.push('עברת את משחק המבחן! חזרת להרכב הפותח.'); }
          else out.notes.push('משחק המבחן לא הספיק. צריך תיקו או ניצחון וכושר 45% ומעלה.');
          out.notes.push(`בליגה הקבוצה שיחקה בלעדיך: ${league.my}-${league.op}`);
          out.rating = res.rating;
        } else {
          out = C.recordUserResult(career, fx, res.my, res.op, { rating: res.rating, goals: res.userGoals, assists: res.userAssists, pens: res.pens, cards: res.cards, fitness: res.fitness, ratings: res.ratings });
        }
        save();
        Cloud.queueBackup(getCareer(), true);
        renderShell();
        let pensText = '';
        if (res.pens) { const mp = fx.home ? res.pens[0] : res.pens[1], op = fx.home ? res.pens[1] : res.pens[0]; pensText = `${mp > op ? 'ניצחון' : 'הפסד'} בפנדלים ${mp}-${op}`; }
        try { const mc = career.clubs[career.club], oc = career.clubs[fx.opponent]; recordMatch({ my: res.my, op: res.op, hs: fx.home ? res.my : res.op, as: fx.home ? res.op : res.my, homeName: fx.home ? career.club : fx.opponent, awayName: fx.home ? fx.opponent : career.club, mineName: career.club, kind: 'career', league: mc.league, myStrength: mc.strength, oppStrength: oc ? oc.strength : 0 });
          reportOnline(res, { mode: career.ultimate ? 'ultimate' : 'career', difficulty: career.difficulty, myTeam: career.club, oppTeam: res.oppName || fx.opponent, myStrength: mc.strength, oppStrength: oc ? oc.strength : 70, home: fx.home }); } catch (e) { /* ignore */ }
        showResultModal(trial ? { ...fx, opponent: res.oppName || fx.opponent } : fx, res.my, res.op, out, pensText);
        afterMatch(out);
      },
    });
  } catch (e) {
    console.error(e);
    root.remove(); document.body.style.overflow = ''; document.body.classList.remove('in-match'); matchRunning = false; if (musicWanted && settings.sound) startMenuMusic();
    toast('לא הצלחתי לטעון את המשחק התלת-ממדי במכשיר הזה. אפשר לדלג בסימולציה.', 'err');
  }
}

// ===================== הגדרות =====================
function openSettings() {
  const md = openModal(`<h2>⚙️ הגדרות</h2><div class="grid" style="gap:12px">
    <label class="f">מצב שליטה<select id="s-mode"><option value="auto">אוטומטי לפי המכשיר</option><option value="desktop">מחשב: מקלדת ועכבר</option><option value="mobile">טלפון: ג׳ויסטיק מגע</option></select></label>
    <label class="f">צד הג׳ויסטיק<select id="s-joy"><option value="left">שמאל</option><option value="right">ימין</option></select></label>
    <label class="f">גודל כפתורי מגע<select id="s-size"><option value="small">קטן</option><option value="normal">רגיל</option><option value="large">גדול</option></select></label>
    <label class="f">שקיפות כפתורי מגע<input type="range" id="s-op" min="35" max="100" step="5"></label>
    <label class="f">רמת קושי<select id="s-diff">${Object.entries(C.DIFFICULTY).map(([k, d]) => `<option value="${k}">${d.label}</option>`).join('')}</select></label>
    <label class="f">איכות גרפיקה<select id="s-q"><option value="auto">אוטומטית</option><option value="high">גבוהה</option><option value="low">חסכונית</option></select></label>
    <div class="row" style="flex-wrap:wrap"><label class="check"><input type="checkbox" id="s-cer"> טקס פתיחה עם התקווה לפני כל משחק</label></div>
    <b style="font-size:14px">☁️ שמירה בענן</b>
    ${Account.signedIn() ? `<div class="grid" style="gap:6px"><span class="muted" style="font-size:13px">מחובר כ-<b dir="ltr">${escapeHtml(Account.current().username)}</b>. הקריירות נשמרות בחשבון ומתעדכנות בכל מכשיר שמתחברים ממנו.</span><span class="muted" id="s-cloud" style="font-size:12.5px"></span><div class="row"><button class="btn btn-ghost btn-sm" id="s-logout">יציאה מהמשתמש</button></div></div>` : `<div class="grid" style="gap:6px"><span class="muted" style="font-size:13px">קוד הסנכרון שלך. כדי לשחק באותן קריירות במכשיר אחר, הכנס שם את אותו קוד. אל תשתף אותו עם אחרים.</span>
      <div class="row"><code id="s-key" style="direction:ltr;font-size:12.5px;user-select:all;flex:1">${escapeHtml(Cloud.syncKey())}</code><button class="btn btn-ghost btn-sm" id="s-copy">העתק</button></div>
      <div class="row"><input type="text" id="s-newkey" dir="ltr" placeholder="NITAI-..." style="flex:1" autocomplete="off"><button class="btn btn-ghost btn-sm" id="s-usekey">השתמש בקוד</button></div>
      <span class="muted" id="s-cloud" style="font-size:12.5px"></span></div>`}
    <b style="font-size:14px">♿ נגישות</b>
    <div class="row" style="flex-wrap:wrap"><label class="check"><input type="checkbox" id="s-big"> טקסט גדול</label><label class="check"><input type="checkbox" id="s-con"> ניגודיות גבוהה</label><label class="check"><input type="checkbox" id="s-rm"> פחות תנועה והבהובים</label></div>
    <label class="f">אורך משחק<select id="s-len"><option value="quick">דקה וחצי לכל המשחק</option><option value="m3">3 דקות</option><option value="normal">4 דקות</option><option value="m5">5 דקות</option><option value="long">8 דקות</option><option value="m10">10 דקות</option></select></label>
    <label class="f">חבילת שידור<select id="s-bc"><option value="modern">מודרנית</option><option value="classic">קלאסית</option><option value="neon">ניאון</option></select></label>
    <label class="f">מצלמת משחק<select id="s-cam"><option value="broadcast">שידור (מומלץ)</option><option value="close">קרובה</option><option value="far">רחבה</option></select></label>
    <div class="row"><label class="check"><input type="checkbox" id="s-sound"> סאונד ואפקטים</label><label class="check"><input type="checkbox" id="s-comm"> שדרנות בעברית</label></div>
    <b style="font-size:14px">🔊 עוצמת קול לכל סוג צליל</b>
    <div class="vol-grid">${Object.entries(CHANNELS).map(([k, l]) => `<label class="vol"><span>${escapeHtml(l)}</span><input type="range" min="0" max="100" step="5" data-vol="${k}" value="${Math.round((getVolumes()[k] ?? 1) * 100)}" aria-label="${escapeHtml(l)}"><bdi class="num" data-vn="${k}">${Math.round((getVolumes()[k] ?? 1) * 100)}</bdi></label>`).join('')}</div>
    <b style="font-size:14px">🎙️ השדרן</b>
    <div class="row" style="gap:8px;flex-wrap:wrap"><label class="f" style="flex:2;min-width:180px">קול<select id="s-voice"><option value="">הכי טבעי שיש במכשיר</option>${hebrewVoices().map((v) => `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)}</option>`).join('')}</select></label>
      <label class="f" style="flex:1;min-width:120px">קצב דיבור<select id="s-rate"><option value="0.9">רגוע</option><option value="1">רגיל</option><option value="1.12">מהיר</option></select></label>
      <button class="btn btn-ghost btn-sm" id="s-test" type="button" style="align-self:end">▶ השמע דוגמה</button></div>
    <span class="muted" style="font-size:12.5px">${hebrewVoices().length ? `נמצאו ${hebrewVoices().length} קולות עבריים במכשיר. עכשיו: ${escapeHtml(voiceName() || 'ברירת המחדל')}.` : 'לא נמצא קול עברי במכשיר. בווינדוס ובאנדרואיד אפשר להוסיף קול עברי בהגדרות השפה של המכשיר.'}</span>
    <p class="muted" style="margin:0;font-size:12.5px">כל שינוי נשמר מיד במכשיר הזה. רמת הקושי של קריירה קיימת משתנה גם היא.</p>
  </div><div class="foot"><button class="btn btn-primary" data-close>סיום</button></div>`);
  const m = md.m;
  $('#s-mode', m).value = settings.controlMode; $('#s-joy', m).value = settings.joystickSide; $('#s-size', m).value = settings.touchSize || 'normal'; $('#s-op', m).value = Math.round((settings.touchOpacity ?? 0.7) * 100);
  $('#s-diff', m).value = settings.difficulty; $('#s-q', m).value = settings.quality; $('#s-cam', m).value = settings.camera || 'broadcast'; $('#s-bc', m).value = settings.broadcast || 'modern'; $('#s-len', m).value = settings.matchLen || 'quick'; $('#s-cer', m).checked = settings.ceremony !== false; $('#s-big', m).checked = !!settings.bigText; $('#s-con', m).checked = !!settings.contrast; $('#s-rm', m).checked = !!settings.reduceMotion; $('#s-sound', m).checked = settings.sound; $('#s-comm', m).checked = settings.commentary;
  const upd = () => {
    settings.controlMode = $('#s-mode', m).value; settings.joystickSide = $('#s-joy', m).value; settings.touchSize = $('#s-size', m).value; settings.touchOpacity = (+$('#s-op', m).value || 70) / 100;
    settings.difficulty = $('#s-diff', m).value; settings.quality = $('#s-q', m).value; settings.camera = $('#s-cam', m).value; settings.broadcast = $('#s-bc', m).value; settings.matchLen = $('#s-len', m).value; settings.ceremony = $('#s-cer', m).checked; settings.bigText = $('#s-big', m).checked; settings.contrast = $('#s-con', m).checked; settings.reduceMotion = $('#s-rm', m).checked; settings.sound = $('#s-sound', m).checked; settings.commentary = $('#s-comm', m).checked;
    applySettings();
    const c = getCareer(); if (c && !$('#app').classList.contains('hidden')) { c.difficulty = settings.difficulty; save(); }
  };
  $$('select,input', m).forEach((x) => { if (x.id !== 's-newkey' && !x.dataset.vol && x.id !== 's-voice' && x.id !== 's-rate') x.addEventListener('change', upd); });
  $$('[data-vol]', m).forEach((r) => r.addEventListener('input', () => {
    settings.volumes = { ...(settings.volumes || {}), [r.dataset.vol]: +r.value / 100 };
    $(`[data-vn=${r.dataset.vol}]`, m).textContent = r.value;
    applySettings();
    if (r.dataset.vol === 'menu' || r.dataset.vol === 'sfx') sfx(r.dataset.vol === 'menu' ? 'click' : 'kick');
    if (r.dataset.vol === 'ref') sfx('whistle');
  }));
  $('#s-voice', m).value = settings.voice || ''; $('#s-rate', m).value = String(settings.speechRate || 1);
  $('#s-voice', m).onchange = () => { settings.voice = $('#s-voice', m).value; applySettings(); };
  $('#s-rate', m).onchange = () => { settings.speechRate = +$('#s-rate', m).value; applySettings(); };
  $('#s-test', m).onclick = () => { unlock(); testVoice(); };
  const lo = $('#s-logout', m); if (lo) lo.onclick = async () => { await Account.logout(); md.close(); openAuth(); };
  if ($('#s-copy', m)) $('#s-copy', m).onclick = async () => { try { await navigator.clipboard.writeText(Cloud.syncKey()); toast('הקוד הועתק', 'ok'); } catch (e) { toast('סמן את הקוד והעתק ידנית'); } };
  if ($('#s-usekey', m)) $('#s-usekey', m).onclick = () => { if (Cloud.setSyncKey($('#s-newkey', m).value)) { $('#s-key', m).textContent = Cloud.syncKey(); toast('הקוד עודכן. השמירות בענן של הקוד הזה יופיעו בטעינת קריירה.', 'ok'); } else toast('הקוד לא תקין. הוא מתחיל ב-NITAI-', 'err'); };
  const sc = $('#s-cloud', m); const off = Cloud.onCloudStatus((st) => { if (!sc.isConnected) { off(); return; } sc.textContent = st.state === 'saved' ? 'גיבוי אחרון לענן הצליח' : st.state === 'offline' ? 'כאן אין גישה לענן, השמירה בדפדפן בלבד' : st.state === 'error' ? 'הגיבוי האחרון לענן נכשל, ננסה שוב בשמירה הבאה' : ''; });
}

// ===================== אתחול =====================
// השתקה בנגיעה אחת, מכל מסך וגם מתוך המשחק
function syncMuteFab() {
  let b = document.getElementById('mute-fab');
  if (!b) {
    b = document.createElement('button'); b.id = 'mute-fab'; b.className = 'mute-fab';
    b.addEventListener('click', () => document.dispatchEvent(new window.CustomEvent('app-mute')));
    document.body.appendChild(b);
  }
  b.textContent = settings.sound ? '🔊' : '🔇';
  b.setAttribute('aria-label', settings.sound ? 'השתקת כל הצלילים' : 'הפעלת הצלילים');
  b.title = b.getAttribute('aria-label');
}
document.addEventListener('app-mute', () => {
  settings.sound = !settings.sound;
  applySettings();
  if (settings.sound) { unlock(); if (musicWanted && !document.body.classList.contains('in-match')) startMenuMusic(); }
  syncMuteFab();
  document.dispatchEvent(new window.CustomEvent('app-mute-changed', { detail: { on: settings.sound } }));
  toast(settings.sound ? '🔊 הצלילים פועלים' : '🔇 כל הצלילים מושתקים', 'info');
});

function boot() {
  // פעם אחת: עוצמות הקול חוזרות לברירת המחדל החדשה והשקטה יותר
  if (!settings.audioV2) { settings.volumes = {}; settings.audioV2 = true; }
  applySettings();
  syncMuteFab();
  const hot = window.claude && window.claude.hot;
  const signed = Account.restore();
  const start = (data) => {
    const id = data && data.careerId;
    const c = id && loadCareers().find((x) => x.id === id);
    if (c) openCareer(c);
    else if (signed || (data && data.skipAuth)) showEntry();
    else openAuth();
    if (signed) Account.refresh().then(() => { if ($('#entry .home')) showEntry(); syncFromCloud(); }).catch((e) => { if (e && e.message === 'not_signed_in') { toast(Account.ERR_HE.not_signed_in, 'err'); openAuth(); } });
  };
  try { if (hot && hot.snapshot) hot.snapshot(() => ({ careerId: getCareer() && !$('#app').classList.contains('hidden') ? getCareer().id : null, skipAuth: !$('#entry .auth-card') })); } catch (e) { /* ignore */ }
  if (hot && hot.ready) hot.ready(start); else start((hot && hot.data) || {});
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}
boot();
// התקנה כאפליקציה: רק כשהמשחק רץ מהכתובת שלו (GitHub Pages או מחשב מקומי), לא בתוך claude.ai
try {
  const h = location.hostname;
  if ('serviceWorker' in navigator && (h.endsWith('github.io') || h === 'localhost' || h === '127.0.0.1')) navigator.serviceWorker.register('./sw.js').catch(() => null);
} catch (e) { /* ignore */ }

// ===================== החנות =====================
let storeCat = 'kit', storeFilter = 'all', storeSort = 'def';
function openStore() {
  Store.refresh().then(() => { if (document.querySelector('.store-modal')) renderStore(); });
  const md = openModal('<div class="store-modal"></div>', { cls: 'modal-wide store-wrap' });
  const root = md.m.querySelector('.store-modal');
  const CEL_ICO = { cel_plane: '✈️', cel_salute: '🫡', cel_flex: '💪', cel_backflip: '🤸', cel_robot: '🤖', cel_windmill: '🌀', cel_shush: '🤫', cel_bow: '🙇', cel_fist: '✊', cel_phone: '📞', cel_sleep: '😴' };
  function preview(id, it) {
    if (it.cat === 'kit') return kitSwatch(it.shirt, it.shorts, 64);
    if (it.cat === 'crest') return crestImg({ name: it.name, homeColor: '#1d4ed8', homeShorts: '#facc15', crest: { ...it.crest, c1: '#1d4ed8', c2: '#facc15' } }, 64);
    if (it.cat === 'cel') return `<span class="st-ico">${CEL_ICO[id] || '🕺'}</span>`;
    if (it.cat === 'legend') return `<span class="st-ico">⭐</span><span class="st-ovr num">${it.player.ovr}</span>`;
    if (it.cat === 'stadium') return `<span class="st-ico">${id === 'stadium_neon' ? '🌃' : id === 'stadium_mega' ? '🏟️' : '🏠'}</span>`;
    return `<span class="st-ico">🎵</span>`;
  }
  function renderStore() {
    const bal = Store.balance();
    const all = Object.entries(Store.ITEMS).filter(([, it]) => it.cat === storeCat);
    const free = storeCat === 'song' ? [['song_classic', { name: Store.FREE_NAMES.song_classic, price: 0, cat: 'song' }]] : storeCat === 'stadium' ? [['stadium_club', { name: Store.FREE_NAMES.stadium_club, price: 0, cat: 'stadium' }]] : [];
    let items = [...free, ...all];
    if (storeFilter === 'own') items = items.filter(([id]) => Store.owns(id));
    else if (storeFilter === 'new') items = items.filter(([, it]) => it.isNew);
    else if (storeFilter === 'afford') items = items.filter(([id, it]) => !Store.owns(id) && it.price <= bal);
    items.sort((a, b) => storeSort === 'price' ? a[1].price - b[1].price : storeSort === 'priceDesc' ? b[1].price - a[1].price : 0);
    const counts = Object.fromEntries(Store.CATEGORIES.map(([k]) => [k, Object.values(Store.ITEMS).filter((it) => it.cat === k).length]));
    const ownN = Object.fromEntries(Store.CATEGORIES.map(([k]) => [k, Object.keys(Store.ITEMS).filter((id) => Store.ITEMS[id].cat === k && Store.owns(id)).length]));
    const hint = { kit: 'המדים מופיעים בבחירת המדים במשחק המהיר ובמסך המשחק בקריירה.', crest: 'בוחרים את הסמל בלשונית המועדון בקריירה.', song: 'השיר שבשימוש מתנגן כשאתה מבקיע.', stadium: 'האצטדיון שבשימוש משמש במשחקים מהירים ובמשחקי הבית שלך.', cel: 'חגיגות שקנית מופיעות בבחירת החגיגה אחרי שער.', legend: 'שחקני אגדה מקוריים מצטרפים לקבוצה שלך במצב "הקבוצה שלי".' }[storeCat];
    const chip = (k, l) => `<button class="st-chip ${storeFilter === k ? 'on' : ''}" data-sf="${k}">${l}</button>`;
    root.innerHTML = `<div class="st-head"><div><h2 style="margin:0">🛒 החנות</h2><span class="muted" style="font-size:12.5px">קונים רק במטבעות של המשחק: 150 על ניצחון, 70 על תיקו, 30 על הפסד ועוד אתגר יומי</span></div><span class="sp"></span><span class="st-bal">🪙 <bdi class="num">${bal.toLocaleString('he-IL')}</bdi></span><button class="btn btn-ghost btn-sm" data-close aria-label="סגירה">✕</button></div>
      <div class="st-tabs">${Store.CATEGORIES.map(([k, ic, l]) => `<button class="st-tab ${storeCat === k ? 'on' : ''}" data-scat="${k}"><span class="st-tab-ic">${ic}</span><span>${l}</span><em class="num">${ownN[k]}/${counts[k]}</em></button>`).join('')}</div>
      <div class="st-bar">${chip('all', 'הכל')}${chip('new', '✨ חדש')}${chip('afford', '🪙 אפשר לקנות')}${chip('own', '✔ שלי')}<span class="sp"></span><select class="st-sort" aria-label="מיון"><option value="def" ${storeSort === 'def' ? 'selected' : ''}>מיון רגיל</option><option value="price" ${storeSort === 'price' ? 'selected' : ''}>מהזול ליקר</option><option value="priceDesc" ${storeSort === 'priceDesc' ? 'selected' : ''}>מהיקר לזול</option></select></div>
      <p class="muted" style="margin:0 0 8px;font-size:12.5px">${hint}</p>
      <div class="st-grid">${items.map(([id, it]) => {
        const own = Store.owns(id), on = Store.equipped(it.cat) === id;
        const [rk, rl] = it.price ? Store.rarityOf(it) : ['common', 'חינם'];
        const label = it.cat === 'cel' || it.cat === 'legend' ? (own ? '✔ שלך' : `🪙 ${it.price.toLocaleString('he-IL')}`) : on ? '✔ בשימוש' : own ? 'להשתמש' : `🪙 ${it.price.toLocaleString('he-IL')}`;
        const extra = it.player ? `<span class="muted" style="font-size:12px">${it.player.pos} • דירוג <bdi class="num">${it.player.ovr}</bdi></span>` : '';
        const poor = !own && it.price > bal;
        return `<div class="st-item r-${rk} ${on ? 'on' : ''} ${own ? 'own' : ''}">${it.isNew && !own ? '<span class="st-new">חדש</span>' : ''}<span class="st-rar">${rl}</span><div class="st-prev">${preview(id, it)}</div><b>${escapeHtml(it.name)}</b>${extra}<div class="st-act">${it.cat === 'song' ? `<button class="btn btn-ghost btn-sm" data-hear="${id}" aria-label="להאזין">▶</button>` : ''}<button class="btn ${own ? 'btn-ghost' : poor ? 'btn-ghost st-poor' : 'btn-gold'} btn-sm" data-buy="${id}" ${on || (own && (it.cat === 'cel' || it.cat === 'legend')) ? 'disabled' : ''}>${label}</button></div></div>`;
      }).join('') || '<p class="muted" style="grid-column:1/-1;text-align:center">אין פריטים כאן. נסה סינון אחר</p>'}</div>`;
    root.querySelector('[data-close]').onclick = () => md.close();
    root.querySelectorAll('[data-scat]').forEach((b) => (b.onclick = () => { storeCat = b.dataset.scat; sfx('click'); renderStore(); }));
    root.querySelectorAll('[data-sf]').forEach((b) => (b.onclick = () => { storeFilter = b.dataset.sf; sfx('click'); renderStore(); }));
    root.querySelector('.st-sort').onchange = (e) => { storeSort = e.target.value; renderStore(); };
    root.querySelectorAll('[data-hear]').forEach((b) => (b.onclick = () => { unlock(); goalSong(true, b.dataset.hear); }));
    root.querySelectorAll('[data-buy]').forEach((b) => (b.onclick = async () => {
      const id = b.dataset.buy;
      if (Store.owns(id)) { Store.equip(id); sfx('click'); toast('עכשיו בשימוש', 'ok'); renderStore(); return; }
      b.disabled = true;
      const r = await Store.buy(id);
      toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) sfx('reveal');
      renderStore();
    }));
  }
  renderStore();
}
