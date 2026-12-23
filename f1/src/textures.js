// 모든 텍스처는 캔버스에서 절차적으로 생성한다
import * as THREE from 'three';
import { clamp, lerp, smooth } from './geo.js';

export const TEAL = '#00d7c4', RED = '#d2122e', SILVER = '#c4cad0', BLACK = '#0a0b0d';
export const FONT = '"Arial Narrow","Helvetica Neue",Arial,sans-serif';

export function rng(seed = 1) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

export function tex(c, { srgb = false, repeat = null, channel = 0, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.channel = channel; t.anisotropy = aniso;
  return t;
}

function pixels(n, fn) {
  const [c, x] = canvas(n), im = x.createImageData(n, n), d = im.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const p = fn(i, j), k = (j * n + i) * 4; d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = 255; }
  x.putImageData(im, 0, 0);
  return c;
}
/** 타일링되는 높이맵 → 노멀맵 */
function normalMap(h, n, k) {
  const at = (i, j) => h[((j + n) % n) * n + (i + n) % n];
  return pixels(n, (i, j) => {
    const dx = (at(i - 1, j) - at(i + 1, j)) * k, dy = (at(i, j + 1) - at(i, j - 1)) * k, l = Math.hypot(dx, dy, 1);
    return [127.5 + 127.5 * dx / l, 127.5 + 127.5 * dy / l, 127.5 + 127.5 / l];
  });
}
/** 타일링 값 노이즈 */
function noise(n, cells, r) {
  const g = Float32Array.from({ length: cells * cells }, r), out = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n * cells, y = j / n * cells, a = Math.floor(x), b = Math.floor(y), u = smooth(0, 1, x - a), v = smooth(0, 1, y - b);
    const q = (p, s) => g[(s % cells) * cells + p % cells];
    out[j * n + i] = lerp(lerp(q(a, b), q(a + 1, b), u), lerp(q(a, b + 1), q(a + 1, b + 1), u), v);
  }
  return out;
}

/** 2/2 능직 카본: 알베도, 노멀, 러프니스 */
export function carbon() {
  const n = 256, c = 4, s = n / c, h = new Float32Array(n * n), r = rng(3);
  const fibre = Float32Array.from({ length: n }, () => r());
  const warp = (i, j) => ((i + j) % 4 + 4) % 4 < 2;
  const alb = pixels(n, (x, y) => {
    const i = Math.floor(x / s), j = Math.floor(y / s), w = warp(i, j), fx = (x % s) / s, fy = (y % s) / s;
    const cross = w ? fx : fy, al = w ? fy : fx;
    const first = w ? !warp(i, j - 1) : warp(i - 1, j);
    const arch = Math.sin(Math.PI * (al + (first ? 0 : 1)) / 2);
    const prof = 1 - (2 * cross - 1) ** 4;
    h[y * n + x] = prof * 0.55 + arch * 0.6;
    const f = fibre[w ? x : y];
    const v = (w ? 50 : 24) * (0.55 + 0.45 * prof) * (0.75 + 0.35 * arch) + f * 9;
    return [v, v * 1.02, v * 1.07];
  });
  const rep = [56, 56];
  return {
    map: tex(alb, { srgb: true, repeat: rep, aniso: 16 }),
    normalMap: tex(normalMap(h, n, 5), { repeat: rep, aniso: 16 }),
  };
}

/** 고무: 미세 마블링과 트레드 결 */
export function rubberNormal() {
  const n = 512, r = rng(9), a = noise(n, 128, r), b = noise(n, 24, r), c = noise(n, 256, r), h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; h[k] = a[k] * 0.5 + b[(j * n + (i >> 2))] * 0.5 + c[k] * 0.6; }
  return tex(normalMap(h, n, 1.6), { repeat: [10, 3] });
}

/** 타이어 표면: u=둘레, v=비드→사이드월→트레드→사이드월 */
export function tyre(col, lens, size) {
  const W = size, H = size / 2, [c, x] = canvas(W, H), r = rng(21);
  x.fillStyle = '#131314'; x.fillRect(0, 0, W, H);
  const [side, tread] = lens; // 사이드월, 트레드가 차지하는 비율
  const ty = H * side, th = H * tread;
  const g = x.createLinearGradient(0, ty, 0, ty + th);
  g.addColorStop(0, '#161617'); g.addColorStop(0.08, '#252527'); g.addColorStop(0.5, '#2b2b2d'); g.addColorStop(0.92, '#252527'); g.addColorStop(1, '#161617');
  x.fillStyle = g; x.fillRect(0, ty, W, th);
  for (let i = 0; i < size * 2; i++) { // 주행 방향 그레이닝
    x.fillStyle = r() < 0.5 ? `rgba(70,70,72,${r() * 0.16})` : `rgba(4,4,5,${r() * 0.22})`;
    x.fillRect(r() * W, ty + r() * th, (20 + r() * 160) * W / 4096, 1 + r() * 2);
  }
  const wall = flip => {
    x.save();
    if (flip) { x.translate(0, H); x.scale(1, -1); }
    const sw = H * side;
    x.strokeStyle = 'rgba(60,60,62,.55)'; x.lineWidth = H * 0.0025;
    for (const q of [0.2, 0.27, 0.9]) { x.beginPath(); x.moveTo(0, sw * q); x.lineTo(W, sw * q); x.stroke(); }
    for (let k = 0; k < 2; k++) {
      const x0 = W * k / 2;
      x.fillStyle = col;
      // 컴파운드 색 띠
      x.fillRect(x0 + W * 0.018, sw * 0.7, W * 0.094, sw * 0.085);
      x.fillRect(x0 + W * 0.388, sw * 0.7, W * 0.094, sw * 0.085);
      // 글자 위쪽이 트레드를 향하고, 휠 바깥에서 볼 때 정방향이 되도록
      x.save(); x.translate(x0 + W * 0.25, sw * 0.6); x.scale(flip ? 1 : -1, -1);
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = `${k ? 'italic ' : ''}900 ${sw * 0.5}px ${FONT}`;
      const t = k ? 'P ZERO' : 'PIRELLI';
      x.scale(W * 0.2 / x.measureText(t).width, 1); x.fillText(t, 0, 0);
      x.restore();
    }
    x.restore();
  };
  wall(false); wall(true);
  return tex(c, { srgb: true, aniso: 16 });
}

/** 브레이크 디스크: 방사형 연마 흔적과 타공 */
export function disc() {
  const n = 1024, [c, x] = canvas(n), r = rng(5);
  x.fillStyle = '#8d9094'; x.fillRect(0, 0, n, n); x.translate(n / 2, n / 2);
  for (let i = 0; i < 700; i++) {
    x.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.1})` : `rgba(0,0,0,${r() * 0.16})`; x.lineWidth = 1 + r() * 2;
    const a = r() * 7; x.beginPath(); x.arc(0, 0, n * (0.22 + r() * 0.28), a, a + 1 + r() * 4); x.stroke();
  }
  x.fillStyle = '#060607';
  for (let k = 0; k < 48; k++) for (let j = 0; j < 4; j++) {
    const a = (k + j * 0.25) / 48 * Math.PI * 2, R = n * (0.325 + j * 0.043);
    x.beginPath(); x.arc(Math.cos(a) * R, Math.sin(a) * R, n * 0.0072, 0, 7); x.fill();
  }
  return tex(c, { srgb: true });
}

export function heat() { // 배기관 열변색
  const [c, x] = canvas(8, 256), g = x.createLinearGradient(0, 0, 0, 256);
  [['#8b8d92', 0], ['#9b8d78', 0.25], ['#a5764a', 0.42], ['#7a4d74', 0.58], ['#465c96', 0.74], ['#8aa0ac', 1]].forEach(([k, s]) => g.addColorStop(s, k));
  x.fillStyle = g; x.fillRect(0, 0, 8, 256);
  return tex(c, { srgb: true });
}

export function brushed() {
  const n = 256, r = rng(12), h = new Float32Array(n * n), row = Float32Array.from({ length: n }, r);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = row[j] * 0.8 + r() * 0.2;
  return tex(normalMap(h, n, 0.5), { repeat: [4, 4] });
}
export function fabric() {
  const n = 128, h = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = Math.abs(Math.sin(i / n * Math.PI * 8)) * Math.abs(Math.sin(j / n * Math.PI * 8));
  return tex(normalMap(h, n, 3), { repeat: [28, 28] });
}

/** 보로노이 골재로 만든 타일링 아스팔트 */
export function asphalt(size) {
  const n = size, r = rng(77), k = Math.round(n / 8), s = n / k, h = new Float32Array(n * n), tone = new Float32Array(n * n);
  const px = Float32Array.from({ length: k * k }, r), py = px.map(() => r()), pt = px.map(() => r()), ph = px.map(() => 0.45 + r() * 0.55), low = noise(n, 6, r);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const ci = Math.floor(i / s), cj = Math.floor(j / s); let d1 = 9, d2 = 9, id = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const q = ((cj + b + k) % k) * k + (ci + a + k) % k, dx = ci + a + px[q] - i / s, dy = cj + b + py[q] - j / s, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = q; } else if (d < d2) d2 = d;
    }
    const e = smooth(0.02, 0.42, Math.sqrt(d2) - Math.sqrt(d1)), m = j * n + i;
    h[m] = e * ph[id] + r() * 0.1; tone[m] = 15 + e * (13 + pt[id] ** 3 * 34) + (low[m] - 0.5) * 3 + r() * 5;
  }
  const alb = pixels(n, (i, j) => { const v = tone[j * n + i]; return [v, v * 1.015, v * 1.05]; });
  const rough = pixels(n, (i, j) => { const v = 255 * clamp(0.97 - h[j * n + i] * 0.24); return [v, v, v]; });
  const o = { repeat: [1, 1], aniso: 16 };
  return { map: tex(alb, { ...o, srgb: true }), normalMap: tex(normalMap(h, n, 1.5), o), roughnessMap: tex(rough, o) };
}

/** 그리드 슬롯 라인. 1px = 1/200 m */
export function gridMarks() {
  const S = 200, W = 8 * S, H = 5 * S, [c, x] = canvas(W, H), r = rng(31), m = v => v * S;
  x.translate(W / 2, H / 2);
  x.fillStyle = 'rgba(214,218,220,.62)';
  const y = 1.42, front = 3.28, t = 0.1;
  x.fillRect(m(front), m(-y), m(t), m(2 * y));
  for (const s of [-1, 1]) x.fillRect(m(front - 1.15), m(s > 0 ? y - t : -y), m(1.15), m(t));
  x.fillStyle = 'rgba(0,215,196,.5)';
  x.fillRect(m(front + 0.2), m(-y), m(0.025), m(2 * y));
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 90000; i++) { x.fillStyle = `rgba(0,0,0,${0.1 + r() * 0.6})`; x.beginPath(); x.arc(r() * W, r() * H, r() ** 6 * 3 + 0.5, 0, 7); x.fill(); }
  return tex(c, { srgb: true, aniso: 16 });
}

/* ---------- 데칼 ---------- */
export function star(x, cx, cy, R, metal = true) {
  // 세 꼭지 별 + 링, 각 꼭지는 명암이 갈리는 두 면으로 깎는다
  x.save(); x.translate(cx, cy);
  const ring = x.createLinearGradient(-R, -R, R, R);
  ring.addColorStop(0, '#ffffff'); ring.addColorStop(0.5, '#8f979f'); ring.addColorStop(1, '#f2f5f7');
  x.strokeStyle = metal ? ring : '#fff'; x.lineWidth = R * 0.085; x.beginPath(); x.arc(0, 0, R * 0.95, 0, 7); x.stroke();
  for (let k = 0; k < 3; k++) {
    x.save(); x.rotate(k * Math.PI * 2 / 3);
    const i = R * 0.17, a = Math.PI / 3, ex = Math.sin(a) * i, ey = -Math.cos(a) * i;
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -R * 0.93); x.lineTo(s * ex, ey); x.closePath();
      x.fillStyle = metal ? (s < 0 ? '#f7f9fa' : '#9aa2aa') : '#fff'; x.fill();
    }
    x.restore();
  }
  x.restore();
}
export function starDecal() {
  const [c, x] = canvas(512);
  x.fillStyle = '#0b0d10'; x.beginPath(); x.arc(256, 256, 244, 0, 7); x.fill();
  star(x, 256, 256, 232);
  return tex(c, { srgb: true, aniso: 16 });
}
/** 글자 데칼. 캔버스 비율 = 실제 데칼 비율 */
export function textDecal(text, w, h, { color = '#fff', italic = false, weight = 900, track = 0, outline = null, fill = 0.8 } = {}) {
  const H = 256, W = Math.round(H * w / h), [c, x] = canvas(W, H);
  x.font = `${italic ? 'italic ' : ''}${weight} ${H * fill}px ${FONT}`;
  if ('letterSpacing' in x) x.letterSpacing = `${track * H}px`;
  x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  const m = x.measureText(text), k = Math.min(1.6, W * 0.94 / m.width), base = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  x.translate(W / 2, 0); x.scale(k, 1);
  if (outline) { x.strokeStyle = outline; x.lineWidth = H * 0.07; x.lineJoin = 'round'; x.strokeText(text, 0, base); }
  x.fillStyle = color; x.fillText(text, 0, base);
  return tex(c, { srgb: true, aniso: 16 });
}

/** 스티어링 휠 디스플레이 */
export function display() {
  const W = 1024, H = 600, [c, x] = canvas(W, H);
  x.fillStyle = '#020405'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 15; i++) { x.fillStyle = i < 5 ? '#12e07c' : i < 10 ? '#ff2b3d' : '#2f6bff'; x.globalAlpha = i < 11 ? 1 : 0.18; x.fillRect(40 + i * 63.6, 22, 50, 26); }
  x.globalAlpha = 1; x.textAlign = 'center'; x.textBaseline = 'middle';
  const box = (a, b, w, h, col, t, sz, tc = '#fff') => { x.strokeStyle = col; x.lineWidth = 4; x.strokeRect(a, b, w, h); x.fillStyle = tc; x.font = `700 ${sz}px ${FONT}`; x.fillText(t, a + w / 2, b + h / 2 + 4); };
  x.fillStyle = '#fff'; x.font = `900 330px ${FONT}`; x.fillText('8', W / 2, 262);
  box(40, 80, 290, 100, '#1d3b46', '1:27.097', 62); box(40, 195, 290, 100, '#1d3b46', '-0.214', 66, '#29f08d'); box(40, 310, 290, 100, '#1d3b46', 'LAP 44', 58, TEAL);
  box(694, 80, 290, 100, '#1d3b46', '318', 80); box(694, 195, 290, 100, '#1d3b46', 'BB 56.5', 58, '#ffd23c'); box(694, 310, 290, 100, '#1d3b46', 'DIFF 7', 58);
  const g = x.createLinearGradient(40, 0, 984, 0); g.addColorStop(0, '#00d7c4'); g.addColorStop(1, '#19f07b');
  x.fillStyle = '#0c1a1d'; x.fillRect(40, 450, 944, 54); x.fillStyle = g; x.fillRect(40, 450, 944 * 0.72, 54);
  ['102', '101', '98', '99'].forEach((t, i) => { x.fillStyle = ['#1f8f4e', '#1f8f4e', '#1b6f86', '#1b6f86'][i]; x.fillRect(40 + i * 240, 524, 224, 56); x.fillStyle = '#fff'; x.font = `700 42px ${FONT}`; x.fillText(t, 152 + i * 240, 554); });
  return tex(c, { srgb: true });
}
export function glow() {
  const [c, x] = canvas(128), g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return tex(c, { srgb: true });
}

/* ---------- 리버리 ---------- */
/** 로프트 표면(x, u)에 직접 칠하는 캔버스 쌍: 색 + 러프니스/메탈니스 */
export class Livery {
  constructor(loft, W, H) {
    Object.assign(this, { S: loft, W, H });
    [this.cc, this.c] = canvas(W, H); [this.oc, this.o] = canvas(W / 2, H / 2); this.o.scale(0.5, 0.5);
    this.rect(BLACK, 0.42, 0.25);
  }
  px(x) { return (x - this.S.x0) / (this.S.x1 - this.S.x0) * this.W; }
  py(u) { return (1 - u) * this.H; }
  _draw(color, rough, metal, path, stops) {
    const rgb = new THREE.Color(color).getStyle().match(/\d+/g).slice(0, 3), orm = [0, Math.round(rough * 255), Math.round(metal * 255)];
    for (const [ctx, v] of [[this.c, rgb], [this.o, orm]]) {
      if (stops) {
        const g = ctx.createLinearGradient(this.px(stops[0][0]), 0, this.px(stops.at(-1)[0]), 0), a = stops[0][0], b = stops.at(-1)[0];
        stops.forEach(([x, al]) => g.addColorStop((x - a) / (b - a), `rgba(${v},${al})`)); ctx.fillStyle = g;
      } else ctx.fillStyle = `rgb(${v})`;
      ctx.beginPath(); path(ctx); ctx.fill();
    }
  }
  /** 전체 또는 x 방향 그라디언트 채움. stops: [[x, alpha], ...] */
  rect(color, rough, metal, stops) { this._draw(color, rough, metal, c => c.rect(0, 0, this.W, this.H), stops); }
  /** u0(x)~u1(x) 띠를 양쪽 대칭으로 */
  band(color, rough, metal, xa, xb, u0, u1, stops, both = true) {
    const n = 90;
    this._draw(color, rough, metal, c => {
      for (const s of both ? [0, 1] : [0]) {
        const f = u => this.py(s ? 1 - u : u);
        for (let i = 0; i <= n; i++) { const x = lerp(xa, xb, i / n); c[i ? 'lineTo' : 'moveTo'](this.px(x), f(u0(x))); }
        for (let i = n; i >= 0; i--) { const x = lerp(xa, xb, i / n); c.lineTo(this.px(x), f(u1(x))); }
        c.closePath();
      }
    }, stops);
  }
  /** 폭이 실제 미터로 일정한 핀스트라이프 */
  line(color, xa, xb, u, w, stops, both = true) {
    const W = typeof w === 'function' ? w : () => w, h = x => W(x) / 2 / Math.max(0.05, this.S.speed(u(x), x));
    this.band(color, 0.3, 0.35, xa, xb, x => u(x) - h(x), x => u(x) + h(x), stops, both);
  }
  /** 뒤로 갈수록 커지고 촘촘해지는 별 패턴 */
  stars(xa, xb, u0, u1, size, dens = (x) => 1) {
    const r = rng(8), S = this.S, stepx = size * 2.3;
    let row = 0;
    for (let x = Math.min(xa, xb); x < Math.max(xa, xb); x += stepx, row++) {
      const k = dens(x), sx = size * k * this.W / (S.x1 - S.x0);
      for (let u = u0; u < u1; ) {
        const sp = S.speed(u, x), du = size * 2.6 / sp, uu = u + (row % 2) * du / 2;
        if (uu < u1 - du * 0.3) for (const q of [uu, 1 - uu]) {
          const sy = size * k / sp * this.H;
          for (const [ctx, col] of [[this.c, `rgba(196,204,210,${0.35 + 0.5 * k})`], [this.o, `rgba(0,80,220,${0.35 + 0.5 * k})`]]) {
            ctx.fillStyle = col; ctx.save(); ctx.translate(this.px(x), this.py(q)); ctx.scale(sx, sy * (q > 0.5 ? 1 : -1)); ctx.beginPath();
            for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 - Math.PI / 2, R = i % 2 ? 0.16 : 1; ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
            ctx.closePath(); ctx.fill(); ctx.restore();
          }
        }
        u += du;
      }
    }
  }
  maps() { const o = tex(this.oc, { channel: 1, aniso: 16 }); return { map: tex(this.cc, { srgb: true, channel: 1, aniso: 16 }), roughnessMap: o, metalnessMap: o }; }
}
