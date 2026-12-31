// האצטדיון: דשא חי, קווים, שערים ורשתות, יציעים עם קהל, זרקורים, שלטי לד ותאורה.
import * as THREE from 'three';

import { PITCH_W, PITCH_D, HALF_W, HALF_D, GOAL_HALF, GOAL_H, BALL_R, NET_DEPTH } from './dims.js';
export { PITCH_W, PITCH_D, HALF_W, HALF_D, GOAL_HALF, GOAL_H, BALL_R, NET_DEPTH };

function pitchTexture(maxAniso) {
  const W = 1024, H = 640, ppu = W / PITCH_W;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const stripes = 14;
  for (let i = 0; i < stripes; i++) {
    g.fillStyle = i % 2 ? '#25862f' : '#1e762a';
    g.fillRect((i * W) / stripes, 0, W / stripes + 1, H);
  }
  // רעש עדין לתחושת דשא
  const img = g.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 14;
    img.data[i] += n * 0.4; img.data[i + 1] += n; img.data[i + 2] += n * 0.3;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 4;
  const m = 3;
  g.strokeRect(m, m, W - 2 * m, H - 2 * m);
  g.beginPath(); g.moveTo(W / 2, m); g.lineTo(W / 2, H - m); g.stroke();
  g.beginPath(); g.arc(W / 2, H / 2, 74, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.92)';
  g.beginPath(); g.arc(W / 2, H / 2, 5, 0, Math.PI * 2); g.fill();
  const boxD = 20.1 * ppu, boxW = 49.1 * ppu, sixD = 6.7 * ppu, sixW = 22.3 * ppu, spot = 13.4 * ppu;
  for (const side of [0, 1]) {
    const x0 = side ? W - m : m, s = side ? -1 : 1;
    g.strokeRect(side ? x0 - boxD : x0, H / 2 - boxW / 2, boxD, boxW);
    g.strokeRect(side ? x0 - sixD : x0, H / 2 - sixW / 2, sixD, sixW);
    g.beginPath(); g.arc(x0 + s * spot, H / 2, 4, 0, Math.PI * 2); g.fill();
    g.beginPath();
    const a = Math.acos((boxD - spot) / 74);
    if (side) g.arc(x0 - spot, H / 2, 74, Math.PI - a, Math.PI + a); else g.arc(x0 + spot, H / 2, 74, -a, a);
    g.stroke();
    // קשתות קרן
    g.beginPath(); g.arc(x0, m, 10, side ? Math.PI / 2 : 0, side ? Math.PI : Math.PI / 2); g.stroke();
    g.beginPath(); g.arc(x0, H - m, 10, side ? Math.PI : -Math.PI / 2, side ? Math.PI * 1.5 : 0); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(226,232,240,0.95)';
  g.lineWidth = 3;
  g.beginPath();
  for (let i = 0; i <= 64; i += 16) { g.moveTo(i, 0); g.lineTo(i, 64); g.moveTo(0, i); g.lineTo(64, i); }
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// דגל אוהדים: פסים או חצוי בשני צבעים
function flagTexture(a, b, kind) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, 64, 40);
  g.fillStyle = b;
  if (kind === 0) for (let k = 0; k < 4; k++) g.fillRect(k * 16 + 8, 0, 8, 40);
  else if (kind === 1) g.fillRect(0, 13, 64, 14);
  else { g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 40); g.lineTo(64, 28); g.lineTo(18, 0); g.fill(); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}

function ledTexture(text, color) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 1024, 0);
  grd.addColorStop(0, '#020617'); grd.addColorStop(0.5, '#0b1220'); grd.addColorStop(1, '#020617');
  g.fillStyle = grd; g.fillRect(0, 0, 1024, 64);
  g.font = '900 40px Heebo, Arial';
  g.fillStyle = color;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.direction = 'rtl';
  for (let i = 0; i < 3; i++) g.fillText(text, 170 + i * 340, 34);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildStadium(scene, { quality = 'high', homeColor = '#22c55e', awayColor = '#38bdf8', renderer = null, capacity = 40000, stadiumName = '', homeName = '', awayName = '' } = {}) {
  const low = quality === 'low';
  scene.background = new THREE.Color('#0b1628');
  scene.fog = new THREE.FogExp2('#0b1628', 0.0028);

  const hemi = new THREE.HemisphereLight('#d6e4ff', '#3a5a2a', 0.88);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff7e6', 1.05);
  sun.position.set(-40, 90, 50);
  sun.castShadow = true;
  const sm = low ? 1024 : 2048;
  sun.shadow.mapSize.set(sm, sm);
  const sc = sun.shadow.camera;
  sc.left = -80; sc.right = 80; sc.top = 60; sc.bottom = -60; sc.near = 10; sc.far = 220;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);
  // אור קונטור מהצד השני: מפריד את השחקנים מהדשא
  const rim = new THREE.DirectionalLight('#cfe3ff', 0.42);
  rim.position.set(50, 40, -70);
  scene.add(rim);
  // סביבת השתקפויות רכה (שמיים כהים וזרקורים) לנעליים, לעור ולכדור
  if (renderer && !low && renderer.domElement && typeof THREE.PMREMGenerator === 'function') {
    try {
      const envScene = new THREE.Scene();
      const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.MeshBasicMaterial({ color: '#1e3a5f', side: THREE.BackSide }));
      envScene.add(sky);
      const ground = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: '#1f5a2a' }));
      ground.rotation.x = -Math.PI / 2; ground.position.y = -6; envScene.add(ground);
      for (const [x, z] of [[-30, -30], [30, -30], [-30, 30], [30, 30]]) {
        const lamp = new THREE.Mesh(new THREE.PlaneGeometry(12, 5), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
        lamp.position.set(x, 22, z); lamp.lookAt(0, 0, 0); envScene.add(lamp);
      }
      const pm = new THREE.PMREMGenerator(renderer);
      const rt = pm.fromScene(envScene, 0.04);
      scene.environment = rt.texture;
      if (scene.environmentIntensity !== undefined) scene.environmentIntensity = 0.55;
      hemi.intensity = 0.52;
      pm.dispose();
    } catch (e) { /* אין תמיכה: ממשיכים בלי */ }
  }

  const aniso = renderer ? renderer.capabilities.getMaxAnisotropy() : 4;
  // משטח בטיחות
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W + 88, PITCH_D + 88), new THREE.MeshStandardMaterial({ color: '#14532d', roughness: 1, envMapIntensity: 0.15 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -0.02; apron.receiveShadow = true;
  scene.add(apron);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(PITCH_W, PITCH_D), new THREE.MeshStandardMaterial({ map: pitchTexture(aniso), roughness: 0.92, metalness: 0, envMapIntensity: 0.15 }));
  pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true;
  scene.add(pitch);

  // שערים
  const postMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, metalness: 0.1 });
  const netMat = new THREE.MeshStandardMaterial({ map: netTexture(), color: '#e2e8f0', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.05 });
  netMat.map.repeat.set(5, 3);
  const goals = [];
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    g.position.x = s * HALF_W;
    const postGeo = new THREE.CylinderGeometry(0.11, 0.11, GOAL_H, 12);
    for (const z of [-GOAL_HALF, GOAL_HALF]) { const p = new THREE.Mesh(postGeo, postMat); p.position.set(0, GOAL_H / 2, z); p.castShadow = true; g.add(p); }
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, GOAL_HALF * 2 + 0.22, 12), postMat);
    bar.rotation.x = Math.PI / 2; bar.position.set(0, GOAL_H, 0); bar.castShadow = true; g.add(bar);
    const net = new THREE.Group();
    const back = new THREE.Mesh(new THREE.PlaneGeometry(GOAL_HALF * 2, GOAL_H, 12, 6), netMat);
    back.position.set(s * NET_DEPTH, GOAL_H / 2, 0); back.rotation.y = Math.PI / 2; net.add(back);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(NET_DEPTH, GOAL_HALF * 2), netMat);
    top.rotation.x = -Math.PI / 2; top.position.set(s * NET_DEPTH / 2, GOAL_H, 0); net.add(top);
    for (const z of [-GOAL_HALF, GOAL_HALF]) { const side = new THREE.Mesh(new THREE.PlaneGeometry(NET_DEPTH, GOAL_H), netMat); side.position.set(s * NET_DEPTH / 2, GOAL_H / 2, z); net.add(side); }
    g.add(net);
    const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, GOAL_HALF * 2, 6), postMat);
    backBar.rotation.x = Math.PI / 2; backBar.position.set(s * NET_DEPTH, 0.05, 0); g.add(backBar);
    scene.add(g);
    goals.push({ side: s, group: g, net, back, ripple: 0, basePos: back.geometry.attributes.position.array.slice() });
  }

  // דגלי קרן
  const flagMat = new THREE.MeshStandardMaterial({ color: '#facc15', side: THREE.DoubleSide, emissive: '#854d0e', emissiveIntensity: 0.3 });
  const flags = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.8, 6), postMat);
    pole.position.set(sx * HALF_W, 0.9, sz * HALF_D); scene.add(pole);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.45, 4, 1), flagMat);
    f.position.set(sx * HALF_W + 0.35, 1.55, sz * HALF_D); scene.add(f);
    flags.push(f);
  }

  // יציעים עם קהל
  // גודל היציעים לפי קיבולת האצטדיון האמיתי, והמושבים בצבע קבוצת הבית
  const seatTint = new THREE.Color(homeColor).lerp(new THREE.Color('#0f172a'), 0.72);
  const standMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 });
  const seatMat = new THREE.MeshStandardMaterial({ color: seatTint, roughness: 0.8 });
  const fanColors = ['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#f8fafc', homeColor, awayColor].map((c) => new THREE.Color(c));
  const fanGeo = new THREE.BoxGeometry(0.58, 0.78, 0.44);
  const headGeo = new THREE.SphereGeometry(0.2, low ? 5 : 7, low ? 4 : 5);
  const skinTones = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#f5d6c6'].map((c) => new THREE.Color(c));
  const homeFanCols = [homeColor, homeColor, homeColor, '#f8fafc'].map((c) => new THREE.Color(c));
  const awayFanCols = [awayColor, awayColor, '#f8fafc'].map((c) => new THREE.Color(c));
  const fanMat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const fansData = [];
  const cap = Math.max(4000, Math.min(90000, capacity || 40000));
  const tiers = Math.max(4, Math.min(low ? 7 : 14, Math.round(3 + cap / 7000)));
  const endTiers = Math.max(3, tiers - (cap < 20000 ? 2 : 1));
  const emptyP = cap < 12000 ? 0.3 : cap < 25000 ? 0.18 : 0.08;
  const sides = [
    { len: PITCH_W + 30, cx: 0, cz: -(HALF_D + 12), rot: 0, tiers },
    { len: PITCH_W + 30, cx: 0, cz: HALF_D + 12, rot: Math.PI, tiers },
    { len: PITCH_D + 20, cx: -(HALF_W + 14), cz: 0, rot: Math.PI / 2, tiers: endTiers },
    { len: PITCH_D + 20, cx: HALF_W + 14, cz: 0, rot: -Math.PI / 2, tiers: endTiers },
  ];
  const spacing = low ? 1.6 : 1.15;
  for (const s of sides) {
    const grp = new THREE.Group();
    grp.position.set(s.cx, 0, s.cz); grp.rotation.y = s.rot;
    const tiers = s.tiers;
    for (let t = 0; t < tiers; t++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(s.len, 1.2, 2.2), t % 2 ? seatMat : standMat);
      step.position.set(0, 0.6 + t * 1.2, -t * 2.2);
      step.receiveShadow = !low;
      grp.add(step);
      const n = Math.floor(s.len / spacing);
      for (let i = 0; i < n; i++) {
        if (Math.random() < emptyP) continue;
        fansData.push({ grp, x: -s.len / 2 + i * spacing + (Math.random() - 0.5) * 0.3, y: 1.2 + t * 1.2 + 0.4, z: -t * 2.2 + (Math.random() - 0.5) * 0.4, c: (s.rot === Math.PI / 2 && i > n * 0.25 && i < n * 0.75 && Math.random() < 0.8 ? awayFanCols[Math.floor(Math.random() * awayFanCols.length)] : Math.random() < 0.62 ? homeFanCols[Math.floor(Math.random() * homeFanCols.length)] : fanColors[Math.floor(Math.random() * fanColors.length)]), skin: skinTones[Math.floor(Math.random() * skinTones.length)], hs: 0.88 + Math.random() * 0.24, ph: Math.random() * 6.28, along: i / n, scarf: Math.random() < (low ? 0.12 : 0.3) });
      }
    }
    // היציע הקרוב למצלמה (rot = PI) בלי גג ובלי קיר אחורי: המצלמה של השידור יושבת מעליו,
    // והגג או הקיר היו מסתירים את המגרש. כמו בשידור טלוויזיה, רואים רק את השורות הראשונות שלו
    const near = s.rot === Math.PI;
    s.near = near;
    // גג (באצטדיונים קטנים רק ליציע המרכזי)
    if (!near && (cap >= 16000 || s.rot === 0)) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(s.len + 6, 0.6, tiers * 2.2 + 8), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.6, metalness: 0.4 }));
    roof.position.set(0, tiers * 1.2 + 9, -(tiers * 2.2) / 2 + 1); grp.add(roof);
    }
    if (!near) {
      const back = new THREE.Mesh(new THREE.BoxGeometry(s.len + 6, tiers * 1.2 + 9, 0.6), standMat);
      back.position.set(0, (tiers * 1.2 + 9) / 2, -tiers * 2.2 - 0.8); grp.add(back);
    }
    // שלטי לד
    scene.add(grp);
    s.grp = grp;
  }
  const fans = new THREE.InstancedMesh(fanGeo, fanMat, fansData.length);
  const heads = new THREE.InstancedMesh(headGeo, fanMat, fansData.length);
  const headUp = new THREE.Vector3(0, 0.58, 0);
  const tmp = new THREE.Object3D();
  const world = new THREE.Vector3();
  fansData.forEach((f, i) => {
    tmp.position.set(f.x, f.y, f.z);
    f.grp.updateMatrixWorld(true);
    tmp.position.applyMatrix4(f.grp.matrixWorld);
    tmp.rotation.set(0, f.grp.rotation.y, 0);
    tmp.updateMatrix();
    f.base = tmp.position.clone();
    f.rotY = f.grp.rotation.y;
    fans.setMatrixAt(i, tmp.matrix);
    fans.setColorAt(i, f.c);
    tmp.position.add(headUp); tmp.updateMatrix();
    heads.setMatrixAt(i, tmp.matrix);
    heads.setColorAt(i, f.skin);
  });
  heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(heads);
  fans.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(fans);

  // שלטי לד סביב המגרש
  const ledTexts = [[stadiumName ? `ברוכים הבאים ל${stadiumName}` : 'משחק ניתאי • ערב של אלופים', '#38bdf8'], [homeName && awayName ? `${homeName} • ${awayName}` : '⚽ כדורגל חי בתלת-ממד', '#22c55e'], ['משחק ניתאי • ערב של אלופים', '#facc15'], ['הקהל שלנו • השחקן ה-12', '#f472b6']];
  const leds = [];
  const ledMats = ledTexts.map(([t, c]) => new THREE.MeshBasicMaterial({ map: ledTexture(t, c), toneMapped: false }));
  for (const [x, z, ry, len] of [[0, -(HALF_D + 3.2), 0, PITCH_W], [0, HALF_D + 3.2, Math.PI, PITCH_W], [-(HALF_W + 4), 0, Math.PI / 2, PITCH_D - 20], [HALF_W + 4, 0, -Math.PI / 2, PITCH_D - 20]]) {
    const mat = ledMats[leds.length % ledMats.length].clone();
    mat.map = mat.map.clone(); mat.map.needsUpdate = true;
    mat.map.repeat.set(len / 64, 1);
    const b = new THREE.Mesh(new THREE.BoxGeometry(len, 1.0, 0.25), [standMat, standMat, standMat, standMat, mat, standMat]);
    b.position.set(x, 0.5, z); b.rotation.y = ry;
    scene.add(b);
    leds.push({ mesh: b, mat, idx: leds.length });
  }

  // זרקורים
  const lightMat = new THREE.MeshBasicMaterial({ color: '#fffbeb', toneMapped: false });
  const towerMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6, roughness: 0.4 });
  const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,250,230,1)'); r.addColorStop(0.25, 'rgba(255,240,200,0.55)'); r.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const glows = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 46, 8), towerMat);
    tower.position.set(sx * (HALF_W + 24), 23, sz * (HALF_D + 22)); scene.add(tower);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 4, 0.6), lightMat);
    panel.position.set(sx * (HALF_W + 24), 47, sz * (HALF_D + 22)); panel.lookAt(0, 0, 0); scene.add(panel);
    const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#fff7e6', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    spr.scale.set(26, 26, 1); spr.position.copy(panel.position); scene.add(spr);
    glows.push(spr);
  }

  // הבזקי מצלמות בקהל
  const flashMat = new THREE.SpriteMaterial({ map: glowTex, color: '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const flashes = [];
  for (let i = 0; i < (low ? 6 : 16); i++) { const s = new THREE.Sprite(flashMat.clone()); s.scale.set(1.6, 1.6, 1); s.visible = false; scene.add(s); flashes.push({ s, t: 0 }); }

  // מגדלי דגלים בקהל
  const banners = [];
  for (let i = 0; i < (low ? 10 : 26); i++) {
    const f = fansData[Math.floor(Math.random() * fansData.length)];
    if (!f) break;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.4, 6, 2), new THREE.MeshStandardMaterial({ map: flagTexture(i % 5 === 4 ? awayColor : homeColor, i % 3 === 0 ? '#ffffff' : '#0b1220', i % 3), side: THREE.DoubleSide, roughness: 0.8 }));
    m.position.copy(f.base).add(new THREE.Vector3(0, 1.8, 0));
    m.rotation.y = f.rotY;
    scene.add(m);
    banners.push({ m, ph: Math.random() * 6, base: m.geometry.attributes.position.array.slice() });
  }

  // טיפו: שלט ענק בצבעי קבוצת הבית ביציע שמאחורי השער
  if (homeName) {
    const tc = document.createElement('canvas'); tc.width = 1024; tc.height = 256;
    const tg = tc.getContext('2d');
    const stripes = 8;
    for (let k = 0; k < stripes; k++) { tg.fillStyle = k % 2 ? homeColor : '#ffffff'; tg.fillRect((k * 1024) / stripes, 0, 1024 / stripes + 1, 256); }
    tg.fillStyle = 'rgba(5,10,20,.55)'; tg.fillRect(0, 70, 1024, 116);
    tg.font = '900 84px Heebo, Arial, sans-serif'; tg.textAlign = 'center'; tg.textBaseline = 'middle'; tg.fillStyle = '#ffffff';
    tg.direction = 'rtl'; tg.fillText(`קדימה ${homeName}`, 512, 130);
    const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
    const end = sides[2];
    const tifo = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(46, end.len * 0.62), end.tiers * 1.2 * 0.9), new THREE.MeshStandardMaterial({ map: tt, roughness: 0.9 }));
    tifo.position.set(0, 1.2 + end.tiers * 0.6, -end.tiers * 1.1 + 0.5);
    tifo.rotation.x = -Math.atan2(1.2, 2.2);
    end.grp.add(tifo);
  }

  // צעיפים: חלק מהאוהדים מרימים צעיף בצבעי הקבוצה בשער, בטקס ובשירה
  const scarfIdx = fansData.map((f, i) => (f.scarf ? i : -1)).filter((i) => i >= 0);
  const scarfMat = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  const scarves = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 0.2, 0.03), scarfMat, Math.max(1, scarfIdx.length));
  const scarfCols = [new THREE.Color(homeColor), new THREE.Color('#f8fafc'), new THREE.Color(homeColor).lerp(new THREE.Color('#000000'), 0.35)];
  scarfIdx.forEach((fi, k) => { scarves.setColorAt(k, scarfCols[k % scarfCols.length]); });
  if (scarves.instanceColor) scarves.instanceColor.needsUpdate = true;
  scene.add(scarves);
  let scarfUntil = 0;
  function raiseScarves(sec = 6) { scarfUntil = Math.max(scarfUntil, performance.now() / 1000 + sec); }

  // מסכי ענק מעל היציעים מאחורי השערים: תוצאה, שעון והודעות
  const screens = [];
  const scrState = { home: homeName || 'בית', away: awayName || 'חוץ', hc: homeColor, ac: awayColor, hs: 0, as: 0, clock: '0\'', msg: '' };
  function drawScreen(cv) {
    const g = cv.getContext('2d');
    if (!g) return;
    const W = cv.width, H = cv.height;
    const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#071226'); bg.addColorStop(1, '#0f2a52');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,0.05)'; for (let x = 0; x < W; x += 6) g.fillRect(x, 0, 2, H);
    if (scrState.msg) {
      g.fillStyle = '#facc15'; g.font = '900 150px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(scrState.msg, W / 2, H / 2 + 6);
    } else {
      g.fillStyle = scrState.hc; g.fillRect(24, 50, 22, H - 100);
      g.fillStyle = scrState.ac; g.fillRect(W - 46, 50, 22, H - 100);
      g.fillStyle = '#f8fafc'; g.textBaseline = 'middle';
      g.font = '800 60px Arial'; g.textAlign = 'left'; g.direction = 'rtl';
      g.textAlign = 'center';
      g.fillText(String(scrState.home).slice(0, 14), W * 0.24, H * 0.5);
      g.fillText(String(scrState.away).slice(0, 14), W * 0.76, H * 0.5);
      g.font = '900 140px Arial'; g.direction = 'ltr';
      g.fillText(`${scrState.hs} - ${scrState.as}`, W / 2, H * 0.46);
      g.fillStyle = '#22c55e'; g.fillRect(W / 2 - 90, H - 70, 180, 50);
      g.fillStyle = '#04110a'; g.font = '900 40px Arial'; g.fillText(scrState.clock, W / 2, H - 45);
    }
  }
  if (typeof document !== 'undefined') {
    for (const idx of [2, 3]) {
      const sd = sides[idx]; if (!sd || !sd.grp) continue;
      const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 320;
      drawScreen(cv);
      const tex = new THREE.CanvasTexture(cv);
      if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(23.4, 7.8, 0.6), new THREE.MeshStandardMaterial({ color: '#0b1220', roughness: 0.5, metalness: 0.6 }));
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 7), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      const roofY = sd.tiers * 1.2 + 9;
      frame.position.set(0, roofY - 4.6, 4.2); scr.position.set(0, roofY - 4.6, 4.55);
      sd.grp.add(frame); sd.grp.add(scr);
      screens.push({ cv, tex });
    }
  }
  let scrKey = '';
  function setScreens(st) {
    Object.assign(scrState, st || {});
    const key = JSON.stringify(scrState);
    if (key === scrKey) return;
    scrKey = key;
    for (const sc of screens) { drawScreen(sc.cv); sc.tex.needsUpdate = true; }
  }

  let ledTimer = 0, ledCycle = 0;
  function update(dt, t, excitement = 0.3) {
    const nowS = performance.now() / 1000;
    const scarfOn = nowS < scarfUntil;
    // גלי קהל והתלהבות
    const wave = (t * 0.25) % 1;
    for (let i = 0; i < fansData.length; i++) {
      const f = fansData[i];
      let jump = Math.max(0, Math.sin(t * (3 + excitement * 5) + f.ph)) * 0.25 * excitement;
      const dw = Math.abs(f.along - wave);
      if (dw < 0.05) jump += (0.05 - dw) * 24;
      tmp.position.set(f.base.x, f.base.y + jump, f.base.z);
      tmp.rotation.set(0, f.rotY, 0);
      tmp.scale.set(1, (1 + jump * 0.3) * f.hs, 1);
      tmp.updateMatrix();
      fans.setMatrixAt(i, tmp.matrix);
      tmp.position.y += 0.58 * (1 + jump * 0.3) * f.hs; tmp.scale.set(1, 1, 1); tmp.updateMatrix();
      heads.setMatrixAt(i, tmp.matrix);
    }
    fans.instanceMatrix.needsUpdate = true;
    heads.instanceMatrix.needsUpdate = true;
    for (let k = 0; k < scarfIdx.length; k++) {
      const f = fansData[scarfIdx[k]];
      if (scarfOn) {
        const sway = Math.sin(t * 5 + f.ph) * 0.35;
        tmp.position.set(f.base.x, f.base.y + 1.25 * f.hs + Math.abs(sway) * 0.12, f.base.z);
        tmp.rotation.set(0, f.rotY, sway * 0.5); tmp.scale.set(1, 1, 1);
      } else { tmp.position.set(f.base.x, -50, f.base.z); tmp.scale.set(0.001, 0.001, 0.001); }
      tmp.updateMatrix(); scarves.setMatrixAt(k, tmp.matrix);
    }
    scarves.instanceMatrix.needsUpdate = true;
    // לד מתגלגל ומתחלף
    for (const l of leds) l.mat.map.offset.x = (t * 0.06 * (l.idx % 2 ? 1 : -1)) % 1;
    ledTimer += dt;
    if (ledTimer > 6) {
      ledTimer = 0; ledCycle++;
      leds.forEach((l, i) => { const src = ledMats[(i + ledCycle) % ledMats.length]; l.mat.map.image = src.map.image; l.mat.map.needsUpdate = true; });
    }
    for (const f of flags) { const p = f.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.35; p.setZ(i, Math.sin(t * 6 + x * 6) * 0.08 * x); } p.needsUpdate = true; }
    for (const b of banners) { const p = b.m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, b.base[i * 3 + 2] + Math.sin(t * 4 + b.base[i * 3] * 2 + b.ph) * 0.25); p.needsUpdate = true; }
    // הבזקים
    for (const fl of flashes) {
      if (fl.t > 0) { fl.t -= dt; fl.s.material.opacity = Math.max(0, fl.t / 0.12); if (fl.t <= 0) fl.s.visible = false; }
      else if (Math.random() < dt * (0.4 + excitement * 3)) { const f = fansData[Math.floor(Math.random() * fansData.length)]; fl.s.position.copy(f.base).add(new THREE.Vector3(0, 0.6, 0)); fl.s.visible = true; fl.t = 0.12; }
    }
    for (const g of glows) g.material.opacity = 0.85 + Math.sin(t * 13 + g.position.x) * 0.04;
    // רטט רשת
    for (const g of goals) {
      if (g.ripple > 0) {
        g.ripple = Math.max(0, g.ripple - dt * 1.4);
        const p = g.back.geometry.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const bx = g.basePos[i * 3], by = g.basePos[i * 3 + 1];
          const d = Math.hypot(bx - g.hitZ, by - g.hitY);
          p.setZ(i, Math.sin(d * 2.5 - t * 22) * Math.exp(-d * 0.5) * g.ripple * 0.9 * -g.side);
        }
        p.needsUpdate = true;
      }
    }
  }

  function rippleNet(side, z, y) {
    const g = goals.find((x) => x.side === side);
    if (!g) return;
    g.ripple = 1; g.hitZ = -z; g.hitY = y - GOAL_H / 2;
  }

  return { update, rippleNet, sun, fans, setScreens, raiseScarves };
}
