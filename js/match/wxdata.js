// נתוני מזג האוויר בלי three, כדי שהתפריטים יוכלו להשתמש בהם בלי לטעון את המנוע.
export const WEATHER = { clear: 'בהיר', rain: 'גשם', snow: 'שלג', fog: 'ערפל', wind: 'רוח חזקה' };
export const WEATHER_ICONS = { clear: '☀️', rain: '🌧️', snow: '❄️', fog: '🌫️', wind: '💨' };
// רשימת הבחירה לפני משחק
export const WEATHER_CHOICES = [['auto', 'לפי התחזית'], ['clear', '☀️ בהיר'], ['rain', '🌧️ גשם'], ['snow', '❄️ שלג'], ['fog', '🌫️ ערפל'], ['wind', '💨 רוח חזקה']];
export const TIME_CHOICES = [['auto', 'לפי התחזית'], ['day', '☀️ יום'], ['evening', '🌇 ערב'], ['night', '🌙 לילה']];
export const TIMES = { day: 'יום', evening: 'ערב', night: 'לילה' };

// בחירה קבועה לכל משחק בקריירה, לפי התאריך והליגה
export function pickConditions(fixture, leagueKey = '', rnd = null) {
  const seed = ((fixture.day || 1) * 2654435761 + (fixture.opponent || '').length * 97) >>> 0;
  const r = rnd || (() => { let x = seed; return () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; })();
  const day = fixture.day || 1;
  const month = new Date(2027, 0, day).getMonth();
  const winter = month === 11 || month <= 1;
  const cold = ['bundesliga', 'premier', 'ligue1'].includes(leagueKey);
  let weather = 'clear';
  const w = r();
  if (winter && cold && w < 0.16) weather = 'snow';
  else if (w > 0.93) weather = 'fog';
  else if (w > 0.87) weather = 'wind';
  else if (w < (winter ? 0.34 : month >= 5 && month <= 8 ? 0.06 : 0.2)) weather = 'rain';
  const cup = ['ucl', 'ecl', 'cwc'].includes(fixture.comp);
  const t = r();
  const time = cup ? 'night' : t < 0.3 ? 'day' : t < 0.7 ? 'evening' : 'night';
  return { weather, time };
}

// השפעה על הכדור בסימולציה
export function pitchFor(weather) {
  if (weather === 'rain') return { friction: 0.945, bounce: -0.36, label: 'מגרש רטוב: הכדור מחליק מהר' };
  if (weather === 'snow') return { friction: 0.89, bounce: -0.3, label: 'שלג: הכדור נעצר מהר יותר' };
  if (weather === 'wind') return { friction: 0.93, bounce: -0.42, wind: 2.6, label: 'רוח חזקה: כדורים גבוהים נסחפים הצידה' };
  if (weather === 'fog') return { friction: 0.93, bounce: -0.42, label: 'ערפל כבד: קשה לראות רחוק' };
  return null;
}

