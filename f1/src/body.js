// 노즈·서바이벌 셀, 엔진 커버, 사이드포드 + 리버리
import * as THREE from 'three';
import { Loft, V, lerp, smooth, pchip, sheet, sweep, ellipse, tubeFromRings, extrude, blob, poly, latheZ, strut, mirrorZ as mir, decalGeo } from './geo.js';
import { Livery, TEAL, RED, SILVER, textDecal, starDecal } from './textures.js';

/* ---------- 단면 정의 ---------- */
// 닫힌 단면: 상부는 완만한 크라운
const closed = (x, wb, yb, wm, ym, wt, yt, cr) => ({ x, p: [
  [0, yb], [wb * 0.6, yb], [wb, yb], [wm, ym], [wt, yt - 0.045], [wt * 0.9, yt], [wt * 0.7, yt + cr * 0.5],
  [wt * 0.5, yt + cr * 0.78], [wt * 0.32, yt + cr * 0.94], [wt * 0.16, yt + cr], [0, yt + cr]] });
// 콕핏이 열린 단면: 림을 넘어 안쪽 벽과 바닥으로 내려간다
const open = (x, wb, yb, wm, ym, wt, yt, rw, yf) => ({ x, p: [
  [0, yb], [wb * 0.6, yb], [wb, yb], [wm, ym], [wt, yt - 0.06], [wt * 0.95, yt], [lerp(rw, wt, 0.35), yt + 0.008],
  [rw, yt - 0.02], [rw * 0.94, lerp(yt, yf, 0.6)], [rw * 0.62, yf], [0, yf]] });

const TUB = [
  open(-0.6, 0.3, 0.12, 0.345, 0.38, 0.315, 0.665, 0.215, 0.16),
  open(-0.2, 0.3, 0.1, 0.35, 0.38, 0.33, 0.68, 0.235, 0.14),
  open(0.12, 0.3, 0.1, 0.345, 0.38, 0.325, 0.683, 0.228, 0.15),
  open(0.32, 0.29, 0.1, 0.335, 0.38, 0.312, 0.684, 0.195, 0.2),
  open(0.44, 0.28, 0.105, 0.325, 0.38, 0.302, 0.683, 0.13, 0.3),
  open(0.49, 0.275, 0.107, 0.32, 0.38, 0.298, 0.682, 0.075, 0.5),
  closed(0.53, 0.27, 0.11, 0.316, 0.38, 0.295, 0.68, 0.012),
  closed(0.8, 0.24, 0.17, 0.285, 0.4, 0.268, 0.662, 0.018),
  closed(1.2, 0.175, 0.245, 0.225, 0.42, 0.215, 0.62, 0.02),
  closed(1.6, 0.135, 0.275, 0.182, 0.4, 0.176, 0.555, 0.02),
  closed(1.95, 0.112, 0.255, 0.158, 0.355, 0.15, 0.468, 0.022),
  closed(2.25, 0.098, 0.208, 0.142, 0.285, 0.13, 0.38, 0.026),
  closed(2.5, 0.092, 0.165, 0.13, 0.235, 0.115, 0.306, 0.028),
  closed(2.68, 0.084, 0.15, 0.118, 0.203, 0.1, 0.254, 0.026),
  // 끝단은 타원으로 둥글게 닫는다
  ...[0.35, 0.58, 0.76, 0.88, 0.95, 0.985, 1].map(t => {
    const k = Math.max(0.05, Math.sqrt(1 - t * t)), c = 0.188, f = y => c + (y - c) * k;
    const s = closed(2.72 + 0.095 * t, 0.08, 0.149, 0.112, 0.196, 0.094, 0.243, 0.025);
    s.p = s.p.map(([z, y]) => [z * k, f(y)]);
    return s;
  }),
];

const COVER = [
  { x: -2.12, p: [[0, 0.3], [0.05, 0.3], [0.085, 0.31], [0.1, 0.345], [0.1, 0.385], [0.09, 0.42], [0.065, 0.45], [0.04, 0.463], [0.02, 0.468], [0, 0.468]] },
  { x: -1.85, p: [[0, 0.2], [0.09, 0.2], [0.14, 0.215], [0.155, 0.28], [0.145, 0.36], [0.12, 0.43], [0.085, 0.49], [0.045, 0.53], [0.018, 0.55], [0, 0.552]] },
  { x: -1.45, p: [[0, 0.15], [0.14, 0.15], [0.21, 0.17], [0.235, 0.29], [0.215, 0.41], [0.165, 0.51], [0.105, 0.6], [0.05, 0.665], [0.018, 0.69], [0, 0.692]] },
  { x: -1.0, p: [[0, 0.15], [0.22, 0.15], [0.31, 0.2], [0.33, 0.36], [0.29, 0.51], [0.215, 0.62], [0.135, 0.73], [0.072, 0.82], [0.028, 0.86], [0, 0.862]] },
  { x: -0.68, p: [[0, 0.24], [0.22, 0.24], [0.325, 0.27], [0.355, 0.42], [0.325, 0.58], [0.22, 0.69], [0.14, 0.81], [0.1, 0.9], [0.05, 0.945], [0, 0.95]] },
  { x: -0.54, p: [[0, 0.6], [0.13, 0.6], [0.19, 0.61], [0.2, 0.665], [0.165, 0.735], [0.135, 0.8], [0.122, 0.875], [0.095, 0.94], [0.048, 0.966], [0, 0.968]] },
  { x: -0.46, p: [[0, 0.735], [0.065, 0.735], [0.108, 0.748], [0.126, 0.79], [0.13, 0.835], [0.126, 0.885], [0.108, 0.935], [0.08, 0.962], [0.04, 0.973], [0, 0.974]] },
  { x: -0.41, p: [[0, 0.755], [0.055, 0.755], [0.096, 0.766], [0.116, 0.8], [0.12, 0.842], [0.116, 0.89], [0.1, 0.932], [0.074, 0.956], [0.036, 0.966], [0, 0.967]] },
];

const POD = [
  { x: -1.85, p: [[0.05, 0.08], [0.2, 0.08], [0.22, 0.1], [0.235, 0.13], [0.24, 0.17], [0.24, 0.205], [0.235, 0.25], [0.215, 0.29], [0.18, 0.325], [0.13, 0.355], [0.05, 0.37]] },
  { x: -1.4, p: [[0.1, 0.06], [0.33, 0.06], [0.375, 0.08], [0.405, 0.12], [0.425, 0.165], [0.432, 0.21], [0.428, 0.262], [0.4, 0.312], [0.35, 0.356], [0.265, 0.41], [0.1, 0.45]] },
  { x: -1.0, p: [[0.15, 0.05], [0.41, 0.05], [0.465, 0.08], [0.51, 0.14], [0.565, 0.2], [0.605, 0.25], [0.625, 0.31], [0.602, 0.372], [0.53, 0.425], [0.385, 0.48], [0.15, 0.53]] },
  { x: -0.5, p: [[0.2, 0.05], [0.39, 0.05], [0.435, 0.1], [0.485, 0.2], [0.615, 0.285], [0.71, 0.345], [0.745, 0.415], [0.728, 0.485], [0.645, 0.538], [0.46, 0.578], [0.2, 0.61]] },
  { x: 0.0, p: [[0.2, 0.05], [0.34, 0.06], [0.375, 0.13], [0.42, 0.26], [0.585, 0.355], [0.71, 0.398], [0.755, 0.462], [0.745, 0.535], [0.67, 0.588], [0.48, 0.612], [0.2, 0.63]] },
  { x: 0.28, p: [[0.22, 0.32], [0.33, 0.325], [0.4, 0.352], [0.48, 0.385], [0.61, 0.402], [0.712, 0.425], [0.752, 0.48, 0.02], [0.742, 0.545, 0.05], [0.67, 0.594, 0.07], [0.49, 0.614, 0.08], [0.22, 0.622, 0.08]] },
  { x: 0.42, p: [[0.3, 0.432], [0.345, 0.424], [0.42, 0.42], [0.51, 0.42], [0.62, 0.422], [0.705, 0.434], [0.735, 0.484, 0.03], [0.724, 0.546, 0.08], [0.655, 0.588, 0.11], [0.49, 0.602, 0.12], [0.31, 0.598, 0.12]] },
];

/** x에서 측면 y가 되는 u 찾기(아래에서 위로) */
function uAtY(S, x, y, a = 0.06, b = 0.5) {
  let best = a, d = 9;
  for (let i = 0; i <= 60; i++) { const u = lerp(a, b, i / 60), e = Math.abs(S.at(u, x).y - y); if (e < d) { d = e; best = u; } }
  return best;
}
const table = (S, keys, a, b) => pchip(keys.map(([x, y]) => [x, uAtY(S, x, y, a, b)]));

export function buildBody(kit, M, q) {
  const tub = new Loft(TUB, { mirror: true, sub: 6, step: 0.022 });
  const cover = new Loft(COVER, { mirror: true, sub: 7, step: 0.02 });
  const pod = new Loft(POD, { sub: 9, step: 0.02 });
  const k = q.tex, out = { decals: [], tub, cover, pod };

  /* ---- 리버리: 노즈/터브 ---- */
  const L1 = new Livery(tub, 4096 * k, 1024 * k);
  const edge = pchip([[0.0, 0.232], [0.5, 0.222], [0.9, 0.2], [1.3, 0.168], [1.7, 0.125], [2.1, 0.08], [2.45, 0.03], [2.7, 0], [2.82, 0]]);
  L1.band(SILVER, 0.3, 0.92, 0.0, 2.82, edge, () => 0.5, [[0.0, 0], [0.4, 0.12], [0.8, 0.5], [1.3, 0.92], [1.6, 1], [2.82, 1]]);
  L1.stars(0.62, 1.4, 0.24, 0.5, 0.015, x => smooth(0.5, 0.85, x) * (1 - smooth(1.1, 1.4, x)) * 0.8);
  L1.line(TEAL, 0.0, 2.62, x => edge(x) - 0.004, x => lerp(0.004, 0.017, smooth(2.62, 1.4, x)), [[0.0, 0], [0.3, 1], [2.3, 1], [2.62, 0]]);
  L1.line('#eef2f4', 0.45, 2.2, x => edge(x) - 0.024, 0.0035, [[0.45, 0], [0.9, 0.9], [1.6, 0.9], [2.2, 0]]);
  // 콕핏 내부는 무광 검정
  L1.band('#0b0c0e', 0.8, 0.0, -0.6, 0.505, () => 0.342, () => 0.5);
  const tubMesh = new THREE.Mesh(tub.geometry({ cap0: true, cap1: true }), M.paint(L1.maps()));

  /* ---- 리버리: 엔진 커버 ---- */
  const L2 = new Livery(cover, 2048 * k, 1024 * k);
  L2.stars(-2.05, -0.95, 0.2, 0.5, 0.022, x => 1 - smooth(-1.75, -0.95, x));
  L2.rect(SILVER, 0.3, 0.9, [[-2.12, 0.85], [-1.95, 0.4], [-1.65, 0]]);
  L2.band(RED, 0.34, 0.25, -0.62, -0.4, () => 0.0, () => 0.5, [[-0.62, 0], [-0.56, 0.15], [-0.485, 0.95], [-0.4, 1]]);
  const cl = table(cover, [[-2.05, 0.4], [-1.45, 0.47], [-1.0, 0.58], [-0.7, 0.72], [-0.6, 0.8]]);
  L2.line(TEAL, -2.1, -0.6, cl, x => lerp(0.02, 0.004, smooth(-2.0, -0.7, x)), [[-2.1, 1], [-0.9, 1], [-0.6, 0]]);
  const coverMesh = new THREE.Mesh(cover.geometry({ cap0: true }), M.paint(L2.maps()));

  /* ---- 리버리: 사이드포드 ---- */
  const L3 = new Livery(pod, 2048 * k, 1024 * k);
  const pl = pchip([[-1.85, 0.42], [-1.4, 0.49], [-0.9, 0.565], [-0.4, 0.61], [0.1, 0.622], [0.54, 0.625]]);
  L3.band(SILVER, 0.3, 0.92, -1.2, 0.56, x => pl(x) + 0.012, x => pl(x) + 0.012 + 0.16 * smooth(-1.2, 0.3, x), [[-1.2, 0], [-0.7, 0.4], [-0.1, 0.95], [0.56, 1]], false);
  L3.band(TEAL, 0.34, 0.4, -1.85, -0.3, x => pl(x) - 0.2 * smooth(-0.3, -1.6, x), pl, [[-1.85, 0.95], [-1.3, 0.55], [-0.7, 0.12], [-0.3, 0]], false);
  L3.line(TEAL, -1.85, 0.56, pl, x => lerp(0.02, 0.008, smooth(-1.6, 0.3, x)), null, false);
  L3.line('#eef2f4', -1.3, 0.5, x => pl(x) - 0.022, 0.003, [[-1.3, 0], [-0.6, 0.8], [0.5, 0.8]], false);
  const podGeo = pod.geometry({ cap0: true }), podMat = M.paint(L3.maps());
  const podR = new THREE.Mesh(podGeo, podMat), podL = new THREE.Mesh(mir(podGeo), podMat);

  for (const m of [tubMesh, coverMesh, podR, podL]) { m.castShadow = m.receiveShadow = true; m.updateMatrixWorld(); }
  out.meshes = [tubMesh, coverMesh, podR, podL];

  /* ---- 흡기구 ---- */
  const lip = (S, x, r, mat, both) => {
    const c = new THREE.CatmullRomCurve3(S.ringPts(x, 0.985).filter((_, i) => i % 2 === 0), true);
    const g = new THREE.TubeGeometry(c, 160, r, 10, true);
    both ? kit.both(mat, g) : kit.add(mat, g);
  };
  const duct = (S, x, depth, shrink) => tubeFromRings([0, 0.12, 0.35, 0.7, 1].map(t => S.ringPts(x, lerp(0.985, shrink, t)).map(p => p.setX(p.x - depth * t))), true);
  lip(cover, -0.41, 0.0065, M.red);
  kit.add(M.void, duct(cover, -0.41, 0.22, 0.8));
  lip(pod, 0.42, 0.006, M.carbon, true);
  kit.both(M.void, duct(pod, 0.42, 0.34, 0.86));
  // 인테이크 내부 분할 베인과 라디에이터 핀
  kit.add(M.carbon, strut(V(-0.44, 0.758, 0), V(-0.44, 0.966, 0), 0.07, 0.007));
  kit.add(M.carbon, strut(V(-0.44, 0.865, -0.112), V(-0.44, 0.865, 0.112), 0.06, 0.006));
  for (let i = 0; i < 8; i++) { const z = 0.365 + i * 0.042; kit.both(M.mesh, strut(V(0.24, 0.435, z), V(0.27, 0.575, z), 0.05, 0.003, { n: 2, seg: 8 })); }
  for (let i = 0; i < 5; i++) { const y = 0.455 + i * 0.025; kit.both(M.mesh, strut(V(0.24 + i * 0.006, y, 0.34), V(0.24 + i * 0.006, y, 0.685), 0.03, 0.002, { n: 2, seg: 8 })); }
  // 사이드포드 흡입구 안쪽 베인(붉은 포인트)
  kit.both(M.red, strut(V(0.405, 0.436, 0.352), V(0.485, 0.584, 0.362), 0.05, 0.005));

  /* ---- 샤크핀 ---- */
  const fin = poly([[-0.98, 0.8], [-1.25, 0.72], [-1.6, 0.58], [-1.86, 0.5], [-1.97, 0.5], [-1.99, 0.74], [-1.93, 0.795], [-1.5, 0.85], [-1.15, 0.876], [-0.92, 0.89], [-0.84, 0.885]]);
  kit.add(M.black, extrude(fin, 0.004, 0.0028).translate(0, 0, -0.002));
  kit.add(M.teal, strut(V(-0.9, 0.8925, 0), V(-1.93, 0.7985, 0), 0.007, 0.009, { dir: V(0, 1, 0), bow: V(0, 0.014, 0), n: 14, seg: 10, flare: 0 }));

  /* ---- 냉각 루버: 표면을 따라 겹쳐 놓은 비늘 ---- */
  const gill = (S, u0, u1, x, len, rise) => {
    const f = h => (a, b) => { const u = lerp(u0, u1, a), xx = x - b * len, p = S.at(u, xx), edgeF = Math.sin(Math.PI * a) ** 0.35; return p.addScaledVector(S.normal(u, xx), h(b) * edgeF + 0.0012); };
    kit.both(M.void, sheet((a, b) => { const u = lerp(u0, u1, 0.03 + a * 0.94), xx = x - len * (0.55 + b * 0.8), p = S.at(u, xx); return p.addScaledVector(S.normal(u, xx), 0.0011); }, 12, 3, 0.0006));
    kit.both(M.carbon, sheet(f(b => rise * smooth(0, 1, b)), 16, 6, 0.0022));
  };
  for (let i = 0; i < 9; i++) gill(pod, 0.715 + i * 0.004, 0.86 - i * 0.003, -0.52 - i * 0.068, 0.05, 0.015);
  for (let i = 0; i < 5; i++) gill(cover, 0.27, 0.36, -1.16 - i * 0.06, 0.044, 0.012);

  /* ---- T캠, 안테나, 피토관, 노즈 카메라 ---- */
  kit.add(M.black, strut(V(-0.62, 0.955, 0), V(-0.62, 1.012, 0), 0.06, 0.02));
  kit.add(M.yellow, sweep(new THREE.LineCurve3(V(-0.7, 1.022, 0), V(-0.54, 1.022, 0)), t => ellipse(lerp(0.032, 0.046, Math.sin(Math.PI * t) ** 0.4), lerp(0.006, 0.0165, Math.sin(Math.PI * t) ** 0.4), 18, 3), 14));
  for (const s of [-1, 1]) kit.add(M.black, latheZ([[0, 0.003], [0.009, 0.003], [0.009, 0], [0, 0]], 18).rotateY(Math.PI / 2).translate(-0.54, 1.022, s * 0.026));
  const rod = (a, b, r) => kit.add(M.steel, strut(a, b, r * 2, r * 2, { round: true, n: 2, seg: 10 }));
  rod(V(1.18, 0.63, 0.05), V(1.18, 0.7, 0.05), 0.003); rod(V(1.175, 0.7, 0.05), V(1.26, 0.7, 0.05), 0.0026);
  rod(V(1.18, 0.63, -0.05), V(1.18, 0.7, -0.05), 0.003); rod(V(1.175, 0.7, -0.05), V(1.26, 0.7, -0.05), 0.0026);
  kit.add(M.black, strut(V(0.92, 0.66, 0), V(0.9, 0.73, 0), 0.05, 0.006));
  kit.both(M.black, sweep(new THREE.LineCurve3(V(2.18, 0.352, 0.147), V(2.3, 0.318, 0.142)), t => ellipse(lerp(0.004, 0.019, Math.sin(Math.PI * t) ** 0.4), lerp(0.004, 0.017, Math.sin(Math.PI * t) ** 0.4), 14, 3), 12));

  /* ---- 미러 ---- */
  const mz = 0.62, my = 0.735;
  const mir2 = new Loft([
    { x: 0.44, p: [[mz - 0.1, my - 0.03], [mz, my - 0.033], [mz + 0.1, my - 0.026], [mz + 0.115, my + 0.005], [mz + 0.1, my + 0.034], [mz, my + 0.038], [mz - 0.1, my + 0.034], [mz - 0.115, my]] },
    { x: 0.5, p: [[mz - 0.098, my - 0.027], [mz, my - 0.031], [mz + 0.095, my - 0.024], [mz + 0.11, my + 0.004], [mz + 0.095, my + 0.031], [mz, my + 0.036], [mz - 0.098, my + 0.031], [mz - 0.11, my]] },
    { x: 0.555, p: [[mz - 0.07, my - 0.012], [mz, my - 0.015], [mz + 0.07, my - 0.01], [mz + 0.08, my + 0.002], [mz + 0.07, my + 0.014], [mz, my + 0.018], [mz - 0.07, my + 0.014], [mz - 0.08, my]] },
  ], { sub: 6, step: 0.008 });
  kit.both(M.black, mir2.geometry({ cap0: true, cap1: true }));
  kit.both(M.mirror, extrude(blob([[-0.084, -0.02], [0.084, -0.018], [0.094, 0.002], [0.084, 0.024], [-0.084, 0.024], [-0.094, 0.002]], 50), 0.0008, 0.0005).rotateY(-Math.PI / 2).translate(0.4395, my, mz));
  kit.both(M.carbon, strut(V(0.52, 0.665, 0.3), V(0.5, 0.71, 0.53), 0.04, 0.007), strut(V(0.44, 0.597, 0.66), V(0.49, 0.71, 0.66), 0.045, 0.006));
  kit.both(M.teal, strut(V(0.5, my + 0.0325, mz - 0.09), V(0.5, my + 0.0325, mz + 0.09), 0.014, 0.004, { n: 6, seg: 10, bow: V(0, 0.003, 0), flare: 0 }));

  /* ---- 배기, 충돌 구조물, 레인 라이트 ---- */
  kit.add(M.exhaust, new THREE.LatheGeometry([[0.05, 0], [0.052, 0.06], [0.055, 0.14], [0.058, 0.2], [0.055, 0.203], [0.052, 0.198], [0.048, 0.1], [0.045, 0]].map(p => new THREE.Vector2(...p)), 40).rotateZ(Math.PI / 2 + 0.09).translate(-2.06, 0.402, 0));
  kit.add(M.void, new THREE.CircleGeometry(0.05, 30).rotateY(-Math.PI / 2).translate(-2.15, 0.41, 0));
  const crash = new Loft([[-2.5, 0.036, 0.262, 0.345], [-2.46, 0.043, 0.254, 0.352], [-2.2, 0.058, 0.225, 0.35], [-1.95, 0.082, 0.18, 0.34], [-1.7, 0.12, 0.14, 0.34]].map(([x, w, a, b]) => ({ x, p: [[0, a], [w * 0.8, a], [w, a + 0.012], [w, (a + b) / 2], [w, b - 0.012], [w * 0.8, b], [0, b]] })), { mirror: true, sub: 5, step: 0.03 });
  kit.add(M.carbon, crash.geometry({ cap0: true }));
  kit.add(M.black, extrude(blob([[-0.034, -0.036], [0.034, -0.036], [0.036, 0.036], [-0.036, 0.036]], 40), 0.012, 0.002).rotateY(-Math.PI / 2).translate(-2.492, 0.303, 0));
  for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) kit.add(M.rain, new THREE.SphereGeometry(0.0062, 12, 8).scale(0.6, 1, 1.35).translate(-2.507, 0.279 + r * 0.0122, (c - 1) * 0.019));
  // 견인 고리
  kit.add(M.red, new THREE.TorusGeometry(0.017, 0.0035, 8, 28).translate(-0.86, 0.915, 0));

  /* ---- 데칼 ---- */
  const decal = (mesh, map, at, out3, up, w, h, depth = 0.12, o) => {
    const d = new THREE.Mesh(decalGeo(mesh, at, out3, up, w, h, depth), M.decal(map, o)); d.receiveShadow = true; d.renderOrder = 2; out.decals.push(d);
  };
  const top = (S, x) => S.at(0.5, x), nT = x => tub.normal(0.5, x), back = V(-1, 0, 0);
  decal(tubMesh, starDecal(), top(tub, 2.47), nT(2.47), back, 0.115, 0.115, 0.1, { metalness: 0.55, roughness: 0.22 });
  decal(tubMesh, textDecal('63', 0.17, 0.15, { italic: true, color: '#0b0c0e' }), top(tub, 2.12), nT(2.12), back, 0.17, 0.15, 0.1);
  decal(tubMesh, textDecal('PETRONAS', 0.62, 0.075, { color: '#0b0c0e', weight: 800, track: 0.05 }), V(1.72, 0.41, 0.17), V(0, 0.12, 1), V(0, 1, 0), 0.5, 0.06);
  decal(tubMesh, textDecal('PETRONAS', 0.62, 0.075, { color: '#0b0c0e', weight: 800, track: 0.05 }), V(1.72, 0.41, -0.17), V(0, 0.12, -1), V(0, 1, 0), 0.5, 0.06);
  for (const s of [1, -1]) {
    const pm = s > 0 ? podR : podL, up = V(0, 1, 0);
    decal(pm, textDecal('PETRONAS', 0.78, 0.13, { weight: 800, track: 0.04, color: '#f2f5f6' }), V(-0.2, 0.442, s * 0.74), V(0, -0.05, s), up, 0.62, 0.08, 0.3);
    decal(coverMesh, textDecal('AMG', 0.34, 0.11, { italic: true, color: '#e9edef' }), V(-0.98, 0.7, s * 0.17), V(0, 0.45, s), up, 0.3, 0.1, 0.2);
  }
  // 핀의 번호
  for (const s of [1, -1]) {
    const g = new THREE.PlaneGeometry(0.21, 0.15); if (s < 0) g.rotateY(Math.PI);
    g.translate(-1.79, 0.7, s * 0.0052);
    const d = new THREE.Mesh(g, M.decal(textDecal('63', 0.21, 0.15, { italic: true, color: TEAL }))); d.renderOrder = 2; out.decals.push(d);
  }
  return out;
}
