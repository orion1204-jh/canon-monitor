// 절차적 지오메트리 도구: 로프트, 두께 있는 곡면, 날개, 스트럿
// 좌표계: +x 전방, +y 위, +z 차량 우측. 단위 m.
// uv = 미터 단위(카본 직조용), uv1 = 0..1(리버리용)
import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** 단조 3차 보간(오버슈트 없음). keys: [[x, v], ...] x 오름차순 */
export function pchip(keys) {
  const n = keys.length, x = keys.map(k => k[0]), y = keys.map(k => k[1]);
  const h = [], d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) { h[i] = x[i + 1] - x[i]; d[i] = (y[i + 1] - y[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1];
      m[i] = (a + b) / (a / d[i - 1] + b / d[i]);
    }
  }
  return q => {
    if (q <= x[0]) return y[0];
    if (q >= x[n - 1]) return y[n - 1];
    let i = 0; while (q > x[i + 1]) i++;
    const t = (q - x[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (3 * t2 - 2 * t3) * y[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

function finish(pos, uv, uv1, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('uv1', new THREE.Float32BufferAttribute(uv1, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** 두 정점열의 노멀을 평균내어 이음매 제거 */
function weld(g, pairs) {
  const n = g.attributes.normal;
  for (const [a, b] of pairs) {
    const v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
}

/**
 * x축 방향 단면 로프트. 단면은 닫힌 3차 B-스플라인이라 반사가 매끄럽다.
 * sections: [{x, p:[[z, y, dx?], ...]}] (x 오름차순). mirror면 p는 하단 중앙→상단 중앙의 절반.
 */
export class Loft {
  constructor(sections, { mirror = false, sub = 6, step = 0.02 } = {}) {
    this.x0 = sections[0].x; this.x1 = sections.at(-1).x;
    const full = sections.map(s => {
      if (!mirror) return s.p;
      const m = s.p.length;
      return [...s.p, ...s.p.slice(1, m - 1).reverse().map(([z, y, d]) => [-z, y, d])];
    });
    this.n = full[0].length;
    this.f = full[0].map((_, i) => [0, 1, 2].map(k => pchip(sections.map((s, j) => [s.x, full[j][i][k] || 0]))));
    this.ring = this.n * sub;
    this.xs = [];
    for (let i = 0; i < sections.length - 1; i++) {
      const a = sections[i].x, b = sections[i + 1].x, c = Math.max(3, Math.ceil((b - a) / step));
      for (let j = 0; j < c; j++) this.xs.push(lerp(a, b, j / c));
    }
    this.xs.push(this.x1);
  }
  ctrl(x) {
    if (this._x !== x) { this._x = x; this._c = this.f.map(f => f.map(g => g(x))); }
    return this._c;
  }
  at(u, x) {
    const c = this.ctrl(x), n = this.n, s = (((u % 1) + 1) % 1) * n, i = Math.floor(s) % n, t = s - Math.floor(s);
    const w = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    let z = 0, y = 0, d = 0;
    for (let k = 0; k < 4; k++) { const p = c[(i - 1 + k + n) % n]; z += w[k] * p[0]; y += w[k] * p[1]; d += w[k] * p[2]; }
    return V(x + d, y, z);
  }
  normal(u, x) {
    const e = 2e-3;
    const tu = this.at(u + e, x).sub(this.at(u - e, x)), tx = this.at(u, x + e).sub(this.at(u, x - e));
    return tx.cross(tu).normalize();
  }
  /** |dP/du| : 미터 폭을 u 폭으로 바꿀 때 사용 */
  speed(u, x) { return this.at(u + 1e-3, x).distanceTo(this.at(u - 1e-3, x)) / 2e-3; }
  ringPts(x, k = 1) {
    const out = [];
    for (let j = 0; j < this.ring; j++) out.push(this.at(j / this.ring, x));
    if (k !== 1) { const c = out.reduce((a, p) => a.add(p), V(0, 0, 0)).divideScalar(out.length); out.forEach(p => p.lerp(c, 1 - k)); }
    return out;
  }
  geometry({ cap0 = false, cap1 = false } = {}) {
    const { ring, xs } = this, R = ring + 1, pos = [], uv = [], uv1 = [], idx = [];
    for (const x of xs) {
      let arc = 0, last = null;
      for (let j = 0; j < R; j++) {
        const p = this.at(j / ring, x);
        if (last) arc += p.distanceTo(last);
        pos.push(p.x, p.y, p.z); uv.push(arc, x);
        uv1.push((p.x - this.x0) / (this.x1 - this.x0), j / ring);
        last = p;
      }
    }
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ring; j++) {
      const a = i * R + j, b = a + R;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const cap = (row, flip) => {
      const base = pos.length / 3, c = V(0, 0, 0);
      for (let j = 0; j < ring; j++) { const k = (row * R + j) * 3; c.add(V(pos[k], pos[k + 1], pos[k + 2])); }
      c.divideScalar(ring);
      const uvx = (this.xs[row] - this.x0) / (this.x1 - this.x0);
      pos.push(c.x, c.y, c.z); uv.push(0, 0); uv1.push(uvx, 0.5);
      for (let j = 0; j <= ring; j++) {
        const k = (row * R + j) * 3;
        pos.push(pos[k], pos[k + 1], pos[k + 2]); uv.push(pos[k + 2], pos[k + 1]); uv1.push(uvx, j / ring);
      }
      for (let j = 0; j < ring; j++) flip ? idx.push(base, base + j + 2, base + j + 1) : idx.push(base, base + j + 1, base + j + 2);
    };
    if (cap0) cap(0, false);
    if (cap1) cap(xs.length - 1, true);
    const g = finish(pos, uv, uv1, idx);
    weld(g, xs.map((_, i) => [i * R, i * R + ring]));
    return g;
  }
}

/** 임의의 닫힌 링들을 이어 붙인 관(덕트 내부 등). flip이면 안쪽을 향한다 */
export function tubeFromRings(rings, flip = false) {
  const n = rings[0].length, R = n + 1, pos = [], uv = [], idx = [];
  rings.forEach((r, i) => { for (let j = 0; j <= n; j++) { const p = r[j % n]; pos.push(p.x, p.y, p.z); uv.push(j / n, i); } });
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n; j++) {
    const a = i * R + j, b = a + R;
    flip ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = finish(pos, uv, uv.slice(), idx);
  weld(g, rings.map((_, i) => [i * R, i * R + n]));
  return g;
}

/** 매개변수 곡면 f(u,v)에 두께를 준 판. 엔드플레이트, 플로어, 베인 등 */
export function sheet(f, nu, nv, thick = 0.004) {
  const P = [], N = [], e = 1e-3;
  const T = typeof thick === 'function' ? thick : () => thick;
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, v = j / nv, u0 = Math.max(0, u - e), u1 = Math.min(1, u + e), v0 = Math.max(0, v - e), v1 = Math.min(1, v + e);
    P.push(f(u, v)); N.push(f(u1, v).sub(f(u0, v)).cross(f(u, v1).sub(f(u, v0))).normalize());
  }
  const R = nv + 1, pos = [], uv = [], uv1 = [], idx = [];
  const lu = [], lv = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const k = i * R + j;
    lu[k] = i ? lu[k - R] + P[k].distanceTo(P[k - R]) : 0;
    lv[k] = j ? lv[k - 1] + P[k].distanceTo(P[k - 1]) : 0;
  }
  for (const s of [1, -1]) {
    const base = pos.length / 3;
    P.forEach((p, k) => {
      const i = Math.floor(k / R), j = k % R, h = s * T(i / nu, j / nv) / 2;
      pos.push(p.x + N[k].x * h, p.y + N[k].y * h, p.z + N[k].z * h);
      uv.push(lu[k], lv[k]); uv1.push(i / nu, j / nv);
    });
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = base + i * R + j, b = a + R;
      s > 0 ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const M = P.length, edge = [];
  for (let i = 0; i <= nu; i++) edge.push(i * R);
  for (let j = 1; j <= nv; j++) edge.push(nu * R + j);
  for (let i = nu - 1; i >= 0; i--) edge.push(i * R + nv);
  for (let j = nv - 1; j >= 0; j--) edge.push(j);
  const base = pos.length / 3;
  edge.forEach((k, q) => { for (const o of [0, M]) { const m = (k + o) * 3; pos.push(pos[m], pos[m + 1], pos[m + 2]); uv.push(q * 0.01, o ? 0.004 : 0); uv1.push(uv1[(k + o) * 2], uv1[(k + o) * 2 + 1]); } });
  for (let q = 0; q < edge.length - 1; q++) { const a = base + q * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return finish(pos, uv, uv1, idx);
}

/** 역캠버 익형 단면. LE가 (0,0), TE가 뒤쪽 위 */
function foil(c, a, t, m, n = 18) {
  const out = [], ca = Math.cos(a), sa = Math.sin(a);
  const put = (s, side) => {
    const yt = 5 * t * (0.2969 * Math.sqrt(s) - 0.126 * s - 0.3516 * s * s + 0.2843 * s ** 3 - 0.1015 * s ** 4) + 0.0012 / c * s;
    const y = (-m * 4 * s * (1 - s) + side * yt) * c, x = s * c;
    out.push([-(x * ca) - y * sa, x * sa + y * ca]);
  };
  for (let i = n; i >= 0; i--) { const q = i / n; put(q * q, 1); }
  for (let i = 1; i <= n; i++) { const q = i / n; put(q * q, -1); }
  return out;
}

/**
 * 날개 요소. st: [{z, x, y, c, a(도), t, m}] z 오름차순. 중앙 대칭이면 z=0부터 시작.
 */
export function wing(st, { mirror = true, n = 40 } = {}) {
  const F = ['x', 'y', 'c', 'a', 't', 'm'].reduce((o, k) => (o[k] = pchip(st.map(s => [s.z, s[k] ?? { t: 0.1, m: 0.05 }[k]])), o), {});
  const z1 = st.at(-1).z, z0 = mirror ? -z1 : st[0].z, pos = [], uv = [], uv1 = [], idx = [], rows = [];
  for (let i = 0; i <= n; i++) {
    const z = lerp(z0, z1, i / n), q = mirror ? Math.abs(z) : z;
    const pts = foil(F.c(q), F.a(q) * Math.PI / 180, F.t(q), F.m(q)).map(([x, y]) => V(F.x(q) + x, F.y(q) + y, z));
    rows.push(pts);
    let arc = 0;
    pts.forEach((p, j) => { if (j) arc += p.distanceTo(pts[j - 1]); pos.push(p.x, p.y, p.z); uv.push(z, arc); uv1.push(i / n, j / (pts.length - 1)); });
  }
  const R = rows[0].length;
  for (let i = 0; i < n; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (const [i, flip] of [[0, false], [n, true]]) {
    const base = pos.length / 3;
    rows[i].forEach(p => { pos.push(p.x, p.y, p.z); uv.push(p.x, p.y); uv1.push(i / n, 0); });
    for (let j = 0; j < (R - 1) / 2; j++) {
      const a = base + j, b = base + j + 1, c = base + R - 1 - j, d = base + R - 2 - j;
      flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c);
    }
  }
  return orient(finish(pos, uv, uv1, idx));
}

/** a→b 를 잇는 유선형 단면 바(위시본, 푸시로드, 스포크). chordDir: 익현 방향 */
export function strut(a, b, chord, thick, { dir = V(1, 0, 0), flare = 0.25, n = 8, seg = 20, bow = null, round = false } = {}) {
  const ax = b.clone().sub(a).normalize(), cd = dir.clone().addScaledVector(ax, -dir.dot(ax)).normalize(), nd = ax.clone().cross(cd);
  const rings = [], L = a.distanceTo(b);
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = 1 + flare * (Math.abs(2 * t - 1) ** 4), c = a.clone().lerp(b, t);
    if (bow) c.addScaledVector(bow, Math.sin(Math.PI * t));
    rings.push(Array.from({ length: seg }, (_, j) => {
      const th = j / seg * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
      const w = round ? 1 : 0.62 + 0.38 * cs;           // 앞이 둥글고 뒤가 얇은 단면
      return c.clone().addScaledVector(cd, cs * chord / 2 * k).addScaledVector(nd, sn * thick / 2 * w * 1.25 * k);
    }));
  }
  const g = tubeFromRings(rings);
  const u = g.attributes.uv;
  for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * chord * 2, u.getY(i) / n * L);
  return orient(g);
}

/** 경로를 따라가는 임의 단면 스윕. prof(t) → [[a,b],...] (a: 옆, b: 위) */
export function sweep(path, prof, n = 60, up = V(0, 1, 0)) {
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, p = path.getPoint(t), tg = path.getTangent(t), s = tg.clone().cross(up).normalize(), w = s.clone().cross(tg).normalize();
    rings.push(prof(t).map(([a, b]) => p.clone().addScaledVector(s, a).addScaledVector(w, b)));
  }
  const out = tubeFromRings(rings), caps = [rings[0], rings[n]].map((r, k) => {
    const c = r.reduce((q, p) => q.add(p), V(0, 0, 0)).divideScalar(r.length), pos = [], idx = [], uv = [];
    [c, ...r].forEach(p => { pos.push(p.x, p.y, p.z); uv.push(p.x, p.z); });
    r.forEach((_, j) => { const a = j + 1, b = (j + 1) % r.length + 1; k ? idx.push(0, a, b) : idx.push(0, b, a); });
    return finish(pos, uv, uv.slice(), idx);
  });
  return orient(mergeGeometries([out, ...caps]));
}
export const ellipse = (a, b, n = 20, p = 2) => Array.from({ length: n }, (_, i) => {
  const t = -i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  return [a * Math.sign(c) * Math.abs(c) ** (2 / p), b * Math.sign(s) * Math.abs(s) ** (2 / p)];
});

/** 부호 있는 부피가 음수면(면이 안쪽을 보면) 뒤집는다 */
export function orient(g) {
  const p = g.attributes.position, x = g.index ? g.index.array : null, n = x ? x.length : p.count;
  const a = V(0, 0, 0), b = a.clone(), c = a.clone(), o = V(p.getX(0), p.getY(0), p.getZ(0));
  if (g.userData.axis) o.set(0, 0, g.userData.axis[1]);
  let vol = 0;
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = x ? [x[i], x[i + 1], x[i + 2]] : [i, i + 1, i + 2];
    a.fromBufferAttribute(p, i0).sub(o); b.fromBufferAttribute(p, i1).sub(o); c.fromBufferAttribute(p, i2).sub(o);
    vol += a.dot(b.cross(c));
  }
  if (vol < 0) { for (let i = 0; i < n; i += 3) { const t = x[i + 1]; x[i + 1] = x[i + 2]; x[i + 2] = t; } const N = g.attributes.normal.array; for (let i = 0; i < N.length; i++) N[i] = -N[i]; }
  return g;
}

export function mirrorZ(g) {
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal;
  for (let i = 0; i < p.count; i++) { p.setZ(i, -p.getZ(i)); n.setZ(i, -n.getZ(i)); }
  if (!m.index) m.setIndex(Array.from({ length: p.count }, (_, i) => i));
  const x = m.index.array;
  for (let i = 0; i < x.length; i += 3) { const t = x[i + 1]; x[i + 1] = x[i + 2]; x[i + 2] = t; }
  return m;
}

/** 메시 표면에 투영하는 데칼. 투영 방향을 등진 면은 버려서 반대편에 비치지 않게 한다 */
export function decalGeo(mesh, at, normal, up, w, h, depth) {
  const z = normal.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
  const g = new DecalGeometry(mesh, at, new THREE.Euler().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), V(w, h, depth));
  const n = g.attributes.normal.array, keep = [];
  for (let i = 0; i < n.length / 3; i += 3) if (n[i * 3] * z.x + n[i * 3 + 1] * z.y + n[i * 3 + 2] * z.z > 0.15) keep.push(i, i + 1, i + 2);
  g.setIndex(keep);
  return g;
}

/** 폐곡선 2D 점 → 베벨 있는 돌출 */
export function extrude(shape, depth, bevel = 0.002, seg = 3) {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: seg, curveSegments: 24 });
}
export const poly = pts => new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
/** 부드러운 폐곡선 */
export const blob = (pts, n = 80) => new THREE.Shape(new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), true, 'centripetal').getPoints(n).map(p => new THREE.Vector2(p.x, p.y)));
/** [r, 축방향] 프로파일 → z축 회전체 */
export function latheZ(pts, seg = 64, raw = false, a0 = 0, a = Math.PI * 2) {
  const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg, a0, a).rotateX(Math.PI / 2);
  g.userData.axis = [0, -pts[0][1]];
  return raw ? g : orient(g);
}

/** 재질별로 지오메트리를 모아 드로우콜 수를 줄인다 */
export class Kit {
  constructor() { this.map = new Map(); }
  add(mat, ...geos) {
    if (!this.map.has(mat)) this.map.set(mat, []);
    for (const g of geos.flat()) {
      const o = new THREE.BufferGeometry(), c = g.attributes.position.count;
      for (const k of ['position', 'normal', 'uv']) o.setAttribute(k, g.attributes[k]);
      o.setAttribute('uv1', g.attributes.uv1 || g.attributes.uv);
      o.setIndex(g.index ? Array.from(g.index.array) : Array.from({ length: c }, (_, i) => i));
      this.map.get(mat).push(o);
    }
    return this;
  }
  /** 좌우 대칭 추가 */
  both(mat, ...geos) { for (const g of geos.flat()) this.add(mat, g, mirrorZ(g)); return this; }
  build(group = new THREE.Group(), shadow = true) {
    for (const [mat, list] of this.map) {
      const m = new THREE.Mesh(mergeGeometries(list), mat);
      m.castShadow = shadow && !mat.userData.noShadow; m.receiveShadow = true;
      group.add(m);
    }
    return group;
  }
}
