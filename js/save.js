// localStorage への保存
import { SLOTS } from './data.js';

const KEY = 'find-extremely-spicy';
const base = () => ({ count: {}, slots: Array(SLOTS).fill(null), stand: 'plate', wall: '#6b2a1d', mute: false });

export const save = (() => {
  try { return { ...base(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
  catch { return base(); }
})();

export function store() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); }
  catch (e) { console.warn('保存できませんでした', e); }
}

// 飾り棚に置いてあるものだけ効果が出る
export const has = id => save.slots.includes(id);
