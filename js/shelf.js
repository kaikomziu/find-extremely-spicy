// 飾り棚（3D）。見つけた激辛ポテチを6か所に飾る
import * as THREE from 'three';
import { spicyChip } from './chips.js';
import { SPICY, byId, STANDS, WALLS, SLOTS } from './data.js';
import { save, store } from './save.js';

const $ = id => document.getElementById(id);

export class Shelf {
  constructor() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
    this.scene.add(new THREE.HemisphereLight(0xfff2dd, 0x40251a, 1.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(2, 4, 5);
    this.scene.add(sun);

    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 30), new THREE.MeshStandardMaterial({ roughness: 1 }));
    this.wall.position.z = -0.8;
    this.scene.add(this.wall);
    const wood = new THREE.MeshStandardMaterial({ color: 0x7a4a24, roughness: 0.6 });
    for (const y of [0.55, -1.15]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(5, 0.14, 1.2), wood);
      board.position.set(0, y, -0.2);
      this.scene.add(board);
    }

    // 6か所のスロット。hit は当たり判定用の見えない箱
    this.slots = Array.from({ length: SLOTS }, (_, i) => {
      const g = new THREE.Group();
      g.position.set((i % 3 - 1) * 1.55, i < 3 ? 0.62 : -1.08, 0);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 1), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.y = 0.6;
      hit.userData.slot = i;
      const content = new THREE.Group();
      g.add(hit, content);
      this.scene.add(g);
      return { hit, content, chip: null };
    });
    this.selected = 0;

    for (const [v, n] of Object.entries(STANDS)) $('standSel').add(new Option(n, v));
    for (const [v, n] of Object.entries(WALLS)) $('wallSel').add(new Option(n, v));
    $('standSel').onchange = e => { save.stand = e.target.value; store(); this.refresh(); };
    $('wallSel').onchange = e => { save.wall = e.target.value; store(); this.refresh(); };
  }

  stand(filled, selected) {
    const g = new THREE.Group();
    const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });
    const add = (geo, mat, y) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; g.add(m); return m; };
    if (save.stand === 'plate') add(new THREE.CylinderGeometry(0.55, 0.42, 0.09, 32), std(0xf4f4f0), 0.06);
    else {
      add(new THREE.CylinderGeometry(0.4, 0.52, 0.16, 32), std(0xd9a826, { metalness: 0.8, roughness: 0.3 }), 0.09);
      if (save.stand === 'case' && filled) {
        add(new THREE.CylinderGeometry(0.52, 0.52, 1.0, 32, 1, true),
          std(0xbfe4ff, { transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }), 0.66);
      }
    }
    if (selected) {
      const ring = add(new THREE.TorusGeometry(0.62, 0.025, 8, 48), new THREE.MeshBasicMaterial({ color: 0xffe14a }), 0.03);
      ring.rotation.x = Math.PI / 2;
    }
    return g;
  }

  refresh() {
    this.wall.material.color.set(save.wall);
    this.scene.background = new THREE.Color(save.wall);
    $('standSel').value = save.stand;
    $('wallSel').value = save.wall;
    this.slots.forEach((s, i) => {
      s.content.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
      s.content.clear();
      const type = byId(save.slots[i]);
      s.content.add(this.stand(!!type, i === this.selected));
      s.chip = null;
      if (type) {
        s.chip = spicyChip(type, 0.45);
        s.chip.position.y = 0.55;
        s.content.add(s.chip);
      }
    });
    this.renderList();
  }

  renderList() {
    const total = SPICY.reduce((n, s) => n + (save.count[s.id] || 0), 0);
    const kinds = SPICY.filter(s => save.count[s.id]).length;
    $('shelfHint').textContent = `図鑑 ${kinds}/${SPICY.length}種・合計 ${total}枚　棚の台をタップ → 下から飾るポテチを選ぶ（飾った効果が発動）`;
    const inv = $('inventory');
    inv.textContent = '';
    for (const s of SPICY) {
      const n = save.count[s.id] || 0;
      const at = save.slots.indexOf(s.id);
      const b = document.createElement('button');
      b.disabled = !n;
      if (at >= 0) b.className = 'placed';
      const head = document.createElement('b');
      head.style.color = '#' + new THREE.Color(s.glow ?? s.color).getHexString();
      head.textContent = n ? `● ${s.name} ×${n}` : '● ？？？';
      const sub = document.createElement('span');
      sub.textContent = n ? s.fx : `${s.rare}・まだ見つけていない`;
      b.append(head, sub);
      b.onclick = () => this.put(s.id);
      inv.append(b);
    }
  }

  // 選択中の台に置く。同じものをもう一度選ぶと外す
  put(id) {
    const i = this.selected;
    if (save.slots[i] === id) save.slots[i] = null;
    else {
      const at = save.slots.indexOf(id);
      if (at >= 0) save.slots[at] = null;
      save.slots[i] = id;
      const empty = save.slots.indexOf(null);
      if (empty >= 0) this.selected = empty;
    }
    store();
    this.refresh();
  }

  click(raycaster) {
    const hit = raycaster.intersectObjects(this.slots.map(s => s.hit))[0];
    if (!hit) return;
    this.selected = hit.object.userData.slot;
    this.refresh();
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    // 縦長の画面でも棚全体が入るように距離を決め、下の一覧のぶん上にずらす
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const dist = Math.max(2.9 / (tan * this.camera.aspect), 2.1 / (tan * 0.62));
    this.camera.position.set(0, dist * 0.2, dist);
    this.camera.lookAt(0, -0.1, 0);
    this.camera.setViewOffset(w, h, 0, h * 0.13, w, h);
    this.camera.updateProjectionMatrix();
  }

  update(time) {
    this.slots.forEach((s, i) => {
      if (!s.chip) return;
      s.chip.rotation.set(0.9, time * 0.8 + i, 0);
      s.chip.position.y = 0.6 + Math.sin(time * 2 + i) * 0.04;
    });
  }
}
