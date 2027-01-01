// סימולציית המשחק החי: פיזיקת כדור, AI של שחקנים ושוערים, חוקים והתחלות מחדש.
// אין כאן DOM או רינדור, כדי שאפשר יהיה לבדוק את המנוע גם בלי דפדפן.
import { HALF_W, HALF_D, GOAL_HALF, GOAL_H, BALL_R, NET_DEPTH } from './dims.js';
import { formationOf, kickoffSpot, styleOf } from '../formations.js';

const G = 17.5;
const BOUNCE = -0.48;
const FRICTION = 0.92;
const BASE_SPEED = 7.1;
const SPRINT = 1.24;
const CONTROL_R = 1.05;


const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const len = (x, z) => Math.sqrt(x * x + z * z);
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  const t = clamp(((px - ax) * dx + (pz - az) * dz) / l2, 0, 1);
  return len(px - (ax + t * dx), pz - (az + t * dz));
}

export class Sim {
  constructor({ teams, diff, userTeam = 0, mode = 'manager', userIdx = 9, matchSeconds = 90, rng = Math.random, onEvent = () => {}, twoPlayer = false }) {
    // שני שחקנים על אותו מכשיר: לכל קבוצה יש שחקן נשלט משלה
    this.ctrl = [null, null];
    this.two = !!twoPlayer;
    this.humanTeams = this.two ? [0, 1] : [userTeam];
    this.switchCds = [0, 0];
    this.teams = teams;
    this.diff = diff;
    this.userTeam = userTeam;
    this.mode = mode;
    this.rng = rng;
    this.onEvent = onEvent;
    this.matchSeconds = matchSeconds;
    this.clock = 0;
    // שעון המשחק בדקות: 45 לכל מחצית ועוד תוספת זמן. rate ממיר שניות אמיתיות לדקות
    this.rate = 90 / matchSeconds;
    this.min = 0;
    this.added = [null, null];
    this.stoppage = [0, 0];
    this.h2 = false;
    this.half = 1;
    this.score = [0, 0];
    this.state = 'kickoff';
    this.stateT = 0;
    this.tactics = { pressure: 1, line: 0, style: 'balanced' }; // של קבוצת המשתמש
    this.subsUsed = 0;
    this.ball = { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, lastTeam: 0, lastKicker: null, lastPasser: null, passTarget: null, shot: null, noTouch: null, noTouchT: 0, rot: 0 };
    this.players = [];
    this.forms = teams.map((tm) => formationOf(tm.formation));
    teams.forEach((tm, ti) => {
      tm.players.forEach((d, i) => {
        this.players.push(this.makeEntity(d, ti, i));
      });
    });
    this.controlled = mode === 'player' ? this.players.find((p) => p.team === userTeam && p.data.isUser) || this.players[userIdx] : this.players[userIdx];
    if (this.two) this.ctrl[1] = this.players.find((p) => p.team === 1 && p.slot === userIdx) || this.players.find((p) => p.team === 1 && !p.isGK);
    this.fixedControl = mode === 'player';
    this.requestPass = 0;
    this.switchCd = 0;
    this.restart = null;
    this.goalInfo = null;
    this._on = null;
    this.cards = [];
    this.fouls = [0, 0];
    this.stats = this.players.map(() => ({ goals: 0, assists: 0, shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, saves: 0 }));
    this.possTime = [0, 0];
    this.outStamina = {}; this.outInjured = {}; this.aiSubs = 0; this.injuries = [];
    this.kickoff(0);
  }

  makeEntity(d, team, slot) {
    return {
      data: d, team, slot, pos: d.pos, isGK: d.pos === 'GK',
      x: 0, z: 0, vx: 0, vz: 0, heading: team === 0 ? Math.PI / 2 : -Math.PI / 2, speed: 0, turn: 0,
      stamina: d.stamina ?? 100, sprinting: false,
      act: null, actT: 0, stun: 0, skillT: 0, kickCd: 0, decideT: Math.random() * 0.3, holdT: 0,
      dive: null, celebrate: null, emote: null, id: team * 11 + slot,
      role: this.forms[team].role[slot], anchor: this.forms[team].anchor === slot, wide: this.forms[team].wide.includes(slot), taker: this.forms[team].taker === slot,
    };
  }

  dir(team) { return team === 0 ? 1 : -1; }
  stat(p, i) { return p.data.stats ? p.data.stats[i] : p.data.ovr; }
  hasStyle(p, s) { return p.data.styles && p.data.styles.includes(s); }
  emit(type, data = {}) { this.onEvent(type, data); }

  // ---------- התחלות ----------
  kickoff(team) {
    const b = this.ball;
    Object.assign(b, { x: 0, y: BALL_R, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, passTarget: null, shot: null, noTouch: null });
    for (const p of this.on) {
      const d = this.dir(p.team);
      let [u, v] = kickoffSpot(this.forms[p.team], p.slot);
      if (p.team !== team && p.role === 'A') u = -10 - (p.taker ? 0 : 2);
      p.x = u * d; p.z = v * d; p.vx = p.vz = 0; p.speed = 0;
      p.heading = d > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.act = null; p.stun = 0; p.dive = null; p.celebrate = null; p.emote = null;
    }
    const taker = this.on.find((p) => p.team === team && p.taker) || this.on.find((p) => p.team === team && !p.isGK && p.role === 'A') || this.on.find((p) => p.team === team && !p.isGK);
    taker.x = -0.9 * this.dir(team); taker.z = 0;
    b.owner = taker; b.lastTeam = team;
    this.state = 'kickoff'; this.stateT = 0;
    this.kickoffTeam = team;
    if (this.half === 2 && !this.h2) { this.h2 = true; this.min = 45; for (const p of this.players) p.stamina = Math.min(100, p.stamina + 7); }
    this.restart = null;
    if (this.humanTeams.includes(team) && !this.fixedControl) this.setControlled(taker);
  }

  setControlled(p) { if (p && this.humanTeams.includes(p.team)) this.ctrl[p.team] = p; }
  isCtrl(p) { return !!p && this.humanTeams.includes(p.team) && this.ctrl[p.team] === p; }

  beginRestart(kind, team, x, z) {
    const b = this.ball;
    Object.assign(b, { x, y: BALL_R, z, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, passTarget: null, shot: null });
    let taker;
    const mates = this.on.filter((p) => p.team === team && !p.isGK);
    if (kind === 'goalkick') taker = this.on.find((p) => p.team === team && p.isGK);
    else taker = mates.reduce((best, p) => (len(p.x - x, p.z - z) < len(best.x - x, best.z - z) ? p : best), mates[0]);
    const off = kind === 'throw' ? 0.2 : 0.8;
    taker.x = x - Math.sign(x || 1) * (kind === 'corner' ? off : 0) * (kind === 'goalkick' ? 1 : 1);
    taker.z = z + (kind === 'throw' ? Math.sign(z) * 0.4 : 0);
    if (kind === 'goalkick') taker.x = x - Math.sign(x) * 0.6;
    b.owner = taker; b.lastTeam = team;
    taker.vx = taker.vz = 0;
    this.restart = { kind, team, taker, t: 0 };
    this.state = 'restart'; this.stateT = 0;
    if (this.humanTeams.includes(team) && this.fixedControl && kind === 'freekick' && this.controlled && this.controlled.team === team && !this.controlled.isGK && len(this.controlled.x - x, this.controlled.z - z) < 14 && this.controlled !== taker) {
      const me = this.controlled; me.x = taker.x; me.z = taker.z; me.vx = me.vz = 0; taker.x -= Math.sign(x || 1) * 2.5; taker = me; b.owner = me;
    }
    this.restart = { kind, team, taker, t: 0 };
    if (this.humanTeams.includes(team) && !this.fixedControl) this.setControlled(taker);
    this.emit('restart', { kind, team, user: this.humanTeams.includes(team) && taker === (this.ctrl ? this.ctrl[team] : this.controlled) });
  }

  // ---------- צעד סימולציה ----------
  step(dt, input, input2 = null) {
    if (this.kickMode && (this.kickMode.kicked || this.kickMode.result)) { input = null; input2 = null; }
    this.stateT += dt;
    if (this.state === 'play' || this.state === 'restart' || this.state === 'kickoff') {
      if (this.state === 'play' && !this.noClock) { this.clock += dt; this.min += dt * this.rate; }
      if (this.ball.owner) this.possTime[this.ball.owner.team] += dt;
    }
    if (this.state === 'kickoff' && this.stateT > 0.9) this.state = 'play';
    if (this.state === 'restart' && this.restart) { if (this.two && this.restart.team === 1) this.asTeam(1, () => this.updateRestart(dt, input2)); else this.updateRestart(dt, input); }

    this.switchCds[0] -= dt; this.switchCds[1] -= dt;
    this.requestPass = Math.max(0, this.requestPass - dt);
    const live = this.state === 'play' || this.state === 'restart' || this.state === 'kickoff';
    for (const p of this.on) {
      p.kickCd -= dt; p.stun = Math.max(0, p.stun - dt); p.skillT = Math.max(0, p.skillT - dt);
      if (p.act) { p.actT += dt; if (p.actT > p.act.dur) { p.act = null; } }
    }
    if (live) {
      this.updateControlled(dt, input);
      if (this.two) this.asTeam(1, () => this.updateControlled(dt, input2));
      this.updateAI(dt);
    } else if (this.state === 'goal') {
      this.updateCelebration(dt);
    } else {
      for (const p of this.on) this.moveTo(p, p.x, p.z, dt, 0.4);
    }
    this.integratePlayers(dt);
    for (const p of this.players) if (p.off) this.park(p);
    this.updateBall(dt);
    if (this.kickMode) this.watchKick(dt);
    // תוספת הזמן נקבעת בדקה האחרונה של כל מחצית לפי מה שקרה בה (שערים, VAR, פציעות, חילופים)
    const hi = this.half - 1;
    if (this.state === 'play' && this.added[hi] == null && this.min >= (hi ? 89 : 44)) {
      const base = hi ? 2 : 1;
      const extra = Math.round(this.stoppage[hi] + this.rng() * 1.4);
      this.added[hi] = Math.max(base, Math.min(hi ? 8 : 5, base + extra));
      this.emit('added', { half: this.half, mins: this.added[hi] });
    }
    if (this.state === 'play' && this.half === 1 && this.added[0] != null && this.min >= 45 + this.added[0]) { this.half = 2; this.state = 'halftime'; this.stateT = 0; this.emit('half'); }
    if (this.state === 'play' && this.half === 2 && this.added[1] != null && this.min >= 90 + this.added[1]) { this.state = 'end'; this.stateT = 0; this.emit('end'); }
  }

  updateRestart(dt, input) {
    const r = this.restart;
    r.t += dt;
    const b = this.ball;
    const taker = r.taker;
    b.owner = taker;
    // שאר השחקנים מתמקמים
    const userTakes = r.team === this.userTeam && taker === this.controlled;
    const wait = userTakes ? (r.kind === 'penalty' ? 9 : r.kind === 'freekick' || r.kind === 'corner' ? 12 : 3.2) : r.kind === 'goalkick' ? 1.4 : r.kind === 'penalty' ? 2.2 : 1.1;
    if (userTakes && input && input.kickHeld) r.t = Math.min(r.t, wait - 0.5);
    if (r.kind === 'penalty') {
      this.placeForPenalty();
      if (userTakes && r.t > 0.8 && input && (input.kickReleased || input.finessePressed)) { this.restartEnd = { kind: 'penalty', t: this.clock }; this.state = 'play'; this.restart = null; return; }
      if (r.t > wait) {
        this.restartEnd = { kind: 'penalty', t: this.clock }; this.state = 'play'; this.restart = null;
        const d = this.dir(r.team);
        const side = this.rng() < 0.5 ? -1 : 1;
        this.shoot(taker, 0.78 + this.rng() * 0.15, { x: HALF_W * d, z: side * (1.6 + this.rng() * 1.6) }, false);
      }
      return;
    }
    if (r.t > 0.6 && userTakes && input && (input.passPressed || input.kickReleased || input.heightPressed)) {
      this.restartEnd = { kind: r.kind, t: this.clock };
      this.state = 'play';
      this.restart = null;
      return; // הקלט יטופל בעדכון השחקן הנשלט
    }
    if (r.t > wait) {
      this.restartEnd = { kind: r.kind, t: this.clock };
      this.state = 'play';
      this.restart = null;
      if (r.kind === 'corner') this.cross(taker);
      else { const t = this.bestPass(taker, r.kind === 'goalkick' ? 0.4 : 0); if (t) this.pass(taker, t, r.kind === 'goalkick'); else this.pass(taker, this.nearestMate(taker), false); }
    }
  }

  // ---------- שחקן נשלט ----------
  updateControlled(dt, input) {
    const c = this.controlled;
    if (!c || !input) return;
    const b = this.ball;
    if (!this.fixedControl) {
      // מעבר אוטומטי לשחקן שקיבל כדור
      if (b.owner && b.owner.team === this.userTeam && b.owner !== c && !b.owner.isGK) this.setControlled(b.owner);
      const airNear = !b.owner && b.y > 0.45 && b.y < 3.4 && len(c.x - b.x, c.z - b.z) < 2.3;
      if ((input.switchPressed || (input.passPressed && b.owner !== c && !airNear)) && !(b.owner && b.owner.team === this.userTeam)) { this.switchToNearest(); input.passPressed = false; }
      if (!b.owner || b.owner.team !== this.userTeam) {
        const dc = len(this.controlled.x - b.x, this.controlled.z - b.z);
        if (dc > 30 && this.switchCd <= 0) { this.switchToNearest(); this.switchCd = 1.6; }
      }
    } else if (input.passPressed && !(b.owner === c)) {
      this.requestPass = 1.2;
      this.emit('request');
    }
    const p = this.controlled;
    if (p.stun > 0 || (p.act && p.act.type === 'slide')) return;
    if (this.state === 'restart' && this.restart && this.restart.taker === p) {
      // מכוון לפני הבעיטה
      if (input.mx || input.mz) p.heading = Math.atan2(input.mx, input.mz);
      return;
    }
    if (this.state === 'kickoff' && b.owner === p) { /* מותר לזוז מיד */ }
    const mag = Math.min(1, len(input.mx, input.mz));
    const sprint = input.sprint && p.stamina > 4 && mag > 0.2;
    const sp = this.maxSpeed(p) * (sprint ? SPRINT * (this.hasStyle(p, 'rapid') ? 1.06 : 1) : 1) * (p.skillT > 0 ? 1.2 : 1);
    p.sprinting = sprint;
    p.tvx = (mag > 0.05 ? input.mx / Math.max(1e-6, len(input.mx, input.mz)) : 0) * sp * mag;
    p.tvz = (mag > 0.05 ? input.mz / Math.max(1e-6, len(input.mx, input.mz)) : 0) * sp * mag;
    p.userDriven = true;
    if (sprint) p.stamina = Math.max(0, p.stamina - dt * 3.2);

    const hasBall = b.owner === p;
    if (hasBall) {
      if (input.kickReleased) this.shoot(p, input.kickCharge, input.aim, true);
      else if (input.finessePressed) this.shoot(p, 0.6, input.aim, true, false, true);
      else if (input.throughPressed) { const t = this.userPassTarget(p, input); if (t) { this.pass(p, t, false, 9); this.emit('through', { p, t }); } }
      else if (input.passPressed) { const t = this.userPassTarget(p, input); if (t) this.pass(p, t, false); }
      else if (input.heightPressed) { const t = this.userPassTarget(p, input, true); if (input.aim && this.inShootingZone(p) && !t) this.shoot(p, 0.55, input.aim, true, true); else if (t) this.lob(p, t); }
      else if (input.skillPressed && p.skillT <= 0) { p.skillT = 0.55; p.act = { type: 'skill', dur: 0.5 }; p.actT = 0; this.emit('skill', { p }); }
    } else {
      // לחץ: כשמחזיקים את מקש הלחץ, השחקן רץ בעצמו אל הכדור
      if (input.pressHeld && mag < 0.3) {
        const tgt = b.owner && b.owner.team !== p.team ? b.owner : b;
        const ax = tgt.x + (tgt.vx || 0) * 0.25 - p.x, az = tgt.z + (tgt.vz || 0) * 0.25 - p.z, al = len(ax, az) || 1;
        const ps = this.maxSpeed(p) * (input.sprint && p.stamina > 4 ? SPRINT : 1.08);
        p.tvx = (ax / al) * ps; p.tvz = (az / al) * ps;
      }
      if (b.owner && b.owner.team !== p.team) this.tryTackle(p, b.owner, dt);
      if (this.tryAerial(p, input)) return;
      if (input.kickPressed && p.kickCd <= 0) this.slideTackle(p);
      if (input.heightPressed) this.tryHeader(p, true);
    }
  }

  switchToNearest() {
    const b = this.ball;
    let best = null, bd = 1e9;
    for (const p of this.on) {
      if (p.team !== this.userTeam || p.isGK || p === this.controlled) continue;
      const d = len(p.x - b.x, p.z - b.z);
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { this.controlled = best; this.emit('switch', { p: best }); }
  }

  maxSpeed(p) {
    const pac = this.stat(p, p.isGK ? 4 : 0);
    let m = BASE_SPEED * (0.84 + (pac / 100) * 0.3) * (0.78 + 0.22 * Math.min(1, p.stamina / 85));
    if (p.hurt) m *= 0.8;
    m *= p.team === this.userTeam ? this.diff.playerSpeed : this.diff.aiSpeed;
    if (p.isGK) m *= 0.92;
    return m;
  }

  // ---------- AI ----------
  updateAI(dt) {
    const b = this.ball;
    const possTeam = b.owner ? b.owner.team : null;
    this.runCheck = (this.runCheck || 0) - dt;
    if (this.runCheck <= 0 && this.state === 'play' && b.owner && this.isCtrl(b.owner)) {
      this.runCheck = 1.2;
      const team = b.owner.team, d = this.dir(team);
      if (!this.on.some((q) => q.team === team && q.runUntil > this.clock) && this.rng() < 0.6) {
        const cands = this.on.filter((q) => q.team === team && q !== b.owner && !q.isGK && (q.role === 'A' || q.wide) && (q.x - b.owner.x) * d > -6);
        const pick = cands.sort((x, y) => this.roomBehind(y) - this.roomBehind(x))[0];
        if (pick) { pick.runUntil = this.clock + 2.6; pick.runStart = this.clock; this.emit('run', { p: pick }); }
      }
    }
    // מי רודף אחרי הכדור בכל קבוצה
    const chasers = [null, null], seconds = [null, null];
    const px = b.x + b.vx * 0.35, pz = b.z + b.vz * 0.35;
    for (const team of [0, 1]) {
      let best = null, bd = 1e9, sec = null, sd = 1e9;
      for (const p of this.on) {
        if (p.team !== team || p.isGK) continue;
        if (this.fixedControl && p === this.controlled) continue;
        const d = len(p.x - px, p.z - pz);
        if (d < bd) { sec = best; sd = bd; best = p; bd = d; } else if (d < sd) { sec = p; sd = d; }
      }
      chasers[team] = best; seconds[team] = sec;
    }
    for (const p of this.on) {
      if (this.isCtrl(p) && p.userDriven) { p.userDriven = false; continue; }
      p.userDriven = false;
      if (p.stun > 0 || (p.act && p.act.type === 'slide')) { p.tvx = p.vx * 0.9; p.tvz = p.vz * 0.9; continue; }
      if (p.isGK) { this.aiKeeper(p, dt); continue; }
      if (b.owner === p) { this.aiCarrier(p, dt); continue; }
      if (this.state !== 'play') { this.aiShape(p, dt, possTeam); continue; }
      if (!b.owner) {
        if (b.passTarget === p && b.throughPt && b.leadOf === p) { this.moveTo(p, b.throughPt.x, b.throughPt.z, dt, 1.15, true); if (this.clock > b.leadUntil + 0.4) b.throughPt = null; continue; }
        if (b.passTarget === p) { this.moveTo(p, b.x + b.vx * 0.25, b.z + b.vz * 0.25, dt, 1, true); continue; }
        if (chasers[p.team] === p && !(b.passTarget && b.passTarget.team === p.team && len(b.passTarget.x - b.x, b.passTarget.z - b.z) < len(p.x - b.x, p.z - b.z))) { this.moveTo(p, px, pz, dt, 1, true); this.tryHeader(p, false); continue; }
        this.aiShape(p, dt, possTeam);
        continue;
      }
      if (b.owner.team !== p.team) {
        // הגנה: לחץ ותיקול
        const press = p.team === this.userTeam ? this.tactics.pressure : this.diff.pressure;
        const carrier = b.owner;
        const dCar = len(p.x - carrier.x, p.z - carrier.z);
        if (chasers[p.team] === p && dCar < 26 * press + 6) {
          const d = this.dir(p.team);
          // מתקרב מהצד של השער שלו
          const gx = carrier.x - d * 0.9, gz = carrier.z * 0.97;
          this.moveTo(p, gx, gz, dt, Math.min(1.1, 0.75 + press * 0.3), dCar > 4);
          this.tryTackle(p, carrier, dt);
          continue;
        }
        if (seconds[p.team] === p && dCar < 18) {
          const d = this.dir(p.team);
          const gx = carrier.x - d * 6, gz = carrier.z * 0.8;
          this.moveTo(p, gx, gz, dt, 0.9);
          this.tryTackle(p, carrier, dt);
          continue;
        }
        this.aiShape(p, dt, possTeam);
        continue;
      }
      // קבוצתי עם הכדור: תמיכה וריצות
      this.aiShape(p, dt, possTeam);
    }
  }

  shapeTarget(p, possTeam) {
    const b = this.ball;
    const d = this.dir(p.team);
    let [bu, bv] = this.forms[p.team].shape[p.slot];
    const ballU = b.x * d;
    const poss = possTeam === p.team;
    const line = p.team === this.userTeam ? this.tactics.line * 5 : 0;
    // מצב משחק: -1 הגנתי, 0 מאוזן, 1 התקפי (לקבוצה של המשתמש)
    const mental = p.team === this.userTeam ? (this.tactics.mental || 0) : 0;
    let shift = clamp(ballU * 0.6 + (poss ? 13 : -6) + line + mental * 6, -24, 38);
    let u = bu + shift;
    if (poss && p.role === 'A') u = Math.max(u + 6, ballU + 11 + Math.sin(this.clock * 0.7 + p.slot) * 5);
    // ריצה לעומק: יוצא מעבר לקו ההגנה של היריב ומבקש את הכדור
    if (poss && p.runUntil > this.clock) {
      const lastDef = Math.max(...this.on.filter((q) => q.team !== p.team && !q.isGK).map((q) => q.x * d));
      u = Math.max(u, Math.min(HALF_W - 8, lastDef - 1.2 + (this.clock - p.runStart) * 4.5));
      bv = clamp(bv, -16, 16);
    }
    if (poss && p.role === 'M') u = Math.max(u, ballU - 4 + (p.anchor ? -6 : 3));
    if (poss && p.wide) u += 6;
    if (!poss && (p.role === 'D' || p.role === 'G')) u = Math.min(u, ballU - 3);
    u = clamp(u, -56, poss ? 52 : 40);
    let v = bv * 0.88 + (b.z * d) * 0.28;
    if (poss && p.wide && p.team === this.userTeam) v += Math.sign(bv) * styleOf(this.tactics.style).wing;
    if (poss && p.role === 'A') v = bv * 0.95 + (b.z * d) * 0.15;
    v = clamp(v, -HALF_D + 2, HALF_D - 2);
    return [u * d, v * d];
  }

  aiShape(p, dt, possTeam) {
    const [tx, tz] = this.shapeTarget(p, possTeam);
    const running = p.runUntil > this.clock && possTeam === p.team;
    this.moveTo(p, tx, tz, dt, running ? 1.05 : 0.72, running);
    if (running) p.emote = 'call'; else if (p.emote === 'call') p.emote = null;
    // בקשת פס לשחקן המשתמש בקריירת שחקן
  }

  moveTo(p, tx, tz, dt, urgency = 1, sprint = false) {
    const dx = tx - p.x, dz = tz - p.z;
    const d = len(dx, dz);
    const sp = this.maxSpeed(p) * urgency * (sprint ? SPRINT : 1);
    const arrive = Math.min(1, d / 2.5);
    if (d < 0.25) { p.tvx = 0; p.tvz = 0; p.sprinting = false; return; }
    p.tvx = (dx / d) * sp * arrive; p.tvz = (dz / d) * sp * arrive;
    p.sprinting = sprint && arrive > 0.9;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - dt * 1.4);
  }

  tryTackle(p, carrier, dt) {
    if (carrier.skillT > 0) return;
    const d = len(p.x - carrier.x, p.z - carrier.z);
    if (d > 1.45 || p.kickCd > 0) return;
    const def = this.stat(p, 4), dri = this.stat(carrier, 3);
    const base = p.team === this.userTeam ? 0.55 : this.diff.tackle;
    const chance = base * (def / (def + dri)) * 0.55 * (this.hasStyle(p, 'anticipate') ? 1.25 : 1);
    if (this.rng() < chance) {
      this.ball.owner = p; this.ball.lastTeam = p.team;
      carrier.stun = 0.55; p.kickCd = 0.4;
      this.stats[p.id].tackles++;
      this.emit('tackle', { p, from: carrier });
      if (this.humanTeams.includes(p.team) && !this.fixedControl) this.setControlled(p);
    } else {
      p.kickCd = 0.22;
      if (!p.isGK && this.checkFoul(p, carrier, false)) p.kickCd = 1.2;
    }
  }

  slideTackle(p) {
    p.kickCd = 1.1;
    p.act = { type: 'slide', dur: 0.62 }; p.actT = 0;
    const h = p.heading;
    p.vx = Math.sin(h) * 12.5; p.vz = Math.cos(h) * 12.5;
    p.tvx = p.vx; p.tvz = p.vz;
    p.sliding = true; p.slideFouled = false;
    this.emit('slide', { p });
  }

  aiCarrier(p, dt) {
    const b = this.ball;
    if (this.state === 'kickoff') {
      if (this.stateT > 0.55 && !this.isCtrl(p)) { this.state = 'play'; const t = this.on.find((q) => q.team === p.team && q.anchor && q !== p) || this.nearestMate(p); this.pass(p, t, false); }
      p.tvx = p.tvz = 0;
      return;
    }
    if (this.state === 'restart') { p.tvx = p.tvz = 0; return; }
    // שחקן המשתמש עם הכדור (אם המשתמש לא נגע) ממשיך ב-AI רק כשאינו נשלט
    const d = this.dir(p.team);
    const gx = HALF_W * d;
    const distGoal = len(gx - p.x, p.z);
    p.decideT -= dt;
    // מסירה לשחקן המשתמש שביקש
    if (this.fixedControl && p.team === this.userTeam && this.requestPass > 0 && this.controlled !== p) {
      this.requestPass = 0;
      this.pass(p, this.controlled, len(this.controlled.x - p.x, this.controlled.z - p.z) > 26);
      return;
    }
    let nearOpp = 1e9, ahead = 1e9;
    for (const q of this.on) {
      if (q.team === p.team) continue;
      const dx = q.x - p.x, dz = q.z - p.z; const dd = len(dx, dz);
      nearOpp = Math.min(nearOpp, dd);
      if ((dx * d) / (dd || 1) > 0.45) ahead = Math.min(ahead, dd);
    }
    if (p.decideT <= 0) {
      p.decideT = 0.25 + this.rng() * 0.25;
      const angleOk = Math.abs(p.z) < 24;
      const shootP = distGoal < 13 ? 0.85 : distGoal < 21 ? 0.5 : distGoal < 30 ? (ahead > 6 ? 0.14 : 0.24) : distGoal < 36 && ahead > 8 ? 0.07 : 0;
      if (angleOk && this.rng() < shootP) { this.shoot(p, 0.5 + this.rng() * 0.4, null, false); return; }
      if (this.fixedControl && p.team === this.userTeam && this.rng() < 0.22 && this.controlled !== p) {
        const c = this.controlled; const lane = this.laneOpen(p, c);
        if (lane > 2 && (c.x - p.x) * d > -5) { this.pass(p, c, false); return; }
      }
      const pressured = nearOpp < 2.8;
      const space = ahead > 7;
      const st = p.team === this.userTeam ? styleOf(this.tactics.style) : styleOf('balanced');
      let passP = (pressured ? 0.38 : space ? 0.03 : 0.12) * st.keep;
      if ((p.role === 'D' || p.role === 'G') && p.x * d < -20) passP += 0.25; // מגינים מוסרים מהר יותר
      if (!pressured && this.rng() < 0.12 * st.direct) {
        const runner = this.on.filter((q) => q.team === p.team && q.role === 'A' && (q.x - p.x) * d > 4 && (q.x - p.x) * d < 34 && q.x * d < HALF_W - 14)
          .map((q) => ({ q, room: this.roomBehind(q) })).filter((o) => o.room > 7).sort((a, b) => b.room - a.room)[0];
        if (runner) { this.pass(p, runner.q, false, Math.min(9, runner.room - 2)); this.emit('through', { p }); return; }
      }
      if (this.rng() < passP) {
        const t = this.bestPass(p, pressured ? -0.2 : 0.25);
        if (t) { const far = len(t.x - p.x, t.z - p.z) > 30; this.pass(p, t, far && this.rng() < 0.55); return; }
      }
      // הגעה לקו הרוחב: הגבהה
      if (Math.abs(p.z) > 20 && (p.x * d) > 40 && this.rng() < 0.55) { this.cross(p); return; }
      if (pressured && this.rng() < 0.35 && p.skillT <= 0) { p.skillT = 0.5; p.act = { type: 'skill', dur: 0.5 }; p.actT = 0; this.emit('skill', { p }); }
    }
    // כדרור לכיוון השער עם התחמקות
    let tx = gx - p.x, tz = (Math.abs(p.z) > 14 ? -p.z * 0.35 : -p.z * 0.1);
    let l = len(tx, tz); tx /= l; tz /= l;
    for (const q of this.on) {
      if (q.team === p.team) continue;
      const dx = p.x - q.x, dz = p.z - q.z; const dd = len(dx, dz);
      if (dd < 6 && dd > 0.01) { tx += (dx / dd) * (6 - dd) * 0.22; tz += (dz / dd) * (6 - dd) * 0.35; }
    }
    if (Math.abs(p.z) > HALF_D - 4) tz -= Math.sign(p.z) * 0.8;
    l = len(tx, tz) || 1;
    const sp = this.maxSpeed(p) * (nearOpp < 7 ? 1.0 : 0.9) * (p.skillT > 0 ? 1.2 : 1);
    p.tvx = (tx / l) * sp; p.tvz = (tz / l) * sp;
  }

  roomBehind(q) {
    // כמה מרחב יש לרץ מאחורי קו ההגנה
    const d = this.dir(q.team);
    let m = 1e9;
    for (const o of this.on) {
      if (o.team === q.team) continue;
      const du = (o.x - q.x) * d;
      if (du > -1 && Math.abs(o.z - q.z) < 9) m = Math.min(m, du);
    }
    return Math.min(m, HALF_W - q.x * d);
  }

  laneOpen(a, t) {
    let m = 1e9;
    for (const q of this.on) if (q.team !== a.team) m = Math.min(m, segDist(q.x, q.z, a.x, a.z, t.x, t.z));
    return m;
  }

  bestPass(p, minProgress = 0) {
    const d = this.dir(p.team);
    let best = null, bs = -1e9;
    for (const t of this.on) {
      if (t.team !== p.team || t === p) continue;
      const dist = len(t.x - p.x, t.z - p.z);
      if (dist < 6 || dist > 48) continue;
      const prog = ((t.x - p.x) * d) / 30;
      if (prog < minProgress - 0.6 && !t.isGK) continue;
      const lane = this.laneOpen(p, t);
      let open = 1e9;
      for (const q of this.on) if (q.team !== p.team) open = Math.min(open, len(q.x - t.x, q.z - t.z));
      let s = prog * 2.4 + Math.min(lane, 6) * 0.5 + Math.min(open, 8) * 0.35 - dist / 45 + this.rng() * 0.5;
      if (lane < 1.6) s -= 4;
      if (t.isGK) s -= 2.5;
      if (this.fixedControl && t === this.controlled) s += 0.8;
      if (s > bs) { bs = s; best = t; }
    }
    return bs > -2 ? best : null;
  }

  nearestMate(p) {
    let best = null, bd = 1e9;
    for (const t of this.on) { if (t.team !== p.team || t === p) continue; const dd = len(t.x - p.x, t.z - p.z); if (dd < bd) { bd = dd; best = t; } }
    return best;
  }

  userPassTarget(p, input, lofted = false) {
    let dx = input.mx, dz = input.mz;
    if (input.aim) { dx = input.aim.x - p.x; dz = input.aim.z - p.z; }
    if (!dx && !dz) { dx = Math.sin(p.heading); dz = Math.cos(p.heading); }
    const l = len(dx, dz) || 1; dx /= l; dz /= l;
    let best = null, bs = -1e9;
    for (const t of this.on) {
      if (t.team !== p.team || t === p) continue;
      const vx = t.x - p.x, vz = t.z - p.z; const dist = len(vx, vz) || 1;
      const cos = (vx * dx + vz * dz) / dist;
      if (cos < 0.35) continue;
      const s = cos * 3 - dist / (lofted ? 70 : 38) + Math.min(this.laneOpen(p, t), 5) * 0.15 - (t.isGK ? 3 : 0);
      if (s > bs) { bs = s; best = t; }
    }
    return best;
  }

  inShootingZone(p) { const d = this.dir(p.team); return p.x * d > 30 && Math.abs(p.z) < 26; }

  release(p) {
    const b = this.ball;
    b.owner = null; b.lastTeam = p.team; b.lastKicker = p;
    b.noTouch = p; b.noTouchT = 0.28;
    p.kickCd = 0.3;
  }

  pass(p, t, lofted, through = 0) {
    if (!t) return;
    const b = this.ball;
    const dist = len(t.x - p.x, t.z - p.z) + through;
    const incisive = this.hasStyle(p, 'incisive') ? 1.12 : 1;
    let speed = clamp(11 + dist * 0.5, 12, 28) * incisive;
    if (lofted) speed = clamp(12 + dist * 0.28, 14, 25);
    const lead = dist / speed;
    const dT = this.dir(p.team);
    let tx = t.x + t.vx * lead * 0.9 + dT * through, tz = t.z + t.vz * lead * 0.9;
    tz = clamp(tz, -HALF_D + 1, HALF_D - 1); tx = clamp(tx, -HALF_W + 1, HALF_W - 1);
    const acc = (this.stat(p, 2) / 100);
    const err = (1 - acc) * 0.12 * (this.rng() - 0.5) * 2;
    let dx = tx - p.x, dz = tz - p.z; const l = len(dx, dz) || 1; dx /= l; dz /= l;
    const c = Math.cos(err), s = Math.sin(err);
    const ndx = dx * c - dz * s, ndz = dx * s + dz * c;
    this.release(p);
    b.x = p.x + ndx * 0.6; b.z = p.z + ndz * 0.6; b.y = BALL_R;
    b.vx = ndx * speed; b.vz = ndz * speed;
    b.vy = lofted ? (G * (l / speed)) / 2 : 0.6;
    b.spin = 0; b.shot = null;
    b.passTarget = t; b.lastPasser = p; b.lastPassT = this.clock; b.passPending = p;
    this.offCheck = t.id != null && t.team === p.team ? this.offsideCheck(p, t) : null;
    // כדור עומק: המקבל רץ אל הנקודה שאליה הכדור הולך, ולא עוצר אותו מוקדם מדי
    if (through > 0) { b.throughPt = { x: tx, z: tz }; b.leadOf = t; b.leadUntil = this.clock + (len(t.x - p.x, t.z - p.z) / speed) * 0.85; }
    else { b.throughPt = null; b.leadOf = null; }
    p.act = { type: 'pass', dur: 0.32, left: this.rng() < 0.3 }; p.actT = 0;
    p.heading = Math.atan2(ndx, ndz);
    this.stats[p.id].passes++;
    this.emit('pass', { p, t, lofted });
    if (t.team === this.userTeam && !this.fixedControl && !this.two) this.pendingSwitch = t;
  }

  lob(p, t) { this.pass(p, t, true); }

  // ---------- נבדל ----------
  // לפי החוק: השחקן בחצי של היריבה, לפני הכדור ולפני השחקן האחרון-לפני-אחרון של ההגנה ברגע המסירה.
  // אין נבדל מזריקת חוץ, מבעיטת שער ומקרן.
  offsideCheck(p, t) {
    const re = this.restartEnd;
    if (re && this.clock - re.t < 0.6 && ['throw', 'goalkick', 'corner'].includes(re.kind)) return null;
    const d = this.dir(p.team);
    const defs = this.on.filter((q) => q.team !== p.team).map((q) => q.x * d).sort((a, b) => b - a);
    const second = defs[1] ?? -HALF_W;
    const line = Math.max(second, p.x * d, 0);
    const margin = t.x * d - line;
    return { team: p.team, recv: t, passer: p, offside: margin > 0.15, margin, lineX: line * d, recvX: t.x, recvZ: t.z, t: this.clock };
  }

  cross(p) {
    const d = this.dir(p.team);
    const mates = this.on.filter((q) => q.team === p.team && q !== p && !q.isGK && q.x * d > 30);
    const t = mates.sort((a, b) => Math.abs(a.z) - Math.abs(b.z))[0];
    if (t) this.pass(p, t, true);
    else { const tgt = { x: (HALF_W - 9) * d, z: 0, vx: 0, vz: 0, team: p.team }; this.pass(p, tgt, true); this.ball.passTarget = null; }
  }

  shoot(p, power = 0.7, aim = null, isUser = false, chip = false, finesseShot = false) {
    const b = this.ball;
    const d = this.dir(p.team);
    const gx = HALF_W * d;
    power = clamp(power, 0.15, 1);
    let tz, ty;
    if (aim) {
      // הקרנת כיוון העכבר/ג׳ויסטיק אל קו השער
      let dx = aim.x - p.x, dz = aim.z - p.z;
      if (dx * d <= 0.5) { dx = d; }
      const t = (gx - p.x) / dx;
      tz = p.z + dz * t;
      tz = clamp(tz, -GOAL_HALF - 3, GOAL_HALF + 3);
    } else {
      const acc = p.team === this.userTeam ? 0.74 : this.diff.shotAcc;
      const side = this.rng() < 0.5 ? -1 : 1;
      tz = side * (GOAL_HALF - 1.0 - this.rng() * 3.0) + (this.rng() - 0.5) * (1 - acc) * 24;
      this._aiAcc = acc;
    }
    const sho = this.stat(p, 1) / 100;
    const noise = (1 - sho) * (isUser ? 2.2 : 3.2) * (finesseShot ? 0.6 : 1) * (this.rng() - 0.5) * 2;
    tz += noise;
    ty = chip ? 2.6 : 0.6 + power * 2.2 + (this.rng() - 0.3) * (1 - sho) * 2.5 + (aim ? 0 : (this.rng() - 0.4) * (1 - (this._aiAcc || 0.7)) * 5);
    if (power > 0.93) ty += 1.4 + this.rng() * 1.6;
    const speed = chip ? 15 : (16 + power * 22) * (this.hasStyle(p, 'power') ? 1.08 : 1);
    const dx = gx - p.x, dz = tz - p.z; const dist = len(dx, dz);
    const tt = dist / speed;
    if (finesseShot) ty = Math.min(ty, 1.9);
    const finesse = (this.hasStyle(p, 'finesse') || finesseShot) && !chip;
    let spin = 0, offZ = 0;
    if (finesse) {
      spin = (tz > p.z ? -1 : 1) * (finesseShot ? 1.8 : 1.4);
      if (finesseShot) {
        // מכוונים מראש כך שהסיבוב יחזיר את הכדור בדיוק לנקודה שנבחרה
        let aimZ = tz;
        for (let it = 0; it < 3; it++) { const endZ = this.curlEnd(p.x, p.z, gx, aimZ, speed, spin); aimZ += tz - endZ; }
        offZ = aimZ - tz;
      } else offZ = -spin * 0.45 * speed * 0.06 * tt * tt * 0.5 * 10;
    }
    const nz = dz + offZ; const nl = len(dx, nz);
    this.release(p);
    b.x = p.x + (dx / nl) * 0.6; b.z = p.z + (nz / nl) * 0.6; b.y = BALL_R + 0.05;
    b.vx = (dx / nl) * speed; b.vz = (nz / nl) * speed;
    b.vy = (ty - BALL_R) / tt + 0.5 * G * tt;
    b.vy = Math.min(b.vy, chip ? 14 : 11);
    b.spin = spin;
    b.passTarget = null;
    b.shot = { by: p, team: p.team, t: this.clock, speed };
    p.act = { type: 'kick', dur: 0.42, left: this.rng() < 0.25 }; p.actT = 0;
    p.heading = Math.atan2(dx, dz);
    this.stats[p.id].shots++;
    this.emit('shot', { p, power, finesse: finesseShot });
    this.planSave(p.team === 0 ? 1 : 0);
  }

  // היכן כדור עם סיבוב יחצה את קו השער, באותה פיזיקה של תנועת הכדור
  curlEnd(x0, z0, gx, aimZ, speed, spin) {
    const dx = gx - x0, dz = aimZ - z0, l = len(dx, dz) || 1;
    let x = x0, z = z0, vx = (dx / l) * speed, vz = (dz / l) * speed, sp = spin;
    const h = 1 / 180;
    for (let i = 0; i < 900; i++) {
      const v = len(vx, vz) || 1;
      const ax = -vz / v * sp * v * 0.06, az = vx / v * sp * v * 0.06;
      vx += ax * h; vz += az * h; sp *= Math.pow(0.6, h);
      x += vx * h; z += vz * h;
      if ((gx > 0 && x >= gx) || (gx < 0 && x <= gx)) break;
    }
    return z;
  }

  // כדור באוויר ליד השחקן שלך: בעיטה = וולה, נגיחה או מספרת לשער; מסירה = מסירה באוויר; תרגיל = מספרת
  tryAerial(p, input) {
    const b = this.ball;
    if (b.owner || p.kickCd > 0 || b.y < 0.45) return false;
    const want = input.kickPressed || input.kickReleased || input.passPressed || input.skillPressed;
    if (!want) return false;
    const d = len(p.x - b.x, p.z - b.z);
    if (d > 2.3 || b.y > 3.4) return false;
    const dirT = this.dir(p.team);
    const aim = input.aim || { x: HALF_W * dirT, z: clamp(b.z * 0.3 + (this.rng() - 0.5) * 6, -3.2, 3.2) };
    p.heading = Math.atan2(b.x - p.x, b.z - p.z);
    if (input.passPressed) {
      const t = this.userPassTarget ? this.userPassTarget(p, input, false) : null;
      const m = t || this.bestPass(p, 0.1) || this.nearestMate(p);
      this.release(p);
      const tx = m ? m.x : p.x + dirT * 18, tz = m ? m.z : p.z;
      const dx = tx - b.x, dz = tz - b.z, l = len(dx, dz) || 1;
      b.vx = (dx / l) * 16; b.vz = (dz / l) * 16; b.vy = b.y > 1.4 ? 3.5 : 2; b.passTarget = m; b.shot = null;
      b.lastKicker = p; b.lastTeam = p.team; b.lastPasser = p; b.lastPassT = this.clock;
      p.act = { type: b.y > 1.4 ? 'header' : 'kick', dur: 0.5, h: 0.8 }; p.actT = 0; p.kickCd = 0.5;
      this.emit(b.y > 1.4 ? 'header' : 'pass', { p });
      return true;
    }
    const kind = input.skillPressed && b.y > 1.1 ? 'bicycle' : b.y >= 2.15 ? 'bicycle' : b.y >= 1.35 ? 'header' : 'volley';
    const power = kind === 'volley' ? 0.62 + Math.min(0.3, (input.kickCharge || 0.5) * 0.35) : kind === 'bicycle' ? 0.85 : 0.62;
    this.shoot(p, power, aim, true);
    b.lastKicker = p; b.lastTeam = p.team;
    if (kind === 'header') b.vy = Math.min(b.vy, 2.5);
    if (kind === 'bicycle') b.vy = Math.min(b.vy, 4);
    p.act = kind === 'volley' ? { type: 'kick', dur: 0.45, volley: true } : { type: kind, dur: 0.6, h: 1 };
    p.actT = 0; p.kickCd = 0.6;
    this.emit(kind, { p });
    return true;
  }

  tryHeader(p, isUser) {
    const b = this.ball;
    if (b.owner || p.kickCd > 0) return;
    const d = len(p.x - b.x, p.z - b.z);
    if (isUser && d > 3.2) { p.act = { type: 'header', dur: 0.55, h: 0.6 }; p.actT = 0; p.kickCd = 0.6; return; }
    if (d > 1.6 || b.y < 1.5 || b.y > 3.6) return;
    if (!isUser && this.rng() > 0.35) return;
    const dirT = this.dir(p.team);
    const attacking = p.x * dirT > 38 && Math.abs(p.z) < 18;
    const bicycle = isUser && b.y > 2.4 && this.rng() < 0.5;
    p.act = { type: bicycle ? 'bicycle' : 'header', dur: 0.6, h: 1 }; p.actT = 0;
    if (attacking) {
      this.shoot(p, bicycle ? 0.85 : 0.6, isUser ? { x: HALF_W * dirT, z: (this.rng() - 0.5) * 7 } : null, isUser);
      b.vy = Math.min(b.vy, bicycle ? 4 : 2.5);
      this.emit(bicycle ? 'bicycle' : 'header', { p });
    } else {
      const t = this.bestPass(p, 0.1) || this.nearestMate(p);
      this.release(p);
      const tx = t ? t.x : p.x + dirT * 20, tz = t ? t.z : p.z;
      const dx = tx - b.x, dz = tz - b.z; const l = len(dx, dz) || 1;
      b.vx = (dx / l) * 15; b.vz = (dz / l) * 15; b.vy = 5; b.passTarget = t; b.shot = null;
      this.emit('header', { p });
    }
  }

  // ---------- שוער ----------
  planSave(gkTeam) {
    const gk = this.on.find((p) => p.team === gkTeam && p.isGK);
    const b = this.ball;
    const gx = -HALF_W * this.dir(gkTeam);
    if (!gk || Math.sign(b.vx) !== Math.sign(gx)) return;
    const tc = (gx - b.x) / b.vx;
    if (tc <= 0) return;
    const zc = b.z + b.vz * tc;
    const yc = b.y + b.vy * tc - 0.5 * G * tc * tc;
    const onTarget = Math.abs(zc) < GOAL_HALF && yc < GOAL_H && yc > -1;
    if (onTarget && b.shot) this.stats[b.shot.by.id].onTarget++;
    if (!onTarget) { gk.dive = null; b.shot && (b.shot.onTarget = false); return; }
    b.shot.onTarget = true;
    const isUserGK = gkTeam === this.userTeam;
    const reach = (isUserGK ? 3.55 : this.diff.gkReach) * (this.hasStyle(gk, 'footwork') ? 1.08 : 1);
    const gks = isUserGK ? 10.6 : this.diff.gkSpeed;
    const lateral = Math.abs(zc - gk.z);
    const canReach = lateral <= reach + gks * tc * 0.4;
    let pSave = (isUserGK ? 0.7 : this.diff.gkSave) * (0.97 + (gk.data.ovr - 75) / 80);
    pSave *= 1 - clamp((b.shot.speed - 24) / 60, 0, 0.3);
    pSave *= 1 - clamp(lateral / (reach * 3.6), 0, 0.45);
    if (yc > GOAL_H - 0.6 && lateral > 3) pSave *= 0.6;
    const success = canReach && this.rng() < pSave;
    gk.dive = { z: clamp(zc, -GOAL_HALF, GOAL_HALF), y: yc, t: tc, success, started: false, dir: Math.sign(zc - gk.z) || 1, lateral };
  }

  aiKeeper(p, dt) {
    const b = this.ball;
    const d = this.dir(p.team);
    const lineX = -HALF_W * d + d * 1.3;
    if (b.owner === p) {
      p.holdT += dt;
      p.tvx = p.tvz = 0;
      if (p.holdT > 1.1 && this.state === 'play') {
        p.holdT = 0;
        const t = this.bestPass(p, -1) || this.nearestMate(p);
        p.act = { type: 'throw', dur: 0.4 }; p.actT = 0;
        this.pass(p, t, len(t.x - p.x, t.z - p.z) > 28);
      }
      return;
    }
    p.holdT = 0;
    if (p.dive) {
      const dv = p.dive;
      dv.t -= dt;
      if (!dv.started && dv.t < 0.42) {
        dv.started = true;
        if (dv.lateral > 1.2) { p.act = { type: 'dive', dur: 0.9, dir: -dv.dir * d, h: clamp(dv.y * 0.35, 0.2, 0.9) }; p.actT = 0; }
        else { p.act = { type: 'catch', dur: 0.6 }; p.actT = 0; }
      }
      if (dv.started) {
        const goalZ = dv.success ? dv.z : dv.z - dv.dir * (1.0 + this.rng() * 0.3);
        const sp = (p.team === this.userTeam ? 10.6 : this.diff.gkSpeed) * 1.4;
        const dz = goalZ - p.z;
        p.tvz = clamp(dz * 8, -sp, sp); p.tvx = (lineX - p.x) * 4;
      } else this.moveTo(p, lineX, clamp(b.z * 0.4, -GOAL_HALF + 1, GOAL_HALF - 1), dt, 1);
      // מגע עם הכדור
      if (dv.success && Math.abs(b.x - p.x) < 1.4 && Math.abs(b.z - p.z) < 1.8 && b.y < 3.6 && !b.owner) {
        this.keeperSave(p, dv);
      }
      if (dv.t < -0.6) p.dive = null;
      return;
    }
    // יציאה לכדור חופשי ברחבה
    const inBox = b.x * d < -HALF_W + 18 && Math.abs(b.z) < 18;
    if (!b.owner && inBox && (!b.passTarget || b.passTarget.team !== p.team) && len(b.x - p.x, b.z - p.z) < 12 && b.y < 2.6) {
      this.moveTo(p, b.x, b.z, dt, 1.1, true);
      if (len(b.x - p.x, b.z - p.z) < 1.4) { b.owner = p; b.lastTeam = p.team; Object.assign(b, { vx: 0, vy: 0, vz: 0, passTarget: null, shot: null }); this.emit('claim', { p }); }
      return;
    }
    // מעקב אחרי הכדור על קו השער
    const advance = b.owner && b.owner.team !== p.team ? clamp(10 - len(b.x - lineX, b.z) * 0.12, 0, 6) : 0;
    const tz = clamp(b.z * 0.32, -GOAL_HALF + 0.8, GOAL_HALF - 0.8);
    this.moveTo(p, lineX + d * advance, tz, dt, 0.9);
  }

  keeperSave(p, dv) {
    const b = this.ball;
    const catchIt = b.shot && b.shot.speed < 27 && this.rng() < 0.62;
    if (catchIt) {
      b.owner = p; b.lastTeam = p.team; Object.assign(b, { vx: 0, vy: 0, vz: 0, spin: 0 });
      this.emit('save', { p, caught: true });
    } else {
      const d = this.dir(p.team);
      b.vx = Math.abs(b.vx) * 0.35 * d + d * 3; b.vz = (this.rng() - 0.5) * 18 + Math.sign(b.z || 1) * 6; b.vy = 4 + this.rng() * 4;
      b.lastTeam = p.team; b.noTouch = p; b.noTouchT = 0.4;
      this.emit('save', { p, caught: false });
    }
    if (b.shot) this.stats[p.id].saves++;
    b.shot = null; b.passTarget = null;
    p.dive = null;
  }

  // ---------- תנועה ----------
  integratePlayers(dt) {
    for (const p of this.on) {
      if (p.tvx === undefined) { p.tvx = 0; p.tvz = 0; }
      const accel = p.act && p.act.type === 'slide' ? 1.6 : p.isGK && p.dive ? 16 : 7.5;
      const k = Math.min(1, dt * accel);
      p.vx += (p.tvx - p.vx) * k; p.vz += (p.tvz - p.vz) * k;
      if (p.act && p.act.type === 'slide') { p.vx *= Math.pow(0.2, dt); p.vz *= Math.pow(0.2, dt); this.slideContact(p); }
      p.x += p.vx * dt; p.z += p.vz * dt;
      p.x = clamp(p.x, -HALF_W - 6, HALF_W + 6); p.z = clamp(p.z, -HALF_D - 4, HALF_D + 4);
      const sp = len(p.vx, p.vz);
      p.speed = sp;
      if (sp > 0.6 && !(p.act && /slide|dive/.test(p.act.type))) {
        const h = Math.atan2(p.vx, p.vz);
        let dh = h - p.heading; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
        p.turn = dh / Math.max(dt, 1e-3) * 0.05;
        p.heading += dh * Math.min(1, dt * 11);
      } else p.turn *= 0.8;
      if (this.state === 'play') {
        // עייפות: כל שחקן מתעייף לאורך המשחק לפי כמה שהוא רץ ולפי הפיזיות שלו
        const phy = this.stat(p, p.isGK ? 5 : 5);
        const run = sp / BASE_SPEED;
        const drain = dt * this.rate * (p.isGK ? 0.08 : 0.17 + 0.3 * run) * (1.3 - phy / 200);
        p.stamina = Math.max(0, p.stamina - drain + (sp < 1.2 && !p.sprinting ? dt * this.rate * 0.06 : 0));
        // שחקן גמור מעייפות שממשיך לרוץ חזק עלול להיפצע
        if (p.stamina < 22 && run > 0.8 && !p.hurt && this.rng() < dt * 0.006) this.injure(p, 'fatigue');
      }
    }
    // הפרדה בין שחקנים
    for (let i = 0; i < this.on.length; i++) for (let j = i + 1; j < this.on.length; j++) {
      const a = this.on[i], c = this.on[j];
      const dx = c.x - a.x, dz = c.z - a.z; const d = len(dx, dz);
      if (d < 0.95 && d > 0.001) { const push = (0.95 - d) * 0.5; a.x -= (dx / d) * push; a.z -= (dz / d) * push; c.x += (dx / d) * push; c.z += (dz / d) * push; }
    }
  }

  slideContact(p) {
    const b = this.ball;
    if (b.y > 1.2) return;
    const d = len(b.x - p.x, b.z - p.z);
    if (d > 1.5) return;
    if (b.owner && b.owner.team !== p.team) {
      const carrier = b.owner;
      if (this.rng() < (p.team === this.userTeam ? 0.82 : this.diff.tackle)) {
        carrier.stun = 0.9; carrier.act = { type: 'stumble', dur: 0.6 }; carrier.actT = 0;
        b.owner = null; b.lastTeam = p.team;
        b.vx = p.vx * 0.8 + (this.rng() - 0.5) * 3; b.vz = p.vz * 0.8 + (this.rng() - 0.5) * 3; b.vy = 1;
        b.noTouch = carrier; b.noTouchT = 0.6;
        this.stats[p.id].tackles++;
        this.emit('tackle', { p, from: carrier, slide: true });
      } else if (!p.slideFouled) { p.slideFouled = true; this.checkFoul(p, carrier, true); }
    } else if (!b.owner) {
      b.vx = p.vx * 1.1; b.vz = p.vz * 1.1; b.vy = 0.5; b.lastTeam = p.team; b.noTouch = p; b.noTouchT = 0.3;
    }
  }

  // ---------- כדור ----------
  updateBall(dt) {
    const b = this.ball;
    if (b.noTouchT > 0) { b.noTouchT -= dt; if (b.noTouchT <= 0) b.noTouch = null; }
    if (b.owner) {
      const p = b.owner;
      const touch = p.isGK ? 0 : 0.85 + (p.sprinting ? 0.5 : 0) + Math.abs(Math.sin(this.clock * 9 + p.id)) * 0.25 * Math.min(1, p.speed / 6);
      const hx = Math.sin(p.heading), hz = Math.cos(p.heading);
      const tx = p.x + hx * touch, tz = p.z + hz * touch;
      const ty = p.isGK ? 1.3 : BALL_R;
      const k = Math.min(1, dt * 18);
      b.vx = (tx - b.x) / Math.max(dt, 1e-3) * k; b.vz = (tz - b.z) / Math.max(dt, 1e-3) * k;
      b.x += (tx - b.x) * k; b.z += (tz - b.z) * k; b.y += (ty - b.y) * k; b.vy = 0;
      b.rot += p.speed * dt / BALL_R;
      this.checkBounds(dt);
      return;
    }
    const sub = 3;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      if (b.y > BALL_R + 0.01 || b.vy > 0) b.vy -= G * h;
      // אפקט מגנוס
      if (b.spin) {
        const sp = len(b.vx, b.vz) || 1;
        const ax = -b.vz / sp * b.spin * sp * 0.06, az = b.vx / sp * b.spin * sp * 0.06;
        b.vx += ax * h; b.vz += az * h;
        b.spin *= Math.pow(0.6, h);
      }
      if (this.pitch && this.pitch.wind && b.y > 0.6) b.vz += this.pitch.wind * Math.min(1, b.y / 3) * h;
      const px = b.x;
      b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
      if (b.y < BALL_R) {
        b.y = BALL_R;
        if (b.vy < -1.6) { b.vy *= this.pitch ? this.pitch.bounce : BOUNCE; this.emit('bounce'); } else b.vy = 0;
        const f = Math.pow(this.pitch ? this.pitch.friction : FRICTION, h * 8);
        b.vx *= f; b.vz *= f;
      } else { const f = Math.pow(0.995, h * 60); b.vx *= f; b.vz *= f; }
      if (this.collideGoal(px)) break;
    }
    b.rot += len(b.vx, b.vz) * dt / BALL_R;
    if (len(b.vx, b.vz) < 0.05 && b.y <= BALL_R + 0.01) { b.vx = b.vz = 0; }
    if (this.state === 'goal' || this.state === 'end' || this.state === 'halftime') return;
    this.checkBounds(dt);
    this.checkPossession();
  }

  collideGoal(prevX) {
    const b = this.ball;
    const r = BALL_R, pr = 0.11;
    for (const s of [-1, 1]) {
      const gx = s * HALF_W;
      // עמודים
      for (const pz of [-GOAL_HALF, GOAL_HALF]) {
        const dx = b.x - gx, dz = b.z - pz; const d = len(dx, dz);
        if (d < r + pr && b.y < GOAL_H + r) {
          const nx = dx / d, nz = dz / d; const vn = b.vx * nx + b.vz * nz;
          if (vn < 0) { b.vx -= 1.75 * vn * nx; b.vz -= 1.75 * vn * nz; b.x = gx + nx * (r + pr + 0.01); b.z = pz + nz * (r + pr + 0.01); this.onPost(s); }
        }
      }
      // משקוף
      if (Math.abs(b.z) < GOAL_HALF && Math.abs(b.x - gx) < r + pr) {
        const dy = b.y - GOAL_H, dx = b.x - gx; const d = len(dx, dy);
        if (d < r + pr) { const ny = dy / d, nx = dx / d; const vn = b.vx * nx + b.vy * ny; if (vn < 0) { b.vx -= 1.7 * vn * nx; b.vy -= 1.7 * vn * ny; this.onPost(s); } }
      }
      // בתוך הרשת
      const inside = Math.abs(b.z) < GOAL_HALF - 0.05 && b.y < GOAL_H - 0.05;
      if (inside && (b.x - gx) * s > 0 && (prevX - gx) * s <= 0.02 && this.state !== 'goal') {
        this.scoreGoal(s);
        return true;
      }
      // הרשת עוצרת את הכדור תמיד, גם באימונים ובפנדלים
      if ((b.x - gx) * s > 0 && inside) {
        const back = gx + s * (NET_DEPTH - r);
        if ((b.x - back) * s > 0) { b.x = back; b.vx *= -0.2; }
        if (Math.abs(b.z) > GOAL_HALF - r) { b.z = Math.sign(b.z) * (GOAL_HALF - r); b.vz *= -0.2; }
        if (b.y > GOAL_H - r) { b.y = GOAL_H - r; b.vy *= -0.2; }
        b.vx *= 0.96; b.vz *= 0.96;
      }
    }
    return false;
  }

  onPost(s) {
    const b = this.ball;
    if (b.shot) { this.emit('post', { team: b.shot.team }); b.shot = null; }
    const gk = this.on.find((p) => p.isGK && this.dir(p.team) === -s);
    if (gk) gk.dive = null;
  }

  scoreGoal(side) {
    // side: באיזה קצה הכדור נכנס. הקבוצה שתוקפת לכיוון הזה מקבלת שער
    const team = side === 1 ? 0 : 1;
    if (this.kickMode) { this.endKick(team === this.kickMode.team ? 'goal' : 'miss'); return; }
    const vp = this.varPending; this.varPending = null;
    const review = vp && vp.team === team && this.clock - vp.t < 15 ? vp : null;
    if (review && review.offside) {
      // VAR: היה נבדל בבניית ההתקפה. השער נפסל, בעיטה חופשית להגנה
      const b0 = this.ball; Object.assign(b0, { vx: 0, vy: 0, vz: 0, shot: null, passTarget: null });
      this.varInfo = { team, side, ...review, scorer: b0.lastKicker };
      this.state = 'var'; this.stateT = 0;
      this.emit('var', this.varInfo);
      return;
    }
    this.score[team]++;
    // הפיגור הכי גדול של כל קבוצה במשחק, כדי לזהות מהפך
    if (!this.maxBehind) this.maxBehind = [0, 0];
    this.maxBehind[1 - team] = Math.max(this.maxBehind[1 - team], this.score[team] - this.score[1 - team]);
    const b = this.ball;
    const scorer = b.lastKicker && b.lastKicker.team === team ? b.lastKicker : this.on.filter((p) => p.team === team && !p.isGK).sort((a, c) => len(a.x - b.x, a.z - b.z) - len(c.x - b.x, c.z - b.z))[0];
    const own = b.lastKicker && b.lastKicker.team !== team;
    if (!own && scorer) this.stats[scorer.id].goals++;
    const passer = b.lastPasser && b.lastPasser.team === team && b.lastPasser !== scorer && this.clock - (b.lastPassT || -99) < 8 ? b.lastPasser : null;
    if (passer && !own) this.stats[passer.id].assists++;
    this.goalInfo = { team, scorer, passer, own, side, z: b.z, y: b.y, varCheck: review || null };
    this.state = 'goal'; this.stateT = 0;
    b.shot = null; b.passTarget = null;
    for (const p of this.on) { p.dive = null; p.celebrate = null; }
    if (scorer) {
      const cornerZ = Math.sign(scorer.z || 1) * (HALF_D - 3);
      scorer.celebrate = { tx: side * (HALF_W - 6), tz: cornerZ, phase: 'run' };
    }
    this.emit('goal', this.goalInfo);
  }

  // אחרי החלטת VAR שפסלה שער
  resumeAfterVar() {
    const v = this.varInfo; this.varInfo = null;
    if (!v) return;
    this.beginRestart('freekick', 1 - v.team, v.x, v.z);
  }

  updateCelebration(dt) {
    const gi = this.goalInfo;
    for (const p of this.on) {
      if (p.celebrate) {
        const c = p.celebrate;
        const d = len(c.tx - p.x, c.tz - p.z);
        if (c.phase === 'run' && d > 1.5) this.moveTo(p, c.tx, c.tz, dt, 1, true);
        else { c.phase = 'pose'; p.tvx = p.tvz = 0; p.heading = Math.atan2(-p.x * 0.2, -p.z) ; }
      } else if (gi && p.team === gi.team && gi.scorer && !p.isGK) {
        const s = gi.scorer;
        const d = len(s.x - p.x, s.z - p.z);
        if (d > 2.6) this.moveTo(p, s.x, s.z, dt, 0.8, false); else { p.tvx = p.tvz = 0; p.emote = 'cheer'; }
      } else {
        p.tvx = p.vx * 0.5; p.tvz = p.vz * 0.5;
        if (gi && p.team !== gi.team) p.emote = p.isGK ? 'hands-hips' : this.rng() < 0.5 ? 'headInHands' : 'hands-hips';
      }
    }
  }

  checkBounds() {
    const b = this.ball;
    if (this.state !== 'play') return;
    if (this.kickMode && (Math.abs(b.z) > HALF_D + BALL_R || Math.abs(b.x) > HALF_W + BALL_R)) { this.endKick('miss'); return; }
    if (Math.abs(b.z) > HALF_D + BALL_R) {
      const team = b.lastTeam === 0 ? 1 : 0;
      this.emit('out', { kind: 'throw' });
      this.beginRestart('throw', team, clamp(b.x, -HALF_W + 2, HALF_W - 2), Math.sign(b.z) * (HALF_D - 0.3));
      return;
    }
    if (Math.abs(b.x) > HALF_W + BALL_R) {
      const s = Math.sign(b.x);
      const defending = s === 1 ? 1 : 0; // הקבוצה שהשער שלה בקצה הזה
      const attacking = 1 - defending;
      if (b.lastTeam === defending) {
        this.emit('out', { kind: 'corner' });
        this.beginRestart('corner', attacking, s * (HALF_W - 0.5), Math.sign(b.z || 1) * (HALF_D - 0.5));
      } else {
        this.emit('out', { kind: 'goalkick' });
        this.beginRestart('goalkick', defending, s * (HALF_W - 6), 0);
      }
    }
  }

  checkPossession() {
    const b = this.ball;
    if (b.owner || b.y > 1.5) return;
    const bs = len(b.vx, b.vz);
    let best = null, bd = 1e9;
    for (const p of this.on) {
      if (p === b.noTouch || p.stun > 0) continue;
      if (p === b.leadOf && this.clock < b.leadUntil) continue;
      if (p.isGK && p.dive) continue;
      const d = len(p.x - b.x, p.z - b.z);
      const r = p.isGK ? 1.4 : CONTROL_R;
      if (d < r && d < bd) { best = p; bd = d; }
    }
    if (!best) return;
    // כדור מהיר: חסימה או שליטה חלקית
    if (b.shot && bs > 20 && !best.isGK) {
      if (this.rng() < 0.55) {
        b.vx *= -0.3 + (this.rng() - 0.5) * 0.4; b.vz = b.vz * 0.4 + (this.rng() - 0.5) * 10; b.vy = 2 + this.rng() * 3;
        b.noTouch = best; b.noTouchT = 0.35; b.lastTeam = best.team; b.shot = null;
        this.emit('block', { p: best });
        return;
      }
    }
    if (b.passTarget && b.passTarget !== best && best.team !== b.lastTeam && bs > 18 && this.rng() < 0.4) return;
    const prevTeam = b.lastTeam;
    if (b.passPending && b.passPending !== best && b.passPending.team === best.team && this.stats[b.passPending.id]) this.stats[b.passPending.id].passOk++;
    b.passPending = null;
    b.owner = best; b.lastTeam = best.team; b.passTarget = null; b.shot = null; b.spin = 0; b.throughPt = null; b.leadOf = null;
    const oc = this.offCheck; this.offCheck = null;
    if (this.varPending && best.team !== this.varPending.team) this.varPending = null;
    if (oc && oc.recv === best && this.clock - oc.t < 6) {
      // השופט עוזר מניף דגל רק כשהנבדל ברור. נבדל צמוד ממשיך, וה-VAR יבדוק אם יהיה שער
      if (oc.offside && oc.margin > 0.7 && this.state === 'play') { this.emit('offside', oc); this.beginRestart('freekick', 1 - best.team, best.x, best.z); return; }
      if (oc.margin > -0.6) this.varPending = { ...oc, x: best.x, z: best.z };
    }
    if (best.team !== prevTeam) this.emit('intercept', { p: best });
    if (this.humanTeams.includes(best.team) && !this.fixedControl) this.setControlled(best);
  }

  // ---------- חילופים ----------
  substitute(slotIdx, benchData) {
    const p = this.players.find((q) => q.team === this.userTeam && q.slot === slotIdx);
    if (!p || p.off || this.subsUsed >= 5) return null;
    const old = p.data;
    p.data = benchData; p.pos = benchData.pos === 'GK' ? 'GK' : p.pos; p.isGK = p.slot === 0;
    this.outStamina[old.id] = p.stamina;
    if (p.hurt) this.outInjured[old.id] = p.injury;
    p.stamina = benchData.stamina ?? 100;
    p.hurt = false; p.injury = 0;
    this.subsUsed++;
    this.emit('sub', { p, old });
    return old;
  }

  // סיכום קבוצתי לכל קבוצה: לשמירה בפרופיל ובהיסטוריית המשחקים
  teamStats(team) {
    const s = { shots: 0, onTarget: 0, passes: 0, passOk: 0, tackles: 0, saves: 0 };
    this.players.forEach((p, i) => { if (p.team !== team) return; const x = this.stats[i]; for (const k in s) s[k] += x[k] || 0; });
    const tot = this.possTime[0] + this.possTime[1] || 1;
    s.possession = Math.round((this.possTime[team] / tot) * 100);
    s.passAcc = s.passes ? Math.round((Math.min(s.passOk, s.passes) / s.passes) * 100) : 0;
    return s;
  }
  userTeamStats() { return this.teamStats(this.userTeam); }
}

// הוספת זמן לתוספת של המחצית הנוכחית (בדקות)
Sim.prototype.addStoppage = function (m) { this.stoppage[this.half - 1] += m; };
// התצוגה של השעון: 45+2 או 90+4 בתוספת הזמן
export function clockLabel(s) {
  const m = s.min ?? s.clock;
  if (s.half === 1 && m >= 45) return `45+${Math.max(1, Math.ceil(m - 45))}'`;
  if (s.half === 2 && m >= 90) return `90+${Math.max(1, Math.ceil(m - 90))}'`;
  return `${Math.floor(m)}'`;
}

// השחקנים שעל המגרש (בלי מי שהורחק)
Object.defineProperty(Sim.prototype, 'on', { get() { return this._on || this.players; } });

// ---------- עבירות, כרטיסים ופנדלים ----------
// עבירה נקבעת לפי המגע: מאחור, במהירות, או גלישה שפספסה את הכדור ופגעה בשחקן
Sim.prototype.inBox = function (team, x, z) {
  // ברחבה של הקבוצה team (השער שהיא מגינה עליו)
  const gx = -HALF_W * this.dir(team);
  return Math.abs(x - gx) < 20.1 && Math.abs(z) < 24.55 && Math.sign(x || 1) === Math.sign(gx);
};
Sim.prototype.checkFoul = function (p, carrier, slide) {
  if (this.state !== 'play' || !carrier || carrier.team === p.team || p.isGK) return false;
  const d = len(p.x - carrier.x, p.z - carrier.z);
  if (d > (slide ? 1.3 : 1.45)) return false;
  const hx = Math.sin(carrier.heading), hz = Math.cos(carrier.heading);
  const tx = (p.x - carrier.x) / Math.max(d, 0.01), tz = (p.z - carrier.z) / Math.max(d, 0.01);
  const behind = Math.max(0, -(hx * tx + hz * tz));
  const sp = Math.min(1, p.speed / 7);
  const def = this.stat(p, 4) / 99;
  // גלישה שלא נגעה בכדור ופגעה בשחקן היא תמיד עבירה. תיקול רגיל: רק מאחור או בכוח
  let foul = slide ? true : behind > 0.45 && this.rng() < 0.6 * behind * (1.3 - def);
  if (!foul && !slide && sp > 0.75 && this.rng() < 0.12) foul = true;
  if (!foul) return false;
  this.callFoul(p, carrier, { behind, sp, slide });
  return true;
};
Sim.prototype.callFoul = function (p, victim, f) {
  this.fouls[p.team]++;
  this.addStoppage(0.25);
  const x = victim.x, z = victim.z;
  // הרחקה: מניעת הזדמנות ודאית (המגן האחרון, קרוב לשער ובדרך אליו)
  const dv = this.dir(victim.team);
  const goalDist = len(HALF_W * dv - x, z);
  const lastMan = !this.on.some((q) => q.team === p.team && !q.isGK && q !== p && (q.x - x) * dv > 0);
  const dogso = goalDist < 36 && lastMan && (victim.heading ? Math.cos(victim.heading - (dv > 0 ? Math.PI / 2 : -Math.PI / 2)) > 0 : true);
  const sev = 0.45 * f.behind + 0.35 * f.sp + (f.slide ? 0.22 : 0) + this.rng() * 0.18;
  let card = null;
  if (dogso && !this.inBox(p.team, x, z)) card = 'red';
  else if (sev > 0.84 || (dogso && this.inBox(p.team, x, z))) card = 'yellow';
  if (sev > 1.12) card = 'red';
  if (card === 'yellow' && p.yellow) card = 'second';
  if (card === 'yellow') p.yellow = true;
  victim.stun = Math.max(victim.stun, 0.9); victim.act = { type: 'stumble', dur: 0.7 }; victim.actT = 0;
  if (!victim.isGK && !victim.hurt && this.rng() < 0.045 + sev * 0.08) this.injure(victim, 'foul', sev);
  const pen = this.inBox(p.team, x, z);
  this.emit('foul', { p, victim, x, z, penalty: pen, card, dogso });
  if (card) {
    this.cards.push({ id: p.id, team: p.team, color: card === 'yellow' ? 'yellow' : 'red', second: card === 'second', min: Math.floor(this.min), pid: p.data && p.data.id });
    this.emit('card', { p, color: card === 'yellow' ? 'yellow' : 'red', second: card === 'second', dogso });
    if (card !== 'yellow') this.sendOff(p);
  }
  if (pen) this.beginPenalty(victim.team);
  else {
    // בעיטה חופשית במקום העבירה, לפחות מטר מהקו
    const fx = Math.max(-HALF_W + 1, Math.min(HALF_W - 1, x)), fz = Math.max(-HALF_D + 1, Math.min(HALF_D - 1, z));
    this.beginRestart('freekick', victim.team, fx, fz);
  }
};
Sim.prototype.sendOff = function (p) {
  p.off = true;
  if (this.ball.owner === p) this.ball.owner = null;
  this._on = this.players.filter((q) => !q.off);
  this.park(p);
  if (this.controlled === p) {
    const mates = this.on.filter((q) => q.team === p.team && !q.isGK);
    if (mates.length) this.setControlled(mates.reduce((a, b) => (len(a.x - this.ball.x, a.z - this.ball.z) < len(b.x - this.ball.x, b.z - this.ball.z) ? a : b)));
  }
};
Sim.prototype.park = function (p) { p.x = (p.team ? 1 : -1) * 4 * 0 + (p.team ? 6 : -6); p.z = -HALF_D - 3.2; p.vx = p.vz = p.tvx = p.tvz = 0; p.speed = 0; };
Sim.prototype.beginPenalty = function (team, forced = null) {
  const d = this.dir(team);
  const spotX = (HALF_W - 13.4) * d;
  this.beginRestart('penalty', team, spotX, 0);
  const r = this.restart;
  const taker = forced || this.on.filter((q) => q.team === team && !q.isGK).sort((a, b) => this.stat(b, 1) - this.stat(a, 1))[0] || r.taker;
  r.taker = taker; this.ball.owner = taker;
  taker.x = spotX - d * 0.7; taker.z = 0; taker.heading = d > 0 ? Math.PI / 2 : -Math.PI / 2;
  if (this.humanTeams.includes(team) && !this.fixedControl) this.setControlled(taker);
  this.placeForPenalty();
  this.emit('penalty', { team, taker });
};
Sim.prototype.placeForPenalty = function () {
  const r = this.restart;
  if (!r || r.kind !== 'penalty') return;
  const d = this.dir(r.team);
  const gk = this.on.find((q) => q.team !== r.team && q.isGK);
  if (gk) { gk.x = HALF_W * d - d * 0.4; gk.z = Math.max(-1, Math.min(1, gk.z)); gk.vx = gk.vz = 0; }
  for (const q of this.on) {
    if (q === r.taker || q === gk) continue;
    const lim = HALF_W - 22.5;
    if (q.x * d > lim) { q.x = lim * d; q.vx = 0; q.tvx = 0; }
  }
};

// פציעה בזמן המשחק: השחקן ממשיך לאט עד שמחליפים אותו. games הוא מספר המשחקים שיחסר
Sim.prototype.injure = function (p, cause = 'foul', sev = 0.5) {
  if (p.hurt || p.off || (p.data && p.data.isUser)) return;
  const r = this.rng();
  const games = r < 0.55 ? 1 : r < 0.82 ? 2 : r < 0.95 ? Math.round(3 + sev * 2) : 6;
  p.hurt = true; p.injury = games;
  p.stun = Math.max(p.stun, 1.6); p.act = { type: 'stumble', dur: 1.2 }; p.actT = 0;
  this.addStoppage(0.6);
  this.injuries.push({ id: p.id, team: p.team, pid: p.data && p.data.id, name: p.data && p.data.name, games, min: Math.floor(this.min), cause });
  this.emit('injury', { p, games, cause });
};
// חילוף של הקבוצה היריבה (או של המאמן בקריירת שחקן)
Sim.prototype.aiSubstitute = function (team, slot, data) {
  const p = this.players.find((q) => q.team === team && q.slot === slot);
  if (!p || p.off) return null;
  const old = p.data;
  this.outStamina[old.id] = p.stamina;
  if (p.hurt) this.outInjured[old.id] = p.injury;
  p.data = data; p.pos = data.pos === 'GK' ? 'GK' : p.pos; p.isGK = p.slot === 0;
  p.stamina = data.stamina ?? 100; p.hurt = false; p.injury = 0;
  if (team === this.userTeam) this.subsUsed++; else this.aiSubs++;
  this.emit('sub', { p, old, ai: true });
  return old;
};
// מצב הכושר והפציעות של הקבוצה בסוף המשחק, לפי מזהה השחקן
Sim.prototype.fitnessReport = function (team) {
  const stamina = { ...this.outStamina }, injured = { ...this.outInjured };
  for (const p of this.players) {
    if (p.team !== team || !p.data) continue;
    stamina[p.data.id] = p.stamina;
    if (p.hurt) injured[p.data.id] = p.injury;
  }
  return { stamina, injured };
};

// הקבוצה של השחקן הנשלט: controlled ו-switchCd שייכים לקבוצה שמשחקת עכשיו
Object.defineProperty(Sim.prototype, 'controlled', { get() { return this.ctrl[this.userTeam]; }, set(v) { this.ctrl[this.userTeam] = v; } });
Object.defineProperty(Sim.prototype, 'switchCd', { get() { return this.switchCds[this.userTeam]; }, set(v) { this.switchCds[this.userTeam] = v; } });
// מריץ פעולה כאילו team היא הקבוצה של המשתמש (לשחקן השני)
Sim.prototype.asTeam = function (team, fn) {
  const save = this.userTeam;
  this.userTeam = team;
  try { fn(); } finally { this.userTeam = save; }
};

// ---------- בעיטה בודדת: פנדלים בדו קרב ותרגילים במגרש האימונים ----------
Sim.prototype.endKick = function (result) {
  const k = this.kickMode;
  if (!k || k.result) return;
  k.result = result;
  const b = this.ball; b.shot = null; b.passTarget = null;
  this.state = 'kickdone'; this.stateT = 0;
  this.emit('kickdone', { result, team: k.team });
};
// נקרא בכל צעד: עצירה של הכדור או הצלה של השוער מסיימות את הבעיטה
Sim.prototype.watchKick = function (dt) {
  const k = this.kickMode;
  if (!k || k.result || this.state !== 'play') return;
  k.t = (k.t || 0) + dt;
  const b = this.ball;
  if (b.owner && b.owner.team !== k.team) { this.endKick('saved'); return; }
  // אחרי הבעיטה אין המשך: השחקן לא נוגע שוב, והניסיון נגמר
  if (!k.kicked && !b.owner && (b.shot || len(b.vx, b.vz) > 3)) { k.kicked = true; k.kickT = k.t; }
  if (k.kicked && b.owner && b.owner.team === k.team) { this.endKick('miss'); return; }
  if (k.kicked && k.t - k.kickT > 3.5) { this.endKick('miss'); return; }
  if (b.owner && b.owner.team === k.team && k.t > 1.2 && k.oneTouch) { this.endKick('miss'); return; }
  if (!b.owner && len(b.vx, b.vz) < 0.6 && k.t > 1.4) { this.endKick('miss'); return; }
  if (k.t > 6) this.endKick('miss');
};
// החלפת מערך תוך כדי משחק
Sim.prototype.setFormation = function (team, key) {
  const F = formationOf(key);
  this.forms[team] = F;
  for (const p of this.players) {
    if (p.team !== team) continue;
    p.role = F.role[p.slot]; p.anchor = F.anchor === p.slot; p.wide = F.wide.includes(p.slot); p.taker = F.taker === p.slot;
  }
};
