// 結末のあとの遊びその2：激辛畑（新しい品種を育てる）と品評会。状態は end にまとめて全員で共有する
import { SPICY, byId } from './data.js';

export const HYBRIDS = SPICY.filter(s => s.from);
export const plotCount = sim => 1 + sim.lv('plots');
export const growSpeed = sim => (sim.hasFx('dawn') ? 2 : 1) * (sim.end.story.choice === 'seal' ? 2 : 1) / (1 - sim.lv('soil') * 0.15);
export const canPlant = (sim, s) => s.from.every(id => sim.col[id]);

const hybridOwned = sim => sim.slots.filter(id => id && byId(id)?.from).length;
const grownKinds = sim => Object.keys(sim.end.farm.grown).length;
const activeMul = sim => sim.end.recipes[sim.end.active]?.mul ?? 0;

// 品評会の審査員。now / need で進み具合を出す
export const JUDGES = [
  { id: 'master', name: '老舗の大旦那', want: '研究所の味で売値×2.2以上のものを使っていること', now: activeMul, need: 2.2 },
  { id: 'mayor', name: '町長', want: '注文を10件やりとげること', now: sim => sim.end.filled, need: 10 },
  { id: 'farmer', name: '名人農家', want: '畑で3種類の品種を収穫すること', now: grownKinds, need: 3 },
  { id: 'fighter', name: '武闘家', want: '暴走ポテチを3回鎮めること', now: sim => sim.end.boss.level, need: 3 },
  { id: 'gourmet', name: '美食王', want: '飾り棚に畑の品種を3つ飾ること', now: hybridOwned, need: 3 },
];
export const trophyCount = sim => Object.keys(sim.end.trophies).length;
export const trophyReward = sim => 2000000 * (trophyCount(sim) + 1);

export function extraCommand(sim, c) {
  const e = sim.end;
  switch (c.a) {
    case 'plant': {
      const s = byId(c.id);
      if (!s?.from || !Number.isInteger(c.plot) || c.plot < 0 || c.plot >= plotCount(sim)) break;
      if (e.farm.plots[c.plot] || !canPlant(sim, s) || sim.money < s.cost) break;
      sim.money -= s.cost;
      e.farm.plots[c.plot] = { id: s.id, left: s.grow };
      break;
    }
    case 'harvest': {
      const p = e.farm.plots[c.plot];
      if (!p || p.left > 0) break;
      e.farm.plots[c.plot] = null;
      const n = sim.lv('twin') ? 2 : 1;
      for (let i = 0; i < n; i++) sim.addFound(p.id);
      e.farm.grown[p.id] = (e.farm.grown[p.id] || 0) + n;
      sim.events.push({ e: 'harvest', type: p.id, n });
      break;
    }
    case 'claim': {
      const j = JUDGES.find(x => x.id === c.id);
      if (!j || e.trophies[j.id] || j.now(sim) < j.need) break;
      const reward = trophyReward(sim);
      e.trophies[j.id] = true;
      sim.money += reward;
      e.fame += 20;
      sim.events.push({ e: 'trophy', name: j.name, reward, all: trophyCount(sim) === JUDGES.length });
      break;
    }
  }
}

export function extraTick(sim, dt) {
  for (const p of sim.end.farm.plots) if (p && p.left > 0) p.left = Math.max(0, p.left - dt * growSpeed(sim));
}
