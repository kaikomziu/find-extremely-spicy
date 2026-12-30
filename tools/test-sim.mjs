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
console.log('OK');
