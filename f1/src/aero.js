// 프런트 윙, 플로어/벤투리, 디퓨저, 리어 윙 + DRS
import * as THREE from 'three';
import { V, lerp, smooth, pchip, wing, sheet, strut, sweep, ellipse, extrude, blob, poly, latheZ, clamp, decalGeo } from './geo.js';
import { canvas, tex, textDecal, starDecal, TEAL, SILVER, BLACK } from './textures.js';

/** 윙 요소용 도장: v=0,1이 뒷전. 뒷전을 따라 청록 라인 */
function wingPaint(M, line) {
  const [c, x] = canvas(16, 1024); x.fillStyle = '#0c0d10'; x.fillRect(0, 0, 16, 1024);
  x.fillStyle = TEAL; x.fillRect(0, 1024 * (1 - line), 16, 1024 * line); x.fillRect(0, 0, 16, 1024 * line);
  const [o, y] = canvas(4); y.fillStyle = 'rgb(0,85,60)'; y.fillRect(0, 0, 4, 4);
  const orm = tex(o, { channel: 1 });
  return M.paint({ map: tex(c, { srgb: true, channel: 1 }), roughnessMap: orm, metalnessMap: orm });
}
/** 엔드플레이트: 검정 → 하단으로 청록 스윕 + 실버 라인 */
function platePaint(M) {
  const n = 512, [c, x] = canvas(n); x.fillStyle = BLACK; x.fillRect(0, 0, n, n);
  // 캔버스 x = 앞→뒤, 아래쪽(y=n) = 판의 위쪽(v=0)
  const g = x.createLinearGradient(0, 0, 0, n * 0.55); g.addColorStop(0, 'rgba(0,215,196,.95)'); g.addColorStop(1, 'rgba(0,215,196,0)');
  x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(n, 0); x.lineTo(n, n * 0.5); x.bezierCurveTo(n * 0.7, n * 0.42, n * 0.3, n * 0.22, 0, n * 0.1); x.fill();
  x.lineWidth = 7; x.strokeStyle = SILVER; x.beginPath(); x.moveTo(0, n * 0.13); x.bezierCurveTo(n * 0.3, n * 0.25, n * 0.7, n * 0.45, n, n * 0.53); x.stroke();
  const [o, y] = canvas(4); y.fillStyle = 'rgb(0,80,70)'; y.fillRect(0, 0, 4, 4);
  const orm = tex(o, { channel: 1 });
  return M.paint({ map: tex(c, { srgb: true, channel: 1 }), roughnessMap: orm, metalnessMap: orm });
}

export function buildAero(kit, M, root) {
  const flapPaint = wingPaint(M, 0.07), plate = platePaint(M);

  /* ================= 프런트 윙 ================= */
  const el = (x, y, c, a, tip) => [
    { z: 0, x, y, c, a, t: 0.09, m: 0.05 }, { z: 0.16, x, y, c, a, t: 0.09, m: 0.05 },
    { z: 0.38, x: x - 0.035, y: y - tip.dip, c: c * 1.02, a: a + 1, t: 0.09, m: 0.06 },
    { z: 0.64, x: x - 0.125, y: y - tip.dip * 0.9, c: c * 0.94, a: a - 1, t: 0.09, m: 0.06 },
    { z: 0.84, x: x - 0.225, y: y - tip.y * 0.6, c: c * 0.8, a: a - 5, t: 0.09, m: 0.05 },
    { z: 0.945, x: x - 0.285, y: y - tip.y, c: c * 0.7, a: a - 8, t: 0.09, m: 0.04 }];
  const E = [el(2.965, 0.128, 0.205, 2, { dip: 0.046, y: 0.018 }), el(2.772, 0.146, 0.125, 13, { dip: 0.036, y: 0.02 }), el(2.662, 0.186, 0.122, 22, { dip: 0.026, y: 0.035 }), el(2.562, 0.243, 0.118, 29, { dip: 0.016, y: 0.055 })];
  kit.add(M.carbon, wing(E[0], { n: 100 }), wing(E[1], { n: 100 }), wing(E[2], { n: 100 }));
  kit.add(flapPaint, wing(E[3], { n: 100 }));
  // 요소 사이 브래킷과 플랩 각도 조절기
  const at = (st, z, k) => pchip(st.map(s => [s.z, s[k]]))(z);
  for (const z of [0.27, 0.46, 0.65, 0.82]) for (let i = 0; i < 3; i++) {
    const a = at(E[i], z, 'a') * Math.PI / 180, c = at(E[i], z, 'c'), te = V(at(E[i], z, 'x') - c * Math.cos(a) + 0.012, at(E[i], z, 'y') + c * Math.sin(a) - 0.003, z);
    kit.both(M.black, strut(te, V(at(E[i + 1], z, 'x') - 0.014, at(E[i + 1], z, 'y') - 0.001, z), 0.03, 0.0028, { n: 2, seg: 10 }));
  }
  kit.both(M.black, sweep(new THREE.LineCurve3(V(2.5, 0.262, 0.43), V(2.36, 0.33, 0.43)), t => ellipse(lerp(0.004, 0.012, Math.sin(Math.PI * t) ** 0.5), lerp(0.004, 0.012, Math.sin(Math.PI * t) ** 0.5), 14), 12));
  kit.both(M.steel, latheZ([[0, 0.004], [0.005, 0.004], [0.006, 0], [0, 0]], 6).rotateX(-Math.PI / 2).translate(2.42, 0.311, 0.43));
  // 엔드플레이트: 바깥으로 휘는 곡면
  const ep = (a, b) => {
    const x = lerp(2.735, 2.2, a) - 0.05 * b * (1 - a), topY = lerp(0.115, 0.3, smooth(0, 0.8, a)) - 0.03 * smooth(0.85, 1, a);
    return V(x, lerp(0.05, topY, b), 0.93 + 0.048 * smooth(0.25, 1, a) - 0.02 * b * b * (1 - a) + 0.012 * (1 - b) ** 3);
  };
  kit.both(plate, sheet((a, b) => ep(a, 1 - b), 40, 16, 0.006));
  kit.both(M.teal, sheet((a, b) => ep(a, 1).add(V(0, 0.001 + b * 0.003, 0)), 40, 1, 0.0085));
  // 풋플레이트와 다이브플레인
  kit.both(M.carbon, sheet((a, b) => ep(a, 0).add(V(0, 0.03 * Math.sin(b * Math.PI * 0.55) * Math.sin(Math.PI * lerp(0.05, 0.75, a)), b * 0.034 * Math.sin(Math.PI * lerp(0.12, 0.9, a)) ** 0.5)), 36, 8, 0.004));
  for (const [a0, a1, y0, y1, w] of [[0.18, 0.72, 0.105, 0.2, 0.05], [0.4, 0.86, 0.1, 0.165, 0.036]])
    kit.both(M.carbon, sheet((a, b) => {
      const p = ep(lerp(a0, a1, a), 0.5), k = Math.sin(Math.PI * lerp(0.1, 0.86, a)) ** 0.6;
      return V(p.x - b * 0.02, lerp(y0, y1, a ** 1.7) - 0.012 * Math.sin(Math.PI * b * 0.6), p.z + b * w * k);
    }, 24, 8, 0.0035));

  /* ================= 플로어 ================= */
  const edge = pchip([[-1.5, 0.565], [-1.42, 0.585], [-1.3, 0.69], [-1.12, 0.765], [-0.6, 0.785], [0.2, 0.78], [0.6, 0.745], [0.85, 0.68], [0.97, 0.6]]);
  const fy = (x, z) => 0.058 + smooth(0.3, 0.97, x) * 0.135 * (1 - 0.45 * (z / 0.75) ** 2);
  const floor = (a, b) => { const x = lerp(0.97, -1.5, a), z = lerp(0.08, edge(x), b); return V(x, fy(x, z), z); };
  kit.both(M.matte, sheet(floor, 100, 22, 0.01));
  // 말려 올라간 가장자리 윙렛
  kit.both(M.carbon, sheet((a, b) => {
    const x = lerp(0.42, -1.16, a), e = Math.sin(Math.PI * a) ** 0.3, w = 0.045 * e, th = lerp(-0.2, 1.25, b);
    return V(x, fy(x, 0.78) + 0.012 + (Math.sin(th) + 0.2) * 0.03 * e, edge(x) - 0.018 + w * b);
  }, 80, 8, 0.0035));
  kit.both(M.teal, sheet((a, b) => {
    const x = lerp(0.36, -1.1, a), e = Math.sin(Math.PI * lerp(0.04, 0.96, a)) ** 0.3;
    return V(x, fy(x, 0.78) + 0.012 + (Math.sin(1.25) + 0.2) * 0.03 * e + b * 0.0035, edge(x) - 0.018 + 0.045 * e);
  }, 80, 1, 0.0045));
  for (let i = 0; i < 9; i++) { const x = 0.26 - i * 0.16; kit.both(M.carbon, strut(V(x, 0.06, edge(x) - 0.02), V(x, 0.082, edge(x) + 0.012), 0.03, 0.003, { n: 2, seg: 8 })); }
  // 벤투리 입구 펜스
  for (let i = 0; i < 4; i++) kit.both(M.carbon, sheet((a, b) => {
    const x = lerp(1.03 - i * 0.045, 0.42, a), z = 0.33 + i * 0.105 + 0.07 * smooth(0, 0.8, a) * (0.6 + i * 0.25) - 0.03 * (1 - a) ** 2;
    const top = Math.min(fy(x, z), 0.2) + (i === 3 ? 0.035 : 0.006) * (1 - a) + 0.012 * (1 - smooth(0, 0.25, a));
    return V(x - b * 0.03 * (1 - a), lerp(0.036, top, b), z + (1 - b) * 0.02 * a);
  }, 26, 8, 0.005));
  // 플랭크, 티트레이
  const bar = (x0, x1, w, y0, y1, r = 0.02) => { const s = blob([[x0, -w], [x1, -w], [x1 + r, 0], [x1, w], [x0, w], [x0 - r * 0.2, 0]], 90); return extrude(s, y1 - y0, 0.003).rotateX(Math.PI / 2).translate(0, y1, 0); };
  kit.add(M.wood, extrude(poly([[-1.6, -0.15], [1.12, -0.15], [1.2, -0.1], [1.22, 0], [1.2, 0.1], [1.12, 0.15], [-1.6, 0.15]]), 0.012, 0.002).rotateX(Math.PI / 2).translate(0, 0.044, 0));
  kit.add(M.carbon, extrude(blob([[0.8, -0.24], [1.08, -0.2], [1.26, -0.1], [1.29, 0], [1.26, 0.1], [1.08, 0.2], [0.8, 0.24], [0.5, 0.2], [0.5, -0.2]], 100), 0.008, 0.003).rotateX(Math.PI / 2).translate(0, 0.058, 0));
  kit.add(M.titanium, strut(V(1.2, 0.055, 0), V(1.24, 0.19, 0), 0.05, 0.008));
  for (const x of [0.9, 0.2, -0.6]) for (const z of [-0.07, 0.07]) kit.add(M.titanium, extrude(blob([[-0.03, 0], [0, 0.02], [0.03, 0], [0, -0.02]], 30), 0.004, 0.001).rotateX(Math.PI / 2).translate(x, 0.033, z));
  // 플로어 스테이
  kit.both(M.steel, strut(V(-0.86, 0.33, 0.6), V(-0.9, 0.065, 0.72), 0.006, 0.006, { round: true, n: 2, seg: 10 }), strut(V(-1.2, 0.24, 0.5), V(-1.24, 0.065, 0.66), 0.006, 0.006, { round: true, n: 2, seg: 10 }));
  // 리어 타이어 앞 버티컬 베인
  for (let i = 0; i < 3; i++) kit.both(M.carbon, sheet((a, b) => V(lerp(-1.02, -1.32, a) - i * 0.03, 0.062 + b * (0.055 - i * 0.008) * Math.sin(Math.PI * lerp(0.25, 0.9, a)), 0.7 - i * 0.055 - 0.05 * a * a), 14, 5, 0.0035));

  /* ================= 디퓨저 ================= */
  const roof = x => 0.058 + 0.262 * clamp((-1.46 - x) / 0.86) ** 1.45;
  const dw = pchip([[-2.32, 0.535], [-1.9, 0.555], [-1.46, 0.56]]);
  const D = (a, b) => { const x = lerp(-1.46, -2.32, a), z = b * dw(x), c = b ** 7; return V(x, roof(x) - c * 0.03 * a, z); };
  kit.both(M.carbon, sheet(D, 34, 20, 0.007));
  kit.both(M.carbon, sheet((a, b) => { const x = lerp(-1.46, -2.3, a); return V(x, lerp(roof(x) - 0.03 * a, 0.045 + a ** 2.2 * 0.07, b), dw(x) - 0.004 + b * 0.012 * a); }, 26, 8, 0.006));
  [0.15, 0.27, 0.395].forEach((z0, i) => kit.both(M.carbon, sheet((a, b) => {
    const x = lerp(-1.52 - i * 0.05, -2.31, a);
    return V(x, lerp(roof(x), Math.min(0.045 + a ** 2.2 * 0.12, roof(x) - 0.004), b), z0 + 0.05 * smooth(0, 1, a) * (0.4 + i * 0.3) + b * 0.006);
  }, 26, 8, 0.0045)));
  kit.add(M.teal, sheet((a, b) => { const s = a * 2 - 1, z = s * dw(-2.32); return V(-2.321 - b * 0.004, roof(-2.32) - Math.abs(s) ** 7 * 0.03 + 0.0045, z); }, 60, 1, 0.006)); // 디퓨저 거니

  /* ================= 리어 윙 ================= */
  const main = [{ z: 0, x: -2.085, y: 0.785, c: 0.255, a: 9 }, { z: 0.2, x: -2.085, y: 0.788, c: 0.255, a: 9 }, { z: 0.38, x: -2.095, y: 0.808, c: 0.24, a: 7 }, { z: 0.486, x: -2.11, y: 0.835, c: 0.22, a: 4 }].map(s => ({ ...s, t: 0.11, m: 0.075 }));
  kit.add(M.carbon, wing(main, { n: 70 }));
  const TEx = -2.44, TEy = 0.918; // 플랩 피벗(뒷전)
  const fl = [[0, 0.135, 30], [0.25, 0.134, 30], [0.4, 0.128, 28], [0.478, 0.12, 25]].map(([z, c, a]) => ({ z, c, a, x: c * Math.cos(a * Math.PI / 180), y: -c * Math.sin(a * Math.PI / 180), t: 0.1, m: 0.06 }));
  const flap = new THREE.Group(); flap.position.set(TEx, TEy, 0);
  const fm = new THREE.Mesh(wing(fl, { n: 60 }), flapPaint); fm.castShadow = fm.receiveShadow = true; flap.add(fm); fm.updateMatrixWorld();
  const mid = V(0.06, -0.035, 0), nF = V(0.5, 0.866, 0);
  for (const s of [1, -1]) { // 앞에서, 뒤에서 읽히는 워드마크
    const g = decalGeo(fm, mid, nF.clone().multiplyScalar(s), V(-0.866, 0.5, 0), 0.72, 0.075, 0.06);
    const d = new THREE.Mesh(g, M.decal(textDecal('PETRONAS', 0.72, 0.075, { weight: 800, track: 0.08, color: '#f1f4f5' }))); d.renderOrder = 2; flap.add(d);
  }
  kit.both(M.steel, latheZ([[0, 0.006], [0.007, 0.006], [0.008, 0], [0, 0]], 16).translate(TEx + 0.012, TEy - 0.002, 0.4955));
  root.add(flap);
  // 엔드플레이트: 윙 끝에서 말려 내려오는 하나의 곡면
  const ez = pchip([[0, 0.418], [0.06, 0.452], [0.13, 0.48], [0.22, 0.4915], [0.62, 0.4915], [0.78, 0.48], [0.9, 0.452], [1, 0.41]]);
  const ey = pchip([[0, 0.93], [0.06, 0.925], [0.13, 0.9], [0.22, 0.84], [0.62, 0.55], [0.78, 0.44], [0.9, 0.36], [1, 0.305]]);
  const xf = pchip([[0, -2.17], [0.13, -2.075], [0.3, -2.08], [0.6, -2.15], [0.8, -2.19], [1, -2.2]]), xb = pchip([[0, -2.4], [0.13, -2.455], [0.4, -2.46], [0.7, -2.43], [1, -2.37]]);
  kit.both(plate, sheet((a, b) => V(lerp(xf(b), xb(b), a), ey(b), ez(b)), 24, 60, 0.0065));
  for (const s of [1, -1]) {
    const g = new THREE.CircleGeometry(0.052, 48); if (s < 0) g.rotateY(Math.PI);
    const d = new THREE.Mesh(g.translate(-2.27, 0.73, s * 0.4956), M.decal(starDecal(), { metalness: 0.5 })); d.renderOrder = 2; root.add(d);
  }
  // 엔드플레이트 루버
  for (let i = 0; i < 4; i++) kit.both(M.void, extrude(blob([[-2.43, 0.62 - i * 0.022], [-2.36, 0.63 - i * 0.022], [-2.36, 0.636 - i * 0.022], [-2.43, 0.627 - i * 0.022]], 30), 0.0005, 0).translate(0, 0, 0.4952));
  // 스완넥 지지대
  const neck = new THREE.CatmullRomCurve3([V(-2.2, 0.31, 0), V(-2.15, 0.46, 0), V(-2.045, 0.65, 0), V(-2.022, 0.78, 0), V(-2.06, 0.848, 0), V(-2.12, 0.845, 0), V(-2.155, 0.805, 0)], false, 'centripetal');
  for (const s of [-1, 1]) kit.add(M.carbon, sweep(neck, t => ellipse(lerp(0.034, 0.017, smooth(0.2, 0.75, t)), 0.0052, 20), 70, V(0, 0, 1)).translate(0, 0, s * 0.068));
  // DRS 액추에이터 포드
  kit.add(M.black, sweep(new THREE.CatmullRomCurve3([V(-2.07, 0.842, 0), V(-2.15, 0.868, 0), V(-2.26, 0.882, 0), V(-2.33, 0.88, 0)]), t => { const k = Math.sin(Math.PI * lerp(0.02, 0.8, t)) ** 0.55; return ellipse(0.022 * k, 0.026 * k, 24, 2.4); }, 40));
  kit.add(M.carbon, strut(V(-2.2, 0.815, 0), V(-2.2, 0.87, 0), 0.12, 0.012));
  kit.add(M.steel, strut(V(-2.31, 0.882, 0), V(-2.345, 0.893, 0), 0.009, 0.009, { round: true, n: 2, seg: 12 }));
  const link = new THREE.Mesh(strut(V(0.045, 0.004, 0), V(0.1, -0.026, 0), 0.014, 0.012, { dir: V(0, 1, 0), n: 3 }), M.titanium); link.castShadow = true; flap.add(link);
  // 빔 윙
  const bw = (x, y, c, a) => wing([{ z: 0, x, y, c, a }, { z: 0.2, x, y: y + 0.004, c, a }, { z: 0.465, x: x - 0.01, y: y + 0.03, c: c * 0.9, a: a - 3 }].map(s => ({ ...s, t: 0.1, m: 0.08 })), { n: 40 });
  kit.add(M.carbon, bw(-2.17, 0.385, 0.14, 12)); kit.add(flapPaint, bw(-2.295, 0.43, 0.095, 28));
  return { flap };
}
