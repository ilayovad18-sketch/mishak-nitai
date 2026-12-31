// גרפיקה מקורית: סמלי מועדונים ב-SVG, פורטרטים מצוירים ודוגמיות מדים.
import { escapeHtml, hashStr, isLight } from './util.js';
import { loadPhotos, savePhoto } from './storage.js';

// תמונות שהמשתמש העלה (נשמרות רק במכשיר שלו). נקראות פעם אחת ומתעדכנות כששומרים
let photoCache = null;
function photos() { return photoCache || (photoCache = loadPhotos()); }
export function setPhoto(key, url) { savePhoto(key, url); photoCache = null; }
export function hasPhoto(key) { return !!photos()[key]; }

export const SKIN = { light: '#f1c9a5', tan: '#d9a77a', med: '#b98258', dark: '#6b4428' };

export const CREST_SHAPES = 5, CREST_PATTERNS = 6;
const SHAPES = [
  'M50 4 L92 16 L88 62 Q80 86 50 98 Q20 86 12 62 L8 16 Z',
  'M50 3 Q86 8 92 20 L90 58 Q84 84 50 98 Q16 84 10 58 L8 20 Q14 8 50 3 Z',
  'M50 3 A47 47 0 1 1 49.9 3 Z',
  'M14 6 H86 V56 Q86 84 50 98 Q14 84 14 56 Z',
];

// סמל מועדון מקורי: מגן או תג עגול בצבעי הקבוצה, עם דוגמה, סמליל ושם. לא העתק של הסמל הרשמי.
const EMBLEMS = [
  // כדור
  '<circle cx="50" cy="50" r="15" fill="#fff" stroke="#0b1220" stroke-width="2.5"/><path d="M50 41 l7 5 -2.7 8.2 h-8.6 L43 46 Z" fill="#0b1220"/><path d="M50 35v6M57 46l7.5-3M54.3 54.2l4.5 6.5M45.7 54.2l-4.5 6.5M43 46l-7.5-3" stroke="#0b1220" stroke-width="2"/>',
  // כוכב
  '<path d="M50 32 l5.6 11.4 12.6 1.8 -9.1 8.9 2.2 12.5 L50 60.7 38.7 66.6 40.9 54.1 31.8 45.2 44.4 43.4 Z" fill="#fde047" stroke="#0b1220" stroke-width="2"/>',
  // כתר
  '<path d="M33 60 L35 40 L43 50 L50 36 L57 50 L65 40 L67 60 Z" fill="#fde047" stroke="#0b1220" stroke-width="2.2" stroke-linejoin="round"/><rect x="33" y="60" width="34" height="5" rx="1.5" fill="#fde047" stroke="#0b1220" stroke-width="2"/>',
  // מגדל
  '<path d="M38 66 V44 h4 v-6 h5 v6 h6 v-6 h5 v6 h4 v22 Z" fill="#f8fafc" stroke="#0b1220" stroke-width="2.2" stroke-linejoin="round"/><path d="M46 66 v-9 a4 4 0 0 1 8 0 v9" fill="#0b1220"/>',
  // ברק
  '<path d="M54 32 L38 54 h11 l-4 16 17-24 h-11 Z" fill="#fde047" stroke="#0b1220" stroke-width="2.2" stroke-linejoin="round"/>',
  // גלים
  '<path d="M32 46 q4.5-5 9 0 t9 0 t9 0 t9 0 M32 55 q4.5-5 9 0 t9 0 t9 0 t9 0" fill="none" stroke="#f8fafc" stroke-width="4" stroke-linecap="round"/><circle cx="50" cy="38" r="4" fill="#fde047"/>',
  // נשר מופשט (כנפיים)
  '<path d="M50 38 L58 46 L72 40 L64 56 L54 56 L50 66 L46 56 L36 56 L28 40 L42 46 Z" fill="#f8fafc" stroke="#0b1220" stroke-width="2.2" stroke-linejoin="round"/>',
  // לפיד
  '<path d="M46 50 h8 l-2 18 h-4 Z" fill="#f8fafc" stroke="#0b1220" stroke-width="2"/><path d="M50 30 q9 9 4 18 h-8 q-5-9 4-18 Z" fill="#f97316" stroke="#0b1220" stroke-width="2"/>',
];
export const CREST_EMBLEMS = ['כדור', 'כוכב', 'כתר', 'מגדל', 'ברק', 'גלים', 'כנפיים', 'לפיד'];

export function crestSvg(club, size = 40) {
  const h = hashStr(club.en || club.name) >>> 0;
  const cc = club.crest || null; // סמל שהמשתמש עיצב: צורה, דוגמה, סמליל וצבעים
  const a = (cc && cc.c1) || club.homeColor || '#1d4ed8';
  const b = (cc && cc.c2) || (club.homeShorts && club.homeShorts !== a ? club.homeShorts : (club.awayColor || '#f8fafc'));
  const id = 'cr' + (h % 1000003);
  const round = cc ? cc.shape === 4 : h % 4 === 2;
  const shape = round ? 'M50 4 A46 46 0 1 1 49.9 4 Z' : SHAPES[cc ? (cc.shape % SHAPES.length) : (h >>> 3) % SHAPES.length];
  const inner = round ? 'M50 17 A33 33 0 1 1 49.9 17 Z' : shape;
  const pat = cc ? cc.pat % 6 : (h >>> 5) % 5;
  let deco = '';
  if (pat === 0) deco = `<path d="M30 0 h12 v100 h-12 Z M58 0 h12 v100 h-12 Z" fill="${b}"/>`; // פסים אנכיים
  else if (pat === 1) deco = `<path d="M0 0 H50 V100 H0 Z" fill="${b}"/>`; // חצוי
  else if (pat === 2) deco = `<path d="M-10 70 L70 -10 H96 L-10 96 Z" fill="${b}"/>`; // אלכסון
  else if (pat === 3) deco = `<path d="M0 0 H100 V30 H0 Z" fill="${b}"/>`; // ראש בצבע שני
  else if (pat === 5) deco = ''; // חלק
  else deco = `<path d="M50 0 L100 0 L100 100 L50 100 Z M0 0 L50 0 L50 100 L0 100 Z" fill="none"/><path d="M0 0 H34 V34 H0 Z M66 0 H100 V34 H66 Z M34 34 H66 V68 H34 Z M0 68 H34 V100 H0 Z M66 68 H100 V100 H66 Z" fill="${b}" opacity=".9"/>`; // משבצות
  const emb = EMBLEMS[cc ? cc.emb % EMBLEMS.length : (h >>> 9) % EMBLEMS.length];
  const code = escapeHtml(club.code || '');
  const ring = round ? `<path id="${id}r" d="M50 89 A39 39 0 1 1 50.1 89" fill="none"/><text font-family="Inter,Arial,sans-serif" font-weight="900" font-size="9.5" letter-spacing="1.5" fill="#fff"><textPath href="#${id}r" startOffset="50%" text-anchor="middle">${escapeHtml((club.en || club.name).toUpperCase().slice(0, 26))}</textPath></text>` : '';
  const banner = round ? '' : `<path d="M14 72 H86 L82 80 L86 88 H14 L18 80 Z" fill="#0b1220" opacity=".88"/><text x="50" y="84.5" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="12" letter-spacing="1" fill="#fff">${code}</text>`;
  const ringBg = round ? `<path d="${shape}" fill="#0b1220"/><path d="M50 9 A41 41 0 1 1 49.9 9 Z" fill="none" stroke="${b}" stroke-width="2"/>` : '';
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(club.name)}"><defs><clipPath id="${id}"><path d="${inner}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
${ringBg}<path d="${inner}" fill="${a}"/><g clip-path="url(#${id})">${deco}</g><g transform="translate(0 ${round ? 0 : -4})">${emb}</g><path d="${inner}" fill="url(#${id}g)"/>
<path d="${inner}" fill="none" stroke="#fde68a" stroke-width="2.5"/><path d="${inner}" transform="translate(6 6) scale(.88)" fill="none" stroke="${b}" stroke-width="1.6" opacity=".75"/>${(club.strength || 0) >= 82 ? `<path transform="translate(43 12.5) scale(.42)" d="M0 -10 L2.9 -4 9.5 -3.1 4.7 1.5 5.9 8.1 0 5 -5.9 8.1 -4.7 1.5 -9.5 -3.1 -2.9 -4 Z" fill="#fde047" stroke="#0b1220" stroke-width="1.6"/><path transform="translate(57 12.5) scale(.42)" d="M0 -10 L2.9 -4 9.5 -3.1 4.7 1.5 5.9 8.1 0 5 -5.9 8.1 -4.7 1.5 -9.5 -3.1 -2.9 -4 Z" fill="#fde047" stroke="#0b1220" stroke-width="1.6"/>` : (club.strength || 0) >= 78 ? `<path transform="translate(50 12.5) scale(.42)" d="M0 -10 L2.9 -4 9.5 -3.1 4.7 1.5 5.9 8.1 0 5 -5.9 8.1 -4.7 1.5 -9.5 -3.1 -2.9 -4 Z" fill="#fde047" stroke="#0b1220" stroke-width="1.6"/>` : ''}${round ? '' : `<path d="${shape}" fill="none" stroke="#0b1220" stroke-width="4"/>`}${ring}${banner}</svg>`;
}

// מטמון סמלים כ-data URL (גיבוי פנימי, עובד ללא רשת)
// סמל כ-data URL (לשימושים שצריכים תמונה). חייב xmlns, אחרת הדפדפן לא מצייר אותו.
export function crestUrl(club) {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(crestSvg(club, 100).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
}

// הסמל מוטבע ישירות בדף, עם מזהים ייחודיים לכל מופע
let crestSeq = 0;
const crestCache = new Map();
export function crestImg(club, size = 40) {
  const own = photos()['crest:' + club.name];
  if (own) return `<img class="crest crest-photo" width="${size}" height="${size}" alt="${escapeHtml(club.name)}" src="${own}">`;
  const key = (club.en || club.name) + '|' + club.homeColor + '|' + club.homeShorts + '|' + club.code + '|' + (club.crest ? JSON.stringify(club.crest) : '');
  let svg = crestCache.get(key);
  if (!svg) { svg = crestSvg(club, 100); crestCache.set(key, svg); }
  const n = ++crestSeq;
  return svg.replace(/\b(cr\d+)/g, `$1x${n}`).replace('width="100" height="100"', `width="${size}" height="${size}"`);
}

// פורטרט מצויר עם הצללות: צוואר, אוזניים, עיניים עם לובן ואישון, גבות, אף, שפתיים וצווארון בצבעי הקבוצה
const SKIN_SHADE = { light: ['#f6d3b3', '#d9a988', '#b98466'], tan: ['#e2b48a', '#c08a5f', '#9a6a44'], med: ['#c48b5e', '#9c6a42', '#74492b'], dark: ['#7a4e2e', '#5b371f', '#3d2414'] };
let portraitSeq = 0;
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1, 7), 16), pb = parseInt(b.slice(1, 7), 16);
  const ch = (sh) => Math.round(((pa >> sh) & 255) * (1 - t) + ((pb >> sh) & 255) * t);
  return '#' + [16, 8, 0].map((sh) => ch(sh).toString(16).padStart(2, '0')).join('');
}

export function portraitSvg(p, shirt = '#1d4ed8') {
  const [sk, skd, skdd] = SKIN_SHADE[p.skin] || SKIN_SHADE.tan;
  const h = hashStr(p.name || 'x') >>> 0;
  const age = p.age || 25;
  // שיער מאפיר עם הגיל
  const gray = age >= 34 ? 0.55 : age >= 31 ? 0.25 : 0;
  const hc = gray ? mixHex(p.hairColor || '#1c1917', '#d4d4d8', gray) : (p.hairColor || '#1c1917');
  const id = 'pt' + (++portraitSeq);
  const eyeCol = ['#2b1d12', '#3b2414', '#1f2937', '#365314', '#1e3a8a', '#4b2e16'][(h >>> 14) % 6];
  const nose = 0.85 + ((h >>> 17) % 5) * 0.08;
  const recede = age >= 33 && (h >>> 19) % 3 !== 0 ? 4 : 0;
  const jaw = 0.94 + ((h >>> 3) % 9) / 100; // רוחב לסת
  const eyeY = 45 + ((h >>> 6) % 3) * 0.6;
  const brow = ((h >>> 8) % 3) - 1; // זווית גבה
  const collar = isLight(shirt) ? '#0f172a' : '#f8fafc';
  let back = '', front = '';
  if (p.hair === 'short') front = `<path d="M30.5 41 Q29 17 50 15.5 Q71 17 69.5 41 Q68 ${31 - recede} 61 ${28 - recede} Q52 ${25 - recede} 43 ${27.5 - recede} Q34 ${30 - recede} 30.5 41 Z" fill="url(#${id}h)"/>`;
  else if (p.hair === 'spikes') front = `<path d="M30.5 41 L31 25 L36 28 L38 17 L44 24 L48 13 L53 22 L58 14 L61 24 L66 19 L69.5 41 Q64 30 50 29 Q37 30 30.5 41 Z" fill="url(#${id}h)"/>`;
  else if (p.hair === 'afro') { back = `<ellipse cx="50" cy="30" rx="26" ry="22" fill="url(#${id}h)"/>`; front = `<path d="M29 40 Q28 18 50 16 Q72 18 71 40 Q66 28 50 27 Q34 28 29 40 Z" fill="url(#${id}h)"/>`; }
  else if (p.hair === 'long') { back = `<path d="M27 66 Q22 18 50 14 Q78 18 73 66 Q70 50 69 42 L31 42 Q30 50 27 66 Z" fill="url(#${id}h)"/>`; front = `<path d="M30.5 42 Q30 17 50 15.5 Q70 17 69.5 42 Q64 27 50 26 Q36 27 30.5 42 Z" fill="url(#${id}h)"/>`; }
  else if (p.hair === 'bun') { back = `<circle cx="50" cy="12.5" r="7.5" fill="url(#${id}h)"/>`; front = `<path d="M30.5 41 Q29 17 50 15.5 Q71 17 69.5 41 Q66 28 50 26.5 Q34 28 30.5 41 Z" fill="url(#${id}h)"/>`; }
  else front = `<path d="M31 39 Q31 18 50 17 Q69 18 69 39 Q62 29 50 29 Q38 29 31 39 Z" fill="${hc}" opacity=".32"/>`;
  // זקן: מלא, זיפים, זקנקן או שפם, לפי השחקן
  const bk = p.beard || ['', '', 'full', 'stubble', 'goatee', 'mustache', '', 'stubble'][(h >>> 11) % 8];
  const bc = gray && age >= 33 ? mixHex(hc, '#e5e7eb', 0.3) : hc;
  const beard = bk === 'full' ? `<path d="M33 50 Q34 66 50 70.5 Q66 66 67 50 Q64 60 57 62.5 Q50 64.5 43 62.5 Q36 60 33 50 Z" fill="${bc}" opacity=".6"/>`
    : bk === 'stubble' ? `<path d="M33.5 51 Q35 65 50 69.5 Q65 65 66.5 51 Q63 59 57 61 Q50 63 43 61 Q37 59 33.5 51 Z" fill="${bc}" opacity=".22"/>`
    : bk === 'goatee' ? `<path d="M44 ${eyeY + 13} Q50 ${eyeY + 12} 56 ${eyeY + 13} L55 ${eyeY + 22} Q50 ${eyeY + 25} 45 ${eyeY + 22} Z" fill="${bc}" opacity=".6"/>`
    : bk === 'mustache' ? `<path d="M43 ${eyeY + 13.6} Q50 ${eyeY + 10.6} 57 ${eyeY + 13.6} Q50 ${eyeY + 12.8} 43 ${eyeY + 13.6} Z" fill="${bc}" opacity=".75" stroke="${bc}" stroke-width="1.6" stroke-linejoin="round"/>` : '';
  const lines = age >= 30 ? `<path d="M41 ${27 + (recede ? 3 : 0)} Q50 ${25.5 + (recede ? 3 : 0)} 59 ${27 + (recede ? 3 : 0)}${age >= 33 ? ` M43 ${30 + (recede ? 3 : 0)} Q50 ${29 + (recede ? 3 : 0)} 57 ${30 + (recede ? 3 : 0)}` : ''}" stroke="${skdd}" stroke-opacity=".45" stroke-width=".8" fill="none"/>` : '';
  const freckles = p.skin === 'light' && (h >>> 21) % 4 === 0 ? `<g fill="#b4683a" opacity=".35"><circle cx="38" cy="${eyeY + 6}" r=".7"/><circle cx="41" cy="${eyeY + 7.5}" r=".6"/><circle cx="62" cy="${eyeY + 6}" r=".7"/><circle cx="59" cy="${eyeY + 7.5}" r=".6"/></g>` : '';
  return `<svg viewBox="0 0 100 100" class="portrait" aria-hidden="true"><defs>
<radialGradient id="${id}s" cx="45%" cy="38%" r="65%"><stop offset="0" stop-color="${sk}"/><stop offset=".72" stop-color="${skd}"/><stop offset="1" stop-color="${skdd}"/></radialGradient>
<linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hc}" stop-opacity=".85"/><stop offset=".5" stop-color="${hc}"/><stop offset="1" stop-color="#000" stop-opacity=".9"/></linearGradient>
<linearGradient id="${id}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shirt}"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></linearGradient></defs>
<path d="M8 100 Q10 76 34 70 L66 70 Q90 76 92 100 Z" fill="${shirt}"/><path d="M8 100 Q10 76 34 70 L66 70 Q90 76 92 100 Z" fill="url(#${id}c)" opacity=".55"/>
<path d="M40 70 Q50 80 60 70" fill="none" stroke="${collar}" stroke-width="3.2" stroke-linecap="round"/>
<path d="M42 56 L42 70 Q50 76 58 70 L58 56 Z" fill="${skd}"/><path d="M42 64 Q50 69 58 64 L58 70 Q50 75 42 70 Z" fill="${skdd}" opacity=".5"/>
${back}
<ellipse cx="30.5" cy="46" rx="3.8" ry="6" fill="${skd}"/><ellipse cx="69.5" cy="46" rx="3.8" ry="6" fill="${skd}"/>
<path d="M31 42 Q31 21 50 20 Q69 21 69 42 Q69 ${56 * jaw} ${50 + 14 * jaw} ${61 * jaw + 3} Q50 ${67 + 2 * jaw} ${50 - 14 * jaw} ${61 * jaw + 3} Q31 ${56 * jaw} 31 42 Z" fill="url(#${id}s)"/>
${beard}
<path d="M37 ${eyeY - 5 + brow} Q42.5 ${eyeY - 8} 47 ${eyeY - 5}" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/><path d="M53 ${eyeY - 5} Q57.5 ${eyeY - 8} 63 ${eyeY - 5 + brow}" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
<ellipse cx="42.5" cy="${eyeY}" rx="3.6" ry="2.2" fill="#f8fafc"/><ellipse cx="57.5" cy="${eyeY}" rx="3.6" ry="2.2" fill="#f8fafc"/>
<circle cx="43" cy="${eyeY}" r="1.7" fill="${eyeCol}"/><circle cx="58" cy="${eyeY}" r="1.7" fill="${eyeCol}"/><circle cx="43.5" cy="${eyeY - 0.6}" r=".5" fill="#fff"/><circle cx="58.5" cy="${eyeY - 0.6}" r=".5" fill="#fff"/>
<path d="M38.8 ${eyeY - 1.6} Q42.5 ${eyeY - 3.4} 46.2 ${eyeY - 1.6} M53.8 ${eyeY - 1.6} Q57.5 ${eyeY - 3.4} 61.2 ${eyeY - 1.6}" stroke="#1f1308" stroke-width="1" fill="none"/>
<path d="M50 ${eyeY + 1} Q${50 - 1.6 * nose} ${eyeY + 8} ${50 - 3 * nose} ${eyeY + 10} Q50 ${eyeY + 11.6} ${50 + 3 * nose} ${eyeY + 10}" stroke="${skdd}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
<path d="M44 ${eyeY + 15} Q50 ${eyeY + 17.6} 56 ${eyeY + 15} Q50 ${eyeY + 19.6} 44 ${eyeY + 15} Z" fill="#8a3b33" opacity=".85"/>
<path d="M36 ${eyeY + 6} Q38 ${eyeY + 10} 40 ${eyeY + 6}" stroke="#000" stroke-opacity=".06" stroke-width="3" fill="none"/>
${lines}${freckles}${front}</svg>`;
}

export function portraitHtml(p, shirt) {
  const ph = photos();
  if (ph[p.name]) return `<img class="portrait photo" alt="" src="${ph[p.name]}">`;
  return portraitSvg(p, shirt);
}

export function kitSwatch(shirt, shorts, size = 30) {
  return `<svg class="kit-sw" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><path d="M12 4 L4 9 L7 17 L11 15 L11 27 L29 27 L29 15 L33 17 L36 9 L28 4 Q20 9 12 4 Z" fill="${shirt}" stroke="#0008" stroke-width="1.2"/><path d="M11 28 H29 L28 37 H21 L20 32 L19 37 H12 Z" fill="${shorts}" stroke="#0008" stroke-width="1.2"/></svg>`;
}

// חיתוך תמונה ל-256×256 באיכות 0.86
export function cropImageFile(file) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = reject;
    fr.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const s = Math.min(img.width, img.height);
        const g = c.getContext('2d');
        g.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
        resolve(c.toDataURL('image/jpeg', 0.86));
      };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  });
}
