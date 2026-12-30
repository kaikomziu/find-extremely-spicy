// PeerJS での部屋づくり。ホストが中心になり、全員の操作をホストの順番で配る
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
  // 仲介サーバーから切れても、つなぎ直せば新しい人が入れる
  peer.on('disconnected', () => { if (!peer.destroyed) peer.reconnect(); });
  return {
    host: true, code,
    send: (id, msg) => conns.get(id)?.send(msg),
    // 返事のない人を外す
    kick: id => { conns.get(id)?.close(); if (conns.delete(id)) handlers.onLeave(id); },
    broadcast: (msg, except) => { for (const [id, c] of conns) if (id !== except) c.send(msg); },
    close: () => peer.destroy(),
  };
}

export async function joinRoom(code, handlers) {
  const peer = await openPeer();
  return new Promise((ok, ng) => {
    const conn = peer.connect(PREFIX + code, { reliable: true });
    let opened = false, closed = false;
    const fail = e => { peer.destroy(); ng(e); };
    const timer = setTimeout(() => fail(new Error('部屋に接続できませんでした')), 15000);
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
    const finish = () => {
      clearTimeout(timer);
      peer.destroy();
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
