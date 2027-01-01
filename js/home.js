// מסך הבית: סרגל עליון, אזור כוכב גדול, מצבי משחק, תוכן מומלץ ופעילות אחרונה. כל פריט לחיץ, וגם מקלדת וג׳ויסטיק.
import { escapeHtml, $, $$ } from './util.js';
import { CLUB_TEMPLATES, buildClub, cardTier, TIER_HE, POS_HE, LEAGUES, STAT_LABELS, STAT_LABELS_GK } from './data.js';
import { crestImg, portraitSvg } from './art.js';
import { loadProfile, saveProfile, levelOf, levelProgress, XP_PER_LEVEL, ACHIEVEMENTS, dailyChallenge, NEWS } from './profile.js';

// דרבי ומשחקי ענק, אחד לכל שבוע
const DERBIES = [
  ['Maccabi Tel Aviv', 'Hapoel Tel Aviv', 'הדרבי של תל אביב'], ['Real Madrid', 'Barcelona', 'הקלאסיקו'], ['Inter Milan', 'AC Milan', 'דרבי מילאנו'],
  ['Liverpool', 'Manchester United', 'הקלאסיקו האנגלי'], ['Borussia Dortmund', 'Bayern Munich', 'הקלאסיקר הגרמני'], ['Paris Saint-Germain', 'Marseille', 'הקלאסיקו הצרפתי'],
  ['Beitar Jerusalem', 'Maccabi Haifa', 'משחק העונה בישראל'], ['Arsenal', 'Tottenham Hotspur', 'דרבי צפון לונדון'], ['Roma', 'Lazio', 'דרבי רומא'],
  ['Atlético Madrid', 'Real Madrid', 'דרבי מדריד'], ['Manchester City', 'Manchester United', 'דרבי מנצ׳סטר'], ['Hapoel Be\'er Sheva', 'Maccabi Tel Aviv', 'קרב הצמרת'],
];
const tByEn = (en) => CLUB_TEMPLATES.find((t) => t.en === en);
export function matchOfWeek(d = new Date()) {
  const wk = Math.floor((d - new Date(d.getFullYear(), 0, 1)) / (7 * 864e5));
  const [h, a, title] = DERBIES[(wk + d.getFullYear()) % DERBIES.length];
  return { home: tByEn(h), away: tByEn(a), title };
}

const clubCache = new Map();
function clubOf(t) { if (!clubCache.has(t.name)) clubCache.set(t.name, buildClub(t, 7)); return clubCache.get(t.name); }

// השחקנים הטובים ביותר בכל הליגות
function topPlayers(n = 6) {
  const all = [];
  for (const t of CLUB_TEMPLATES) if (!t.icons) for (const p of t.squad) all.push({ t, p });
  all.sort((x, y) => y.p.ovr - x.p.ovr);
  const out = [], seen = new Set();
  for (const { t, p } of all) {
    if (seen.has(p.name)) continue; seen.add(p.name);
    const club = clubOf(t);
    const full = club.players.find((q) => q.name === p.name);
    if (full) out.push({ p: full, club });
    if (out.length >= n) break;
  }
  return out;
}

export function playerCard(p, club, extra = '') {
  const tier = cardTier(p);
  const labels = p.pos === 'GK' ? STAT_LABELS_GK : STAT_LABELS;
  const stars = Math.max(1, Math.min(5, Math.round((p.ovr - 55) / 8)));
  return `<div class="fut ${tier} home-fut" title="${escapeHtml(p.name)} • ${escapeHtml(TIER_HE[tier] || '')} • ${escapeHtml(POS_HE[p.pos] || p.pos)}" ${extra}>
    <div class="top"><div><div class="ovr">${p.ovr}</div><div class="pos">${p.pos}</div><div class="nat">${escapeHtml(p.nation || '')}</div><div class="cr">${crestImg(club, 18)}</div></div></div>
    <div class="stars">${'★'.repeat(stars)}</div>
    <div class="face">${portraitSvg(p, club.homeColor)}</div>
    <div style="grid-row:3"></div>
    <div class="nm">${escapeHtml(p.name.split(' ').slice(-1)[0])}</div>
    <div class="st">${p.stats.map((s, i) => `<span><b>${s}</b> ${labels[i]}</span>`).join('')}</div>
  </div>`;
}

export const logoSvg = `<svg class="logo-mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lgm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4ade80"/><stop offset="1" stop-color="#0ea5e9"/></linearGradient></defs><path d="M32 3 L58 12 L55 40 Q50 55 32 61 Q14 55 9 40 L6 12 Z" fill="url(#lgm)"/><path d="M32 3 L58 12 L55 40 Q50 55 32 61 Q14 55 9 40 L6 12 Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2.5"/><circle cx="32" cy="31" r="13" fill="#fff"/><path d="M32 24 l6 4.4 -2.3 7 h-7.4 L26 28.4 Z" fill="#0b1220"/><path d="M32 18v6M38 28.4l6-2M35.7 35.4l3.6 5M28.3 35.4l-3.6 5M26 28.4l-6-2" stroke="#0b1220" stroke-width="1.8"/></svg>`;

// איורים מקוריים לכרטיסי המצבים
const ART = {
  store: '<path d="M96 58 h108 l-10 74 h-88 Z" fill="#facc15"/><path d="M122 58 q0-30 28-30 q28 0 28 30" fill="none" stroke="#f8fafc" stroke-width="9" stroke-linecap="round"/><circle cx="150" cy="96" r="16" fill="#0b1220"/><path d="M150 86 l7 5 -3 8 h-8 l-3-8 Z" fill="#f8fafc"/>',
  kickoff: '<circle cx="150" cy="70" r="34" fill="#fff"/><path d="M150 52 l15 11 -6 18 h-18 l-6-18 Z" fill="#0b1220"/><path d="M150 36v16M165 63l15-6M159 81l9 13M141 81l-9 13M135 63l-15-6" stroke="#0b1220" stroke-width="4"/><path d="M40 120 Q100 80 116 74" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-dasharray="6 7" fill="none"/>',
  career: '<rect x="96" y="40" width="108" height="80" rx="10" fill="#0b1220" opacity=".55"/><path d="M110 104 l18-24 16 12 22-30 26 18" stroke="#4ade80" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="192" cy="80" r="6" fill="#fde047"/><path d="M60 128 v-34 q0-14 14-14 h8 q14 0 14 14 v34" fill="#f8fafc" opacity=".85"/><circle cx="78" cy="64" r="13" fill="#f8fafc" opacity=".85"/>',
  ultimate: '<g transform="rotate(-10 120 80)"><rect x="70" y="30" width="62" height="88" rx="8" fill="#fde047"/><rect x="78" y="40" width="46" height="40" rx="6" fill="#ca8a04"/></g><g transform="rotate(8 170 80)"><rect x="136" y="26" width="62" height="90" rx="8" fill="#60a5fa"/><rect x="144" y="36" width="46" height="40" rx="6" fill="#1d4ed8"/></g><path d="M150 120 l6 12 13 2 -10 9 3 13 -12-6 -12 6 3-13 -10-9 13-2 Z" fill="#fff"/>',
  create: '<path d="M150 22 L196 36 L192 86 Q182 116 150 132 Q118 116 108 86 L104 36 Z" fill="#14b8a6" stroke="#f8fafc" stroke-width="5"/><path d="M150 52 v52 M124 78 h52" stroke="#f8fafc" stroke-width="12" stroke-linecap="round"/>',
  tournament: '<path d="M120 32 h60 v20 q0 30 -30 38 q-30 -8 -30 -38 Z" fill="#fde047"/><path d="M120 40 h-16 q0 22 18 26 M180 40 h16 q0 22 -18 26" stroke="#fde047" stroke-width="6" fill="none"/><rect x="142" y="90" width="16" height="18" fill="#eab308"/><rect x="126" y="108" width="48" height="12" rx="3" fill="#ca8a04"/>',
  training: '<path d="M70 120 l14-50 14 50 Z" fill="#f97316"/><path d="M76 98 h16" stroke="#fff" stroke-width="5"/><path d="M200 120 l14-50 14 50 Z" fill="#f97316"/><path d="M206 98 h16" stroke="#fff" stroke-width="5"/><circle cx="150" cy="104" r="16" fill="#fff"/><path d="M110 60 q40 -30 80 0" stroke="#fff" stroke-opacity=".6" stroke-width="3" fill="none" stroke-dasharray="5 6"/>',
  clubs: '<circle cx="110" cy="64" r="18" fill="#f8fafc"/><path d="M80 124 q0-34 30-34 q30 0 30 34 Z" fill="#f8fafc"/><circle cx="190" cy="64" r="18" fill="#38bdf8"/><path d="M160 124 q0-34 30-34 q30 0 30 34 Z" fill="#38bdf8"/><path d="M140 70 h20" stroke="#fde047" stroke-width="6" stroke-linecap="round"/>',
  online: '<circle cx="150" cy="78" r="46" fill="none" stroke="#38bdf8" stroke-width="5"/><ellipse cx="150" cy="78" rx="20" ry="46" fill="none" stroke="#38bdf8" stroke-width="4"/><path d="M104 78 h92 M112 54 h76 M112 102 h76" stroke="#38bdf8" stroke-width="4"/>',
};
const MODES = [
  { id: 'kickoff', title: 'משחק מהיר', sub: 'בוחרים שתי קבוצות ומשחקים מיד', tag: 'KICK OFF', cls: 'm-green', big: true },
  { id: 'career', title: 'קריירה', sub: 'מאמן מועדון או כוכב על המגרש', tag: 'CAREER', cls: 'm-blue', big: true },
  { id: 'ultimate', title: 'הקבוצה שלי', sub: 'חבילות, שחקנים אמיתיים ותקציב', tag: 'MY TEAM', cls: 'm-gold' },
  { id: 'create', title: 'מועדון חדש', sub: 'סמל, תלבושות ואצטדיון, ומתחילים מהליגה הלאומית', tag: 'CREATE CLUB', cls: 'm-teal' },
  { id: 'tournament', title: 'גביע עובד', sub: 'נוקאאוט של 8 קבוצות עד הגמר', tag: 'CUP', cls: 'm-purple' },
  { id: 'training', title: 'מגרש אימונים', sub: 'לומדים את המקשים ומתאמנים', tag: 'TRAINING', cls: 'm-orange' },
  { id: 'clubs', title: 'משחק עם חבר', sub: 'שני שחקנים על אותו מכשיר', tag: '1 נגד 1', cls: 'm-teal' },
  { id: 'store', title: 'החנות', sub: 'מדים, סמלים, שירים, אצטדיונים, חגיגות ושחקני אגדה', tag: 'STORE', cls: 'm-gold' },
  { id: 'online', title: 'אונליין', sub: 'משחק נגד שחקנים אחרים ברשת', tag: 'ONLINE', cls: 'm-slate', soon: true },
];

function timeAgo(ts) {
  const m = Math.round((Date.now() - ts) / 60000);
  if (m < 1) return 'עכשיו'; if (m < 60) return `לפני ${m} דקות`;
  const h = Math.round(m / 60); if (h < 24) return `לפני ${h} שעות`;
  return `לפני ${Math.round(h / 24)} ימים`;
}

// ctx: { actions: { kickoff, career, ultimate, tournament, training, clubs, online, settings, load, playFeatured, continueCareer, quickWith }, saves, latestSave, dev, difficulty, diffOptions, onDevice, onDifficulty, musicOn, onMusic, setHero, persistent }
export function renderHome(entry, ctx) {
  const prof = loadProfile();
  const lvl = levelOf(prof), prog = levelProgress(prof);
  const acc = ctx.account || null;
  const accProg = acc ? Math.max(0, Math.min(100, Math.round(((acc.xp - (acc.level_xp || 0)) / Math.max(1, (acc.next_level_xp || 1) - (acc.level_xp || 0))) * 100))) : 0;
  const mow = matchOfWeek();
  const dc = dailyChallenge();
  const dcDone = !!prof.daily[dc.key];
  const unread = Math.max(0, NEWS.length - (prof.seenNews || 0));
  const heroClub = clubOf(mow.home);
  const heroP = heroClub.players.slice().sort((a, b) => b.ovr - a.ovr)[0];
  if (ctx.setHero && heroP) ctx.setHero({ shirt: heroClub.homeColor, shorts: heroClub.homeShorts, number: heroP.num, name: heroP.name.split(' ').slice(-1)[0].toUpperCase(), skin: heroP.skin, hair: heroP.hair, hairColor: heroP.hairColor, club: heroClub.name });
  const lastTeamT = prof.lastTeam && CLUB_TEMPLATES.find((t) => t.name === prof.lastTeam);
  const tops = topPlayers(6);
  const ls = ctx.latestSave;
  const lsClub = ls && ls.clubs && ls.clubs[ls.club];

  entry.innerHTML = `<div id="entry-bg"></div><div class="home-vignette"></div>
  <div class="home" dir="rtl">
    <header class="topnav">
      <div class="brand">${logoSvg}<div><b>משחק ניתאי</b><span>אלוף הכדורגל • עונת 2026-27</span></div></div>
      <span class="sp"></span>
      ${acc ? `<button class="tn-btn icon" data-nav data-act="leaders" aria-label="טבלאות דירוג" title="טבלאות דירוג">🏆</button><button class="tn-btn icon" data-nav data-act="friends" aria-label="חברים" title="חברים">👥</button>` : ''}
      <button class="tn-btn coins" data-nav data-act="coins" title="מטבעות שמרוויחים ממשחקים"><span>🪙</span><bdi class="num">${(acc ? acc.coins || 0 : prof.coins).toLocaleString('he-IL')}</bdi></button>
      <button class="tn-btn icon" data-nav data-act="music" aria-label="מוזיקת רקע">${ctx.musicOn ? '🔊' : '🔇'}</button>
      <button class="tn-btn icon bell" data-nav data-act="news" aria-label="הודעות">🔔${unread ? `<i class="badge">${unread}</i>` : ''}</button>
      <button class="tn-btn icon" data-nav data-act="settings" aria-label="הגדרות">⚙️</button>
      ${acc ? `<button class="tn-btn profile" data-nav data-act="profile" title="הפרופיל שלי"><span class="ava">${portraitSvg({ name: acc.display_name, skin: (acc.avatar || {}).skin || 'tan', hair: (acc.avatar || {}).hair || 'short', hairColor: (acc.avatar || {}).hairColor }, (acc.avatar || {}).shirt || '#16a34a')}</span><span class="pinfo"><b>${escapeHtml(acc.display_name)}</b><span class="lvl">${ctx.divBadge || ''} רמה <bdi class="num">${acc.level}</bdi><i class="xpbar"><i style="width:${accProg}%"></i></i></span></span></button>`
        : `<button class="tn-btn signin" data-nav data-act="signin" title="כניסה או משתמש חדש">🔑 כניסה</button><button class="tn-btn profile" data-nav data-act="profile"><span class="ava">${portraitSvg({ name: prof.name, ...prof.avatar }, '#16a34a')}</span><span class="pinfo"><b>${escapeHtml(prof.name)}</b><span class="lvl">אורח • רמה <bdi class="num">${lvl}</bdi><i class="xpbar"><i style="width:${Math.round(prog * 100)}%"></i></i></span></span></button>`}
    </header>

    <div class="home-main">
      <section class="hero">
        <span class="hero-kicker">⚡ משחק השבוע • ${escapeHtml(mow.title)}</span>
        <h1 class="hero-title"><span>${escapeHtml(mow.home.name)}</span><em>נגד</em><span>${escapeHtml(mow.away.name)}</span></h1>
        <div class="hero-crests">${crestImg(clubOf(mow.home), 64)}<b>VS</b>${crestImg(clubOf(mow.away), 64)}</div>
        <p class="hero-desc">${escapeHtml(mow.home.stadium || '')} • ${escapeHtml(LEAGUES[mow.home.league]?.name || '')}. ${heroP ? `${escapeHtml(heroP.name)} מוביל את ${escapeHtml(heroClub.name)} בדירוג ${heroP.ovr}.` : ''}</p>
        <div class="hero-cta">
          <button class="btn-play" data-nav data-act="playFeatured"><span>▶</span> שחק עכשיו</button>
          <button class="btn-ghost2" data-nav data-act="kickoff">בחירת קבוצות</button>
        </div>
        <button class="daily ${dcDone ? 'done' : ''}" data-nav data-act="kickoff"><span class="d-ic">${dcDone ? '✅' : '🎯'}</span><span><b>אתגר יומי</b> ${escapeHtml(dc.text)}</span><span class="d-rw">${dcDone ? 'הושלם' : `+${dc.reward} 🪙`}</span></button>
      </section>

      <aside class="activity">
        <h3>הפעילות שלי</h3>
        ${acc ? `<button class="act-card row rank-card" data-nav data-act="profile"><span class="rk-badge">${ctx.divBadge || ''}</span><span><span class="act-l">הדירוג שלי</span><b><bdi class="num">${acc.rating}</bdi> • מקום <bdi class="num">${acc.global_rank}</bdi> בעולם</b><span class="muted" style="font-size:12px"><bdi class="num">${acc.wins}</bdi> ניצחונות מתוך <bdi class="num">${acc.matches}</bdi> משחקים</span></span></button>` : `<button class="act-card row" data-nav data-act="signin"><span style="font-size:26px">🔑</span><span><span class="act-l">משחק כאורח</span><b>כניסה כדי לשמור דירוג והישגים</b></span></button>`}
        ${prof.last ? `<button class="act-card" data-nav data-act="rematch"><span class="act-l">המשחק האחרון • ${escapeHtml(timeAgo(prof.last.at))}</span><span class="act-score"><bdi>${escapeHtml(prof.last.home)}</bdi> <b class="num">${prof.last.hs} - ${prof.last.as}</b> <bdi>${escapeHtml(prof.last.away)}</bdi></span><span class="act-go">שחק שוב ←</span></button>` : '<div class="act-card empty"><span class="act-l">עוד לא שיחקת</span><span>המשחק הראשון שלך יופיע כאן</span></div>'}
        ${lastTeamT ? `<button class="act-card row" data-nav data-act="lastTeam">${crestImg(clubOf(lastTeamT), 38)}<span><span class="act-l">הקבוצה האחרונה</span><b>${escapeHtml(lastTeamT.name)}</b></span></button>` : ''}
        ${acc && acc.is_admin && acc.pending_count ? `<button class="act-card row adm-alert" data-nav data-act="admin"><span style="font-size:26px">🛡️</span><span><span class="act-l">ניהול משתמשים</span><b><bdi class="num">${acc.pending_count}</bdi> ${acc.pending_count === 1 ? 'משתמש חדש מחכה' : 'משתמשים חדשים מחכים'} לאישור</b></span></button>` : ''}
        ${ls ? `<button class="act-card row cont" data-nav data-act="continue">${lsClub ? crestImg(lsClub, 38) : '📂'}<span><span class="act-l">המשך קריירה</span><b>${escapeHtml(ls.club || ls.name || '')}</b><span class="muted" style="font-size:12px">עונה <bdi class="num">${ls.season || 1}</bdi></span></span></button>${(ctx.allSaves || []).length ? `<div class="act-card saves-mini"><span class="act-l">הקריירות שלי • לחיצה על 🗑 מוחקת</span>${ctx.allSaves.slice(0, 5).map((c) => `<div class="sv-row"><span class="sv-nm"><b>${escapeHtml(c.club || c.name || '')}</b> <span class="muted">${c.mode === 'manager' ? (c.ultimate ? 'הקבוצה שלי' : 'מאמן') : 'שחקן'} • עונה <bdi class="num">${c.season || 1}</bdi></span></span><button class="btn btn-ghost btn-sm" data-save-open="${escapeHtml(c.id)}" aria-label="המשך">▶</button><button class="btn btn-danger btn-sm" data-save-del="${escapeHtml(c.id)}" aria-label="מחיקת הקריירה">🗑</button></div>`).join('')}</div>` : ''}` : `<button class="act-card row" data-nav data-act="career"><span style="font-size:26px">👔</span><span><span class="act-l">אין קריירה שמורה</span><b>התחל קריירה חדשה</b></span></button>`}
        <div class="act-card ach"><span class="act-l">הישגים אחרונים • <bdi class="num">${prof.achievements.length}/${Object.keys(ACHIEVEMENTS).length}</bdi></span><div class="ach-row">${prof.achievements.slice(0, 5).map((a) => `<span title="${escapeHtml(ACHIEVEMENTS[a.id]?.text || '')}">${ACHIEVEMENTS[a.id]?.icon || '🏅'}<i>${escapeHtml(ACHIEVEMENTS[a.id]?.name || '')}</i></span>`).join('') || '<span class="muted" style="font-size:13px">נצח משחקים כדי לפתוח הישגים</span>'}</div></div>
        ${ctx.saves > 0 ? `<button class="act-link" data-nav data-act="load">📂 כל הקריירות השמורות (<bdi class="num">${ctx.saves}</bdi>)</button>` : ''}
      </aside>
    </div>

    <section class="modes">
      ${MODES.map((m, i) => `<button class="mode-card ${m.cls} ${m.big ? 'big' : ''}" data-nav data-act="${m.id}" style="--i:${i}"><svg class="mode-art" viewBox="0 0 300 160" aria-hidden="true">${ART[m.id]}</svg><span class="mode-tag">${m.tag}</span><span class="mode-txt"><b>${m.title}</b><span>${m.sub}</span></span>${m.soon ? '<span class="soon">בקרוב</span>' : ''}</button>`).join('')}
    </section>

    <section class="featured">
      <div class="feat-box players"><h3>⭐ השחקנים המובילים</h3><div class="feat-cards">${tops.map(({ p, club }, i) => playerCard(p, club, `style="--d:${i * 0.6}"`)).join('')}</div></div>
      <div class="feat-box news"><h3>📰 מה חדש</h3>${NEWS.slice(0, 4).map((n) => `<div class="news-row"><span>${n.icon}</span><div><b>${escapeHtml(n.title)}</b><p>${escapeHtml(n.text)}</p></div></div>`).join('')}</div>
    </section>

    <footer class="home-foot">
      <div class="seg" role="group" aria-label="סוג מכשיר"><button data-nav data-dev="desktop" class="${ctx.dev === 'desktop' ? 'on' : ''}">🖥️ מחשב</button><button data-nav data-dev="mobile" class="${ctx.dev === 'mobile' ? 'on' : ''}">📱 טלפון</button></div>
      <label class="row" style="gap:6px;font-weight:700;font-size:14px">רמת קושי <select id="q-diff" data-nav style="width:auto;min-height:36px;padding:4px 10px">${ctx.diffOptions}</select></label>
      <span class="sp"></span>
      <span class="muted" style="font-size:12.5px">חצים ו-Enter במקלדת, או ג׳ויסטיק, לניווט</span>
      ${ctx.persistent ? '' : '<span class="banner warn" style="padding:6px 10px">⚠️ הדפדפן חוסם שמירה מקומית</span>'}
    </footer>
  </div>`;

  const A = ctx.actions;
  $$('[data-save-open]', entry).forEach((b) => b.addEventListener('click', () => A.openSave && A.openSave(b.dataset.saveOpen)));
  $$('[data-save-del]', entry).forEach((b) => b.addEventListener('click', () => A.deleteSave && A.deleteSave(b.dataset.saveDel)));
  $$('[data-act]', entry).forEach((b) => b.addEventListener('click', () => {
    const act = b.dataset.act;
    if (act === 'news') return showNews(ctx);
    if (act === 'profile') return acc && A.dashboard ? A.dashboard() : showProfile(ctx);
    if (act === 'admin' && A.dashboard) return A.dashboard('admin');
    if (act === 'leaders' && A.leaders) return A.leaders();
    if (act === 'friends' && A.friends) return A.friends();
    if (act === 'signin' && A.signin) return A.signin();
    if (act === 'coins') return A.store ? A.store() : showCoins(ctx);
    if (act === 'rematch' && prof.last) return A.quickWith(prof.last.home, prof.last.away, prof.last.mine === prof.last.home ? 'home' : 'away');
    if (act === 'lastTeam' && lastTeamT) return A.quickWith(lastTeamT.name, null, 'home');
    if (act === 'playFeatured') return A.quickWith(mow.home.name, mow.away.name, 'home', true);
    if (act === 'music') { ctx.onMusic(); return; }
    if (A[act]) A[act]();
  }));
  $$('[data-dev]', entry).forEach((b) => b.addEventListener('click', () => ctx.onDevice(b.dataset.dev)));
  $('#q-diff', entry).addEventListener('change', (e) => ctx.onDifficulty(e.target.value));
  enableSpatialNav(entry);
}

function showNews(ctx) {
  const p = loadProfile(); p.seenNews = NEWS.length; saveProfile(p);
  ctx.openModal(`<h2>🔔 הודעות ועדכונים</h2>${NEWS.map((n) => `<div class="news-row"><span>${n.icon}</span><div><b>${escapeHtml(n.title)}</b><p>${escapeHtml(n.text)}</p></div></div>`).join('')}<div class="row" style="justify-content:center;margin-top:10px"><button class="btn btn-primary" data-close>סגור</button></div>`);
  const b = document.querySelector('.bell .badge'); if (b) b.remove();
}

function showCoins(ctx) {
  const p = loadProfile();
  ctx.openModal(`<h2>🪙 המטבעות שלך: <bdi class="num">${p.coins.toLocaleString('he-IL')}</bdi></h2><p class="muted">מרוויחים מטבעות מכל משחק: 150 על ניצחון, 70 על תיקו ו-30 על הפסד, ועוד בונוס על אתגר יומי. אין במשחק קניות בכסף אמיתי.</p><div class="row" style="justify-content:center"><button class="btn btn-primary" data-close>הבנתי</button></div>`);
}

function showProfile(ctx) {
  const p = loadProfile();
  const hairs = [['short', 'קצר'], ['spikes', 'קוצים'], ['afro', 'אפרו'], ['long', 'ארוך'], ['bun', 'קוקו'], ['shaved', 'מגולח']];
  const skins = [['light', 'בהיר'], ['tan', 'שזוף'], ['med', 'חום'], ['dark', 'כהה']];
  const md = ctx.openModal(`<h2>👤 הפרופיל שלי</h2>
    <div class="row" style="gap:14px;align-items:center"><span class="ava big">${portraitSvg({ name: p.name, ...p.avatar }, '#16a34a')}</span>
      <div style="flex:1"><label class="f">שם<input id="pf-name" maxlength="18" value="${escapeHtml(p.name)}"></label>
      <div class="muted" style="font-size:13px;margin-top:6px">רמה <bdi class="num">${levelOf(p)}</bdi> • <bdi class="num">${p.xp % XP_PER_LEVEL}/${XP_PER_LEVEL}</bdi> נקודות לרמה הבאה • <bdi class="num">${p.matches}</bdi> משחקים, <bdi class="num">${p.wins}</bdi> ניצחונות, <bdi class="num">${p.goals}</bdi> שערים</div></div></div>
    <div class="grid" style="grid-template-columns:1fr 1fr;gap:10px;margin-top:12px"><label class="f">צבע עור<select id="pf-skin">${skins.map(([k, l]) => `<option value="${k}" ${p.avatar.skin === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label class="f">תסרוקת<select id="pf-hair">${hairs.map(([k, l]) => `<option value="${k}" ${p.avatar.hair === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <h3 style="margin-top:14px">🏅 הישגים</h3><div class="ach-grid">${Object.entries(ACHIEVEMENTS).map(([id, a]) => `<div class="ach-item ${p.achievements.some((x) => x.id === id) ? 'on' : ''}"><span>${a.icon}</span><b>${a.name}</b><i>${a.text}</i></div>`).join('')}</div>
    <div class="row" style="justify-content:center;margin-top:12px"><button class="btn btn-primary" id="pf-save">שמור</button></div>`);
  md.m.querySelector('#pf-save').onclick = () => {
    const q = loadProfile();
    q.name = (md.m.querySelector('#pf-name').value || '').trim().slice(0, 18) || 'ניתאי';
    q.avatar = { ...q.avatar, skin: md.m.querySelector('#pf-skin').value, hair: md.m.querySelector('#pf-hair').value };
    saveProfile(q); md.close(); ctx.refresh();
  };
}

// ניווט במקלדת ובג׳ויסטיק: חצים מזיזים את הבחירה לפריט הקרוב בכיוון, Enter או A בוחרים
let padRaf = 0;
function enableSpatialNav(root) {
  const items = () => $$('[data-nav]', root).filter((el) => el.offsetParent !== null || el.getClientRects().length);
  const move = (dir) => {
    const list = items(); if (!list.length) return;
    const cur = document.activeElement && root.contains(document.activeElement) ? document.activeElement : null;
    if (!cur) { (root.querySelector('.btn-play') || list[0]).focus(); return; }
    const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    let best = null, bd = 1e9;
    for (const el of list) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const dx = x - cx, dy = y - cy;
      const ok = dir === 'left' ? dx < -4 : dir === 'right' ? dx > 4 : dir === 'up' ? dy < -4 : dy > 4;
      if (!ok) continue;
      const main = dir === 'left' || dir === 'right' ? Math.abs(dx) : Math.abs(dy), side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      const d = main + side * 2.2;
      if (d < bd) { bd = d; best = el; }
    }
    if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  };
  const onKey = (e) => {
    if (!document.body.contains(root) || root.classList.contains('hidden') || document.querySelector('.modal-wrap')) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const m = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' }[e.key];
    if (m) { e.preventDefault(); move(m); }
  };
  if (root.__navKey) document.removeEventListener('keydown', root.__navKey);
  root.__navKey = onKey;
  document.addEventListener('keydown', onKey);
  cancelAnimationFrame(padRaf);
  let lastDir = 0, lastA = false;
  const poll = () => {
    if (!document.body.contains(root) || !root.querySelector('.home')) return;
    padRaf = requestAnimationFrame(poll);
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads && [...pads].find((x) => x);
    if (!gp || document.querySelector('.modal-wrap')) return;
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, b = (i) => gp.buttons[i] && gp.buttons[i].pressed;
    let dir = b(14) || ax < -0.6 ? 'left' : b(15) || ax > 0.6 ? 'right' : b(12) || ay < -0.6 ? 'up' : b(13) || ay > 0.6 ? 'down' : null;
    const now = performance.now();
    if (dir && now - lastDir > 220) { move(dir); lastDir = now; }
    if (!dir) lastDir = 0;
    const a = b(0);
    if (a && !lastA && document.activeElement && root.contains(document.activeElement)) document.activeElement.click();
    lastA = a;
  };
  padRaf = requestAnimationFrame(poll);
}

