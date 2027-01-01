// מסכי החשבון: כניסה והרשמה, לוח פרופיל, טבלאות דירוג וחברים.
import { escapeHtml, $, $$ } from './util.js';
import { CLUB_TEMPLATES } from './data.js';
import { portraitSvg, SKIN } from './art.js';
import { openModal, toast, confirmBox } from './ui-kit.js';
import { sfx } from './audio.js';
import * as A from './account.js';

const n = (v) => `<bdi class="num">${escapeHtml(v == null ? '' : v)}</bdi>`;
const fmtDate = (t) => { try { return new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) { return ''; } };
const fmtTime = (t) => { try { return new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
const HAIR = { short: 'קצר', spikes: 'קוצים', afro: 'אפרו', long: 'ארוך', bun: 'קוקו', shaved: 'מגולח' };

export function avatarOf(p, size = 44) {
  const av = (p && p.avatar) || {};
  return `<span class="acc-ava" style="width:${size}px;height:${size}px">${portraitSvg({ name: (p && (p.display_name || p.username)) || '', skin: av.skin || 'tan', hair: av.hair || 'short', hairColor: av.hairColor || '#1c1917' }, av.shirt || '#16a34a')}</span>`;
}
export function divisionBadge(div, big = false) {
  const d = A.DIVISIONS[div] || A.DIVISIONS.bronze;
  return `<span class="div-badge ${big ? 'big' : ''}" style="--dc:${d.color}"><i>${d.icon}</i>${escapeHtml(d.he)}</span>`;
}
function xpBar(p) {
  const span = Math.max(1, (p.next_level_xp || 1) - (p.level_xp || 0));
  const pct = Math.max(0, Math.min(100, Math.round(((p.xp - (p.level_xp || 0)) / span) * 100)));
  return `<div class="acc-xp"><span>רמה ${n(p.level)}</span><i><i style="width:${pct}%"></i></i><span class="muted">${n((p.xp || 0).toLocaleString('he-IL'))} / ${n((p.next_level_xp || 0).toLocaleString('he-IL'))} נק׳ ניסיון</span></div>`;
}

// ===================== כניסה והרשמה =====================
// מוצג בפתיחת המשחק. onDone נקרא אחרי כניסה, הרשמה או בחירה לשחק כאורח.
export function showAuth(entry, { onDone, logoSvg = '' } = {}) {
  let tab = 'login';
  let online = null;
  let needCode = false, saved = { u: '', p: '' };
  const teams = CLUB_TEMPLATES.filter((t) => !t.icons).slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
  const draw = (msg = '', kind = 'err') => {
    entry.innerHTML = `<div id="entry-bg"></div><div class="home-vignette"></div>
    <div class="auth-wrap" dir="rtl">
      <div class="auth-card">
        <div class="auth-brand">${logoSvg}<div><b>משחק ניתאי</b><span>אלוף הכדורגל</span></div></div>
        <p class="auth-lead">עם משתמש משלך נשמרים הקריירות, הליגות, הטבלאות, הדירוג וההישגים, ואפשר להמשיך מכל מכשיר.</p>
        <div class="auth-tabs" role="tablist">
          <button role="tab" class="${tab === 'login' ? 'on' : ''}" data-tab="login" aria-selected="${tab === 'login'}">כניסה</button>
          <button role="tab" class="${tab === 'register' ? 'on' : ''}" data-tab="register" aria-selected="${tab === 'register'}">משתמש חדש</button>
        </div>
        <form class="auth-form" autocomplete="on" novalidate>
          ${needCode ? `<p style="margin:0">🔐 בחשבון הזה יש אימות דו-שלבי. כתוב את הקוד בן 6 הספרות מאפליקציית האימות.</p>
          <label class="f">קוד אימות<input id="au-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" dir="ltr" pattern="[0-9]{6}" required></label>` : `
          <label class="f">שם משתמש<input id="au-user" name="username" autocomplete="username" dir="auto" maxlength="16" required placeholder="לדוגמה: nitai_10"></label>
          <label class="f">סיסמה<input id="au-pass" name="password" type="password" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" minlength="6" required></label>`}
          ${tab === 'register' ? `
          <label class="f">סיסמה שוב<input id="au-pass2" type="password" autocomplete="new-password" minlength="6" required></label>
          <label class="f">השם שיוצג לאחרים<input id="au-name" maxlength="24" dir="auto" placeholder="ניתאי"></label>
          <div class="row" style="gap:10px;flex-wrap:wrap">
            <label class="f" style="flex:1;min-width:130px">מדינה<select id="au-country">${A.COUNTRIES.map(([c, h]) => `<option value="${c}">${escapeHtml(h)}</option>`).join('')}</select></label>
            <label class="f" style="flex:1;min-width:150px">קבוצה אהובה<select id="au-team"><option value="">בלי</option>${teams.map((t) => `<option>${escapeHtml(t.name)}</option>`).join('')}</select></label>
          </div>
          <p class="muted" style="font-size:12.5px;margin:0">שם משתמש: 3 עד 16 אותיות, ספרות או קו תחתון. סיסמה: לפחות 6 תווים. כדאי לא להשתמש בסיסמה של חשבון אחר.</p>` : ''}
          <div class="auth-msg ${kind}" role="alert">${escapeHtml(msg)}</div>
          <button class="btn btn-primary btn-lg auth-go" type="submit">${tab === 'login' ? 'כניסה' : 'יצירת משתמש'}</button>
        </form>
        <div class="auth-or"><span>או</span></div>
        <button class="btn btn-ghost auth-guest" data-act="guest">שחק כאורח</button>
        <p class="muted auth-note">${online === false ? 'במכשיר הזה אין כרגע חיבור לשרת המשחק, אז כניסה והרשמה לא יעבדו. אפשר לשחק כאורח, והכול יישמר בדפדפן.' : 'אורח שומר רק בדפדפן הזה, בלי דירוג, חברים וטבלאות.'}</p>
      </div>
    </div>`;
    $$('[data-tab]', entry).forEach((b) => b.onclick = () => { sfx('click'); tab = b.dataset.tab; draw(); });
    $('[data-act=guest]', entry).onclick = () => { sfx('click'); A.playAsGuest(); onDone && onDone(null); };
    const form = $('form', entry);
    form.onsubmit = async (e) => {
      e.preventDefault();
      const u = needCode ? saved.u : $('#au-user', entry).value.trim(), p = needCode ? saved.p : $('#au-pass', entry).value;
      const btn = $('.auth-go', entry), box = $('.auth-msg', entry);
      const show = (t, k = 'err') => { box.className = `auth-msg ${k}`; box.textContent = t; };
      if (tab === 'register') {
        if (!A.USERNAME_RE.test(u)) return show(A.ERR_HE.bad_username);
        if (p.length < 6) return show(A.ERR_HE.bad_password);
        if (p !== $('#au-pass2', entry).value) return show('שתי הסיסמאות לא זהות');
      } else if (!u || !p) return show('צריך שם משתמש וסיסמה');
      btn.disabled = true; show(tab === 'login' ? 'מתחבר...' : 'יוצר משתמש...', 'info');
      try {
        const prof = tab === 'login' ? await A.login(u, p, needCode ? $('#au-code', entry).value.trim() : '')
          : await A.register({ username: u, password: p, displayName: $('#au-name', entry).value.trim() || u, country: $('#au-country', entry).value, favoriteTeam: $('#au-team', entry).value });
        if (prof && prof.needCode) { needCode = true; saved = { u, p }; draw(); return; }
        if (prof && prof.pending) { tab = 'login'; draw(); const b2 = $('.auth-msg', entry); if (b2) { b2.className = 'auth-msg info'; b2.textContent = `המשתמש ${prof.username} נוצר ומחכה לאישור של מנהל המשחק. אחרי האישור נכנסים כאן עם שם המשתמש והסיסמה.`; } const iu = $('#au-user', entry); if (iu) iu.value = prof.username; return; }
        needCode = false; saved = { u: '', p: '' };
        sfx('goal');
        toast(tab === 'login' ? `ברוך שובך, ${prof.display_name}!` : `המשתמש ${prof.username} נוצר. בהצלחה!`, 'ok');
        onDone && onDone(prof);
      } catch (err) {
        btn.disabled = false;
        show(A.errText(err));
      }
    };
    setTimeout(() => { const i = $('#au-code', entry) || $('#au-user', entry); if (i) i.focus(); }, 40);
  };
  draw();
  A.available().then((ok) => { online = ok; if (!ok && entry.querySelector('.auth-card')) { const note = $('.auth-note', entry); if (note) note.textContent = 'במכשיר הזה אין כרגע חיבור לשרת המשחק, אז כניסה והרשמה לא יעבדו. אפשר לשחק כאורח, והכול יישמר בדפדפן.'; } });
}

// ===================== גרפים =====================
function ratingChart(hist, cur) {
  const pts = hist.slice().reverse().map((m) => m.rating_after);
  if (pts.length) pts.unshift(hist[hist.length - 1].rating_before); else pts.push(cur || 1000);
  const W = 520, H = 150, P = 26;
  const lo = Math.min(...pts) - 15, hi = Math.max(...pts) + 15;
  const x = (i) => P + (pts.length < 2 ? (W - 2 * P) / 2 : (i * (W - 2 * P)) / (pts.length - 1));
  const y = (v) => H - P + 4 - ((v - lo) / (hi - lo || 1)) * (H - 2 * P);
  const line = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const area = `${line} L${x(pts.length - 1).toFixed(1)},${H - P + 4} L${x(0).toFixed(1)},${H - P + 4} Z`;
  const ticks = A.DIV_ORDER.map((d) => [d, A.DIVISIONS[d].min]).filter(([, v]) => v > lo && v < hi);
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="גרף הדירוג לאורך המשחקים">
    <defs><linearGradient id="rcg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4ade80" stop-opacity=".35"/><stop offset="1" stop-color="#4ade80" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(([d, v]) => `<line x1="${P}" x2="${W - P}" y1="${y(v)}" y2="${y(v)}" stroke="${A.DIVISIONS[d].color}" stroke-opacity=".45" stroke-dasharray="4 5"/><text x="${W - P + 2}" y="${y(v) + 4}" font-size="10" fill="${A.DIVISIONS[d].color}">${A.DIVISIONS[d].he}</text>`).join('')}
    <path d="${area}" fill="url(#rcg)"/><path d="${line}" fill="none" stroke="#4ade80" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
    ${pts.map((v, i) => (i === pts.length - 1 ? `<circle cx="${x(i)}" cy="${y(v)}" r="4.5" fill="#4ade80" stroke="#0b1220" stroke-width="2"/><text x="${x(i)}" y="${y(v) - 10}" font-size="12" font-weight="800" fill="#e2e8f0" text-anchor="middle">${v}</text>` : '')).join('')}
    <text x="${P}" y="${H - 6}" font-size="10" fill="#94a3b8">לפני ${pts.length - 1} משחקים</text><text x="${W - P}" y="${H - 6}" font-size="10" fill="#94a3b8" text-anchor="end">עכשיו</text>
  </svg>`;
}
function formStrip(hist) {
  const last = hist.slice(0, 15).reverse();
  if (!last.length) return '<p class="muted">עוד אין משחקים.</p>';
  return `<div class="form-strip">${last.map((m) => `<span class="fr ${m.result}" title="${escapeHtml(m.my_team)} ${m.my_goals}-${m.opp_goals} ${escapeHtml(m.opp_team)}">${m.result === 'W' ? 'נ' : m.result === 'D' ? 'ת' : 'ה'}</span>`).join('')}</div>`;
}
function donut(w, d, l) {
  const t = w + d + l;
  if (!t) return '';
  const R = 42, C = 2 * Math.PI * R;
  let off = 0;
  const seg = (v, col) => { const len = (v / t) * C; const s = `<circle r="${R}" cx="55" cy="55" fill="none" stroke="${col}" stroke-width="16" stroke-dasharray="${len} ${C - len}" stroke-dashoffset="${-off}" transform="rotate(-90 55 55)"/>`; off += len; return s; };
  return `<svg class="donut" viewBox="0 0 110 110" role="img" aria-label="ניצחונות ${w}, תיקו ${d}, הפסדים ${l}">${seg(w, '#22c55e')}${seg(d, '#94a3b8')}${seg(l, '#ef4444')}<text x="55" y="53" text-anchor="middle" font-size="20" font-weight="900" fill="#e2e8f0">${Math.round((w / t) * 100)}%</text><text x="55" y="70" text-anchor="middle" font-size="10" fill="#94a3b8">ניצחונות</text></svg>`;
}
function goalsBars(hist) {
  const last = hist.slice(0, 12).reverse();
  if (!last.length) return '';
  const mx = Math.max(3, ...last.map((m) => Math.max(m.my_goals, m.opp_goals)));
  const W = 520, H = 110, bw = (W - 20) / last.length;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="שערים שהבקעת וספגת ב-12 המשחקים האחרונים">${last.map((m, i) => {
    const x = 10 + i * bw, h1 = (m.my_goals / mx) * (H - 30), h2 = (m.opp_goals / mx) * (H - 30);
    return `<rect x="${x + bw * 0.12}" y="${H - 18 - h1}" width="${bw * 0.36}" height="${h1}" rx="3" fill="#4ade80"/><rect x="${x + bw * 0.52}" y="${H - 18 - h2}" width="${bw * 0.36}" height="${h2}" rx="3" fill="#f87171"/><text x="${x + bw / 2}" y="${H - 5}" font-size="10" fill="#94a3b8" text-anchor="middle">${m.my_goals}-${m.opp_goals}</text>`;
  }).join('')}</svg><div class="legend"><span><i style="background:#4ade80"></i>הבקעת</span><span><i style="background:#f87171"></i>ספגת</span></div>`;
}

// ===================== סטטיסטיקה עם מסננים =====================
function statsFrom(list) {
  const s = { matches: list.length, w: 0, d: 0, l: 0, gf: 0, ga: 0, cs: 0, shots: 0, ot: 0, poss: 0, possN: 0, pass: 0, passN: 0, tackles: 0, bestStreak: 0, xp: 0, rating: 0 };
  let streak = 0;
  list.slice().reverse().forEach((m) => {
    if (m.result === 'W') { s.w++; streak++; s.bestStreak = Math.max(s.bestStreak, streak); } else { streak = 0; if (m.result === 'D') s.d++; else s.l++; }
    s.gf += m.my_goals; s.ga += m.opp_goals; if (m.opp_goals === 0) s.cs++;
    const st = m.stats || {};
    s.shots += st.shots || 0; s.ot += st.on_target || 0; s.tackles += st.tackles || 0;
    if (st.possession != null) { s.poss += st.possession; s.possN++; }
    if (st.pass_acc != null && st.passes) { s.pass += st.pass_acc; s.passN++; }
    s.xp += m.xp_gained || 0; s.rating += (m.rating_after - m.rating_before) || 0;
  });
  return s;
}
function statGrid(s) {
  const cell = (label, v, sub = '') => `<div class="sg"><b>${v}</b><span>${label}</span>${sub ? `<em>${sub}</em>` : ''}</div>`;
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
  return `<div class="stat-grid">
    ${cell('משחקים', n(s.matches))}${cell('ניצחונות', n(s.w), `${pct(s.w, s.matches)}%`)}${cell('תיקו', n(s.d))}${cell('הפסדים', n(s.l))}
    ${cell('שערים', n(s.gf), s.matches ? `${(s.gf / s.matches).toFixed(1)} למשחק` : '')}${cell('ספיגות', n(s.ga))}${cell('רשת נקייה', n(s.cs))}${cell('רצף ניצחונות', n(s.bestStreak))}
    ${cell('בעיטות למסגרת', n(s.ot), s.shots ? `מתוך ${s.shots}` : '')}${cell('החזקת כדור', n(s.possN ? Math.round(s.poss / s.possN) + '%' : '-'))}${cell('דיוק מסירות', n(s.passN ? Math.round(s.pass / s.passN) + '%' : '-'))}${cell('שינוי בדירוג', n((s.rating > 0 ? '+' : '') + s.rating))}
  </div>`;
}

// ===================== לוח הפרופיל =====================
export async function showDashboard(entry, { back, logoSvg = '', onOpenLeaders, onOpenFriends, onLogout, startTab = 'overview' } = {}) {
  let prof = A.current();
  if (!prof) return;
  let hist = [], ach = [], missions = null, seasons = null, loaded = false, failed = '';
  let tab = startTab;
  const filt = { period: 'all', mode: '', team: '' };
  const load = async () => {
    try {
      const [p, h, a, m, s] = await Promise.all([A.refresh(), A.call('nitai_history', { limit: 200 }), A.call('nitai_achievements'), A.call('nitai_missions'), A.call('nitai_seasons')]);
      if (p) prof = p; hist = h || []; ach = a || []; missions = m; seasons = s; loaded = true; failed = '';
    } catch (e) {
      failed = A.errText(e); loaded = true;
      if (!A.signedIn()) { toast(A.ERR_HE.not_signed_in, 'err'); back && back(); return; }
    }
    if (entry.querySelector('.dash')) draw();
  };
  const filtered = () => {
    const now = Date.now();
    return hist.filter((m) => (filt.period === 'all' || (filt.period === 'season' ? m.season_id === (prof.season && prof.season.id) : now - new Date(m.played_at).getTime() < 30 * 864e5))
      && (!filt.mode || m.mode === filt.mode) && (!filt.team || m.my_team === filt.team));
  };
  const overview = () => {
    const nd = A.nextDivision(prof.division);
    const toNext = nd ? A.DIVISIONS[nd].min - prof.rating : 0;
    return `<div class="dash-grid">
      <div class="card"><h3>הדירוג שלך</h3>${ratingChart(hist.slice(0, 40), prof.rating)}
        <p class="muted" style="margin:6px 0 0">${nd ? `עוד ${n(Math.max(0, toNext))} נקודות לליגת ${escapeHtml(A.DIVISIONS[nd].he)}.` : 'הגעת לליגה הגבוהה ביותר.'} הדירוג הכי גבוה שלך: ${n(prof.best_rating)}.</p></div>
      <div class="card"><h3>תוצאות אחרונות</h3><div class="row" style="gap:16px;align-items:center;flex-wrap:wrap">${donut(prof.wins, prof.draws, prof.losses)}<div style="flex:1;min-width:180px">${formStrip(hist)}<p class="muted" style="margin:8px 0 0">רצף נוכחי ${n(prof.cur_streak)} • השיא ${n(prof.best_streak)}</p></div></div>${goalsBars(hist)}</div>
      <div class="card"><h3>משימות</h3>${missionsHtml()}</div>
      <div class="card"><h3>העונה</h3>${seasonHtml()}</div>
    </div>`;
  };
  const missionsHtml = () => {
    if (!missions) return '<p class="muted">טוען...</p>';
    const row = (m, prog, goal) => `<div class="mission ${m.done ? 'done' : ''}"><span class="mi-ic">${m.done ? '✅' : '🎯'}</span><span class="mi-t"><b>${escapeHtml(m.text)}</b>${goal ? `<i class="mbar"><i style="width:${Math.round((prog / goal) * 100)}%"></i></i><em>${n(prog)}/${n(goal)}</em>` : ''}</span><span class="mi-r">+${n(m.reward_xp)} נק׳ • +${n(m.reward_coins)} 🪙</span></div>`;
    return `<div class="muted" style="font-size:12.5px;margin-bottom:6px">היום</div>${row(missions.daily)}<div class="muted" style="font-size:12.5px;margin:10px 0 6px">השבוע</div>${missions.weekly.map((w) => row(w, w.progress, w.goal)).join('')}<p class="muted" style="font-size:12px;margin:8px 0 0">המשימות נבדקות בשרת אחרי כל משחק, ופרס ניתן פעם אחת בלבד.</p>`;
  };
  const seasonHtml = () => {
    const s = prof.season, cur = seasons && seasons.current;
    const days = cur ? Math.max(0, Math.ceil((new Date(cur.ends).getTime() + 864e5 - Date.now()) / 864e5)) : null;
    return `${cur ? `<p style="margin:0 0 8px"><b>${escapeHtml(cur.name)}</b> • נגמרת בעוד ${n(days)} ימים</p>` : ''}
      ${s ? `<div class="stat-grid sm"><div class="sg"><b>${n(s.rating)}</b><span>דירוג עונתי</span></div><div class="sg"><b>${n('#' + s.rank)}</b><span>מקום בעונה</span></div><div class="sg"><b>${n(s.matches)}</b><span>משחקים</span></div><div class="sg"><b>${n(s.wins)}</b><span>ניצחונות</span></div></div>` : '<p class="muted">עוד לא שיחקת העונה. כל משחק נגד המחשב נספר.</p>'}
      ${seasons && seasons.history.length > 1 ? `<div class="muted" style="font-size:12.5px;margin:10px 0 4px">עונות קודמות</div>${seasons.history.slice(1).map((h) => `<div class="hrow"><span>${escapeHtml(h.name)}</span><span>${divisionBadge(h.division)}</span><span>מקום ${n(h.final_rank)}</span><span>${n(h.rating)}</span></div>`).join('')}` : ''}
      <p class="muted" style="font-size:12px;margin:8px 0 0">כל עונה נמשכת שלושה חודשים. בסוף העונה הדירוג העונתי מתחיל מחדש מ-1000.</p>`;
  };
  const statsTab = () => {
    const teams = [...new Set(hist.map((m) => m.my_team).filter(Boolean))];
    const list = filtered();
    return `<div class="card"><div class="row filters" style="gap:10px;flex-wrap:wrap">
        <label class="f" style="width:auto">תקופה<select data-f="period"><option value="all">מאז ומעולם</option><option value="season">העונה</option><option value="30">30 הימים האחרונים</option></select></label>
        <label class="f" style="width:auto">מצב משחק<select data-f="mode"><option value="">הכול</option>${Object.entries(A.MODE_HE).map(([k, v]) => `<option value="${k}">${escapeHtml(v)}</option>`).join('')}</select></label>
        <label class="f" style="width:auto">קבוצה<select data-f="team"><option value="">הכול</option>${teams.map((t) => `<option>${escapeHtml(t)}</option>`).join('')}</select></label>
      </div>${statGrid(statsFrom(list))}
      <p class="muted" style="font-size:12px;margin:8px 0 0">${filt.period === 'all' && !filt.mode && !filt.team ? `סך הכול מאז ההרשמה: ${n(prof.matches)} משחקים, ${n(prof.goals_for)} שערים, ${n(prof.assists)} בישולים, ${n(prof.tackles)} תיקולים. ` : ''}הסינון מחושב מ-200 המשחקים האחרונים.</p></div>`;
  };
  const historyTab = () => {
    const list = filtered();
    if (!list.length) return '<div class="card"><p class="muted">עוד אין משחקים שמתאימים לסינון.</p></div>';
    return `<div class="card"><div class="hist">${list.slice(0, 60).map((m, i) => `<button class="hist-row ${m.result}" data-m="${i}">
      <span class="h-res">${m.result === 'W' ? 'ניצחון' : m.result === 'D' ? 'תיקו' : 'הפסד'}</span>
      <span class="h-t"><b><bdi>${escapeHtml(m.my_team)}</bdi> ${n(`${m.my_goals}-${m.opp_goals}`)} <bdi>${escapeHtml(m.opp_team)}</bdi></b><em>${escapeHtml(A.MODE_HE[m.mode] || m.mode)} • ${escapeHtml(fmtTime(m.played_at))}</em></span>
      <span class="h-d ${m.rating_after >= m.rating_before ? 'up' : 'down'}">${n((m.rating_after - m.rating_before >= 0 ? '+' : '') + (m.rating_after - m.rating_before))}</span></button>`).join('')}</div></div>`;
  };
  const achTab = () => {
    const got = ach.filter((a) => a.unlocked_at).length;
    return `<div class="card"><p class="muted" style="margin-top:0">פתחת ${n(got)} מתוך ${n(ach.length)} הישגים. כל הישג נותן פרס פעם אחת.</p><div class="ach-grid">${ach.map((a) => `<div class="ach ${a.unlocked_at ? 'on' : ''}"><span class="ai">${a.icon}</span><b>${escapeHtml(a.name)}</b><span>${escapeHtml(a.description)}</span><em>${a.unlocked_at ? `נפתח ${escapeHtml(fmtDate(a.unlocked_at))}` : `פרס: ${a.reward_xp} נק׳ • ${a.reward_coins} 🪙`}</em></div>`).join('')}</div></div>`;
  };
  const editTab = () => {
    const av = prof.avatar || {};
    const teams = CLUB_TEMPLATES.filter((t) => !t.icons).slice().sort((a, b) => a.name.localeCompare(b.name, 'he'));
    return `<div class="card"><div class="grid" style="gap:12px;max-width:520px">
      <label class="f">השם שיוצג<input id="ed-name" maxlength="24" dir="auto" value="${escapeHtml(prof.display_name)}"></label>
      <div class="row" style="gap:10px;flex-wrap:wrap">
        <label class="f" style="flex:1">מדינה<select id="ed-country">${A.COUNTRIES.map(([c, h]) => `<option value="${c}" ${prof.country === c ? 'selected' : ''}>${escapeHtml(h)}</option>`).join('')}</select></label>
        <label class="f" style="flex:1">קבוצה אהובה<select id="ed-team"><option value="">בלי</option>${teams.map((t) => `<option ${prof.favorite_team === t.name ? 'selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}</select></label>
      </div>
      <div class="row" style="gap:10px;flex-wrap:wrap">
        <label class="f" style="flex:1">צבע עור<select id="ed-skin">${Object.keys(SKIN).map((k) => `<option value="${k}" ${av.skin === k ? 'selected' : ''}>${{ light: 'בהיר', tan: 'שזוף', med: 'חום', dark: 'כהה' }[k] || k}</option>`).join('')}</select></label>
        <label class="f" style="flex:1">שיער<select id="ed-hair">${Object.entries(HAIR).map(([k, v]) => `<option value="${k}" ${av.hair === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="f" style="flex:1">צבע חולצה<input type="color" id="ed-shirt" value="${escapeHtml(av.shirt || '#16a34a')}"></label>
      </div>
      <button class="btn btn-primary" id="ed-save">שמירת הפרופיל</button>
    </div></div>`;
  };
  const draw = () => {
    const p = prof;
    entry.innerHTML = `<div id="entry-bg"></div><div class="home-vignette sub"></div><div class="dash" dir="rtl">
      <div class="row dash-top"><button class="btn btn-ghost btn-sm" data-act="back">→ לבית</button><span class="sp"></span>
        <button class="btn btn-ghost btn-sm" data-act="leaders">🏆 טבלאות דירוג</button><button class="btn btn-ghost btn-sm" data-act="friends">👥 חברים</button><button class="btn btn-ghost btn-sm" data-act="logout">יציאה מהמשתמש</button></div>
      <section class="dash-head">
        ${avatarOf(p, 92)}
        <div class="dh-main"><h1>${escapeHtml(p.display_name)}</h1><div class="dh-sub"><span dir="ltr">@${escapeHtml(p.username)}</span> • ${escapeHtml(A.countryHe(p.country))} • הצטרף ${escapeHtml(fmtDate(p.created_at))}${p.favorite_team ? ` • אוהד ${escapeHtml(p.favorite_team)}` : ''} • <span class="online-dot on"></span>מחובר</div>${xpBar(p)}</div>
        <div class="dh-rank">${divisionBadge(p.division, true)}<div class="dh-rating"><b>${n(p.rating)}</b><span>דירוג</span></div><div class="dh-rating"><b>${n('#' + p.global_rank)}</b><span>בעולם</span></div><div class="dh-rating"><b>${n(p.win_pct + '%')}</b><span>ניצחונות</span></div></div>
      </section>
      <div class="dash-kpis">
        <div><b>${n(p.matches)}</b><span>משחקים</span></div><div><b>${n(p.wins)}-${n(p.draws)}-${n(p.losses)}</b><span>נ-ת-ה</span></div><div><b>${n(p.goals_for)}</b><span>שערים</span></div>
        <div><b>${n(p.clean_sheets)}</b><span>רשת נקייה</span></div><div><b>${n(p.best_streak)}</b><span>רצף שיא</span></div><div><b>${n((p.coins || 0).toLocaleString('he-IL'))}</b><span>🪙 מטבעות</span></div>
        <div><b>${escapeHtml(A.MODE_HE[p.favorite_mode] || '-')}</b><span>מצב אהוב</span></div>
      </div>
      <nav class="dash-tabs" role="tablist">${[['overview', 'סקירה'], ['stats', 'סטטיסטיקה'], ['history', 'היסטוריית משחקים'], ['ach', 'הישגים'], ['edit', 'עריכת פרופיל'], ['privacy', 'פרטיות ואבטחה'], ...(A.isAdmin() ? [['admin', `🛡️ ניהול משתמשים${A.current().pending_count ? ` (${A.current().pending_count})` : ''}`]] : [])].map(([k, v]) => `<button role="tab" data-tab="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}">${v}</button>`).join('')}</nav>
      ${failed ? `<div class="card err-card">${escapeHtml(failed)} <button class="btn btn-ghost btn-sm" data-act="retry">נסה שוב</button></div>` : ''}
      <div class="dash-body">${!loaded ? '<div class="card"><p class="muted">טוען את הנתונים מהשרת...</p></div>' : tab === 'admin' && A.isAdmin() ? '<div class="adm-box"><p class="muted">טוען את רשימת המשתמשים...</p></div>' : tab === 'overview' ? overview() : tab === 'stats' ? statsTab() : tab === 'history' ? historyTab() : tab === 'ach' ? achTab() : tab === 'privacy' ? privacyHtml(prof) : editTab()}</div>
    </div>`;
    $$('[data-tab]', entry).forEach((b) => b.onclick = () => { sfx('click'); tab = b.dataset.tab; draw(); });
    $('[data-act=back]', entry).onclick = () => back && back();
    $('[data-act=leaders]', entry).onclick = () => onOpenLeaders && onOpenLeaders();
    $('[data-act=friends]', entry).onclick = () => onOpenFriends && onOpenFriends();
    $('[data-act=logout]', entry).onclick = async () => { if (await confirmBox('יציאה מהמשתמש', 'הקריירות שבחשבון נשארות שמורות. אפשר להתחבר שוב מכל מכשיר.', { ok: 'יציאה' })) { await A.logout(); onLogout && onLogout(); } };
    const rt = $('[data-act=retry]', entry); if (rt) rt.onclick = () => { loaded = false; failed = ''; draw(); load(); };
    $$('[data-f]', entry).forEach((s) => { s.value = filt[s.dataset.f]; s.onchange = () => { filt[s.dataset.f] = s.value; draw(); }; });
    $$('[data-m]', entry).forEach((b) => b.onclick = () => matchDetail(filtered()[+b.dataset.m]));
    const sv = $('#ed-save', entry);
    if (sv) {
      sv.onclick = async () => {
        sv.disabled = true;
        try {
          const np = await A.call('nitai_update_profile', { display_name: $('#ed-name', entry).value.trim(), country: $('#ed-country', entry).value, favorite_team: $('#ed-team', entry).value, avatar: { skin: $('#ed-skin', entry).value, hair: $('#ed-hair', entry).value, shirt: $('#ed-shirt', entry).value } });
          A.setProfile(np); prof = np; toast('הפרופיל נשמר', 'ok'); draw();
        } catch (e) { sv.disabled = false; toast(A.errText(e), 'err'); }
      };
    }
    if (tab === 'admin' && A.isAdmin()) adminPanel($('.adm-box', entry));
    if (tab === 'privacy') bindPrivacy(entry, prof, { onProfile: (np) => { prof = np; }, redraw: () => draw(), onDeleted: () => { onLogout && onLogout(); } });
  };
  draw();
  load();
}

// ===================== פרטיות ואבטחה =====================
const VIS = [['everyone', 'כולם'], ['friends', 'רק חברים'], ['me', 'רק אני']];
const FRP = [['everyone', 'כולם'], ['friends_of_friends', 'חברים של חברים'], ['nobody', 'אף אחד']];
function privacyHtml(p) {
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="dash-grid">
    <div class="card"><h3>🔒 מי רואה מה</h3><div class="grid" style="gap:10px">
      <label class="check"><input type="checkbox" id="pv-public" ${p.public_profile ? 'checked' : ''}> פרופיל ציבורי. כשהוא כבוי, רק חברים רואים אותו</label>
      <label class="f">מי יכול לשלוח לי בקשת חברות${sel('pv-friend', FRP, p.friend_policy)}</label>
      <label class="f">מי רואה את הסטטיסטיקה וההישגים שלי${sel('pv-stats', VIS, p.stats_visibility)}</label>
      <label class="f">מי רואה את היסטוריית המשחקים שלי${sel('pv-hist', VIS, p.history_visibility)}</label>
      <button class="btn btn-primary" id="pv-save">שמירת הגדרות הפרטיות</button>
      <p class="muted" style="font-size:12px;margin:0">השם, הרמה והליגה מופיעים תמיד בטבלאות הדירוג.</p></div></div>
    <div class="card"><h3>🚫 משתמשים חסומים</h3>
      <form class="row" id="pv-block" style="gap:8px"><input id="pv-bname" dir="auto" maxlength="16" placeholder="שם משתמש לחסימה" style="flex:1"><button class="btn btn-ghost">חסימה</button></form>
      <div id="pv-blist" class="muted" style="margin-top:8px">טוען...</div>
      <p class="muted" style="font-size:12px;margin:8px 0 0">משתמש חסום לא רואה את הפרופיל שלך ולא יכול לשלוח לך בקשת חברות. החסימה גם מסירה אותו מהחברים.</p></div>
    <div class="card"><h3>📱 מכשירים מחוברים</h3><div id="pv-dev" class="muted">טוען...</div>
      <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn btn-ghost btn-sm" id="pv-others">ניתוק כל המכשירים האחרים</button><button class="btn btn-danger btn-sm" id="pv-all">ניתוק מכל המכשירים, גם מזה</button></div></div>
    <div class="card"><h3>🔐 אימות דו-שלבי</h3><div id="pv-2fa">${p.totp_enabled
      ? `<p style="margin-top:0">✅ האימות הדו-שלבי פעיל. בכל כניסה תתבקש גם קוד מאפליקציית האימות.</p><div class="grid" style="gap:8px"><label class="f">הסיסמה<input type="password" id="tf-pass" autocomplete="current-password"></label><label class="f">קוד מהאפליקציה<input id="tf-code" inputmode="numeric" maxlength="6" dir="ltr"></label><button class="btn btn-ghost" id="tf-off">כיבוי האימות הדו-שלבי</button></div>`
      : `<p style="margin-top:0">אימות דו-שלבי מוסיף קוד מאפליקציה בטלפון, כמו Google Authenticator או Microsoft Authenticator, לכל כניסה.</p><button class="btn btn-primary" id="tf-start">הפעלת אימות דו-שלבי</button>`}</div></div>
    <div class="card"><h3>🔑 החלפת סיסמה</h3><div class="grid" style="gap:8px">
      <label class="f">הסיסמה הנוכחית<input type="password" id="ed-old" autocomplete="current-password"></label>
      <label class="f">סיסמה חדשה<input type="password" id="ed-new" autocomplete="new-password" minlength="6"></label>
      <button class="btn btn-ghost" id="ed-pass">החלפת סיסמה</button>
      <p class="muted" style="font-size:12px;margin:0">אחרי החלפת סיסמה, כל שאר המכשירים מתנתקים.</p></div></div>
    <div class="card err-card"><h3>🗑️ מחיקת החשבון</h3>
      <p style="margin-top:0">מוחק לצמיתות את המשתמש, הדירוג, ההישגים, היסטוריית המשחקים, החברים והקריירות ששמורות בחשבון. אי אפשר לבטל את זה.</p>
      <div class="grid" style="gap:8px"><label class="f">הסיסמה<input type="password" id="dl-pass" autocomplete="current-password"></label>
      ${p.totp_enabled ? '<label class="f">קוד מהאפליקציה<input id="dl-code" inputmode="numeric" maxlength="6" dir="ltr"></label>' : ''}
      <label class="f">כדי לאשר, כתוב את המילה מחק<input id="dl-word" dir="rtl"></label>
      <button class="btn btn-danger" id="dl-go">מחיקת החשבון לצמיתות</button></div></div>
  </div>`;
}
function bindPrivacy(entry, prof, { onProfile, redraw, onDeleted }) {
  const pw = (v) => A.passPrint(prof.username, v);
  $('#pv-save', entry).onclick = async () => {
    try { const np = await A.call('nitai_update_profile', { public_profile: $('#pv-public', entry).checked, friend_policy: $('#pv-friend', entry).value, stats_visibility: $('#pv-stats', entry).value, history_visibility: $('#pv-hist', entry).value }); A.setProfile(np); onProfile(np); toast('הגדרות הפרטיות נשמרו', 'ok'); } catch (e) { toast(A.errText(e), 'err'); }
  };
  const loadBlocks = async () => {
    const box = $('#pv-blist', entry); if (!box) return;
    try {
      const list = await A.call('nitai_blocks');
      box.innerHTML = list.length ? list.map((b) => `<div class="hrow"><span>${avatarOf(b, 26)} ${escapeHtml(b.display_name)} <span dir="ltr" class="muted">@${escapeHtml(b.username)}</span></span><button class="btn btn-ghost btn-sm" data-unblock="${escapeHtml(b.username)}">ביטול חסימה</button></div>`).join('') : 'אין משתמשים חסומים.';
      $$('[data-unblock]', box).forEach((x) => x.onclick = async () => { try { await A.call('nitai_block', { username: x.dataset.unblock, unblock: true }); toast('החסימה בוטלה', 'ok'); loadBlocks(); } catch (e) { toast(A.errText(e), 'err'); } });
    } catch (e) { box.textContent = A.errText(e); }
  };
  $('#pv-block', entry).onsubmit = async (e) => {
    e.preventDefault(); const u = $('#pv-bname', entry).value.trim(); if (!u) return;
    if (!(await confirmBox('חסימת משתמש', `לחסום את ${u}? הוא יוסר גם מהחברים שלך.`, { ok: 'חסימה', danger: true }))) return;
    try { await A.call('nitai_block', { username: u }); toast(`${u} נחסם`, 'ok'); $('#pv-bname', entry).value = ''; loadBlocks(); } catch (er) { toast(A.errText(er), 'err'); }
  };
  const loadDevices = async () => {
    const box = $('#pv-dev', entry); if (!box) return;
    try {
      const list = await A.call('nitai_devices');
      box.innerHTML = list.map((d) => `<div class="hrow"><span><b>${escapeHtml(d.device)}</b>${d.current ? ' <span class="chip g">המכשיר הזה</span>' : ''}<br><span class="muted" style="font-size:12px">שימוש אחרון ${escapeHtml(fmtTime(d.last_used))} • התחבר ${escapeHtml(fmtDate(d.created_at))}</span></span>${d.current ? '' : `<button class="btn btn-ghost btn-sm" data-dev="${escapeHtml(d.id)}">ניתוק</button>`}</div>`).join('');
      $$('[data-dev]', box).forEach((x) => x.onclick = async () => { try { await A.call('nitai_sign_out_device', { id: x.dataset.dev }); toast('המכשיר נותק', 'ok'); loadDevices(); } catch (e) { toast(A.errText(e), 'err'); } });
    } catch (e) { box.textContent = A.errText(e); }
  };
  $('#pv-others', entry).onclick = async () => { try { const r = await A.call('nitai_sign_out_all', { keep_this: true }); toast(`נותקו ${r.signed_out} מכשירים`, 'ok'); loadDevices(); } catch (e) { toast(A.errText(e), 'err'); } };
  $('#pv-all', entry).onclick = async () => {
    if (!(await confirmBox('ניתוק מכל המכשירים', 'תצטרך להתחבר מחדש גם כאן.', { ok: 'ניתוק', danger: true }))) return;
    try { await A.call('nitai_sign_out_all', { keep_this: false }); } catch (e) { /* ignore */ }
    await A.logout(); onDeleted();
  };
  const start = $('#tf-start', entry);
  if (start) start.onclick = async () => {
    try {
      const r = await A.call('nitai_2fa_setup');
      const key = r.secret.replace(/(.{4})/g, '$1 ').trim();
      $('#pv-2fa', entry).innerHTML = `<ol style="margin:0;padding-inline-start:18px;display:grid;gap:6px"><li>פותחים אפליקציית אימות בטלפון ובוחרים להוסיף חשבון בהזנה ידנית.</li><li>שם החשבון: משחק ניתאי. המפתח:<div class="tf-key" dir="ltr">${escapeHtml(key)}</div><button class="btn btn-ghost btn-sm" id="tf-copy" type="button">העתקת המפתח</button> <a class="btn btn-ghost btn-sm" href="${escapeHtml(r.uri)}">פתיחה באפליקציה בטלפון הזה</a></li><li>כותבים כאן את הקוד בן 6 הספרות שהאפליקציה מציגה.</li></ol>
        <div class="row" style="gap:8px;margin-top:8px"><input id="tf-code1" inputmode="numeric" maxlength="6" dir="ltr" placeholder="123456" style="flex:1"><button class="btn btn-primary" id="tf-on">הפעלה</button></div>`;
      $('#tf-copy', entry).onclick = async () => { try { await navigator.clipboard.writeText(r.secret); toast('המפתח הועתק', 'ok'); } catch (e) { toast('סמן את המפתח והעתק ידנית'); } };
      $('#tf-on', entry).onclick = async () => { try { const np = await A.call('nitai_2fa_enable', { code: $('#tf-code1', entry).value.trim() }); A.setProfile(np); onProfile(np); toast('האימות הדו-שלבי הופעל', 'ok'); redraw(); } catch (e) { toast(A.errText(e), 'err'); } };
    } catch (e) { toast(A.errText(e), 'err'); }
  };
  const off = $('#tf-off', entry);
  if (off) off.onclick = async () => { try { const np = await A.call('nitai_2fa_disable', { password: await pw($('#tf-pass', entry).value), code: $('#tf-code', entry).value.trim() }); A.setProfile(np); onProfile(np); toast('האימות הדו-שלבי כובה', 'ok'); redraw(); } catch (e) { toast(e && e.message === 'bad_login' ? 'הסיסמה לא נכונה' : A.errText(e), 'err'); } };
  $('#ed-pass', entry).onclick = async () => {
    const o = $('#ed-old', entry).value, nw = $('#ed-new', entry).value;
    if (nw.length < 6) return toast(A.ERR_HE.bad_password, 'err');
    try { await A.call('nitai_update_profile', { password: await pw(o), new_password: await pw(nw) }); toast('הסיסמה הוחלפה, ושאר המכשירים נותקו', 'ok'); $('#ed-old', entry).value = ''; $('#ed-new', entry).value = ''; loadDevices(); } catch (e) { toast(e && e.message === 'bad_login' ? 'הסיסמה הנוכחית לא נכונה' : A.errText(e), 'err'); }
  };
  $('#dl-go', entry).onclick = async () => {
    if ($('#dl-word', entry).value.trim() !== 'מחק') return toast(A.ERR_HE.confirm_needed, 'err');
    if (!(await confirmBox('מחיקת החשבון', 'זו הפעם האחרונה לחזור בך. החשבון וכל הנתונים שלו יימחקו לצמיתות.', { ok: 'מחיקה לצמיתות', danger: true }))) return;
    try {
      await A.call('nitai_delete_account', { password: await pw($('#dl-pass', entry).value), code: ($('#dl-code', entry) || { value: '' }).value.trim(), confirm: 'מחק' });
      await A.forget(); toast('החשבון נמחק', 'ok'); onDeleted();
    } catch (e) { toast(e && e.message === 'bad_login' ? 'הסיסמה לא נכונה' : A.errText(e), 'err'); }
  };
  loadBlocks(); loadDevices();
}

function matchDetail(m) {
  if (!m) return;
  const s = m.stats || {};
  const bar = (label, a, b, pct = false) => {
    if (a == null && b == null) return '';
    const t = (a || 0) + (b || 0) || 1;
    return `<div class="cmp"><b>${n(a == null ? '-' : a + (pct ? '%' : ''))}</b><span>${label}</span><b>${n(b == null ? '-' : b + (pct ? '%' : ''))}</b><i><i style="width:${((a || 0) / t) * 100}%"></i></i></div>`;
  };
  openModal(`<h2>${m.result === 'W' ? '🏆 ניצחון' : m.result === 'D' ? '🤝 תיקו' : '😔 הפסד'}</h2>
    <p style="font-size:20px;font-weight:900;text-align:center"><bdi>${escapeHtml(m.my_team)}</bdi> ${n(`${m.my_goals} - ${m.opp_goals}`)} <bdi>${escapeHtml(m.opp_team)}</bdi></p>
    ${s.pens ? `<p class="muted" style="text-align:center">פנדלים ${n(`${s.pens[0]}-${s.pens[1]}`)}</p>` : ''}
    <p class="muted" style="text-align:center;margin-top:0">${escapeHtml(A.MODE_HE[m.mode] || m.mode)} • ${escapeHtml(fmtTime(m.played_at))} • ${n(Math.round(m.duration_s / 60))} דקות משחק${s.home != null ? ` • ${s.home ? 'בית' : 'חוץ'}` : ''}</p>
    <div class="cmp-head"><span>${escapeHtml(m.my_team)}</span><span>${escapeHtml(m.opp_team)}</span></div>
    ${bar('החזקת כדור', s.possession, s.opp_possession, true)}${bar('בעיטות', s.shots, s.opp_shots)}${bar('למסגרת', s.on_target, s.opp_on_target)}
    ${s.passes != null ? `<p class="muted" style="text-align:center">מסירות ${n(s.passes)} • דיוק ${n((s.pass_acc || 0) + '%')} • תיקולים ${n(s.tackles || 0)} • הצלות ${n(s.saves || 0)}</p>` : ''}
    <div class="stat-grid sm"><div class="sg"><b>${n((m.rating_after - m.rating_before >= 0 ? '+' : '') + (m.rating_after - m.rating_before))}</b><span>דירוג</span></div><div class="sg"><b>${n('+' + m.xp_gained)}</b><span>נק׳ ניסיון</span></div><div class="sg"><b>${n('+' + m.coins_gained)}</b><span>מטבעות</span></div></div>
    <div class="foot"><button class="btn btn-primary" data-close>סגירה</button></div>`);
}

// ===================== טבלאות דירוג =====================
const LB_TABS = [['global', 'עולמי'], ['country', 'המדינה שלי'], ['friends', 'חברים'], ['weekly', 'השבוע'], ['monthly', 'החודש'], ['season', 'העונה'], ['mode', 'לפי מצב']];
export function showLeaderboards(entry, { back, onProfile } = {}) {
  let kind = 'global', mode = 'quick', rows = null, err = '';
  const signed = A.signedIn();
  const load = async () => {
    rows = null; err = ''; draw();
    try { rows = await A.call('nitai_leaderboard', { kind, mode, limit: 50 }); } catch (e) { err = A.errText(e); rows = []; }
    if (entry.querySelector('.lb')) draw();
  };
  const draw = () => {
    const ptsLabel = ['weekly', 'monthly', 'mode'].includes(kind) ? 'נקודות שהרוויח' : kind === 'season' ? 'דירוג עונתי' : 'דירוג';
    entry.innerHTML = `<div id="entry-bg"></div><div class="home-vignette sub"></div><div class="lb dash" dir="rtl">
      <div class="row dash-top"><button class="btn btn-ghost btn-sm" data-act="back">→ חזרה</button><h2 style="font-size:24px;font-weight:900;margin:0 8px">🏆 טבלאות דירוג</h2></div>
      <nav class="dash-tabs" role="tablist">${LB_TABS.filter(([k]) => signed || (k !== 'friends' && k !== 'country')).map(([k, v]) => `<button role="tab" data-k="${k}" class="${kind === k ? 'on' : ''}" aria-selected="${kind === k}">${v}</button>`).join('')}</nav>
      ${kind === 'mode' ? `<div class="row" style="margin:8px 0"><label class="f" style="width:auto">מצב משחק<select id="lb-mode">${Object.entries(A.MODE_HE).filter(([k]) => k !== 'training').map(([k, v]) => `<option value="${k}" ${mode === k ? 'selected' : ''}>${escapeHtml(v)}</option>`).join('')}</select></label></div>` : ''}
      <div class="card">${rows === null ? '<p class="muted">טוען...</p>' : err ? `<p>${escapeHtml(err)}</p>` : !rows.length ? `<p class="muted">${kind === 'friends' ? 'עוד אין לך חברים עם משחקים. אפשר להוסיף חברים במסך החברים.' : 'עוד אין שחקנים בטבלה הזאת. המשחק הבא שלך יכניס אותך אליה.'}</p>` : `
        <div class="lb-table" role="table">
          <div class="lb-row head" role="row"><span>#</span><span>שחקן</span><span>ליגה</span><span>${ptsLabel}</span><span>משחקים</span><span>ניצחונות</span></div>
          ${rows.map((r) => `<button class="lb-row ${r.me ? 'me' : ''} ${r.position <= 3 ? 'top' + r.position : ''}" role="row" data-u="${escapeHtml(r.username)}"><span class="pos">${r.position <= 3 ? ['🥇', '🥈', '🥉'][r.position - 1] : n(r.position)}</span><span class="who">${avatarOf(r, 30)}<span><b>${escapeHtml(r.display_name)}</b><em>רמה ${n(r.level)} • ${escapeHtml(A.countryHe(r.country))}</em></span></span><span>${divisionBadge(r.division)}</span><span class="pts">${n(['weekly', 'monthly', 'mode'].includes(kind) ? ((r.points > 0 ? '+' : '') + r.points) : r.rating)}</span><span>${n(r.matches)}</span><span>${n(r.win_pct + '%')}</span></button>`).join('')}
        </div>`}</div>
      <p class="muted" style="font-size:12.5px">הדירוג מחושב בשרת לפי תוצאה, רמת הקושי וחוזק הקבוצות. משחקי אימון לא נספרים.</p>
    </div>`;
    $('[data-act=back]', entry).onclick = () => back && back();
    $$('[data-k]', entry).forEach((b) => b.onclick = () => { sfx('click'); kind = b.dataset.k; load(); });
    const ms = $('#lb-mode', entry); if (ms) ms.onchange = () => { mode = ms.value; load(); };
    $$('[data-u]', entry).forEach((b) => b.onclick = () => onProfile ? onProfile(b.dataset.u) : publicProfile(b.dataset.u));
  };
  load();
}

// ===================== פרופיל של שחקן אחר =====================
export async function publicProfile(username) {
  const md = openModal('<p class="muted">טוען...</p>');
  try {
    const p = await A.call('nitai_public_profile', { username });
    const me = A.current();
    md.m.innerHTML = `<div class="row" style="gap:14px;align-items:center">${avatarOf(p, 64)}<div><h2 style="margin:0">${escapeHtml(p.display_name)}</h2><div class="muted"><span dir="ltr">@${escapeHtml(p.username)}</span> • ${escapeHtml(A.countryHe(p.country))} • רמה ${n(p.level)}${p.online != null ? ` • <span class="online-dot ${p.online ? 'on' : ''}"></span>${p.online ? 'מחובר' : 'לא מחובר'}` : ''}</div></div><span class="sp"></span>${divisionBadge(p.division, true)}</div>
      ${p.private ? '<p class="muted">הפרופיל הזה פרטי. רק חברים רואים אותו.</p>' : p.stats_hidden ? `<p class="muted">המשתמש בחר להסתיר את הסטטיסטיקה שלו.</p>${p.history_hidden ? '' : ''}` : `
      <div class="stat-grid sm" style="margin-top:12px"><div class="sg"><b>${n(p.rating)}</b><span>דירוג</span></div><div class="sg"><b>${n('#' + p.global_rank)}</b><span>בעולם</span></div><div class="sg"><b>${n(p.matches)}</b><span>משחקים</span></div><div class="sg"><b>${n(p.win_pct + '%')}</b><span>ניצחונות</span></div><div class="sg"><b>${n(p.goals_for)}</b><span>שערים</span></div><div class="sg"><b>${n(p.best_streak)}</b><span>רצף שיא</span></div></div>
      ${p.achievements && p.achievements.length ? `<p style="font-size:22px;margin:10px 0 0" title="הישגים">${p.achievements.slice(0, 12).map((a) => `<span title="${escapeHtml(a.name)}">${a.icon}</span>`).join(' ')}</p>` : ''}
      ${p.recent && p.recent.length ? `<div class="muted" style="font-size:12.5px;margin:10px 0 4px">משחקים אחרונים</div>${p.recent.slice(0, 5).map((m) => `<div class="hrow"><span class="fr ${m.result}">${m.result === 'W' ? 'נ' : m.result === 'D' ? 'ת' : 'ה'}</span><span><bdi>${escapeHtml(m.my_team)}</bdi> ${n(`${m.my_goals}-${m.opp_goals}`)} <bdi>${escapeHtml(m.opp_team)}</bdi></span><span class="muted">${escapeHtml(A.MODE_HE[m.mode] || '')}</span></div>`).join('')}` : ''}`}
      <div class="foot">${me && me.username !== p.username ? `${p.is_friend ? '' : '<button class="btn btn-ghost" data-act="add">➕ בקשת חברות</button>'}<button class="btn btn-ghost" data-act="block">🚫 חסימה</button>` : ''}<button class="btn btn-primary" data-close>סגירה</button></div>`;
    md.m.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => md.close());
    const add = md.m.querySelector('[data-act=add]');
    const blk = md.m.querySelector('[data-act=block]');
    if (blk) blk.onclick = async () => { if (!(await confirmBox('חסימת משתמש', `לחסום את ${p.display_name}?`, { ok: 'חסימה', danger: true }))) return; try { await A.call('nitai_block', { username: p.username }); toast('המשתמש נחסם', 'ok'); md.close(); } catch (e) { toast(A.errText(e), 'err'); } };
    if (add) add.onclick = async () => { try { const r = await A.call('nitai_friend_request', { username: p.username }); toast(r.status === 'accepted' ? 'אתם חברים עכשיו' : 'בקשת החברות נשלחה', 'ok'); add.remove(); } catch (e) { toast(A.errText(e), 'err'); } };
  } catch (e) {
    md.m.innerHTML = `<p>${escapeHtml(A.errText(e))}</p><div class="foot"><button class="btn btn-primary" data-close>סגירה</button></div>`;
    md.m.querySelector('[data-close]').onclick = () => md.close();
  }
}

// ===================== חברים =====================
export function showFriends(entry, { back } = {}) {
  let list = null, err = '';
  const load = async () => {
    try { list = await A.call('nitai_friends'); err = ''; } catch (e) { err = A.errText(e); list = []; }
    if (entry.querySelector('.fr-screen')) draw();
  };
  const draw = () => {
    const incoming = (list || []).filter((f) => f.status === 'pending' && f.incoming);
    const outgoing = (list || []).filter((f) => f.status === 'pending' && !f.incoming);
    const friends = (list || []).filter((f) => f.status === 'accepted');
    const card = (f) => `<div class="friend"><button class="fr-who" data-u="${escapeHtml(f.username)}">${avatarOf(f, 44)}<span class="online-dot ${f.online ? 'on' : ''}" title="${f.online ? 'מחובר' : 'לא מחובר'}"></span><span><b>${escapeHtml(f.display_name)}</b><em><span dir="ltr">@${escapeHtml(f.username)}</span> • רמה ${n(f.level)} • ${f.online ? 'מחובר עכשיו' : 'לא מחובר'}</em></span></button>${divisionBadge(f.division)}<span class="pts">${n(f.rating)}</span>
      ${f.status === 'accepted' ? `<button class="btn btn-ghost btn-sm" data-cmp="${escapeHtml(f.username)}">השוואה</button><button class="btn btn-ghost btn-sm" data-rm="${escapeHtml(f.username)}" aria-label="הסרה מהחברים">✕</button>`
        : f.incoming ? `<button class="btn btn-primary btn-sm" data-ok="${escapeHtml(f.username)}">אישור</button><button class="btn btn-ghost btn-sm" data-no="${escapeHtml(f.username)}">דחייה</button>`
          : `<span class="muted" style="font-size:12.5px">ממתין לאישור</span><button class="btn btn-ghost btn-sm" data-rm="${escapeHtml(f.username)}">ביטול</button>`}</div>`;
    entry.innerHTML = `<div id="entry-bg"></div><div class="home-vignette sub"></div><div class="fr-screen dash" dir="rtl">
      <div class="row dash-top"><button class="btn btn-ghost btn-sm" data-act="back">→ חזרה</button><h2 style="font-size:24px;font-weight:900;margin:0 8px">👥 חברים</h2></div>
      <div class="card"><form class="row" id="fr-add" style="gap:8px;flex-wrap:wrap"><input id="fr-name" dir="auto" placeholder="שם המשתמש של החבר" maxlength="16" style="flex:1;min-width:180px"><button class="btn btn-primary">שליחת בקשה</button></form>
        <p class="muted" style="font-size:12.5px;margin:8px 0 0">שם המשתמש שלך: <b dir="ltr">${escapeHtml((A.current() || {}).username || '')}</b>. אפשר לתת אותו לחבר כדי שישלח לך בקשה.</p></div>
      ${err ? `<div class="card err-card">${escapeHtml(err)}</div>` : ''}
      ${list === null ? '<div class="card"><p class="muted">טוען...</p></div>' : ''}
      ${incoming.length ? `<div class="card"><h3>בקשות חדשות (${n(incoming.length)})</h3>${incoming.map(card).join('')}</div>` : ''}
      ${list ? `<div class="card"><h3>החברים שלך (${n(friends.length)})</h3>${friends.length ? friends.map(card).join('') : '<p class="muted">עוד אין חברים. שלח בקשה לפי שם משתמש.</p>'}</div>` : ''}
      ${outgoing.length ? `<div class="card"><h3>בקשות ששלחת</h3>${outgoing.map(card).join('')}</div>` : ''}
    </div>`;
    $('[data-act=back]', entry).onclick = () => back && back();
    $('#fr-add', entry).onsubmit = async (e) => {
      e.preventDefault();
      const u = $('#fr-name', entry).value.trim(); if (!u) return;
      try { const r = await A.call('nitai_friend_request', { username: u }); toast(r.status === 'accepted' ? 'אתם חברים עכשיו' : 'בקשת החברות נשלחה', 'ok'); load(); } catch (er) { toast(A.errText(er), 'err'); }
    };
    $$('[data-u]', entry).forEach((b) => b.onclick = () => publicProfile(b.dataset.u));
    $$('[data-ok]', entry).forEach((b) => b.onclick = async () => { try { await A.call('nitai_friend_respond', { username: b.dataset.ok, accept: true }); toast('אתם חברים עכשיו', 'ok'); load(); } catch (e) { toast(A.errText(e), 'err'); } });
    $$('[data-no]', entry).forEach((b) => b.onclick = async () => { try { await A.call('nitai_friend_respond', { username: b.dataset.no, accept: false }); load(); } catch (e) { toast(A.errText(e), 'err'); } });
    $$('[data-rm]', entry).forEach((b) => b.onclick = async () => { if (!(await confirmBox('הסרה', `להסיר את ${b.dataset.rm}?`, { ok: 'הסרה', danger: true }))) return; try { await A.call('nitai_friend_respond', { username: b.dataset.rm, accept: false }); load(); } catch (e) { toast(A.errText(e), 'err'); } });
    $$('[data-cmp]', entry).forEach((b) => b.onclick = () => compare(list.find((f) => f.username === b.dataset.cmp)));
  };
  draw();
  load();
}

function compare(f) {
  const me = A.current();
  if (!f || !me) return;
  const row = (label, a, b, better = 'high') => {
    const win = a === b ? '' : (better === 'high' ? a > b : a < b) ? 'a' : 'b';
    const t = Math.abs(a) + Math.abs(b) || 1;
    return `<div class="cmp ${win}"><b>${n(a)}</b><span>${label}</span><b>${n(b)}</b><i><i style="width:${(Math.abs(a) / t) * 100}%"></i></i></div>`;
  };
  openModal(`<h2>⚔️ השוואה</h2>
    <div class="cmp-head"><span>${avatarOf(me, 40)} ${escapeHtml(me.display_name)}</span><span>${escapeHtml(f.display_name)} ${avatarOf(f, 40)}</span></div>
    ${row('דירוג', me.rating, f.rating)}${row('רמה', me.level, f.level)}${row('משחקים', me.matches, f.matches)}${row('ניצחונות', me.wins, f.wins)}
    ${row('אחוז ניצחונות', +me.win_pct, +f.win_pct)}${row('שערים', me.goals_for, f.goals_for)}${row('רצף שיא', me.best_streak, f.best_streak)}${row('הפסדים', me.losses, f.losses, 'low')}
    <div class="row" style="justify-content:space-around;margin-top:10px">${divisionBadge(me.division, true)}${divisionBadge(f.division, true)}</div>
    <div class="foot"><button class="btn btn-primary" data-close>סגירה</button></div>`);
}

// הודעה אחרי משחק שנרשם בשרת
export function toastServerResult(r) {
  if (!r) return;
  const d = r.rating_delta || 0;
  toast(r.rated ? `דירוג ${d >= 0 ? '+' : ''}${d} • +${r.xp} נק׳ ניסיון • +${r.coins} 🪙` : `+${r.xp} נק׳ ניסיון • +${r.coins} 🪙 (אימון לא נספר לדירוג)`, 'ok');
  let t = 900;
  if (r.promoted) { setTimeout(() => { sfx('goal'); toast(`⬆️ עלית לליגת ${A.DIVISIONS[r.division].he}!`, 'ok'); }, t); t += 900; }
  if (r.demoted) { setTimeout(() => toast(`ירדת לליגת ${A.DIVISIONS[r.division].he}. המשחק הבא הוא הזדמנות לחזור`), t); t += 900; }
  if (r.level_up) { setTimeout(() => toast(`עלית לרמה ${r.level_up}!`, 'ok'), t); t += 900; }
  (r.missions || []).forEach((m) => { setTimeout(() => toast(`🎯 משימה הושלמה: ${m.text}`, 'ok'), t); t += 900; });
  (r.achievements || []).forEach((a) => { setTimeout(() => toast(`${a.icon} הישג חדש: ${a.name}`, 'ok'), t); t += 900; });
}


// ===================== ניהול משתמשים (רק למנהל) =====================
const ST_HE = { pending: ['⏳ ממתין לאישור', 'pend'], approved: ['✔ מאושר', 'ok'], blocked: ['⛔ חסום', 'blk'] };
async function adminPanel(box) {
  if (!box) return;
  let users = [], filt = 'pending', q = '';
  const load = async () => {
    try { users = await A.call('nitai_admin_users'); if (!users.some((u) => u.status === 'pending') && filt === 'pending') filt = 'all'; draw(); }
    catch (e) { box.innerHTML = `<div class="card err-card">${escapeHtml(A.errText(e))}</div>`; }
  };
  const draw = () => {
    const cnt = (k) => users.filter((u) => k === 'all' || u.status === k).length;
    const list = users.filter((u) => (filt === 'all' || u.status === filt) && (!q || (u.username + ' ' + u.display_name).toLowerCase().includes(q.toLowerCase())));
    const chip = (k, l) => `<button class="st-chip ${filt === k ? 'on' : ''}" data-af="${k}">${l} <bdi class="num">${cnt(k)}</bdi></button>`;
    box.innerHTML = `<div class="card adm-card">
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0">🛡️ ניהול משתמשים</h3><span class="sp"></span><button class="btn btn-ghost btn-sm" data-ar="1">↻ רענון</button></div>
      <p class="muted" style="margin:6px 0 10px;font-size:13px">משתמש חדש לא יכול להיכנס עד שמאשרים אותו כאן. חסימה מנתקת אותו מכל המכשירים. מחיקה מוחקת את החשבון ואת כל הנתונים שלו לתמיד.</p>
      <div class="st-bar">${chip('pending', '⏳ ממתינים')}${chip('approved', '✔ מאושרים')}${chip('blocked', '⛔ חסומים')}${chip('all', 'הכל')}<span class="sp"></span><input class="adm-q" type="search" placeholder="חיפוש שם" value="${escapeHtml(q)}" aria-label="חיפוש משתמש"></div>
      <div class="adm-list">${list.map((u) => {
        const [sl, sk] = ST_HE[u.status] || ST_HE.approved;
        const btns = u.me ? '<span class="muted" style="font-size:12.5px">זה אתה</span>' : u.is_admin ? '<span class="muted" style="font-size:12.5px">🛡️ מנהל</span>'
          : (u.status === 'pending' ? `<button class="btn btn-gold btn-sm" data-aa="approve" data-id="${u.id}">✔ אישור</button>` : '')
          + (u.status === 'blocked' ? `<button class="btn btn-ghost btn-sm" data-aa="unblock" data-id="${u.id}">ביטול חסימה</button>` : `<button class="btn btn-ghost btn-sm" data-aa="block" data-id="${u.id}">⛔ חסימה</button>`)
          + `<button class="btn btn-danger btn-sm" data-aa="delete" data-id="${u.id}">🗑 מחיקה</button>`;
        return `<div class="adm-row ${sk}">${avatarOf(u, 44)}<div class="adm-info"><b>${escapeHtml(u.display_name)}</b> <span class="muted" dir="ltr">@${escapeHtml(u.username)}</span>${u.online ? ' <span class="adm-on">● מחובר</span>' : ''}
          <div class="muted" style="font-size:12px"><span class="adm-st ${sk}">${sl}</span> • נרשם ${escapeHtml(fmtDate(u.created_at))} • <bdi class="num">${u.matches}</bdi> משחקים • רמה <bdi class="num">${u.level}</bdi></div></div>
          <div class="adm-act">${btns}</div></div>`;
      }).join('') || '<p class="muted" style="text-align:center;padding:14px">אין משתמשים ברשימה הזאת</p>'}</div></div>`;
    $$('[data-af]', box).forEach((b) => (b.onclick = () => { filt = b.dataset.af; draw(); }));
    const qi = $('.adm-q', box); qi.oninput = () => { q = qi.value; const pos = qi.selectionStart; draw(); const n2 = $('.adm-q', box); n2.focus(); try { n2.setSelectionRange(pos, pos); } catch (e) { /* ignore */ } };
    $('[data-ar]', box).onclick = () => load();
    $$('[data-aa]', box).forEach((b) => (b.onclick = async () => {
      const u = users.find((x) => x.id === b.dataset.id); if (!u) return;
      const act = b.dataset.aa;
      let confirmWord = '';
      if (act === 'block' && !(await confirmBox('לחסום את ' + u.display_name + '?', 'המשתמש ינותק מכל המכשירים ולא יוכל להיכנס עד שתבטל את החסימה. הנתונים שלו נשמרים.', { ok: 'חסימה' }))) return;
      if (act === 'delete') {
        if (!(await confirmBox('למחוק את ' + u.display_name + ' לתמיד?', 'החשבון, הדירוג, ההישגים והקריירות השמורות שלו יימחקו ואי אפשר לשחזר אותם.', { ok: 'מחיקה לתמיד' }))) return;
        confirmWord = u.username;
      }
      b.disabled = true;
      try {
        await A.call('nitai_admin_set', { id: u.id, action: act, confirm: confirmWord });
        toast(act === 'approve' ? `${u.display_name} אושר ויכול להיכנס` : act === 'block' ? `${u.display_name} נחסם` : act === 'unblock' ? `החסימה של ${u.display_name} בוטלה` : `${u.display_name} נמחק`, 'ok');
        sfx('click');
        try { await A.refresh(); } catch (e) { /* ignore */ }
        await load();
      } catch (e) { b.disabled = false; toast(A.errText(e), 'err'); }
    }));
  };
  await load();
}
