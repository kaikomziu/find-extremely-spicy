// 道具の鍛冶と、今日の山の画面
import { $, yen } from './ui.js';
import { GEAR, DAILY_TIME, jstDate } from './venture.js';
import { save, store } from './save.js';

const el = (tag, text, cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
};

export function drawForge(sim, send) {
  const v = sim.vent, box = $('forgeList');
  const key = JSON.stringify([v.gear, v.ore, v.shard, GEAR.map(g => sim.money >= (g.money ?? 0))]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.textContent = '';
  box.append(el('p', `鉱石 ${v.ore}　主のかけら ${v.shard}　（鉱石は山の中の鉱脈やモグラ、かけらは山の主から）`));
  GEAR.forEach((g, i) => {
    const row = el('div', '', i > v.gear + 1 ? 'none' : '');
    row.append(el('b', `${g.icon} ${g.name}${i <= v.gear ? '　✔' : ''}`), el('span', `${g.desc}　掘る量 ×${g.mul}`));
    if (i === v.gear + 1) {
      const b = el('button', `鍛える：${yen(g.money)}・鉱石${g.ore}${g.shard ? `・かけら${g.shard}` : ''}`, 'primary');
      b.disabled = sim.money < g.money || v.ore < g.ore || v.shard < g.shard;
      b.onclick = () => send({ c: 'vent', a: 'forge' });
      row.append(b);
    }
    box.append(row);
  });
}

export function drawDaily(sim, send, start) {
  const box = $('dailyBody'), date = jstDate();
  box.textContent = '';
  box.append(el('p', `毎日、全員に同じ形の山が出ます。${DAILY_TIME / 60}分でどれだけ掘れるか。当たりの場所は +100点。\n今の山はそのまま残り、終わると戻ります。部屋で遊ぶと、みんなで点を比べられます。`));
  box.append(el('div', `今日（${date}）の自分の最高：${(save.daily?.[date] ?? 0).toLocaleString()} 点`));
  const past = Object.entries(save.daily ?? {}).filter(([d]) => d !== date).sort().reverse().slice(0, 7);
  for (const [d, n] of past) box.append(el('div', `${d}：${n.toLocaleString()} 点`));
  const b = el('button', sim.vent.daily ? 'やめる' : '始める', 'primary');
  b.onclick = () => { send({ c: 'vent', a: sim.vent.daily ? 'quitDaily' : 'daily' }); start(); };
  box.append(b);
}

// 終わったときに記録を残し、順位の文章を返す
export function recordDaily(e, myId, roster) {
  const mine = e.scores[myId] || 0;
  (save.daily ??= {})[e.date] = Math.max(save.daily[e.date] || 0, mine);
  store();
  const rank = Object.entries(e.scores).sort((a, b) => b[1] - a[1])
    .map(([id, n], i) => `${i + 1}位 ${id === myId ? 'あなた' : roster.find(p => p.id === id)?.name ?? 'だれか'} ${n.toLocaleString()}点`);
  return rank.join('　') || '0点';
}
