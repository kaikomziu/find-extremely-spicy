// 結末のあとに続く物語（第3〜6章）。進み具合は end.story に入れて全員で共有する

export const PAGES = [{ x: -15, z: -12 }, { x: 15, z: -12 }, { x: -14, z: 14 }, { x: 14, z: 14 }];
// 火鉢。並びは左から 赤・青・緑・黄・紫。物語で教わる順（FIRE_ORDER）に灯す
export const FIRES = [5, 7.5, 10, 12.5, 15].map(x => ({ x, z: 16 }));     // 出荷口の看板に重ならない場所
export const FIRE_NAMES = ['赤', '青', '緑', '黄', '紫'];
export const FIRE_COLORS = [0xff3b20, 0x2f7dff, 0x3fbf3a, 0xffd23a, 0xa040ff];
export const FIRE_ORDER = [2, 0, 3, 1, 4];          // 緑→赤→黄→青→紫
export const ALTAR = { x: 10, z: 12.5 };

const MINORI = '秘書・みのり', HAI = '灰原', DIARY = '初代の手紙';
const ownsHybrid = s => s.slots.some(id => ['thunder', 'storm', 'phoenix', 'dawn', 'crown', 'abyss'].includes(id));

// kind が無い章は done で自動的に進む。base は章が始まった時の数
export const STEPS = [
  { chapter: '第3章　黒い封筒', goal: s => `注文をやりとげる（${Math.min(2, s.end.filled - s.end.story.base)} / 2）　🏢事務所の📦注文`,
    base: s => s.end.filled, done: s => s.end.filled - s.end.story.base >= 2, reward: 1000000, talk: [
      [MINORI, '社長、始祖を持ち帰ってから問い合わせが止まりません！\nそれと…差出人のない黒い封筒が届いています。'],
      ['黒い封筒', '「始祖を持ち出したな。\nあれは、まだ一枚目だ。」\n\n　　　　　　　　　　── 灰原'],
      [MINORI, '気味が悪いですね…。\nでも注文は待ってくれません。まずは2件、片づけましょう。'],
    ] },
  { chapter: '第3章　黒い封筒', kind: 'page', goal: s => `倉庫の隅に隠されたレシピの切れ端を集める（${s.end.story.pages.filter(Boolean).length} / 4）`,
    reward: 1500000, talk: [
      [HAI, '俺は灰原。初代の、たった一人の弟子だ。'],
      [HAI, '師匠は始祖より恐ろしい一枚の作り方を遺した。\n4つに破って、この倉庫のどこかに隠してある。'],
      [HAI, '見つけられるなら見つけてみろ。\n悪用されるくらいなら、俺が燃やす。'],
      [MINORI, '倉庫の四隅の方を探してみましょう。\n光っている紙が目印です。'],
    ] },
  { chapter: '第4章　畑の約束', goal: () => '畑で品種を1つ収穫する　🏢事務所の🌱畑',
    done: s => Object.keys(s.end.farm.grown).length >= 1, reward: 2000000, talk: [
      [DIARY, '「弟子よ。\n二つの辛さは、鍋ではなく土の中で結ぶものだ。\n焦るな。辛さは育つ。」'],
      [MINORI, '裏の空き地を畑にしてあります。\n事務所の「畑」で、品種を育ててみてください。'],
    ] },
  { chapter: '第4章　畑の約束', goal: () => '育てた品種を飾り棚に飾る（棚に近づいて「使う」）',
    done: ownsHybrid, reward: 2000000, talk: [
      [DIARY, '「実った辛さは、人に見せて初めて力になる。\n台に飾り、毎日眺めよ。」'],
    ] },
  { chapter: '第5章　灰原の焦り', goal: () => '暴走ポテチを鎮める　🏢事務所の👹対決',
    base: s => s.end.boss.level, done: s => s.end.boss.level > s.end.story.base, reward: 5000000, talk: [
      [HAI, '…品種まで育てたか。\nやはり、お前は作るつもりだな。'],
      [HAI, '止めるには、これしかない。\n始祖を起こす。守れるものなら守ってみろ！'],
      [MINORI, '社長、始祖がまた暴れそうです！\n事務所の「対決」から迎え撃ちましょう。牛乳を忘れずに！'],
    ] },
  { chapter: '第6章　最後の一枚', kind: 'fire', goal: s => `山と反対側の火鉢を、手紙の順に灯す（${s.end.story.fire} / 5）`,
    reward: 8000000, talk: [
      [HAI, '…負けたよ。\n俺は怖かったんだ。師匠はあの一枚のせいで、舌を失った。'],
      [HAI, 'だが、お前の工場には仲間がいる。\n一人で抱えなければ、あれは毒にはならないのかもしれない。'],
      [DIARY, '「最後の一枚は、五つの火で焼け。\n\n　芽吹きの色、\n　怒りの色、\n　実りの色、\n　海の色、\n　最後に夜の色。」'],
      [MINORI, '山と反対側の壁の近くに、火鉢を5つ用意しました。\n色の順番を間違えると、最初からです。'],
    ] },
  { chapter: '終章　選択', kind: 'choose', goal: () => '火鉢の前の台で、「最後の一枚」をどうするか決める',
    reward: 0, talk: [
      [MINORI, '焼けました…！\nこれが、最後の一枚。'],
      [HAI, '決めるのは、お前だ。\n世界中に配るか。蔵に封じて、畑で守り継ぐか。'],
    ] },
];

export const EPILOGUE = {
  share: [
    [MINORI, '最後の一枚は、小さく砕いて世界中に配られました。\n一口で泣いて、笑って、また食べたくなる味だそうです。'],
    [HAI, '毒じゃなかった。…分け合える辛さだったんだな。'],
    [DIARY, '「よくやった。辛さは、一人で食うものではない。」\n\n―― おわり ――\n\n（褒美：すべての売値がずっと1.5倍）'],
  ],
  seal: [
    [MINORI, '最後の一枚は蔵の奥に封じられました。\n鍵は、社長と灰原さんが半分ずつ持っています。'],
    [HAI, '畑は俺に任せろ。師匠の辛さは、種の形で残していく。'],
    [DIARY, '「よくやった。辛さは、急いで広めるものではない。」\n\n―― おわり ――\n\n（褒美：畑の育ちがずっと2倍）'],
  ],
};

export const newStory = () => ({ step: 0, base: null, pages: [false, false, false, false], fire: 0, choice: null });
export const storyStep = sim => STEPS[sim.end.story.step] ?? null;

function advance(sim) {
  const st = sim.end.story, s = STEPS[st.step];
  sim.money += s.reward;
  st.step++;
  st.base = null;
  sim.events.push({ e: 'story', reward: s.reward });
}

export function storyCommand(sim, c) {
  const st = sim.end.story, s = storyStep(sim);
  if (!s || s.kind !== c.kind) return;
  if (c.kind === 'page' && st.pages[c.i] === false) {
    st.pages[c.i] = true;
    sim.events.push({ e: 'q', text: `レシピの切れ端を拾った（${st.pages.filter(Boolean).length}/4）` });
    if (st.pages.every(Boolean)) advance(sim);
  } else if (c.kind === 'fire' && FIRES[c.i]) {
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
  const st = sim.end.story, s = storyStep(sim);
  if (!sim.quest.done || !s) return;
  if (s.base && st.base === null) st.base = s.base(sim);
  if (s.done?.(sim)) advance(sim);
}

// その場でできること（地上）
export function storySpots(sim) {
  const st = sim.end.story, s = sim.quest.done && storyStep(sim);
  if (!s) return [];
  if (s.kind === 'page') return PAGES.flatMap((p, i) => (st.pages[i] ? [] : [{ x: p.x, y: 1, z: p.z, text: 'レシピの切れ端を拾う', kind: 'page', i }]));
  if (s.kind === 'fire') return FIRES.map((p, i) => ({ x: p.x, y: 1, z: p.z, text: `${FIRE_NAMES[i]}の火鉢を灯す`, kind: 'fire', i }));
  if (s.kind === 'choose') return [{ x: ALTAR.x, y: 1.1, z: ALTAR.z, text: '最後の一枚をどうするか決める', kind: 'choose' }];
  return [];
}
