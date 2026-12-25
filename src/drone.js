// ---------- drone.js: the repair drone ----------
// Co-op waves: a pilot scrapped for good while the crew still stands flies a small repair drone instead of only watching.
// Move and aim fly it, jump or boost lifts, bash sinks; fire 1 holds a repair beam on a crewmate (or slowly reboots a downed one who still has their reboot),
// fire 2 marks the enemy under the crosshair for everyone (+15% damage from the crew). The camera key still gives the free camera.
// The host owns each drone's hull, charge and beam (H.dr); the pilot's client owns where it flies (the 'ds' message), like a mech.
// Everyone sees the drones through the snapshot's dr field: [id, x, y, z, yaw, hull %, beam target, charge %, seconds to rebuild].
const RD = { HP: 50, SPD: 15, VSP: 9, R: 0.7, RANGE: 14, HEAL: 0.04, CEIL: 30, SPAWN: 3, REBUILD: 12, MARK: 6, MARKCD: 5, MARKK: 1.15, REV: 5, DRAIN: 1 / 7, FILL: 1 / 5, MCOL: '#ff4fd8' };
// this client: its own drone (L), every drone as the last snapshot had it (S), their views (V), and the HUD bits
const RDL = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, beam: 0, sendT: 0, mkT: -99, mkL: false, rev: 0, revId: 0, hull: -1, roll: 0 };
const RDS = new Map(), RDV = new Map();
let RDG = null; // shared geometry for every drone: [body, frame, glow]

// ===== host =====
function rdMap() { return H.dr || (H.dr = new Map()); }
const rdLive = d => d && d.hp > 0;
function rdHostStep(dt) {
  if (G.vs || H.over) return; const D = rdMap(); H.rdT = (H.rdT || 0) + dt;
  // a new drone: scrapped for good, in a crew of two or more, with someone still standing. It launches a few seconds later above the wreck
  if (H.pl.size > 1 && [...H.pl.values()].some(q => !q.down)) for (const p of H.pl.values()) if (p.down === 2 && !p.king && !D.has(p.id)) D.set(p.id, { id: p.id, x: p.x, y: p.y + 5, z: p.z, yaw: p.yaw || 0, pitch: 0, hp: 0, rb: RD.SPAWN, beam: 0, on: 0, chg: 1, idle: 9, empty: false, fixT: 0, revId: 0, rev: 0, mkT: 0 });
  for (const d of [...D.values()]) {
    const p = H.pl.get(d.id); if (!p || p.down !== 2) { D.delete(d.id); continue; }
    if (!rdLive(d)) { d.rb -= dt; d.on = 0; if (d.rb <= 0) rdLaunch(d, p); continue; }
    let T = d.beam ? H.pl.get(d.beam) : null;
    if (T && (T.down === 2 || T.king || hackIs(T.id) || T.id === d.id || Math.hypot(T.x - d.x, T.y + 2.5 - d.y, T.z - d.z) > RD.RANGE + 2)) T = null;
    if (T && !d.empty) {
      if (d.on !== T.id) { d.fixT = 0; } d.on = T.id; d.idle = 0; d.chg -= dt * RD.DRAIN; if (d.chg <= 0) { d.chg = 0; d.empty = true; }
      if (T.down === 1) { if (d.revId !== T.id) { d.revId = T.id; d.rev = 0; } d.rev += dt; if (d.rev >= RD.REV) { d.rev = 0; d.revId = 0; hostMsg(d.id, { t: 'rev', id: T.id }); stat(d.id).drev = (stat(d.id).drev || 0) + 1; } }
      else { d.revId = 0; d.rev = 0; d.fixT += dt; while (d.fixT >= 0.25) { d.fixT -= 0.25; toOne(T.id, { t: 'dfx', to: T.id, f: RD.HEAL * 0.25, by: d.id }); if (!(T.hpf >= 0.995)) stat(d.id).dfix = (stat(d.id).dfix || 0) + RD.HEAL * 25; } }
    } else { // reboot progress fades slowly, so a beam that runs dry can pick up where it left off
      d.on = 0; d.rev = Math.max(0, d.rev - dt * 0.25); d.idle += dt; if (d.idle > 0.8) d.chg = Math.min(1, d.chg + dt * RD.FILL); if (d.chg >= 0.3) d.empty = false; }
  }
  // enemy flyers now and then take a shot at a drone near them; everything else leaves drones alone
  if (D.size) for (const E of H.en.values()) {
    if (!E.def.fly || !E.landed || E.stun > 0) continue; E.rdZ = (E.rdZ === undefined ? rnd(2, 5) : E.rdZ) - dt; if (E.rdZ > 0) continue; E.rdZ = rnd(4, 7);
    let best = null, bd = 24; for (const d of D.values()) { if (!rdLive(d)) continue; const dd = Math.hypot(d.x - E.x, d.y - E.y, d.z - E.z); if (dd < bd) { bd = dd; best = d; } }
    if (!best || Math.random() > 0.5 || !losClear(E.x, E.y + 0.6, E.z, best.x, best.y, best.z)) continue;
    const ox = E.x, oy = E.y + 0.6, oz = E.z, tx = best.x + rnd(-0.8, 0.8) - ox, ty = best.y - oy, tz = best.z + rnd(-0.8, 0.8) - oz, L = Math.hypot(tx, ty, tz) || 1, sp = ESPEED.autocannon;
    spawnProj('autocannon', ox, oy, oz, tx / L * sp, ty / L * sp, tz / L * sp, 'e', EDMG.autocannon * 0.7 * waveDmg(G.wave));
  }
}
// launch (or rebuild): above the pilot's wreck, clear of anything solid
function rdLaunch(d, p) {
  const x = clamp(p.x, -ARENA + 2, ARENA - 2), z = clamp(p.z, -ARENA + 2, ARENA - 2); let y = Math.min(RD.CEIL - 1, groundAt(x, z, (p.y || 0) + 2) + 5);
  for (let i = 0; i < 20 && pointSolid(x, y, z); i++) y = Math.min(RD.CEIL - 0.5, y + 1.5);
  Object.assign(d, { x, y, z, hp: RD.HP, rb: 0, beam: 0, on: 0, chg: 1, empty: false, idle: 9, revId: 0 });
}
function rdHurt(d, a) {
  if (!rdLive(d) || !(a > 0)) return; d.hp -= a * DIFF;
  if (d.hp <= 0) { d.hp = 0; d.rb = RD.REBUILD; d.beam = d.on = 0; emitAll({ t: 'boom', x: +d.x.toFixed(1), y: +d.y.toFixed(1), z: +d.z.toFixed(1), s: 0.45 }); const p = H.pl.get(d.id); feed2(`<b>${esc(p ? p.name : '?')}</b>'s repair drone was shot down. Rebuilding`); }
}
// area damage from the enemy side (mortars, rockets, a volatile going off) reaches drones too
function rdBlast(x, y, z, rad, dmg, by) { if (by !== 'e' || !H.dr) return; for (const d of H.dr.values()) { if (!rdLive(d)) continue; const r = rad + RD.R + 0.3, dd = Math.hypot(d.x - x, d.y - y, d.z - z); if (dd < r) rdHurt(d, dmg * (1 - dd / r) * 0.7); } }
// an enemy shot that passes through a drone hits it (true: the shot is spent)
function rdProj(J) {
  if (!H.dr || !H.dr.size) return false; const ax = J.x - J.vx * 0.05, ay = J.y - J.vy * 0.05, az = J.z - J.vz * 0.05, bx = J.x - ax, by = J.y - ay, bz = J.z - az, L2 = bx * bx + by * by + bz * bz || 1;
  for (const d of H.dr.values()) { if (!rdLive(d)) continue; const t = clamp(((d.x - ax) * bx + (d.y - ay) * by + (d.z - az) * bz) / L2, 0, 1), dx = ax + bx * t - d.x, dy = ay + by * t - d.y, dz = az + bz * t - d.z; if (dx * dx + dy * dy + dz * dz < (RD.R + 0.25) ** 2) { rdHurt(d, J.dmg); return true; } }
  return false;
}
// a marked enemy takes 15% more from the crew
function rdDmg(E, dmg, by) { return E.rdMk > (H.rdT || 0) && H.pl.has(by) ? dmg * RD.MARKK : dmg; }
// from a drone's client: where it is and what its beam is on ('ds'), or a mark ('dmk'). Checked like everything a peer sends
function rdMsg(from, m) {
  const d = H.dr && H.dr.get(from), p = H.pl.get(from); if (!rdLive(d) || !p || p.down !== 2 || p.king || G.vs) return;
  if (m.t === 'ds') {
    const s = m.s; if (!Array.isArray(s) || s.length < 5 || !s.slice(0, 5).every(Number.isFinite)) return;
    let x = clamp(s[0], -ARENA + 1, ARENA - 1), y = clamp(s[1], 0.3, RD.CEIL), z = clamp(s[2], -ARENA + 1, ARENA - 1); const dd = Math.hypot(x - d.x, y - d.y, z - d.z);
    if (!pointSolid(x, y, z)) { // never inside a wall, and no faster than a drone flies (after a lag spike it catches up in steps)
      if (dd > 12) { const k = 12 / dd, cx = d.x + (x - d.x) * k, cy = d.y + (y - d.y) * k, cz = d.z + (z - d.z) * k; if (!pointSolid(cx, cy, cz)) { x = cx; y = cy; z = cz; } }
      d.x = x; d.y = y; d.z = z;
    }
    d.yaw = s[3] % (Math.PI * 2); d.pitch = clamp(s[4], -1.5, 1.5);
    d.beam = typeof m.b === 'string' && m.b !== from && H.pl.has(m.b) ? m.b : 0;
  } else if (m.t === 'dmk') {
    const E = H.en.get(m.e), now = H.rdT || 0; if (!E || now < d.mkT || Math.hypot(E.x - d.x, E.z - d.z) > 170) return;
    d.mkT = now + RD.MARKCD; E.rdMk = now + RD.MARK; emitAll({ t: 'dmk', e: E.id, by: from, d: RD.MARK });
  }
}
function rdSnap(m) { if (H.dr && H.dr.size) m.dr = [...H.dr.values()].map(d => [d.id, +d.x.toFixed(1), +d.y.toFixed(1), +d.z.toFixed(1), +d.yaw.toFixed(2), Math.ceil(Math.max(0, d.hp) / RD.HP * 100), d.on || 0, Math.round(d.chg * 100), rdLive(d) ? 0 : Math.ceil(d.rb), d.revId ? Math.floor(d.rev / RD.REV * 100) : 0]); return m; }
// the end screen: the pilot who patched the most from a drone
function rdAward(aw, ids, name) {
  let b = null, bv = 0; for (const id of ids) { const S = H.stats[id] || {}, v = (S.dfix || 0) + (S.drev || 0) * 40; if (v > bv) { bv = v; b = id; } }
  if (b) { const S = H.stats[b]; aw.push({ title: 'Guardian Angel', who: name(b), what: `${Math.round(S.dfix || 0)}% armor patched from the drone` + (S.drev ? ` · ${S.drev} rebooted` : '') }); }
}

// ===== every client =====
function rdApply(m) {
  const seen = new Set();
  for (const e of m.dr || []) { if (!Array.isArray(e) || typeof e[0] !== 'string') continue; const [id, x, y, z, yaw, hp, on, chg, rb, rv] = e; seen.add(id); const S = RDS.get(id) || {}; Object.assign(S, { x: +x || 0, y: +y || 0, z: +z || 0, yaw: +yaw || 0, hp: hp | 0, on: typeof on === 'string' ? on : 0, chg: chg | 0, rb: rb | 0, rv: clamp(rv | 0, 0, 99) }); RDS.set(id, S); }
  for (const id of [...RDS.keys()]) if (!seen.has(id)) RDS.delete(id);
}
// flying your own drone (not the free camera, not waiting for a rebuild)
function rdFlying() { const me = G.me; return !!me && me.dead && !G.vs && RDL.on && !FC.on && G.mode === 'game'; }
function rdHas() { const S = RDS.get(NET.myId); return !!S && S.hp > 0; }
// messages: a beam patching you, a mark going up
function rdClient(m) {
  const me = G.me; if (!me) return;
  if (m.t === 'dfx') {
    if (m.to !== NET.myId || me.down || me.dead) return; let k = null, lo = 0.999;
    for (const s of ['la', 'ra', 'legs', 'core']) { if (!me.max[s] || !(me.hp[s] > 0)) continue; const f = me.hp[s] / me.max[s]; if (f < lo) { lo = f; k = s; } }
    if (!k) return; me.hp[k] = Math.min(me.max[k], me.hp[k] + me.max[k] * clamp(+m.f || 0, 0, 0.02)); G.rdHeal = { t: G.t, k, by: m.by };
  } else if (m.t === 'dmk') {
    const E = G.ev.get(m.e); if (!E) return; const v = m.by === NET.myId ? me : G.rv.get(m.by), id = 'dm' + m.e;
    markAdd({ id, k: 'foe', e: m.e, x: E.x, y: E.y, z: E.z, n: v ? v.name : 'Drone', c: v ? v.color : 0, life: clamp(+m.d || RD.MARK, 1, 10), quiet: 1 });
    const M = COM.mk.get(id); if (M) { M.col = RD.MCOL; M.el.style.setProperty('--mc', RD.MCOL); M.el.querySelector('b i').textContent = '◎'; const sp = M.el.querySelector('span'); sp.childNodes.forEach(n => { if (n.nodeType === 3) n.textContent = n.textContent.replace('ENEMY HERE', 'MARKED +15%'); }); for (const mt of M.beam.userData.mats) mt.color.set(RD.MCOL); }
    uiSnd('ping', 0.7); if (m.by === NET.myId) RDL.mkT = G.t + RD.MARKCD;
    else feed(`<b style="color:${paintCss(v ? v.color : 0)}">${esc(v ? v.name : 'A drone')}</b> marked a ${esc((ENEMIES[E.type] || {}).name || 'target')}: +15% damage`);
  }
}
// from updateMe while scrapped in co-op: fly the drone. True when it has the camera (false: rebuilding, or the free camera is on)
function rdStep(dt) {
  const me = G.me, S = RDS.get(NET.myId);
  if (!S || S.hp <= 0) { if (RDL.on) rdLost(); rdBody(false); rdHud(S, dt); return false; }
  if (!RDL.on) rdBoard(S);
  rdHull(S);
  if (FC.on) { if (RDL.beam) { RDL.beam = 0; rdSend(true); } rdBody(false); rdHud(S, dt); rdSend(false, dt); return false; }
  rdBody(true);
  const K = G.keys, tr = (K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0), tp = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);
  me.yaw += tr * 2.3 * dt; me.pitch = clamp(me.pitch + tp * 1.6 * dt, -1.1, 1.1);
  let f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + (G.padF || 0), s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + (G.padS || 0); const n = Math.max(1, Math.hypot(f, s)); f /= n; s /= n;
  const u = (K.Space || K.ShiftLeft || K.ShiftRight ? 1 : 0) - (K.KeyV || K.ControlLeft ? 1 : 0), sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  const tx = (-sy * f + cy * s) * RD.SPD, tz = (-cy * f - sy * s) * RD.SPD, k = Math.min(1, dt * 4);
  RDL.vx += (tx - RDL.vx) * k; RDL.vz += (tz - RDL.vz) * k; RDL.vy += (u * RD.VSP - RDL.vy) * Math.min(1, dt * 5);
  rdMove(dt);
  // the camera: a light roll into strafes and a gentle hover bob
  RDL.roll = lerp(RDL.roll, clamp(-(RDL.vx * cy - RDL.vz * sy) / RD.SPD, -1, 1) * 0.12, Math.min(1, dt * 6));
  const fov = clamp(CFG.fov || 78, 60, 100); if (R.cam.fov !== fov) { R.cam.fov = fov; R.cam.updateProjectionMatrix(); }
  const sh = CFG.shake === 0 ? 0 : FX.shake; FX.shake = Math.max(0, FX.shake - dt * 2.2);
  R.cam.rotation.order = 'YXZ'; R.cam.rotation.set(me.pitch + rnd(-1, 1) * sh * 0.03, me.yaw + rnd(-1, 1) * sh * 0.03, RDL.roll); R.cam.position.set(RDL.x, RDL.y + Math.sin(G.t * 2.4) * 0.05, RDL.z);
  for (const s2 of ['la', 'ra']) if (G.fpArms[s2]) G.fpArms[s2].visible = false;
  for (const v of G.rv.values()) v.M.root.visible = true;
  // fire 1: the beam on the crewmate under the crosshair (it holds on while they stay roughly in view); fire 2: mark
  const b0 = RDL.beam; RDL.beam = G.mouse.l || K.KeyJ ? rdAimMate(b0) : 0;
  const mk = !!(G.mouse.r || K.KeyK); if (mk && !RDL.mkL) rdMark(); RDL.mkL = mk;
  G.aimE = rdAimFoe(1.8);
  rdSend(RDL.beam !== b0, dt); rdHud(S, dt);
  return true;
}
// move with the world: boxes and walls push it out, floors and roofs hold it up, the yard's edge and the ceiling hold it in
function rdMove(dt) { const n = clamp(Math.ceil(Math.hypot(RDL.vx, RDL.vy, RDL.vz) * dt / 0.3), 1, 8); for (let i = 0; i < n; i++) rdMove1(dt / n); } // short steps, so it never slips through a thin wall
function rdMove1(dt) {
  const L = RDL, ox = L.x, oy = L.y, oz = L.z; let x = L.x + L.vx * dt, y = L.y + L.vy * dt, z = L.z + L.vz * dt;
  y = Math.min(y, RD.CEIL); if (y >= RD.CEIL) L.vy = Math.min(L.vy, 0);
  [x, z] = pushOut(x, z, RD.R, y - 0.5, 1.0);
  for (const P of G.pv.values()) { if (P.held || P.type === 'pillar') continue; const r = PROPS[P.type].r + RD.R, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < r && d > 0.01 && y - 0.4 < P.y + PROPS[P.type].h) { x = P.x + dx / d * r; z = P.z + dz / d * r; } }
  const gy = groundAt(x, z, y - 0.5); if (y < gy + 0.8) { y = gy + 0.8; L.vy = Math.max(L.vy, 0); }
  const solid = (a, b, c) => pointSolid(a, b, c) || pointSolid(a, b + 0.35, c);
  if (solid(x, y, z)) { if (!solid(x, oy, z)) { y = oy; L.vy = 0; } else if (!solid(ox, y, oz)) { x = ox; z = oz; L.vx = L.vz = 0; } else { x = ox; y = oy; z = oz; L.vx = L.vy = L.vz = 0; } }
  const A = ARENA - 1 - RD.R; L.x = clamp(x, -A, A); L.y = clamp(y, 0.8, RD.CEIL); L.z = clamp(z, -A, A);
}
function rdBoard(S) {
  Object.assign(RDL, { on: true, x: S.x, y: S.y, z: S.z, vx: 0, vy: 0, vz: 0, beam: 0, sendT: 0, hull: S.hp, rev: 0, revId: 0 });
  G.me.pitch = -0.25; sfx('boot', 0.7); banner('REPAIR DRONE', 'Fly to your crew and hold fire to patch them up', 2.2);
}
function rdLost() { RDL.on = false; RDL.beam = 0; rdBody(false); sfx('smash', 0.8); FX.shake = 0.5; banner('DRONE DOWN', `Rebuilding in ${RD.REBUILD} seconds`, 1.8); }
function rdHull(S) { if (RDL.hull >= 0 && S.hp < RDL.hull) { FX.shake = Math.max(FX.shake, 0.35); sfx('hurt', 0.5); G.rdHit = G.t; } RDL.hull = S.hp; }
function rdSend(now, dt) {
  RDL.sendT -= dt || 0; if (!now && RDL.sendT > 0) return; RDL.sendT = 0.1;
  toHost({ t: 'ds', s: [+RDL.x.toFixed(2), +RDL.y.toFixed(2), +RDL.z.toFixed(2), +G.me.yaw.toFixed(3), +G.me.pitch.toFixed(3)], b: RDL.beam || 0 });
}
// the crewmate the beam goes to: within reach and near the crosshair (a held beam keeps its mate while they stay in a wide cone)
function rdAimMate(cur) {
  const o = R.cam.position, f = camFwd(new THREE.Vector3()), v = new THREE.Vector3(); let best = 0, ba = 9;
  for (const q of G.rv.values()) {
    if (q.dead) continue; v.set(q.x - o.x, q.y + (q.down ? 1.4 : 2.5) - o.y, q.z - o.z); const d = v.length(); if (d > RD.RANGE) continue;
    const a = v.normalize().angleTo(f), tol = Math.atan(2.6 / Math.max(d, 1)) + 0.15 + (q.id === cur ? 0.35 : 0); if (a < tol && a < ba) { ba = a; best = q.id; }
  }
  return best;
}
// the enemy under the crosshair, if any
function rdAimFoe(w) {
  const o = R.cam.position, f = camFwd(new THREE.Vector3()), v = new THREE.Vector3(); let best = null, ba = 9;
  for (const E of G.ev.values()) { v.set(E.x - o.x, E.y + 2.6 * E.s - o.y, E.z - o.z); const d = v.length(); if (d > 160 || d < 1) continue; const a = v.normalize().angleTo(f); if (a < Math.atan(w * E.s / d) + 0.02 && a < ba) { ba = a; best = E.id; } }
  return best;
}
function rdMark() {
  if (G.t < RDL.mkT) { sfx('click', 0.4); return; } const e = rdAimFoe(2.4);
  if (e == null) { sfx('click', 0.4); return; } toHost({ t: 'dmk', e }); RDL.mkT = G.t + 0.6; sfx('ping', 0.5);
}
// the drone view: no cockpit, no mech dashboard; a light panel instead (body.rdon)
function rdBody(on) { if (document.body.classList.contains('rdon') !== on) document.body.classList.toggle('rdon', on); }
function rdEls() {
  if ($('rdhud')) return;
  const st = document.createElement('style'); st.textContent = RD_CSS; document.head.appendChild(st);
  const h = document.createElement('div'); h.id = 'rdhud'; h.className = 'hide';
  h.innerHTML = '<div class="t">REPAIR DRONE<span id="rdtg"></span></div><div class="r"><span>HULL</span><i class="b" id="rdhp"><b></b></i></div><div class="r"><span>BEAM</span><i class="b c" id="rdch"><b></b></i></div><div class="r"><span>MARK</span><em id="rdmk"></em></div><div class="k" id="rdkeys"></div>';
  $('hud').insertBefore(h, $('downed'));
  const n = document.createElement('div'); n.id = 'rdmsg'; n.className = 'hide'; $('hud').insertBefore(n, $('downed'));
  const x = document.createElement('div'); x.id = 'rdheal'; x.className = 'hide'; $('hud').insertBefore(x, $('downed'));
}
const RD_CSS = `
body.rdon #dash,body.rdon #frame,body.rdon #glass,body.rdon #downed,body.rdon #steam,body.rdon #vign,body.rdon #od,body.rdon #hdir,body.rdon #prompt,body.rdon #ammo,body.rdon #supfx,body.rdon #help,body.rdon #tut{display:none!important}
#rdhud{position:absolute;left:50%;bottom:14px;transform:translateX(-50%);width:min(340px,60vw);background:#06120fcc;border:1px solid #6ff6ff66;border-radius:8px;padding:7px 12px 8px;font-size:13px;color:var(--ink);zoom:var(--hs);box-shadow:0 0 18px #6ff6ff22}
#rdhud .t{font-family:"Russo One";font-size:14px;letter-spacing:.08em;color:var(--cy);display:flex;justify-content:space-between;gap:8px}
#rdhud .t span{font-family:"Chakra Petch";font-size:12.5px;letter-spacing:0;color:#dff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rdhud .r{display:grid;grid-template-columns:52px minmax(0,1fr);align-items:center;gap:8px;margin-top:4px;font-size:11.5px;letter-spacing:.08em;color:#9fd}
#rdhud .b{display:block;height:8px;background:#0008;border:1px solid #ffffff30;border-radius:4px;overflow:hidden}#rdhud .b b{display:block;height:100%;width:100%;background:var(--ok);transition:width .15s}
#rdhud .b.c b{background:var(--cy)}#rdhud .b.lo b{background:var(--red)}#rdhud.hit{border-color:var(--red)}
#rdhud em{font-style:normal;font-weight:700;color:#ff9be9;letter-spacing:.04em}
#rdhud .k{margin-top:6px;font-size:12px;line-height:1.5;color:#cfe}#rdhud .k kbd{font:inherit;color:var(--hz);font-weight:700}#rdhud .k kbd.gp{color:#fff}#rdhud .k kbd.gp.gy{color:#1a1306}
#rdmsg{position:absolute;left:50%;top:38%;transform:translateX(-50%);background:#000b;border:1px solid var(--cy);color:var(--cy);padding:6px 14px;border-radius:6px;font-family:"Russo One";font-size:16px;letter-spacing:.06em;white-space:nowrap;zoom:var(--hs);z-index:1}
#rdmsg small{display:block;font-family:"Chakra Petch";font-size:13px;color:#dff;letter-spacing:0;text-align:center}
#rdheal{position:absolute;left:50%;top:64%;transform:translateX(-50%);color:var(--ok);font-weight:700;font-size:14px;text-shadow:0 1px 3px #000;white-space:nowrap;zoom:var(--hs)}
body.touchon #rdhud{left:calc((14px + 200px*var(--tk,1))/var(--hs,1));right:auto;transform:none;bottom:auto;top:calc(76px*var(--tk,1)/var(--hs,1));width:min(300px,36vw)}
body.touchon #rdhud .k{display:none}
@media (max-height:500px){#rdhud{padding:5px 10px 6px}#rdmsg{top:30%}}
`;
function rdHud(S, dt) {
  rdEls(); const h = $('rdhud'), msg = $('rdmsg'), fly = rdFlying();
  h.classList.toggle('hide', !fly);
  // rebuilding (or launching) while the crew fights on: a line over the spectator view
  const wait = S && S.hp <= 0 && S.rb > 0 && !FC.on, mt = wait ? `${RDL.hull < 0 ? 'DRONE LAUNCHING' : 'DRONE REBUILDING'} ${S.rb}s<small>Watching the crew meanwhile</small>` : '';
  if (msg._h !== mt) { msg.innerHTML = mt; msg._h = mt; msg.classList.toggle('hide', !mt); }
  if (!fly) return;
  const set = (id, f, lo) => { const e = $(id); e.firstChild.style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; e.classList.toggle('lo', !!lo); };
  set('rdhp', S.hp / 100, S.hp < 35); set('rdch', S.chg / 100, S.chg < 25);
  h.classList.toggle('hit', G.t - (G.rdHit || -9) < 0.3);
  const mk = Math.max(0, RDL.mkT - G.t); $('rdmk').textContent = mk > 0.65 ? Math.ceil(mk) + 's' : 'READY';
  // what the beam is doing
  const T = RDL.beam ? G.rv.get(RDL.beam) : null; let tg = '';
  if (T && S.on === T.id) { tg = T.down ? `Rebooting ${esc(T.name)} ${S.rv || 0}%` : `Patching ${esc(T.name)}`; }
  else { if (RDL.beam && S.chg < 5) tg = 'Beam recharging'; else { const q = rdAimMate(0); const Q = q && G.rv.get(q); if (Q) tg = `${Q.down ? 'Reboot' : 'Patch'} ${esc(Q.name)}: hold ${keyGlyph('rdbeam')}`; } }
  if ($('rdtg')._h !== tg) { $('rdtg').innerHTML = tg; $('rdtg')._h = tg; }
  const k = keyGlyph, kt = `${k('rdbeam')} repair beam · ${k('rdmark')} mark · ${k('move')} ${k('aim')} fly · ${k('rdup')} up · ${k('rddn')} down · ${k('cam')} free camera`;
  if ($('rdkeys')._h !== kt) { $('rdkeys').innerHTML = kt; $('rdkeys')._h = kt; }
}
// the drone model: one merged mesh each for the painted shell, the dark frame and the glow (three draw calls)
function rdGeo() {
  if (RDG) return RDG; const body = [], frame = [], gl = [], add = (L, m, x, y, z, rx = 0, rz = 0) => { m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.updateMatrix(); L.push(m); };
  const M = new THREE.MeshBasicMaterial(), B = (w, h, d) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M), C = (r1, r2, h, s) => new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, s), M);
  add(body, B(0.9, 0.34, 1.0), 0, 0, 0); add(body, B(0.6, 0.2, 0.5), 0, 0.24, 0.1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(frame, B(0.75, 0.08, 0.1), sx * 0.55, 0.05, sz * 0.45, 0, 0); add(frame, C(0.07, 0.07, 0.22, 6), sx * 0.9, 0.12, sz * 0.45); add(gl, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 4, 14), M), sx * 0.9, 0.22, sz * 0.45, Math.PI / 2); }
  add(frame, B(0.5, 0.16, 0.16), 0, -0.24, -0.25); add(frame, C(0.05, 0.08, 0.3, 6), 0, -0.36, -0.12);
  add(gl, C(0.13, 0.13, 0.06, 10), 0, 0.02, -0.53, Math.PI / 2); add(gl, B(0.62, 0.05, 0.05), 0, -0.08, -0.51);
  RDG = [mergeGeo(body), mergeGeo(frame), mergeGeo(gl)]; return RDG;
}
function rdModel(col) {
  const g = new THREE.Group(), [a, b, c] = rdGeo(), m1 = new THREE.Mesh(a, mat(col, { metalness: 0.5, roughness: 0.45 })), m2 = new THREE.Mesh(b, mat(0x24272c, { metalness: 0.7, roughness: 0.4 })), m3 = new THREE.Mesh(c, glow(0x6ff6ff));
  for (const m of [m1, m2, m3]) { m.castShadow = m !== m3; g.add(m); } g.scale.setScalar(1.15); return g;
}
const RDBG = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); RDBG.translate(0, 0.5, 0); RDBG.rotateX(Math.PI / 2);
function rdBeamMesh() { const m = new THREE.Mesh(RDBG, new THREE.MeshBasicMaterial({ color: lin(0x5dffc0).multiplyScalar(1.3), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.visible = false; m.raycast = () => { }; R.scene.add(m); return m; }
function rdBeamAt(m, ax, ay, az, bx, by, bz, w) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, L = Math.hypot(dx, dy, dz) || 0.01; m.visible = true; m.position.set(ax, ay, az); m.lookAt(bx, by, bz);
  m.scale.set(w, w, L); m.material.opacity = 0.45 + 0.3 * Math.sin(G.t * 30);
  if (Math.random() < 0.5) emit(0, bx + rnd(-0.6, 0.6), by + rnd(-0.6, 0.6), bz + rnd(-0.6, 0.6), rnd(-2, 2), rnd(1, 3), rnd(-2, 2), 0.4, 1, 0.8, 0.35, 4);
}
// every drone in the world: the model, its name tag and its beam (your own drone shows only its beam while you fly it)
function rdView(dt) {
  const me = G.me; if (!me) return; const k = Math.min(1, dt * 10), v3 = RDBV;
  for (const [id, S] of RDS) {
    let V = RDV.get(id); const mine = id === NET.myId, live = S.hp > 0;
    if (!live) { if (V) rdDrop(id); continue; }
    if (!V) { const who = mine ? me : G.rv.get(id), col = paintOf(who ? who.color : 0), tag = document.createElement('div'); tag.className = 'rdtag'; $('tags').appendChild(tag); V = { g: rdModel(col), tag, beam: rdBeamMesh(), x: S.x, y: S.y, z: S.z, yaw: S.yaw, hum: 0 }; R.scene.add(V.g); RDV.set(id, V); }
    if (mine && RDL.on) { V.x = RDL.x; V.y = RDL.y; V.z = RDL.z; V.yaw = me.yaw; } else { V.x = lerp(V.x, S.x, k); V.y = lerp(V.y, S.y, k); V.z = lerp(V.z, S.z, k); V.yaw += angDiff(V.yaw, S.yaw) * k; }
    const fly = mine && rdFlying(); V.g.visible = !fly; V.g.position.set(V.x, V.y + Math.sin(G.t * 3 + V.x) * 0.08, V.z); V.g.rotation.set(0, V.yaw, Math.sin(G.t * 1.7 + V.z) * 0.06);
    // the beam: from under the drone (under your view when it is yours) to the crewmate's chest
    const T = S.on ? (S.on === NET.myId ? me : G.rv.get(S.on)) : null;
    if (T && !(S.on === NET.myId && me.dead)) { const ty = T.y + (T.down ? 1.4 : 2.5), sy = Math.sin(V.yaw), cy = Math.cos(V.yaw), ox = fly ? V.x - sy * 1.1 + cy * 0.55 : V.x, oz = fly ? V.z - cy * 1.1 - sy * 0.55 : V.z; rdBeamAt(V.beam, ox, V.y - (fly ? 0.55 : 0.3), oz, T.x, ty, T.z, fly ? 0.035 : 0.09); if ((V.hum -= dt) <= 0) { V.hum = 0.45; sfxAt('supchg', V.x, V.z, 0.25); } }
    else V.beam.visible = false;
    // the tag: name and DRONE, with its hull
    v3.set(V.x, V.y + 1.1, V.z).project(R.cam); const show = !fly && v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1; V.tag.style.display = show ? '' : 'none';
    if (show) { V.tag.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; V.tag.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px'; const who = mine ? me : G.rv.get(id), t = `<span style="color:${paintCss(who ? who.color : 0)}">${esc(who ? who.name : '?')}</span><em>DRONE ${S.hp}%</em>`; if (V.tag._h !== t) { V.tag.innerHTML = t; V.tag._h = t; } }
  }
  for (const id of [...RDV.keys()]) if (!RDS.has(id)) rdDrop(id);
  // a beam patching you: a line saying so
  const hl = $('rdheal'); if (hl) { const on = G.rdHeal && G.t - G.rdHeal.t < 0.6 && !me.dead, t = on ? `+ Repair drone patching your ${SLOTNAME[G.rdHeal.k].toLowerCase()}` : ''; if (hl._h !== t) { hl.textContent = t; hl._h = t; hl.classList.toggle('hide', !on); } }
}
const RDBV = new THREE.Vector3();
function rdDrop(id) { const V = RDV.get(id); if (!V) return; R.scene.remove(V.g); R.scene.remove(V.beam); V.beam.material.dispose(); V.tag.remove(); RDV.delete(id); }
function rdCleanup() {
  for (const id of [...RDV.keys()]) rdDrop(id); RDS.clear(); H.dr = new Map(); H.rdT = 0;
  Object.assign(RDL, { on: false, beam: 0, mkT: -99, mkL: false, hull: -1, rev: 0, revId: 0 }); rdBody(false); G.rdHeal = null;
  for (const id of ['rdhud', 'rdmsg', 'rdheal']) { const e = $(id); if (e) { e.classList.add('hide'); e._h = ''; } }
}
// the drone's controls, for the on-screen hints on every device (keyGlyph)
Object.assign(GLYPH, { rdbeam: ['L-click', 'LT'], rdmark: ['R-click', 'RT'], rdup: ['Space', 'A'], rddn: ['V', 'B'] });
Object.assign(TGLYPH, { rdbeam: 'BEAM', rdmark: 'MARK', rdup: 'UP', rddn: 'DOWN' });
// touch while flying: the fire buttons are the beam and the mark, jump and bash go up and down, no vent or overdrive
function rdTouch(vis, fl, fr) { if (!rdFlying()) return false; fl[0] = 'BEAM'; fl[1] = 'repair'; fr[0] = 'MARK'; fr[1] = RDL.mkT > G.t ? Math.ceil(RDL.mkT - G.t) + 's' : 'ready'; vis.vent = vis.od = false; vis.jump = vis.bash = vis.boost = true; return true; }
