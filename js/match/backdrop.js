// רקע חי למסך הבית: אצטדיון לילי, שחקן כוכב בתקריב בצבעי קבוצה, ושחקנים בחימום מאחוריו.
import * as THREE from 'three';
import { buildStadium } from './scene.js';
import { PlayerModel } from './player3d.js';

export function createBackdrop(settings) {
  let renderer = null, scene, camera, stadium, players = [], hero = null, heroLook = null, ball, raf = 0, host = null, t = 0, last = 0, alive = false;
  const mobile = settings && settings.controlMode === 'mobile';
  const heroLight = new THREE.SpotLight('#fff3d6', 38, 30, 0.6, 0.6, 1.4);
  const rimLight = new THREE.PointLight('#7dd3fc', 14, 12, 1.6);

  function makeHero(look) {
    if (hero) { scene.remove(hero.group); hero = null; }
    hero = new PlayerModel({ shirt: look.shirt, shorts: look.shorts, socks: look.socks || look.shirt, number: look.number || 10, name: look.name || '', skin: look.skin || 'tan', hair: look.hair || 'short', hairColor: look.hairColor || '#1c1917', boots: look.boots || '#f97316', pos: 'CAM', lowDetail: false, beard: look.beard || null });
    hero.group.position.set(0, 0, 0);
    hero.group.rotation.y = 0.18;
    hero.group.traverse((o) => { if (o.isMesh) { o.castShadow = !mobile; } });
    scene.add(hero.group);
  }

  function build() {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5));
    renderer.shadowMap.enabled = !mobile;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(30, 1, 0.3, 900);
    stadium = buildStadium(scene, { quality: 'low', homeColor: (heroLook && heroLook.shirt) || '#22c55e', awayColor: '#38bdf8', renderer, capacity: 60000, homeName: (heroLook && heroLook.club) || '' });
    // תאורה קולנועית על הכוכב
    heroLight.position.set(3.5, 7, 6); heroLight.target.position.set(0, 1.2, 0);
    heroLight.castShadow = !mobile;
    scene.add(heroLight, heroLight.target);
    rimLight.position.set(-2.2, 2.4, -1.8); scene.add(rimLight);
    // שחקנים בחימום ברקע
    const kits = [['#22c55e', '#0f172a'], ['#38bdf8', '#ffffff']];
    for (let i = 0; i < (mobile ? 4 : 8); i++) {
      const [shirt, shorts] = kits[i % 2];
      const m = new PlayerModel({ shirt, shorts, number: (i % 11) + 1, skin: ['light', 'tan', 'med', 'dark'][i % 4], hair: ['short', 'spikes', 'afro', 'shaved'][i % 4], lowDetail: true });
      m.data = { a: (i / 8) * Math.PI * 2, r: 9 + (i % 3) * 4, sp: 0.16 + (i % 4) * 0.05 };
      scene.add(m.group);
      players.push(m);
    }
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 14), new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }));
    ball.castShadow = !mobile;
    scene.add(ball);
    makeHero(heroLook || { shirt: '#16a34a', shorts: '#0f172a' });
  }

  function resize() {
    if (!host || !renderer) return;
    const w = host.clientWidth || window.innerWidth, h = host.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function frame(now) {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; t += dt;
    stepScene(dt);
    renderer.render(scene, camera);
  }

  function stepScene(dt) {
    // מצלמה: תקריב איטי שמתנדנד סביב הכוכב. השחקן בצד שמאל של המסך והטקסט מימין.
    const wide = camera.aspect < 1.1; // טלפון לאורך
    const sway = Math.sin(t * 0.12) * 0.35;
    const dist = wide ? 6.6 : 5.4;
    camera.position.set(Math.sin(sway) * dist - 0.2, 1.62 + Math.sin(t * 0.21) * 0.06, Math.cos(sway) * dist);
    camera.lookAt(wide ? 0 : 1.15, wide ? 1.05 : 1.18, 0);
    if (hero) {
      // נשימה, מבט סביב, ומדי פעם קפיצות כדור קטנות
      const cyc = t % 14;
      hero.emote = cyc > 5 && cyc < 9 ? 'hands-hips' : null;
      hero.update(dt, { speed: 0, t, look: { x: Math.sin(t * 0.4) * 2.5, z: 6 }, ready: false });
      const j = cyc > 10 ? Math.abs(Math.sin((cyc - 10) * 3.4)) : 0;
      ball.position.set(0.35, 0.11 + j * 0.7, 0.45);
    }
    players.forEach((m) => {
      const d = m.data;
      d.a += dt * d.sp;
      const x = Math.cos(d.a) * d.r, z = Math.sin(d.a) * d.r * 0.6 - 16;
      const px = m.group.position.x, pz = m.group.position.z;
      m.group.position.set(x, 0, z);
      const vx = x - px, vz = z - pz;
      m.group.rotation.y = Math.atan2(vx, vz);
      m.update(dt, { speed: Math.hypot(vx, vz) / Math.max(dt, 1e-3), t });
    });
    stadium.update(dt, t, 0.35);
  }

  return {
    setHero(look) {
      heroLook = look;
      if (renderer) makeHero(look);
    },
    // לבדיקות: מקדם את הסצנה בלי לולאת אנימציה
    step(dt) { if (!renderer) build(); t += dt; stepScene(dt); renderer.render(scene, camera); },
    get renderer() { return renderer; },
    attach(el) {
      try {
        if (!renderer) build();
        host = el;
        el.innerHTML = '';
        el.appendChild(renderer.domElement);
        resize();
        window.addEventListener('resize', resize);
        if (!alive) { alive = true; last = performance.now(); raf = requestAnimationFrame(frame); }
        el.classList.add('live');
      } catch (e) { console.warn('webgl backdrop unavailable', e); }
    },
    detach() {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      if (renderer && renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      host = null;
    },
  };
}
