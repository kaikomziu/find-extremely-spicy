// PeerJS での部屋づくり。ホストが中心になり、全員の操作をホストの順番で配る
// 直接つながらない時は、Supabase の中継（relay.js）に切り替える
import { relayHost, relayJoin, relayProbe } from './relay.js';

// アドレスに ?relay を付けると、中継だけを使う（確認用）
const forceRelay = new URLSearchParams(globalThis.location?.search).has('relay');
const PREFIX = 'find-spicy-v1-';
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_PLAYERS = 6;
export const PUBLIC_ROOMS = Array.from({ length: 8 }, (_, i) => `PUB${i + 1}`);

const newCode = () => Array.from({ length: 5 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('');

function openPeer(id) {
  return new Promise((ok, ng) => {
    if (!window.Peer) return ng(new Error('通信ライブラリを読み込めませんでした'));
    const peer = id ? new window.Peer(id) : new window.Peer();
    let opened = false;
    const timer = setTimeout(() => { peer.destroy(); ng(new Error('接続がタイムアウトしました')); }, 12000);
    peer.on('open', () => { opened = true; clearTimeout(timer); ok(peer); });
    // つながったあとの小さなエラーで部屋ごと閉じないようにする
    peer.on('error', e => {
      if (opened) return console.warn('通信エラー', e);
      clearTimeout(timer);
      peer.destroy();
      ng(e);
    });
  });
}

// 部屋を作る。onJoin / onData / onLeave はあとから差し込む
// code を指定すると公開の部屋になる（使用中なら unavailable-id で失敗する）
export async function hostRoom(handlers, code = newCode()) {
  const peer = await openPeer(PREFIX + code);
  const conns = new Map();
  peer.on('connection', conn => {
    conn.on('open', () => {
      if (conns.size >= MAX_PLAYERS - 1) { conn.send({ t: 'full' }); setTimeout(() => conn.close(), 500); return; }
      conns.set(conn.peer, conn);
      conn.on('data', msg => handlers.onData(conn.peer, msg));
    });
    const leave = () => { if (conns.delete(conn.peer)) handlers.onLeave(conn.peer); };
    conn.on('close', leave);
    conn.on('error', leave);
  });
  // 中継でも待つ。開けなくても、直接の接続はそのまま使える
  let relay = null, closed = false;
  const askers = new Map();
  relayHost(code, {
    full: () => conns.size >= MAX_PLAYERS - 1,
    join: (id, conn) => conns.set(id, conn),
    data: (id, msg) => { if (conns.has(id)) handlers.onData(id, msg); },
    leave: id => { if (conns.delete(id)) handlers.onLeave(id); },
    // 部屋の一覧を見ている人への返事
    ask: (id, reply) => { askers.set(id, reply); handlers.onData(id, { t: 'info' }); askers.delete(id); },
  }).then(r => { if (closed) r.close(); else relay = r; })
    .catch(e => console.warn('中継の受付を開けませんでした', e));
  // 仲介サーバーから切れても、つなぎ直せば新しい人が入れる
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  return {
    host: true, code,
    send: (id, msg) => (askers.has(id) ? askers.get(id)(msg) : conns.get(id)?.send(msg)),
    // 返事のない人を外す
    kick: id => { conns.get(id)?.close(); if (conns.delete(id)) handlers.onLeave(id); },
    broadcast: (msg, except) => { for (const [id, c] of conns) if (id !== except) c.send(msg); },
    close: () => { closed = true; relay?.close(); peer.destroy(); },
  };
}

export async function joinRoom(code, handlers) {
  let first = null;
  if (!forceRelay) {
    try { return await joinDirect(code, handlers); }
    catch (e) {
      if (e.type === 'peer-unavailable') throw e;    // そもそも部屋がない
      first = e;
      console.warn('直接つながらないので、中継を試します', e);
    }
  }
  try { return await relayJoin(code, handlers); }
  catch (e) { throw first ?? e; }
}

async function joinDirect(code, handlers) {
  const peer = await openPeer();
  return new Promise((ok, ng) => {
    const conn = peer.connect(PREFIX + code, { reliable: true });
    let opened = false, closed = false;
    const fail = e => { peer.destroy(); ng(e); };
    const timer = setTimeout(() => fail(new Error('部屋に接続できませんでした')), 8000);
    peer.on('error', e => { clearTimeout(timer); if (!opened) fail(e); });
    conn.on('open', () => {
      opened = true;
      clearTimeout(timer);
      ok({
        host: false, code,
        send: msg => conn.send(msg),
        close: () => { closed = true; peer.destroy(); },
      });
    });
    conn.on('data', msg => handlers.onData(msg));
    conn.on('close', () => { if (!closed) handlers.onClose(); });
  });
}

// 公開の部屋をまとめて調べる。部屋がある番号だけを返す（info は返事がなければ null）
export async function probeRooms(codes, wait = 6000) {
  const peer = await openPeer();
  return new Promise(ok => {
    const found = new Map();
    const pending = new Set(codes);
    let timer = null;
    let finished = false;
    const finish = async () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      peer.destroy();
      // 「部屋がない」とも返事がないとも言えない番号は、中継で聞く
      const silent = forceRelay ? codes : [...pending];
      if (silent.length) {
        try {
          for (const [code, info] of await relayProbe(silent)) found.set(code, { info, full: false });
        } catch (e) { console.warn('中継で部屋を調べられませんでした', e); }
      }
      ok(codes.filter(c => found.has(c)).map(code => ({ code, ...found.get(code) })));
    };
    const done = code => { if (pending.delete(code) && !pending.size) finish(); };
    peer.on('error', e => {
      const code = codes.find(c => e.message?.endsWith(PREFIX + c));
      if (e.type === 'peer-unavailable' && code) done(code);
    });
    for (const code of codes) {
      const conn = peer.connect(PREFIX + code, { reliable: true });
      conn.on('open', () => { found.set(code, { info: null, full: false }); conn.send({ t: 'info' }); });
      conn.on('data', msg => {
        if (msg?.t === 'info') found.set(code, { info: msg, full: false });
        else if (msg?.t === 'full') found.set(code, { info: null, full: true });
        else return;
        done(code);
      });
    }
    timer = setTimeout(finish, wait);
  });
}
