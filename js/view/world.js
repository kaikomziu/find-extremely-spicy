// 倉庫そのもの（床・壁・鉄骨・照明・トロフィー棚）
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { spicyChip } from '../chips.js';
import { byId } from '../data.js';
import { ROOM, PILE_X, PILE_Z } from '../sim.js';

export const SHELF_POS = new THREE.Vector3(-ROOM + 0.5, 1.4, 6);

export function canvasTex(size, draw, repeat = 1) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const speckle = (g, s, n, light, dark, r = 2) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = Math.random() < 0.5 ? light : dark;
    g.fillRect(Math.random() * s, Math.random() * s, Math.random() * r + 0.5, Math.random() * r + 0.5);
  }
};

export const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.1, ...o });

export function box(parent, w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function cyl(parent, r1, r2, h, mat, x = 0, y = 0, z = 0, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

export function label(text, color = '#fff', bg = 'rgba(0,0,0,.65)', scale = 1) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 512, 128);
  g.fillStyle = color; g.font = 'bold 64px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68, 490);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(1.6 * scale, 0.4 * scale, 1);
  return s;
}

export function buildWorld(renderer, lowPoly) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x14161a);
  scene.fog = new THREE.Fog(0x14161a, 30, 70);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.45;
  pmrem.dispose();

  // コンクリート床
  const floorTex = canvasTex(512, (g, s) => {
    g.fillStyle = '#77736c'; g.fillRect(0, 0, s, s);
    speckle(g, s, 9000, 'rgba(255,255,255,.07)', 'rgba(0,0,0,.1)', 3);
    for (let i = 0; i < 18; i++) {
      const x = Math.random() * s, y = Math.random() * s, r = 20 + Math.random() * 70;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(30,25,15,.14)'); grad.addColorStop(1, 'rgba(30,25,15,0)');
      g.fillStyle = grad; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.strokeRect(0, 0, s, s);
  }, ROOM / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(ROOM * 2, ROOM * 2), std(0xffffff, { map: floorTex, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // 波板の壁
  const wallTex = canvasTex(256, (g, s) => {
    for (let x = 0; x < s; x++) {
      const v = 92 + Math.sin((x / s) * Math.PI * 16) * 26;
      g.fillStyle = `rgb(${v},${v + 6},${v + 12})`; g.fillRect(x, 0, 1, s);
    }
    speckle(g, s, 500, 'rgba(120,70,30,.25)', 'rgba(0,0,0,.2)', 4);
  });
  wallTex.repeat.set(16, 2);
  const wallMat = std(0xffffff, { map: wallTex, metalness: 0.55, roughness: 0.55 });
  for (let i = 0; i < 4; i++) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(ROOM * 2, 11), wallMat);
    const a = (i * Math.PI) / 2;
    w.position.set(-Math.sin(a) * ROOM, 5.5, -Math.cos(a) * ROOM);
    w.rotation.y = a;
    scene.add(w);
  }

  // 鉄骨の柱と梁
  const steel = std(0x3a3f47, { metalness: 0.75, roughness: 0.45 });
  const yellow = std(0xd9a31a, { metalness: 0.3 });
  for (let p = -ROOM; p <= ROOM; p += 8) {
    for (const s of [-1, 1]) {
      box(scene, 0.4, 11, 0.4, steel, p, 5.5, s * (ROOM - 0.25));
      box(scene, 0.4, 11, 0.4, steel, s * (ROOM - 0.25), 5.5, p);
    }
    box(scene, ROOM * 2, 0.3, 0.25, steel, 0, 10, p);
    for (let x = -ROOM + 2; x < ROOM; x += 4) {
      box(scene, 0.12, 0.9, 0.12, steel, x, 10.6, p).castShadow = false;
    }
    box(scene, ROOM * 2, 0.15, 0.2, steel, 0, 11.1, p);
  }

  // 吊りランプ
  const glow = new THREE.MeshBasicMaterial({ color: 0xfff1cf });
  for (let x = -12; x <= 12; x += 12) for (let z = -12; z <= 12; z += 12) {
    cyl(scene, 0.03, 0.03, 2, steel, x, 9, z, 6);
    cyl(scene, 0.25, 0.7, 0.45, steel, x, 7.9, z);
    cyl(scene, 0.45, 0.45, 0.05, glow, x, 7.66, z).castShadow = false;
    // 光は描く手間が大きいので、スマホは真ん中の1つだけ
    if ((x + z) % 24 === 0 && (!lowPoly || (x === 0 && z === 0))) {
      const l = new THREE.PointLight(0xffd9a0, 30, 22, 1.8);
      l.position.set(x, 7.3, z);
      scene.add(l);
    }
  }

  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2a18, lowPoly ? 1.1 : 0.7));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.8);
  sun.position.set(9, 18, 7);
  if (!lowPoly) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, far: 50 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
  }
  scene.add(sun);

  // 山のまわりの注意ライン
  const stripes = canvasTex(64, (g, s) => {
    g.fillStyle = '#e3b21b'; g.fillRect(0, 0, s, s);
    g.strokeStyle = '#1b1b1b'; g.lineWidth = 18;
    for (let i = -s; i < s * 2; i += 36) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke(); }
  });
  stripes.repeat.set(60, 1);
  const ring = new THREE.Mesh(new THREE.RingGeometry(8.1, 8.35, 96), std(0xffffff, { map: stripes, polygonOffset: true, polygonOffsetFactor: -2 }));
  // リングの UV を円周に沿わせる
  const uv = ring.geometry.attributes.uv, pos = ring.geometry.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    uv.setXY(i, (Math.atan2(y, x) / (Math.PI * 2)) + 0.5, (Math.hypot(x, y) - 8.1) / 0.25);
  }
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(PILE_X, 0.005, PILE_Z);
  scene.add(ring);

  // 搬入口のシャッターと看板
  const shutter = canvasTex(128, (g, s) => {
    for (let y = 0; y < s; y += 16) { g.fillStyle = '#8b8f96'; g.fillRect(0, y, s, 13); g.fillStyle = '#4b4f55'; g.fillRect(0, y + 13, s, 3); }
  }, 3);
  box(scene, 8, 6, 0.2, std(0xffffff, { map: shutter, metalness: 0.6 }), 0, 3, -ROOM + 0.15);
  box(scene, 8.6, 0.4, 0.35, yellow, 0, 6.2, -ROOM + 0.2);
  const sign = label('激辛ポテチ第一工場', '#ffcf3f', '#5a0f08', 4);
  sign.position.set(0, 7.4, -ROOM + 0.8);
  scene.add(sign);

  // 木箱とドラム缶（雰囲気づくり）
  const wood = std(0x9a6b3c, { roughness: 0.9 });
  const drum = std(0x8c2a1c, { metalness: 0.5 });
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (ROOM - 1.2 - Math.random()), z = -ROOM + 2 + Math.random() * 14;
    if (i % 3) box(scene, 1, 1, 1, wood, x, 0.5, z).rotation.y = Math.random() * 0.5;
    else cyl(scene, 0.42, 0.42, 1.1, drum, x, 0.55, z);
  }

  // トロフィー棚
  const shelf = new THREE.Group();
  shelf.position.set(SHELF_POS.x - 0.1, 0, SHELF_POS.z);
  shelf.rotation.y = Math.PI / 2;
  scene.add(shelf);
  const dark = std(0x4a2c17);
  for (const y of [0.9, 1.75]) box(shelf, 3.4, 0.08, 0.7, dark, 0, y, 0);
  for (const x of [-1.7, 1.7]) box(shelf, 0.1, 2.5, 0.7, dark, x, 1.25, 0);
  const title = label('激辛コレクション（E）', '#ffcf3f', '#3a1208', 1.6);
  title.position.set(0, 2.8, 0);
  shelf.add(title);
  const trophies = new THREE.Group();
  shelf.add(trophies);

  let shelfKey = '';
  function updateShelf(slots, stand, time) {
    const k = stand + slots.join();
    if (k !== shelfKey) {
      shelfKey = k;
      trophies.traverse(o => { if (o !== trophies) { o.geometry?.dispose(); o.material?.dispose(); } });
      trophies.clear();
      slots.forEach((id, i) => {
        const g = new THREE.Group();
        g.position.set((i % 3 - 1) * 1.05, i < 3 ? 1.79 : 0.94, 0);
        if (stand === 'plate') cyl(g, 0.3, 0.24, 0.05, std(0xf4f4f0), 0, 0.03, 0);
        else cyl(g, 0.22, 0.28, 0.1, std(0xd9a826, { metalness: 0.85, roughness: 0.3 }), 0, 0.05, 0);
        const type = byId(id);
        if (type) {
          const chip = spicyChip(type, 0.22);
          chip.position.y = 0.32;
          g.add(chip);
          g.userData.chip = chip;
          if (stand === 'case') cyl(g, 0.29, 0.29, 0.55, std(0xbfe4ff, { transparent: true, opacity: 0.16, depthWrite: false }), 0, 0.36, 0);
        }
        trophies.add(g);
      });
    }
    trophies.children.forEach((g, i) => g.userData.chip?.rotation.set(1, time * 0.8 + i, 0));
  }

  return { scene, updateShelf };
}
