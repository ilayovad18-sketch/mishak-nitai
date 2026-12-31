// סאונד: אפקטים ב-Web Audio (בלי קבצים חיצוניים) ושדרנות בעברית (he-IL).
let ctx = null;
let master = null;
let crowdNode = null, crowdGain = null;
let enabled = true;
let speechOn = true;

export function setSound(on) { enabled = on; if (master) master.gain.value = on ? 0.8 : 0; if (!on) stopCrowd(); }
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
  try {
    if (kind === 'kick' || kind === 'pass') {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(kind === 'kick' ? 170 : 240, t); o.frequency.exponentialRampToValueAtTime(55, t + 0.12);
      env(g, t, 0.004, 0.55 * power, 0.14); o.connect(g).connect(master); o.start(t); o.stop(t + 0.2);
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.1); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; const g2 = ctx.createGain();
      env(g2, t, 0.002, 0.25 * power, 0.05); n.connect(f).connect(g2).connect(master); n.start(t);
    } else if (kind === 'whistle') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); const lfo = ctx.createOscillator(); const lg = ctx.createGain();
      o.type = 'square'; o.frequency.value = 2650; lfo.frequency.value = 32; lg.gain.value = 90; lfo.connect(lg).connect(o.frequency);
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2700; f.Q.value = 4;
      const dur = power > 1 ? 0.9 : 0.42;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.setValueAtTime(0.22, t + dur); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
      o.connect(f).connect(g).connect(master); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    } else if (kind === 'post') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 880;
      env(g, t, 0.002, 0.4, 0.6); o.connect(g).connect(master); o.start(t); o.stop(t + 0.7);
    } else if (kind === 'net') {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.5); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; const g = ctx.createGain();
      env(g, t, 0.01, 0.5, 0.4); n.connect(f).connect(g).connect(master); n.start(t);
    } else if (kind === 'goal' || kind === 'roar') {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(3.5); const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6; const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(kind === 'goal' ? 0.9 : 0.4, t + 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + 3.3);
      n.connect(f).connect(g).connect(master); n.start(t);
      if (kind === 'goal') { [523, 659, 784, 1046].forEach((fr, i) => { const o = ctx.createOscillator(); const gg = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = fr; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200; env(gg, t + 0.08 * i, 0.02, 0.07, 0.9); o.connect(lp).connect(gg).connect(master); o.start(t + 0.08 * i); o.stop(t + 1.2 + 0.08 * i); }); }
    } else if (kind === 'groan') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(140, t + 1.1);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; env(g, t, 0.1, 0.12, 1.1); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + 1.3);
    } else if (kind === 'click') {
      const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'sine'; o.frequency.value = 660; env(g, t, 0.002, 0.15, 0.06); o.connect(g).connect(master); o.start(t); o.stop(t + 0.1);
    } else if (kind === 'coin') {
      [988, 1319].forEach((fr, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'square'; o.frequency.value = fr; env(g, t + i * 0.08, 0.005, 0.08, 0.25); o.connect(g).connect(master); o.start(t + i * 0.08); o.stop(t + 0.5); });
    } else if (kind === 'reveal') {
      [392, 523, 659, 784, 1046].forEach((fr, i) => { const o = ctx.createOscillator(); const g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = fr; env(g, t + i * 0.09, 0.01, 0.16, 0.7); o.connect(g).connect(master); o.start(t + i * 0.09); o.stop(t + 1.4); });
    }
  } catch (e) { /* ignore */ }
}

export function startCrowd() {
  if (!ctx || !enabled || crowdNode) return;
  crowdNode = ctx.createBufferSource(); crowdNode.buffer = noiseBuffer(4); crowdNode.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.5;
  crowdGain = ctx.createGain(); crowdGain.gain.value = 0.09;
  crowdNode.connect(f).connect(crowdGain).connect(master); crowdNode.start();
}
export function crowdLevel(v) { if (crowdGain && ctx) crowdGain.gain.setTargetAtTime(0.05 + v * 0.22, ctx.currentTime, 0.3); }
export function stopCrowd() { try { if (crowdNode) crowdNode.stop(); } catch (e) { /* ignore */ } crowdNode = null; crowdGain = null; }

// ---- שדרנות ----
let heVoice = null;
function findVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    heVoice = vs.find((v) => /he(-|_)?IL/i.test(v.lang)) || vs.find((v) => /^he|iw/i.test(v.lang)) || null;
  } catch (e) { heVoice = null; }
}
try { if ('speechSynthesis' in window) { findVoice(); speechSynthesis.onvoiceschanged = findVoice; } } catch (e) { /* ignore */ }

let lastSpeak = 0;
export function speak(text, priority = false) {
  if (!speechOn || !enabled) return;
  try {
    if (!('speechSynthesis' in window)) return;
    const now = performance.now();
    if (!priority && now - lastSpeak < 2600) return;
    if (priority) speechSynthesis.cancel();
    lastSpeak = now;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'he-IL';
    if (heVoice) u.voice = heVoice;
    u.rate = 1.12; u.pitch = 1.05; u.volume = 0.95;
    speechSynthesis.speak(u);
  } catch (e) { /* ignore */ }
}

export const LINES = {
  intro: ['ערב טוב וברוכים הבאים לאצטדיון, האווירה פשוט מחשמלת', 'שלום לכולם, הקהל כבר על הרגליים, הכל מוכן לפתיחה', 'ערב כדורגל גדול לפנינו, בואו נצא לדרך'],
  kickoff: ['שריקת פתיחה, יוצאים לדרך!', 'המשחק התחיל!'],
  shot: ['בעיטה!', 'מנסה מרחוק!', 'זה הולך לשער!'],
  save: ['הצלה מדהימה של השוער!', 'השוער עוצר!', 'איזו תגובה של השוער!'],
  miss: ['ליד הקורה!', 'החמצה גדולה!', 'מעל המשקוף!'],
  post: ['קורה! איזה מזל!', 'הכדור פוגע בעמוד!'],
  goal: ['גול! גול! איזה שער מדהים!', 'שער! הקהל משתגע!', 'הכדור ברשת! איזה רגע!'],
  oppGoal: ['שער ליריבה, צריך להתעורר', 'היריבה כובשת, שקט ביציע'],
  tackle: ['תיקול נהדר!', 'גלישה מושלמת, הכדור נלקח'],
  skill: ['איזה מהלך הטעיה!', 'משחק רגליים מבריק!'],
  pass: ['מסירה מדויקת', 'משחק מסירות יפה'],
  half: ['שריקה למחצית', 'סוף המחצית הראשונה'],
  second: ['המחצית השנייה יוצאת לדרך'],
  end: ['שריקת הסיום!', 'זה נגמר!'],
  corner: ['קרן', 'הכדור יוצא לקרן'],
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
  const bus = ctx.createGain(); bus.gain.value = 0.9; bus.connect(master);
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
export function startMenuMusic() {
  if (!ctx || !enabled || menuTimer) return;
  menuGain = ctx.createGain(); menuGain.gain.value = 0.0001; menuGain.connect(master);
  menuGain.gain.exponentialRampToValueAtTime(0.16, ctx.currentTime + 2);
  const beat = 0.5; // 120 BPM
  let next = ctx.currentTime + 0.1;
  const tick = () => {
    if (!menuGain) return;
    while (next < ctx.currentTime + 0.6) {
      const bar = Math.floor(menuStep / 8) % 4, s = menuStep % 8, t = next;
      const ch = MENU_CHORDS[bar];
      if (s === 0) for (const n of ch) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = midi(n); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; o.connect(f); f.connect(g); g.connect(menuGain); env(g, t, 0.4, 0.07, beat * 7.2); o.start(t); o.stop(t + beat * 8); }
      if (s % 2 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = midi(ch[0] - 24 + (s === 6 ? 7 : 0)); o.connect(g); g.connect(menuGain); env(g, t, 0.01, 0.5, beat * 0.9); o.start(t); o.stop(t + beat); }
      if (s % 4 === 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); o.connect(g); g.connect(menuGain); env(g, t, 0.005, 0.9, 0.16); o.start(t); o.stop(t + 0.2); }
      if (s % 2 === 1) { const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.06); const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000; const g = ctx.createGain(); n.connect(f); f.connect(g); g.connect(menuGain); env(g, t, 0.002, 0.12, 0.04); n.start(t); }
      if (s === 3 || s === 5) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = midi(ch[(s + bar) % 3] + 12); const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; o.connect(f); f.connect(g); g.connect(menuGain); env(g, t, 0.01, 0.05, 0.3); o.start(t); o.stop(t + 0.35); }
      menuStep++; next += beat / 2;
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
