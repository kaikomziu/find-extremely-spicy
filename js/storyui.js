// 物語の会話の画面。章が進むたびに一度出す
import { $ } from './ui.js';
import { STEPS, EPILOGUE, storyStep } from './story.js';

let lines = [], at = 0, chapter = '', shown = -1, close = () => {};

function line() {
  const [name, text] = lines[at];
  $('storyChapter').textContent = chapter;
  $('storyName').textContent = name;
  $('storyText').textContent = text;
  $('storyChoices').hidden = true;
  $('storyNav').hidden = false;
  $('storyNext').textContent = at < lines.length - 1 ? '次へ ▶' : '閉じる';
}

export function initStory(onClose) {
  close = onClose;
  $('storyNext').onclick = () => { if (at < lines.length - 1) { at++; line(); } else close(); };
  $('storySkip').onclick = () => close();
}

// 工場に入り直したときは、今の章の会話をもう一度出す
export const resetStory = () => { shown = -1; };

// 今の章（終わっていれば結末）の会話を用意する
export function showStory(sim) {
  const s = storyStep(sim);
  lines = s ? s.talk : EPILOGUE[sim.end.story.choice];
  chapter = s ? s.chapter : '終章';
  at = 0;
  shown = sim.end.story.step;
  line();
}

export function updateStory(sim, { busy, open }) {
  if (busy || !sim.quest.done || shown === sim.end.story.step) return;
  // 結末のあとに入り直すたびに、エピローグは出さない
  if (!storyStep(sim) && shown === -1) { shown = STEPS.length; return; }
  open();
  showStory(sim);
}

export function showChoice(open) {
  open();
  $('storyChapter').textContent = '終章　選択';
  $('storyName').textContent = '最後の一枚';
  $('storyText').textContent = 'この一枚を、どうする？\n（あとから変えられません）';
  $('storyChoices').hidden = false;
  $('storyNav').hidden = true;
}
