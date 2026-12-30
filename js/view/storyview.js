// 物語で使う地上の小道具：レシピの切れ端、火鉢、最後の一枚の台
import * as THREE from 'three';
import { PAGES, FIRES, FIRE_COLORS, FIRE_ORDER, ALTAR, storyStep } from '../story.js';

export function buildStory(parent) {
  const stone = new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.9 });

  const pages = PAGES.map(p => {
    const g = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xfff1c0, side: THREE.DoubleSide }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 6, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffd95a, transparent: true, opacity: 0.22, depthWrite: false }));
    paper.position.y = 1;
    beam.position.y = 3;
    g.add(paper, beam);
    g.position.set(p.x, 0, p.z);
    parent.add(g);
    return { g, paper };
  });

  const fires = FIRES.map((p, i) => {
    const g = new THREE.Group();
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.25, 0.7, 12), stone);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 16),
      new THREE.MeshBasicMaterial({ color: FIRE_COLORS[i] }));
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 10),
      new THREE.MeshBasicMaterial({ color: FIRE_COLORS[i], transparent: true, opacity: 0.85 }));
    bowl.position.y = 0.35;
    rim.position.y = 0.72;
    rim.rotation.x = Math.PI / 2;
    flame.position.y = 1.15;
    g.add(bowl, rim, flame);
    g.position.set(p.x, 0, p.z);
    parent.add(g);
    return { g, flame };
  });

  const altar = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.9, 16), stone);
  const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0),
    new THREE.MeshStandardMaterial({ color: 0xfff6e0, emissive: 0xff5a1f, emissiveIntensity: 0.9, roughness: 0.4 }));
  base.position.y = 0.45;
  chip.position.y = 1.25;
  chip.scale.y = 0.25;
  altar.add(base, chip);
  altar.position.set(ALTAR.x, 0, ALTAR.z);
  parent.add(altar);

  return {
    update(sim, time) {
      const st = sim.end.story, kind = sim.quest.done ? storyStep(sim)?.kind : undefined;
      const sealed = st.choice === 'seal';
      pages.forEach(({ g, paper }, i) => {
        g.visible = kind === 'page' && !st.pages[i];
        paper.rotation.y = time * 1.5;
        paper.position.y = 1 + Math.sin(time * 2 + i) * 0.08;
      });
      // 火鉢は第6章から置いたまま。灯した分だけ燃える
      const lit = kind === 'choose' || !!st.choice ? 5 : kind === 'fire' ? st.fire : -1;
      fires.forEach(({ g, flame }, i) => {
        g.visible = lit >= 0;
        flame.visible = FIRE_ORDER.indexOf(i) < lit;
        flame.scale.y = 1 + Math.sin(time * 9 + i * 2) * 0.15;
      });
      altar.visible = kind === 'choose' || sealed;
      chip.rotation.y = time;
    },
  };
}
