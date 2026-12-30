// ポテチの山の見た目。表面の数段だけをチップで描き、中身は1枚の地形でふさぐ
import * as THREE from 'three';
import { chipGeometry, spicyChip } from '../chips.js';
import { byId } from '../data.js';
import { GRID, LAYER, cellX, cellZ, cellAt } from '../sim.js';
import { canvasTex } from './world.js';

const dummy = new THREE.Object3D();
// マスと段ごとに決まった乱数（掘っても残りのチップが動かないように）
const hash = (a, b, c) => {
  let t = Math.imul(a * 374761393 + b * 668265263 + c * 2246822519, 1274126177);
  return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
};

export class PileView {
  constructor(scene, lowPoly) {
    this.K = lowPoly ? 5 : 8;
    const geo = chipGeometry(1.3, 0.2, lowPoly ? 8 : 11, 2);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62 });
    this.mesh = new THREE.InstancedMesh(geo, mat, GRID * GRID * this.K);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = !lowPoly;
    const color = new THREE.Color();
    dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
    for (let i = 0; i < this.mesh.count; i++) {
      color.setHSL(0.09 + Math.random() * 0.035, 0.8 + Math.random() * 0.2, 0.4 + Math.random() * 0.17);
      this.mesh.setColorAt(i, color);
      this.mesh.setMatrixAt(i, dummy.matrix);
    }
    scene.add(this.mesh);

    const coreTex = canvasTex(256, (g, s) => {
      g.fillStyle = '#a97a22'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 700; i++) {
        g.fillStyle = `hsl(${36 + Math.random() * 12},75%,${38 + Math.random() * 28}%)`;
        g.beginPath();
        g.ellipse(Math.random() * s, Math.random() * s, 9, 6, Math.random() * 6, 0, 7);
        g.fill();
      }
    }, 7);
    const core = new THREE.PlaneGeometry(1, 1, GRID - 1, GRID - 1);
    const p = core.attributes.position;
    for (let i = 0; i < GRID * GRID; i++) p.setXYZ(i, cellX(i), -0.2, cellZ(i));
    core.computeVertexNormals();
    this.core = new THREE.Mesh(core, new THREE.MeshStandardMaterial({ map: coreTex, roughness: 0.9, side: THREE.DoubleSide }));
    this.core.frustumCulled = false;
    this.core.receiveShadow = !lowPoly;
    scene.add(this.core);

    // 掘ったときに舞うかけら
    this.bits = Array.from({ length: lowPoly ? 160 : 400 }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, rot: 0 }));
    this.bitMesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xf0c04a, side: THREE.DoubleSide }), this.bits.length);
    this.bitMesh.frustumCulled = false;
    scene.add(this.bitMesh);
    this.nextBit = 0;

    this.scene = scene;
    this.last = new Array(GRID * GRID).fill(-1);
    this.version = -1;
    this.spicyMeshes = new Map();
  }

  burst(x, y, z, n, power = 1) {
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.nextBit++ % this.bits.length];
      b.pos.set(x + Math.random() * 0.3 - 0.15, y, z + Math.random() * 0.3 - 0.15);
      b.vel.set((Math.random() - 0.5) * 3 * power, (1 + Math.random() * 2.5) * power, (Math.random() - 0.5) * 3 * power);
      b.life = 0.7 + Math.random() * 0.5;
      b.rot = Math.random() * 6;
    }
  }

  drawCell(i) {
    const height = this.h[i];
    let low = height;
    for (const j of [i - 1, i + 1, i - GRID, i + GRID]) if (this.h[j] !== undefined) low = Math.min(low, this.h[j]);
    const cx = cellX(i), cz = cellZ(i);
    for (let k = 0; k < this.K; k++) {
      const layer = height - 1 - k;
      if (layer >= 0 && layer >= low - 2) {
        dummy.position.set(cx + (hash(i, layer, 1) - 0.5) * 0.2, layer * LAYER + 0.04, cz + (hash(i, layer, 2) - 0.5) * 0.2);
        dummy.rotation.set((hash(i, layer, 3) - 0.5) * 1.1, hash(i, layer, 4) * 6.28, (hash(i, layer, 5) - 0.5) * 1.1);
        dummy.scale.setScalar(0.85 + hash(i, layer, 6) * 0.35);
      } else {
        dummy.position.set(cx, -1, cz);
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      this.mesh.setMatrixAt(i * this.K + k, dummy.matrix);
    }
    this.core.geometry.attributes.position.setY(i, height > 1 ? (height - 1.5) * LAYER : -0.2);
  }

  sync(sim) {
    if (sim.pileVersion === this.version) return;
    this.version = sim.pileVersion;
    this.h = sim.h;
    const dirty = new Set();
    let bursts = 12;
    for (let i = 0; i < sim.h.length; i++) {
      const d = this.last[i] - sim.h[i];
      if (!d && this.last[i] >= 0) continue;
      if (d > 0 && bursts > 0) { bursts--; this.burst(cellX(i), this.last[i] * LAYER, cellZ(i), Math.min(5, d + 1)); }
      this.last[i] = sim.h[i];
      for (const j of [i, i - 1, i + 1, i - GRID, i + GRID]) if (j >= 0 && j < sim.h.length) dirty.add(j);
    }
    if (!dirty.size) return;
    for (const i of dirty) this.drawCell(i);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.core.geometry.attributes.position.needsUpdate = true;
    this.core.geometry.computeVertexNormals();
  }

  // 激辛ポテチ。xray のときは山ごしに見える
  syncSpicy(sim, time, xray) {
    const alive = new Set();
    for (const s of sim.spicy) {
      alive.add(s.id);
      let m = this.spicyMeshes.get(s.id);
      if (!m) {
        m = spicyChip(byId(s.type), 0.21);
        this.scene.add(m);
        this.spicyMeshes.set(s.id, m);
      }
      const up = sim.exposed(s);
      m.position.set(cellX(s.cell), s.layer * LAYER + (up ? 0.32 + Math.sin(time * 4) * 0.05 : 0.04), cellZ(s.cell));
      m.rotation.set(up ? 0.5 : 0, up ? time * 1.5 : s.id, 0);
      m.scale.setScalar(up ? 1.3 : 1);
      m.material.emissiveIntensity = (up ? 0.7 : 0.3) + Math.sin(time * 5) * 0.2;
      m.material.depthTest = !xray;
      m.renderOrder = xray ? 20 : 0;
    }
    for (const [id, m] of this.spicyMeshes) {
      if (alive.has(id)) continue;
      this.scene.remove(m);
      m.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
      this.spicyMeshes.delete(id);
    }
  }

  update(dt) {
    this.bits.forEach((b, i) => {
      if (b.life > 0) {
        b.life -= dt;
        b.vel.y -= 9 * dt;
        b.pos.addScaledVector(b.vel, dt);
        if (b.pos.y < 0.03) { b.pos.y = 0.03; b.vel.set(0, 0, 0); }
        b.rot += b.vel.lengthSq() ? dt * 8 : 0;
        dummy.position.copy(b.pos);
        dummy.rotation.set(b.rot, b.rot * 0.7, 0);
        dummy.scale.setScalar(Math.max(0, Math.min(0.7, b.life * 2)));
      } else {
        dummy.scale.setScalar(0);
      }
      dummy.updateMatrix();
      this.bitMesh.setMatrixAt(i, dummy.matrix);
    });
    this.bitMesh.instanceMatrix.needsUpdate = true;
  }

  // 視線が最初に山へ当たる場所
  raycast(ray, max) {
    const p = new THREE.Vector3();
    for (let t = 0.2; t < max; t += 0.05) {
      p.copy(ray.direction).multiplyScalar(t).add(ray.origin);
      if (p.y < 0) break;
      const i = cellAt(p.x, p.z);
      if (i >= 0 && this.h?.[i] && p.y <= this.h[i] * LAYER + 0.05) return { cell: i, point: p, dist: t };
    }
    return null;
  }
}
