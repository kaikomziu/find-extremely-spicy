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
console.log('OK');
