// 強化の画面
import { UPGRADES, upLv, upCost, mulAt, autoAt } from './upgrade.js';
import { fmt } from './data.js';
import { $, yen } from './ui.js';

const el = (tag, text, cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
};
const effect = (u, lv) => (u.id === 'auto' ? `毎秒 ¥${fmt(autoAt(lv))}` : `×${fmt(mulAt(u, lv), 2)}`);

let key = '';
export const resetUpgrades = () => { key = ''; };

export function drawUpgrades(sim, send) {
  $('upMoney').textContent = yen(sim.money);
  const k = JSON.stringify(sim.up) + UPGRADES.map(u => +(sim.money >= upCost(sim, u))).join('');
  if (k === key) return;
  key = k;
  const box = $('upList');
  box.textContent = '';
  box.append(el('p', '技術とは別の強化。何度でも買える。「10レベルごとに2倍」の印があるものは、10の倍数で一気に伸びる。'));
  for (const u of UPGRADES) {
    const lv = upLv(sim, u.id), max = lv >= u.max, poor = sim.money < upCost(sim, u);
    const row = el('div', '', 'order');
    row.append(el('b', `${u.name}　Lv${lv}${max ? '（最大）' : ''}`), el('small', `${u.desc}${u.every10 ? `（10レベルごとに2倍・次は Lv${(Math.floor(lv / 10) + 1) * 10}）` : ''}`),
      el('span', max ? effect(u, lv) : `${effect(u, lv)} → ${effect(u, lv + 1)}`));
    if (!max) {
      const buttons = el('div', '', 'row');
      const one = el('button', `強化 ${yen(upCost(sim, u))}`, 'primary');
      const all = el('button', 'まとめ買い');
      one.disabled = all.disabled = poor;
      one.onclick = () => send({ c: 'up', id: u.id });
      all.onclick = () => send({ c: 'up', id: u.id, max: true });
      buttons.append(one, all);
      row.append(buttons);
    }
    box.append(row);
  }
}
