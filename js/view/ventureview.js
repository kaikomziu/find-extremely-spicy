// 山の主・モグラ・油・化石の展示・暗闇の明かり
import * as THREE from 'three';
import { cellX, cellZ, LAYER } from '../sim.js';
import { LORD, FOSSILS, fossilDone, lordCells } from '../venture.js';
import { std } from './world.js';

const ball = (parent, r, mat, x, y, z) => {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 9), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
};

export function buildVenture(scene, surface, camera) {
  // 山の主：山の中心にいる巨大な一枚
  const lord = new THREE.Group();
  const skin = std(0xd89a2b, { roughness: 0.7 }), eye = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  const cells = lordCells();
  const cx = cells.reduce((a, i) => a + cellX(i), 0) / cells.length, cz = cells.reduce((a, i) => a + cellZ(i), 0) / cells.length;
  const body = ball(lord, LORD.radius * 0.28, skin, 0, 0, 0);
  body.scale.y = 0.35;
  const eyes = [-0.5, 0.5].map(x => ball(lord, 0.18, eye, x, 0.45, 1.5));
  lord.position.set(cx, LORD.layer * LAYER + 0.12, cz);      // 掘り下げると背中が出る高さ
  surface.add(lord);

  // モグラ
  const fur = std(0x5a3a2a), nose = std(0xe88a8a);
  const moles = Array.from({ length: 2 }, () => {
    const g = new THREE.Group();
    ball(g, 0.22, fur, 0, 0, 0).scale.y = 1.2;
    ball(g, 0.07, nose, 0, 0.08, 0.2);
    for (const x of [-0.08, 0.08]) ball(g, 0.025, eye, x, 0.17, 0.18);
    surface.add(g);
    return g;
  });

  // 油の染み
  const oil = new THREE.InstancedMesh(new THREE.CircleGeometry(0.22, 7).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1a1206, roughness: 0.15, metalness: 0.6, transparent: true, opacity: 0.8 }), 600);
  oil.frustumCulled = false;
  surface.add(oil);

  // 化石の展示（そろった分だけ、右の壁ぎわに出る）
  const bone = std(0xe8dcc0, { roughness: 0.8 }), stone = std(0x3a3a40);
  const skeletons = FOSSILS.map((f, n) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 2.6), stone);
    base.position.y = 0.25;
    g.add(base);
    for (let i = 0; i < 7; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.35 - Math.abs(i - 3) * 0.04, 0.035, 6, 12, Math.PI), bone);
      rib.position.set(0, 0.85, -0.75 + i * 0.25);
      g.add(rib);
    }
    ball(g, 0.22 + n * 0.04, bone, 0, 1.15, 1).scale.z = 1.4;
    g.position.set(18, 0, -8 + n * 4);
    surface.add(g);
    return g;
  });

  // 暗闇の層：全体の明かりを落として、手元の明かりだけにする
  const lights = [];
  scene.traverse(o => { if (o.isLight) lights.push([o, o.intensity]); });
  const lamp = new THREE.PointLight(0xfff2d0, 0, 12, 1.4);
  camera.add(lamp);
  const fog = { near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.clone() };

  const dummy = new THREE.Object3D();
  let oilKey = '';
  return {
    // mates は近くにいる仲間の人数
    update(sim, time, mates) {
      const v = sim.vent;
      lord.visible = !!v.lord;
      if (v.lord) {
        const awake = v.lord.awake;
        eyes.forEach(e => { e.visible = awake; });
        lord.rotation.y = awake ? Math.sin(time * 1.3) * 0.3 : 0;
        body.scale.y = 0.4 + (awake ? Math.sin(time * 5) * 0.04 : 0);
      }
      moles.forEach((g, i) => {
        const m = v.moles[i];
        g.visible = !!m;
        if (m) g.position.set(cellX(m.cell), sim.h[m.cell] * LAYER + 0.12 + Math.abs(Math.sin(time * 6 + i)) * 0.08, cellZ(m.cell));
      });
      const key = v.oil.length ? `${sim.pileVersion}:${v.oil.length}:${v.oil[0]}` : '';
      if (key !== oilKey) {
        oilKey = key;
        let n = 0;
        for (const i of v.oil) {
          if (!sim.h[i] || n >= 600) continue;
          dummy.position.set(cellX(i), sim.h[i] * LAYER + 0.1, cellZ(i));
          dummy.updateMatrix();
          oil.setMatrixAt(n++, dummy.matrix);
        }
        oil.count = n;
        oil.instanceMatrix.needsUpdate = true;
      }
      oil.visible = v.oil.length > 0;
      skeletons.forEach((g, n) => { g.visible = fossilDone(sim, FOSSILS[n]); });

      const dark = v.hazard === 'dark';
      for (const [light, base] of lights) light.intensity = base * (dark ? 0.06 : 1);
      lamp.intensity = dark ? 6 + mates * 6 : 0;
      scene.fog.near = dark ? 1 : fog.near;
      scene.fog.far = dark ? 9 + mates * 6 : fog.far;
      scene.fog.color.copy(fog.color);
      if (dark) scene.fog.color.set(0x000000);
    },
  };
}
