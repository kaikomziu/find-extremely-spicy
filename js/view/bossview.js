// 暴走ポテチ・牛乳タンク・投げた牛乳の見た目
import * as THREE from 'three';
import { spicyChip } from '../chips.js';
import { TANKS } from '../endgame.js';
import { std, box, cyl, label } from './world.js';

export function buildBoss(scene) {
  const boss = new THREE.Group();
  scene.add(boss);
  const body = new THREE.Group();
  body.position.y = 2;
  boss.add(body);
  const chip = spicyChip({ color: 0xd81a05, glow: 0xff3a00 }, 1.5);
  chip.rotation.x = Math.PI / 2.1;
  body.add(chip);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff }), black = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const x of [-0.45, 0.45]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), white);
    eye.position.set(x, 0.3, 0.55);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), black);
    pupil.position.set(x, 0.3, 0.75);
    box(body, 0.55, 0.1, 0.1, black, x, 0.6, 0.72).rotation.z = x > 0 ? 0.45 : -0.45;
    body.add(eye, pupil);
  }
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.7, 2, 32), new THREE.MeshBasicMaterial({ color: 0xff3000, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  boss.add(ring);

  const tanks = new THREE.Group();
  scene.add(tanks);
  for (const t of TANKS) {
    const g = new THREE.Group();
    g.position.set(t.x, 0, t.z);
    cyl(g, 0.6, 0.6, 1.5, std(0xf4f4f0, { metalness: 0.4, roughness: 0.3 }), 0, 0.85, 0, 24);
    cyl(g, 0.62, 0.62, 0.3, std(0x2a6ad0), 0, 0.9, 0, 24);
    box(g, 0.12, 0.12, 0.25, std(0x99a0a8, { metalness: 0.8 }), 0, 0.5, 0.65);
    const sign = label('牛乳', '#ffffff', 'rgba(20,60,140,.9)', 0.9);
    sign.position.y = 2.2;
    g.add(sign);
    tanks.add(g);
  }

  const milk = std(0xffffff, { emissive: 0x888888, emissiveIntensity: 0.4 });
  const shots = [];
  function throwMilk(from, to) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), milk);
    m.position.copy(from);
    scene.add(m);
    shots.push({ m, from: from.clone(), to: to.clone(), t: 0 });
  }

  let flash = 0, lastHp = 0;
  function update(sim, time, dt) {
    const b = sim.end.boss;
    boss.visible = tanks.visible = b.active;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.t += dt * 2.6;
      s.m.position.lerpVectors(s.from, s.to, Math.min(1, s.t));
      s.m.position.y += Math.sin(Math.min(1, s.t) * Math.PI) * 0.8;
      if (s.t >= 1) { scene.remove(s.m); shots.splice(i, 1); }
    }
    if (!b.active) { lastHp = 0; return; }
    // 参加者の画面は届いた位置へなめらかに寄せる
    const k = Math.min(1, dt * 8);
    boss.position.x += (b.x - boss.position.x) * k;
    boss.position.z += (b.z - boss.position.z) * k;
    body.position.y = 2 + Math.sin(time * 3) * 0.25;
    body.rotation.y = Math.atan2(b.tx - b.x, b.tz - b.z);
    body.rotation.z = Math.sin(time * 9) * 0.08;
    if (b.hp < lastHp - 20) flash = 0.2;
    lastHp = b.hp;
    flash -= dt;
    body.scale.setScalar(flash > 0 ? 1.15 : 1);
  }

  return { update, throwMilk, position: boss.position };
}
