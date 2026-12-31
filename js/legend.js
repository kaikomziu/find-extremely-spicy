// 伝説の山：結末のあとに挑む、特別なルールの山。数値だけをここに置く
const L = (id, name, time, goal, need, traps, tall, reward, desc) => ({ id, name, time, goal, need, traps, tall, reward, desc });

export const LEGENDS = [
  L('gold', '黄金の山', 150, 'chest', 8, 0, 1, 2000000, '宝箱が8個埋まっている。全部開けろ。'),
  L('seal', '封印の山', 180, 'seal', 6, 8, 1, 5000000, '6つの封印石を掘り出せ。罠が少し混ざる。'),
  L('mine', '地雷の山', 180, 'chest', 6, 40, 1, 10000000, '罠だらけの中から宝箱を6個。罠を踏むと残り時間が8秒減る。'),
  L('tower', '塔の山', 200, 'seal', 1, 6, 1.45, 20000000, '高くそびえる山。いちばん底の封印石を1つ掘り出せ。'),
  L('king', '王の山', 240, 'seal', 10, 20, 1.3, 50000000, '大きな山に封印石が10個。最後の試練。'),
];
export const legendById = id => LEGENDS.find(l => l.id === id);
export const crestCount = sim => Object.keys(sim.vent.crests).length;
// 前の伝説を制覇すると、次に挑める
export const legendOpen = (sim, i) => sim.quest.done && (i === 0 || !!sim.vent.crests[LEGENDS[i - 1].id]);
export const crestMul = sim => 1 + crestCount(sim) * 0.15;
