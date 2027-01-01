// סאונד: אפקטים ב-Web Audio (בלי קבצים חיצוניים) ושדרנות בעברית (he-IL).
let ctx = null;
let master = null;
let crowdNode = null, crowdGain = null;
let enabled = true;
let speechOn = true;

// ערוצי סאונד עם עוצמה נפרדת לכל אחד (0 עד 1)
export const CHANNELS = { music: 'מוזיקת רקע', commentary: 'שדרן', crowd: 'קהל ושירים', sfx: 'בעיטות ומסירות', ref: 'שופט ושריקות', stadium: 'אצטדיון והכרזות', menu: 'צלילי תפריטים' };
const vol = { music: 0.3, commentary: 0.7, crowd: 0.55, sfx: 0.45, ref: 0.4, stadium: 0.35, menu: 0.3 };
const MASTER = 0.55;
const bus = {};
function busOf(ch) {
  if (!ctx) return null;
  if (!bus[ch]) { bus[ch] = ctx.createGain(); bus[ch].gain.value = vol[ch] ?? 1; bus[ch].connect(master); }
  return bus[ch];
}
export function setVolumes(v) {
  for (const k of Object.keys(CHANNELS)) if (v && typeof v[k] === 'number') vol[k] = Math.max(0, Math.min(1, v[k]));
  for (const k of Object.keys(bus)) { try { bus[k].gain.setTargetAtTime(vol[k], ctx.currentTime, 0.05); } catch (e) { bus[k].gain.value = vol[k]; } }
}
export function getVolumes() { return { ...vol }; }
const SFX_CH = { kick: 'sfx', pass: 'sfx', post: 'sfx', net: 'sfx', whistle: 'ref', goal: 'crowd', roar: 'crowd', groan: 'crowd', click: 'menu', coin: 'menu', reveal: 'menu' };

export function setSound(on) {
  enabled = on; if (master) master.gain.value = on ? MASTER : 0;
  if (!on) { stopCrowd(); stopMenuMusic(); try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }
}
export function soundOn() { return enabled; }
export function setSpeech(on) { speechOn = on; if (!on) try { speechSynthesis.cancel(); } catch (e) { /* ignore */ } }

export function unlock() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = enabled ? 0.8 : 0;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch (e) { ctx = null; }
}

function noiseBuffer(sec = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

function env(g, t, a, peak, dcy) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
}

export function sfx(kind, power = 1) {
  if (!ctx || !enabled) return;
  const t = ctx.currentTime;
  const out = busOf(SFX_CH[kind] || 'sfx');
  try {
    if (kind === 'kick' || kind === 'pass') {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(kind === 'kick' ? 170 : 240, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      env(g, t, 0.004, 0.28 * power, 0.12); o.connect(g).connect(out); o.start(t); o.stop(t + 0.2);
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; const g2 = ctx.createGain();
      env(g2, t, 0.002, 0.06 * power, 0.04); n.connect(f).connect(g2).connect(out); n.start(t);
    } else if (kind === 'whistle') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); const lfo = ctx.createOscillator(); const lg = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 2150; lfo.frequency.value = 26; lg.gain.value = 40; lfo.connect(lg).connect(o.frequency);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2700; f.Q.value = 4;
      const dur = power > 1 ? 0.6 : 0.26;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.setValueAtTime(0.08, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      o.connect(f).connect(g).connect(out); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    } else if (kind === 'post') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 760;
      env(g, t, 0.002, 0.14, 0.4); o.connect(g).connect(out); o.start(t); o.stop(t + 0.7);
    } else if (kind === 'net') {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.5); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = ctx.createGain();
      env(g, t, 0.01, 0.22, 0.35); n.connect(f).connect(g).connect(out); n.start(t);
    } else if (kind === 'goal' || kind === 'roar') {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(4.8); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = kind === 'goal' ? 1100 : 650; f.Q.value = 0.5; const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'goal' ? 0.95 : 0.18, t + 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'goal' ? 4.5 : 2.8));
      n.connect(f).connect(g).connect(out); n.start(t);
    } else if (kind === 'groan') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(140, t + 1.1);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; env(g, t, 0.1, 0.05, 1.0); o.connect(f).connect(g).connect(out); o.start(t); o.stop(t + 1.3);
    } else if (kind === 'click') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 520; env(g, t, 0.002, 0.04, 0.04); o.connect(g).connect(out); o.start(t); o.stop(t + 0.1);
    } else if (kind === 'coin') {
      [988, 1319].forEach((fr, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = fr; env(g, t + i * 0.08, 0.005, 0.05, 0.2); o.connect(g).connect(out); o.start(t + i * 0.08); o.stop(t + 0.5); });
    } else if (kind === 'reveal') {
      [392, 523, 659, 784, 1046].forEach((fr, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = fr; env(g, t + i * 0.09, 0.01, 0.06, 0.5); o.connect(g).connect(out); o.start(t + i * 0.09); o.stop(t + 1.4); });
    }
  } catch (e) { /* ignore */ }
}

// שירת קהל: מחיאות כפיים בקצב ושירה עמומה של היציע
export function chant(kind = 'clap') {
  if (!ctx || !enabled) return;
  const out = busOf('crowd');
  const t0 = ctx.currentTime + 0.05;
  try {
    const clap = (t, g0 = 0.22) => {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.12);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.9;
      const g = ctx.createGain(); env(g, t, 0.004, g0, 0.09); n.connect(f).connect(g).connect(out); n.start(t);
    };
    const voice = (t, dur, fr, g0 = 0.08) => {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(dur + 0.2);
      const f1 = ctx.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.value = fr; f1.Q.value = 6;
      const f2 = ctx.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = fr * 2.6; f2.Q.value = 5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(g0, t + 0.08); g.gain.setValueAtTime(g0, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.connect(f1).connect(g); n.connect(f2).connect(g); g.connect(out); n.start(t); n.stop(t + dur + 0.2);
    };
    if (kind === 'clap') { for (let r = 0; r < 4; r++) { const b = t0 + r * 1.6; clap(b); clap(b + 0.4); clap(b + 0.8); voice(b + 1.1, 0.4, 420, 0.08); } }
    else if (kind === 'song') { const mel = [392, 440, 494, 440, 392, 330, 392, 440]; mel.forEach((fr, i) => voice(t0 + i * 0.42, 0.5, fr * 0.9, 0.08)); for (let i = 0; i < 8; i++) clap(t0 + i * 0.42, 0.12); }
    else if (kind === 'wave') { voice(t0, 2.2, 360, 0.06); }
  } catch (e) { /* ignore */ }
}

export function startCrowd() {
  if (!ctx || !enabled || crowdNode) return;
  crowdNode = ctx.createBufferSource(); crowdNode.buffer = noiseBuffer(4); crowdNode.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.4;
  crowdGain = ctx.createGain(); crowdGain.gain.value = 0.07;
  crowdNode.connect(f).connect(crowdGain).connect(busOf('crowd')); crowdNode.start();
}
export function crowdLevel(v) { lastCrowd = v; if (crowdGain && ctx) crowdGain.gain.setTargetAtTime((0.05 + v * 0.14) * duck, ctx.currentTime, 0.3); }
export function crowdCheer(sec = 5) {
  if (!crowdGain || !ctx) return;
  const g = crowdGain.gain, t = ctx.currentTime;
  g.cancelScheduledValues(t); g.setTargetAtTime(0.32, t, 0.15); g.setTargetAtTime((0.05 + lastCrowd * 0.14) * duck, t + sec, 0.8);
}
export function stopCrowd() { try { if (crowdNode) crowdNode.stop(); } catch (e) { /* ignore */ } crowdNode = null; crowdGain = null; }

// ---- שדרנות ----
// השדרן משתמש בקולות העבריים שמותקנים במכשיר. מעדיפים קולות "טבעיים" (עצביים) כשיש,
// משנים קצב וגובה לפי ההתרגשות, ומנמיכים את הקהל בזמן שהשדרן מדבר.
let heVoice = null;
let voicePref = '';
let rateMul = 1;
function voiceScore(v) {
  let sc = 0;
  if (/he(-|_)?IL/i.test(v.lang)) sc += 20; else if (/^(he|iw)/i.test(v.lang)) sc += 15; else return -1;
  if (/natural|neural|online/i.test(v.name)) sc += 12;
  if (/google/i.test(v.name)) sc += 6;
  if (/avri|asaf|hila|carmit|רון/i.test(v.name)) sc += 3;
  if (!v.localService) sc += 2;
  return sc;
}
export function hebrewVoices() {
  try { return speechSynthesis.getVoices().filter((v) => voiceScore(v) >= 0).sort((a, b) => voiceScore(b) - voiceScore(a)); } catch (e) { return []; }
}
function findVoice() {
  try {
    const vs = hebrewVoices();
    heVoice = (voicePref && vs.find((v) => v.name === voicePref)) || vs[0] || null;
  } catch (e) { heVoice = null; }
}
export function setVoicePref(name) { voicePref = name || ''; findVoice(); }
export function setSpeechRate(m) { rateMul = Math.max(0.75, Math.min(1.35, +m || 1)); }
export function voiceName() { return heVoice ? heVoice.name : ''; }
try { if ('speechSynthesis' in window) { findVoice(); speechSynthesis.onvoiceschanged = findVoice; } } catch (e) { /* ignore */ }

// מצבי דיבור: רגוע, נרגש, שער
const MOOD = { pa: { rate: 0.94, pitch: 0.85, vol: 0.6, ch: 'stadium' }, calm: { rate: 1.02, pitch: 1.0, vol: 0.7 }, excited: { rate: 1.08, pitch: 1.06, vol: 0.8 }, goal: { rate: 1.05, pitch: 1.1, vol: 0.85 } };
let lastSpeak = 0, speaking = false, pending = null, duck = 1;
function applyCrowd() { if (crowdGain && ctx) crowdGain.gain.setTargetAtTime((0.05 + lastCrowd * 0.14) * duck, ctx.currentTime, 0.25); }
let lastCrowd = 0.25;
function say(text, mood) {
  const m = MOOD[mood] || MOOD.calm;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'he-IL';
  if (heVoice) u.voice = heVoice;
  u.rate = m.rate * rateMul; u.pitch = m.pitch; u.volume = Math.max(0, Math.min(1, m.vol * vol[m.ch || 'commentary']));
  u.onstart = () => { speaking = true; duck = 0.55; applyCrowd(); };
  const done = () => {
    speaking = false; duck = 1; applyCrowd();
    if (pending && performance.now() - pending.at < 2500) { const n = pending; pending = null; say(n.text, n.mood); } else pending = null;
  };
  u.onend = done; u.onerror = done;
  lastSpeak = performance.now();
  speechSynthesis.speak(u);
}
// opts: true (חשוב) או { priority, mood }
export function speak(text, opts = false) {
  if (!speechOn || !enabled || !text) return;
  const o = typeof opts === 'object' && opts ? opts : { priority: !!opts };
  const mood = o.mood || (o.priority ? 'excited' : 'calm');
  try {
    if (!('speechSynthesis' in window)) return;
    if (o.priority) { pending = null; speechSynthesis.cancel(); speaking = false; say(text, mood); return; }
    if (speaking || speechSynthesis.speaking) return;
    if (performance.now() - lastSpeak < 7000) return;
    say(text, mood);
  } catch (e) { /* ignore */ }
}
export function testVoice() { const was = speechOn; speechOn = true; speak('גוווול! איזה שער מדהים, הקהל על הרגליים!', { priority: true, mood: 'goal' }); speechOn = was; }

export const LINES = {
  intro: ['ערב טוב וברוכים הבאים, האווירה כאן פשוט מחשמלת', 'שלום לכולם, היציעים מלאים עד אפס מקום, והכול מוכן לפתיחה', 'ערב כדורגל גדול לפנינו. שתי הקבוצות על הדשא, בואו נצא לדרך', 'איזה ערב! הקהל שר, הדגלים מתנופפים, ועוד רגע שריקת הפתיחה'],
  kickoff: ['שריקת פתיחה, יוצאים לדרך!', 'המשחק התחיל!', 'והכדור מתגלגל, יאללה!'],
  shot: ['בעיטה!', 'מנסה מרחוק!', 'זה הולך לשער!', 'הוא הולך על זה!', 'בעיטה חזקה!'],
  finesse: ['בעיטה מסובבת!', 'מנסה לסובב אותו לפינה!', 'בעיטה עדינה עם הפנים של הרגל!'],
  save: ['הצלה מדהימה של השוער!', 'השוער עוצר!', 'איזו תגובה של השוער!', 'אצבעות של פסנתרן! הצלה גדולה!', 'השוער סוגר את הפינה!'],
  miss: ['ליד הקורה!', 'החמצה גדולה!', 'מעל המשקוף!', 'כמה סנטימטרים, איזה מזל להגנה!', 'לא! זה היה צריך להיכנס!'],
  post: ['קורה! איזה מזל!', 'הכדור פוגע בעמוד!', 'ברזל! הכדור חוזר מהקורה!'],
  goal: ['גוווווול! גול! איזה שער מדהים!', 'גוווול! הקהל משתגע!', 'הכדור ברשת! איזה רגע!', 'גוווול! איזו סיומת, הוא לא נתן לשוער סיכוי!'],
  oppGoal: ['שער ליריבה, צריך להתעורר', 'היריבה כובשת, שקט ביציע', 'אוי, זה כואב. היריבה עולה ליתרון'],
  tackle: ['תיקול נהדר!', 'גלישה מושלמת, הכדור נלקח', 'איזו קריאת משחק בהגנה!', 'נכנס נקי לכדור, הגנה מצוינת'],
  skill: ['איזה מהלך הטעיה!', 'משחק רגליים מבריק!', 'הוא משאיר את המגן מאחור!', 'איזה קסם עם הכדור!'],
  pass: ['מסירה מדויקת', 'משחק מסירות יפה', 'הכדור עובר בסבלנות', 'מחזיקים בכדור יפה'],
  through: ['כדור עומק!', 'מסירה לעומק, הוא פנוי!', 'כדור מצוין מאחורי ההגנה!'],
  half: ['שריקה למחצית', 'סוף המחצית הראשונה', 'השופט שורק להפסקה'],
  second: ['המחצית השנייה יוצאת לדרך', 'חוזרים למחצית השנייה, הכול עוד פתוח'],
  end: ['שריקת הסיום!', 'זה נגמר!', 'השופט שורק לסיום המשחק!'],
  corner: ['קרן', 'הכדור יוצא לקרן', 'קרן, כולם בתוך הרחבה'],
  out: ['הכדור מחוץ לקווים', 'זריקת חוץ'],
  gk: ['בעיטת שער'],
};
export function line(k) { const a = LINES[k] || ['']; return a[Math.floor(Math.random() * a.length)]; }

// ---- המנון "התקווה" (לחן עממי, נחלת הכלל) מנוגן מתווים מסונתזים ----
// התווים נכתבו מהזיכרון (סולם מינורי). כל שורה: מעלות בסולם ומשכים בפעמות.
const DEG = { '1': 0, '2': 2, 'b3': 3, '4': 5, '5': 7, 'b6': 8, 'b7': 10, '8': 12, '9': 14 };
const LINE_DUR = [1, 1, 1, 1, 1.5, 0.5, 1, 2];
export const HATIKVA = [
  { text: 'כֹּל עוֹד בַּלֵּבָב פְּנִימָה', n: ['1', '2', 'b3', '4', '5', '5', 'b6', '5'] },
  { text: 'נֶפֶשׁ יְהוּדִי הוֹמִיָּה', n: ['b6', '8', '5', '4', '4', 'b3', '2', 'b3'] },
  { text: 'וּלְפַאֲתֵי מִזְרָח קָדִימָה', n: ['1', '2', 'b3', '4', '5', '5', 'b6', '5'] },
  { text: 'עַיִן לְצִיּוֹן צוֹפִיָּה', n: ['b6', '8', '5', '4', '4', 'b3', '2', '1'] },
  { text: 'עוֹד לֹא אָבְדָה תִּקְוָתֵנוּ', n: ['5', '8', '8', '8', 'b7', '8', 'b6', '5'] },
  { text: 'הַתִּקְוָה בַּת שְׁנוֹת אַלְפַּיִם', n: ['b6', '5', 'b6', '8', '5', '4', '4', 'b3'] },
  { text: 'לִהְיוֹת עַם חָפְשִׁי בְּאַרְצֵנוּ', n: ['1', '2', 'b3', '4', '5', '5', 'b6', '5'] },
  { text: 'אֶרֶץ צִיּוֹן וִירוּשָׁלַיִם', n: ['b6', '8', '5', '4', '4', 'b3', '2', '1'] },
];
function chordFor(deg) {
  if (['1', 'b3', '5', '8'].includes(deg)) return [0, 3, 7];
  if (['4', 'b6'].includes(deg)) return [5, 8, 12];
  return [7, 11, 14];
}
let anthemNodes = [];
export function anthemTimeline(beat = 0.64) {
  const out = []; let t = 0;
  for (const l of HATIKVA) { out.push({ t, text: l.text }); t += LINE_DUR.reduce((a, b) => a + b, 0) * beat; }
  return { lines: out, duration: t + 1.2 };
}
export function playAnthem(beat = 0.64) {
  stopAnthem();
  const tl = anthemTimeline(beat);
  if (!ctx || !enabled) return tl;
  const t0 = ctx.currentTime + 0.25;
  const tonic = 164.81; // מי
  const hz = (semi, oct = 0) => tonic * Math.pow(2, semi / 12 + oct);
  const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(busOf('stadium'));
  const verb = ctx.createDelay(); verb.delayTime.value = 0.23; const fb = ctx.createGain(); fb.gain.value = 0.32;
  const wet = ctx.createGain(); wet.gain.value = 0.28; verb.connect(fb).connect(verb); verb.connect(wet).connect(bus);
  anthemNodes.push(bus);
  let t = t0;
  const note = (type, f, start, dur, peak, cutoff, attack = 0.05, detune = 0) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(peak, start + attack);
    g.gain.setValueAtTime(peak, start + Math.max(attack, dur - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur + 0.35);
    o.connect(lp).connect(g); g.connect(bus); g.connect(verb);
    o.start(start); o.stop(start + dur + 0.4);
  };
  HATIKVA.forEach((l, li) => {
    const final = li === HATIKVA.length - 1;
    l.n.forEach((d, i) => {
      const dur = LINE_DUR[i] * beat * (final && i === l.n.length - 1 ? 1.8 : 1);
      const semi = DEG[d];
      // קול מוביל: כמו כלי נשיפה רך
      note('sawtooth', hz(semi, 1), t, dur * 0.96, 0.05, 1700, 0.04, -4);
      note('triangle', hz(semi, 1), t, dur * 0.96, 0.07, 3000, 0.03, 4);
      // מיתרים: אקורד ארוך
      if (i % 2 === 0 || dur > beat) {
        const ch = chordFor(d);
        const span = Math.min(dur + (LINE_DUR[i + 1] || 0) * beat, 2.6);
        for (const c of ch) note('sawtooth', hz(c), t, span, 0.022, 900, 0.22, (c % 2 ? 7 : -7));
        note('sine', hz(ch[0], -1), t, span, 0.11, 400, 0.08);
      }
      t += dur;
    });
  });
  // תוף עדין בסוף כל שורה
  return tl;
}
export function stopAnthem() {
  for (const n of anthemNodes) { try { n.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => n.disconnect(), 800); } catch (e) { /* ignore */ } }
  anthemNodes = [];
}

// מוזיקת רקע למסך הבית: לופ ספורטיבי מקורי (אקורדים, בס ותוף), שקט ונעים
let menuTimer = 0, menuGain = null, menuStep = 0;
const MENU_CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G
const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);
// מוזיקת רקע מקורית: קצבית ואנרגטית (126 BPM) אבל בעוצמה נמוכה. level נמוך יותר בזמן משחק
let musicLevel = 1;
export function startMenuMusic(level = 1) {
  if (!ctx || !enabled) return;
  musicLevel = level;
  if (menuTimer) { if (menuGain) menuGain.gain.setTargetAtTime(0.075 * musicLevel, ctx.currentTime, 0.6); return; }
  menuGain = ctx.createGain(); menuGain.gain.value = 0.0001; menuGain.connect(busOf('music'));
  menuGain.gain.exponentialRampToValueAtTime(0.075 * musicLevel, ctx.currentTime + 2.5);
  const beat = 60 / 126;
  const step = beat / 4; // שש-עשריות
  let next = ctx.currentTime + 0.1;
  const tone = (type, freq, t, a, dur, cut = 1600) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = freq; f.type = 'lowpass'; f.frequency.value = cut;
    o.connect(f); f.connect(g); g.connect(menuGain); env(g, t, 0.005, a, dur); o.start(t); o.stop(t + dur + 0.05);
  };
  const tick = () => {
    if (!menuGain) return;
    while (next < ctx.currentTime + 0.6) {
      const bar = Math.floor(menuStep / 16) % 4, s16 = menuStep % 16, t = next;
      const ch = MENU_CHORDS[bar];
      // תוף בס רך על כל פעמה
      if (s16 % 4 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); o.connect(g); g.connect(menuGain); env(g, t, 0.004, 0.5, 0.15); o.start(t); o.stop(t + 0.2); }
      // מחיאה רכה על 2 ו-4
      if (s16 === 4 || s16 === 12) { const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.8; const g = ctx.createGain(); n.connect(f); f.connect(g); g.connect(menuGain); env(g, t, 0.003, 0.09, 0.08); n.start(t); }
      // בס בין הפעמות
      if (s16 % 4 === 2) tone('triangle', midi(ch[0] - 24 + (s16 === 14 ? 7 : 0)), t, 0.32, step * 1.6, 600);
      // ארפג׳יו קופצני
      if (s16 % 2 === 0) tone('triangle', midi(ch[(s16 / 2) % 3] + 12 + (s16 >= 8 ? 12 : 0)), t, 0.045, step * 1.4, 2000);
      // משטח אקורדים בתחילת כל תיבה
      if (s16 === 0) for (const n of ch) tone('sine', midi(n), t, 0.05, beat * 3.8, 1200);
      menuStep++; next += step;
    }
  };
  tick();
  menuTimer = setInterval(tick, 200);
}
export function stopMenuMusic() {
  clearInterval(menuTimer); menuTimer = 0;
  if (menuGain && ctx) { const g = menuGain; g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3); setTimeout(() => { try { g.disconnect(); } catch (e) { /* ignore */ } }, 1500); }
  menuGain = null;
}
export function menuMusicOn() { return !!menuTimer; }

// שיר שער: מנגינה מקורית קצרה ומקפיצה (בערך 6 שניות) עם תופים, דרך ערוץ האצטדיון
const GOAL_MEL = [72, 72, 76, 79, 76, 72, 74, 77, 81, 77, 74, 79, 79, 83, 84, 84];
const SONGS = {
  song_anthem: [67, 72, 76, 79, 79, 77, 76, 74, 72, 74, 76, 72, 79, 84, 84, 84],
  song_drums: [60, 60, 67, 60, 60, 67, 60, 72, 60, 60, 67, 60, 72, 71, 69, 67],
  song_rock: [64, 64, 67, 69, 71, 69, 67, 64, 62, 64, 67, 64, 71, 72, 71, 76],
  song_choir: [72, 74, 76, 77, 79, 77, 76, 74, 76, 77, 79, 81, 83, 81, 79, 84],
  song_salsa: [67, 71, 74, 71, 72, 76, 79, 76, 74, 72, 71, 69, 67, 71, 74, 79],
  song_trumpet: [72, 72, 72, 76, 79, 79, 76, 72, 74, 74, 77, 81, 79, 77, 76, 84],
  song_techno: [57, 57, 64, 57, 60, 57, 67, 57, 57, 57, 64, 57, 69, 67, 64, 60],
  song_march: [60, 64, 67, 72, 67, 64, 60, 67, 65, 69, 72, 77, 76, 74, 72, 79],
  song_clap: [72, 72, 72, 72, 74, 74, 74, 76, 76, 76, 74, 72, 72, 76, 79, 84],
  song_epic: [62, 65, 69, 74, 72, 69, 65, 67, 70, 74, 77, 76, 74, 79, 81, 86],
};
export function goalSong(win = true, songId = null) {
  const MEL = SONGS[songId] || GOAL_MEL;
  if (!ctx || !enabled) return;
  const bus = ctx.createGain(); bus.gain.value = 0.0001; bus.connect(busOf('stadium'));
  const t0 = ctx.currentTime + 0.05;
  bus.gain.exponentialRampToValueAtTime(0.32, t0 + 0.3);
  bus.gain.setTargetAtTime(0.0001, t0 + 5, 0.4);
  const beat = 0.19;
  const shift = win ? 0 : -5;
  MEL.forEach((n, i) => {
    const t = t0 + i * beat * (i % 4 === 3 ? 1.6 : 1) + Math.floor(i / 4) * beat * 0.6;
    for (const [type, mul, amp] of [['triangle', 1, 0.16], ['sine', 0.5, 0.08]]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      o.type = type; o.frequency.value = 440 * Math.pow(2, (n + shift - 69) / 12) * mul;
      f.type = 'lowpass'; f.frequency.value = 3200;
      o.connect(f); f.connect(g); g.connect(bus); env(g, t, 0.01, amp, beat * 1.4);
      o.start(t); o.stop(t + beat * 1.8);
    }
  });
  for (let k = 0; k < 22; k++) {
    const t = t0 + k * 0.24;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    o.connect(g); g.connect(bus); env(g, t, 0.005, k % 2 ? 0.12 : 0.28, 0.14); o.start(t); o.stop(t + 0.2);
    if (k % 2) { const nb = ctx.createBufferSource(); nb.buffer = noiseBuffer(0.12); const hf = ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 1800; const ng = ctx.createGain(); nb.connect(hf); hf.connect(ng); ng.connect(bus); env(ng, t, 0.003, 0.06, 0.08); nb.start(t); }
  }
  setTimeout(() => { try { bus.disconnect(); } catch (e) { /* ignore */ } }, 7500);
}
