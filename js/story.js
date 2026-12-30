// 結末のあとに続く物語（第3章〜終章）。どの章も「山を掘る」で進む。進み具合は end.story に入れて全員で共有する
import { buryStory } from './dig.js';

// 火鉢。並びは左から 赤・青・緑・黄・紫。物語で教わる順（FIRE_ORDER）に灯す
export const FIRES = [5, 7.5, 10, 12.5, 15].map(x => ({ x, z: 16 }));     // 出荷口の看板に重ならない場所
export const FIRE_NAMES = ['赤', '青', '緑', '黄', '紫'];
export const FIRE_COLORS = [0xff3b20, 0x2f7dff, 0x3fbf3a, 0xffd23a, 0xa040ff];
export const FIRE_ORDER = [2, 0, 3, 1, 4];          // 緑→赤→黄→青→紫
export const ALTAR = { x: 10, z: 12.5 };

const MINORI = '秘書・みのり', HAI = '灰原', DIARY = '初代の手紙';
export const MOUNTAIN_SPICY = ['swamp', 'icefang', 'quake', 'obsidian'];
const rareFound = s => MOUNTAIN_SPICY.filter(id => s.col[id]).length;

export const STEPS = [
  { chapter: '第3章　黒い封筒', goal: s => `山の中からレシピの切れ端を掘り出す（${s.end.story.pages} / 4）　山が無いときは「⛏次を掘る」`,
    done: s => s.end.story.pages >= 4, reward: 1500000, talk: [
      [MINORI, '社長、始祖を持ち帰ってから問い合わせが止まりません！\nそれと…差出人のない黒い封筒が届いています。'],
      ['黒い封筒', '「始祖を持ち出したな。\nあれは、まだ一枚目だ。」\n\n　　　　　　　　　　── 灰原'],
      [HAI, '師匠は始祖より恐ろしい一枚の作り方を遺した。\n4つに破って、ポテチの山に紛れ込ませたんだ。\n掘れるものなら掘ってみろ。'],
      [MINORI, '山の中に光る紙が埋まっているはずです。\n掘って顔を出したら、拾ってください。'],
    ] },
  { chapter: '第4章　地の底へ', goal: s => `下の層を掘り進む（深さ ${s.depth} / 2）　「⛏次を掘る」→「下の層を掘る」`,
    done: s => s.depth >= 2, reward: 3000000, talk: [
      [DIARY, '「レシピの材料は、地の上には無い。\n掘り尽くした床の、そのまた下を掘れ。」'],
      [MINORI, '床の下にも古いポテチの層があるそうです。\n深いほど固いですが、高く売れて、珍しい物が出ます。'],
    ] },
  { chapter: '第5章　灰原の罠', goal: s => `山限定の激辛を2種類見つける（${Math.min(2, rareFound(s))} / 2）　「⛏次を掘る」で特色ある山を選ぶ`,
    done: s => rareFound(s) >= 2, reward: 5000000, talk: [
      [HAI, '下まで来たか…。\n残りの材料は、性質の違う山にしか育たない。'],
      [HAI, '湿った山、凍った山、崩れる山、黒こしょうの山。\n途中には俺の罠も仕掛けてある。引き返すなら今だ。'],
    ] },
  { chapter: '第6章　地の底の材料', goal: s => (s.depth < 5 ? `深さ5の層まで掘り進む（今 ${s.depth}）` : 'この層に埋まっている、光る材料を掘り出す'),
    done: s => s.end.story.core, reward: 8000000, talk: [
      [DIARY, '「最後の材料は、五つ下の層で眠っている。」'],
      [HAI, '…そこまで掘るつもりか。なら、止めはしない。\nドリルの技術を鍛えてから行け。'],
    ] },
  { chapter: '第7章　最後の一枚', kind: 'fire', goal: s => `山と反対側の火鉢を、手紙の順に灯す（${s.end.story.fire} / 5）`,
    reward: 10000000, talk: [
      [HAI, '…負けたよ。\n俺は怖かったんだ。師匠はあの一枚のせいで、舌を失った。'],
      [HAI, 'だが、お前の工場には仲間がいる。\n一人で抱えなければ、あれは毒にはならないのかもしれない。'],
      [DIARY, '「最後の一枚は、五つの火で焼け。\n\n　芽吹きの色、\n　怒りの色、\n　実りの色、\n　海の色、\n　最後に夜の色。」'],
      [MINORI, '山と反対側の壁の近くに、火鉢を5つ用意しました。\n色の順番を間違えると、最初からです。'],
    ] },
  { chapter: '終章　選択', kind: 'choose', goal: () => '火鉢の前の台で、「最後の一枚」をどうするか決める',
    reward: 0, talk: [
      [MINORI, '焼けました…！\nこれが、最後の一枚。'],
      [HAI, '決めるのは、お前だ。\n世界中に配るか。蔵に封じて、掘り続ける者だけのものにするか。'],
    ] },
];

export const EPILOGUE = {
  share: [
    [MINORI, '最後の一枚は、小さく砕いて世界中に配られました。\n一口で泣いて、笑って、また食べたくなる味だそうです。'],
    [HAI, '毒じゃなかった。…分け合える辛さだったんだな。'],
    [DIARY, '「よくやった。辛さは、一人で食うものではない。」\n\n―― おわり ――\n\n（褒美：すべての売値がずっと1.5倍）\n地の底はまだ続いています。'],
  ],
  seal: [
    [MINORI, '最後の一枚は蔵の奥に封じられました。\n鍵は、社長と灰原さんが半分ずつ持っています。'],
    [HAI, 'これからは俺も掘る。二人なら、まだ下へ行ける。'],
    [DIARY, '「よくやった。辛さは、急いで広めるものではない。」\n\n―― おわり ――\n\n（褒美：掘れる量がずっと1.5倍）\n地の底はまだ続いています。'],
  ],
};

// v は物語の作り。前の作り（事務所の遊びで進む話）の保存は、最初からにする
export const newStory = () => ({ v: 2, step: 0, pages: 0, core: false, fire: 0, choice: null });
export const storyStep = sim => STEPS[sim.end.story.step] ?? null;

function advance(sim) {
  const st = sim.end.story, s = STEPS[st.step];
  sim.money += s.reward;
  st.step++;
  sim.events.push({ e: 'story', reward: s.reward });
  buryStory(sim);
}

export function storyCommand(sim, c) {
  const st = sim.end.story, s = storyStep(sim);
  if (!s || s.kind !== c.kind) return;
  if (c.kind === 'fire' && FIRES[c.i]) {
    if (FIRE_ORDER[st.fire] !== c.i) {
      st.fire = 0;
      sim.events.push({ e: 'q', text: '火がぜんぶ消えた…順番が違う' });
      return;
    }
    st.fire++;
    sim.events.push({ e: 'q', text: `${FIRE_NAMES[c.i]}の火鉢が燃え上がった` });
    if (st.fire === 5) advance(sim);
  } else if (c.kind === 'choose' && (c.v === 'share' || c.v === 'seal')) {
    st.choice = c.v;
    advance(sim);
  }
}

export function storyTick(sim) {
  if (!sim.quest.done) return;
  if (sim.end.story.v !== 2) sim.end.story = newStory();
  const s = storyStep(sim);
  if (!s) return;
  // 探している物が今の山に無ければ埋める（章の途中で読み込んだときなど）
  if ((sim.storyWait = (sim.storyWait ?? 0) - 1) <= 0) { sim.storyWait = 20; buryStory(sim); }
  if (s.done?.(sim)) advance(sim);
}

// その場でできること（地上）
export function storySpots(sim) {
  const s = sim.quest.done && storyStep(sim);
  if (!s) return [];
  if (s.kind === 'fire') return FIRES.map((p, i) => ({ x: p.x, y: 1, z: p.z, text: `${FIRE_NAMES[i]}の火鉢を灯す`, kind: 'fire', i }));
  if (s.kind === 'choose') return [{ x: ALTAR.x, y: 1.1, z: ALTAR.z, text: '最後の一枚をどうするか決める', kind: 'choose' }];
  return [];
}
