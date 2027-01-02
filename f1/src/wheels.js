// 타이어, 림, 브레이크, 휠 웨이크 디플렉터, 서스펜션
import * as THREE from 'three';
import { V, lerp, smooth, latheZ, strut, sheet, extrude, poly, tubeFromRings, mirrorZ, blob, Kit } from './geo.js';
import { tyre } from './textures.js';

export const AXLE = { f: { x: 1.8, z: 0.8475, w: 0.305 }, r: { x: -1.8, z: 0.7975, w: 0.405 } }, R = 0.36, CY = 0.354;
const TAU = Math.PI * 2;

function tyreGeo(w) {
  const h = w / 2, half = [[0.236, -h + 0.03], [0.244, -h + 0.014], [0.262, -h + 0.004], [0.289, -h - 0.002], [0.317, -h + 0.002], [0.339, -h + 0.014], [0.352, -h + 0.034], [0.3572, -h + 0.066], [0.3592, -h * 0.35]];
  const pts = [...half, [0.36, 0], ...half.slice().reverse().map(([r, z]) => [r, -z])];
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'), s = c.getSpacedPoints(110);
  const side = s.findIndex(p => p.x > 0.35) / 110;
  return { geo: latheZ(s.map(p => [p.x, p.y]), 160), lens: [side, 1 - 2 * side] };
}

/** 바깥면이 +z인 휠. 원점 = 휠 중심 */
function rim(k, M, w) {
  const h = w / 2, hub = Math.min(h - 0.115, 0.06);
  k.add(M.rim, latheZ([[0.236, -h + 0.02], [0.24, -h + 0.03], [0.228, -h + 0.045], [0.214, -h + 0.08], [0.211, 0], [0.214, h - 0.07], [0.224, h - 0.04], [0.23, h - 0.03]], 96),
    latheZ([[0.226, h - 0.03], [0.21, h - 0.066], [0.206, 0], [0.209, -h + 0.08], [0.224, -h + 0.04]].reverse(), 96).clone());
  k.add(M.lip, latheZ([[0.2275, h - 0.036], [0.2365, h - 0.03], [0.2415, h - 0.019], [0.2425, h - 0.012], [0.2395, h - 0.008], [0.2345, h - 0.011], [0.2285, h - 0.022], [0.2235, h - 0.034]], 120));
  // 깊게 파인 10쌍 스포크
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU;
    for (const s of [-1, 1]) {
      const p0 = a + s * 0.075, p1 = a + s * 0.17;
      const A = V(Math.cos(p0) * 0.044, Math.sin(p0) * 0.044, hub), B = V(Math.cos(p1) * 0.219, Math.sin(p1) * 0.219, h - 0.044);
      const tan = V(-Math.sin(a), Math.cos(a), 0);
      const rings = [];
      for (let j = 0; j <= 14; j++) {
        const t = j / 14, c = A.clone().lerp(B, t); c.z -= Math.sin(Math.PI * t) * 0.018;
        const wd = lerp(0.0085, 0.0055, Math.sin(Math.PI * t) ** 0.7) + 0.004 * smooth(0.85, 1, t), dp = lerp(0.016, 0.01, t);
        rings.push(Array.from({ length: 14 }, (_, q) => { const th = q / 14 * TAU, cs = Math.cos(th), sn = Math.sin(th), e = 0.55; return c.clone().addScaledVector(tan, Math.sign(cs) * Math.abs(cs) ** e * wd).add(V(0, 0, Math.sign(sn) * Math.abs(sn) ** e * dp)); }));
      }
      k.add(M.rim, tubeFromRings(rings));
    }
  }
  // 카본 휠 커버 링
  k.add(M.carbon, latheZ([[0.186, h - 0.05], [0.187, h - 0.043], [0.2, h - 0.0345], [0.216, h - 0.029], [0.2265, h - 0.0285], [0.2265, h - 0.034], [0.21, h - 0.038], [0.186, h - 0.05]].reverse(), 120));
  k.add(M.teal, latheZ([[0.1905, h - 0.0402], [0.1908, h - 0.0385], [0.195, h - 0.0362], [0.1952, h - 0.038]].reverse(), 120));
  // 허브, 센터 너트
  k.add(M.rim, latheZ([[0.03, hub - 0.03], [0.058, hub - 0.024], [0.06, hub], [0.054, hub + 0.012], [0.036, hub + 0.017], [0.028, hub + 0.012]], 60));
  k.add(M.teal, latheZ([[0.034, hub + 0.012], [0.035, hub + 0.018], [0.0315, hub + 0.022], [0.0275, hub + 0.047], [0.0255, hub + 0.05], [0.019, hub + 0.05], [0.0175, hub + 0.046], [0.0175, hub + 0.02]], 48));
  for (let i = 0; i < 12; i++) k.add(M.teal, extrude(poly([[0.024, -0.0028], [0.0325, -0.0022], [0.0325, 0.0022], [0.024, 0.0028]]), 0.02, 0.0008, 1).rotateZ(i / 12 * TAU).translate(0, 0, hub + 0.02));
  k.add(M.steel, latheZ([[0, hub + 0.054], [0.009, hub + 0.053], [0.0115, hub + 0.05], [0.0125, hub + 0.02]].reverse(), 32));
  // 밸브
  k.add(M.steel, strut(V(0.198, 0.052, h - 0.05), V(0.197, 0.051, h - 0.02), 0.006, 0.006, { round: true, n: 2, seg: 10 }));
}

/** 디스크·캘리퍼·드럼 (좌우 대칭 복제) */
function brakes(k, M, w, front) {
  const h = w / 2, z = h - (front ? 0.155 : 0.17), ro = front ? 0.168 : 0.152, ri = 0.082, t = front ? 0.034 : 0.03;
  k.add(M.disc, new THREE.RingGeometry(ri, ro, 96, 4).translate(0, 0, z + t / 2), new THREE.RingGeometry(ri, ro, 96, 4).rotateY(Math.PI).translate(0, 0, z - t / 2));
  k.add(M.alu, latheZ([[ro, z - t / 2], [ro + 0.0012, z], [ro, z + t / 2]], 96));
  for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; for (const s of [-1, 1]) k.add(M.void, new THREE.CircleGeometry(0.0034, 8).rotateY(Math.PI / 2).translate(ro + 0.0016, 0, z + s * t * 0.24).rotateZ(a)); }
  k.add(M.titanium, latheZ([[ri + 0.004, z - t / 2 - 0.001], [ri + 0.004, z + t / 2 + 0.003], [ri - 0.012, z + t / 2 + 0.006], [0.058, z + t / 2 + 0.02], [0.03, z + t / 2 + 0.024]], 72));
  for (let i = 0; i < 12; i++) k.add(M.steel, latheZ([[0, 0.005], [0.004, 0.005], [0.0048, 0], [0, 0]], 6).translate(0.076, 0, z + t / 2 + 0.006).rotateZ(i / 12 * TAU));
  // 캘리퍼: 디스크를 감싸는 호 형태
  const arc = (r0, r1, a0, a1, n = 26) => { const p = []; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n); p.push([Math.cos(a) * r1, Math.sin(a) * r1]); } for (let i = n; i >= 0; i--) { const a = lerp(a0, a1, i / n); p.push([Math.cos(a) * r0, Math.sin(a) * r0]); } return poly(p); };
  const c0 = Math.PI - 0.62 + (front ? 0 : Math.PI), c1 = c0 + 1.24;
  k.add(M.alu, extrude(arc(0.104, ro + 0.018, c0, c1), 0.024, 0.005).translate(0, 0, z + t / 2 + 0.008), extrude(arc(0.104, ro + 0.018, c0, c1), 0.024, 0.005).translate(0, 0, z - t / 2 - 0.032));
  k.add(M.alu, extrude(arc(ro + 0.006, ro + 0.02, c0, c0 + 0.24), t + 0.05, 0.003).translate(0, 0, z - t / 2 - 0.025), extrude(arc(ro + 0.006, ro + 0.02, c1 - 0.24, c1), t + 0.05, 0.003).translate(0, 0, z - t / 2 - 0.025), extrude(arc(ro + 0.006, ro + 0.02, c0 + 0.5, c1 - 0.5), t + 0.05, 0.003).translate(0, 0, z - t / 2 - 0.025));
  for (let i = 0; i < 3; i++) { const a = c0 + 0.24 + i * 0.38; k.add(M.titanium, latheZ([[0, 0.0065], [0.0155, 0.0065], [0.0175, 0.004], [0.0175, 0], [0, 0]], 28).translate(Math.cos(a) * 0.14, Math.sin(a) * 0.14, z + t / 2 + 0.036)); }
  k.add(M.teal, extrude(arc(0.1125, 0.1165, c0 + 0.12, c1 - 0.12), 0.0012, 0.0004).translate(0, 0, z + t / 2 + 0.0372));
  // 안쪽 카본 드럼과 백플레이트
  k.add(M.matte, latheZ([[0.198, z + 0.03], [0.2, z + 0.03], [0.202, -h + 0.02], [0.192, -h - 0.004], [0.12, -h - 0.014], [0.05, -h - 0.018], [0, -h - 0.018]].reverse(), 72), latheZ([[0.198, z + 0.03], [0.197, -h + 0.02], [0.05, -h + 0.0]], 72));
}

export function buildWheels(kit, M, root, q) {
  const tyres = [];
  for (const key of ['f', 'r']) {
    const { x, z, w } = AXLE[key], front = key === 'f', k = new Kit();
    rim(k, M, w); brakes(k, M, w, front);
    for (const [mat, geos] of k.map) for (const g of geos) kit.both(mat, g.translate(x, CY, z));
    const { geo, lens } = tyreGeo(w), mat = M.tyre.clone(), cache = {};
    for (const s of [1, -1]) { // 문자가 뒤집히지 않도록 좌측은 회전으로 배치
      const m = new THREE.Mesh(geo, mat); m.position.set(x, CY, s * z); m.rotation.set(0, s < 0 ? Math.PI : 0, 0); m.rotateZ(front ? 0.5 : -0.25);
      m.castShadow = m.receiveShadow = true; root.add(m);
    }
    tyres.push(i => { mat.map = cache[i] ||= tyre(M.compounds[i][0], lens, 4096 * q.tex); mat.needsUpdate = true; });
  }

  /* ---- 휠 웨이크 디플렉터 & 덕트 스쿠프 ---- */
  const fx = AXLE.f.x, rx = AXLE.r.x, zi = AXLE.f.z - AXLE.f.w / 2, rzi = AXLE.r.z - AXLE.r.w / 2;
  kit.both(M.carbon, sheet((a, b) => { // 타이어 안쪽 위를 덮는 아치
    const th = lerp(0.35, 2.05, a), e = Math.sin(Math.PI * lerp(0.1, 0.92, a)) ** 0.5, r = 0.388 + 0.012 * b;
    return V(fx + Math.cos(th) * r, CY + Math.sin(th) * r + 0.004, zi - 0.03 + b * 0.15 * e);
  }, 50, 10, 0.004));
  kit.both(M.carbon, sheet((a, b) => {
    const th = lerp(0.35, 2.05, a), r = lerp(0.388, 0.27 - 0.05 * Math.sin(Math.PI * a), b);
    return V(fx + Math.cos(th) * r, CY + Math.sin(th) * r + 0.004, zi - 0.03 + 0.012 * b);
  }, 40, 8, 0.004));
  const scoop = (cx, cy, z0, W, H, len, outZ) => {
    const ring = (x, zc, w, h) => Array.from({ length: 28 }, (_, i) => { const t = -i / 28 * TAU, c = Math.cos(t), s = Math.sin(t); return V(x, cy + Math.sign(s) * Math.abs(s) ** 0.6 * h, zc + Math.sign(c) * Math.abs(c) ** 0.6 * w); });
    const rs = [ring(cx + len, z0, W, H), ring(cx + len * 0.6, z0, W * 1.05, H * 1.04), ring(cx + len * 0.2, lerp(z0, outZ, 0.4), W * 1.05, H * 1.02), ring(cx - 0.06, outZ, W * 0.5, H * 0.75), ring(cx - 0.1, outZ + 0.01, W * 0.2, H * 0.4)];
    const inner = [ring(cx + len + 0.0005, z0, W * 0.9, H * 0.95), ring(cx + len * 0.3, z0, W * 0.8, H * 0.8), ring(cx + len * 0.29, z0, 0.001, 0.001)];
    return [tubeFromRings(rs, false), tubeFromRings([rs[0], inner[0]], false), tubeFromRings(inner, false)];
  };
  const [a1, a2, a3] = scoop(fx + 0.05, CY - 0.02, zi - 0.05, 0.034, 0.105, 0.16, zi - 0.01); kit.both(M.carbon, a1, a2); kit.both(M.void, a3);
  const [b1, b2, b3] = scoop(rx + 0.05, CY + 0.02, rzi - 0.045, 0.03, 0.12, 0.16, rzi - 0.01); kit.both(M.carbon, b1, b2); kit.both(M.void, b3);
  // 뒷바퀴 덕트 윙렛
  for (let i = 0; i < 4; i++) kit.both(M.carbon, sheet((a, b) => V(rx + lerp(0.12, -0.17, a), CY - 0.13 + i * 0.075 + 0.045 * a * a, rzi - 0.012 - b * 0.055 * Math.sin(Math.PI * lerp(0.15, 0.85, a))), 14, 5, 0.003));

  /* ---- 멀티링크 서스펜션 ---- */
  const arm = (a, b, c = 0.052, t = 0.013) => { kit.both(M.arm, strut(a, b, c, t, { flare: 0.5, n: 14 })); };
  const ball = (p, r = 0.013) => kit.both(M.steel, new THREE.SphereGeometry(r, 18, 12).translate(p.x, p.y, p.z));
  const boot = (p, dir, r = 0.018) => kit.both(M.black, strut(p.clone(), p.clone().addScaledVector(dir.clone().normalize(), 0.05), r * 2, r * 2, { round: true, n: 4, seg: 16 }));
  { // 앞: 푸시로드
    const uo = V(fx + 0.0, 0.525, 0.665), lo = V(fx + 0.01, 0.205, 0.675);
    const uf = V(fx + 0.27, 0.42, 0.12), ur = V(fx - 0.33, 0.43, 0.155), lf = V(fx + 0.24, 0.255, 0.115), lr = V(fx - 0.34, 0.235, 0.15);
    arm(uf, uo); arm(ur, uo); arm(lf, lo); arm(lr, lo);
    arm(V(fx + 0.12, 0.29, 0.12), V(fx + 0.135, 0.285, 0.675), 0.046, 0.012); // 타이로드
    const p0 = V(fx - 0.0, 0.245, 0.63), p1 = V(fx - 0.06, 0.485, 0.14); arm(p1, p0, 0.036, 0.016); // 푸시로드
    [uo, lo, V(fx + 0.135, 0.285, 0.675), p0].forEach(p => ball(p));
    [[uf, uo], [ur, uo], [lf, lo], [lr, lo], [p1, p0]].forEach(([a, b]) => boot(a.clone().addScaledVector(b.clone().sub(a).normalize(), -0.012), b.clone().sub(a)));
    kit.both(M.titanium, strut(uo.clone().add(V(0, 0, 0.0)), lo, 0.06, 0.03, { flare: 0.2 }));
  }
  { // 뒤: 푸시로드 + 드라이브샤프트
    const uo = V(rx - 0.0, 0.53, 0.565), lo = V(rx - 0.02, 0.205, 0.575);
    const uf = V(rx + 0.36, 0.45, 0.18), ur = V(rx - 0.2, 0.42, 0.09), lf = V(rx + 0.34, 0.25, 0.2), lr = V(rx - 0.24, 0.25, 0.07);
    arm(uf, uo, 0.058); arm(ur, uo, 0.058); arm(lf, lo, 0.058); arm(lr, lo, 0.058);
    arm(V(rx - 0.3, 0.33, 0.055), V(rx - 0.13, 0.33, 0.585), 0.05, 0.012); // 토 링크
    const p0 = V(rx + 0.03, 0.25, 0.54), p1 = V(rx + 0.12, 0.475, 0.13); arm(p1, p0, 0.036, 0.016);
    [uo, lo, V(rx - 0.13, 0.33, 0.585), p0].forEach(p => ball(p));
    kit.both(M.steel, strut(V(rx, 0.32, 0.08), V(rx, CY, 0.6), 0.036, 0.036, { round: true, n: 4 }));
    for (const z of [0.16, 0.54]) for (let i = 0; i < 4; i++) kit.both(M.black, new THREE.TorusGeometry(0.026 - i * 0.002, 0.006, 8, 24).translate(rx, lerp(0.325, 0.352, (z - 0.08) / 0.5), z + i * 0.009));
    kit.both(M.titanium, strut(uo, lo, 0.06, 0.03, { flare: 0.2 }));
  }
  return { setCompound: i => tyres.forEach(f => f(i)) };
}
