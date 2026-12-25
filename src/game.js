// ---------- game state ----------
const G = {
  mode: 'menu', me: null, t: 0, seed: 1,
  ev: new Map(),   // enemy views
  pv: new Map(),   // prop views
  kv: new Map(),   // pickup views
  rv: new Map(),   // remote player views
  jv: new Map(),   // projectile views
  roster: [], wave: 0, wstate: 'pre', wtimer: 0, alive: 0, keys: {}, mouse: { l: false, r: false }, locked: false,
  sendT: 0, heldMiss: 0, hint: null, hold: null, banner: 0, feedN: 0, crack: -1, hurtT: 0, lastHurt: 0, dash: 0, fpArms: {},
};
const H = { pl: new Map(), en: new Map(), pr: new Map(), pk: new Map(), pj: new Map(), q: [], spawnT: 0, snapT: 0, fullT: 0, stats: {}, allDownT: 0, over: false, np: 1 };
// difficulty: one number for the whole match, from the start message (Relaxed 0.75, Normal 1, Brutal 1.35). Enemy damage to pilots and wave sizes scale with it
let DIFF = 1;
function diffList(L) { if (DIFF === 1 || !L.length) return L; const boss = L.filter(k => String(k).split('|')[0] === 'boss'), rest = L.filter(k => String(k).split('|')[0] !== 'boss'), n = Math.max(1, Math.round(rest.length * DIFF)), out = []; for (let i = 0; i < n; i++) out.push(rest[Math.floor(i * rest.length / n)]); boss.forEach((b, i) => out.splice(Math.min(out.length, 3 + i * 4), 0, b)); return out; }
const LOADKEY = 'scrapwar.v1';
let CFG = { sens: 1, inv: 0, fov: 78, name: '', color: 0, decal: 0, cls: 'assault', la: 'autocannon', ra: 'rockets', legs: 'strider', core: 'reactor' };
try { const s = JSON.parse(localStorage.getItem(LOADKEY) || 'null'); if (s) CFG = Object.assign(CFG, s); } catch (e) { }
try { Object.assign(CFG, partsOf(CFG, false)); } catch (e) { }
for (const [slot, kind] of SLOTS.map(x => [x[0], x[1]])) if (!PARTS[kind][CFG[slot]]) CFG[slot] = Object.keys(PARTS[kind])[0];
if (!CLASSES[CFG.cls]) CFG.cls = 'assault';
function saveCfg() { try { localStorage.setItem(LOADKEY, JSON.stringify(CFG)); } catch (e) { } }
function myInfo() { return Object.assign({ id: NET.myId, name: (CFG.name || 'Pilot').slice(0, 14), cls: CFG.cls, la: CFG.la, ra: CFG.ra, legs: CFG.legs, core: CFG.core }, lookOf(CFG)); }

// ---------- local player ----------
function maxHp(p) { const t = G.titanMode && G.titan === p.id ? 5 * (G.titanHp || 1) : 1; const m = maxHp0(p); for (const k in m) m[k] *= t; return m; }
function maxHp0(p) { const u = p.up || {}; return { la: p.la ? partStat('arm', p.la, u.la).armor : 0, ra: p.ra ? partStat('arm', p.ra, u.ra).armor : 0, legs: partStat('legs', p.legs, u.legs).armor, core: partStat('core', p.core, u.core).armor }; }
// a part's stats with this pilot's Mk tier and mods on it
function myStat(slot) { const me = G.me; return partStat(SLOTKIND[slot], me[slot], me.up && me.up[slot]); }
function makeMe(info, idx) {
  const me = Object.assign({}, info, { x: MAP.spawn[0] - 8 + (idx % 3) * 8, y: 0, z: MAP.spawn[1] + Math.floor(idx / 3) * 7, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: -0.05, down: false, held: null, od: 0, heat: 0, ult: 0, cd: { la: 0, ra: 0 }, lock: 0, ground: true, stepD: 0, fuel: 100, boostCd: 0, dashT: 0, ventT: 0, bob: 0, alarmT: 0, rams: new Set(), up: {} });
  me.max = maxHp(me); me.hp = Object.assign({}, me.max); if (!CLASSES[me.cls]) me.cls = CFG.cls;
  return me;
}
function buildFpArms() {
  for (const s of ['la', 'ra']) { if (G.fpArms[s]) R.cam.remove(G.fpArms[s]); const a = fpArm(G.me.hp[s] > 0 ? G.me[s] : null, s, paintOf(G.me.color)); if (G.me.hp[s] > 0 && G.me[s]) upMarks(a, (G.me.up || {})[s], 'fp'); R.cam.add(a); a.userData.base = a.position.clone(); G.fpArms[s] = a; }
  cockpitTrinket();
}
function sendInfo() { toHost({ t: 'info', p: Object.assign({ id: NET.myId, name: G.me.name, cls: G.me.cls, la: G.me.la, ra: G.me.ra, legs: G.me.legs, core: G.me.core, up: G.me.up || {} }, lookOf(G.me)) }); }
// the glow that shows a part's upgrades: a band per Mk in the tier's color, and a green stud per mod. where: 'fp' (your cockpit arm), 'arm', 'legs' or 'core' on a mech
function upMarks(g, u, where, y) {
  if (!g || !u || (!(u.t > 0) && !(u.m && u.m.length))) return; const t = clamp(u.t | 0, 0, MAXTIER), n = u.m ? Math.min(u.m.length, MAXMODS) : 0, tc = glow(TIERS[t].col), mc = glow(MODCOL), add = (m, fp) => { m.raycast = () => { }; m.castShadow = false; if (fp) m.renderOrder = 2; g.add(m); };
  if (where === 'fp') { for (let i = 0; i < t; i++) for (const sx of [-1, 1]) add(box(0.06, 0.06, 1.0, tc, sx * (0.42 + i * 0.09), 0.36 - i * 0.12, -0.25), 1); for (let i = 0; i < n; i++) add(box(0.15, 0.15, 0.15, mc, -0.16 + i * 0.32, 0.5, 0.25), 1); return; }
  if (where === 'arm') { for (let i = 0; i < t; i++) add(box(1.0 + i * 0.08, 0.1, 1.22 + i * 0.08, tc, 0.08 * (g.position.x < 0 ? -1 : 1), 0.98 + i * 0.16, 0)); for (let i = 0; i < n; i++) add(box(0.18, 0.18, 0.18, mc, 0, 0.72, -0.62 + i * 0.3)); return; }
  if (where === 'legs') { for (let i = 0; i < t; i++) add(box(2.5, 0.1, 1.0, tc, 0, (y || 2.4) - 0.15 - i * 0.2, 0)); for (let i = 0; i < n; i++) add(box(0.2, 0.2, 0.2, mc, -0.5 + i, (y || 2.4) + 0.1, -0.55)); return; }
  if (where === 'core') { for (let i = 0; i < t; i++) add(box(2.25, 0.1, 0.1, tc, 0, 0.7 - i * 0.2, -1.08)); for (let i = 0; i < n; i++) add(box(0.2, 0.2, 0.2, mc, -0.75 + i * 1.5, 0.95, -1.05)); }
}

const FWD = new THREE.Vector3(), TMP = new THREE.Vector3(), RAY = new THREE.Raycaster();
function camFwd(out = FWD) { const me = G.me; out.set(-Math.sin(me.yaw) * Math.cos(me.pitch), Math.sin(me.pitch), -Math.cos(me.yaw) * Math.cos(me.pitch)); return out; }
function eyeY(p) { return PARTS.legs[p.legs].eye * bigS(p.id); } // the Titan and a hacked mech stand taller (hack.js)

function updateMe(dt) {
  const me = G.me, K = G.keys, L = myStat('legs'), C = myStat('core');
  if (me.down && !G.vs && !me.dead) {
    me.bleed -= dt; const d = $('downed').firstChild, t = `SYSTEMS DOWN<small>A crewmate can reboot you once: they stand close and hold E. ${Math.max(0, Math.ceil(me.bleed))}s left</small>`; if (d._h !== t) { d.innerHTML = t; d._h = t; }
    if (me.bleed <= 0) die();
  }
  if (me.dead && !G.vs) { G.sendT -= dt; if (G.sendT <= 0) { G.sendT = 0.25; toHost({ t: 'st', s: [me.x, me.y, me.z, me.yaw, me.pitch, 2, 0, 0, 0, 0, 0] }); } if (rdStep(dt) || specView(dt)) return; } // fly the repair drone (drone.js), else watch or the free camera
  // look (keyboard fallback): eases in over a few frames, so a tap nudges and a hold turns. The mouse turns the view directly (wireInput)
  const tr = (K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0), tp = (K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0);
  G.kTr = lerp(G.kTr || 0, tr, Math.min(1, dt * 10)); G.kTp = lerp(G.kTp || 0, tp, Math.min(1, dt * 10));
  me.yaw += G.kTr * 2.3 * dt; me.pitch = clamp(me.pitch + G.kTp * 1.6 * dt, -1.1, 1.1);
  const busy = me.down || (G.hold && G.hold.kind === 'scav');
  const legsOk = me.hp.legs > 0;
  let f = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + (G.padF || 0), s = (K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + (G.padS || 0); // the pad's left stick is analog (pad.js)
  if (busy) f = s = 0;
  const n = Math.max(1, Math.hypot(f, s)); f /= n; s /= n;
  const sy = Math.sin(me.yaw), cy = Math.cos(me.yaw);
  let sp = L.speed * (G.titan === me.id && G.titanMode ? 0.8 : 1) * (legsOk ? 1 : 0.5) * (me.od > 0 ? 1.2 : 1) * (me.held ? 0.85 : 1) * (me.shieldUp ? 0.72 : 1);
  // boost
  me.boostCd -= dt;
  const boost = K.ShiftLeft || K.ShiftRight;
  if (!busy && boost) {
    if (me.legs === 'strider' && me.ground) { sp *= 1.6; if (me.od <= 0) me.heat += 10 * dt; }
    if (me.legs === 'hover' && me.fuel > 0 && legsOk) { sp *= 1.65; me.fuel -= 40 * dt; if (Math.random() < 0.3) emit(0, me.x + rnd(-1, 1), me.y + 0.4, me.z + rnd(-1, 1), me.vx * -0.3, rnd(0, 1), me.vz * -0.3, 0.4, 0.9, 1, 0.3, 0); }
    if (me.legs === 'hopper' && me.fuel > 0 && legsOk) { me.vy = Math.min(me.vy + 55 * dt, 10); me.fuel -= 50 * dt; if (Math.random() < 0.5) { sfx('jet', 0.4); } emit(0, me.x, me.y + 0.5, me.z, rnd(-2, 2), -10, rnd(-2, 2), 1, 0.6, 0.2, 0.3, 0); }
  }
  if (!boost || (me.legs !== 'hopper' && me.legs !== 'hover')) me.fuel = Math.min(100, me.fuel + 22 * (me.cls === 'scout' ? 1.3 : 1) * dt);
  if (me.dashT > 0) { me.dashT -= dt; sp *= 3.2; ramCheck(); }
  const tx = (-sy * f + cy * s) * sp, tz = (-cy * f - sy * s) * sp;
  me.zipT = (me.zipT || 0) - dt;
  // each leg type has its own grip: treads build speed slowly and coast, sprinters are snappy, hover skids drift
  const tl = Math.hypot(tx, tz), vl = Math.hypot(me.vx, me.vz), speeding = tl > vl - 0.1 && tx * me.vx + tz * me.vz >= -0.01;
  const acc = me.zipT > 0 ? 0.3 : !me.ground ? (L.air || 2.5) : (speeding ? L.acc : L.dec) * (legsOk ? 1 : 0.7) * (me.held ? 0.8 : 1);
  me.vx += (tx - me.vx) * Math.min(1, dt * acc); me.vz += (tz - me.vz) * Math.min(1, dt * acc);
  if (K.Space && me.ground && !busy && legsOk) { me.vy = L.jump; me.ground = false; sfx('jet', 0.5); }
  me.vy -= 30 * dt;
  me.x += me.vx * dt; me.z += me.vz * dt; me.y += me.vy * dt;
  // collisions
  let [nx, nz] = pushOut(me.x, me.z, 1.4, me.y, 4.5); me.x = nx; me.z = nz;
  for (const P of G.pv.values()) { if (P.held || P.type === 'pillar') continue; const r = PROPS[P.type].r + 1.2, dx = me.x - P.x, dz = me.z - P.z, d = Math.hypot(dx, dz); if (d < r && d > 0.01 && me.y < P.y + PROPS[P.type].h) { me.x = P.x + dx / d * r; me.z = P.z + dz / d * r; } }
  for (const E of G.ev.values()) { const r = 1.6 * E.s + 1.2, dx = me.x - E.x, dz = me.z - E.z, d = Math.hypot(dx, dz); if (d < r && d > 0.01) { me.x = E.x + dx / d * r; me.z = E.z + dz / d * r; } }
  const gy = groundAt(me.x, me.z, me.y);
  const wasAir = !me.ground;
  if (me.y <= gy) {
    // landing: the cockpit dips and springs back, more on heavy legs, less on hover
    if (wasAir && me.vy < -4) { const imp = clamp(-me.vy / 28, 0, 1) * (me.legs === 'tread' ? 1.3 : me.legs === 'hover' ? 0.45 : 1); G.dipV = Math.max(G.dipV || 0, imp * 0.45); if (me.vy < -14) { FX.shake = Math.max(FX.shake, 0.5); sfx('step', 1); dust(me.x, me.z, 8, 2); } else sfx(me.legs === 'tread' ? 'tread' : 'step', 0.3 + imp * 0.5); }
    me.y = gy; me.vy = 0; me.ground = true;
  } else me.ground = me.y - gy < 0.05;
  G.dip = lerp(G.dip || 0, G.dipV || 0, Math.min(1, dt * 18)); G.dipV = lerp(G.dipV || 0, 0, Math.min(1, dt * 5));
  // footsteps + bob: one thump each time a foot plants, so the sound, the dip and the shake share the stride
  const hs = Math.hypot(me.vx, me.vz), stride = legsOk ? L.stride : 2.6, bobK = Math.min(hs / 8, 1) * (legsOk ? L.bob : 0.12) / 0.11;
  if (me.ground && hs > 1) {
    if (stride) { const b0 = me.bob; me.bob += hs * dt * Math.PI / stride; if (Math.floor(me.bob / Math.PI + 0.5) !== Math.floor(b0 / Math.PI + 0.5)) footstep(me, L); }
    else me.bob += dt * 2.2;
  }
  if (AU.servoG) { AU.servoG.gain.setTargetAtTime(clamp(hs / 30, 0, 0.12) + (me.held ? 0.04 : 0), AU.ctx.currentTime, 0.1); AU.servo.frequency.setTargetAtTime(70 + hs * 6, AU.ctx.currentTime, 0.1); }
  // slow self-repair of the core when out of the fight for a while; the Patch Core fixes every standing limb all the way
  if (!me.down && G.t - G.lastHurt > 6 && me.hp.core < me.max.core * 0.6) me.hp.core = Math.min(me.max.core * 0.6, me.hp.core + 4 * dt);
  if (C.regen && !me.down && G.t - G.lastHurt > 3.5) for (const k of ['la', 'ra', 'legs', 'core']) if (me.max[k] && me.hp[k] > 0 && me.hp[k] < me.max[k]) me.hp[k] = Math.min(me.max[k], me.hp[k] + C.regen * dt * (k === 'core' ? 1.4 : 1));
  // heat
  me.lock -= dt; me.od -= dt;
  const cool = C.cool * (me.lock > 0 ? 1.4 : 1);
  me.heat = Math.max(0, me.heat - cool * dt);
  if (me.heat >= C.heatCap && me.lock <= 0) { me.lock = 2.6; sfx('overheat'); banner('OVERHEAT', 'Weapons locked while the vents blow', 1.4); }
  // weapons
  let shield = null;
  for (const side of ['la', 'ra']) {
    me.cd[side] -= dt;
    const trig = side === 'la' ? (G.mouse.l || K.KeyJ) : (G.mouse.r || K.KeyK);
    if (trig && me.held && side === 'la') { if (!G.throwLatch) throwHeld(); G.throwLatch = true; continue; }
    if (trig && me.held && side === 'ra') { dropHeld(); G.mouse.r = false; continue; }
    if (!trig && side === 'la') G.throwLatch = false;
    if (me[side] && PARTS.arm[me[side]].kind === 'shield') { if (trig && !me.held && !busy && me.hp[side] > 0) shield = shield || side; continue; }
    if (trig && !me.held && !busy && me[side] && me.hp[side] > 0 && me.cd[side] <= 0 && me.lock <= 0) fireArm(side);
  }
  if (shield && !me.shieldUp) sfx('block', 0.35);
  me.shieldUp = shield;
  // weapon sway: the arms trail the view a little when you turn, more on slow-gripping legs
  let dyaw = angDiff(G.pYaw ?? me.yaw, me.yaw), dpit = me.pitch - (G.pPitch ?? me.pitch); if (Math.abs(dyaw) > 0.6) dyaw = dpit = 0; // a respawn or new match, not a turn
  const lag = 0.03 * clamp(8 / L.acc, 0.75, 1.5), idt = 1 / Math.max(dt, 1e-3); G.pYaw = me.yaw; G.pPitch = me.pitch;
  G.swX = lerp(G.swX || 0, clamp(dyaw * idt * lag, -0.2, 0.2), Math.min(1, dt * 10)); G.swY = lerp(G.swY || 0, clamp(-dpit * idt * lag, -0.14, 0.14), Math.min(1, dt * 10));
  // fp arm recoil + sway + bob
  for (const s2 of ['la', 'ra']) {
    const a = G.fpArms[s2]; if (!a || !a.userData.base) continue; a.userData.kick = Math.max(0, (a.userData.kick || 0) - dt * 6); const b = a.userData.base;
    const up = a.userData.raise = lerp(a.userData.raise || 0, me.shieldUp === s2 ? 1 : 0, Math.min(1, dt * 12)), sg = s2 === 'la' ? 1 : -1;
    a.position.set(b.x + Math.sin(me.bob) * 0.06 * bobK + G.swX + up * sg * 0.65, b.y - Math.abs(Math.cos(me.bob)) * 0.06 * bobK - (me.held ? 0.9 : 0) + G.swY - G.dip * 0.6 - up * 0.25, b.z + a.userData.kick * 0.5);
    if (a.userData.plate) a.userData.plate.rotation.y = sg * 1.15 * (1 - up);
    a.userData.swing = Math.max(0, (a.userData.swing || 0) - dt * 3.2); const sw = a.userData.swing, swA = sw > 0.6 ? (1 - sw) / 0.4 * 1.1 : sw * -1.6; a.rotation.x = 0.1 + a.userData.kick * 0.25 + (me.held ? 0.6 : 0) + (sw > 0 ? swA : 0); a.rotation.z = G.swX * 0.5;
  }
  fpFx(dt); // hot barrels, venting steam, the rail's ready glow, rocket reload flicker, the hammer's arc (fx.js)
  // camera: look is never smoothed; the body adds a small bob, a lean into strafes and the landing dip
  const sh = CFG.shake === 0 ? 0 : FX.shake; FX.shake = Math.max(0, FX.shake - dt * 2.2);
  const fov = clamp(CFG.fov || 78, 60, 100); if (R.cam.fov !== fov) { R.cam.fov = fov; R.cam.updateProjectionMatrix(); }
  const latV = me.vx * cy - me.vz * sy; G.tilt = lerp(G.tilt || 0, clamp(-latV / Math.max(L.speed, 1), -1.2, 1.2) * (me.legs === 'hover' ? 0.03 : 0.012), Math.min(1, dt * 6));
  R.cam.rotation.order = 'YXZ';
  R.cam.rotation.set(me.pitch + rnd(-1, 1) * sh * 0.03 - G.dip * 0.05, me.yaw + rnd(-1, 1) * sh * 0.03, Math.sin(me.bob) * 0.011 * bobK + G.tilt + (me.down ? 0.35 : 0));
  G.eyeS = lerp(G.eyeS || eyeY(me), me.down ? 1.6 : me.hp.legs > 0 ? eyeY(me) : 2.2, Math.min(1, dt * 5));
  R.cam.position.set(me.x, me.y + G.eyeS + Math.abs(Math.cos(me.bob)) * 0.12 * bobK - G.dip + (me.legs === 'hover' && legsOk ? Math.sin(G.t * 2.6) * 0.04 : 0), me.z);
  // interactions
  updateInteract(dt);
  // alarms
  me.alarmT -= dt;
  if (me.heat > C.heatCap * 0.85 && me.alarmT <= 0 && !me.down) { sfx('alarm', 0.6); me.alarmT = 1.8; } // low armor has its own beep and heartbeat (mixTick in audio.js)
  // send state
  G.sendT -= dt;
  if (G.sendT <= 0) { G.sendT = 0.05; toHost({ t: 'st', s: [+me.x.toFixed(2), +me.y.toFixed(2), +me.z.toFixed(2), +me.yaw.toFixed(3), +me.pitch.toFixed(3), me.dead ? 2 : me.down ? 1 : 0, me.held || 0, me.od > 0 ? 1 : 0, (me.hp.la > 0 ? 1 : 0) | (me.hp.ra > 0 ? 2 : 0) | (me.hp.legs > 0 ? 4 : 0) | (me.shieldUp === 'la' ? 8 : me.shieldUp === 'ra' ? 16 : 0) | (G.fireT && G.t - (G.fireT.la ?? -9) < 0.12 ? 32 : 0) | (G.fireT && G.t - (G.fireT.ra ?? -9) < 0.12 ? 64 : 0), +hs.toFixed(1), +(me.hp.core / me.max.core).toFixed(2)] }); }
  fcTail(dt);
}

// a foot plants: thump, a little shake, scaled by how heavy the legs are
function footstep(me, L) {
  if (me.hp.legs <= 0) { sfx('step', 0.35); return; }
  if (me.legs === 'tread') { sfx('tread', 0.6); FX.shake = Math.max(FX.shake, 0.04); return; }
  const w = me.legs === 'sprinter' ? 0.6 : me.legs === 'hopper' ? 0.8 : 1;
  sfx('step', 0.75 * w); FX.shake = Math.max(FX.shake, 0.12 * w);
}
function ramCheck() {
  const me = G.me;
  for (const E of G.ev.values()) { if (me.rams.has(E.id)) continue; if (Math.hypot(E.x - me.x, E.z - me.z) < 2.4 + 1.6 * E.s) { me.rams.add(E.id); toHost({ t: 'hit', w: 'Ram', h: [[E.id, 'core', 55]], kb: [E.id, -Math.sin(me.yaw) * 22, -Math.cos(me.yaw) * 22] }); hitMark(true); FX.shake = 0.8; sfx('smash'); sparks(E.x, 3, E.z, 20, 12); } }
  for (const P of G.pv.values()) { if (me.rams.has('p' + P.id) || P.held) continue; if (Math.hypot(P.x - me.x, P.z - me.z) < 2 + PROPS[P.type].r) { me.rams.add('p' + P.id); toHost({ t: 'kick', id: P.id, vx: -Math.sin(me.yaw) * 26, vy: 8, vz: -Math.cos(me.yaw) * 26 }); sfx('smash'); } }
}
function boostPress() {
  const me = G.me; if (me.down || me.boostCd > 0) return;
  const cdk = me.cls === 'scout' ? 0.7 : 1;
  if (me.legs === 'sprinter') { me.dashT = 0.32; me.boostCd = 2.2 * cdk; me.rams.clear(); sfx('jet', 1); FX.shake = 0.3; }
  if (me.legs === 'hover' && me.fuel > 20) { sfx('jet', 0.8); FX.shake = Math.max(FX.shake, 0.15); }
  if (me.legs === 'tread' && me.ground) { me.boostCd = 4.5 * cdk; toHost({ t: 'stomp', x: me.x, z: me.z }); FX.shake = 1; sfx('boom', 0.8); dust(me.x, me.z, 30, 6); }
}

function aimTargets() { const a = []; for (const E of G.ev.values()) a.push(E.M.root); for (const v of G.rv.values()) if (!v.down && pvpFoe(v.id)) a.push(v.M.root); for (const P of G.pv.values()) if (P.id !== G.me.held) a.push(P.m); for (const m of STATIC_MESHES) a.push(m); return a; }
function hitInfo(obj) { let o = obj; const zone = obj.userData.zone; while (o) { if (o.userData.eid !== undefined) return { e: o.userData.eid, zone: zone || 'core' }; if (o.userData.rid !== undefined) return { e: 'r' + o.userData.rid, zone: zone || 'core' }; if (o.userData.pid !== undefined) return { p: o.userData.pid }; o = o.parent; } return {}; }
function muzzle(side) { const a = G.fpArms[side]; const v = new THREE.Vector3(0, 0, (a && a.userData.mz) || -3); if (a) a.localToWorld(v); return v; }

function fireArm(side) {
  const me = G.me, id = me[side], P = myStat(side); vsFired();
  me.cd[side] = P.rate / (me.od > 0 ? 1.6 : 1); (G.fireT || (G.fireT = {}))[side] = G.t; // the crew sees this arm fire (state flag bits 32, 64)
  if (me.od <= 0) me.heat += P.heat * (me.cls === 'assault' ? 0.85 : 1);
  if (P.sup) return fireSup(side, P, id);
  const arm = G.fpArms[side]; if (arm) arm.userData.kick = P.kind === 'flame' ? 0.15 : 1;
  const mz = muzzle(side), origin = R.cam.position.clone();
  if (P.kind === 'melee') { if (arm) { arm.userData.kick = 0; arm.userData.swing = 1; } sfx('throw', 0.8); setTimeout(() => G.me && !G.me.down && meleeHit(P.dmg, P.reach, 'Wrecking Hammer', 20, 1), 170); return; }
  if (P.kind === 'hook') return grapple(side, P, mz, origin);
  if (P.kind === 'flame') return flame(P, mz, origin);
  flash(mz.x, mz.y, mz.z, 2.5, 0.06, P.col);
  if (arm) fxMuzzle(arm, id, P.col, side); // star flash, muzzle smoke, autocannon brass (fx.js)
  sfx(id, 0.8);
  if (P.kind === 'proj') {
    const d = camFwd(new THREE.Vector3());
    toHost({ t: 'rocket', s: side, x: mz.x, y: mz.y, z: mz.z, vx: d.x * P.speed, vy: d.y * P.speed, vz: d.z * P.speed });
    return;
  }
  fireHits(P, id, mz, origin);
}
// hitscan guns (and the Gauss Shotgun): every pellet rays out, pierces if it can, with aim help on a near miss. P.kb shoves every enemy it hits
function fireHits(P, id, mz, origin) {
  const me = G.me, targets = aimTargets(), hits = {}, kbs = {}; let crit = false, any = false, firstE = null;
  const pellets = P.pellets || 1;
  for (let i = 0; i < pellets; i++) {
    const d = camFwd(new THREE.Vector3()); d.x += rnd(-1, 1) * P.spread; d.y += rnd(-1, 1) * P.spread; d.z += rnd(-1, 1) * P.spread; d.normalize();
    RAY.set(origin, d); RAY.far = P.range;
    const res = RAY.intersectObjects(targets, true);
    let end = origin.clone().addScaledVector(d, P.range), pierced = 0, hitE = false; const seen = new Set();
    for (const r of res) {
      const wid = wkPick(r), hi = wid !== undefined ? { p: 'w' + wid } : hitInfo(r.object);
      if (hi.e !== undefined) {
        if (P.fld) { if (seen.has(hi.e)) continue; seen.add(hi.e); } // a Gauss slug that punches through counts each mech once
        const k = hi.e + '|' + hi.zone; hits[k] = (hits[k] || 0) + P.dmg * (me.cls === 'sniper' && r.distance > 40 ? 1.2 : 1); hitE = true; any = true; if (hi.zone === 'vent') crit = true; if (!firstE && typeof hi.e === 'number') firstE = G.ev.get(hi.e);
        sparks(r.point.x, r.point.y, r.point.z, 5, 7, hi.zone === 'vent' ? [1, 0.9, 0.2] : hi.zone === 'shield' ? [0.4, 0.75, 1] : [1, 0.6, 0.3]); if (hi.zone === 'shield' && firstE) firstE.shHit = G.t + 0.12;
        if (P.kb && typeof hi.e === 'number') kbs[hi.e] = [d.x * P.kb, d.z * P.kb];
        if (P.pierce && hi.zone !== 'shield' && ++pierced < (P.pierceN || 3)) continue;
        end = r.point; break;
      }
      if (hi.p !== undefined) { const k = 'p' + hi.p; hits[k] = (hits[k] || 0) + P.dmg; any = true; impact(r.point.x, r.point.y, r.point.z, surfKind(r), id === 'rail'); end = r.point; if (wid !== undefined) wkShotMark(r, id === 'rail'); break; }
      end = r.point; const sk = surfKind(r); impact(r.point.x, r.point.y, r.point.z, sk, id === 'rail'); if (id === 'rail' && sk === 'dirt') scorch(r.point.x, r.point.y, r.point.z, 0.9); wkShotMark(r, id === 'rail'); break; // sparks, dirt, glass or grit by what it hit (fx.js)
    }
    // aim assist for keyboard and laptop players: a near miss on an enemy counts as a body hit
    if (!hitE) {
      let best = null, bd = PAD.act ? 0.055 : TOUCH.act ? 0.07 : 0.04; // a little wider on a controller, wider still on touch
      const cands = [...G.ev.values()]; for (const v of G.rv.values()) if (!v.down && pvpFoe(v.id)) cands.push({ id: 'r' + v.id, x: v.x, y: v.y, z: v.z, s: bigS(v.id) });
      for (const E of cands) {
        TMP.set(E.x - origin.x, E.y + 2.6 * E.s - origin.y, E.z - origin.z); const dist = TMP.length(); if (dist > P.range || dist > end.distanceTo(origin) + 2) continue;
        const ang = TMP.normalize().angleTo(d) - Math.atan(1.2 * E.s / dist) * 0.6; if (ang < bd) { bd = ang; best = E; }
      }
      if (best) { const k = best.id + '|core'; hits[k] = (hits[k] || 0) + P.dmg * 0.8; any = true; if (P.kb && typeof best.id === 'number') kbs[best.id] = [d.x * P.kb, d.z * P.kb]; if (!firstE && typeof best.id === 'number') firstE = best; end = new THREE.Vector3(best.x, best.y + 2.6 * best.s, best.z); sparks(end.x, end.y, end.z, 4, 6); }
    }
    const w = id === 'rail' ? 0.22 : id === 'scatter' ? 0.05 : id === 'gauss' ? 0.1 : 0.09;
    tracer(mz.x, mz.y, mz.z, end.x, end.y, end.z, P.col, w, id === 'rail' ? 0.25 : id === 'gauss' ? 0.14 : 0.06);
    if (i < 3) toHost({ t: 'tr', a: [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1), +end.x.toFixed(1), +end.y.toFixed(1), +end.z.toFixed(1), P.col, w] });
  }
  // the arc jumps from the first enemy it hits to the nearest others
  if (P.chain && firstE) {
    let from = firstE; const done = new Set([firstE.id]);
    for (let c = 0; c < P.chain; c++) {
      let nb = null, nd = 16; for (const E of G.ev.values()) { if (done.has(E.id)) continue; const dd = Math.hypot(E.x - from.x, E.z - from.z); if (dd < nd) { nd = dd; nb = E; } }
      if (!nb) break; done.add(nb.id); const k = nb.id + '|core'; hits[k] = (hits[k] || 0) + P.dmg * 0.6; any = true;
      const a = [+from.x.toFixed(1), +(from.y + 2.6 * from.s).toFixed(1), +from.z.toFixed(1), +nb.x.toFixed(1), +(nb.y + 2.6 * nb.s).toFixed(1), +nb.z.toFixed(1), P.col, 0.07];
      tracer(a[0], a[1], a[2], a[3], a[4], a[5], P.col, 0.07, 0.15); toHost({ t: 'tr', a }); sparks(a[3], a[4], a[5], 6, 6, [0.6, 0.8, 1]); from = nb;
    }
  }
  if (any) {
    const h = Object.entries(hits).map(([k, v]) => k[0] === 'p' ? ['p' + k.slice(1), 'prop', v] : k[0] === 'r' ? [k.split('|')[0], k.split('|')[1], v] : [+k.split('|')[0], k.split('|')[1], v]);
    const kb = Object.entries(kbs).map(([k, v]) => [+k, +v[0].toFixed(1), +v[1].toFixed(1)]); toHost(kb.length ? { t: 'hit', w: P.name, h, kbs: kb } : { t: 'hit', w: P.name, h }); hitMark(crit); sfx(crit ? 'crit' : 'hit', 0.5);
  }
}
// a cone of fire in front of the cockpit: hits every enemy, pilot (in versus) and prop in it that no wall shields
function flame(P, mz, o) {
  const me = G.me, d = camFwd(new THREE.Vector3()), cosC = Math.cos(P.cone), h = []; let any = false; G.flameN = (G.flameN || 0) + 1;
  for (let i = 0; i < 6; i++) { const sp = rnd(15, 24); emit(i % 3 ? 0 : 1, mz.x, mz.y, mz.z, (d.x + rnd(-0.17, 0.17)) * sp + me.vx, (d.y + rnd(-0.08, 0.15)) * sp, (d.z + rnd(-0.17, 0.17)) * sp + me.vz, 1, rnd(0.35, 0.65), 0.1, rnd(0.4, 0.7), -2); }
  if (G.flameN % 2) { sfx('flamer', 0.7); flash(mz.x, mz.y, mz.z, 1.8, 0.1, P.col); }
  const V = new THREE.Vector3();
  const inCone = (x, y, z, r) => { V.set(x - o.x, y - o.y, z - o.z); const L = V.length(); if (L - r > P.range) return false; if (L > r + 1 && V.dot(d) / L < cosC - r / L * 0.5) return false; V.divideScalar(L || 1); RAY.set(o, V); RAY.far = Math.max(0.1, L - r); return !RAY.intersectObjects(STATIC_MESHES, true).length; };
  for (const E of G.ev.values()) if (inCone(E.x, E.y + 2.5 * E.s, E.z, 1.5 * E.s)) { h.push([E.id, 'core', P.dmg]); any = true; if (Math.random() < 0.3) sparks(E.x, E.y + 2.5 * E.s, E.z, 2, 4, [1, 0.5, 0.1]); }
  for (const v of G.rv.values()) if (!v.down && pvpFoe(v.id) && inCone(v.x, v.y + 2.5, v.z, 1.5)) { h.push(['r' + v.id, 'core', P.dmg]); any = true; }
  for (const Q of G.pv.values()) if (Q.id !== me.held && !Q.held && Q.type !== 'pillar' && inCone(Q.x, Q.y + 1, Q.z, PROPS[Q.type].r)) h.push(['p' + Q.id, 'prop', P.dmg * 0.5]);
  if (h.length) toHost({ t: 'hit', w: P.name, h });
  if (any && G.flameN % 3 === 0) hitMark(false);
  if (G.flameN % 3 === 0) { const e = o.clone().addScaledVector(d, P.range * 0.7); toHost({ t: 'tr', k: 'f', a: [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1), +e.x.toFixed(1), +e.y.toFixed(1), +e.z.toFixed(1), P.col, 0.45] }); }
}
// close-range smash in front of the cockpit: hammer swings and the shoulder bash
function meleeHit(dmg, reach, wname, kbF, big) {
  if (G.me.cls === 'brawler') dmg *= 1.2;
  const me = G.me, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw), ox = me.x, oz = me.z, ey = me.y + eyeY(me);
  const h = [], kbs = []; let any = false;
  const d = camFwd(new THREE.Vector3()); RAY.set(R.cam.position, d); RAY.far = reach + 2;
  const direct = RAY.intersectObjects(aimTargets(), true)[0], dz0 = direct ? hitInfo(direct.object) : {};
  const inArc = (x, z, r) => { const dx = x - ox, dz = z - oz, dist = Math.hypot(dx, dz) - r; if (dist > reach) return false; return dist < 1 || (dx * fx + dz * fz) / Math.hypot(dx, dz) > 0.55; };
  for (const E of G.ev.values()) if (inArc(E.x, E.z, 1.5 * E.s)) {
    let zone = dz0.e === E.id ? dz0.zone : (me.pitch < -0.25 ? 'legs' : 'core');
    h.push([E.id, zone, dmg]); kbs.push([E.id, fx * kbF, fz * kbF]); any = true; sparks(E.x, E.y + 2.5 * E.s, E.z, 25, 12); if (zone === 'vent') hitMark(true);
  }
  for (const v of G.rv.values()) if (!v.down && pvpFoe(v.id) && inArc(v.x, v.z, 1.5)) { h.push(['r' + v.id, 'core', dmg]); any = true; sparks(v.x, v.y + 2.5, v.z, 20, 10); }
  for (const P of G.pv.values()) if (P.id !== me.held && !P.held && inArc(P.x, P.z, PROPS[P.type].r)) {
    any = true; sparks(P.x, P.y + 1, P.z, 12, 8);
    if (P.type === 'pillar') h.push(['p' + P.id, 'prop', dmg * 1.4]); else { toHost({ t: 'kick', id: P.id, vx: fx * kbF * 1.6, vy: 7, vz: fz * kbF * 1.6 }); h.push(['p' + P.id, 'prop', dmg * 0.3]); }
  }
  for (const id of wkNear(ox, oz, inArc)) { h.push(['pw' + id, 'prop', dmg]); any = true; }
  if (h.length) toHost({ t: 'hit', w: wname, h, kbs });
  if (any) { FX.shake = Math.max(FX.shake, big ? 0.9 : 0.5); sfx('smash', 1); hitMark(false); flash(ox + fx * 4, ey - 1, oz + fz * 4, 3, 0.12); }
  else { sfx('step', 0.6); dust(ox + fx * 4, oz + fz * 4, 6, 1.5); FX.shake = Math.max(FX.shake, 0.25); }
}
function bash() {
  const me = G.me; if (me.down || (G.bashT || 0) > G.t || (G.hold && G.hold.kind === 'scav')) return;
  G.bashT = G.t + 1.5; vsFired(); me.vx += -Math.sin(me.yaw) * 16; me.vz += -Math.cos(me.yaw) * 16; FX.shake = 0.3; sfx('jet', 0.6);
  setTimeout(() => G.me && !G.me.down && meleeHit(38, 3.8, 'Shoulder Bash', 13, 0), 140);
}
function grapple(side, P, mz, origin) {
  const me = G.me, d = camFwd(new THREE.Vector3()); RAY.set(origin, d); RAY.far = P.range;
  const r = RAY.intersectObjects(aimTargets(), true)[0];
  sfx('throw', 0.7);
  if (!r) { const e = origin.clone().addScaledVector(d, P.range); tracer(mz.x, mz.y, mz.z, e.x, e.y, e.z, P.col, 0.05, 0.25); me.cd[side] = 0.4; return; }
  const p = r.point, hi = hitInfo(r.object); tracer(mz.x, mz.y, mz.z, p.x, p.y, p.z, P.col, 0.06, 0.45); sparks(p.x, p.y, p.z, 8, 5, [0.6, 0.8, 1]);
  toHost({ t: 'tr', a: [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1), +p.x.toFixed(1), +p.y.toFixed(1), +p.z.toFixed(1), P.col, 0.06] });
  const E = hi.e !== undefined && typeof hi.e === 'number' ? G.ev.get(hi.e) : null;
  const prop = hi.p !== undefined ? G.pv.get(hi.p) : null;
  if (prop && PROPS[prop.type].grab && !prop.held && !me.held) { me.held = prop.id; toHost({ t: 'grab', id: prop.id }); sfx('grab'); FX.shake = 0.4; banner('', 'Yanked a ' + prop.type, 0.8); return; }
  if (E && E.s <= 1.3) { const dx = me.x - E.x, dz = me.z - E.z, L = Math.hypot(dx, dz) || 1; toHost({ t: 'hit', w: 'Grapple Hook', h: [[E.id, 'core', P.dmg]], kbs: [[E.id, dx / L * Math.min(34, L * 1.6), dz / L * Math.min(34, L * 1.6)]] }); hitMark(false); return; }
  // otherwise zip toward the hook point
  const dx = p.x - me.x, dy = p.y - me.y, dz = p.z - me.z, L = Math.hypot(dx, dy, dz) || 1, sp = Math.min(42, 14 + L * 0.8);
  me.vx = dx / L * sp; me.vz = dz / L * sp; me.vy = Math.max(8, dy / L * sp + 7); me.ground = false; me.zipT = 0.7; FX.shake = 0.35;
}
function hitMark(crit) { const h = $('hit'); h.className = crit ? 'crit' : ''; h.style.opacity = 1; clearTimeout(h._t); h._t = setTimeout(() => h.style.opacity = 0, 120); }

// ---------- grabbing, throwing, scavenging, reboots ----------
function heldPose(x, y, z, yaw, type) { const r = PROPS[type].r; return [x - Math.sin(yaw) * (2.2 + r), y + 1.5, z - Math.cos(yaw) * (2.2 + r)]; }
function findInteract() {
  const me = G.me; if (me.down) return null;
  if (hackIs(NET.myId)) return hackFind(me); // a hacked mech can only lift and throw (hack.js)
  let best = null, bd = 5.5;
  if (!G.vs) for (const v of G.rv.values()) if (v.down && !v.dead) { const d = Math.hypot(v.x - me.x, v.z - me.z); if (d < bd) { bd = d; best = { kind: 'rev', id: v.id, name: v.name }; } }
  if (best) return best;
  const dr = dropNear(me); if (dr) return dr;
  const fw = frankNear(me); if (fw) return fw; // an arm to rip off a scrapped pilot's wreck (hack.js)
  bd = 4;
  for (const K of G.kv.values()) { const d = Math.hypot(K.x - me.x, K.z - me.z); if (d < bd) { bd = d; best = { kind: 'scav', id: K.id, slot: K.slot, part: K.part, ammo: K.ammo, kit: K.kit, mod: K.mod, mk: K.mk, mods: K.mods, no: isSup(K.part) && G.titanMode && G.titan === NET.myId ? 'The Titan cannot use super weapons' : '' }; } }
  if (best) return best;
  if (me.held) return { kind: 'throw' };
  const cn = consoleNear(me); if (cn) return cn;
  const reach = 3.2 * PARTS.core[me.core].grab; bd = 99;
  for (const P of G.pv.values()) {
    if (P.held || !PROPS[P.type].grab) continue;
    const dx = P.x - me.x, dz = P.z - me.z, d = Math.hypot(dx, dz) - PROPS[P.type].r; if (d > reach) continue;
    const dot = (dx * -Math.sin(me.yaw) + dz * -Math.cos(me.yaw)) / (Math.hypot(dx, dz) || 1); if (dot < 0.4) continue;
    if (d < bd) { bd = d; best = { kind: 'grab', id: P.id, type: P.type }; }
  }
  return best;
}
function armForPart() { const me = G.me; if (me.hp.la <= 0 || !me.la) return 'la'; if (me.hp.ra <= 0 || !me.ra) return 'ra'; return (me.hp.la / me.max.la) <= (me.hp.ra / me.max.ra) ? 'la' : 'ra'; }
function updateInteract(dt) {
  const me = G.me, it = findInteract(); G.hint = it;
  const pr = $('prompt'), glw = it && it.kind === 'scav' ? pkCss(it) : ''; pr.classList.toggle('sup', !!glw);
  if (G.hold) {
    const h = G.hold; const still = it && it.kind === h.kind && it.id === h.id;
    if (!G.keys.KeyE || !still) { G.hold = null; }
    else {
      h.t += dt; $('pbar').style.width = Math.min(100, h.t / h.need * 100) + '%';
      if (h.kind === 'scav') { FX.shake = Math.max(FX.shake, 0.12); if ((h.c = (h.c || 0) - dt) <= 0) { h.c = 0.28; sfx('clank', 0.7); const m = muzzle('la'); sparks(m.x, m.y - 0.5, m.z, 6, 5); } }
      if (h.t >= h.need) { if (h.kind === 'scav') toHost({ t: 'scav', id: h.id, slot: h.slot }); else if (h.kind === 'open') toHost({ t: 'open', id: h.id }); else if (h.kind === 'hz') consoleUse(h); else if (h.kind === 'rip') frankDone(h); else toHost({ t: 'rev', id: h.id }); G.hold = null; }
    }
  }
  if (!it) { if (!G.locked && !PAD.act && !TOUCH.act) { pr.classList.remove('hide'); const t = 'Click the screen to aim with the mouse'; if ($('ptx')._h !== t) { $('ptx').innerHTML = t; $('ptx')._h = t; } $('prog').style.display = 'none'; } else pr.classList.add('hide'); return; }
  pr.classList.remove('hide');
  let txt = '';
  if (it.kind === 'rev') txt = `Hold ${keyGlyph('use')} to reboot ${esc(it.name)}`;
  if (it.kind === 'scav') txt = scavText(it).replace(/<kbd>E<\/kbd>/g, keyGlyph('use')).replace(/<kbd>G<\/kbd>/g, keyGlyph('swap'));
  if (glw) pr.style.setProperty('--sc', glw);
  if (it.kind === 'open') txt = `Hold ${keyGlyph('use')} to crack open the airdrop <small>(rare parts and a repair kit)</small>`;
  if (it.kind === 'hz') txt = consoleText(it);
  if (it.kind === 'throw') txt = `${keyGlyph('click')} or ${keyGlyph('use')} to throw · ${keyGlyph('drop')} to drop`;
  if (it.kind === 'grab') txt = `${keyGlyph('use')} to pick up the ${it.type} as a shield`;
  if (it.kind === 'rip') txt = frankText(it);
  if ($('ptx')._h !== txt) { $('ptx').innerHTML = txt; $('ptx')._h = txt; }
  $('prog').style.display = G.hold ? '' : 'none';
}
function interactPress() {
  const it = G.hint, me = G.me; if (!it || me.down) return;
  const fast = me.cls === 'engineer' ? 0.5 : 1;
  if (it.kind === 'rev') G.hold = { kind: 'rev', id: it.id, t: 0, need: 2.4 * fast };
  else if (it.kind === 'scav' && !it.no && !it.bad) G.hold = { kind: 'scav', id: it.id, slot: it.slot2, t: 0, need: (it.kit ? 1 : 1.8) * fast };
  else if (it.kind === 'open') G.hold = { kind: 'open', id: it.id, t: 0, need: 1.6 };
  else if (it.kind === 'rip') G.hold = frankHold(it);
  else if (it.kind === 'hz') { if (it.ready) G.hold = { kind: 'hz', id: it.id, t: 0, need: 0.7 }; }
  else if (it.kind === 'throw') throwHeld();
  else if (it.kind === 'grab') { me.held = it.id; toHost({ t: 'grab', id: it.id }); sfx('grab'); FX.shake = 0.3; }
}
function throwHeld() {
  const me = G.me; if (!me.held) return; vsFired();
  const d = camFwd(new THREE.Vector3()), pw = 30 * (PARTS.core[me.core].grab > 1 ? 1.5 : 1) * (me.od > 0 ? 1.3 : 1);
  toHost({ t: 'throw', id: me.held, vx: d.x * pw, vy: d.y * pw + 6, vz: d.z * pw }); me.held = null; sfx('throw'); FX.shake = 0.4;
}
function dropHeld() { const me = G.me; if (!me.held) return; toHost({ t: 'throw', id: me.held, vx: 0, vy: 0, vz: 0 }); me.held = null; }
function overdrive() { const me = G.me; if (me.ult < 100 || me.down) return; me.ult = 0; me.od = 8; me.heat = 0; me.lock = 0; sfx('ult'); banner('OVERDRIVE', 'No heat, faster fire, half damage taken', 1.4); toHost({ t: 'snd', n: 'ult' }); }
function vent() { const me = G.me; if (me.ventT > G.t || me.heat < 5) return; me.heat *= 0.35; me.lock = Math.max(me.lock, 1.1); me.ventT = G.t + 4; sfx('vent'); $('steam').style.opacity = 0.9; setTimeout(() => $('steam').style.opacity = 0, 900); }

// ---------- messages arriving at every client (host included) ----------
function onClient(m) {
  const me = G.me;
  switch (m.t) {
    case 'lobby': G.roster = m.players; G.lobbyTms = m.tms; G.lobbyKg = m.kg; G.lobbyMode = m.mode; G.lobbyOpts = m.opts; G.lobbyCd = m.cd | 0; renderLobby(); break;
    case 'chat': case 'mk': commsMsg(m); break;
    case 'start': startMatch(m); break;
    case 's': if (G.mode === 'game') applySnap(m); break;
    case 'pj': if (G.mode === 'game') { if (ESPEED[m.k]) foeShot(m); const v = projMesh(m.k); if (m.k === 'pshock') { v.material = glow(PARTS.arm.shock.col); v.scale.setScalar(0.5); } v.position.set(m.x, m.y, m.z); TMP.set(m.vx, m.vy, m.vz); v.lookAt(m.x + m.vx, m.y + m.vy, m.z + m.vz); R.scene.add(v); if (m.k === 'pmortar' || m.k === 'emortar') { if (!me || m.k === 'emortar' || Math.hypot(m.x - me.x, m.z - me.z) > 6) { sfxAt('mortar', m.x, m.z, 1); smoke(m.x, m.y, m.z, 6, 2, 0.3, 1.5); flash(m.x, m.y, m.z, 4, 0.15, PARTS.arm.mortar.col); } } else if (m.k !== 'prock' && m.k !== 'pshock') { emit(0, m.x, m.y, m.z, 0, 0, 0, 1, 0.5, 0.2, 0.12, 0); if (Math.random() < 0.4) flash(m.x, m.y, m.z, 1.2, 0.06, 0xff6030); } G.jv.set(m.id, { m: v, vx: m.vx, vy: m.vy, vz: m.vz, k: m.k, g: m.g || 0 }); if (m.k !== 'prock' && m.k !== 'pshock') sfxAt(m.k === 'rail' ? 'rail' : m.k === 'rockets' ? 'rockets' : 'ebolt', m.x, m.z, 0.6); } break;
    case 'px': { const v = G.jv.get(m.id); if (v) { R.scene.remove(v.m); G.jv.delete(m.id); } if (m.b) explosion(m.x, m.y, m.z, m.b); else impact(m.x, m.y, m.z, m.y - groundAt(m.x, m.z, m.y + 0.5) < 0.6 ? 'dirt' : 'metal'); break; }
    case 'tr': if (m.from !== NET.myId) { const a = m.a; if (m.k === 'j') supTrace(a, false); else if (m.k === 'f') { for (let i = 0; i < 14; i++) { const f = rnd(0.25, 1), L = Math.hypot(a[3] - a[0], a[4] - a[1], a[5] - a[2]) || 1, sp = rnd(13, 20); emit(i % 3 ? 0 : 1, a[0], a[1], a[2], (a[3] - a[0]) / L * sp + rnd(-2.5, 2.5), (a[4] - a[1]) / L * sp + rnd(-1, 2), (a[5] - a[2]) / L * sp + rnd(-2.5, 2.5), 1, rnd(0.35, 0.65), 0.1, rnd(0.4, 0.7) * f + 0.2, -2); } if (Math.random() < 0.6) sfxAt('flamer', a[0], a[2], 0.45); } else { tracer(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], 0.07); sfxAt('autocannon', a[0], a[2], 0.3); } } break;
    case 'boom': explosion(m.x, m.y, m.z, m.s); wallScorch(m.x, m.y, m.z, m.s); break;
    case 'dust': dust(m.x, m.z, m.n || 12, m.s || 3); if (m.shake && me) FX.shake = Math.max(FX.shake, m.shake / (1 + Math.hypot(m.x - me.x, m.z - me.z) / 25)); if (m.snd) sfxAt('step', m.x, m.z, 1.2); break;
    case 'limb': { const E = G.ev.get(m.id); if (E) dropLimb(E, m.side); break; }
    case 'edie': { const E = G.ev.get(m.id); if (E && m.by === NET.myId) killConfirm(E.type === 'boss' ? 'JUGGERNAUT' : (ENEMIES[E.type] || {}).name); if (E) { mechDeath(E); G.ev.delete(m.id); } break; } // it topples, burns a beat and blows (fx.js)
    case 'kill': feed(m.txt); break;
    case 'kc': if (m.to === NET.myId) killConfirm(String(m.n || '').slice(0, 14), 1); break;
    case 'png': toHost({ t: 'pong', c: m.c }); break;
    case 'pings': G.pings = m.p && typeof m.p === 'object' ? m.p : {}; break;
    case 'pk+': { const ex = pkEx(m), T = PARTS[SLOTKIND[m.slot] || m.slot]; if (!T || (!ex.kit && !hasOwn(T, m.part) && !isSup(m.part))) break; const v = pickupModel(m.slot, m.part, ex); v.position.set(m.x, groundAt(m.x, m.z, 30), m.z); R.scene.add(v); G.kv.set(m.id, Object.assign({ id: m.id, slot: m.slot, part: m.part, x: m.x, z: m.z, m: v, ammo: m.ammo }, ex)); break; }
    case 'pk-': { const K = G.kv.get(m.id); if (K) { R.scene.remove(K.m); G.kv.delete(m.id); } if (G.scavPick && G.scavPick.id === m.id) G.scavPick = null; if (m.by === NET.myId && me) { if (m.kit) applyKit(m); else applyPart(m.slot, m.part, m.ammo, m.mk || (m.mods && m.mods.length) ? upsOf({ [m.slot]: { t: m.mk | 0, m: m.mods || [] } }, { [m.slot]: m.part })[m.slot] : null); } break; }
    case 'stun': for (const id of m.ids || []) { const E = G.ev.get(id); if (E) { E.stunT = G.t + (+m.d || 0); flash(E.x, E.y + 3 * E.s, E.z, 4, 0.3, PARTS.arm.shock.col); sparks(E.x, E.y + 3 * E.s, E.z, 14, 8, [0.65, 0.95, 1]); } } break;
    case 'supdrop': supDropMsg(m); break;
    case 'ps': addPropView(m.p); break;
    case 'pd': { const P = G.pv.get(m.id); if (P && m.q) { R.scene.remove(P.m); G.pv.delete(m.id); smoke(P.x, P.y + 1, P.z, 6, 1, 0.2, 2); break; } if (P) { if (P.type === 'pillar') { for (let i = 0; i < 14; i++) debris(P.x + rnd(-1, 1), rnd(1, 8), P.z + rnd(-1, 1), 0x8a8580, rnd(0.6, 1.4)); dust(P.x, P.z, 20, 3); sfxAt('smash', P.x, P.z, 1); } else if (!PROPS[P.type].boom) { for (let i = 0; i < 6; i++) debris(P.x, P.y + 1, P.z, 0x6a4a2a, rnd(0.4, 0.9)); sfxAt('smash', P.x, P.z, 1); } R.scene.remove(P.m); G.pv.delete(m.id); if (P.col) { const i = COL.indexOf(P.col); if (i >= 0) COL.splice(i, 1); } if (me && me.held === m.id) me.held = null; } break; }
    case 'dmg': if (me && m.to === NET.myId && !vsMyShield()) { takeDamage(m.a, m.z, m.x, m.zz); if (m.kb && !me.down) { me.vx += m.kb[0]; me.vz += m.kb[1]; me.vy = Math.max(me.vy, 4); me.ground = false; } } break;
    case 'mwarn': case 'vwarn': case 'ewind': case 'shbrk': case 'shup': foeMsg(m); break;
    case 'rev': if (me && m.to === NET.myId && me.down && !me.dead) { me.down = false; me.revived = true; me.hp.core = me.max.core * 0.45; if (me.hp.legs <= 0) me.hp.legs = me.max.legs * 0.3; $('downed').classList.add('hide'); banner('REBOOTED', 'Back in the fight', 1.2); sfx('boot'); } break;
    case 'wave': G.wave = m.n; G.wstate = m.st; if (m.st === 'fight') { G.wev = m.ev || null; const EV = WEVENTS[m.ev]; banner('WAVE ' + m.n + (EV ? ': ' + EV[0] : ''), EV ? EV[1] : m.n % 5 === 0 ? 'Juggernaut inbound' : m.n === 1 ? 'Hold the yard' : 'Incoming drop', EV ? 3.2 : 2.2); sfx('wave'); if (EV) foeSfx('event'); } else if (m.st === 'clear') { banner('WAVE CLEARED', 'Patched up 35%. Scavenge while you can', 2.4); if (me) repair(0.35); sfx('pickup'); } break;
    case 'pinfo': updateRemoteInfo(m.p); break;
    case 'snd': if (m.n === 'horn') { const v = G.rv.get(m.from); sfxAt('horn', v ? v.x : 0, v ? v.z : 0, 1); } else if (m.n === 'ult') sfx('ult', 0.4); else if (m.n === 'throw') sfx('throw', 0.8); else supSnd(m); break;
    case 'charge': { const E = G.ev.get(m.id); if (E) { E.charge = m.d; sfxAt('charge', E.x, E.z, 1); } break; }
    case 'over': gameOver(m); break;
    case 'gone': { const v = G.rv.get(m.id); if (v) { disposeMech(v.M); v.tag.remove(); G.rv.delete(m.id); feed(`<b>${esc(v.name)}</b> left the yard`); } break; }
    case 'ult': if (me) me.ult = Math.min(100, me.ult + m.a * myStat('core').ult); break;
    case 'tolobby': if (!NET.host) backToLobby(); break;
    case 'full': toMenu(); msg(m.msg || 'That room is mid-match. Try again when it ends.'); break;
    case 'score': vsScore(m); break;
    case 'kgfx': case 'kgno': kingMsg(m); break; // Junk King (king.js)
    case 'kd': case 'sd': case 'zone': vsMsg(m); break; // the scrapped-by card, sudden death, the core moving (versus.js)
    case 'dfx': case 'dmk': rdClient(m); break; // a repair beam on you, a drone's mark (drone.js)
    case 'dfs': case 'dfn': case 'dff': dftClient(m); break; // the salvage draft (draft.js)
    case 'hk': case 'mg': case 'mgf': case 'fw': hackClient(m); break; // the hack, the magnet storm, wrecks to rip (hack.js)
    default: worldMsg(m); break;
    case 'titan': { const was = me && me.max.core > maxHp0(me).core + 1; G.titan = m.id; if (me && m.id === NET.myId) { me.max = maxHp(me); me.hp = Object.assign({}, me.max); banner('YOU ARE THE TITAN', 'Everyone is coming for you', 2.4); sfx('ult'); supTitan(); } else if (me && was) { me.max = maxHp(me); for (const k in me.hp) me.hp[k] = Math.min(me.hp[k], me.max[k]); } else { const v = G.rv.get(m.id); if (v) banner('NEW TITAN', v.name + ' is the Titan', 1.6); } break; }
  }
}
// up: the upgrades a part comes with (an elite part); a plain part comes stock. Either way it takes the place of the old part's upgrades
function applyPart(slot, part, ammo, up) {
  const me = G.me; supBolt(slot, part, ammo); me[slot] = part; me.up = me.up || {}; if (up && !isSup(part)) me.up[slot] = up; else if (!isSup(part)) delete me.up[slot];
  const mx = maxHp(me); me.max = mx; me.hp[slot] = mx[slot];
  if (slot === 'core') me.heat = 0;
  buildFpArms(); sendInfo(); sfx('pickup');
  if (isSup(part)) supOnline(slot, part); else banner(up ? 'ELITE PART' : 'BOLTED ON', upName(SLOTKIND[slot], part, up, 1), 1.4);
}
// a kit from the scrap: a Mk tier or a mod for the part in that slot (and that part fully repaired), or salvage that patches every limb
function applyKit(m) {
  const me = G.me, slot = m.slot; me.up = me.up || {};
  if (m.kit === 'fix') { repair(0.3); sfx('pickup'); banner('SALVAGE', 'Every limb patched 30%', 1.2); return; }
  const kind = SLOTKIND[slot], u0 = me.up[slot], alive = me.max[slot] > 0 && me.hp[slot] > 0; if (kitNo(m, slot, me[slot], u0, alive)) return;
  const u = { t: u0 ? u0.t | 0 : 0, m: u0 && u0.m ? u0.m.slice() : [] }; if (m.kit === 'mk') u.t = Math.min(MAXTIER, u.t + 1); else u.m.push(m.mod); me.up[slot] = u;
  me.max = maxHp(me); me.hp[slot] = me.max[slot]; buildFpArms(); sendInfo(); sfx('pickup'); sfx('supon', 0.35);
  if (m.kit === 'mk') banner('UPGRADED TO ' + TIERS[u.t].n.toUpperCase(), `${upName(kind, me[slot], u)}: ${tierFx(kind, me[slot])}`, 1.8); else banner('MOD FITTED', `${MODS[m.mod].name} on your ${partName(slot, me[slot])}: ${MODS[m.mod].fx}`, 1.8);
}
// a part's upgrades go when the limb is shot off; going down takes them all
function upLose(slot) { const me = G.me; if (!me.up) return; if (slot) delete me.up[slot]; else me.up = {}; me.max = maxHp(me); for (const k in me.hp) me.hp[k] = Math.min(me.hp[k], me.max[k]); }
function repair(f) { const me = G.me; if (me.down) return; for (const k of ['la', 'ra', 'legs', 'core']) if (me.max[k]) me.hp[k] = Math.min(me.max[k], Math.max(me.hp[k], 0) + me.max[k] * f); buildFpArms(); }
function takeDamage(a, zone, sx, sz) {
  const me = G.me; if (me.down) return;
  if (me.od > 0) a *= 0.5;
  if (me.cls === 'tank') a *= 0.9;
  // a raised Riot Shield soaks most of a hit from the front; the shield arm takes a share and can be broken off
  const sa = me.shieldUp;
  if (sa && sx !== undefined && me.hp[sa] > 0) { const dx = sx - me.x, dz = sz - me.z, L = Math.hypot(dx, dz) || 1; if ((dx * -Math.sin(me.yaw) + dz * -Math.cos(me.yaw)) / L > 0.4) { const SP = myStat(sa), bl = a * SP.block; a -= bl; me.hp[sa] -= bl * (SP.wear || 0.35); sfx('block', 0.8); const m = muzzle(sa); sparks(m.x, m.y + 1, m.z, 6, 6, [0.7, 0.9, 1]); if (me.hp[sa] <= 0) { me.hp[sa] = 0.01; zone = sa; a += 0.02; } } }
  if (!me.max[zone] || me.hp[zone] <= 0) zone = 'core';
  me.hp[zone] -= a;
  if (zone !== 'core' && me.hp[zone] <= 0) {
    me.hp.core += me.hp[zone] * 0.5; me.hp[zone] = 0;
    if (zone === 'la' || zone === 'ra') { const fa = G.fpArms[zone]; if (fa && fa.children.length) { const p = new THREE.Vector3(); fa.getWorldPosition(p); for (let i = 0; i < 5; i++) debris(p.x, p.y, p.z, 0x444444, 0.5); } if (isSup(me[zone])) supEject(zone, true); upLose(zone); buildFpArms(); banner((zone === 'la' ? 'LEFT' : 'RIGHT') + ' ARM LOST', 'Bolt on a new weapon from the scrap', 1.6); sfx('alarm'); }
    if (zone === 'legs') { upLose('legs'); banner('LEGS BLOWN OFF', 'Crawling on your stumps. Bolt on new legs', 1.8); FX.shake = 1.2; sfx('smash', 1.2); sfx('alarm'); sparks(me.x, me.y + 1, me.z, 30, 10); for (let i = 0; i < 4; i++) debris(me.x + rnd(-1, 1), me.y + 1.5, me.z + rnd(-1, 1), 0x3a3d42, rnd(0.6, 1.1)); }
    sendInfo();
  }
  G.hurtT = 0.35; G.lastHurt = G.t; sfx('hurt', 0.7); FX.shake = Math.max(FX.shake, Math.min(0.7, a / 25));
  if (sx !== undefined) G.hurtDir = Math.atan2(sx - me.x, sz - me.z);
  if (me.hp.core <= 0) { me.hp.core = 0; me.down = true; if (me.held) dropHeld(); G.hold = null; $('downed').classList.remove('hide'); sfx('overheat'); toHost({ t: 'down', fw: frankArms(), sup: G.vs ? supLoss() : undefined }); upLose(); buildFpArms(); sendInfo();
    if (!G.vs) { const crew = G.rv.size > 0; me.bleed = me.revived || !crew ? 0 : 25; if (me.revived || !crew) die(); }
    if (G.vs) { vsDownCard(4); setTimeout(respawnVs, 4000); } }
}
function die() {
  const me = G.me; me.dead = true; me.down = true; G.spec = null; toHost({ t: 'dead', sup: supLoss() }); upLose();
  banner('SCRAPPED', 'Your mech is done for this run', 2);
}
// dead pilots watch through a teammate's eyes
function spectate(dt) {
  const alive = [...G.rv.values()].filter(v => !v.down);
  for (const v of G.rv.values()) v.M.root.visible = true;
  let v = G.rv.get(G.spec); if (!v || v.down) { v = alive[0]; G.spec = v ? v.id : null; }
  const d = $('downed').firstChild;
  if (!v) { const t = 'SCRAPPED<small>No one left standing</small>'; if (d._h !== t) { d.innerHTML = t; d._h = t; } return false; }
  v.M.root.visible = false;
  R.cam.rotation.order = 'YXZ'; R.cam.rotation.set(v.pitch || 0, v.yaw, 0); R.cam.position.set(v.x, v.y + eyeY(v.info || { legs: 'strider' }), v.z);
  const t = `SCRAPPED<small>Watching ${esc(v.name)} · ${keyGlyph('next')} to switch</small>`; if (d._h !== t) { d.innerHTML = t; d._h = t; }
  for (const s of ['la', 'ra']) if (G.fpArms[s]) G.fpArms[s].visible = false;
  return true;
}
function specNext() { const alive = [...G.rv.values()].filter(v => !v.down); if (!alive.length) return; const i = alive.findIndex(v => v.id === G.spec); G.spec = alive[(i + 1) % alive.length].id; }
function respawnVs() {
  const me = G.me; if (!me || G.mode !== 'game') return;
  const best = vsSpawnPick(); // far from everyone; in teams, clear of the enemy and near a teammate (versus.js)
  me.x = best[0]; me.z = best[1]; me.y = groundAt(me.x, me.z, 10); me.yaw = Math.atan2(me.x, me.z); me.down = false; me.up = {}; me.max = maxHp(me); me.hp = Object.assign({}, me.max); me.heat = 0; me.lock = 0;
  $('downed').classList.add('hide'); buildFpArms(); sfx('boot'); banner('BACK IN', 'Get them back', 1); vsRespawned(me); frankRespawn(me);
}
function dropLimb(E, side) {
  const A = E.M.arms[side]; if (!A || !A.visible) return; const p = new THREE.Vector3(); A.getWorldPosition(p);
  A.visible = false; const c = A.clone(); c.visible = true; c.scale.setScalar(E.s); c.rotation.set(A.rotation.x, E.yaw, 0); const sx = side === 'la' ? -1 : 1, cy = Math.cos(E.yaw), sy = Math.sin(E.yaw);
  debris(p.x, p.y, p.z, 0, 1, cy * sx * rnd(5, 8) + rnd(-2, 2), rnd(7, 10), -sy * sx * rnd(5, 8) + rnd(-2, 2), c); limbFx(E, side, p, c); sfxAt('smash', p.x, p.z, 1); // it spins off trailing smoke, the mech staggers (fx.js)
}

// ---------- applying the host's snapshot ----------
function addPropView(p) {
  const [id, type, x, y, z, ry] = p; if (G.pv.has(id)) return;
  const m = propModel(type, id * 7 + 3); m.position.set(x, y, z); m.rotation.y = ry; m.userData.pid = id; R.scene.add(m);
  const P = { id, type, x, y, z, m, held: 0, tx: x, ty: y, tz: z, rx: 0, ry, rz: 0 };
  if (type === 'pillar' && !NET.host) P.col = addCol(x, z, 2.6, 2.6, 0, 9, { pid: id });
  G.pv.set(id, P); corpseWreck(P);
}
function applySnap(m) {
  // enemies
  const seen = new Set();
  for (const e of m.e) {
    const [id, type, x, y, z, yaw, flags, hpf, sc] = e, el = e[9] | 0; seen.add(id);
    let E = G.ev.get(id);
    if (!E) E = foeAdd(id, type, x, y, z, yaw, sc, el);
    E.tx = x; E.ty = y; E.tz = z; E.tyaw = yaw; E.hpf = hpf; E.el = el;
    if ((E.flags & 4) && !(flags & 4)) dropLegsM(E.M);
    if ((E.flags & 1) && !(flags & 1)) dropLimb(E, 'la'); if ((E.flags & 2) && !(flags & 2)) dropLimb(E, 'ra');
    E.flags = flags;
  }
  if (m.full) for (const [id, E] of G.ev) if (!seen.has(id)) { disposeMech(E.M); G.ev.delete(id); }
  for (const p of m.p) {
    const [id, x, y, z, rx, ry, rz, held] = p; const P = G.pv.get(id); if (!P) continue;
    P.tx = x; P.ty = y; P.tz = z; P.rx = rx; P.ry = ry; P.rz = rz; P.held = held;
    if (G.me && G.me.held === id) { if (held !== NET.myId) { if (++G.heldMiss > 12) { G.me.held = null; G.heldMiss = 0; } } else G.heldMiss = 0; }
  }
  for (const s of m.pl) {
    const [id] = s; if (id === NET.myId) continue; const v = G.rv.get(id); if (!v) continue;
    v.tx = s[1]; v.ty = s[2]; v.tz = s[3]; v.tyaw = s[4]; v.pitch = s[5]; v.down = !!s[6]; v.dead = s[6] === 2; v.held = s[7]; v.od = s[8]; v.fl = s[9]; v.spd = s[10]; v.hpf = s[11];
  }
  if (m.ti !== undefined && !NET.host && m.ti !== G.titan && m.ti) onClient({ t: 'titan', id: m.ti });
  if (!NET.host) vsZoneSnap(m.vz);
  rdApply(m); // the repair drones (drone.js)
  hackApplySnap(m);
  if (G.kingMode) kingSnapIn(m.kg); // the King's budget and cooldowns (king.js)
  if (m.w && !NET.host) { G.wave = m.w[0]; G.wstate = m.w[1]; G.wtimer = m.w[2]; G.alive = m.w[3]; G.wev = m.w[4] || null; }
  if (G.me && m.ult) G.me.ult = Math.min(100, G.me.ult + (m.ult[NET.myId] || 0) * PARTS.core[G.me.core].ult);
}
// the host's own view between snapshots: copy its world straight into the views, so no snapshot is built on frames when nothing is sent
function hostView() {
  for (const S of H.en.values()) {
    const E = G.ev.get(S.id); if (!E) continue; const flags = (S.arms.la ? 1 : 0) | (S.arms.ra ? 2 : 0) | (S.hp.legs > 0 ? 4 : 0);
    E.tx = S.x; E.ty = S.y; E.tz = S.z; E.tyaw = S.yaw; E.hpf = S.hp.core / S.max.core; E.el = elBits(S);
    if ((E.flags & 4) && !(flags & 4)) dropLegsM(E.M);
    if ((E.flags & 1) && !(flags & 1)) dropLimb(E, 'la'); if ((E.flags & 2) && !(flags & 2)) dropLimb(E, 'ra');
    E.flags = flags;
  }
  for (const S of H.pr.values()) {
    if (!S.dirty && !S.held) continue; const P = G.pv.get(S.id); if (!P) continue;
    P.tx = S.x; P.ty = S.y; P.tz = S.z; P.rx = S.rx; P.ry = S.ry; P.rz = S.rz; P.held = S.held || 0;
    if (G.me && G.me.held === S.id) { if (P.held !== NET.myId) { if (++G.heldMiss > 12) { G.me.held = null; G.heldMiss = 0; } } else G.heldMiss = 0; }
  }
  for (const q of H.pl.values()) {
    if (q.id === NET.myId) continue; const v = G.rv.get(q.id); if (!v) continue;
    v.tx = q.x; v.ty = q.y; v.tz = q.z; v.tyaw = q.yaw; v.pitch = q.pitch; v.down = !!q.down; v.dead = q.down === 2; v.held = q.held; v.od = q.od; v.fl = vsFl(q); v.spd = q.spd; v.hpf = q.hpf;
  }
}
function updateRemoteInfo(p) {
  if (p.id === NET.myId) return;
  let v = G.rv.get(p.id);
  if (v) { supRemoteDrop(v, p); disposeMech(v.M); }
  const M = buildMech(Object.assign({ la: p.la, ra: p.ra, legs: p.legs, core: p.core }, lookCfg(p)));
  R.scene.add(M.root); const up = p.up || {}; for (const s of ['la', 'ra']) upMarks(M.arms[s], up[s], 'arm'); upMarks(M.legG, up.legs, 'legs', M.hipY); upMarks(M.core, up.core, 'core');
  if (!v) { const tag = document.createElement('div'); $('tags').appendChild(tag); v = { id: p.id, x: 0, y: 0, z: 0, yaw: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, tag, fl: 7 }; G.rv.set(p.id, v); }
  Object.assign(v, { M, name: p.name, color: p.color, info: p }); M.root.userData.rid = p.id; v.tag.style.color = paintCss(p.color); vsRemote(v, M);
  M.root.position.set(v.x, v.y, v.z);
  if (!(v.fl & 4) && !v.down) dropLegsM(M, true); // (a crewmate crawling without legs is built again whenever they bolt something on: the legs burst off again each time)
}
function viewsUpdate(dt) {
  const k = Math.min(1, dt * 12);
  for (const E of G.ev.values()) {
    const ox = E.x, oz = E.z;
    E.x = lerp(E.x, E.tx, k); E.y = lerp(E.y, E.ty, k); E.z = lerp(E.z, E.tz, k); E.yaw += angDiff(E.yaw, E.tyaw) * k;
    E.M.root.position.set(E.x, E.y, E.z); E.M.root.rotation.y = E.yaw;
    const sp = Math.hypot(E.x - ox, E.z - oz) / Math.max(dt, 1e-3);
    foeAim(E); animMech(E.M, dt, sp / E.s, G.t); mechSteps(E, E.M, E.s); dropFx(E, dt); // walk, aim and hit reactions (mech.js); footfalls and drop-in burn (fx.js)
    E.M.vent.material = E.hpf < 0.35 && (G.t * 6 | 0) % 2 ? glow(0xffee88) : glow(0xff7a1a);
    dmgFx(E, dt, E.hpf, E.flags, E.s, E.M); // smoke, sparks, fire and hot stumps by damage (fx.js)
    if (E.el || E.M.drone || E.M.tube) foeView(E, dt);
    if (E.charge > 0) {
      E.charge -= dt; const tgt = nearestPlayerView(E); const cy = E.y + 3.2 * E.s;
      if (tgt) tracer(E.x, cy, E.z, tgt.x, tgt.y + 2.6, tgt.z, 0xff2040, 0.05 + (1 - E.charge) * 0.08, 0.05);
    }
  }
  for (const P of G.pv.values()) {
    if (P.held) {
      const h = P.held === NET.myId ? G.me : (G.rv.get(P.held) || G.ev.get(+String(P.held).slice(1)));
      if (h) {
        if (P.held === NET.myId) { const [x, y, z] = heldPose(h.x, h.y, h.z, h.yaw, P.type); P.x = x - Math.sin(h.yaw) * 0.8; P.y = y - 0.85; P.z = z - Math.cos(h.yaw) * 0.8; P.m.rotation.set(0, h.yaw, 0); }
        else { P.x = lerp(P.x, P.tx, k); P.y = lerp(P.y, P.ty, k); P.z = lerp(P.z, P.tz, k); P.m.rotation.set(P.rx, P.ry, P.rz); }
        P.m.position.set(P.x, P.y, P.z); continue;
      }
    }
    P.x = lerp(P.x, P.tx, k); P.y = lerp(P.y, P.ty, k); P.z = lerp(P.z, P.tz, k);
    P.m.position.set(P.x, P.y, P.z); P.m.rotation.set(P.rx, P.ry, P.rz); if (P.settle) wreckSettle(P, dt);
  }
  for (const v of G.rv.values()) {
    v.x = lerp(v.x, v.tx, k); v.y = lerp(v.y, v.ty, k); v.z = lerp(v.z, v.tz, k); v.yaw += angDiff(v.yaw, v.tyaw) * k;
    v.M.root.position.set(v.x, v.y, v.z); v.M.root.rotation.set(v.down ? 0.5 : 0, v.yaw, 0); v.M.root.scale.setScalar(bigS(v.id));
    if (!(v.fl & 4) && !v.M.crawl && !v.down) dropLegsM(v.M); else if ((v.fl & 4) && v.M.crawl) updateRemoteInfo(v.info);
    if (v.M.arms.la) v.M.arms.la.visible = !!(v.fl & 1); if (v.M.arms.ra) v.M.arms.ra.visible = !!(v.fl & 2);
    // a raised shield and each shot (flag bits 32 and 64: that arm fired in the last moment) go to the arm animation; the arms pitch with the pilot's look
    const VA = v.M.an; if (VA) { VA.aimP = v.down ? -0.4 : v.pitch || 0; if (v.php !== undefined && v.hpf < v.php - 0.005) mechHit(v.M, Math.min(1, (v.php - v.hpf) * 6 + 0.2), Math.sin(v.yaw), Math.cos(v.yaw)); v.php = v.hpf; }
    for (const s of ['la', 'ra']) { const A = v.M.arms[s]; if (!A || !VA) continue; const U = A.userData, P = PARTS.arm[v.M.cfg[s]]; U.r = lerp(U.r || 0, v.fl & (s === 'la' ? 8 : 16) ? 1 : 0, Math.min(1, dt * 10)); VA.raise[s] = U.r; if (v.fl & (s === 'la' ? 32 : 64) && P && G.t - (U.ft || 0) > Math.max(0.09, P.rate * 0.9)) { U.ft = G.t; mechFire(v.M, s); } }
    animMech(v.M, dt, v.down ? 0 : (v.spd || 0), G.t); mechSteps(v, v.M, v.M.root.scale.x);
    dmgFx(v, dt, v.down ? 0.15 : v.hpf, v.fl, v.M.root.scale.x, v.M);
    if (v.down && Math.random() < 0.2) { smoke(v.x, v.y + 2, v.z, 1, 0.5, 0.15, 1.5); if (Math.random() < 0.2) sparks(v.x, v.y + 2.5, v.z, 3, 4); }
  }
  for (const [id, J] of G.jv) {
    J.vy -= J.g * dt; J.m.position.x += J.vx * dt; J.m.position.y += J.vy * dt; J.m.position.z += J.vz * dt;
    if (J.k === 'rockets' || J.k === 'prock' || J.k === 'pmortar') { const q = J.m.position; emit(2, q.x, q.y, q.z, -J.vx * 0.06, -J.vy * 0.06, -J.vz * 0.06, 1, 0.55, 0.15, 0.13, 0, 0.9, 0.25); if (Math.random() < 0.75) emit(1, q.x, q.y, q.z, rnd(-0.3, 0.3), rnd(0.2, 0.6), rnd(-0.3, 0.3), 0.4, 0.38, 0.36, rnd(0.9, 1.5), -0.3, 0.22, 1.2); emit(0, q.x, q.y, q.z, 0, 0, 0, 1, 0.6, 0.2, 0.15, 0); } // a hot exhaust and a smoke trail that spreads
    if ((J.life = (J.life || 0) + dt) > 6) { R.scene.remove(J.m); G.jv.delete(id); }
  }
  for (const K of G.kv.values()) { K.m.userData.inner.rotation.y += dt * 1.5; K.m.userData.inner.position.y = 1.4 + Math.sin(G.t * 2 + K.id) * 0.25; }
  supUpdate(dt); warnsUpdate(dt); blackoutView();
  vsView(dt); // the core's ring and beam, spawn shields (versus.js)
  rdView(dt); dftView(dt); // repair drones and their beams, the salvage draft overlay (drone.js, draft.js)
  hackView(dt); // the hacked mech's glitch, the storm's marker and arcs, wrecks (hack.js)
  worldUpdate(dt);
}
// ---------- elites, drones and mortar walkers: what the crew sees and hears ----------
// an enemy's torso turns to its nearest pilot and its arms pitch to them; a lancer's rail glows as it charges; a drop in its core share is a hit to flinch from
function foeAim(E) {
  const A = E.M.an; if (!A) return; const T = nearestPlayerView(E);
  if (T) { const dx = T.x - E.x, dz = T.z - E.z, d = Math.hypot(dx, dz); A.aimP = d < 100 ? Math.atan2(T.y + 2.6 - E.y - (E.M.crawl ? 1.6 : 3.3) * E.s, d) : 0; A.aimY = d < 100 ? angDiff(E.yaw, Math.atan2(-dx, -dz)) : 0; }
  A.chg = E.charge > 0 ? clamp(1 - E.charge / 1.1, 0, 1) : 0;
  if (E.php !== undefined && E.hpf < E.php - 0.004) mechHit(E.M, Math.min(1, (E.php - E.hpf) * 6 + 0.25), T ? E.x - T.x : 0, T ? E.z - T.z : 1);
  E.php = E.hpf;
}
// the host sends where each enemy shell starts: the enemy it came from kicks that arm
function foeShot(m) {
  let best = null, bd = 4; for (const E of G.ev.values()) { const d = Math.hypot(m.x - E.x, m.z - E.z) / E.s; if (d < bd) { bd = d; best = E; } }
  if (best) mechFire(best.M, (m.x - best.x) * Math.cos(best.yaw) - (m.z - best.z) * Math.sin(best.yaw) < 0 ? 'la' : 'ra');
}
function foeAdd(id, type, x, y, z, yaw, sc, el) {
  const M = enemyModel(type, sc, el); M.root.userData.eid = id; M.root.position.set(x, y, z); R.scene.add(M.root);
  const E = { id, type, M, x, y, z, yaw, s: sc, tx: x, ty: y, tz: z, tyaw: yaw, flags: 7, hpf: 1, charge: 0, el }; G.ev.set(id, E);
  if (el & 31) foeSfx('elite', x, z, 1.4, el);
  return E;
}
// per frame: rotors spin, a winding-up drone flashes and beeps, the mortar tube rears up, elite rings pulse (fast when about to strike), a shield shows only while it holds
function foeView(E, dt) {
  const M = E.M, el = E.el | 0, t = G.t, w = el & 64;
  if (M.rot) for (const r of M.rot) r.rotation.y += dt * 38;
  if (M.drone) { M.eye.material = w && (t * 14 | 0) % 2 ? glow(0xffffff) : glow(enemyCol()); M.body.rotation.x = w ? -0.35 : Math.sin(t * 3 + E.id) * 0.06; if (w && (E.bp = (E.bp || 0) - dt) <= 0) { E.bp = 0.15; foeSfx('beep', E.x, E.z, 0.8); } }
  if (M.tube) M.tube.rotation.x = lerp(M.tube.rotation.x, w ? 0.05 : 0.55, Math.min(1, dt * 6));
  const X = M.el; if (!X) return;
  let k = 1 + Math.sin(t * 4 + E.id) * 0.06; if (el & ELITES.volatile.bit) k = 1 + Math.abs(Math.sin(t * 7 + E.id)) * 0.16; if (w) k = 1.25 + Math.abs(Math.sin(t * 18)) * 0.25;
  for (const r of X.rings) r.scale.set(k, k, 1);
  X.halo.scale.setScalar(3.4 * k * (w ? 1.5 : 1));
  if (el & ELITES.berserk.bit) M.body.rotation.x = lerp(M.body.rotation.x, w ? -0.3 : 0, Math.min(1, dt * 10));
  if (X.shield) { const up = !(el & 32) && !(E.shOff > t); X.shield.visible = up; X.shield.raycast = up ? X.shR : () => { }; if (up) X.shield.material.opacity = 0.15 + Math.sin(t * 5 + E.id) * 0.04 + (E.shHit > t ? 0.3 : 0); }
  if (X.aura) { X.aura.rotation.z += dt * 0.3; X.aura.material.opacity = 0.16 + Math.sin(t * 2.4 + E.id) * 0.07; }
  if (X.vh) X.vh.scale.setScalar(2.4 * k);
}
function foeMsg(m) {
  const me = G.me;
  if (m.t === 'mwarn') { warnRing(m.x, m.z, m.r, m.d, 0xff2a1a, 0); if (me && Math.hypot(m.x - me.x, m.z - me.z) < m.r + 8) foeSfx('incoming', undefined, undefined, 1, m.d); return; }
  if (m.t === 'vwarn') { warnRing(m.x, m.z, m.r, m.d, ELITES.volatile.col, 1); foeSfx('fuse', m.x, m.z, 1.3, m.d); return; }
  const E = G.ev.get(m.id); if (!E) return;
  if (m.t === 'ewind') { E.el = (E.el | 0) | 64; if (m.k === 'lunge') { foeSfx('roar', E.x, E.z, 1.4); flash(E.x, E.y + 3 * E.s, E.z, 5, 0.6, ELITES.berserk.col); } else if (m.k === 'mortar') foeSfx('tube', E.x, E.z, 1.2); }
  else if (m.t === 'shbrk') { E.shOff = G.t + 0.6; const c = new THREE.Color(ELITES.shield.col); for (let i = 0; i < 3; i++) sparks(E.x - Math.sin(E.yaw) * 2.4 * E.s, E.y + (1 + i * 1.4) * E.s, E.z - Math.cos(E.yaw) * 2.4 * E.s, 12, 9, [c.r, c.g, c.b]); flash(E.x, E.y + 2.6 * E.s, E.z, 4, 0.25, ELITES.shield.col); foeSfx('shbrk', E.x, E.z, 1.4); }
  else if (m.t === 'shup') foeSfx('shup', E.x, E.z);
}
// warning rings on the ground: a mortar shell's landing spot (red) or a Volatile's blast (amber, blinking). The disc fills in as the time runs out
const WARN = [];
function warnRing(x, z, r, d, col, blink) {
  const g = new THREE.Group(); g.position.set(x, groundAt(x, z, 30) + 0.1, z);
  const mk = (r0, r1, op, circ) => { const m = new THREE.Mesh(circ ? new THREE.CircleGeometry(r1, 40) : new THREE.RingGeometry(r0, r1, 48), new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.rotation.x = -Math.PI / 2; m.raycast = () => { }; m.castShadow = false; m.renderOrder = 2; g.add(m); return m; };
  const W = { g, edge: mk(r - 0.4, r, 0.9), base: mk(0, r, 0.12, 1), fill: mk(0, r, 0.3, 1), t: 0, d: Math.max(0.2, d), blink };
  W.fill.scale.setScalar(0.01); R.scene.add(g); WARN.push(W);
}
function warnsUpdate(dt) {
  for (let i = WARN.length - 1; i >= 0; i--) {
    const W = WARN[i]; W.t += dt; const f = W.t / W.d;
    if (f >= 1 || G.mode !== 'game') { R.scene.remove(W.g); W.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); WARN.splice(i, 1); continue; }
    const on = W.blink ? (G.t * (8 + f * 14) | 0) % 2 : 1; W.edge.material.opacity = (0.6 + 0.35 * Math.sin(G.t * 16)) * (on ? 1 : 0.25); W.fill.scale.setScalar(Math.max(0.01, f)); W.fill.material.opacity = 0.2 + 0.25 * f;
  }
}
// the Blackout event: lamps, light shafts and most of the light go, the fog closes in and the sky goes black, so the enemies' glowing visors are what you see
// The fog's colour is kept twice on Medium and High: as written (__hex) and as the post chain needs it (post.js, postFog).
// The blackout darkens and puts back the written one: it used to darken the other, which was then never put back, and the fog stayed near black all match.
function blackoutView() {
  const on = G.mode === 'game' && !G.vs && G.wev === 'blackout' && G.wstate === 'fight';
  if (on === !!FX.bo) return;
  // put back only what nothing else has changed since (a new match builds its own lights, fog and sky)
  if (!on) { for (const [o, k, v, n] of FX.bo.reverse()) { if (k === 'hex') { if (o.getHex() === n) o.setHex(v); } else if (k === 'fog') { const cur = o.__set === o.color.getHex() ? o.__hex : o.color.getHex(); if (cur === n) { o.color.setHex(v); o.__hex = v; o.__set = -1; } } else if (o[k] === n) o[k] = v; } FX.bo = null; return; }
  const L = FX.bo = [], set = (o, k, v) => { L.push([o, k, o[k], v]); o[k] = v; }, S = R.scene, lamp = p => LAMPS.some(e => Math.abs(p.x - e.x) < 0.01 && Math.abs(p.z - e.z) < 0.01); // (the map's own list of posts: by the yard's coordinates the two newer maps kept every lamp lit)
  S.traverse(o => { if (o.isHemisphereLight) set(o, 'intensity', o.intensity * 0.28); else if (o.isDirectionalLight) set(o, 'intensity', o.intensity * 0.2); else if (lamp(o.position) && (o.isPointLight || o.isSprite || (o.isMesh && o.geometry && o.geometry.type === 'CircleGeometry') || (o.isMesh && o.geometry && o.geometry.type === 'SphereGeometry'))) set(o, 'visible', false); });
  if (FX.shaft) set(FX.shaft, 'visible', false);
  if (S.fog) { set(S.fog, 'near', S.fog.near * 0.4); set(S.fog, 'far', S.fog.far * 0.55); const f = S.fog, h0 = f.__hex !== undefined && f.__set === f.color.getHex() ? f.__hex : f.color.getHex(), d = new THREE.Color(h0).multiplyScalar(0.25).getHex(); f.color.setHex(d); f.__hex = d; f.__set = -1; L.push([f, 'fog', h0, d]); }
  set(S, 'background', new THREE.Color(0x030407));
}
function foeSfx(name, x, z, v = 1, a) {
  if (!AU.ctx) return; if (x !== undefined && G.me) v /= 1 + Math.hypot(x - G.me.x, z - G.me.z) / 18; if (v < 0.02) return; const t = AU.ctx.currentTime;
  switch (name) {
    case 'elite': { const f = a & 1 ? 196 : a & 2 ? 147 : a & 4 ? 330 : a & 8 ? 262 : 392; tone(t, 0.45, 'sawtooth', f, f * 1.5, 0.1 * v, 0.03); tone(t + 0.14, 0.5, 'square', f * 1.5, f * 2, 0.06 * v, 0.03); break; }
    case 'event': tone(t, 1, 'sawtooth', 110, 55, 0.18 * v, 0.05); tone(t + 0.28, 1, 'sawtooth', 147, 73, 0.14 * v, 0.05); nz(t, 1.3, 'lowpass', 420, 0.8, 0.35 * v, 0.1); break;
    case 'roar': tone(t, 0.6, 'sawtooth', 95, 50, 0.28 * v, 0.05); nz(t, 0.6, 'bandpass', 480, 0.7, 0.55 * v, 0.08); break;
    case 'beep': tone(t, 0.06, 'square', 1900, 1900, 0.06 * v); break;
    case 'tube': tone(t, 0.5, 'triangle', 140, 320, 0.12 * v, 0.05); nz(t, 0.3, 'lowpass', 600, 1, 0.3 * v, 0.05); break;
    case 'incoming': tone(t, a || 2, 'sine', 2300, 480, 0.08 * v, 0.25); break;
    case 'fuse': for (let i = 0; i < 6; i++) tone(t + i * (a || 0.8) / 6, 0.05, 'square', 1400 + i * 160, 1400 + i * 160, 0.08 * v); break;
    case 'shbrk': nz(t, 0.45, 'highpass', 3000, 1, 0.5 * v); tone(t, 0.35, 'sawtooth', 1300, 140, 0.14 * v); break;
    case 'shup': tone(t, 0.45, 'sine', 200, 640, 0.1 * v, 0.05); break;
  }
}
function nearestPlayerView(E) { let best = null, bd = 1e9; const all = [G.me, ...G.rv.values()]; for (const p of all) { if (!p || p.down) continue; const d = Math.hypot(p.x - E.x, p.z - E.z); if (d < bd) { bd = d; best = p; } } return best; }

// ---------- super weapons: boss drops with limited shots. The client owns its ammo; the host and the crew only hear which part is on which arm ----------
const SLOTNAME = { la: 'Left arm', ra: 'Right arm', legs: 'Legs', core: 'Core' };
const supCss = id => '#' + ((PARTS.arm[id] || {}).col || 0xffc21a).toString(16).padStart(6, '0');
function supOf(side) { const me = G.me; return me && me.sup && me.sup[side] && isSup(me[side]) ? me.sup[side] : null; }
function supCount(side) { const S = supOf(side); return S ? ` ${S.ammo}/${S.max}` : ''; }
const hexCss = c => '#' + (c >>> 0).toString(16).padStart(6, '0');
// a pilot's name tag: the best Mk on their mech, in its color
function upTag(p) { const u = p && p.up; if (!u) return ''; let t = 0; for (const k in u) t = Math.max(t, u[k] && u[k].t | 0); return t ? ` <b style="color:${hexCss(TIERS[clamp(t, 1, MAXTIER)].col)}">${TIERS[clamp(t, 1, MAXTIER)].n}</b>` : ''; }
// what a pickup is beyond its part, as the host sent it: { kit, mod } for kits, { mk, mods } for an elite part
function pkEx(m) { const o = {}; if (m.kit === 'mk' || m.kit === 'fix' || (m.kit === 'mod' && hasOwn(MODS, m.mod))) { o.kit = m.kit; if (m.kit === 'mod') o.mod = m.mod; } if (m.mk > 0 && !m.kit) { o.mk = clamp(m.mk | 0, 1, MAXTIER); o.mods = Array.isArray(m.mods) ? m.mods.filter(k => hasOwn(MODS, k)).slice(0, MAXMODS) : []; } return o; }
// the prompt's glow: a super or field weapon's own color, a Mk kit's or an elite part's tier color, a mod kit's green. Plain scrap: none
function pkCss(it) { return isSup(it.part) ? supCss(it.part) : it.kit === 'mk' ? hexCss(TIERS[1].col) : it.kit === 'mod' ? hexCss(MODCOL) : it.mk ? hexCss(TIERS[clamp(it.mk, 1, MAXTIER)].col) : ''; }
const diffHtml = (diff, extra) => diff.length || extra ? `<span class="sub">${diff.map(([l, d, good]) => `<i class="${good ? 'up' : 'dn'}">${d > 0 ? '▲ +' : '▼ '}${d} ${l}</i>`).join('')}${extra || ''}</span>` : '';
// a kit's prompt: which part it goes on (the arm it fits best, G for the other), what you get, or why it can't go on
function kitText(it, kind, arm) {
  const me = G.me; me.up = me.up || {};
  if (it.kit === 'fix') { it.slot2 = arm ? 'la' : it.slot; it.bad = ''; return `Hold <kbd>E</kbd> <b style="color:${hexCss(MODCOL)}">SALVAGE</b> <small>(scrap to patch up with)</small><span class="sub">every limb repaired 30%</span>`; }
  const ok = s => !kitNo(it, s, me[s], me.up[s], me.max[s] > 0 && me.hp[s] > 0);
  let slot = kind;
  if (arm) { if (G.scavPick && G.scavPick.id === it.id) slot = G.scavPick.side; else { const c = ['la', 'ra'].filter(ok).sort((a, b) => ((me.up[a] || {}).t | 0) - ((me.up[b] || {}).t | 0)); slot = c[0] || 'la'; } }
  it.slot2 = slot; const id = me[slot], u = me.up[slot], t = u ? u.t | 0 : 0, alive = me.max[slot] > 0 && me.hp[slot] > 0, no = it.bad = kitNo(it, slot, id, u, alive), G2 = arm ? ' · <kbd>G</kbd> other arm' : '';
  const M = MODS[it.mod], nm = it.kit === 'mk' ? `<b style="color:${hexCss(TIERS[Math.min(MAXTIER, t + 1)].col)}">${no ? 'MK' : TIERS[t + 1].n.toUpperCase()} UPGRADE KIT</b>` : `<b style="color:${hexCss(MODCOL)}">MOD: ${esc(M.name.toUpperCase())}</b>`;
  if (no) return `${nm} → ${SLOTNAME[slot]} <small>· ${esc(no)}</small>${G2}<span class="sub">${it.kit === 'mk' ? 'raises a part one Mk: Mk II, then Mk III' : esc(M.fx)}</span>`;
  const nu = it.kit === 'mk' ? { t: t + 1, m: u ? u.m : [] } : { t, m: (u ? u.m : []).concat(it.mod) };
  let h = `Hold <kbd>E</kbd> ${nm} → ${SLOTNAME[slot]} <small>(${it.kit === 'mk' ? `your ${esc(upName(kind, id, u))} becomes ${TIERS[t + 1].n}` : `on your ${esc(partName(slot, id))}, mod ${nu.m.length}/${MAXMODS}`})</small>${G2}`;
  h += `<span class="sub"><span class="tg">${it.kit === 'mk' ? 'UPGRADE' : 'MOD'}</span> · ${esc(it.kit === 'mk' ? tierFx(kind, id) : M.fx)} · fully repaired</span>`;
  return h + diffHtml(partDiff(kind, id, id, nu, u));
}
// the pickup prompt: what it is, where it goes, what it replaces, what it does and what changes
function scavText(it) {
  const me = G.me, kind = SLOTKIND[it.slot] || it.slot, arm = kind === 'arm'; it.bad = ''; if (it.kit && !it.no) return kitText(it, kind, arm);
  const P = PARTS[kind] && PARTS[kind][it.part]; if (!P) return '';
  const slot = arm ? (G.scavPick && G.scavPick.id === it.id ? G.scavPick.side : armForPart()) : it.slot; it.slot2 = slot;
  const sup = isSup(it.part), fld = isFld(it.part), cur = me[slot], lost = !cur || !(me.hp[slot] > 0), curS = supOf(slot), uCur = lost ? null : (me.up || {})[slot], uNew = it.mk ? { t: it.mk, m: it.mods || [] } : null;
  const nm = sup ? `<b style="color:${supCss(it.part)}">${esc(P.name.toUpperCase())}</b>` : uNew ? `<b style="color:${hexCss(TIERS[clamp(it.mk, 1, MAXTIER)].col)}">ELITE ${esc(upName(kind, it.part, uNew).toUpperCase())}</b>` : `<b>${esc(P.name)}</b>`;
  if (it.no) return `${nm} <small>· ${esc(it.no)}</small>`;
  const rep = !cur ? 'empty arm' : (lost ? 'replaces lost ' : 'replaces ') + (lost ? partName(slot, cur) : upName(kind, cur, uCur)) + (curS && !lost ? `, ${curS.ammo} shots left` : '') + (uCur && !sup ? ': its upgrades go' : '');
  let h = `Hold <kbd>E</kbd> ${nm} → ${SLOTNAME[slot]} <small>(${esc(rep)}${sup ? ' until the shots run out' : ''})</small>${arm ? ' · <kbd>G</kbd> other arm' : ''}`;
  h += `<span class="sub">${sup ? `<span class="tg">${fld ? 'SPECIAL WEAPON' : 'SUPER WEAPON'}</span> · ` : uNew ? '<span class="tg">ELITE PART</span> · ' : ''}${esc(partFx(kind, it.part))}${uNew ? esc(uNew.m.map(k => ' · ' + MODS[k].name + ': ' + MODS[k].fx).join('')) : ''}${sup ? ` · <b>${it.ammo || P.ammo}/${P.ammo} shots</b>` : ''}</span>`;
  const diff = partDiff(kind, it.part, lost && arm ? null : cur, uNew, uCur);
  const rep2 = !arm || lost || me.hp[slot] < me.max[slot] * 0.99;
  if (diff.length || rep2) h += `<span class="sub">${diff.map(([l, d, good]) => `<i class="${good ? 'up' : 'dn'}">${d > 0 ? '▲ +' : '▼ '}${d} ${l}</i>`).join('')}${rep2 ? '<i class="up">+ repaired</i>' : ''}</span>`;
  return h;
}
// G: bolt the part in reach onto the other arm
function scavSwap() {
  if (G.hint && G.hint.kind === 'rip') return frankSwap(); // which of your arms a ripped arm replaces (hack.js)
  const it = G.hint; if (!it || it.kind !== 'scav' || it.no || it.kit === 'fix' || (SLOTKIND[it.slot] || it.slot) !== 'arm') return;
  const side = it.slot2 === 'la' ? 'ra' : 'la'; G.scavPick = { id: it.id, side }; it.slot2 = side;
  if (G.hold && G.hold.kind === 'scav' && G.hold.id === it.id) G.hold.slot = side; sfx('clank', 0.5);
}
// bolting a part on: a super weapon remembers the part it replaced (and how hurt it was); anything else clears it
function supBolt(slot, part, ammo) {
  const me = G.me; me.sup = me.sup || {}; if (slot !== 'la' && slot !== 'ra') return;
  const old = me.sup[slot] && isSup(me[slot]) ? me.sup[slot] : null;
  if (!isSup(part)) { delete me.sup[slot]; return; }
  const P = PARTS.arm[part]; me.sup[slot] = { ammo: ammo > 0 ? Math.min(ammo, P.ammo) : P.ammo, max: P.ammo, prev: old ? old.prev : me[slot], prevHp: old ? old.prevHp : Math.max(0, me.hp[slot] || 0), prevUp: old ? old.prevUp : (me.up || {})[slot], chg: 0 };
  if (me.up) delete me.up[slot]; // the part underneath keeps its upgrades for when the shots run out
}
function supOnline(slot, part) {
  const P = PARTS.arm[part], S = supOf(slot); sfx('supon'); supFlash(P.col, 0.32); FX.shake = Math.max(FX.shake, 0.35);
  banner(P.fld ? 'SPECIAL WEAPON ONLINE' : 'SUPER WEAPON ONLINE', `${P.name} on your ${slot === 'la' ? 'left' : 'right'} arm · ${S ? S.ammo : P.ammo} shots`, 2.2);
}
// out of shots (or shot off): the super weapon falls away and the arm goes back to the part it replaced
function supEject(side, lost) {
  const me = G.me, S = me && me.sup && me.sup[side]; if (!S || !isSup(me[side])) return;
  const id = me[side], P = PARTS.arm[id], a = G.fpArms[side];
  if (a && a.children.length && !lost) { const p = new THREE.Vector3(); a.getWorldPosition(p); const c = bake(weaponModel(id, 0x3e4146)); c.scale.setScalar(0.7); c.rotation.y = me.yaw; const sx = side === 'la' ? -1 : 1; debris(p.x, p.y, p.z, 0, 1, Math.cos(me.yaw) * sx * 5 + me.vx, 6, -Math.sin(me.yaw) * sx * 5 + me.vz, c); sparks(p.x, p.y, p.z, 24, 8, [1, 0.8, 0.3]); smoke(p.x, p.y, p.z, 5, 1, 0.25, 1.4); }
  me[side] = S.prev || null; delete me.sup[side]; if (S.prevUp && !lost) (me.up = me.up || {})[side] = S.prevUp; me.max = maxHp(me);
  me.hp[side] = me[side] && !lost ? clamp(S.prevHp, me.max[side] * 0.35, me.max[side]) : 0;
  buildFpArms(); sendInfo(); sfx('supoff');
  if (!lost) banner(P.name.toUpperCase() + ' SPENT', me[side] ? 'Back to your ' + partName(side, me[side]) : 'That arm is empty: bolt on a part', 1.6);
}
// going down for good (Waves) or scrapped (Versus): the super weapons come off and the host drops them with the shots left
function supLoss() {
  const me = G.me, out = []; let n = 0; if (!me || !me.sup) return undefined;
  for (const s of ['la', 'ra']) { const S = supOf(s); if (!S) continue; n++; if (S.ammo > 0) out.push([me[s], S.ammo]); me[s] = S.prev || null; delete me.sup[s]; if (S.prevUp) (me.up = me.up || {})[s] = S.prevUp; me.max = maxHp(me); me.hp[s] = me[s] ? Math.min(Math.max(S.prevHp, 0), me.max[s]) : 0; }
  if (n) { buildFpArms(); sendInfo(); }
  return out.length ? out : undefined;
}
// the new Titan hands its super weapons back to the yard: the host drops them where it stands
function supTitan() { const s = supLoss(); if (s) toHost({ t: 'sdrop', sup: s }); }
function supSpent(side, S) {
  S.ammo = Math.max(0, S.ammo - 1); const P = PARTS.arm[G.me[side]];
  if (S.ammo === 0) { setTimeout(() => { if (G.me && G.me.sup && G.me.sup[side] === S) supEject(side, false); }, 450); return; }
  if (S.ammo <= 3) { sfx('alarm', 0.3); banner('', `${P.name}: ${S.ammo} shot${S.ammo > 1 ? 's' : ''} left`, 0.9); }
}
function supFlash(col, a) { G.supF = Math.max(G.supF || 0, a); const f = $('supfx'); if (f) f.style.setProperty('--sc', '#' + col.toString(16).padStart(6, '0')); }
function fireSup(side, P, id) {
  const me = G.me, S = supOf(side); if (!S || S.ammo <= 0) return;
  if (P.kind === 'beam') {
    S.chg = G.t; sfx('supchg', 0.9); toHost({ t: 'snd', n: 'supchg', x: +me.x.toFixed(1), z: +me.z.toFixed(1) });
    setTimeout(() => { S.chg = 0; if (G.me !== me || me.down || me[side] !== id || !(me.hp[side] > 0) || me.sup[side] !== S) return; supBeam(side, P); supSpent(side, S); }, P.charge * 1000);
  } else if (P.kind === 'lob' || P.kind === 'shock') { supLob(side, P); supSpent(side, S); }
  else if (P.kind === 'fist') { supFist(side, P); supSpent(side, S); }
  else if (P.kind === 'gauss') { const mz = muzzle(side), a = G.fpArms[side]; flash(mz.x, mz.y, mz.z, 3.5, 0.08, P.col); sfx('scatter', 1); sfx('rail', 0.5); FX.shake = Math.max(FX.shake, 0.3); if (a) a.userData.kick = 1.4; G.me.vx += Math.sin(G.me.yaw) * 4; G.me.vz += Math.cos(G.me.yaw) * 4; fireHits(P, id, mz, R.cam.position.clone()); supSpent(side, S); }
  else if (P.kind === 'harpoon') { supHarpoon(side, P); supSpent(side, S); }
}
// Harpoon Gun: a spear on a cable. An enemy is hit hard and reeled in (the Juggernaut is too heavy: you are reeled to it), a car or barrel is yanked over, a wall pulls you across
function supHarpoon(side, P) {
  const me = G.me, mz = muzzle(side), o = R.cam.position.clone(), d = camFwd(new THREE.Vector3()); RAY.set(o, d); RAY.far = P.range;
  const r = RAY.intersectObjects(aimTargets(), true)[0], arm = G.fpArms[side]; if (arm) arm.userData.kick = 1.4; sfx('throw', 1); sfx('clank', 0.6); FX.shake = Math.max(FX.shake, 0.3); supFlash(P.col, 0.15);
  const e = r ? r.point : o.clone().addScaledVector(d, P.range), a = [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1), +e.x.toFixed(1), +e.y.toFixed(1), +e.z.toFixed(1), P.col, 0.09];
  tracer(a[0], a[1], a[2], a[3], a[4], a[5], P.col, 0.09, 0.5); tracer(a[0], a[1], a[2], a[3], a[4], a[5], 0xffffff, 0.03, 0.4); toHost({ t: 'tr', a }); if (!r) return;
  sparks(e.x, e.y, e.z, 14, 8, [0.5, 0.8, 1]); flash(e.x, e.y, e.z, 3, 0.15, P.col);
  const hi = hitInfo(r.object), E = typeof hi.e === 'number' ? G.ev.get(hi.e) : null, Q = hi.p !== undefined && typeof hi.p === 'number' ? G.pv.get(hi.p) : null;
  const zip = () => { const dx = e.x - me.x, dy = e.y - me.y, dz = e.z - me.z, L = Math.hypot(dx, dy, dz) || 1, sp = Math.min(40, 14 + L * 0.7); me.vx = dx / L * sp; me.vz = dz / L * sp; me.vy = Math.max(7, dy / L * sp + 6); me.ground = false; me.zipT = 0.6; };
  if (E) { const dx = me.x - E.x, dz = me.z - E.z, L = Math.hypot(dx, dz) || 1, f = E.s > 2 ? 0 : Math.min(P.pull, Math.max(0, L - 5) * 3.2); toHost({ t: 'hit', w: P.name, h: [[E.id, hi.zone || 'core', P.dmg]], kbs: f ? [[E.id, +(dx / L * f).toFixed(1), +(dz / L * f).toFixed(1)]] : [] }); hitMark(hi.zone === 'vent'); sfx('hit', 0.7); if (!f) zip(); return; }
  if (typeof hi.e === 'string') { toHost({ t: 'hit', w: P.name, h: [[hi.e, hi.zone || 'core', P.dmg]] }); hitMark(false); return; }
  if (Q && !Q.held && Q.type !== 'pillar' && PROPS[Q.type].grab) { const dx = me.x - Q.x, dz = me.z - Q.z, L = Math.hypot(dx, dz) || 1, f = Math.min(34, L * 1.3) * PROPS[Q.type].mass; toHost({ t: 'kick', id: Q.id, vx: dx / L * f, vy: 7, vz: dz / L * f }); toHost({ t: 'hit', w: P.name, h: [['p' + Q.id, 'prop', 12]] }); return; }
  if (Q) toHost({ t: 'hit', w: P.name, h: [['p' + Q.id, 'prop', P.dmg]] });
  zip();
}
// Juggernaut Cannon: one beam through every enemy, pilot (in versus) and prop in line until a wall stops it, and each is hurled back
function supBeam(side, P) {
  const me = G.me, mz = muzzle(side), o = R.cam.position.clone(), d = camFwd(new THREE.Vector3());
  RAY.set(o, d); RAY.far = P.range;
  const res = RAY.intersectObjects(aimTargets(), true), hits = {}, kbs = [], seen = new Set(); let end = o.clone().addScaledVector(d, P.range), crit = false;
  for (const r of res) {
    const wid = wkPick(r); if (wid !== undefined) { if (!seen.has('pw' + wid)) { seen.add('pw' + wid); hits['pw' + wid] = P.dmg * 2.5; sparks(r.point.x, r.point.y, r.point.z, 14, 8); } continue; } // breakable walls don't stop it: it punches through
    const hi = hitInfo(r.object);
    if (hi.e !== undefined) { if (seen.has(hi.e)) continue; seen.add(hi.e); hits[hi.e + '|' + hi.zone] = P.dmg; if (hi.zone === 'vent') crit = true; if (typeof hi.e === 'number') kbs.push([hi.e, d.x * P.kb, d.z * P.kb]); sparks(r.point.x, r.point.y, r.point.z, 26, 12, [1, 0.6, 0.3]); continue; }
    if (hi.p !== undefined) { if (seen.has('p' + hi.p)) continue; seen.add('p' + hi.p); hits['p' + hi.p] = P.dmg; sparks(r.point.x, r.point.y, r.point.z, 14, 8); const Q = G.pv.get(hi.p); if (Q && !Q.held && Q.type !== 'pillar') toHost({ t: 'kick', id: hi.p, vx: d.x * P.kb, vy: 7, vz: d.z * P.kb }); continue; }
    end = r.point; break;
  }
  // a near miss still counts, like the stock guns' aim help: the closest enemy (or pilot, in versus) by the beam's line before the wall
  if (!seen.size) {
    let best = null, bd = 0.05; const cands = [...G.ev.values()]; for (const v of G.rv.values()) if (!v.down && pvpFoe(v.id)) cands.push({ id: 'r' + v.id, x: v.x, y: v.y, z: v.z, s: bigS(v.id) });
    for (const E of cands) { TMP.set(E.x - o.x, E.y + 2.6 * E.s - o.y, E.z - o.z); const dist = TMP.length(); if (dist > end.distanceTo(o) + 2) continue; const ang = TMP.normalize().angleTo(d) - Math.atan(1.2 * E.s / dist) * 0.6; if (ang < bd) { bd = ang; best = E; } }
    if (best) { hits[best.id + '|core'] = P.dmg; if (typeof best.id === 'number') kbs.push([best.id, d.x * P.kb, d.z * P.kb]); sparks(best.x, best.y + 2.6 * best.s, best.z, 26, 12, [1, 0.6, 0.3]); }
  }
  const h = Object.entries(hits).map(([k, v]) => k[0] === 'p' ? [k, 'prop', v] : k[0] === 'r' ? [k.split('|')[0], k.split('|')[1], v] : [+k.split('|')[0], k.split('|')[1], v]);
  if (h.length) { toHost({ t: 'hit', w: P.name, h, kbs }); hitMark(crit); sfx(crit ? 'crit' : 'hit', 0.7); }
  const a = [+mz.x.toFixed(1), +mz.y.toFixed(1), +mz.z.toFixed(1), +end.x.toFixed(1), +end.y.toFixed(1), +end.z.toFixed(1), P.col, 0.6];
  supTrace(a, true); toHost({ t: 'tr', k: 'j', a });
  me.vx -= d.x * 7; me.vz -= d.z * 7; FX.shake = Math.max(FX.shake, 0.75); supFlash(P.col, 0.38);
  const arm = G.fpArms[side]; if (arm) arm.userData.kick = 1.8;
}
// the beam as anyone sees it: a thick colored bolt with a white core, light at both ends
function supTrace(a, mine) {
  tracer(a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7], 0.45); tracer(a[0], a[1], a[2], a[3], a[4], a[5], 0xffffff, a[7] * 0.3, 0.3);
  flash(a[0], a[1], a[2], 6, 0.2, a[6]); flash(a[3], a[4], a[5], 5, 0.35, a[6]); sparks(a[3], a[4], a[5], 30, 14, [1, 0.6, 0.3]); dust(a[3], a[5], 6, 1.5);
  if (!mine) sfxAt('jcan', a[0], a[2], 1.2); else sfx('jcan', 1);
}
// Siege Mortar: the shell is lobbed to land where the crosshair points (or at full range), the host flies it
function supLob(side, P) {
  const me = G.me, mz = muzzle(side), o = R.cam.position.clone(), d = camFwd(new THREE.Vector3());
  RAY.set(o, d); RAY.far = P.range; const r = RAY.intersectObjects(aimTargets(), true)[0];
  let tp; if (r) tp = r.point.clone(); else { const hl = Math.hypot(d.x, d.z) || 1, rg = P.range * (d.y > 0 ? Math.max(0.35, 1 - d.y) : 1); tp = new THREE.Vector3(o.x + d.x / hl * rg, 0, o.z + d.z / hl * rg); tp.y = groundAt(tp.x, tp.z, 60); }
  const dx = tp.x - mz.x, dy = tp.y - mz.y, dz = tp.z - mz.z, T = clamp(0.75 + Math.hypot(dx, dz) / 75, 0.8, 2.6), g = P.grav;
  toHost({ t: P.kind === 'shock' ? 'shock' : 'mortar', x: +mz.x.toFixed(2), y: +mz.y.toFixed(2), z: +mz.z.toFixed(2), vx: +(dx / T).toFixed(2), vy: +((dy + 0.5 * g * T * T) / T).toFixed(2), vz: +(dz / T).toFixed(2) });
  flash(mz.x, mz.y, mz.z, 5, 0.18, P.col); smoke(mz.x, mz.y, mz.z, 8, 2, 0.35, 1.6); sfx('mortar', 1); FX.shake = Math.max(FX.shake, 0.45); supFlash(P.col, 0.2);
  const arm = G.fpArms[side]; if (arm) arm.userData.kick = 1.5;
  // a ring on the ground where it will land
  const ring = new THREE.Mesh(SUP_RING_G, glow(P.col)); ring.rotation.x = -Math.PI / 2; ring.position.set(tp.x, groundAt(tp.x, tp.z, tp.y + 1) + 0.15, tp.z); ring.scale.setScalar(P.splash * 0.5); R.scene.add(ring); (G.supMk = G.supMk || []).push({ m: ring, t: T, max: T });
}
const SUP_RING_G = new THREE.TorusGeometry(1, 0.06, 4, 40);
// Titan Fist: a rocket-driven lunge that ends in a wide smash
function supFist(side, P) {
  const me = G.me, fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
  me.vx = fx * P.lunge; me.vz = fz * P.lunge; if (me.ground) { me.vy = 3; me.ground = false; } me.zipT = 0.35;
  const a = G.fpArms[side]; if (a) { a.userData.kick = 0; a.userData.punch = 1; }
  sfx('fist', 1); FX.shake = Math.max(FX.shake, 0.4); supFlash(P.col, 0.18); toHost({ t: 'snd', n: 'fist', x: +me.x.toFixed(1), z: +me.z.toFixed(1) });
  const m0 = muzzle(side); for (let i = 0; i < 10; i++) emit(0, m0.x, m0.y, m0.z, -fx * rnd(6, 12) + rnd(-2, 2), rnd(-1, 2), -fz * rnd(6, 12) + rnd(-2, 2), 0.8, 0.5, 1, rnd(0.2, 0.4), 0);
  setTimeout(() => { if (G.me !== me || me.down) return; meleeHit(P.dmg, P.reach, P.name, P.kb, 1); const x = me.x + fx * 4, z = me.z + fz * 4; dust(x, z, 18, 3); flash(x, me.y + 2, z, 6, 0.25, P.col); sparks(x, me.y + 2.5, z, 24, 12, [0.8, 0.5, 1]); FX.shake = Math.max(FX.shake, 0.9); }, 170);
}
// field weapons: dark bodies with a band and a muzzle in their own color (the boss supers wear hazard stripes)
function fieldModel(id, P, dk) {
  const g = new THREE.Group(), gl = glow(P.col), hv = mat(0x2c3034, { metalness: 0.75, roughness: 0.35 });
  g.add(box(0.95, 0.9, 1.7, hv, 0, 0, 0.1)); g.add(box(1.0, 0.2, 1.2, gl, 0, 0.5, 0.2));
  if (id === 'gauss') { for (const sx of [-1, 1]) { g.add(box(0.16, 0.5, 2.6, dk, sx * 0.3, 0.05, -1.6)); g.add(box(0.06, 0.3, 2.4, gl, sx * 0.2, 0.05, -1.6)); } for (let i = 0; i < 3; i++) g.add(box(0.8, 0.7, 0.12, dk, 0, 0.05, -0.9 - i * 0.7)); g.userData.mz = -3; }
  else if (id === 'harpoon') { const b = cyl(0.17, 0.17, 2.6, dk, 8); b.rotation.x = Math.PI / 2; b.position.set(0, 0.05, -1.6); g.add(b); const sp = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.8, 4), gl); sp.rotation.x = -Math.PI / 2; sp.position.set(0, 0.05, -3.2); g.add(sp); const rl = cyl(0.38, 0.38, 0.5, dk, 12); rl.rotation.z = Math.PI / 2; rl.position.set(0, -0.45, 0.4); g.add(rl); g.add(box(0.1, 0.1, 0.5, gl, 0, -0.45, 0.4)); g.userData.mz = -3.4; }
  else { const t = cyl(0.42, 0.42, 1.5, dk, 12); t.rotation.x = Math.PI / 2; t.position.set(0, 0.1, -1.3); g.add(t); for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 6, 16), gl); c.position.set(0, 0.1, -0.8 - i * 0.45); g.add(c); } const dr = cyl(0.4, 0.4, 0.8, hv, 8); dr.rotation.z = Math.PI / 2; dr.position.set(0, -0.45, 0.3); g.add(dr); g.userData.mz = -2.2; }
  const h = halo(P.col, 1.6, 0.55); h.position.set(0, 0.1, g.userData.mz + 0.1); h.raycast = () => { }; g.add(h);
  return g;
}
// what other pilots hear and see of a super weapon
function supSnd(m) {
  if (m.n === 'supchg') { sfxAt('supchg', m.x, m.z, 0.9); const v = G.rv.get(m.from); if (v) flash(v.x, v.y + 4, v.z, 3, 0.45, PARTS.arm.jcannon.col); }
  else if (m.n === 'fist') { sfxAt('fist', m.x, m.z, 1); dust(m.x, m.z, 12, 2.5); flash(m.x, 3, m.z, 4, 0.25, PARTS.arm.fist.col); }
}
function supDropMsg(m) {
  const P = PARTS.arm[m.part]; if (!P) return;
  if (P.fld) { banner('SPECIAL WEAPON DROPPED', `${P.name} ${m.where} · ${P.ammo} shots. Only found in the field`, 2.4); sfx('wave', 0.6); sfxAt('supon', m.x, m.z, 1); return; }
  banner('SUPER WEAPON DROPPED', `${P.name} ${m.where}. Follow the ${G.vs ? 'purple' : 'red'} beam · ${P.ammo} shots`, 2.8); sfx('wave', 0.9); sfxAt('supon', m.x, m.z, 1.2);
}
// another pilot's super weapon came off: it tumbles from their mech
function supRemoteDrop(v, p) {
  if (!v.info || !v.M) return;
  for (const s of ['la', 'ra']) { const A = v.M.arms[s]; if (!isSup(v.info[s]) || p[s] === v.info[s] || !A || !A.visible) continue; const q = new THREE.Vector3(); A.getWorldPosition(q); const c = A.clone(); c.scale.setScalar(v.M.scale || 1); debris(q.x, q.y, q.z, 0, 1, rnd(-5, 5), 7, rnd(-5, 5), c); sparks(q.x, q.y, q.z, 20, 8); sfxAt('supoff', q.x, q.z, 1); }
}
function supUpdate(dt) {
  const me = G.me;
  G.supF = Math.max(0, (G.supF || 0) - dt * 2.4); const f = $('supfx'); if (f && f._o !== G.supF) { f.style.opacity = G.supF.toFixed(3); f._o = G.supF; }
  if (me) for (const s of ['la', 'ra']) {
    const a = G.fpArms[s]; if (!a) continue; const U = a.userData, S = supOf(s);
    if (U.punch > 0) { U.punch = Math.max(0, U.punch - dt * 3); a.position.z -= Math.sin(U.punch * Math.PI) * 2.4; a.position.y += Math.sin(U.punch * Math.PI) * 0.4; }
    // the cannon charging: a growing glow at the muzzle and a little tremble
    const ch = S && S.chg ? clamp((G.t - S.chg) / PARTS.arm[me[s]].charge, 0, 1) : 0;
    if (ch > 0 && !U.ch) { U.ch = halo(PARTS.arm[me[s]].col, 1, 0.95); U.ch.position.set(0, 0.05, (U.mz || -3) - 0.2); a.add(U.ch); }
    if (U.ch) { U.ch.visible = ch > 0; U.ch.scale.setScalar(0.5 + ch * 3.5); if (ch > 0) { a.position.x += rnd(-1, 1) * 0.02 * ch; a.position.y += rnd(-1, 1) * 0.02 * ch; } }
  }
  for (const K of G.kv.values()) if (isSup(K.part) && K.m.userData.beam) { const u = K.m.userData; u.beam.material.opacity = 0.16 + 0.08 * Math.sin(G.t * 4 + K.id); u.ring.scale.setScalar(1 + 0.12 * Math.sin(G.t * 5)); if (Math.random() < 0.3) { const c = new THREE.Color(PARTS.arm[K.part].col); emit(0, K.x + rnd(-1.2, 1.2), 0.5, K.z + rnd(-1.2, 1.2), 0, rnd(2, 5), 0, c.r, c.g, c.b, rnd(0.6, 1.2), -1); } }
  for (const E of G.ev.values()) if (E.stunT > G.t && Math.random() < 0.35) sparks(E.x + rnd(-1, 1) * E.s, E.y + rnd(1.5, 4) * E.s, E.z + rnd(-1, 1) * E.s, 2, 4, [0.65, 0.95, 1]);
  if (G.supMk) for (let i = G.supMk.length - 1; i >= 0; i--) { const k = G.supMk[i]; k.t -= dt; k.m.material = glow((G.t * 8 | 0) % 2 ? 0xffffff : 0xffd21a); if (k.t <= 0) { R.scene.remove(k.m); G.supMk.splice(i, 1); } }
}
// the HUD readout for a super weapon: name, shots left and a pip per shot, red when it is nearly spent
function supHud() {
  const me = G.me; if (!me) return;
  for (const [s, el] of [['la', 'amL'], ['ra', 'amR']]) {
    const S = me.hp[s] > 0 ? supOf(s) : null, e = $(el); if (!e) continue;
    const h = S ? `<b>${s === 'la' ? 'L' : 'R'} · ${esc(PARTS.arm[me[s]].name.toUpperCase())}</b><u>${S.ammo}/${S.max}</u><div class="pp">${Array.from({ length: S.max }, (_, i) => `<i${i < S.ammo ? '' : ' class="e"'}></i>`).join('')}</div>` : '';
    if (e._h !== h) { e.innerHTML = h; e._h = h; e.classList.toggle('off', !S); if (S) e.style.setProperty('--sc', supCss(me[s])); }
    e.classList.toggle('low', !!S && S.ammo <= Math.max(2, Math.ceil(S.max * 0.25)));
  }
}
