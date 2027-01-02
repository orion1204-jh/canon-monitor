// 헤일로, 시트, 헤드레스트, 스티어링 휠
import * as THREE from 'three';
import { V, lerp, clamp, smooth, sheet, sweep, ellipse, strut, extrude, blob, latheZ, Kit } from './geo.js';

export function buildCockpit(kit, M, root) {
  /* ---- 헤일로 ---- */
  const half = [[-0.42, 0.665, 0.262], [-0.36, 0.735, 0.268], [-0.27, 0.8, 0.268], [-0.1, 0.852, 0.262], [0.12, 0.876, 0.246], [0.33, 0.884, 0.2], [0.475, 0.884, 0.11], [0.515, 0.884, 0]];
  const pts = [...half, ...half.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])].map(p => V(...p));
  const hoop = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const foot = t => 1 + 0.5 * (1 - smooth(0, 0.1, Math.min(t, 1 - t)));
  kit.add(M.titanium, sweep(hoop, t => ellipse(0.027 * foot(t), 0.021 * foot(t), 22, 2.4), 130));
  // 상단 페어링(카본)과 청록 라인
  const cp = t => hoop.getPoint(lerp(0.13, 0.87, t));
  kit.add(M.carbon, sheet((a, b) => {
    const t = lerp(0.13, 0.87, a), p = hoop.getPoint(t), tg = hoop.getTangent(t), s = tg.clone().cross(V(0, 1, 0)).normalize(), w = s.clone().cross(tg).normalize(), th = lerp(-0.25, Math.PI * 0.62, b), e = Math.sin(Math.PI * a) ** 0.3;
    return p.addScaledVector(s, -Math.cos(th) * (0.029 + 0.004 * e)).addScaledVector(w, Math.sin(th) * (0.0225 + 0.004 * e));
  }, 100, 10, 0.002));
  kit.add(M.teal, sheet((a, b) => {
    const t = lerp(0.3, 0.7, a), p = hoop.getPoint(t), tg = hoop.getTangent(t), s = tg.clone().cross(V(0, 1, 0)).normalize(), w = s.clone().cross(tg).normalize(), th = lerp(0.42, 0.66, b);
    return p.addScaledVector(s, -Math.cos(th) * 0.0342).addScaledVector(w, Math.sin(th) * 0.0278);
  }, 70, 3, 0.0012));
  // 중앙 필러
  const pil = new THREE.CatmullRomCurve3([V(0.5, 0.88, 0), V(0.545, 0.835, 0), V(0.6, 0.76, 0), V(0.68, 0.655, 0)]);
  kit.add(M.titanium, sweep(pil, t => ellipse(0.0115 + 0.006 * (1 - smooth(0, 0.25, t)) + 0.012 * smooth(0.8, 1, t), 0.03 + 0.012 * (1 - smooth(0, 0.2, t)) + 0.03 * smooth(0.75, 1, t), 22, 2), 34, V(1, 0.4, 0)));
  kit.both(M.titanium, latheZ([[0, 0.012], [0.01, 0.012], [0.012, 0.009], [0.012, 0], [0, 0]], 6).translate(-0.4, 0.69, 0.292));

  /* ---- 시트 ---- */
  const seat = (a, b) => { // a: 좌우, b: 등받이 위 → 무릎 앞
    const s = a * 2 - 1, bx = lerp(-0.43, 0.3, b), back = 1 - smooth(0.05, 0.48, b), y = 0.17 + back * 0.4 + smooth(0.62, 1, b) * 0.1;
    const side = Math.abs(s) ** 3.2, hw = lerp(0.2, 0.175, b);
    return V(bx + side * 0.035 * back, y + side * (0.13 * (1 - back) + 0.05) - (1 - s * s) * 0.012, s * hw);
  };
  kit.add(M.foam, sheet(seat, 28, 40, 0.012));
  kit.add(M.carbon, sheet((a, b) => seat(a, b).add(V(-0.006, -0.012, 0)), 28, 40, 0.006));
  // 하네스
  for (const s of [-1, 1]) {
    const on = (z, b) => seat(z / 0.4 + 0.5, b).add(V(0.012, 0.014, 0));
    kit.add(M.belt, sheet((a, b) => on(s * lerp(0.105, 0.03, smooth(0, 1, b)) + (a - 0.5) * 0.045, lerp(0.02, 0.46, b)), 4, 26, 0.003));
    kit.add(M.belt, sheet((a, b) => on(s * lerp(0.17, 0.03, b), 0.46 + (a - 0.5) * 0.06 + (1 - b) * 0.03), 4, 14, 0.003));
  }
  kit.add(M.alu, latheZ([[0, 0.014], [0.024, 0.014], [0.029, 0.009], [0.029, 0], [0, 0]], 32).rotateX(-Math.PI / 2).rotateZ(-0.35).translate(-0.085, 0.207, 0));

  /* ---- 헤드레스트: U자형 폼 ---- */
  const u = [[0.13, 0.672, 0.2], [0.02, 0.69, 0.197], [-0.14, 0.707, 0.19], [-0.28, 0.72, 0.17], [-0.365, 0.727, 0.1], [-0.385, 0.728, 0]];
  const hc = new THREE.CatmullRomCurve3([...u, ...u.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])].map(p => V(...p)), false, 'centripetal');
  const hp = t => { const e = clamp(Math.min(t, 1 - t) / 0.06) ** 0.5; return ellipse(lerp(0.008, 0.04, e), lerp(0.012, 0.058, e), 24, 3.4); };
  kit.add(M.foam, sweep(hc, hp, 90));
  kit.add(M.belt, sheet((a, b) => { const t = lerp(0.07, 0.93, a), p = hc.getPoint(t), s = hc.getTangent(t).cross(V(0, 1, 0)).normalize(); return p.addScaledVector(s, 0.012 - b * 0.007).add(V(0, 0.0585, 0)); }, 80, 2, 0.002));
  // 롤후프 앞면
  kit.add(M.carbon, sheet((a, b) => V(-0.44 - Math.cos((a - 0.5) * Math.PI) * 0.0 - b * 0.0 + 0.012, lerp(0.6, 0.752, b), (a - 0.5) * lerp(0.46, 0.17, smooth(0, 1, b))), 12, 8, 0.012));

  /* ---- 스티어링 휠 (자기 좌표계: xy 평면, 앞면 +z = 드라이버 쪽) ---- */
  const wk = new Kit();
  const shell = blob([[-0.105, 0.052], [-0.05, 0.068], [0, 0.07], [0.05, 0.068], [0.105, 0.052], [0.112, 0.02], [0.1, -0.03], [0.072, -0.066], [0.03, -0.078], [-0.03, -0.078], [-0.072, -0.066], [-0.1, -0.03], [-0.112, 0.02]], 90);
  wk.add(M.carbon, extrude(shell, 0.018, 0.005, 4));
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 0.095, 0.062, 0.01), V(s * 0.126, 0.06, 0.008), V(s * 0.142, 0.032, 0.008), V(s * 0.14, -0.012, 0.012), V(s * 0.126, -0.052, 0.018), V(s * 0.1, -0.066, 0.02), V(s * 0.078, -0.055, 0.016)]);
    wk.add(M.grip, sweep(c, t => ellipse(lerp(0.012, 0.017, Math.sin(Math.PI * t)), lerp(0.01, 0.014, Math.sin(Math.PI * t)), 18), 44, V(0, 0, 1)));
    wk.add(M.alu, extrude(blob([[s * 0.05, 0.02], [s * 0.115, 0.034], [s * 0.128, 0.012], [s * 0.118, -0.012], [s * 0.05, -0.004]], 40), 0.0025, 0.001).translate(0, 0, -0.02)); // 패들
    wk.add(M.carbon, extrude(blob([[s * 0.045, -0.024], [s * 0.1, -0.03], [s * 0.104, -0.05], [s * 0.045, -0.05]], 40), 0.0025, 0.001).translate(0, 0, -0.022));
  }
  wk.add(M.black, extrude(blob([[-0.052, 0.012], [-0.05, 0.057], [0.05, 0.057], [0.052, 0.012], [0.05, -0.006], [-0.05, -0.006]], 60), 0.004, 0.0015).translate(0, 0, 0.021));
  const btn = (x, y, m, r = 0.0062) => wk.add(M.black, latheZ([[0, 0.003], [r + 0.0025, 0.003], [r + 0.003, 0], [0, 0]], 22).translate(x, y, 0.022)).add(m, latheZ([[0, 0.009], [r * 0.8, 0.0088], [r, 0.007], [r, 0], [0, 0]], 22).translate(x, y, 0.023));
  [[-0.071, 0.05, M.red], [0.071, 0.05, M.green], [-0.087, 0.033, M.yellow], [0.087, 0.033, M.blue], [-0.068, 0.03, M.teal], [0.068, 0.03, M.silver], [-0.087, 0.012, M.green], [0.087, 0.012, M.red], [-0.068, 0.008, M.silver], [0.068, 0.008, M.yellow]].forEach(b => btn(...b));
  const dial = (x, y, m) => { // 로터리 스위치
    wk.add(M.black, latheZ([[0, 0.012], [0.0088, 0.012], [0.0105, 0.009], [0.0115, 0], [0, 0]], 14).translate(x, y, 0.022));
    wk.add(m, latheZ([[0.012, 0.0015], [0.0145, 0.0015], [0.0145, 0], [0.012, 0]], 28).translate(x, y, 0.0225), extrude(blob([[-0.0012, 0], [0.0012, 0], [0.0012, 0.0085], [-0.0012, 0.0085]], 16), 0.0008, 0.0003).translate(x, y, 0.0342));
  };
  dial(-0.05, -0.034, M.teal); dial(0, -0.036, M.red); dial(0.05, -0.034, M.yellow);
  btn(-0.025, -0.058, M.blue, 0.005); btn(0.025, -0.058, M.teal, 0.005); btn(0, -0.063, M.silver, 0.005);
  wk.add(M.steel, latheZ([[0, 0], [0.026, 0], [0.03, -0.006], [0.03, -0.02], [0.018, -0.026], [0.018, -0.2], [0, -0.2]].reverse(), 32));
  const wheel = wk.build();
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.092, 0.054), M.screen); scr.position.set(0, 0.0255, 0.0272); wheel.add(scr);
  wheel.position.set(0.24, 0.578, 0);
  wheel.rotation.set(0, -Math.PI / 2, 0); wheel.rotateX(-0.3);
  root.add(wheel);

  /* ---- 대시, 측면 패드 ---- */
  kit.add(M.carbon, sheet((a, b) => V(0.46 - Math.sin(Math.PI * a) * 0.02 - b * 0.11, 0.645 + Math.sin(Math.PI * a) * 0.014 - b * b * 0.06, (a - 0.5) * lerp(0.17, 0.36, b)), 20, 8, 0.006));
  kit.both(M.foam, sheet((a, b) => V(lerp(-0.15, 0.3, a), lerp(0.42, 0.615 - 0.13 * smooth(0.55, 1, a), b), 0.212 - 0.014 * Math.sin(Math.PI * a) * Math.sin(Math.PI * b) - 0.03 * smooth(0.6, 1, a)), 20, 10, 0.012));
}
