// 画面の文字まわり（HUD・技術ツリー・建築バー・コレクション）
import { SPICY, TECH, BRANCHES, MACHINES, STANDS, byId } from './data.js';
import { save, store } from './save.js';
import { CHIPS } from './sim.js';

export const $ = id => document.getElementById(id);
export const yen = n => (n >= 1e8 ? `¥${(n / 1e8).toFixed(2)}億` : n >= 1e5 ? `¥${(n / 1e4).toFixed(1)}万` : `¥${Math.floor(n).toLocaleString()}`);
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
  $('carryText').textContent = `持っている量 ${me.carry} / ${cap} 枚`;
  $('carryBar').style.width = `${Math.min(100, (me.carry / cap) * 100)}%`;
  const power = sim.power();
  const lines = [
    `山の残り ${sim.chipsLeft().toLocaleString()} 枚（${Math.ceil(sim.leftRate() * 100)}%）`,
    `激辛 あと ${sim.spicy.length} 枚　第${sim.tier + 1}の山`,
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
  const k = JSON.stringify(sim.tech) + TECH.map(t => +(sim.money >= sim.techCost(t))).join('');
  $('treeMoney').textContent = yen(sim.money);
  if (k === treeKey) return;
  treeKey = k;
  const box = $('tree');
  box.textContent = '';
  const pos = t => ({ x: t.col * (W + GX), y: t.row * (H + GY) + 26 });
  const width = BRANCHES.length * (W + GX), height = 5 * (H + GY) + 26;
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
      el('span', '', max ? '完了' : `${t.max > 1 ? `Lv${lv}/${t.max}　` : ''}${yen(sim.techCost(t))}`));
    b.onclick = () => buy(t.id);
    box.append(b);
  }
}
export const resetTree = () => { treeKey = ''; };

// ---- コレクション ----
let selectedSlot = 0;
export function collection(changed) {
  const slots = $('slots');
  slots.textContent = '';
  save.slots.forEach((id, i) => {
    const s = byId(id);
    const b = el('button', i === selectedSlot ? 'on' : '', s ? s.name : '（空き）');
    if (s) b.style.borderColor = cssColor(s);
    b.onclick = () => { selectedSlot = i; collection(changed); };
    slots.append(b);
  });
  const inv = $('inventory');
  inv.textContent = '';
  for (const s of SPICY) {
    const n = save.count[s.id] || 0;
    const b = el('button', save.slots.includes(s.id) ? 'placed' : '');
    b.disabled = !n;
    const head = el('b', '', n ? `● ${s.name} ×${n}` : '● ？？？');
    head.style.color = cssColor(s);
    b.append(head, el('span', '', n ? s.fx : `${s.rare}・まだ見つけていない`));
    b.onclick = () => {
      if (save.slots[selectedSlot] === s.id) save.slots[selectedSlot] = null;
      else {
        const at = save.slots.indexOf(s.id);
        if (at >= 0) save.slots[at] = null;
        save.slots[selectedSlot] = s.id;
        const empty = save.slots.indexOf(null);
        if (empty >= 0) selectedSlot = empty;
      }
      store();
      collection(changed);
      changed();
    };
    inv.append(b);
  }
  const sel = $('standSel');
  if (!sel.options.length) for (const [v, name] of Object.entries(STANDS)) sel.add(new Option(name, v));
  sel.value = save.stand;
  sel.onchange = () => { save.stand = sel.value; store(); };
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
