// 地下の旧工場と、地上の床の扉の見た目
import * as THREE from 'three';
import { spicyChip } from '../chips.js';
import { byId } from '../data.js';
import { UNDER_Y, HATCH, FUSES, FUSEBOX, VALVES, STATUES, LEVERS, CORE, EXIT, MEMOS, doorOpen } from '../quest.js';
import { std, box, cyl, label, canvasTex } from './world.js';

export function buildUnder(scene, lowPoly, surface) {
  // ---- 地上の扉 ----
  const hatch = new THREE.Group();
  hatch.position.set(HATCH.x, 0, HATCH.z);
  surface.add(hatch);
  const iron = std(0x4a4038, { metalness: 0.8, roughness: 0.5 });
  box(hatch, 2.8, 0.12, 2.8, iron, 0, 0.06, 0);
  for (const x of [-0.68, 0.68]) box(hatch, 1.25, 0.08, 2.5, std(0x6b1c10, { metalness: 0.6 }), x, 0.15, 0);
  for (let z = -1; z <= 1; z += 0.5) for (const x of [-1.25, 1.25]) cyl(hatch, 0.07, 0.07, 0.06, std(0xc9a040, { metalness: 0.9 }), x, 0.21, z);
  const hatchSign = label('地下へ', '#ffcf3f', 'rgba(60,10,5,.9)', 1);
  hatchSign.position.y = 1.5;
  hatch.add(hatchSign);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 9, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff5a1a, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 4.5;
  hatch.add(beam);

  // ---- 地下 ----
  const root = new THREE.Group();
  root.visible = false;
  root.position.y = UNDER_Y;
  scene.add(root);
  const brickTex = canvasTex(256, (g, s) => {
    g.fillStyle = '#2b211c'; g.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) for (let x = (y / 32) % 2 ? -32 : 0; x < s; x += 64) {
      g.fillStyle = `hsl(${12 + Math.random() * 10},${35 + Math.random() * 20}%,${18 + Math.random() * 12}%)`;
      g.fillRect(x + 2, y + 2, 60, 28);
    }
  });
  const floorTex = canvasTex(128, (g, s) => {
    g.fillStyle = '#35312c'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) { g.fillStyle = Math.random() < 0.5 ? '#413c35' : '#26231f'; g.fillRect(Math.random() * s, Math.random() * s, 3, 3); }
    g.strokeStyle = '#191715'; g.lineWidth = 3; g.strokeRect(0, 0, s, s);
  });
  floorTex.repeat.set(16, 26);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(32, 52), std(0xffffff, { map: floorTex, roughness: 0.9 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, -12);
  root.add(floor);
  const ceil = floor.clone();
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = 4.2;
  root.add(ceil);

  // 壁。(x1,z1)-(x2,z2) の直線
  const wall = (x1, z1, x2, z2) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const tex = brickTex.clone();
    tex.repeat.set(len / 2.5, 1.7);
    const m = box(root, len, 4.2, 0.3, std(0xffffff, { map: tex, roughness: 0.95 }), (x1 + x2) / 2, 2.1, (z1 + z2) / 2);
    m.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    m.castShadow = false;
  };
  // 入口の間と左右の倉庫
  wall(-6.3, 14.3, 6.3, 14.3);
  for (const s of [-1, 1]) {
    wall(s * 6.4, 14.3, s * 6.4, 10.2); wall(s * 6.4, 7.8, s * 6.4, 3.5);
    wall(s * 6.4, 10.2, s * 7, 10.2); wall(s * 6.4, 7.8, s * 7, 7.8);
    wall(s * 7, 12.3, s * 14.3, 12.3); wall(s * 14.3, 12.3, s * 14.3, 5.7); wall(s * 14.3, 5.7, s * 7, 5.7);
    wall(s * 7, 12.3, s * 7, 10.2); wall(s * 7, 7.8, s * 7, 5.7);
    wall(s * 1.35, 3.5, s * 7.3, 3.5);
    wall(s * 7.3, 3.5, s * 7.3, -10.5);
    wall(s * 1.35, -10.5, s * 7.3, -10.5);
    wall(s * 6.3, -10.5, s * 6.3, -20.5);
    wall(s * 1.35, -20.5, s * 9.3, -20.5);
    wall(s * 9.3, -20.5, s * 9.3, -37.3);
  }
  wall(-9.3, -37.3, 9.3, -37.3);

  // 配管と木箱
  const pipe = std(0x6a5040, { metalness: 0.7, roughness: 0.45 });
  for (const x of [-6.9, 6.9]) for (const y of [2.9, 3.4]) cyl(root, 0.14, 0.14, 13.6, pipe, x, y, -3.5).rotation.x = Math.PI / 2;
  const wood = std(0x6a4a2a, { roughness: 0.95 });
  for (const [x, z] of [[5.3, 11.6], [4.2, 11.4], [-12, 7], [-11, 7.1], [12, 11], [11.9, 10], [-4.5, 5], [-13.2, 7.4]]) box(root, 0.9, 0.9, 0.9, wood, x, 0.45, z).rotation.y = x;

  // 明かり（電気が戻ると強くなる）
  const lights = [[0, 9, 0xffb070], [-10, 9, 0xffa060], [10, 9, 0xffa060], [0, -3, 0xff8a50], [0, -15, 0xa0b8ff], [0, -29, 0xff4a20]].map(([x, z, c]) => {
    const l = new THREE.PointLight(c, 8, 16, 1.6);
    l.position.set(x, 3.5, z);
    root.add(l);
    box(root, 0.5, 0.12, 0.5, new THREE.MeshBasicMaterial({ color: c }), x, 4.12, z);
    return l;
  });

  // 扉
  const doorMat = std(0x565048, { metalness: 0.8, roughness: 0.45 });
  const door = (z, text) => {
    const g = new THREE.Group();
    g.position.z = z;
    box(g, 2.7, 4.2, 0.25, doorMat, 0, 2.1, 0);
    const s = label(text, '#ff9a5a', 'rgba(20,10,5,.9)', 1.1);
    s.position.set(0, 2.5, 0.4);
    g.add(s);
    root.add(g);
    return g;
  };
  const doors = { power: door(3.5, '電源が必要'), steam: door(-10.5, '高温蒸気'), seal: door(-20.5, '封印') };

  // エレベーター
  const lift = new THREE.Group();
  lift.position.set(EXIT.x, 0, EXIT.z + 0.6);
  root.add(lift);
  for (const x of [-1, 1]) box(lift, 0.15, 3, 0.15, std(0xd9a31a, { metalness: 0.5 }), x, 1.5, -0.4);
  box(lift, 2.15, 0.2, 0.15, std(0xd9a31a), 0, 3, -0.4);
  box(lift, 1.9, 2.9, 0.1, std(0x20242a, { metalness: 0.7 }), 0, 1.45, 0);
  const liftSign = label('↑ 地上', '#8aff9a', 'rgba(5,30,10,.9)', 0.8);
  liftSign.position.set(0, 3.4, -0.5);
  lift.add(liftSign);

  // 紙
  const paper = std(0xf0e4c0, { emissive: 0x605030, emissiveIntensity: 0.6, side: THREE.DoubleSide });
  for (const m of MEMOS) {
    box(root, 0.1, 1.1, 0.1, pipe, m.x, 0.55, m.z);
    box(root, 0.38, 0.5, 0.02, paper, m.x, 1.25, m.z).rotation.x = -0.35;
  }

  // ヒューズ
  const fuses = FUSES.map(f => {
    const g = new THREE.Group();
    g.position.set(f.x, 0.4, f.z);
    cyl(g, 0.1, 0.1, 0.34, std(0x9fe4ff, { emissive: 0x2090c0, emissiveIntensity: 1.2 }));
    for (const y of [-0.2, 0.2]) cyl(g, 0.12, 0.12, 0.07, std(0xc9a040, { metalness: 0.9 }), 0, y, 0);
    root.add(g);
    return g;
  });
  box(root, 1.2, 1.5, 0.25, std(0x3c4652, { metalness: 0.7 }), FUSEBOX.x, 1.4, FUSEBOX.z - 0.45);
  const slots = [0, 1, 2].map(i => box(root, 0.18, 0.55, 0.08, std(0x111111), FUSEBOX.x - 0.33 + i * 0.33, 1.4, FUSEBOX.z - 0.3));

  // バルブ
  const valves = VALVES.map(v => {
    const g = new THREE.Group();
    g.position.set(v.x, 1.3, v.z);
    g.rotation.y = v.x < 0 ? Math.PI / 2 : -Math.PI / 2;
    const wheel = new THREE.Group();
    const mat = std(v.color, { metalness: 0.5 });
    wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 10, 28), mat));
    for (let i = 0; i < 3; i++) box(wheel, 0.66, 0.05, 0.05, mat).rotation.z = (i * Math.PI) / 3;
    g.add(wheel);
    cyl(g, 0.08, 0.08, 0.4, pipe, 0, 0, -0.22).rotation.x = Math.PI / 2;
    root.add(g);
    return wheel;
  });

  // 蒸気
  const puff = new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.22, depthWrite: false });
  const sphere = new THREE.SphereGeometry(0.3, 8, 6);
  const steam = Array.from({ length: lowPoly ? 14 : 28 }, () => {
    const m = new THREE.Mesh(sphere, puff);
    root.add(m);
    return m;
  });

  // 像
  const stone = std(0x8a8278, { roughness: 0.95 });
  let statueKey = '';
  const statueRoots = STATUES.map(s => {
    cyl(root, 0.4, 0.55, 1, stone, s.x, 0.5, s.z, 10);
    const g = new THREE.Group();
    g.position.set(s.x, 1.5, s.z);
    root.add(g);
    return g;
  });
  const eyes = STATUES.map(s => box(root, 0.5, 0.06, 0.06, new THREE.MeshBasicMaterial({ color: 0x331100 }), s.x, 0.85, s.z + 0.5));

  // 冷却レバー
  const levers = LEVERS.map(l => {
    box(root, 0.5, 1, 0.35, std(0x2a5070, { metalness: 0.7 }), l.x, 0.5, l.z);
    const arm = new THREE.Group();
    arm.position.set(l.x, 1.0, l.z);
    box(arm, 0.08, 0.55, 0.08, pipe, 0, 0.27, 0);
    cyl(arm, 0.09, 0.09, 0.12, std(0xd23020), 0, 0.58, 0);
    root.add(arm);
    return arm;
  });

  // 最深部：油の池と、始祖の激辛
  const oil = new THREE.Mesh(new THREE.RingGeometry(1.5, 3.2, 40), new THREE.MeshBasicMaterial({ color: 0xff5a10 }));
  oil.rotation.x = -Math.PI / 2;
  oil.position.set(CORE.x, 0.02, CORE.z);
  root.add(oil);
  cyl(root, 1.1, 1.4, 0.7, stone, CORE.x, 0.35, CORE.z, 8);
  const coreType = { color: 0xff2a00, glow: 0xff3a00 };
  const core = spicyChip(coreType, 1.1);
  core.position.set(CORE.x, 1.9, CORE.z);
  root.add(core);
  const shield = cyl(root, 1.4, 1.4, 2.6, new THREE.MeshStandardMaterial({ color: 0xffa060, transparent: true, opacity: 0.16, depthWrite: false }), CORE.x, 1.9, CORE.z, 24);

  // 脱出中に落ちてくるがれき
  const rubble = Array.from({ length: 18 }, () => {
    const m = box(root, 0.35, 0.3, 0.35, stone, 0, -5, 0);
    m.userData.t = Math.random();
    return m;
  });

  // 始祖を持ち帰ったあとに地上へ飾る台
  const monument = new THREE.Group();
  monument.position.set(0, 0, 11);
  cyl(monument, 0.7, 0.9, 0.9, std(0xd9a826, { metalness: 0.9, roughness: 0.25 }), 0, 0.45, 0, 24);
  const trophy = spicyChip(coreType, 0.55);
  trophy.position.y = 1.5;
  monument.add(trophy);
  surface.add(monument);

  function update(sim, time) {
    const q = sim.quest;
    hatch.visible = q.open;
    beam.material.opacity = q.done ? 0 : 0.09 + Math.sin(time * 2) * 0.04;
    monument.visible = q.done;
    trophy.rotation.set(0.9, time * 0.7, 0);
    const power = q.placed >= 3;
    lights.forEach((l, i) => {
      l.intensity = q.holder ? 14 + Math.sin(time * 10 + i) * 10 : power || i < 3 ? 10 : 2;
      if (q.holder) l.color.set(0xff2a10);
    });
    for (const [name, g] of Object.entries(doors)) {
      const target = doorOpen(q, name) ? 4.1 : 0;
      g.position.y += (target - g.position.y) * 0.06;
    }
    fuses.forEach((g, i) => { g.visible = !q.fuses[i]; g.rotation.y = time; g.position.y = 0.45 + Math.sin(time * 3 + i) * 0.05; });
    slots.forEach((s, i) => { s.material.color.set(i < q.placed ? 0x7ad8ff : 0x111111); s.material.emissive.set(i < q.placed ? 0x2090c0 : 0); });
    valves.forEach((w, i) => {
      const turned = q.valveOrder.indexOf(i) < q.valveStep;
      w.rotation.z += ((turned ? Math.PI * 2 : 0) - w.rotation.z) * 0.08;
    });
    steam.forEach((m, i) => {
      m.visible = q.valveStep < 4;
      const t = (time * 0.7 + i / steam.length) % 1;
      m.position.set(Math.sin(i * 7) * 1.1, 0.2 + t * 3.4, -10 + Math.cos(i * 3) * 0.3 + t * 0.5);
      m.scale.setScalar(0.5 + t * 1.6);
    });
    const k = q.statues.join();
    if (k !== statueKey) {
      statueKey = k;
      statueRoots.forEach((g, i) => {
        g.clear();
        const type = byId(q.statues[i]);
        const chip = spicyChip(type, 0.36);
        chip.rotation.x = Math.PI / 2.4;
        g.add(chip);
        const name = label(type.name, '#fff', 'rgba(0,0,0,.7)', 0.65);
        name.position.y = 0.75;
        g.add(name);
      });
    }
    const heat = ['aotou', 'habanero', 'mala', 'reaper'];
    eyes.forEach((e, i) => e.material.color.set(heat.indexOf(q.statues[i]) < q.statueStep ? 0xffd23a : 0x331100));
    levers.forEach((l, i) => { l.rotation.x += ((q.levers[i] ? 1.9 : -0.4) - l.rotation.x) * 0.1; });
    const cool = q.levers.every(Boolean);
    shield.visible = !cool;
    oil.material.color.setHSL(cool && !q.holder ? 0.55 : 0.04, 1, 0.45 + Math.sin(time * 3) * 0.08);
    core.visible = !q.holder && !q.done;
    core.rotation.set(1.1, time * 0.5, 0);
    core.position.y = 1.9 + Math.sin(time * 1.6) * 0.1;
    rubble.forEach((m, i) => {
      m.visible = !!q.holder;
      if (!q.holder) return;
      const t = (time * 0.6 + m.userData.t) % 1;
      m.position.set(Math.sin(i * 12.9) * 5, 4 - t * 4, -30 + i * 2.4);
      m.rotation.set(t * 5 + i, t * 3, 0);
    });
  }

  // 始祖を持っている人の手元に出す
  const held = spicyChip(coreType, 0.14);
  held.visible = false;

  return { update, held, root };
}
