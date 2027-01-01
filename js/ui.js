// מעטפת הקריירה וכל הלשוניות.
import * as WX from './match/wxdata.js';
import { formBadge, formOf } from './form.js';
import * as Store from './store.js';
import * as Pro from './player-pro.js';
import { escapeHtml, money, clamp, $, $$ } from './util.js';
import { LEAGUES, LEAGUE_KEYS, POS_HE, POSITIONS, STAT_LABELS, STAT_LABELS_GK, PLAYSTYLES, NATIONS, cardTier, TIER_HE, lineupPlayers, teamStrength, COMPS, venueOf, FORMATIONS, FORMATION_KEYS, formationOf, FORMATION_HINT, STYLES } from './data.js';
import * as C from './career.js';
import { crestImg, portraitHtml, kitSwatch, cropImageFile, setPhoto, hasPhoto } from './art.js';
import { saveCareer, savePhoto, isPersistent } from './storage.js';
import { openModal, toast, confirmBox } from './ui-kit.js';
import { openNegotiation, walkout } from './negotiation.js';
import { sfx, unlock } from './audio.js';
import { queueBackup, cloudStatus } from './cloud.js';
import * as ClubM from './club.js';
import * as D from './decisions.js';

let career = null;
let hooks = {};
let lineupSel = null;
let marketState = { q: '', pos: '', sub: 'market' };
let leagueView = null;

const TABS_MANAGER = [['m_match', '⚽', 'משחק'], ['m_lineup', '🧩', 'הרכב'], ['m_league', '🏆', 'טבלאות'], ['m_calendar', '📅', 'לוח שנה'], ['m_market', '💼', 'שוק והחתמות'], ['m_academy', '🌱', 'אקדמיה'], ['m_scout', '🔭', 'סקאוטינג'], ['m_talk', '🗣️', 'שיחה']];
const TABS_PLAYER = [['m_match', '⚽', 'משחק'], ['m_lineup', '🧩', 'הרכב'], ['m_league', '🏆', 'טבלאות'], ['m_calendar', '📅', 'לוח שנה'], ['player_pro', '💰', 'משימות וחנות'], ['player_offers', '📩', 'הצעות וחוזה'], ['m_talk', '🗣️', 'שיחה']];

export function save() {
  if (!career) return;
  const ok = saveCareer(career);
  queueBackup(career);
  const ind = $('#save-ind');
  const cs = cloudStatus();
  const cloud = cs.state === 'saved' ? ' ☁️' : cs.state === 'saving' ? ' ☁️…' : '';
  const tm = new Date().toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  if (ind) { ind.textContent = (ok ? `נשמר ${tm} ✓` : isPersistent() ? '⚠️ השמירה נכשלה' : 'שמירה זמנית') + cloud; ind.className = 'stat-pill ' + (ok ? '' : 'warn'); ind.title = ok ? `נשמר במכשיר בשעה ${tm}${cs.state === 'saved' ? ' וגובה בענן' : cs.state === 'offline' ? '. שמירה בענן לא זמינה כאן' : ''}` : 'השמירה נכשלה'; }
  if (!ok && Date.now() - lastSaveToast > 60000) {
    lastSaveToast = Date.now();
    toast(isPersistent() ? 'השמירה במכשיר נכשלה, כנראה כי האחסון בדפדפן מלא. מחיקת קריירות ישנות בטעינת קריירה תפנה מקום.' : 'הדפדפן חוסם שמירה, אז ההתקדמות נשמרת רק עד שסוגרים את הדף.', 'err');
  }
}
let lastSaveToast = 0;

export function mountCareer(c, h) {
  career = c; hooks = h || {};
  C.migrateCareer(career);
  if (Store.applyLegends(career)) toast('⭐ שחקני האגדה שקנית הצטרפו לקבוצה שלך', 'ok');
  lineupSel = null;
  leagueView = career.tableView || career.league;
  const app = $('#app');
  app.classList.remove('hidden');
  renderShell();
  save();
}

export function getCareer() { return career; }

function tabs() {
  if (career.mode !== 'manager') return [...TABS_PLAYER.slice(0, 4), ['m_training', '🏋️', 'אימונים'], ...TABS_PLAYER.slice(4)];
  const t = [TABS_MANAGER[0], ['m_club', '🏢', 'מועדון'], TABS_MANAGER[1], ['m_training', '🏋️', 'אימונים'], ...TABS_MANAGER.slice(2)];
  if (career.ultimate) t.splice(2, 0, ['m_packs', '📦', 'חבילות']);
  return t;
}

export function renderShell() {
  const app = $('#app');
  const club = C.squadOf(career);
  if (!tabs().some((t) => t[0] === career.activeTab)) career.activeTab = 'm_match';
  app.innerHTML = `
    <header class="topbar">
      <div class="tb-club">${crestImg(club, 40)}<div><h1>${escapeHtml(club.name)}</h1><div class="muted" style="font-size:12.5px">${career.ultimate ? '📦 הקבוצה שלי' : career.mode === 'manager' ? '👔 קריירת מאמן' : '⚡ קריירת שחקן'} • ${escapeHtml(career.name)} • ${escapeHtml(LEAGUES[career.league].name)}</div></div></div>
      <span class="sp"></span>
      <div class="tb-stats" id="tb-stats"></div>
      <button class="btn btn-ghost btn-sm" id="btn-settings" aria-label="הגדרות">⚙️ הגדרות</button>
      <button class="btn btn-ghost btn-sm" id="btn-del-career" aria-label="מחיקת הקריירה" title="מחיקת הקריירה">🗑</button>
      <button class="btn btn-ghost btn-sm" id="btn-exit">🏠 תפריט</button>
    </header>
    <nav class="tabs" role="tablist">${tabs().map(([id, ic, label]) => `<button class="tab ${career.activeTab === id ? 'on' : ''}" data-tab="${id}" role="tab"><span>${ic}</span>${label}</button>`).join('')}</nav>
    <main id="view"></main>`;
  $$('.tab', app).forEach((b) => b.addEventListener('click', () => { sfx('click'); career.activeTab = b.dataset.tab; lineupSel = null; renderShell(); save(); }));
  $('#btn-settings').addEventListener('click', () => hooks.openSettings && hooks.openSettings());
  $('#btn-exit').addEventListener('click', () => { save(); hooks.exit && hooks.exit(); });
  $('#btn-del-career').addEventListener('click', () => hooks.deleteCareer && hooks.deleteCareer(career));
  renderStats();
  renderView();
  maybeDecision();
}

function renderStats() {
  const box = $('#tb-stats');
  if (!box) return;
  const parts = [`<span class="stat-pill">📅 ${escapeHtml(C.dayLabel(career.day))} <bdi class="num">${C.YEAR}</bdi> • עונה <bdi class="num">${career.season}</bdi></span>`];
  if (career.mode === 'manager') parts.push(`<span class="stat-pill">💰 תקציב <bdi class="num" style="color:${career.budgetM < 0 ? '#fecaca' : '#86efac'}">${money(career.budgetM)}</bdi></span>`, `<span class="stat-pill">🔥 מוראל <bdi class="num">${career.morale}</bdi></span>`);
  else parts.push(`<span class="stat-pill">💪 כושר <bdi class="num">${career.playerForm}%</bdi></span>`, `<span class="stat-pill">⭐ דירוג <bdi class="num">${me()?.ovr ?? '-'}</bdi></span>`);
  parts.push(`<span class="stat-pill" id="save-ind">נשמר ✓</span>`);
  box.innerHTML = parts.join('');
}

function me() { return career.mode === 'player' ? C.squadOf(career).players.find((p) => p.id === career.userPlayerId) : null; }

function refresh() { roundView = null; renderStats(); renderView(); save(); maybeDecision(); }

function renderView() {
  const v = $('#view');
  const t = career.activeTab;
  const fn = { m_match: viewMatch, m_lineup: viewLineup, m_league: viewLeague, m_calendar: viewCalendar, m_market: viewMarket, m_academy: viewAcademy, m_scout: viewScout, m_talk: viewTalk, player_offers: viewOffers, player_pro: viewPro, m_training: viewTraining, m_packs: viewPacks, m_club: viewClub }[t] || viewMatch;
  fn(v);
}

// ===================== משחק =====================
function coachOf(c) {
  return c === C.squadOf(career) && career.mode === 'manager' ? career.name : (c.coach || '');
}

function viewMatch(v) {
  const fx = C.nextFixture(career);
  const club = C.squadOf(career);
  let next = '';
  if (!fx) {
    next = `<div class="next-match"><h2 style="font-size:24px;font-weight:900">🏁 העונה הסתיימה</h2><p class="muted" style="margin:0">כל המשחקים שלך בעונה שוחקו. אפשר לסיים את העונה ולהתחיל עונה חדשה.</p><div class="row"><button class="btn btn-gold btn-lg" id="btn-newseason">🌟 עונה חדשה</button></div></div>`;
  } else {
    const opp = career.clubs[fx.opponent];
    const home = fx.home ? club : opp, away = fx.home ? opp : club;
    const days = fx.day - career.day;
    const isToday = days === 0;
    const kits = C.resolveKits(career, fx);
    const benched = career.mode === 'player' && career.playerBenched;
    next = `<div class="next-match">
      <div class="row"><span class="chip ${fx.comp === 'ucl' ? 'b' : fx.comp === 'cwc' ? 'y' : fx.comp === 'ecl' ? 'o' : 'g'}">${escapeHtml(fx.compLabel)}</span><span class="sp"></span><span class="countdown">${isToday ? '⏱ המשחק היום!' : `⏳ בעוד <bdi class="num">${days}</bdi> ימים • ${escapeHtml(C.dayLabel(fx.day))}`}</span></div>
      <div class="vs">
        <div class="team">${crestImg(home, 76)}<b>${escapeHtml(home.name)}</b><span class="muted" style="font-size:12px">דירוג <bdi class="num">${teamStrength(home).toFixed(0)}</bdi></span></div>
        <div class="mid"><div class="vsx">VS</div><span class="muted" style="font-size:12px">${fx.home ? 'משחק בית' : 'משחק חוץ'}</span><span class="venue">🏟️ ${escapeHtml(venueOf(home).stadium)}<br><bdi class="num">${venueOf(home).capacity.toLocaleString('he-IL')}</bdi> מקומות</span></div>
        <div class="team">${crestImg(away, 76)}<b>${escapeHtml(away.name)}</b><span class="muted" style="font-size:12px">דירוג <bdi class="num">${teamStrength(away).toFixed(0)}</bdi></span></div>
      </div>
      <div class="coaches"><span>👔 ${escapeHtml(coachOf(home))}</span><span class="muted">מאמנים</span><span>👔 ${escapeHtml(coachOf(away))}</span></div>
      <div class="row"><b style="font-size:13px">המדים שלי:</b>
        <button class="kit-btn ${career.selectedKit === 'home' ? 'selected' : ''}" data-kit="home">${kitSwatch(club.homeColor, club.homeShorts, 26)} בית</button>
        <button class="kit-btn ${career.selectedKit === 'away' ? 'selected' : ''}" data-kit="away">${kitSwatch(club.awayColor, club.awayShorts, 26)} חוץ</button>
        ${club.thirdColor ? `<button class="kit-btn ${career.selectedKit === 'third' ? 'selected' : ''}" data-kit="third">${kitSwatch(club.thirdColor, club.thirdShorts, 26)} שלישית</button>` : ''}
        ${Store.ownedOf('kit').map((id) => { const k = Store.kitOf(id); const val = `sp:${k.shirt}:${k.shorts}`; return `<button class="kit-btn ${career.selectedKit === val ? 'selected' : ''}" data-kit="${val}">${kitSwatch(k.shirt, k.shorts, 26)} ⭐ ${escapeHtml(Store.ITEMS[id].name)}</button>`; }).join('')}
        <span class="sp"></span><b style="font-size:13px">היריבה:</b>
        <select id="opp-kit" style="width:auto;min-height:36px;padding:5px 10px"><option value="auto" ${career.opponentKit === 'auto' ? 'selected' : ''}>אוטומטי</option><option value="home" ${career.opponentKit === 'home' ? 'selected' : ''}>בית</option><option value="away" ${career.opponentKit === 'away' ? 'selected' : ''}>חוץ</option></select>
        ${kitSwatch(kits.theirs.shirt, kits.theirs.shorts, 26)}
      </div>
      ${kits.autoSwitched || kits.alt ? `<div class="banner warn" style="padding:7px 12px;font-size:13px">⚠️ ${kits.alt ? 'הצבעים קרובים מדי, היריבה תשחק במדים חלופיים' : 'החלפה אוטומטית של מדי היריבה למניעת התנגשות צבעים'}</div>` : ''}
      ${benched ? `<div class="banner warn">🪑 ירדת לספסל. כדי לחזור להרכב צריך לעבור משחק מבחן: תיקו או ניצחון וכושר של 45% ומעלה.</div>` : ''}
      <div class="row">
        ${benched ? `<button class="btn btn-gold btn-lg" id="btn-play" ${isToday ? '' : 'disabled'}>🎯 שחק משחק מבחן</button>` : `<button class="btn btn-primary btn-lg" id="btn-play" ${isToday ? '' : 'disabled'}>▶ שחק ${fx.comp === 'ucl' ? 'בגביע האלופות' : fx.comp === 'cwc' ? 'במונדיאל' : 'משחק ליגה'}</button>`}
        <button class="btn btn-ghost" id="btn-skip" ${isToday ? '' : 'disabled'}>🎲 ${benched ? 'דלג על המבחן' : 'דילוג (סימולציה)'}</button>
        <span class="sp"></span>
        <button class="btn btn-ghost" id="btn-day" ${isToday ? 'disabled' : ''}>+יום</button>
        <button class="btn btn-blue" id="btn-jump" ${isToday ? 'disabled' : ''}>⏭ קפוץ למשחק הבא</button>
      </div>
    </div>`;
  }
  const hist = career.matchHistory.slice(0, 8);
  const histHtml = hist.length ? hist.map((h) => `<div class="hist-row"><span class="res ${h.res}">${h.res === 'W' ? 'נ' : h.res === 'D' ? 'ת' : 'ה'}</span><span><b>${escapeHtml(h.home)}</b> <span class="muted">נגד</span> <b>${escapeHtml(h.away)}</b><br><span class="muted" style="font-size:12px">${escapeHtml(h.comp)} • ${escapeHtml(C.dayLabel(h.day))}</span></span><bdi class="num" style="font-weight:900;font-size:17px">${escapeHtml(h.score)}${h.pens ? ` <small class="muted">(פנ׳ ${escapeHtml(h.pens)})</small>` : ''}</bdi></div>`).join('') : '<p class="muted">עוד לא שוחקו משחקים העונה.</p>';
  let side = '';
  if (career.mode === 'player') {
    const p = me();
    const avg = career.playerRatingCount ? (career.playerRatingSum / career.playerRatingCount).toFixed(1) : '—';
    const mood = career.playerForm >= 75 ? '😄 מצוין' : career.playerForm >= 50 ? '🙂 טוב' : career.playerForm >= 35 ? '😐 מתוח' : '😟 מתוסכל';
    side = `<div class="card"><h3>💪 כושר ומצב רוח</h3><div class="row"><b>כושר</b><span class="sp"></span><bdi class="num" style="font-weight:900">${career.playerForm}%</bdi></div><div class="meter" style="margin:6px 0 12px"><i style="width:${career.playerForm}%;background-position:${-career.playerForm * 2}px 0"></i></div>
      <div class="row" style="font-size:14px"><span>מצב רוח: <b>${mood}</b></span><span class="sp"></span><span>ממוצע ציונים <bdi class="num"><b>${avg}</b></bdi></span></div>
      <div class="row" style="font-size:14px;margin-top:6px"><span>⚽ <bdi class="num">${career.stats.goals}</bdi> שערים</span><span>🅰️ <bdi class="num">${career.stats.assists}</bdi> בישולים</span><span>👕 <bdi class="num">${career.stats.apps}</bdi> הופעות</span></div>
      ${(() => { const pro = Pro.ensurePro(career); return pro ? `<div class="pro-mini"><div class="row"><b>🎯 המשימות למשחק הבא</b><span class="sp"></span><span class="chip y">💰 <bdi class="num">${Pro.kFmt(pro.cash)}</bdi></span></div>${(pro.match || []).map((m) => `<div class="pro-m"><span>${escapeHtml(m.label)}</span><b class="num">+${Pro.kFmt(m.reward)}</b></div>`).join('')}<button class="btn btn-ghost btn-sm" id="btn-pro">לחנות ולמשימות העונה</button></div>` : ''; })()}
      <div class="row" style="font-size:13px;margin-top:8px"><span class="chip ${career.playerBenched ? 'r' : 'g'}">${career.playerBenched ? 'בספסל' : 'בהרכב הפותח'}</span><span class="chip b">${escapeHtml(POS_HE[p.pos])} • מספר <bdi class="num">${p.num}</bdi></span></div></div>`;
  } else {
    const pd = career.decisions && career.decisions.pending;
    side = `${pd ? `<button class="card dec-banner" id="btn-dec"><span style="font-size:26px">${pd.icon}</span><span><b>החלטה מחכה לך</b><br>${escapeHtml(pd.title)}</span><span class="sp"></span><span class="chip y">להחליט</span></button>` : ''}<div class="card"><h3>🎯 יעדי ההנהלה</h3>${career.objectives.map((o) => `<div class="obj ${o.done ? 'done' : ''}"><i>${o.done ? '✓' : ''}</i><span>${escapeHtml(o.text)}${o.id === 'profit' ? ` <span class="muted">(<bdi class="num">${money(o.progress || 0)}</bdi>)</span>` : o.id === 'table' && o.progress ? ` <span class="muted">(מקום <bdi class="num">${o.progress}</bdi>)</span>` : ''}</span></div>`).join('')}
      ${meterRow('אמון ההנהלה', career.board ?? 60, '')}${meterRow('מצב רוח הקהל', career.fans ?? 60, '')}
      <div class="row" style="margin-top:10px"><b>מוראל חדר ההלבשה</b><span class="sp"></span><bdi class="num">${career.morale}</bdi></div><div class="meter" style="margin-top:6px"><i style="width:${career.morale}%;background-position:${-career.morale * 2}px 0"></i></div></div>`;
  }
  const trophies = career.trophies.length ? `<div class="card"><h3>🏆 ארון התארים</h3>${career.trophies.map((t) => `<div class="champ" style="margin-bottom:6px">🏆 ${escapeHtml(t.name)} <span class="muted">עונה <bdi class="num">${t.season}</bdi></span></div>`).join('')}</div>` : '';
  v.innerHTML = `<div class="cols-2"><div class="grid">${next}<div class="card"><h3>📜 8 התוצאות האחרונות</h3><div class="history">${histHtml}</div></div></div><div class="grid">${side}${trophies}<div class="card"><h3>📰 חדשות</h3><div class="news">${career.news.slice(0, 12).map((n) => `<div><span class="muted" style="font-size:11.5px">${escapeHtml(C.dayLabel(n.day))}</span> • ${escapeHtml(n.text)}</div>`).join('')}</div></div></div></div>`;

  $$('[data-kit]', v).forEach((b) => b.addEventListener('click', () => { career.selectedKit = b.dataset.kit; sfx('click'); refresh(); }));
  const ok = $('#opp-kit', v); if (ok) ok.addEventListener('change', () => { career.opponentKit = ok.value; refresh(); });
  const day = $('#btn-day', v); if (day) day.addEventListener('click', () => { const r = C.advanceDay(career); if (!r.ok) toast(r.reason === 'match' ? 'יש משחק היום. שחק או דלג.' : 'העונה הסתיימה', 'err'); refresh(); });
  const jump = $('#btn-jump', v); if (jump) jump.addEventListener('click', () => { const jr = C.jumpToNextMatch(career); sfx('click'); if (jr.stoppedFor === 'decision') toast('עצרתי: יש החלטה שמחכה לך', 'info'); refresh(); });
  const play = $('#btn-play', v); if (play) play.addEventListener('click', () => { unlock(); preMatch(fx); });
  const skip = $('#btn-skip', v); if (skip) skip.addEventListener('click', () => doSkip(fx));
  const ns = $('#btn-newseason', v); if (ns) ns.addEventListener('click', doNewSeason);
  const bd = $('#btn-dec', v); if (bd) bd.addEventListener('click', openDecision);
  const bpro = $('#btn-pro', v); if (bpro) bpro.addEventListener('click', () => { sfx('click'); career.activeTab = 'player_pro'; renderShell(); });
}

function doSkip(fx) {
  let out;
  if (career.mode === 'player' && career.playerBenched) { out = C.simBenchedLeagueMatch(career, fx); toast(`הקבוצה שיחקה בלעדיך: ${out.my}-${out.op}`); }
  else {
    out = C.skipUserMatch(career, fx);
    const pens = out.pens ? ` (פנדלים ${fx.home ? out.pens[0] : out.pens[1]}-${fx.home ? out.pens[1] : out.pens[0]})` : '';
    showResultModal(fx, out.my, out.op, out, pens);
  }
  afterMatch(out);
  refresh();
}

export function afterMatch(out) {
  if (career.mode !== 'manager' || !out) return;
  // אחרי שסוגרים את חלון התוצאה, השדרן מחכה למאמן ליד המיקרופון
  const busy = () => document.querySelector('.modal-wrap') || document.querySelector('#match-root');
  const go = () => { if (!busy()) { obs.disconnect(); setTimeout(() => { if (!busy()) pressConference(out); }, 400); } };
  const obs = new window.MutationObserver(go);
  obs.observe(document.body, { childList: true });
  setTimeout(go, 600);
}

export function showResultModal(fx, my, op, out, pensText = '') {
  const club = C.squadOf(career), opp = career.clubs[fx.opponent];
  const resHe = out.res === 'W' ? 'ניצחון! 🎉' : out.res === 'D' ? 'תיקו' : 'הפסד';
  openModal(`<h2>${resHe}</h2><div class="result-score"><div class="grid" style="justify-items:center">${crestImg(club, 54)}<b>${escapeHtml(club.name)}</b></div><div class="big">${my} - ${op}</div><div class="grid" style="justify-items:center">${crestImg(opp, 54)}<b>${escapeHtml(opp.name)}</b></div></div>${pensText ? `<p class="muted" style="text-align:center">${escapeHtml(pensText)}</p>` : ''}
    ${career.mode === 'manager' ? `<p>💰 פרס כספי: <b><bdi class="num">${money(out.reward)}</bdi></b></p>` : `<p>💪 שינוי כושר: <b><bdi class="num">${out.formDelta > 0 ? '+' : ''}${out.formDelta}</bdi></b>${out.rating ? ` • ציון: <b><bdi class="num">${out.rating}</bdi></b>` : ''}</p>`}
    ${out.notes.map((n) => `<p class="banner info" style="margin:6px 0">${escapeHtml(n)}</p>`).join('')}
    <div class="foot"><button class="btn btn-primary" data-close>המשך</button></div>`);
}

// ראיון אחרי המשחק: שלוש שאלות מהשדרן לפי מה שקרה, ולכל תשובה יש השפעה
function pressQuestions(out) {
  const m = career.matchHistory && career.matchHistory[0];
  const res = out.res;
  const next = C.nextFixture ? C.nextFixture(career) : null;
  const club = career.club;
  const Q = [];
  if (res === 'W') Q.push({ q: `ניצחון יפה של ${club}${m ? ` (${m.score})` : ''}. מה היה המפתח היום?`, a: [['השחקנים עבדו קשה ושיחקו כקבוצה אחת', { morale: 5, fans: 2 }], ['התוכנית הטקטית עבדה בדיוק כמו שתכננו', { board: 4, morale: 2 }], ['האמת, היה לנו קצת מזל', { morale: -2, fans: -1 }]] });
  else if (res === 'D') Q.push({ q: 'תיקו. אתה מרוצה מהנקודה או שזה מרגיש כמו הפסד?', a: [['נקודה היא נקודה, ממשיכים הלאה', { morale: 2 }], ['היינו צריכים לנצח היום, אני לא מרוצה', { board: 2, morale: -2 }], ['השופט לקח לנו את הניצחון', { fans: 3, board: -4, morale: 1 }]] });
  else Q.push({ q: `הפסד קשה${m ? ` (${m.score})` : ''}. מה השתבש?`, a: [['אני לוקח את האחריות, זה עליי', { morale: 4, board: 2 }], ['חלק מהשחקנים לא היו מספיק טובים היום', { morale: -6, board: 1 }], ['היריבה הייתה פשוט טובה יותר', { fans: -2, morale: 1 }]] });
  const star = (() => { const c = C.squadOf(career); const h = c.players.filter((p) => (p.formHist || []).length).sort((a, b) => (b.formHist.at(-1) || 0) - (a.formHist.at(-1) || 0))[0]; return h; })();
  if (star) Q.push({ q: `${star.name} בלט במשחק. מה אתה יכול להגיד עליו?`, a: [['הוא שחקן ענק, ויש לו עתיד גדול פה', { morale: 3, fans: 2 }], ['הוא עשה את העבודה, כמו כולם', { morale: 1 }], ['הוא יכול לתת עוד הרבה יותר', { morale: -1, board: 1 }]] });
  if (next) Q.push({ q: `המשחק הבא נגד ${next.opponent}. מה ההערכה שלך?`, a: [['אנחנו הולכים לנצח, בלי ספק', { fans: 4, board: -1 }], ['משחק קשה, נתכונן כמו תמיד', { board: 2, morale: 1 }], ['נראה מה יהיה, אין הבטחות', { fans: -2 }]] });
  else Q.push({ q: 'מה המטרה שלך עד סוף העונה?', a: [['לזכות בכל תואר אפשרי', { fans: 4 }], ['להשתפר ממשחק למשחק', { board: 3 }], ['קשה לי להבטיח משהו', { fans: -3, board: -2 }]] });
  return Q.slice(0, 3);
}
function pressConference(out) {
  const app = $('#app');
  if (!app || app.classList.contains('hidden') || !career) return;
  const Q = pressQuestions(out);
  let i = 0;
  const tot = { morale: 0, fans: 0, board: 0 };
  const md = openModal('<div id="pc-body"></div>', { cls: 'press-modal' });
  const body = md.m.querySelector('#pc-body');
  const show = () => {
    const q = Q[i];
    body.innerHTML = `<div class="pc-studio"><div class="pc-live">● שידור חי</div><div class="pc-reporter"><span class="pc-mic">🎙️</span><div><b>השדרן</b><span>אחרי המשחק • שאלה <bdi class="num">${i + 1}</bdi> מתוך <bdi class="num">${Q.length}</bdi></span></div></div><p class="pc-q">"${escapeHtml(q.q)}"</p></div>
      <div class="grid" style="gap:8px;margin-top:10px">${q.a.map(([t], k) => `<button class="btn btn-ghost pc-ans" data-ans="${k}">${escapeHtml(t)}</button>`).join('')}</div>
      <div class="foot"><button class="btn btn-ghost btn-sm" data-skip>בלי ראיון היום</button></div>`;
    body.querySelectorAll('[data-ans]').forEach((b) => (b.onclick = () => {
      const eff = q.a[+b.dataset.ans][1];
      for (const k of Object.keys(eff)) tot[k] += eff[k];
      sfx('click');
      i++;
      if (i < Q.length) show(); else finish();
    }));
    body.querySelector('[data-skip]').onclick = () => { md.close(); };
  };
  const finish = () => {
    career.morale = clamp((career.morale ?? 60) + tot.morale, 10, 100);
    career.fans = clamp((career.fans ?? 60) + tot.fans, 0, 100);
    career.board = clamp((career.board ?? 60) + tot.board, 0, 100);
    const part = (v, l) => (v ? `${l} ${v > 0 ? '+' : ''}${v}` : '');
    const sum = [part(tot.morale, 'מוראל'), part(tot.fans, 'אוהדים'), part(tot.board, 'הנהלה')].filter(Boolean).join(' • ') || 'בלי שינוי';
    C.addNews && C.addNews(career, `🎙️ ${career.name} דיבר אחרי המשחק`);
    body.innerHTML = `<div class="pc-studio"><div class="pc-live">● סוף השידור</div><p class="pc-q">תודה רבה, בהצלחה במשחק הבא!</p></div><p style="text-align:center;font-weight:800">${escapeHtml(sum)}</p><div class="foot" style="justify-content:center"><button class="btn btn-primary" data-done>סגור</button></div>`;
    body.querySelector('[data-done]').onclick = () => md.close();
    save(); refresh();
  };
  show();
}

// טקס כדור הזהב: חושפים את השלישי, את השני ובסוף את הזוכה
function showBallonDor(b) {
  return new Promise((resolve) => {
    const find = (x) => { const c = career.clubs[x.club]; return (c && c.players.find((q) => q.id === x.id)) || { name: x.name, pos: x.pos, nation: x.nation, ovr: x.ovr }; };
    const card = (x, place) => {
      const p = find(x), cl = career.clubs[x.club];
      return `<div class="bd-card p${place} ${x.isUser || x.mine ? 'mine' : ''}" data-place="${place}"><span class="bd-place">${place === 1 ? '🏆' : place === 2 ? '🥈' : '🥉'}</span><div class="bd-face">${portraitHtml(p, cl ? cl.homeColor : '#1d4ed8')}</div><b>${escapeHtml(x.name)}</b><span>${cl ? crestImg(cl, 18) : ''} ${escapeHtml(x.club)}</span><em class="num">${x.ovr}</em></div>`;
    };
    const [w, s2, s3] = b.top;
    const md = openModal(`<div class="bd-stage"><div class="bd-title">✨ טקס כדור הזהב <bdi class="num">${b.season}</bdi> ✨</div><p class="muted" style="text-align:center;margin:0">השחקן הכי טוב בעולם העונה</p>
      <div class="bd-podium">${s2 ? card(s2, 2) : ''}${w ? card(w, 1) : ''}${s3 ? card(s3, 3) : ''}</div>
      <div class="bd-msg" id="bd-msg">והמקום השלישי...</div>
      <div class="foot" style="justify-content:center"><button class="btn btn-gold" id="bd-go">המשך לעונה החדשה</button></div></div>`, { cls: 'bd-modal', onClose: resolve });
    const reveal = (place, text, delay) => setTimeout(() => { const el = md.m.querySelector(`[data-place="${place}"]`); if (el) el.classList.add('in'); const m = md.m.querySelector('#bd-msg'); if (m) m.textContent = text; sfx(place === 1 ? 'reveal' : 'click'); }, delay);
    if (s3) reveal(3, `במקום השלישי: ${s3.name}`, 700);
    if (s2) reveal(2, `במקום השני: ${s2.name}`, 2000);
    reveal(1, w.isUser ? `🎉 אתה זוכה בכדור הזהב! כל העולם מדבר עליך` : w.mine ? `🎉 ${w.name} מהקבוצה שלך זוכה בכדור הזהב!` : `🏆 ${w.name} מ${w.club} זוכה בכדור הזהב!`, 3500);
    md.m.querySelector('#bd-go').onclick = () => md.close();
  });
}

async function doNewSeason() {
  const ok = await confirmBox('עונה חדשה', 'כל המשחקים שנותרו בעולם יסומלצו, השחקנים יתבגרו והעונה הבאה תתחיל.', { ok: 'יאללה, עונה חדשה' });
  if (!ok) return;
  save(); // שמירה לפני ההחלטה, כדי שתהיה גרסה לחזור אליה
  C.finishRemaining(career);
  const res = C.newSeason(career);
  if (res.ballon && res.ballon.winner) await showBallonDor(res.ballon);
  sfx('reveal');
  openModal(`<h2>🌟 עונה <bdi class="num">${career.season}</bdi> מתחילה</h2><p>סיימת את העונה הקודמת במקום <b><bdi class="num">${res.myPos}</bdi></b>.</p>${res.promoted ? `<div class="banner ok" style="margin-bottom:8px">⬆️ עלית ל${escapeHtml(res.promoted)}! ההנהלה והקהל בעננים.</div>` : ''}${res.relegated ? `<div class="banner warn" style="margin-bottom:8px">⬇️ ירדת ל${escapeHtml(res.relegated)}. ההנהלה מצפה לחזור מיד.</div>` : ''}${(res.wages || []).length ? `<p class="muted" style="font-size:13px">שכר מהחלטות קודמות ירד מהתקציב: ${res.wages.map(escapeHtml).join(' • ')}</p>` : ''}<div class="grid" style="gap:6px">${LEAGUE_KEYS.map((lk) => `<div class="champ" style="padding:8px 12px">🏆 ${escapeHtml(LEAGUES[lk].name)}: ${escapeHtml(res.summary[lk] || '')}</div>`).join('')}</div><div class="foot"><button class="btn btn-primary" data-close>קדימה</button></div>`);
  refresh();
}

// ===================== המועדון: מתקנים, צוות, הנהלה, קהל והחלטות =====================
function meterRow(label, v, hint) {
  return `<div class="row" style="margin-top:8px"><b>${label}</b><span class="sp"></span><span class="muted" style="font-size:12.5px">${escapeHtml(D.moodWord(v))}</span> <bdi class="num">${v}</bdi></div><div class="meter" style="margin-top:5px" title="${escapeHtml(hint || '')}"><i style="width:${v}%;background-position:${-v * 2}px 0"></i></div>`;
}

function decisionCard(d) {
  const left = d.deadline - career.day;
  return `<div class="card decision-card"><div class="row"><span style="font-size:26px">${d.icon}</span><h3 style="margin:0">${escapeHtml(d.title)}</h3><span class="sp"></span><span class="chip y">${left > 0 ? `עוד <bdi class="num">${left}</bdi> ימים להחליט` : 'אחרון להחליט היום'}</span></div>
    <p style="margin:8px 0 10px">${escapeHtml(d.text)}</p>
    <div class="grid" style="gap:8px">${d.options.map((o) => `<button class="dec-opt" data-dec="${o.key}"><b>${escapeHtml(o.label)}</b><span><i>עכשיו:</i> ${escapeHtml(o.short)}</span><span><i>בהמשך:</i> ${escapeHtml(o.long)}</span></button>`).join('')}</div></div>`;
}

function bindDecision(root, after) {
  $$('[data-dec]', root).forEach((b) => b.addEventListener('click', () => {
    const e = D.resolveDecision(career, b.dataset.dec);
    sfx('click');
    if (e) toast(`${e.icon} ${e.now}`, 'ok');
    if (after) after();
    refresh();
  }));
}

export function openDecision() {
  const d = career?.decisions?.pending;
  if (!d) return;
  d.seen = true;
  const md = openModal(`<h2>${d.icon} החלטה של המאמן</h2>${decisionCard(d).replace('class="card decision-card"', 'class="decision-card"')}<div class="foot"><button class="btn btn-ghost" data-close>אחליט אחר כך</button></div>`);
  bindDecision(md.m, () => md.close());
}

let decTimer = 0;
function maybeDecision(tries = 0) {
  const d = career?.decisions?.pending;
  if (!d || d.seen || career.mode !== 'manager') return;
  clearTimeout(decTimer);
  // מחכים שחלונות אחרים (כמו תוצאת המשחק) ייסגרו, ושלא נהיה באמצע משחק
  decTimer = setTimeout(() => {
    const busy = document.querySelector('.modal-wrap') || document.querySelector('#match-root') || $('#app')?.classList.contains('hidden');
    if (busy) { if (tries < 90) maybeDecision(tries + 1); return; }
    if (career?.decisions?.pending === d && !d.seen) openDecision();
  }, tries ? 800 : 300);
}

function viewClub(v) {
  const club = C.squadOf(career);
  const m = ClubM.ensureMgmt(career);
  const h = club.history || {};
  const lvRows = (group, defs) => Object.entries(defs).map(([k, f]) => {
    const lv = group[k];
    const cost = ClubM.upgradeCost(lv);
    return `<div class="cc-lv"><span>${f.icon} <b>${f.label}</b> <span class="chip ${lv >= 4 ? 'g' : lv >= 3 ? 'b' : ''}">${ClubM.LEVEL_HE[lv]} • <bdi class="num">${lv}</bdi>/5</span><br><span class="muted" style="font-size:12px">${f.help}</span></span><span class="sp"></span>${lv < 5 ? `<button class="btn btn-blue btn-sm" data-up="${k}" ${career.budgetM < cost ? 'disabled' : ''}>שדרוג • ${money(cost)}</button>` : '<span class="chip g">מקסימום</span>'}</div>`;
  }).join('');
  const D0 = career.decisions || { log: [] };
  const pend = D0.pending;
  const later = (career.effects || []).map((e) => {
    const src = (D0.log || []).find((x) => x.id === e.decisionId);
    const t = e.kind === 'wage' ? `${e.text}: ${money(e.amount)} בכל עונה, עוד ${e.seasonsLeft}` : e.kind === 'stadium' ? 'הרחבת האצטדיון בבנייה' : e.kind === 'promise' ? 'ההבטחה לשחקן: נבדק אחרי כמה משחקים' : e.kind === 'styleCheck' ? `הסגנון החדש: נבדק בעוד ${e.matches} משחקים` : e.kind === 'leave' ? 'שחקן שעוזב בסוף העונה' : e.kind === 'loanBack' ? 'שחקן בהשאלה, חוזר בעונה הבאה' : e.kind === 'prodigy' ? 'כישרון גדול יגיע לאקדמיה בעונה הבאה' : e.kind === 'expect' ? 'ההנהלה תבדוק את המקום בטבלה בסוף העונה' : e.kind === 'reinjure' || e.kind === 'note' ? 'מעקב אחרי שחקן שחזר מפציעה' : e.kind === 'mood' ? 'שחקן מאוכזב, יעבור לו בקרוב' : '';
    return t ? `<div class="obj"><i>⏳</i><span>${escapeHtml(t)}${src ? ` <span class="muted">(${escapeHtml(src.title)})</span>` : ''}</span></div>` : '';
  }).join('');
  const injured = club.players.filter((p) => p.injured);
  v.innerHTML = `<div class="cols-2"><div class="grid">
    ${pend ? decisionCard(pend) : ''}
    <div class="card club-id"><div class="row" style="gap:14px">${crestImg(club, 84)}<div><h2 style="margin:0;font-size:24px">${escapeHtml(club.name)}</h2><div class="muted">${escapeHtml(h.nickname || LEAGUES[club.league].name)}${h.city ? ` • ${escapeHtml(h.city)}` : ''}${h.founded ? ` • נוסד <bdi class="num">${h.founded}</bdi>` : ''}</div>${h.motto ? `<div style="margin-top:4px;font-style:italic">"${escapeHtml(h.motto)}"</div>` : ''}</div></div>
      <div class="row" style="margin-top:10px;flex-wrap:wrap;gap:12px"><span>🏟️ <b>${escapeHtml(venueOf(club).stadium)}</b> • <bdi class="num">${venueOf(club).capacity.toLocaleString('he-IL')}</bdi> מקומות</span><span>🎵 ${escapeHtml(ClubM.CHANTS[club.chant] || ClubM.CHANTS.song)}</span><span>🎟️ כ-<bdi class="num">${money(ClubM.gateIncome(career, club))}</bdi> לכל משחק בית</span></div>
      <div class="row" style="margin-top:10px;gap:12px">${kitSwatch(club.homeColor, club.homeShorts, 40)}${kitSwatch(club.awayColor, club.awayShorts, 40)}${club.thirdColor ? kitSwatch(club.thirdColor, club.thirdShorts, 40) : ''}<span class="sp"></span><label class="row" style="gap:6px;font-size:13px;font-weight:700">שלישית<input type="color" id="third-c" value="${club.thirdColor || '#111827'}" style="width:38px;height:30px;border:0;background:none;padding:0"><input type="color" id="third-s" value="${club.thirdShorts || '#facc15'}" style="width:38px;height:30px;border:0;background:none;padding:0"></label></div>
      <div class="row" style="margin-top:10px;gap:8px"><button class="btn btn-ghost btn-sm" id="crest-up">🛡️ ${hasPhoto('crest:' + club.name) ? 'החלפת הסמל' : 'העלאת סמל משלך'}</button>${hasPhoto('crest:' + club.name) ? '<button class="btn btn-ghost btn-sm" id="crest-rm">חזרה לסמל המצויר</button>' : ''}<span class="muted" style="font-size:12px">נשמר רק במכשיר הזה</span><input type="file" accept="image/*" class="hidden" id="crest-file"></div>
      ${Store.ownedOf('crest').length ? `<div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap"><b style="font-size:13px">סמלים מהחנות:</b>${Store.ownedOf('crest').map((id) => `<button class="kit-btn" data-screst="${id}" title="${escapeHtml(Store.ITEMS[id].name)}">${crestImg({ ...club, crest: Store.crestFor(id, club) }, 26)} ${escapeHtml(Store.ITEMS[id].name)}</button>`).join('')}${club.storeCrest ? '<button class="kit-btn" data-screst="orig">↩ הסמל המקורי</button>' : ''}</div>` : ''}
      ${(career.trophies || []).length ? `<div style="margin-top:10px">${career.trophies.map((t) => `<span class="chip y" style="margin:2px">🏆 ${escapeHtml(t.name)} • עונה <bdi class="num">${t.season}</bdi></span>`).join('')}</div>` : ''}</div>
    <div class="card"><h3>🏗️ מתקנים</h3>${lvRows(m.facilities, ClubM.FACILITIES)}</div>
    <div class="card"><h3>👥 צוות מקצועי</h3>${lvRows(m.staff, ClubM.STAFF)}</div>
  </div><div class="grid">
    <div class="card"><h3>🏛️ הנהלה וקהל</h3>${meterRow('אמון ההנהלה', career.board ?? 60, 'עולה כשעומדים ביעדים, ומשפיע על התקציב של העונה הבאה')}${meterRow('מצב רוח הקהל', career.fans ?? 60, 'עולה בניצחונות, ומשפיע על הכנסות הכרטיסים')}${meterRow('מוראל חדר ההלבשה', career.morale, '')}</div>
    ${injured.length ? `<div class="card"><h3>🩺 פצועים</h3>${injured.map((p) => `<div class="obj"><i>🤕</i><span>${escapeHtml(p.name)} <span class="muted">(${escapeHtml(p.pos)}, ${p.ovr})</span> • עוד <bdi class="num">${p.injured}</bdi> משחקים</span></div>`).join('')}</div>` : ''}
    <div class="card"><h3>⏳ מה עוד יקרה בעקבות ההחלטות</h3>${later || '<p class="muted" style="margin:0">אין כרגע תוצאות שממתינות.</p>'}</div>
    <div class="card"><h3>📜 ההחלטות שלך ומה יצא מהן</h3>${(D0.log || []).length ? D0.log.slice(0, 14).map((e) => `<div class="dec-log"><b>${e.icon} ${escapeHtml(e.title)}</b><span>בחרת: ${escapeHtml(e.choice)}${e.auto ? ' (נבחר אוטומטית)' : ''} <span class="muted">• עונה <bdi class="num">${e.season}</bdi>, ${escapeHtml(C.dayLabel(e.day))}</span></span><span>➜ ${escapeHtml(e.now)}</span>${e.outcome ? `<span class="dec-out">➜ ${escapeHtml(e.outcome)}</span>` : ''}</div>`).join('') : '<p class="muted" style="margin:0">ההחלטה הראשונה תגיע בימים הקרובים.</p>'}</div>
  </div></div>`;
  bindDecision(v);
  $$('[data-up]', v).forEach((b) => b.addEventListener('click', () => {
    const r = ClubM.upgrade(career, b.dataset.up);
    if (r.ok) { sfx('coin'); toast(`שודרג לרמה ${r.level}`, 'ok'); } else toast(r.reason === 'max' ? 'כבר ברמה הגבוהה' : 'אין מספיק תקציב', 'err');
    refresh();
  }));
  const cf = $('#crest-file', v);
  $('#crest-up', v).addEventListener('click', () => { cf.value = ''; cf.click(); });
  $$('[data-screst]', v).forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.screst;
    if (id === 'orig') { club.crest = club.origCrest || null; club.storeCrest = null; }
    else { if (!club.storeCrest) club.origCrest = club.crest || null; club.crest = Store.crestFor(id, club); club.storeCrest = id; }
    sfx('click'); save(); refresh();
  }));
  cf.addEventListener('change', async () => { const f = cf.files[0]; if (!f) return; try { setPhoto('crest:' + club.name, await cropImageFile(f)); toast('הסמל נשמר', 'ok'); renderShell(); } catch (e) { toast('לא הצלחתי לקרוא את התמונה', 'err'); } });
  const crm = $('#crest-rm', v); if (crm) crm.addEventListener('click', () => { setPhoto('crest:' + club.name, null); renderShell(); });
  const tc = $('#third-c', v), ts = $('#third-s', v);
  const setThird = () => { club.thirdColor = tc.value; club.thirdShorts = ts.value; refresh(); };
  tc.addEventListener('change', setThird); ts.addEventListener('change', setThird);
}

// ===================== הרכב =====================
let squadView = 'pitch';
let lineupFocus = null;
const lastTap = {};

// הפאנל השמאלי: המועדון, כוכבים, דירוג וכימיה
function clubPanelHtml(club, F) {
  const st = teamStrength(club);
  const s5 = Math.max(0.5, Math.min(5, Math.round(((st - 58) / 5.2) * 2) / 2));
  const lp = lineupPlayers(club);
  return `<aside class="sq-side sq-club">${crestImg(club, 54)}<b class="sq-name">${escapeHtml(club.name)}</b>
    <span class="pk-stars"><span class="pk-stars-bg">★★★★★</span><span class="pk-stars-fg" style="width:${s5 * 20}%">★★★★★</span></span>
    <div class="sq-kv"><span>דירוג</span><b class="num">${st.toFixed(0)}</b></div><div class="sq-kv"><span>כימיה</span><b class="num">${chemistry(club)}</b></div><div class="sq-kv"><span>מערך</span><b class="num">${escapeHtml(F.name)}</b></div>
    <div class="sq-mini">${lp.map((p) => `<div class="${p.id === lineupFocus ? 'on' : ''}"><span class="num">${escapeHtml(p.pos)}</span><i>${escapeHtml(p.name.split(' ').slice(-1)[0])}</i><b class="num">${p.ovr}</b></div>`).join('')}</div></aside>`;
}

// הפאנל הימני: השחקן שנבחר, עם התכונות שלו
function playerPanelHtml(club) {
  const p = club.players.find((x) => x.id === lineupFocus) || lineupPlayers(club)[0];
  if (!p) return '';
  lineupFocus = p.id;
  const labels = p.pos === 'GK' ? ['צלי', 'תפי', 'בעי', 'רפל', 'מהי', 'מיק'] : ['מהי', 'בעי', 'מסי', 'כדר', 'הגנ', 'פיז'];
  return `<aside class="sq-side sq-player"><div class="sq-pface">${portraitHtml(p, club.homeColor)}</div><b class="sq-name">${escapeHtml(p.name)}</b><span class="muted">${escapeHtml(POS_HE[p.pos] || p.pos)} • גיל <bdi class="num">${p.age}</bdi></span>
    <div class="sq-kv big"><span>דירוג</span><b class="num">${p.ovr}</b></div>
    <div class="sq-formbox">${formBadge(p)}<span>${escapeHtml(formOf(p).label)}${formOf(p).avg != null ? ` • <bdi class="num">${formOf(p).avg.toFixed(1)}</bdi>` : ''}</span></div>
    ${p.stats.map((x, i) => `<div class="sq-kv"><span>${labels[i]}</span><b class="num ${statTone(x)}">${x}</b></div>`).join('')}
    <div class="sq-kv"><span>כושר</span><b class="num">${Math.round(p.stamina ?? 100)}%</b></div>
    ${p.injured ? `<span class="chip r">🤕 עוד ${p.injured} משחקים</span>` : p.suspended ? '<span class="chip r">🟥 מושעה</span>' : ''}
    <div class="sq-actions"><button class="btn btn-ghost btn-sm" id="sq-full">כרטיס מלא</button><button class="btn btn-blue btn-sm" id="sq-swap">🔁 החלפה</button></div></aside>`;
}
function statTone(x) { return x >= 80 ? 'st-hi' : x >= 70 ? 'st-mid' : x >= 50 ? 'st-lo' : 'st-bad'; }
let squadSort = 'ovr';
function squadListHtml(club) {
  const inXI = new Set(club.lineup);
  const order = { GK: 0, RB: 1, CB: 2, LB: 3, CDM: 4, CM: 5, CAM: 6, RW: 7, LW: 8, ST: 9 };
  const list = club.players.slice().sort((a, b) => squadSort === 'pos' ? (order[a.pos] - order[b.pos]) || b.ovr - a.ovr : squadSort === 'age' ? a.age - b.age : squadSort === 'value' ? b.valueM - a.valueM : b.ovr - a.ovr);
  const th = (k, l) => `<th><button class="sq-sort ${squadSort === k ? 'on' : ''}" data-sqsort="${k}">${l}</button></th>`;
  return `<div class="scroll"><table class="tbl sq-tbl"><thead><tr><th></th><th style="text-align:start">שחקן</th>${th('pos', 'עמדה')}${th('ovr', 'דירוג')}${th('age', 'גיל')}${th('value', 'שווי')}<th>כושר</th><th title="ציונים ב-5 המשחקים האחרונים">ביצועים</th><th>מצב</th></tr></thead><tbody>
    ${list.map((p) => `<tr data-prow="${p.id}" class="${inXI.has(p.id) ? 'xi' : ''}"><td><span class="sq-face">${portraitHtml(p, club.homeColor)}</span></td><td style="text-align:start"><b>${escapeHtml(p.name)}</b> <span class="muted num">#${p.num || ''}</span></td><td><span class="chip">${escapeHtml(p.pos)}</span></td><td><b class="num sq-ovr ${cardTier(p)}">${p.ovr}</b></td><td class="num">${p.age}</td><td class="num">${money(p.valueM)}</td><td><div class="meter mini"><i style="width:${p.stamina ?? 100}%"></i></div></td><td>${formBadge(p)}</td><td>${p.injured ? '🤕' : p.suspended ? '🟥' : p.unhappy ? '😠' : inXI.has(p.id) ? '✅' : ''}</td></tr>`).join('')}
  </tbody></table></div>`;
}

// תכונות מפורטות: נגזרות מ-6 התכונות הראשיות, קבועות לכל שחקן
const SUBSTATS = [
  ['מהירות', ['האצה', 'מהירות שיא']],
  ['בעיטה', ['מיקום התקפי', 'סיום', 'עוצמת בעיטה', 'בעיטות מרחוק', 'וולה', 'פנדלים']],
  ['מסירה', ['ראיית משחק', 'הגבהות', 'בעיטות חופשיות', 'מסירה קצרה', 'מסירה ארוכה', 'סיבוב']],
  ['כדרור', ['זריזות', 'שיווי משקל', 'תגובה', 'שליטה בכדור', 'כדרור', 'קור רוח']],
  ['הגנה', ['חטיפות', 'נגיחה', 'מודעות הגנתית', 'תיקול', 'גלישה']],
  ['פיזיות', ['ניתור', 'סיבולת', 'כוח', 'אגרסיביות']],
];
const SUBSTATS_GK = [['צלילה', ['צלילה']], ['תפיסה', ['תפיסה']], ['בעיטה', ['בעיטה', 'מסירה ארוכה']], ['רפלקסים', ['רפלקסים', 'תגובה']], ['מהירות', ['האצה', 'מהירות שיא']], ['מיקום', ['מיקום', 'קור רוח']]];
function hashN(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function subStats(p) {
  const G = p.pos === 'GK' ? SUBSTATS_GK : SUBSTATS;
  return G.map(([g, subs], gi) => [g, p.stats[gi], subs.map((nm, si) => { const off = (hashN(p.name + nm) % 17) - 9; return [nm, clamp(p.stats[gi] + off + (si === 0 ? 2 : 0), 25, 99)]; })]);
}
const ALT_POS = { ST: ['ST', 'CF'], LW: ['LW', 'LM'], RW: ['RW', 'RM'], CAM: ['CAM', 'CM'], CM: ['CM', 'CDM'], CDM: ['CDM', 'CM'], CB: ['CB'], LB: ['LB', 'LWB'], RB: ['RB', 'RWB'], GK: ['GK'] };

// כרטיס שחקן מלא: הכרטיס, נתונים ותכונות מפורטות לפי קבוצות, ותמונה משלך
function openPlayerCard(p, club) {
  const labels = p.pos === 'GK' ? STAT_LABELS_GK : STAT_LABELS;
  const tier = cardTier(p);
  const h = hashN(p.name);
  const weak = 1 + (h % 5 === 0 ? 4 : (h >>> 3) % 4);
  const skill = clamp(Math.round((p.stats[3] - 50) / 10) + ((h >>> 6) % 2), 1, 5);
  const status = p.injured ? `🤕 פצוע עוד ${p.injured} משחקים` : p.suspended ? '🟥 מושעה למשחק הבא' : p.unhappy ? '😠 לא מרוצה' : '';
  const groups = subStats(p);
  const md = openModal(`<div class="pc2">
    <div class="pc2-left">
      <div class="pc2-card fut-big ${tier}">
        <div class="pc2-ovr">${p.ovr}<small>${escapeHtml(p.pos)}</small></div>
        <div class="pc2-face">${portraitHtml(p, club.homeColor)}</div>
        <div class="pc2-crest">${crestImg(club, 26)}</div>
        <div class="pc2-name">${escapeHtml(p.name.split(' ').slice(-1)[0])}</div>
        <div class="pc2-six">${p.stats.map((x, i) => `<span><i>${labels[i]}</i><b>${x}</b></span>`).join('')}</div>
      </div>
      <div class="pc2-value">💰 <bdi class="num">${money(p.valueM)}</bdi></div>
      <div class="pc2-chips"><span class="chip">רגל חלשה <bdi class="num">${weak}</bdi>★</span><span class="chip">מהלכים <bdi class="num">${skill}</bdi>★</span>${(ALT_POS[p.pos] || [p.pos]).map((x) => `<span class="chip b">${escapeHtml(x)}</span>`).join('')}</div>
      <div class="pc2-meta"><div><b class="num">${p.age}</b><span>גיל</span></div><div><b class="num">${p.pot || p.ovr}</b><span>פוטנציאל</span></div><div><b class="num">#${p.num || ''}</b><span>מספר</span></div></div>
      ${status ? `<div class="banner warn" style="padding:6px 10px;font-size:13px">${status}</div>` : ''}
      ${p.styles && p.styles.length ? `<div class="pc2-chips">${p.styles.map((st) => `<span class="chip y">${PLAYSTYLES[st]?.icon || ''} ${escapeHtml(PLAYSTYLES[st]?.name || st)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="pc2-right"><div class="pc2-head"><h2>${escapeHtml(p.name)}</h2><span class="muted">${escapeHtml(POS_HE[p.pos] || p.pos)} • ${escapeHtml(NATIONS[p.nation] || p.nation || '')} • ${escapeHtml(club.name)}</span></div>
      <div class="pc2-groups">${groups.map(([g, val, subs]) => `<div class="pc2-g"><div class="pc2-gh"><b>${escapeHtml(g)}</b><span class="num ${statTone(val)}">${val}</span></div>${subs.map(([n, x]) => `<div class="pc2-s"><span>${escapeHtml(n)}</span><b class="num ${statTone(x)}">${x}</b></div>`).join('')}</div>`).join('')}</div>
    </div>
    <div class="foot pc2-foot"><button class="btn btn-blue" data-ph="up">📷 ${hasPhoto(p.name) ? 'החלפת תמונה' : 'העלאת תמונה משלך'}</button>${hasPhoto(p.name) ? '<button class="btn btn-ghost" data-ph="rm">חזרה לדיוקן המצויר</button>' : ''}<span class="muted" style="font-size:12px">התמונה נשמרת רק במכשיר הזה</span><span class="sp"></span><button class="btn btn-primary" data-close>סגירה</button></div>
    <input type="file" accept="image/*" class="hidden" id="pc-file"></div>`, { cls: "modal-wide" });
  const fi = md.m.querySelector('#pc-file');
  md.m.querySelector('[data-ph=up]').addEventListener('click', () => { fi.value = ''; fi.click(); });
  fi.addEventListener('change', async () => { const f = fi.files[0]; if (!f) return; try { setPhoto(p.name, await cropImageFile(f)); toast('התמונה נשמרה', 'ok'); md.close(); refresh(); } catch (e) { toast('לא הצלחתי לקרוא את התמונה', 'err'); } });
  const rm = md.m.querySelector('[data-ph=rm]'); if (rm) rm.addEventListener('click', () => { setPhoto(p.name, null); md.close(); refresh(); });
}
function fut(p, club, { slotIdx = null, bench = false } = {}) {
  const tier = cardTier(p);
  const labels = p.pos === 'GK' ? STAT_LABELS_GK : STAT_LABELS;
  const stars = Math.max(1, Math.min(5, Math.round((p.ovr - 55) / 8)));
  const kitShirt = career.selectedKit === 'away' ? club.awayColor : career.selectedKit === 'third' && club.thirdColor ? club.thirdColor : club.homeColor;
  return `<div class="fut ${tier} ${lineupSel && lineupSel.id === p.id ? 'sel' : ''}" data-pid="${p.id}" ${slotIdx != null ? `data-slot="${slotIdx}"` : ''} title="${escapeHtml(p.name)} • ${escapeHtml(TIER_HE[tier])}">
    ${p.isUser ? '<span class="badge-u">אתה</span>' : ''}<span class="badge-form">${formBadge(p, { bar: false })}</span>${p.injured ? `<span class="badge-inj" title="פצוע עוד ${p.injured} משחקים">🤕 <bdi class="num">${p.injured}</bdi></span>` : ''}${p.unhappy ? '<span class="badge-mood" title="לא מרוצה">😠</span>' : ''}
    <div class="top"><div><div class="ovr">${p.ovr}</div><div class="pos">${p.pos}</div><div class="nat" title="${escapeHtml(NATIONS[p.nation] || p.nation || '')}">${escapeHtml(p.nation || '')}</div><div class="cr">${crestImg(club, 18)}</div></div></div>
    <div class="stars" aria-label="${stars} כוכבים">${'★'.repeat(stars)}</div>
    <div class="face">${portraitHtml(p, kitShirt)}</div>
    <button class="cam" data-cam="${p.id}" aria-label="העלאת תמונת פנים">📷</button><button class="pinfo" data-pinfo="${p.id}" aria-label="כרטיס השחקן">i</button>
    ${p.styles && p.styles.length ? `<div class="pstyle">${p.styles.map((s) => `<span title="${escapeHtml(PLAYSTYLES[s]?.name || '')}">${PLAYSTYLES[s]?.icon || ''}</span>`).join('')}</div>` : ''}
    <div style="grid-row:3"></div>
    <div class="nm">${escapeHtml(p.name.split(' ').slice(-1)[0])}</div>
    <div class="st">${p.stats.map((s, i) => `<span><b>${s}</b> ${labels[i]}</span>`).join('')}</div>
    <div class="stam"><i style="width:${p.stamina ?? 100}%;background:${(p.stamina ?? 100) < 60 ? '#f59e0b' : '#22c55e'}"></i></div>
  </div>`;
}

// מסך ההרכבים לפני המשחק: שתי הקבוצות, המערכים, המאמנים והאצטדיון
function miniPitch(club, F, flip) {
  const lp = lineupPlayers(club);
  return `<div class="mini-pitch ${flip ? 'flip' : ''}"><div class="half"></div><div class="circle"></div><div class="box t"></div><div class="box b"></div>
    ${lp.map((p, i) => { const [x, y] = F.xy[i] || [50, 50]; return `<div class="mp-dot" style="left:${flip ? 100 - x : x}%;top:${flip ? 100 - y : y}%"><span class="mp-num" style="background:${club.homeColor};color:${isLightHex(club.homeColor) ? '#0f172a' : '#fff'}">${p.num || ''}</span><span class="mp-nm">${escapeHtml(p.name.split(' ').slice(-1)[0])}</span></div>`; }).join('')}</div>`;
}
function isLightHex(h) { const c = (h || '#000').replace('#', ''); const n = parseInt(c.length === 3 ? c.split('').map((x) => x + x).join('') : c, 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) > 150; }
function preMatch(fx) {
  C.matchReady(career);
  const mine = C.squadOf(career), opp = career.clubs[fx.opponent];
  const home = fx.home ? mine : opp, away = fx.home ? opp : mine;
  const coach = (c) => (c === mine && career.mode === 'manager' ? career.name : c.coach || '');
  const ven = venueOf(home);
  const fc = WX.pickConditions(fx, mine.league);
  const side = (c) => { const F = formationOf(c.formation); return `<div class="pm-side"><div class="row" style="gap:8px">${crestImg(c, 40)}<div><b>${escapeHtml(c.name)}</b><div class="muted" style="font-size:12.5px">מערך <bdi class="num">${F.name}</bdi> • דירוג <bdi class="num">${teamStrength(c).toFixed(0)}</bdi> • 👔 ${escapeHtml(coach(c))}</div></div></div>${miniPitch(c, F, false)}</div>`; };
  const md = openModal(`<h2>📋 ההרכבים</h2><p class="muted" style="margin:0 0 10px;text-align:center">🏟️ ${escapeHtml(ven.stadium)} • <bdi class="num">${ven.capacity.toLocaleString('he-IL')}</bdi> מקומות • ${escapeHtml(fx.compLabel)}</p>
    <div class="pm-grid">${side(home)}${side(away)}</div>
    <div class="pm-wx"><span class="pm-fc">תחזית: ${WX.WEATHER_ICONS[fc.weather] || ''} ${WX.WEATHER[fc.weather]}, ${WX.TIMES[fc.time]}</span>
      <div class="pm-wx-row" role="group" aria-label="מזג אוויר">${WX.WEATHER_CHOICES.map(([k, l]) => `<button class="pm-chip ${(fx.weather || 'auto') === k ? 'on' : ''}" data-wx="${k}">${l}</button>`).join('')}</div>
      <div class="pm-wx-row" role="group" aria-label="שעת המשחק">${WX.TIME_CHOICES.map(([k, l]) => `<button class="pm-chip ${(fx.time || 'auto') === k ? 'on' : ''}" data-tm="${k}">${l}</button>`).join('')}</div></div>
    <div class="row" style="margin-top:12px;justify-content:center"><label class="f" style="width:auto">⏱ אורך המשחק<select id="pm-len">${[['quick', 'דקה וחצי'], ['m3', '3 דקות'], ['normal', '4 דקות'], ['m5', '5 דקות'], ['long', '8 דקות'], ['m10', '10 דקות']].map(([k, l]) => `<option value="${k}" ${(career.matchLen || hooks.matchLen || 'quick') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>${career.mode === 'manager' ? '<button class="btn btn-ghost" data-pm="edit">✏️ שנה הרכב וטקטיקה</button>' : ''}<button class="btn btn-primary btn-lg" data-pm="go">▶ יוצאים למגרש</button></div>`, { cls: 'modal-wide' });
  const go = md.m.querySelector('[data-pm=go]'); go.onclick = () => { career.matchLen = md.m.querySelector('#pm-len').value; fx.matchLen = career.matchLen; save(); md.close(); hooks.playMatch && hooks.playMatch(fx); };
  md.m.querySelectorAll('[data-wx]').forEach((b) => (b.onclick = () => { fx.weather = b.dataset.wx; md.m.querySelectorAll('[data-wx]').forEach((x) => x.classList.toggle('on', x === b)); }));
  md.m.querySelectorAll('[data-tm]').forEach((b) => (b.onclick = () => { fx.time = b.dataset.tm; md.m.querySelectorAll('[data-tm]').forEach((x) => x.classList.toggle('on', x === b)); }));
  const ed = md.m.querySelector('[data-pm=edit]'); if (ed) ed.onclick = () => { md.close(); career.activeTab = 'm_lineup'; lineupSel = null; renderShell(); };
  setTimeout(() => go.focus(), 30);
}

function chemistry(club) {
  const lp = lineupPlayers(club);
  let links = 0;
  for (let i = 0; i < lp.length; i++) for (let j = i + 1; j < lp.length; j++) if (lp[i].nation === lp[j].nation) links++;
  const FS = formationOf(club.formation).slots;
  const posOk = lp.filter((p, i) => p.pos === FS[i] || (FS[i] === 'CM' && ['CDM', 'CAM'].includes(p.pos)) || (['CDM', 'CAM'].includes(FS[i]) && p.pos === 'CM')).length;
  return clamp(Math.round(62 + posOk * 2.4 + Math.min(10, links * 0.6)), 40, 100);
}

function viewLineup(v) {
  const club = C.squadOf(career);
  const lp = lineupPlayers(club);
  const bench = club.players.filter((p) => !club.lineup.includes(p.id)).sort((a, b) => b.ovr - a.ovr);
  const avg = teamStrength(club).toFixed(1);
  const locked = career.mode === 'player';
  const F = formationOf(club.formation);
  const tac = club.tactics || { pressure: 1, line: 0 };
  v.innerHTML = `<div class="card">
    ${locked ? '' : `<div class="form-pick"><b>מערך</b><div class="opt-row">${FORMATION_KEYS.map((k) => `<button class="opt ${F === FORMATIONS[k] ? 'on' : ''}" data-form="${k}" title="${escapeHtml(FORMATION_HINT[k] || '')}"><bdi class="num">${FORMATIONS[k].name}</bdi></button>`).join('')}</div>
      <span></span><span class="muted" style="font-size:12.5px">${escapeHtml(FORMATION_HINT[club.formation || '433'] || '')}</span>
      <b>סגנון</b><div class="opt-row">${Object.entries(STYLES).map(([k, s]) => `<button class="opt ${(tac.style || 'balanced') === k ? 'on' : ''}" data-tst="${k}">${escapeHtml(s.name)}</button>`).join('')}</div>
      <b>לחץ</b><div class="opt-row">${[[0.7, 'נמוך'], [1, 'רגיל'], [1.3, 'גבוה']].map(([x, l]) => `<button class="opt ${tac.pressure === x ? 'on' : ''}" data-tpr="${x}">${l}</button>`).join('')}</div>
      <b>קו הגנה</b><div class="opt-row">${[[-1, 'נמוך'], [0, 'רגיל'], [1, 'גבוה']].map(([x, l]) => `<button class="opt ${tac.line === x ? 'on' : ''}" data-tln="${x}">${l}</button>`).join('')}</div>
      <button class="btn btn-ghost btn-sm" id="btn-auto">✨ הרכב אוטומטי</button></div>`}
    <div class="lineup-top"><span class="chip g">מערך <bdi class="num">${F.name}</bdi></span><span class="chip b">דירוג ממוצע <bdi class="num">${avg}</bdi></span><span class="chip y">כימיה <bdi class="num">${chemistry(club)}</bdi></span>${(() => { const t = lp.filter((p) => (p.stamina ?? 100) < 60).length; return t ? `<span class="chip r" title="שחקנים עייפים רצים לאט יותר ונפצעים יותר">😮‍💨 <bdi class="num">${t}</bdi> עייפים בהרכב</span>` : ''; })()}<span class="sp"></span>
      <button class="kit-btn ${career.selectedKit === 'home' ? 'selected' : ''}" data-kit="home">${kitSwatch(club.homeColor, club.homeShorts, 24)} בית</button>
      <button class="kit-btn ${career.selectedKit === 'away' ? 'selected' : ''}" data-kit="away">${kitSwatch(club.awayColor, club.awayShorts, 24)} חוץ</button></div>
    <p class="muted" style="margin:0 0 10px;font-size:13.5px">${locked ? '🔒 בקריירת שחקן ההרכב נקבע על ידי המאמן.' : 'לחיצה כפולה על שחקן ואז לחיצה כפולה על שחקן אחר מחליפה ביניהם (גם מהספסל). 📷 מעלה תמונת פנים.'}</p>
    <div class="sq-toggle"><button class="opt ${squadView === 'pitch' ? 'on' : ''}" data-sqv="pitch">⚽ מגרש</button><button class="opt ${squadView === 'list' ? 'on' : ''}" data-sqv="list">📋 כל הסגל</button></div>
    ${squadView === 'list' ? squadListHtml(club) : `<div class="sq-stage">${clubPanelHtml(club, F)}<div class="sq-pitchwrap"><div class="pitch2d persp"><div class="lines"></div><div class="half"></div><div class="circle"></div><div class="box t"></div><div class="box b"></div>
      ${lp.map((p, i) => `<div class="slot" style="left:${F.xy[i][0]}%;top:${F.xy[i][1]}%">${fut(p, club, { slotIdx: i })}<span class="slot-pos ${p.pos !== F.slots[i] ? 'off' : ''}" title="עמדה במערך">${escapeHtml(F.slots[i])}${p.pos === F.slots[i] ? ' +' : ''}</span></div>`).join('')}
    </div><div class="sq-form">${escapeHtml(F.name)}</div></div>${playerPanelHtml(club)}</div>`}</div>
    <div class="card sq-benchcard" style="margin-top:14px"><h3>🪑 ספסל ומחליפים <span class="muted" style="font-size:13px">(<bdi class="num">${bench.length}</bdi>)</span></h3><div class="bench sq-bench">${bench.map((p) => fut(p, club, { bench: true })).join('')}</div></div>
    <input type="file" accept="image/*" id="photo-in" class="hidden">`;
  $$('[data-kit]', v).forEach((b) => b.addEventListener('click', () => { career.selectedKit = b.dataset.kit; refresh(); }));
  $$('[data-form]', v).forEach((b) => b.addEventListener('click', () => { if (C.setFormation(career, b.dataset.form)) { sfx('click'); toast(`המערך שונה ל-${FORMATIONS[b.dataset.form].name}`, 'ok'); save(); refresh(); } }));
  $$('[data-tst]', v).forEach((b) => b.addEventListener('click', () => { const s = STYLES[b.dataset.tst]; C.setTactics(career, { style: b.dataset.tst, pressure: s.pressure, line: s.line }); sfx('click'); save(); refresh(); }));
  $$('[data-tpr]', v).forEach((b) => b.addEventListener('click', () => { C.setTactics(career, { pressure: +b.dataset.tpr }); save(); refresh(); }));
  $$('[data-tln]', v).forEach((b) => b.addEventListener('click', () => { C.setTactics(career, { line: +b.dataset.tln }); save(); refresh(); }));
  const ab = $('#btn-auto', v); if (ab) ab.addEventListener('click', () => { C.autoLineup(career); sfx('coin'); toast('נבחר ההרכב הטוב ביותר למערך', 'ok'); save(); refresh(); });
  const fileIn = $('#photo-in', v);
  let photoTarget = null;
  $$('[data-cam]', v).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); photoTarget = club.players.find((p) => p.id === b.dataset.cam); fileIn.value = ''; fileIn.click(); }));
  $$('[data-pinfo]', v).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); const pl = club.players.find((p) => p.id === b.dataset.pinfo); if (pl) openPlayerCard(pl, club); }));
  $$('[data-sqv]', v).forEach((b) => b.addEventListener('click', () => { squadView = b.dataset.sqv; sfx('click'); renderView(); }));
  $$('[data-sqsort]', v).forEach((b) => b.addEventListener('click', () => { squadSort = b.dataset.sqsort; renderView(); }));
  $$('[data-prow]', v).forEach((r) => r.addEventListener('click', () => { const pl = club.players.find((p) => p.id === r.dataset.prow); if (pl) openPlayerCard(pl, club); }));
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0];
    if (!f || !photoTarget) return;
    try { const url = await cropImageFile(f); setPhoto(photoTarget.name, url); toast('התמונה נשמרה', 'ok'); refresh(); } catch (e) { toast('לא הצלחתי לקרוא את התמונה', 'err'); }
  });
  const sw = $('#sq-swap', v); if (sw) sw.addEventListener('click', () => { if (locked) { toast('בקריירת שחקן ההרכב נעול', 'err'); return; } lineupSel = { id: lineupFocus }; sfx('click'); toast('עכשיו בחר את השחקן שייכנס במקומו', 'info'); refresh(); });
  const fc = $('#sq-full', v); if (fc) fc.addEventListener('click', () => { const pl = club.players.find((p) => p.id === lineupFocus); if (pl) openPlayerCard(pl, club); });
  // נגיעה אחת מציגה את השחקן. אחרי "החלפה", נגיעה בשחקן אחר מחליפה. גם לחיצה כפולה מחליפה
  $$('.fut', v).forEach((card) => card.addEventListener('click', (e) => {
    if (e.target.closest('.cam') || e.target.closest('.pinfo')) return;
    const id = card.dataset.pid;
    const now = performance.now();
    const isDouble = lastTap[id] && now - lastTap[id] < 380;
    lastTap[id] = now;
    if (!isDouble && !(lineupSel && lineupSel.id !== id)) { if (lineupFocus !== id) { lineupFocus = id; sfx('click'); renderView(); } return; }
    if (locked) { toast('בקריירת שחקן ההרכב נעול', 'err'); return; }
    if (!lineupSel) { lineupSel = { id }; sfx('click'); refresh(); return; }
    if (lineupSel.id === id) { lineupSel = null; refresh(); return; }
    const a = lineupSel.id, b = id;
    const ia = club.lineup.indexOf(a), ib = club.lineup.indexOf(b);
    if (ia >= 0 && ib >= 0) { club.lineup[ia] = b; club.lineup[ib] = a; }
    else if (ia >= 0) club.lineup[ia] = b;
    else if (ib >= 0) club.lineup[ib] = a;
    else { lineupSel = { id }; refresh(); return; }
    lineupSel = null; sfx('coin'); toast('השחקנים הוחלפו', 'ok'); refresh();
  }));
}

// ===================== טבלאות =====================
function viewLeague(v) {
  const views = [...LEAGUE_KEYS.map((k) => [k, LEAGUES[k].short]), ['ucl', 'גביע האלופות'], ...(career.brackets.ecl ? [['ecl', 'הגביע היבשתי']] : []), ['cwc', 'מונדיאל המועדונים']];
  if (!views.some((x) => x[0] === leagueView)) leagueView = career.league;
  let body = '';
  if (LEAGUES[leagueView]) {
    const rows = C.sortedTable(career, leagueView);
    body = `<div class="scroll"><table class="tbl"><thead><tr><th>#</th><th style="text-align:start">מועדון</th><th>מש׳</th><th>נ׳</th><th>ת׳</th><th>ה׳</th><th class="hide-sm">שערים</th><th>הפרש</th><th>נק׳</th></tr></thead><tbody>${rows.map((r, i) => {
      const c = career.clubs[r.name];
      return `<tr class="${r.name === career.club ? 'mine' : ''} ${i < 3 ? 'zone-ucl' : ''}"><td><bdi class="num">${i + 1}</bdi></td><td class="tname"><span class="t">${crestImg(c, 24)}${escapeHtml(r.name)}</span></td><td><bdi class="num">${r.p}</bdi></td><td><bdi class="num">${r.w}</bdi></td><td><bdi class="num">${r.d}</bdi></td><td><bdi class="num">${r.l}</bdi></td><td class="hide-sm"><bdi class="num">${r.gf}:${r.ga}</bdi></td><td><bdi class="num">${r.gd > 0 ? '+' : ''}${r.gd}</bdi></td><td><bdi class="num" style="font-weight:900">${r.pts}</bdi></td></tr>`;
    }).join('')}</tbody></table></div>`;
  } else {
    const b = career.brackets[leagueView];
    body = `${b.champion ? `<div class="champ" style="margin-bottom:12px">${crestImg(career.clubs[b.champion], 32)} 🏆 האלופה: ${escapeHtml(b.champion)}</div>` : ''}
      <div class="bracket">${b.rounds.map((round, ri) => `<div class="b-col"><h4>${C.ROUND_HE[ri]} • ${escapeHtml(C.dayLabel(b.days[ri]))}</h4>${(round.length ? round : Array.from({ length: 8 >> ri }, () => null)).map((t) => tieHtml(t)).join('')}</div>`).join('')}</div>`;
  }
  const canNew = !C.nextFixture(career);
  v.innerHTML = `<div class="card"><div class="subtabs">${views.map(([k, l]) => `<button class="btn btn-sm ${leagueView === k ? (k === 'ucl' ? 'btn-blue' : k === 'cwc' ? 'btn-gold' : k === 'ecl' ? 'btn-orange' : 'btn-primary') : 'btn-ghost'}" data-lv="${k}">${escapeHtml(l)}</button>`).join('')}<span class="sp"></span><button class="btn btn-gold btn-sm" id="btn-ns" ${canNew ? '' : 'disabled'} title="${canNew ? '' : 'זמין כשכל המשחקים שלך בעונה שוחקו'}">🌟 עונה חדשה</button></div>
    <h3>${LEAGUES[leagueView] ? escapeHtml(LEAGUES[leagueView].name) : escapeHtml(career.brackets[leagueView].label)}</h3>${body}</div>`;
  $$('[data-lv]', v).forEach((b) => b.addEventListener('click', () => { leagueView = b.dataset.lv; career.tableView = leagueView; sfx('click'); renderView(); }));
  const ns = $('#btn-ns', v); if (ns) ns.addEventListener('click', doNewSeason);
}

function tieHtml(t) {
  if (!t) return `<div class="tie tbd"><div class="tm"><span></span><span class="muted">טרם נקבע</span><span></span></div><div class="tm"><span></span><span class="muted">טרם נקבע</span><span></span></div></div>`;
  const row = (name, score, pen) => {
    const c = career.clubs[name];
    return `<div class="tm ${t.winner === name ? 'win' : ''} ${name === career.club ? 'mine' : ''}">${c ? crestImg(c, 20) : '<span></span>'}<span>${escapeHtml(name)}</span><bdi class="num">${score == null ? '' : score}${pen != null ? ` (${pen})` : ''}</bdi></div>`;
  };
  return `<div class="tie">${row(t.h, t.hs, t.pens ? t.pens[0] : null)}${row(t.a, t.as, t.pens ? t.pens[1] : null)}</div>`;
}

// ===================== לוח שנה =====================
// מחזורי הליגה עם תוצאות וטבלה חיה, מתחת ללוח השנה
let roundView = null;
function roundsHtml() {
  const lk = career.league;
  const sch = career.schedule[lk] || [];
  if (!sch.length) return '';
  const curIdx = Math.max(0, sch.findIndex((rd) => rd.matches.some((m) => m.hs == null)));
  const done = sch.every((rd) => rd.matches.every((m) => m.hs != null));
  if (roundView == null || roundView >= sch.length) roundView = done ? sch.length - 1 : curIdx;
  const rd = sch[roundView];
  const tbl = C.sortedTable(career, lk);
  const po = career.playoff && career.playoff[lk];
  const totalFor = (name) => sch.filter((x) => x.matches.some((m) => m.h === name || m.a === name)).length;
  const label = rd.po ? `פלייאוף • מחזור ${rd.rd || roundView + 1}` : `מחזור ${rd.rd || roundView + 1}`;
  const matches = rd.matches.map((m) => {
    const mine = m.h === career.club || m.a === career.club;
    return `<div class="rd-m ${mine ? 'mine' : ''}">${m.po ? `<span class="chip ${m.po === 'top' ? 'y' : ''}" style="font-size:10.5px">${m.po === 'top' ? 'עליון' : 'תחתון'}</span>` : ''}<span class="t h">${escapeHtml(m.h)}</span>${crestImg(career.clubs[m.h], 22)}<b class="num">${m.hs != null ? `${m.hs} - ${m.as}` : '—'}</b>${crestImg(career.clubs[m.a], 22)}<span class="t a">${escapeHtml(m.a)}</span></div>`;
  }).join('');
  const rows = tbl.map((r, i) => `${po && i === po.top.length ? '<tr class="sep"><td colspan="5">פלייאוף תחתון</td></tr>' : ''}<tr class="${r.name === career.club ? 'me' : ''}"><td class="num">${i + 1}</td><td>${escapeHtml(r.name)}</td><td class="num">${r.p}/${totalFor(r.name)}</td><td class="num">${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="num"><b>${r.pts}</b></td></tr>`).join('');
  return `<div class="cols-2" style="margin-top:12px"><div class="card"><div class="cal-head"><button class="btn btn-ghost btn-sm" id="rd-prev" ${roundView === 0 ? 'disabled' : ''}>→</button><h3>${escapeHtml(label)} <span class="muted" style="font-size:13px">• ${escapeHtml(C.dayLabel(rd.day))}</span></h3><button class="btn btn-ghost btn-sm" id="rd-next" ${roundView >= sch.length - 1 ? 'disabled' : ''}>←</button></div>
    <div class="rd-list">${matches}</div><p class="muted" style="font-size:12.5px;margin:8px 0 0">${escapeHtml(LEAGUES[lk].name)}: <bdi class="num">${sch.length}</bdi> מחזורים${C.PLAYOFF_LEAGUES[lk] ? (po ? '' : ', ואחרי 26 מחזורים הליגה מתפצלת לפלייאוף עליון ותחתון') : ''}.</p></div>
    <div class="card"><h3>${done ? `🏆 ${escapeHtml(tbl[0].name)} אלופת ${escapeHtml(LEAGUES[lk].name)}!` : '📊 הטבלה עכשיו'}</h3><table class="tbl mini-tbl"><thead><tr><th>#</th><th>קבוצה</th><th>מש׳</th><th>הפרש</th><th>נק׳</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function viewCalendar(v) {
  const m = career.calendarMonthIdx;
  const first = C.firstDayOfMonth(m);
  const n = C.daysInMonth(m);
  const offset = C.weekdayOf(first);
  const fxByDay = {};
  career.fixtures.forEach((f) => { fxByDay[f.day] = f; });
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<div class="cday empty"></div>');
  for (let d = 0; d < n; d++) {
    const day = first + d;
    const f = fxByDay[day];
    const cls = ['cday'];
    if (f) cls.push(COMPS[f.comp].cls);
    if (day === career.day) cls.push('today');
    if (day < career.day) cls.push('past');
    let ev = '';
    if (f) ev = `<span class="ev">${f.home ? '🏠' : '✈️'} ${escapeHtml(f.opponent)}</span>${f.score ? `<span class="sc num">${escapeHtml(f.score)}</span>` : ''}`;
    cells.push(`<div class="${cls.join(' ')}" ${f ? `data-fday="${day}"` : ''}><span class="d">${d + 1}</span>${ev}</div>`);
  }
  v.innerHTML = `<div class="card"><div class="cal-head"><button class="btn btn-ghost btn-sm" id="cal-prev" ${m === 0 ? 'disabled' : ''}>→ חודש קודם</button><h3>${C.MONTHS_HE[m]} <bdi class="num">${C.YEAR}</bdi></h3><button class="btn btn-ghost btn-sm" id="cal-next" ${m === 11 ? 'disabled' : ''}>חודש הבא ←</button><span class="sp"></span><button class="btn btn-ghost btn-sm" id="cal-day">+יום</button><button class="btn btn-blue btn-sm" id="cal-jump">⏭ קפוץ למשחק הבא</button></div>
    <div class="cal">${C.DAYS_HE.map((d) => `<div class="dn">${d}</div>`).join('')}${cells.join('')}</div>
    <div class="legend"><span><i style="background:#22c55e"></i>היום</span><span><i style="background:#2563eb"></i>ליגה</span><span><i style="background:#38bdf8;box-shadow:0 0 8px #38bdf8"></i>גביע האלופות</span><span><i style="background:#fb923c"></i>הגביע היבשתי</span><span><i style="background:#facc15"></i>מונדיאל המועדונים</span><span>📍 ${escapeHtml(C.windowLabel(career.day))}</span></div></div>`;
  v.insertAdjacentHTML('beforeend', roundsHtml());
  const rp = $('#rd-prev', v), rn = $('#rd-next', v);
  if (rp) rp.addEventListener('click', () => { roundView = Math.max(0, roundView - 1); renderView(); });
  if (rn) rn.addEventListener('click', () => { roundView = roundView + 1; renderView(); });
  $('#cal-prev', v).addEventListener('click', () => { career.calendarMonthIdx = Math.max(0, m - 1); renderView(); });
  $('#cal-next', v).addEventListener('click', () => { career.calendarMonthIdx = Math.min(11, m + 1); renderView(); });
  $('#cal-day', v).addEventListener('click', () => { const r = C.advanceDay(career); if (!r.ok) toast(r.reason === 'match' ? 'יש משחק היום. עבור ללשונית המשחק.' : 'העונה הסתיימה', 'err'); refresh(); });
  $('#cal-jump', v).addEventListener('click', () => { C.jumpToNextMatch(career); refresh(); });
  $$('[data-fday]', v).forEach((c) => c.addEventListener('click', () => { const f = fxByDay[+c.dataset.fday]; toast(`${f.compLabel}: ${f.home ? 'בית' : 'חוץ'} מול ${f.opponent}${f.score ? ' • ' + f.score : ''}`); }));
}

// ===================== שוק =====================
function prow(p, extra, clubName) {
  const tier = cardTier(p);
  return `<div class="prow"><div class="av">${portraitHtml(p)}</div><div><div class="nm">${escapeHtml(p.name)} ${p.onLoan ? '<span class="chip o">בהשאלה</span>' : ''}${p.youth ? '<span class="chip g">נוער</span>' : ''}</div><div class="meta"><span>${escapeHtml(POS_HE[p.pos] || p.pos)}</span><span>גיל <bdi class="num">${p.age}</bdi></span><span>${escapeHtml(NATIONS[p.nation] || '')}</span>${clubName ? `<span>${escapeHtml(clubName)}</span>` : ''}<span>שווי <bdi class="num">${money(p.valueM)}</bdi></span><span>פוט׳ <bdi class="num">${p.pot}</bdi></span>${(p.styles || []).map((s) => `<span class="chip y" style="padding:0 7px">${escapeHtml(PLAYSTYLES[s]?.name || '')}</span>`).join('')}</div></div><div class="ovr-badge ${tier}">${p.ovr}</div><div>${extra}</div></div>`;
}

function viewMarket(v) {
  const open = C.transferWindowOpen(career.day);
  const club = C.squadOf(career);
  const sub = marketState.sub;
  let list = [];
  if (sub === 'market') list = C.allMarketPlayers(career).map(({ p, club: cn }) => ({ p, cn }));
  else if (sub === 'squad') list = club.players.filter((p) => !p.isUser).map((p) => ({ p, cn: null }));
  else if (sub === 'free') list = career.freeAgents.map((p) => ({ p, cn: 'שחקן חופשי' }));
  else if (sub === 'loans') list = club.players.filter((p) => p.onLoan).map((p) => ({ p, cn: null }));
  const q = marketState.q.trim();
  if (q) list = list.filter(({ p, cn }) => p.name.includes(q) || (cn || '').includes(q));
  if (marketState.pos) list = list.filter(({ p }) => p.pos === marketState.pos);
  list.sort((a, b) => b.p.ovr - a.p.ovr);
  const total = list.length;
  list = list.slice(0, 60);
  const btn = ({ p, cn }) => {
    if (sub === 'market') return `<button class="btn btn-blue btn-sm" data-buy="${p.id}" data-from="${escapeHtml(cn)}" ${open ? '' : 'disabled'}>קנה</button>`;
    if (sub === 'squad') return `<button class="btn btn-gold btn-sm" data-sell="${p.id}" ${open && club.players.length > 11 ? '' : 'disabled'}>מכור</button>`;
    if (sub === 'free') return `<button class="btn btn-primary btn-sm" data-free="${p.id}">החתם</button>`;
    if (sub === 'loans') { const l = career.loans.find((x) => x.id === p.id); return `<button class="btn btn-gold btn-sm" data-opt="${p.id}">מימוש אופציה <bdi class="num">${money(l ? l.optionM : 0)}</bdi></button>`; }
    return '';
  };
  v.innerHTML = `<div class="grid">
    ${(() => { const dl = C.daysToDeadline(career.day); return dl != null && dl <= 3 ? `<div class="banner deadline">⏰ ${dl === 0 ? 'היום יום הסגירה של החלון! אחרי היום אי אפשר לקנות או למכור עד החלון הבא' : `החלון נסגר בעוד <bdi class="num">${dl}</bdi> ימים`}</div>` : ''; })()}
    <div class="banner ${open ? 'ok' : 'warn'}">${open ? '🟢' : '🔒'} ${escapeHtml(C.windowLabel(career.day))}. ${open ? '' : 'שחקנים חופשיים אפשר להחתים בכל זמן.'}<span class="sp"></span><span>תקציב: <b><bdi class="num">${money(career.budgetM)}</bdi></b> • סגל: <b><bdi class="num">${club.players.length}</bdi></b> שחקנים</span></div>
    <div class="card"><div class="subtabs">${[['market', '🌍 שוק עולמי'], ['squad', '📤 מכירת שחקנים'], ['free', '🆓 שחקנים חופשיים'], ['loans', '🔁 השאלות']].map(([k, l]) => `<button class="btn btn-sm ${sub === k ? 'btn-primary' : 'btn-ghost'}" data-sub="${k}">${l}</button>`).join('')}</div>
    <div class="filters"><input type="text" id="mk-q" placeholder="חיפוש חופשי לפי שם או מועדון" value="${escapeHtml(marketState.q)}"><select id="mk-pos"><option value="">כל העמדות</option>${POSITIONS.map((p) => `<option value="${p}" ${marketState.pos === p ? 'selected' : ''}>${POS_HE[p]} (${p})</option>`).join('')}</select><span class="muted" style="align-self:center;font-size:13px"><bdi class="num">${total}</bdi> תוצאות</span></div>
    ${sub === 'squad' ? '<p class="muted" style="margin-top:0;font-size:13px">חייבים להשאיר לפחות 11 שחקנים בסגל.</p>' : ''}
    <div class="plist">${list.length ? list.map((x) => prow(x.p, btn(x), x.cn)).join('') : '<p class="muted">לא נמצאו שחקנים.</p>'}</div></div>
    ${(career.transferLog || []).length ? `<div class="card"><h3>🔁 העברות אחרונות בעולם</h3><div class="tlog">${career.transferLog.slice(0, 12).map((t) => `<div class="tl-row ${t.deadline ? 'dl' : ''}"><span class="muted num">${escapeHtml(C.dayLabel(t.day))}</span><b>${escapeHtml(t.name)}</b><span class="chip">${escapeHtml(t.pos)} <bdi class="num">${t.ovr}</bdi></span><span>${escapeHtml(t.from)} ← ${escapeHtml(t.to)}</span><bdi class="num">${money(t.fee)}</bdi></div>`).join('')}</div></div>` : ''}</div>`;
  $$('[data-sub]', v).forEach((b) => b.addEventListener('click', () => { marketState.sub = b.dataset.sub; renderView(); }));
  const qi = $('#mk-q', v);
  qi.addEventListener('input', () => { marketState.q = qi.value; const pos = qi.selectionStart; renderView(); const n = $('#mk-q'); n.focus(); n.setSelectionRange(pos, pos); });
  $('#mk-pos', v).addEventListener('change', (e) => { marketState.pos = e.target.value; renderView(); });
  const done = () => refresh();
  $$('[data-buy]', v).forEach((b) => b.addEventListener('click', () => {
    const from = b.dataset.from;
    const p = from === 'סקאוטינג' ? career.scoutPool.find((x) => x.id === b.dataset.buy) : career.clubs[from].players.find((x) => x.id === b.dataset.buy);
    openNegotiation(career, { kind: 'buy', player: p, fromClub: from, onDone: done });
  }));
  $$('[data-sell]', v).forEach((b) => b.addEventListener('click', () => openNegotiation(career, { kind: 'sell', player: club.players.find((x) => x.id === b.dataset.sell), onDone: done })));
  $$('[data-free]', v).forEach((b) => b.addEventListener('click', () => openNegotiation(career, { kind: 'free', player: career.freeAgents.find((x) => x.id === b.dataset.free), onDone: done })));
  $$('[data-opt]', v).forEach((b) => b.addEventListener('click', () => { const r = C.exerciseLoanOption(career, b.dataset.opt); toast(r.ok ? 'האופציה מומשה, השחקן שלך לצמיתות' : 'אין מספיק תקציב', r.ok ? 'ok' : 'err'); refresh(); }));
}

// ===================== הצעות =====================
function viewOffers(v) {
  const c = career.playerContract;
  const offers = career.playerOffers;
  v.innerHTML = `<div class="cols-2"><div class="grid"><div class="card"><h3>📝 החוזה הפעיל</h3><div class="pcard-data"><span>מועדון</span><b>${escapeHtml(c.club)}</b><span>שכר שנתי</span><b><bdi class="num">${money(c.salaryM)}</bdi></b><span>שנים שנותרו</span><b><bdi class="num">${c.yearsLeft}</bdi></b><span>שכר שבועי</span><b><bdi class="num">€${Math.round((c.salaryM / 52) * 1000)}K</bdi></b></div></div>
    <div class="card"><h3>📩 הצעות מקבוצות</h3>${offers.length ? offers.map((o) => {
      const cl = career.clubs[o.club];
      return `<div class="offer ${o.declined ? 'declined' : ''}" style="margin-bottom:10px"><div class="row">${crestImg(cl, 44)}<div><b style="font-size:16px">${escapeHtml(o.club)}</b><div class="muted" style="font-size:12.5px">${escapeHtml(LEAGUES[cl.league].name)} • המאמן ${escapeHtml(o.coach)}</div></div><span class="sp"></span>${o.declined ? '<span class="chip r">נדחתה</span>' : '<span class="chip b">חדשה</span>'}</div>
        <div class="quote">“${escapeHtml(o.message)}”</div>
        <div class="row"><span class="chip g">שכר <bdi class="num">${money(o.salaryM)}</bdi> לשנה</span><span class="chip y">חוזה ל-<bdi class="num">${o.years}</bdi> שנים</span></div>
        ${o.declined ? '' : `<div class="row"><button class="btn btn-blue btn-sm" data-neg="${o.id}">🤝 משא ומתן</button><button class="btn btn-danger btn-sm" data-dec="${o.id}">דחייה</button></div>`}</div>`;
    }).join('') : '<p class="muted">אין הצעות כרגע. משחקים טובים והעלאת הכושר מעל 70% יביאו הצעות מקבוצות עילית.</p>'}</div></div>
    <div class="grid"><div class="card"><h3>💡 איך מקבלים הצעות?</h3><p class="muted" style="margin:0">ניצחונות מעלים את הכושר ב-10 עד 18 נקודות, תיקו מוסיף נקודה והפסד מוריד 12. כשהכושר גבוה, קבוצות גדולות מתחילות להתעניין.</p></div></div></div>`;
  $$('[data-neg]', v).forEach((b) => b.addEventListener('click', () => {
    const o = career.playerOffers.find((x) => x.id === b.dataset.neg);
    openNegotiation(career, { kind: 'move', player: me(), offer: o, onDone: (ok) => { if (ok) { hooks.remount && hooks.remount(); } else refresh(); } });
  }));
  $$('[data-dec]', v).forEach((b) => b.addEventListener('click', () => { const o = career.playerOffers.find((x) => x.id === b.dataset.dec); o.declined = true; toast('ההצעה נדחתה'); refresh(); }));
}

// ===================== אקדמיה =====================
function viewAcademy(v) {
  const club = C.squadOf(career);
  v.innerHTML = `<div class="card"><h3>🌱 אקדמיית הנוער</h3><p class="muted" style="margin-top:0">כל אימון עולה <bdi class="num">€1M</bdi> ומעלה את הדירוג בנקודה עד הפוטנציאל. קידום מעביר את השחקן לסגל הבוגר כקלף פרומו נוער.</p>
    <div class="plist">${club.academy.map((p) => prow(p, `<div class="row" style="gap:6px"><button class="btn btn-blue btn-sm" data-train="${p.id}" ${p.ovr >= p.pot || career.budgetM < 1 ? 'disabled' : ''}>אימון €1M</button><button class="btn btn-primary btn-sm" data-promo="${p.id}">קדם לבוגרים</button></div>`)).join('') || '<p class="muted">אין כרגע כישרונות באקדמיה. עונה חדשה תביא כישרונות חדשים.</p>'}</div></div>`;
  $$('[data-train]', v).forEach((b) => b.addEventListener('click', () => { const r = C.academyTrain(career, b.dataset.train); if (r.ok) sfx('coin'); else toast(r.reason === 'max' ? 'השחקן הגיע לפוטנציאל' : 'אין מספיק תקציב', 'err'); refresh(); }));
  $$('[data-promo]', v).forEach((b) => b.addEventListener('click', () => { C.academyPromote(career, b.dataset.promo); sfx('reveal'); toast('השחקן קודם לסגל הבוגר!', 'ok'); refresh(); }));
}

// ===================== סקאוטינג =====================
function viewScout(v) {
  const open = C.transferWindowOpen(career.day);
  const pool = career.scoutPool.filter((s) => !career.purchasedIds.includes(s.id));
  v.innerHTML = `<div class="card"><h3>🔭 רשת הסקאוטינג</h3><p class="muted" style="margin-top:0">הסקאוטים מצאו כישרונות צעירים מכל העולם. תשלום של <bdi class="num">€2M</bdi> עד <bdi class="num">€3M</bdi> חושף את השחקן ופותח משא ומתן לרכישה.</p>
    <div class="plist">${pool.map((s) => s.revealed ? prow(s, `<button class="btn btn-blue btn-sm" data-sbuy="${s.id}" ${open ? '' : 'disabled'}>משא ומתן</button>`, 'נחשף') : `<div class="prow"><div class="av" style="display:grid;place-items:center;font-size:22px;background:#1e1b4b">❓</div><div><div class="nm">${escapeHtml(s.codeName)}</div><div class="meta"><span>${escapeHtml(POS_HE[s.pos])}</span><span>גיל <bdi class="num">${s.age}</bdi></span><span>דירוג משוער <bdi class="num">${s.ovr - 3}–${s.ovr + 3}</bdi></span></div></div><div class="ovr-badge silver">?</div><div><button class="btn btn-blue btn-sm" data-reveal="${s.id}" ${career.budgetM < s.scoutCostM ? 'disabled' : ''}>חשוף <bdi class="num">€${s.scoutCostM}M</bdi></button></div></div>`).join('')}</div>
    ${open ? '' : '<p class="banner warn" style="margin-top:10px">🔒 החלון סגור: אפשר לחשוף שחקנים, אבל לרכוש רק כשהחלון ייפתח.</p>'}</div>`;
  $$('[data-reveal]', v).forEach((b) => b.addEventListener('click', () => { const r = C.scoutReveal(career, b.dataset.reveal); if (r.ok) { sfx('reveal'); toast(`נחשף: ${r.player.name}!`, 'ok'); } else toast('אין מספיק תקציב', 'err'); refresh(); }));
  $$('[data-sbuy]', v).forEach((b) => b.addEventListener('click', () => openNegotiation(career, { kind: 'buy', player: career.scoutPool.find((x) => x.id === b.dataset.sbuy), fromClub: 'סקאוטינג', onDone: () => refresh() })));
}

// ===================== שיחה =====================
function viewTalk(v) {
  const qq = ['שכר', 'חוזה', 'דקות משחק', 'הרכב'];
  v.innerHTML = `<div class="card"><h3>🗣️ שיחה עם ${escapeHtml(career.talkPartner)}</h3><div class="chat"><div class="chat-log" id="chat-log">${career.talkLog.map((m) => `<div class="msg ${m.sender}"><span class="au">${escapeHtml(m.author)}</span>${escapeHtml(m.text)}</div>`).join('')}</div>
    <div><div class="quick-q">${qq.map((x) => `<button class="chip" data-q="${x}" style="cursor:pointer">${x}</button>`).join('')}</div><form class="chat-in" id="chat-form"><input type="text" id="chat-text" maxlength="240" placeholder="כתוב הודעה..." autocomplete="off"><button class="btn btn-primary" type="submit">שלח</button></form></div></div></div>`;
  const log = $('#chat-log', v); log.scrollTop = 1e6;
  const send = (text) => {
    text = text.trim(); if (!text) return;
    career.talkLog.push({ sender: 'user', author: career.name, text });
    career.talkLog.push({ sender: 'npc', author: career.talkPartner, text: C.talkReply(career, text) });
    career.talkLog = career.talkLog.slice(-60);
    sfx('click'); save(); viewTalk(v); $('#chat-text').focus();
  };
  $('#chat-form', v).addEventListener('submit', (e) => { e.preventDefault(); send($('#chat-text', v).value); });
  $$('[data-q]', v).forEach((b) => b.addEventListener('click', () => send('מה לגבי ' + b.dataset.q + '?')));
}


// ===================== אימונים =====================
function viewTraining(v) {
  const t = career.training || (career.training = { focus: 'balanced', intensity: 2, log: [] });
  const club = C.squadOf(career);
  const player = career.mode === 'player';
  const list = (player ? club.players.filter((p) => p.isUser) : club.players.slice().sort((a, b) => ((b.pot || b.ovr) - b.ovr) - ((a.pot || a.ovr) - a.ovr))).slice(0, 14);
  v.innerHTML = `<div class="card">
    <h3>🏋️ ${player ? 'האימון האישי שלך' : 'תוכנית האימונים השבועית'}</h3>
    <p class="muted" style="margin:0 0 10px;font-size:14px">${player ? 'בחר על מה להתאמן. אחרי כל משחק האימון מתקדם, ומשפר את היכולות שלך.' : 'בחר מיקוד ועצימות. אחרי כל משחק השחקנים מתאמנים: צעירים ושחקנים עם פוטנציאל משתפרים הכי מהר. אימון אינטנסיבי מעייף יותר.'}</p>
    <b style="font-size:13px;color:#cbd5e1">מיקוד</b>
    <div class="train-grid">${Object.entries(C.TRAINING_FOCUS).filter(([k]) => !(player && k === 'keepers')).map(([k, f]) => `<button class="train-opt ${t.focus === k ? 'on' : ''}" data-focus="${k}" aria-pressed="${t.focus === k}"><span class="ic">${f.icon}</span><b>${escapeHtml(f.label)}</b></button>`).join('')}</div>
    <b style="font-size:13px;color:#cbd5e1;display:block;margin-top:12px">עצימות</b>
    <div class="opt-row" style="margin-top:6px">${Object.entries(C.TRAINING_INTENSITY).map(([k, i]) => `<button class="opt ${String(t.intensity) === k ? 'on' : ''}" data-int="${k}" aria-pressed="${String(t.intensity) === k}">${escapeHtml(i.label)}${k === '3' ? ' 🔥' : ''}</button>`).join('')}</div>
  </div>
  <div class="card" style="margin-top:14px"><h3>📈 התקדמות</h3>
    <div class="train-list">${list.map((p) => `<div class="prow"><div class="av">${portraitHtml(p)}</div><div><div class="nm">${escapeHtml(p.name)}</div><div class="muted" style="font-size:12.5px">${escapeHtml(POS_HE[p.pos] || p.pos)} • גיל <bdi class="num">${p.age}</bdi> • פוטנציאל <bdi class="num">${p.pot || p.ovr}</bdi></div></div><div class="train-bar" title="התקדמות לשיפור הבא"><i style="width:${Math.round(Math.min(1, p.trainProg || 0) * 100)}%"></i></div><b class="num">${p.ovr}</b></div>`).join('')}</div>
  </div>
  <div class="card" style="margin-top:14px"><h3>🗒️ יומן אימונים</h3>${(t.log || []).length ? `<ul class="log">${t.log.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>` : '<p class="muted">עוד לא היו אימונים. אחרי המשחק הבא תראה כאן מי השתפר.</p>'}</div>`;
  $$('[data-focus]', v).forEach((b) => b.addEventListener('click', () => { t.focus = b.dataset.focus; sfx('click'); refresh(); }));
  $$('[data-int]', v).forEach((b) => b.addEventListener('click', () => { t.intensity = +b.dataset.int; sfx('click'); refresh(); }));
}

// ===================== חבילות (הקבוצה שלי) =====================
function viewPacks(v) {
  const club = C.squadOf(career);
  const squad = club.players.slice().sort((a, b) => a.ovr - b.ovr);
  v.innerHTML = `<div class="card"><h3>📦 חנות החבילות</h3>
    <p class="muted" style="margin:0 0 10px;font-size:14px">כל חבילה נותנת שחקנים אמיתיים מכל הליגות. התקציב שלך: <b class="num">${money(career.budgetM)}</b>. מרוויחים כסף מניצחונות, מגביעים וממכירות.</p>
    <div class="packs">${Object.entries(C.PACKS).map(([k, P]) => `<button class="pack ${P.cls}" data-pack="${k}" ${career.budgetM < P.price ? 'aria-disabled="true"' : ''}><span class="pk-ic">${P.icon}</span><b>${escapeHtml(P.label)}</b><span><bdi class="num">${P.n}</bdi> שחקנים • דירוג <bdi class="num">${P.min}-${P.max}+</bdi></span><span class="pk-price num">${money(P.price)}</span></button>`).join('')}</div>
    <p class="muted" style="font-size:12.5px;margin:10px 0 0">נפתחו עד עכשיו: <bdi class="num">${career.packsOpened || 0}</bdi> חבילות • בסגל <bdi class="num">${club.players.length}</bdi>/40 שחקנים</p></div>
  <div class="card" style="margin-top:14px"><h3>⚡ מכירה מהירה</h3><p class="muted" style="margin:0 0 8px;font-size:13.5px">מוכרים מיד ב-30% מהשווי. לניהול מחיר אמיתי מול קבוצה, אפשר למכור דרך לשונית השוק.</p>
    <div class="qs-list">${squad.map((p) => `<div class="prow"><div class="av">${portraitHtml(p)}</div><div><div class="nm">${escapeHtml(p.name)} ${club.lineup.includes(p.id) ? '<span class="chip g">בהרכב</span>' : ''}</div><div class="muted" style="font-size:12.5px">${escapeHtml(p.pos)} • <bdi class="num">${p.ovr}</bdi></div></div><span class="sp"></span><button class="btn btn-ghost btn-sm" data-qs="${p.id}">מכור ב-<bdi class="num">${money(C.quickSellValue(p))}</bdi></button></div>`).join('')}</div></div>`;
  $$('[data-pack]', v).forEach((b) => b.addEventListener('click', () => {
    const kind = b.dataset.pack;
    const res = C.openPack(career, kind);
    if (!res.ok) { toast(res.reason, 'err'); return; }
    save();
    const best = res.players[0];
    walkout(best);
    setTimeout(() => {
      const md = openModal(`<h2>${C.PACKS[kind].icon} ${escapeHtml(C.PACKS[kind].label)}</h2><div class="pack-reveal">${res.players.map((p) => `<div class="pr-item">${fut(p, club)}<b class="muted">${escapeHtml(p.realClub || '')}</b></div>`).join('')}</div><div class="foot"><button class="btn btn-primary" data-close>יופי! לסגל</button></div>`);
      md.m.querySelectorAll('.cam').forEach((x) => x.remove());
    }, 2600);
    refresh();
  }));
  $$('[data-qs]', v).forEach((b) => b.addEventListener('click', async () => {
    const p = club.players.find((q) => q.id === b.dataset.qs);
    if (!p) return;
    const ok = await confirmBox('מכירה מהירה', `למכור את ${p.name} מיד ב-${money(C.quickSellValue(p))}? אי אפשר לבטל.`, { ok: 'מכור', danger: true });
    if (!ok) return;
    const r = C.quickSell(career, p.id);
    if (!r || !r.ok) { toast(r ? r.reason : 'לא הצלחתי', 'err'); return; }
    sfx('coin'); toast(`נמכר ב-${money(r.value)}`, 'ok'); refresh();
  }));
}

// ===================== קריירת שחקן: משימות, כסף וחנות =====================
function viewPro(v) {
  const pro = Pro.ensurePro(career);
  const p = me();
  if (!pro || !p) { v.innerHTML = '<div class="card"><p class="muted">המשימות והחנות זמינות בקריירת שחקן.</p></div>'; return; }
  const names = p.pos === 'GK' ? Pro.STAT_NAMES_GK : Pro.STAT_NAMES;
  const cap = Pro.statCap(p);
  const gear = (kind, title) => `<div class="card"><h3>${title}</h3><div class="pro-gear">${Pro.GEAR[kind].map(([id, nm, cost, col]) => {
    const owned = pro.owned[kind].includes(id), on = pro.equipped[kind] === id;
    const sw = col === 'club' ? C.squadOf(career).homeColor : col;
    return `<button class="pro-item ${on ? 'on' : ''}" data-gear="${kind}:${id}"><span class="sw" style="background:${sw || 'transparent'}"></span><b>${escapeHtml(nm)}</b><span class="num">${on ? 'עליך' : owned ? 'שלך' : cost ? Pro.kFmt(cost) : 'חינם'}</span></button>`;
  }).join('')}</div></div>`;
  v.innerHTML = `<div class="pro-wrap">
    <div class="card pro-wallet"><div><span class="muted">הכסף שלך</span><b class="num">${Pro.kFmt(pro.cash)}</b></div><div><span class="muted">הרווחת העונה והקריירה</span><b class="num">${Pro.kFmt(pro.earned)}</b></div><p class="muted" style="margin:0;font-size:12.5px">מרוויחים שכר על כל משחק, בונוס על שערים, בישולים, ניצחונות וציון גבוה, ופרסים על משימות.</p></div>
    <div class="cols-2">
      <div class="grid">
        <div class="card"><h3>🎯 משימות למשחק הבא</h3>${(pro.match || []).map((m) => `<div class="pro-m"><span>${escapeHtml(m.label)}</span><b class="num">+${Pro.kFmt(m.reward)}</b></div>`).join('') || '<p class="muted">המשימות יופיעו לפני המשחק הבא.</p>'}</div>
        <div class="card"><h3>🏅 משימות העונה</h3>${(pro.season || []).map((s) => { const pct = s.kind === 'avg' ? Math.min(100, (pro.apps / 10) * 100) : Math.min(100, (s.progress / s.target) * 100); return `<div class="pro-s ${s.done ? 'done' : ''}"><div class="row"><span>${s.done ? '✅ ' : ''}${escapeHtml(s.label)}</span><span class="sp"></span><b class="num">+${Pro.kFmt(s.reward)}</b></div><div class="meter"><i style="width:${s.done ? 100 : pct}%"></i></div><span class="muted num" style="font-size:12px">${s.kind === 'avg' ? `ממוצע ${s.progress || 0} אחרי ${pro.apps} משחקים` : `${s.progress}/${s.target}`}</span></div>`; }).join('')}</div>
        <div class="card"><h3>🧾 הכנסות אחרונות</h3>${pro.log.length ? pro.log.slice(0, 6).map((l) => `<div class="pro-m"><span class="muted" style="font-size:12.5px">${escapeHtml(C.dayLabel(l.day))} • ${escapeHtml(l.why)}</span><b class="num">+${Pro.kFmt(l.k)}</b></div>`).join('') : '<p class="muted">עוד אין הכנסות. שחק את המשחק הבא!</p>'}</div>
      </div>
      <div class="grid">
        <div class="card"><h3>🏋️ אימון אישי: שפר את עצמך</h3><p class="muted" style="margin-top:0;font-size:12.5px">כל אימון מוסיף נקודה לתכונה. כל 6 נקודות מעלות את הדירוג הכללי שלך (עכשיו <b class="num">${p.ovr}</b>). התקרה לפי הפוטנציאל: <b class="num">${cap}</b>.</p>
          <div class="pro-train">${p.stats.map((x, i) => `<div class="pro-t"><span>${names[i]}</span><b class="num">${x}</b><button class="btn btn-blue btn-sm" data-train="${i}" ${x >= cap ? 'disabled' : ''}>${x >= cap ? 'מקסימום' : `+1 • ${Pro.kFmt(Pro.trainCost(x))}`}</button></div>`).join('')}</div></div>
        ${gear('boots', '👟 נעליים')}
        ${gear('gloves', '🧤 כפפות')}
        <div class="card"><h3>⚡ פינוקים לפני משחק</h3>${Pro.BOOSTS.map(([id, nm, cost]) => `<div class="pro-m"><span>${escapeHtml(nm)}</span><button class="btn btn-gold btn-sm" data-boost="${id}">${Pro.kFmt(cost)}</button></div>`).join('')}</div>
      </div>
    </div></div>`;
  const done = (r) => { toast(r.msg, r.ok ? 'ok' : 'err'); if (r.ok) { sfx(r.up ? 'reveal' : 'coin'); save(); } renderView(); };
  $$('[data-train]', v).forEach((b) => b.addEventListener('click', () => done(Pro.buyTraining(career, +b.dataset.train))));
  $$('[data-gear]', v).forEach((b) => b.addEventListener('click', () => { const [k, id] = b.dataset.gear.split(':'); done(Pro.buyGear(career, k, id)); }));
  $$('[data-boost]', v).forEach((b) => b.addEventListener('click', () => done(Pro.buyBoost(career, b.dataset.boost))));
}
