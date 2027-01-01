// דמות שחקן מפרקית ברמת פירוט גבוהה: גוף מעוגל, פנים, שיער, חולצה עם שם ומספר,
// הליכה, ריצה וספרינט שונים, מעברים רכים בין תנועות, ראש שעוקב אחרי הכדור, מצמוץ, חגיגות ורגשות.
import * as THREE from 'three';

const SKIN = { light: '#f1c9a5', tan: '#d9a77a', med: '#b98258', dark: '#6b4428' };
const geoCache = {};
function geo(key, make) { return geoCache[key] || (geoCache[key] = make()); }
const matCache = {};
function mat(color, extra = {}) {
  const k = color + JSON.stringify(extra);
  return matCache[k] || (matCache[k] = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0.0, envMapIntensity: 0.5, ...extra }));
}
function lightness(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
}
function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return '#' + c.getHexString();
}
const smooth = (x) => x * x * (3 - 2 * x);

// מרקם חולצה עוטף: מספר קטן מקדימה, שם ומספר גדול מאחור, פסי צד ותפרים
const texCache = {};
// מרקמים עדינים שנותנים לבד, לעור ולשיער מראה אמיתי יותר
const detailCache = {};
function detailTex(kind) {
  if (detailCache[kind]) return detailCache[kind];
  const N = kind === 'hair' ? 256 : 128;
  const c = document.createElement('canvas'); c.width = N; c.height = N;
  const g = c.getContext('2d');
  let seed = kind.length * 977;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  if (kind === 'knit') {
    g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    for (let y = 0; y < N; y += 4) for (let x = 0; x < N; x += 4) {
      const v = 110 + ((x / 4 + y / 4) % 2) * 40 + rnd() * 20;
      g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(x + 2, y + 2, 1.6, 1.1, 0.6, 0, Math.PI * 2); g.fill();
    }
  } else if (kind === 'skin') {
    g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 1400; i++) { const v = Math.round(90 + rnd() * 80); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * N, rnd() * N, 1 + rnd(), 1 + rnd()); }
  } else if (kind === 'hair') {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 900; i++) {
      const x = rnd() * N, len = 10 + rnd() * 30, v = 60 + rnd() * 160;
      g.strokeStyle = `rgba(${v},${v},${v},0.55)`; g.lineWidth = 0.6 + rnd() * 0.8;
      g.beginPath(); const y = rnd() * N; g.moveTo(x, y); g.quadraticCurveTo(x + (rnd() - 0.5) * 6, y + len / 2, x + (rnd() - 0.5) * 4, y + len); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(kind === 'knit' ? 6 : kind === 'skin' ? 3 : 2, kind === 'knit' ? 6 : kind === 'skin' ? 3 : 2);
  detailCache[kind] = t;
  return t;
}
const richCache = {};
// חומר עור: ברק רך כמו עור אמיתי, לא פלסטיק
function skinMat(hex, low) {
  if (low) return mat(hex, { roughness: 0.6 });
  const k = 'skin' + hex;
  return richCache[k] || (richCache[k] = new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.52, metalness: 0, sheen: 0.35, sheenColor: new THREE.Color('#ff9b80'), sheenRoughness: 0.55, bumpMap: detailTex('skin'), bumpScale: 0.12, envMapIntensity: 0.45 }));
}
function fabricMat(hex, rough, low) {
  if (low) return mat(hex, { roughness: rough });
  const k = 'fab' + hex + rough;
  return richCache[k] || (richCache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: rough, bumpMap: detailTex('knit'), bumpScale: 0.35, envMapIntensity: 0.45 }));
}
function hairMat(hex, low) {
  if (low) return mat(hex, { roughness: 0.92 });
  const k = 'hair' + hex;
  return richCache[k] || (richCache[k] = new THREE.MeshStandardMaterial({ color: hex, roughness: 0.82, map: detailTex('hair'), bumpMap: detailTex('hair'), bumpScale: 0.6, envMapIntensity: 0.35 }));
}
function shirtTexture(color, trim, num, name, lowDetail) {
  const key = [color, trim, num, name, lowDetail].join('|');
  if (texCache[key]) return texCache[key];
  const W = lowDetail ? 256 : 512, H = lowDetail ? 128 : 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, shade(color, 1.08)); grad.addColorStop(1, shade(color, 0.86));
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.fillStyle = trim; g.globalAlpha = 0.55;
  for (const u of [0.25, 0.75]) g.fillRect(u * W - W * 0.018, 0, W * 0.036, H);
  g.globalAlpha = 0.12; g.fillStyle = '#000';
  for (let i = 0; i < 6; i++) g.fillRect(0, (H * (i + 1)) / 7, W, 1);
  g.globalAlpha = 1;
  g.fillStyle = shade(color, 0.7); g.fillRect(0, H - H * 0.05, W, H * 0.05);
  // צל בצדדים וקמטים עדינים בבד
  for (const u of [0.25, 0.75]) {
    const sg = g.createLinearGradient((u - 0.14) * W, 0, (u + 0.14) * W, 0);
    sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(0.5, 'rgba(0,0,0,0.16)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sg; g.fillRect((u - 0.14) * W, 0, 0.28 * W, H);
  }
  if (!lowDetail) {
    g.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const x0 = ((i * 0.071 + 0.03) % 1) * W, y0 = H * (0.62 + (i % 4) * 0.08);
      g.strokeStyle = i % 2 ? 'rgba(0,0,0,0.09)' : 'rgba(255,255,255,0.07)'; g.lineWidth = H * 0.018;
      g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(x0 + W * 0.03, y0 - H * 0.05, x0 + W * 0.07, y0 - H * 0.02); g.stroke();
    }
  }
  const ink = lightness(color) > 150 ? '#0f172a' : '#ffffff';
  const stroke = lightness(color) > 150 ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.35)';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (num !== '' && num != null) {
    g.font = `900 ${H * 0.2}px Inter, Arial`;
    for (const x of [W * 0.06, W * 1.06]) { g.lineWidth = 3; g.strokeStyle = stroke; g.strokeText(String(num), x, H * 0.38); g.fillStyle = ink; g.fillText(String(num), x, H * 0.38); }
    const sx = W * 0.94, sy = H * 0.3, s = H * 0.07;
    g.fillStyle = trim; g.beginPath(); g.moveTo(sx - s, sy - s); g.lineTo(sx + s, sy - s); g.lineTo(sx + s, sy + s * 0.2); g.quadraticCurveTo(sx, sy + s * 1.5, sx - s, sy + s * 0.2); g.closePath(); g.fill();
    if (name && !lowDetail) {
      let fs = H * 0.11;
      g.font = `800 ${fs}px Inter, Heebo, Arial`;
      while (g.measureText(name).width > W * 0.3 && fs > 10) { fs -= 1; g.font = `800 ${fs}px Inter, Heebo, Arial`; }
      g.lineWidth = 2; g.strokeStyle = stroke; g.strokeText(name, W * 0.5, H * 0.2); g.fillStyle = ink; g.fillText(name, W * 0.5, H * 0.2);
    }
    g.font = `900 ${H * 0.42}px Inter, Arial`;
    g.lineWidth = lowDetail ? 4 : 7; g.strokeStyle = stroke; g.strokeText(String(num), W * 0.5, H * 0.5);
    g.fillStyle = ink; g.fillText(String(num), W * 0.5, H * 0.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache[key] = t;
  return t;
}

function lathe(key, pts, seg) {
  return geo(key + seg, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg));
}

const JOINTS = ['bx', 'by', 'bz', 'bpy', 'px', 'py', 'tx', 'ty', 'tz', 'hx', 'hy', 'hz', 'lsx', 'lsy', 'lsz', 'rsx', 'rsy', 'rsz', 'lex', 'rex', 'lhx', 'lhz', 'rhx', 'rhz', 'lkx', 'rkx', 'lax', 'rax'];

export class PlayerModel {
  constructor({ shirt = '#1d4ed8', shorts = '#ffffff', socks = null, trim = null, skin = 'tan', hair = 'short', hairColor = '#1c1917', boots = '#111827', number = 7, name = '', pos = 'CM', ringColor = '#22c55e', lowDetail = false, beard = null, gloves = null }) {
    this.group = new THREE.Group();
    this.body = new THREE.Group();
    this.group.add(this.body);
    const tall = pos === 'CB' || pos === 'GK' ? 1.05 : pos === 'LW' || pos === 'RW' || pos === 'CAM' ? 0.96 : 1;
    const broad = pos === 'CB' || pos === 'CDM' || pos === 'GK' ? 1.08 : pos === 'LW' || pos === 'RW' ? 0.94 : 1;
    this.scaleY = tall;
    this.body.scale.set(broad, tall, broad);
    const seg = lowDetail ? 8 : 16;
    const skinHex = SKIN[skin] || skin || SKIN.tan;
    const skinM = skinMat(skinHex, lowDetail);
    const trimC = trim || (lightness(shirt) > 150 ? shade(shirt, 0.45) : '#f8fafc');
    const shortsM = fabricMat(shorts, 0.72, lowDetail);
    const socksM = fabricMat(socks || shirt, 0.88, lowDetail);
    const trimM = mat(trimC, { roughness: 0.7 });
    const bootM = mat(boots, { roughness: 0.32, metalness: 0.15 });
    const soleM = mat('#e5e7eb', { roughness: 0.6 });
    const shirtM = fabricMat(shirt, 0.8, lowDetail);
    const lastName = String(name || '').split(' ').filter(Boolean).pop() || '';
    const label = /[a-z]/i.test(lastName) ? lastName.toUpperCase() : lastName;
    const torsoM = new THREE.MeshStandardMaterial({ map: shirtTexture(shirt, trimC, number, label, lowDetail), roughness: 0.8, envMapIntensity: 0.45, ...(lowDetail ? {} : { bumpMap: detailTex('knit'), bumpScale: 0.35 }) });
    const cast = !lowDetail;
    const add = (parent, mesh, x = 0, y = 0, z = 0, shadow = cast) => { mesh.position.set(x, y, z); mesh.castShadow = shadow; parent.add(mesh); return mesh; };

    // אגן ומכנסיים
    this.pelvis = new THREE.Group();
    this.pelvis.position.y = 1.0;
    this.body.add(this.pelvis);
    const shortsMesh = add(this.pelvis, new THREE.Mesh(lathe('shortsL', [[0.236, -0.12], [0.25, -0.04], [0.246, 0.04], [0.225, 0.12]], seg), shortsM), 0, -0.02, 0);
    shortsMesh.scale.set(1, 1, 0.68);
    const waist = add(this.pelvis, new THREE.Mesh(geo('waist2' + seg, () => new THREE.TorusGeometry(0.226, 0.01, 5, seg * 2)), trimM), 0, 0.1, 0, false);
    waist.rotation.x = Math.PI / 2; waist.scale.set(1, 0.68, 1);

    // פלג גוף עליון (צורת V)
    this.torso = new THREE.Group();
    this.torso.position.y = 0.1;
    this.pelvis.add(this.torso);
    const chest = add(this.torso, new THREE.Mesh(lathe('torsoL', [[0.2, 0.0], [0.215, 0.12], [0.245, 0.3], [0.275, 0.46], [0.282, 0.56], [0.25, 0.64], [0.17, 0.7], [0.09, 0.735]], lowDetail ? 10 : 20), torsoM), 0, 0, 0);
    chest.scale.set(1, 1, 0.66);
    this.chest = chest;
    const collar = add(this.torso, new THREE.Mesh(geo('collar2', () => new THREE.TorusGeometry(0.086, 0.012, 6, 18)), trimM), 0, 0.725, 0.005, false);
    collar.rotation.x = Math.PI / 2 + 0.15;

    // ראש
    this.head = new THREE.Group();
    this.head.position.y = 0.725;
    this.torso.add(this.head);
    add(this.head, new THREE.Mesh(geo('neck2', () => new THREE.CylinderGeometry(0.074, 0.088, 0.14, 12)), skinM), 0, 0.045, -0.01, false);
    const skull = add(this.head, new THREE.Mesh(geo('skull' + seg, () => new THREE.SphereGeometry(0.155, lowDetail ? 10 : 18, lowDetail ? 8 : 14)), skinM), 0, 0.245, -0.005);
    skull.scale.set(0.94, 1.12, 1.02);
    const jaw = add(this.head, new THREE.Mesh(geo('jaw' + seg, () => new THREE.SphereGeometry(0.115, lowDetail ? 8 : 14, 10)), skinM), 0, 0.18, 0.03, false);
    jaw.scale.set(1.0, 0.9, 1.02);
    this.eyes = null; this.mouth = null;
    if (lowDetail) {
      const irisM = mat('#111827', { roughness: 0.3 });
      for (const sx of [-1, 1]) { const e = add(this.head, new THREE.Mesh(geo('eyeLow', () => new THREE.SphereGeometry(0.02, 6, 4)), irisM), sx * 0.052, 0.252, 0.132, false); e.scale.set(1.2, 0.9, 0.6); }
      const browLow = mat(hairColor, { roughness: 0.9 });
      for (const sx of [-1, 1]) add(this.head, new THREE.Mesh(geo('browLow', () => new THREE.BoxGeometry(0.055, 0.012, 0.015)), browLow), sx * 0.054, 0.284, 0.136, false);
    }
    if (!lowDetail) {
      for (const sx of [-1, 1]) {
        const ear = add(this.head, new THREE.Mesh(geo('ear', () => new THREE.SphereGeometry(0.034, 8, 6)), skinM), sx * 0.142, 0.235, 0, false);
        ear.scale.set(0.5, 1.1, 0.8);
      }
      const whiteM = mat('#f8fafc', { roughness: 0.3 });
      const irisM = mat('#1f2937', { roughness: 0.2 });
      const browM = mat(hairColor, { roughness: 0.9 });
      this.eyes = [];
      for (const sx of [-1, 1]) {
        const eg = new THREE.Group(); eg.position.set(sx * 0.051, 0.252, 0.129); this.head.add(eg);
        const w = new THREE.Mesh(geo('eyeW', () => new THREE.SphereGeometry(0.024, 10, 8)), whiteM); w.scale.set(1.15, 0.72, 0.6); eg.add(w);
        const ir = new THREE.Mesh(geo('iris', () => new THREE.SphereGeometry(0.011, 8, 6)), irisM); ir.position.z = 0.01; eg.add(ir);

        this.eyes.push(eg);
        const brow = add(this.head, new THREE.Mesh(geo('brow', () => new THREE.BoxGeometry(0.06, 0.012, 0.02)), browM), sx * 0.054, 0.285, 0.136, false);
        brow.rotation.z = -sx * 0.12;
      }
      const nose = add(this.head, new THREE.Mesh(geo('noseR', () => new THREE.CapsuleGeometry(0.016, 0.045, 4, 8)), skinM), 0, 0.226, 0.14, false);
      nose.rotation.x = 0.32; nose.scale.set(1.05, 1, 0.9);
      const tip = add(this.head, new THREE.Mesh(geo('noseT2', () => new THREE.SphereGeometry(0.016, 10, 8)), skinM), 0, 0.203, 0.153, false);
      tip.scale.set(1.25, 0.85, 0.8);
      // לחיים וסנטר, כדי שהפנים לא ייראו כמו כדור
      const chin = add(this.head, new THREE.Mesh(geo('chin', () => new THREE.SphereGeometry(0.04, 10, 8)), skinM), 0, 0.13, 0.08, false); chin.scale.set(1.2, 0.75, 0.7);
    }
    // פה: שפה עליונה ותחתונה בגוון כהה יותר של העור
    {
      const lc = new THREE.Color(skinHex).lerp(new THREE.Color('#a8453f'), 0.42).multiplyScalar(0.92);
      const lipM = mat('#' + lc.getHexString(), { roughness: 0.42 });
      const up = add(this.head, new THREE.Mesh(geo('lipU', () => new THREE.SphereGeometry(0.028, 10, 6)), lipM), 0, 0.166, 0.13, false); up.scale.set(1.2, 0.26, 0.42);
      const lo = add(this.head, new THREE.Mesh(geo('lipL', () => new THREE.SphereGeometry(0.026, 10, 6)), lipM), 0, 0.152, 0.126, false); lo.scale.set(1.05, 0.34, 0.45);
      this.mouth = lo;
      if (lowDetail) { const n = add(this.head, new THREE.Mesh(geo('noseLow', () => new THREE.SphereGeometry(0.02, 6, 5)), skinM), 0, 0.21, 0.15, false); n.scale.set(0.9, 1.2, 0.9); }
    }
    // זקן, שפם או זיפים, לפי השחקן
    this.beardKind = beard || null;
    if (beard) {
      const full = beard === 'full' || beard === 'long';
      const bm = mat(hairColor, { roughness: 1, transparent: beard === 'stubble', opacity: beard === 'stubble' ? 0.42 : 1, depthWrite: beard !== 'stubble' });
      if (beard === 'full' || beard === 'stubble' || beard === 'long') {
        const b = add(this.head, new THREE.Mesh(geo('beard2', () => new THREE.SphereGeometry(0.123, lowDetail ? 10 : 16, 10, -Math.PI * 0.15, Math.PI * 1.3, Math.PI * 0.52, Math.PI * 0.42)), bm), 0, 0.2, 0.012, false);
        b.rotation.y = Math.PI; b.scale.set(0.98, beard === 'long' ? 1.25 : 0.95, 1.08);
        if (full) { const c = add(this.head, new THREE.Mesh(geo('beardChin', () => new THREE.SphereGeometry(0.05, 10, 8)), bm), 0, beard === 'long' ? 0.1 : 0.12, 0.085, false); c.scale.set(1.35, beard === 'long' ? 1.3 : 0.9, 0.8); }
      }
      if (beard === 'goatee') { const g = add(this.head, new THREE.Mesh(geo('goatee', () => new THREE.SphereGeometry(0.035, 10, 8)), bm), 0, 0.128, 0.105, false); g.scale.set(1.1, 1.0, 0.7); }
      if (full || beard === 'goatee' || beard === 'mustache') {
        const m = add(this.head, new THREE.Mesh(geo('mous', () => new THREE.CapsuleGeometry(0.011, 0.05, 3, 6)), bm), 0, 0.178, 0.138, false);
        m.rotation.z = Math.PI / 2; m.scale.set(1.25, 1, 0.9);
      }
    }
    const hairM = hairMat(hairColor, lowDetail);
    const cap = () => geo('hairCap' + seg, () => new THREE.SphereGeometry(0.162, lowDetail ? 10 : 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5));
    const addCap = (sy = 1.12, y = 0.262, m = hairM) => { const h = add(this.head, new THREE.Mesh(cap(), m), 0, y, -0.012, false); h.scale.set(0.98, sy, 1.06); h.rotation.x = -0.18; return h; };
    if (hair === 'short') addCap();
    else if (hair === 'spikes') {
      addCap(1.0, 0.262);
      for (let i = 0; i < (lowDetail ? 5 : 9); i++) {
        const s = new THREE.Mesh(geo('spike', () => new THREE.ConeGeometry(0.036, 0.13, 5)), hairM);
        const a = (i / 9) * Math.PI * 2;
        s.position.set(Math.cos(a) * 0.075, 0.415, Math.sin(a) * 0.075 - 0.01);
        s.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
        this.head.add(s);
      }
    } else if (hair === 'afro') {
      const h = add(this.head, new THREE.Mesh(geo('afro' + seg, () => new THREE.SphereGeometry(0.2, lowDetail ? 10 : 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56)), hairM), 0, 0.25, -0.02, false);
      h.scale.set(1.04, 1.22, 1.08); h.rotation.x = -0.22;
    } else if (hair === 'long') {
      addCap(1.18);
      const back = add(this.head, new THREE.Mesh(geo('longBack', () => new THREE.CapsuleGeometry(0.11, 0.14, 4, 10)), hairM), 0, 0.18, -0.1, false);
      back.scale.set(1.25, 1, 0.55);
      if (!lowDetail) { const band = add(this.head, new THREE.Mesh(geo('band', () => new THREE.TorusGeometry(0.158, 0.012, 6, 20)), trimM), 0, 0.3, -0.005, false); band.rotation.x = Math.PI / 2 - 0.15; }
    } else if (hair === 'curly') {
      addCap(1.08);
      const n = lowDetail ? 7 : 16;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 * 1.618, r = 0.05 + (i % 3) * 0.035;
        const c = add(this.head, new THREE.Mesh(geo('curl', () => new THREE.SphereGeometry(0.045, 7, 6)), hairM), Math.cos(a) * r, 0.385 + (i % 2) * 0.02, Math.sin(a) * r - 0.02, false);
        c.scale.set(1, 0.8, 1);
      }
    } else if (hair === 'mohawk') {
      addCap(1.0, 0.255, mat(hairColor, { transparent: true, opacity: 0.35, roughness: 1 }));
      const m = add(this.head, new THREE.Mesh(geo('mohawk', () => new THREE.BoxGeometry(0.05, 0.09, 0.3)), hairM), 0, 0.41, -0.02, false); m.rotation.x = -0.15;
    } else if (hair === 'bald') {
      /* ראש קרח */
    } else if (hair === 'bun') {
      addCap(1.08);
      add(this.head, new THREE.Mesh(geo('bun', () => new THREE.SphereGeometry(0.06, 10, 8)), hairM), 0, 0.42, -0.06, false);
    } else {
      addCap(1.05, 0.258, mat(hairColor, { transparent: true, opacity: 0.4, roughness: 1 }));
    }

    // זרועות
    this.arms = [];
    for (const side of [-1, 1]) {
      const sh = new THREE.Group();
      sh.position.set(side * 0.305, 0.6, 0);
      this.torso.add(sh);
      add(sh, new THREE.Mesh(geo('delt2' + seg, () => new THREE.SphereGeometry(0.07, seg, 8)), shirtM), 0, -0.01, 0);
      add(sh, new THREE.Mesh(geo('sleeve2' + seg, () => new THREE.CapsuleGeometry(0.068, 0.12, 4, seg)), shirtM), 0, -0.11, 0);
      if (!lowDetail) { const cuff = add(sh, new THREE.Mesh(geo('cuff2', () => new THREE.TorusGeometry(0.066, 0.008, 5, 14)), trimM), 0, -0.2, 0, false); cuff.rotation.x = Math.PI / 2; }
      add(sh, new THREE.Mesh(geo('upperArm' + seg, () => new THREE.CapsuleGeometry(0.06, 0.1, 4, seg)), skinM), 0, -0.25, 0);
      const elbow = new THREE.Group();
      elbow.position.y = -0.32; sh.add(elbow);
      add(elbow, new THREE.Mesh(lathe('foreL', [[0.0, -0.27], [0.036, -0.265], [0.04, -0.22], [0.05, -0.12], [0.058, -0.05], [0.054, 0.0], [0.0, 0.02]], seg), skinM), 0, 0, 0);
      const handM = gloves ? mat(gloves, { roughness: 0.5 }) : skinM;
      const hand = add(elbow, new THREE.Mesh(geo(gloves ? 'glove' : 'hand', () => (gloves ? new THREE.SphereGeometry(0.075, 10, 8) : new THREE.SphereGeometry(0.056, 10, 8))), handM), 0, -0.28, 0.005);
      hand.scale.set(0.85, 1.15, 0.6);
      this.arms.push({ sh, elbow, side });
    }

    // רגליים
    this.legs = [];
    for (const side of [-1, 1]) {
      const hip = new THREE.Group();
      hip.position.set(side * 0.118, -0.08, 0);
      this.pelvis.add(hip);
      add(hip, new THREE.Mesh(geo('shortLeg' + seg, () => new THREE.CylinderGeometry(0.112, 0.122, 0.25, seg)), shortsM), 0, -0.1, 0);
      const th = add(hip, new THREE.Mesh(lathe('thighL', [[0.0, -0.49], [0.052, -0.485], [0.07, -0.45], [0.082, -0.38], [0.098, -0.26], [0.104, -0.15], [0.1, -0.06], [0.094, -0.02], [0.0, -0.01]], seg), skinM), 0, 0, 0.005); th.scale.set(1, 1, 1.08);
      const knee = new THREE.Group();
      knee.position.y = -0.45; hip.add(knee);
      if (!lowDetail) add(knee, new THREE.Mesh(geo('kneecap', () => new THREE.SphereGeometry(0.072, seg, 8)), skinM), 0, 0, 0.012, false);
      const calf = add(knee, new THREE.Mesh(lathe('calfL', [[0.0, -0.42], [0.046, -0.415], [0.05, -0.36], [0.062, -0.28], [0.082, -0.16], [0.084, -0.1], [0.074, -0.03], [0.066, 0.01], [0.0, 0.02]], seg), socksM), 0, 0, -0.008);
      calf.scale.set(1, 1, 1.08);
      const band = add(knee, new THREE.Mesh(geo('sockBand' + seg, () => new THREE.CylinderGeometry(0.079, 0.079, 0.05, seg)), trimM), 0, -0.07, -0.006, false);
      band.scale.set(1, 1, 1.08);
      const ankle = new THREE.Group();
      ankle.position.y = -0.4; knee.add(ankle);
      const boot = add(ankle, new THREE.Mesh(geo('boot', () => new THREE.CapsuleGeometry(0.06, 0.12, 4, 10)), bootM), 0, -0.03, 0.05);
      boot.rotation.x = Math.PI / 2; boot.scale.set(1.12, 1, 0.95);
      if (!lowDetail) add(ankle, new THREE.Mesh(geo('sole', () => new THREE.BoxGeometry(0.115, 0.02, 0.25)), soleM), 0, -0.085, 0.05, false);
      this.legs.push({ hip, knee, ankle, side });
    }

    // טבעת קרקעית לשחקן הנשלט
    const ringM = new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.ring = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.62, 0.84, 36)), ringM);
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.ring.visible = false;
    this.group.add(this.ring);
    this.arrowTri = new THREE.Mesh(geo('tri', () => { const s = new THREE.Shape(); s.moveTo(0, 1.15); s.lineTo(-0.22, 0.86); s.lineTo(0.22, 0.86); s.closePath(); return new THREE.ShapeGeometry(s); }), ringM);
    this.arrowTri.rotation.x = Math.PI / 2; this.arrowTri.position.y = 0.04; this.arrowTri.visible = false;
    this.group.add(this.arrowTri);
    const blob = new THREE.Mesh(geo('blob', () => new THREE.CircleGeometry(0.5, 16)), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.24, depthWrite: false }));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.015; this.group.add(blob);
    this.blob = blob;

    this.phase = Math.random() * 6;
    this.seed = Math.random() * 10;
    this.action = null;
    this.emote = null;
    this.lean = 0; this.side = 0; this.amp = 0; this.prevSpeed = 0; this.decel = 0;
    this.blinkT = 2 + Math.random() * 3;
    this.headYaw = 0; this.headPitch = 0;
    this.cur = Object.fromEntries(JOINTS.map((k) => [k, 0]));
    this.P = Object.fromEntries(JOINTS.map((k) => [k, 0]));
  }

  setControlled(on, color) {
    this.ring.visible = on; this.arrowTri.visible = on;
    if (color) { this.ring.material.color.set(color); }
  }

  play(type, dur = 0.6, opts = {}) { this.action = { type, t: 0, dur, ...opts }; }
  get busy() { return !!this.action; }

  // state: { speed, sprint, turn, t, look:{x,y,z}, ready, seated }
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    const t = s.t || 0;
    const P = this.P;
    const speed = s.speed || 0;
    const accel = (speed - this.prevSpeed) / Math.max(dt, 1e-3);
    this.prevSpeed = speed;
    this.decel += ((accel < -9 ? 1 : 0) - this.decel) * Math.min(1, dt * 8);
    const ampT = Math.min(1, speed / 7.6);
    this.amp += (ampT - this.amp) * Math.min(1, dt * 7);
    const amp = this.amp;
    const sprint = !!s.sprint && speed > 5;
    const walk = speed < 2.4;
    // קצב צעדים: הליכה, ריצה וספרינט
    const freq = speed < 0.25 ? 0 : walk ? 1.6 + speed * 0.22 : 2.15 + Math.min(1, (speed - 2.4) / 5) * 0.95;
    this.phase += dt * freq * Math.PI;
    const ph = this.phase;
    const sw = Math.sin(ph);
    const k = speed < 0.25 ? 0 : walk ? (speed / 2.4) * 0.45 : 0.45 + Math.min(1, (speed - 2.4) / 5) * 0.55;

    const leanT = (sprint ? 0.3 : 0.05 + k * 0.17) * (speed > 0.25 ? 1 : 0) - this.decel * 0.32;
    this.lean += (leanT - this.lean) * Math.min(1, dt * 6);
    this.side += ((-(s.turn || 0) * 0.08 * Math.min(1, speed / 4)) - this.side) * Math.min(1, dt * 5);
    this.side = Math.max(-0.3, Math.min(0.3, this.side));
    const idle = 1 - Math.min(1, speed / 0.6);
    const sway = Math.sin(t * 0.8 + this.seed);
    P.bx = this.lean; P.by = 0; P.bz = this.side + sway * 0.02 * idle;
    P.bpy = Math.abs(Math.cos(ph)) * (0.035 + k * 0.06) * Math.min(1, speed) + Math.sin(t * 1.7 + this.seed) * 0.006 * idle;
    P.px = 0; P.py = Math.sin(ph) * 0.12 * k;
    P.tx = k * 0.06 + (sprint ? 0.08 : 0); P.ty = -Math.sin(ph) * 0.16 * k; P.tz = 0;
    const hipA = walk ? 0.42 * Math.min(1, speed / 1.2) : 0.55 + k * 0.5;
    P.lhx = -sw * hipA; P.rhx = sw * hipA;
    const kneeA = walk ? 0.55 * Math.min(1, speed / 1.2) : 0.9 + k * 1.0;
    P.lkx = Math.max(0, Math.sin(ph + 1.4)) * kneeA + 0.06 + idle * 0.05;
    P.rkx = Math.max(0, Math.sin(ph + 1.4 + Math.PI)) * kneeA + 0.06 + idle * 0.05;
    P.lax = -P.lhx * 0.35 - P.lkx * 0.25; P.rax = -P.rhx * 0.35 - P.rkx * 0.25;
    P.lhz = -0.02 - idle * 0.03; P.rhz = 0.02 + idle * 0.03;
    const armA = walk ? 0.35 * Math.min(1, speed / 1.2) : 0.5 + k * 0.55;
    P.lsx = sw * armA - (sprint ? 0.1 : 0); P.rsx = -sw * armA - (sprint ? 0.1 : 0);
    P.lsy = 0; P.rsy = 0;
    P.lsz = -0.1 - idle * 0.04; P.rsz = 0.1 + idle * 0.04;
    P.lex = -(0.25 + k * 1.15) + Math.max(0, sw) * 0.25 * k; P.rex = -(0.25 + k * 1.15) + Math.max(0, -sw) * 0.25 * k;
    P.hx = -this.lean * 0.6; P.hy = 0; P.hz = -P.bz * 0.5;
    if (s.ready && speed < 1) { P.lkx += 0.25; P.rkx += 0.25; P.lhx -= 0.18; P.rhx -= 0.18; P.bx += 0.12; P.bpy -= 0.05; }
    if (s.look) {
      const gx = this.group.position.x, gz = this.group.position.z;
      const yawW = Math.atan2(s.look.x - gx, s.look.z - gz);
      let rel = yawW - this.group.rotation.y;
      rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const dist = Math.hypot(s.look.x - gx, s.look.z - gz);
      const yawT = Math.max(-1.05, Math.min(1.05, rel));
      const pitchT = Math.max(-0.5, Math.min(0.45, Math.atan2(1.7 - (s.look.y || 0), Math.max(1, dist)) * 0.7));
      this.headYaw += (yawT - this.headYaw) * Math.min(1, dt * 5);
      this.headPitch += (pitchT - this.headPitch) * Math.min(1, dt * 5);
      P.hy = this.headYaw * 0.75; P.ty += this.headYaw * 0.2; P.hx += this.headPitch;
    }
    if (s.seated) {
      P.bx = -0.05; P.bpy = -0.42; P.lhx = -1.45; P.rhx = -1.45; P.lkx = 1.5; P.rkx = 1.5; P.lax = -0.1; P.rax = -0.1;
      P.lsx = -0.55; P.rsx = -0.55; P.lex = -0.9; P.rex = -0.9; P.lsz = -0.15; P.rsz = 0.15; P.tx = 0.12; P.ty = 0; P.py = 0;
    }

    const [L, R] = this.legs;
    if (this.emote && !this.action) {
      const e = this.emote;
      if (e === 'headInHands') { P.lsx = -2.6; P.lsz = -0.45; P.rsx = -2.6; P.rsz = 0.45; P.lex = -1.9; P.rex = -1.9; P.bx = 0.18; P.hx = 0.4; }
      else if (e === 'clap') { const c = Math.sin(t * 15) * 0.22; P.lsx = -1.2; P.lsz = 0.4 + c; P.rsx = -1.2; P.rsz = -0.4 - c; P.lex = -0.5; P.rex = -0.5; }
      else if (e === 'cheer') { const c = Math.abs(Math.sin(t * 7)); P.lsx = -2.85; P.lsz = -0.35; P.rsx = -2.85; P.rsz = 0.35; P.lex = -0.25; P.rex = -0.25; P.bpy += c * 0.32; P.lkx = 0.3 + c * 0.4; P.rkx = P.lkx; P.hx = -0.25; }
      else if (e === 'hands-hips') { P.lsx = 0.15; P.lsz = -0.75; P.rsx = 0.15; P.rsz = 0.75; P.lex = -1.55; P.rex = -1.55; P.hx = 0.12; }
      else if (e === 'point') { P.rsx = -1.55; P.rsz = 0.2; P.rex = -0.05; P.ty = 0.3; }
      else if (e === 'call') { P.rsx = -2.9; P.rsz = 0.3; P.rex = -0.1; P.hx = -0.15; }
      else if (e === 'shout') { P.rsx = -1.3; P.rsz = 0.5; P.rex = -1.0; P.lsx = -0.3; P.hx = -0.1; }
      else if (e === 'anthem') { P.rsx = -0.4; P.rsy = -0.9; P.rsz = -0.05; P.rex = -2.0; P.lsx = 0.05; P.lsz = -0.05; P.lex = -0.1; P.hx = -0.08; P.bx = 0; P.lkx = 0.03; P.rkx = 0.03; P.lhx = 0; P.rhx = 0; }
      else if (e === 'shake') { P.rsx = -1.05; P.rsz = 0.12; P.rex = -0.35; P.lsx = 0.05; P.hx = -0.05; }
      else if (e === 'arms-behind') { P.lsx = 0.35; P.rsx = 0.35; P.lsz = 0.15; P.rsz = -0.15; P.lex = -1.1; P.rex = -1.1; P.bx = 0; }
      else if (e === 'stretch') { const c = Math.sin(t * 1.3 + this.seed); P.lsx = -2.9; P.rsx = -2.9; P.lsz = -0.15 + c * 0.2; P.rsz = 0.15 + c * 0.2; P.bz = c * 0.12; }
    }

    const a = this.action;
    if (a) {
      a.t += dt;
      const kk = Math.min(1, a.t / a.dur);
      const bell = Math.sin(Math.PI * kk);
      const legL = !!a.left;
      switch (a.type) {
        case 'kick': {
          const back = kk < 0.38 ? smooth(kk / 0.38) : 0;
          const fwd = kk >= 0.38 ? smooth(Math.min(1, (kk - 0.38) / 0.32)) : 0;
          const hip = kk < 0.38 ? -0.95 * back : -0.95 + 2.5 * fwd;
          const knee = kk < 0.38 ? 1.5 * back : 1.5 * (1 - fwd) + 0.1;
          if (legL) { P.lhx = -hip; P.lkx = knee; P.rkx = 0.35; P.rhx = 0.1; } else { P.rhx = -hip; P.rkx = knee; P.lkx = 0.35; P.lhx = 0.1; }
          const arm = legL ? 'r' : 'l';
          P[arm + 'sx'] = -0.7 * bell; P[arm + 'sz'] = (legL ? 1 : -1) * 1.0 * bell;
          P.bx = -0.18 * bell; P.bz = (legL ? 1 : -1) * 0.1 * bell; P.ty = (legL ? -1 : 1) * 0.35 * bell; P.hx = 0.35 * bell;
          P.bpy = -0.04 * bell;
          break;
        }
        case 'pass': {
          const swing = Math.sin(Math.PI * kk);
          if (legL) { P.lhx = -swing + 0.2; P.lhz = -0.38 * bell; P.lkx = 0.35; P.rkx = 0.3; } else { P.rhx = -swing + 0.2; P.rhz = 0.38 * bell; P.rkx = 0.35; P.lkx = 0.3; }
          P.ty = (legL ? -1 : 1) * 0.25 * bell; P.hx = 0.3 * bell; P.bx = 0.05;
          break;
        }
        case 'slide': {
          P.bx = -1.05; P.bpy = -0.1 + bell * 0.04;
          P.lhx = -1.35; P.rhx = -0.55; P.lkx = 0.1; P.rkx = 1.15;
          P.lsx = -0.5; P.lsz = -1.2; P.rsx = -0.5; P.rsz = 1.2; P.lex = -0.3; P.rex = -0.3; P.hx = 0.6;
          break;
        }
        case 'header': {
          P.bpy = bell * 1.4 * (a.h || 1);
          P.bx = 0.55 * Math.sin(Math.PI * Math.min(1, kk * 1.4)) - 0.15 * (1 - kk);
          P.hx = 0.7 * bell - 0.3 * (1 - kk);
          P.lsx = -0.7; P.lsz = -0.9; P.rsx = -0.7; P.rsz = 0.9; P.lex = -0.6; P.rex = -0.6;
          P.lkx = 0.9 * bell + 0.1; P.rkx = 0.6 * bell + 0.1; P.lhx = -0.3 * bell; P.rhx = 0.2 * bell;
          break;
        }
        case 'bicycle': {
          P.bpy = bell * 1.45;
          P.bx = -2.6 * Math.sin(Math.PI * 0.5 * Math.min(1, kk * 1.6));
          P.rhx = -2.2 * bell; P.lhx = 0.8 * bell; P.rkx = 0.2; P.lkx = 1.0;
          P.lsx = -1.5; P.lsz = -1.2; P.rsx = -1.5; P.rsz = 1.2; break;
        }
        case 'skill': {
          P.bz = Math.sin(kk * Math.PI * 3) * 0.32;
          P.ty = Math.sin(kk * Math.PI * 2) * 0.6;
          P.lhz = Math.max(0, Math.sin(kk * Math.PI * 2)) * 0.6; P.rhz = -Math.max(0, -Math.sin(kk * Math.PI * 2)) * 0.6;
          P.lkx += 0.3; P.rkx += 0.3; P.bpy -= 0.05;
          P.lsz = -0.5 - Math.max(0, Math.sin(kk * 6)) * 0.4; P.rsz = 0.5 + Math.max(0, -Math.sin(kk * 6)) * 0.4;
          break;
        }
        case 'dive': {
          const dir = a.dir || 1;
          const q = smooth(Math.min(1, kk * 2.2));
          P.bz = -dir * 1.4 * q;
          P.bpy = Math.sin(Math.PI * Math.min(1, kk * 1.2)) * (a.h || 0.7);
          P.lsx = -0.3; P.rsx = -0.3; P.lsz = -2.8 * (dir < 0 ? 1 : 0.55); P.rsz = 2.8 * (dir > 0 ? 1 : 0.55);
          P.lex = -0.1; P.rex = -0.1; P.lkx = 0.4; P.rkx = 0.2; P.lhz = -dir * 0.3; P.rhz = -dir * 0.3;
          break;
        }
        case 'catch': { P.lsx = -1.35; P.lsz = 0.3; P.rsx = -1.35; P.rsz = -0.3; P.lex = -1.0; P.rex = -1.0; P.bx = 0.15; P.lkx = 0.35; P.rkx = 0.35; break; }
        case 'throw': { const q = smooth(kk); P.lsx = -3 + 3.2 * q; P.rsx = -3 + 3.2 * q; P.lex = -0.6 * (1 - q); P.rex = -0.6 * (1 - q); P.bx = -0.3 + 0.55 * q; P.hx = -0.2 + 0.3 * q; break; }
        case 'cel_siu': {
          if (kk < 0.45) { const h = Math.abs(Math.sin(kk * Math.PI * 4)); P.bpy = h * 0.18; P.lsx = -2.6 + h * 0.5; P.rsx = -2.6 + h * 0.5; P.lsz = -0.3; P.rsz = 0.3; P.hx = -0.25; }
          else if (kk >= 0.45 && kk < 0.7) { const q = (kk - 0.45) / 0.25; P.bpy = Math.sin(Math.PI * q) * 1.65; P.by = Math.PI * q; P.lsx = -1.6; P.lsz = -0.6; P.rsx = -1.6; P.rsz = 0.6; P.lkx = 1.0; P.rkx = 1.0; }
          else if (kk >= 0.7) { P.by = Math.PI; P.lsx = 0.25; P.lsz = -1.25; P.rsx = 0.25; P.rsz = 1.25; P.lex = -0.1; P.rex = -0.1; P.lhz = -0.28; P.rhz = 0.28; P.lhx = 0; P.rhx = 0; P.lkx = 0.15; P.rkx = 0.15; P.bx = -0.18; P.hx = -0.35; P.ty = 0; P.py = 0; }
          break;
        }
        case 'cel_slide': {
          if (kk > 0.3) { P.bpy = -0.5; P.bx = -0.35; P.lhx = 0.1; P.rhx = 0.1; P.lkx = 1.6; P.rkx = 1.6; P.lsx = -2.8; P.lsz = -0.5; P.rsx = -2.8; P.rsz = 0.5; P.hx = -0.5; P.ty = 0; P.py = 0; }
          break;
        }
        case 'cel_jump': { const j = Math.abs(Math.sin(kk * Math.PI * 5)); P.bpy = j * 0.9; P.rsx = -2.9; P.rsz = 0.2; P.rex = -0.2; P.lsx = -0.3; P.lsz = -0.4; P.lkx = 0.8 * j; P.rkx = P.lkx; P.hx = -0.2; break; }
        case 'cel_heart': { P.lsx = -2.2; P.lsz = 0.55; P.rsx = -2.2; P.rsz = -0.55; P.lex = -1.4; P.rex = -1.4; P.hx = -0.15; P.bz = Math.sin(kk * 8) * 0.05; break; }
        case 'cel_dance': {
          const d = Math.sin(kk * Math.PI * 8);
          P.bz = d * 0.22; P.bpy = Math.abs(d) * 0.12 - 0.04;
          P.lsx = -1.4 + d * 0.8; P.lsz = -0.9; P.rsx = -1.4 - d * 0.8; P.rsz = 0.9; P.lex = -1.2; P.rex = -1.2;
          P.lhx = -Math.max(0, d) * 0.6; P.rhx = -Math.max(0, -d) * 0.6; P.lkx = Math.max(0, d); P.rkx = Math.max(0, -d);
          break;
        }
        case 'cel_plane': {
          // ידיים לצדדים כמו כנפיים, נטייה מצד לצד
          const d = Math.sin(kk * Math.PI * 4);
          P.lsx = 0; P.lsz = -1.5; P.rsx = 0; P.rsz = 1.5; P.lex = 0; P.rex = 0; P.bz = d * 0.28; P.bx = 0.12; P.hx = -0.1;
          break;
        }
        case 'cel_salute': {
          // הצדעה לקהל
          const q = smooth(Math.min(1, kk * 3));
          P.rsx = -2.3 * q; P.rsz = 0.75 * q; P.rex = -2.1 * q; P.lsx = 0.1; P.lsz = -0.15; P.hx = -0.1; P.bx = -0.05;
          break;
        }
        case 'cel_flex': {
          // שרירים: שתי ידיים מכופפות למעלה
          const pulse = 0.15 * Math.abs(Math.sin(kk * Math.PI * 6));
          P.lsx = -0.2; P.lsz = -1.45 - pulse; P.rsx = -0.2; P.rsz = 1.45 + pulse; P.lex = -1.9; P.rex = -1.9; P.hx = -0.2; P.bx = -0.08;
          break;
        }
        case 'cel_backflip': {
          // סלטה לאחור: קפיצה גבוהה וסיבוב שלם של הגוף
          if (kk < 0.2) { const q = kk / 0.2; P.lkx = 0.9 * q; P.rkx = 0.9 * q; P.bpy = -0.25 * q; P.lsx = 0.6 * q; P.rsx = 0.6 * q; }
          else if (kk < 0.62) { const q = (kk - 0.2) / 0.42; P.bpy = Math.sin(Math.PI * q) * 2.1; P.bx = -Math.PI * 2 * smooth(q); P.lkx = 1.5; P.rkx = 1.5; P.lsx = -2.6; P.rsx = -2.6; }
          else { const q = Math.min(1, (kk - 0.62) / 0.15); P.lsx = -2.8 * q; P.lsz = -0.4; P.rsx = -2.8 * q; P.rsz = 0.4; P.lkx = 0.4 * (1 - q); P.rkx = 0.4 * (1 - q); }
          break;
        }
        case 'cel_knee': {
          const q = smooth(Math.min(1, kk * 2));
          P.bpy = -0.55 * q; P.bx = -0.25 * q; P.lhx = 0.05; P.rhx = 0.05; P.lkx = 1.65 * q; P.rkx = 1.65 * q; P.lax = 0.6; P.rax = 0.6;
          P.lsx = -2.7; P.lsz = -0.55; P.rsx = -2.7; P.rsz = 0.55; P.lex = -0.2; P.rex = -0.2; P.hx = -0.55; P.ty = 0; P.py = 0;
          break;
        }
        case 'cel_robot': {
          // רובוט: תנועות חדות של ידיים וראש
          const st = Math.floor(kk * 8) % 4;
          P.lsx = st % 2 ? -1.55 : -0.2; P.rsx = st % 2 ? -0.2 : -1.55; P.lex = -1.57; P.rex = -1.57; P.hy = [0.5, 0, -0.5, 0][st]; P.bx = 0;
          break;
        }
        case 'cel_windmill': {
          // טחנת רוח: יד אחת מסתובבת במעגל
          const a2 = kk * Math.PI * 8;
          P.rsx = -Math.PI + Math.cos(a2) * Math.PI; P.rsz = 0.25; P.rex = -0.05; P.lsx = 0.2; P.lsz = -0.4; P.bx = -0.05;
          break;
        }
        case 'cel_shush': {
          // אצבע על השפתיים מול הקהל
          P.rsx = -1.35; P.rsz = 0.55; P.rex = -2.3; P.lsx = -0.15; P.lsz = -0.3; P.hx = -0.1; P.bx = -0.05;
          break;
        }
        case 'cel_bow': {
          const q = smooth(Math.min(1, kk * 2.2)) * (kk > 0.8 ? (1 - kk) / 0.2 : 1);
          P.bx = 0.85 * q; P.hx = 0.3 * q; P.lsx = 0.3; P.rsx = -0.9 * q; P.rsz = 0.9 * q; P.rex = -1.4 * q; P.lex = -0.2;
          break;
        }
        case 'cel_fist': {
          // קפיצה עם אגרוף לשמיים
          const j = Math.abs(Math.sin(kk * Math.PI * 3));
          P.bpy = j * 0.45; P.rsx = -3.0; P.rsz = 0.15; P.rex = -0.15; P.lsx = -0.8; P.lsz = -0.3; P.lex = -1.6; P.lkx = j * 0.6; P.rkx = j * 0.6; P.hx = -0.3;
          break;
        }
        case 'cel_phone': {
          // שיחת טלפון: יד ליד האוזן
          P.rsx = -1.2; P.rsz = 1.0; P.rex = -2.5; P.lsx = 0.1; P.lsz = -0.5; P.lex = -1.4; P.hz = 0.2 + Math.sin(kk * 14) * 0.05; P.hy = 0.15;
          break;
        }
        case 'cel_sleep': {
          // תנומה: נשכב על הדשא עם הידיים מתחת לראש
          const q = smooth(Math.min(1, kk * 2.5));
          P.bx = -1.5 * q; P.bpy = -0.85 * q; P.lsx = -2.8 * q; P.rsx = -2.8 * q; P.lsz = -0.9 * q; P.rsz = 0.9 * q; P.lex = -2.2 * q; P.rex = -2.2 * q; P.lkx = 0.3; P.rkx = 0.9 * q; P.rhx = -0.6 * q;
          break;
        }
        case 'wave': { P.rsx = -2.7; P.rsz = 0.3 + Math.sin(kk * 18) * 0.35; P.rex = -0.3; break; }
        case 'stumble': { P.bx = 0.55 * bell; P.bz = 0.3 * bell; P.lsx = -0.8 * bell; P.rsx = -0.6 * bell; P.lsz = -0.8 * bell; P.rsz = 0.8 * bell; break; }
        default: break;
      }
      if (a.t >= a.dur) { if (a.hold) a.t = a.dur; else this.action = null; }
    }

    // החלה רכה של כל המפרקים: מעברים טבעיים בין תנועות
    const C = this.cur;
    const f = Math.min(1, dt * (a ? 26 : 14));
    for (const key of JOINTS) C[key] += (P[key] - C[key]) * f;
    this.body.rotation.set(C.bx, C.by, C.bz);
    this.body.position.y = C.bpy;
    this.pelvis.rotation.set(C.px, C.py, 0);
    this.torso.rotation.set(C.tx, C.ty, C.tz);
    this.head.rotation.set(C.hx, C.hy, C.hz);
    const [AL, AR] = this.arms;
    AL.sh.rotation.set(C.lsx, C.lsy, C.lsz); AR.sh.rotation.set(C.rsx, C.rsy, C.rsz);
    AL.elbow.rotation.x = C.lex; AR.elbow.rotation.x = C.rex;
    L.hip.rotation.set(C.lhx, 0, C.lhz); R.hip.rotation.set(C.rhx, 0, C.rhz);
    L.knee.rotation.x = C.lkx; R.knee.rotation.x = C.rkx;
    L.ankle.rotation.x = C.lax; R.ankle.rotation.x = C.rax;
    const breathe = 1 + Math.sin(t * (1.6 + amp * 1.5) + this.seed) * (0.014 + amp * 0.012);
    this.chest.scale.set(1, breathe, 0.66 * (1 + (breathe - 1) * 1.6));
    if (this.eyes) {
      this.blinkT -= dt;
      const closed = this.blinkT < 0.12 && this.blinkT > 0;
      if (this.blinkT <= 0) this.blinkT = 2.5 + Math.random() * 3.5;
      for (const e of this.eyes) e.scale.y = closed ? 0.15 : 1;
    }
    if (this.mouth) {
      const open = this.emote === 'cheer' || this.emote === 'shout' || (a && /cel_/.test(a.type)) ? 1 : sprint ? 0.45 : 0;
      this.mouth.scale.y = 0.25 + open * 0.75;
    }
    this.blob.scale.setScalar(1 - Math.min(0.6, Math.max(0, C.bpy) * 0.4));
    if (this.ring.visible) { const pulse = 1 + Math.sin(t * 6) * 0.06; this.ring.scale.set(pulse, pulse, 1); }
  }
}

// זקן יציב לפי שם
// שחקנים מוכרים עם זקן או שפם (לפי מה שרואים בהם במגרש)
const KNOWN_BEARD = [
  [/messi|מסי/i, 'full'], [/salah|סלאח/i, 'full'], [/sergio ramos|סרחיו ראמוס/i, 'full'], [/rodri\b|רודרי/i, 'full'], [/lautaro|לאוטרו/i, 'full'],
  [/valverde|ואלברדה/i, 'full'], [/bruno fernandes|ברונו פרננדש/i, 'full'], [/casemiro|קאסמירו/i, 'stubble'], [/neymar|ניימאר/i, 'stubble'],
  [/griezmann|גריזמן/i, 'stubble'], [/enzo fern/i, 'full'], [/ødegaard|odegaard|אודגור/i, 'stubble'], [/kane\b|קיין/i, 'stubble'],
  [/lewandowski|לבנדובסקי/i, 'stubble'], [/modri|מודריץ׳/i, 'stubble'], [/van dijk|ואן דייק/i, 'full'], [/tchouam|צ׳ואמני/i, 'stubble'],
  [/פירלו|pirlo/i, 'long'], [/בופון|buffon/i, 'stubble'], [/זיקו|zico/i, 'mustache'], [/ריבאלדו|rivaldo/i, 'stubble'], [/פושקאש|puskas/i, 'stubble'],
  [/ואן באסטן|van basten/i, 'stubble'], [/רוד חוליט|gullit/i, 'mustache'], [/מתיאוס|matthäus|matthaus/i, 'mustache'], [/ערן זהבי|zahavi/i, 'full'],
  [/אלי אוחנה|ohana/i, 'mustache'], [/שפיגלר|spiegler/i, 'mustache'], [/ברקוביץ׳|berkovic/i, 'stubble'],
];
export function beardFor(name, age = 26) {
  const n = String(name || '');
  for (const [re, style] of KNOWN_BEARD) if (re.test(n)) return style;
  let h = 0;
  for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const v = Math.abs(h) % 20;
  if (age < 21) return v < 3 ? 'stubble' : null;
  return v < 3 ? 'full' : v < 6 ? 'stubble' : v < 8 ? 'goatee' : v < 9 ? 'mustache' : null;
}
