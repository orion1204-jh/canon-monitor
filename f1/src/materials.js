import * as THREE from 'three';
import * as T from './textures.js';

export function createMaterials(q) {
  const P = o => new THREE.MeshPhysicalMaterial(o), S = o => new THREE.MeshStandardMaterial(o);
  const cf = T.carbon(), rub = T.rubberNormal(), br = T.brushed(), fab = T.fabric(), v = k => new THREE.Vector2(k, k);
  const m = {
    // 리버리 도장: 색/ORM은 파트마다 다른 맵, 카본 결은 클리어코트 아래로 은은하게
    paint: maps => P({ ...maps, roughness: 1, metalness: 1, normalMap: cf.normalMap, normalScale: v(0.05), clearcoat: 1, clearcoatRoughness: 0.09 }),
    carbon: P({ ...cf, color: 0xd8dce2, normalScale: v(0.55), roughness: 0.42, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06 }),
    matte: S({ ...cf, color: 0xc4c8ce, normalScale: v(0.7), roughness: 0.62, metalness: 0.2 }),
    black: P({ color: 0x090a0c, roughness: 0.45, metalness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.16 }),
    teal: P({ color: 0x00c9b7, roughness: 0.35, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06 }),
    red: P({ color: 0xc20d26, roughness: 0.35, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 }),
    silver: P({ color: 0xc4cad0, roughness: 0.32, metalness: 0.9, clearcoat: 1, clearcoatRoughness: 0.07 }),
    titanium: S({ color: 0x9a958d, roughness: 0.34, metalness: 1, normalMap: br, normalScale: v(0.25) }),
    arm: S({ color: 0x484c52, roughness: 0.3, metalness: 1, normalMap: br, normalScale: v(0.2) }),
    steel: S({ color: 0xc9ccd0, roughness: 0.2, metalness: 1 }),
    alu: S({ color: 0xaab0b6, roughness: 0.36, metalness: 1, normalMap: br, normalScale: v(0.3) }),
    rim: P({ color: 0x3b3f45, roughness: 0.34, metalness: 0.95, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    lip: S({ color: 0xc2c6cb, roughness: 0.18, metalness: 1 }),
    disc: S({ map: T.disc(), roughness: 0.38, metalness: 0.85 }),
    exhaust: S({ map: T.heat(), roughness: 0.28, metalness: 1, side: THREE.DoubleSide }),
    tyre: S({ color: 0xffffff, roughness: 0.86, metalness: 0, normalMap: rub, normalScale: v(0.55) }),
    foam: S({ color: 0x17191d, roughness: 0.95, normalMap: fab, normalScale: v(0.5) }),
    belt: S({ color: 0x0b8f86, roughness: 0.85, normalMap: fab, normalScale: v(0.8) }),
    grip: S({ color: 0x141517, roughness: 0.9, normalMap: rub, normalScale: v(0.8) }),
    void: S({ color: 0x020203, roughness: 1, metalness: 0, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    wood: S({ color: 0x2f261d, roughness: 0.8 }),
    mirror: S({ color: 0xe8eef2, roughness: 0.03, metalness: 1 }),
    screen: new THREE.MeshBasicMaterial({ map: T.display(), toneMapped: false }),
    rain: S({ color: 0x3a0206, emissive: 0xff0a1c, emissiveIntensity: 1, roughness: 0.3, toneMapped: false }),
    yellow: S({ color: 0xf2c200, roughness: 0.5 }),
    blue: S({ color: 0x1b58e0, roughness: 0.45 }),
    green: S({ color: 0x14a552, roughness: 0.45 }),
  };
  m.mesh = S({ color: 0x15171a, roughness: 0.6, metalness: 0.6, envMapIntensity: 0.4 });
  m.void.userData.noShadow = true;
  m.compounds = [['#f4c300', 'medium'], ['#e01b2f', 'soft'], ['#e9ecee', 'hard']];
  m.decal = (map, o = {}) => P({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, roughness: 0.35, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.08, ...o });
  return m;
}
