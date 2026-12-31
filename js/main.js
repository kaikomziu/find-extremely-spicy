import * as THREE from 'three';
import { VERSION, TECH, MACHINES, byId } from './data.js';
import { save, store } from './save.js';
import { sfx } from './audio.js';
import { Sim, cellAt, cellX, cellZ, ROOM, LAYER } from './sim.js';
import { buildWorld, SHELF_POS } from './view/world.js';
import { PileView } from './view/pileview.js';
import { MachineView, buildModel } from './view/machines.js';
import { makeHands, Others } from './view/actors.js';
import { buildUnder } from './view/under.js';
import { buildBoss } from './view/bossview.js';
import { office, resetOffice, officeTab } from './endui.js';
import { TANKS } from './endgame.js';
import { UNDER_Y, HATCH, EXIT, walkable, objective, memoText, spots, dropCore } from './quest.js';
import { oddById, BADGES } from './collect.js';
import { legendById } from './legend.js';
import { drawUpgrades, resetUpgrades } from './upgradeui.js';
$('upBtn').onclick = () => openPanel('upgrade');
import { drawOdd, drawBadges, drawProgress, bookTab, oddPop } from './collectui.js';
import { $, toast, hud, buildBar, techTree, resetTree, collection, foundCard, yen } from './ui.js';
import { hostRoom, joinRoom, probeRooms, PUBLIC_ROOMS, MAX_PLAYERS } from './net.js';
import { MOUNTAINS, RELICS, exposedItem, dynamiteCost } from './dig.js';
import { buildVenture } from './view/ventureview.js';
import { GEAR, HAZARDS, gearOf } from './venture.js';
import { drawForge, drawDaily, drawLegend, recordDaily } from './ventureui.js';
import { buildStory } from './view/storyview.js';
import { storySpots } from './story.js';
import { initStory, resetStory, showStory, updateStory, showChoice } from './storyui.js';
import { initGuide, enterGuide, updateGuide, guideMenu } from './guide.js';

const SAVE_KEY = 'find-spicy-factory';
const PUBLIC_KEY = 'find-spicy-public';       // おまかせ部屋の工場は、自分の工場とは別に保存する
let publicRoom = false;
const PLAYER_COLORS = ['#ff5a3c', '#3cb4ff', '#6be05a', '#ffd23a', '#d46bff', '#ff8fc4'];
const touch = matchMedia('(pointer: coarse)').matches;
const canvas = $('view');

// ---- 描画の準備 ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !touch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, touch ? 1.3 : 1.75));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = !touch;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;        // 影は3コマに1回だけ描き直す

const world = buildWorld(renderer, touch);
const scene = world.scene;
// 地上の物をまとめて、地下にいる間は丸ごと描かない（太陽と空の光は残す）
const surface = new THREE.Group();
for (const o of [...scene.children]) if (!o.isDirectionalLight && !o.isHemisphereLight) surface.add(o);
scene.add(surface);
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 90);
camera.rotation.order = 'YXZ';
scene.add(camera);
const hands = makeHands(camera);
const handRoot = camera.children[0];
const pileView = new PileView(surface, touch);
const machineView = new MachineView(surface);
const others = new Others(scene);
const under = buildUnder(scene, touch, surface);
camera.add(under.held);
const bossView = buildBoss(surface);
const storyProps = buildStory(surface);
const ventProps = buildVenture(scene, surface, camera);
// 棚の飾りと研究所の味、どちらかにあれば効果が出る
const fxOn = id => sim.hasFx(id) || (id === 'mala' && !!sim.lv('radar'));   // 全域レーダーは矢印がいつも出る
under.held.position.set(0, -0.22, -0.55);

const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 4), new THREE.MeshBasicMaterial({ color: 0xd14bff, depthTest: false }));
arrow.geometry.rotateX(Math.PI / 2);
arrow.renderOrder = 30;
scene.add(arrow);
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 12, 10, 1, true),
  new THREE.MeshBasicMaterial({ color: 0xff2200, transparent: true, opacity: 0.4, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
scene.add(pillar);
pillar.visible = arrow.visible = false;

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 80 : 70;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

// ---- 状態 ----
let sim = new Sim();          // タイトルの背景にも使う
let playing = false;
let net = null;
let myId = 'me';
let roster = [];              // { id, name, color, x, y, z, yaw }
const pos = new THREE.Vector3(0, 0, 7);
let yaw = 0, pitch = -0.12;
let build = null;             // 建てようとしている機械の種類
let buildDir = 0;
let buildList = [];
let barKey = '';
let ghost = null;
let aim = { pile: null, tile: null, spicy: null, shelf: false, spot: null, story: null, item: null };
let holding = false;
let below = false;            // 地下にいるか
let milkAt = 0;               // 次に牛乳を投げられる時刻
let lastTile = null;
let shake = 0, pillarTimer = 8, pillarLeft = 0, xrayLeft = 0, probeLeft = 0, probeWait = 0;
const sent = { pos: 0, state: 0, pileVersion: -1, queue: [] };
let lastSave = 0;

const me = () => sim.player(myId);
const isGuest = () => net && !net.host;
const cleanName = n => String(n ?? '').trim().slice(0, 10) || 'ななし';

// 操作はここを通る。参加者はホストに頼み、ほかは自分で進める
function cmd(c) {
  if (isGuest()) net.send({ t: 'cmd', c });
  else sim.command(myId, c);
}

// ---- 保存 ----
const hasSave = () => !!localStorage.getItem(SAVE_KEY);
// 保存する中身。手に持っているポテチも残す
const snapshot = () => ({ ...sim.serialize(), held: { carry: me().carry, value: me().value } });
function saveFactory() {
  if (!playing || isGuest()) return;
  try {
    localStorage.setItem(publicRoom ? PUBLIC_KEY : SAVE_KEY, JSON.stringify(snapshot()));
    // 自分の工場の棚の並びは、次の新しい工場にも引き継ぐ
    if (!publicRoom) { save.slots = [...sim.slots]; save.stand = sim.stand; store(); }
  }
  catch (e) { console.warn('工場を保存できませんでした', e); }
}
function loadFactory() {
  const text = localStorage.getItem(publicRoom ? PUBLIC_KEY : SAVE_KEY);
  if (!text) return withMyShelf(new Sim());
  try {
    const data = JSON.parse(text);
    const loaded = new Sim(data);
    if (!data.slots) withMyShelf(loaded);      // 前の版の保存は、自分の棚を引き継ぐ
    loaded.quest.holder = null;           // 脱出の途中で閉じたら、始祖は台座に戻る
    loaded.end.boss.active = false;
    if (data.held) Object.assign(loaded.player(myId), data.held);
    return loaded;
  }
  catch (e) { console.warn('保存データを読めませんでした', e); return withMyShelf(new Sim()); }
}
function withMyShelf(s) {
  s.slots = save.slots.map(id => (byId(id) ? id : null));
  s.stand = save.stand;
  for (const [id, n] of Object.entries(save.count)) s.col[id] = n;
  return s;
}
// タブを閉じるときは、相手にすぐ分かるように切る
addEventListener('pagehide', () => { saveFactory(); net?.close(); });
document.addEventListener('visibilitychange', saveFactory);

// ---- 画面 ----
const panels = ['tech', 'shelf', 'menu', 'found', 'memo', 'ending', 'office', 'rooms', 'guide', 'story', 'mountain', 'forge', 'daily', 'legend', 'upgrade'];
const panelOpen = () => panels.some(id => !$(id).hidden);
function openPanel(id) {
  closePanels();
  $(id).hidden = false;
  holding = false;
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  if (id === 'tech') { resetTree(); techTree(sim, buyTech); }
  if (id === 'upgrade') { resetUpgrades(); drawUpgrades(sim, cmd); }
  if (id === 'shelf') { bookTab('spicy'); drawShelf(); }
  if (id === 'office') { resetOffice(); drawOffice(); }
  if (id === 'menu') {
    $('roomRow').hidden = !net;
    if (net) $('roomCode').textContent = `部屋 ${net.code}（招待リンクをコピー）`;
  }
}
function closePanels() { for (const id of panels) $(id).hidden = true; }
const buyTech = id => cmd({ c: 'buy', id });
let shelfKey = '';
const bookKey = () => JSON.stringify([sim.slots, sim.col, sim.stand, sim.relics, sim.vent.fossils, sim.odd, sim.badges]);
for (const b of $('bookTabs').children) b.onclick = () => bookTab(b.dataset.tab);
$('bookBtn').onclick = () => openPanel('shelf');
function drawShelf() {
  shelfKey = bookKey();
  collection(sim, cmd);
  drawOdd(sim);
  drawBadges(sim);
  drawProgress(sim);
}
const drawOffice = () => office(sim, Object.keys(sim.col), c => cmd({ c: 'end', ...c }), () => startBoss());

// 建築バーは中身が変わったときだけ作り直す（毎回作り直すとタップが効かなくなる）
function refreshBar() {
  const k = build + Object.keys(sim.tech).join();
  if (k === barKey) return;
  barKey = k;
  buildList = buildBar(sim, build, setBuild);
}

function setBuild(type) {
  if (!type && removing) setRemoving(false);
  build = type;
  if (ghost) { scene.remove(ghost); ghost = null; }
  lastTile = null;
  $('buildBar').hidden = !type;
  $('buildTools').hidden = !type;
  barKey = '';
  if (type) {
    ghost = buildModel(type, true);
    scene.add(ghost);
    refreshBar();
  }
}
const toggleBuild = () => {
  if (below) return;
  if (build) setBuild(null);
  else if (sim.lv('belt')) setBuild('belt');
  else toast('先に技術ツリーで「コンベア図面」を取ろう');
};

function rememberBadges(badges) {
  Object.assign((save.badges ??= {}), badges);
  store();
}
function enter() {
  playing = true;
  $('title').hidden = true;
  $('hud').hidden = false;
  closePanels();
  setBuild(null);
  below = false;
  pos.set((Math.random() - 0.5) * (net ? 3 : 0), 0, 7);
  yaw = 0; pitch = -0.12;
  resetViews();
  // 前の工場で取った実績は、新しい工場でも取得済みにする（賞金は1回だけ）
  if (!isGuest()) rememberBadges(sim.badges);
  cmd({ c: 'bring', col: save.count, badges: isGuest() ? undefined : save.badges });
  enterGuide(sim);
  resetStory();
  $('inviteBtn').hidden = !net;
  if (!touch) lock();
}

function resetViews() {
  pileView.version = machineView.version = -1;
  pileView.last.fill(-1);
  pileView.syncSpicy({ spicy: [] }, 0, false);      // 前の工場の激辛の見た目を残さない
  pileView.syncItems({ buried: [], relics: {} }, 0, false);
  pileView.key = null;
  sent.pileVersion = -1;
  sent.queue = [];
}

function leave(message) {
  saveFactory();
  net?.close();
  net = null;
  publicRoom = false;
  heard.clear();
  playing = false;
  below = false;
  myId = 'me';
  roster = [];
  sim = new Sim();
  resetViews();
  closePanels();
  setBuild(null);
  $('hud').hidden = true;
  $('title').hidden = false;
  $('cont').hidden = !hasSave();
  $('netMsg').textContent = message ?? '';
  if (document.pointerLockElement) document.exitPointerLock();
}

// ---- 出来事 ----
function onEvent(e) {
  if (e.e === 'story') { sfx.found(); if (e.reward) toast(`📖 章が進んだ！ +${yen(e.reward)}`); return; }
  if (e.e === 'harvest') return harvested(e);
  if (e.e === 'trophy') return trophy(e);
  const mine = e.to === undefined || e.to === myId;
  if (e.e === 'relic' || e.e === 'chest') return digEvent(e, e.by === myId);
  if (e.e === 'v') return ventEvent(e);
  if (e.e === 'up') { sfx.skill(); toast(`${e.name} Lv${e.level}`); return; }
  if (e.e === 'odd') return oddEvent(e);
  if (e.e === 'badge') { const b = BADGES.find(x => x.id === e.id); if (!isGuest()) rememberBadges({ [e.id]: true }); sfx.skill(); toast(`🏅 実績「${b.name}」 +${yen(b.reward)}`); return; }
  if (e.e === 'dailyEnd') { sfx.found(); toast(`📅 今日の山 終了！ ${recordDaily(e, myId, roster)}　${e.money ? `報酬 +${yen(e.money)}` : save.daily?.[e.date] ? '（報酬は1日1回）' : ''}`); return; }
  if (e.e === 'trap' || e.e === 'slide') return digEvent(e, mine);
  if (e.e === 'grab' && mine) { sfx.crunch(); hands.swing(); }
  else if (e.e === 'sell' && mine) { sfx.coin(); toast(`出荷 +${yen(e.money)}`); }
  else if (e.e === 'full' && mine) toast('もう持てない！ 出荷口へ運ぼう');
  else if (e.e === 'place' && mine) sfx.place();
  else if (e.e === 'buy') { sfx.skill(); toast(`技術解禁：${e.name}${e.level > 1 ? ` Lv${e.level}` : ''}`); }
  else if (e.e === 'boom') { sfx.boom(); shake = 0.3; }
  else if (e.e === 'next') { toast(sim.depth ? `⛏ 地下${sim.depth}層に着いた：${MOUNTAINS[sim.mountain].name}` : `🚚 ${MOUNTAINS[sim.mountain].name}が搬入された！`); sfx.boom(); }
  else if (e.e === 'lost') toast(e.gen ? `😱 ${byId(e.type).name}が発電機に入りかけた！山に戻って隠れた（スキャナーで防げる）` : `😱 ${byId(e.type).name}を出荷してしまった！山に戻って隠れた（スキャナーで防げる）`);
  else if (e.e === 'found') found(byId(e.type), e.by);
  else if (e.e === 'q') toast(e.text);
  else if (e.e === 'qs') questSound(e.kind);
  else if (e.e === 'hatch') { toast('🕳 山の底から、古い鉄の扉が現れた…！'); sfx.boom(); shake = 0.3; }
  else if (e.e === 'ending') ending();
  else if (e.e === 'order') { sfx.coin(); toast(`📦 ${e.client}の注文を達成！ +${yen(e.reward)}・評判 +${e.fame}`); }
  else if (e.e === 'rank') { sfx.found(); toast(`⭐ 工場の評判が「${e.name}」になった！`); }
  else if (e.e === 'recipe') { sfx.skill(); toast(`🧪 新しい味「${e.name}」が完成した！`); }
  else if (e.e === 'boss') bossEvent(e);
}

function found(type, by) {
  sfx.found();
  // みんなで見つけたことにして、全員の図鑑に残す（棚は工場の中身が飾る）
  save.count[type.id] = (save.count[type.id] || 0) + 1;
  store();
  if (by !== myId && by !== null) {
    toast(`${roster.find(p => p.id === by)?.name ?? 'だれか'} が ${type.name} を見つけた！`);
    return;
  }
  $('burn').classList.remove('on');
  void $('burn').offsetWidth;
  $('burn').classList.add('on');
  // スキャナーの回収は作業の邪魔をしないように小さく知らせる
  if (by === null) { toast(`📡 スキャナーが ${type.name} を回収した！`); return; }
  openPanel('found');
  foundCard(type, sim.slots.includes(type.id) ? '（棚に飾ってあるので効果発動中）' : '（棚に飾ると発動）');
}

// ---- 暴走ポテチ ----
// 畑の収穫と品評会の受賞
function harvested(e) {
  sfx.found();
  save.count[e.type] = (save.count[e.type] || 0) + e.n;
  store();
  toast(`🌶 ${byId(e.type).name} を収穫した！${e.n > 1 ? `（${e.n}枚）` : ''}`);
}
function trophy(e) {
  sfx.found();
  toast(`🏅 ${e.name}の賞を受賞！ +${yen(e.reward)}`);
  if (!e.all) return;
  openPanel('memo');
  $('memoTitle').textContent = '👑 激辛王';
  $('memoText').textContent = '5人の審査員すべてが、この工場を認めた。\nここは、世界でいちばん辛いポテチ工場だ。\n\n制作：かるわか ／ AI（Claude Code）で作成';
}
function bossEvent(e) {
  if (e.kind === 'start') { shake = 0.5; sfx.boom(); toast('👹 始祖が目を覚ました！ 掴むボタンを押し続けて牛乳を投げろ'); }
  else if (e.kind === 'lose') { toast('時間切れ…始祖は眠りに戻った'); }
  else { sfx.found(); shake = 0.6; toast(`🏆 暴走ポテチ Lv${e.level} を鎮めた！ +${yen(e.reward)}`); }
}
const nearTank = () => sim.vent.hazard === 'heat' && !below && TANKS.some(t => Math.hypot(pos.x - t.x, pos.z - t.z) < 2.2);
function throwMilk() {
  const now = performance.now();
  if (now < milkAt) return;
  milkAt = now + 350;
  hands.swing();
  bossView.throwMilk(camera.position, new THREE.Vector3(sim.end.boss.x, 2, sim.end.boss.z));
  // 当たりは届くころに知らせる
  setTimeout(() => cmd({ c: 'end', a: 'hit' }), 250);
}
function startBoss() {
  if (!sim.quest.done || sim.vent.daily) return toast(sim.quest.done ? '挑戦中は始められない' : '結末のあとに挑める');
  if (sim.end.boss.active) return toast('戦っている最中！ 掴むボタンで牛乳を投げよう');
  closePanels();
  cmd({ c: 'end', a: 'boss' });
  if (!touch && playing) lock();
}
function openFarm() {
  if (!sim.quest.done) return;
  cmd({ c: 'end', a: 'open' });
  officeTab('farm');
  openPanel('office');
}

// ---- 地下 ----
function questSound(kind) {
  if (kind === 'fail') sfx.boom();
  else if (kind === 'alarm') { sfx.boom(); shake = 0.6; }
  else if (kind === 'pick') sfx.coin();
  else sfx.place();
}
const nearHatch = () => !below && sim.quest.open && sim.heightAt(HATCH.x, HATCH.z) < 0.05 && Math.hypot(pos.x - HATCH.x, pos.z - HATCH.z) < 2.4;
function goBelow(down) {
  below = down;
  setBuild(null);
  if (down) { pos.set(EXIT.x, UNDER_Y, EXIT.z - 1.8); yaw = 0; }
  else { pos.set(HATCH.x, 0, HATCH.z + 2.8); yaw = Math.PI; }
  pitch = -0.1;
  sfx.boom();
}
function interact(spot) {
  if (spot.memo !== undefined) {
    const [title, text] = memoText(sim.quest, spot.memo);
    $('memoTitle').textContent = title;
    $('memoText').textContent = text;
    openPanel('memo');
  } else if (spot.a === 'exit') {
    if (sim.quest.holder === myId) cmd({ c: 'q', a: 'exit' });
    goBelow(false);
  } else cmd({ c: 'q', a: spot.a, i: spot.i });
}
function ending() {
  if (below) goBelow(false);
  const t = sim.quest.clearTime;
  $('endStats').textContent = `クリア時間　${Math.floor(t / 3600)}時間${Math.floor((t % 3600) / 60)}分${t % 60}秒\n売った枚数　${sim.stats.sold.toLocaleString()}枚\n総売上　${yen(sim.stats.earned)}\n集めた激辛　${Object.keys(sim.col).length}種`;
  openPanel('ending');
  sfx.found();
}

// ---- 狙い ----
const raycaster = new THREE.Raycaster();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
function updateAim() {
  raycaster.setFromCamera({ x: 0, y: 0 }, camera);
  const ray = raycaster.ray;
  aim.spot = null;
  if (below) {
    aim.pile = aim.tile = aim.spicy = aim.item = aim.story = null;
    aim.shelf = false;
    let near = 0.7;
    for (const s of spots(sim.quest)) {
      const p = new THREE.Vector3(s.x, UNDER_Y + s.y, s.z);
      if (p.distanceTo(camera.position) > (s.far ?? 2.8)) continue;
      const d = ray.distanceToPoint(p);
      if (d < near) { near = d; aim.spot = s; }
    }
    return;
  }
  aim.pile = pileView.raycast(ray, sim.reach() + 0.8);
  const hit = ray.intersectPlane(floorPlane, new THREE.Vector3());
  aim.tile = hit && hit.distanceTo(ray.origin) < 9 ? { x: Math.floor(hit.x), z: Math.floor(hit.z) } : null;
  // 出ている激辛は、視線が近ければ拾える
  aim.spicy = null;
  let best = 0.35;
  for (const s of sim.spicy) {
    if (!sim.exposed(s)) continue;
    const p = new THREE.Vector3(cellX(s.cell), s.layer * LAYER + 0.3, cellZ(s.cell));
    if (p.distanceTo(camera.position) > sim.reach() + 0.8) continue;
    const d = ray.distanceToPoint(p);
    if (d < best) { best = d; aim.spicy = s; }
  }
  aim.item = null;
  let nearest = 0.35;
  for (const b of sim.buried) {
    if (b.kind === 'trap' || !exposedItem(sim, b)) continue;
    if (b.kind === 'giant') nearest = Math.max(nearest, 0.8);
    const p = new THREE.Vector3(cellX(b.cell), b.layer * LAYER + 0.3, cellZ(b.cell));
    if (p.distanceTo(camera.position) > sim.reach() + 0.8) continue;
    const d = ray.distanceToPoint(p);
    if (d < nearest) { nearest = d; aim.item = b; }
  }
  const toShelf = SHELF_POS.clone().sub(camera.position);
  aim.shelf = toShelf.length() < 3.2 && toShelf.normalize().dot(ray.direction) > 0.7;
  // 物語の仕掛け。近くて、そちらを向いているものを選ぶ
  aim.story = null;
  let close = 0.8;
  for (const s of storySpots(sim)) {
    const p = new THREE.Vector3(s.x, s.y, s.z);
    if (p.distanceTo(camera.position) > 3.4) continue;
    const d = ray.distanceToPoint(p);
    if (d < close) { close = d; aim.story = s; }
  }
}

function nearShipper() {
  if (below) return false;
  for (const m of sim.machines.values()) {
    if (m.type === 'shipper' && Math.hypot(m.x + 0.5 - pos.x, m.z + 0.5 - pos.z) < 1.7) return true;
  }
  return false;
}

// 左クリック（掴むボタン）を押している間
function act(first) {
  if (below) { if (first && aim.spot) interact(aim.spot); return; }
  if (aim.story) { if (first) storyUse(aim.story); return; }
  // ボス戦中は、押しているだけで牛乳が相手に飛ぶ
  if (sim.end.boss.active && !build) return throwMilk();
  if (build) return removing ? first && removeAim() : placeAim(first);
  if (sim.vent.hazard === 'heat' && me().water > 0) { if (first) cmd({ c: 'vent', a: 'splash' }); return; }
  if (aim.item?.kind === 'giant') return pullGiant();
  if (aim.spicy) { if (first) cmd({ c: 'pick', id: aim.spicy.id }); return; }
  if (aim.item) { if (first) cmd({ c: 'dig', id: aim.item.id }); return; }
  if (aim.shelf) { if (first) openPanel('shelf'); return; }
  if (aim.pile && me().wait <= 0) {
    cmd({ c: 'grab', cell: aim.pile.cell });
    if (isGuest()) me().wait = sim.grabDelay();
  } else if (first && !aim.pile) hands.swing();
}

// 建築。ベルトは押したまま視線を動かすと、なぞった向きに伸びる
function placeAim(first) {
  const t = aim.tile;
  if (!t) return;
  if (!first && (build !== 'belt' || (lastTile && lastTile.x === t.x && lastTile.z === t.z))) return;
  if (!first && lastTile) {
    const dx = t.x - lastTile.x, dz = t.z - lastTile.z;
    if (Math.abs(dx) + Math.abs(dz) !== 1) { lastTile = t; return; }
    buildDir = dx === 1 ? 1 : dx === -1 ? 3 : dz === 1 ? 2 : 0;
    // ひとつ前のベルトをこちら向きに直す
    if (sim.at(lastTile.x, lastTile.z)?.type === 'belt') cmd({ c: 'place', type: 'belt', ...lastTile, dir: buildDir });
  }
  const old = sim.at(t.x, t.z);
  if (!old || (old.type === 'belt' && build === 'belt')) {
    if (!old && sim.money < MACHINES[build].cost) { if (first) toast('お金が足りない'); }
    else if (!old && !sim.canPlace(build, t.x, t.z)) { if (first) toast('そこには建てられない'); }
    else cmd({ c: 'place', type: build, ...t, dir: buildDir });
  }
  lastTile = t;
}

// 撤去モード。ボタンで切り替えて、消したい機械を直接タップする
let removing = false;
function setRemoving(on) {
  removing = on;
  $('delBtn').classList.toggle('on', on);
  $('delBtn').textContent = on ? '🗑 撤去中' : '🗑 撤去';
  if (on) toast('消したい機械をタップ。もう一度ボタンを押すと戻る');
}
// 画面の触った所で、建てるか撤去する。機械には高さがあるので、少し上の面から順に探す
function tapBuild(x, y) {
  raycaster.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }, camera);
  const heights = removing ? [0.6, 0.3, 0.9, 0] : [0];
  for (const h of heights) {
    const hit = raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -h), new THREE.Vector3());
    if (!hit || hit.distanceTo(raycaster.ray.origin) > 12) continue;
    const tile = { x: Math.floor(hit.x), z: Math.floor(hit.z) };
    if (removing && !sim.at(tile.x, tile.z)) continue;
    aim.tile = tile;
    if (removing) removeAim();
    else { lastTile = null; placeAim(true); }
    return;
  }
  if (removing) toast('そこには機械がない');
}
function removeAim() {
  if (!aim.tile) return;
  const m = sim.at(aim.tile.x, aim.tile.z);
  if (m?.fixed) toast('最初の出荷口は撤去できない');
  else if (m) { cmd({ c: 'remove', ...aim.tile }); sfx.place(); }
}

function storyUse(s) {
  if (s.kind === 'choose') showChoice(() => openPanel('story'));
  else cmd({ c: 'end', a: 'story', kind: s.kind, i: s.i });
}
function use() {
  if (below) { if (aim.spot) interact(aim.spot); return; }
  if (aim.story) return storyUse(aim.story);
  if (nearTank()) cmd({ c: 'vent', a: 'water' });
  else if (nearHatch()) goBelow(true);
  else if (aim.shelf) openPanel('shelf');
  else if (nearShipper()) cmd({ c: 'sell' });
  else if (aim.spicy) cmd({ c: 'pick', id: aim.spicy.id });
  else if (aim.item) cmd({ c: 'dig', id: aim.item.id });
}
// 巨大な一枚は、押し続けて引っ張る
let pulled = 0;
function pullGiant() {
  if (performance.now() - pulled < 150) return;
  pulled = performance.now();
  cmd({ c: 'vent', a: 'pull', id: aim.item.id });
  hands.swing();
}
function swapGear() {
  if (!sim.vent.gear) return;
  cmd({ c: 'vent', a: 'gear' });
}
function dynamite() {
  if (!below && sim.lv('dynamite') && aim.pile) {
    if (sim.money < dynamiteCost(sim)) return toast('お金が足りない');
    cmd({ c: 'tool', kind: 'dynamite', cell: aim.pile.cell });
  }
}
function probe() {
  if (!sim.lv('probe') || probeWait > 0) return;
  probeLeft = 6;
  probeWait = 25;
  sfx.skill();
}
// 次に掘る場所を選ぶ
function showMountains() {
  openPanel('mountain');
  const box = $('mountainList');
  box.textContent = '';
  const add = (pick, title, desc) => {
    const b = document.createElement('button');
    b.className = pick === 'down' ? 'primary' : '';
    b.textContent = title;
    const s = document.createElement('span');
    s.textContent = desc;
    b.append(s);
    b.onclick = () => { cmd({ c: 'next', pick }); closePanels(); if (!touch && playing) lock(); };
    box.append(b);
  };
  add('down', `⬇ この下の層を掘る（地下${sim.depth + 1}層）`, '深いほど固いが高く売れて、珍しい物が出る。罠も増える。');
  sim.offers.forEach((k, i) => add(i, `🚚 ${MOUNTAINS[k].name}を運んでくる`, MOUNTAINS[k].desc));
}
// 2枚目からは静かに数だけ増える
function oddEvent(e) {
  if (!e.first) return;
  sfx.found();
  oddPop(oddById(e.id));
}
function ventEvent(e) {
  if (e.to !== undefined && e.to !== myId) return;
  if (e.coin) sfx.coin();
  else if (e.found) sfx.found();
  else if (e.boom) sfx.boom();
  else if (e.skill) sfx.skill();
  if (e.shake) shake = 0.4;
  toast(e.text);
}
// 掘り出し物と罠の知らせ
function digEvent(e, mine) {
  const who = mine ? '' : `${roster.find(p => p.id === e.by)?.name ?? 'だれか'}が`;
  if (e.e === 'relic') {
    sfx.found();
    const r = RELICS.find(x => x.id === e.ref);
    toast(e.first ? `💠 ${who}「${r.name}」を掘り出した！${r.buff ? `（${r.buff}）` : ''}` : `💠 ${who}${r.name}（持っているので換金 +${yen(e.money)}）`);
  } else if (e.e === 'chest') {
    sfx.coin();
    toast(`📦 ${who}宝箱を開けた！ +${yen(e.money)}`);
  } else if (e.e === 'slide') {
    sfx.boom(); shake = 0.4; toast('⚠ 山が崩れた！');
  } else if (mine) {
    sfx.boom(); shake = 0.45;
    if (!e.safe) { $('burn').classList.remove('on'); void $('burn').offsetWidth; $('burn').classList.add('on'); }
    toast(e.safe ? '💥 激辛の罠！ でも平気だった' : `💥 激辛の罠！${e.lost ? ` ${e.lost}枚こぼした` : ' 目がしみる…'}`);
  }
}

function boom() {
  if (!below && fxOn('jolokia') && aim.pile) cmd({ c: 'boom', cell: aim.pile.cell });
}
function xray() {
  if (fxOn('wasabi')) { xrayLeft = 4; sfx.skill(); }
}

// ---- キーボード・マウス ----
const keys = new Set();
function lock() {
  try { canvas.requestPointerLock()?.catch?.(() => {}); }
  catch (e) { console.warn('マウスを固定できないので、ドラッグで見回します', e); }
}
addEventListener('keydown', e => {
  if (!playing || e.target.tagName === 'INPUT') return;
  const k = e.code;
  if (k === 'Escape') { if (panelOpen()) closePanels(); else if (build) setBuild(null); else openPanel('menu'); return; }
  if (k === 'KeyT') { if ($('tech').hidden) openPanel('tech'); else closePanels(); return; }
  if (k === 'KeyO' && sim.quest.done) { if ($('office').hidden) $('officeBtn').onclick(); else closePanels(); return; }
  if (panelOpen()) return;
  keys.add(k);
  const quickKey = { KeyH: 'bossBtn', KeyJ: 'farmBtn', KeyL: 'legendBtn', KeyN: 'dailyBtn', KeyK: 'forgeBtn' }[k];
  if (quickKey && !below && !build) { $(quickKey).click(); return; }
  if (k === 'KeyU') { if ($('upgrade').hidden) openPanel('upgrade'); else closePanels(); return; }
  if (k === 'KeyB') toggleBuild();
  else if (k === 'KeyR') buildDir = (buildDir + 1) % 4;
  else if (k === 'KeyX') removeAim();
  else if (k === 'KeyE') use();
  else if (k === 'KeyQ') xray();
  else if (k === 'KeyF') boom();
  else if (k === 'KeyG') dynamite();
  else if (k === 'KeyC') swapGear();
  else if (k === 'KeyV') probe();
  else if (build && k.startsWith('Digit')) { const t = buildList[+k.slice(5) - 1]; if (t) setBuild(t); }
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); holding = false; });

const look = (dx, dy, k) => {
  yaw -= dx * k;
  pitch = Math.max(-1.45, Math.min(1.3, pitch - dy * k));
};
addEventListener('mousemove', e => {
  if (document.pointerLockElement === canvas) look(e.movementX, e.movementY, 0.0022);
});

// ---- 画面を触る操作（指、または固定できないときのマウス） ----
const pointers = new Map();
canvas.addEventListener('pointerdown', e => {
  if (!playing || panelOpen()) return;
  if (document.pointerLockElement === canvas) {
    if (e.button === 2) removeAim();
    else { holding = true; act(true); }
    return;
  }
  canvas.setPointerCapture(e.pointerId);
  const p = { x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse', moved: 0 };
  pointers.set(e.pointerId, p);
  if (!p.mouse) return;
  if (e.button === 2) return removeAim();
  lock();
  // 固定できない環境では、動かさずに押し続けるとつかむ
  setTimeout(() => {
    if (document.pointerLockElement !== canvas && pointers.get(e.pointerId) === p && p.moved < 10) { holding = true; act(true); }
  }, 180);
});
canvas.addEventListener('pointermove', e => {
  const p = pointers.get(e.pointerId);
  if (!p || document.pointerLockElement === canvas) return;
  p.moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
  look(e.clientX - p.x, e.clientY - p.y, p.mouse ? 0.004 : 0.006);
  p.x = e.clientX; p.y = e.clientY;
});
const release = e => {
  const p = pointers.get(e.pointerId);
  if (p && !p.mouse && build && p.moved < 12 && e.type === 'pointerup') tapBuild(e.clientX, e.clientY);
  if (pointers.get(e.pointerId)?.mouse) holding = false;
  pointers.delete(e.pointerId);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
addEventListener('mouseup', () => { holding = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', () => { if (build && !panelOpen()) buildDir = (buildDir + 1) % 4; }, { passive: true });

// 左下の移動スティック
const stick = { id: null, x: 0, y: 0 };
const pad = $('stick'), knob = $('knob');
function moveStick(e) {
  const r = pad.getBoundingClientRect();
  let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2);
  const len = Math.hypot(x, y);
  if (len > 1) { x /= len; y /= len; }
  stick.x = x; stick.y = y;
  knob.style.transform = `translate(${x * 36}px,${y * 36}px)`;
}
pad.addEventListener('pointerdown', e => { stick.id = e.pointerId; pad.setPointerCapture(e.pointerId); moveStick(e); });
pad.addEventListener('pointermove', e => { if (e.pointerId === stick.id) moveStick(e); });
const endStick = () => { stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
pad.addEventListener('pointerup', endStick);
pad.addEventListener('pointercancel', endStick);

const holdButton = $('grabBtn');
holdButton.addEventListener('pointerdown', e => { holdButton.setPointerCapture(e.pointerId); holding = true; act(true); });
holdButton.addEventListener('pointerup', () => { holding = false; });
holdButton.addEventListener('pointercancel', () => { holding = false; });

$('useBtn').onclick = use;
$('buildBtn').onclick = toggleBuild;
$('techBtn').onclick = () => openPanel('tech');
$('bossBtn').onclick = startBoss;
$('farmBtn').onclick = openFarm;
$('officeBtn').onclick = () => { cmd({ c: 'end', a: 'open' }); openPanel('office'); };
$('menuBtn').onclick = () => openPanel('menu');
initGuide(touch);
initStory(() => { closePanels(); if (!touch && playing) lock(); });
$('chooseShare').onclick = () => { cmd({ c: 'end', a: 'story', kind: 'choose', v: 'share' }); closePanels(); };
$('chooseSeal').onclick = () => { cmd({ c: 'end', a: 'story', kind: 'choose', v: 'seal' }); closePanels(); };
$('storyBtn').onclick = () => { openPanel('story'); showStory(sim); };
$('help').onclick = () => { openPanel('guide'); guideMenu(sim); };
$('rotBtn').onclick = () => { buildDir = (buildDir + 1) % 4; };
$('delBtn').onclick = () => setRemoving(!removing);
$('xrayBtn').onclick = xray;
$('boomBtn').onclick = boom;
$('next').onclick = showMountains;
$('dynBtn').onclick = dynamite;
$('gearBtn').onclick = swapGear;
$('forgeBtn').onclick = () => { openPanel('forge'); $('forgeList').dataset.key = ''; drawForge(sim, cmd); };
$('legendBtn').onclick = () => { openPanel('legend'); drawLegend(sim, cmd, () => { closePanels(); if (!touch && playing) lock(); }); };
$('dailyBtn').onclick = () => { openPanel('daily'); drawDaily(sim, cmd, () => { closePanels(); if (!touch && playing) lock(); }); };
$('probeBtn').onclick = probe;
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => { closePanels(); if (!touch && playing) lock(); };
$('quit').onclick = () => leave();
const muteLabel = () => { $('mute').textContent = save.mute ? '🔇 音を出す' : '🔊 音を消す'; };
$('mute').onclick = () => { save.mute = !save.mute; store(); muteLabel(); };
// 激辛の向きを指す紫の矢印は、好みで消せる
const arrowLabel = () => { $('arrowBtn').textContent = save.noArrow ? '🟣 紫の矢印を出す' : '🟣 紫の矢印を消す'; };
$('arrowBtn').onclick = () => { save.noArrow = !save.noArrow; store(); arrowLabel(); };
// 招待：スマホは共有の画面、ほかはリンクをコピー
function invite() {
  const url = `${location.origin}${location.pathname}?room=${net.code}`;
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast('招待リンクをコピーしました'), () => toast(url)) ?? toast(url);
  if (navigator.share) navigator.share({ title: 'Find the Extremely spicy🔥', text: '一緒にポテチ工場で激辛を探そう', url }).catch(e => { if (e.name !== 'AbortError') copy(); });
  else copy();
}
$('roomCode').onclick = $('inviteBtn').onclick = invite;
$('quick').onclick = () => { if (isPhone) goFullscreen(); quickMatch(); };

// ---- マルチプレイ（ホストが工場を動かし、みんなに配る） ----
// 相手が消えても切断の知らせが来ないことがあるので、何も届かない時間で判断する
const SILENCE = 12000;
const heard = new Map();
function checkSilence(now) {
  if (!net) return;
  if (!net.host) {
    if (now - (heard.get('host') ?? now) > SILENCE) { heard.clear(); guestHandlers.onClose(); }
    return;
  }
  for (const p of roster.slice(1)) if (now - (heard.get(p.id) ?? now) > SILENCE) { heard.delete(p.id); net.kick(p.id); }
}
const hostHandlers = {
  onData(id, msg) {
    // 部屋の一覧を見ている人には、様子だけ返す
    if (msg?.t === 'info') {
      net.send(id, { t: 'info', name: roster[0]?.name, players: roster.length, tier: sim.tier + 1, left: Math.ceil(sim.leftRate() * 100), done: sim.quest.done });
      return;
    }
    heard.set(id, performance.now());
    if (msg?.t === 'hello' && !roster.some(p => p.id === id)) {
      const color = PLAYER_COLORS.find(c => !roster.some(p => p.color === c)) ?? '#fff';
      roster.push({ id, name: cleanName(msg.name), color, x: 0, y: 0, z: 7, yaw: 0 });
      net.send(id, { t: 'init', you: id, host: myId, state: sim.serialize(), players: sim.players, roster });
      toast(`${cleanName(msg.name)} が出勤しました`);
    } else if (!roster.some(p => p.id === id)) return;
    else if (msg?.t === 'cmd') sim.command(id, msg.c);
    else if (msg?.t === 'pos' && [msg.x, msg.y, msg.z, msg.yaw].every(Number.isFinite)) {
      Object.assign(roster.find(p => p.id === id), { x: msg.x, y: msg.y, z: msg.z, yaw: msg.yaw });
    }
  },
  onLeave(id) {
    const p = roster.find(x => x.id === id);
    if (!p) return;
    roster = roster.filter(x => x !== p);
    delete sim.players[id];
    dropCore(sim, id);
    toast(`${p.name} が退勤しました`);
  },
};
const guestHandlers = {
  onData(msg) {
    heard.set('host', performance.now());
    if (msg.t === 'full') leave('部屋が満員です');
    else if (msg.t === 'init') {
      myId = msg.you;
      roster = msg.roster;
      sim = new Sim(msg.state);
      sim.hostId = msg.host;
      sim.players = msg.players;
      enter();
      if (net?.relay) toast('中継サーバー経由でつながりました');
    } else if (!playing) return;
    else if (msg.t === 'state') {
      sim.load(msg.state);
      sim.players = msg.players;
      roster = msg.roster;
      msg.events.forEach(onEvent);
    }
  },
  onClose() {
    if (!publicRoom) return leave('ホストとの接続が切れました');
    // 今の工場を持ったまま、次の部屋を探す（先に入り直した人がホストになる）
    try { localStorage.setItem(PUBLIC_KEY, JSON.stringify(snapshot())); }
    catch (e) { console.warn('工場を保存できませんでした', e); }
    leave('ホストが抜けたので、入り直しています…');
    setTimeout(() => { if (!playing) quickMatch(); }, 500 + Math.random() * 4000);
  },
};

let connecting = false;
const myName = () => cleanName($('name').value || `作業員${Math.floor(Math.random() * 90) + 10}`);

// 公開の部屋に入ってみる。'ok'＝入れた、'full'＝満員、'none'＝部屋がない
async function tryJoin(code) {
  let settle;
  const answer = new Promise(ok => { settle = ok; });
  let joined = false, gone = false;
  const handlers = {
    onData(msg) {
      if (gone) return;
      if (!joined && msg.t === 'full') return settle('full');
      guestHandlers.onData(msg);
      if (msg.t === 'init') { joined = true; settle('ok'); }
    },
    onClose() { if (gone) return; if (joined) guestHandlers.onClose(); else settle('none'); },
  };
  let conn;
  try { conn = await joinRoom(code, handlers); }
  catch (e) {
    if (e.type === 'peer-unavailable') return 'none';
    console.warn(e);
    return 'unreachable';        // 部屋はあるようだが入れない。次の番号を試す
  }
  net = conn;
  publicRoom = true;
  conn.send({ t: 'hello', name: save.name });
  const result = await Promise.race([answer, new Promise(ok => setTimeout(() => ok('none'), 8000))]);
  if (result !== 'ok') { gone = true; conn.close(); net = null; publicRoom = false; }
  return result;
}

// 公開の部屋を開く。番号が使われていたら unavailable-id で失敗する
async function openPublicRoom(code) {
  net = await hostRoom(hostHandlers, code);
  publicRoom = true;
  roster = [{ id: myId, name: save.name, color: PLAYER_COLORS[0], x: 0, y: 0, z: 7, yaw: 0 }];
  start(false);
  toast('公開の部屋を開きました。だれかが来るのを待ちながら遊べます');
}

// ---- 部屋の一覧 ----
let probing = false;
async function showRooms() {
  openPanel('rooms');
  if (probing || connecting) return;
  probing = true;
  $('roomsReload').disabled = true;
  $('roomList').textContent = '';
  $('roomsMsg').textContent = '部屋を調べています…';
  try {
    const rooms = await probeRooms(PUBLIC_ROOMS);
    $('roomsMsg').textContent = rooms.length ? `${rooms.length} 部屋が開いています` : '開いている部屋はありません。最初の部屋を作ってみよう';
    for (const r of rooms) $('roomList').append(roomRow(r));
  } catch (e) {
    console.warn(e);
    $('roomsMsg').textContent = e.message || '調べられませんでした';
  }
  probing = false;
  $('roomsReload').disabled = false;
}
function roomRow({ code, info, full }) {
  const row = document.createElement('div');
  row.className = 'room';
  const text = document.createElement('div');
  const title = document.createElement('b');
  const sub = document.createElement('small');
  const players = Math.floor(Number(info?.players)) || 0;
  const isFull = full || players >= MAX_PLAYERS;
  // 相手から届いた文字なので、textContent で出す
  title.textContent = `部屋${code.slice(3)}　${info ? `${cleanName(info.name)}の工場` : ''}`;
  sub.textContent = isFull ? '満員' : !info ? '様子はわかりません（参加はできます）'
    : `👥 ${players}/${MAX_PLAYERS}　第${Math.floor(Number(info.tier)) || 1}の山　残り${Math.floor(Number(info.left)) || 0}%${info.done ? '　🏆クリア済み' : ''}`;
  text.append(title, sub);
  const join = document.createElement('button');
  join.textContent = '参加';
  join.disabled = isFull;
  join.onclick = () => joinPublic(code);
  row.append(text, join);
  return row;
}
async function joinPublic(code) {
  if (connecting || playing) return;
  if (isPhone) goFullscreen();
  connecting = true;
  save.name = myName();
  store();
  $('roomsMsg').textContent = '接続中…';
  let result = 'error';
  try { result = await tryJoin(code); }
  catch (e) { console.warn(e); }
  connecting = false;
  if (result !== 'ok') $('roomsMsg').textContent = result === 'full' ? 'その部屋は満員でした。「更新」してください' : '入れませんでした。「更新」してください';
}
async function createPublic() {
  if (connecting || playing) return;
  if (isPhone) goFullscreen();
  connecting = true;
  save.name = myName();
  store();
  $('roomsMsg').textContent = '部屋を作っています…';
  let message = 'どの番号も使われています。少し待ってください';
  for (const code of PUBLIC_ROOMS) {
    try { await openPublicRoom(code); message = ''; break; }
    catch (e) {
      if (e.type !== 'unavailable-id') { console.warn(e); message = e.message || '作れませんでした'; break; }
    }
  }
  connecting = false;
  $('roomsMsg').textContent = message;
}
$('browse').onclick = showRooms;
$('roomsReload').onclick = showRooms;
$('roomsCreate').onclick = createPublic;

// おまかせマルチ：空いている公開の部屋に入る。なければ自分が部屋を開く
async function quickMatch() {
  if (connecting || playing) return;
  connecting = true;
  save.name = myName();
  store();
  try {
    for (const code of PUBLIC_ROOMS) {
      $('netMsg').textContent = `部屋を探しています…（${code.slice(3)}）`;
      let result = await tryJoin(code);
      if (result === 'none') {
        try {
          await openPublicRoom(code);
          result = 'ok';
        } catch (e) {
          if (e.type !== 'unavailable-id') throw e;
          result = await tryJoin(code);           // ちょうど同時にだれかが開いた
        }
      }
      if (result === 'ok') { $('netMsg').textContent = ''; connecting = false; return; }
    }
    $('netMsg').textContent = '入れる部屋がありませんでした。少し待ってからもう一度押してください';
  } catch (e) {
    console.warn(e);
    net = null;
    publicRoom = false;
    $('netMsg').textContent = e.message || '接続できませんでした';
  }
  connecting = false;
}

async function connect(asHost, fresh) {
  if (connecting) return;
  connecting = true;
  $('netMsg').textContent = '接続中…';
  save.name = myName();
  store();
  try {
    if (asHost) {
      net = await hostRoom(hostHandlers);
      roster = [{ id: myId, name: save.name, color: PLAYER_COLORS[0], x: 0, y: 0, z: 7, yaw: 0 }];
      start(fresh);
      toast(`部屋コード ${net.code}。上の「🔗 招待」で友だちを呼べます`);
    } else {
      const code = $('code').value.trim().toUpperCase();
      if (code.length < 4) throw new Error('部屋コード（5文字）を入れてください');
      net = await joinRoom(code, guestHandlers);
      net.send({ t: 'hello', name: save.name });
    }
    $('netMsg').textContent = '';
  } catch (e) {
    console.warn(e);
    net = null;
    $('netMsg').textContent = e.type === 'peer-unavailable' ? 'その部屋は見つかりません' : e.message || '接続できませんでした';
  }
  connecting = false;
}

// 全画面。ブラウザの決まりで、画面を触った直後にしか切り替えられない
const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const isPhone = touch || navigator.maxTouchPoints > 0;
async function goFullscreen(tell = false) {
  if (isFullscreen()) return;
  const el = document.documentElement;
  const request = el.requestFullscreen ?? el.webkitRequestFullscreen;
  const fail = why => {
    console.warn('全画面にできませんでした', why);
    if (!tell) return;
    const text = `全画面にできません（${why}）。ブラウザのメニューの「ホーム画面に追加」から開くと全画面になります`;
    if (playing) toast(text);
    else $('netMsg').textContent = text;
  };
  if (!request) return fail('このブラウザは非対応');
  try { await request.call(el, { navigationUI: 'hide' }); }
  catch (e) { fail(e.message || e.name); }
}
function toggleFullscreen() {
  if (isFullscreen()) (document.exitFullscreen ?? document.webkitExitFullscreen).call(document);
  else goFullscreen(true);
}
$('fsBtn').onclick = $('fsTitle').onclick = toggleFullscreen;
// 解けたら、次に触ったときに戻す
addEventListener('pointerup', e => {
  if (playing && e.pointerType === 'touch' && !e.target.closest?.('.fsButton')) goFullscreen();
});

function start(fresh) {
  // はじめからでも、消す前の工場の実績は引き継ぐ
  if (fresh) try { rememberBadges(JSON.parse(localStorage.getItem(SAVE_KEY))?.badges); }
  catch (e) { console.warn('前の実績を読めませんでした', e); }
  sim = fresh ? new Sim() : loadFactory();
  sim.hostId = myId;
  enter();
}
function startButton(fresh) {
  if (isPhone) goFullscreen();
  if (fresh && hasSave() && !confirm('いまの工場を消して、最初から始めますか？（コレクションは残ります）')) return;
  if (isPhone) goFullscreen();
  if ($('multi').checked) connect(true, fresh);
  else start(fresh);
}
$('cont').onclick = () => startButton(false);
$('new').onclick = () => startButton(true);
$('join').onclick = () => { if (isPhone) goFullscreen(); connect(false); };
$('multi').onchange = () => {
  const on = $('multi').checked;
  $('multiBox').hidden = !on;
  $('netMsg').textContent = '';
  $('cont').textContent = on ? 'つづきから（この工場で部屋を作る）' : contLabel;
};
const contLabel = $('cont').textContent;

// ---- 時間を進める。裏のタブでも動くように描画とは分ける ----
let lastTick = performance.now();
setInterval(() => {
  const now = performance.now();
  let dt = Math.min(2, (now - lastTick) / 1000);
  lastTick = now;
  if (!playing) return;
  checkSilence(now);
  if (!playing) return;
  if (isGuest()) {
    // 参加者はベルトの見た目だけ先に進める
    for (const m of sim.machines.values()) for (const it of m.items) it.p = Math.min(1, it.p + sim.beltSpeed() * dt);
    me().wait -= dt;
  } else {
    // 一人のときは、メニューを開いていても工場は動き続ける
    for (; dt > 0; dt -= 0.1) sim.tick(Math.min(0.1, dt));
    const events = sim.events.splice(0);
    events.forEach(onEvent);
    if (net) {
      sent.queue.push(...events);
      if (now - sent.state > 180) {
        sent.state = now;
        const withPile = sim.pileVersion !== sent.pileVersion;
        sent.pileVersion = sim.pileVersion;
        net.broadcast({ t: 'state', state: sim.serialize(withPile), players: sim.players, roster, events: sent.queue });
        sent.queue = [];
      }
    }
    if (now - lastSave > 5000) { lastSave = now; saveFactory(); }
  }
  if (net && now - sent.pos > 100) {
    sent.pos = now;
    const mine = { x: +pos.x.toFixed(2), y: +pos.y.toFixed(2), z: +pos.z.toFixed(2), yaw: +yaw.toFixed(2) };
    if (net.host) Object.assign(roster[0], mine);
    else net.send({ t: 'pos', ...mine });
  }
  // 出荷口に近づいたら自動で出荷
  if (me().carry && !build && nearShipper()) cmd({ c: 'sell' });
}, 50);

// ---- 歩く ----
function blockedAt(x, z) {
  const m = sim.at(Math.floor(x), Math.floor(z));
  return m && m.type !== 'belt';
}
function move(dt) {
  if (panelOpen()) return false;
  let f = (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - stick.y;
  let r = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + stick.x;
  const len = Math.hypot(f, r);
  if (len < 0.1) return false;
  if (len > 1) { f /= len; r /= len; }
  let speed = sim.walkSpeed([...sim.slots, ...sim.recipeFx()]) * (keys.has('ShiftLeft') ? 1.35 : 1);
  if (below) speed = Math.min(speed, 4.5);
  if (sim.heightAt(pos.x, pos.z) > 0.3) speed *= 0.6;           // 山の上は歩きにくい
  const dx = (-Math.sin(yaw) * f + Math.cos(yaw) * r) * speed * dt;
  const dz = (-Math.cos(yaw) * f - Math.sin(yaw) * r) * speed * dt;
  const limit = ROOM - 0.6;
  const tryMove = (x, z) => {
    if (below) {
      if (walkable(sim.quest, x, z)) { pos.x = x; pos.z = z; }
      return;
    }
    // 機械にはぶつかる。山は一段ずつなら登れる
    if (blockedAt(x, z) && !blockedAt(pos.x, pos.z)) return;
    if (sim.heightAt(x, z) - pos.y > 0.55) return;
    pos.x = Math.max(-limit, Math.min(limit, x));
    pos.z = Math.max(-limit, Math.min(limit, z));
  };
  tryMove(pos.x + dx, pos.z);
  tryMove(pos.x, pos.z + dz);
  return true;
}

// ---- 激辛の手がかり ----
function sensor() {
  const on = sim.lv('sensor') > 0 && !below && sim.spicy.length > 0;
  $('sensor').hidden = !on;
  arrow.visible = false;
  if (!on) return;
  const from = aim.pile?.point ?? pos;
  let best = null, dist = Infinity;
  for (const s of sim.spicy) {
    const p = new THREE.Vector3(cellX(s.cell), s.layer * LAYER, cellZ(s.cell));
    const d = p.distanceTo(from);
    if (d < dist) { dist = d; best = p; }
  }
  const range = 3 + sim.lv('sense') * 1.5;
  const temp = best ? Math.max(0, 1 - dist / range) : 0;
  const text = !best ? '🎉 この山の激辛は全部見つけた' : temp > 0.75 ? '🔥🔥 激アツ！！' : temp > 0.55 ? '🔥 熱い！' : temp > 0.35 ? 'あったかい' : temp > 0.1 ? 'ぬるい' : '反応なし…';
  $('sensorText').textContent = text + (best && fxOn('aotou') ? `　${dist.toFixed(1)} m` : '');
  $('sensorBar').style.width = `${temp * 100}%`;
  if (best && fxOn('mala')) {
    arrow.position.copy(camera.position).add(new THREE.Vector3(0, 0.17, -0.6).applyQuaternion(camera.quaternion));
    arrow.lookAt(arrow.position.clone().add(best.sub(camera.position)));
    arrow.visible = !save.noArrow;
  }
}

// 止まっているアームを見たとき、理由を出す
function armTrouble() {
  const m = aim.tile && sim.at(aim.tile.x, aim.tile.z);
  if (!m || (m.type !== 'arm' && m.type !== 'excavator') || !m.stall) return '';
  return sim.aimArm(m) ? '⚠ 届く所にポテチの山がない（山の近くに置き直そう）' : '⚠ 出す先がない（アームの隣にコンベアを置こう）';
}

function prompt() {
  let text = '';
  if (below) text = aim.spot ? `${touch ? '掴む' : 'クリック'}：${aim.spot.text}` : '';
  else if (aim.story) text = `${touch ? '使う' : 'E'}：${aim.story.text}`;
  else if (nearTank() && sim.vent.hazard === 'heat') text = `${touch ? '使う' : 'E'}：水をくむ`;
  else if (sim.vent.hazard === 'heat' && me().water > 0 && aim.pile) text = `${touch ? '掴む' : 'クリック'}：水をかける（残り ${me().water}）`;
  else if (sim.end.boss.active) text = `${touch ? '掴む' : 'クリック'}：押し続けて牛乳を投げる`;
  else if (nearHatch()) text = `${touch ? '使う' : 'E'}：地下へ降りる`;
  else if (build) text = touch ? (removing ? '消したい機械をタップ' : `${MACHINES[build].name} ${yen(MACHINES[build].cost)}　置きたい所をタップ`) : `${MACHINES[build].name} ${yen(MACHINES[build].cost)}${touch ? '' : '　クリック：建てる　R：回転　X：撤去　B：やめる'}`;
  else if (aim.spicy) text = `${touch ? '掴む' : 'クリック'}：${byId(aim.spicy.type).name}を拾う！`;
  else if (aim.item?.kind === 'giant') text = `${touch ? '掴む' : 'クリック'}を長押し：引っ張る ${Math.floor(sim.vent.giant * 100)}%（2人なら一気に）`;
  else if (aim.item) text = `${touch ? '掴む' : 'クリック'}：掘り出し物を拾う`;
  else if (aim.shelf) text = `${touch ? '使う' : 'E'}：コレクションを飾る`;
  else if (armTrouble()) text = armTrouble();
  else if (aim.pile) text = me().carry >= sim.capacity() - 2 ? 'もう持てない。出荷口へ！' : `${touch ? '掴む' : '長押し'}：つかむ`;
  $('prompt').textContent = text;
}

// ---- 描画 ----
// 重いときは解像度を下げ、軽くなったら戻す
const maxRatio = Math.min(devicePixelRatio, touch ? 1.3 : 1.75);
let ratio = maxRatio, frames = 0, spent = 0, frameCount = 0;
function autoResolution(raw) {
  if (raw > 0.25) return;                     // 裏に回っていたコマは数えない
  frames++;
  spent += raw;
  if (spent < 2) return;
  const fps = frames / spent;
  frames = spent = 0;
  const next = fps < 40 ? Math.max(0.7, ratio - 0.15) : fps > 56 ? Math.min(maxRatio, ratio + 0.1) : ratio;
  if (next === ratio) return;
  ratio = next;
  renderer.setPixelRatio(ratio);
  resize();
}

const clock = new THREE.Clock();
let time = 0, hudTimer = 0;
renderer.setAnimationLoop(() => {
  const raw = clock.getDelta();
  const dt = Math.min(0.05, raw);
  autoResolution(raw);
  time += dt;
  let moving = false;
  if (playing) {
    moving = move(dt);
    const ground = below ? UNDER_Y : sim.heightAt(pos.x, pos.z);
    pos.y += (ground - pos.y) * Math.min(1, dt * 10);
    camera.position.set(pos.x, pos.y + 1.6 + (moving ? Math.sin(time * 9) * 0.02 : 0), pos.z);
    camera.rotation.set(pitch, yaw, 0);
  } else {
    // タイトルでは倉庫をゆっくり眺める
    camera.position.set(Math.sin(time * 0.06) * 13, 7, Math.cos(time * 0.06) * 13 - 3);
    camera.lookAt(0, 1.5, -5);
  }
  if (shake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * shake;
    camera.position.y += (Math.random() - 0.5) * shake;
    shake *= Math.pow(0.01, dt);
  }
  camera.updateMatrixWorld();

  pileView.sync(sim);
  pileView.update(dt);
  xrayLeft -= dt;
  probeLeft -= dt;
  probeWait -= dt;
  pileView.syncItems(sim, time, probeLeft > 0);
  pileView.syncSpicy(sim, time, xrayLeft > 0);
  machineView.update(sim, time, dt);
  world.updateShelf(playing ? sim.slots : save.slots, playing ? sim.stand : save.stand, time);
  under.update(sim, time);
  bossView.update(sim, time, dt);
  under.held.visible = playing && sim.quest.holder === myId;
  under.held.rotation.set(1, time, 0);
  if (playing && sim.quest.holder && below) shake = Math.max(shake, 0.035);
  others.sync(playing ? roster : [], myId, dt);
  handRoot.visible = playing;

  if (playing) {
    hands.update(dt, time, sim, me().carry / sim.capacity(), moving, Math.min(me().gear ?? sim.vent.gear, sim.vent.gear));
    updateAim();
    if (holding && !panelOpen()) act(false);
    sensor();
    prompt();
    if (ghost) {
      ghost.visible = !!aim.tile;
      if (aim.tile) {
        ghost.position.set(aim.tile.x + 0.5, 0.01, aim.tile.z + 0.5);
        ghost.rotation.y = -buildDir * (Math.PI / 2);
        const ok = sim.canPlace(build, aim.tile.x, aim.tile.z) && sim.money >= MACHINES[build].cost;
        ghost.userData.ghost.color.set(ok ? 0x55ff88 : 0xff4433);
      }
    }
    if (fxOn('reaper') && sim.spicy.length && (pillarTimer -= dt) <= 0) {
      pillarTimer = 14;
      pillarLeft = 1.2;
      const s = sim.spicy[Math.floor(Math.random() * sim.spicy.length)];
      pillar.position.set(cellX(s.cell), 6, cellZ(s.cell));
    }
    if ((hudTimer -= dt) <= 0) {
      hudTimer = 0.15;
      hud(sim, me());
      $('xrayBtn').hidden = !fxOn('wasabi');
      $('boomBtn').hidden = !fxOn('jolokia');
      $('dynBtn').hidden = !sim.lv('dynamite') || below;
      $('dynBtn').disabled = sim.money < dynamiteCost(sim) || sim.player(myId).fuse > 0;
      $('probeBtn').hidden = !sim.lv('probe') || below;
      $('probeBtn').disabled = probeWait > 0;
      const gear = gearOf(sim, me());
      $('gearBtn').hidden = !sim.vent.gear || below;
      $('gearBtn').textContent = `${gear.icon} ${gear.name}`;
      if (!$('forge').hidden) drawForge(sim, cmd);
      const boss = sim.end.boss;
      $('quest').hidden = !sim.quest.open || (sim.quest.done && !boss.active);
      $('quest').textContent = boss.active
        ? `👹 暴走ポテチ Lv${boss.level + 1}　体力 ${Math.ceil(boss.hp)}/${boss.max}　残り ${Math.ceil(boss.time)}秒`
        : objective(sim.quest);
      const { daily, lord } = sim.vent;
      if (daily || lord?.awake) {
        $('quest').hidden = false;
        $('quest').textContent = daily?.legend
          ? `👑 ${legendById(daily.legend).name}　残り ${Math.max(0, Math.ceil(daily.time))}秒　${daily.got} / ${legendById(daily.legend).need}`
          : daily
          ? `📅 今日の山　残り ${Math.ceil(daily.time)}秒　${(daily.scores[myId] || 0).toLocaleString()}点`
          : `👑 山の主　体力 ${Math.ceil(lord.hp)}/${lord.max}`;
      }
      if (daily) $('next').hidden = true;
      for (const id of ['officeBtn', 'bossBtn', 'farmBtn', 'legendBtn']) $(id).hidden = !sim.quest.done;
      $('shortcuts').hidden = !!build || below;
      $('storyBtn').hidden = !sim.quest.done;
      updateStory(sim, { busy: panelOpen() || !!build || boss.active || below || !!daily, open: () => openPanel('story') });
      updateGuide(sim, sim.player(myId), { below, busy: panelOpen() || !!build || boss.active || !!daily, open: () => openPanel('guide') });
      if (!$('office').hidden) drawOffice();
      if (below) { $('sensor').hidden = $('buildBtn').hidden = $('next').hidden = true; }
      if (!$('tech').hidden) techTree(sim, buyTech);
      if (!$('upgrade').hidden) drawUpgrades(sim, cmd);
      // ほかの人が棚を変えたら、開いている画面も直す
      if (!$('shelf').hidden && shelfKey !== bookKey()) drawShelf();
      if (build) refreshBar();
    }
  }
  pillar.visible = playing && (pillarLeft -= dt) > 0;
  storyProps.update(sim, time);
  const mates = playing ? roster.filter(p => p.id !== myId && Math.hypot((p.x ?? 99) - pos.x, (p.z ?? 99) - pos.z) < 8).length : 0;
  ventProps.update(sim, time, mates);
  surface.visible = !below;
  under.root.visible = below;
  if (below) pillar.visible = arrow.visible = false;
  else pileView.cull(camera.position);
  renderer.shadowMap.needsUpdate = !below && frameCount++ % 3 === 0;
  renderer.render(scene, camera);
});

// ---- 起動 ----
$('ver').textContent = VERSION;
$('name').value = save.name ?? '';
$('cont').hidden = !hasSave();
muteLabel();
arrowLabel();
const invited = new URLSearchParams(location.search).get('room');
if (invited) {
  $('multi').checked = true;
  $('multiBox').hidden = false;
  $('code').value = invited.toUpperCase().slice(0, 5);
  $('netMsg').textContent = '「参加する」を押すと入れます';
}

// 動作確認用（手元のサーバーのときだけ）
if (location.hostname === '127.0.0.1' || location.hostname === 'localhost') {
  window.__game = {
    get sim() { return sim; }, get roster() { return roster; }, get net() { return net; }, pos, TECH, cmd, cellAt,
    look(y, p) { yaw = y; pitch = p; }, renderer, setBuild, openPanel, closePanels, goBelow, interact, use, get aim() { return aim; },
  };
}
