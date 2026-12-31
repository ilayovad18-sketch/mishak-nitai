// מסכי בחירה: כרטיס קבוצה גדול עם חצים לליגה ולקבוצה, כוכבים ודירוגי התקפה, קשר והגנה, ורשת מאמנים.
// העיצוב מקורי של המשחק.
import { LEAGUES, LEAGUE_KEYS, CLUB_TEMPLATES } from './data.js';
import { escapeHtml, hashStr, clamp } from './util.js';
import { crestImg, kitSwatch, portraitSvg } from './art.js';

const ATT = ['ST', 'LW', 'RW', 'CAM'], MID = ['CM', 'CDM', 'CAM'], DEF = ['CB', 'LB', 'RB'];
function topAvg(list, pos, n) {
  const s = list.filter((p) => pos.includes(p.pos)).map((p) => p.ovr).sort((a, b) => b - a).slice(0, n);
  return s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : 0;
}
// דירוגי קווים לפי הסגל (תבנית או מועדון בנוי)
export function lineRatings(club) {
  const sq = club.squad || club.players || [];
  return { att: topAvg(sq, ATT, 3) || club.strength, mid: topAvg(sq, MID, 3) || club.strength, def: topAvg(sq, DEF, 4) || club.strength };
}
// ממוצע הליגה לכל קו, כדי להראות חץ למעלה או למטה
const avgCache = {};
function leagueAvg(lk) {
  if (avgCache[lk]) return avgCache[lk];
  const cl = clubsOf(lk).map(lineRatings);
  const m = (k) => cl.reduce((t, r) => t + r[k], 0) / Math.max(1, cl.length);
  return (avgCache[lk] = { att: m('att'), mid: m('mid'), def: m('def') });
}
function arrow(v, avg) { return v >= avg + 1.5 ? '<em class="up">▲</em>' : v <= avg - 1.5 ? '<em class="dn">▼</em>' : '<em class="eq">–</em>'; }
export function starsOf(strength) { return clamp(Math.round(((strength - 58) / 5.2) * 2) / 2, 0.5, 5); }
export function starsHtml(strength) {
  const s = starsOf(strength);
  return `<span class="pk-stars" aria-label="${s} כוכבים"><span class="pk-stars-bg">★★★★★</span><span class="pk-stars-fg" style="width:${s * 20}%">★★★★★</span></span>`;
}
export function flagHtml(lk) {
  const f = LEAGUES[lk].flag || ['#fff', '#1d4ed8'];
  return `<span class="pk-flag" style="--f1:${f[0]};--f2:${f[1]}" aria-hidden="true"></span>`;
}

export function clubsOf(lk) { return CLUB_TEMPLATES.filter((c) => c.league === lk).sort((x, y) => y.strength - x.strength); }

// כרטיס בחירה. key מזהה את הצד (למשל h או a), label כותרת קטנה למעלה
export function pickCardHtml(key, lk, club, label, extra = '') {
  const r = lineRatings(club);
  return `<div class="pk-card" data-pk="${key}" data-sidelabel="${key === 'a' ? 'חוץ' : key === 'h' ? 'בית' : ''}">
    ${label ? `<div class="pk-label">${label}</div>` : ''}
    <div class="pk-step pk-league"><button class="pk-arrow" data-pkl="${key}" data-d="-1" aria-label="הליגה הקודמת">›</button><span class="pk-step-mid">${flagHtml(lk)}<b>${escapeHtml(LEAGUES[lk].short)}</b></span><button class="pk-arrow" data-pkl="${key}" data-d="1" aria-label="הליגה הבאה">‹</button></div>
    <div class="pk-main">
      <div class="pk-step pk-team"><button class="pk-arrow" data-pkc="${key}" data-d="-1" aria-label="הקבוצה הקודמת">›</button><h3>${escapeHtml(club.name)}</h3><button class="pk-arrow" data-pkc="${key}" data-d="1" aria-label="הקבוצה הבאה">‹</button></div>
      <div class="pk-crest">${crestImg(club, 132)}</div>
      ${starsHtml(club.strength)}
      <div class="pk-lines">${[['att', 'התקפה'], ['mid', 'קשר'], ['def', 'הגנה']].map(([k, l]) => `<span><i>${l}</i><b><bdi class="num">${r[k]}</bdi>${arrow(r[k], leagueAvg(lk)[k])}</b></span>`).join('')}</div>
      <div class="pk-kits">${kitSwatch(club.homeColor, club.homeShorts, 30)}${kitSwatch(club.awayColor, club.awayShorts, 30)}</div>
    </div>
    <div class="pk-foot">${escapeHtml(LEAGUES[lk].name)}${extra}</div>
  </div>`;
}

// מחזיר את הליגה או הקבוצה הבאה בסבב
export function stepLeague(lk, d) {
  const i = LEAGUE_KEYS.indexOf(lk);
  return LEAGUE_KEYS[(i + d + LEAGUE_KEYS.length) % LEAGUE_KEYS.length];
}
export function stepClub(lk, name, d, avoid) {
  const list = clubsOf(lk).filter((c) => c.name !== avoid);
  if (!list.length) return name;
  const i = Math.max(0, list.findIndex((c) => c.name === name));
  return list[(i + d + list.length) % list.length].name;
}

// מראה מצויר למאמן לפי השם (אין תמונות של אנשים אמיתיים)
export function coachLook(name) {
  const h = hashStr(name || 'coach') >>> 0;
  const skins = ['light', 'tan', 'tan', 'med', 'med', 'dark'];
  const hairs = ['short', 'shaved', 'short', 'spikes', 'shaved', 'long'];
  const cols = ['#1c1917', '#3f2a1d', '#6b7280', '#9ca3af', '#1c1917', '#d6d3d1'];
  return { name, age: 38 + ((h >>> 12) % 22), skin: skins[h % 6], hair: hairs[(h >>> 4) % 6], hairColor: cols[(h >>> 8) % 6] };
}

// רשת מאמנים: כל מאמן עם הסמל של הקבוצה שלו. selected מסומן
export function coachGridHtml(lk, selected) {
  return `<div class="pk-coaches">${clubsOf(lk).map((c) => `<button class="pk-coach ${c.name === selected ? 'on' : ''}" data-coach-club="${escapeHtml(c.name)}" title="${escapeHtml(c.name)}">
    <span class="pk-coach-face">${portraitSvg(coachLook(c.coach || c.name), '#111827')}</span><span class="pk-coach-cr">${crestImg(c, 26)}</span>
    <b>${escapeHtml(c.coach || 'מאמן')}</b><span class="muted">${escapeHtml(c.name)}</span></button>`).join('')}</div>`;
}

// מחבר את החצים. onLeague(key, d) ו-onClub(key, d)
export function bindPick(root, { onLeague, onClub, onCoach }) {
  root.querySelectorAll('[data-pkl]').forEach((b) => b.addEventListener('click', () => onLeague && onLeague(b.dataset.pkl, +b.dataset.d)));
  root.querySelectorAll('[data-pkc]').forEach((b) => b.addEventListener('click', () => onClub && onClub(b.dataset.pkc, +b.dataset.d)));
  root.querySelectorAll('[data-coach-club]').forEach((b) => b.addEventListener('click', () => onCoach && onCoach(b.dataset.coachClub)));
}
