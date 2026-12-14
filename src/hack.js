// ---------- three twists: a hacked crewmate (Waves), the magnet storm (a Waves event, and in Scrapyard and Team Scrap), Frankenmech wrecks (Scrapyard and Team Scrap) ----------
// The host decides all of it and checks every message a peer sends; the clients draw it. host.js, game.js, ui.js and touch.js call in here by name.
// HACK: from wave `at`, every `every` waves, one pilot's mech is hijacked: `warn` seconds of warning, then it stands `s` times as tall behind a shield of
//   sh0 per crewmate, +shW a wave past `at`. Crew hits drain it (the vent `vent` times as much, splash and thrown junk `soft` times what hurts a pilot);
//   its hits on the crew land at `toCrew` times the raw damage. An escort of 2 + one per two crewmates drops in beside it.
const HACK = { at: 8, every: 10, warn: 4, s: 1.8, sh0: 4000, shW: 0.06, toCrew: 0.63, vent: 1.5, soft: 2.5, maxHit: 300, esc: ['gunner', 'bruiser', 'gunner', 'lancer'] };
// MAG: `warn` seconds of siren and beam, `pull` seconds of junk dragged into a ball `ballC` m up, then it bursts. Pilots within `reach` m are pulled
//   at up to `pullV` m/s, within `push` m of the burst knocked back. In versus the first storm comes `vsFirst` seconds in, then every `vsEvery`
const MAG = { warn: 5, pull: 5, fly: 9, reach: 25, pullV: 7, push: 20, ballC: 11, shock: 12, vsFirst: [130, 170], vsEvery: [220, 260] };
// FRANK: a scrapped pilot's wreck stays `ttl` seconds; its scorer alone may rip it for `dibs`; a rip is a `hold` second hold within `reach` m (the host allows `hostReach`)
const FRANK = { ttl: 20, dibs: 4, hold: 1.2, reach: 5, hostReach: 7, max: 8 };
WEVENTS.magnet = ['MAGNET STORM', 'Every loose car in the yard is about to fly. Watch for the beam'];
WEVENTS.hack = ['SIGNAL BREACH', 'Something is reaching into one of your mechs'];
// the lobby's mode lines: a scrap leaves a wreck to rip the arms off (Frankenmech)
MODES.vs[1] = 'Versus: free-for-all for 20 minutes. Most scraps wins. A scrapped mech\'s wreck stays 20 s: rip its arms off and use them.';
MODES.team[1] = 'Team Scrap: EMBER against VOLT for 20 minutes. No friendly fire. The team with the most points wins. Rip the arms off enemy wrecks.';
const HKV = { mk: null, fx: null, cls: false, arcT: 0, humT: 0, dustT: 0, pull: null, save: null };

// ===== everyone: who is hacked, who may hurt whom =====
// G.hk = { id, st: 'warn' | 'on', f: shield left 0..1, n: name } on every page (the host too), from the 'hk' messages and the snapshot
function hackOn() { return !G.vs && !!G.hk && G.hk.st === 'on'; }
function hackIs(id) { return hackOn() && G.hk.id === id; }
const hackPilot = id => typeof id === 'string' && id !== 'e' && id !== 'hz';
// the one pairing that may hurt each other in Waves: the hacked pilot and one of the crew
function hackPair(a, b) { return hackOn() && a !== b && hackPilot(a) && hackPilot(b) && (a === G.hk.id) !== (b === G.hk.id); }
// how much bigger a mech stands: the Titan, a hacked mech
function bigS(id) { return G.titanMode && G.titan === id ? TITAN_S : hackIs(id) ? HACK.s : 1; }
// a pilot this page may shoot at: a rival in versus, the hacked mech (or, for the hacked pilot, the crew) in Waves
function pvpFoe(id) { return G.vs ? !vsMate(id) : hackPair(NET.myId, id); }

// ===== the host =====
function hackHostStart() { H.hk = null; H.hkLast = null; H.mg = null; H.mgW = 0; H.mgD = undefined; H.mgEarly = 0; H.mgE = 0; H.mgT = rnd(...MAG.vsFirst); H.fw = new Map(); H.fwId = 1; H.fwReq = new Map(); H.fs = new Map(); G.hk = null; }
function hackStep(dt) { if (H.over) return; hackHostStep(dt); magnetHostStep(dt); frankHostStep(dt); }
function hackHold() { return !!H.hk; } // the wave is not clear while a hack is on (or about to be)
// what a peer sends that this file handles, and what a hacked pilot may not do: bolt on parts, reboot the crew, crack an airdrop
function hackMsg(from, m) {
  if (!m || typeof m !== 'object') return false;
  if (m.t === 'rip0' || m.t === 'rip') { frankMsg(from, m); return true; }
  return hackIs(from) && (m.t === 'scav' || m.t === 'rev' || m.t === 'open');
}
// a wave starts: is it a hack wave? Two or more pilots standing, and never the same pilot twice in a row when there is a choice
function hackWave() {
  if (G.vs || H.hk || G.wave < HACK.at || (G.wave - HACK.at) % HACK.every) return;
  const live = [...H.pl.values()].filter(p => !p.down); if (live.length < 2) return;
  const pool = live.filter(p => p.id !== H.hkLast), v = pick(pool.length ? pool : live), crew = Math.max(1, H.pl.size - 1);
  const sh = Math.round(HACK.sh0 * crew * (1 + HACK.shW * (G.wave - HACK.at)));
  H.hk = { id: v.id, st: 'warn', t: HACK.warn, sh, max: sh, crew, sent: 0 }; H.hkLast = v.id;
  G.wev = 'hack'; H.q = []; // the hack and its escort are the whole wave
}
function hackHostStep(dt) {
  const K = H.hk; if (!K) return; const p = H.pl.get(K.id);
  if (!p || G.vs) return hackGone(K);
  const crew = [...H.pl.values()].filter(q => q.id !== K.id);
  if (K.st === 'warn') {
    if (!K.sent) { K.sent = 1; emitAll({ t: 'hk', k: 'warn', id: K.id, n: String(p.name || ''), d: HACK.warn }); feed2(`<b>SIGNAL BREACH</b>: something is in <b>${esc(p.name)}</b>'s mech`); }
    K.t -= dt; if (K.t > 0) return;
    if (p.down || !crew.some(q => !q.down)) return hackGone(K); // nobody left to hunt (or the victim went down first): a normal wave
    K.st = 'on'; emitAll({ t: 'hk', k: 'on', id: K.id, n: String(p.name || '') });
    const n = Math.min(HACK.esc.length, 2 + Math.floor(crew.length / 2));
    for (let i = 0; i < n; i++) { const a = i / n * 6.283 + rnd(0.6), t = HACK.esc[i]; spawnEnemy(t + eliteRoll(t, G.wave), [p.x + Math.cos(a) * 10, p.z + Math.sin(a) * 10]); }
    feed2(`<b>${esc(p.name)}</b> is HACKED. Drain the shield to get them back`);
    return;
  }
  if (p.down || !crew.length) return hackEnd(false);
}
// the hacked pilot left (or the hack never took): the wave goes on as a normal one
function hackGone(K) {
  H.hk = null; G.wev = null; emitAll({ t: 'hk', k: 'gone', id: K.id });
  if (G.wstate === 'fight' && !G.vs) H.q.push(...diffList(waveList(G.wave, H.np, null)));
}
// shield damage from a crewmate (by): at zero the hack breaks
function hackShield(by, a) {
  const K = H.hk; if (!K || K.st !== 'on' || !(a > 0)) return;
  K.sh -= a; stat(by).dmg += a; if (K.sh <= 0) hackEnd(true, by);
}
// the hack ends: broken by the crew (a boss-sized loot burst where the mech stands), or called off. Every page puts the pilot back
function hackEnd(broken, by) {
  const K = H.hk; if (!K) return; H.hk = null; const p = H.pl.get(K.id), b = H.pl.get(by);
  emitAll({ t: 'hk', k: 'end', id: K.id, by: b ? b.id : '', b: broken ? 1 : 0 });
  if (!p) return;
  if (broken) {
    emitAll({ t: 'boom', x: p.x, y: p.y + 4, z: p.z, s: 1.3 });
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4, x = p.x + Math.cos(a) * 5, z = p.z + Math.sin(a) * 5; if (i < 2) spawnPickup(i ? pick(['legs', 'core']) : 'arm', null, x, z, 0, { kit: 'mk' }); else if (i === 2) modDrop(x, z); else elitePart(...pick([['arm', 'rail'], ['arm', 'rockets'], ['legs', 'tread'], ['core', 'bulwark']]), x, z); }
    fieldWeapon(p.x + rnd(-2, 2), p.z + rnd(-2, 2), 'The broken hack left a');
    feed2(b ? `<b>${esc(b.name)}</b> broke the hack. <b>${esc(p.name)}</b> is back` : `The hack on <b>${esc(p.name)}</b> broke`);
  } else feed2(`The hack on <b>${esc(p.name)}</b> fizzled out`);
}
// a hit from one pilot on another in Waves: only the hacked pilot and the crew, and the host sizes it
function hackHit(from, vid, zone, dmg, w) {
  const q = H.pl.get(vid), s = H.pl.get(from); if (!q || !s || q.down || s.down || !hackPair(from, vid) || !(dmg > 0)) return;
  dmg = Math.min(+dmg, HACK.maxHit); zone = ['core', 'la', 'ra', 'legs', 'vent'].includes(zone) ? zone : 'core';
  if (vid === G.hk.id) return hackShield(from, dmg * (zone === 'vent' ? HACK.vent : 1));
  const a = dmg * HACK.toCrew; stat(from).hdmg += a; q.lastW = String(w || '').slice(0, 28);
  hurtPlayer(q, a, zone === 'vent' ? 'core' : zone, s.x, s.z);
}
// hurtPlayer asks first: everything that would hurt the hacked pilot goes into the shield instead (and only the crew's share counts); what the hacked pilot does to the crew is counted for the results
function hackHurt(p, a) {
  if (!hackOn()) return false;
  const by = p.lastBy;
  if (p.id !== G.hk.id) { if (by === G.hk.id) { stat(by).hdmg += a; p.lastBy = null; } return false; }
  p.lastBy = null; if (hackPair(by, p.id) && H.pl.has(by)) hackShield(by, a * HACK.soft);
  return true;
}
// a flying prop's hit on a pilot: 1 for an enemy's throw and anything in versus; in Waves only between the hacked pilot and the crew, and storm junk at 0.4
function propPk(P, p) { if (P.by === 'e' || G.vs) return 1; if (P.mgB) return 0.4; return hackPair(P.by, p.id) ? 1 : 0; }
function hackSnap(m) { const K = H.hk; if (K) m.hk = [K.id, K.st === 'on' ? 1 : 0, +clamp(K.sh / K.max, 0, 1).toFixed(3)]; return m; }

// ----- the magnet storm (host) -----
function magnetEarly() { if (H.mgEarly || Math.random() >= 0.4) return false; H.mgEarly = 1; H.evLast = 'magnet'; return true; }
// open ground for the storm: a versus zone or a loot spot, clear of walls and hazards and at least 14 m from every pilot; in Waves about 35 m from the crew
function magnetSpot() {
  const pl = [...H.pl.values()].filter(p => !p.down), pts = (MAP.zones || []).map(q => [q[0], q[1]]); for (let i = 0; i < 8; i++) pts.push(lootSpot());
  let best = null, bs = -1e9;
  for (const [x0, z0] of pts) {
    const [x, z, hit] = pushOut(+x0, +z0, 5, 0, 14); if (hit || hazardZone(x, z, 6) || Math.abs(x) > ARENA - 12 || Math.abs(z) > ARENA - 12) continue;
    const dm = pl.length ? Math.min(...pl.map(p => Math.hypot(p.x - x, p.z - z))) : 40; if (dm < 14) continue;
    const s = G.vs ? rnd(10) : -Math.abs(dm - 35) + rnd(6); if (s > bs) { bs = s; best = [x, z]; }
  }
  return best || lootSpot();
}
function magnetStart(x, z) {
  if (H.mg || H.over) return false; if (x === undefined) [x, z] = magnetSpot();
  H.mg = { st: 'warn', t: MAG.warn, x, z, ids: [] };
  emitAll({ t: 'mg', k: 'warn', x: +x.toFixed(1), z: +z.toFixed(1), d: MAG.warn, w: whereName(x, z) }); return true;
}
// what the storm takes: every loose prop on the map. Not held (by a pilot, an enemy or the crane), not pillars or stacked blocks, not an airdrop still falling, not a tank venting
const magnetOk = P => !P.held && P.type !== 'pillar' && P.type !== 'block' && (P.type !== 'drop' || P.rest) && !(P.vent > 0);
function magnetHostStep(dt) {
  let S = H.mg;
  if (!S) {
    if (G.vs) { if (G.titanMode) return; H.mgE += dt; if (H.mgE >= H.mgT) { H.mgT = H.mgE + rnd(...MAG.vsEvery); magnetStart(); } }
    else if (G.wev === 'magnet' && G.wstate === 'fight' && H.mgW !== G.wave) { H.mgD = (H.mgD ?? rnd(8, 12)) - dt; if (H.mgD <= 0) { H.mgW = G.wave; H.mgD = undefined; magnetStart(); } }
    return;
  }
  S.t -= dt;
  if (S.st === 'warn') { if (S.t <= 0) magnetPull(S); return; }
  if (S.st === 'pull') {
    S.ft = (S.ft || 0) - dt; if (S.ft <= 0) { S.ft = 0.2; emitAll({ t: 'mgf', k: 'pull', x: +S.x.toFixed(1), z: +S.z.toFixed(1), r: MAG.reach, v: +(MAG.pullV * (0.4 + 0.6 * clamp(1 - S.t / MAG.pull, 0, 1))).toFixed(2) }); }
    if (S.t <= 0) magnetBurst(S); return;
  }
  // flying: junk that came to rest is plain junk again; anything that slipped out of the yard or under the ground is put back
  let left = 0;
  for (const id of S.ids) { const P = H.pr.get(id); if (!P || !P.mgB) continue; if (P.rest || P.held) { P.mgB = 0; continue; } left++; const L = ARENA - 1 - PROPS[P.type].r; if (Math.abs(P.x) > L || Math.abs(P.z) > L) { P.x = clamp(P.x, -L, L); P.z = clamp(P.z, -L, L); P.vx *= -0.3; P.vz *= -0.3; } if (P.y < 0) { P.y = groundAt(P.x, P.z, 0.5); P.vy = Math.max(0, P.vy); } }
  if (S.t <= 0 || !left) { for (const id of S.ids) { const P = H.pr.get(id); if (P) P.mgB = 0; } H.mg = null; emitAll({ t: 'mg', k: 'end' }); }
}
// the pull: every loose prop gets a place in the ball (a shell of points 3.5 to 6.3 m round a center `ballC` up), nearest first
function magnetPull(S) {
  S.st = 'pull'; S.t = MAG.pull; const L = [...H.pr.values()].filter(magnetOk), n = L.length;
  L.sort((a, b) => Math.hypot(a.x - S.x, a.z - S.z) - Math.hypot(b.x - S.x, b.z - S.z));
  L.forEach((P, i) => {
    const ph = Math.acos(1 - 2 * (i + 0.5) / Math.max(1, n)), R = 3.5 + (i % 3) * 1.4;
    Object.assign(P, { mg: 1, rest: false, fall: 0, by: null, mgB: 0, burn: P.burn, mgA: Math.atan2(P.z - S.z, P.x - S.x), mgR0: Math.hypot(P.x - S.x, P.z - S.z), mgY0: P.y, mgRb: Math.max(1.2, R * Math.sin(ph)), mgH: MAG.ballC + R * Math.cos(ph), mgPh: ph, mgS: rnd(0.8, 1.25), wx: rnd(-4, 4), wz: rnd(-4, 4), dirty: true });
  });
  S.ids = L.map(P => P.id); S.gy = groundAt(S.x, S.z, 30);
  emitAll({ t: 'mg', k: 'pull', d: MAG.pull, n });
}
// one caught prop, once a step (propsStep hands it over): it lifts, arcs over what is in the way and swirls into the ball, spinning faster as it closes
function magnetProp(P, dt) {
  const S = H.mg; if (!S || S.st !== 'pull' || P.held) { P.mg = 0; P.rest = false; return; }
  const u = clamp(1 - S.t / MAG.pull, 0, 1), e = u * u * (3 - 2 * u), lift = smooth01(u * 2.2);
  const r = lerp(P.mgR0, P.mgRb, e); P.mgA += dt * (2 + 20 * e) * P.mgS / Math.max(r, 3);
  const ty = lerp(P.mgY0, S.gy + P.mgH, lift) + Math.sin(Math.PI * e) * Math.min(14, P.mgR0 * 0.15), tx = S.x + Math.cos(P.mgA) * r, tz = S.z + Math.sin(P.mgA) * r, k = Math.min(1, dt * 5);
  const ox = P.x, oy = P.y, oz = P.z; P.x += (tx - P.x) * k; P.y += (ty - P.y) * k; P.z += (tz - P.z) * k;
  P.vx = (P.x - ox) / Math.max(dt, 1e-3); P.vy = (P.y - oy) / Math.max(dt, 1e-3); P.vz = (P.z - oz) / Math.max(dt, 1e-3);
  P.rx += P.wx * dt * (0.4 + e); P.rz += P.wz * dt * (0.4 + e); P.ry += dt * 2.5 * e; P.dirty = true;
}
// the burst: the ball flies apart as thrown junk (the normal flying-prop code does the damage), a shock wave hits what stands under it, pilots near it are thrown back
function magnetBurst(S) {
  const y0 = S.gy + MAG.ballC;
  for (const id of S.ids) {
    const P = H.pr.get(id); if (!P || !P.mg) continue; P.mg = 0;
    const sp = rnd(24, 34) * clamp(1.4 / Math.sqrt(PROPS[P.type].mass), 0.8, 1.25), a = P.mgA + rnd(-0.15, 0.15);
    Object.assign(P, { vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 3 + Math.cos(P.mgPh) * 7, by: 'hz', mgB: 1, hitP: null, hitE: null, fall: 0, rest: false, wx: rnd(-8, 8), wz: rnd(-8, 8), dirty: true });
  }
  for (const E of [...H.en.values()]) { const d = Math.hypot(E.x - S.x, E.z - S.z); if (d < MAG.shock + E.s) { damageEnemy(E, 'core', 30 + 90 * (1 - d / (MAG.shock + E.s)), 'hz', 'Magnet storm'); if (H.en.has(E.id)) { const a = Math.atan2(E.x - S.x, E.z - S.z); E.kx += Math.sin(a) * 20 / E.s; E.kz += Math.cos(a) * 20 / E.s; } } }
  wreckBlast(S.x, S.gy + 3, S.z, 10, 150, 'hz');
  emitAll({ t: 'mg', k: 'burst', x: +S.x.toFixed(1), z: +S.z.toFixed(1), y: +y0.toFixed(1) });
  emitAll({ t: 'mgf', k: 'push', x: +S.x.toFixed(1), z: +S.z.toFixed(1), r: MAG.push, v: 22 });
  S.st = 'fly'; S.t = MAG.fly;
}

// ----- Frankenmech wrecks (host) -----
// the victim's arms as their client reports them going down: [part, attached, shots]. Each is checked against what the host knows: a super weapon must be one the 'down' message drops, anything else the part the host has on that arm
function frankWreck(p, sup, fw, kk) {
  if (H.fs) H.fs.delete(p.id); // a scrapped pilot's stolen arms are gone with the rest of them
  if (!G.vs || G.titanMode || !H.fw || !Array.isArray(fw)) return null;
  const left = Array.isArray(sup) ? sup.filter(s => Array.isArray(s) && isSup(s[0]) && s[1] > 0).map(s => [s[0], Math.min(s[1] | 0, PARTS.arm[s[0]].ammo)]) : [], arms = [];
  ['la', 'ra'].forEach((side, i) => {
    const r = Array.isArray(fw[i]) ? fw[i] : null; if (!r || !r[1] || !hasOwn(PARTS.arm, r[0])) return; const part = r[0];
    if (isSup(part)) { const j = left.findIndex(s => s[0] === part); if (j < 0) return; arms.push({ side, part, up: null, ammo: left[j][1] }); left.splice(j, 1); return; }
    if (part !== p[side]) return; const u = (p.up || {})[side];
    arms.push({ side, part, up: u && (u.t > 0 || (u.m && u.m.length)) ? { t: u.t | 0, m: (u.m || []).slice() } : null, ammo: 0 });
  });
  if (!arms.length) return null;
  const sc = A => A.ammo ? 1e4 + A.ammo : (A.up ? A.up.t * 3 + A.up.m.length : 0) * 1000 + armStat(A.part, A.up).dps;
  arms.sort((a, b) => sc(b) - sc(a)); // the better arm comes off first
  if (H.fw.size >= FRANK.max) { const o = [...H.fw.values()][0]; H.fw.delete(o.id); emitAll({ t: 'fw', k: 'del', w: o.id }); }
  const W = { id: H.fwId++, vid: p.id, name: String(p.name || ''), x: p.x, z: p.z, yaw: +p.yaw || 0, t: FRANK.ttl, kid: kk ? kk.id : '', dib: kk ? FRANK.dibs : 0, arms, n: 0 };
  H.fw.set(W.id, W);
  emitAll({ t: 'fw', k: 'add', w: W.id, id: p.id, n: W.name, x: +W.x.toFixed(2), z: +W.z.toFixed(2), yaw: +W.yaw.toFixed(2), kid: W.kid, dib: W.dib, a: arms.map(A => [A.side, A.part, A.up ? A.up.t : 0, A.up ? A.up.m : [], A.ammo]) });
  return { sup: left };
}
function frankHostStep(dt) {
  if (!H.fw || !H.fw.size) return;
  for (const W of [...H.fw.values()]) { W.t -= dt; W.dib -= dt; if (W.t <= 0) { H.fw.delete(W.id); emitAll({ t: 'fw', k: 'del', w: W.id }); } }
  for (const [id, R] of H.fwReq) if (!H.fw.has(R.w) || !H.pl.has(id)) H.fwReq.delete(id); // one hold a pilot at most; a slow page may take a while to finish it
}
// why this pilot may not rip this wreck now, or ''
function frankNo(W, p) {
  if (!G.vs || G.titanMode) return 'Not in this mode'; if (p.down) return 'You are scrapped';
  if (p.id === W.vid) return 'That is your own wreck'; if (G.teamMode && ally(p.id, W.vid)) return "That is a teammate's wreck";
  if (W.n >= W.arms.length) return 'Nothing left on it';
  if (Math.hypot(p.x - W.x, p.z - W.z) > FRANK.hostReach) return 'Too far away';
  if (W.dib > 0 && W.kid && p.id !== W.kid) { const k = H.pl.get(W.kid); return (k ? k.name : 'The scorer') + ' has dibs'; }
  return '';
}
// 'rip0' starts the hold, 'rip' finishes it: the same wreck, the same arm still next, the hold long enough, and everything checked again
function frankMsg(from, m) {
  const say = x => from === NET.myId ? onClient(x) : toOne(from, x), W = H.fw && H.fw.get(m.w), p = H.pl.get(from), no = why => { H.fwReq.delete(from); say({ t: 'fw', k: 'no', w: Number.isInteger(m.w) ? m.w : 0, why }); };
  if (!W || !p) return no('That wreck is gone');
  const why = frankNo(W, p); if (why) return no(why);
  if (m.t === 'rip0') { H.fwReq.set(from, { w: W.id, n: W.n, at: performance.now() }); return; }
  const R = H.fwReq.get(from), slot = m.slot === 'la' || m.slot === 'ra' ? m.slot : null; H.fwReq.delete(from);
  if (!slot) return no('Pick one of your arms');
  if (!R || R.w !== W.id || R.n !== W.n || performance.now() - R.at < FRANK.hold * 1000 - 250) return no('Hold on to rip it off');
  const A = W.arms[W.n++]; p[slot] = A.part; p.up = p.up || {}; if (A.up) p.up[slot] = { t: A.up.t, m: A.up.m.slice() }; else delete p.up[slot];
  H.fs.set(from, Object.assign(H.fs.get(from) || {}, { [slot]: { part: A.part, from: W.name } })); stat(from).swaps++;
  emitAll({ t: 'fw', k: 'rip', w: W.id, side: A.side, by: from, slot, part: A.part, mk: A.up ? A.up.t : 0, mods: A.up ? A.up.m : [], ammo: A.ammo, vn: W.name });
  feed2(`<b>${esc(p.name)}</b> ripped the <b>${esc(upName('arm', A.part, A.up))}</b> off <b>${esc(W.name)}</b>`);
}
// the kill feed's weapon: 'stolen Rail Laser' when the scorer used an arm ripped off someone
function frankW(k, w) {
  const f = H.fs && H.fs.get(k.id); w = String(w || '');
  if (f) for (const s of ['la', 'ra']) { const e = f[s], P = e && PARTS.arm[e.part]; if (P && k[s] === e.part && P.name === w) return 'stolen ' + esc(w); }
  return esc(w || 'scrap');
}

// ===== every client =====
function hackCleanup() {
  G.hk = null; G.mg = null; HKV.pull = null; HKV.save = null; magnetMarker(false);
  if (G.fwv) for (const W of G.fwv.values()) frankDrop(W); G.fwv = new Map(); G.fwPick = null;
  for (const v of G.rv.values()) hackDress(v, false);
  if (HKV.cls) { document.body.classList.remove('hacked'); HKV.cls = false; }
  const b = $('boss'); if (b) b.classList.remove('hk');
}
function hackClient(m) {
  if (G.mode !== 'game' || !G.me) return;
  if (m.t === 'hk') return hackMsgClient(m);
  if (m.t === 'mg') return magnetMsg(m);
  if (m.t === 'mgf') return magnetForce(m);
  if (m.t === 'fw') return frankClient(m);
}
function hackMsgClient(m) {
  const me = G.me, id = typeof m.id === 'string' ? m.id.slice(0, 64) : '', mine = id === NET.myId, v = G.rv.get(id), nm = mine ? 'YOU' : v ? v.name : String(m.n || '?').slice(0, 14);
  if (!id || G.vs) return;
  if (m.k === 'warn') {
    G.hk = { id, st: 'warn', f: 1, n: nm }; sfx('alarm'); foeSfx('event');
    if (mine) banner('SIGNAL BREACH', `Your mech is being hijacked. In ${HACK.warn} seconds you hunt your crew`, 3.6);
    else banner('SIGNAL BREACH', `${nm}'s mech is being hijacked. Get ready`, 3.6);
  } else if (m.k === 'on') {
    G.hk = { id, st: 'on', f: 1, n: nm };
    if (mine) { HKV.save = { la: me.la, ra: me.ra, legs: me.legs, core: me.core, up: JSON.parse(JSON.stringify(me.up || {})), sup: me.sup ? JSON.parse(JSON.stringify(me.sup)) : null }; banner('YOU ARE HACKED', 'You are the boss now. Hunt your crew down', 3.4); sfx('ult'); FX.shake = Math.max(FX.shake, 0.8); }
    else { banner('HACKED: ' + String(nm).toUpperCase(), 'Drain the red shield to break the hack. Their shots hurt you now', 3.4); sfx('alarm'); if (v) { flash(v.x, v.y + 5, v.z, 8, 0.4, 0xff1a3a); sparks(v.x, v.y + 5, v.z, 30, 12, [1, 0.15, 0.25]); } }
    sfxAt('supon', v ? v.x : me.x, v ? v.z : me.z, 1.2);
  } else if (m.k === 'end' || m.k === 'gone') {
    const was = G.hk && G.hk.id === id; G.hk = null; if (v) hackDress(v, false);
    if (mine && HKV.save) { // back to the mech you had, fully repaired
      const S = HKV.save; HKV.save = null; me.la = S.la; me.ra = S.ra; me.legs = S.legs; me.core = S.core; me.up = S.up; if (S.sup) me.sup = S.sup;
      me.max = maxHp(me); me.hp = Object.assign({}, me.max); me.heat = 0; me.lock = 0; buildFpArms(); sendInfo();
    }
    if (m.k === 'gone' || !was) return;
    if (mine) { banner(m.b ? 'HACK BROKEN' : 'HACK OVER', 'You are back with your crew. Fully repaired', 2.6); sfx('boot'); }
    else { const b = m.by === NET.myId ? 'You' : (G.rv.get(m.by) || {}).name; banner(m.b ? 'HACK BROKEN' : 'HACK OVER', `${nm} is back with the crew${m.b ? '. Grab the loot' : ''}${b && m.b ? ` · ${b} broke it` : ''}`, 2.6); sfx('pickup'); }
    const x = v ? v.x : me.x, z = v ? v.z : me.z, y = v ? v.y : me.y; flash(x, y + 4, z, 10, 0.5, 0xffffff); sparks(x, y + 4, z, 40, 14, [1, 0.3, 0.4]); sfxAt('supoff', x, z, 1.4);
  }
}
// the snapshot: the shield left (and the state, if a message was missed)
function hackApplySnap(m) {
  const k = m.hk; if (!Array.isArray(k) || typeof k[0] !== 'string' || G.vs) return;
  const st = k[1] === 1 ? 'on' : 'warn', f = clamp(+k[2] || 0, 0, 1);
  if (G.hk && G.hk.id === k[0]) { G.hk.f = f; if (G.hk.st === 'warn' && st === 'on' && !NET.host) hackMsgClient({ k: 'on', id: k[0] }); }
}
// a hacked crewmate as the crew sees them: a red glitching shell, a lit band and a ring, all twitching
const HKG = { shell: null };
function hackDress(v, on) {
  const M = v.M; if (!M) return;
  if (!on) { if (v.hkD) { for (const o of v.hkD) { if (o.parent) o.parent.remove(o); if (o.geometry && o.geometry !== HKG.shell) o.geometry.dispose(); } v.hkD = null; v.hkM = null; } return; }
  if (v.hkM === M) return; if (v.hkD) hackDress(v, false);
  if (!HKG.shell) { HKG.shell = new THREE.SphereGeometry(3.1, 12, 8); HKG.wire = new THREE.MeshBasicMaterial({ color: lin(0xff2048), transparent: true, opacity: 0.45, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending }); HKG.fill = new THREE.MeshBasicMaterial({ color: lin(0xff0a30), transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }); }
  const gl = glow(0xff1a40), sh = new THREE.Mesh(HKG.shell, HKG.wire), sf = new THREE.Mesh(HKG.shell, HKG.fill); for (const s of [sh, sf]) { s.position.y = 3.2; s.scale.set(1, 1.3, 1); s.raycast = () => { }; s.castShadow = false; M.root.add(s); }
  const band = box((M.cfg && M.cfg.core === 'bulwark' ? 2.6 : 2.2) + 0.16, 0.22, 2.16, gl, 0, 0.98, 0); band.castShadow = false; band.raycast = () => { }; M.core.add(band);
  const eye = box(1.2, 0.16, 0.08, gl, 0, 0.72, -1.12); eye.castShadow = false; eye.raycast = () => { }; M.core.add(eye);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.1, 6, 36), gl); ring.rotation.x = Math.PI / 2; ring.position.y = 0.25; ring.raycast = () => { }; ring.castShadow = false; M.root.add(ring);
  v.hkD = [sh, sf, band, eye, ring]; v.hkM = M; v.hkSh = sh; v.hkSf = sf;
}
function hackTag(v) { return hackIs(v.id) ? '<em style="color:#ff3a5a">HACKED · shoot to break it</em>' : ''; }
function hackCol(v) { return hackIs(v.id) || (!G.vs && G.hk && G.hk.id === v.id && G.hk.st === 'warn' && (G.t * 6 | 0) % 2) ? '#ff2a4a' : vsCol(v); }
// the boss bar: the hacked mech's shield for the crew; your own for the hacked pilot
function hackBarHud(boss) {
  const B = $('boss'), on = !!G.hk && !G.vs && G.mode === 'game'; B.classList.toggle('hk', on); if (!on) return;
  const mine = G.hk.id === NET.myId, v = G.rv.get(G.hk.id), nm = mine ? 'YOU' : String(v ? v.name : G.hk.n || '?').toUpperCase();
  B.classList.remove('hide');
  B.firstChild.textContent = G.hk.st === 'on' ? (mine ? 'HACKED: YOU · HUNT YOUR CREW' : `HACKED: ${nm} · BREAK THE SHIELD`) : `SIGNAL BREACH: ${nm}`;
  $('bossbar').style.width = (G.hk.st === 'on' ? G.hk.f : 1) * 100 + '%';
}
// a hacked mech can lift and throw junk, nothing else
function hackFind(me) {
  if (me.held) return { kind: 'throw' };
  const reach = 3.2 * PARTS.core[me.core].grab * HACK.s; let best = null, bd = 99;
  for (const P of G.pv.values()) {
    if (P.held || !PROPS[P.type].grab) continue; const dx = P.x - me.x, dz = P.z - me.z, d = Math.hypot(dx, dz) - PROPS[P.type].r; if (d > reach) continue;
    if ((dx * -Math.sin(me.yaw) + dz * -Math.cos(me.yaw)) / (Math.hypot(dx, dz) || 1) < 0.4) continue; if (d < bd) { bd = d; best = { kind: 'grab', id: P.id, type: P.type }; }
  }
  return best;
}

// ----- the magnet storm (every client) -----
function magnetMsg(m) {
  const me = G.me;
  if (m.k === 'warn') {
    const x = +m.x, z = +m.z; if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    G.mg = { x, z, st: 'warn', t: G.t, y: groundAt(x, z, 30) }; magnetMarker(true);
    const w = String(m.w || '').slice(0, 40); banner('MAGNET STORM', `${w ? w[0].toUpperCase() + w.slice(1) : 'Nearby'}: every loose car is about to fly. Get clear of the beam`, 3);
    feed(`<b>MAGNET STORM</b> ${esc(w)}`); magnetSiren(Math.hypot(x - me.x, z - me.z));
  } else if (m.k === 'pull') { if (G.mg) { G.mg.st = 'pull'; G.mg.t = G.t; } sfxAt('supchg', G.mg ? G.mg.x : me.x, G.mg ? G.mg.z : me.z, 1.5); }
  else if (m.k === 'burst') {
    const x = +m.x, z = +m.z, y = +m.y || 11; if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (G.mg) G.mg.st = 'fly'; magnetMarker(false);
    explosion(x, y, z, 2.4); flash(x, y, z, 16, 0.5, 0x9fe0ff); sparks(x, y, z, 70, 26, [0.6, 0.85, 1]); shockRing(x, groundAt(x, z, 30), z, 26);
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283; dust(x + Math.cos(a) * 7, z + Math.sin(a) * 7, 3, 3); }
    const d = Math.hypot(x - me.x, z - me.z); FX.shake = Math.max(FX.shake, 1.8 / (1 + d / 22)); sfxAt('jcan', x, z, 1.6); sfxAt('boom', x, z, 1.6);
  } else if (m.k === 'end') G.mg = null;
}
// the host's pull and push: clients own their mechs, so each moves itself
function magnetForce(m) {
  const x = +m.x, z = +m.z, r = clamp(+m.r || 0, 0, 40), v = clamp(+m.v || 0, 0, 30); if (!Number.isFinite(x) || !Number.isFinite(z)) return;
  if (m.k === 'pull') { HKV.pull = { x, z, r, v, until: G.t + 0.35 }; return; }
  const me = G.me; if (m.k !== 'push' || me.down) return; const dx = me.x - x, dz = me.z - z, d = Math.hypot(dx, dz) || 1; if (d > r) return;
  const k = v * (1 - d / r) + 4; me.vx += dx / d * k; me.vz += dz / d * k; me.vy = Math.max(me.vy, 6); me.ground = false;
}
function magnetSiren(d) {
  if (!AU.ctx) return; const v = 1 / (1 + d / 60), t = AU.ctx.currentTime;
  for (let i = 0; i < 7; i++) { tone(t + i * 0.7, 0.35, 'sawtooth', 480, 1150, 0.07 * v, 0.03); tone(t + i * 0.7 + 0.35, 0.35, 'sawtooth', 1150, 480, 0.07 * v, 0.03); }
}
// the storm's marker: a ring on the ground, a tall beam and a halo where the ball will form
function magnetMarker(on) {
  if (!on) { if (HKV.mk) { R.scene.remove(HKV.mk); HKV.mk.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); HKV.mk = null; } return; }
  magnetMarker(false); const g = new THREE.Group(), add = (geo, col, op, y, flat) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.userData.op = op; if (flat) m.rotation.x = -Math.PI / 2; m.position.y = y; m.raycast = () => { }; m.castShadow = false; m.renderOrder = 3; g.add(m); return m; };
  add(new THREE.RingGeometry(5.4, 6, 48), 0x8fe0ff, 0.9, 0.15, true); add(new THREE.CircleGeometry(5.4, 40), 0x8fe0ff, 0.12, 0.12, true);
  add(new THREE.CylinderGeometry(0.35, 0.35, 90, 8, 1, true), 0xcff4ff, 0.7, 45); add(new THREE.CylinderGeometry(1.6, 1.6, 90, 12, 1, true), 0x6fc8ff, 0.12, 45);
  g.userData.ring = add(new THREE.TorusGeometry(7.5, 0.12, 6, 48), 0x9fe8ff, 0.7, MAG.ballC, false); g.userData.ring.rotation.x = Math.PI / 2;
  g.position.set(G.mg.x, G.mg.y, G.mg.z); R.scene.add(g); HKV.mk = g;
}
function magnetView(dt) {
  const S = G.mg, me = G.me; if (!S) return;
  if (HKV.mk) { const k = S.st === 'warn' ? 0.55 + 0.45 * Math.abs(Math.sin(G.t * 7)) : 1; HKV.mk.traverse(o => { if (o.isMesh) o.material.opacity = o.userData.op * k; }); const r = HKV.mk.userData.ring; r.rotation.z += dt * (S.st === 'pull' ? 6 : 1.5); r.scale.setScalar(S.st === 'pull' ? 1 - 0.35 * clamp((G.t - S.t) / MAG.pull, 0, 1) : 1); }
  if (S.st !== 'pull') return;
  const u = clamp((G.t - S.t) / MAG.pull, 0, 1), cy = S.y + MAG.ballC, d = Math.hypot(S.x - me.x, S.z - me.z);
  // arcs from the heart of the ball to the junk in it, sparks where they land, dust whipped up under it, a hum that climbs (all on a budget)
  if ((HKV.arcT -= dt) <= 0) {
    HKV.arcT = 0.06; const near = []; for (const P of G.pv.values()) if (P.y > S.y + 3 && Math.hypot(P.x - S.x, P.z - S.z) < 16) { near.push(P); if (near.length > 30) break; }
    for (let i = 0; i < 2 && near.length; i++) { const P = pick(near), mx = (S.x + P.x) / 2 + rnd(-1.5, 1.5), my = (cy + P.y) / 2 + rnd(-1.5, 1.5), mz = (S.z + P.z) / 2 + rnd(-1.5, 1.5); tracer(S.x, cy, S.z, mx, my, mz, 0xbfeaff, 0.07, 0.08); tracer(mx, my, mz, P.x, P.y + 0.8, P.z, 0x8fd4ff, 0.06, 0.08); if (Math.random() < 0.5) sparks(P.x, P.y + 0.8, P.z, 3, 5, [0.6, 0.85, 1]); }
    if (Math.random() < 0.25) flash(S.x, cy, S.z, 6 + 6 * u, 0.08, 0x9fe0ff);
  }
  if ((HKV.dustT -= dt) <= 0) { HKV.dustT = 0.12; const a = rnd(6.283), r = rnd(2, 9); dust(S.x + Math.cos(a) * r, S.z + Math.sin(a) * r, 2, 2.5); }
  if ((HKV.humT -= dt) <= 0 && AU.ctx) { HKV.humT = 0.45; const v = 1 / (1 + d / 35), t = AU.ctx.currentTime; tone(t, 0.5, 'sawtooth', 50 + 70 * u, 60 + 90 * u, 0.09 * v, 0.05); nz(t, 0.3, 'highpass', 3500, 1, 0.12 * v * (0.4 + u)); }
  if (d < MAG.reach) FX.shake = Math.max(FX.shake, 0.12 + 0.25 * u * (1 - d / MAG.reach));
}
// the pull on your own mech while the host keeps sending it
function magnetPullMe(dt) {
  const P = HKV.pull, me = G.me; if (!P || G.t > P.until || me.down || me.dead) return;
  const dx = P.x - me.x, dz = P.z - me.z, d = Math.hypot(dx, dz); if (d > P.r || d < 2.5) return;
  const sp = P.v * (0.35 + 0.65 * (1 - d / P.r)); me.x += dx / d * sp * dt; me.z += dz / d * sp * dt; [me.x, me.z] = pushOut(me.x, me.z, 1.4, me.y, 4.5);
}
function hackCompass(mark) { const S = G.mg; if (S && (S.st === 'warn' || S.st === 'pull')) mark(S.x, S.z, '#8fe0ff', 7, 2); }

// ----- Frankenmech wrecks (every client) -----
// what is on each arm as you go down, before super weapons come off: [part, still attached, shots left]
function frankArms() {
  const me = G.me; if (!G.vs || G.titanMode || !me) return undefined;
  return ['la', 'ra'].map(s => { const S = supOf(s); return [me[s] || '', me[s] && me.hp[s] > 0 ? 1 : 0, S ? S.ammo : 0]; });
}
function frankClient(m) {
  const me = G.me; G.fwv = G.fwv || new Map(); const w = m.w | 0;
  if (m.k === 'add') {
    const x = +m.x, z = +m.z; if (!Number.isFinite(x) || !Number.isFinite(z) || !Array.isArray(m.a)) return;
    const arms = m.a.slice(0, 2).filter(a => Array.isArray(a) && (a[0] === 'la' || a[0] === 'ra') && hasOwn(PARTS.arm, a[1])).map(a => ({ side: a[0], part: a[1], up: !isSup(a[1]) && (a[2] > 0 || (Array.isArray(a[3]) && a[3].length)) ? upsOf({ [a[0]]: { t: a[2] | 0, m: Array.isArray(a[3]) ? a[3] : [] } }, { [a[0]]: a[1] })[a[0]] || null : null, ammo: isSup(a[1]) ? clamp(a[4] | 0, 0, PARTS.arm[a[1]].ammo) : 0, gone: false }));
    if (!arms.length) return; const vid = String(m.id || '').slice(0, 64), I = vid === NET.myId ? me : G.rv.get(vid) ? G.rv.get(vid).info : null;
    const W = { w, vid, name: String(m.n || '?').slice(0, 14), x, z, yaw: +m.yaw || 0, kid: String(m.kid || '').slice(0, 64), dibT: G.t + clamp(+m.dib || 0, 0, FRANK.dibs), arms, t0: G.t };
    if (G.fwv.has(w)) frankDrop(G.fwv.get(w)); G.fwv.set(w, W); frankModel(W, I); if (vid === NET.myId) me.fwd = true;
  } else if (m.k === 'del') { const W = G.fwv.get(w); if (W) { frankDrop(W); smoke(W.x, 1, W.z, 8, 1.5, 0.2, 2); G.fwv.delete(w); } }
  else if (m.k === 'rip') {
    const W = G.fwv.get(w), A = W && W.arms.find(a => a.side === m.side && !a.gone);
    if (A) { A.gone = true; const g = W.M && W.M.arms[A.side]; if (g && g.visible) { const p = new THREE.Vector3(); g.getWorldPosition(p); g.visible = false; const c = g.clone(); c.visible = true; debris(p.x, p.y, p.z, 0, 1, rnd(-4, 4), 8, rnd(-4, 4), c); sparks(p.x, p.y, p.z, 30, 11); sfxAt('smash', p.x, p.z, 1.2); } }
    if (G.fwPick && G.fwPick.w === w) G.fwPick = null; if (G.hold && G.hold.kind === 'rip' && G.hold.id === w) G.hold = null;
    if (m.by === NET.myId && hasOwn(PARTS.arm, m.part) && (m.slot === 'la' || m.slot === 'ra')) {
      const up = !isSup(m.part) && (m.mk > 0 || (Array.isArray(m.mods) && m.mods.length)) ? upsOf({ [m.slot]: { t: m.mk | 0, m: m.mods || [] } }, { [m.slot]: m.part })[m.slot] : null;
      applyPart(m.slot, m.part, isSup(m.part) ? +m.ammo || 0 : 0, up); const vn = String(m.vn || '?').slice(0, 14);
      me.frm = me.frm || {}; me.frm[m.slot] = { part: m.part, n: vn };
      banner('RIPPED OFF ' + vn.toUpperCase(), `${upName('arm', m.part, up)} on your ${m.slot === 'la' ? 'left' : 'right'} arm${isSup(m.part) ? ` · ${(supOf(m.slot) || {}).ammo || m.ammo} shots` : ''}`, 2); sfx('supon', 0.6); FX.shake = Math.max(FX.shake, 0.5);
    }
  } else if (m.k === 'no') { if (G.hold && G.hold.kind === 'rip') G.hold = null; banner('', String(m.why || 'Cannot rip that').slice(0, 60), 1.2); sfx('clank', 0.4); }
}
// the wreck: the victim's mech on its back where it fell, with only the arms still on it, a ring and a short beam so it can be found, and smoke
function frankModel(W, I) {
  I = I || { legs: 'strider', core: 'reactor' }; const cfg = Object.assign({ legs: I.legs, core: I.core }, lookCfg(I)); for (const s of ['la', 'ra']) { const A = W.arms.find(a => a.side === s); cfg[s] = A ? A.part : null; }
  try { cfg.legs = PARTS.legs[cfg.legs] ? cfg.legs : 'strider'; cfg.core = PARTS.core[cfg.core] ? cfg.core : 'reactor'; W.M = buildMech(cfg); } catch (e) { W.M = null; return; }
  const M = W.M; for (const A of W.arms) if (A.up) upMarks(M.arms[A.side], A.up, 'arm');
  const gy = groundAt(W.x, W.z, 30); M.root.rotation.order = 'YXZ'; M.root.rotation.set(1.32, W.yaw, 0); M.root.position.set(W.x, gy + 1.0, W.z);
  M.root.traverse(o => { o.raycast = () => { }; }); R.scene.add(M.root);
  const g = new THREE.Group(), gl = glow(0xffa21a); g.position.set(W.x, gy, W.z);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.09, 6, 40), gl); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2; g.add(ring);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 7, 6, 1, true), gl); beam.position.y = 3.5; g.add(beam);
  g.traverse(o => { o.raycast = () => { }; o.castShadow = false; }); R.scene.add(g); W.g = g; W.ring = ring;
}
function frankDrop(W) { if (W.M) { disposeMech(W.M); W.M = null; } if (W.g) { R.scene.remove(W.g); W.g.traverse(o => { if (o.isMesh) o.geometry.dispose(); }); W.g = null; } }
// the wreck in reach with an arm left on it: never your own, never a teammate's
function frankNear(me) {
  if (!G.vs || G.titanMode || !G.fwv || !G.fwv.size) return null;
  let best = null, bd = FRANK.reach;
  for (const W of G.fwv.values()) { if (W.vid === NET.myId || (G.teamMode && vsMate(W.vid)) || !W.arms.some(a => !a.gone)) continue; const d = Math.hypot(W.x - me.x, W.z - me.z); if (d < bd) { bd = d; best = W; } }
  if (!best) return null;
  const A = best.arms.find(a => !a.gone), dl = best.kid && best.kid !== NET.myId ? Math.ceil(best.dibT - G.t) : 0, k = dl > 0 ? (G.rv.get(best.kid) || {}).name || 'The scorer' : '';
  const slot = G.fwPick && G.fwPick.w === best.w ? G.fwPick.side : armForPart();
  return { kind: 'rip', id: best.w, W: best, A, slot2: slot, no: dl > 0 ? `${k} has dibs for ${dl}s` : '' };
}
function frankText(it) {
  const me = G.me, A = it.A, W = it.W, slot = it.slot2, P = PARTS.arm[A.part], col = isSup(A.part) ? supCss(A.part) : A.up ? hexCss(TIERS[clamp(A.up.t, 0, MAXTIER)].col) : '#ffb35a';
  const nm = `<b style="color:${col}">${esc(upName('arm', A.part, A.up))}</b>`;
  if (it.no) return `Rip ${nm} off <b>${esc(W.name)}</b> <small>· ${esc(it.no)}</small>`;
  const cur = me[slot], lost = !cur || !(me.hp[slot] > 0);
  // on a touch screen the Use and Swap buttons sit beside the prompt: it stays short enough to keep clear of them
  let h = `Hold ${keyGlyph('use')} · Rip ${nm} off <b>${esc(W.name)}</b> → ${SLOTNAME[slot]}` + (TOUCH.act ? '' : ` <small>(${lost ? 'empty arm' : 'replaces ' + esc(upName('arm', cur, (me.up || {})[slot]))})</small> · ${keyGlyph('swap')} other arm`);
  const ms = A.up && A.up.m.length ? ' · ' + A.up.m.map(k => MODS[k].name).join(' · ') : '';
  h += `<span class="sub"><span class="tg">STOLEN ARM</span> · ${esc(partFx('arm', A.part))}${esc(ms)}${A.ammo ? ` · <b>${A.ammo}/${P.ammo} shots</b>` : ''}</span>`;
  return h;
}
function frankHold(it) { if (it.no || !it.A) { sfx('clank', 0.3); return null; } toHost({ t: 'rip0', w: it.id }); return { kind: 'rip', id: it.id, slot: it.slot2, t: 0, need: FRANK.hold }; }
function frankDone(h) { toHost({ t: 'rip', w: h.id, slot: h.slot }); }
function frankSwap() { const it = G.hint; if (!it || it.no) return; const side = it.slot2 === 'la' ? 'ra' : 'la'; G.fwPick = { w: it.id, side }; it.slot2 = side; if (G.hold && G.hold.kind === 'rip' && G.hold.id === it.id) G.hold.slot = side; sfx('clank', 0.5); }
// back in after leaving a wreck: the garage loadout, as picked before the match
function frankRespawn(me) {
  if (!me.fwd) return; me.fwd = false; const g = partsOf(myInfo(), false);
  for (const s of ['la', 'ra', 'legs', 'core']) me[s] = g[s]; me.up = {}; me.frm = null; me.max = maxHp(me); me.hp = Object.assign({}, me.max); buildFpArms(); sendInfo();
}
// the HUD's weapon label: where a stolen arm came from
function frankLbl(s) { const me = G.me, f = me && me.frm && me.frm[s]; return f && f.part === me[s] ? ` · <span style="color:#ffb35a">from ${esc(f.n)}</span>` : ''; }
function frankView(dt) {
  const me = G.me; if (me.down && me.frm) me.frm = null; // scrapped: the stolen arms are gone
  if (!G.fwv) return;
  for (const W of G.fwv.values()) {
    if (W.ring) { const dib = W.kid && W.kid !== NET.myId && G.t < W.dibT, k = 1 + Math.sin(G.t * (dib ? 3 : 6)) * 0.08; W.ring.scale.set(k, k, 1); }
    if (W.M && Math.random() < dt * 8) { W.M.core.getWorldPosition(FXV); emit(1, FXV.x + rnd(-1, 1), FXV.y + 0.5, FXV.z + rnd(-1, 1), rnd(-0.3, 0.3), rnd(1.5, 2.5), rnd(-0.3, 0.3), 0.12, 0.11, 0.1, rnd(1.2, 2), -0.5, 0.5, 1.6); if (Math.random() < 0.2) sparks(FXV.x, FXV.y, FXV.z, 4, 5); }
  }
  // ripping: clanks and sparks from the wreck while the hold lasts
  const h = G.hold; if (h && h.kind === 'rip') { const W = G.fwv.get(h.id); FX.shake = Math.max(FX.shake, 0.14); if ((h.c = (h.c || 0) - dt) <= 0 && W) { h.c = 0.22; sfx('clank', 0.8); sparks(W.x + rnd(-1.5, 1.5), groundAt(W.x, W.z, 30) + 1.5, W.z + rnd(-1.5, 1.5), 8, 6); } }
}

// ----- once a frame on every page -----
function hackView(dt) {
  const me = G.me; if (!me) return;
  const hk = G.mode === 'game' && hackIs(NET.myId); if (hk !== HKV.cls) { HKV.cls = hk; document.body.classList.toggle('hacked', hk); if (hk && !$('hkfx')) { const e = document.createElement('div'); e.id = 'hkfx'; $('hud').insertBefore(e, $('hud').firstChild); } }
  for (const v of G.rv.values()) {
    const on = hackIs(v.id); if (on) hackDress(v, true); else if (v.hkD) hackDress(v, false);
    if (!on || !v.hkSh) continue;
    // the glitch: the shell twitches and blinks, the mech jerks sideways now and then, red sparks fly
    const gl = Math.random() < 0.12; v.hkSh.position.x = gl ? rnd(-0.5, 0.5) : 0; v.hkSh.visible = !(gl && Math.random() < 0.5); v.hkSf.material.opacity = 0.08 + 0.06 * Math.abs(Math.sin(G.t * 9));
    v.hkSh.rotation.y += dt * 1.6; if (gl) v.M.root.position.x += rnd(-0.25, 0.25);
    if (Math.random() < dt * 6) sparks(v.x + rnd(-2, 2), v.y + rnd(3, 8), v.z + rnd(-2, 2), 4, 6, [1, 0.12, 0.25]);
  }
  magnetView(dt); magnetPullMe(dt); frankView(dt);
}
// the look: the boss bar in hack red, the hacked pilot's screen tinted and twitching
(function hackCss() {
  const s = document.createElement('style');
  s.textContent = '#boss.hk{color:#ff6a85;top:106px}#boss.hk .bar{border-color:#7a1030;background:#1e0410}#boss.hk .bar i{background:linear-gradient(90deg,#ff1a4a,#ff7ab0)}'
    + '#hkfx{position:absolute;inset:0;pointer-events:none;opacity:0;transition:opacity .6s;box-shadow:inset 0 0 160px 46px #ff0a3acc;background:repeating-linear-gradient(0deg,#ff10400f 0 2px,#0000 2px 5px)}'
    + 'body.hacked #hkfx{opacity:1;animation:hkg 2.6s steps(1) infinite}@keyframes hkg{0%{transform:none}90%{transform:translateX(4px)}92%{transform:translateX(-5px)}94%{transform:none}97%{transform:translateY(2px)}}'
    + '@media (prefers-reduced-motion:reduce){body.hacked #hkfx{animation:none}}';
  document.head.appendChild(s);
})();
