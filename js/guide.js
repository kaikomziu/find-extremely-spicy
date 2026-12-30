// 遊び方の案内。左上の「次にやること」と、新しい物が解放されたときの説明
import { TECH } from './data.js';
import { storyStep } from './story.js';
import { save, store } from './save.js';
import { $ } from './ui.js';

// 最初の手順。上から順に、まだ終わっていない1つを出す
const steps = touch => [
  { done: (sim, p) => p.carry > 0 || sim.stats.sold > 0, text: `ポテチの山に近づいて、${touch ? '「掴む」を長押し' : '左クリックを長押し'}` },
  { done: sim => sim.stats.sold > 0, text: '持ったまま、床の「出荷口」に近づくと売れてお金になる' },
  { done: sim => TECH.some(t => sim.lv(t.id)), text: `お金がたまったら「🌳技術」${touch ? '' : '（T）'}で「大きな手」を解放` },
  { done: sim => sim.lv('sensor'), text: '技術の「辛さセンサー」を解放して、激辛を探せるようにする' },
  { done: sim => Object.keys(sim.col).length, text: '上のセンサーが強く反応する所を掘って、激辛を見つける' },
  { done: sim => sim.lv('arm'), text: '技術の「コンベア図面」→「掘削アーム」を解放して、自動化する' },
  { done: sim => [...sim.machines.values()].some(m => m.type === 'arm' || m.type === 'excavator'), text: '「🔧建築」で、山のすぐそばに掘削アームを置く' },
  { done: sim => sim.quest.open, text: '山を削り切り、激辛を全部回収すると…？' },
];

// 解放されたときの説明。quiet は、前から解放済みの人には自動で出さないもの
const GUIDES = [
  { id: 'shelf', quiet: true, when: sim => Object.keys(sim.col).length, title: '🏆 激辛は飾ると効果が出る', pages: [
    '見つけた激辛は、倉庫の飾り棚に自動で飾られます（6枠）。\n\n飾っている間だけ効果が出ます。\n棚に近づいて「使う」を押すと、入れ替えられます。',
  ] },
  { id: 'sensor', quiet: true, when: sim => sim.lv('sensor'), title: '📡 辛さセンサー', pages: [
    '画面の上にゲージが出ます。\n\n山の上で狙いを動かして、ゲージが高くなる所を掘ると、激辛が埋まっています。',
  ] },
  { id: 'belt', quiet: true, when: sim => sim.lv('belt'), title: '🔧 コンベアの使い方', pages: [
    '「建築」を開いて、コンベアを選びます。\n\n矢印の向きに品物が流れます（「回転」で向きを変える）。\n出荷口までつなぐと、流れた物が売れます。',
  ] },
  { id: 'arm', quiet: true, when: sim => sim.lv('arm'), title: '🦾 掘削アーム', pages: [
    '① 山のすぐそばにアームを置きます（自動で山の方を向きます）\n② アームのとなりにコンベアを置きます\n③ コンベアを出荷口までつなげます\n\nこれで、何もしなくてもお金が入ります。',
    '機械は電気を使います。\n足りなくなると全部の動きが遅くなるので、技術の「廃チップ発電機」で増やします。\n\n止まっている機械は、狙うと理由が出ます。',
  ] },
  { id: 'bagger', quiet: true, when: sim => sim.lv('bagger'), title: '🛍 袋詰め・味付け・箱詰め', pages: [
    'コンベアの流れの途中に置くと、品物の値段が上がります。\n\n順番は　味付け → 袋詰め → 箱詰め　です。',
  ] },
  { id: 'scanner', quiet: true, when: sim => sim.lv('scanner'), title: '📡 ベルトスキャナー', pages: [
    'コンベアの途中に置くと、流れてきた激辛を自動で回収します。\n出荷口の手前に置くと、うっかり売らずにすみます。',
  ] },
  { id: 'quest', when: sim => sim.quest.open && !sim.quest.done, title: '🚪 地下への扉が現れた', pages: [
    '山があった場所の床に扉があります。\n扉を狙って「使う」で、地下へ降りられます。\n\n地下では、画面の上に「次にやること」が出ます。紙を見つけたら読んでください。ヒントが書いてあります。',
  ] },
  { id: 'bury', when: sim => Object.keys(sim.relics).length, title: '💠 山には物が埋まっている', pages: [
    '掘っていくと、宝箱や古い道具が顔を出します。\n狙って「掴む」か「使う」で拾えます。\n\n道具の中には、持っているだけで掘る力が上がるものもあります。飾り棚を開くと一覧が見られます。',
  ] },
  { id: 'gear', when: sim => sim.vent.ore > 0, title: '⚒ 道具を鍛える', pages: [
    '鉱石がたまったら、メニュー（☰）の「⚒ 道具を鍛える」でスコップやつるはしが作れます。\n道具によって掘り跡の形が変わります。右下のボタン（PC は C キー）で持ち替えます。\n\n鉱石は「鉱脈」から出ます。1個拾うと次の塊が光るので、たどって掘ろう。',
  ] },
  { id: 'lord', when: sim => !!sim.vent.lord, title: '👑 山の主', pages: [
    'この層の山の真ん中には、主が眠っています。\n\nまわりを掘って体を出すと目を覚まします。体を掴んで剥がしてください。\n時々身ぶるいしてポテチをかぶります。倒すと「かけら」がもらえます。',
  ] },
  { id: 'hz_mole', when: sim => sim.vent.hazard === 'mole', title: '🐾 モグラの層', pages: ['モグラが掘った所を埋め戻します。\n\nモグラのいる所を掴むと追い払えて、鉱石がもらえます。'] },
  { id: 'hz_oil', when: sim => sim.vent.hazard === 'oil', title: '🛢 油の染みた層', pages: ['黒く光る所は、半分の量しか掴めません。\nそのかわり2倍の値段で売れます。'] },
  { id: 'hz_heat', when: sim => sim.vent.hazard === 'heat', title: '🔥 熱い層', pages: ['だんだん熱くなり、熱すぎると掴めなくなります。\n\n左右の手前のタンクで「使う」と水がくめます。山に向かって「掴む」でかけます。'] },
  { id: 'hz_dark', when: sim => sim.vent.hazard === 'dark', title: '🔦 暗闇の層', pages: ['明かりが届きません。\n仲間が近くにいると、そのぶん明るく遠くまで見えます。'] },
  { id: 'dig', when: sim => sim.quest.done, title: '⛏ もっと掘る', pages: [
    '激辛を全部回収すると「⛏次を掘る」が出ます。\n\n⬇ 下の層を掘る：固いけれど高く売れて、珍しい物が出ます。\n🚚 山を運んでくる：3つから選べます。山ごとに性質が違い、そこでしか出ない激辛もあります。',
    '黒こしょうの山や深い層には、激辛の罠が埋まっています。踏むと持ち物をこぼします。\n\n技術ツリーの「採掘」の列に、🧨ダイナマイト、🔦透視ライト、ピッケル、ドリル、ヘルメットがあります。',
  ] },
  { id: 'office', when: sim => sim.end.officeOn, title: '🏢 事務所（おまけ）', pages: [
    '事務所はおまけの遊びです。メニューから開きます（PC は O キー）。\n\nできることは5つ。\n📦 注文　🧪 研究所　🌱 畑　👹 対決　🏅 品評会\n\nやらなくても大丈夫。好きなものから遊べます。',
    '📦 注文（いちばん簡単）\n\n① お客さんの注文が3つ出ています\n② いつも通り出荷するだけで、条件の合う注文に数えられます\n③ 数がそろうと、報酬と「評判」がもらえます\n\n評判が上がると、全部の売値が上がります。\n無理な注文は「断る」と別の注文になります。\n山が無い時は「次を掘る」で次の山へ。',
    '🧪 研究所（自分の味を作る）\n\n① 持っている激辛を2つ選びます\n② 名前をつけて「開発する」（お金がかかります）\n\n作った味は、2つの激辛の効果が飾らなくても全員に出ます。\n味付け機を通すと、売値も上がります。',
    '👹 対決（ボス戦）\n\n① 「始祖を起こす」を押す\n② 左右の手前にある牛乳タンクで「使う」→ 牛乳を持つ\n③ 暴れるポテチを狙って「掴む」で投げる\n\n制限時間は3分。掘削アームの近くに来ると機械も殴ります。\n負けても何も減りません。',
  ] },
  { id: 'more', when: sim => sim.end.officeOn, title: '🌱 畑・品評会・新しい技術', pages: [
    '🌱 激辛畑（事務所の中）\n\n① 材料の激辛を2つとも持っている品種を選ぶ\n② 「植える」を押して待つ\n③ 「収穫」して棚に飾る\n\n畑でしか手に入らない、強い効果の激辛が6種類あります。',
    '🏅 品評会（事務所の中）\n\n5人の審査員がいます。条件を満たして「受賞する」を押すと、お金とトロフィーがもらえます。\nトロフィー1つで売値が+10%。\n\n5つ全部そろえると…？',
    '🌳 技術ツリーが広がった\n\n右へスクロールすると「畑」「対決」「商売」の列があります。\nほかの列にも、下に新しい技術が増えています。',
  ] },
  { id: 'hybrid', when: sim => Object.keys(sim.end.farm.grown).length, title: '🌶 品種を収穫した', pages: [
    '品種も、ほかの激辛と同じように飾れます。\n棚に飾っている間だけ効果が出ます。\n\n研究所の材料にも使えます。',
  ] },
];

let list = [];
let current = null;       // 表示中の説明
let page = 0;
const seen = () => (save.guide ??= {});

function showPage() {
  $('guideTitle').textContent = current.title;
  $('guideText').textContent = current.pages[page];
  $('guideNum').textContent = current.pages.length > 1 ? `${page + 1} / ${current.pages.length}` : '';
  $('guideText').hidden = false;
  $('guideList').hidden = true;
  $('guideNext').hidden = page >= current.pages.length - 1;
  $('guidePrev').hidden = page === 0;
}

export function initGuide(touch) {
  list = steps(touch);
  $('guideNext').onclick = () => { page++; showPage(); };
  $('guidePrev').onclick = () => { page--; showPage(); };
  $('taskClose').onclick = () => { save.guideOff = true; store(); $('task').hidden = true; };
}

// 工場に入ったとき。前から解放している基本の説明は、出し直さない
export function enterGuide(sim) {
  for (const g of GUIDES) if (g.quiet && g.when(sim)) seen()[g.id] = true;
  store();
}

// 定期的に呼ぶ。busy は画面を開いているときや建築中。新しい説明があれば open() で出す
export function updateGuide(sim, player, { below, busy, open }) {
  // 結末のあとは、物語の今の目標を出す
  const chapter = sim.quest.done ? storyStep(sim) : null;
  const step = chapter ? { head: `📖 ${chapter.chapter}`, text: chapter.goal(sim) }
    : sim.quest.open ? undefined : list.find(s => !s.done(sim, player));
  $('task').hidden = !step || below || !!save.guideOff;
  if (!step) return finish(sim, busy, open);
  if ($('taskText').textContent !== step.text) $('taskText').textContent = step.text;
  $('taskHead').textContent = step.head ?? '👣 次にやること';
  finish(sim, busy, open);
}

function finish(sim, busy, open) {
  if (busy) return;
  const g = GUIDES.find(x => !seen()[x.id] && x.when(sim));
  if (!g) return;
  seen()[g.id] = true;
  store();
  current = g;
  page = 0;
  open();
  showPage();
}

// メニューの「遊び方」。解放済みの説明を読み返せる
export function guideMenu(sim) {
  $('guideTitle').textContent = '❓ 遊び方';
  $('guideNum').textContent = '';
  $('guideText').hidden = true;
  $('guidePrev').hidden = $('guideNext').hidden = true;
  const box = $('guideList');
  box.hidden = false;
  box.textContent = '';
  const add = (text, onclick) => {
    const b = document.createElement('button');
    b.className = 'sub';
    b.textContent = text;
    b.onclick = onclick;
    box.append(b);
  };
  const unlocked = GUIDES.filter(g => seen()[g.id] || g.when(sim));
  for (const g of unlocked) add(g.title, () => { current = g; page = 0; showPage(); });
  add('👣 最初の手順をもう一度出す', () => { save.guideOff = false; store(); box.textContent = '左上に「次にやること」を出しました（終わった手順は出ません）'; });
}
