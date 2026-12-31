// 図鑑の絵と、変わりポテチ・実績の画面
import { ODD, ODD_SETS, RARE, BADGES, setDone, progress } from './collect.js';
import { $, yen } from './ui.js';

// 中心からの距離を角度で決めて、輪郭の点を作る
const outline = (radius, n = 72) => 'M' + Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2, r = radius(a);
  return `${(32 + Math.cos(a) * r).toFixed(1)} ${(32 + Math.sin(a) * r).toFixed(1)}`;
}).join('L') + 'Z';
const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const round = outline(a => 24 + Math.sin(a * 3) * 1.6);
const SHAPES = {
  round,
  heart: 'M32 56C10 40 4 26 13 16c7-7 16-4 19 4 3-8 12-11 19-4 9 10 3 24-19 40Z',
  star: 'M32 4L39.6 23L60 24.4L44.4 37.6L49.4 57.5L32 46.6L14.6 57.5L19.6 37.6L4 24.4L24.4 23Z',
  tri: 'M32 6L59 52Q32 62 5 52Z',
  donut: round + circle(32, 32, 8),
  twin: circle(22, 26, 17) + circle(42, 40, 17),
  clover: outline(a => 17 + 11 * Math.abs(Math.sin(a * 2))),
  wavy: outline(a => 23 + Math.sin(a * 9) * 3),
  folded: 'M7 40Q14 8 40 10Q62 16 56 38Q48 30 36 34Q44 54 26 56Q10 55 7 40Z',
  square: 'M12 14L50 9L55 50L15 55Z',
  flake: outline(a => 14 + 14 * Math.abs(Math.cos(a * 3)) ** 4),
  crumb: 'M10 20L24 12L28 26L14 30ZM36 10L54 18L44 30ZM18 38L34 34L38 52L22 54ZM42 36L56 40L50 54Z',
  face: round + circle(23, 27, 4) + circle(41, 27, 4) + 'M22 43q10 7 20 0q-10 2-20 0Z',
  long: 'M4 36Q20 20 40 24Q60 20 60 30Q48 44 28 40Q8 46 4 36Z',
  moon: 'M40 6C14 8 6 30 14 44s28 18 40 6C30 52 22 20 40 6Z',
  spiral: round + 'M32 32q6 0 5 6q-2 7-10 4q-8-5-4-14q6-11 19-6q9 6 6 18q-1-10-9-13q-10-3-13 5q-2 6 3 8q5 1 3-8Z',
};

export const oddIcon = (o, found = true) =>
  `<svg viewBox="0 0 64 64" aria-hidden="true"><path fill-rule="evenodd" fill="${found ? o.color : '#3c3c44'}" stroke="${found ? 'rgba(0,0,0,.4)' : 'none'}" stroke-width="1.5" d="${SHAPES[o.shape]}"/></svg>`;

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const whereText = o => (!o.where ? 'どの山でも' : o.where.mountain ? `${{ damp: '湿った山', frozen: '凍った山', slide: '崩れる山', black: '黒こしょうの山' }[o.where.mountain]}で` : `地下${o.where.depth}層より下で`);

export function drawOdd(sim) {
  const box = $('oddList');
  box.textContent = '';
  for (const [set, name] of Object.entries(ODD_SETS)) {
    const list = ODD.filter(o => o.set === set), got = list.filter(o => sim.odd[o.id]).length;
    box.append(el('h3', '', `${name}（${got}/${list.length}）${setDone(sim, set) ? '　✨そろった！ 売値+10%' : ''}`));
    const grid = el('div', 'oddGrid');
    for (const o of list) {
      const n = sim.odd[o.id] || 0;
      const d = el('div', n ? `r${o.rare}` : 'none');
      d.innerHTML = oddIcon(o, !!n);
      d.append(el('b', '', n ? `${o.name} ×${n}` : '？？？'), el('small', '', n ? o.desc : `${RARE[o.rare]}・${whereText(o)}`));
      grid.append(d);
    }
    box.append(grid);
  }
}

export function drawBadges(sim) {
  const box = $('badgeList');
  box.textContent = '';
  for (const b of BADGES) {
    const done = sim.badges[b.id], now = Math.min(b.goal, b.now(sim) || 0);
    const d = el('div', done ? 'done' : '');
    const bar = el('i');
    bar.style.width = `${done ? 100 : (now / b.goal) * 100}%`;
    const track = el('span', 'bar');
    track.append(bar);
    d.append(el('b', '', `${done ? '🏅' : '・'} ${b.name}`), el('small', '', `${b.desc}　賞金 ${yen(b.reward)}${done ? '（受取済み）' : `　${now.toLocaleString()}/${b.goal.toLocaleString()}`}`), track);
    box.append(d);
  }
}

// タブの見出しに、集まった数を出す
export function drawProgress(sim) {
  const p = progress(sim);
  $('bookRate').textContent = `${p.rate}%`;
  for (const b of $('bookTabs').children) {
    const [got, all] = p[b.dataset.tab];
    b.textContent = `${b.dataset.label} ${got}/${all}`;
  }
}
export function bookTab(tab) {
  for (const b of $('bookTabs').children) b.classList.toggle('on', b.dataset.tab === tab);
  for (const d of $('shelf').querySelectorAll('[data-page]')) d.hidden = d.dataset.page !== tab;
}

// はじめて見つけたときに、上に少しのあいだ出す
let timer;
export function oddPop(o) {
  const box = $('oddPop');
  box.className = `r${o.rare}`;
  box.innerHTML = oddIcon(o);
  const text = el('div');
  text.append(el('small', '', `新発見！ ${RARE[o.rare]}`), el('b', '', o.name), el('small', '', o.desc));
  box.append(text);
  box.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (box.hidden = true), 3200);
}
