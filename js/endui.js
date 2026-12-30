// 事務所の画面（注文・研究所・対決）
import { SPICY, byId } from './data.js';
import { $, yen } from './ui.js';
import { RANKS, rankOf, rankMul, KIND_NAME, FLAVOR_NAME, researchCost, recipeMul, bossHp } from './endgame.js';

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const button = (text, onClick, disabled = false) => {
  const b = el('button', '', text);
  b.disabled = disabled;
  b.onclick = onClick;
  return b;
};

let tab = 'orders';
let key = '';
const chosen = [];          // 研究所で選んでいる材料
let draftName = '';

export function resetOffice() { key = ''; }

export function office(sim, found, send, startBoss) {
  const e = sim.end;
  const cost = researchCost(sim);
  const k = [tab, e.orders.map(o => o.id), e.recipes.length, e.active, e.boss.active, e.boss.level, e.fame, chosen, sim.money >= cost, found.join()].join('|');
  if (k !== key) {
    key = k;
    build(sim, found, send, startBoss);
  }
  // 数字だけは作り直さずに更新する（作り直すと押せなくなるため）
  for (const o of e.orders) {
    const p = $(`order${o.id}`);
    if (p) p.textContent = `${o.got} / ${o.need}　残り ${Math.floor(o.left / 60)}:${String(Math.floor(o.left % 60)).padStart(2, '0')}`;
  }
}

function build(sim, found, send, startBoss) {
  const e = sim.end;
  const cost = researchCost(sim);
  const redraw =() => { key = ''; office(sim, found, send, startBoss); };
  const tabs = $('officeTabs');
  tabs.textContent = '';
  for (const [id, name] of [['orders', '📦 注文'], ['lab', '🧪 研究所'], ['boss', '👹 対決']]) {
    const b = button(name, () => { tab = id; redraw(); });
    b.classList.toggle('on', tab === id);
    tabs.append(b);
  }
  const body = $('officeBody');
  body.textContent = '';

  if (tab === 'orders') {
    const r = rankOf(e.fame);
    const next = RANKS[r + 1];
    body.append(el('p', 'fx', `評判：${RANKS[r].name}（${e.fame}${next ? ` / ${next.fame}` : ''}）　売値 ×${rankMul(e.fame).toFixed(2)}　達成 ${e.filled} 件`));
    body.append(el('p', 'note steps', '① いつも通り出荷するだけで、条件の合う注文に数えられる\n② 数がそろうと、お金と評判がもらえる（評判が上がると売値アップ）\n※山が無い時は「次の山を搬入」'));
    for (const o of e.orders) {
      const c = el('div', 'order');
      c.append(el('b', '', `${o.client}　${KIND_NAME[o.kind]} ×${o.need}　${FLAVOR_NAME[o.f]}`), el('small', '', `報酬 ${yen(o.reward)}・評判 +${o.fame}`));
      const progress = el('span');
      progress.id = `order${o.id}`;
      c.append(progress, button('断る', () => send({ a: 'skip', id: o.id })));
      body.append(c);
    }
    return;
  }

  if (tab === 'lab') {
    body.append(el('p', 'note steps', '① 下から激辛を2つ選ぶ\n② 名前をつけて「開発する」\n→ 2つの効果が全員に出る。味付け機を通すと売値もアップ'));
    body.append(button('味を使わない（ふつうの味付け）', () => send({ a: 'use', i: -1 }), e.active === -1));
    e.recipes.forEach((r, i) => {
      body.append(button(`${i === e.active ? '✅ ' : ''}${r.name}（${byId(r.x).name}＋${byId(r.y).name}・売値 ×${r.mul}）`, () => send({ a: 'use', i }), i === e.active));
    });
    body.append(el('h3', '', `新しい味を開発（${yen(sim.money)} 所持 / 費用 ${yen(cost)}）`));
    const list = el('div', 'ingredients');
    for (const s of SPICY) {
      const owned = found.includes(s.id);
      const b = button(owned ? s.name : '？？？', () => {
        const i = chosen.indexOf(s.id);
        if (i >= 0) chosen.splice(i, 1);
        else { chosen.push(s.id); if (chosen.length > 2) chosen.shift(); }
        redraw();
      }, !owned);
      b.classList.toggle('on', chosen.includes(s.id));
      list.append(b);
    }
    body.append(list);
    if (chosen.length === 2) {
      const [x, y] = chosen;
      body.append(el('p', 'fx', `売値 ×${recipeMul(x, y)}\n${byId(x).fx}\n${byId(y).fx}`));
      const input = el('input');
      input.placeholder = '味の名前（14文字まで）';
      input.maxLength = 14;
      input.value = draftName;
      input.oninput = () => { draftName = input.value; };
      body.append(input, button('開発する', () => {
        send({ a: 'research', x, y, name: draftName });
        chosen.length = 0;
        draftName = '';
      }, sim.money < cost));
    }
    return;
  }

  const b = e.boss;
  body.append(el('p', 'fx', `暴走ポテチ　次の相手：Lv${b.level + 1}（体力 ${bossHp(b.level).toLocaleString()}）　倒した数 ${b.level}`));
  body.append(el('p', 'note steps', '① 下のボタンで始祖を起こす（制限時間3分）\n② 左右の手前の牛乳タンクで「使う」→ 牛乳を持つ\n③ 暴走ポテチを狙って「掴む」で投げる\n※アームの近くに来ると機械も殴る。ぶつかると牛乳を落とす。負けても何も減らない'));
  body.append(button(b.active ? '対決中！' : '始祖を起こす', startBoss, b.active));
}
