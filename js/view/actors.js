// 自分の手（道具）と、ほかの作業員の姿
import * as THREE from 'three';
import { chipGeometry } from '../chips.js';
import { std, box, cyl, label } from './world.js';

export function makeHands(camera) {
  const root = new THREE.Group();
  camera.add(root);
  const glove = std(0xd8622a, { roughness: 0.8 }), sleeve = std(0x2c4a70, { roughness: 0.9 });
  const steel = std(0x9aa3ad, { metalness: 0.85, roughness: 0.3 }), dark = std(0x222429, { metalness: 0.5 });
  const sides = [-1, 1].map(s => {
    const g = new THREE.Group();
    g.position.set(s * 0.3, -0.31, -0.55);
    g.scale.setScalar(0.8);
    box(g, 0.09, 0.09, 0.3, sleeve, s * 0.04, -0.02, 0.16);
    box(g, 0.12, 0.06, 0.13, glove, 0, 0, -0.03);
    for (let i = 0; i < 4; i++) box(g, 0.025, 0.035, 0.08, glove, -0.042 + i * 0.028, 0.005, -0.13);
    box(g, 0.03, 0.035, 0.07, glove, -s * 0.075, 0, -0.04).rotation.y = -s * 0.5;
    root.add(g);
    return g;
  });
  const right = sides[1];
  const tools = { tongs: new THREE.Group(), scoop: new THREE.Group(), vacuum: new THREE.Group() };
  for (const x of [-0.035, 0.035]) box(tools.tongs, 0.018, 0.018, 0.34, steel, x, 0.02, -0.27).rotation.y = x * 2;
  cyl(tools.scoop, 0.016, 0.016, 0.34, dark, 0, 0.02, -0.2).rotation.x = Math.PI / 2;
  box(tools.scoop, 0.17, 0.02, 0.2, steel, 0, 0.01, -0.45);
  cyl(tools.vacuum, 0.055, 0.055, 0.42, dark, 0, 0.03, -0.28).rotation.x = Math.PI / 2;
  cyl(tools.vacuum, 0.11, 0.055, 0.1, steel, 0, 0.03, -0.52).rotation.x = Math.PI / 2;
  tools.pick = new THREE.Group();
  cyl(tools.pick, 0.016, 0.016, 0.4, dark, 0, 0.02, -0.24).rotation.x = Math.PI / 2;
  box(tools.pick, 0.3, 0.03, 0.035, steel, 0, 0.02, -0.44);
  for (const x of [-0.17, 0.17]) box(tools.pick, 0.07, 0.022, 0.025, steel, x, 0.02, -0.41).rotation.y = x * 4;
  tools.drill = new THREE.Group();
  box(tools.drill, 0.11, 0.12, 0.22, std(0xe0b21b), 0, 0.04, -0.2);
  cyl(tools.drill, 0.035, 0.035, 0.22, steel, 0, 0.04, -0.42).rotation.x = Math.PI / 2;
  cyl(tools.drill, 0.004, 0.035, 0.14, dark, 0, 0.04, -0.6).rotation.x = -Math.PI / 2;
  Object.values(tools).forEach(t => right.add(t));

  const held = new THREE.Group();
  held.position.set(-0.27, -0.21, -0.55);
  const chip = chipGeometry(0.9, 0.07, 9, 2), mat = std(0xf2bf45, { vertexColors: true, side: THREE.DoubleSide });
  for (let i = 0; i < 24; i++) {
    const m = new THREE.Mesh(chip, mat);
    m.position.set((Math.random() - 0.5) * 0.13, (i / 24) * 0.11, (Math.random() - 0.5) * 0.13);
    m.rotation.set(Math.random() - 0.5, Math.random() * 6, Math.random() - 0.5);
    held.add(m);
  }
  root.add(held);
  root.traverse(o => { o.castShadow = o.receiveShadow = false; });

  let swing = 0;
  return {
    swing() { swing = 1; },
    update(dt, time, sim, carryRatio, moving, gear = 0) {
      const tool = gear ? [null, 'scoop', 'pick', 'drill'][gear] : sim.lv('vacuum') ? 'vacuum' : sim.lv('scoop') ? 'scoop' : sim.lv('tongs') ? 'tongs' : null;
      for (const [k, t] of Object.entries(tools)) t.visible = k === tool;
      swing = Math.max(0, swing - dt * 4);
      const k = Math.sin(swing * Math.PI);
      right.position.set(0.3 - k * 0.1, -0.31 - k * 0.04, -0.55 - k * 0.16);
      right.rotation.x = -k * 0.5;
      held.children.forEach((c, i) => { c.visible = i < Math.ceil(carryRatio * 24); });
      root.position.y = moving ? Math.sin(time * 9) * 0.012 : Math.sin(time * 1.6) * 0.004;
      // 縦長の画面では手を内側に寄せる
      root.scale.x = Math.min(1, camera.aspect);
    },
  };
}

export class Others {
  constructor(scene) {
    this.scene = scene;
    this.map = new Map();
  }

  sync(list, myId, dt) {
    const alive = new Set();
    for (const p of list) {
      if (p.id === myId) continue;
      alive.add(p.id);
      let g = this.map.get(p.id);
      if (!g) {
        g = new THREE.Group();
        const body = std(0x2c4a70), skin = std(0xe0ac7e);
        for (const x of [-0.13, 0.13]) box(g, 0.18, 0.75, 0.2, std(0x22262e), x, 0.38, 0);
        box(g, 0.55, 0.65, 0.3, body, 0, 1.08, 0);
        box(g, 0.56, 0.12, 0.31, std(p.color), 0, 1.18, 0);
        box(g, 0.3, 0.28, 0.28, skin, 0, 1.56, 0);
        cyl(g, 0.21, 0.23, 0.14, std(p.color), 0, 1.75, 0);
        box(g, 0.2, 0.06, 0.04, std(0x222222), 0, 1.6, -0.15);
        const name = label(p.name, p.color, 'rgba(0,0,0,.6)', 0.7);
        name.position.y = 2.15;
        g.add(name);
        g.position.set(p.x, p.y, p.z);
        this.scene.add(g);
        this.map.set(p.id, g);
      }
      g.position.lerp(new THREE.Vector3(p.x, p.y, p.z), Math.min(1, dt * 12));
      g.rotation.y = p.yaw;
    }
    for (const [id, g] of this.map) {
      if (!alive.has(id)) { this.scene.remove(g); this.map.delete(id); }
    }
  }
}
