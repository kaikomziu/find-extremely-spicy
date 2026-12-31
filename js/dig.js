// 山を掘る遊びの中身：山の種類、地下の層、埋まっている物、罠、道具

// grab は掘れる量、value は売値の倍率。only はその山でしか出ない激辛。hsl は見た目の色味のずれ
export const MOUNTAINS = {
  plain: { name: 'ふつうの山', desc: 'いつものポテチ。素直に掘れる。', grab: 1, value: 1, traps: 2, hsl: [0, 0, 0] },
  damp: { name: '湿った山', desc: 'しなしなで掴みにくい。高く売れる。', grab: 0.6, value: 1.9, traps: 2, only: 'swamp', hsl: [0.04, -0.1, -0.09] },
  frozen: { name: '凍った山', desc: '固くてなかなか掘れない（氷割りピッケルで解決）。とても高く売れる。', grab: 0.45, value: 2.4, traps: 2, only: 'icefang', hsl: [0.46, -0.45, 0.2] },
  slide: { name: '崩れる山', desc: 'ときどき雪崩が起きる。そのぶん下の物が出てきやすい。', grab: 1.2, value: 1.6, traps: 3, only: 'quake', hsl: [-0.04, 0.1, -0.03] },
  black: { name: '黒こしょうの山', desc: '罠だらけ。掘り出し物も値段も一級品。', grab: 0.9, value: 2.8, traps: 7, only: 'obsidian', hsl: [-0.02, -0.55, -0.22] },
};

// 埋蔵物。buff があるものは、1つでも持っていればずっと効く
export const RELICS = [
  { id: 'coin', name: '古銭', desc: '工場ができる前のお金。', depth: 0 },
  { id: 'can', name: '初代の空き缶', desc: '最初の味付けに使ったらしい。', depth: 0 },
  { id: 'scoop', name: '使い込んだスコップ', desc: '手になじむ。', depth: 0, buff: '掴む量 +15%' },
  { id: 'ring', name: '磁石の指輪', desc: 'ポテチが寄ってくる気がする。', depth: 0, buff: '手の届く距離 +0.6m' },
  { id: 'glove', name: '断熱手袋', desc: '熱いものを掴んでも平気。', depth: 1, buff: '罠で持ち物を失わない' },
  { id: 'compass', name: '埋蔵の羅針盤', desc: '針がお宝を向く。', depth: 1, buff: '埋蔵物がうっすら透けて見える' },
  { id: 'gear', name: '金の歯車', desc: '機械が喜ぶ。', depth: 2, buff: 'アームと掘削機の掘る量 +20%' },
  { id: 'fossil', name: 'ポテトの化石', desc: '何万年も前の芋。', depth: 2 },
  { id: 'glasses', name: '初代の眼鏡', desc: 'レンズが唐辛子色。', depth: 3 },
  { id: 'idol', name: '地底の唐辛子像', desc: 'だれが作ったのか分からない。', depth: 4 },
  { id: 'flower', name: '溶けない氷の花', desc: '地の底で咲いていた。', depth: 6 },
  { id: 'crown', name: '最古の金冠', desc: 'ポテチの王のもの…？', depth: 9 },
];

import { ventCollect, legendCollect } from './venture.js';

export const newDig = () => ({ mountain: 'plain', depth: 0, buried: [], relics: {}, offers: [] });
export const mountainOf = sim => MOUNTAINS[sim.mountain] ?? MOUNTAINS.plain;
export const hasRelic = (sim, id) => !!sim.relics[id];
// 深いほど固く、高く売れる
export const depthValue = sim => Math.pow(1.45, sim.depth);
export const depthGrab = sim => Math.min(1, Math.pow(0.85, sim.depth) * (1 + sim.lv('drill') * 0.2));
export const digGrab = sim => {
  const m = mountainOf(sim);
  const base = sim.mountain === 'frozen' && sim.lv('pickaxe') ? 1.1 : m.grab;
  return base * depthGrab(sim) * (hasRelic(sim, 'scoop') ? 1.15 : 1);
};
export const chestMoney = sim => Math.round(800 * sim.priceMul() * (1 + Math.random()));
export const dynamiteCost = sim => Math.round(400 * sim.priceMul());

const pick = list => list[Math.floor(Math.random() * list.length)];

// 次に運んでこられる山を3つ選ぶ
export function rollOffers() {
  const keys = Object.keys(MOUNTAINS);
  const out = [];
  while (out.length < 3) {
    const k = pick(keys);
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

// 山に物を埋める。cells は埋めてもいい場所の一覧
function bury(sim, kind, ref, low = 0.6) {
  const cells = [];
  for (let i = 0; i < sim.h.length; i++) if (sim.h[i] > 8 && !sim.spicy.some(s => s.cell === i) && !sim.buried.some(b => b.cell === i)) cells.push(i);
  if (!cells.length) return false;
  const cell = pick(cells);
  sim.buried.push({ id: sim.nextId++, kind, ref, cell, layer: Math.floor(Math.random() * sim.h[cell] * low) });
  return true;
}

export function buryAll(sim) {
  sim.buried = [];
  const pool = RELICS.filter(r => r.depth <= sim.depth);
  // まだ持っていない物が出やすい
  const fresh = pool.filter(r => !sim.relics[r.id]);
  for (let n = 0; n < 2; n++) bury(sim, 'relic', pick(fresh.length && Math.random() < 0.75 ? fresh : pool).id);
  for (let n = 0; n < 3 + sim.lv('treasure') * 2; n++) bury(sim, 'chest', null);
  // 最初の山は罠なし
  const traps = sim.tier ? mountainOf(sim).traps + Math.min(6, sim.depth) : 0;
  for (let n = 0; n < traps; n++) bury(sim, 'trap', null, 0.85);
  buryStory(sim);
}

// 物語で探している物を、今の山に埋める
export function buryStory(sim) {
  const st = sim.end.story;
  if (!sim.quest.done || sim.vent?.daily) return;
  const count = kind => sim.buried.filter(b => b.kind === kind).length;
  if (st.step === 0) for (let n = count('page'); n < Math.min(2, 4 - st.pages); n++) bury(sim, 'page', null);
  if (st.step === 3 && sim.depth >= 5 && !count('core')) bury(sim, 'core', null, 0.3);
}

export const exposedItem = (sim, b) => sim.h[b.cell] <= b.layer + 1;

// 埋蔵物を拾う。arm が通っただけでは拾えない
export function collect(sim, b, pid) {
  sim.buried = sim.buried.filter(x => x !== b);
  if (b.kind === 'relic') {
    const first = !sim.relics[b.ref];
    sim.relics[b.ref] = (sim.relics[b.ref] || 0) + 1;
    const money = first ? 0 : chestMoney(sim);
    sim.money += money;
    sim.events.push({ e: 'relic', ref: b.ref, first, money, by: pid });
  } else if (b.kind === 'chest') {
    const money = chestMoney(sim);
    sim.money += money;
    sim.events.push({ e: 'chest', money, by: pid });
  } else if (b.kind === 'page') {
    sim.end.story.pages = Math.min(4, sim.end.story.pages + 1);
    sim.events.push({ e: 'q', text: `レシピの切れ端を掘り出した（${sim.end.story.pages}/4）` });
  } else if (b.kind === 'ore' || b.kind === 'bone' || b.kind === 'giant') {
    // 巨大な一枚は引っ張って抜く（拾う操作では取れない）
    if (b.kind === 'giant') sim.buried.push(b);
    else ventCollect(sim, b, pid);
  } else if (b.kind === 'core') {
    sim.end.story.core = true;
    sim.events.push({ e: 'q', text: '地の底の材料を掘り出した！' });
  } else if (b.kind === 'seal') {
    sim.events.push({ e: 'q', text: '🔶 封印石を掘り出した！' });
  }
  legendCollect(sim, b);
}

// 人が掘って罠が顔を出したら発動する
export function checkTraps(sim, pid, cell, keep = false) {
  const near = c => Math.hypot(c % 56 - cell % 56, Math.floor(c / 56) - Math.floor(cell / 56)) <= 4;
  const hit = sim.buried.filter(b => b.kind === 'trap' && near(b.cell) && exposedItem(sim, b));
  if (!hit.length) return;
  sim.buried = sim.buried.filter(b => !hit.includes(b));
  const p = sim.player(pid);
  const safe = hasRelic(sim, 'glove') || sim.hasFx('obsidian');
  const lost = safe || keep ? 0 : sim.lv('helmet') ? Math.floor(p.carry / 2) : p.carry;
  if (lost) {
    p.value = Math.round(p.value * (1 - lost / p.carry));
    p.carry -= lost;
  }
  if (!safe) p.wait = sim.lv('helmet') ? 1 : 2.5;
  sim.events.push({ e: 'trap', to: pid, lost, safe });
}

// 道具
export function tool(sim, pid, c) {
  const p = sim.player(pid);
  if (c.kind === 'dynamite') {
    const cost = dynamiteCost(sim);
    if (!sim.lv('dynamite') || p.fuse > 0 || sim.money < cost || !Number.isInteger(c.cell) || c.cell < 0 || c.cell >= sim.h.length) return;
    const n = sim.yieldOf(sim.take(c.cell, 400 + sim.lv('blast') * 200, 6 + sim.lv('blast')));
    if (!n) return;
    sim.money -= cost;
    p.fuse = 6;
    // 吹き飛んだ分は半値で回収される
    sim.earn(Math.round(n * 0.5 * sim.priceMul()), n);
    sim.events.push({ e: 'boom' });
    return true;
  }
}

// 崩れる山の雪崩
export function digTick(sim, dt) {
  for (const p of Object.values(sim.players)) if (p.fuse > 0) p.fuse -= dt;
  if (sim.vent.daily || sim.mountain !== 'slide' || (sim.slideWait = (sim.slideWait ?? 25) - dt) > 0) return;
  sim.slideWait = 22 + Math.random() * 16;
  const high = [];
  for (let i = 0; i < sim.h.length; i++) if (sim.h[i] > 12) high.push(i);
  if (!high.length) return;
  const center = pick(high);
  if (sim.take(center, 140, 4)) {
    // 取った分は、まわりに崩れ落ちる
    for (let n = 0; n < 140; n++) {
      const a = Math.random() * Math.PI * 2, r = 5 + Math.random() * 6;
      const i = center + Math.round(Math.cos(a) * r) + Math.round(Math.sin(a) * r) * 56;
      if (sim.h[i] !== undefined && !sim.blocked[i]) sim.h[i]++;
    }
    sim.pileVersion++;
    sim.events.push({ e: 'slide' });
  }
}
