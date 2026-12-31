// 結末のあとに遊ぶ3つの要素：注文と評判、研究所、暴走ポテチ。状態は全員で共有する
import { upMul } from './upgrade.js';
import { byId } from './data.js';
import { extraCommand } from './extra.js';
import { newStory, storyCommand, storyTick } from './story.js';

export const RANKS = [
  { fame: 0, name: '町の工場' }, { fame: 10, name: '評判の工場' }, { fame: 30, name: '人気ブランド' },
  { fame: 70, name: '全国区' }, { fame: 150, name: '伝説の激辛工場' },
];
export const rankOf = fame => RANKS.reduce((r, x, i) => (fame >= x.fame ? i : r), 0);
export const rankMul = fame => 1 + rankOf(fame) * 0.15;

export const KIND_NAME = { chips: 'ポテチ（ばら）', bag: '袋詰め', box: '箱詰め' };
export const FLAVOR_NAME = ['味はおまかせ', '味付き', '自家製の味'];
const CLIENTS = ['駄菓子屋たなか', '居酒屋まんぷく', '激辛同好会', '駅の売店', '映画館シネ辛', '海辺の旅館', '大学の学食', '深夜のコンビニ'];

export const TANKS = [{ x: -11, z: 8 }, { x: 11, z: 8 }];
export const MILK_DAMAGE = 40;
export const BOSS_TIME = 240;

export const newEnd = () => ({
  fame: 0, orders: [], nextOrder: 1, filled: 0,
  recipes: [], active: -1,
  boss: { active: false, level: 0, hp: 0, max: 0, x: 0, z: -5, tx: 0, tz: -5, time: 0, rest: 0 },
  farm: { plots: [null, null, null, null], grown: {} }, trophies: {}, story: newStory(),
});

export const activeRecipe = sim => sim.end.recipes[sim.end.active] ?? null;
export const researchCost = sim => 100000 * (sim.end.recipes.length + 1);
export const recipeMul = (a, b) => Math.round((1.6 + (byId(a).heat + byId(b).heat) / 220) * 100) / 100;
export const bossHp = level => Math.round(600 * Math.pow(1.3, level));

const pick = list => list[Math.floor(Math.random() * list.length)];

export function makeOrder(sim) {
  const e = sim.end;
  const rank = rankOf(e.fame);
  const kinds = ['chips'];
  if (sim.lv('bagger')) kinds.push('bag', 'bag');
  if (sim.lv('boxer')) kinds.push('box', 'box');
  const kind = pick(kinds);
  const flavors = [0, 0];
  if (sim.lv('flavor')) flavors.push(1);
  if (sim.lv('flavor') && e.recipes.length) flavors.push(2, 2);
  const f = pick(flavors);
  const base = { chips: 600, bag: 12, box: 3 }[kind];
  const need = Math.round(base * (1 + Math.random() * 1.5) * (1 + rank * 0.6));
  const unit = { chips: 1, bag: 100, box: 960 }[kind] * [1, 1.6, 2.2][f];
  const limit = Math.round(({ chips: 240, bag: 360, box: 480 }[kind] + f * 60) * (1 + sim.lv('courier') * 0.3));
  return {
    id: e.nextOrder++, client: pick(CLIENTS), kind, f, need, got: 0, left: limit,
    reward: Math.round(need * unit * sim.priceMul() * 3 * (1 + sim.lv('ads') * 0.25)),
    fame: { chips: 1, bag: 2, box: 3 }[kind] + f,
  };
}

// 出荷口に届いた品物を注文にあてる（古い注文から）
export function onShip(sim, item) {
  const e = sim.end;
  if (!sim.quest.done || !e.officeOn) return;
  const kind = item.k;
  const amount = kind === 'chips' ? item.n : 1;
  const o = e.orders.find(x => x.kind === kind && (x.f === 0 || x.f === (item.f ?? 0)));
  if (!o) return;
  o.got += amount;
  if (o.got < o.need) return;
  e.orders.splice(e.orders.indexOf(o), 1);
  const before = rankOf(e.fame);
  e.fame += o.fame;
  e.filled++;
  const reward = Math.round(o.reward * (sim.hasFx('crown') ? 1.5 : 1));
  sim.money += reward;
  sim.events.push({ e: 'order', client: o.client, reward, fame: o.fame });
  if (rankOf(e.fame) > before) sim.events.push({ e: 'rank', name: RANKS[rankOf(e.fame)].name });
}

export function endCommand(sim, pid, c) {
  const e = sim.end;
  if (!sim.quest.done) return;
  switch (c.a) {
    // 事務所を一度開いた工場だけ、注文が始まる
    case 'open':
      e.officeOn = true;
      break;
    case 'plant': case 'harvest': case 'claim':
      extraCommand(sim, c);
      break;
    case 'story':
      storyCommand(sim, c);
      break;
    case 'skip': {
      const i = e.orders.findIndex(o => o.id === c.id);
      if (i >= 0) e.orders.splice(i, 1);
      break;
    }
    case 'research': {
      const a = byId(c.x), b = byId(c.y);
      if (!a || !b || a === b) break;
      if (e.recipes.some(r => (r.x === a.id && r.y === b.id) || (r.x === b.id && r.y === a.id))) break;
      const cost = researchCost(sim);
      if (sim.money < cost) break;
      sim.money -= cost;
      const name = String(c.name ?? '').trim().slice(0, 14) || `${a.name.slice(0, 4)}×${b.name.slice(0, 4)}`;
      e.recipes.push({ name, x: a.id, y: b.id, mul: recipeMul(a.id, b.id) });
      e.active = e.recipes.length - 1;
      sim.events.push({ e: 'recipe', name });
      break;
    }
    case 'use':
      if (c.i === -1 || e.recipes[c.i]) e.active = c.i;
      break;
    case 'boss': {
      const b = e.boss;
      if (b.active || sim.vent.daily) break;    // 今日の山・伝説の山の最中は始められない
      Object.assign(b, { active: true, max: bossHp(b.level), hp: bossHp(b.level), x: 0, z: -5, tx: 6, tz: 4, time: BOSS_TIME + (sim.lv('boots') ? 60 : 0), rest: 3 });
      sim.events.push({ e: 'boss', kind: 'start' });
      break;
    }
    case 'hit': {
      const p = sim.player(pid);
      if (!e.boss.active || p.throwWait > 0) break;
      p.throwWait = 0.3;
      damage(sim, MILK_DAMAGE * (1 + sim.lv('icemilk') * 0.3) * (1 + sim.lv('bottle') * 0.15) * (sim.hasFx('abyss') ? 2 : 1));
      break;
    }
  }
}

function damage(sim, amount) {
  amount *= upMul(sim, 'boss');
  const b = sim.end.boss;
  b.hp = Math.max(0, b.hp - amount);
  if (b.hp > 0) return;
  b.active = false;
  b.level++;
  const reward = Math.round(500000 * b.level * Math.min(20, sim.priceMul()));
  sim.money += reward;
  sim.end.fame += 5 + b.level * 2;
  sim.events.push({ e: 'boss', kind: 'win', reward, level: b.level });
}

export function endTick(sim, dt) {
  if (!sim.quest.done) return;
  const e = sim.end;
  for (const p of Object.values(sim.players)) if (p.throwWait > 0) p.throwWait -= dt;
  for (let i = e.orders.length - 1; i >= 0; i--) if ((e.orders[i].left -= dt) <= 0) e.orders.splice(i, 1);
  storyTick(sim);
  if (e.officeOn) while (e.orders.length < 3 + sim.lv('desk')) e.orders.push(makeOrder(sim));

  const b = e.boss;
  if (!b.active) return;
  if ((b.time -= dt) <= 0) {
    b.active = false;
    sim.events.push({ e: 'boss', kind: 'lose' });
    return;
  }
  if (b.rest > 0) b.rest -= dt;
  else {
    const dx = b.tx - b.x, dz = b.tz - b.z, d = Math.hypot(dx, dz);
    const step = (1.8 + Math.min(2, b.level * 0.2)) * dt;
    if (d <= step) {
      // 次の行き先。半分は機械のあるあたりへ向かう
      const machines = [...sim.machines.values()].filter(m => m.type === 'arm' || m.type === 'excavator');
      const to = machines.length && Math.random() < 0.5 ? pick(machines) : null;
      b.tx = to ? to.x + 0.5 : Math.random() * 28 - 14;
      b.tz = to ? to.z + 0.5 : Math.random() * 24 - 12;
      b.rest = 2.5;
    } else { b.x += (dx / d) * step; b.z += (dz / d) * step; }
  }
  // 近くのアームと掘削機が殴る
  const eff = sim.power().eff;
  let hit = 0;
  for (const m of sim.machines.values()) {
    if (m.type !== 'arm' && m.type !== 'excavator') continue;
    if (Math.hypot(m.x + 0.5 - b.x, m.z + 0.5 - b.z) < sim.armRange(m.type) + 2.5) hit += m.type === 'excavator' ? 18 : 5;
  }
  if (hit) damage(sim, hit * eff * dt);
}
