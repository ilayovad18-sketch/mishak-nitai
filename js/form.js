// מד ביצועים: הציונים של חמשת המשחקים האחרונים של כל שחקן בקבוצה שלך.
// פרצוף עצוב אחרי כמה משחקים חלשים, רגיל באמצע, שמח אחרי משחקים טובים ומצוינים.

const KEEP = 5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ציון של שחקן במשחק לפי הסטטיסטיקה שלו (4.5 עד 9.8)
export function ratingFromStats(x, { isGK = false, pos = '', won = 0, conceded = 0, minutesShare = 1 } = {}) {
  if (!x) return null;
  let r = 6.3;
  r += x.goals * 1.0 + x.assists * 0.6 + x.onTarget * 0.12 + x.tackles * 0.14;
  if (x.passes >= 4) r += (x.passOk / x.passes - 0.72) * 2.2;
  r += won > 0 ? 0.45 : won < 0 ? -0.4 : 0;
  if (isGK) r += x.saves * 0.28 - conceded * 0.32 + (conceded === 0 ? 0.6 : 0);
  else if (['CB', 'LB', 'RB', 'CDM'].includes(pos)) r += -conceded * 0.15 + (conceded === 0 ? 0.35 : 0);
  r = 6 + (r - 6) * clamp(minutesShare, 0.3, 1);
  return Math.round(clamp(r, 4.5, 9.8) * 10) / 10;
}

export function formAvg(p) {
  const h = (p && p.formHist) || [];
  if (!h.length) return null;
  // המשחקים האחרונים שוקלים יותר
  let s = 0, w = 0;
  h.forEach((v, i) => { const k = 1 + i * 0.35; s += v * k; w += k; });
  return s / w;
}

export function formOf(p) {
  const a = formAvg(p);
  const n = ((p && p.formHist) || []).length;
  if (a == null) return { avg: null, n, face: '😐', cls: 'f-none', label: 'עוד לא שיחק', pct: 50 };
  const pct = Math.round(clamp((a - 5) / 3.6, 0, 1) * 100);
  if (a >= 7.7) return { avg: a, n, face: '😄', cls: 'f-top', label: 'בכושר מצוין', pct };
  if (a >= 6.95) return { avg: a, n, face: '🙂', cls: 'f-good', label: 'משחק טוב', pct };
  if (a >= 6.3) return { avg: a, n, face: '😐', cls: 'f-mid', label: 'משחק רגיל', pct };
  return { avg: a, n, face: '😟', cls: 'f-bad', label: n >= 2 ? 'כמה משחקים חלשים, שווה להחליף' : 'משחק חלש', pct };
}

// תג קטן: פרצוף ומד
export function formBadge(p, { bar = true } = {}) {
  const f = formOf(p);
  const tip = f.avg == null ? f.label : `${f.label} • ממוצע ${f.avg.toFixed(1)} ב-${f.n} משחקים אחרונים`;
  return `<span class="form-b ${f.cls}" title="${tip}" aria-label="${tip}"><span class="form-face">${f.face}</span>${bar ? `<span class="form-bar"><i style="width:${f.pct}%"></i></span>` : ''}</span>`;
}

// אחרי משחק: מוסיף ציון לכל שחקן ששיחק
export function updateForm(club, { ratings = null, lineup = null, my = 0, op = 0, userId = null, userRating = null, rnd = Math.random } = {}) {
  if (!club || !club.players) return;
  const ids = new Set(ratings ? Object.keys(ratings) : (lineup || club.lineup || []));
  const won = Math.sign(my - op);
  for (const p of club.players) {
    let r = null;
    if (userId && p.id === userId && userRating != null) r = userRating;
    else if (ratings && ratings[p.id] != null) r = ratings[p.id];
    else if (!ratings && ids.has(p.id)) {
      // משחק בסימולציה: ציון לפי התוצאה והדירוג, עם קצת מזל
      const base = 6.4 + won * 0.4 + ((p.ovr || 70) - 75) * 0.02 + (rnd() - 0.5) * 1.6 - (p.pos === 'GK' ? op * 0.2 : 0);
      r = Math.round(clamp(base, 4.8, 9.4) * 10) / 10;
    }
    if (r == null) continue;
    p.formHist = [...(p.formHist || []), r].slice(-KEEP);
  }
}
