// גרפיקה מקורית: סמלי מועדונים ב-SVG, פורטרטים מצוירים ודוגמיות מדים.
import { escapeHtml, hashStr, isLight } from './util.js';
import { KEYS, cacheGet, cacheSet, loadPhotos } from './storage.js';

export const SKIN = { light: '#f1c9a5', tan: '#d9a77a', med: '#b98258', dark: '#6b4428' };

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

export function crestSvg(club, size = 40) {
  const h = hashStr(club.en || club.name) >>> 0;
  const a = club.homeColor || '#1d4ed8', b = club.homeShorts && club.homeShorts !== a ? club.homeShorts : (club.awayColor || '#f8fafc');
  const id = 'cr' + (h % 1000003);
  const round = h % 4 === 2;
  const shape = round ? 'M50 4 A46 46 0 1 1 49.9 4 Z' : SHAPES[(h >>> 3) % SHAPES.length];
  const inner = round ? 'M50 17 A33 33 0 1 1 49.9 17 Z' : shape;
  const pat = (h >>> 5) % 5;
  let deco = '';
  if (pat === 0) deco = `<path d="M30 0 h12 v100 h-12 Z M58 0 h12 v100 h-12 Z" fill="${b}"/>`; // פסים אנכיים
  else if (pat === 1) deco = `<path d="M0 0 H50 V100 H0 Z" fill="${b}"/>`; // חצוי
  else if (pat === 2) deco = `<path d="M-10 70 L70 -10 H96 L-10 96 Z" fill="${b}"/>`; // אלכסון
  else if (pat === 3) deco = `<path d="M0 0 H100 V30 H0 Z" fill="${b}"/>`; // ראש בצבע שני
  else deco = `<path d="M50 0 L100 0 L100 100 L50 100 Z M0 0 L50 0 L50 100 L0 100 Z" fill="none"/><path d="M0 0 H34 V34 H0 Z M66 0 H100 V34 H66 Z M34 34 H66 V68 H34 Z M0 68 H34 V100 H0 Z M66 68 H100 V100 H66 Z" fill="${b}" opacity=".9"/>`; // משבצות
  const emb = EMBLEMS[(h >>> 9) % EMBLEMS.length];
  const code = escapeHtml(club.code || '');
  const ring = round ? `<path id="${id}r" d="M50 89 A39 39 0 1 1 50.1 89" fill="none"/><text font-family="Inter,Arial,sans-serif" font-weight="900" font-size="9.5" letter-spacing="1.5" fill="#fff"><textPath href="#${id}r" startOffset="50%" text-anchor="middle">${escapeHtml((club.en || club.name).toUpperCase().slice(0, 26))}</textPath></text>` : '';
  const banner = round ? '' : `<path d="M14 72 H86 L82 80 L86 88 H14 L18 80 Z" fill="#0b1220" opacity=".88"/><text x="50" y="84.5" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="12" letter-spacing="1" fill="#fff">${code}</text>`;
  const ringBg = round ? `<path d="${shape}" fill="#0b1220"/><path d="M50 9 A41 41 0 1 1 49.9 9 Z" fill="none" stroke="${b}" stroke-width="2"/>` : '';
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(club.name)}"><defs><clipPath id="${id}"><path d="${inner}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".38"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
${ringBg}<path d="${inner}" fill="${a}"/><g clip-path="url(#${id})">${deco}</g><g transform="translate(0 ${round ? 0 : -4})">${emb}</g><path d="${inner}" fill="url(#${id}g)"/>
<path d="${inner}" fill="none" stroke="#fde68a" stroke-width="2.5"/>${round ? '' : `<path d="${shape}" fill="none" stroke="#0b1220" stroke-width="4"/>`}${ring}${banner}</svg>`;
}

// מטמון סמלים כ-data URL (גיבוי פנימי, עובד ללא רשת)
export function crestUrl(club) {
  const cached = cacheGet(KEYS.logos, club.name);
  if (cached && cached.startsWith('data:image/svg')) return cached;
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(crestSvg(club, 100));
  try { cacheSet(KEYS.logos, club.name, url); } catch (e) { /* ignore */ }
  return url;
}

export function crestImg(club, size = 40) {
  return `<img class="crest" width="${size}" height="${size}" alt="" src="${crestUrl(club)}">`;
}

export function portraitSvg(p, shirt = '#1d4ed8') {
  const skin = SKIN[p.skin] || SKIN.tan;
  const hc = p.hairColor || '#1c1917';
  let hair = '';
  if (p.hair === 'short') hair = `<path d="M30 40 Q30 18 50 17 Q70 18 70 40 Q66 30 50 29 Q34 30 30 40 Z" fill="${hc}"/>`;
  else if (p.hair === 'spikes') hair = `<path d="M30 40 L32 22 L38 28 L42 14 L48 25 L53 12 L57 25 L63 15 L65 28 L70 22 L70 40 Q62 30 50 30 Q38 30 30 40 Z" fill="${hc}"/>`;
  else if (p.hair === 'afro') hair = `<circle cx="50" cy="30" r="23" fill="${hc}"/><circle cx="33" cy="38" r="9" fill="${hc}"/><circle cx="67" cy="38" r="9" fill="${hc}"/>`;
  else if (p.hair === 'long') hair = `<path d="M29 58 Q26 18 50 16 Q74 18 71 58 Q68 40 66 32 Q50 27 34 32 Q32 40 29 58 Z" fill="${hc}"/>`;
  else if (p.hair === 'bun') hair = `<circle cx="50" cy="14" r="7" fill="${hc}"/><path d="M30 40 Q30 18 50 17 Q70 18 70 40 Q66 30 50 29 Q34 30 30 40 Z" fill="${hc}"/>`;
  else hair = `<path d="M31 38 Q31 20 50 19 Q69 20 69 38 Q60 32 50 32 Q40 32 31 38 Z" fill="${hc}" opacity=".35"/>`;
  return `<svg viewBox="0 0 100 100" class="portrait" aria-hidden="true"><path d="M14 100 Q16 74 36 68 L64 68 Q84 74 86 100 Z" fill="${shirt}"/><path d="M42 66 L50 76 L58 66" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><rect x="43" y="56" width="14" height="14" rx="5" fill="${skin}"/>${p.hair === 'afro' ? hair : ''}<ellipse cx="50" cy="42" rx="19" ry="22" fill="${skin}"/><ellipse cx="31" cy="44" rx="3.5" ry="5" fill="${skin}"/><ellipse cx="69" cy="44" rx="3.5" ry="5" fill="${skin}"/>${p.hair !== 'afro' ? hair : ''}<ellipse cx="42.5" cy="44" rx="2.4" ry="2.8" fill="#1e293b"/><ellipse cx="57.5" cy="44" rx="2.4" ry="2.8" fill="#1e293b"/><path d="M38 38 Q42.5 36 47 38 M53 38 Q57.5 36 62 38" stroke="${hc}" stroke-width="2.2" fill="none" stroke-linecap="round"/><path d="M50 46 Q48.5 52 50.5 53" stroke="#0003" stroke-width="2" fill="none"/><path d="M43.5 57 Q50 61.5 56.5 57" stroke="#7f1d1d" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>`;
}

export function portraitHtml(p, shirt) {
  const photos = loadPhotos();
  if (photos[p.name]) return `<img class="portrait photo" alt="" src="${photos[p.name]}">`;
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
