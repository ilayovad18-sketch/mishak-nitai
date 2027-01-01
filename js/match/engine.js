// מנוע המשחק התלת-ממדי: רינדור, מצלמות שידור, קלט מחשב/מגע, HUD, רדאר, חגיגות והילוך חוזר.
import * as THREE from 'three';
import { buildStadium } from './scene.js';
import { HALF_W, HALF_D, BALL_R, GOAL_H } from './dims.js';
import { PlayerModel, beardFor } from './player3d.js';
import { FanFX } from './fanfx.js';

// מצלמות: [גובה, מרחק]
const CAMS = { far: [31, 42, 0.12, 0.55], broadcast: [20, 50, 0.35, 0.7], close: [15, 21, 0.7, 0.88] };
// הכדור מוצג קטן יותר מרדיוס הפיזיקה כדי שייראה טבעי ליד השחקנים
const VIS_R = 0.3;
import { Sim, clockLabel } from './sim.js';
import { applyConditions, pickConditions, pitchFor, WEATHER, TIMES, WEATHER_ICONS } from './weather.js';
import { glovesColor } from '../player-pro.js';
import * as Store from '../store.js';
import { lineupPlayers, venueOf, STYLES, FORMATION_KEYS, formationOf } from '../data.js';
import { ratingFromStats, formBadge } from '../form.js';
import { escapeHtml, colorDist } from '../util.js';
import { crestImg } from '../art.js';
import { sfx, speak, line, startCrowd, stopCrowd, crowdLevel, unlock, playAnthem, stopAnthem, anthemTimeline, chant, goalSong, startMenuMusic, stopMenuMusic, crowdCheer } from '../audio.js';

const CELEBS = [['cel_siu', 'קפיצה וסיבוב', '1'], ['cel_slide', 'גלישה', '2'], ['cel_jump', 'קפיצה', '3'], ['cel_heart', 'לב לקהל', '4'], ['cel_dance', 'ריקוד', '5']];

// כדור לכל מפעל: ליגה, גביע, מפעל אירופי ומשחק ידידות. עיצובים מקוריים של המשחק
export const BALLS = {
  league: { name: 'כדור הליגה', base: '#f8fafc', ink: '#0f172a', accent: '#1d4ed8' },
  europe: { name: 'כדור המפעל האירופי', base: '#0b1a44', ink: '#e2e8f0', accent: '#94a3b8' },
  cup: { name: 'כדור הגביע', base: '#fbbf24', ink: '#7f1d1d', accent: '#111827' },
  friendly: { name: 'כדור ידידות', base: '#f8fafc', ink: '#16a34a', accent: '#f97316' },
};
const ballCache = {};
function ballTexture(kind = 'league') {
  if (ballCache[kind]) return ballCache[kind];
  const B = BALLS[kind] || BALLS.league;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = B.base; g.fillRect(0, 0, 512, 256);
  if (kind === 'league') {
    g.fillStyle = B.ink;
    const pts = [[60, 60], [190, 128], [320, 56], [450, 128], [120, 200], [380, 208], [256, 240], [0, 128], [512, 128]];
    for (const [x, y] of pts) { g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); } g.closePath(); g.fill(); }
    g.strokeStyle = B.accent; g.lineWidth = 5;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(i * 128, 0); g.bezierCurveTo(i * 128 + 60, 90, i * 128 + 10, 170, i * 128 + 70, 256); g.stroke(); }
  } else if (kind === 'europe') {
    // גלים בהירים על רקע כחול כהה, ונקודות כסף
    g.lineWidth = 14; g.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      g.strokeStyle = i % 2 ? B.accent : B.ink;
      g.beginPath(); const y = 30 + i * 50;
      g.moveTo(-10, y); for (let x = 0; x <= 520; x += 20) g.lineTo(x, y + Math.sin(x / 40 + i) * 16); g.stroke();
    }
    g.fillStyle = '#cbd5e1';
    for (let i = 0; i < 40; i++) { g.beginPath(); g.arc((i * 97) % 512, (i * 53) % 256, 3, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'cup') {
    // זהב עם חיצים אדומים ושחורים
    for (let i = 0; i < 8; i++) {
      const x = i * 64;
      g.fillStyle = i % 2 ? B.ink : B.accent;
      g.beginPath(); g.moveTo(x, 40); g.lineTo(x + 32, 90); g.lineTo(x, 140); g.lineTo(x + 14, 140); g.lineTo(x + 46, 90); g.lineTo(x + 14, 40); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x + 20, 170); g.lineTo(x + 52, 215); g.lineTo(x + 66, 215); g.lineTo(x + 34, 170); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 0, 512, 10); g.fillRect(0, 246, 512, 10);
  } else {
    g.lineWidth = 18; g.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      g.strokeStyle = i % 2 ? B.accent : B.ink;
      g.beginPath(); g.arc(i * 140 + 40, 128, 70, -0.6, 1.2); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  ballCache[kind] = t;
  return t;
}
function ballKindFor(fx) {
  if (!fx) return 'league';
  if (['ucl', 'ecl', 'cwc'].includes(fx.comp)) return 'europe';
  if (fx.comp === 'league') return 'league';
  if (fx.cup || fx.knockout || fx.comp === 'cup') return 'cup';
  return 'friendly';
}

export function startMatch(opts) {
  const g = new Game(opts);
  window.__fcGame = g; // לבדיקות
  g.init();
  return g;
}

class Game {
  constructor({ root, career, fixture, kits, trial, settings, difficulty, onEnd }) {
    Object.assign(this, { root, career, fixture, kits, trial, settings, difficulty, onEnd });
    this.mobile = settings.controlMode === 'mobile';
    this.broadcast = ['classic', 'modern', 'neon'].includes(settings.broadcast) ? settings.broadcast : 'modern';
    this.low = settings.quality === 'low' || (settings.quality === 'auto' && this.mobile);
    this.commentaryOn = settings.commentary && career.commentary !== false;
    this.t = 0; this.phase = 'intro'; this.phaseT = 0;
    this.keys = new Set();
    this.input = { mx: 0, mz: 0, sprint: false, kickHeld: false, kickPressed: false, kickReleased: false, kickCharge: 0, passPressed: false, skillPressed: false, heightPressed: false, switchPressed: false, throughPressed: false, finessePressed: false, pressHeld: false, aim: null };
    this.kickStart = 0;
    this.joy = { x: 0, y: 0, active: false };
    this.replayBuf = [];
    this.shake = 0;
    this.excite = 0.3;
    this.paused = false;
    this.ended = false;
    this.celebChoice = null;
    this.lastComment = '';
    this.destroyed = false;
  }

  // ---------------- אתחול ----------------
  init() {
    const career = this.career;
    const myClub = career.clubs[career.club];
    const opp = career.clubs[this.fixture.opponent];
    this.myClub = myClub; this.opp = opp; this.venue = venueOf(this.fixture.home ? myClub : opp);
    this.celebs = [...CELEBS, ...Store.ownedCelebs().map(([id, name], i) => [id, name, String(CELEBS.length + 1 + i)])];
    this.stadiumStyle = this.fixture.home || career.quick ? Store.stadiumStyle() : 'stadium_club';
    if (this.stadiumStyle === 'stadium_mega') this.venue = { ...this.venue, capacity: 95000, stadium: 'הארנה הענקית' };
    if (this.stadiumStyle === 'stadium_neon') this.venue = { ...this.venue, stadium: 'ארנת הניאון' };
    const copy = (p) => ({ ...p, stats: p.stats.slice(), styles: (p.styles || []).slice() });
    const myXI = lineupPlayers(myClub).map(copy);
    this.bench = myClub.players.filter((p) => !myClub.lineup.includes(p.id)).map(copy);
    if (career.mode === 'player' && this.trial) {
      // משחק מבחן: השחקן משתתף במקום שחקן באותה עמדה
      const me = myClub.players.find((p) => p.id === career.userPlayerId);
      if (me && !myXI.some((p) => p.id === me.id)) {
        let idx = myXI.findIndex((p) => p.pos === me.pos); if (idx < 0) idx = 9;
        myXI[idx] = copy(me);
      }
    }
    let oppXI = lineupPlayers(opp).map(copy);
    if (this.trial) oppXI = oppXI.map((p) => ({ ...p, ovr: p.ovr - 6, stats: p.stats.map((s) => s - 6) }));
    this.oppName = this.trial ? `המילואים של ${opp.name}` : opp.name;
    const userIdx = 9;
    this.two = !!this.fixture.twoPlayer;
    if (this.two) {
      const d = this.difficulty;
      this.difficulty = { ...d, aiSpeed: d.playerSpeed, tackle: 0.55, shotAcc: 0.74, gkSpeed: 10.6, pressure: 1 };
      this.input2 = {};
    }
    this.sim = new Sim({
      twoPlayer: this.two,
      teams: [{ players: myXI, name: myClub.name, formation: myClub.formation || '433' }, { players: oppXI, name: opp.name, formation: opp.formation || '433' }],
      diff: this.difficulty, mode: career.mode, userIdx, matchSeconds: ({ quick: 90, m3: 180, normal: 240, m5: 300, long: 480, m10: 600 })[this.fixture.matchLen || this.settings.matchLen] || 90,
      onEvent: (t, d) => this.onEvent(t, d),
    });
    if (myClub.tactics) Object.assign(this.sim.tactics, myClub.tactics);
    // מזג אוויר ושעה: מהבחירה במשחק מהיר, או לפי התאריך בקריירה
    const auto = pickConditions(this.fixture, myClub.league);
    this.cond = { weather: this.fixture.weather && this.fixture.weather !== 'auto' ? this.fixture.weather : auto.weather, time: this.fixture.time && this.fixture.time !== 'auto' ? this.fixture.time : auto.time };
    if (this.stadiumStyle === 'stadium_neon') { this.cond.time = 'night'; this.cond.neon = true; }
    this.sim.pitch = pitchFor(this.cond.weather);
    this.buildDom();
    try { this.buildScene(); } catch (e) { this.fail(e); return; }
    this.bindInput();
    unlock();
    startCrowd();
    if (this.fixture.drill) this.setupDrill();
    if (this.settings.ceremony !== false && !this.trial && !this.fixture.drill) { this.phase = 'ceremony'; this.setupCeremony(); if (this.stadium.raiseScarves) this.stadium.raiseScarves(40); }
    else if (!this.fixture.drill) { this.firstKick = Math.random() < 0.5 ? 0 : 1; this.sim.kickoff(this.firstKick); setTimeout(() => !this.ended && this.flash(`🪙 הטלת מטבע: ${this.firstKick === 0 ? this.myClub.name : this.oppName} פותחת`), 900); }
    else { this.comment(this.venue && this.venue.stadium ? `ערב כדורגל ב${this.venue.stadium}! ${line('intro')}` : line('intro'), true); sfx('roar'); startMenuMusic(0.6); }
    this.last = performance.now();
    this.startedAt = this.last;
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  fail(e) {
    console.error(e);
    this.root.innerHTML = '<div class="loading" style="flex-direction:column;gap:12px;text-align:center;padding:20px">⚠️ המכשיר לא תומך בגרפיקה תלת-ממדית (WebGL).<br><button class="btn btn-primary" id="fail-back">חזרה</button></div>';
    this.root.querySelector('#fail-back').onclick = () => this.finish({ aborted: true });
  }

  buildDom() {
    const r = this.root;
    const home = this.fixture.home;
    const mine = this.kits.mine, theirs = this.kits.theirs;
    const L = home ? { code: this.myClub.code, c: mine.shirt, club: this.myClub } : { code: this.opp.code, c: theirs.shirt, club: this.opp };
    const R = home ? { code: this.opp.code, c: theirs.shirt, club: this.opp } : { code: this.myClub.code, c: mine.shirt, club: this.myClub };
    r.classList.add('bc-' + this.broadcast);
    r.innerHTML = `
      <canvas class="gl"></canvas>
      <div class="hud">
        <div class="scoreboard"><div class="sb-team"><span class="kit" style="background:${L.c}"></span><span class="sb-cr">${crestImg(L.club, 22)}</span>${escapeHtml(L.code)}</div><div class="sb-score" id="sb-score">0 - 0</div><div class="sb-team">${escapeHtml(R.code)}<span class="sb-cr">${crestImg(R.club, 22)}</span><span class="kit" style="background:${R.c}"></span></div><div class="sb-clock" id="sb-clock">0'</div><div class="sb-comp">${escapeHtml(this.trial ? 'משחק מבחן' : this.fixture.compLabel)}${this.venue && this.venue.stadium ? ` • ${escapeHtml(this.venue.stadium)}` : ''}</div></div>
        <div class="hud-btns"><button class="hud-btn" id="btn-pause" aria-label="השהה">⏸</button><button class="hud-btn" id="btn-mute" aria-label="השתקה">${this.settings.sound === false ? '🔇' : '🔊'}</button>${this.career.mode === 'manager' ? '<button class="hud-btn hud-wide" id="btn-tactics" aria-label="חילופים וטקטיקה">🔄 חילופים</button><button class="hud-btn hud-wide" id="btn-mental" aria-label="מצב משחק">⚖ מאוזן</button><button class="hud-btn hud-wide" id="btn-form" aria-label="מערך">▦</button>' : ''}</div>
        <div class="commentary" id="commentary" style="opacity:0"></div>
        <canvas class="radar" id="radar" width="164" height="102"></canvas>
        <div class="power-meter" id="power"><i></i></div>
        <div class="stamina-hud" id="stam"><span id="stam-name"></span><div class="meter"><i></i></div></div>
        ${this.mobile ? '' : '<button class="hint-keys" id="btn-keys" type="button">⌨️ <b>H</b> כל המקשים</button>'}
        <div id="overlay-slot"></div>
      </div>
      ${this.mobile ? `<div class="touch-ui ${this.settings.joystickSide === 'right' ? 'right' : ''} ${this.settings.touchSize === 'large' ? 'large' : this.settings.touchSize === 'small' ? 'small' : ''}" id="touch" style="--t-op:${this.settings.touchOpacity ?? 0.7}">
        <div class="joy-zone" id="joyzone"><div class="joy" id="joy"><div class="knob" id="knob"></div></div></div>
        <div class="tcluster v2">
          <button class="tbtn kick" data-b="kick" data-att="בעיטה" data-def="גלישה"><svg class="ti" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="12" cy="12" r="3" fill="currentColor"/></svg><span>בעיטה</span></button>
          <button class="tbtn pass" data-b="pass" data-att="מסירה" data-def="החלפה"><svg class="ti" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h12M12 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>מסירה</span></button>
          <button class="tbtn sprint" data-b="sprint"><svg class="ti" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3L5 14h6l-1 7 8-11h-6z" fill="currentColor"/></svg><span>ספרינט</span></button>
          <button class="tbtn wheel" id="twheel-btn" aria-label="עוד פעולות"><span>✦</span></button>
          <div class="twheel" id="twheel" aria-hidden="true">
            <button class="wopt" data-w="through" data-att="עומק" data-def="לחץ" style="--a:-90deg"><span>עומק</span></button>
            <button class="wopt" data-w="height" data-att="הגבהה" data-def="נגיחה" style="--a:-150deg"><span>הגבהה</span></button>
            <button class="wopt" data-w="finesse" data-att="מסובבת" data-def="ספרינט" style="--a:-210deg"><span>מסובבת</span></button>
            <button class="wopt" data-w="skill" data-att="סקיל" data-def="החלפה" style="--a:-30deg"><span>סקיל</span></button>
          </div>
        </div>
      </div>` : ''}`;
    this.canvas = r.querySelector('canvas.gl');
    this.el = {
      score: r.querySelector('#sb-score'), clock: r.querySelector('#sb-clock'), comm: r.querySelector('#commentary'),
      radar: r.querySelector('#radar'), power: r.querySelector('#power'), powerI: r.querySelector('#power i'),
      stam: r.querySelector('#stam'), stamName: r.querySelector('#stam-name'), stamI: r.querySelector('#stam .meter i'), slot: r.querySelector('#overlay-slot'),
    };
    this.radarCtx = this.el.radar.getContext('2d');
    r.querySelector('#btn-pause').addEventListener('click', () => this.togglePause());
    const mb = r.querySelector('#btn-mute');
    if (mb) {
      mb.addEventListener('click', () => document.dispatchEvent(new window.CustomEvent('app-mute')));
      this.onMuteChanged = (e) => { mb.textContent = e.detail.on ? '🔊' : '🔇'; if (e.detail.on) startCrowd(); };
      document.addEventListener('app-mute-changed', this.onMuteChanged);
    }
    document.body.classList.add('in-match');
    const kbtn = r.querySelector('#btn-keys'); if (kbtn) kbtn.addEventListener('click', () => this.toggleKeyHelp());
    const tb = r.querySelector('#btn-tactics'); if (tb) tb.addEventListener('click', () => this.openTactics());
    const bm = r.querySelector('#btn-mental'); if (bm) bm.addEventListener('click', () => this.cycleMental());
    const bf = r.querySelector('#btn-form'); if (bf) bf.addEventListener('click', () => this.cycleFormation());
    this.syncQuickTactics();
  }

  buildScene() {
    const renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: !this.low, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.low ? 1.25 : 1.75));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;
    const scene = new THREE.Scene();
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(37, 1, 0.5, 900);
    const venue = this.venue;
    const homeKit = this.fixture.home ? this.kits.mine : this.kits.theirs, awayKit = this.fixture.home ? this.kits.theirs : this.kits.mine;
    this.stadium = buildStadium(scene, { quality: this.low ? 'low' : 'high', homeColor: homeKit.shirt, awayColor: awayKit.shirt, renderer, capacity: venue.capacity, stadiumName: venue.stadium || '', homeName: (this.fixture.home ? this.myClub : this.opp).name, awayName: (this.fixture.home ? this.opp : this.myClub).name });
    this.conditions = applyConditions(scene, renderer, { ...this.cond, low: this.low });
    // כדור
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(VIS_R, 24, 16), new THREE.MeshStandardMaterial({ map: ballTexture(this.ballKind = ballKindFor(this.fixture)), roughness: 0.42 }));
    this.ballMesh.castShadow = true;
    {
      const homeK = this.fixture.home ? this.kits.mine : this.kits.theirs;
      this.fanfx = new FanFX(scene, { low: this.low, colors: [homeK.shirt || '#ef4444', homeK.shorts || '#facc15'] });
      const fx = this.fixture;
      // משחק חשוב: גביע, נוקאאוט, מפעל אירופי, גמר או דרבי
      this.bigMatch = !this.fixture.drill && !this.trial && !!(fx.knockout || fx.cup || fx.final || ['ucl', 'ecl', 'cwc'].includes(fx.comp) || fx.derby || (fx.round != null && fx.comp !== 'league'));
    }
    scene.add(this.ballMesh);
    const bs = new THREE.Mesh(new THREE.CircleGeometry(VIS_R * 1.15, 16), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false }));
    bs.rotation.x = -Math.PI / 2; scene.add(bs); this.ballShadow = bs;
    // חץ כיוון
    const arrow = new THREE.Group();
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 8), new THREE.MeshBasicMaterial({ color: '#facc15', toneMapped: false }));
    shaft.rotation.x = Math.PI / 2; shaft.position.z = 0.5; arrow.add(shaft);
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 12), new THREE.MeshBasicMaterial({ color: '#22c55e', toneMapped: false }));
    head.rotation.x = Math.PI / 2; arrow.add(head);
    arrow.position.y = 0.12; arrow.visible = false;
    this.arrow = { group: arrow, shaft, head };
    scene.add(arrow);
    // שחקנים
    const ringColor = this.fixture.home ? '#22c55e' : '#facc15';
    this.ringColor = ringColor;
    this.models = this.sim.players.map((p) => this.makeModel(p));
    // ספסלים, מחליפים ומאמנים בצד הרחוק של המגרש
    this.buildTouchline(scene);
    this.buildOfficials(scene);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.resize();
    this.onResize = () => this.resize();
    window.addEventListener('resize', this.onResize);
  }

  makeModel(p) {
    const team = p.team;
    const kit = team === 0 ? this.kits.mine : this.kits.theirs;
    const isUser = p.data.isUser;
    const look = this.career.look || {};
    // צבע שוער שלא מתנגש באף אחת מהתלבושות או בשוער השני
    if (!this.gkColors) {
      const pal = ['#0284c7', '#f59e0b', '#a3e635', '#ec4899', '#7c3aed', '#14b8a6', '#111827', '#f8fafc', '#f97316'];
      const kits = [this.kits.mine.shirt, this.kits.theirs.shirt, this.kits.mine.shorts, this.kits.theirs.shorts];
      const score = (c, extra = []) => Math.min(...[...kits, ...extra].map((k) => colorDist(c, k)));
      const g0 = pal.slice().sort((a, b) => score(b) - score(a))[0];
      const g1 = pal.filter((c) => c !== g0).sort((a, b) => score(b, [g0]) - score(a, [g0]))[0];
      this.gkColors = [g0, g1];
    }
    const gkColor = this.gkColors[team];
    const m = new PlayerModel({
      shirt: p.isGK ? gkColor : kit.shirt, shorts: p.isGK ? '#0f172a' : kit.shorts, socks: p.isGK ? gkColor : kit.socks || kit.shirt,
      skin: isUser ? look.skin : p.data.skin, hair: isUser ? look.hair : p.data.hair, hairColor: p.data.hairColor || '#1c1917',
      boots: isUser ? look.boots : ['#111827', '#f8fafc', '#dc2626', '#facc15', '#0ea5e9', '#a3e635', '#f97316'][p.id % 7], number: p.data.num || p.slot + 1, name: p.data.name || '',
      pos: p.data.pos, ringColor: this.ringColor || '#22c55e', lowDetail: this.low, beard: isUser ? null : beardFor(p.data.name, p.data.age), gloves: p.isGK ? '#e2e8f0' : isUser ? glovesColor(this.career, this.myClub) : null,
    });
    this.scene.add(m.group);
    return m;
  }

  buildTouchline(scene) {
    const zB = -HALF_D - 4.6;
    const dugM = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 });
    const seatM = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.5 });
    const glassM = new THREE.MeshStandardMaterial({ color: '#bfdbfe', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false });
    for (const side of [-1, 1]) {
      const cx = side * 9.5;
      const base = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.5, 1.6), dugM); base.position.set(cx, 0.25, zB - 0.2); base.receiveShadow = true; scene.add(base);
      const back = new THREE.Mesh(new THREE.BoxGeometry(8.4, 2.4, 0.15), dugM); back.position.set(cx, 1.2, zB - 1.05); scene.add(back);
      const seat = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.12, 0.6), seatM); seat.position.set(cx, 0.6, zB - 0.25); scene.add(seat);
      const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 8.4, 18, 1, true, 0, Math.PI), glassM);
      roof.rotation.z = Math.PI / 2; roof.rotation.y = 0; roof.position.set(cx, 1.15, zB - 0.4); roof.scale.set(1, 1, 0.95); scene.add(roof);
      // אזור טכני מסומן
      const area = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, depthWrite: false }));
      area.rotation.x = -Math.PI / 2; area.position.set(cx, 0.02, zB + 1.7); scene.add(area);
    }
    // מחליפים יושבים
    this.benchModels = [];
    const oppBench = this.opp.players.filter((p) => !this.opp.lineup.includes(p.id)).slice(0, 7);
    this.oppBench = oppBench;
    const mk = (data, team, i) => {
      const kit = team === 0 ? this.kits.mine : this.kits.theirs;
      const m = new PlayerModel({ shirt: kit.shirt, shorts: kit.shorts, socks: kit.socks || kit.shirt, skin: data.skin, hair: data.hair, hairColor: data.hairColor, number: data.num || '', pos: data.pos, lowDetail: true });
      const homeSide = this.fixture.home ? -1 : 1;
      const side = team === 0 ? homeSide : -homeSide;
      m.group.position.set(side * 9.5 + (i - 3) * 1.05, 0.12, zB - 0.25);
      m.seated = true; m.benchTeam = team;
      scene.add(m.group);
      return m;
    };
    this.makeBenchModels = () => {
      for (const m of this.benchModels) scene.remove(m.group);
      this.benchModels = [...this.bench.slice(0, 7).map((d, i) => mk(d, 0, i)), ...oppBench.map((d, i) => mk(d, 1, i))];
    };
    this.makeBenchModels();
    // מאמנים
    const look = this.career.look || {};
    const coachOf = (team) => {
      const userCoach = team === 0 && this.career.mode === 'manager';
      const m = new PlayerModel({ shirt: team === 0 ? '#111827' : '#1f2937', shorts: '#111827', socks: '#111827', trim: team === 0 ? this.kits.mine.shirt : this.kits.theirs.shirt, skin: userCoach ? look.skin || 'tan' : ['light', 'tan', 'med'][(this.opp.name.length + team) % 3], hair: userCoach ? look.hair || 'short' : 'short', hairColor: team === 0 ? '#1c1917' : '#57534e', boots: '#111827', number: '', pos: 'CM', lowDetail: this.low, beard: team === 1 ? 'stubble' : null });
      const homeSide = this.fixture.home ? -1 : 1;
      const side = team === 0 ? homeSide : -homeSide;
      m.group.position.set(side * 9.5 + side * -3.6, 0, zB + 1.9);
      scene.add(m.group);
      m.baseX = m.group.position.x;
      return m;
    };
    this.coach = coachOf(0);
    this.oppCoach = coachOf(1);
    this.coachName = this.career.mode === 'manager' ? this.career.name : this.myClub.coach;
  }

  // שופט ראשי ושני עוזרים עם דגלים, בתלבושת מקורית של המשחק
  buildOfficials(scene) {
    const mk = (shirt) => {
      const m = new PlayerModel({ shirt, shorts: '#0b0f19', socks: '#0b0f19', trim: '#0b0f19', skin: 'tan', hair: 'shaved', hairColor: '#1c1917', boots: '#0b0f19', number: '', pos: 'CM', lowDetail: true });
      scene.add(m.group);
      return m;
    };
    // צבע השופטים: הכי רחוק מהתלבושות של שתי הקבוצות ומהשוערים
    const used = [this.kits.mine.shirt, this.kits.theirs.shirt, ...(this.gkColors || [])];
    const refPal = ['#111827', '#e11d48', '#22d3ee', '#a3e635', '#f97316', '#7c3aed'];
    const refC = refPal.slice().sort((a, b) => Math.min(...used.map((k) => colorDist(b, k))) - Math.min(...used.map((k) => colorDist(a, k))))[0];
    const ref = { m: mk(refC), x: -6, z: 8, h: 0 };
    const lines = [-1, 1].map((side) => {
      const o = { m: mk(refC), x: 0, z: side * (HALF_D + 1.3), h: 0, side };
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.3), new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide }));
      flag.position.set(0.32, 1.2, 0.1);
      o.m.group.add(flag); o.flag = flag;
      return o;
    });
    this.officials = { ref, lines };
  }

  updateOfficials(dt, idle) {
    const O = this.officials;
    if (!O) return;
    const b = this.sim.ball;
    const mv = (o, tx, tz, maxV) => {
      const dx = tx - o.x, dz = tz - o.z, d = Math.hypot(dx, dz);
      const v = idle ? 0 : Math.min(maxV, d * 1.6);
      if (d > 0.05 && v > 0.1) { o.x += (dx / d) * v * dt; o.z += (dz / d) * v * dt; o.h = Math.atan2(dx, dz); }
      const look = Math.atan2(b.x - o.x, b.z - o.z);
      const head = v > 1.2 ? o.h : look;
      o.m.group.position.set(o.x, 0, o.z);
      o.m.group.rotation.y = head;
      o.m.update(dt, { speed: v, t: this.t, look: b });
    };
    // השופט רץ באלכסון, קצת מאחורי הכדור ובצד, כדי לא להפריע למשחק
    const rx = Math.max(-HALF_W + 8, Math.min(HALF_W - 8, b.x - Math.sign(b.x || 1) * 7));
    const rz = Math.max(-HALF_D + 5, Math.min(HALF_D - 5, b.z * 0.4 + (b.z > 0 ? -7 : 7)));
    mv(O.ref, rx, rz, 7.2);
    // העוזרים: על הקו, בגובה המגן האחרון בחצי שלהם
    const S = this.sim;
    for (const o of O.lines) {
      const half = o.side < 0 ? -1 : 1;
      const defs = S.players.filter((p) => !p.isGK && (half > 0 ? p.x > 0 : p.x < 0)).map((p) => p.x);
      const lineX = defs.length ? (half > 0 ? Math.max(...defs, b.x) : Math.min(...defs, b.x)) : half * 20;
      mv(o, Math.max(-HALF_W, Math.min(HALF_W, half > 0 ? Math.max(0, lineX) : Math.min(0, lineX))), o.z, 7);
      if (o.flag) o.flag.position.y = this.phase === 'var' || (this.flagUp && this.flagUp > this.t) ? 2.05 : 1.15;
    }
  }

  updateTouchline(dt, idle = false) {
    const b = this.sim.ball;
    for (const m of this.benchModels) m.update(dt, { speed: 0, t: this.t + m.seed, seated: true, look: b });
    for (const c of [this.coach, this.oppCoach]) {
      if (!c) continue;
      // המאמן הולך קצת באזור הטכני עם הכדור, מצביע וצועק כשמתקרבים לשער
      const tx = Math.max(c.baseX - 2.5, Math.min(c.baseX + 2.5, c.baseX + b.x * 0.06));
      const dx = tx - c.group.position.x;
      const sp = Math.min(1.4, Math.abs(dx) * 1.5);
      c.group.position.x += Math.sign(dx) * sp * dt;
      c.group.rotation.y = Math.atan2(b.x - c.group.position.x, b.z - c.group.position.z);
      if (!idle && !c.emote && Math.random() < dt * 0.25) { c._e = Math.random() < 0.5 ? 'point' : 'shout'; c._eu = this.t + 1.4; }
      if (c._eu && this.t > c._eu) c._e = null;
      const ext = c.emote;
      c.emote = ext || c._e || 'arms-behind';
      c.update(dt, { speed: sp > 0.2 ? sp : 0, t: this.t, look: b });
      c.emote = ext;
    }
  }

  // ---------------- טקס פתיחה ----------------
  setupCeremony() {
    const sim = this.sim;
    const tl = anthemTimeline();
    this.cer = { stage: 'walk', anthemStart: 6.5, anthemDur: tl.duration, lines: tl.lines, lineIdx: -1, from: [], to: [] };
    const homeLeft = this.fixture.home;
    sim.players.forEach((p, i) => {
      const order = p.isGK ? 0 : p.slot + (p.slot === 0 ? 0 : 0);
      const leftTeam = (p.team === 0) === homeLeft;
      const k = p.isGK ? 0 : order;
      const x = leftTeam ? -1.6 - (10 - Math.min(10, k)) * 1.18 : 1.6 + (10 - Math.min(10, k)) * 1.18;
      this.cer.to[i] = { x, z: 4 };
      this.cer.from[i] = { x: (leftTeam ? -0.75 : 0.75) + (Math.random() - 0.5) * 0.2, z: 14 + (10 - k) * 1.25, delay: (10 - k) * 0.18 };
    });
    const ov = document.createElement('div');
    ov.className = 'ceremony';
    const homeC = this.fixture.home ? this.myClub : this.opp, awayC = this.fixture.home ? this.opp : this.myClub;
    const coachH = homeC === this.myClub && this.career.mode === 'manager' && !this.career.quick ? this.career.name : homeC.coach;
    const coachA = awayC === this.myClub && this.career.mode === 'manager' && !this.career.quick ? this.career.name : awayC.coach;
    ov.innerHTML = `<div class="cer-top"><span class="cer-chip">טקס פתיחה</span><b>${escapeHtml(homeC.name)}</b> <span class="muted">נגד</span> <b>${escapeHtml(awayC.name)}</b></div>
      <div class="cer-info">🏟️ ${escapeHtml(this.venue.stadium || '')}${this.venue.capacity ? ` • <bdi class="num">${Number(this.venue.capacity).toLocaleString('he-IL')}</bdi> מקומות` : ''}<br>👔 ${escapeHtml(coachH || '')} <span class="muted">מול</span> ${escapeHtml(coachA || '')}</div>
      <div class="cer-lyric" id="cer-lyric" aria-live="polite"></div>
      <button class="btn btn-ghost btn-sm cer-skip" id="cer-skip">דלג לפתיחה ⏭</button>`;
    this.el.slot.appendChild(ov);
    this.cerEl = ov;
    ov.querySelector('#cer-skip').addEventListener('click', () => this.endCeremony());
    crowdLevel(0.35);
  }

  updateCeremony(dt) {
    const c = this.cer;
    const T = this.phaseT;
    const n = this.models.length;
    for (let i = 0; i < n; i++) {
      const m = this.models[i];
      const f = c.from[i], to = c.to[i];
      if (c.stage === 'shake' || c.stage === 'toss') { this.placeCeremonyPlayer(i, m, to, T, dt); continue; }
      const k = Math.max(0, Math.min(1, (T - f.delay) / 5.2));
      const e = k * k * (3 - 2 * k);
      const x = f.x + (to.x - f.x) * e, z = f.z + (to.z - f.z) * e;
      const moving = k > 0 && k < 1;
      const head = moving ? Math.atan2(to.x - f.x, to.z - f.z) : 0;
      m.group.position.set(x, 0, z);
      const cur = m.group.rotation.y;
      let dh = head - cur; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      m.group.rotation.y = cur + dh * Math.min(1, dt * 6);
      const sp = moving ? (Math.hypot(to.x - f.x, to.z - f.z) / 5.2) * 1.5 * Math.sin(Math.PI * k) + 0.6 : 0;
      m.emote = c.stage === 'anthem' ? 'anthem' : null;
      m.update(dt, { speed: sp, t: this.t });
      m.setControlled(false);
    }
    this.updateTouchline(dt, true);
    if (c.stage === 'walk') {
      const k = Math.min(1, T / c.anthemStart), e = k * k * (3 - 2 * k);
      this.camera.position.set(-6 + 6 * e, 11 - 6.5 * e, 34 - 18 * e);
      this.camera.lookAt(0, 1.2, 6 - 2 * e);
      if (T >= c.anthemStart) {
        c.stage = 'anthem'; c.t0 = T;
        stopCrowd();
        playAnthem();
        this.comment('קהל קם על רגליו לשירת ההמנון');
      }
    } else if (c.stage === 'anthem') {
      const a = (T - c.t0) / c.anthemDur;
      const x = -15 + 30 * Math.min(1, a);
      this.camera.position.set(x, 1.7, 9.4 - Math.sin(a * Math.PI) * 1.2);
      this.camera.lookAt(x + 1.5, 1.5, 4);
      let idx = -1;
      for (let i = 0; i < c.lines.length; i++) if (T - c.t0 >= c.lines[i].t + 0.25) idx = i;
      if (idx !== c.lineIdx) { c.lineIdx = idx; const el = this.root.querySelector('#cer-lyric'); if (el) { el.textContent = idx >= 0 ? c.lines[idx].text : ''; el.classList.remove('in'); void el.offsetWidth; el.classList.add('in'); } }
      if (a >= 1) { c.stage = 'shake'; c.t0 = T; const el = this.root.querySelector('#cer-lyric'); if (el) el.textContent = ''; this.comment('השחקנים לוחצים ידיים לפני המשחק'); crowdLevel(0.5); startCrowd(); }
    } else if (c.stage === 'shake') {
      const a = Math.min(1, (T - c.t0) / 6);
      this.camera.position.set(8 - 16 * a, 2.6, 11);
      this.camera.lookAt(6 - 12 * a, 1.2, 3.5);
      if (a >= 1) this.startToss();
    } else if (c.stage === 'toss') {
      this.updateToss(dt, T);
    }
  }

  // ---------------- לחיצות ידיים והטלת מטבע ----------------
  placeCeremonyPlayer(i, m, to, T, dt) {
    const c = this.cer;
    let x = to.x, z = to.z, sp = 0, head = 0, emote = null;
    if (c.stage === 'shake') {
      const a = Math.min(1, (T - c.t0) / 6);
      if (to.x > 0) {
        // הקבוצה הימנית עוברת לאורך השורה של הקבוצה השמאלית ולוחצת יד לכל שחקן
        x = to.x - a * 27; z = 2.9; sp = a < 1 ? 1.5 : 0; head = -Math.PI / 2; emote = 'shake';
      } else { head = Math.PI * 0.5; emote = 'shake'; }
    } else {
      const cap = c.captains || [];
      const ci = cap.indexOf(i);
      if (ci >= 0) { x = ci === 0 ? -1.15 : 1.15; z = 0.2; head = ci === 0 ? Math.PI / 2 : -Math.PI / 2; emote = c.coinAt ? null : 'shake'; }
      else if (to.x > 0) { x = to.x - 27; z = 2.9; head = 0; }
    }
    const cur = m.group.rotation.y;
    const px = m.group.position.x, pz = m.group.position.z;
    const nx = px + (x - px) * Math.min(1, dt * 3), nz = pz + (z - pz) * Math.min(1, dt * 3);
    const moving = Math.hypot(x - px, z - pz) > 0.08;
    m.group.position.set(c.stage === 'shake' ? x : nx, 0, c.stage === 'shake' ? z : nz);
    let dh = head - cur; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    m.group.rotation.y = cur + dh * Math.min(1, dt * 6);
    m.emote = emote;
    m.update(dt, { speed: sp || (moving ? 1.2 : 0), t: this.t });
    m.setControlled(false);
  }
  startToss() {
    const c = this.cer, sim = this.sim;
    c.stage = 'toss'; c.tossT = 0;
    const capOf = (team) => { let best = -1, bo = -1; sim.players.forEach((p, i) => { if (p.team === team && !p.isGK && p.data && p.data.ovr > bo) { bo = p.data.ovr; best = i; } }); return best; };
    const homeLeft = this.fixture.home;
    c.captains = homeLeft ? [capOf(0), capOf(1)] : [capOf(1), capOf(0)];
    const O = this.officials;
    if (O && O.ref) { O.ref.x = 0; O.ref.z = -0.9; O.ref.m.group.position.set(0, 0, -0.9); O.ref.m.group.rotation.y = 0; }
    if (!this.coinMesh) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 28), new THREE.MeshStandardMaterial({ color: '#fbbf24', metalness: 0.85, roughness: 0.28 }));
      this.scene.add(coin); this.coinMesh = coin;
    }
    this.coinMesh.visible = true; this.coinMesh.position.set(0, 1.25, -0.5);
    this.comment('השופט מטיל מטבע עם שני הקפטנים');
    const box = document.createElement('div'); box.className = 'toss-card'; this.el.slot.appendChild(box); this.tossEl = box;
    const meName = this.myClub.name;
    const auto = this.two || this.trial;
    if (auto) { c.call = Math.random() < 0.5 ? 'heads' : 'tails'; this.flipCoin(); return; }
    box.innerHTML = `<b>🪙 הטלת מטבע</b><span>הקפטן של ${escapeHtml(meName)} בוחר:</span><div class="row" style="gap:8px;justify-content:center"><button class="btn btn-gold" data-call="heads">👑 עץ</button><button class="btn btn-gold" data-call="tails">⚽ פלי</button></div>`;
    box.querySelectorAll('[data-call]').forEach((b) => (b.onclick = () => { if (c.call) return; c.call = b.dataset.call; sfx('click'); this.flipCoin(); }));
    c.autoCallAt = 7;
  }
  flipCoin() {
    const c = this.cer;
    c.coinAt = c.tossT; c.side = Math.random() < 0.5 ? 'heads' : 'tails';
    if (this.tossEl) this.tossEl.innerHTML = '<b>🪙 המטבע באוויר...</b>';
    sfx('whistle');
  }
  updateToss(dt, T) {
    const c = this.cer;
    c.tossT += dt;
    this.camera.position.set(0.4, 2.1, 4.6);
    this.camera.lookAt(0, 1.1, 0);
    const O = this.officials;
    if (O && O.ref) { O.ref.m.emote = null; O.ref.m.update(dt, { speed: 0, t: this.t }); }
    if (!c.call && c.autoCallAt && c.tossT > c.autoCallAt) { c.call = 'heads'; this.flipCoin(); }
    const coin = this.coinMesh;
    if (c.coinAt != null && coin) {
      const k = Math.min(1, (c.tossT - c.coinAt) / 1.6);
      coin.position.y = 1.25 + Math.sin(k * Math.PI) * 1.6;
      coin.rotation.x = k < 1 ? coin.rotation.x + dt * 22 : (c.side === 'heads' ? 0 : Math.PI);
      if (k >= 1 && !c.result) {
        const meWon = c.call === c.side;
        c.result = true; c.winner = meWon ? 0 : 1;
        const sideHe = c.side === 'heads' ? 'עץ' : 'פלי';
        if (meWon && !this.two && !this.trial) {
          this.tossEl.innerHTML = `<b>יצא ${sideHe}. ${escapeHtml(this.myClub.name)} זכתה בהטלה!</b><span>מי פותח את המשחק?</span><div class="row" style="gap:8px;justify-content:center"><button class="btn btn-primary" data-ko="0">⚽ אנחנו פותחים</button><button class="btn btn-ghost" data-ko="1">הם פותחים, אנחנו במחצית השנייה</button></div>`;
          this.tossEl.querySelectorAll('[data-ko]').forEach((b) => (b.onclick = () => { if (c.kick != null) return; c.kick = +b.dataset.ko; c.endAt = c.tossT + 0.6; sfx('click'); }));
          c.autoKoAt = c.tossT + 7;
        } else {
          const winName = c.winner === 0 ? this.myClub.name : this.oppName;
          c.kick = c.winner === 0 ? 0 : (Math.random() < 0.6 ? 1 : 0);
          this.tossEl.innerHTML = `<b>יצא ${sideHe}. ${escapeHtml(winName)} זכתה בהטלה</b><span>${escapeHtml(c.kick === 0 ? this.myClub.name : this.oppName)} פותחת את המשחק</span>`;
          c.endAt = c.tossT + 2.4;
        }
      }
    }
    if (c.autoKoAt && c.kick == null && c.tossT > c.autoKoAt) { c.kick = 0; c.endAt = c.tossT + 0.3; }
    if (c.endAt && c.tossT > c.endAt) this.endCeremony(c.kick);
  }

  endCeremony(kick = null) {
    if (this.phase !== 'ceremony') return;
    if (kick == null) kick = Math.random() < 0.5 ? 0 : 1;
    this.firstKick = kick;
    this.sim.kickoff(kick);
    if (this.tossEl) { this.tossEl.remove(); this.tossEl = null; }
    if (this.coinMesh) this.coinMesh.visible = false;
    if (kick === 1) setTimeout(() => !this.ended && this.flash(`🪙 ${this.oppName} פותחת את המשחק`), 400);
    stopAnthem();
    startCrowd();
    sfx('roar');
    // מוזיקה אנרגטית בשקט מתחת למשחק
    startMenuMusic(0.6);
    if (this.cerEl) { this.cerEl.remove(); this.cerEl = null; }
    this.cerLeave = this.models.map((m) => ({ x: m.group.position.x, z: m.group.position.z }));
    this.phase = 'intro'; this.phaseT = 0;
    this.comment(line('intro'), true);
    if (!this.drill && BALLS[this.ballKind]) setTimeout(() => !this.ended && this.flash(`⚽ משחקים היום עם ${BALLS[this.ballKind].name}`), 1200);
  }

  resize() {
    const w = this.root.clientWidth || window.innerWidth, h = this.root.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = w / h < 1;
    this.camera.fov = this.portrait ? 58 : w / h < 1.5 ? 36 : 30;
    if (this.mobile) this.camera.setViewOffset(w, h, 0, Math.round(h * (this.portrait ? 0.14 : 0.1)), w, h);
    else if (this.camera.clearViewOffset) this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    this.syncRotateHint();
  }
  // בטלפון לאורך: הצעה לסובב לרוחב, כי רואים יותר מהמגרש. אפשר לסגור ולהמשיך לאורך
  syncRotateHint() {
    if (!this.root) return;
    let dismissed = false; try { dismissed = localStorage.getItem('nitai_rotate_ok') === '1'; } catch (e) { /* ignore */ }
    const want = this.mobile && this.portrait && !dismissed && !this.rotateClosed && !this.ended;
    if (want && !this.rotateEl) {
      const d = document.createElement('div');
      d.className = 'rotate-hint';
      d.innerHTML = '<div class="rh-ico">📱↻</div><b>סובבו את הטלפון לרוחב</b><span>ככה רואים יותר מהמגרש והכפתורים לא מסתירים את המשחק</span><div class="row" style="gap:8px;justify-content:center"><button class="btn btn-ghost btn-sm" data-rh="ok">להמשיך לאורך</button><button class="btn btn-ghost btn-sm" data-rh="never">לא להציג שוב</button></div>';
      d.querySelector('[data-rh=ok]').onclick = () => { this.rotateClosed = true; this.syncRotateHint(); };
      d.querySelector('[data-rh=never]').onclick = () => { try { localStorage.setItem('nitai_rotate_ok', '1'); } catch (e) { /* ignore */ } this.syncRotateHint(); };
      this.root.appendChild(d); this.rotateEl = d;
    } else if (!want && this.rotateEl) { this.rotateEl.remove(); this.rotateEl = null; }
  }

  // ---------------- קלט ----------------
  bindInput() {
    // מקשים לפי המיקום הפיזי במקלדת, כך שזה עובד גם כשהמקלדת בעברית
    const ACT = { KeyJ: 'kick', KeyK: 'pass', KeyI: 'through', KeyL: 'height', KeyF: 'height', KeyE: 'height', KeyU: 'finesse', Space: 'skill', KeyQ: 'switch', Tab: 'switch' };
    const codeOf = (e) => {
      if (e.code) return e.code;
      const k = e.key || '';
      if (k === ' ') return 'Space';
      if (k === 'Shift') return 'ShiftLeft';
      if (/^[a-z]$/i.test(k)) return 'Key' + k.toUpperCase();
      if (/^[0-9]$/.test(k)) return 'Digit' + k;
      return k;
    };
    const kd = (e) => {
      if (this.destroyed) return;
      const tag = e.target && e.target.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const c = codeOf(e);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab', 'F1'].includes(c)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(c);
      if (this.phase === 'ceremony' && (c === 'Escape' || c === 'Space' || c === 'Enter')) { this.endCeremony(); return; }
      if (c === 'KeyH' || (c === 'Slash' && !this.two) || c === 'F1') { this.toggleKeyHelp(); return; }
      if (c === 'Escape' || c === 'KeyP') { if (this.keyHelpEl) { this.toggleKeyHelp(); return; } if (this.phase === 'replay') this.skipReplay(); else this.togglePause(); return; }
      if (this.phase === 'replay') { this.skipReplay(); return; }
      if (this.phase === 'halftime' && this.statsEl && !this.breakHold && (c === 'Space' || c === 'Enter')) { this.breakGo = true; return; }
      if (this.celebWindow && /^Digit[1-9]$/.test(c) && +c.slice(5) <= this.celebs.length) { this.chooseCeleb(+c.slice(5) - 1); return; }
      if (c === 'KeyV') { this.cycleCamera(); return; }
      if (c === 'KeyT' && this.career.mode === 'manager') { this.openTactics(); return; }
      if (c === 'KeyN' && this.career.mode === 'manager') { this.cycleMental(); return; }
      if (c === 'KeyB' && this.career.mode === 'manager') { this.cycleFormation(); return; }
      if (c === 'KeyM') { this.commentaryOn = !this.commentaryOn; if (!this.commentaryOn) { try { speechSynthesis.cancel(); } catch (er) { /* ignore */ } } this.flash(this.commentaryOn ? '🎙️ השדרן חזר' : '🔇 השדרן הושתק'); return; }
      if (this.two) {
        const a2 = { Slash: 'kick', Period: 'pass', Semicolon: 'through', Quote: 'height', Comma: 'finesse', BracketLeft: 'skill', BracketRight: 'switch', Enter: 'switch' }[c];
        if (a2) {
          const i2 = this.input2;
          if (a2 === 'kick') { if (!i2.kickHeld) { i2.kickHeld = true; i2.kickPressed = true; this.kickStart2 = this.t; } }
          else i2[a2 + 'Pressed'] = true;
          return;
        }
      }
      const a = ACT[c];
      if (a === 'kick') this.kickDown();
      else if (a === 'pass') this.input.passPressed = true;
      else if (a === 'through') this.input.throughPressed = true;
      else if (a === 'height') this.input.heightPressed = true;
      else if (a === 'finesse') this.input.finessePressed = true;
      else if (a === 'skill') this.input.skillPressed = true;
      else if (a === 'switch') this.input.switchPressed = true;
    };
    const ku = (e) => {
      const c = codeOf(e);
      this.keys.delete(c);
      if (c === 'KeyJ') this.kickUp();
      if (this.two && c === 'Slash' && this.input2.kickHeld) { const i2 = this.input2; i2.kickHeld = false; i2.kickCharge = Math.min(1, (this.t - this.kickStart2) / 1.0); i2.kickReleased = true; }
    };
    const md = (e) => {
      if (e.target !== this.canvas) return;
      unlock();
      if (this.phase === 'replay') { this.skipReplay(); return; }
      if (e.button === 0) this.kickDown();
      if (e.button === 2) this.input.passPressed = true;
      if (e.button === 1) { e.preventDefault(); this.input.throughPressed = true; }
    };
    const mu = (e) => { if (e.button === 0) this.kickUp(); };
    const mm = (e) => {
      if (this.mobile) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouse = { x: ((e.clientX - rect.left) / rect.width) * 2 - 1, y: -((e.clientY - rect.top) / rect.height) * 2 + 1 };
    };
    const cm = (e) => { if (e.target === this.canvas) e.preventDefault(); };
    const blur = () => { this.keys.clear(); if (this.input.kickHeld) this.kickUp(); };
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    window.addEventListener('mousedown', md); window.addEventListener('mouseup', mu); window.addEventListener('mousemove', mm);
    window.addEventListener('contextmenu', cm); window.addEventListener('blur', blur);
    this.unbind = () => {
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      window.removeEventListener('mousedown', md); window.removeEventListener('mouseup', mu); window.removeEventListener('mousemove', mm);
      window.removeEventListener('contextmenu', cm); window.removeEventListener('blur', blur);
      window.removeEventListener('resize', this.onResize);
    };
    if (this.mobile) this.bindTouch();
  }

  bindTouch() {
    const zone = this.root.querySelector('#joyzone'), joy = this.root.querySelector('#joy'), knob = this.root.querySelector('#knob');
    let id = null, cx = 0, cy = 0;
    const R = this.settings.touchSize === 'large' ? 66 : 58;
    const move = (x, y) => {
      let dx = x - cx, dy = y - cy; const l = Math.hypot(dx, dy);
      if (l > R) { dx *= R / l; dy *= R / l; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.joy = { x: dx / R, y: dy / R, active: true };
    };
    // ג׳ויסטיק צף: נוגעים בכל מקום בצד, והג׳ויסטיק מופיע מתחת לאצבע
    zone.addEventListener('pointerdown', (e) => {
      e.preventDefault(); unlock();
      if (this.phase === 'replay') { this.skipReplay(); return; }
      id = e.pointerId; zone.setPointerCapture(id);
      const zr = zone.getBoundingClientRect();
      joy.style.left = `${e.clientX - zr.left - joy.offsetWidth / 2}px`; joy.style.top = `${e.clientY - zr.top - joy.offsetHeight / 2}px`; joy.style.bottom = 'auto'; joy.style.right = 'auto';
      joy.classList.add('live');
      cx = e.clientX; cy = e.clientY; move(cx, cy);
    });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX, e.clientY); });
    const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; joy.classList.remove('live'); joy.style.left = joy.style.top = joy.style.bottom = joy.style.right = ''; this.joy = { x: 0, y: 0, active: false }; };
    zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
    zone.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    const buzz = () => { try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* ignore */ } };
    // גלגל פעולות: לוחצים על ✦, מחליקים לפעולה ומשחררים. נגיעה קצרה משאירה את הגלגל פתוח
    const wbtn = this.root.querySelector('#twheel-btn'), wheel = this.root.querySelector('#twheel');
    if (wbtn && wheel) {
      const opts = [...wheel.querySelectorAll('.wopt')];
      let wid = null, t0 = 0, sx = 0, sy = 0, hot = null, sticky = 0;
      const fire = (kind) => {
        const att = this.attacking;
        buzz();
        if (kind === 'through') { if (att) this.input.throughPressed = true; else { this.touchPress = true; setTimeout(() => { this.touchPress = false; }, 1600); } }
        else if (kind === 'height') this.input.heightPressed = true;
        else if (kind === 'finesse') { if (att) this.input.finessePressed = true; else { this.touchSprint = true; setTimeout(() => { this.touchSprint = false; }, 1400); } }
        else if (kind === 'skill') { if (att) this.input.skillPressed = true; else this.input.switchPressed = true; }
      };
      const close = () => { wheel.classList.remove('open'); wbtn.classList.remove('down'); opts.forEach((o) => o.classList.remove('hot')); hot = null; sticky = 0; };
      const pickAt = (x, y) => {
        const dx = x - sx, dy = y - sy;
        if (Math.hypot(dx, dy) < 26) { hot = null; opts.forEach((o) => o.classList.remove('hot')); return; }
        let best = null, bd = 9;
        for (const o of opts) {
          const r = o.getBoundingClientRect();
          const ox = r.left + r.width / 2 - sx, oy = r.top + r.height / 2 - sy;
          const d = Math.abs(Math.atan2(dy, dx) - Math.atan2(oy, ox));
          const dd = Math.min(d, Math.PI * 2 - d);
          if (dd < bd) { bd = dd; best = o; }
        }
        hot = best; opts.forEach((o) => o.classList.toggle('hot', o === best));
      };
      wbtn.addEventListener('pointerdown', (e) => {
        e.preventDefault(); unlock();
        if (this.phase === 'replay') { this.skipReplay(); return; }
        if (wheel.classList.contains('open') && sticky) { close(); return; }
        wid = e.pointerId; wbtn.setPointerCapture(wid);
        const r = wbtn.getBoundingClientRect(); sx = r.left + r.width / 2; sy = r.top + r.height / 2; t0 = performance.now();
        wheel.classList.add('open'); wbtn.classList.add('down'); buzz();
      });
      wbtn.addEventListener('pointermove', (e) => { if (e.pointerId === wid) pickAt(e.clientX, e.clientY); });
      const wup = (e) => {
        if (e.pointerId !== wid) return; wid = null;
        if (hot) { fire(hot.dataset.w); close(); return; }
        if (performance.now() - t0 < 320) { sticky = 1; wbtn.classList.remove('down'); clearTimeout(this.wheelT); this.wheelT = setTimeout(close, 2600); return; }
        close();
      };
      wbtn.addEventListener('pointerup', wup); wbtn.addEventListener('pointercancel', wup);
      opts.forEach((o) => o.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fire(o.dataset.w); close(); }));
      wbtn.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    }
    this.root.querySelectorAll('.tbtn[data-b]').forEach((b) => {
      const kind = b.dataset.b;
      const down = (e) => {
        e.preventDefault(); unlock(); buzz();
        if (this.phase === 'replay') { this.skipReplay(); return; }
        if (this.phase === 'ceremony') { this.endCeremony(); return; }
        b.classList.add('down');
        const att = this.attacking;
        if (kind === 'kick') this.kickDown();
        else if (kind === 'pass') this.input.passPressed = true;
        else if (kind === 'through') { if (att) this.input.throughPressed = true; else this.touchPress = true; }
        else if (kind === 'height') this.input.heightPressed = true;
        else if (kind === 'finesse') { if (att) this.input.finessePressed = true; else this.touchSprint = true; }
        else if (kind === 'skill') { if (att) this.input.skillPressed = true; else this.input.switchPressed = true; }
        else if (kind === 'sprint') this.touchSprint = true;
      };
      const up = (e) => {
        e.preventDefault(); b.classList.remove('down');
        if (kind === 'kick') this.kickUp();
        if (kind === 'sprint' || kind === 'finesse') this.touchSprint = false;
        if (kind === 'through') this.touchPress = false;
      };
      b.addEventListener('pointerdown', down);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
      b.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    });
  }

  // תוויות הכפתורים מתחלפות בין התקפה להגנה
  updateTouchLabels() {
    const b = this.sim.ball;
    const att = !!(b.owner && b.owner.team === 0);
    if (att === this.attacking) return;
    this.attacking = att;
    const t = this.root.querySelector('#touch');
    if (!t) return;
    t.classList.toggle('def', !att);
    t.querySelectorAll('.tbtn[data-att], .wopt[data-att]').forEach((x) => { const sp = x.querySelector('span'); if (sp) sp.textContent = att ? x.dataset.att : x.dataset.def; });
  }

  cycleCamera() {
    const order = ['broadcast', 'close', 'far'];
    const i = order.indexOf(this.settings.camera || 'broadcast');
    this.settings.camera = order[(i + 1) % order.length];
    this.flash(`🎥 מצלמה: ${{ broadcast: 'שידור', close: 'קרובה', far: 'רחבה' }[this.settings.camera]}`);
  }

  flash(text) {
    let el = this.root.querySelector('.hud-flash');
    if (!el) { el = document.createElement('div'); el.className = 'hud-flash'; this.root.querySelector('.hud').appendChild(el); }
    el.textContent = text; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(this.flashT); this.flashT = setTimeout(() => el.classList.remove('on'), this.mobile ? 1600 : 2200);
  }

  toggleKeyHelp() {
    if (this.keyHelpEl) { this.keyHelpEl.remove(); this.keyHelpEl = null; if (this.helpPaused) { this.helpPaused = false; this.paused = false; this.last = performance.now(); } return; }
    const row = (k, t) => `<div class="kh-row"><span class="kh-k">${k}</span><span>${t}</span></div>`;
    const kb = (s) => s.split(' / ').map((x) => `<kbd>${x}</kbd>`).join(' ');
    const d = document.createElement('div');
    d.className = 'key-help';
    d.innerHTML = `<div class="modal"><div class="row"><h2 style="margin:0">⌨️ המקשים</h2><span class="sp"></span><button class="hud-btn" data-x aria-label="סגירה">✕</button></div>
      <div class="kh-grid">
        <div><h4>תנועה</h4>${row(kb('W / A / S / D'), 'תנועה (או החצים)')}${row(kb('Shift'), 'ספרינט')}${row(kb('Q / Tab'), 'החלפת שחקן')}${row('🖱️', 'העכבר מכוון בעיטות ומסירות')}</div>
        <div><h4>עם הכדור</h4>${row(kb('J') + ' / קליק', 'בעיטה. מחזיקים לעוצמה')}${row(kb('K') + ' / קליק ימני', 'מסירה')}${row(kb('I') + ' / גלגלת', 'כדור עומק')}${row(kb('L / F / E'), 'הגבהה, הרמה ונגיחה')}${row(kb('U'), 'בעיטה מסובבת לפינה')}${row(kb('רווח'), 'סקיל והטעיה')}</div>
        <div><h4>בלי הכדור</h4>${row(kb('C'), 'לחץ: מחזיקים והשחקן רץ אל הכדור')}${row(kb('J'), 'תיקול גלישה')}${row(kb('K'), 'החלפה לשחקן הקרוב')}${row(kb('L'), 'נגיחה בכדור גבוה')}</div>
        <div><h4>כדור באוויר</h4>${row(kb('J'), 'וולה, נגיחה או מספרת לפי הגובה')}${row(kb('רווח'), 'מספרת')}${row(kb('K'), 'מסירה בנגיחה או בוולה')}</div>
        <div><h4>משחק</h4>${row(kb('Esc / P'), 'השהיה')}${row(kb('T'), 'חילופים וטקטיקה')}${row(kb('V'), 'החלפת מצלמה')}${row(kb('M'), 'השתקת השדרן')}${row(kb('1-5'), 'בחירת חגיגה אחרי שער')}${row(kb('H'), 'המסך הזה')}</div>
      </div>
      <p class="muted" style="font-size:12.5px;margin:8px 0 0">המקשים עובדים גם כשהמקלדת על עברית. שלט Xbox או PlayStation עובד גם הוא.</p></div>`;
    d.querySelector('[data-x]').onclick = () => this.toggleKeyHelp();
    this.el.slot.appendChild(d);
    this.keyHelpEl = d;
    if (!this.paused && this.phase === 'live') { this.paused = true; this.helpPaused = true; }
  }

  kickDown() {
    if (this.input.kickHeld) return;
    this.input.kickHeld = true; this.input.kickPressed = true; this.kickStart = this.t;
  }
  kickUp() {
    if (!this.input.kickHeld) return;
    this.input.kickHeld = false;
    this.input.kickCharge = Math.min(1, (this.t - this.kickStart) / 1.0);
    this.input.kickReleased = true;
  }

  readInput() {
    const k = this.keys, inp = this.input;
    let mx = 0, mz = 0;
    const arrows = !this.two;
    if (k.has('KeyW') || (arrows && k.has('ArrowUp'))) mz -= 1;
    if (k.has('KeyS') || (arrows && k.has('ArrowDown'))) mz += 1;
    if (k.has('KeyA') || (arrows && k.has('ArrowLeft'))) mx -= 1;
    if (k.has('KeyD') || (arrows && k.has('ArrowRight'))) mx += 1;
    if (this.two) this.readInput2();
    if (this.joy.active) { mx = this.joy.x; mz = this.joy.y; }
    const pad = this.readPad();
    if (pad && Math.hypot(pad.x, pad.y) > 0.18) { mx = pad.x; mz = pad.y; }
    const l = Math.hypot(mx, mz);
    if (l > 1) { mx /= l; mz /= l; }
    inp.mx = mx; inp.mz = mz;
    inp.sprint = k.has('ShiftLeft') || (!this.two && (k.has('ShiftRight') || k.has('Shift'))) || !!this.touchSprint || !!(pad && pad.sprint);
    inp.pressHeld = k.has('KeyC') || !!this.touchPress || !!(pad && pad.press);
    // כיוון: עכבר במחשב, ג׳ויסטיק בטלפון
    const c = this.sim.controlled;
    if (!this.mobile && this.mouse && !this.two) {
      this.raycaster.setFromCamera(this.mouse, this.camera);
      const hit = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) inp.aim = { x: hit.x, z: hit.z };
    } else if (c) {
      if (Math.hypot(mx, mz) > 0.2) inp.aim = { x: c.x + mx * 25, z: c.z + mz * 25 };
      else inp.aim = null;
    }
    // בבעיטה בטלפון בלי כיוון: לשער
    if (inp.kickReleased && c && !inp.aim) inp.aim = { x: HALF_W, z: (Math.random() - 0.5) * 6 };
    if (inp.kickReleased && this.mobile && c && inp.aim && (inp.aim.x - c.x) < 2) inp.aim = { x: HALF_W, z: inp.aim.z };
  }

  // השחקן השני: חצים לתנועה, Shift ימני לספרינט, או שלט שני
  readInput2() {
    const k = this.keys, i2 = this.input2;
    let mx = 0, mz = 0;
    if (k.has('ArrowUp')) mz -= 1; if (k.has('ArrowDown')) mz += 1; if (k.has('ArrowLeft')) mx -= 1; if (k.has('ArrowRight')) mx += 1;
    let pads = [];
    try { pads = (navigator.getGamepads && navigator.getGamepads()) || []; } catch (e) { pads = []; }
    const gp = Array.from(pads).filter((g) => g && g.connected)[1];
    let padSprint = false;
    if (gp) {
      const btn = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
      const prev = this.pad2Prev || [];
      const now = gp.buttons.map((b, i) => btn(i));
      const down = (i) => now[i] && !prev[i], up = (i) => !now[i] && prev[i];
      this.pad2Prev = now;
      if (down(1) && !i2.kickHeld) { i2.kickHeld = true; i2.kickPressed = true; this.kickStart2 = this.t; }
      if (up(1) && i2.kickHeld) { i2.kickHeld = false; i2.kickCharge = Math.min(1, (this.t - this.kickStart2) / 1.0); i2.kickReleased = true; }
      if (down(0)) i2.passPressed = true; if (down(3)) i2.throughPressed = true; if (down(2)) i2.heightPressed = true;
      if (down(5)) i2.finessePressed = true; if (down(10) || down(11)) i2.skillPressed = true; if (down(4)) i2.switchPressed = true;
      const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
      if (Math.hypot(ax, ay) > 0.18) { mx = ax; mz = ay; }
      padSprint = btn(7);
    }
    const l = Math.hypot(mx, mz); if (l > 1) { mx /= l; mz /= l; }
    i2.mx = mx; i2.mz = mz;
    i2.sprint = k.has('ShiftRight') || padSprint;
    i2.pressHeld = k.has('ControlRight') || false;
    if (i2.kickHeld) i2.kickCharge = Math.min(1, (this.t - this.kickStart2) / 1.0);
    const c = this.sim.ctrl[1];
    if (c) i2.aim = Math.hypot(mx, mz) > 0.2 ? { x: c.x + mx * 25, z: c.z + mz * 25 } : null;
    if (i2.kickReleased && c && !i2.aim) i2.aim = { x: -HALF_W, z: (Math.random() - 0.5) * 6 };
  }

  // שלט משחק (Xbox / PlayStation): A מסירה, B בעיטה (להחזיק לעוצמה), X סקיל, Y גובה, LB החלפה, RT ספרינט, Start השהה
  readPad() {
    let pads = [];
    try { pads = (navigator.getGamepads && navigator.getGamepads()) || []; } catch (e) { pads = []; }
    const gp = Array.from(pads).find((g) => g && g.connected);
    if (!gp) return null;
    const btn = (i) => !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const prev = this.padPrev || [];
    const now = gp.buttons.map((b, i) => btn(i));
    const down = (i) => now[i] && !prev[i];
    const up = (i) => !now[i] && prev[i];
    this.padPrev = now;
    if (!this.padSeen) { this.padSeen = true; this.flash('🎮 שלט מחובר: A מסירה • B בעיטה • Y עומק • X הגבהה • RB בעיטה מסובבת • LB החלפה • LT לחץ • RT ספרינט • R3 סקיל'); }
    if (this.phase === 'ceremony' && (down(0) || down(9))) { this.endCeremony(); return null; }
    if (this.phase === 'replay' && (down(0) || down(1))) { this.skipReplay(); return null; }
    if (down(9)) { this.togglePause(); return null; }
    if (this.celebWindow) { for (const [i, c] of [[0, 0], [1, 1], [2, 2], [3, 3]]) if (down(i)) { this.chooseCeleb(c); return null; } }
    if (down(1)) this.kickDown();
    if (up(1)) this.kickUp();
    if (down(0)) this.input.passPressed = true;
    if (down(3)) this.input.throughPressed = true;
    if (down(2)) this.input.heightPressed = true;
    if (down(5)) this.input.finessePressed = true;
    if (down(10) || down(11)) this.input.skillPressed = true;
    if (down(4)) this.input.switchPressed = true;
    if (down(8)) this.cycleCamera();
    let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
    if (btn(14)) x = -1; if (btn(15)) x = 1; if (btn(12)) y = -1; if (btn(13)) y = 1;
    return { x, y, sprint: btn(7), press: btn(6) };
  }

  clearEdges() {
    const i = this.input;
    i.kickPressed = i.kickReleased = i.passPressed = i.skillPressed = i.heightPressed = i.switchPressed = i.throughPressed = i.finessePressed = false;
    const j = this.input2;
    if (j) j.kickPressed = j.kickReleased = j.passPressed = j.skillPressed = j.heightPressed = j.switchPressed = j.throughPressed = j.finessePressed = false;
  }

  // ---------------- לולאה ----------------
  loop(now) {
    if (this.destroyed) return;
    requestAnimationFrame(this.loop);
    let dt = (now - this.last) / 1000; this.last = now;
    if (dt > 0.05) dt = 0.05; else if (!(dt >= 0)) dt = 0;
    if (this.paused) { this.render(0); return; }
    this.t += dt; this.phaseT += dt;
    this.readInput();
    switch (this.phase) {
      case 'ceremony': this.updateCeremony(dt); break;
      case 'intro': this.updateIntro(dt); break;
      case 'live': this.updateLive(dt); break;
      case 'goal': this.updateGoal(dt); break;
      case 'replay': this.updateReplay(dt); break;
      case 'shootout': this.updateShootout(dt); break;
      case 'halftime': this.updateBreak(dt); break;
      case 'var': this.updateVar(dt); break;
      case 'end': this.updateEnd(dt); break;
    }
    this.clearEdges();
    this.render(dt);
  }

  updateIntro(dt) {
    const k = Math.min(1, this.phaseT / 3.2);
    const e = k * k * (3 - 2 * k);
    const ang = -0.9 + e * 2.4;
    const rad = 100 - e * 50, hgt = 66 - e * 30;
    this.camera.position.set(Math.sin(ang) * rad, hgt, Math.cos(ang) * rad);
    this.camera.lookAt(0, 0, 0);
    this.syncModels(dt, true);
    if (this.cerLeave) {
      const kk = Math.min(1, this.phaseT / 2.8), ee = kk * kk * (3 - 2 * kk);
      this.sim.players.forEach((p, i) => {
        const m = this.models[i], f = this.cerLeave[i];
        m.group.position.set(f.x + (p.x - f.x) * ee, 0, f.z + (p.z - f.z) * ee);
        if (kk < 1) { m.group.rotation.y = Math.atan2(p.x - f.x, p.z - f.z); m.update(0, { speed: 5.5 * Math.sin(Math.PI * kk) + 0.3, t: this.t }); }
      });
      if (kk >= 1) this.cerLeave = null;
    }
    if (this.phaseT > 3.2) {
      this.phase = 'live'; this.phaseT = 0; sfx('whistle'); this.comment(line('kickoff'));
      if (this.bigMatch && this.fanfx && !this.kickFx) { this.kickFx = true; this.fanfx.celebrate(2); this.comment('היציעים בוערים! אבוקות וזיקוקים לכבוד המשחק הגדול'); }
      if (this.sim.pitch) this.flash(`${WEATHER_ICONS[this.cond.weather] || '🌧️'} ${this.sim.pitch.label}`);
      const pro = this.career.mode === 'player' && this.career.pro;
      if (pro && pro.match && pro.match.length && !this.trial) setTimeout(() => { if (!this.destroyed) this.notify('pen', 'המשימות שלך במשחק', pro.match.map((m) => m.label).join(' • ')); }, this.sim.pitch ? 2400 : 300);
    }
  }

  // לוח חילופים: המשחק נעצר לרגע, ורואים איזה מספר יוצא ואיזה נכנס
  showSubBoard(s) {
    const el = document.createElement('div');
    el.className = 'sub-board';
    const club = s.team === 0 ? this.myClub.name : this.oppName;
    el.innerHTML = `<div class="sb-club">🔄 חילוף • ${escapeHtml(club)}</div><div class="sb-led"><div class="sb-out"><span>יוצא</span><b class="num">${escapeHtml(String(s.outNum ?? ''))}</b><em>${escapeHtml(s.outName || '')}</em></div><div class="sb-in"><span>נכנס</span><b class="num">${escapeHtml(String(s.inNum ?? ''))}</b><em>${escapeHtml(s.inName || '')}</em></div></div>`;
    this.el.slot.appendChild(el);
    this.subBoardEl = el;
    this.subFreeze = 3.2;
    sfx('whistle');
    this.comment(`חילוף ב${club}: ${s.inName || ''} נכנס במקום ${s.outName || ''}`);
  }
  updateLive(dt) {
    const sim = this.sim;
    if (this.subFreeze > 0) {
      this.subFreeze -= dt;
      this.syncModels(dt);
      this.broadcastCam(dt);
      if (this.subFreeze <= 0 && this.subBoardEl) { this.subBoardEl.remove(); this.subBoardEl = null; }
      return;
    }
    if (this.subQueue && this.subQueue.length && !this.paused && !this.tacticsEl && sim.state !== 'goal') { this.showSubBoard(this.subQueue.shift()); return; }
    if (this.input.kickHeld) this.input.kickCharge = Math.min(1, (this.t - this.kickStart) / 1.0);
    sim.step(dt, this.input, this.two ? this.input2 : null);
    this.updateAimLine();
    if (this.drill && !this.drillDone) {
      if (sim.state === 'kickdone' && sim.kickMode && !sim.kickMode.counted) { sim.kickMode.counted = true; this.onDrillKick(sim.kickMode.result); }
      if (sim.state === 'kickdone' && sim.stateT > 1.4) this.nextDrill();
    }
    this.recordReplay();
    this.syncModels(dt);
    this.broadcastCam(dt);
    this.updateHud();
    const b = sim.ball;
    const nearGoal = Math.max(0, (Math.abs(b.x) - 30) / 34);
    this.excite += ((0.25 + nearGoal * 0.7) - this.excite) * Math.min(1, dt * 1.5);
    crowdLevel(this.excite);
    this.updateParallel();
    // שירה ומחיאות כפיים של הקהל מדי פעם
    this.chantT = (this.chantT ?? 6) - dt;
    if (this.chantT <= 0) { const hc = this.fixture.home ? this.myClub : this.opp; const pref = hc && hc.chant; const k = pref && Math.random() < 0.6 ? pref : Math.random() < 0.6 ? 'clap' : 'song'; chant(k); if (k === 'song' && this.stadium.raiseScarves) this.stadium.raiseScarves(5); this.chantT = 13 + Math.random() * 10; }
    if (sim.state === 'end' && this.phase === 'live') this.startEnd();
  }

  // ---------------- אירועים ----------------
  // הודעות קטנות בצד המסך: שער, חילוף, כרטיס, פציעה, פנדל
  onInjury(d) {
    const sim = this.sim;
    const nm = d.p.data ? d.p.data.name : '';
    sfx('whistle');
    this.comment(d.cause === 'fatigue' ? `${nm} מחזיק את השריר. העייפות עשתה את שלה` : `${nm} נשאר על הדשא אחרי העבירה. נראה כמו פציעה`, false, 'calm');
    const mineManaged = d.p.team === 0 && this.career.mode === 'manager';
    this.notify('injury', `${nm} נפצע`, mineManaged ? (sim.subsUsed < 5 ? (this.mobile ? 'פתחו את התפריט וחליפו אותו' : 'לחצו Esc כדי להחליף אותו') : 'נגמרו החילופים, הוא ימשיך לאט') : `צפוי להיעדר ${d.games} משחקים`);
    if (mineManaged) return;
    // היריבה, או המאמן שלך בקריירת שחקן, מחליפים אוטומטית
    setTimeout(() => {
      if (this.destroyed || !d.p.hurt || d.p.off) return;
      const team = d.p.team;
      const pool = team === 0 ? this.bench : (this.oppBenchCopy || (this.oppBenchCopy = this.oppBench.map((p) => ({ ...p, stats: p.stats.slice(), styles: (p.styles || []).slice() }))));
      const used = team === 0 ? sim.subsUsed : sim.aiSubs;
      if (used >= 5) return;
      const pos = d.p.data.pos;
      const cand = pool.filter((b) => !b._subbedOff && !b._used && !b.injured && !b.suspended).sort((a, b) => (b.pos === pos) - (a.pos === pos) || (a.pos === 'GK') - (b.pos === 'GK') || b.ovr - a.ovr)[0];
      if (!cand) return;
      const old = sim.aiSubstitute(team, d.p.slot, cand);
      if (!old) return;
      cand._used = true; old._subbedOff = true;
      if (team === 0) { const i = this.bench.indexOf(cand); if (i >= 0) this.bench.splice(i, 1, old); }
      this.scene.remove(this.models[d.p.id].group);
      this.models[d.p.id] = this.makeModel(d.p);
      sim.addStoppage(0.3);
      this.notify('sub', `נכנס: ${cand.name}`, `יוצא: ${old.name}`);
      this.comment(`חילוף מאולץ: ${cand.name} נכנס במקום ${old.name}`);
    }, 2200);
  }

  notify(kind, title, sub = '') {
    if (!this.root) return;
    let box = this.root.querySelector('#notify');
    if (!box) { box = document.createElement('div'); box.id = 'notify'; box.className = 'notify'; this.root.appendChild(box); }
    const icon = { goal: '⚽', sub: '🔁', yellow: '', red: '', injury: '🩹', pen: '🎯', var: '📺' }[kind] || '•';
    const el = document.createElement('div');
    el.className = `nt nt-${kind}`;
    el.innerHTML = `<i>${icon}</i><span><b>${escapeHtml(title)}</b>${sub ? `<em>${escapeHtml(sub)}</em>` : ''}</span><small>${escapeHtml(clockLabel(this.sim))}</small>`;
    box.appendChild(el);
    while (box.children.length > (this.mobile ? 2 : 3)) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, this.mobile ? 2800 : 3800);
  }

  // השופט מוציא כרטיס: כרטיס גדול באמצע ושורת הודעה
  showCard(d) {
    const nm = d.p.data ? d.p.data.name : '';
    const team = d.p.team === 0 ? this.myClub.name : this.opp.name;
    const red = d.color === 'red';
    if (this.root) {
      const el = document.createElement('div');
      el.className = `ref-card ${red ? 'red' : 'yellow'}`;
      el.innerHTML = `<div class="rc"></div><b>${escapeHtml(nm)}</b><span>${red ? (d.second ? 'צהוב שני: אדום' : 'כרטיס אדום') : 'כרטיס צהוב'}</span>`;
      this.root.appendChild(el);
      setTimeout(() => el.remove(), 2600);
    }
    this.notify(red ? 'red' : 'yellow', `${red ? 'אדום' : 'צהוב'} ל${nm.split(' ').slice(-1)[0]}`, red ? `${team} ממשיכה ב-10` : team);
    this.comment(red ? `כרטיס אדום! ${nm} מורחק מהמגרש` : `כרטיס צהוב ל${nm}`, true, 'excited');
    if (red) { sfx('groan'); const m = this.models[d.p.id]; if (m) m.group.visible = false; }
  }

  // הלוח של השופט הרביעי עם דקות תוספת הזמן
  showAdded(mins) {
    if (!this.root) return;
    const el = document.createElement('div');
    el.className = 'added-board';
    el.innerHTML = `<span>תוספת זמן</span><b>+${mins}</b>`;
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 3800);
    this.comment(`השופט הרביעי מרים את הלוח: ${mins} דקות תוספת`, false, 'calm');
  }

  onEvent(type, d) {
    const sim = this.sim;
    switch (type) {
      case 'pass': sfx('pass', 0.7); if (d.p.team === 0 && Math.random() < 0.08) this.comment(line('pass')); break;
      case 'shot': { sfx('kick', 1); const nm = d.p && d.p.data ? d.p.data.name.split(' ').slice(-1)[0] : ''; this.comment(d.finesse ? line('finesse') : Math.random() < 0.5 && nm ? `${nm} ${['בועט!', 'מנסה את מזלו!', 'הולך על השער!'][Math.floor(Math.random() * 3)]}` : line('shot'), false, 'excited'); this.excite = 1; break; }
      case 'through': if (d.p.team === 0 && Math.random() < 0.6) this.comment(line('through'), false, 'excited'); break;
      case 'save': { sfx('kick', 0.6); const gk = d.p && d.p.data ? d.p.data.name.split(' ').slice(-1)[0] : ''; this.comment(gk && Math.random() < 0.5 ? `${line('save')} ${gk}!` : line('save'), false, 'excited'); sfx('roar'); this.clapAfterSave(d.p); break; }
      case 'post': sfx('post'); this.comment(line('post')); sfx('groan'); break;
      case 'tackle': sfx('kick', 0.4); if (d.p.team === 0 && Math.random() < 0.5) this.comment(line('tackle')); break;
      case 'skill': if (d.p && d.p.team === 0 && Math.random() < 0.4) this.comment(line('skill')); break;
      case 'bicycle': { const nm = d.p && d.p.data ? d.p.data.name.split(' ').slice(-1)[0] : ''; this.comment(`מספרת של ${nm}!`, true); crowdCheer(3); if (this.fanfx) this.fanfx.celebrate(1); break; }
      case 'volley': { const nm = d.p && d.p.data ? d.p.data.name.split(' ').slice(-1)[0] : ''; this.comment(`וולה של ${nm}!`); crowdCheer(2); if (this.fanfx && Math.random() < 0.6) this.fanfx.celebrate(1); break; }
      case 'header': if (d.p && d.p.team === 0 && d.p.x > 38 && Math.random() < 0.5) this.comment('נגיחה לשער!'); break;
      case 'goal': sim.addStoppage(0.5); this.onGoal(d); break;
      case 'offside': { sfx('whistle'); this.flagUp = this.t + 2.5; const nm = d.recv && d.recv.data ? d.recv.data.name.split(' ').slice(-1)[0] : ''; this.comment(`נבדל! הדגל מונף${nm ? ` נגד ${nm}` : ''}`, false, 'excited'); this.flash(`🚩 נבדל • ${(d.margin).toFixed(1)} מ' לפני קו ההגנה`); break; }
      case 'var': sim.addStoppage(1); this.startVar(d); break;
      case 'out': if (d.kind === 'corner') this.comment(line('corner')); else if (d.kind === 'throw' && Math.random() < 0.3) this.comment(line('out')); else if (d.kind === 'goalkick') { this.comment(line('gk')); if (sim.ball.shot === null) this.missReaction(); } break;
      case 'added': this.showAdded(d.mins); break;
      case 'foul': { sfx('whistle'); this.flagUp = d.penalty ? this.t + 1.5 : this.flagUp; const nm = d.p.data ? d.p.data.name.split(' ').slice(-1)[0] : ''; if (!d.card) this.comment(d.penalty ? 'השופט מצביע על הנקודה הלבנה!' : `עבירה${nm ? ` של ${nm}` : ''}. בעיטה חופשית`, false, d.penalty ? 'excited' : 'calm'); break; }
      case 'card': this.showCard(d); break;
      case 'restart': if (d.user && d.team === 0 && d.kind === 'freekick' && !this.drill) this.flash(this.mobile ? '🚩 בעיטה חופשית: כפתור בעיטה לשער, או כפתור מסירה למסירה' : '🚩 בעיטה חופשית: J לבעיטה לשער (החזקה לעוצמה), K למסירה'); break;
      case 'penalty': { if (this.phase === 'shootout' || this.drill) { if (d.team === 0) this.flash(this.mobile ? 'כוונו עם הג׳ויסטיק ולחצו בעיטה' : 'כוונו עם החצים ולחצו J'); break; } this.banner('פנדל!', true); sfx('roar'); const tk = d.taker && d.taker.data ? d.taker.data.name : ''; this.notify('pen', 'פנדל', tk ? `${tk} ניגש לנקודה` : ''); if (d.team === 0) this.flash(this.mobile ? 'כוונו עם הג׳ויסטיק ולחצו בעיטה' : 'כוונו עם החצים ולחצו J'); setTimeout(() => { if (!this.destroyed) this.clearBanner(); }, 1600); break; }
      case 'half': sfx('whistle', 2); this.comment(line('half'), true); this.phase = 'halftime'; this.phaseT = 0; this.banner('מחצית', true); this.statsDue = true; break;
      case 'end': break;
      case 'request': this.comment('ביקשת כדור!'); break;
      case 'sub': {
        if (this.drill || !d.p || !d.old) break;
        (this.subQueue = this.subQueue || []).push({ team: d.p.team, outNum: d.old.num, outName: d.old.name, inNum: d.p.data.num, inName: d.p.data.name });
        break;
      }
      case 'kickdone': if (this.phase === 'shootout') { sfx(d.result === 'goal' ? 'net' : 'groan'); this.flash(d.result === 'goal' ? '✅ גול' : d.result === 'saved' ? '🧤 הצלה!' : '❌ החטאה'); } break;
      case 'run': if (d.p && d.p.team === 0 && Math.random() < 0.25) this.comment(`${d.p.data.name.split(' ').slice(-1)[0]} רץ לעומק ומבקש את הכדור`); break;
      case 'injury': this.onInjury(d); break;
      default: break;
    }
  }

  tempEmote(m, type, sec) { if (!m) return; m._tempType = type; m._tempUntil = this.t + sec; }

  missReaction() {
    const k = this.sim.ball.lastKicker;
    if (k && this.models[k.id] && Math.random() < 0.7) { this.tempEmote(this.models[k.id], 'headInHands', 1.6); this.comment(line('miss')); }
  }

  clapAfterSave(gk) {
    if (!gk) return;
    for (const p of this.sim.players) if (p.team === gk.team && !p.isGK && Math.random() < 0.3) this.tempEmote(this.models[p.id], 'clap', 1.3);
  }

  onGoal(gi) {
    if (this.fanfx && !this.drill) {
      const homeScored = (gi.team === 0) === !!this.fixture.home;
      this.fanfx.celebrate(homeScored ? (this.bigMatch ? 3 : 2) : 1, homeScored ? null : (this.fixture.home ? 1 : -1));
    }
    this.phase = 'goal'; this.phaseT = 0;
    this.goalInfo = gi;
    this.shake = 0.45;
    this.excite = 1;
    sfx('net'); sfx('goal'); crowdCheer(5);
    { const sc = gi.scorer && gi.scorer.data ? gi.scorer.data.name : ''; const tm = gi.team === 0 ? this.myClub.name : this.opp.name; this.notify('goal', gi.own ? 'שער עצמי' : `שער! ${sc}`, tm); }
    this.stadium.rippleNet(gi.side, gi.z, gi.y);
    if ((gi.team === 0) === !!this.fixture.home && this.stadium.raiseScarves) this.stadium.raiseScarves(7);
    // מוזיקת שער באצטדיון: לשער של קבוצת הבית, ולכל שער שלך
    if (((gi.team === 0) === !!this.fixture.home || gi.team === 0) && !gi.own) setTimeout(() => { if (!this.destroyed) goalSong(true, gi.team === 0 ? Store.songMelody() : null); }, 900);
    const mine = gi.team === 0;
    if (gi.varCheck) setTimeout(() => { if (!this.destroyed) this.flash(`📺 VAR בדק נבדל: אין נבדל, השער עומד (הפרש ${Math.abs(gi.varCheck.margin).toFixed(2)} מ')`); }, 2600);
    if (mine) {
      const sc = gi.scorer ? gi.scorer.data.name : '';
      this.comment(`${line('goal')} ${sc ? `${sc} כובש!` : ''}`, true, 'goal');
      setTimeout(() => { if (this.destroyed || !this.commentaryOn) return; chant('song'); if (!gi.own && gi.scorer) speak(`שער ל${this.myClub.name}. הכובש, מספר ${gi.scorer.data.num}, ${gi.scorer.data.name}`, { mood: 'pa' }); }, 3600);
      this.banner(gi.own ? 'שער עצמי!' : 'גול!');
      this.showCelebBar();
      if (this.coach) this.coach.emote = 'cheer';
    } else {
      this.comment(line('oppGoal'), true);
      this.banner(`שער ל${this.oppName}`, true);
      this.celebChoice = Math.floor(Math.random() * 5);
      if (this.coach) this.coach.emote = 'headInHands';
    }
    this.frozenReplay = this.replayBuf.slice();
    this.updateHud();
  }

  showCelebBar() {
    this.celebWindow = true;
    this.celebChoice = null;
    const bar = document.createElement('div');
    bar.className = 'celebrate-bar';
    bar.innerHTML = this.celebs.map(([, label, key], i) => `<button class="btn btn-gold btn-sm" data-cel="${i}">${this.mobile ? '' : `<bdi class="num">${key}</bdi> `}${label}</button>`).join('');
    bar.querySelectorAll('[data-cel]').forEach((b) => b.addEventListener('click', () => this.chooseCeleb(+b.dataset.cel)));
    this.el.slot.appendChild(bar);
    this.celebBar = bar;
  }

  chooseCeleb(i) {
    if (!this.celebWindow) return;
    this.celebWindow = false;
    this.celebChoice = i;
    if (this.celebBar) { this.celebBar.remove(); this.celebBar = null; }
  }

  startCeleb() {
    const gi = this.goalInfo;
    if (!gi || !gi.scorer) return;
    const m = this.models[gi.scorer.id];
    const c = (this.celebs[this.celebChoice ?? 0] || CELEBS[0])[0];
    m.emote = null;
    m.play(c, 2.6);
    gi.scorer.celebrate = { tx: gi.scorer.x, tz: gi.scorer.z, phase: 'pose' };
    if (c === 'cel_siu') { this.jumpBurst = this.t + 1.6; if (gi.team === 0 && this.commentaryOn) speak('איזו קפיצה!', true); }
  }

  updateGoal(dt) {
    const sim = this.sim;
    sim.step(dt, null);
    this.syncModels(dt);
    const gsc = this.goalInfo && this.goalInfo.scorer;
    if (gsc && this.phaseT > 1.1 && !this.settings.reduceMotion) {
      // מצלמה קרובה על הכובש בזמן החגיגה, והחברים רצים אליו
      const cam = this.camera;
      const sideZ = gsc.z > 0 ? -1 : 1;
      const pos = new THREE.Vector3(gsc.x - Math.sign(gsc.x || 1) * 5.5, 3.1, gsc.z + sideZ * 7.5);
      cam.position.lerp(pos, Math.min(1, dt * 2.2));
      if (!this.look) this.look = new THREE.Vector3();
      this.look.lerp(new THREE.Vector3(gsc.x, 1.3, gsc.z), Math.min(1, dt * 3.5));
      cam.lookAt(this.look);
    } else this.broadcastCam(dt, true);
    const gi = this.goalInfo;
    // כשהכובש הגיע לפינה (או שעבר זמן) מתחילה החגיגה שנבחרה
    if (this.phaseT > 3.2 && this.celebWindow) this.chooseCeleb(gi && gi.team === 0 && Math.random() < 0.6 ? 0 : Math.floor(Math.random() * 5));
    const arrived = gi.scorer && gi.scorer.celebrate && gi.scorer.celebrate.phase === 'pose';
    if (!this.celebStarted && this.celebChoice != null && (arrived || this.phaseT > 2.4)) { this.celebStarted = true; this.startCeleb(); }
    if (this.phaseT > 6.4) {
      this.celebStarted = false;
      if (this.frozenReplay && this.frozenReplay.length > 20) this.startReplay();
      else this.afterGoal();
    }
  }

  afterGoal() {
    for (const m of this.models) { m.emote = null; m.action = null; m._tempUntil = 0; }
    if (this.coach) this.coach.emote = null;
    this.celebChoice = null; this.celebStarted = false;
    this.clearBanner();
    if (this.replayBadge) { this.replayBadge.remove(); this.replayBadge = null; }
    const conceded = this.goalInfo.team === 0 ? 1 : 0;
    this.sim.kickoff(conceded);
    this.phase = 'live'; this.phaseT = 0;
    sfx('whistle');
  }

  // החלפת מזג האוויר (לבדיקות ולתצוגה מקדימה)
  setConditions(cond) {
    if (this.conditions) this.conditions.dispose();
    this.cond = cond; this.sim.pitch = pitchFor(cond.weather);
    this.conditions = applyConditions(this.scene, this.renderer, { ...cond, low: this.low });
  }

  // ---------------- טקטיקה מהירה בלי לעצור ----------------
  cycleMental() {
    const t = this.sim.tactics;
    t.mental = (t.mental || 0) >= 1 ? -1 : (t.mental || 0) + 1;
    this.myClub.tactics = { ...t };
    this.syncQuickTactics();
    this.flash(`${['🛡 משחק הגנתי: הקבוצה נסוגה ושומרת על התוצאה', '⚖ משחק מאוזן', '⚔ משחק התקפי: הקבוצה עולה קדימה'][t.mental + 1]}`);
    sfx('click');
  }
  cycleFormation() {
    const cur = this.myClub.formation || '433';
    const i = FORMATION_KEYS.indexOf(cur);
    const next = FORMATION_KEYS[(i + 1) % FORMATION_KEYS.length];
    this.myClub.formation = next;
    this.sim.setFormation(0, next);
    this.syncQuickTactics();
    this.flash(`▦ מערך חדש: ${formationOf(next).name}`);
    sfx('click');
  }
  syncQuickTactics() {
    const bm = this.root && this.root.querySelector('#btn-mental'), bf = this.root && this.root.querySelector('#btn-form');
    const m = this.sim.tactics.mental || 0;
    if (bm) { bm.textContent = ['🛡 הגנתי', '⚖ מאוזן', '⚔ התקפי'][m + 1]; bm.classList.toggle('on', m !== 0); }
    if (bf) bf.textContent = `▦ ${formationOf(this.myClub.formation || '433').name}`;
  }

  // ---------------- כדורים נייחים: קו כיוון ----------------
  updateAimLine() {
    const sim = this.sim, r = sim.restart;
    const show = this.phase === 'live' && sim.state === 'restart' && r && (r.kind === 'freekick' || r.kind === 'corner') && r.taker === sim.controlled && r.team === 0;
    if (!show) { if (this.aimLine) this.aimLine.visible = false; return; }
    if (!this.aimLine) {
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
      this.aimLine = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: '#facc15', dashSize: 0.9, gapSize: 0.5, transparent: true, opacity: 0.95, depthTest: false }));
      this.aimLine.renderOrder = 5; this.aimLine.frustumCulled = false;
      this.scene.add(this.aimLine);
    }
    const b = sim.ball, inp = this.input;
    const d = sim.dir(0);
    let ax, az;
    if (inp.aim) { ax = inp.aim.x; az = inp.aim.z; }
    else if (r.kind === 'corner') { ax = (HALF_W - 11) * d; az = 0; }
    else { ax = HALF_W * d; az = 0; }
    const charge = inp.kickHeld ? Math.min(1, inp.kickCharge || 0) : 0.55;
    const dist = Math.hypot(ax - b.x, az - b.z);
    const reach = Math.min(dist, 12 + charge * 40);
    const ux = (ax - b.x) / (dist || 1), uz = (az - b.z) / (dist || 1);
    const hMax = r.kind === 'corner' ? 3.2 + charge * 2 : 1.4 + charge * 2.6;
    const a = this.aimLine.geometry.attributes.position.array;
    for (let i = 0; i < 32; i++) {
      const k = i / 31;
      a[i * 3] = b.x + ux * reach * k; a[i * 3 + 1] = 0.15 + Math.sin(Math.PI * k) * hMax; a[i * 3 + 2] = b.z + uz * reach * k;
    }
    this.aimLine.geometry.attributes.position.needsUpdate = true;
    this.aimLine.computeLineDistances();
    this.aimLine.visible = true;
    if (!this.aimHintShown) { this.aimHintShown = true; this.flash(this.mobile ? '🎯 כוונו עם הג׳ויסטיק, החזיקו בעיטה לעוצמה ושחררו' : '🎯 כוונו עם העכבר, החזיקו J לעוצמה ושחררו'); }
  }

  // ---------------- ציונים לשחקנים שלך (למד הביצועים) ----------------
  liveRating(p) {
    const s = this.sim, x = s.stats[p.id];
    return ratingFromStats(x, { isGK: p.isGK, pos: p.data && p.data.pos, won: Math.sign(s.score[0] - s.score[1]), conceded: s.score[1], minutesShare: Math.min(1, (s.min || 0) / 90) });
  }
  teamRatings() {
    const out = {};
    for (const p of this.sim.players) if (p.team === 0 && p.data && p.data.id != null && !p.off) { const r = this.liveRating(p); if (r != null) out[p.data.id] = r; }
    return out;
  }

  // ---------------- שחקן המשחק ----------------
  playerOfMatch() {
    const s = this.sim;
    let best = null, bs = -1;
    s.players.forEach((p, i) => {
      const x = s.stats[i]; if (!x || !p.data) return;
      const win = s.score[p.team] > s.score[1 - p.team] ? 1 : 0;
      const sc = x.goals * 3 + x.assists * 2 + x.onTarget * 0.6 + x.tackles * 0.5 + x.saves * 0.9 + Math.min(20, x.passOk) * 0.08 + win * 0.8;
      if (sc > bs) { bs = sc; best = { name: p.data.name, team: p.team, goals: x.goals, assists: x.assists, saves: x.saves, tackles: x.tackles, club: p.team === 0 ? this.myClub.name : this.oppName }; }
    });
    return best;
  }

  // ---------------- דו קרב פנדלים ----------------
  startShootout() {
    const sim = this.sim;
    this.phase = 'shootout'; this.phaseT = 0;
    sim.noClock = true;
    this.so = { g: [0, 0], n: [0, 0], marks: [[], []], turn: 0, started: false };
    this.clearBanner();
    this.banner('דו קרב פנדלים!', true);
    sim.kickMode = null; sim.state = 'kickdone'; sim.stateT = -1.2;
    const box = document.createElement('div'); box.className = 'so-board'; this.el.slot.appendChild(box); this.soBox = box;
    this.renderShootout();
  }
  renderShootout() {
    const so = this.so; if (!this.soBox) return;
    const home = this.fixture.home;
    const row = (t) => { const m = so.marks[t]; const cells = []; for (let i = 0; i < Math.max(5, m.length); i++) cells.push(`<i class="${m[i] === true ? 'ok' : m[i] === false ? 'no' : ''}"></i>`); return `<div class="so-row"><b>${escapeHtml(t === 0 ? this.myClub.name : this.oppName)}</b><span>${cells.join('')}</span><b class="num">${so.g[t]}</b></div>`; };
    this.soBox.innerHTML = `<div class="so-title">פנדלים</div>${home ? row(0) + row(1) : row(1) + row(0)}`;
  }
  shootoutOver() {
    const { g, n } = this.so;
    if (n[0] <= 5 && n[1] <= 5 && !(n[0] === 5 && n[1] === 5)) {
      if (g[0] > g[1] + (5 - n[1]) || g[1] > g[0] + (5 - n[0])) return true;
      return false;
    }
    return n[0] === n[1] && g[0] !== g[1];
  }
  updateShootout(dt) {
    const sim = this.sim;
    sim.step(dt, this.input, this.two ? this.input2 : null);
    this.syncModels(dt);
    this.broadcastCam(dt);
    if (sim.state !== 'kickdone' || sim.stateT < 1.3) return;
    const so = this.so;
    const k = sim.kickMode;
    if (k && !k.counted) {
      k.counted = true;
      const ok = k.result === 'goal';
      so.n[k.team]++; if (ok) so.g[k.team]++;
      so.marks[k.team].push(ok);
      this.renderShootout();
      if (this.shootoutOver()) {
        this.pens = [so.g[0], so.g[1]];
        this.clearBanner();
        this.banner(so.g[0] > so.g[1] ? `${this.myClub.name} מנצחת בפנדלים!` : `${this.oppName} מנצחת בפנדלים`, true);
        sim.kickMode = null;
        this.phase = 'end'; this.phaseT = 0;
        return;
      }
    }
    // הבעיטה הבאה: קודם הקבוצה שלך, אחר כך היריבה, לסירוגין
    const team = so.turn % 2 === 0 ? 0 : 1;
    so.turn++;
    const kickers = sim.on.filter((q) => q.team === team && !q.isGK).sort((a, b) => sim.stat(b, 1) - sim.stat(a, 1));
    const taker = kickers[so.n[team] % kickers.length];
    sim.kickMode = { team };
    if (so.turn === 1) this.clearBanner();
    sim.beginPenalty(team, taker);
  }

  // ---------------- מגרש האימונים ----------------
  setupDrill() {
    const sim = this.sim, kind = this.fixture.drill;
    const me = sim.controlled;
    const gk = sim.players.find((p) => p.team === 1 && p.isGK);
    for (const p of sim.players) if (p !== me && p !== gk) { p.off = true; sim.park(p); }
    sim._on = sim.players.filter((q) => !q.off);
    sim.noClock = true;
    this.drill = { kind, tries: 0, goals: 0, total: 10 };
    const box = document.createElement('div'); box.className = 'so-board drill'; this.el.slot.appendChild(box); this.drillBox = box;
    this.nextDrill();
  }
  renderDrill() {
    const d = this.drill; if (!this.drillBox) return;
    const name = { shoot: '🎯 בעיטות לשער', freekick: '🚩 בעיטות חופשיות', penalty: '⚽ פנדלים' }[d.kind];
    this.drillBox.innerHTML = `<div class="so-title">${name}</div><div class="so-row"><b>ניסיון <bdi class="num">${Math.min(d.tries + 1, d.total)}</bdi> מתוך <bdi class="num">${d.total}</bdi></b><b class="num">⚽ ${d.goals}</b></div>`;
  }
  nextDrill() {
    const sim = this.sim, d = this.drill, me = sim.controlled, b = sim.ball;
    const gk = sim.players.find((p) => p.team === 1 && p.isGK);
    if (d.tries >= d.total) { this.endDrill(); return; }
    this.renderDrill();
    sim.kickMode = { team: 0, oneTouch: false };
    const R = Math.random;
    if (gk) { gk.x = HALF_W - 1; gk.z = 0; gk.vx = gk.vz = 0; gk.dive = null; }
    if (d.kind === 'penalty') { sim.beginPenalty(0, me); return; }
    if (d.kind === 'freekick') {
      const x = HALF_W - (22 + R() * 12), z = (R() - 0.5) * 34;
      sim.beginRestart('freekick', 0, x, z);
      return;
    }
    const x = HALF_W - (16 + R() * 14), z = (R() - 0.5) * 30;
    Object.assign(b, { x, y: 0.11, z, vx: 0, vy: 0, vz: 0, spin: 0, shot: null, passTarget: null });
    me.x = x - 0.8; me.z = z; me.vx = me.vz = 0;
    b.owner = me; b.lastTeam = 0;
    sim.restart = null; sim.state = 'play'; sim.stateT = 0;
  }
  onDrillKick(result) {
    const d = this.drill;
    d.tries++; if (result === 'goal') d.goals++;
    this.renderDrill();
    this.flash(result === 'goal' ? '⚽ גול!' : result === 'saved' ? '🧤 השוער הציל' : '❌ החטאה');
    sfx(result === 'goal' ? 'net' : 'groan');
  }
  endDrill() {
    const d = this.drill;
    this.sim.kickMode = null;
    if (this.drillBox) { this.drillBox.remove(); this.drillBox = null; }
    const md = document.createElement('div');
    md.className = 'pause-menu';
    const pct = Math.round((d.goals / d.total) * 100);
    md.innerHTML = `<div class="modal"><h2>🏁 סיום האימון</h2><p style="text-align:center;font-size:22px;font-weight:900"><bdi class="num">${d.goals}</bdi> שערים מתוך <bdi class="num">${d.total}</bdi></p><p class="muted" style="text-align:center">${pct >= 80 ? 'מעולה! אתה מוכן למשחק' : pct >= 50 ? 'יפה מאוד, עוד קצת אימון ואתה שם' : 'נסה לכוון לפינות ולהחזיק את הבעיטה קצת יותר'}</p><div class="grid" style="gap:8px"><button class="btn btn-primary" data-d="again">🔁 עוד סבב</button><button class="btn btn-ghost" data-d="out">יציאה</button></div></div>`;
    md.querySelector('[data-d=again]').onclick = () => { md.remove(); this.drill.tries = 0; this.drill.goals = 0; const box = document.createElement('div'); box.className = 'so-board drill'; this.el.slot.appendChild(box); this.drillBox = box; this.nextDrill(); };
    md.querySelector('[data-d=out]').onclick = () => { md.remove(); this.finish({ aborted: true, drill: { kind: d.kind, goals: d.goals, total: d.total } }); };
    this.root.appendChild(md);
    this.drillDone = true;
  }

  // ---------------- הילוך חוזר ----------------
  recordReplay() {
    const s = this.sim;
    const snap = new Float32Array(s.players.length * 4 + 4);
    s.players.forEach((p, i) => { snap[i * 4] = p.x; snap[i * 4 + 1] = p.z; snap[i * 4 + 2] = p.heading; snap[i * 4 + 3] = p.speed; });
    const b = s.ball; const o = s.players.length * 4;
    snap[o] = b.x; snap[o + 1] = b.y; snap[o + 2] = b.z; snap[o + 3] = b.rot;
    this.replayBuf.push({ t: this.t, d: snap });
    while (this.replayBuf.length && this.t - this.replayBuf[0].t > 5.0) this.replayBuf.shift();
  }

  startReplay() {
    this.phase = 'replay'; this.phaseT = 0;
    this.clearBanner();
    // שלוש זוויות: מאחורי השער, מהצד בהילוך איטי, ומלמעלה בהילוך איטי מאוד
    const buf = this.frozenReplay, t1 = buf[buf.length - 1].t;
    this.replaySegs = [
      { from: Math.max(buf[0].t, t1 - 4.2), speed: 1, cam: 'goal', label: 'הילוך חוזר • מאחורי השער' },
      { from: Math.max(buf[0].t, t1 - 1.8), speed: 0.5, cam: 'side', label: 'הילוך חוזר • מהצד' },
      { from: Math.max(buf[0].t, t1 - 1.1), speed: 0.36, cam: 'top', label: 'הילוך חוזר • מלמעלה' },
    ];
    this.replaySeg = -1;
    for (const m of this.models) { m.emote = null; m.action = null; }
    const badge = document.createElement('div');
    badge.className = 'replay-badge'; badge.textContent = 'הילוך חוזר';
    this.el.slot.appendChild(badge);
    this.replayBadge = badge;
    this.nextReplaySeg();
    const skip = document.createElement('button');
    skip.className = 'btn btn-danger btn-sm'; skip.textContent = 'דלג';
    skip.style.cssText = 'position:absolute;bottom:calc(140px + var(--sab));left:50%;transform:translateX(-50%)';
    skip.addEventListener('click', () => this.skipReplay());
    badge.after(skip); this.replaySkip = skip;
  }

  nextReplaySeg() {
    this.replaySeg++;
    const seg = this.replaySegs[this.replaySeg];
    if (!seg) { this.endReplay(); return false; }
    const buf = this.frozenReplay;
    this.replayIdx = 0;
    while (this.replayIdx < buf.length - 2 && buf[this.replayIdx + 1].t < seg.from) this.replayIdx++;
    this.replayT = seg.from;
    this.segT = 0;
    if (this.replayBadge) { this.replayBadge.textContent = seg.label; this.replayBadge.classList.remove('cut'); void this.replayBadge.offsetWidth; this.replayBadge.classList.add('cut'); }
    return true;
  }

  skipReplay() { if (this.phase !== 'replay') return; this.endReplay(); }
  endReplay() { if (this.replaySkip) { this.replaySkip.remove(); this.replaySkip = null; } this.afterGoal(); }

  updateReplay(dt) {
    const buf = this.frozenReplay;
    const seg = this.replaySegs[this.replaySeg];
    if (!seg) return;
    this.segT += dt;
    this.replayT += dt * seg.speed;
    while (this.replayIdx < buf.length - 2 && buf[this.replayIdx + 1].t < this.replayT) this.replayIdx++;
    const a = buf[this.replayIdx], b = buf[Math.min(buf.length - 1, this.replayIdx + 1)];
    const k = b.t > a.t ? Math.min(1, Math.max(0, (this.replayT - a.t) / (b.t - a.t))) : 0;
    const n = this.sim.players.length;
    const lerp = (i) => a.d[i] + (b.d[i] - a.d[i]) * k;
    for (let i = 0; i < n; i++) {
      const m = this.models[i];
      m.group.position.set(lerp(i * 4), 0, lerp(i * 4 + 1));
      m.group.rotation.y = a.d[i * 4 + 2];
      m.update(dt * seg.speed, { speed: lerp(i * 4 + 3), t: this.t, turn: 0 });
      m.setControlled(false);
    }
    const o = n * 4;
    const bx = lerp(o), by = Math.max(VIS_R, lerp(o + 1) - (BALL_R - VIS_R)), bz = lerp(o + 2);
    this.ballMesh.position.set(bx, by, bz);
    this.ballMesh.rotation.x = lerp(o + 3);
    this.ballShadow.position.set(bx, 0.02, bz);
    const side = this.goalInfo.side;
    const cam = this.camera;
    let target;
    if (seg.cam === 'goal') target = new THREE.Vector3(side * (HALF_W + 9), 5.5, bz > 0 ? 10 : -10);
    else if (seg.cam === 'side') target = new THREE.Vector3(bx - side * 7, 2.6, (bz > 0 ? 1 : -1) * (HALF_D + 7));
    else target = new THREE.Vector3(bx - side * 10, 30, bz + 9);
    cam.position.lerp(target, this.segT < 0.05 ? 1 : Math.min(1, dt * (seg.cam === 'goal' ? 2 : 3.2)));
    cam.lookAt(bx, Math.max(seg.cam === 'top' ? 0 : 1, by * 0.6), bz);
    if (this.replayT >= buf[buf.length - 1].t) this.nextReplaySeg();
  }

  // ---------------- שידור: משחקים מקבילים וגרפיקת סטטיסטיקות ----------------
  parallelAt(min) {
    return (this.fixture.parallel || []).map((m) => {
      let hs = 0, as = 0;
      for (const g of m.goals || []) if (g.min <= min) { if (g.side === 'h') hs++; else as++; }
      return { ...m, hs, as };
    });
  }
  updateParallel() {
    const par = this.fixture.parallel;
    if (!par || !par.length) return;
    const min = Math.min(90, Math.floor(this.sim.min ?? this.sim.clock));
    if (this.parMin === min) return;
    const prev = this.parMin ?? 0;
    this.parMin = min;
    for (const m of par) for (const g of m.goals || []) {
      if (g.min > prev && g.min <= min) {
        const now = this.parallelAt(min).find((x) => x.h === m.h && x.a === m.a);
        this.flash(`📺 במגרש אחר: ${g.side === 'h' ? m.h : m.a} כובשת • ${m.h} ${now.hs}-${now.as} ${m.a}`);
      }
    }
  }
  showStatsPanel(half) {
    if (this.statsEl) this.statsEl.remove();
    const a = this.sim.teamStats(0), b = this.sim.teamStats(1);
    const home = this.fixture.home;
    const L = home ? a : b, R = home ? b : a;
    const Ln = home ? this.myClub.name : this.oppName, Rn = home ? this.oppName : this.myClub.name;
    const [my, op] = this.sim.score;
    const bar = (label, x, y, pct = false) => { const t = (x || 0) + (y || 0) || 1; return `<div class="ts-row"><b>${x}${pct ? '%' : ''}</b><div class="ts-bar"><i style="width:${(x / t) * 100}%"></i><span>${label}</span></div><b>${y}${pct ? '%' : ''}</b></div>`; };
    const par = this.parallelAt(Math.floor(this.sim.clock));
    const d = document.createElement('div');
    d.className = 'tv-stats';
    d.innerHTML = `<div class="tv-card">
      <div class="tv-head"><span>${half ? 'מחצית' : 'סיום'}</span><b><bdi>${escapeHtml(Ln)}</bdi> <bdi class="num">${home ? my : op} - ${home ? op : my}</bdi> <bdi>${escapeHtml(Rn)}</bdi></b></div>
      ${bar('החזקת כדור', L.possession, R.possession, true)}${bar('בעיטות', L.shots, R.shots)}${bar('בעיטות למסגרת', L.onTarget, R.onTarget)}${bar('מסירות', L.passes, R.passes)}${bar('דיוק מסירות', L.passAcc, R.passAcc, true)}${bar('תיקולים', L.tackles, R.tackles)}${bar('הצלות', L.saves, R.saves)}
      ${par.length ? `<div class="tv-par"><h4>📺 במגרשים האחרים</h4>${par.map((m) => `<div><bdi>${escapeHtml(m.h)}</bdi> <b class="num">${m.hs} - ${m.as}</b> <bdi>${escapeHtml(m.a)}</bdi></div>`).join('')}</div>` : ''}
      ${(() => { const pm = this.playerOfMatch(); return pm ? `<div class="tv-potm"><span>⭐ ${half ? 'הבולט עד עכשיו' : 'שחקן המשחק'}</span><b>${escapeHtml(pm.name)}</b><em>${escapeHtml(pm.club)}${pm.goals ? ` • ${pm.goals} שערים` : ''}${pm.assists ? ` • ${pm.assists} בישולים` : ''}${pm.saves ? ` • ${pm.saves} הצלות` : ''}</em></div>` : ''; })()}
      ${half ? `<div class="row" style="justify-content:center;gap:8px">${this.career.mode === 'manager' ? '<button class="btn btn-blue" data-subs>🔄 חילופים ומצב כושר</button>' : ''}<button class="btn btn-primary" data-go>▶ למחצית השנייה</button></div>` : ''}
    </div>`;
    const go = d.querySelector('[data-go]'); if (go) go.onclick = () => { this.breakGo = true; };
    const sb = d.querySelector('[data-subs]'); if (sb) sb.onclick = () => { this.breakHold = true; d.style.display = 'none'; if (!this.tacticsEl) this.openTactics(); };
    this.el.slot.appendChild(d);
    this.statsEl = d;
  }

  // ---------------- VAR ----------------
  startVar(v) {
    this.phase = 'var'; this.phaseT = 0; this.varInfo = v; this.varShown = false;
    sfx('whistle'); crowdLevel(0.15);
    this.comment('רגע, השופט עוצר. בודקים את השער ב-VAR', true, 'excited');
    this.banner('📺 בדיקת VAR', true);
    const d = document.createElement('div');
    d.className = 'var-tag'; d.innerHTML = '<b>VAR</b><span>בודקים נבדל לפני השער</span>';
    this.el.slot.appendChild(d); this.varTag = d;
  }
  showVarLines(v) {
    // קווי נבדל: אדום לשחקן ההגנה האחרון, כחול לשחקן שקיבל את הכדור
    const mk = (x, color) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, HALF_D * 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, 0); this.scene.add(m); return m;
    };
    this.varLines = [mk(v.lineX, '#ef4444'), mk(v.recvX, '#38bdf8')];
  }
  updateVar(dt) {
    const sim = this.sim, v = this.varInfo;
    sim.step(dt, null);
    this.syncModels(dt);
    if (this.phaseT < 2.2) { this.broadcastCam(dt, true); return; }
    if (!this.varShown) {
      this.varShown = true;
      this.clearBanner();
      if (v) this.showVarLines(v);
      const nm = v && v.recv && v.recv.data ? v.recv.data.name : '';
      if (this.varTag) this.varTag.innerHTML = `<b>VAR</b><span>החלטה: נבדל • השער נפסל</span><em>${escapeHtml(nm)} היה <bdi class="num">${v ? v.margin.toFixed(2) : ''}</bdi> מ' לפני השחקן האחרון של ההגנה ברגע המסירה</em><i class="ref-sign">🧑‍⚖️ השופט מסמן מסך ומבטל את השער</i>`;
      this.comment(`ה-VAR מכריע: נבדל! השער של ${this.sim.varInfo && this.sim.varInfo.team === 0 ? this.myClub.name : this.oppName} נפסל`, true, 'excited');
      sfx('groan');
    }
    // מצלמת צד מעל קו הנבדל
    if (v) {
      const cam = this.camera;
      cam.position.lerp(new THREE.Vector3(v.lineX, 16, HALF_D + 14), Math.min(1, dt * 2.5));
      cam.lookAt(v.lineX, 0, v.recvZ * 0.4);
    }
    if (this.phaseT > 7.5) {
      if (this.varLines) { this.varLines.forEach((m) => { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); }); this.varLines = null; }
      if (this.varTag) { this.varTag.remove(); this.varTag = null; }
      sim.resumeAfterVar();
      this.phase = 'live'; this.phaseT = 0; this.varInfo = null;
    }
  }

  // ---------------- מחצית וסיום ----------------
  updateBreak(dt) {
    this.syncModels(dt);
    this.broadcastCam(dt);
    if (this.statsDue && this.phaseT > 1.4) { this.statsDue = false; this.clearBanner(); this.showStatsPanel(true); }
    const wait = this.breakHold || this.tacticsEl ? Infinity : this.statsEl || this.statsDue ? (this.career.mode === 'manager' ? 18 : 11) : 2.6;
    if (this.phaseT > wait || this.breakGo) { this.breakGo = false; this.breakHold = false; if (this.tacticsEl) { this.tacticsEl.remove(); this.tacticsEl = null; } if (this.statsEl) { this.statsEl.remove(); this.statsEl = null; } this.clearBanner(); this.sim.kickoff(this.firstKick === 1 ? 0 : 1); this.phase = 'live'; this.phaseT = 0; sfx('whistle'); this.comment(line('second')); }
  }

  startEnd() {
    this.phase = 'end'; this.phaseT = 0;
    sfx('whistle', 2);
    this.comment(line('end'), true);
    this.banner('סיום המשחק', true);
    const [my, op] = this.sim.score;
    const won = my > op;
    for (const p of this.sim.players) {
      const m = this.models[p.id];
      this.tempEmote(m, my === op ? 'hands-hips' : (p.team === 0) === won ? 'clap' : 'headInHands', 999);
    }
    this.knockout = ['ucl', 'ecl', 'cwc'].includes(this.fixture.comp) || !!this.fixture.knockout;
    this.pens = null;
    if (this.knockout && my === op && !this.trial) { this.startShootout(); return; }
  }

  runShootout() {
    const seq = [];
    let a = 0, b = 0;
    for (let i = 0; i < 5; i++) { const x = Math.random() < 0.78; const y = Math.random() < 0.74; seq.push([x, y]); }
    a = seq.filter((s) => s[0]).length; b = seq.filter((s) => s[1]).length;
    while (a === b) { const x = Math.random() < 0.78; const y = Math.random() < 0.72; seq.push([x, y]); if (x) a++; if (y) b++; }
    this.pens = [a, b];
    this.penSeq = seq;
  }

  updateEnd(dt) {
    this.syncModels(dt);
    this.broadcastCam(dt);
    if (this.penSeq) {
      // דו-קרב פנדלים מונפש לפי זמן
      if (!this.penBox) {
        this.banner('דו-קרב פנדלים!', false);
        const box = document.createElement('div');
        box.className = 'banner-big sub';
        box.style.top = '54%';
        this.el.slot.appendChild(box);
        this.penBox = box; this.penIdx = 0; this.penNext = this.phaseT + 1.4; this.penA = 0; this.penB = 0;
      }
      if (this.phaseT >= this.penNext && !this.resultShown) {
        if (this.penIdx >= this.penSeq.length) {
          this.penBox.textContent = `פנדלים: ${this.penA} - ${this.penB}`;
          if (this.phaseT >= this.penNext + 1.4) this.showResult();
          return;
        }
        const [x, y] = this.penSeq[this.penIdx];
        if (x) this.penA++; if (y) this.penB++;
        sfx(x ? 'net' : 'groan');
        this.penBox.textContent = `פנדלים ${this.penA} - ${this.penB}  ${x ? '✅' : '❌'} ${y ? '✅' : '❌'}`;
        this.penIdx++;
        this.penNext = this.phaseT + (this.penIdx >= this.penSeq.length ? 0 : 0.9);
      }
      return;
    }
    if (this.phaseT > 2.4 && !this.resultShown) this.showResult();
  }

  computeRating() {
    const s = this.sim;
    const me = s.players.find((p) => p.team === 0 && p.data.isUser);
    if (!me) return { rating: null, goals: 0, assists: 0 };
    const st = s.stats[me.id];
    const [my, op] = s.score;
    let r = 6.0 + st.goals * 1.0 + st.assists * 0.6 + st.onTarget * 0.15 + Math.min(12, st.passes) * 0.04 + st.tackles * 0.2 + (my > op ? 0.5 : my < op ? -0.4 : 0);
    r = Math.max(3, Math.min(10, r));
    return { rating: Math.round(r * 10) / 10, goals: st.goals, assists: st.assists, shots: st.shots };
  }

  showResult() {
    if (this.resultShown) return;
    this.resultShown = true;
    const [my, op] = this.sim.score;
    const rt = this.computeRating();
    const poss = this.sim.possTime[0] + this.sim.possTime[1] > 0 ? Math.round((this.sim.possTime[0] / (this.sim.possTime[0] + this.sim.possTime[1])) * 100) : 50;
    const shots = this.sim.players.filter((p) => p.team === 0).reduce((s, p) => s + this.sim.stats[p.id].shots, 0);
    const oshots = this.sim.players.filter((p) => p.team === 1).reduce((s, p) => s + this.sim.stats[p.id].shots, 0);
    const scorers = this.sim.players.filter((p) => this.sim.stats[p.id].goals > 0).map((p) => `${p.team === 0 ? '⚽' : '•'} ${p.data.name}${this.sim.stats[p.id].goals > 1 ? ` ×${this.sim.stats[p.id].goals}` : ''}`);
    const div = document.createElement('div');
    div.className = 'result-screen';
    const title = this.pens ? (this.pens[0] > this.pens[1] ? 'ניצחון בפנדלים! 🎉' : 'הפסד בפנדלים') : my > op ? 'ניצחון! 🎉' : my === op ? 'תיקו' : 'הפסד';
    div.innerHTML = `<div class="modal"><h2>${title}</h2><div class="result-score"><b>${escapeHtml(this.myClub.name)}</b><div class="big">${my} - ${op}</div><b>${escapeHtml(this.oppName)}</b></div>
      ${this.pens ? `<p>פנדלים: <bdi class="num">${this.pens[0]} - ${this.pens[1]}</bdi></p>` : ''}
      ${rt.rating != null ? `<p>הציון שלך במשחק</p><div class="rating-big">${rt.rating}</div><p class="muted">שערים <bdi class="num">${rt.goals}</bdi> • בישולים <bdi class="num">${rt.assists}</bdi> • בעיטות <bdi class="num">${rt.shots}</bdi></p>` : ''}
      <p class="muted">החזקת כדור <bdi class="num">${poss}%</bdi> • בעיטות <bdi class="num">${shots} - ${oshots}</bdi></p>
      ${scorers.length ? `<p style="font-size:14px">${scorers.map(escapeHtml).join(' • ')}</p>` : ''}
      <div class="foot" style="justify-content:center"><button class="btn btn-primary btn-lg" id="res-cont">המשך לקריירה</button></div></div>`;
    this.el.slot.appendChild(div);
    div.querySelector('#res-cont').addEventListener('click', () => {
      sfx('click');
      const res = { cards: this.sim.cards.map((c) => ({ ...c, name: this.sim.players[c.id].data.name, team: c.team })), fouls: this.sim.fouls.slice(), my, op, rating: rt.rating, userGoals: rt.goals || 0, userAssists: rt.assists || 0, oppName: this.fixture.opponent, team: this.sim.teamStats(0), oppTeam: this.sim.teamStats(1), realSeconds: Math.round((performance.now() - (this.startedAt || performance.now())) / 1000), comeback: !!(this.sim.maxBehind && this.sim.maxBehind[0] > 0 && my > op), fitness: this.sim.fitnessReport(0), injuries: this.sim.injuries.filter((x) => x.team === 0) };
      if (this.pens) res.pens = this.fixture.home ? this.pens : [this.pens[1], this.pens[0]];
      res.ratings = this.teamRatings();
      this.finish(res);
    });
  }

  finish(res) {
    if (this.ended) return;
    this.ended = true;
    this.destroy();
    this.onEnd(res);
  }

  destroy() {
    stopAnthem();
    document.body.classList.remove('in-match');
    stopMenuMusic();
    if (this.onMuteChanged) document.removeEventListener('app-mute-changed', this.onMuteChanged);
    this.destroyed = true;
    stopCrowd();
    try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    if (this.unbind) this.unbind();
    if (this.renderer) { this.renderer.dispose(); try { this.renderer.forceContextLoss(); } catch (e) { /* ignore */ } }
  }

  // ---------------- השהיה וטקטיקה ----------------
  togglePause() {
    if (this.resultShown) return;
    if (this.paused) { this.paused = false; if (this.pauseEl) { this.pauseEl.remove(); this.pauseEl = null; } this.last = performance.now(); return; }
    this.paused = true;
    const div = document.createElement('div');
    div.className = 'pause-menu';
    div.innerHTML = `<div class="modal"><h2>⏸ המשחק מושהה</h2><div class="grid" style="gap:10px"><button class="btn btn-primary btn-lg" data-p="resume">▶ המשך לשחק</button>${this.career.mode === 'manager' ? '<button class="btn btn-blue" data-p="tactics">☰ טקטיקה וחילופים</button>' : ''}<button class="btn btn-ghost" data-p="comm">${this.commentaryOn ? '🔇 כבה שדרנות' : '🔊 הפעל שדרנות'}</button><button class="btn btn-danger" data-p="quit">🚪 יציאה מהמשחק</button></div></div>`;
    div.querySelector('[data-p=resume]').onclick = () => this.togglePause();
    const tb = div.querySelector('[data-p=tactics]'); if (tb) tb.onclick = () => { this.togglePause(); this.openTactics(); };
    div.querySelector('[data-p=comm]').onclick = (e) => { this.commentaryOn = !this.commentaryOn; e.target.textContent = this.commentaryOn ? '🔇 כבה שדרנות' : '🔊 הפעל שדרנות'; };
    div.querySelector('[data-p=quit]').onclick = (e) => {
      if (e.target.dataset.sure) { this.finish({ aborted: true }); return; }
      e.target.dataset.sure = '1'; e.target.textContent = 'לחץ שוב לאישור היציאה (המשחק לא ייספר)';
    };
    this.el.slot.appendChild(div);
    this.pauseEl = div;
  }

  openTactics() {
    if (this.tacticsEl) { this.tacticsEl.remove(); this.tacticsEl = null; return; }
    const sim = this.sim;
    const div = document.createElement('div');
    div.className = 'tactics';
    let selSlot = null;
    const render = () => {
      const mine = sim.players.filter((p) => p.team === 0);
      div.innerHTML = `<div class="row"><h4>🔄 חילופים וטקטיקה${this.phase === 'halftime' ? ' • מחצית' : ''}</h4><span class="sp"></span><button class="hud-btn" data-x style="width:34px;height:34px">✕</button></div>
        ${this.phase === 'halftime' ? '<button class="btn btn-primary btn-sm" data-h2 style="width:100%">▶ למחצית השנייה</button>' : ''}
        <div><b style="font-size:12.5px">סגנון משחק</b><div class="opt-row" style="margin-top:4px;flex-wrap:wrap">${Object.entries(STYLES).map(([k, s]) => `<button class="opt ${(sim.tactics.style || 'balanced') === k ? 'on' : ''}" data-st="${k}">${escapeHtml(s.name)}</button>`).join('')}</div></div>
        <div><b style="font-size:12.5px">לחץ הגנתי</b><div class="opt-row" style="margin-top:4px">${[[0.7, 'נמוך'], [1, 'רגיל'], [1.3, 'גבוה']].map(([v, l]) => `<button class="opt ${sim.tactics.pressure === v ? 'on' : ''}" data-pr="${v}">${l}</button>`).join('')}</div></div>
        <div><b style="font-size:12.5px">קו הגנה</b><div class="opt-row" style="margin-top:4px">${[[-1, 'נמוך'], [0, 'רגיל'], [1, 'גבוה']].map(([v, l]) => `<button class="opt ${sim.tactics.line === v ? 'on' : ''}" data-ln="${v}">${l}</button>`).join('')}</div></div>
        <div><b style="font-size:12.5px">חילופים (<bdi class="num">${sim.subsUsed}/5</bdi>) • בחר שחקן ואז מחליף</b></div>
        <div class="grid" style="gap:4px">${mine.map((p) => `<div class="sub-row ${selSlot === p.slot ? 'sel' : ''} ${p.hurt ? 'hurt' : ''}" data-slot="${p.slot}"><span>${p.hurt ? '🩹 ' : ''}${formBadge(p.data, { bar: false })} <bdi class="num">${p.data.num}</bdi> ${escapeHtml(p.data.name)} <span class="muted">${p.data.pos}</span> <bdi class="num live-rt ${(this.liveRating(p) || 6) < 6.2 ? 'low' : (this.liveRating(p) || 6) >= 7.4 ? 'hi' : ''}" title="ציון במשחק עד עכשיו">${(this.liveRating(p) || 6).toFixed(1)}</bdi></span><div class="meter ${p.stamina < 45 ? 'low' : p.stamina < 70 ? 'mid' : ''}"><i style="width:${Math.round(p.stamina)}%"></i></div><bdi class="num sub-st">${Math.round(p.stamina)}%</bdi></div>`).join('')}</div>
        <div><b style="font-size:12.5px">ספסל</b></div>
        <div class="grid" style="gap:4px">${this.bench.map((b, i) => `<button class="btn btn-ghost btn-sm" data-bench="${i}" ${selSlot == null || sim.subsUsed >= 5 || b._subbedOff ? 'disabled' : ''} style="justify-content:space-between"><span>${formBadge(b, { bar: false })} ${escapeHtml(b.name)}${b._subbedOff ? ' <span class="muted">(יצא)</span>' : ''}</span><bdi class="num">${b.pos} ${b.ovr}</bdi></button>`).join('') || '<span class="muted">אין מחליפים</span>'}</div>`;
      div.querySelector('[data-x]').onclick = () => { this.openTactics(); if (this.phase === 'halftime') { this.breakHold = false; this.phaseT = 0; if (this.statsEl) this.statsEl.style.display = ''; } };
      const h2 = div.querySelector('[data-h2]'); if (h2) h2.onclick = () => { this.breakGo = true; };
      div.querySelectorAll('[data-st]').forEach((b) => (b.onclick = () => { const s = STYLES[b.dataset.st]; Object.assign(sim.tactics, { style: b.dataset.st, pressure: s.pressure, line: s.line }); this.myClub.tactics = { ...sim.tactics }; render(); }));
      div.querySelectorAll('[data-pr]').forEach((b) => (b.onclick = () => { sim.tactics.pressure = +b.dataset.pr; this.myClub.tactics = { ...sim.tactics }; render(); }));
      div.querySelectorAll('[data-ln]').forEach((b) => (b.onclick = () => { sim.tactics.line = +b.dataset.ln; this.myClub.tactics = { ...sim.tactics }; render(); }));
      div.querySelectorAll('[data-slot]').forEach((b) => (b.onclick = () => { selSlot = +b.dataset.slot; render(); }));
      div.querySelectorAll('[data-bench]').forEach((b) => (b.onclick = () => {
        const i = +b.dataset.bench; const data = this.bench[i];
        const ent = sim.players.find((p) => p.team === 0 && p.slot === selSlot);
        if (ent.data.isUser) return;
        if (data._subbedOff) return;
        const old = sim.substitute(selSlot, data);
        if (!old) return;
        old._subbedOff = true;
        sim.addStoppage(0.3); this.notify('sub', `נכנס: ${data.name}`, `יוצא: ${old.name}`);
        this.bench.splice(i, 1, old);
        if (this.makeBenchModels) this.makeBenchModels();
        this.scene.remove(this.models[ent.id].group);
        this.models[ent.id] = this.makeModel(ent);
        this.comment(`חילוף: ${data.name} נכנס במקום ${old.name}`);
        selSlot = null; render();
      }));
    };
    render();
    this.el.slot.appendChild(div);
    this.tacticsEl = div;
  }

  // ---------------- רינדור ----------------
  // שם השחקן שבשליטה, מעל הראש שלו
  updateCtrlTag(ctrl) {
    if (!this.root || !this.camera) return;
    let el = this.ctrlTag;
    if (!el) { el = this.ctrlTag = document.createElement('div'); el.className = 'ctrl-tag'; this.root.appendChild(el); }
    const show = ctrl && (this.phase === 'live' || this.phase === 'intro') && ctrl.team === 0;
    if (this.two) this.updateCtrlTag2();
    if (!show) { el.style.display = 'none'; return; }
    const v = new THREE.Vector3(ctrl.x, 2.35, ctrl.z).project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
    const W = this.root.clientWidth || 1, H = this.root.clientHeight || 1;
    el.style.display = '';
    el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -100%)`;
    const key = ctrl.id + '|' + (ctrl.data && ctrl.data.name);
    if (el.dataset.k !== key) { el.dataset.k = key; const nm = ctrl.data ? ctrl.data.name.split(' ').slice(-1)[0] : ''; el.innerHTML = `<b>${this.two ? 'P1 ' : ''}${escapeHtml(nm)}</b><span>${ctrl.data && ctrl.data.num ? ctrl.data.num : ''}</span>`; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
  }

  // תגית לשחקן השני, בצבע אחר
  updateCtrlTag2() {
    const c = this.sim.ctrl[1];
    let el = this.ctrlTag2;
    if (!el) { el = this.ctrlTag2 = document.createElement('div'); el.className = 'ctrl-tag p2'; this.root.appendChild(el); }
    if (!c || !(this.phase === 'live' || this.phase === 'intro')) { el.style.display = 'none'; return; }
    const v = new THREE.Vector3(c.x, 2.35, c.z).project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.1 || Math.abs(v.y) > 1.1) { el.style.display = 'none'; return; }
    const W = this.root.clientWidth || 1, H = this.root.clientHeight || 1;
    el.style.display = '';
    el.style.transform = `translate(${((v.x + 1) / 2) * W}px, ${((1 - v.y) / 2) * H}px) translate(-50%, -100%)`;
    const key = c.id + '|' + (c.data && c.data.name);
    if (el.dataset.k !== key) { el.dataset.k = key; const nm = c.data ? c.data.name.split(' ').slice(-1)[0] : ''; el.innerHTML = `<b>P2 ${escapeHtml(nm)}</b>`; }
  }

  syncModels(dt, idle = false) {
    const sim = this.sim;
    const ctrl = sim.controlled;
    sim.players.forEach((p, i) => {
      const m = this.models[i];
      if (p.off) { m.group.visible = false; return; }
      m.group.position.set(p.x, 0, p.z);
      m.group.rotation.y = p.heading;
      if (p.act && m._lastAct !== p.act) { m._lastAct = p.act; m.play(p.act.type, p.act.dur, { left: p.act.left, dir: p.act.dir, h: p.act.h }); }
      m.emote = p.emote || (m._tempUntil > this.t ? m._tempType : null);
      m.update(dt, { speed: idle ? 0 : p.speed, sprint: p.sprinting, turn: p.turn, t: this.t, look: sim.ball, ready: !idle && Math.hypot(sim.ball.x - p.x, sim.ball.z - p.z) < 9 });
      m.setControlled((p === ctrl || (this.two && sim.ctrl[1] === p)) && this.phase !== 'replay');
    });
    // הנפשות שחקנים מצבי emote מהסימולציה
    this.updateTouchline(dt, idle);
    this.updateOfficials(dt, idle);
    this.updateCtrlTag(ctrl);
    const b = sim.ball;
    this.ballMesh.position.set(b.x, Math.max(VIS_R, b.y - (BALL_R - VIS_R)), b.z);
    const sp = Math.hypot(b.vx, b.vz);
    if (sp > 0.05) { const ax = new THREE.Vector3(b.vz, 0, -b.vx).normalize(); this.ballMesh.rotateOnWorldAxis(ax, (sp * dt) / VIS_R); }
    this.ballShadow.position.set(b.x, 0.02, b.z);
    const sc = Math.max(0.4, 1 - b.y * 0.08); this.ballShadow.scale.set(sc, sc, 1);
    // חץ כיוון במחשב
    const showArrow = !this.mobile && ctrl && b.owner === ctrl && this.phase === 'live' && this.input.aim;
    this.arrow.group.visible = !!showArrow;
    if (showArrow) {
      const a = this.input.aim;
      const L = 2.2 + (this.input.kickHeld ? this.input.kickCharge : 0) * 6.5;
      const ang = Math.atan2(a.x - ctrl.x, a.z - ctrl.z);
      this.arrow.group.position.set(ctrl.x, 0.15, ctrl.z);
      this.arrow.group.rotation.y = ang;
      this.arrow.shaft.scale.set(1, L, 1); this.arrow.shaft.position.z = L / 2 + 0.6;
      this.arrow.head.position.z = L + 0.9;
    }
  }

  broadcastCam(dt, goalFocus = false) {
    const b = this.sim.ball;
    const cam = this.camera;
    const rs = this.sim.restart;
    if (rs && this.phase === 'live' && (rs.kind === 'penalty' || rs.kind === 'corner' || (rs.kind === 'freekick' && Math.abs(b.x) > HALF_W - 40))) {
      const d = this.sim.dir(rs.team);
      let pos, look;
      if (rs.kind === 'penalty') { pos = new THREE.Vector3(b.x - d * 9, 3.4, b.z + 0.01); look = new THREE.Vector3(HALF_W * d, 1.2, 0); }
      else if (rs.kind === 'corner') { pos = new THREE.Vector3(b.x - d * 6, 7.5, b.z + Math.sign(b.z || 1) * 8); look = new THREE.Vector3(HALF_W * d - d * 10, 0, 0); }
      else { pos = new THREE.Vector3(b.x - d * 11, 5.2, b.z * 0.9); look = new THREE.Vector3(HALF_W * d, 1.5, b.z * 0.3); }
      cam.position.lerp(pos, Math.min(1, dt * 2.2));
      if (!this.look) this.look = look.clone();
      this.look.lerp(look, Math.min(1, dt * 2.6));
      cam.lookAt(this.look);
      return;
    }
    const k = this.portrait ? 1.22 : 1;
    const tx = Math.max(-HALF_W + 18, Math.min(HALF_W - 18, b.x * 0.92));
    const [ch, cd, fz, lz] = CAMS[this.settings.camera] || CAMS.broadcast;
    const desired = new THREE.Vector3(tx, ch * k * (goalFocus ? 0.8 : 1), (cd * k + b.z * fz) * (goalFocus ? 0.78 : 1));
    cam.position.lerp(desired, Math.min(1, dt * 2.4));
    if (!this.look) this.look = new THREE.Vector3(b.x, 0, b.z * 0.5);
    this.look.lerp(new THREE.Vector3(b.x * (goalFocus ? 1 : 0.96), 0, b.z * lz - 2), Math.min(1, dt * 3.2));
    cam.lookAt(this.look);
    if (this.settings.reduceMotion) this.shake = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const a = (this.shake / 0.45) * 0.9;
      cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a;
    }
  }

  updateHud() {
    const s = this.sim;
    const [my, op] = s.score;
    const home = this.fixture.home;
    this.el.score.textContent = home ? `${my} - ${op}` : `${op} - ${my}`;
    this.el.clock.textContent = clockLabel(s);
    if (this.stadium && this.stadium.setScreens) this.stadium.setScreens({ hs: home ? my : op, as: home ? op : my, clock: clockLabel(s), msg: this.phase === 'goal' && this.phaseT < 4 ? 'גול!' : this.phase === 'halftime' ? 'מחצית' : '' });
    const c = s.controlled;
    if (c) {
      this.el.stamName.textContent = `${c.data.num} ${c.data.name}`;
      this.el.stamI.style.width = c.stamina + '%';
    }
    const charging = this.input.kickHeld && c && s.ball.owner === c;
    this.el.power.classList.toggle('on', !!charging);
    if (charging) this.el.powerI.style.width = this.input.kickCharge * 100 + '%';
    if (this.mobile) this.updateTouchLabels();
    this.drawRadar();
  }

  drawRadar() {
    const g = this.radarCtx, W = 164, H = 102;
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(21,128,61,0.55)'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1;
    g.strokeRect(2, 2, W - 4, H - 4);
    g.beginPath(); g.moveTo(W / 2, 2); g.lineTo(W / 2, H - 2); g.stroke();
    g.beginPath(); g.arc(W / 2, H / 2, 11, 0, Math.PI * 2); g.stroke();
    g.strokeRect(2, H / 2 - 20, 25, 40); g.strokeRect(W - 27, H / 2 - 20, 25, 40);
    const X = (x) => ((x + HALF_W) / (HALF_W * 2)) * (W - 4) + 2, Y = (z) => ((z + HALF_D) / (HALF_D * 2)) * (H - 4) + 2;
    const s = this.sim;
    for (const p of s.players) {
      const col = p.isGK ? (p.team === 0 ? '#0284c7' : '#f59e0b') : p.team === 0 ? this.kits.mine.shirt : this.kits.theirs.shirt;
      g.fillStyle = col; g.strokeStyle = 'rgba(0,0,0,0.6)';
      g.beginPath(); g.arc(X(p.x), Y(p.z), 3, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const c = s.controlled;
    if (c) { g.shadowColor = '#22c55e'; g.shadowBlur = 8; g.fillStyle = '#22c55e'; g.beginPath(); g.arc(X(c.x), Y(c.z), 4.4, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0; }
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X(s.ball.x), Y(s.ball.z), 2.4, 0, Math.PI * 2); g.fill();
  }

  render(dt) {
    if (!this.renderer) return;
    this.stadium.update(dt, this.t, this.excite);
    if (this.fanfx && dt) {
      this.fanfx.update(dt);
      // במשחק חשוב האוהדים מדליקים מדי פעם אבוקות ועשן
      if (this.bigMatch && this.phase === 'live' && Math.random() < dt * 0.018) this.fanfx.celebrate(1, this.fixture.home ? -1 : 1);
    }
    if (this.conditions) this.conditions.update(dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  comment(text, priority = false, mood = null) {
    if (!text) return;
    const el = this.el.comm;
    el.textContent = '🎙️ ' + text;
    el.style.opacity = '1';
    clearTimeout(this.commTimer);
    this.commTimer = setTimeout(() => { el.style.opacity = '0'; }, this.mobile ? 1700 : 2400);
    if (this.commentaryOn) speak(text, { priority, mood: mood || (priority ? 'excited' : 'calm') });
  }

  banner(text, sub = false) {
    this.clearBanner();
    const d = document.createElement('div');
    d.className = 'banner-big' + (sub ? ' sub' : '');
    d.textContent = text;
    this.el.slot.appendChild(d);
    this.bannerEl = d;
  }
  clearBanner() { if (this.bannerEl) { this.bannerEl.remove(); this.bannerEl = null; } if (this.celebBar) { this.celebBar.remove(); this.celebBar = null; this.celebWindow = false; } }
}

export { GOAL_H };
