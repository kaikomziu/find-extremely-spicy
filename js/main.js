import * as THREE from 'three';
import { VERSION, SPICY, SIZES, byId } from './data.js';
import { save, store, has } from './save.js';
import { sfx } from './audio.js';
import { Pile } from './pile.js';
import { Shelf } from './shelf.js';
import { hostRoom, joinRoom } from './net.js';

const $ = id => document.getElementById(id);
const touch = matchMedia('(pointer: coarse)').matches;
const PLAYER_COLORS = ['#ff5a3c', '#3cb4ff', '#6be05a', '#ffd23a', '#d46bff', '#ff8fc4'];

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !touch });
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.5 : 2));

// ---- 山の舞台 ----
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2b120b);
scene.fog = new THREE.Fog(0x2b120b, 26, 55);
scene.add(new THREE.HemisphereLight(0xfff0d8, 0x5a2a12, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 1.7);
sun.position.set(5, 10, 4);
scene.add(sun);

// チェック柄のテーブルクロス
const cloth = document.createElement('canvas');
cloth.width = cloth.height = 64;
const g2 = cloth.getContext('2d');
g2.fillStyle = '#8f2318'; g2.fillRect(0, 0, 64, 64);
g2.fillStyle = 'rgba(255,235,205,.22)'; g2.fillRect(0, 0, 32, 64); g2.fillRect(0, 0, 64, 32);
const clothTex = new THREE.CanvasTexture(cloth);
clothTex.wrapS = clothTex.wrapT = THREE.RepeatWrapping;
clothTex.repeat.set(30, 30);
clothTex.colorSpace = THREE.SRGBColorSpace;
const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ map: clothTex, roughness: 1 }));
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.05;
scene.add(floor);

// 激辛への矢印（麻辣の効果）と火柱（死神の効果）
const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.55, 4), new THREE.MeshBasicMaterial({ color: 0xd14bff, depthTest: false }));
arrow.geometry.rotateX(Math.PI / 2);
arrow.renderOrder = 10;
arrow.visible = false;
scene.add(arrow);
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 14, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xff2200, transparent: true, opacity: 0.45, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
pillar.visible = false;
scene.add(pillar);

const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 120);
const view = { yaw: 0.6, pitch: 0.82, dist: 14 };
let shake = 0;

const shelf = new Shelf();
const raycaster = new THREE.Raycaster();

// ---- 状態 ----
let mode = 'title';          // title / play / shelf
let shelfFrom = 'title';
let pile = null;
let round = null;            // { seed, size, types, ops, found }
let net = null;
let players = [];            // { id, name, color, score }
let myId = 'me';
const cursors = new Map();   // ほかの人の指している場所
let aim = null;              // 自分が指している山の上の点
let xrayUntil = 0, pillarUntil = 0, nextPillar = 0;
const cooldown = { boom: 0, xray: 0 };

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  shelf.resize(w, h);
}
addEventListener('resize', resize);
resize();

// 縦長の画面では引いて、山全体が入るようにする
function fitDistance() {
  const r = pile.radius + 1.6;
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  return Math.min(34, r / (tan * Math.min(1, camera.aspect * 1.15)));
}

function updateCamera() {
  const ty = pile ? pile.height * 0.25 : 1;
  const d = view.dist;
  camera.position.set(
    Math.sin(view.yaw) * Math.cos(view.pitch) * d,
    Math.sin(view.pitch) * d + ty,
    Math.cos(view.yaw) * Math.cos(view.pitch) * d,
  );
  if (shake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
  }
  camera.lookAt(0, ty, 0);
}

// ---- 画面の切り替え ----
function show(next) {
  mode = next;
  $('title').hidden = next !== 'title';
  $('hud').hidden = next !== 'play';
  $('shelf').hidden = next !== 'shelf';
  $('found').hidden = true;
  if (next === 'shelf') shelf.refresh();
  if (next === 'play') renderHud();
}

let toastTimer;
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}

// ---- 山づくり ----
function pickType(luck) {
  const boost = has('gold') ? 3 : 1;
  const weights = SPICY.map(s => (s.rare === 'ノーマル' ? s.weight : s.weight * luck * boost));
  let r = Math.random() * weights.reduce((a, b) => a + b, 0);
  return SPICY[weights.findIndex(w => (r -= w) < 0)] ?? SPICY[0];
}

function newRound(sizeKey) {
  const size = SIZES[sizeKey];
  return {
    seed: Math.floor(Math.random() * 2 ** 31),
    size: sizeKey,
    types: Array.from({ length: size.targets }, () => pickType(size.luck).id),
    ops: [],
  };
}

function loadRound(data) {
  pile?.dispose();
  round = { ...data, ops: [], found: 0 };
  pile = new Pile(scene, SIZES[data.size], data.types.map(byId), data.seed, touch);
  data.ops.forEach(op => applyOp(op, true));
  view.dist = fitDistance();
  view.pitch = 0.82;
  aim = null;
  xrayUntil = pillarUntil = 0;
  nextPillar = 6;
  pillar.visible = arrow.visible = false;
  cooldown.boom = cooldown.xray = 0;
  show('play');
  renderPlayers();
}

// 操作を1つ山に反映する。replay は途中参加の人の追いつき用
function applyOp(op, replay = false) {
  round.ops.push(op);
  if (op.t === 'dig') {
    const n = pile.dig(new THREE.Vector3(op.x, op.y, op.z), op.b, op.d, op.p);
    if (!replay && n) (op.boom ? sfx.boom() : sfx.crunch());
  } else if (op.t === 'take') {
    const target = pile.targets.find(t => t.id === op.i);
    if (!target) return;
    pile.take(target);
    round.found++;
    if (replay) return;
    const p = players.find(x => x.id === op.by);
    if (p) p.score++;
    if (op.by === myId) celebrate(target.type);
    else {
      toast(`${p?.name ?? 'だれか'} が ${target.type.name} を見つけた！`);
      sfx.found();
    }
    renderPlayers();
    renderHud();
  }
}

// 操作を出す。ホストは順番を決めて全員に配り、参加者はホストに頼む
function act(op) {
  op.by = myId;
  if (!net) applyOp(op);
  else if (net.host) { applyOp(op); net.broadcast({ t: 'op', op }); }
  else net.send({ t: 'op', op });
}

function takeAllowed(op) {
  const target = pile.targets.find(t => t.id === op.i);
  return !!target && pile.isExposed(target);
}

const round3 = v => Math.round(v * 1000) / 1000;
function digOp(point, brush, depth, power = 1, boom = false) {
  return { t: 'dig', x: round3(point.x), y: round3(point.y), z: round3(point.z), b: brush, d: depth, p: power, boom };
}

function dig(point) {
  const brush = has('habanero') ? 3 : 2;
  const depth = has('bluefire') ? 9 : 5;
  act(digOp(point, brush, depth));
  if (has('sansho') && Math.random() < 0.25) {
    const p = point.clone();
    p.x += (Math.random() - 0.5) * 3;
    p.z += (Math.random() - 0.5) * 3;
    act(digOp(p, 2, depth, 0.8));
    toast('⚡ しびれ連鎖！');
  }
}

function celebrate(type) {
  save.count[type.id] = (save.count[type.id] || 0) + 1;
  // 棚に空きがあって、まだ飾っていない種類なら自動で飾る
  const empty = save.slots.indexOf(null);
  const auto = empty >= 0 && !has(type.id);
  if (auto) save.slots[empty] = type.id;
  store();
  sfx.found();
  shake = 0.5;
  $('burn').classList.remove('on');
  void $('burn').offsetWidth;
  $('burn').classList.add('on');
  const color = '#' + new THREE.Color(type.glow ?? type.color).getHexString();
  $('foundRare').textContent = type.rare;
  $('foundName').textContent = type.name;
  $('foundName').style.color = color;
  $('foundHeat').textContent = '辛さ ' + '🔥'.repeat(Math.max(1, Math.round(type.heat / 20)));
  $('foundDesc').textContent = type.desc;
  $('foundFx').textContent = `${type.fx}${auto ? '（棚に飾ったので効果発動中）' : has(type.id) ? '（効果発動中）' : '（棚に飾ると発動）'}`;
  $('found').hidden = false;
}

function renderHud() {
  if (!pile) return;
  const left = pile.targets.length;
  $('status').textContent = left ? `残りの激辛 ${left} 枚` : '全部見つけた！';
  const canNext = !left && (!net || net.host);
  $('next').hidden = !canNext;
  $('waitHost').hidden = !(!left && net && !net.host);
  $('skillBoom').hidden = !has('jolokia') || !left;
  $('skillXray').hidden = !has('wasabi') || !left;
  const fx = $('effects');
  fx.textContent = '';
  for (const s of SPICY) if (has(s.id)) {
    const span = document.createElement('span');
    span.textContent = '🌶 ' + s.fx.split('：')[0];
    fx.append(span);
  }
}

function renderPlayers() {
  const box = $('players');
  box.textContent = '';
  box.hidden = !net;
  if (!net) return;
  const code = document.createElement('button');
  code.textContent = `部屋 ${net.code} 📋`;
  code.onclick = () => {
    const url = `${location.origin}${location.pathname}?room=${net.code}`;
    navigator.clipboard?.writeText(url).then(() => toast('招待リンクをコピーしました'), () => toast(url));
  };
  box.append(code);
  for (const p of players) {
    const row = document.createElement('span');
    row.style.borderColor = p.color;
    row.textContent = `${p.name}${p.id === myId ? '（あなた）' : ''}  ${p.score}`;
    box.append(row);
  }
}

// ---- マルチプレイ ----
const cleanName = n => String(n ?? '').trim().slice(0, 10) || 'ななし';
const myName = () => cleanName($('name').value);

function setCursor(id, msg) {
  let c = cursors.get(id);
  if (!c) {
    const color = players.find(p => p.id === id)?.color ?? '#fff';
    c = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 8, 28), new THREE.MeshBasicMaterial({ color, depthTest: false }));
    c.rotation.x = Math.PI / 2;
    c.renderOrder = 9;
    scene.add(c);
    cursors.set(id, c);
  }
  c.position.set(msg.x, msg.y + 0.15, msg.z);
  c.userData.until = performance.now() + 2500;
}

function dropCursor(id) {
  const c = cursors.get(id);
  if (!c) return;
  c.removeFromParent();
  c.geometry.dispose();
  c.material.dispose();
  cursors.delete(id);
}

const finite = (...v) => v.every(Number.isFinite);
// 参加者から届いた操作は、ホストが中身を確かめてから使う
function checkOp(op, by) {
  if (op?.t === 'dig' && finite(op.x, op.y, op.z, op.b, op.d, op.p)) {
    return { ...digOp(op, Math.min(6, Math.max(1, op.b | 0)), Math.min(30, Math.max(1, op.d | 0)), Math.min(2, op.p), !!op.boom), by };
  }
  if (op?.t === 'take' && Number.isInteger(op.i) && takeAllowed(op)) return { t: 'take', i: op.i, by };
  return null;
}

const hostHandlers = {
  onData(id, msg) {
    if (msg?.t === 'hello' && !players.some(p => p.id === id)) {
      const color = PLAYER_COLORS.find(c => !players.some(p => p.color === c)) ?? '#fff';
      players.push({ id, name: cleanName(msg.name), color, score: 0 });
      net.send(id, { t: 'init', you: id, players, round: { seed: round.seed, size: round.size, types: round.types, ops: round.ops } });
      net.broadcast({ t: 'players', players }, id);
      toast(`${cleanName(msg.name)} が参加しました`);
      renderPlayers();
    } else if (!players.some(p => p.id === id)) return;
    else if (msg?.t === 'op') {
      const op = checkOp(msg.op, id);
      if (op) { applyOp(op); net.broadcast({ t: 'op', op }); }
    } else if (msg?.t === 'cur' && finite(msg.x, msg.y, msg.z)) {
      setCursor(id, msg);
      net.broadcast({ t: 'cur', id, x: msg.x, y: msg.y, z: msg.z }, id);
    }
  },
  onLeave(id) {
    const p = players.find(x => x.id === id);
    if (!p) return;
    players = players.filter(x => x !== p);
    dropCursor(id);
    net.broadcast({ t: 'players', players, left: id });
    toast(`${p.name} が退出しました`);
    renderPlayers();
  },
};

const guestHandlers = {
  onData(msg) {
    if (msg.t === 'full') { leaveRoom(); netMessage('部屋が満員です'); }
    else if (msg.t === 'init') {
      myId = msg.you;
      players = msg.players;
      loadRound(msg.round);
    } else if (msg.t === 'players') {
      players = msg.players;
      if (msg.left) dropCursor(msg.left);
      renderPlayers();
    } else if (!pile) return;
    else if (msg.t === 'op') applyOp(msg.op);
    else if (msg.t === 'cur') setCursor(msg.id, msg);
  },
  onClose() {
    leaveRoom();
    netMessage('ホストとの接続が切れました');
  },
};

function netMessage(text) { $('netMsg').textContent = text; }

function leaveRoom() {
  net?.close();
  net = null;
  players = [];
  myId = 'me';
  for (const id of [...cursors.keys()]) dropCursor(id);
  pile?.dispose();
  pile = null;
  renderPlayers();
  show('title');
}

let connecting = false;
async function connect(asHost, sizeKey) {
  if (connecting) return;
  connecting = true;
  netMessage('接続中…');
  save.name = myName();
  store();
  try {
    if (asHost) {
      net = await hostRoom(hostHandlers);
      players = [{ id: myId, name: myName(), color: PLAYER_COLORS[0], score: 0 }];
      loadRound(newRound(sizeKey));
      toast(`部屋コード ${net.code}。上のボタンで招待リンクをコピーできます`);
    } else {
      const code = $('code').value.trim().toUpperCase();
      if (code.length !== 5) throw new Error('部屋コード（5文字）を入れてください');
      net = await joinRoom(code, guestHandlers);
      net.send({ t: 'hello', name: myName() });
    }
    netMessage('');
  } catch (e) {
    console.warn(e);
    netMessage(e.type === 'peer-unavailable' ? 'その部屋は見つかりません' : e.message || '接続できませんでした');
  }
  connecting = false;
}

// ---- 入力 ----
const pointers = new Map();
let gesture = null;       // 'dig' / 'rotate' / 'pinch'
let lastDig = 0, lastSent = 0, pinch = null;

function setRay(e, cam = camera) {
  raycaster.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: -(e.clientY / innerHeight) * 2 + 1 }, cam);
}

function pointAt(e) {
  setRay(e);
  return pile.raycast(raycaster.ray);
}

function setAim(hit) {
  aim = hit ? hit.point.clone() : null;
  const now = performance.now();
  if (aim && net && now - lastSent > 100) {
    lastSent = now;
    const msg = { t: 'cur', x: round3(aim.x), y: round3(aim.y), z: round3(aim.z) };
    if (net.host) net.broadcast({ ...msg, id: myId });
    else net.send(msg);
  }
}

// 激辛が見えている所を押したら獲得、それ以外はかき分ける
function press(hit, fresh) {
  const target = pile.exposedTarget(hit.cell);
  if (target) {
    if (fresh) { act({ t: 'take', i: target.id }); gesture = null; }
    return;
  }
  dig(hit.point);
  lastDig = performance.now();
}

const canvas = $('view');
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (mode === 'shelf') { setRay(e, shelf.camera); shelf.click(raycaster); return; }
  if (mode !== 'play' || !pile) return;
  if (pointers.size === 2) { gesture = 'pinch'; pinch = null; aim = null; return; }
  if (pointers.size > 2) return;
  const hit = e.button === 2 ? null : pointAt(e);
  gesture = hit ? 'dig' : 'rotate';
  if (hit) { setAim(hit); press(hit, true); }
});

canvas.addEventListener('pointermove', e => {
  const prev = pointers.get(e.pointerId);
  if (mode !== 'play' || !pile) return;
  if (!prev) {                         // マウスを乗せただけのときもセンサーは働く
    if (e.pointerType === 'mouse') setAim(pointAt(e));
    return;
  }
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  prev.x = e.clientX; prev.y = e.clientY;
  if (gesture === 'rotate') rotate(dx, dy);
  else if (gesture === 'pinch' && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const now = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (pinch) {
      zoom(pinch.d / Math.max(1, now.d));
      rotate(now.x - pinch.x, now.y - pinch.y);
    }
    pinch = now;
  } else if (gesture === 'dig') {
    const hit = pointAt(e);
    setAim(hit);
    if (hit && performance.now() - lastDig > 90) press(hit, false);
  }
});

function release(e) {
  pointers.delete(e.pointerId);
  if (!pointers.size) gesture = null;
  else if (gesture === 'pinch') gesture = 'none';   // 2本指の片方を離しても掘らない
}
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
canvas.addEventListener('contextmenu', e => e.preventDefault());

function rotate(dx, dy) {
  view.yaw -= dx * 0.007;
  view.pitch = Math.min(1.45, Math.max(0.28, view.pitch + dy * 0.005));
}
function zoom(f) { view.dist = Math.min(40, Math.max(5, view.dist * f)); }
canvas.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'play') zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
addEventListener('keydown', e => {
  if (mode !== 'play' || e.target.tagName === 'INPUT') return;
  if (e.key === 'a' || e.key === 'ArrowLeft') view.yaw -= 0.3;
  if (e.key === 'd' || e.key === 'ArrowRight') view.yaw += 0.3;
});

// ---- ボタン ----
for (const b of document.querySelectorAll('[data-size]')) {
  b.onclick = () => {
    const key = b.dataset.size;
    if ($('multi').checked) connect(true, key);
    else loadRound(newRound(key));
  };
}
$('multi').onchange = () => { $('multiBox').hidden = !$('multi').checked; netMessage(''); };
$('join').onclick = () => connect(false);
$('next').onclick = () => {
  const data = newRound(round.size);
  loadRound(data);
  net?.broadcast({ t: 'init', you: null, players, round: data });
};
$('back').onclick = () => leaveRoom();
$('toShelf').onclick = () => { shelfFrom = 'title'; show('shelf'); };
$('shelfBack').onclick = () => show(shelfFrom === 'play' && pile ? 'play' : 'title');
$('hudShelf').onclick = () => { shelfFrom = 'play'; show('shelf'); };
$('foundNext').onclick = () => { $('found').hidden = true; };
$('foundShelf').onclick = () => { shelfFrom = 'play'; show('shelf'); };
$('rotL').onclick = () => { view.yaw -= 0.5; };
$('rotR').onclick = () => { view.yaw += 0.5; };
const muteLabel = () => { $('mute').textContent = save.mute ? '🔇' : '🔊'; };
$('mute').onclick = () => { save.mute = !save.mute; store(); muteLabel(); };

$('skillBoom').onclick = () => {
  if (cooldown.boom > 0 || !pile.targets.length) return;
  cooldown.boom = 25;
  shake = 0.7;
  const p = aim ?? new THREE.Vector3((Math.random() - 0.5) * pile.radius, pile.height * 0.5, (Math.random() - 0.5) * pile.radius);
  act(digOp(p, 5, 16, 1.6, true));
};
$('skillXray').onclick = () => {
  if (cooldown.xray > 0 || !pile.targets.length) return;
  cooldown.xray = 30;
  xrayUntil = 1.8;
  pile.setXray(true);
  sfx.skill();
};

// ---- 毎フレーム ----
function nearest(p) {
  let best = null, d = Infinity;
  for (const t of pile.targets) {
    const dd = t.chip.pos.distanceTo(p);
    if (dd < d) { d = dd; best = t; }
  }
  return best && { target: best, d };
}

function updateSensor(time) {
  const n = aim && nearest(aim);
  arrow.visible = false;
  if (!n) {
    $('sensorBar').style.width = '0';
    $('sensorText').textContent = pile.targets.length ? (touch ? 'ポテチに指を当てて辛さを探ろう' : 'ポテチの上にカーソルを乗せて辛さを探ろう') : '🎉 この山の激辛は食べ尽くした';
    return;
  }
  const temp = Math.max(0, Math.min(1, 1 - n.d / (pile.radius * 1.25)));
  const label = temp > 0.86 ? '🔥🔥 激アツ！！' : temp > 0.7 ? '🔥 熱い！' : temp > 0.52 ? 'あったかい' : temp > 0.32 ? 'ぬるい' : '冷たい…';
  $('sensorText').textContent = label + (has('aotou') ? `　あと ${Math.round(n.d * 10)} cm` : '');
  $('sensorBar').style.width = `${Math.round(temp * 100)}%`;
  if (has('mala')) {
    const to = n.target.chip.pos;
    const dir = new THREE.Vector3(to.x - aim.x, 0, to.z - aim.z);
    if (dir.length() > 0.4) {
      dir.normalize();
      arrow.position.copy(aim).addScaledVector(dir, 0.75);
      arrow.position.y += 0.45 + Math.sin(time * 6) * 0.05;
      arrow.lookAt(arrow.position.clone().add(dir));
      arrow.visible = true;
    }
  }
}

const clock = new THREE.Clock();
let time = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  time += dt;
  if (mode === 'shelf') {
    shelf.update(time);
    renderer.render(shelf.scene, shelf.camera);
    return;
  }
  shake *= Math.pow(0.02, dt);
  if (pile) {
    pile.update(dt, time);
    if (xrayUntil > 0 && (xrayUntil -= dt) <= 0) pile.setXray(false);
    for (const key of ['boom', 'xray']) {
      cooldown[key] = Math.max(0, cooldown[key] - dt);
      const btn = $(key === 'boom' ? 'skillBoom' : 'skillXray');
      btn.querySelector('i').style.width = `${(cooldown[key] / (key === 'boom' ? 25 : 30)) * 100}%`;
    }
    if (has('reaper') && pile.targets.length && (nextPillar -= dt) <= 0) {
      nextPillar = 12;
      pillarUntil = 0.9;
      const t = pile.targets[Math.floor(Math.random() * pile.targets.length)];
      pillar.position.set(t.chip.pos.x, 7, t.chip.pos.z);
    }
    pillar.visible = (pillarUntil -= dt) > 0;
    updateSensor(time);
  } else {
    view.yaw += dt * 0.1;
  }
  const now = performance.now();
  for (const c of cursors.values()) c.visible = c.userData.until > now;
  updateCamera();
  renderer.render(scene, camera);
});

// ---- 起動 ----
$('ver').textContent = VERSION;
$('name').value = save.name ?? '';
muteLabel();
const invited = new URLSearchParams(location.search).get('room');
if (invited) {
  $('multi').checked = true;
  $('multiBox').hidden = false;
  $('code').value = invited.toUpperCase().slice(0, 5);
  netMessage('名前を入れて「参加する」を押してください');
}

// 動作確認用（localhost のときだけ）
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  window.__game = { get pile() { return pile; }, get net() { return net; }, get players() { return players; }, act, camera, view, save };
}
