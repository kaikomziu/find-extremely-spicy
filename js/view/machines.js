// 機械とベルトの上の品物の見た目
import * as THREE from 'three';
import { chipGeometry, spicyChip } from '../chips.js';
import { byId, MACHINES } from '../data.js';
import { DIRS, cellX, cellZ, LAYER } from '../sim.js';
import { std, box, cyl, label, canvasTex } from './world.js';

const BELT_Y = 0.42;
const beltTex = canvasTex(64, (g, s) => {
  g.fillStyle = '#26282c'; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#4d5158'; g.lineWidth = 6;
  for (let y = 0; y < s; y += 32) { g.beginPath(); g.moveTo(8, y + 22); g.lineTo(32, y + 8); g.lineTo(56, y + 22); g.stroke(); }
});

const M = {
  steel: std(0x7d848e, { metalness: 0.8, roughness: 0.35 }),
  dark: std(0x2d3036, { metalness: 0.7, roughness: 0.45 }),
  yellow: std(0xe0a81c, { metalness: 0.35, roughness: 0.45 }),
  red: std(0xb52d20, { metalness: 0.3 }),
  blue: std(0x2463a8, { metalness: 0.35 }),
  green: std(0x2f8a52, { metalness: 0.3 }),
  belt: std(0xffffff, { map: beltTex, roughness: 0.9 }),
  lamp: new THREE.MeshBasicMaterial({ color: 0x4dff7a }),
  lampOff: new THREE.MeshBasicMaterial({ color: 0xff3b2a }),
  fire: new THREE.MeshBasicMaterial({ color: 0xff7a1a }),
};

// ベルトの土台。-Z が進む向き
function belt(g) {
  const top = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1), M.belt);
  top.rotation.x = -Math.PI / 2;
  top.position.y = BELT_Y;
  top.receiveShadow = true;
  g.add(top);
  for (const x of [-0.4, 0.4]) box(g, 0.08, 0.14, 1, M.steel, x, BELT_Y - 0.03, 0);
  for (const z of [-0.35, 0.35]) for (const x of [-0.36, 0.36]) box(g, 0.07, BELT_Y - 0.06, 0.07, M.dark, x, (BELT_Y - 0.06) / 2, z);
}

// 品物が通り抜けるトンネル型の機械
function housing(g, mat, text) {
  belt(g);
  for (const x of [-0.45, 0.45]) box(g, 0.1, 0.75, 0.8, mat, x, 0.72, 0);
  box(g, 1, 0.42, 0.84, mat, 0, 1.3, 0);
  for (const z of [-0.43, 0.43]) box(g, 1.02, 0.06, 0.02, M.dark, 0, 1.14, z);
  const s = label(text, '#fff', 'rgba(20,20,24,.8)', 0.55);
  s.position.set(0, 1.85, 0);
  g.add(s);
}

const BUILD = {
  belt,
  flavor(g, u) {
    housing(g, M.red, '味付け機');
    cyl(g, 0.3, 0.14, 0.4, M.steel, 0, 1.72, 0);
    u.spin = cyl(g, 0.06, 0.06, 0.3, M.dark, 0, 1.0, 0);
  },
  bagger(g, u) {
    housing(g, M.blue, '袋詰め機');
    u.press = box(g, 0.5, 0.18, 0.5, M.steel, 0, 0.95, 0);
    cyl(g, 0.18, 0.18, 0.7, M.steel, 0.2, 1.62, 0).rotation.z = Math.PI / 2;
  },
  boxer(g, u) {
    housing(g, M.green, '箱詰め機');
    u.press = box(g, 0.6, 0.12, 0.6, M.yellow, 0, 0.98, 0);
    box(g, 0.45, 0.25, 0.45, std(0xb78a52), 0.2, 1.64, 0);
  },
  scanner(g, u) {
    belt(g);
    for (const x of [-0.45, 0.45]) box(g, 0.1, 0.8, 0.22, M.yellow, x, 0.75, 0);
    box(g, 1, 0.16, 0.3, M.yellow, 0, 1.2, 0);
    u.beam = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.62), new THREE.MeshBasicMaterial({ color: 0x35ff6a, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }));
    u.beam.position.y = 0.8;
    g.add(u.beam);
  },
  generator(g, u) {
    box(g, 0.9, 0.7, 0.9, M.dark, 0, 0.35, 0);
    cyl(g, 0.36, 0.36, 0.8, M.red, 0, 1.0, 0).rotation.z = Math.PI / 2;
    cyl(g, 0.1, 0.13, 1.2, M.steel, 0.25, 1.7, 0.25);
    u.fire = box(g, 0.4, 0.22, 0.02, M.fire, 0, 0.38, 0.46);
  },
  shipper(g) {
    box(g, 0.96, 0.5, 0.96, M.dark, 0, 0.25, 0);
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.42, 0.55, 4, 1, true), std(0xe0a81c, { side: THREE.DoubleSide, metalness: 0.4 }));
    hopper.position.y = 0.78;
    hopper.rotation.y = Math.PI / 4;
    hopper.castShadow = true;
    g.add(hopper);
    const s = label('出荷口 ¥', '#ffe14a', 'rgba(60,10,5,.9)', 0.55);
    s.position.set(0, 1.65, 0);
    g.add(s);
  },
  arm(g, u) {
    cyl(g, 0.4, 0.46, 0.35, M.dark, 0, 0.18, 0);
    u.turret = new THREE.Group();
    u.turret.position.y = 0.4;
    g.add(u.turret);
    cyl(u.turret, 0.28, 0.28, 0.2, M.yellow, 0, 0, 0);
    u.a = new THREE.Group();
    u.turret.add(u.a);
    box(u.a, 0.16, 1.1, 0.16, M.yellow, 0, 0.55, 0);
    u.b = new THREE.Group();
    u.b.position.y = 1.1;
    u.a.add(u.b);
    box(u.b, 0.12, 0.95, 0.12, M.yellow, 0, 0.47, 0);
    cyl(u.b, 0.1, 0.1, 0.2, M.dark, 0, 0, 0).rotation.z = Math.PI / 2;
    for (const x of [-0.11, 0.11]) box(u.b, 0.04, 0.22, 0.2, M.steel, x, 1.03, 0);
  },
  excavator(g, u) {
    for (const x of [-0.36, 0.36]) box(g, 0.22, 0.28, 1.1, M.dark, x, 0.14, 0);
    u.turret = new THREE.Group();
    u.turret.position.y = 0.3;
    g.add(u.turret);
    box(u.turret, 0.85, 0.5, 0.85, M.yellow, 0, 0.27, 0);
    box(u.turret, 0.38, 0.45, 0.42, std(0x9fd4ff, { metalness: 0.9, roughness: 0.1 }), 0.2, 0.74, 0.1);
    u.a = new THREE.Group();
    u.a.position.set(-0.2, 0.5, 0);
    u.turret.add(u.a);
    box(u.a, 0.22, 1.9, 0.22, M.yellow, 0, 0.95, 0);
    u.b = new THREE.Group();
    u.b.position.y = 1.9;
    u.a.add(u.b);
    box(u.b, 0.17, 1.6, 0.17, M.yellow, 0, 0.8, 0);
    box(u.b, 0.6, 0.35, 0.45, M.dark, 0, 1.65, 0);
  },
};

const rotOf = dir => -dir * (Math.PI / 2);

export function buildModel(type, ghost = false) {
  const g = new THREE.Group(), u = {};
  BUILD[type](g, u);
  g.userData = u;
  if (ghost) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x55ff88, transparent: true, opacity: 0.4, depthWrite: false });
    g.traverse(o => { if (o.isMesh) { o.material = mat; o.castShadow = false; } if (o.isSprite) o.visible = false; });
    // 向きの矢印
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.4, 3), mat);
    arrow.rotation.x = -Math.PI / 2;
    arrow.position.set(0, 0.6, -0.75);
    g.add(arrow);
    u.ghost = mat;
  }
  return g;
}

export class MachineView {
  constructor(scene) {
    this.scene = scene;
    this.models = new Map();
    this.version = -1;
    const inst = (geo, mat, n) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.frustumCulled = false;
      m.castShadow = true;
      scene.add(m);
      return m;
    };
    this.chips = inst(chipGeometry(0.4, 0.17, 9, 2), std(0xf2bf45, { vertexColors: true, side: THREE.DoubleSide }), 900);
    this.flavored = inst(chipGeometry(0.4, 0.17, 9, 2), std(0xe8641e, { vertexColors: true, side: THREE.DoubleSide }), 600);
    const bag = new THREE.SphereGeometry(0.22, 10, 8);
    bag.scale(1, 0.55, 1.35);
    this.bags = inst(bag, std(0xc8201a, { metalness: 0.65, roughness: 0.3 }), 300);
    this.boxes = inst(new THREE.BoxGeometry(0.46, 0.32, 0.46), std(0xb78a52, { roughness: 0.9 }), 300);
    this.spicy = new Map();
  }

  sync(sim) {
    if (sim.machineVersion === this.version) return;
    this.version = sim.machineVersion;
    const alive = new Set();
    for (const m of sim.machines.values()) {
      const k = `${m.x},${m.z},${m.type}`;
      alive.add(k);
      let g = this.models.get(k);
      if (!g) {
        g = buildModel(m.type);
        g.position.set(m.x + 0.5, 0, m.z + 0.5);
        this.scene.add(g);
        this.models.set(k, g);
      }
      g.rotation.y = m.type === 'shipper' ? 0 : rotOf(m.dir);
    }
    for (const [k, g] of this.models) {
      if (alive.has(k)) continue;
      this.scene.remove(g);
      g.traverse(o => o.geometry?.dispose());
      this.models.delete(k);
    }
  }

  update(sim, time, dt) {
    this.sync(sim);
    const power = sim.power();
    beltTex.offset.y = (time * sim.beltSpeed() * Math.max(0.2, power.eff)) % 1;
    const dummy = this.dummy ??= new THREE.Object3D();
    const n = { chips: 0, flavored: 0, bags: 0, boxes: 0 };
    const put = (name, x, y, z, ry) => {
      if (n[name] >= this[name].instanceMatrix.count) return;
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.updateMatrix();
      this[name].setMatrixAt(n[name]++, dummy.matrix);
    };
    const seen = new Set();

    for (const m of sim.machines.values()) {
      const g = this.models.get(`${m.x},${m.z},${m.type}`);
      if (!g) continue;
      const u = g.userData;
      if (u.press) u.press.position.y = 0.92 + Math.abs(Math.sin(time * (m.buf ? 9 : 2))) * (m.buf ? 0.16 : 0.03);
      if (u.spin) u.spin.rotation.y = time * 8;
      if (u.beam) u.beam.material.opacity = 0.12 + Math.abs(Math.sin(time * 4)) * 0.18;
      if (u.fire) u.fire.visible = m.fuel > 0 && Math.sin(time * 17) > -0.6;
      if (u.turret) this.animateArm(sim, m, u, time, dt);

      const [dx, dz] = DIRS[m.dir];
      m.items.forEach((it, i) => {
        const t = it.p - 0.5;
        const x = m.x + 0.5 + dx * t, z = m.z + 0.5 + dz * t;
        if (it.k === 'spicy') {
          const key = `${m.x},${m.z},${i}`;
          let s = this.spicy.get(key);
          if (!s || s.userData.type !== it.type) {
            if (s) this.scene.remove(s);
            s = spicyChip(byId(it.type), 0.2);
            s.userData.type = it.type;
            this.scene.add(s);
            this.spicy.set(key, s);
          }
          s.position.set(x, BELT_Y + 0.12, z);
          s.rotation.y = time * 3;
          seen.add(key);
        } else if (it.k === 'bag') put('bags', x, BELT_Y + 0.12, z, rotOf(m.dir));
        else if (it.k === 'box') put('boxes', x, BELT_Y + 0.17, z, rotOf(m.dir));
        else {
          const name = it.f ? 'flavored' : 'chips';
          for (let j = 0; j < 4; j++) put(name, x + Math.sin(j * 2.4) * 0.09, BELT_Y + 0.04 + j * 0.035, z + Math.cos(j * 2.4) * 0.09, j * 1.7);
        }
      });
    }
    for (const name in n) {
      this[name].count = n[name];
      this[name].instanceMatrix.needsUpdate = true;
    }
    for (const [key, s] of this.spicy) {
      if (!seen.has(key)) { this.scene.remove(s); this.spicy.delete(key); }
    }
  }

  // 山の掘っている場所へ向きを変えて、すくって出口に運ぶ動き
  animateArm(sim, m, u, time, dt) {
    const period = sim.armPeriod(m.type);
    const busy = !m.stall;
    let aim = rotOf(m.dir);
    let reach = 0.5;
    if (busy && m.target !== undefined) {
      const phase = (time / period + m.x * 0.37) % 1;
      const dx = cellX(m.target) - (m.x + 0.5), dz = cellZ(m.target) - (m.z + 0.5);
      if (phase < 0.55) {
        aim = Math.atan2(-dx, -dz);
        reach = 0.5 + Math.min(1, Math.hypot(dx, dz) / sim.armRange(m.type)) * 0.7 - sim.h[m.target] * LAYER * 0.06;
      }
    }
    const want = aim - (u.base ??= 0);
    // 近い方向に回る
    u.turret.rotation.y += Math.atan2(Math.sin(want - u.turret.parent.rotation.y - u.turret.rotation.y), Math.cos(want - u.turret.parent.rotation.y - u.turret.rotation.y)) * Math.min(1, dt * 7);
    u.a.rotation.x += (-reach * 0.8 - u.a.rotation.x) * Math.min(1, dt * 6);
    u.b.rotation.x += (-(0.9 + reach * 0.7) - u.b.rotation.x) * Math.min(1, dt * 6);
  }
}

export const machineName = type => MACHINES[type].name;
