// 図鑑：掘ると出てくる変わりポテチと、集めたものから決まる実績
import { SPICY } from './data.js';
import { RELICS } from './dig.js';
import { FOSSILS, fossilDone } from './venture.js';

// shape と color は図鑑の絵に使う。where があるものは、その条件の山でしか出ない
const O = (set, id, name, rare, shape, color, desc, where) => ({ set, id, name, rare, shape, color, desc, where });
const at = m => ({ mountain: m });
const deep = d => ({ depth: d });
const GOLD = '#e8b84b';

export const ODD_SETS = { shape: 'かたち', baked: '焼きかげん', local: '山の名物', deep: '地下の変わり物' };
export const RARE = { 1: 'よくある', 2: 'めずらしい', 3: 'まぼろし' };
export const ODD = [
  O('shape', 'heart', 'ハートのポテチ', 2, 'heart', GOLD, '見つけた人はちょっと照れる。'),
  O('shape', 'star', '星のポテチ', 2, 'star', GOLD, '油の中で一番星になった。'),
  O('shape', 'tri', 'さんかくポテチ', 1, 'tri', GOLD, '角が口の上に刺さる。'),
  O('shape', 'donut', '穴あきポテチ', 1, 'donut', GOLD, '覗くと次の一枚が見える。'),
  O('shape', 'twin', 'ふたごポテチ', 1, 'twin', GOLD, 'どうしても離れない。'),
  O('shape', 'clover', '四つ葉ポテチ', 3, 'clover', GOLD, '持っているといいことがある気がする。'),

  O('baked', 'pale', '色白ポテチ', 1, 'round', '#f7ecc0', '揚げ時間を間違えた。'),
  O('baked', 'brown', 'こんがりポテチ', 1, 'round', '#b8742a', 'これが一番という人も多い。'),
  O('baked', 'burnt', 'まっくろポテチ', 2, 'round', '#3a2a20', '苦い。でも捨てられない。'),
  O('baked', 'green', 'みどりのポテチ', 2, 'wavy', '#9aba3a', '食べないほうがいい色。'),
  O('baked', 'purple', '紫いもポテチ', 2, 'wavy', '#8a5ab0', '一袋に一枚だけ混ざる。'),
  O('baked', 'silver', '銀のポテチ', 3, 'star', '#d8dce8', '食べ物なのか疑わしい。'),

  O('local', 'soggy', 'しなしなポテチ', 1, 'folded', '#c8a050', '湿った山の名物。', at('damp')),
  O('local', 'ice', '氷づけポテチ', 1, 'square', '#bfe4f5', '中で時間が止まっている。', at('frozen')),
  O('local', 'flake', '雪の結晶ポテチ', 3, 'flake', '#e8f6ff', '溶ける前に図鑑へ。', at('frozen')),
  O('local', 'crush', 'こなごなポテチ', 1, 'crumb', GOLD, '雪崩に巻き込まれた。', at('slide')),
  O('local', 'pepper', 'こしょうまみれ', 1, 'round', '#8a7a68', 'くしゃみが止まらない。', at('black')),
  O('local', 'skull', 'どくろポテチ', 3, 'face', '#cfc4b0', '目が合うと罠が鳴る。', at('black')),

  O('deep', 'long', 'ながながポテチ', 1, 'long', '#d9a23c', '芋が地面の下で伸びすぎた。', deep(1)),
  O('deep', 'moon', '三日月ポテチ', 1, 'moon', '#f2d36a', '地下なのに月の形。', deep(1)),
  O('deep', 'spiral', 'うずまきポテチ', 2, 'spiral', '#c98a30', '目が回るほど深い味。', deep(2)),
  O('deep', 'face', '人面ポテチ', 2, 'face', GOLD, '何か言いたそうにしている。', deep(3)),
  O('deep', 'crystal', '水晶ポテチ', 3, 'square', '#a8f0e0', '向こう側が透けて見える。', deep(4)),
  O('deep', 'ancient', '太古の一枚', 3, 'donut', '#8a7a4a', 'ポテチ史の始まり。', deep(6)),
];
export const oddById = id => ODD.find(o => o.id === id);

const WEIGHT = { 1: 10, 2: 3, 3: 0.7 };
const CHANCE = 0.035, PITY = 45;

export const oddFits = (sim, o) => !o.where || (o.where.mountain ? sim.mountain === o.where.mountain : sim.depth >= o.where.depth);
export const setDone = (sim, set) => ODD.every(o => o.set !== set || sim.odd[o.id]);
// そろえたまとまり1つにつき売値+10%
export const oddMul = sim => 1 + Object.keys(ODD_SETS).filter(s => setDone(sim, s)).length * 0.1;

// 手で掴むたびに呼ぶ。出ないまま PITY 回掘ると必ず出る
export function rollOdd(sim, pid, rnd = Math.random) {
  if ((sim.oddWait = (sim.oddWait || 0) + 1) < PITY && rnd() >= CHANCE * (1 + sim.lv('oddeye') * 0.25)) return;
  sim.oddWait = 0;
  const pool = ODD.filter(o => oddFits(sim, o));
  const weights = pool.map(o => WEIGHT[o.rare] * (sim.odd[o.id] ? 1 : 2.5));
  let r = rnd() * weights.reduce((a, b) => a + b, 0);
  const o = pool[weights.findIndex(w => (r -= w) < 0)] ?? pool[0];
  const first = !sim.odd[o.id];
  sim.odd[o.id] = (sim.odd[o.id] || 0) + 1;
  sim.events.push({ e: 'odd', id: o.id, first, by: pid });
}

// ---- 実績 ----
const kinds = obj => Object.values(obj).filter(n => n > 0).length;
const bones = sim => FOSSILS.reduce((n, f) => n + f.parts.filter((_, i) => sim.vent.fossils[f.id]?.[i]).length, 0);
const B = (id, name, desc, goal, now, reward) => ({ id, name, desc, goal, now, reward });
export const BADGES = [
  B('spicy1', 'はじめての激辛', '激辛を1種類見つける', 1, s => kinds(s.col), 500),
  B('spicy8', '辛いもの好き', '激辛を8種類見つける', 8, s => kinds(s.col), 20000),
  B('spicyAll', '激辛博士', '激辛を全種類見つける', SPICY.length, s => kinds(s.col), 5000000),
  B('odd1', '変わり者との出会い', '変わりポテチを1種類見つける', 1, s => kinds(s.odd), 500),
  B('odd12', '変わり者あつめ', '変わりポテチを12種類見つける', 12, s => kinds(s.odd), 30000),
  B('oddAll', '変わり者の王', '変わりポテチを全種類見つける', ODD.length, s => kinds(s.odd), 2000000),
  B('relic4', '発掘家', '掘り出し物を4種類集める', 4, s => kinds(s.relics), 10000),
  B('relicAll', '考古学者', '掘り出し物を全種類集める', RELICS.length, s => kinds(s.relics), 3000000),
  B('bone1', '骨を見つけた', '化石の部品を1つ掘り出す', 1, bones, 2000),
  B('boneAll', '化石館の主', '化石を全部そろえる', FOSSILS.length, s => FOSSILS.filter(f => fossilDone(s, f)).length, 800000),
  B('deep3', '地下の住人', '地下3層に着く', 3, s => s.depth, 30000),
  B('deep8', '地底探検家', '地下8層に着く', 8, s => s.depth, 1000000),
  B('lord1', '主を剥がした者', '山の主を1体剥がしきる', 1, s => s.vent.lords, 100000),
  B('legend1', '伝説への一歩', '伝説の山を1つ制覇する', 1, s => Object.keys(s.vent.crests).length, 1000000),
  B('legendAll', '伝説の掘り師', '伝説の山を全部制覇する', 5, s => Object.keys(s.vent.crests).length, 100000000),
  B('pile10', '山くずし', '10個目の山にたどり着く', 10, s => s.tier + 1, 200000),
  B('sold1', '出荷はじめ', 'ポテチを1,000枚出荷する', 1000, s => s.stats.sold, 1000),
  B('sold2', '出荷の鬼', 'ポテチを100万枚出荷する', 1000000, s => s.stats.sold, 500000),
];

// 条件を満たした実績に印をつけて、賞金を渡す。今日の山の間は調べない
export function checkBadges(sim) {
  if (sim.vent.daily) return;
  for (const b of BADGES) {
    if (sim.badges[b.id] || (b.now(sim) || 0) < b.goal) continue;
    sim.badges[b.id] = true;
    sim.money += b.reward;
    sim.events.push({ e: 'badge', id: b.id });
  }
}

// 図鑑の埋まり具合
export function progress(sim) {
  const parts = {
    spicy: [kinds(sim.col), SPICY.length],
    odd: [kinds(sim.odd), ODD.length],
    dug: [kinds(sim.relics) + bones(sim), RELICS.length + FOSSILS.reduce((n, f) => n + f.parts.length, 0)],
    badge: [kinds(sim.badges), BADGES.length],
  };
  const [got, all] = Object.values(parts).reduce((a, p) => [a[0] + p[0], a[1] + p[1]], [0, 0]);
  return { ...parts, rate: Math.floor((got / all) * 100) };
}
