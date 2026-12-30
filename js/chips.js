// ポテチの形と材質を作る
import * as THREE from 'three';

// 反り返ったゆがんだ円盤。seed を変えると形が変わる
export function chipGeometry(seed = 1, radius = 0.3, seg = 14, rings = 3) {
  const pos = [], col = [], idx = [];
  const wob = a => 1 + 0.1 * Math.sin(a * 2 + seed) + 0.06 * Math.sin(a * 5 + seed * 3);
  const bend = (x, z) => ((x * x - z * z * 0.7) / radius) * 0.55 + Math.sin(x * 17 + seed) * Math.cos(z * 15) * 0.012;
  pos.push(0, bend(0, 0), 0); col.push(1, 1, 1);
  for (let r = 1; r <= rings; r++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2, rr = (r / rings) * radius * wob(a);
      const x = Math.cos(a) * rr * 1.12, z = Math.sin(a) * rr * 0.9;
      pos.push(x, bend(x, z), z);
      // ふちは焼き色をつける
      const edge = r === rings ? 0.62 : 1 - Math.random() * 0.12;
      col.push(edge, edge * (r === rings ? 0.85 : 1), edge * (r === rings ? 0.6 : 0.95));
    }
  }
  for (let s = 0; s < seg; s++) idx.push(0, 1 + ((s + 1) % seg), 1 + s);
  for (let r = 1; r < rings; r++) {
    const a = 1 + (r - 1) * seg, b = 1 + r * seg;
    for (let s = 0; s < seg; s++) {
      const n = (s + 1) % seg;
      idx.push(a + s, a + n, b + s, a + n, b + n, b + s);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// 激辛ポテチ1枚分（唐辛子の粉つき）
export function spicyChip(type, radius = 0.3) {
  const mat = new THREE.MeshStandardMaterial({
    color: type.color, vertexColors: true, side: THREE.DoubleSide,
    roughness: type.metal ? 0.25 : 0.5, metalness: type.metal ? 0.7 : 0.05,
    emissive: type.glow ?? type.color, emissiveIntensity: type.glow ? 0.55 : 0.28,
  });
  const mesh = new THREE.Mesh(chipGeometry(2.4, radius), mat);
  const flake = new THREE.MeshBasicMaterial({ color: type.glow ? 0xff5522 : type.metal ? 0xffffff : 0x7a0500 });
  const fg = new THREE.TetrahedronGeometry(radius * 0.07);
  for (let i = 0; i < 22; i++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * radius * 0.85;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const f = new THREE.Mesh(fg, flake);
    f.position.set(x, ((x * x - z * z * 0.7) / radius) * 0.55 + 0.018, z);
    f.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    mesh.add(f);
  }
  return mesh;
}
