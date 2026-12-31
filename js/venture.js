// 掘る遊びの追加その2：道具の育成、鉱脈と化石、山の主、生きている層、巨大な一枚、今日の山
// 状態は sim.vent にまとめて、部屋の全員で共有する
import { LEGENDS, legendById, legendOpen } from './legend.js';
import { upMul } from './upgrade.js';
import { fmt } from './data.js';

export const GEAR = [
  { name: '素手', icon: '🧤', radius: 2, mul: 1, desc: 'いつもの手。' },
  { name: 'スコップ', icon: '🥄', radius: 3, mul: 1.6, money: 20000, ore: 3, shard: 0, desc: '広く浅く、ごっそり掘れる。' },
  { name: 'つるはし', icon: '⛏', radius: 1, mul: 2.2, money: 150000, ore: 10, shard: 0, desc: '狭く深く掘れる。埋まっている物を狙い撃ちできる。' },
  { name: '削岩機', icon: '🛠', radius: 3, mul: 3.5, money: 800000, ore: 25, shard: 2, desc: '広くて深い。山の主のかけらが2個要る。' },
];

export const FOSSILS = [
  { id: 'ancient', name: '古代イモリュウ', parts: ['頭', '胴', '足', 'しっぽ'] },
  { id: 'mammoth', name: 'ポテマンモス', parts: ['きば', '鼻', '胴', '足'] },
  { id: 'fish', name: '揚げ魚の王', parts: ['あご', '背びれ', '背骨', '尾びれ'] },
];

export const HAZARDS = {
  mole: { name: 'モグラの層', desc: 'モグラが掘った所を埋め戻す。そこを掴むと追い払えて、鉱石がもらえる。' },
  oil: { name: '油の染みた層', desc: '黒い所は半分しか掴めないが、2倍の値段で売れる。' },
  heat: { name: '熱い層', desc: 'だんだん熱くなり、熱すぎると掴めない。左右のタンクで水をくんで山にかける。' },
  dark: { name: '暗闇の層', desc: '明かりが届きにくい。仲間が近くにいると明るくなる。' },
};

export const LORD = { x: 27.5, z: 27.5, radius: 7, layer: 14 };       // 山の中の位置（マス）と高さ（段）
export const DAILY_TIME = 120;
export const newVent = () => ({ ore: 0, shard: 0, gear: 0, fossils: {}, lords: 0, lord: null, hazard: null, heat: 0, oil: [], moles: [], moleWait: 8, giant: 0, daily: null, crests: {} });

const GRID = 56, CHIPS = 3;
const pick = list => list[Math.floor(Math.random() * list.length)];
const dist = (a, b) => Math.hypot(a % GRID - b % GRID, Math.floor(a / GRID) - Math.floor(b / GRID));
const inLord = i => Math.hypot(i % GRID - LORD.x, Math.floor(i / GRID) - LORD.z) <= LORD.radius;
export const lordCells = () => Array.from({ length: GRID * GRID }, (_, i) => i).filter(inLord);
const LORD_CELLS = lordCells();

export const gearOf = (sim, p) => GEAR[Math.min(p.gear ?? sim.vent.gear, sim.vent.gear)];
export const fossilDone = (sim, f) => f.parts.every((_, i) => sim.vent.fossils[f.id]?.[i]);
export const fossilMul = sim => 1 + FOSSILS.filter(f => fossilDone(sim, f)).length * 0.1;
export const jstDate = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
const money = (sim, n) => Math.round(n * sim.priceMul());
const say = (sim, text, extra = {}) => sim.events.push({ e: 'v', text, ...extra });

// 主がいる間は、その体より下は掘れない
export function ventFloors(sim, map) {
  if (!sim.vent.lord) return map;
  for (const i of LORD_CELLS) map.set(i, Math.max(map.get(i) ?? 0, LORD.layer));
  return map;
}

// ---- 新しい山に仕込む ----
function place(sim, cell, low, item) {
  if (sim.h[cell] <= 4 || sim.spicy.some(s => s.cell === cell) || sim.buried.some(b => b.cell === cell)) return false;
  sim.buried.push({ id: sim.nextId++, cell, layer: Math.max(1, Math.floor(sim.h[cell] * low)), ...item });
  return true;
}
const highCells = sim => sim.h.map((h, i) => (h > 10 ? i : -1)).filter(i => i >= 0);

export function ventPile(sim) {
  const v = sim.vent;
  Object.assign(v, { lord: null, hazard: null, heat: 0, oil: [], moles: [], moleWait: 8, giant: 0 });
  const cells = highCells(sim);
  if (!cells.length) return;

  // 鉱脈：1本の筋に6個。最初の1個だけ光って見え、拾うと次が見える
  for (let tries = 0; tries < 30; tries++) {
    const start = pick(cells), angle = Math.random() * Math.PI * 2, line = [];
    for (let n = 0; n < 6; n++) {
      const x = Math.round(start % GRID + Math.cos(angle) * n * 2.5), z = Math.round(Math.floor(start / GRID) + Math.sin(angle) * n * 2.5);
      const i = z * GRID + x;
      if (x < 0 || z < 0 || x >= GRID || z >= GRID || !(sim.h[i] > 4) || sim.buried.some(b => b.cell === i) || sim.spicy.some(s => s.cell === i)) break;
      line.push(i);
    }
    if (line.length < 6) continue;
    line.forEach((i, n) => place(sim, i, 0.35, { kind: 'ore', seq: n, hint: n === 0 }));
    break;
  }

  // 化石：まだ無い部品を1つ
  const missing = FOSSILS.flatMap(f => f.parts.map((_, part) => ({ f: f.id, part })).filter(x => !v.fossils[x.f]?.[x.part]));
  if (missing.length) { const m = pick(missing); place(sim, pick(cells), 0.25, { kind: 'bone', ref: m.f, part: m.part }); }

  // 巨大な一枚
  if (Math.random() < 0.6 && place(sim, pick(cells), 0.4, { kind: 'giant' })) v.giant = 0;

  if (sim.depth > 0 && sim.depth % 3 === 0) {
    const hp = 30 + v.lords * 15;
    v.lord = { hp, max: hp, awake: false, shake: 10 };
    // 主の体の中に物が埋まらないようにする
    for (const b of sim.buried) if (inLord(b.cell)) b.layer = Math.max(b.layer, LORD.layer + 1);
  } else if (sim.depth > 0) {
    v.hazard = pick(Object.keys(HAZARDS));
    if (v.hazard === 'oil') for (let n = 0; n < 7; n++) {
      const c = pick(cells);
      for (let i = 0; i < sim.h.length; i++) if (dist(i, c) <= 3.5 && !v.oil.includes(i)) v.oil.push(i);
    }
  }
}

// 埋まっている物を拾ったとき（dig.js の collect から呼ぶ）
export function ventCollect(sim, b, pid) {
  const v = sim.vent;
  if (b.kind === 'ore') {
    const next = sim.buried.find(x => x.kind === 'ore' && x.seq === b.seq + 1);
    if (next) next.hint = true;
    const last = !sim.buried.some(x => x.kind === 'ore');
    const got = money(sim, last ? 3000 : 400);
    const n = (last ? 4 : 1) + sim.lv('vein');
    v.ore += n;
    sim.money += got;
    say(sim, last ? `💎 鉱脈を掘り尽くした！ 鉱石+${n}・${fmt(got)}円` : `🪨 鉱石を掘り出した（${v.ore}個）。次の塊が光った`, { coin: true });
  } else if (b.kind === 'bone') {
    const f = FOSSILS.find(x => x.id === b.ref);
    (v.fossils[f.id] ??= [])[b.part] = true;
    say(sim, fossilDone(sim, f) ? `🦴 ${f.name}の化石がそろった！ 売値+10%（倉庫に展示）` : `🦴 ${f.name}の「${f.parts[b.part]}」を掘り出した`, { found: true });
  } else if (b.kind === 'giant') {
    const got = money(sim, b.both ? 12000 : 5000);
    sim.money += got;
    v.ore += b.both ? 4 : 2;
    say(sim, `🥔 巨大な一枚が抜けた！${b.both ? '（息ぴったり）' : ''} +${fmt(got)}円・鉱石+${b.both ? 4 : 2}`, { found: true, shake: true });
  }
}

// ---- 掴む。ここで済ませたら true ----
export function ventGrab(sim, p, pid, cell) {
  const v = sim.vent, gear = gearOf(sim, p);
  if (v.daily) {
    const got = sim.yieldOf(sim.take(cell, sim.unitsFor(sim.grabAmount(p) * gear.mul), gear.radius));
    if (!got) return true;
    p.wait = sim.grabDelay() * 0.9;
    const bonus = v.daily.spots.filter(c => dist(c, cell) <= 1.5);
    v.daily.spots = v.daily.spots.filter(c => !bonus.includes(c));
    v.daily.scores[pid] = (v.daily.scores[pid] || 0) + got + bonus.length * 100;
    sim.events.push({ e: 'grab', to: pid, n: got });
    if (bonus.length) say(sim, '✨ 当たりの場所！ +100点', { coin: true });
    return true;
  }
  const mole = v.moles.find(m => dist(m.cell, cell) <= 2.5);
  if (mole) {
    v.moles = v.moles.filter(m => m !== mole);
    v.ore++;
    sim.money += money(sim, 500);
    say(sim, '🐾 モグラを追い払った！ 鉱石+1', { coin: true });
  }
  if (v.hazard === 'heat' && v.heat >= 100) {
    p.wait = 0.8;
    say(sim, '🔥 熱すぎて掴めない！ タンクで水をくんでかけよう', { to: pid });
    return true;
  }
  // 山の主が起きている間は、どこを掘っても削れる
  if (v.lord?.awake) {
    p.wait = sim.grabDelay() * 0.9;
    hitLord(sim, gear.mul);
  }
  return false;
}

export function hitLord(sim, dmg) {
  const v = sim.vent, lord = v.lord;
  if (!lord?.awake) return;
  lord.hp -= dmg * upMul(sim, 'boss');
  if (lord.hp > 0) return;
  const got = money(sim, 40000 * (1 + v.lords));
  sim.money += got;
  v.lords++;
  v.shard++;
  v.lord = null;
  sim.pileVersion++;
  say(sim, `👑 山の主を剥がしきった！ +${fmt(got)}円・主のかけら+1`, { found: true, shake: true });
}

// ---- 操作 ----
export function ventCommand(sim, pid, c) {
  const v = sim.vent, p = sim.player(pid);
  if (c.a === 'forge') {
    const g = GEAR[v.gear + 1];
    if (!g || sim.money < g.money || v.ore < g.ore || v.shard < g.shard) return;
    sim.money -= g.money;
    v.ore -= g.ore;
    v.shard -= g.shard;
    v.gear++;
    for (const q of Object.values(sim.players)) q.gear = v.gear;
    say(sim, `⚒ ${g.name}を鍛え上げた！`, { skill: true });
  } else if (c.a === 'gear') {
    p.gear = ((p.gear ?? v.gear) + 1) % (v.gear + 1);
  } else if (c.a === 'water') {
    if (v.hazard === 'heat') p.water = 3;
  } else if (c.a === 'splash') {
    if (!(p.water > 0)) return;
    p.water--;
    v.heat = Math.max(0, v.heat - 45);
    say(sim, '💦 山に水をかけた', { splash: true });
  } else if (c.a === 'pull') {
    const b = sim.buried.find(x => x.id === c.id && x.kind === 'giant');
    if (b && sim.h[b.cell] <= b.layer + 1) (b.pulls ??= {})[pid] = 0.5;
  } else if (c.a === 'daily') startDaily(sim);
  else if (c.a === 'legend') startLegend(sim, c.id);
  else if (c.a === 'quitDaily' && v.daily) endDaily(sim);
}

// ---- 時間で進むこと ----
export function ventTick(sim, dt) {
  const v = sim.vent;
  if (v.daily) {
    if ((v.daily.time -= dt) <= 0) endDaily(sim);
    return;
  }
  // 巨大な一枚：2人以上で同時に引くと一気に抜ける。1人でも時間をかければ抜ける
  for (const b of sim.buried) {
    if (b.kind !== 'giant' || !b.pulls) continue;
    for (const id of Object.keys(b.pulls)) if ((b.pulls[id] -= dt) <= 0) delete b.pulls[id];
    const n = Object.keys(b.pulls).length;
    v.giant = n ? v.giant + dt * (n >= 2 ? 0.5 : 0.085) : Math.max(0, v.giant - dt * 0.15);
    if (v.giant < 1) continue;
    b.both = n >= 2;
    v.giant = 0;
    sim.buried = sim.buried.filter(x => x !== b);
    ventCollect(sim, b, null);
  }

  const lord = v.lord;
  if (lord) {
    if (!lord.awake && LORD_CELLS.filter(i => sim.h[i] <= LORD.layer + 2).length >= LORD_CELLS.length * 0.5) {
      lord.awake = true;
      say(sim, '👁 山の主が目を覚ました！ そのまま掘り続ければ剥がせる', { boom: true, shake: true });
    }
  }

  if (v.hazard === 'heat') v.heat = Math.min(100, v.heat + dt * 1.8);
  if (v.hazard === 'mole') {
    if ((v.moleWait -= dt) <= 0 && v.moles.length < 2) {
      v.moleWait = 12 + Math.random() * 8;
      const low = sim.h.map((h, i) => (h > 2 && h < 30 ? i : -1)).filter(i => i >= 0);
      if (low.length) v.moles.push({ id: sim.nextId++, cell: pick(low), t: 14, step: 1 });
    }
    for (const m of v.moles) {
      m.t -= dt;
      if ((m.step -= dt) > 0) continue;
      m.step = 1.2;
      for (let n = 0; n < 40; n++) {
        const i = m.cell + Math.round(Math.random() * 6 - 3) + Math.round(Math.random() * 6 - 3) * GRID;
        if (sim.h[i] !== undefined && !sim.blocked[i] && sim.h[i] < 45) sim.h[i]++;
      }
      sim.pileVersion++;
    }
    v.moles = v.moles.filter(m => m.t > 0);
  }
}

// ---- 今日の山 ----
// 日付から決まる乱数。同じ日なら、だれがやっても同じ山
function seeded(text) {
  let a = 0;
  for (const ch of text) a = (Math.imul(a, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailyPile(date, blocked) {
  // 同じ形の山を、伝説の山でも使う
  const rnd = seeded(date);
  const peaks = Array.from({ length: 5 }, () => ({ x: 14 + rnd() * 28, z: 14 + rnd() * 28, r: 9 + rnd() * 9, h: 25 + rnd() * 30 }));
  const h = Array.from({ length: GRID * GRID }, (_, i) => {
    const x = i % GRID, z = Math.floor(i / GRID);
    const tall = Math.max(0, ...peaks.map(p => p.h * (1 - (Math.hypot(x - p.x, z - p.z) / p.r) ** 2)));
    return tall < 1 || blocked[i] ? 0 : Math.round(tall);
  });
  const high = h.map((v, i) => (v > 10 ? i : -1)).filter(i => i >= 0);
  const spots = Array.from({ length: 12 }, () => high[Math.floor(rnd() * high.length)]);
  return { h, spots };
}

const KEEP = ['h', 'spicy', 'buried', 'pileStart', 'mountain', 'depth', 'dense'];
const VKEEP = ['lord', 'hazard', 'heat', 'oil', 'moles', 'giant'];

// 今の山をしまって、挑戦用の山に入れ替える
function swapIn(sim, h, buried) {
  const v = sim.vent;
  const stash = { vent: Object.fromEntries(VKEEP.map(k => [k, v[k]])) };
  for (const k of KEEP) stash[k] = sim[k];
  Object.assign(sim, { h, spicy: [], buried, mountain: 'plain', depth: 0, dense: 1, pileStart: h.reduce((a, b) => a + b, 0) * CHIPS });
  Object.assign(v, { lord: null, hazard: null, heat: 0, oil: [], moles: [], giant: 0 });
  sim.pileVersion++;
  return stash;
}

const busy = sim => sim.vent.daily || sim.end.boss.active || (sim.quest.open && !sim.quest.done);

function startDaily(sim) {
  if (busy(sim)) return;
  const date = jstDate(), { h, spots } = dailyPile(date, sim.blocked);
  const stash = swapIn(sim, h, []);
  sim.vent.daily = { date, time: DAILY_TIME, scores: {}, spots, stash };
  say(sim, '📅 今日の山！ 2分でできるだけ掘ろう。当たりの場所は +100点', { found: true });
}

export function startLegend(sim, id, rnd = Math.random) {
  const i = LEGENDS.findIndex(l => l.id === id), L = LEGENDS[i];
  if (!L || busy(sim) || !legendOpen(sim, i)) return;
  const h = dailyPile(`legend:${id}`, sim.blocked).h.map(v => Math.min(80, Math.round(v * L.tall)));
  const cells = h.map((v, c) => (v > 10 ? c : -1)).filter(c => c >= 0);
  const buried = [];
  const add = (kind, cell, layer, hint) => buried.push({ id: sim.nextId++, kind, ref: null, cell, layer, hint });
  const free = () => {
    let c;
    do { c = cells[Math.floor(rnd() * cells.length)]; } while (buried.some(b => b.cell === c));
    return c;
  };
  if (id === 'tower') add('seal', h.indexOf(Math.max(...h)), 0, true);
  else for (let n = 0; n < L.need; n++) { const c = free(); add(L.goal, c, Math.floor(rnd() * h[c] * 0.5), true); }
  for (let n = 0; n < L.traps; n++) { const c = free(); add('trap', c, Math.floor(rnd() * h[c] * 0.85), false); }
  const stash = swapIn(sim, h, buried);
  sim.vent.daily = { legend: id, time: L.time, got: 0, scores: {}, spots: [], stash };
  say(sim, `👑 ${L.name}に挑戦！ ${L.desc}`, { found: true, shake: true });
}

// 目当ての物を拾ったら数える。そろったら制覇
export function legendCollect(sim, b) {
  const d = sim.vent.daily;
  if (!d?.legend || b.kind !== legendById(d.legend).goal) return;
  if (++d.got >= legendById(d.legend).need) endDaily(sim, true);
}

function endDaily(sim, win = false) {
  const v = sim.vent, { date, scores, stash, legend } = v.daily;
  for (const k of KEEP) sim[k] = stash[k];
  Object.assign(v, stash.vent);
  v.daily = null;
  if (legend) {
    const L = legendById(legend);
    sim.pileVersion++;
    if (!win) { say(sim, `${L.name}の挑戦はここまで。何度でも挑める`, {}); return; }
    const first = !v.crests[legend];
    v.crests[legend] = true;
    const reward = first ? L.reward : Math.round(L.reward / 10);
    sim.money += reward;
    say(sim, `👑 ${L.name}を制覇！ +${fmt(reward)}円${first ? '・伝説の証+1' : ''}`, { found: true, shake: true });
    return;
  }
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  // 報酬は1日1回。何度でも遊べるが、お金は最初の1回だけ
  const got = v.paid === date || !total ? 0 : money(sim, total * 3);
  if (got) v.paid = date;
  sim.money += got;
  sim.pileVersion++;
  sim.events.push({ e: 'dailyEnd', date, scores, money: got });
}
