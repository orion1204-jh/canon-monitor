import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Kit, V, lerp } from './geo.js';
import { createMaterials } from './materials.js';
import { createStage } from './stage.js';
import { buildBody } from './body.js';
import { buildCockpit } from './cockpit.js';
import { buildAero } from './aero.js';
import { buildWheels } from './wheels.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const small = Math.min(screen.width, screen.height) < 700;
const q = small ? { tex: 0.5, shadow: 2048, ground: 512, dpr: 2 } : { tex: 1, shadow: 4096, ground: 1024, dpr: 2 };

// 시점: 카메라 위치, 바라보는 점, 화면에 담아야 하는 가로·세로(m)
const VIEWS = {
  hero: { p: [5.0, 1.75, 4.5], t: [0.5, 0.36, 0.05], w: 5.1, h: 2.1 },
  front: { p: [8.4, 1.15, 0], t: [2.0, 0.42, 0], w: 2.9, h: 1.5 },
  side: { p: [0.15, 0.85, 7.4], t: [0.15, 0.42, 0], w: 5.9, h: 1.8 },
  top: { p: [0.2, 7.6, 0.01], t: [0.2, 0.2, 0], w: 5.9, h: 2.7 },
  rear: { p: [-5.3, 1.35, 2.5], t: [-1.7, 0.5, 0], w: 2.5, h: 1.4 },
  wheel: { p: [2.75, 0.6, 2.35], t: [1.8, 0.35, 0.85], w: 1.05, h: 0.95 },
  cockpit: { p: [-0.45, 1.36, 0.0], t: [0.09, 0.6, 0], w: 0.7, h: 0.56 },
};

async function start() {
  const bar = $('#load i'), step = async (f, p) => { bar.style.transform = `scaleX(${p})`; await new Promise(r => setTimeout(r, 16)); return f(); };
  const renderer = new THREE.WebGLRenderer({ canvas: $('canvas'), antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 0.05, 220), car = new THREE.Group(), kit = new Kit();

  const M = await step(() => createMaterials(q), 0.08);
  const body = await step(() => buildBody(kit, M, q), 0.25);
  car.add(...body.meshes, ...body.decals);
  await step(() => buildCockpit(kit, M, car), 0.5);
  const aero = await step(() => buildAero(kit, M, car), 0.6);
  const wheels = await step(() => buildWheels(kit, M, car, q), 0.72);
  await step(() => { kit.build(car); wheels.setCompound(0); }, 0.82);
  const stage = await step(() => { scene.add(car); const s = createStage(scene, renderer, q); s.bakeContact(car); return s; }, 0.9);

  /* ---- 카메라 ---- */
  const ctl = new OrbitControls(camera, renderer.domElement);
  Object.assign(ctl, { enableDamping: true, dampingFactor: 0.055, rotateSpeed: 0.7, zoomSpeed: 0.8, panSpeed: 0.6, minDistance: 0.55, maxDistance: 15, maxPolarAngle: Math.PI / 2 - 0.02, autoRotateSpeed: 0.35 });
  let fly = null, view = 'hero', dirty = 3;
  const wake = (n = 3) => { dirty = Math.max(dirty, n); };
  // 화면비에 맞춰 차가 항상 꽉 차게 들어오는 거리로 보정
  const place = name => {
    const v = VIEWS[name], t = V(...v.t), d = V(...v.p).sub(t), tan = Math.tan(camera.fov * Math.PI / 360);
    const fit = Math.max(v.w / 2 / (tan * camera.aspect), v.h / 2 / tan) * 1.12 + (name === 'wheel' || name === 'cockpit' ? 0.1 : name === 'hero' ? 0.8 : 0.9);
    const tall = camera.aspect < 1;
    if (name === 'hero' && tall) { d.set(5.6, 2.3, 2.9); return { t, p: t.clone().add(d.setLength(fit * 0.85)) }; }
    if (name === 'top' && tall) { d.set(0.01, 7.6, 0); return { t, p: t.clone().add(d.setLength(Math.max(v.h / 2 / (tan * camera.aspect), v.w / 2 / tan) * 1.26 + 0.9)) }; }
    return { t, p: t.clone().add(d.setLength(fit)) };
  };
  const mark = (sel, key, val) => $$(sel).forEach(b => b.setAttribute('aria-pressed', String(b.dataset[key] === val)));
  const S = p => new THREE.Spherical().setFromVector3(p);
  function go(name, ms = 1500) {
    view = name; mark('[data-view]', 'view', name);
    const to = place(name); ctl.autoRotate = name === 'hero' && !calm.matches;
    if (calm.matches || !ms) { camera.position.copy(to.p); ctl.target.copy(to.t); fly = null; ctl.update(); return wake(); }
    const a = S(camera.position.clone().sub(ctl.target)), b = S(to.p.clone().sub(to.t));
    while (b.theta - a.theta > Math.PI) b.theta -= 2 * Math.PI;
    while (a.theta - b.theta > Math.PI) b.theta += 2 * Math.PI;
    fly = { a, b, t0: ctl.target.clone(), t1: to.t, s: performance.now(), ms };
    ctl.enabled = false; wake();
  }
  ctl.addEventListener('start', () => { ctl.autoRotate = false; if (view) { view = null; mark('[data-view]', 'view', ''); } });
  ctl.addEventListener('change', () => wake());

  /* ---- 조작 ---- */
  let drs = 0, drsTo = 0, comp = 0;
  const mode = n => { stage.setMode(n); mark('[data-light]', 'light', n); document.documentElement.dataset.light = n; wake(); };
  $$('[data-view]').forEach(b => b.onclick = () => go(b.dataset.view));
  $$('[data-light]').forEach(b => b.onclick = () => mode(b.dataset.light));
  $('#drs').onclick = e => { drsTo = drsTo ? 0 : 1; e.currentTarget.setAttribute('aria-pressed', String(!!drsTo)); wake(); };
  const tyreBtn = $('#tyre'), setTyre = i => { comp = i; wheels.setCompound(i); tyreBtn.style.setProperty('--c', M.compounds[i][0]); tyreBtn.setAttribute('aria-label', ['타이어: 미디엄', '타이어: 소프트', '타이어: 하드'][i]); wake(); };
  tyreBtn.onclick = () => setTyre((comp + 1) % 3);

  function resize() {
    const w = innerWidth, h = innerHeight; if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, q.dpr)); renderer.setSize(w, h, false);
    camera.aspect = w / h;
    ctl.maxDistance = camera.aspect < 1 ? 34 : 15; // 세로 화면은 차 전체를 담으려면 더 멀어져야 한다
    // HUD가 차지하는 만큼 화면 중심을 살짝 위로
    camera.setViewOffset(w, h, 0, w <= 720 ? 58 : Math.min(34, h * 0.04), w, h); camera.updateProjectionMatrix();
    if (view && !fly) go(view, 0);
    wake();
  }
  addEventListener('resize', resize);

  const tmp = new THREE.Spherical();
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (fly) {
      const k = Math.min(1, (now - fly.s) / fly.ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
      ctl.target.lerpVectors(fly.t0, fly.t1, e);
      tmp.set(lerp(fly.a.radius, fly.b.radius, e), lerp(fly.a.phi, fly.b.phi, e), lerp(fly.a.theta, fly.b.theta, e));
      camera.position.setFromSpherical(tmp).add(ctl.target); camera.lookAt(ctl.target); wake();
      if (k === 1) { fly = null; ctl.enabled = true; }
    } else ctl.update(dt);
    if (drs !== drsTo) {
      drs = calm.matches ? drsTo : Math.abs(drsTo - drs) < 0.004 ? drsTo : lerp(drs, drsTo, 1 - Math.exp(-dt * 11));
      aero.flap.rotation.z = -drs * 0.42; renderer.shadowMap.needsUpdate = true; wake();
    }
    if (dirty > 0) { dirty--; renderer.render(scene, camera); }
  }
  setTyre(0); mode('studio'); resize(); go('hero', 0);
  await step(() => renderer.render(scene, camera), 1);
  if (!calm.matches) { camera.position.set(8.4, 3.1, 3.2); go('hero', 2600); }
  document.body.classList.add('ready');
  requestAnimationFrame(frame);
  if (location.hash === '#debug') window.f1 = { scene, camera, ctl, renderer, go, mode, wake, car, M };
}
start().catch(e => { console.error(e); document.body.classList.add('failed'); });
