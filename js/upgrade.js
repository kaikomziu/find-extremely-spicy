// 強化：技術ツリーとは別の、何度でも買える伸びしろ。お金がインフレしていく遊び
// step は1レベルごとの倍率。every10 は10レベルごとにさらに2倍
const U = (id, name, base, grow, max, desc, step, every10 = false) => ({ id, name, base, grow, max, desc, step, every10 });

export const UPGRADES = [
  U('price', '💰 味の研究', 2000, 1.6, 300, '売値が上がる', 1.3, true),
  U('digit', '🚀 桁上げ', 1e7, 30, 40, '売値がまるごと10倍', 10),
  U('grab', '⛏ 腕力', 1500, 1.55, 40, 'つかむ量が増える', 1.2, true),
  U('cap', '🎒 荷づくり', 1000, 1.5, 60, '持てる量が増える', 1.25, true),
  U('arm', '🦾 機械の油差し', 5000, 1.6, 60, 'アームと掘削機の掘る量が増える', 1.2, true),
  U('hand', '👟 身のこなし', 4000, 2.2, 20, '歩くのと掴むのが速くなる', 1.04),
  U('boss', '⚔ ボス退治', 2500, 1.5, 100, 'ボス（山の主・暴走ポテチ）への攻撃が上がる', 1.35, true),
  U('auto', '🏦 通販サイト', 10000, 1.5, 300, '何もしなくても毎秒お金が入る', 1.3, true),
];
export const upById = id => UPGRADES.find(u => u.id === id);

export const upLv = (sim, id) => sim.up[id] || 0;
export const mulAt = (u, lv) => Math.pow(u.step, lv) * (u.every10 ? Math.pow(2, Math.floor(lv / 10)) : 1);
export const upMul = (sim, id) => mulAt(upById(id), upLv(sim, id));
export const upCost = (sim, u) => Math.round(u.base * Math.pow(u.grow, upLv(sim, u.id)));
export const autoAt = lv => (lv ? Math.round(500 * lv * mulAt(upById('auto'), lv)) : 0);

// max なら、買えるだけ買う
export function buyUpgrade(sim, id, max = false) {
  const u = upById(id);
  if (!u) return;
  let n = 0;
  while (upLv(sim, id) < u.max && sim.money >= upCost(sim, u)) {
    sim.money -= upCost(sim, u);
    sim.up[id] = upLv(sim, id) + 1;
    n++;
    if (!max) break;
  }
  if (n) sim.events.push({ e: 'up', name: u.name, level: sim.up[id] });
}

export function upgradeTick(sim, dt) {
  if (!upLv(sim, 'auto') || (sim.autoWait = (sim.autoWait ?? 0) + dt) < 1) return;
  const sec = Math.floor(sim.autoWait);
  sim.autoWait -= sec;
  sim.money += autoAt(upLv(sim, 'auto')) * sec;
}
