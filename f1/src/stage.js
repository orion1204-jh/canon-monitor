// 조명, 절차적 환경맵(PMREM), 아스팔트 패드, 접촉 그림자
import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';
import { asphalt, gridMarks, glow } from './textures.js';
import { smooth, V } from './geo.js';

// 조명 모드. panels: [x,y,z, 폭,높이, 색, 강도] 원점을 바라보는 발광 패널
export const MODES = {
  studio: {
    exposure: 1.05, env: 0.95, sky: ['#06080a', '#101417', '#1f2529'], ground: '#33363a', floor: 1,
    key: ['#fff4e6', 3.1, [3.6, 6.2, 4.2]], rim: ['#cfe4ff', 2.6, [-5.5, 3.4, -4.6]], hemi: ['#dfe9f2', '#1b1c1e', 0.55], rain: 0.28,
    dome: ['#1a1d21', '#0b0c0e'],
    panels: [[0, 6, 2.1, 9, 0.7, '#ffffff', 16], [0, 6, -2.1, 9, 0.7, '#f2f7ff', 14], [0, 3.2, 8, 11, 1.5, '#ffffff', 4.5], [0, 2.6, -8, 11, 1.1, '#dcebff', 5], [0, 0.7, 9, 13, 0.45, '#ffffff', 5], [0, 0.7, -9, 13, 0.45, '#e4efff', 5], [9, 3.4, 0, 5, 1.6, '#fff6ea', 5], [-9, 3.6, 0, 6, 1.2, '#dbeaff', 6]],
  },
  dusk: {
    exposure: 1.0, env: 0.95, sky: ['#141c33', '#4a4160', '#c9784a'], ground: '#4a3a34', floor: 1.5,
    key: ['#ffb072', 3.6, [5.6, 2.3, 4.4]], rim: ['#7fa6ff', 1.7, [-5, 4, -5]], hemi: ['#8ea2d6', '#4a3327', 0.75], rain: 0.32,
    dome: ['#26345e', '#e0854a'],
    panels: [[8, 1.6, 6.2, 5, 2.2, '#ff9a4d', 15], [-7, 1.5, 8, 9, 0.7, '#ff7a3c', 4], [0, 7, 0, 10, 3, '#6f8fd8', 1.5], [-8, 3, -6, 6, 1.8, '#7b8fe0', 2.4], [2, 1.2, -9, 14, 0.5, '#ffb27a', 3]],
  },
  night: {
    exposure: 1.08, env: 0.8, sky: ['#010203', '#04080b', '#08171b'], ground: '#10191c', floor: 0.7,
    key: ['#dfeaff', 2.3, [-2.6, 6.8, 3.4]], rim: ['#38d8cc', 1.15, [-4.6, 2.6, -4.6]], hemi: ['#3b5566', '#050607', 0.32], rain: 0.75,
    dome: ['#030507', '#020303'],
    panels: [[-3.4, 6, 3, 1.4, 1.4, '#ffffff', 26], [0, 6, 3, 1.4, 1.4, '#ffffff', 26], [3.4, 6, 3, 1.4, 1.4, '#ffffff', 26], [0, 5, -7, 10, 0.35, '#00e6d0', 13], [0, 0.8, 9, 12, 0.3, '#d8eeff', 4], [9, 2.4, -2, 4, 0.5, '#ffffff', 8], [-9, 1.6, 0, 7, 0.4, '#00d7c4', 9]],
  },
};

function envScene(m) {
  const s = new THREE.Scene(), geo = new THREE.SphereGeometry(20, 32, 16), a = new THREE.Color(m.dome[0]), b = new THREE.Color(m.dome[1]), c = [], p = geo.attributes.position, k = new THREE.Color();
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / 20; y < -0.02 ? k.set(m.ground) : k.copy(b).lerp(a, smooth(0, 0.55, y)); c.push(k.r, k.g, k.b); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  for (const [x, y, z, w, h, col, i] of m.panels) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide }));
    q.position.set(x, y, z); q.lookAt(0, 0.4, 0); s.add(q);
  }
  return s;
}

export function createStage(scene, renderer, q) {
  const pm = new THREE.PMREMGenerator(renderer), envs = {};
  const key = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight();
  for (const [l, size, bias] of [[key, q.shadow, -0.00025], [rim, q.shadow / 2, -0.0004]]) {
    l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.bias = bias; l.shadow.normalBias = 0.006;
    Object.assign(l.shadow.camera, { left: -3.6, right: 3.6, top: 3, bottom: -3, near: 0.5, far: 18 });
    l.target.position.set(0, 0.2, 0); scene.add(l, l.target);
  }
  scene.add(hemi);
  scene.fog = new THREE.Fog(0, 9, 62);

  /* 배경 돔: 지평선 글로우 */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color() }, b: { value: new THREE.Color() }, c: { value: new THREE.Color() } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, c;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ float y = normalize(d).y; vec3 k = mix(c, b, smoothstep(0., .13, y)); k = mix(k, a, smoothstep(.1, .6, y));
        gl_FragColor = vec4(k, 1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb += (h(gl_FragCoord.xy) - .5) / 255.; }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMat); sky.renderOrder = -1; scene.add(sky);

  /* 아스팔트 패드: 중앙은 밝고 가장자리는 안개로 사라진다 */
  const g = new THREE.RingGeometry(0.001, 90, 96, 90), p = g.attributes.position, uv = g.attributes.uv, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), r = Math.hypot(x * 0.8, y), v = 0.16 + 0.84 * (1 - smooth(1.5, 9.5, r));
    uv.setXY(i, x / 1.1, y / 1.1); col.push(v, v, v);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const groundMat = new THREE.MeshPhysicalMaterial({ ...asphalt(q.ground), specularIntensity: 0.4, vertexColors: true, normalScale: new THREE.Vector2(0.75, 0.75), roughness: 1, envMapIntensity: 0.55 });
  const ground = new THREE.Mesh(g, groundMat); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ map: gridMarks(), transparent: true, roughness: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  marks.rotation.x = -Math.PI / 2; marks.position.y = 0.0015; marks.receiveShadow = true; marks.renderOrder = 1; scene.add(marks);

  const rainGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color: 0xff1020, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  rainGlow.position.set(-2.56, 0.303, 0); rainGlow.scale.setScalar(0.42); scene.add(rainGlow);

  /** 차체 바닥에서 올려다본 깊이로 접촉 그림자를 한 번 굽는다 */
  function bakeContact(car) {
    const W = 6.6, H = 3, w = 1024, h = 512, opt = { type: THREE.HalfFloatType }, A = new THREE.WebGLRenderTarget(w, h, opt), B = new THREE.WebGLRenderTarget(w, h, opt);
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 0, 0.42); cam.position.set(0, 0, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 1, 0); cam.updateMatrixWorld();
    const dm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float d; void main(){ vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.); d = p.z * .5 + .5; gl_Position = p; }', fragmentShader: 'varying float d; void main(){ gl_FragColor = vec4(0., 0., 0., pow(1. - d, 1.6)); }' });
    const s = new THREE.Scene(); s.overrideMaterial = dm;
    const parent = car.parent; s.add(car);
    const old = renderer.getRenderTarget(), ca = renderer.getClearAlpha(); renderer.setClearAlpha(0);
    renderer.setRenderTarget(A); renderer.clear(); renderer.render(s, cam);
    if (parent) parent.add(car);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
    const mk = (sh, k) => new THREE.ShaderMaterial({ ...sh, uniforms: THREE.UniformsUtils.clone(sh.uniforms), depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    const hb = mk(HorizontalBlurShader), vb = mk(VerticalBlurShader);
    for (const r of [3.2, 1.7, 0.9]) {
      quad.material = hb; hb.uniforms.tDiffuse.value = A.texture; hb.uniforms.h.value = r / w; renderer.setRenderTarget(B); renderer.clear(); renderer.render(qs, qc);
      quad.material = vb; vb.uniforms.tDiffuse.value = B.texture; vb.uniforms.v.value = r / h; renderer.setRenderTarget(A); renderer.clear(); renderer.render(qs, qc);
    }
    renderer.setRenderTarget(old); renderer.setClearAlpha(ca); B.dispose();
    // 텍스처 좌표는 카메라 투영에서 직접 계산해 방향 실수를 없앤다
    const pg = new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2), pp = pg.attributes.position;
    for (let i = 0; i < 4; i++) { const n = V(pp.getX(i), 0, pp.getZ(i)).project(cam); pg.attributes.uv.setXY(i, n.x / 2 + 0.5, n.y / 2 + 0.5); }
    const mesh = new THREE.Mesh(pg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { t: { value: A.texture } },
      vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 u; uniform sampler2D t; void main(){ gl_FragColor = vec4(vec3(.004), min(.94, texture2D(t, u).a * 1.25)); }',
    }));
    mesh.position.y = 0.003; mesh.renderOrder = 2; scene.add(mesh);
  }

  function setMode(name) {
    const m = MODES[name];
    if (!envs[name]) { const s = envScene(m); envs[name] = pm.fromScene(s, 0.012).texture; }
    scene.environment = envs[name]; scene.environmentIntensity = m.env; renderer.toneMappingExposure = m.exposure;
    skyMat.uniforms.a.value.set(m.sky[0]); skyMat.uniforms.b.value.set(m.sky[1]); skyMat.uniforms.c.value.set(m.sky[2]);
    scene.fog.color.set(m.sky[2]);
    for (const [l, c] of [[key, m.key], [rim, m.rim]]) { l.color.set(c[0]); l.intensity = c[1]; l.position.set(...c[2]); }
    hemi.color.set(m.hemi[0]); hemi.groundColor.set(m.hemi[1]); hemi.intensity = m.hemi[2];
    groundMat.color.setScalar(m.floor); rainGlow.material.opacity = m.rain;
    renderer.shadowMap.needsUpdate = true;
  }
  return { setMode, bakeContact };
}
