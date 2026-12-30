// 山に埋まっている物の形
import * as THREE from 'three';

const solid = (geo, color, glow = 0.35) => new THREE.Mesh(geo,
  new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.4, metalness: 0.3, transparent: true }));
const beam = color => {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
  m.position.y = 1.2;
  return m;
};

export function itemMesh(kind) {
  const g = new THREE.Group();
  if (kind === 'chest') {
    const box = solid(new THREE.BoxGeometry(0.34, 0.22, 0.24), 0x8a4a1c, 0.15);
    const band = solid(new THREE.BoxGeometry(0.36, 0.05, 0.26), 0xffc933, 0.6);
    g.add(box, band);
  } else if (kind === 'relic') {
    g.add(solid(new THREE.OctahedronGeometry(0.15), 0x58e0ff, 0.6), beam(0x58e0ff));
  } else if (kind === 'trap') {
    g.add(solid(new THREE.IcosahedronGeometry(0.11), 0x7a0f0f, 0.5));
    for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const spike = solid(new THREE.ConeGeometry(0.035, 0.12, 6), 0xff3b20, 0.6);
      spike.position.set(x * 0.13, 0, z * 0.13);
      spike.rotation.set(z * Math.PI / 2, 0, -x * Math.PI / 2);
      g.add(spike);
    }
  } else if (kind === 'page') {
    g.add(solid(new THREE.BoxGeometry(0.26, 0.34, 0.02), 0xfff1c0, 0.6), beam(0xffd95a));
  } else {
    g.add(solid(new THREE.DodecahedronGeometry(0.19), 0xff5a1f, 1), beam(0xff5a1f));
  }
  return g;
}
