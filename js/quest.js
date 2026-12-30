// 第2章「地下の旧工場」。山を削り切ると始まる。仕掛けの状態はここで管理して全員で共有する
import { byId } from './data.js';

export const UNDER_Y = -30;                     // 地下の床の高さ
export const HATCH = { x: 0, z: -5 };           // 山の真下の扉
export const ESCAPE_TIME = 90;

// 歩ける範囲 [x1, z1, x2, z2]。door があるものは開くまで通れない
export const AREAS = [
  { r: [-6, 4, 6, 14] },                         // 入口の間
  { r: [-14, 6, -7, 12] }, { r: [-7.4, 8, -5.6, 10] },   // 西の倉庫と通路
  { r: [7, 6, 14, 12] }, { r: [5.6, 8, 7.4, 10] },       // 東の倉庫と通路
  { r: [-1.2, 2.6, 1.2, 4.4], door: 'power' },
  { r: [-7, -10, 7, 3] },                        // ボイラー室
  { r: [-1.2, -11.4, 1.2, -9.6], door: 'steam' },
  { r: [-6, -20, 6, -11] },                      // 記録室
  { r: [-1.2, -21.4, 1.2, -19.6], door: 'seal' },
  { r: [-9, -37, 9, -21] },                      // 最深部
];

export const FUSES = [{ x: 4.8, z: 12.8 }, { x: -13, z: 11 }, { x: 13, z: 7 }];
export const FUSEBOX = { x: 3, z: 4.3 };
export const VALVES = [
  { x: -6.6, z: -1, color: 0xd23020, name: '赤' },
  { x: 6.6, z: -3, color: 0xe0b020, name: '黄' },
  { x: -6.6, z: -7, color: 0x2a9a40, name: '緑' },
  { x: 6.6, z: -8, color: 0x2060c0, name: '青' },
];
export const STATUES = [{ x: -4.5, z: -14 }, { x: -1.5, z: -17 }, { x: 1.5, z: -17 }, { x: 4.5, z: -14 }];
export const LEVERS = [{ x: -8.4, z: -23 }, { x: 8.4, z: -23 }, { x: 0, z: -36.4 }];
export const CORE = { x: 0, z: -29 };
export const EXIT = { x: 0, z: 13.4 };
export const MEMOS = [
  { id: 0, x: -3, z: 13.5 }, { id: 1, x: -6.6, z: 1.8 }, { id: 2, x: 5.6, z: -12 }, { id: 3, x: -3, z: -20.6 },
];

const shuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function newQuest() {
  return {
    open: false,                    // 床の扉が現れたか
    fuses: [false, false, false], carried: 0, placed: 0,
    valveOrder: shuffle([0, 1, 2, 3]), valveStep: 0,
    statues: shuffle(['aotou', 'habanero', 'mala', 'reaper']), statueStep: 0,
    levers: [false, false, false],
    holder: null, escape: 0,
    done: false, clearTime: 0,
  };
}

export const doorOpen = (q, door) =>
  door === 'power' ? q.placed >= 3 : door === 'steam' ? q.valveStep >= 4 : q.statueStep >= 4;

export function walkable(q, x, z) {
  return AREAS.some(a => (!a.door || doorOpen(q, a.door)) && x >= a.r[0] && x <= a.r[2] && z >= a.r[1] && z <= a.r[3]);
}

export function objective(q) {
  if (q.done) return '結末を見届けた';
  if (q.holder) return `脱出せよ！ エレベーターへ戻る（残り ${Math.ceil(q.escape)} 秒）`;
  if (q.placed < 3) return `ヒューズを集めて配電盤へ（はめた ${q.placed}/3・持っている ${q.carried}）`;
  if (q.valveStep < 4) return `蒸気を止める：バルブを正しい順に回す（${q.valveStep}/4）`;
  if (q.statueStep < 4) return `封印を解く：像を正しい順に押す（${q.statueStep}/4）`;
  if (q.levers.some(l => !l)) return `冷却レバーを下ろす（${q.levers.filter(Boolean).length}/3）`;
  return '始祖の激辛を取り出せ';
}

export function memoText(q, id) {
  return [
    ['初代工場長の日誌　1', '世界でいちばん辛い一枚を作ってしまった。食べた者は三日眠れない。\n私はこれを地下にしまい、その上にポテチを積み上げた。\nまず電気だ。ヒューズは3本、倉庫にも置いてある。'],
    ['ボイラー係のメモ', `蒸気を止めるときは、必ずこの順にバルブを回すこと。\n${q.valveOrder.map(i => VALVES[i].name).join(' → ')}\n間違えたら最初からやり直し。`],
    ['記録室の張り紙', '封印の合言葉は「ぬるい者から順に」。\n青唐辛子 → ハバネロ → 麻辣 → 死神\nではない順で押すと、封印は元に戻る。'],
    ['初代工場長の日誌　2', '始祖は熱を持っている。冷却レバーを3本とも下ろすまで近づくな。\n持ち上げた瞬間、この地下は熱で崩れ始める。\n90秒で地上へ戻れ。'],
  ][id];
}

// その場でできること。画面の狙いと表示に使う
export function spots(q) {
  const list = [{ x: EXIT.x, y: 1.3, z: EXIT.z, text: q.holder ? '脱出する！' : '地上へ戻る', a: 'exit' }];
  MEMOS.forEach(m => list.push({ x: m.x, y: 1.2, z: m.z, text: '紙を読む', memo: m.id }));
  FUSES.forEach((f, i) => { if (!q.fuses[i]) list.push({ x: f.x, y: 0.4, z: f.z, text: 'ヒューズを拾う', a: 'fuse', i }); });
  if (q.placed < 3) list.push({ x: FUSEBOX.x, y: 1.4, z: FUSEBOX.z, text: q.carried ? 'ヒューズをはめる' : '配電盤（ヒューズが足りない）', a: 'box' });
  else if (q.valveStep < 4) VALVES.forEach((v, i) => list.push({ x: v.x, y: 1.3, z: v.z, text: `${v.name}のバルブを回す`, a: 'valve', i }));
  if (doorOpen(q, 'steam') && q.statueStep < 4) {
    STATUES.forEach((s, i) => list.push({ x: s.x, y: 1.4, z: s.z, text: `${byId(q.statues[i]).name}の像を押す`, a: 'statue', i }));
  }
  if (doorOpen(q, 'seal') && !q.holder && !q.done) {
    LEVERS.forEach((l, i) => { if (!q.levers[i]) list.push({ x: l.x, y: 1.2, z: l.z, text: '冷却レバーを下ろす', a: 'lever', i }); });
    if (q.levers.every(Boolean)) list.push({ x: CORE.x, y: 1.6, z: CORE.z, text: '始祖の激辛を取り出す', a: 'core', far: 3.6 });
  }
  return list;
}

const HEAT_ORDER = ['aotou', 'habanero', 'mala', 'reaper'];

export function questCommand(sim, pid, c) {
  const q = sim.quest;
  if (!q.open) return;
  const say = text => sim.events.push({ e: 'q', text });
  const sound = kind => sim.events.push({ e: 'qs', kind });
  switch (c.a) {
    case 'fuse':
      if (q.fuses[c.i] === false) { q.fuses[c.i] = true; q.carried++; say('ヒューズを手に入れた'); sound('pick'); }
      break;
    case 'box':
      if (!q.carried) break;
      q.placed += q.carried;
      q.carried = 0;
      sound('switch');
      say(q.placed >= 3 ? '⚡ 電気が戻った。奥の扉が開いた' : `ヒューズをはめた（${q.placed}/3）`);
      break;
    case 'valve':
      if (q.placed < 3 || q.valveStep >= 4) break;
      if (q.valveOrder[q.valveStep] === c.i) {
        q.valveStep++;
        sound('switch');
        say(q.valveStep >= 4 ? '💨 蒸気が止まった。通れるようになった' : 'カチッ。手ごたえがある');
      } else { q.valveStep = 0; sound('fail'); say('圧力が戻った…最初からだ'); }
      break;
    case 'statue':
      if (q.valveStep < 4 || q.statueStep >= 4 || !q.statues[c.i]) break;
      if (q.statues[c.i] === HEAT_ORDER[q.statueStep]) {
        q.statueStep++;
        sound('switch');
        say(q.statueStep >= 4 ? '🔓 封印が解けた' : '像の目が光った');
      } else { q.statueStep = 0; sound('fail'); say('像の光が消えた…順番が違う'); }
      break;
    case 'lever':
      if (q.statueStep >= 4 && q.levers[c.i] === false) { q.levers[c.i] = true; sound('switch'); say('冷却が始まった'); }
      break;
    case 'core':
      if (q.done || q.holder || q.statueStep < 4 || !q.levers.every(Boolean)) break;
      q.holder = pid;
      q.escape = ESCAPE_TIME;
      sound('alarm');
      say('🔥 始祖の激辛を手にした！ 地下が崩れる、逃げろ！');
      break;
    case 'exit':
      if (q.holder !== pid) break;
      q.done = true;
      q.holder = null;
      q.clearTime = Math.round(sim.stats.time);
      sim.events.push({ e: 'ending' });
      break;
  }
}

// 持っている人がいなくなったら台座に戻す
export function dropCore(sim, pid) {
  if (sim.quest.holder === pid) sim.quest.holder = null;
}

export function questTick(sim, dt) {
  const q = sim.quest;
  if (!q.holder) return;
  q.escape -= dt;
  if (q.escape <= 0) {
    q.holder = null;
    sim.events.push({ e: 'q', text: '熱に耐えられず手放した…始祖は台座に戻った' });
  }
}
