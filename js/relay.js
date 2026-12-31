// 直接つながらない時の予備の通り道。Supabase Realtime の放送だけを使い、何も保存しない
const URL_ = 'https://kifnzvktwbomxthzvvgy.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtpZm56dmt0d2JvbXh0aHp2dmd5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzc4MzgxMzgsImV4cCI6MjA5MzQxNDEzOH0.M7nXP-u--6J_6rRpgz1cJj21_7KX6MtfTmZy77Xf_IE';     // 公開してよい anon キー
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
// 無料枠を使いすぎないように、何度も送る物はまとめて送る回数を減らす（ミリ秒）
const EVERY = { state: 400, pos: 330 };

let loading = null;
const client = () => (loading ??= import(LIB)
  .then(m => m.createClient(URL_, KEY, { realtime: { params: { eventsPerSecond: 40 } } }))
  .catch(e => { loading = null; throw e; }));

const newId = () => 'r-' + Math.random().toString(36).slice(2, 10);

// 部屋につながる放送の口を開く。届いた放送は on(中身) に渡す
async function open(name, on) {
  const sb = await client();
  const channel = sb.channel(`find-spicy:${name}`);
  channel.on('broadcast', { event: 'm' }, ({ payload }) => on(payload));
  await new Promise((ok, ng) => {
    const timer = setTimeout(() => ng(new Error('中継サーバーにつながりません')), 8000);
    channel.subscribe(status => { if (status === 'SUBSCRIBED') { clearTimeout(timer); ok(); } });
  }).catch(e => { sb.removeChannel(channel); throw e; });
  return {
    post: payload => channel.send({ type: 'broadcast', event: 'm', payload }),
    close: () => sb.removeChannel(channel),
  };
}

const canZip = () => !!(window.CompressionStream && window.DecompressionStream);
async function pipe(data, stream) {
  return new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer());
}
async function pack(msg, zip) {
  if (!zip) return { j: msg };
  const bytes = await pipe(JSON.stringify(msg), new CompressionStream('gzip'));
  return { z: btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')) };
}
async function unpack(p) {
  if (!p.z) return p.j;
  const bytes = await pipe(Uint8Array.from(atob(p.z), c => c.charCodeAt(0)), new DecompressionStream('gzip'));
  return JSON.parse(new TextDecoder().decode(bytes));
}

// 1対1の通り道。順番を保ち、state と pos はまとめて送る
function pipeline(channel, zip, onData) {
  let out = Promise.resolve(), inn = Promise.resolve(), closed = false;
  const waiting = {}, last = {};
  const post = msg => {
    out = out.then(async () => { if (!closed) await channel.post({ t: 'data', ...await pack(msg, zip) }); })
      .catch(e => console.warn('中継で送れませんでした', e));
  };
  const flush = t => {
    const { msg, timer } = waiting[t];
    clearTimeout(timer);
    delete waiting[t];
    last[t] = performance.now();
    post(msg);
  };
  return {
    send(msg) {
      if (closed) return;
      const t = msg.t;
      if (!EVERY[t]) return post(msg);
      const old = waiting[t]?.msg;
      // まとめる時に、前の回の出来事と山の形を落とさない
      const next = old && t === 'state'
        ? { ...msg, state: { ...msg.state, h: msg.state.h ?? old.state.h }, events: [...old.events, ...msg.events] }
        : msg;
      if (waiting[t]) { waiting[t].msg = next; return; }
      const rest = (last[t] ?? 0) + EVERY[t] - performance.now();
      waiting[t] = { msg: next, timer: null };
      if (rest <= 0) flush(t);
      else waiting[t].timer = setTimeout(() => flush(t), rest);
    },
    receive(p) {
      inn = inn.then(async () => { if (!closed) onData(await unpack(p)); }).catch(e => console.warn('中継の受信に失敗しました', e));
    },
    // 別れを伝えてから口を閉じる
    close(tell = true) {
      if (closed) return;
      closed = true;
      for (const w of Object.values(waiting)) clearTimeout(w.timer);
      Promise.resolve(tell ? channel.post({ t: 'bye' }) : null).finally(() => channel.close());
    },
  };
}

// ホスト側。部屋の番号で待ち、来た人ごとに専用の口を作る
export async function relayHost(code, { full, join, data, leave, ask }) {
  const guests = new Map();
  let closed = false;
  const lobby = await open(code, async p => {
    if (p?.t === 'ask') { ask(p.id, info => lobby.post({ t: 'info', to: p.id, code, info })); return; }
    if (p?.t !== 'knock' || guests.has(p.id)) return;
    guests.set(p.id, null);
    let line = null;
    const channel = await open(`${code}:${p.id}`, m => {
      if (m?.t === 'bye') { line?.close(false); guests.delete(p.id); leave(p.id); }
      else if (m?.t === 'data') line?.receive(m);
    }).catch(e => console.warn('中継の口を開けませんでした', e));
    if (!channel || closed) { guests.delete(p.id); return channel?.close(); }
    if (full()) {
      await channel.post({ t: 'full' });
      guests.delete(p.id);
      return channel.close();
    }
    line = pipeline(channel, p.zip && canZip(), msg => data(p.id, msg));
    const conn = { send: msg => line.send(msg), close: () => { line.close(); guests.delete(p.id); } };
    guests.set(p.id, conn);
    join(p.id, conn);
    channel.post({ t: 'welcome', zip: canZip() });
  });
  return {
    close() {
      closed = true;
      for (const c of guests.values()) c?.close();
      lobby.close();
    },
  };
}

// 参加側。ホストが返事をしなければ失敗にする
export async function relayJoin(code, { onData, onClose }) {
  const id = newId();
  let line = null, settle, lobby = null;
  const answer = new Promise((ok, ng) => { settle = { ok, ng }; });
  const channel = await open(`${code}:${id}`, m => {
    if (m?.t === 'welcome') { line = pipeline(channel, m.zip && canZip(), onData); settle.ok(); }
    else if (m?.t === 'full') { onData({ t: 'full' }); settle.ng(new Error('部屋が満員です')); }
    else if (m?.t === 'data') line?.receive(m);
    else if (m?.t === 'bye') { line?.close(false); onClose(); }
  });
  const timer = setTimeout(() => settle.ng(new Error('部屋に接続できませんでした')), 9000);
  try {
    lobby = await open(code, () => {});
    await lobby.post({ t: 'knock', id, zip: canZip() });
    await answer;
  } catch (e) {
    channel.close();
    throw e;
  } finally {
    clearTimeout(timer);
    lobby?.close();
  }
  return { host: false, relay: true, code, send: msg => line.send(msg), close: () => line.close() };
}

// 直接は届かない部屋の様子を聞く。返事があった部屋だけ返す
export async function relayProbe(codes, wait = 3000) {
  const id = newId(), found = new Map();
  const lobbies = await Promise.all(codes.map(code => open(code, p => {
    if (p?.t === 'info' && p.to === id) found.set(code, p.info);
  }).catch(() => null)));
  for (const l of lobbies) l?.post({ t: 'ask', id });
  await new Promise(ok => setTimeout(ok, wait));
  for (const l of lobbies) l?.close();
  return found;
}
