// ---------- versus: teams, Hold the Core, score limit, bounty and streaks, spawn shield, sudden death ----------
// The host keeps the score and decides everything here; clients draw it. Titan mode keeps its own rules: no teams, core, bounty or score limit there.
const TEAMS = [{ name: 'EMBER', col: 0xFF6A2B, css: '#ff6a2b' }, { name: 'VOLT', col: 0x3DFFB0, css: '#3dffb0' }];
const VOBJS = [['kills', 'Kills only'], ['core', 'Hold the core']], SLIMITS = [0, 15, 25, 40];
// the core: its radius, how long it stays, the warning before it moves, seconds alone in it for a point
const ZONE = { r: 9, move: 90, warn: 10, tick: 3 }, SPAWN_SHIELD = 3, BOUNTY_AT = 3, SD_TIME = 120;
// what a pilot sends when they shoot, swing, stomp or kick: any of these drops their spawn shield at the host ('shoff' is the client saying so itself)
const VSFIRE = { hit: 1, rocket: 1, mortar: 1, shock: 1, stomp: 1, kick: 1, tr: 1, shoff: 1 };
MODES.team = ['Team Scrap', 'Team Scrap: EMBER against VOLT for 20 minutes. No friendly fire. The team with the most points wins, and kills drop an upgrade kit.'];
H.tm = new Map(); // pilot id -> team (0 EMBER, 1 VOLT): the host's copy, kept between matches
H.sh = new Map(); // pilot id -> when their spawn shield runs out (performance.now(): real seconds, like the 4 second respawn)
H.vx = null;      // this match: { team, obj, lim, ts: team scores, streak, sd: sudden death, zone, dn: last 'down' per pilot, rr }
const VSV = { zone: null, next: null, sh: new Map(), shGeo: null, shMat: null, shWire: null, hud: '', card: '' };

const teamOk = v => v === 0 || v === 1;
// in a match everyone (the host too) reads teams from the start message
function teamOf(id) { const t = G.teamMode && G.teams ? G.teams[id] : -1; return teamOk(t) ? t : -1; }
function ally(a, b) { if (!G.teamMode || a === b) return false; const t = teamOf(a); return t >= 0 && t === teamOf(b); }
function vsMate(id) { return ally(NET.myId, id); }
function vsCol(v) { const t = teamOf(v.id); return t >= 0 ? TEAMS[t].css : paintCss(v.color); }
function isBounty(id) { return !G.titanMode && !!G.sc && (G.sc.st[id] | 0) >= BOUNTY_AT; }
const vsClock = s => { s = Math.max(0, Math.ceil(s)); return s > 59 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : s + 's'; };

// ===== the host: lobby teams =====
function teamCount() { const n = [0, 0]; for (const id of H.pl.keys()) { const t = H.tm.get(id); if (teamOk(t)) n[t]++; } return n; }
// every pilot without a team joins the smaller one (EMBER on a tie); pilots who left are forgotten
function teamAssign() {
  for (const id of [...H.tm.keys()]) if (!H.pl.has(id)) H.tm.delete(id);
  for (const id of H.pl.keys()) if (!teamOk(H.tm.get(id))) { const n = teamCount(); H.tm.set(id, n[1] < n[0] ? 1 : 0); }
}
function teamShuffle() { H.tm.clear(); teamAssign(); }
// a match never starts with an empty team: the last pilot of the full one crosses over
function teamFix() { teamAssign(); const n = teamCount(); if (H.pl.size < 2 || (n[0] && n[1])) return; const ids = [...H.pl.keys()]; H.tm.set(ids[ids.length - 1], n[0] ? 1 : 0); }
function teamMap() { const tms = {}; for (const id of H.pl.keys()) tms[id] = H.tm.get(id) === 1 ? 1 : 0; return tms; }
function vsLobbyExtra() { if (H.mode !== 'team') return {}; teamAssign(); return { tms: teamMap() }; }
// a pilot asks to switch team. The host checks it: only in the lobby, only in Team Scrap, only EMBER or VOLT, not too often, and never leaving their own team empty
function vsTeamPick(from, m) {
  const p = H.pl.get(from), now = performance.now(); if (!p || G.mode !== 'lobby' || H.mode !== 'team' || !m || !teamOk(m.v)) return;
  if (now - (p.tmT || 0) < 400) return; p.tmT = now; teamAssign();
  const cur = H.tm.get(from), n = teamCount(); if (cur === m.v || (H.pl.size > 1 && n[cur] <= 1)) return;
  H.tm.set(from, m.v); if (LOB.end) { LOB.end = now + 5000; LOB.cd = 5; } lobbyBroadcast();
}

// ===== the host: the match =====
// called from hostStart with the host's (cleaned) options; what it returns rides at the end of the start message
function vsHostStart(o) {
  const mode = H.mode || 'coop', team = mode === 'team', plain = mode === 'vs' || team;
  H.sh.clear(); H.vx = { team, obj: plain && o.obj === 'core', lim: plain && SLIMITS.includes(+o.lim) ? +o.lim : 0, ts: [0, 0], streak: {}, sd: false, zone: null, dn: {}, rr: 0 };
  const out = { obj: H.vx.obj ? 'core' : 'kills', lim: H.vx.lim }; if (team) { teamFix(); out.tms = teamMap(); }
  return out;
}
// one scrap per life: a 'down' is only taken once every few seconds, and never after the match
function vsDownOk(p) { const X = H.vx, now = performance.now(); if (H.over || !X) return false; if (now - (X.dn[p.id] || -1e9) < 3500) return false; X.dn[p.id] = now; return true; }
function vsShielded(id) { return G.vs && H.sh.size > 0 && H.sh.get(id) > performance.now(); }
// a pilot's state flags as the crew sees them: bit 128 is a spawn shield
function vsFl(q) { return (q.fl | 0) | (!q.down && vsShielded(q.id) ? 128 : 0); }
function vsAdd(id, n) { stat(id).score += n; const t = teamOf(id); if (t >= 0 && H.vx) H.vx.ts[t] += n; }
// p was scrapped, by k (or by nobody). Points: 1, 3 for the Titan, 2 for a pilot with a bounty on them. The victim's streak ends, their shield is set for the respawn, and they get the card
function vsKilled(p, k, wasTitan) {
  const X = H.vx, r = { bounty: false, n: 0 }; if (!X) return r;
  const plain = !G.titanMode;
  if (k) { r.bounty = plain && (X.streak[p.id] | 0) >= BOUNTY_AT; vsAdd(k.id, wasTitan ? 3 : r.bounty ? 2 : 1); if (plain) r.n = X.streak[k.id] = (X.streak[k.id] | 0) + 1; }
  X.streak[p.id] = 0;
  H.sh.set(p.id, performance.now() + (4 + SPAWN_SHIELD + 0.2) * 1000); // they are back in 4 seconds
  toOne(p.id, { t: 'kd', by: k ? String(k.name || '') : '', c: k ? k.id : '', w: String(p.lastW || ''), hp: k ? +clamp(+k.hpf || 0, 0, 1).toFixed(2) : 0 });
  return r;
}
function vsStreakFeed(k, n) {
  if (n === 3) feed2(`<b>${esc(k.name)}</b> is on a 3 streak: there is a <b>BOUNTY</b> on them`);
  else if (n === 5) feed2(`<b>${esc(k.name)}</b> is on a 5 streak: <b>RAMPAGE</b>`);
  else if (n === 7) feed2(`<b>${esc(k.name)}</b> is on a 7 streak: <b>UNSTOPPABLE</b>`);
}
// points, scraps, downs and streaks for every pilot, and the two team scores
function vsScoreSend() {
  const X = H.vx, s = {}, k = {}, d = {}, st = {};
  for (const id of H.pl.keys()) { const S = stat(id); s[id] = S.score; k[id] = S.kills; d[id] = S.downs; if (X && X.streak[id]) st[id] = X.streak[id]; }
  const m = { t: 'score', s, k, d, st }; if (X && X.team) m.ts = X.ts.slice(); emitAll(m);
}
// who is ahead: a team in Team Scrap, a pilot otherwise
function vsLead() {
  const X = H.vx; if (X && X.team) { const [a, b] = X.ts; return { tie: a === b, wt: a > b ? 0 : 1, top: Math.max(a, b) }; }
  let best = null, tie = false; for (const id of H.pl.keys()) { const k = stat(id).score; if (best === null || k > stat(best).score) { best = id; tie = false; } else if (k === stat(best).score) tie = true; }
  return { tie, id: best, top: best === null ? 0 : stat(best).score };
}
function vsWin(L, why) { const X = H.vx; finish(true, X.team ? null : L.id, X.team ? { wt: L.wt, ts: X.ts.slice(), why, lim: X.lim } : { why, lim: X.lim }); }
// after every point: the score limit, and in sudden death the first to take the lead
function vsCheckEnd() {
  const X = H.vx; if (H.over || !X || !G.vs || G.titanMode) return; const L = vsLead();
  if (X.sd) { if (!L.tie) vsWin(L, 'sd'); return; }
  if (X.lim && L.top >= X.lim && !L.tie) vsWin(L, 'lim');
}
// the clock ran out. The leader wins; a tie goes to sudden death (2 minutes, the next point that breaks it wins), and a tie after that is a draw. Titan keeps its rule: a tie is a draw at once
function vsTimeUp() {
  const X = H.vx, L = vsLead();
  if (G.titanMode || !X) return finish(true, L.tie ? null : L.id);
  if (!L.tie) return vsWin(L, X.sd ? 'sd' : 'time');
  if (X.sd) return finish(true, null, X.team ? { ts: X.ts.slice(), why: 'sdt' } : { why: 'sdt' });
  X.sd = true; G.wtimer = SD_TIME; G.wstate = 'sd'; emitAll({ t: 'sd' }); feed2('All tied: <b>SUDDEN DEATH</b>. The next point wins');
}
function vsStep(dt) {
  const X = H.vx; if (!X || G.titanMode || H.over) return;
  zoneStep(dt);
  // a team with nobody left in the room forfeits
  if (X.team && H.np > 1 && !H.over) { const n = [0, 0]; for (const id of H.pl.keys()) { const t = teamOf(id); if (t >= 0) n[t]++; } if (!n[0] !== !n[1]) finish(true, null, { wt: n[0] ? 0 : 1, ts: X.ts.slice(), why: 'left' }); }
}
// best first, for the results
function vsOrder(ids) { return G.vs ? ids.sort((a, b) => stat(b).score - stat(a).score || stat(b).kills - stat(a).kills) : ids; }

// ----- the core: a zone on open ground that moves every 90 seconds. A pilot (or a team) alone in it scores a point every 3 seconds; contested, nobody does -----
function zonePts() { return MAP.zones && MAP.zones.length ? MAP.zones : MAP.vsp && MAP.vsp.length ? MAP.vsp : [[0, 0]]; }
function zonePick(not) { const P = zonePts(); if (P.length < 2) return 0; let i = Math.floor(Math.random() * P.length); if (i === not) i = (i + 1 + Math.floor(Math.random() * (P.length - 1))) % P.length; return i; }
function zoneXZ(i) { const P = zonePts(), q = P[clamp(i | 0, 0, P.length - 1)]; return [+q[0] || 0, +q[1] || 0]; }
function zoneStep(dt) {
  const X = H.vx; if (!X.obj) return; let Z = X.zone;
  if (!Z) { const i = zonePick(-1), [x, z] = zoneXZ(i); Z = X.zone = { i, x, z, t: ZONE.move, ni: -1, hold: 0, last: 0, prog: 0, t0: G.t + 5.5 }; }
  if (Z.t0 && G.t >= Z.t0) { Z.t0 = 0; emitAll({ t: 'zone', k: 'new', x: Z.x, z: Z.z }); } // announced once the match banner has gone
  Z.t -= dt;
  if (Z.ni < 0 && Z.t <= ZONE.warn) { Z.ni = zonePick(Z.i); const [x, z] = zoneXZ(Z.ni); emitAll({ t: 'zone', k: 'warn', x, z }); }
  if (Z.t <= 0) { Z.i = Z.ni < 0 ? zonePick(Z.i) : Z.ni; [Z.x, Z.z] = zoneXZ(Z.i); Z.ni = -1; Z.t = ZONE.move; Z.hold = 0; Z.last = 0; Z.prog = 0; emitAll({ t: 'zone', k: 'move', x: Z.x, z: Z.z }); }
  // who stands in it: one side alone holds it (a team is 't0' or 't1', a pilot their id), more than one and it is contested (-1)
  const ins = []; for (const p of H.pl.values()) if (!p.down && Math.hypot(p.x - Z.x, p.z - Z.z) < ZONE.r) ins.push(p);
  const sides = new Set(ins.map(p => X.team ? 't' + teamOf(p.id) : p.id)), hold = sides.size === 1 ? [...sides][0] : sides.size ? -1 : 0;
  Z.hold = hold;
  if (hold && hold !== -1) {
    if (hold !== Z.last) { Z.last = hold; Z.prog = 0; } // a new holder starts their 3 seconds over
    Z.prog += dt;
    if (Z.prog >= ZONE.tick) { Z.prog -= ZONE.tick; const p = ins[X.rr++ % ins.length]; vsAdd(p.id, 1); vsScoreSend(); vsCheckEnd(); } // in a team the point goes to the team, and to each holder in turn
  }
  const [nx, nz] = Z.ni >= 0 ? zoneXZ(Z.ni) : [null, null];
  G.zone = { x: Z.x, z: Z.z, t: Z.t, hold: Z.hold, nx, nz }; // the host's own view; everyone else gets it with the snapshot
}
function vsSnap(m) { const X = H.vx, Z = X && X.zone; if (Z && G.zone) m.vz = [Z.x, Z.z, +Math.max(0, Z.t).toFixed(1), Z.hold, G.zone.nx, G.zone.nz]; return m; }

// ===== every client =====
function vsCleanup() {
  for (const k of ['zone', 'next']) { const g = VSV[k]; if (g) { if (g.parent) g.parent.remove(g); g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); VSV[k] = null; } }
  for (const m of VSV.sh.values()) if (m.parent) m.parent.remove(m); VSV.sh.clear();
  VSV.hud = VSV.card = ''; G.zone = null; G.kd = null; $('tab')._vh = '';
  const b = $('vsb'); if (b) { b.classList.add('hide'); b.innerHTML = ''; } const s = $('vshield'); if (s) s.classList.remove('on');
  document.body.classList.remove('vson'); $('wv').classList.remove('sd');
}
// from the start message: the mode, the teams, the objective and the score limit. Everything is checked: a start message is only as good as its host
function vsStart(m) {
  G.teamMode = m.mode === 'team'; if (G.teamMode) G.vs = true;
  G.teams = Object.create(null); if (G.teamMode) for (const p of m.roster) G.teams[p.id] = m.tms && typeof m.tms === 'object' && m.tms[p.id] === 1 ? 1 : 0;
  const plain = G.vs && !G.titanMode;
  G.obj = plain && m.obj === 'core'; G.lim = plain && SLIMITS.includes(+m.lim) ? +m.lim : 0;
  G.sc = { k: {}, d: {}, st: {}, ts: [0, 0] }; G.zone = null; G.kd = null; G.respT = 0;
}
function vsIntro() {
  const tail = (G.obj ? ' Hold the core for points.' : '') + (G.lim ? ` First to ${G.lim} wins.` : '');
  if (G.teamMode) { const t = teamOf(NET.myId); return ['TEAM SCRAP', `You are ${t >= 0 ? TEAMS[t].name : 'in'}. ${G.vsMin} minutes, no friendly fire.` + tail]; }
  return ['SCRAPYARD', `${G.vsMin} minutes. Most ${G.obj ? 'points' : 'scraps'} wins. Kills drop parts.` + tail];
}
// Team Scrap: each team starts together at its own end. The two ends are the pair of spawn points farthest apart
function vsSpawnStart(m) {
  if (!G.teamMode || !G.me) return; const P = MAP.vsp, t = teamOf(NET.myId); if (!P || P.length < 2 || t < 0) return;
  let a = P[0], b = P[1], bd = -1; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const d = Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]); if (d > bd) { bd = d; a = P[i]; b = P[j]; } }
  const base = t ? b : a, k = Math.max(0, m.roster.filter(p => teamOf(p.id) === t).findIndex(p => p.id === NET.myId)), off = [[0, 0], [7, 0], [-7, 0]][k % 3];
  const [x, z] = pushOut(base[0] + off[0], base[1] + off[1], 2, 0, 5); G.me.x = x; G.me.z = z; G.me.yaw = Math.atan2(x, z);
}
// where to come back: free-for-all as far from everyone as it gets; in teams clear of the enemy first, then near a teammate who is standing
function vsSpawnPick() {
  const P = MAP.vsp; let best = P[0], bs = -1e9;
  for (const sp of P) {
    let de = 1e9, dm = 1e9; for (const v of G.rv.values()) { if (v.dead) continue; const d = Math.hypot(v.x - sp[0], v.z - sp[1]); if (vsMate(v.id)) { if (!v.down) dm = Math.min(dm, d); } else de = Math.min(de, d); }
    const s = G.teamMode ? Math.min(de, 70) - (dm < 1e9 ? Math.max(0, dm - 12) * 0.6 : 0) + rnd(6) : de + rnd(10);
    if (s > bs) { bs = s; best = sp; }
  }
  return best;
}
function vsRespawned(me) { me.shT = performance.now() + SPAWN_SHIELD * 1000; G.kd = null; VSV.card = ''; }
function vsMyShield() { const me = G.me; return !!me && !me.down && me.shT > performance.now(); }
// firing, bashing or throwing drops your spawn shield early
function vsFired() { if (vsMyShield()) { G.me.shT = 0; toHost({ t: 'shoff' }); } }
function vsScore(m) {
  const num = o => { const r = Object.create(null); if (o && typeof o === 'object') for (const k of Object.keys(o).slice(0, 12)) { const v = +o[k]; if (Number.isFinite(v)) r[k] = Math.round(v); } return r; };
  const old = (G.sc && G.sc.st) || {}, n0 = v => Number.isFinite(+v) ? Math.round(+v) : 0;
  G.score = num(m.s); G.sc = { k: num(m.k), d: num(m.d), st: G.titanMode ? {} : num(m.st), ts: Array.isArray(m.ts) ? [n0(m.ts[0]), n0(m.ts[1])] : [0, 0] };
  // a pilot who just reached a 3 streak: everyone is told there is a bounty on them
  for (const id in G.sc.st) {
    if (G.sc.st[id] < BOUNTY_AT || (old[id] | 0) >= BOUNTY_AT || G.mode !== 'game') continue;
    if (id === NET.myId) banner('BOUNTY ON YOU', 'A 3 streak. Scrapping you is worth +2', 2.6);
    else { const v = G.rv.get(id); if (v) banner('BOUNTY: ' + String(v.name).toUpperCase(), vsMate(id) ? 'Your teammate is on a streak. The enemy gets +2 for them' : 'On a 3 streak. Scrap them for +2', 2.6); }
    sfx('alarm', 0.5);
  }
}
function vsMsg(m) {
  const str = (v, n) => String(v == null ? '' : v).slice(0, n);
  if (m.t === 'kd') { G.kd = { by: str(m.by, 14), c: str(m.c, 64), w: str(m.w, 28), hp: clamp(+m.hp || 0, 0, 1) }; VSV.card = ''; if (G.me && G.me.down) vsCardDraw(); }
  else if (m.t === 'sd') { if (G.mode === 'game') { banner('SUDDEN DEATH', 'All tied. The next point wins', 3.2); sfx('alarm'); sfx('wave', 0.8); } }
  else if (m.t === 'zone') {
    const x = +m.x, z = +m.z; if (!G.obj || !Number.isFinite(x) || !Number.isFinite(z) || G.mode !== 'game') return; const w = whereName(x, z);
    if (m.k === 'new') { banner('HOLD THE CORE', `It is ${w}. Stand in the ring alone to score`, 3); sfx('wave', 0.7); }
    else if (m.k === 'warn') { banner('CORE MOVING', `In ${ZONE.warn} seconds: ${w}`, 2.2); sfx('pickup', 0.8); }
    else if (m.k === 'move') { feed(`The <b>core</b> moved: ${esc(w)}`); sfx('wave', 0.5); }
  }
}
// the core as the snapshot carries it: [x, z, seconds until it moves, holder, next x, next z]
function vsZoneSnap(vz) {
  if (!G.obj || !Array.isArray(vz)) { if (!NET.host) G.zone = null; return; }
  const n = v => Number.isFinite(+v) ? +v : 0, h = vz[3];
  G.zone = { x: n(vz[0]), z: n(vz[1]), t: n(vz[2]), hold: h === -1 ? -1 : typeof h === 'string' ? h.slice(0, 64) : 0, nx: vz[4] == null ? null : n(vz[4]), nz: vz[5] == null ? null : n(vz[5]) };
}
// who holds the core, as a color and a name
function zoneHolder(h) {
  if (h === -1) return { css: '#ff3b2f', col: 0xff3b2f, name: 'CONTESTED' };
  if (!h) return { css: '#ffc21a', col: 0xffc21a, name: '' };
  if (G.teamMode) { const t = h === 't1' ? 1 : 0; return { css: TEAMS[t].css, col: TEAMS[t].col, name: TEAMS[t].name, mine: teamOf(NET.myId) === t }; }
  const v = h === NET.myId ? G.me : G.rv.get(h); return { css: v ? paintCss(v.color) : '#ffffff', col: v ? paintOf(v.color) : 0xffffff, name: h === NET.myId ? 'YOU' : v ? v.name : '?', mine: h === NET.myId };
}

// ----- in the world: the core's ring, wall and beam; the ghost ring where it goes next; the shimmer of a spawn shield -----
function zoneMesh(ghost) {
  const g = new THREE.Group(), mats = [];
  const add = (geo, op, k, y, flat) => { const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); m.userData.op = op; m.userData.k = k; mats.push(m); const o = new THREE.Mesh(geo, m); if (flat) o.rotation.x = -Math.PI / 2; o.position.y = y; o.raycast = () => { }; o.castShadow = false; o.receiveShadow = false; o.renderOrder = 3; g.add(o); return o; };
  add(new THREE.RingGeometry(ZONE.r - 0.7, ZONE.r, 72), ghost ? 0.4 : 0.9, 1.8, 0.14, true);
  if (!ghost) {
    add(new THREE.CircleGeometry(ZONE.r - 0.7, 48), 0.1, 1, 0.1, true);
    add(new THREE.RingGeometry(ZONE.r * 0.5 - 0.12, ZONE.r * 0.5, 48), 0.3, 1, 0.12, true);
    add(new THREE.CylinderGeometry(ZONE.r, ZONE.r, 3.2, 72, 1, true), 0.2, 1.2, 1.6);
    add(new THREE.CylinderGeometry(0.3, 0.3, 90, 8, 1, true), 0.55, 1.6, 45);
    add(new THREE.CylinderGeometry(1.3, 1.3, 90, 12, 1, true), 0.1, 1, 45);
    g.userData.gem = add(new THREE.OctahedronGeometry(1.1), 0.9, 1.8, 5.2);
  }
  g.userData.mats = mats; return g;
}
function zoneShow(key, x, z, col, pulse, ghost) {
  let g = VSV[key]; if (!g) { g = VSV[key] = zoneMesh(ghost); R.scene.add(g); }
  g.visible = true; g.position.set(x, groundAt(x, z, 10), z);
  if (g.userData.col !== col) { g.userData.col = col; const c = lin(col); for (const m of g.userData.mats) m.color.copy(c).multiplyScalar(m.userData.k); }
  for (const m of g.userData.mats) m.opacity = m.userData.op * pulse;
  const gem = g.userData.gem; if (gem) { gem.rotation.y = G.t * 1.4; gem.position.y = 5.2 + Math.sin(G.t * 2) * 0.4; }
}
function vsView(dt) {
  const Z = G.vs && G.obj && G.mode === 'game' ? G.zone : null;
  if (Z) {
    zoneShow('zone', Z.x, Z.z, zoneHolder(Z.hold).col, Z.hold === -1 ? 0.65 + 0.35 * Math.sin(G.t * 12) : Z.t < ZONE.warn ? 0.7 + 0.3 * Math.sin(G.t * 6) : 0.88 + 0.12 * Math.sin(G.t * 2.2), false);
    if (Z.nx != null) zoneShow('next', Z.nx, Z.nz, 0xffffff, 0.6 + 0.4 * Math.sin(G.t * 5), true); else if (VSV.next) VSV.next.visible = false;
  } else { if (VSV.zone) VSV.zone.visible = false; if (VSV.next) VSV.next.visible = false; }
  // spawn shields on the other pilots (flag bit 128): a pale shell that turns slowly
  for (const [id, m] of VSV.sh) { const v = G.rv.get(id); if (!v || v.down || !(v.fl & 128)) { if (m.parent) m.parent.remove(m); VSV.sh.delete(id); } }
  if (!G.vs) return;
  for (const v of G.rv.values()) {
    if (v.down || !(v.fl & 128)) continue; let m = VSV.sh.get(v.id);
    if (!m) {
      if (!VSV.shGeo) { VSV.shGeo = new THREE.SphereGeometry(3.7, 14, 9); VSV.shMat = new THREE.MeshBasicMaterial({ color: lin(0x9fe8ff), transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }); VSV.shWire = new THREE.MeshBasicMaterial({ color: lin(0xcff6ff), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending, wireframe: true }); }
      m = new THREE.Group(); for (const M of [VSV.shMat, VSV.shWire]) { const o = new THREE.Mesh(VSV.shGeo, M); o.raycast = () => { }; o.castShadow = false; m.add(o); } m.scale.set(1, 1.2, 1); R.scene.add(m); VSV.sh.set(v.id, m);
    }
    m.position.set(v.x, v.y + 3.3, v.z); m.rotation.y = G.t * 0.9;
  }
  if (VSV.shMat) { VSV.shMat.opacity = 0.14 + 0.07 * Math.sin(G.t * 9); VSV.shWire.opacity = 0.26 + 0.12 * Math.sin(G.t * 7 + 1); }
}
// a pilot's mech in their team's color: a lit band round the chest, a stripe down the back, a bar on each shoulder and a ring at the feet. Their name tag takes the color too
function teamDress(M, t) {
  const T = TEAMS[t]; if (!T || !M || !M.core) return; const gl = glow(T.col), g = new THREE.Group(), cw = M.cfg && M.cfg.core === 'bulwark' ? 3.2 : 2.2;
  g.add(box(cw + 0.14, 0.2, 2.14, gl, 0, 0.98, 0)); g.add(box(0.55, 1.0, 0.1, gl, 0, 0.3, 1.05));
  M.core.add(g); tagMesh(g, 'core'); g.traverse(m => { if (m.isMesh) m.castShadow = false; }); bake(g);
  for (const side of ['la', 'ra']) { const A = M.arms[side]; if (!A) continue; const sp = new THREE.Group(), sx = side === 'la' ? -1 : 1; const b = box(1.0, 0.1, 1.22, gl, sx * 0.08, 1.03, 0); b.rotation.z = -sx * 0.22; b.castShadow = false; sp.add(b); tagMesh(sp, side); A.add(sp); bake(sp); }
  const r = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.08, 6, 36), gl); r.rotation.x = Math.PI / 2; r.position.y = 0.22; r.raycast = () => { }; r.castShadow = false; M.root.add(r);
}
function vsRemote(v, M) { const t = teamOf(v.id); if (t < 0) return; teamDress(M, t); v.tag.style.color = TEAMS[t].css; }
function vsTag(v) { return isBounty(v.id) ? '<em>BOUNTY +2</em>' : ''; }
// compass: the core as a diamond in its holder's color (where it goes next in grey), a bounty as a gold triangle
function vsCompass(mark) {
  if (!G.vs || G.titanMode) return; const Z = G.obj ? G.zone : null;
  if (Z) { if (Z.nx != null) mark(Z.nx, Z.nz, '#9aa0a8', 5, 2); mark(Z.x, Z.z, zoneHolder(Z.hold).css, 7, 2); }
  for (const v of G.rv.values()) if (!v.down && isBounty(v.id)) mark(v.x, v.z, '#ffc21a', 6, 1);
}
// radar (drawn in the turned frame, like the hazards): the core's circle, pinned to the rim when it is far; a gold ring round a bounty
function vsRadar(x, me, sc, W) {
  if (!G.vs || G.titanMode) return; const R2 = W / 2 - 6, Z = G.obj ? G.zone : null;
  const at = (wx, wz) => { let dx = (wx - me.x) * sc, dz = (wz - me.z) * sc; const d = Math.hypot(dx, dz), far = d > R2; if (far) { dx *= R2 / d; dz *= R2 / d; } return [dx, dz, far]; };
  const ring = (wx, wz, col, a) => { const [dx, dz, far] = at(wx, wz); x.globalAlpha = a; x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 2.5; x.beginPath(); if (far) { x.arc(dx, dz, 4.5, 0, 7); x.fill(); } else { x.arc(dx, dz, Math.max(5, ZONE.r * sc), 0, 7); x.stroke(); x.globalAlpha = a * 0.22; x.fill(); } x.globalAlpha = 1; };
  if (Z) { if (Z.nx != null) ring(Z.nx, Z.nz, '#9aa0a8', 0.7); ring(Z.x, Z.z, zoneHolder(Z.hold).css, 1); }
  for (const v of G.rv.values()) if (!v.down && isBounty(v.id)) { const [dx, dz, far] = at(v.x, v.z); x.strokeStyle = '#ffc21a'; x.lineWidth = 2; x.beginPath(); x.arc(dx, dz, far ? 4 : 7, 0, 7); x.stroke(); }
}

// ----- HUD: the clock, the live scoreboard (teams: two bars; free-for-all: the top 3 and you), the core line and the notes -----
function vsHud() {
  const me = G.me, sc = G.score || {}, S = G.sc || { k: {}, d: {}, st: {}, ts: [0, 0] }, sd = G.wstate === 'sd', tl = Math.max(0, G.wtimer | 0);
  $('wv').textContent = (sd ? 'SUDDEN DEATH' : G.titanMode ? 'TITAN' : G.teamMode ? 'TEAM SCRAP' : 'SCRAPYARD') + ` · ${Math.floor(tl / 60)}:${String(tl % 60).padStart(2, '0')}`; $('wv').classList.toggle('sd', sd);
  const B = $('vsb'), n = id => sc[id] | 0, shield = vsMyShield(); $('vshield').classList.toggle('on', shield);
  if (!$('tab').classList.contains('hide')) vsCrewTable(); // the crew list stays live while it is held open
  if (me.down) vsCardDraw();
  if (G.titanMode) { // the Titan keeps its one line
    let lead = null; for (const id in sc) if (!lead || sc[id] > lead[1]) lead = [id, sc[id]];
    const ln = lead ? (lead[0] === NET.myId ? 'You' : (G.rv.get(lead[0]) || {}).name || '?') : '-';
    $('ws').textContent = `You ${n(NET.myId)} · Leader: ${ln} ${lead ? lead[1] : 0}`; B.classList.add('hide'); return;
  }
  $('ws').textContent = ''; document.body.classList.add('vson');
  let h = '';
  if (G.teamMode) {
    const ts = S.ts, my = teamOf(NET.myId), cap = G.lim || Math.max(10, ts[0], ts[1]), w = v => clamp(v / cap * 100, 0, 100).toFixed(0);
    const side = t => `<span class="tn" style="color:${TEAMS[t].css}">${TEAMS[t].name}${my === t ? '<small>YOU</small>' : ''}</span>`;
    h += `<div class="tsb">${side(0)}<b>${ts[0]}</b><i class="bar"><u style="width:${w(ts[0])}%;background:${TEAMS[0].css}"></u></i><em>${G.lim || 'VS'}</em><i class="bar r"><u style="width:${w(ts[1])}%;background:${TEAMS[1].css}"></u></i><b>${ts[1]}</b>${side(1)}</div>`;
  } else {
    const ids = [NET.myId, ...G.rv.keys()].sort((a, b) => n(b) - n(a)), show = ids.slice(0, 3); if (!show.includes(NET.myId)) show.push(NET.myId);
    h += `<div class="fsb">${show.map((id, i) => { const v = id === NET.myId ? me : G.rv.get(id); return `<div class="r${id === NET.myId ? ' me' : ''}"><span>${ids.indexOf(id) + 1}</span><i style="background:${paintCss(v.color)}"></i><span class="n">${id === NET.myId ? 'You' : esc(v.name)}${isBounty(id) ? '<s>+2</s>' : ''}</span><b>${n(id)}${!i && G.lim ? `<small>/${G.lim}</small>` : ''}</b></div>`; }).join('')}</div>`; // the leader's row carries the score limit
  }
  const Z = G.obj ? G.zone : null;
  if (Z) {
    const Hh = zoneHolder(Z.hold), inZ = !me.down && Math.hypot(me.x - Z.x, me.z - Z.z) < ZONE.r;
    const who = Z.hold === -1 ? `<b style="color:${Hh.css}">CONTESTED</b>` : Z.hold ? `<b style="color:${Hh.css}">${esc(Hh.name)}</b> ${Hh.name === 'YOU' ? 'hold' : 'holds'} it` : 'nobody in it';
    h += `<div class="ob${Z.t <= ZONE.warn ? ' wn' : ''}${inZ ? ' in' : ''}"><i style="background:${Hh.css}"></i>CORE · ${who} · moves in ${vsClock(Z.t)}</div>`;
  }
  if (shield) h += `<div class="nt sh">SPAWN SHIELD ${((me.shT - performance.now()) / 1000).toFixed(1)}s · firing drops it</div>`;
  else if (isBounty(NET.myId)) h += '<div class="nt bt">BOUNTY ON YOU · worth +2 to whoever scraps you</div>';
  if (VSV.hud !== h) { B.innerHTML = h; VSV.hud = h; } B.classList.remove('hide');
  B.classList.toggle('bn', +$('banner').style.opacity > 0.5); // on a short screen the core line and the notes step aside while a banner is up (shell.html)
}
// the crew list in versus: best first (by team in Team Scrap), with points, scraps and downs
function vsCrewTable() {
  const me = G.me, sc = G.score || {}, S = G.sc || { k: {}, d: {} }, hid = NET.host ? NET.myId : 'h' + NET.code, P = G.pings || {}, n = (o, id) => (o && o[id]) | 0;
  const rows = [[me.name, me, NET.myId]].concat([...G.rv.values()].map(v => [v.name, v, v.id]));
  rows.sort((a, b) => (G.teamMode ? teamOf(a[2]) - teamOf(b[2]) : 0) || n(sc, b[2]) - n(sc, a[2]) || n(S.k, b[2]) - n(S.k, a[2]));
  const ping = id => { if (!NET.online) return '<td class="pg">solo</td>'; if (id === hid) return '<td class="pg"><span class="hst">HOST</span></td>'; const v = +P[id]; return Number.isFinite(v) && v >= 0 ? `<td class="pg ${v < 90 ? 'ok' : v < 180 ? 'mid' : 'bad'}">${Math.round(v)} ms</td>` : '<td class="pg">--</td>'; };
  let h = '<table><tr><th>Pilot</th><th>Ping</th><th>Score</th><th>Scraps</th><th>Downs</th><th>Status</th><th>Left</th><th>Right</th></tr>', lt = -2;
  for (const [nm, v, id] of rows) {
    const i = v.info || v, t = teamOf(id), c = vsCol(Object.assign({ id }, { color: v.color }));
    if (G.teamMode && t !== lt) { lt = t; if (t >= 0) h += `<tr class="tmh"><td colspan="8" style="color:${TEAMS[t].css}">${TEAMS[t].name} · ${(S.ts || [0, 0])[t] | 0}</td></tr>`; }
    h += `<tr><td style="color:${c}"><i style="background:${c}"></i>${esc(nm)}${id === NET.myId ? ' (you)' : ''}${isBounty(id) ? ' <span class="hst">BOUNTY</span>' : ''}</td>${ping(id)}<td><b>${n(sc, id)}</b></td><td>${n(S.k, id)}</td><td>${n(S.d, id)}</td><td>${v.down ? 'SCRAPPED' : 'OK'}</td><td>${esc(partName('la', i.la))}</td><td>${esc(partName('ra', i.ra))}</td></tr>`;
  }
  h += '</table>'; const T = $('tab'); if (T._vh !== h) { T.innerHTML = h; T._vh = h; }
}
// while you wait to come back: who scrapped you, with what, how much core they had left, and the countdown
function vsDownCard(sec) { G.respT = performance.now() + sec * 1000; VSV.card = ''; vsCardDraw(); }
function vsCardDraw() {
  const k = G.kd, left = Math.max(0, Math.ceil(((G.respT || 0) - performance.now()) / 1000)); let h;
  if (k && k.by) { const v = G.rv.get(k.c), pc = Math.round(k.hp * 100); h = `<div class="kdc"><div class="k1">SCRAPPED BY</div><div class="k2" style="color:${v ? vsCol(v) : '#fff'}">${esc(k.by)}</div><div class="k3">${esc(k.w || 'Scrap')}</div><div class="k4"><span>Their core</span><i><u style="width:${pc}%"></u></i><b>${pc}%</b></div>`; }
  else h = `<div class="kdc"><div class="k1">SCRAPPED</div>${k ? `<div class="k3">${/Compactor|Molten Pit|Fire|falling|flying/.test(k.w) ? esc(k.w) + '. ' : ''}Nobody takes the point</div>` : ''}`; // until the host's card arrives (a moment), just the countdown
  h += `<div class="k5">Rebuilding your mech · back in <b>${left}</b></div></div>`;
  if (VSV.card !== h) { VSV.card = h; $('downed').firstChild.innerHTML = h; }
}

// ----- results -----
function vsOverSub(m) {
  const min = G.vsMin || 20, why = m.why;
  if (why === 'lim') return `First to ${+m.lim || G.lim} points.`;
  if (why === 'sd') return 'Tied on time, then won in sudden death.';
  if (why === 'sdt') return 'Still tied after two minutes of sudden death.';
  if (why === 'left') return 'The other team left the yard.';
  if (why === 'time') return `Ahead on points when the ${min} minutes ran out.`;
  return m.winner ? `Most scraps when the ${min} minutes ran out.` : `Tied on scraps when the ${min} minutes ran out.`;
}
// the versus scoreboard, best first: points, scraps and downs, then the rest. In Team Scrap the two totals sit on top and every row wears its team's color
function vsOverTable(m, rows, ids, mi, show, pc) {
  const num = v => Number.isFinite(+v) ? Math.round(+v) : 0, ts = Array.isArray(m.ts) ? [num(m.ts[0]), num(m.ts[1])] : null;
  const cols = [[6, 'Score'], [1, 'Scraps'], [5, 'Downs'], [2, 'Damage'], [3, 'Thrown'], [4, 'Parts']];
  const head = ts ? `<div class="ovt"><b style="color:${TEAMS[0].css}">${TEAMS[0].name} ${ts[0]}</b><span>:</span><b style="color:${TEAMS[1].css}">${ts[1]} ${TEAMS[1].name}</b></div>` : '';
  return head + `<table class="otab"><tr><th>Pilot</th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr>${rows.map((r, i) => {
    const t = teamOk(r[7]) ? r[7] : -1, c = t >= 0 ? TEAMS[t].css : pc(i), best = k => k !== 5 && rows.length > 1 && num(r[k]) > 0 && rows.every(q => num(q[k]) <= num(r[k]));
    return `<tr class="${ids[i] === NET.myId ? 'me' : ''}" style="--pc:${c}"><td>${i + 1}. ${esc(r[0])}${ids[i] === NET.myId ? ' <small style="color:var(--dim)">(you)</small>' : ''}${t >= 0 ? ` <small style="color:${c}">${TEAMS[t].name}</small>` : ''}${i === mi && show ? '<span class="crown">MVP</span>' : ''}</td>${cols.map(([k]) => `<td class="${best(k) ? 'top' : ''}">${num(r[k])}</td>`).join('')}</tr>`;
  }).join('')}</table>`;
}

// ----- lobby: the two team columns, and the versus options (objective, score limit) -----
function vsLobbyNote(mode, o) { if (mode !== 'vs' && mode !== 'team') return ''; return (o.obj === 'core' ? ' Hold the core: stand alone in the glowing ring for a point every 3 seconds. It moves every 90.' : '') + (o.lim ? ` First to ${o.lim} points wins.` : ''); }
function vsLobby(RO, mode) {
  const box = $('lteams'); box.classList.toggle('hide', mode !== 'team'); if (mode !== 'team') return;
  const tms = G.lobbyTms && typeof G.lobbyTms === 'object' ? G.lobbyTms : {}, of = id => tms[id] === 1 ? 1 : 0, my = of(NET.myId), cnt = [0, 0]; for (const p of RO) cnt[of(p.id)]++;
  const stuck = RO.length > 1 && cnt[my] <= 1; // the last pilot of a team stays: no empty teams
  box.innerHTML = [0, 1].map(t => `<div class="tc" style="--tc:${TEAMS[t].css}"><h3>${TEAMS[t].name}<small>${cnt[t]}</small></h3><ul>${RO.filter(p => of(p.id) === t).map(p => `<li class="${p.id === NET.myId ? 'me' : ''}">${esc(p.name)}${p.id === NET.myId ? ' (you)' : ''}</li>`).join('') || '<li class="no">Nobody yet</li>'}</ul>${t !== my ? `<button data-team="${t}"${stuck ? ' disabled title="Your team needs you: it would be empty"' : ''}>Join ${TEAMS[t].name}</button>` : ''}</div>`).join('');
}
function vsSyncOpts(o, mode) {
  for (const [id, k] of [['oObj', 'obj'], ['oLim', 'lim']]) { $(id).value = String(o[k]); $(id).disabled = !NET.host; }
  const plain = mode === 'vs' || mode === 'team'; $('lobj').classList.toggle('hide', !plain); $('llim').classList.toggle('hide', !plain);
}
function vsWireLobby(fill) {
  fill('oObj', VOBJS); fill('oLim', SLIMITS.map(v => [v, v ? 'First to ' + v : 'Off']));
  for (const [id, k] of [['oObj', 'obj'], ['oLim', 'lim']]) $(id).addEventListener('change', e => {
    if (!NET.host) return syncOpts();
    const o = myOpts(); o[k] = k === 'lim' ? +e.target.value : e.target.value; CFG.lopts = cleanOpts(o); saveCfg(); syncOpts();
    if (G.mode === 'lobby') lobbyOptChanged(k === 'obj' ? 'Objective: ' + VOBJS.find(v => v[0] === CFG.lopts.obj)[1] : 'Score limit: ' + (CFG.lopts.lim ? 'first to ' + CFG.lopts.lim : 'off'));
  });
  $('lteams').addEventListener('click', e => { const b = e.target.closest('button[data-team]'); if (b && !b.disabled && G.mode === 'lobby') toHost({ t: 'team', v: +b.dataset.team }); });
}
