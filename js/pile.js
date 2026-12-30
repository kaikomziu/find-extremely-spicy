// ポテチの山。マス目ごとの「縦積み」で管理し、段差が大きいと隣へ崩れる
import * as THREE from 'three';
import { chipGeometry, spicyChip } from './chips.js';

const CELL = 0.34, LAYER = 0.085, SLOPE = 5, VARIANTS = 3;
const dummy = new THREE.Object3D();
// 見た目だけの乱数（通信相手と揃わなくてよい）
const rand = (a, b) => a + Math.random() * (b - a);

// シード付き乱数。同じシードと同じ操作順なら、全員の山が同じになる
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Pile {
  // types: この山に隠す激辛の種類の配列
  constructor(scene, size, types, seed, lowPoly = false) {
    this.rng = mulberry32(seed);
    this.seg = lowPoly ? [10, 2] : [14, 3];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.R = size.radius;
    this.N = this.R * 2 + 9;               // 崩れる余白つきのマス数
    this.half = (this.N - 1) / 2;
    this.cols = Array.from({ length: this.N * this.N }, () => []);
    this.radius = this.R * CELL;
    this.height = size.height * LAYER;
    this.chips = [];
    this.moving = new Set();
    this.dirty = new Set();

    for (let k = 0; k < this.cols.length; k++) {
      const [cx, cz] = this.center(k);
      // 端末ごとの誤差が出ないように、四則演算だけで形を決める
      const d2 = (cx * cx + cz * cz) / (this.radius * this.radius);
      if (d2 >= 1) continue;
      const h = Math.max(1, Math.round(size.height * (1 - d2 * (0.4 + 0.6 * d2)) + this.range(-1.5, 1.5)));
      for (let i = 0; i < h; i++) this.cols[k].push(this.makeChip(k, i));
    }
    this.buildMeshes();
    this.hideTargets(types);
  }

  range(a, b) { return a + this.rng() * (b - a); }

  center(k) {
    return [((k % this.N) - this.half) * CELL, (Math.floor(k / this.N) - this.half) * CELL];
  }

  makeChip(k, i) {
    const c = {
      cell: k, jx: this.range(-0.1, 0.1), jz: this.range(-0.1, 0.1),
      rx: this.range(-0.45, 0.45), ry: this.range(0, Math.PI * 2), rz: this.range(-0.45, 0.45),
      pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: 0, state: 'rest', target: null,
    };
    this.slot(c, i, c.pos);
    this.chips.push(c);
    return c;
  }

  // k マスの i 段目の位置
  slot(c, i, out) {
    const [x, z] = this.center(c.cell);
    return out.set(x + c.jx, i * LAYER + 0.06, z + c.jz);
  }

  buildMeshes() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 });
    this.material = mat;
    const per = Math.ceil(this.chips.length / VARIANTS);
    const color = new THREE.Color();
    this.meshes = Array.from({ length: VARIANTS }, (_, v) => {
      const m = new THREE.InstancedMesh(chipGeometry(v * 2.1 + 0.7, 0.3, ...this.seg), mat, per);
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
      return m;
    });
    this.chips.forEach((c, n) => {
      c.mesh = this.meshes[n % VARIANTS];
      c.index = c.mesh.count++;
      color.setHSL(rand(0.095, 0.135), rand(0.75, 0.95), rand(0.52, 0.68));
      c.mesh.setColorAt(c.index, color);
      this.place(c);
    });
    this.flush();
  }

  // 激辛ポテチは山の下の方のどこかに差し替えて隠す
  hideTargets(types) {
    const cells = this.cols.map((col, k) => k).filter(k => {
      const [x, z] = this.center(k);
      return this.cols[k].length > 6 && x * x + z * z < this.radius * this.radius * 0.56;
    });
    this.targets = types.map((type, id) => {
      let k, i;
      do {
        k = cells[Math.floor(this.rng() * cells.length)];
        i = Math.floor(this.range(0, this.cols[k].length * 0.55));
      } while (this.cols[k][i].target);
      const c = this.cols[k][i];
      const mesh = spicyChip(type, 0.31);
      this.group.add(mesh);
      // 元のインスタンスは消して、専用の見た目を使う
      dummy.scale.setScalar(0); dummy.updateMatrix(); dummy.scale.setScalar(1);
      c.mesh.setMatrixAt(c.index, dummy.matrix);
      c.mesh.instanceMatrix.needsUpdate = true;
      c.target = { id, type, mesh, chip: c };
      this.place(c);
      return c.target;
    });
  }

  place(c) {
    if (c.target) {
      c.target.mesh.position.copy(c.pos);
      c.target.mesh.rotation.set(c.rx, c.ry, c.rz);
      return;
    }
    dummy.position.copy(c.pos);
    dummy.rotation.set(c.rx, c.ry, c.rz);
    dummy.updateMatrix();
    c.mesh.setMatrixAt(c.index, dummy.matrix);
    c.mesh.instanceMatrix.needsUpdate = true;
  }

  flush() {
    for (const m of this.meshes) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  cellAt(x, z) {
    const gx = Math.round(x / CELL + this.half), gz = Math.round(z / CELL + this.half);
    return gx < 0 || gz < 0 || gx >= this.N || gz >= this.N ? -1 : gz * this.N + gx;
  }

  // 視線を少しずつ進めて、最初に山にぶつかる点を返す
  raycast(ray) {
    const p = new THREE.Vector3(), o = ray.origin, d = ray.direction;
    for (let t = 0; t < 60; t += 0.06) {
      p.copy(d).multiplyScalar(t).add(o);
      if (p.y < 0) break;
      const k = this.cellAt(p.x, p.z);
      if (k >= 0 && this.cols[k].length && p.y <= this.cols[k].length * LAYER + 0.06) return { point: p, cell: k };
    }
    return null;
  }

  // マス k の周囲で一番上に出ている激辛を探す
  exposedTarget(k) {
    const gx = k % this.N, gz = Math.floor(k / this.N);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const col = this.cols[(gz + dz) * this.N + gx + dx];
      if (!col) continue;
      if (col.length && col[col.length - 1].target) return col[col.length - 1].target;
    }
    return null;
  }

  // point の周りを brush マス、depth 枚ずつ弾き飛ばす。激辛は飛ばさず残す
  dig(point, brush, depth, power = 1) {
    let n = 0;
    const r = brush * CELL;
    for (let z = point.z - r; z <= point.z + r + 0.001; z += CELL) {
      for (let x = point.x - r; x <= point.x + r + 0.001; x += CELL) {
        const k = this.cellAt(x, z);
        const dist = Math.sqrt((x - point.x) ** 2 + (z - point.z) ** 2);
        if (k < 0 || dist > r + 0.05) continue;
        const col = this.cols[k];
        const amount = Math.max(1, Math.round(depth * (1 - (dist / (r + CELL)) * 0.7)));
        for (let j = 0; j < amount && col.length; j++) {
          if (col[col.length - 1].target) break;
          this.fling(col.pop(), point, power);
          n++;
        }
        this.markDirty(k);
      }
    }
    this.settle();
    return n;
  }

  fling(c, from, power) {
    let dx = c.pos.x - from.x + rand(-0.4, 0.4), dz = c.pos.z - from.z + rand(-0.4, 0.4);
    // 山の外へ向かって飛ばす
    dx += c.pos.x * 0.6; dz += c.pos.z * 0.6;
    const len = Math.hypot(dx, dz) || 1;
    const flight = rand(0.65, 0.95);
    const landR = this.radius + rand(0.6, 3.4) * power;
    const tx = (dx / len) * landR, tz = (dz / len) * landR;
    c.vel.set((tx - c.pos.x) / flight, (0.5 * 16 * flight * flight - c.pos.y) / flight, (tz - c.pos.z) / flight);
    c.spin = rand(-9, 9);
    c.state = 'fly';
    this.moving.add(c);
  }

  markDirty(k) {
    const N = this.N;
    for (const n of [k, k - 1, k + 1, k - N, k + N]) if (this.cols[n]) this.dirty.add(n);
  }

  // 段差が大きい所は一番上を隣へすべらせる。操作の瞬間に計算し切り、見た目はあとから追いつく
  settle() {
    const N = this.N;
    for (const k of this.dirty) {
      this.dirty.delete(k);
      const col = this.cols[k];
      let low = -1;
      for (const n of [k - 1, k + 1, k - N, k + N]) {
        if (!this.cols[n]) continue;
        if (low < 0 || this.cols[n].length < this.cols[low].length || (this.cols[n].length === this.cols[low].length && this.rng() < 0.5)) low = n;
      }
      if (low < 0 || col.length - this.cols[low].length <= SLOPE) continue;
      const c = col.pop();
      c.cell = low;
      this.cols[low].push(c);
      c.state = 'slide';
      this.moving.add(c);
      this.markDirty(k);
      this.markDirty(low);
    }
  }

  update(dt, time) {
    const goal = new THREE.Vector3();
    for (const c of this.moving) {
      if (c.state === 'fly') {
        c.vel.y -= 16 * dt;
        c.pos.addScaledVector(c.vel, dt);
        c.rx += c.spin * dt; c.rz += c.spin * 0.6 * dt;
        if (c.pos.y <= 0.05) {
          c.pos.y = rand(0.02, 0.12);
          c.rx = rand(-0.2, 0.2); c.rz = rand(-0.2, 0.2);
          c.state = 'gone';
          this.moving.delete(c);
        }
      } else {
        const i = this.cols[c.cell].indexOf(c);
        if (i < 0) { this.moving.delete(c); continue; }
        this.slot(c, i, goal);
        c.pos.lerp(goal, Math.min(1, dt * 12));
        if (c.pos.distanceToSquared(goal) < 0.0004) {
          c.pos.copy(goal);
          c.state = 'rest';
          this.moving.delete(c);
        }
      }
      this.place(c);
    }
    for (const t of this.targets) {
      // 一番上に出たら浮き上がって、見つけやすくする
      const up = this.isExposed(t);
      t.mesh.position.copy(t.chip.pos);
      if (up) t.mesh.position.y += 0.32 + Math.sin(time * 4) * 0.05;
      t.mesh.scale.setScalar(up ? 1.25 : 1);
      t.mesh.material.emissiveIntensity = (up ? 0.55 : 0.3) + Math.sin(time * 5) * 0.18;
    }
  }

  setXray(on) {
    const m = this.material;
    m.transparent = on; m.opacity = on ? 0.07 : 1; m.depthWrite = !on; m.needsUpdate = true;
  }

  // 上に何も乗っていないか
  isExposed(target) {
    const col = this.cols[target.chip.cell];
    return col[col.length - 1] === target.chip;
  }

  // 見つけた激辛を山から取り除く
  take(target) {
    const c = target.chip, col = this.cols[c.cell], i = col.indexOf(c);
    if (i >= 0) col.splice(i, 1);
    this.moving.delete(c);
    for (let j = Math.max(0, i); j < col.length; j++) { col[j].state = 'slide'; this.moving.add(col[j]); }
    this.markDirty(c.cell);
    this.settle();
    this.group.remove(target.mesh);
    this.targets = this.targets.filter(t => t !== target);
  }

  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
  }
}
