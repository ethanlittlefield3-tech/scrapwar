// ---------- networking: the host keeps the master copy, everyone else talks to the host ----------
// Transports: PeerJS (WebRTC, default) or BroadcastChannel (?net=local, same-browser testing).
const NET = { host: true, online: false, myId: 'p0', peer: null, conns: new Map(), hostConn: null, bc: null, code: '', onMsg: null, onPeerLeave: null, onClose: null };
const QS = new URLSearchParams(location.search);

function peerOpts() {
  const o = { debug: 0 };
  if (QS.get('peerhost')) { o.host = QS.get('peerhost'); o.port = +(QS.get('peerport') || 9000); o.path = QS.get('peerpath') || '/myapp'; o.secure = false; }
  return o;
}
function makeCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.floor(Math.random() * A.length)]; return s; }
function netSupported() { return QS.get('net') === 'local' || (typeof RTCPeerConnection !== 'undefined' && typeof Peer !== 'undefined'); }

// send from this client to the host (host delivers to itself)
function toHost(m) {
  if (m.t === 'hit') dmgNums(m.h); // floating damage numbers for your own hits (ui.js)
  if (NET.host) { NET.onMsg && NET.onMsg(NET.myId, m); return; }
  if (NET.bc) NET.bc.postMessage({ to: 'host', from: NET.myId, m });
  else if (NET.hostConn && NET.hostConn.open) NET.hostConn.send(m);
}
// host to everyone (optionally skipping one id); host itself gets it too unless skipSelf
function toAll(m, skip) {
  if (!NET.host) return;
  if (NET.bc) NET.bc.postMessage({ to: '*', skip, m });
  for (const [id, c] of NET.conns) if (id !== skip && c.open) c.send(m);
}
function toOne(id, m) {
  if (id === NET.myId) { NET.onClientMsg && NET.onClientMsg(m); return; }
  if (NET.bc) NET.bc.postMessage({ to: id, m });
  else { const c = NET.conns.get(id); if (c && c.open) c.send(m); }
}

function hostRoom(cb) {
  NET.host = true; NET.online = true; NET.code = makeCode(); NET.myId = 'h' + NET.code;
  if (QS.get('net') === 'local') {
    NET.bc = new BroadcastChannel('scrapwar-' + NET.code);
    NET.bc.onmessage = e => {
      const d = e.data;
      if (d.to === 'host') {
        if (d.m && d.m.t === 'hello' && !NET.conns.has(d.from)) NET.conns.set(d.from, { open: false, local: true });
        if (d.m && d.m.t === 'bye') { NET.conns.delete(d.from); NET.onPeerLeave && NET.onPeerLeave(d.from); return; }
        NET.onMsg && NET.onMsg(d.from, d.m);
      }
    };
    return cb(null, NET.code);
  }
  try {
    const p = new Peer('scrapwar-' + NET.code.toLowerCase(), peerOpts()); NET.peer = p;
    // (once only: when the link to the room service dropped and came back, 'open' came again, and the room was opened again over the lobby or the match that was running)
    let done = false;
    p.on('open', () => { if (done) return; done = true; cb(null, NET.code); });
    p.on('error', err => { if (done) return; if (err.type === 'unavailable-id') { p.destroy(); hostRoom(cb); } else cb(err.type || String(err)); });
    p.on('connection', c => {
      c.on('open', () => { NET.conns.set(c.peer, c); });
      c.on('data', m => NET.onMsg && NET.onMsg(c.peer, m));
      const gone = () => { if (NET.conns.get(c.peer) === c) { NET.conns.delete(c.peer); NET.onPeerLeave && NET.onPeerLeave(c.peer); } };
      c.on('close', gone); c.on('error', gone);
    });
    p.on('disconnected', () => { if (NET.peer === p) try { p.reconnect(); } catch (e) { } }); // (only the peer in use: one being destroyed says 'disconnected' too, and came back as a socket nobody listened to, still holding the room's code)
  } catch (e) { cb(String(e)); }
}

function joinRoom(code, cb) {
  NET.host = false; NET.online = true; NET.code = code.toUpperCase();
  let done = false; const fin = e => { if (!done) { done = true; cb(e); } };
  if (QS.get('net') === 'local') {
    NET.myId = 'c' + Math.random().toString(36).slice(2, 8);
    NET.bc = new BroadcastChannel('scrapwar-' + NET.code);
    NET.bc.onmessage = e => { const d = e.data; if ((d.to === '*' && d.skip !== NET.myId) || d.to === NET.myId) NET.onClientMsg && NET.onClientMsg(d.m); };
    addEventListener('beforeunload', () => NET.bc && NET.bc.postMessage({ to: 'host', from: NET.myId, m: { t: 'bye' } }));
    return fin(null);
  }
  try {
    const p = new Peer(undefined, peerOpts()); NET.peer = p;
    const to = setTimeout(() => fin('Could not reach that room. Check the code, or ask the host to make a new room.'), 15000);
    p.on('open', id => {
      NET.myId = id;
      const c = p.connect('scrapwar-' + NET.code.toLowerCase(), { reliable: true, serialization: 'json' }); NET.hostConn = c;
      c.on('open', () => { clearTimeout(to); fin(null); });
      c.on('data', m => NET.onClientMsg && NET.onClientMsg(m));
      c.on('close', () => { NET.onClose && NET.onClose(); });
      c.on('error', () => { NET.onClose && NET.onClose(); });
    });
    p.on('error', err => { clearTimeout(to); fin(err.type === 'peer-unavailable' ? 'No room with that code. Check it and try again.' : 'Connection failed: ' + (err.type || err)); });
  } catch (e) { fin(String(e)); }
}
function netLeave() {
  try { if (!NET.host && NET.bc) NET.bc.postMessage({ to: 'host', from: NET.myId, m: { t: 'bye' } }); } catch (e) { }
  try { NET.bc && NET.bc.close(); } catch (e) { }
  { const p = NET.peer; NET.peer = null; try { p && p.destroy(); } catch (e) { } }
  NET.bc = null; NET.peer = null; NET.conns.clear(); NET.hostConn = null; NET.online = false; NET.host = true; NET.myId = 'p0';
}
