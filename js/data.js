// ゲーム全体の定数。版を上げるときはここと CHANGELOG.md・README.md を揃える
export const VERSION = 'v0.1.0';

// 激辛ポテチの図鑑。weight が大きいほど出やすい。飾り棚に置くと fx の効果がつく
export const SPICY = [
  { id: 'habanero', name: 'ハバネロ大王', color: 0xff6a00, weight: 22, rare: 'ノーマル', heat: 35,
    fx: '炎の大手：一度にかき分ける範囲が広くなる', desc: '食べると手が勝手にバタバタする。' },
  { id: 'aotou', name: '青唐辛子の忍', color: 0x3fbf3a, weight: 22, rare: 'ノーマル', heat: 25,
    fx: 'ピリッと感知：辛さセンサーに激辛までの距離が出る', desc: '鼻がきくようになる、すがすがしい辛さ。' },
  { id: 'sansho', name: 'しびれ山椒', color: 0xc9d62f, weight: 16, rare: 'ノーマル', heat: 30,
    fx: 'しびれ連鎖：かき分けると、ときどき周りも崩れる', desc: '舌がビリビリして指まで震える。' },
  { id: 'bluefire', name: '蒼炎ペッパー', color: 0x2f7dff, weight: 11, rare: 'レア', heat: 60,
    fx: '蒼炎の風：一度に深くまで吹き飛ばせる', desc: '見た目は冷たそう。中身は地獄。' },
  { id: 'wasabi', name: 'ツーンわさび', color: 0x9be8b0, weight: 10, rare: 'レア', heat: 45,
    fx: 'ツーン透視：ボタンで山が透けて見える', desc: '涙で視界が逆に澄みわたる。' },
  { id: 'mala', name: '麻辣ドラゴン', color: 0x8a1f8f, weight: 9, rare: 'レア', heat: 70,
    fx: '香りの羅針盤：指した場所に激辛への矢印が出る', desc: '香りをたどれば仲間に出会える。' },
  { id: 'jolokia', name: '噴火ジョロキア', color: 0xb00c0c, weight: 6, rare: 'スーパーレア', heat: 85,
    fx: '大噴火：ボタンで山をドカンと吹き飛ばす', desc: '胃の中に火山ができる。' },
  { id: 'gold', name: '黄金七味', color: 0xffd23a, weight: 3, rare: 'レジェンド', heat: 90, metal: true,
    fx: '黄金の舌：レアな激辛が出やすくなる', desc: '一枚で人生が少し豪華になる。' },
  { id: 'reaper', name: '死神リーパー', color: 0x1c0000, glow: 0xff1a00, weight: 1.6, rare: 'レジェンド', heat: 100,
    fx: '地獄の火柱：ときどき激辛の場所に火柱が立つ', desc: '伝説の一枚。覚悟はいいか。' },
];
export const byId = id => SPICY.find(s => s.id === id);

// 山の大きさ。radius はマス数、height は中央の段数
export const SIZES = {
  s: { name: '小盛り', radius: 8, height: 24, targets: 1, luck: 1 },
  m: { name: '大盛り', radius: 11, height: 32, targets: 2, luck: 1.6 },
  l: { name: '鬼盛り', radius: 14, height: 40, targets: 3, luck: 2.4 },
};

export const STANDS = { plate: 'お皿', frame: '金の台座', case: 'ガラスケース' };
export const WALLS = { '#6b2a1d': 'れんが色', '#1f3352': '夜の青', '#2f4a35': '深緑', '#e8d5b0': 'クリーム', '#17121a': '漆黒' };
export const SLOTS = 6;
