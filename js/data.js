// ゲーム全体の定数。版を上げるときはここと CHANGELOG.md・README.md を揃える
export const VERSION = 'v0.15.0';

// 大きい数は日本の単位で短く書く
const UNITS = ['万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極', '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];
export function fmt(n, digits = 0) {
  if (n < 1e5) return n.toLocaleString(undefined, { maximumFractionDigits: digits });
  const i = Math.floor(Math.log10(n) / 4);
  if (i > UNITS.length) return n.toExponential(2);
  const v = n / 10 ** (i * 4);
  return `${v.toFixed(v < 100 ? 2 : v < 1000 ? 1 : 0)}${UNITS[i - 1]}`;
}

// 激辛ポテチの図鑑。飾り棚に置くと fx の効果がつく
export const SPICY = [
  { id: 'habanero', name: 'ハバネロ大王', color: 0xff6a00, weight: 22, rare: 'ノーマル', heat: 35, fx: '炎の大手：手でつかむ量が1.5倍', desc: '食べると手が勝手にバタバタする。' },
  { id: 'aotou', name: '青唐辛子の忍', color: 0x3fbf3a, weight: 22, rare: 'ノーマル', heat: 25, fx: 'ピリッと感知：センサーに距離が出る', desc: '鼻がきくようになる、すがすがしい辛さ。' },
  { id: 'sansho', name: 'しびれ山椒', color: 0xc9d62f, weight: 16, rare: 'ノーマル', heat: 30, fx: 'しびれ足：歩く速さが1.25倍', desc: '舌がビリビリして足まで震える。' },
  { id: 'bluefire', name: '蒼炎ペッパー', color: 0x2f7dff, weight: 11, rare: 'レア', heat: 60, fx: '蒼炎エンジン：機械の速さが1.2倍', desc: '見た目は冷たそう。中身は地獄。' },
  { id: 'wasabi', name: 'ツーンわさび', color: 0x9be8b0, weight: 10, rare: 'レア', heat: 45, fx: 'ツーン透視：Qキーで山の中の激辛が光って見える', desc: '涙で視界が逆に澄みわたる。' },
  { id: 'mala', name: '麻辣ドラゴン', color: 0x8a1f8f, weight: 9, rare: 'レア', heat: 70, fx: '香りの羅針盤：激辛のある向きが矢印で出る', desc: '香りをたどれば仲間に出会える。' },
  { id: 'jolokia', name: '噴火ジョロキア', color: 0xb00c0c, weight: 6, rare: 'スーパーレア', heat: 85, fx: '大噴火：Fキーで狙った所を吹き飛ばす', desc: '胃の中に火山ができる。' },
  { id: 'gold', name: '黄金七味', color: 0xffd23a, weight: 3, rare: 'レジェンド', heat: 90, metal: true, fx: '黄金の舌：売値が1.25倍', desc: '一枚で人生が少し豪華になる。' },
  { id: 'reaper', name: '死神リーパー', color: 0x1c0000, glow: 0xff1a00, weight: 1.6, rare: 'レジェンド', heat: 100, fx: '地獄の火柱：ときどき激辛の場所に火柱が立つ', desc: '伝説の一枚。覚悟はいいか。' },
  // ここから下は畑でしか育たない品種。from の2つを持っていれば植えられる（grow は秒）
  { id: 'thunder', name: '雷神山椒', color: 0xfff23a, weight: 0, rare: '品種', heat: 55, from: ['sansho', 'aotou'], grow: 150, cost: 100000, fx: '雷の足：歩く速さが1.5倍', desc: 'かじると足が勝手に走り出す。' },
  { id: 'storm', name: '嵐のブルー', color: 0x35e0e0, weight: 0, rare: '品種', heat: 70, from: ['bluefire', 'sansho'], grow: 210, cost: 250000, fx: '嵐の発電：使える電力が1.3倍', desc: '近づくと髪の毛が逆立つ。' },
  { id: 'phoenix', name: '不死鳥チリ', color: 0xff3c6e, weight: 0, rare: '品種', heat: 95, from: ['habanero', 'jolokia'], grow: 240, cost: 400000, fx: '不死鳥の腕：手でつかむ量が2倍', desc: '燃え尽きても、また辛くなる。' },
  { id: 'dawn', name: '暁わさび', color: 0xff9ad5, weight: 0, rare: '品種', heat: 75, from: ['gold', 'wasabi'], grow: 300, cost: 600000, fx: '豊穣：畑の育ちが2倍速い', desc: '朝日を浴びると、ツーンと甘い。' },
  { id: 'crown', name: '王冠七味', color: 0xfff6c0, weight: 0, rare: '品種', heat: 92, metal: true, from: ['gold', 'mala'], grow: 360, cost: 900000, fx: '王の舌：注文の報酬が1.5倍', desc: '王様だけが許された一枚。' },
  { id: 'abyss', name: '深淵ペッパー', color: 0x2a0a4a, glow: 0x9a3aff, weight: 0, rare: '品種', heat: 120, from: ['reaper', 'jolokia'], grow: 420, cost: 1500000, fx: '深淵の一撃：牛乳の威力が2倍', desc: '見つめていると、向こうも見つめてくる。' },
  // 特色ある山でしか埋まっていない激辛
  { id: 'swamp', name: '沼の主', color: 0x6a7a1a, weight: 0, rare: '山限定', heat: 80, mountain: 'damp', fx: '沼の恵み：売値が1.2倍', desc: '湿った山の底に潜んでいた。' },
  { id: 'icefang', name: '氷牙', color: 0xbfe8ff, weight: 0, rare: '山限定', heat: 88, mountain: 'frozen', metal: true, fx: '氷の牙：手でつかむ量が1.4倍', desc: '噛むと冷たい、そのあと痛い。' },
  { id: 'quake', name: '地鳴り唐辛子', color: 0xc86a1a, weight: 0, rare: '山限定', heat: 82, mountain: 'slide', fx: '地鳴り：アームと掘削機が1.3倍速い', desc: '食べると床が揺れる（気がする）。' },
  { id: 'obsidian', name: '黒曜ペッパー', color: 0x101014, glow: 0xff3aa0, weight: 0, rare: '山限定', heat: 110, mountain: 'black', fx: '黒曜の肌：罠が効かない', desc: '黒こしょうの山の王。' },
];
export const byId = id => SPICY.find(s => s.id === id);
export const SLOTS = 6;
export const STANDS = { plate: 'お皿', frame: '金の台座', case: 'ガラスケース' };

// 技術ツリー。col=分野、row=深さ。cost は Lv1 の値段で、Lv が上がるごとに grow 倍
const T = (id, name, col, row, cost, max, grow, req, desc) => ({ id, name, col, row, cost, max, grow, req, desc });
// 結末のあとにだけ解放できる技術
const C = (crest, id, name, row, cost, max, grow, desc) => ({ ...T(id, name, 13, row, cost, max, grow, [], desc), end: true, crest });
const E = (...args) => ({ ...T(...args), end: true });
export const BRANCHES = ['手作業', '体力', '探知', '販売', '搬送', '自動化', '加工', '電力', '採掘', '畑', '対決', '商売', '深層', '伝説'];
export const TECH = [
  T('hand', '大きな手', 0, 0, 60, 8, 1.7, [], '一度につかむ量 +4枚'),
  T('quick', '手さばき', 0, 1, 150, 8, 1.75, ['hand'], 'つかむ間隔が短くなる'),
  T('tongs', '業務用トング', 0, 2, 900, 1, 1, ['quick'], 'つかむ量 +20枚・届く距離アップ'),
  T('scoop', '鉄スコップ', 0, 3, 4500, 1, 1, ['tongs'], 'つかむ量が2倍'),
  T('vacuum', '業務用バキューム', 0, 4, 60000, 1, 1, ['scoop'], '吸い込み：つかむ量がさらに3倍'),

  T('walk', '安全靴', 1, 0, 80, 6, 1.9, [], '歩く速さ +8%'),
  T('basket', '背負いカゴ', 1, 1, 120, 6, 1.9, ['walk'], '持てる量 +80枚'),
  T('cart', '一輪車', 1, 2, 2500, 1, 1, ['basket'], '持てる量が3倍'),
  T('forklift', '電動台車', 1, 3, 30000, 3, 2.4, ['cart'], '持てる量 +1500枚'),

  T('sensor', '辛さセンサー', 2, 0, 250, 1, 1, [], '狙った所の激辛の近さがわかる'),
  T('sense', 'センサー感度', 2, 1, 1200, 3, 3, ['sensor'], '遠くの激辛にも反応する'),
  T('scanner', 'ベルトスキャナー', 2, 2, 9000, 1, 1, ['sense', 'belt'], '建築：流れてきた激辛を自動で回収'),
  T('luck', '仕入れの目利き', 2, 3, 20000, 5, 2.6, ['scanner'], '次の山からレアが出やすい'),

  T('price', '値段交渉', 3, 0, 100, 10, 1.85, [], '売値 +10%'),
  T('brand', 'ブランド化', 3, 1, 15000, 5, 2.3, ['price'], '売値 +25%'),
  T('export', '海外輸出', 3, 2, 250000, 3, 3, ['brand'], '売値 +50%'),

  T('belt', 'コンベア図面', 4, 0, 400, 1, 1, [], '建築：コンベアと追加の出荷口'),
  T('motor', '高速モーター', 4, 1, 1500, 6, 2.1, ['belt'], 'ベルトが速くなる'),

  T('arm', '掘削アーム', 5, 0, 1400, 1, 1, ['belt'], '建築：山を掘ってベルトに載せる'),
  T('armspd', 'アーム高速化', 5, 1, 2000, 8, 1.8, ['arm'], 'アームの動きが速くなる'),
  T('armreach', 'ロングアーム', 5, 2, 3500, 5, 2.2, ['armspd'], 'アームの届く距離 +0.6m'),
  T('armload', '大型バケット', 5, 3, 5000, 6, 2.1, ['armreach'], 'アームの掘る量アップ'),
  T('excavator', '大型掘削機', 5, 4, 120000, 1, 1, ['armload'], '建築：とても速く掘る重機'),

  T('bagger', '袋詰め機', 6, 0, 5000, 1, 1, ['belt'], '建築：40枚を1袋に。価値2.5倍'),
  T('bagval', '高級パッケージ', 6, 1, 8000, 5, 2.1, ['bagger'], '袋の価値 +20%'),
  T('flavor', '味付け機', 6, 2, 18000, 1, 1, ['bagger'], '建築：袋詰め前に味付けして価値1.6倍'),
  T('boxer', '箱詰め機', 6, 3, 55000, 1, 1, ['flavor'], '建築：6袋を1箱に。価値1.6倍'),

  T('gen', '廃チップ発電機', 7, 0, 3000, 1, 1, ['arm'], '建築：チップを燃やして電力を作る'),
  T('gencap', '高効率タービン', 7, 1, 6000, 6, 2, ['gen'], '発電量 +30%'),
  T('eco', '省エネ配線', 7, 2, 12000, 5, 2.2, ['gencap'], '消費電力 -8%'),

  T('gloves', '熟練の手袋', 0, 5, 600000, 3, 2.5, ['vacuum'], 'つかむ量 +30%'),
  T('shoes', 'ローラーシューズ', 1, 4, 150000, 1, 1, ['forklift'], '歩く速さ +20%'),
  T('radar', '全域レーダー', 2, 4, 200000, 1, 1, ['luck'], '激辛のある向きが、いつも矢印で出る'),
  T('shop', '直営店', 3, 3, 800000, 5, 2.2, ['export'], '何もしなくても毎秒お金が入る'),
  T('express', '超特急ベルト', 4, 2, 250000, 1, 1, ['motor'], 'ベルトがさらに1.5倍速い'),
  T('blade', '強化刃', 5, 5, 900000, 3, 2.5, ['excavator'], 'アームと掘削機の掘る量 +25%'),
  T('chef', '職人の監修', 6, 4, 200000, 3, 2.4, ['boxer'], '箱の価値 +30%'),
  T('solar', '屋上ソーラー', 7, 3, 80000, 5, 2.2, ['eco'], '発電機なしで電力 +40kW'),

  T('dynamite', 'ダイナマイト', 8, 0, 3000, 1, 1, [], '道具：狙った所を吹き飛ばす（1回ごとに費用）'),
  T('probe', '透視ライト', 8, 1, 6000, 1, 1, ['dynamite'], '道具：埋まっている物と罠が6秒見える'),
  T('pickaxe', '氷割りピッケル', 8, 2, 20000, 1, 1, ['probe'], '凍った山もふつうに掘れる'),
  T('drill', '地層ドリル', 8, 3, 40000, 5, 2.4, ['pickaxe'], '深い層でも掘る量が落ちにくい'),
  T('helmet', '安全ヘルメット', 8, 4, 100000, 1, 1, ['drill'], '罠の被害が半分になる'),

  T('dual', '二刀流', 0, 6, 2500000, 4, 2.3, ['gloves'], 'つかむ量 +25%'),
  T('container', '大型コンテナ', 1, 5, 1200000, 4, 2.2, ['shoes'], '持てる量 +50%'),
  T('oddeye', '目ききの眼鏡', 2, 5, 600000, 4, 2.2, ['radar'], '変わりポテチが出やすい +25%'),
  T('futures', '先物取引', 3, 4, 4000000, 5, 2.4, ['shop'], '売値 +20%'),
  T('maglev', '磁気搬送', 4, 3, 1500000, 3, 2.4, ['express'], 'ベルトの速さ +20%'),
  T('twinarm', '双腕アーム', 5, 6, 3000000, 3, 2.5, ['blade'], 'アームと掘削機の掘る量 +30%'),
  T('sauce', '秘伝のタレ', 6, 5, 1500000, 4, 2.3, ['chef'], '味付けの価値 +0.2倍'),
  T('battery', '大容量蓄電', 7, 4, 900000, 5, 2.2, ['solar'], '電力 +100kW'),

  T('suit', '耐圧スーツ', 12, 0, 150000, 3, 3, [], '地下1層ごとに、つかむ量 +5%'),
  T('appraise', '地層鑑定', 12, 1, 300000, 5, 2.3, ['suit'], '地下1層ごとに、売値 +3%'),
  T('vein', '鉱脈の勘', 12, 2, 500000, 3, 2.5, ['appraise'], '鉱石の塊から取れる数 +1'),
  T('treasure', '宝探し', 12, 3, 800000, 3, 2.5, ['vein'], '次の山から、宝箱 +2個'),
  T('blast', '大発破', 12, 4, 1500000, 3, 2.5, ['treasure'], 'ダイナマイトの威力 +50%'),

  // 伝説の山を制覇した数（crest）で解放される
  C(1, 'godhand', '神の手', 0, 3e7, 3, 3, 'つかむ量 +50%'),
  C(1, 'kingbag', '王の背嚢', 1, 3e7, 3, 3, '持てる量 +100%'),
  C(2, 'abacus', '黄金の算盤', 2, 8e7, 5, 2.5, '売値 +50%'),
  C(2, 'swift', '韋駄天', 3, 6e7, 3, 3, '歩く速さ +15%'),
  C(3, 'furnace', '無限の炉', 4, 1e8, 3, 3, '電力 +500kW'),
  C(3, 'colossus', '伝説の重機', 5, 2e8, 5, 2.6, 'アームと掘削機の掘る量 +50%'),
  C(5, 'earthking', '地の王', 6, 1e9, 3, 4, '売値がさらに2倍分ふえる'),
  C(1, 'endless', '極め', 7, 2e7, 999, 1.25, '何度でも。売値 +5%'),

  E('plots', '畑を広げる', 9, 0, 300000, 3, 2.5, [], '畑が1区画ふえる'),
  E('soil', '特製肥料', 9, 1, 500000, 4, 2, ['plots'], '品種の育つ時間 -15%'),
  E('twin', '二毛作', 9, 2, 2000000, 1, 1, ['soil'], '収穫が2枚になる'),
  E('bottle', '大きな牛乳瓶', 10, 0, 300000, 3, 2, [], '牛乳の威力 +15%'),
  E('icemilk', '氷入り牛乳', 10, 1, 600000, 5, 2, ['bottle'], '牛乳の威力 +30%'),
  E('boots', '安定ブーツ', 10, 2, 1500000, 1, 1, ['icemilk'], 'ボス戦の制限時間 +60秒'),
  E('desk', '営業部', 11, 0, 400000, 2, 3, [], '注文の枠 +1'),
  E('courier', '速達便', 11, 1, 600000, 3, 2, ['desk'], '注文の制限時間 +30%'),
  E('ads', '宣伝部', 11, 2, 900000, 3, 2.2, ['courier'], '注文の報酬 +25%'),
];

// 建築できる機械。tech を取ると建てられる
export const MACHINES = {
  belt: { name: 'コンベア', tech: 'belt', cost: 20, power: 0.2 },
  arm: { name: '掘削アーム', tech: 'arm', cost: 600, power: 8 },
  excavator: { name: '大型掘削機', tech: 'excavator', cost: 40000, power: 40 },
  bagger: { name: '袋詰め機', tech: 'bagger', cost: 2500, power: 10 },
  flavor: { name: '味付け機', tech: 'flavor', cost: 7000, power: 8 },
  boxer: { name: '箱詰め機', tech: 'boxer', cost: 22000, power: 16 },
  scanner: { name: 'スキャナー', tech: 'scanner', cost: 3000, power: 5 },
  generator: { name: '発電機', tech: 'gen', cost: 1800, power: 0 },
  shipper: { name: '出荷口', tech: 'belt', cost: 300, power: 0 },
};
