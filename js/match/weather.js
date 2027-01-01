// מזג אוויר ושעת המשחק: יום, ערב או לילה, ובהיר, גשם או שלג.
// הכול מקורי: חלקיקים פשוטים, תאורה וערפל. הגשם והשלג משנים גם את התנהגות הכדור.
import * as THREE from 'three';

export { WEATHER, WEATHER_ICONS, WEATHER_CHOICES, TIMES, TIME_CHOICES, pickConditions, pitchFor } from './wxdata.js';

export function applyConditions(scene, renderer, { weather = 'clear', time = 'evening', low = false, neon = false } = {}) {
  let hemi = null, sun = null;
  scene.traverse((o) => { if (o.isHemisphereLight && !hemi) hemi = o; if (o.isDirectionalLight && o.castShadow && !sun) sun = o; });
  const set = (bg, fog, hemiI, sunI, sunC, exp) => {
    scene.background = new THREE.Color(bg);
    if (scene.fog) { scene.fog.color = new THREE.Color(bg); scene.fog.density = fog; }
    if (hemi) hemi.intensity = hemiI;
    if (sun) { sun.intensity = sunI; sun.color = new THREE.Color(sunC); }
    if (renderer) renderer.toneMappingExposure = exp;
  };
  if (time === 'day') set('#8fbfe8', 0.0018, 1.05, 1.3, '#fff3d6', 1.0);
  else if (time === 'night') set('#03070f', 0.0032, 0.5, 1.25, '#eaf2ff', 1.05);
  if (weather === 'rain') { if (scene.fog) scene.fog.density *= 1.9; if (hemi) hemi.intensity *= 0.8; if (sun) sun.intensity *= 0.75; if (time === 'day') scene.background = new THREE.Color('#6f8597'); }
  if (weather === 'fog') { if (scene.fog) { scene.fog.density *= 4.2; scene.fog.color = new THREE.Color(time === 'night' ? '#1a212b' : '#aeb8c2'); } scene.background = new THREE.Color(time === 'night' ? '#1a212b' : '#aeb8c2'); if (sun) sun.intensity *= 0.6; }
  if (weather === 'wind') { if (time === 'day') scene.background = new THREE.Color('#9bb3c9'); }
  if (weather === 'snow') { if (scene.fog) { scene.fog.density *= 2.2; scene.fog.color = new THREE.Color(time === 'day' ? '#c9d6e3' : '#1b2533'); } if (time === 'day') scene.background = new THREE.Color('#b9c7d6'); }

  const parts = [];
  // זרקורים בלילה: ארבעה עמודי תאורה זוהרים בפינות
  if (time !== 'day') {
    const glow = new THREE.MeshBasicMaterial({ color: '#f8fbff', toneMapped: false });
    const neonCols = ['#f0abfc', '#67e8f9', '#a78bfa', '#f472b6'];
    let ni = 0;
    if (neon) { scene.background = new THREE.Color('#0a0418'); if (scene.fog) scene.fog.color = new THREE.Color('#12082a'); }
    const pole = new THREE.MeshStandardMaterial({ color: '#3b4656', roughness: 0.6 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const g = new THREE.Group();
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1, 46, 8), pole); p.position.y = 23; g.add(p);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 0.6), neon ? new THREE.MeshBasicMaterial({ color: neonCols[ni++ % 4], toneMapped: false }) : glow); panel.position.y = 47; panel.lookAt(-sx * 30, 0, -sz * 30); g.add(panel);
      g.position.set(sx * 92, 0, sz * 70);
      scene.add(g); parts.push(g);
    }
  }
  if (neon) {
    for (const [z, col] of [[-46, '#22d3ee'], [46, '#e879f9']]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(140, 0.4, 0.4), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
      strip.position.set(0, 1.6, z); scene.add(strip); parts.push(strip);
    }
    for (const [x, col] of [[-70, '#a78bfa'], [70, '#f472b6']]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 94), new THREE.MeshBasicMaterial({ color: col, toneMapped: false }));
      strip.position.set(x, 1.6, 0); scene.add(strip); parts.push(strip);
    }
  }
  // גשם (קווים קצרים) ושלג (פתיתים עגולים): חלקיקים שזזים עם המצלמה
  let fx = null;
  if (weather === 'rain' || weather === 'snow') {
    const snow = weather === 'snow';
    const N = low ? (snow ? 700 : 900) : (snow ? 1600 : 2000);
    const stride = snow ? 3 : 6;
    const pos = new Float32Array(N * stride);
    const place = (i, y) => {
      const x = (Math.random() - 0.5) * 90, z = (Math.random() - 0.5) * 70;
      if (snow) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; }
      else { pos[i * 6] = x; pos[i * 6 + 1] = y; pos[i * 6 + 2] = z; pos[i * 6 + 3] = x + 0.08; pos[i * 6 + 4] = y + 0.9; pos[i * 6 + 5] = z; }
    };
    for (let i = 0; i < N; i++) place(i, Math.random() * 40);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    let obj;
    if (snow) {
      let map = null;
      try {
        const c = document.createElement('canvas'); c.width = c.height = 32; const g2 = c.getContext('2d');
        if (g2) { const gr = g2.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g2.fillStyle = gr; g2.fillRect(0, 0, 32, 32); map = new THREE.CanvasTexture(c); }
      } catch (e) { map = null; }
      obj = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: 0.55, map, transparent: true, opacity: 0.92, depthWrite: false }));
    } else {
      obj = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#c3d7ea', transparent: true, opacity: 0.38, depthWrite: false }));
    }
    obj.frustumCulled = false;
    scene.add(obj); parts.push(obj);
    let wind = 0;
    fx = (dt, cam) => {
      wind += dt;
      const a = geo.attributes.position.array;
      const vy = snow ? 2.2 : 28, drift = snow ? Math.sin(wind * 0.7) * 1.2 : 1.6;
      for (let i = 0; i < N; i++) {
        const o = i * stride;
        const dx = drift * dt * (snow ? 1 + (i % 3) * 0.3 : 1);
        a[o + 1] -= vy * dt; a[o] += dx;
        if (!snow) { a[o + 4] -= vy * dt; a[o + 3] += dx; }
        if (a[o + 1] < 0) place(i, 36 + Math.random() * 4);
      }
      geo.attributes.position.needsUpdate = true;
      if (cam) obj.position.set(cam.position.x * 0.7, 0, cam.position.z * 0.5);
    };
    // שכבת לחות או שלג דקה על הדשא
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(132, 86), new THREE.MeshBasicMaterial({ color: snow ? '#ffffff' : '#9fc3e8', transparent: true, opacity: snow ? 0.16 : 0.06, depthWrite: false }));
    sheen.rotation.x = -Math.PI / 2; sheen.position.y = 0.03; scene.add(sheen); parts.push(sheen);
  }
  if (weather === 'wind') {
    const N = low ? 160 : 380;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 120; pos[i * 3 + 1] = 0.3 + Math.random() * 9; pos[i * 3 + 2] = (Math.random() - 0.5) * 80; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const obj = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#d6c9a8', size: 0.32, transparent: true, opacity: 0.75, depthWrite: false }));
    obj.frustumCulled = false; scene.add(obj); parts.push(obj);
    let t = 0;
    fx = (dt) => {
      t += dt;
      const a = geo.attributes.position.array;
      for (let i = 0; i < N; i++) {
        const o = i * 3;
        a[o + 2] += (14 + (i % 5) * 2) * dt; a[o + 1] += Math.sin(t * 3 + i) * dt * 0.8; a[o] += Math.cos(t * 2 + i * 0.3) * dt;
        if (a[o + 2] > 45) { a[o + 2] = -45; a[o] = (Math.random() - 0.5) * 120; a[o + 1] = 0.3 + Math.random() * 9; }
      }
      geo.attributes.position.needsUpdate = true;
    };
  }
  return { update: (dt, cam) => { if (fx) fx(dt, cam); }, dispose: () => { for (const p of parts) scene.remove(p); } };
}
