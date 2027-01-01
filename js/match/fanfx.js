// אוהדים: אבוקות, רימוני עשן וזיקוקים. במשחקים חשובים, בגולים ובמהלכים יפים
import * as THREE from 'three';
import { HALF_W, HALF_D } from './dims.js';

let glowTex = null, smokeTex = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
function smoke() {
  if (smokeTex) return smokeTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  for (let i = 0; i < 6; i++) {
    const x = 20 + Math.random() * 24, y = 20 + Math.random() * 24, r = 14 + Math.random() * 14;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  }
  smokeTex = new THREE.CanvasTexture(c);
  return smokeTex;
}

export class FanFX {
  constructor(scene, { low = false, colors = ['#ef4444', '#facc15'] } = {}) {
    this.scene = scene; this.low = low; this.colors = colors;
    this.items = [];
    this.group = new THREE.Group(); scene.add(this.group);
  }
  // נקודה ביציע: קצה של המגרש (מאחורי השער) או צד
  standSpot(end = null) {
    const e = end == null ? (Math.random() < 0.5 ? -1 : 1) : end;
    // רוב האבוקות ביציע שמול המצלמה, כדי שיראו אותן במשחק
    if (Math.random() < 0.35) return new THREE.Vector3(e * (HALF_W + 9 + Math.random() * 10), 4 + Math.random() * 7, (Math.random() - 0.5) * 50);
    return new THREE.Vector3(e * (20 + Math.random() * 45), 3 + Math.random() * 9, -(HALF_D + 7 + Math.random() * 12));
  }
  flare(pos, color = '#ff5a1f', dur = 8) {
    const m = new THREE.SpriteMaterial({ map: glow(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const s = new THREE.Sprite(m); s.scale.set(2.2, 2.2, 1); s.position.copy(pos); this.group.add(s);
    const light = !this.low && this.items.filter((x) => x.light).length < 3 ? new THREE.PointLight(color, 6, 18, 2) : null;
    if (light) { light.position.copy(pos); this.group.add(light); }
    this.items.push({ kind: 'flare', s, light, t: 0, dur, base: pos.clone(), puffT: 0 });
  }
  smokeBomb(pos, color, dur = 9) {
    this.items.push({ kind: 'bomb', t: 0, dur, pos: pos.clone(), color, puffT: 0 });
  }
  puff(pos, color, size = 3, life = 4, rise = 1.6) {
    const m = new THREE.SpriteMaterial({ map: smoke(), color, transparent: true, opacity: 0.55, depthWrite: false, fog: true });
    const s = new THREE.Sprite(m); s.scale.set(size, size, 1); s.position.copy(pos); this.group.add(s);
    this.items.push({ kind: 'puff', s, t: 0, dur: life, rise, size, drift: (Math.random() - 0.5) * 0.8 });
  }
  firework(pos = null, color = null) {
    const n = this.low ? 60 : 140;
    const c = new THREE.Color(color || ['#f43f5e', '#facc15', '#38bdf8', '#a3e635', '#e879f9', '#ffffff'][Math.floor(Math.random() * 6)]);
    const p = pos || new THREE.Vector3((Math.random() - 0.5) * 110, 11 + Math.random() * 6, -(HALF_D + 14 + Math.random() * 8));
    const geo = new THREE.BufferGeometry();
    const arr = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), sp = 9 + Math.random() * 5;
      vel[i * 3] = r * Math.cos(a) * sp; vel[i * 3 + 1] = u * sp; vel[i * 3 + 2] = r * Math.sin(a) * sp;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    const mat = new THREE.PointsMaterial({ color: c, size: this.low ? 1.1 : 0.8, map: glow(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const pts = new THREE.Points(geo, mat); pts.frustumCulled = false; this.group.add(pts);
    this.items.push({ kind: 'fw', pts, vel, t: 0, dur: 2.4 });
  }
  // חגיגה של האוהדים: עוצמה 1 עד 3
  celebrate(level = 2, end = null, colors = this.colors) {
    const flares = this.low ? level * 2 : level * 4;
    for (let i = 0; i < flares; i++) this.flare(this.standSpot(end), i % 3 === 0 ? '#ffd166' : '#ff4d1a', 6 + Math.random() * 4);
    if (level >= 2) for (let i = 0; i < (this.low ? 1 : 2); i++) this.smokeBomb(this.standSpot(end), colors[i % colors.length]);
    if (level >= 2) { const n = level === 3 ? 6 : 3; for (let i = 0; i < n; i++) setTimeout(() => this.firework(), i * 380); }
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      const k = it.t / it.dur;
      if (it.kind === 'flare') {
        const fl = 0.75 + Math.random() * 0.5;
        it.s.scale.set(2.2 * fl, 2.2 * fl, 1);
        it.s.material.opacity = k > 0.85 ? (1 - k) / 0.15 : 1;
        if (it.light) it.light.intensity = 6 * fl * (k > 0.85 ? (1 - k) / 0.15 : 1);
        it.puffT -= dt;
        if (it.puffT <= 0 && k < 0.9) { it.puffT = this.low ? 0.7 : 0.35; this.puff(it.base.clone().add(new THREE.Vector3(0, 0.8, 0)), '#cbd5e1', 2.4, 4.5, 1.8); }
      } else if (it.kind === 'bomb') {
        it.puffT -= dt;
        if (it.puffT <= 0 && k < 0.85) { it.puffT = this.low ? 0.5 : 0.22; this.puff(it.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 2)), it.color, 3.5, 5, 1.2); }
      } else if (it.kind === 'puff') {
        it.s.position.y += it.rise * dt; it.s.position.x += it.drift * dt;
        const sz = it.size * (1 + k * 1.8); it.s.scale.set(sz, sz, 1);
        it.s.material.opacity = 0.55 * (1 - k);
      } else if (it.kind === 'fw') {
        const a = it.pts.geometry.attributes.position.array, v = it.vel;
        for (let j = 0; j < a.length; j += 3) { v[j + 1] -= 6 * dt; v[j] *= 0.985; v[j + 2] *= 0.985; a[j] += v[j] * dt; a[j + 1] += v[j + 1] * dt; a[j + 2] += v[j + 2] * dt; }
        it.pts.geometry.attributes.position.needsUpdate = true;
        it.pts.material.opacity = 1 - k;
      }
      if (it.t >= it.dur) {
        if (it.s) { this.group.remove(it.s); it.s.material.dispose(); }
        if (it.light) this.group.remove(it.light);
        if (it.pts) { this.group.remove(it.pts); it.pts.geometry.dispose(); it.pts.material.dispose(); }
        this.items.splice(i, 1);
      }
    }
  }
  clear() { for (const it of this.items) it.t = it.dur; this.update(0); }
}
