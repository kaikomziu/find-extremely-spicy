// ゲームの中身（描画なし）。一人のときもマルチのホストも、これを進めるだけ
import { SPICY, TECH, MACHINES, SLOTS, STANDS } from './data.js';
import { newQuest, questCommand, questTick, HATCH } from './quest.js';
import { newEnd, endCommand, endTick, onShip, activeRecipe, rankMul } from './endgame.js';
import { extraTick, trophyCount } from './extra.js';
import { newDig, mountainOf, MOUNTAINS, depthValue, digGrab, hasRelic, rollOffers, buryAll, buryStory, exposedItem, collect, checkTraps, tool, digTick } from './dig.js';
import { newVent, ventPile, ventGrab, ventCommand, ventTick, ventFloors, gearOf, fossilMul, hitLord } from './venture.js';
import { rollOdd, oddMul, checkBadges, BADGES } from './collect.js';
import { crestCount, crestMul } from './legend.js';
import { upMul, upLv, buyUpgrade, upgradeTick } from './upgrade.js';

export const GRID = 56, CELL = 0.28, LAYER = 0.09, CHIPS = 3;  // CHIPS = 1段あたりの枚数
export const PILE_X = 0, PILE_Z = -5;
export const ROOM = 20;                                        // 床は -20〜20
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];        // 北・東・南・西
// 見た目の高さは天井の照明に当たらないところで止めて、それより深い分は1段の枚数を増やす
const MAX_HEIGHT = 80, DEPTH_HEIGHT = 6;
const R = 26, SLOPE = 4, SPICY_PER_PILE = 5;
const CLEAR_RATE = 0.02;   // 残りがこの割合になったら、かすを掃いて床が出る
const HALF = (GRID - 1) / 2;

export const cellX = i => (i % GRID - HALF) * CELL + PILE_X;
export const cellZ = i => (Math.floor(i / GRID) - HALF) * CELL + PILE_Z;
export function cellAt(x, z) {
  const gx = Math.round((x - PILE_X) / CELL + HALF), gz = Math.round((z - PILE_Z) / CELL + HALF);
  return gx < 0 || gz < 0 || gx >= GRID || gz >= GRID ? -1 : gz * GRID + gx;
}
const key = (x, z) => `${x},${z}`;

export class Sim {
  constructor(data) {
    this.events = [];          // 画面に知らせる出来事
    this.players = {};         // id -> { carry, carryValue, wait, fx }
    this.hostId = 'me';
    this.machines = new Map();
    this.blocked = new Uint8Array(GRID * GRID);
    this.h = new Array(GRID * GRID).fill(0);
    this.spicy = [];
    this.money = 0;
    this.tier = 0;
    this.tech = {};
    this.stats = { sold: 0, earned: 0, found: 0, time: 0 };
    this.pileVersion = 0;
    this.machineVersion = 0;
    this.quest = newQuest();
    this.end = newEnd();
    this.slots = Array(SLOTS).fill(null);     // 飾り棚（部屋の全員で共有）
    this.col = {};                            // 見つけた激辛と枚数（部屋の全員で共有）
    this.stand = 'plate';
    this.odd = {};                            // 変わりポテチと枚数
    this.badges = {};
    this.oddWait = 0;
    this.up = {};                             // 強化のレベル
    Object.assign(this, newDig());
    this.vent = newVent();
    this.pileStart = 117000;
    this.dense = 1;                           // 1段に詰まっている量の倍率
    this.checkWait = 0;
    this.nextId = 1;
    if (data) {
      this.load(data);
      if (!data.buried && this.chipsLeft()) buryAll(this);
    }
    else {
      this.addMachine('shipper', 0, 9, 0).fixed = true;
      this.newPile();
    }
  }

  lv(id) { return this.tech[id] || 0; }
  player(id) { return (this.players[id] ??= { carry: 0, value: 0, wait: 0, fx: [] }); }
  // 研究所で作った味を使っている間は、材料2つの効果が全員に出る
  recipeFx() { const r = activeRecipe(this); return r ? [r.x, r.y] : []; }
  hasFx(fx) { return this.slots.includes(fx) || this.recipeFx().includes(fx); }

  // 見つけた激辛を図鑑に加え、棚が空いていれば飾る
  addFound(type) {
    this.col[type] = (this.col[type] || 0) + 1;
    const empty = this.slots.indexOf(null);
    if (empty >= 0 && !this.slots.includes(type)) this.slots[empty] = type;
  }

  // ---- 能力値 ----
  grabAmount(p) {
    let n = 6 + this.lv('hand') * 4 + this.lv('tongs') * 20;
    if (this.lv('scoop')) n *= 2;
    if (this.lv('vacuum')) n *= 3;
    n *= (1 + this.lv('gloves') * 0.3) * (this.hasFx('phoenix') ? 2 : 1) * (this.hasFx('icefang') ? 1.4 : 1)
      * digGrab(this) * (this.end.story.choice === 'seal' ? 1.5 : 1);
    n *= (1 + this.lv('godhand') * 0.5) * (crestCount(this) >= 5 ? 1.5 : 1);
    n *= (1 + this.lv('dual') * 0.25) * (1 + this.lv('suit') * 0.05 * this.depth);
    return Math.round(n * upMul(this, 'grab') * (this.hasFx('habanero') ? 1.5 : 1));
  }
  grabDelay() { return Math.max(0.12, 0.55 * Math.pow(0.88, this.lv('quick'))) * (this.lv('vacuum') ? 0.6 : 1) / upMul(this, 'hand'); }
  reach() { return 2.6 + (hasRelic(this, 'ring') ? 0.6 : 0) + this.lv('tongs') * 0.7 + this.lv('scoop') * 0.4; }
  capacity() {
    let n = 60 + this.lv('basket') * 80;
    if (this.lv('cart')) n *= 3;
    return Math.round((n + this.lv('forklift') * 1500) * (1 + this.lv('container') * 0.5) * (1 + this.lv('kingbag')) * upMul(this, 'cap'));
  }
  walkSpeed(fx) { return 3.4 * (1 + this.lv('walk') * 0.08) * (1 + this.lv('shoes') * 0.2) * (fx.includes('sansho') ? 1.25 : 1) * (fx.includes('thunder') ? 1.5 : 1) * (1 + this.lv('swift') * 0.15) * upMul(this, 'hand'); }
  priceMul() {
    return (1 + this.lv('price') * 0.1) * (1 + this.lv('brand') * 0.25) * (1 + this.lv('export') * 0.5)
      * Math.pow(1.6, this.tier) * (this.hasFx('gold') ? 1.25 : 1) * rankMul(this.end.fame) * (1 + trophyCount(this) * 0.1) * (this.end.story.choice === 'share' ? 1.5 : 1)
      * mountainOf(this).value * depthValue(this) * (this.hasFx('swamp') ? 1.2 : 1) * fossilMul(this) * oddMul(this) * (1 + this.lv('futures') * 0.2) * (1 + this.lv('appraise') * 0.03 * this.depth)
      * crestMul(this) * (1 + this.lv('abacus') * 0.5) * (1 + this.lv('earthking')) * (1 + this.lv('endless') * 0.05)
      * upMul(this, 'price') * upMul(this, 'digit');
  }
  beltSpeed() { return (0.8 + this.lv('motor') * 0.3) * (this.lv('express') ? 1.5 : 1) * (this.hasFx('bluefire') ? 1.2 : 1) * (1 + this.lv('maglev') * 0.2); }
  armRange(type) { return (type === 'excavator' ? 4.5 : 1.9) + this.lv('armreach') * 0.6; }
  armPeriod(type) { return (type === 'excavator' ? 0.7 : 2.2) * Math.pow(0.88, this.lv('armspd')); }
  armAmount(type) { return Math.round(((type === 'excavator' ? 60 : 12) + this.lv('armload') * (type === 'excavator' ? 15 : 5)) * (1 + this.lv('blade') * 0.25) * (hasRelic(this, 'gear') ? 1.2 : 1) * (1 + this.lv('twinarm') * 0.3) * (1 + this.lv('colossus') * 0.5) * upMul(this, 'arm') * digGrab(this)); }

  techCost(t) { return Math.round(t.cost * Math.pow(t.grow, this.lv(t.id))); }
  techOpen(t) { return (!t.end || this.quest.done) && crestCount(this) >= (t.crest || 0) && t.req.every(r => this.lv(r) > 0); }

  // ---- 山 ----
  newPile() {
    // 地下は1層ごとに山のポテチが増える
    const target = Math.min(60, 40 + this.tier * 6) + this.depth * DEPTH_HEIGHT;
    const height = Math.min(MAX_HEIGHT, target);
    this.dense = target / height;
    for (let i = 0; i < this.h.length; i++) {
      const d = Math.hypot(i % GRID - HALF, Math.floor(i / GRID) - HALF) / R;
      this.h[i] = d >= 1 || this.blocked[i] ? 0 : Math.max(1, Math.round(height * (1 - d ** 1.7) + Math.random() * 3 - 1.5));
    }
    this.spicy = [];
    for (let n = 0; n < SPICY_PER_PILE; n++) this.hideSpicy(this.pickType());
    const only = mountainOf(this).only;
    if (only) { this.spicy.pop(); this.hideSpicy(only); }
    buryAll(this);
    ventPile(this);
    this.pileStart = this.chipsLeft();
    this.pileVersion++;
  }

  pickType() {
    const luck = 1 + this.lv('luck') * 0.5 + this.tier * 0.3;
    const weights = SPICY.map(s => (s.rare === 'ノーマル' ? s.weight : s.weight * luck));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    return (SPICY[weights.findIndex(w => (r -= w) < 0)] ?? SPICY[0]).id;
  }

  hideSpicy(type) {
    const cells = [];
    for (let i = 0; i < this.h.length; i++) if (this.h[i] > 6 && !this.spicy.some(s => s.cell === i)) cells.push(i);
    if (!cells.length) for (let i = 0; i < this.h.length; i++) if (this.h[i] > 0) cells.push(i);
    if (!cells.length) return;
    const cell = cells[Math.floor(Math.random() * cells.length)];
    this.spicy.push({ id: this.nextId++, type, cell, layer: Math.floor(Math.random() * this.h[cell] * 0.6) });
  }

  // 山から units 段ぶん取ると何枚になるか、と、その逆
  yieldOf(units) { return Math.round(units * CHIPS * this.dense); }
  unitsFor(chips) { return Math.ceil(chips / (CHIPS * this.dense)); }
  chipsLeft() { return this.yieldOf(this.h.reduce((a, b) => a + b, 0)); }
  // 山の残り（0〜1）
  leftRate() { return this.chipsLeft() / this.pileStart; }

  checkCleared() {
    if (this.vent.daily || this.quest.open || this.spicy.length || this.leftRate() > CLEAR_RATE) return;
    this.buried = [];
    this.h.fill(0);
    this.pileVersion++;
    this.quest.open = true;
    this.events.push({ e: 'hatch' });
  }

  floorOf(i) { return this.floors().get(i) ?? 0; }
  // これより下は掘れない高さ（激辛と埋蔵物の上で止まる。罠は通り抜ける）
  floors() {
    const map = new Map(this.spicy.map(s => [s.cell, s.layer + 1]));
    for (const b of this.buried) if (b.kind !== 'trap') map.set(b.cell, b.layer + 1);
    return ventFloors(this, map);
  }
  exposed(s) { return this.h[s.cell] <= s.layer + 1; }
  heightAt(x, z) { const i = cellAt(x, z); return i < 0 ? 0 : this.h[i] * LAYER; }

  // cell の周り radius(マス) から units 段ぶん取り出す。実際に取れた段数を返す
  take(cell, units, radius = 2) {
    const gx = cell % GRID, gz = Math.floor(cell / GRID);
    const floors = this.floors();
    const around = [];
    for (let dz = -radius; dz <= radius; dz++) for (let dx = -radius; dx <= radius; dx++) {
      const x = gx + dx, z = gz + dz;
      if (x >= 0 && z >= 0 && x < GRID && z < GRID && dx * dx + dz * dz <= radius * radius + 1) around.push(z * GRID + x);
    }
    const changed = [];
    let got = 0;
    while (got < units) {
      let best = -1;
      for (const i of around) {
        if (this.h[i] <= (floors.get(i) ?? 0)) continue;
        if (best < 0 || this.h[i] > this.h[best]) best = i;
      }
      if (best < 0) break;
      this.h[best]--;
      got++;
      changed.push(best);
    }
    if (got) { this.settle(changed); this.pileVersion++; }
    return got;
  }

  // 段差が大きい所は隣へ崩れる
  settle(cells) {
    const floors = this.floors();
    const queue = [...cells];
    for (let n = 0; n < queue.length && n < 6000; n++) {
      const i = queue[n];
      for (const d of [-1, 1, -GRID, GRID]) {
        const j = i + d;
        if (j < 0 || j >= this.h.length) continue;
        // 高い方から低い方へ流す（両方向を調べる）
        for (const [from, to] of [[j, i], [i, j]]) {
          if (this.blocked[to] || this.h[from] - this.h[to] <= (this.mountain === 'slide' ? 2 : SLOPE) || this.h[from] <= (floors.get(from) ?? 0)) continue;
          this.h[from]--;
          this.h[to]++;
          queue.push(from, to);
        }
      }
    }
  }

  // ---- 建物 ----
  at(x, z) { return this.machines.get(key(x, z)); }

  canPlace(type, x, z) {
    if (x < -ROOM || z < -ROOM || x >= ROOM || z >= ROOM || this.at(x, z)) return false;
    if (this.quest.open && Math.abs(x + 0.5 - HATCH.x) < 2 && Math.abs(z + 0.5 - HATCH.z) < 2) return false;
    for (let dx = 0.1; dx < 1; dx += 0.2) for (let dz = 0.1; dz < 1; dz += 0.2) {
      if (this.heightAt(x + dx, z + dz) > LAYER * 3) return false;
    }
    return true;
  }

  addMachine(type, x, z, dir) {
    const m = { type, x, z, dir, items: [], buf: 0, bufValue: 0, timer: 0, fuel: 0, stall: false };
    this.machines.set(key(x, z), m);
    this.updateBlocked();
    this.machineVersion++;
    return m;
  }

  updateBlocked() {
    this.blocked.fill(0);
    for (let i = 0; i < this.blocked.length; i++) {
      if (this.machines.has(key(Math.floor(cellX(i)), Math.floor(cellZ(i))))) this.blocked[i] = 1;
    }
  }

  // ---- 操作 ----
  command(pid, c) {
    const p = this.player(pid);
    const int = Number.isInteger;
    switch (c?.c) {
      // 参加した人が持っている図鑑を合わせる
      case 'bring':
        for (const s of SPICY) {
          const n = Math.floor(Number(c.col?.[s.id]));
          if (n > 0) this.col[s.id] = Math.max(this.col[s.id] || 0, Math.min(n, 9999));
        }
        for (const b of BADGES) if (c.badges?.[b.id]) this.badges[b.id] = true;
        break;
      case 'shelf': {
        if (!int(c.slot) || c.slot < 0 || c.slot >= SLOTS || (c.id !== null && !this.col[c.id])) break;
        const at = this.slots.indexOf(c.id);
        if (c.id !== null && at >= 0) this.slots[at] = null;
        this.slots[c.slot] = c.id;
        break;
      }
      case 'stand':
        if (STANDS[c.v]) this.stand = c.v;
        break;
      case 'grab': {
        if (!int(c.cell) || c.cell < 0 || c.cell >= this.h.length || p.wait > 0) break;
        const trial = this.vent.daily?.legend;
        if (ventGrab(this, p, pid, c.cell)) {
          // 伝説の山の罠は、時間が減る
          if (trial && this.vent.daily) {
            const before = this.buried.length;
            checkTraps(this, pid, c.cell, true);
            this.vent.daily.time -= (before - this.buried.length) * 8;
          }
          break;
        }
        const room = this.capacity() - p.carry;
        if (room < CHIPS) { this.events.push({ e: 'full', to: pid }); break; }
        const gear = gearOf(this, p), oily = this.vent.oil.includes(c.cell);
        const want = this.grabAmount(p) * gear.mul * (oily ? 0.5 : 1);
        const got = this.yieldOf(this.take(c.cell, this.unitsFor(Math.min(want, room)), gear.radius));
        if (!got) break;
        p.wait = this.grabDelay() * 0.9;
        p.carry += got;
        p.value += oily ? got * 2 : got;
        this.events.push({ e: 'grab', to: pid, n: got });
        checkTraps(this, pid, c.cell);
        rollOdd(this, pid);
        break;
      }
      case 'sell': {
        if (!p.carry) break;
        const money = Math.round(p.value * this.priceMul());
        this.earn(money, p.carry);
        onShip(this, { k: 'chips', n: p.carry });
        this.events.push({ e: 'sell', to: pid, money });
        p.carry = p.value = 0;
        break;
      }
      case 'pick': {
        const s = this.spicy.find(x => x.id === c.id);
        if (!s || !this.exposed(s)) break;
        this.spicy = this.spicy.filter(x => x !== s);
        this.h[s.cell] = Math.max(0, this.h[s.cell] - 1);
        this.settle([s.cell]);
        this.pileVersion++;
        this.stats.found++;
        this.addFound(s.type);
        this.events.push({ e: 'found', type: s.type, by: pid });
        break;
      }
      case 'dig': {
        const b = this.buried.find(x => x.id === c.id);
        if (b && b.kind !== 'trap' && exposedItem(this, b)) collect(this, b, pid);
        break;
      }
      case 'up':
        buyUpgrade(this, c.id, !!c.max);
        break;
      case 'vent':
        ventCommand(this, pid, c);
        break;
      case 'tool':
        if (this.vent.daily) break;
        if (tool(this, pid, c)) hitLord(this, 8);
        break;
      case 'buy': {
        const t = TECH.find(x => x.id === c.id);
        if (!t || this.lv(t.id) >= t.max || !this.techOpen(t) || this.money < this.techCost(t)) break;
        this.money -= this.techCost(t);
        this.tech[t.id] = this.lv(t.id) + 1;
        this.events.push({ e: 'buy', name: t.name, level: this.tech[t.id] });
        break;
      }
      case 'place': {
        const def = MACHINES[c.type];
        if (!def || !this.lv(def.tech) || !int(c.x) || !int(c.z) || !int(c.dir)) break;
        const old = this.at(c.x, c.z);
        // ベルトの上からベルトを引くと向きだけ変わる
        if (old && old.type === 'belt' && c.type === 'belt') { old.dir = c.dir & 3; this.machineVersion++; break; }
        if (this.money < def.cost || !this.canPlace(c.type, c.x, c.z)) break;
        this.money -= def.cost;
        this.addMachine(c.type, c.x, c.z, c.dir & 3);
        this.events.push({ e: 'place', to: pid });
        break;
      }
      case 'remove': {
        const m = this.at(c.x, c.z);
        if (!m || m.fixed) break;
        this.machines.delete(key(c.x, c.z));
        this.money += Math.floor(MACHINES[m.type].cost * 0.8);
        // 上に載っていた激辛は山へ戻す
        for (const it of m.items) if (it.k === 'spicy') this.hideSpicy(it.type);
        this.updateBlocked();
        this.machineVersion++;
        break;
      }
      case 'boom': {
        if (!this.hasFx('jolokia') || p.boom > 0 || !int(c.cell)) break;
        if (this.take(c.cell, 260, 7)) { p.boom = 30; this.events.push({ e: 'boom' }); }
        break;
      }
      case 'end':
        endCommand(this, pid, c);
        break;
      case 'q':
        questCommand(this, pid, c);
        break;
      // 次に掘る場所を選ぶ。down は今の場所の下の層、数字は運んでくる山
      case 'next': {
        if (!this.quest.done || this.spicy.length || this.vent.daily) break;
        const kind = c.pick === 'down' ? this.mountain : this.offers[c.pick];
        if (!MOUNTAINS[kind]) break;
        this.depth = c.pick === 'down' ? this.depth + 1 : 0;
        // 下の層は、ときどき性質が変わる
        this.mountain = c.pick === 'down' && Math.random() < 0.5 ? rollOffers()[0] : kind;
        this.tier++;
        this.newPile();
        this.offers = [];
        this.events.push({ e: 'next' });
        break;
      }
    }
  }

  earn(money, chips) {
    this.money += money;
    this.stats.earned += money;
    this.stats.sold += chips;
  }

  power() {
    let supply = 25, demand = 0;
    for (const m of this.machines.values()) {
      demand += MACHINES[m.type].power;
      if (m.type === 'generator' && m.fuel > 0) supply += 80 * (1 + this.lv('gencap') * 0.3);
    }
    demand *= 1 - this.lv('eco') * 0.08;
    supply = (supply + this.lv('solar') * 40 + this.lv('battery') * 100 + this.lv('furnace') * 500) * (this.hasFx('storm') ? 1.3 : 1);
    return { supply: Math.round(supply), demand: Math.round(demand), eff: demand > supply ? supply / demand : 1 };
  }

  // ---- 時間を進める ----
  tick(dt) {
    this.stats.time += dt;
    questTick(this, dt);
    endTick(this, dt);
    extraTick(this, dt);
    digTick(this, dt);
    upgradeTick(this, dt);
    // 実績は1秒ごとに調べれば十分
    if ((this.badgeWait = (this.badgeWait ?? 0) + dt) >= 1) { this.badgeWait = 0; checkBadges(this); }
    if (this.quest.done && !this.spicy.length && !this.offers.length) this.offers = rollOffers();
    // 直営店の売上は1秒ごとにまとめて入れる
    if (this.lv('shop') && (this.shopWait = (this.shopWait ?? 0) + dt) >= 1) {
      const money = Math.round(this.lv('shop') * 100 * this.priceMul() * this.shopWait);
      this.shopWait = 0;
      this.earn(money, 0);
    }
    if ((this.checkWait -= dt) <= 0) { this.checkWait = 1; this.checkCleared(); }
    for (const p of Object.values(this.players)) {
      p.wait -= dt;
      if (p.boom > 0) p.boom -= dt;
    }
    const eff = this.power().eff;
    const speed = this.beltSpeed() * Math.max(0.2, eff);
    ventTick(this, dt);
    for (const m of this.machines.values()) {
      // 今日の山の間は、機械は止まる
      if (this.vent.daily) break;
      if (m.type === 'arm' || m.type === 'excavator') this.tickArm(m, dt * eff);
      if (m.type === 'generator' && m.fuel > 0) m.fuel = Math.max(0, m.fuel - dt * 4);
      this.tickItems(m, dt, speed);
    }
  }

  // アームの出す先を決める。向いた先にコンベアなどがなければ、隣を探して向き直る
  aimArm(m) {
    const around = DIRS.map(([dx, dz], dir) => ({ dir, to: this.at(m.x + dx, m.z + dz) }))
      .filter(({ to }) => to && to.type !== 'arm' && to.type !== 'excavator');
    const [bx, bz] = DIRS[m.dir];
    const facesArm = to => to.type !== 'shipper' && to.type !== 'generator' && to.x + DIRS[to.dir][0] === m.x && to.z + DIRS[to.dir][1] === m.z;
    const ahead = this.at(m.x + bx, m.z + bz);
    if (ahead && around.some(a => a.to === ahead) && !facesArm(ahead)) return true;
    const found = around.find(a => !facesArm(a.to));
    if (!found) return false;
    m.dir = found.dir;
    this.machineVersion++;
    return true;
  }

  tickArm(m, dt) {
    m.timer += dt;
    const period = this.armPeriod(m.type) / (this.hasFx('bluefire') ? 1.2 : 1) / (this.hasFx('quake') ? 1.3 : 1);
    if (m.timer < period || m.items.length) return;
    m.timer = 0;
    const x = m.x + 0.5, z = m.z + 0.5, range = this.armRange(m.type);
    if (!this.aimArm(m)) { m.stall = true; return; }

    const near = this.spicy.find(s => this.exposed(s) && Math.hypot(cellX(s.cell) - x, cellZ(s.cell) - z) <= range);
    let item = null;
    if (near) {
      this.spicy = this.spicy.filter(s => s !== near);
      this.h[near.cell] = Math.max(0, this.h[near.cell] - 1);
      this.pileVersion++;
      item = { k: 'spicy', type: near.type, n: 1, v: 1 };
    } else {
      const floors = this.floors();
      let best = -1, score = -Infinity;
      for (let i = 0; i < this.h.length; i++) {
        if (this.h[i] <= (floors.get(i) ?? 0)) continue;
        const d = Math.hypot(cellX(i) - x, cellZ(i) - z);
        if (d <= range && this.h[i] - d * 3 > score) { best = i; score = this.h[i] - d * 3; }
      }
      if (best >= 0) {
        const n = this.yieldOf(this.take(best, this.unitsFor(this.armAmount(m.type))));
        if (n) item = { k: 'chips', n, v: n };
        m.target = best;
      }
    }
    m.stall = !item;
    if (item) m.items.push({ ...item, p: 0.5 });
  }

  // 次のマスが受け取れれば渡す
  give(m, item) {
    switch (m.type) {
      case 'shipper':
        if (item.k === 'spicy') {
          this.hideSpicy(item.type);
          this.events.push({ e: 'lost', type: item.type });
        } else {
          this.earn(Math.round(item.v * this.priceMul()), item.n);
          onShip(this, item);
        }
        return true;
      case 'arm':
      case 'excavator':
        return false;
      case 'generator':
        // 燃やせないので山へ戻す（ベルトが詰まらないように）
        if (item.k === 'spicy') {
          this.hideSpicy(item.type);
          this.events.push({ e: 'lost', type: item.type, gen: true });
          return true;
        }
        if (item.k !== 'chips' || m.fuel > 120) return false;
        m.fuel += item.n;
        return true;
      default: {
        // ベルト上の間隔をあける
        if (m.items.length >= 3 || m.items.some(i => i.p < 0.34)) return false;
        m.items.push({ ...item, p: 0 });
        return true;
      }
    }
  }

  tickItems(m, dt, speed) {
    if (!m.items.length) return;
    const [dx, dz] = DIRS[m.dir];
    const next = this.at(m.x + dx, m.z + dz);
    let limit = 1;
    for (let i = 0; i < m.items.length; i++) {
      const it = m.items[i];
      it.p = Math.min(limit, it.p + speed * dt);
      limit = it.p - 0.34;
    }
    const it = m.items[0];
    if (it.p < 0.999) return;
    if (m.type === 'scanner' && it.k === 'spicy') {
      m.items.shift();
      this.stats.found++;
      this.addFound(it.type);
      this.events.push({ e: 'found', type: it.type, by: null });
      return;
    }
    const out = this.process(m, it);
    if (out === null) { m.items.shift(); return; }     // 機械の中にためた
    if (next && this.give(next, out)) m.items.shift();
  }

  // 機械を通るときの変化。null はまだ出てこないという意味
  process(m, it) {
    if (it.k === 'spicy') return it;
    if (m.type === 'flavor' && it.k === 'chips' && !it.f) {
      const recipe = activeRecipe(this);
      it.v *= (recipe ? recipe.mul : 1.6) + this.lv('sauce') * 0.2;
      it.f = recipe ? 2 : 1;          // 1=味付き、2=自家製の味
      return it;
    }
    if (m.type === 'bagger' && it.k === 'chips') return this.pack(m, it, it.n, 40, 'bag', 2.5 * (1 + this.lv('bagval') * 0.2));
    if (m.type === 'boxer' && it.k === 'bag') return this.pack(m, it, 1, 6, 'box', 1.6 * (1 + this.lv('chef') * 0.3));
    return it;
  }

  pack(m, it, add, need, kind, mul) {
    m.buf += add;
    m.bufValue += it.v;
    m.bufChips = (m.bufChips || 0) + it.n;
    if (it.f) m.bufF = (m.bufF || 0) + it.n;
    if (it.f === 2) m.bufC = (m.bufC || 0) + it.n;
    if (m.buf < need) return null;
    // ほとんどが味付きのときだけ、袋や箱も味付きになる
    const f = (m.bufC || 0) >= m.bufChips * 0.9 ? 2 : (m.bufF || 0) >= m.bufChips * 0.9 ? 1 : 0;
    // 出口が詰まっていてもいいように、品物そのものを箱や袋に置きかえる
    Object.assign(it, { k: kind, v: m.bufValue * mul, n: m.bufChips, f });
    m.buf = m.bufValue = m.bufChips = m.bufF = m.bufC = 0;
    return it;
  }

  // ---- 保存と通信 ----
  serialize(withPile = true) {
    return {
      money: this.money, tier: this.tier, tech: this.tech, stats: this.stats, nextId: this.nextId,
      vent: this.vent, mountain: this.mountain, depth: this.depth, buried: this.buried, relics: this.relics, offers: this.offers,
      h: withPile ? this.h : undefined, spicy: this.spicy, mv: this.machineVersion, quest: this.quest, end: this.end, slots: this.slots, col: this.col, stand: this.stand, odd: this.odd, badges: this.badges, oddWait: this.oddWait, up: this.up, pileStart: this.pileStart, dense: this.dense,
      machines: [...this.machines.values()],
    };
  }

  load(d) {
    this.money = d.money;
    this.tier = d.tier;
    this.tech = { ...d.tech };
    this.stats = { ...d.stats };
    this.nextId = d.nextId;
    this.quest = { ...newQuest(), ...d.quest };
    this.end = { ...newEnd(), ...d.end };
    if (d.slots) this.slots = [...d.slots];
    this.col = { ...d.col };
    this.stand = d.stand ?? 'plate';
    this.odd = { ...d.odd };
    this.badges = { ...d.badges };
    this.oddWait = d.oddWait ?? 0;
    this.up = { ...d.up };
    this.vent = { ...newVent(), ...d.vent };
    this.mountain = d.mountain ?? 'plain';
    this.depth = d.depth ?? 0;
    this.buried = (d.buried ?? []).map(b => ({ ...b }));
    this.relics = { ...d.relics };
    this.offers = [...(d.offers ?? [])];
    this.pileStart = d.pileStart ?? 117000;
    this.dense = d.dense ?? 1;
    this.spicy = d.spicy.map(s => ({ ...s }));
    if (d.h) { this.h = [...d.h]; this.pileVersion++; }
    this.machines = new Map(d.machines.map(m => [key(m.x, m.z), { ...m, items: m.items.map(i => ({ ...i })) }]));
    this.machineVersion = d.mv ?? this.machineVersion + 1;
    this.updateBlocked();
  }
}
