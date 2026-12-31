// 画面の文字まわり（HUD・技術ツリー・建築バー・コレクション）
import { RELICS, mountainOf } from './dig.js';
import { HAZARDS, FOSSILS } from './venture.js';
import { SPICY, TECH, BRANCHES, MACHINES, STANDS, byId, fmt } from './data.js';
import { CHIPS } from './sim.js';

export const $ = id => document.getElementById(id);
export const yen = n => `¥${fmt(Math.floor(n))}`;
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

export function toast(text) {
  const box = $('toasts');
  const t = el('div', '', text);
  box.append(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), 3000);
}

export function hud(sim, me) {
  $('money').textContent = yen(sim.money);
  const cap = sim.capacity();
  $('carryText').textContent = `持っている量 ${me.carry} / ${cap} 枚${me.carry >= cap ? '　満タン！' : ''}`;
  $('carryText').classList.toggle('full', me.carry >= cap);
  $('carryBar').style.width = `${Math.min(100, (me.carry / cap) * 100)}%`;
  const power = sim.power();
  const lines = [
    `山の残り ${sim.chipsLeft().toLocaleString()} 枚（${Math.ceil(sim.leftRate() * 100)}%）`,
    `激辛 あと ${sim.spicy.length} 枚　第${sim.tier + 1}の山`,
    `${mountainOf(sim).name}${sim.depth ? `・地下${sim.depth}層` : ''}${sim.vent.hazard ? `・${HAZARDS[sim.vent.hazard].name}` : ''}`,
    ...(sim.vent.hazard === 'heat' ? [`熱さ ${'🔥'.repeat(Math.ceil(sim.vent.heat / 20))} ${Math.round(sim.vent.heat)}%`] : []),
    ...(sim.vent.ore || sim.vent.shard ? [`鉱石 ${sim.vent.ore}${sim.vent.shard ? `　主のかけら ${sim.vent.shard}` : ''}`] : []),
  ];
  if (sim.lv('arm')) lines.push(`電力 ${power.demand} / ${power.supply} kW${power.eff < 1 ? ' ⚠不足' : ''}`);
  $('info').textContent = lines.join('\n');
  $('next').hidden = !sim.quest.done || sim.spicy.length > 0;
  $('buildBtn').hidden = !sim.lv('belt');
}

// ---- 建築バー ----
export function buildBar(sim, selected, pick) {
  const box = $('buildBar');
  box.textContent = '';
  const list = Object.entries(MACHINES).filter(([, m]) => sim.lv(m.tech));
  list.forEach(([type, m], i) => {
    const b = el('button', type === selected ? 'on' : '');
    b.append(el('b', '', `${i + 1}. ${m.name}`), el('small', '', yen(m.cost)));
    b.onclick = () => pick(type);
    box.append(b);
  });
  return list.map(([type]) => type);
}

// ---- 技術ツリー ----
const W = 132, H = 92, GX = 14, GY = 30;
let treeKey = '';
export function techTree(sim, buy) {
  const k = JSON.stringify([sim.tech, sim.vent.crests]) + sim.quest.done + TECH.map(t => +(sim.money >= sim.techCost(t))).join('');
  $('treeMoney').textContent = yen(sim.money);
  if (k === treeKey) return;
  treeKey = k;
  const box = $('tree');
  box.textContent = '';
  const pos = t => ({ x: t.col * (W + GX), y: t.row * (H + GY) + 26 });
  const width = BRANCHES.length * (W + GX), height = (Math.max(...TECH.map(t => t.row)) + 1) * (H + GY) + 26;
  box.style.width = `${width}px`;
  box.style.height = `${height}px`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  for (const t of TECH) for (const r of t.req) {
    const from = pos(TECH.find(x => x.id === r)), to = pos(t);
    const path = document.createElementNS(NS, 'path');
    const x1 = from.x + W / 2, y1 = from.y + H, x2 = to.x + W / 2, y2 = to.y;
    path.setAttribute('d', `M${x1} ${y1} C${x1} ${y1 + GY},${x2} ${y2 - GY},${x2} ${y2}`);
    path.setAttribute('class', sim.lv(r) ? 'lit' : '');
    svg.append(path);
  }
  box.append(svg);
  BRANCHES.forEach((name, i) => {
    const h = el('div', 'branch', name);
    h.style.cssText = `left:${i * (W + GX)}px;width:${W}px`;
    box.append(h);
  });
  for (const t of TECH) {
    const lv = sim.lv(t.id), max = lv >= t.max, open = sim.techOpen(t), can = open && !max && sim.money >= sim.techCost(t);
    const b = el('button', `node ${max ? 'max' : can ? 'can' : open ? '' : 'locked'} ${lv ? 'owned' : ''}`);
    b.style.cssText = `left:${pos(t).x}px;top:${pos(t).y}px;width:${W}px;height:${H}px`;
    b.append(el('b', '', t.name), el('small', '', t.desc),
      el('span', '', max ? '完了' : t.end && !sim.quest.done ? '🔒 結末のあと' : (t.crest || 0) > Object.keys(sim.vent.crests).length ? `🔒 伝説の証 ${t.crest}個` : `${t.max > 1 ? `Lv${lv}/${t.max}　` : ''}${yen(sim.techCost(t))}`));
    b.onclick = () => buy(t.id);
    box.append(b);
  }
}
export const resetTree = () => { treeKey = ''; };

// ---- コレクション ----
let selectedSlot = 0;
export function collection(sim, send) {
  const slots = $('slots');
  slots.textContent = '';
  sim.slots.forEach((id, i) => {
    const s = byId(id);
    const b = el('button', i === selectedSlot ? 'on' : '', s ? s.name : '（空き）');
    if (s) b.style.borderColor = cssColor(s);
    b.onclick = () => { selectedSlot = i; collection(sim, send); };
    slots.append(b);
  });
  const inv = $('inventory');
  inv.textContent = '';
  for (const s of SPICY) {
    const n = sim.col[s.id] || 0;
    const b = el('button', sim.slots.includes(s.id) ? 'placed' : '');
    b.disabled = !n;
    const head = el('b', '', n ? `● ${s.name} ×${n}` : '● ？？？');
    head.style.color = cssColor(s);
    b.append(head, el('span', '', n ? s.fx : `${s.rare}・まだ見つけていない`));
    b.onclick = () => send({ c: 'shelf', slot: selectedSlot, id: sim.slots[selectedSlot] === s.id ? null : s.id });
    inv.append(b);
  }
  const box = $('relics');
  box.textContent = '';
  for (const r of RELICS) {
    const n = sim.relics[r.id] || 0;
    const d = el('div', n ? '' : 'none', n ? `💠 ${r.name} ×${n}` : '💠 ？？？');
    d.append(el('span', '', n ? r.desc + (r.buff ? `　【効果】${r.buff}` : '') : r.depth ? `地下${r.depth}層より下にある` : '山のどこかに埋まっている'));
    box.append(d);
  }
  for (const f of FOSSILS) {
    const got = f.parts.filter((_, i) => sim.vent.fossils[f.id]?.[i]);
    const d = el('div', got.length ? '' : 'none', `🦴 ${f.name}（${got.length}/${f.parts.length}）`);
    d.append(el('span', '', got.length === f.parts.length ? 'そろった！ 売値+10%。倉庫の右に展示中' : got.length ? `掘り出した部品：${got.join('・')}` : '化石の部品は山の中に埋まっている'));
    box.append(d);
  }
  const sel = $('standSel');
  if (!sel.options.length) for (const [v, name] of Object.entries(STANDS)) sel.add(new Option(name, v));
  sel.value = sim.stand;
  sel.onchange = () => send({ c: 'stand', v: sel.value });
}
export const cssColor = s => '#' + (s.glow ?? s.color).toString(16).padStart(6, '0');

export function foundCard(type, note) {
  $('foundRare').textContent = type.rare;
  $('foundName').textContent = type.name;
  $('foundName').style.color = cssColor(type);
  $('foundHeat').textContent = '辛さ ' + '🔥'.repeat(Math.max(1, Math.round(type.heat / 20)));
  $('foundDesc').textContent = type.desc;
  $('foundFx').textContent = `${type.fx}${note}`;
  $('found').hidden = false;
}
export { CHIPS };
