import { hitLord } from '../js/venture.js';
import { fmt } from '../js/data.js';
import { LEGENDS } from '../js/legend.js';
import { startLegend } from '../js/venture.js';
import { BRANCHES } from '../js/data.js';
import { rollOdd, oddMul, oddFits, ODD } from '../js/collect.js';
// 中身だけを動かして確かめる： node tools/test-sim.mjs
import assert from 'node:assert';
import { Sim, cellAt, PILE_X, PILE_Z, GRID } from '../js/sim.js';
import { TECH } from '../js/data.js';

const sim = new Sim();
const total = sim.chipsLeft();
console.log('山の枚数', total, ' 激辛', sim.spicy.length);

// 手で掘って売る
const cell = cellAt(PILE_X, PILE_Z + 6);
sim.command('me', { c: 'grab', cell });
assert(sim.player('me').carry > 0);
sim.command('me', { c: 'sell' });
assert(sim.money > 0);

// 工場：アーム → 袋詰め → スキャナー → 出荷口
sim.money = 1e9;
for (let pass = 0; pass < 6; pass++) for (const t of TECH) sim.command('me', { c: 'buy', id: t.id });
assert(sim.lv('boxer') && sim.lv('excavator'));
const z0 = 3;
sim.command('me', { c: 'place', type: 'arm', x: 0, z: z0, dir: 2 });
['belt', 'flavor', 'bagger', 'scanner', 'boxer'].forEach((type, i) => sim.command('me', { c: 'place', type, x: 0, z: z0 + 1 + i, dir: 2 }));
assert.equal(sim.machines.size, 7, '6台が置けること');
const before = sim.stats.earned;
for (let i = 0; i < 600 * 20; i++) sim.tick(0.05);
console.log('10分の売上', Math.round(sim.stats.earned - before), ' 出荷', sim.stats.sold, ' 残り', sim.chipsLeft(), ' 回収', sim.stats.found, ' 電力', sim.power());
assert(sim.stats.earned > before, '自動で売れること');

// 保存して読み直せる
const copy = new Sim(JSON.parse(JSON.stringify(sim.serialize())));
assert.equal(copy.chipsLeft(), sim.chipsLeft());
assert.equal(copy.machines.size, sim.machines.size);

// 激辛は掘り出すと拾える
const s = sim.spicy[0];
if (s) {
  for (let i = 0; i < 500 && !sim.exposed(s); i++) sim.take(s.cell, 20, 6);
  assert(sim.exposed(s), '掘り出せること');
  sim.command('me', { c: 'pick', id: s.id });
  assert(!sim.spicy.includes(s));
}
assert(sim.h.every(v => v >= 0) && sim.h.length === GRID * GRID);
// 第2章：削り切ると扉が出て、仕掛けを解いて脱出すると結末
import { cellX, cellZ } from '../js/sim.js';
import { walkable, VALVES } from '../js/quest.js';
const q2 = new Sim();
q2.command('me', { c: 'q', a: 'fuse', i: 0 });
assert.equal(q2.quest.carried, 0, '扉が出る前は何もできない');
q2.spicy = [];
q2.h.fill(0);
q2.tick(1.1);
assert(q2.quest.open, '削り切ると扉が出る');
const Q = (a, i) => q2.command('me', { c: 'q', a, i });
assert(!walkable(q2.quest, 0, 3.5));
for (const i of [0, 1, 2]) Q('fuse', i);
Q('box');
assert(walkable(q2.quest, 0, 3.5), '電気で扉が開く');
Q('valve', q2.quest.valveOrder[1]);
assert.equal(q2.quest.valveStep, 0, '順番違いは最初から');
for (const i of q2.quest.valveOrder) Q('valve', i);
for (const id of ['aotou', 'habanero', 'mala', 'reaper']) Q('statue', q2.quest.statues.indexOf(id));
assert.equal(q2.quest.statueStep, 4);
Q('core');
assert.equal(q2.quest.holder, null, 'レバーの前は取れない');
for (const i of [0, 1, 2]) Q('lever', i);
Q('core');
assert.equal(q2.quest.holder, 'me');
for (let i = 0; i < 920; i++) q2.tick(0.1);
assert.equal(q2.quest.holder, null, '時間切れで台座に戻る');
Q('core');
Q('exit');
assert(q2.quest.done && q2.events.some(e => e.e === 'ending'));
assert(new Sim(JSON.parse(JSON.stringify(q2.serialize()))).quest.done);
assert.equal(VALVES.length, 4);
// 向きを合わせずに置いたアームも、隣のコンベアへ出す
const q3 = new Sim();
q3.money = 1e6;
q3.command('me', { c: 'buy', id: 'belt' });
q3.command('me', { c: 'buy', id: 'arm' });
const put = (type, x, z, dir) => q3.command('me', { c: 'place', type, x, z, dir });
q3.h.fill(0);
put('arm', -4, 0, 0);
q3.h.fill(0);
for (let x = -3; x < 0; x++) put('belt', x, 0, 1);
put('shipper', 0, 0, 0);
assert.equal(q3.machines.size, 6);
q3.h.fill(0);
for (let i = 0; i < q3.h.length; i++) if (Math.hypot(cellX(i) + 4.5, cellZ(i) - 0.5) < 1.2) q3.h[i] = 5;
for (let t = 0; t < 600; t++) q3.tick(0.1);
assert(q3.stats.sold > 0, 'アームからコンベアを通って出荷される');
// 結末のあと：注文・研究所・暴走ポテチ
import { RANKS, rankOf, bossHp, MILK_DAMAGE } from '../js/endgame.js';
const q4 = new Sim();
const E = (a, more = {}) => q4.command('me', { c: 'end', a, ...more });
E('boss');
assert(!q4.end.boss.active, '結末の前は始められない');
q4.quest.open = q4.quest.done = true;
q4.tick(0.1);
assert.equal(q4.end.orders.length, 0, '事務所を開くまで注文は来ない');
E('open');
q4.tick(0.1);
assert.equal(q4.end.orders.length, 3);
// 注文：ばらのポテチを出荷して達成する
Object.assign(q4.end.orders[0], { kind: 'chips', f: 0, need: 10, got: 0, reward: 500, fame: 10 });
Object.assign(q4.player('me'), { carry: 12, value: 12 });
q4.command('me', { c: 'sell' });
assert.equal(q4.end.filled, 1);
assert.equal(rankOf(q4.end.fame), 1);
q4.tick(0.1);
assert.equal(q4.end.orders.length, 3, '達成したら次の注文が来る');
// 研究所：2つの材料の効果が出る
q4.money = 1e6;
E('research', { x: 'habanero', y: 'gold', name: 'テスト味' });
assert.equal(q4.end.recipes[0].name, 'テスト味');
assert(q4.hasFx('gold') && q4.hasFx('habanero'));
E('research', { x: 'gold', y: 'habanero' });
assert.equal(q4.end.recipes.length, 1, '同じ組み合わせは作れない');
const bag = { k: 'chips', n: 40, v: 40 };
q4.process({ type: 'flavor' }, bag);
assert.equal(bag.f, 2);
const out = q4.pack({ buf: 0, bufValue: 0 }, bag, 40, 40, 'bag', 2.5);
assert.equal(out.f, 2, '袋にも味が引き継がれる');
// 暴走ポテチ：牛乳を投げ切ると勝ち
E('boss');
assert(q4.end.boss.active);
for (let i = 0; i < Math.ceil(bossHp(0) / MILK_DAMAGE); i++) { E('hit'); q4.tick(0.4); }
assert(!q4.end.boss.active && q4.end.boss.level === 1, '倒すと次は強くなる');
E('boss');
for (let i = 0; i < 2500; i++) q4.tick(0.1);
assert(!q4.end.boss.active && q4.end.boss.level === 1, '時間切れ');
const q5 = new Sim(JSON.parse(JSON.stringify(q4.serialize())));
assert.equal(q5.end.recipes[0].name, 'テスト味');
assert.equal(RANKS.length, 5);
// 飾り棚と図鑑は部屋で共有する
const q6 = new Sim();
q6.command('guest', { c: 'shelf', slot: 0, id: 'gold' });
assert.equal(q6.slots[0], null, '持っていないものは飾れない');
q6.command('guest', { c: 'bring', col: { gold: 2, bogus: 5 } });
q6.command('guest', { c: 'shelf', slot: 0, id: 'gold' });
q6.command('host', { c: 'shelf', slot: 2, id: 'gold' });
assert.deepEqual(q6.slots, [null, null, 'gold', null, null, null]);
assert(q6.hasFx('gold') && !q6.col.bogus);
q6.addFound('mala');
assert.equal(q6.slots[0], 'mala');
const q7 = new Sim(JSON.parse(JSON.stringify(q6.serialize())));
assert.deepEqual([q7.slots, q7.col], [q6.slots, q6.col]);
// 畑・品評会・結末後の技術
const q8 = new Sim();
q8.money = 1e9;
q8.command('me', { c: 'buy', id: 'plots' });
assert.equal(q8.lv('plots'), 0, '結末の前は解放できない');
q8.quest.open = q8.quest.done = true;
q8.command('me', { c: 'buy', id: 'plots' });
assert.equal(q8.lv('plots'), 1);
q8.command('me', { c: 'end', a: 'plant', plot: 0, id: 'thunder' });
assert.equal(q8.end.farm.plots[0], null, '親がないと植えられない');
q8.addFound('sansho'); q8.addFound('aotou');
q8.command('me', { c: 'end', a: 'plant', plot: 0, id: 'thunder' });
q8.command('me', { c: 'end', a: 'harvest', plot: 0 });
assert(q8.end.farm.plots[0], '育つ前は収穫できない');
for (let i = 0; i < 1600; i++) q8.tick(0.1);
q8.command('me', { c: 'end', a: 'harvest', plot: 0 });
assert.equal(q8.col.thunder, 1);
assert(q8.walkSpeed(['thunder']) > q8.walkSpeed([]));
q8.command('me', { c: 'end', a: 'claim', id: 'fighter' });
assert.equal(q8.end.trophies.fighter, undefined);
q8.end.boss.level = 3;
const price = q8.priceMul(), money = q8.money;
q8.command('me', { c: 'end', a: 'claim', id: 'fighter' });
assert(q8.end.trophies.fighter && q8.priceMul() > price && q8.money > money);
q8.command('me', { c: 'end', a: 'open' });
q8.command('me', { c: 'buy', id: 'desk' });
q8.tick(0.1);
assert.equal(q8.end.orders.length, 4);
const q9 = new Sim(JSON.parse(JSON.stringify(q8.serialize())));
assert.deepEqual([q9.end.farm, q9.end.trophies], [q8.end.farm, q8.end.trophies]);
// 前の版の保存には畑がないが、読み込める
const old = JSON.parse(JSON.stringify(q8.serialize()));
delete old.end.farm; delete old.end.trophies;
assert.equal(new Sim(old).end.farm.plots.length, 4);
const pick = new Sim();
for (let i = 0; i < 20000; i++) assert(!['thunder', 'storm', 'phoenix', 'dawn', 'crown', 'abyss'].includes(pick.pickType()), '品種は山に出ない');
// 特色ある山と埋蔵物
import { RELICS, MOUNTAINS, exposedItem } from '../js/dig.js';
const d = new Sim();
assert.equal(d.buried.filter(b => b.kind === 'trap').length, 0, '最初の山に罠はない');
assert(d.buried.filter(b => b.kind === 'relic').length === 2);
const relic = d.buried.find(b => b.kind === 'relic');
d.command('me', { c: 'dig', id: relic.id });
assert(d.buried.includes(relic) || exposedItem(d, relic), '埋まっている間は拾えない');
for (let k = 0; k < 400 && !exposedItem(d, relic); k++) d.take(relic.cell, 40, 2);
assert(exposedItem(d, relic), '掘ると顔を出し、それより下は崩れない');
d.command('me', { c: 'dig', id: relic.id });
assert.equal(d.relics[relic.ref], 1);
// 罠：持ち物を落とす。ヘルメットで半分
d.lv = id => (id === 'helmet' ? 1 : 0);
const pl = d.player('me');
pl.carry = 40; pl.value = 40;
d.buried = [{ id: 999, kind: 'trap', cell: relic.cell, layer: 90 }];
d.command('me', { c: 'grab', cell: relic.cell });
pl.wait = 0;
assert(d.events.some(e => e.e === 'trap'));
delete d.lv;
// 次の山：下の層か、運んでくる山を選ぶ
const n = new Sim();
n.quest.open = n.quest.done = true;
n.spicy = [];
n.tick(0.1);
assert.equal(n.offers.length, 3);
const v0 = n.priceMul();
const found = JSON.stringify([n.relics, n.end.story.pages]);
n.command('me', { c: 'next', pick: 'down' });
assert.equal(n.depth, 1);
assert.equal(JSON.stringify([n.relics, n.end.story.pages]), found, '掘り残しは手に入らない');
assert(n.spicy.length && n.chipsLeft() > 0);
n.spicy = []; n.tick(0.1);
const kind = n.offers[1];
n.command('me', { c: 'next', pick: 1 });
assert(n.depth === 0 && n.mountain === kind);
if (MOUNTAINS[kind].only) assert(n.spicy.some(x => x.type === MOUNTAINS[kind].only));
n.spicy = []; n.tick(0.1); n.command('me', { c: 'next', pick: 9 });
assert.equal(n.spicy.length, 0, '無い候補は選べない');
const n2 = new Sim(JSON.parse(JSON.stringify(n.serialize())));
assert.deepEqual([n2.mountain, n2.depth, n2.buried, n2.offers], [n.mountain, n.depth, n.buried, n.offers]);
for (let k = 0; k < 500; k++) assert(!Object.values(MOUNTAINS).some(m => m.only === n.pickType()), '山限定は混ざらない');
assert(RELICS.length >= 10);
// 物語：掘って第3章から2つの結末まで通す
const t = new Sim();
t.quest.open = t.quest.done = true;
const tick = () => { t.tick(0.1); return t.end.story.step; };
const story = c => t.command('me', { c: 'end', a: 'story', ...c });
const digUp = k => {
  for (let j = 0; j < 30 && !t.buried.some(b => b.kind === k); j++) tick();
  const b = t.buried.find(x => x.kind === k);
  assert(b, `${k} が埋まっている`);
  for (let m = 0; m < 600 && !exposedItem(t, b); m++) t.take(b.cell, 40, 2);
  t.command('me', { c: 'dig', id: b.id });
};
assert.equal(tick(), 0);
for (let i = 0; i < 4; i++) digUp('page');
assert.equal(tick(), 1);
t.depth = 2;
assert.equal(tick(), 2);
t.col.swamp = t.col.quake = 1;
assert.equal(tick(), 3);
t.depth = 5;
digUp('core');
assert.equal(tick(), 4);
story({ kind: 'fire', i: 0 });
assert.equal(t.end.story.fire, 0, '順番違いは消える');
for (const i of [2, 0, 3, 1, 4]) story({ kind: 'fire', i });
assert.equal(t.end.story.step, 5);
const priceBefore = t.priceMul();
story({ kind: 'choose', v: 'share' });
assert(t.end.story.choice === 'share' && t.priceMul() > priceBefore);
assert.equal(new Sim(JSON.parse(JSON.stringify(t.serialize()))).end.story.choice, 'share');
// 道具の育成・鉱脈・化石
import { GEAR, FOSSILS, fossilMul, dailyPile, jstDate } from '../js/venture.js';
const g = new Sim();
assert.equal(g.buried.filter(b => b.kind === 'ore').length, 6, '鉱脈が1本ある');
g.money = 1e7; g.vent.ore = 50; g.vent.shard = 5;
const V = (a, more = {}) => g.command('me', { c: 'vent', a, ...more });
V('forge'); V('forge'); V('forge'); V('forge');
assert.equal(g.vent.gear, GEAR.length - 1);
V('gear');
assert.equal(g.player('me').gear, 0, '持ち替えると一周する');
const digAt = b => { for (let k = 0; k < 800 && g.h[b.cell] > b.layer + 1; k++) g.take(b.cell, 40, 2); };
const first = g.buried.find(b => b.kind === 'ore' && b.seq === 0);
digAt(first);
const ore = g.vent.ore;
g.command('me', { c: 'dig', id: first.id });
assert(g.vent.ore > ore && g.buried.find(b => b.seq === 1).hint, '次の塊が光る');
FOSSILS[0].parts.forEach((_, i) => { (g.vent.fossils[FOSSILS[0].id] ??= [])[i] = true; });
assert(Math.abs(fossilMul(g) - 1.1) < 1e-9);
// 巨大な一枚：2人なら早い
for (let n = 0; n < 50 && !g.buried.some(b => b.kind === 'giant'); n++) g.newPile();
const giant = g.buried.find(b => b.kind === 'giant');
assert(giant, '巨大な一枚が埋まる');
digAt(giant);
let steps = 0;
while (g.buried.includes(giant) && steps < 200) {
  for (const id of ['a', 'b']) g.command(id, { c: 'vent', a: 'pull', id: giant.id });
  g.tick(0.1); steps++;
}
assert(steps < 40 && !g.buried.includes(giant), '2人で引くと早く抜ける');
// 山の主
const l = new Sim();
l.quest.open = l.quest.done = true;
l.depth = 3; l.newPile();
assert(l.vent.lord && !l.vent.lord.awake && !l.vent.hazard);
for (let k = 0; k < 3000 && !l.vent.lord.awake; k++) { l.take(28 * 56 + 28 + (k % 7 - 3) * 2 + (k % 5 - 2) * 112, 40, 4); l.tick(0.01); }
assert(l.vent.lord.awake, '掘ると目を覚ます');
for (let k = 0; k < 200 && l.vent.lord; k++) { l.player('me').wait = 0; l.command('me', { c: 'grab', cell: 28 * 56 + 28 }); }
assert(!l.vent.lord && l.vent.shard === 1 && l.vent.lords === 1);
// 熱い層：熱すぎると掴めず、水で冷ます
const h = new Sim();
h.vent.hazard = 'heat'; h.vent.heat = 100;
const hc = h.h.findIndex(x => x > 20);
h.command('me', { c: 'grab', cell: hc });
assert.equal(h.player('me').carry, 0);
h.command('me', { c: 'vent', a: 'water' });
h.command('me', { c: 'vent', a: 'splash' });
assert(h.vent.heat < 100);
// 今日の山：同じ日は同じ形。終わると元の山に戻る
const blocked = new Uint8Array(56 * 56);
assert.deepEqual(dailyPile('2026-12-30', blocked), dailyPile('2026-12-30', blocked));
const y = new Sim();
const before_h = JSON.stringify([y.h, y.spicy, y.buried]);
y.command('me', { c: 'vent', a: 'daily' });
assert(y.vent.daily && y.vent.daily.date === jstDate() && !y.spicy.length);
y.player('me').wait = 0;
y.command('me', { c: 'grab', cell: y.h.findIndex(x => x > 20) });
assert(y.vent.daily.scores.me > 0 && y.player('me').carry === 0);
const y2 = new Sim(JSON.parse(JSON.stringify(y.serialize())));
assert(y2.vent.daily, '途中で保存しても続きから');
for (let k = 0; k < 1300; k++) y2.tick(0.1);
assert(!y2.vent.daily && y2.money > 0);
assert.equal(JSON.stringify([y2.h, y2.spicy, y2.buried]), before_h, '元の山に戻る');
// 図鑑：掘り続けると変わりポテチが出て、実績の賞金は一度だけ
const z = new Sim();
for (let k = 0; k < 45; k++) rollOdd(z, 'me', () => 0.999);
assert.equal(Object.values(z.odd).reduce((a, b) => a + b, 0), 1, '45回目には必ず出る');
for (let k = 0; k < 4000; k++) rollOdd(z, 'me');
assert(ODD.filter(o => oddFits(z, o)).every(o => z.odd[o.id]), '出る条件の物は集まりきる');
assert(ODD.every(o => oddFits(z, o) || !z.odd[o.id]), '条件外の物は出ない');
assert.equal(oddMul(z), 1.2);
const zm = z.money;
z.tick(1.1);
assert(z.badges.odd12 && z.money > zm);
const zm2 = z.money;
z.tick(1.1);
assert.equal(z.money, zm2);
const z2 = new Sim(JSON.parse(JSON.stringify(z.serialize())));
assert.deepEqual([z2.odd, z2.badges], [z.odd, z.badges]);
// 地下は深いほど山のポテチが多い
const amount = [0, 1, 3, 8, 15].map(d => { const s = new Sim(); s.depth = d; s.newPile(); return s.chipsLeft(); });
assert(amount.every((n, i) => !i || n > amount[i - 1]), `深いほど多い ${amount}`);
console.log('地下の枚数', amount.join(' '));
// 技術：同じ列・行に重ならず、前提がそろっていて、追加分が効く
assert.equal(new Set(TECH.map(t => `${t.col},${t.row}`)).size, TECH.length);
assert(TECH.every(t => BRANCHES[t.col] && t.req.every(r => TECH.some(x => x.id === r))));
const tc = new Sim();
tc.depth = 4;
const stat = () => [tc.grabAmount(tc.player('me')), tc.capacity(), tc.priceMul(), tc.beltSpeed(), tc.armAmount('arm'), tc.power().supply];
const plain = stat();
for (const id of ['dual', 'suit', 'container', 'futures', 'appraise', 'maglev', 'twinarm', 'battery']) tc.tech[id] = 1;
assert(stat().every((v, i) => v > plain[i]), `${plain} → ${stat()}`);
console.log('技術', TECH.length, '種', TECH.reduce((a, t) => a + t.max, 0), '段階');
// 伝説の山：順に解放され、制覇すると証がつき、元の山に戻る
const q = new Sim();
startLegend(q, 'gold');
assert(!q.vent.daily, '結末の前は挑めない');
q.quest.open = q.quest.done = true;
startLegend(q, 'seal');
assert(!q.vent.daily, '前の山が先');
assert(!q.techOpen(TECH.find(t => t.id === 'godhand')));
for (const l of LEGENDS) {
  const before = JSON.stringify([q.h, q.spicy, q.buried]);
  q.command('me', { c: 'vent', a: 'legend', id: l.id });
  assert.equal(q.vent.daily.legend, l.id);
  for (const b of q.buried.filter(x => x.kind === l.goal)) {
    q.h[b.cell] = b.layer;
    q.command('me', { c: 'dig', id: b.id });
  }
  assert(!q.vent.daily && q.vent.crests[l.id], l.name);
  assert.equal(JSON.stringify([q.h, q.spicy, q.buried]), before);
}
assert(q.techOpen(TECH.find(t => t.id === 'earthking')));
q.command('me', { c: 'vent', a: 'legend', id: 'mine' });
q.vent.daily.time = 0.05;
q.tick(0.1);
assert(!q.vent.daily, '時間切れで戻る');
// 強化：お金が足りるだけ買えて、売値がインフレする。ボスへの攻撃も上がる
const u = new Sim();
const price0 = u.priceMul();
u.command('me', { c: 'up', id: 'price' });
assert(!u.up.price, 'お金が無いと買えない');
u.money = 1e12;
u.command('me', { c: 'up', id: 'price', max: true });
assert(u.up.price > 20 && u.priceMul() > price0 * 1000);
u.money = 1e9;
u.command('me', { c: 'up', id: 'boss', max: true });
u.command('me', { c: 'up', id: 'auto' });
const m0 = u.money;
u.tick(2);
assert(u.money > m0);
u.vent.lord = { hp: 60, max: 60, awake: true, shake: 9 };
hitLord(u, 1);
assert(!u.vent.lord || u.vent.lord.hp < 59);
assert.deepEqual(new Sim(JSON.parse(JSON.stringify(u.serialize()))).up, u.up);
assert.equal(fmt(123456789012), '1235億');
// v0.16.1 の修正
{
const fresh = () => { const s = new Sim(); s.quest.open = s.quest.done = true; return s; };
const w = fresh();
w.vent.lord = { hp: 100, max: 100, awake: true, shake: 9 };
w.command('me', { c: 'tool', kind: 'dynamite', cell: 100 });
assert.equal(w.vent.lord.hp, 100, '持っていないダイナマイトでは削れない');
const g = fresh();
g.addMachine('generator', 1, 8, 0);
const gb = g.addMachine('belt', 0, 8, 1);
gb.items.push({ k: 'spicy', type: 'habanero', n: 1, v: 1, p: 0.5 });
const before = g.spicy.length;
for (let i = 0; i < 100; i++) g.tick(0.1);
assert(!gb.items.length && g.spicy.length === before + 1, '発電機の前で詰まらず山へ戻る');
const d = fresh();
d.command('me', { c: 'vent', a: 'daily' });
d.command('me', { c: 'end', a: 'boss' });
assert(!d.end.boss.active, '挑戦中はボス戦を始められない');
const playDaily = () => {
  if (!d.vent.daily) d.command('me', { c: 'vent', a: 'daily' });
  d.vent.daily.scores.me = 100;
  d.vent.daily.time = 0.05;
  const m = d.money;
  d.tick(0.1);
  return d.money - m;
};
assert(playDaily() > 0 && playDaily() === 0, '今日の山の報酬は1日1回');
const b2 = fresh();
b2.command('me', { c: 'bring', col: {}, badges: { spicy1: true, bogus: true } });
assert(b2.badges.spicy1 && !b2.badges.bogus);
}
console.log('OK');
