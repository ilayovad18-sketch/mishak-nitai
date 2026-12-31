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

export function crestSvg(club, size = 40) {
  const h = hashStr(club.name);
  const shape = SHAPES[h % SHAPES.length];
  const a = club.homeColor, b = club.homeShorts;
  const txt = isLight(a) ? '#0f172a' : '#ffffff';
  const pattern = h % 3;
  const id = 'cg' + (h % 100000);
  let deco = '';
  if (pattern === 0) deco = `<path d="M0 40 H100 V60 H0 Z" fill="${b}" opacity=".9" clip-path="url(#${id})"/>`;
  else if (pattern === 1) deco = `<path d="M38 0 H62 V100 H38 Z" fill="${b}" opacity=".9" clip-path="url(#${id})"/>`;
  else deco = `<path d="M0 0 L100 100 V70 L30 0 Z" fill="${b}" opacity=".85" clip-path="url(#${id})"/>`;
  const star = `<path d="M50 14 l3.2 6.6 7.2 1 -5.2 5 1.2 7.2 -6.4-3.4 -6.4 3.4 1.2-7.2 -5.2-5 7.2-1 Z" fill="#fde047"/>`;
  return `<svg class="crest" width="${size}" height="${size}" viewBox="0 0 100 100" role="img" aria-label="${escapeHtml(club.name)}"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs><path d="${shape}" fill="${a}" stroke="#0b1220" stroke-width="5"/>${deco}<path d="${shape}" fill="url(#${id}g)"/>${star}<text x="50" y="70" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-weight="900" font-size="25" fill="${txt}" stroke="${isLight(a) ? 'none' : '#0008'}" stroke-width="1">${escapeHtml(club.code)}</text><path d="${shape}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/></svg>`;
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
