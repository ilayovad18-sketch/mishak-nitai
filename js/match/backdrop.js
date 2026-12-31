// רקע חי למסך הבית: אצטדיון לילי עם רחפן איטי ושחקנים בחימום.
import * as THREE from 'three';
import { buildStadium } from './scene.js';
import { PlayerModel } from './player3d.js';

export function createBackdrop(settings) {
  let renderer = null, scene, camera, stadium, players = [], ball, raf = 0, host = null, t = 0, last = 0, alive = false;
  const low = true;

  function build() {
    const canvas = document.createElement('canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'low-power' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(42, 1, 0.5, 900);
    stadium = buildStadium(scene, { quality: 'low', homeColor: '#22c55e', awayColor: '#38bdf8', renderer });
    const kits = [['#22c55e', '#0f172a'], ['#38bdf8', '#ffffff']];
    for (let i = 0; i < 12; i++) {
      const [shirt, shorts] = kits[i % 2];
      const m = new PlayerModel({ shirt, shorts, number: (i % 11) + 1, skin: ['light', 'tan', 'med', 'dark'][i % 4], hair: ['short', 'spikes', 'afro', 'shaved'][i % 4], lowDetail: low });
      const a = (i / 12) * Math.PI * 2;
      m.group.position.set(Math.cos(a) * 14, 0, Math.sin(a) * 9);
      m.data = { a, r: 10 + (i % 3) * 4, sp: 0.18 + (i % 4) * 0.05 };
      scene.add(m.group);
      players.push(m);
    }
    ball = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 12), new THREE.MeshStandardMaterial({ color: '#f8fafc' }));
    ball.position.set(0, 0.44, 0);
    scene.add(ball);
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
    const ang = t * 0.06;
    camera.position.set(Math.sin(ang) * 70, 30 + Math.sin(t * 0.2) * 6, Math.cos(ang) * 70);
    camera.lookAt(0, 2, 0);
    players.forEach((m, i) => {
      const d = m.data;
      d.a += dt * d.sp;
      const x = Math.cos(d.a) * d.r, z = Math.sin(d.a) * d.r * 0.7;
      const px = m.group.position.x, pz = m.group.position.z;
      m.group.position.set(x, 0, z);
      const vx = x - px, vz = z - pz;
      m.group.rotation.y = Math.atan2(vx, vz);
      m.update(dt, { speed: Math.hypot(vx, vz) / dt, t });
      if (i === 0 && Math.random() < dt * 0.15) m.play('skill', 0.5);
    });
    ball.position.y = 0.44 + Math.abs(Math.sin(t * 3)) * 1.2;
    stadium.update(dt, t, 0.35);
    renderer.render(scene, camera);
  }

  return {
    attach(el) {
      try {
        if (!renderer) build();
        host = el;
        el.innerHTML = '';
        el.appendChild(renderer.domElement);
        resize();
        window.addEventListener('resize', resize);
        if (!alive) { alive = true; last = performance.now(); raf = requestAnimationFrame(frame); }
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
