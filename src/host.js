// ---------- host: the master copy of the match ----------
function hostMsg(from, m) {
  if (!kingMayMsg(from, m)) return; // Junk King: the King has no mech, so his mech messages go nowhere (king.js)
  if (G.vs && m && VSFIRE[m.t]) H.sh.delete(from); // any shot, throw or stomp drops that pilot's spawn shield
  if (hackMsg(from, m)) return; // wreck rips, and what a hacked pilot may not do (hack.js)
  switch (m.t) {
    case 'hello': case 'info': {
      const p = Object.assign({}, m.p, { id: from }, lookOf(m.p), partsOf(m.p, G.mode === 'game')); // the look is only ever what lookOf lets through
      const ex = H.pl.get(from);
      if (!ex && G.mode === 'game') { toOne(from, { t: 'full', msg: 'That room is mid-match. Try again when it ends.' }); return; }
      if (!ex && H.pl.size >= 6) { toOne(from, { t: 'full', msg: 'That room is full: 6 pilots max.' }); return; }
      if (ex) Object.assign(ex, p); else H.pl.set(from, Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, down: 0, held: 0, fl: 7 }));
      if (G.mode === 'game') emitAll({ t: 'pinfo', p }); else lobbyBroadcast();
      break;
    }
    case 'bye': H.pl.delete(from); lobbyBroadcast(); break;
    case 'pong': { const p = H.pl.get(from); if (p && typeof m.c === 'number') p.ping = clamp(Math.round(performance.now() - m.c), 0, 9999); break; }
    case 'st': { const p = H.pl.get(from); if (!p) return; const s = m.s; p.x = s[0]; p.y = s[1]; p.z = s[2]; p.yaw = s[3]; p.pitch = s[4]; p.down = p.down === 2 && !G.vs ? 2 : s[5]; p.held = s[6]; p.od = s[7]; p.fl = s[8]; p.spd = s[9]; p.hpf = s[10]; break; }
    case 'tr': toAll(Object.assign({}, m, { from }), from); if (from !== NET.myId) onClient(Object.assign({}, m, { from })); break;
    case 'snd': toAll(Object.assign({}, m, { from }), from); if (from !== NET.myId) onClient(Object.assign({}, m, { from })); break;
    case 'hit': {
      const st = stat(from);
      for (const [id, zone, dmg] of m.h) {
        if (id === 'pcrane') { craneShot(from); continue; }
        if (typeof id === 'string' && id[0] === 'p' && id[1] === 'w') { const p = H.pl.get(from); wreckHit(+id.slice(2), dmg, from, p ? p.x : null, p ? p.z : null, /Hammer|Bash|Ram/.test(m.w) ? 'melee' : 'shot'); continue; }
        if (typeof id === 'string' && id[0] === 'p') { damageProp(+id.slice(1), dmg, from); continue; }
        if (typeof id === 'string' && id[0] === 'r' && !G.vs) { hackHit(from, id.slice(1), zone, dmg, m.w); continue; } // co-op: only a hacked pilot and the crew hurt each other (hack.js)
        if (typeof id === 'string' && id[0] === 'r') { const q = H.pl.get(id.slice(1)); if (q && !q.down && G.vs && q.id !== from && !ally(from, q.id)) { q.lastBy = from; q.lastW = m.w; st.dmg += dmg * 0.45; hurtPlayer(q, dmg * (G.titan === from ? 1.7 : 1) * (zone === 'vent' ? 0.6 : 0.45), zone === 'vent' ? 'core' : zone, (H.pl.get(from) || q).x, (H.pl.get(from) || q).z); } continue; }
        const E = H.en.get(id); if (!E) continue; st.dmg += dmg; const sh = H.pl.get(from); damageEnemy(E, zone !== 'vent' && NORAY[m.w] && sh && shieldUp(E) && frontal(E, sh.x, sh.z) ? 'shield' : zone, dmg, from, m.w);
      }
      if (m.kbs) for (const [id, kx, kz] of m.kbs) { const E = H.en.get(id); if (E) { E.kx += kx / E.s; E.kz += kz / E.s; } }
      if (m.kb) { const E = H.en.get(m.kb[0]); if (E) { E.kx += m.kb[1] / E.s; E.kz += m.kb[2] / E.s; } }
      const tot = m.h.reduce((a, h) => a + (typeof h[0] === 'string' && h[0][1] === 'w' ? 0 : h[2]), 0); if (from !== NET.myId) toOne(from, { t: 'ult', a: tot * 0.12 }); else onClient({ t: 'ult', a: tot * 0.12 });
      break;
    }
    case 'mortar': { const S = PARTS.arm.mortar; spawnProj('pmortar', m.x, m.y, m.z, m.vx, m.vy, m.vz, from, S.dmg, S.splash, S.grav, S.name); break; }
    case 'rocket': { const p = H.pl.get(from), R = p && (m.s === 'la' || m.s === 'ra') && p[m.s] === 'rockets' ? partStat('arm', 'rockets', (p.up || {})[m.s]) : PARTS.arm.rockets; spawnProj('prock', m.x, m.y, m.z, m.vx, m.vy, m.vz, from, R.dmg, R.splash); break; }
    case 'shock': { const S = PARTS.arm.shock, p = H.pl.get(from); if (!p || (p.la !== 'shock' && p.ra !== 'shock')) break; const J = spawnProj('pshock', m.x, m.y, m.z, m.vx, m.vy, m.vz, from, S.dmg, S.splash, S.grav, S.name); J.stun = S.stun; break; }
    case 'grab': { const P = H.pr.get(m.id); if (P && !P.held && PROPS[P.type].grab) { P.held = from; P.rest = false; P.dirty = true; } break; }
    case 'throw': { const P = H.pr.get(m.id); if (P && P.held === from) { const p = H.pl.get(from); P.held = 0; P.vx = m.vx; P.vy = m.vy; P.vz = m.vz; P.wx = rnd(-3, 3); P.wz = rnd(-3, 3); P.by = from; P.hitT = null; P.hitP = null; P.rest = false; P.dirty = true; if (p) { const [x, y, z] = heldPose(p.x, p.y, p.z, p.yaw, P.type); P.x = x; P.y = y; P.z = z; } if (Math.hypot(m.vx, m.vz) > 5) stat(from).throws++; } break; }
    case 'kick': { const P = H.pr.get(m.id); if (P && P.type === 'block') damageProp(P.id, 40, from); if (P && H.pr.has(P.id) && !P.held && P.type !== 'pillar') { P.vx = m.vx / PROPS[P.type].mass; P.vy = m.vy; P.vz = m.vz / PROPS[P.type].mass; P.by = from; P.hitT = null; P.hitP = null; P.rest = false; P.wx = rnd(-4, 4); } else if (P && P.type === 'pillar') damageProp(P.id, 60, from); break; }
    case 'stomp': {
      for (const E of H.en.values()) { const d = Math.hypot(E.x - m.x, E.z - m.z); if (d < 10 + E.s) { damageEnemy(E, 'legs', 45 * (1 - d / 14), from, 'Stomp'); const a = Math.atan2(E.x - m.x, E.z - m.z); E.kx += Math.sin(a) * 18 / E.s; E.kz += Math.cos(a) * 18 / E.s; } }
      for (const P of H.pr.values()) { const d = Math.hypot(P.x - m.x, P.z - m.z); if (d < 11 && !P.held && P.type !== 'pillar') { P.vy = 9 / PROPS[P.type].mass + 3; P.wx = rnd(-3, 3); P.rest = false; P.by = from; } }
      emitAll({ t: 'dust', x: m.x, z: m.z, n: 25, s: 6, shake: 0.6 });
      break;
    }
    case 'scav': {
      const K = H.pk.get(m.id); if (!K) return;
      if (isSup(K.part) && G.titanMode && G.titan === from) return; // the Titan is big enough: super weapons are for the hunters
      const slot = K.slot === 'arm' ? (m.slot === 'ra' ? 'ra' : 'la') : K.slot, p = H.pl.get(from);
      // an upgrade kit has to fit the part the pilot has in that slot (the host's copy of their loadout), or it stays on the ground
      if (K.kit === 'mk' || K.kit === 'mod') {
        if (!p) return; const bit = { la: 1, ra: 2, legs: 4 }[slot], u = (p.up = p.up || {})[slot];
        if (kitNo(K, slot, p[slot], u, !bit || !!((p.fl === undefined ? 7 : p.fl) & bit))) return;
        const n = { t: u ? u.t | 0 : 0, m: u && u.m ? u.m.slice() : [] }; if (K.kit === 'mk') n.t++; else n.m.push(K.mod); p.up[slot] = n;
      }
      H.pk.delete(m.id); stat(from).swaps++;
      const out = { t: 'pk-', id: m.id, by: from, slot, part: K.part, ammo: K.ammo }; for (const k of ['kit', 'mod', 'mk', 'mods']) if (K[k] !== undefined) out[k] = K[k]; emitAll(out);
      if (p) { const u = p.up && p.up[slot]; feed2(K.kit === 'mk' ? `<b>${esc(p.name)}</b> upgraded their ${esc(upName(SLOTKIND[slot], p[slot], u))}` : K.kit === 'mod' ? `<b>${esc(p.name)}</b> fitted ${esc(MODS[K.mod].name)} to their ${esc(partName(slot, p[slot]))}` : K.kit === 'fix' ? `<b>${esc(p.name)}</b> patched up with salvage` : isSup(K.part) ? `<b>${esc(p.name)}</b> bolted on the <b>${esc(partName(K.slot, K.part))}</b>` : `<b>${esc(p.name)}</b> bolted on ${K.mk ? 'an elite' : 'a'} ${esc(partName(K.slot, K.part))}`); }
      break;
    }
    case 'sdrop': { const p = H.pl.get(from); if (p && G.titanMode && G.titan === from) dropSup(p, m.sup); break; }
    case 'open': { const P = H.pr.get(m.id), p = H.pl.get(from); if (P && P.type === 'drop' && P.rest && p && !p.down && Math.hypot(p.x - P.x, p.z - P.z) < 7) openDrop(P, from, false); break; }
    case 'hzuse': hzUse(from, m); break;
    case 'ds': case 'dmk': rdMsg(from, m); break; // a repair drone flying, beaming or marking (drone.js)
    case 'dfp': dftMsg(from, m); break; // a salvage draft pick (draft.js)
    case 'jpad': toAll(Object.assign({}, m, { from }), from); if (from !== NET.myId) onClient(Object.assign({}, m, { from })); break;
    case 'dead': { const p = H.pl.get(from); if (p) { p.down = 2; feed2(`<b>${esc(p.name)}</b> is scrapped for good`); dropSup(p, m.sup); } break; }
    case 'rev': { const p = H.pl.get(m.id); if (p && p.down === 1) { stat(from).revives++; p.down = 0; emitAll({ t: 'rev', to: m.id }); const r = H.pl.get(from); feed2(`<b>${esc(r ? r.name : '?')}</b> rebooted <b>${esc(p.name)}</b>`); } break; }
    default: lobbyMsg(from, m); break; // ready-up, chat and map pings (ui.js)
    case 'down': { const p = H.pl.get(from); if (p && p.down === 2) break; if (p && G.vs) { if (!vsDownOk(p)) break; vsKill(p, m.sup, m.fw); p.down = 1; setTimeout(() => { p.down = 0; }, 3800); for (const P of H.pr.values()) if (P.held === from) { P.held = 0; P.rest = false; } break; } if (p) { p.down = 1; stat(from).downs++; feed2(`<b>${esc(p.name)}</b> is down. Reboot them!`); for (const P of H.pr.values()) if (P.held === from) { P.held = 0; P.rest = false; } } break; }
  }
}
// the best part a pilot carries (highest Mk, then most mods): a Mk kit for that kind of part, and one of its mods as a mod kit. Stock all over: a Mk kit for any part
function vsKit(p, noArm) {
  let best = null, bs = 0; for (const s of noArm ? ['legs', 'core'] : ['la', 'ra', 'legs', 'core']) { const u = (p.up || {})[s]; if (!u || !p[s] || isSup(p[s])) continue; const sc = (u.t | 0) * 3 + (u.m || []).length; if (sc > bs) { bs = sc; best = s; } }
  const kind = best ? SLOTKIND[best] : pick(noArm ? ['legs', 'core'] : ['arm', 'arm', 'legs', 'core']); spawnPickup(kind, null, p.x + rnd(-1.5, 1.5), p.z + rnd(-1.5, 1.5), 0, { kit: 'mk' });
  const ms = best ? p.up[best].m || [] : []; if (ms.length) spawnPickup(kind, null, p.x + rnd(-2.5, 2.5), p.z + rnd(-2.5, 2.5), 0, { kit: 'mod', mod: pick(ms) });
}
function setTitan(id) { G.titan = id; emitAll({ t: 'titan', id }); const p = H.pl.get(id); if (p) feed2(`<b>${esc(p.name)}</b> is the TITAN`); }
function vsKill(p, sup, fw) {
  stat(p.id).downs++;
  const k = H.pl.get(p.lastBy), wasTitan = G.titanMode && G.titan === p.id;
  if (wasTitan) setTitan(k && k.id !== p.id ? k.id : pick([...H.pl.keys()].filter(id => id !== p.id)) || p.id);
  // a scrap is a point (3 for the Titan, 2 for a pilot with a bounty on them): vsKilled keeps the score, the streaks and the card the victim sees (versus.js)
  const kk = k && k.id !== p.id ? k : null, r = vsKilled(p, kk, wasTitan);
  if (kk) { stat(k.id).kills++; emitAll({ t: 'kc', to: k.id, n: p.name }); feed2(`<b>${esc(k.name)}</b>'s ${frankW(k, p.lastW)} scrapped <b>${esc(p.name)}</b>` + (r.bounty ? ' and took the <b>bounty</b>: +2' : '')); vsStreakFeed(k, r.n); }
  else feed2(p.lastBy === 'hz' ? `The <b>magnet storm</b> scrapped <b>${esc(p.name)}</b>` : `<b>${esc(p.name)}</b> scrapped themselves`); // storm junk has no scorer (hack.js)
  p.lastBy = null;
  // the victim's wreck stays to be ripped apart: its arms go to whoever rips them (hack.js), so only what is not on the wreck drops
  const fr = frankWreck(p, sup, fw, kk);
  // the victim drops what they carried for the hunters: any super or field weapon (with the shots left in it), and an upgrade kit for their best part
  dropSup(p, fr ? fr.sup : sup); vsKit(p, !!fr);
  // a dethroned Titan leaves its fist behind
  if (wasTitan && ![...H.pl.values()].some(q => q.id !== p.id && (q.la === 'fist' || q.ra === 'fist'))) { const a = rnd(6.283); supDrop('fist', p.x + Math.cos(a) * 3.5, p.z + Math.sin(a) * 3.5, `<b>${esc(p.name)}</b> was dethroned and dropped the <b>Titan Fist</b>`); }
  vsScoreSend(); vsCheckEnd();
}
// super weapon drops: one beacon pickup, a banner for everyone and a line in the feed
function supDrop(id, x, z, txt, ammo) {
  // only one Titan Fist at a time: a second one tops up the one already lying there
  if (id === 'fist') { const old = [...H.pk.values()].find(K => K.part === 'fist'); if (old) { ammo = Math.max(old.ammo || 0, ammo || PARTS.arm.fist.ammo); x = old.x; z = old.z; H.pk.delete(old.id); emitAll({ t: 'pk-', id: old.id }); } }
  const K = spawnPickup('arm', id, x, z, ammo); if (!K) return null;
  emitAll({ t: 'supdrop', part: id, x: Math.round(K.x), z: Math.round(K.z), where: whereName(K.x, K.z) }); if (txt) feed2(txt);
  return K;
}
// a pilot who goes down for good (Waves) or is scrapped (Versus) with a super weapon drops it with the shots it had left
// sup: [[part, shots left], ...] as the pilot's client reports it (clients own their weapons)
function dropSup(p, sup) {
  let n = 0; if (!Array.isArray(sup)) return false;
  for (const s of sup.slice(0, 2)) { if (!Array.isArray(s) || !isSup(s[0]) || !(s[1] > 0)) continue; n++; const a = rnd(6.283); supDrop(s[0], p.x + Math.cos(a) * 3.5, p.z + Math.sin(a) * 3.5, `<b>${esc(p.name)}</b> dropped the <b>${esc(partName('arm', s[0]))}</b>`, Math.min(s[1] | 0, PARTS.arm[s[0]].ammo)); }
  return n > 0;
}
function feed2(txt) { emitAll({ t: 'kill', txt }); }
function emitAll(m) { toAll(m); onClient(m); }
function stat(id) { return H.stats[id] || (H.stats[id] = { kills: 0, dmg: 0, downs: 0, swaps: 0, throws: 0, pkills: 0, revives: 0, score: 0, hdmg: 0 }); }
function lobbyBroadcast() { const players = [...H.pl.values()].map(p => Object.assign({ id: p.id, name: p.name, cls: p.cls, la: p.la, ra: p.ra, legs: p.legs, core: p.core, rdy: p.rdy ? 1 : 0 }, lookOf(p))); emitAll(Object.assign({ t: 'lobby', players, mode: H.mode || 'coop' }, lobbyExtra(), vsLobbyExtra(), kingLobbyExtra())); }

// ----- props -----
function hostSpawnProps(seed) {
  const r = mulberry(seed * 3 + 1); let id = 1;
  const add = (type, x, z, ry) => { const P = { id: id++, type, x, y: 0, z, rx: 0, ry, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, hp: PROPS[type].hp, held: 0, rest: true, dirty: true }; H.pr.set(P.id, P); return P; };
  const free = (x, z, rad) => { for (const c of COL) if (x > c.x0 - rad && x < c.x1 + rad && z > c.z0 - rad && z < c.z1 + rad) return false; for (const P of H.pr.values()) if (Math.hypot(P.x - x, P.z - z) < rad + PROPS[P.type].r + 1) return false; for (const rp of RAMPS) if (x > rp.x0 - rad && x < rp.x1 + rad && z > rp.z0 - rad && z < rp.z1 + rad) return false; for (const [jx, jz] of JPADS) if (Math.hypot(x - jx, z - jz) < rad + 3) return false; for (const c of MAP.props.clear || []) if (x > c[0] - rad && x < c[1] + rad && z > c[2] - rad && z < c[3] + rad) return false; return Math.abs(x) < ARENA - 6 && Math.abs(z) < ARENA - 6 && !hazardZone(x, z, rad); };
  const place = (type, n, cx = 0, cz = 0, r0 = 0, r1 = 0) => { let k = 0; for (let tries = 0; tries < 400 && k < n; tries++) { let x = (r() * 2 - 1) * (ARENA - 8), z = (r() * 2 - 1) * (ARENA - 8); if (r1) { const a = r() * 6.283, d = r0 + r() * (r1 - r0); x = cx + Math.cos(a) * d; z = cz + Math.sin(a) * d; } if (Math.hypot(x - MAP.spawn[0], z - MAP.spawn[1]) < 10) continue; if (free(x, z, PROPS[type].r + 1)) { add(type, x, z, r() * Math.PI * 2); k++; } } };
  H.dropWave = 2; H.dropIn = 0; H.dropT = 90; H.supT = 0; H.brk = null; H.bossN = 0;
  // what goes where is the map's (MAP.props): stacked blocks that come down when a low one breaks,
  const Q = MAP.props, block = (x, z, lvl) => { const P = add('block', x, z, 0); P.y = lvl * 2.8; P.col = addCol(x, z, 2.8, 2.8, P.y, P.y + 2.8, { pid: P.id }); };
  for (const [x, z, l] of Q.blocks ? Q.blocks() : []) block(x, z, l);
  // metal for the magnet crane to pick up, and cars by the pit and the press to throw in,
  for (const k of ['crane', 'pit', 'comp']) for (const [type, n, r0, r1, at] of Q.near[k] || []) place(type, n, at ? at[0] : HZ[k].x, at ? at[1] : HZ[k].z, r0, r1);
  // pillars (rows of destructible cover), cars, vans, barrels and crates all over, a parking row of cars right in front of the crew,
  for (const [x, z] of Q.pillars) if (free(x, z, 2)) { const P = add('pillar', x, z, 0); P.col = addCol(x, z, 2.6, 2.6, 0, 9, { pid: P.id }); }
  for (const a of Q.scatter) place(...a);
  for (const [x, z, type] of Q.park) if (free(x, z, 2.2)) add(type, x, z, Math.PI / 2 + rnd(-0.2, 0.2));
  // and fuel depots: gas tanks packed with barrels, so one shot sets off the lot
  for (const [x, z] of Q.depots) { place('tank', 2, x, z, 0, 3.5); place('barrel', 2, x, z, 1, 5); }
  place('tank', Q.tanks);
  for (const P of H.pr.values()) if (P.type !== 'block') P.y = P.type === 'pillar' ? 0 : groundAt(P.x, P.z, 3);
  H.nextProp = id; H.fires = []; H.fireId = 1; H.fireT = 0;
}
function propList() { return [...H.pr.values()].map(P => [P.id, P.type, +P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.ry.toFixed(2)]); }
function damageProp(id, dmg, by) {
  const P = H.pr.get(id); if (!P) return; P.hp -= dmg * (P.mgB ? 0.35 : 1); const D0 = PROPS[P.type]; // storm junk is tough while it flies (hack.js)
  if (P.hp > 0) {
    // a wreck that takes enough damage catches fire and blows a few seconds later; a gas tank vents and rockets off
    if (D0.burn && !P.burn && P.hp < D0.hp * 0.4) { P.burn = 3.5; P.burnBy = H.pl.has(by) ? by : null; emitAll({ t: 'pfire', id }); }
    if (D0.vent && !P.vent && P.hp < D0.hp * 0.65) { const s = H.pl.get(by), a = s ? Math.atan2(P.x - s.x, P.z - s.z) + rnd(-0.5, 0.5) : rnd(6.283); P.vent = 1.6; P.vdx = Math.sin(a); P.vdz = Math.cos(a); P.held = 0; P.rest = false; P.by = H.pl.has(by) ? by : by === 'e' ? 'e' : null; P.wx = rnd(-6, 6); P.wz = rnd(-6, 6); P.dirty = true; emitAll({ t: 'pvent', id, d: 1.6 }); }
    return;
  }
  if (P.type === 'drop') return openDrop(P, by, true);
  if (by && H.pl.has(by)) H.brk = [by, G.t];
  H.pr.delete(id); if (P.col) { const i = COL.indexOf(P.col); if (i >= 0) COL.splice(i, 1); }
  emitAll({ t: 'pd', id });
  const D = PROPS[P.type]; if (D.boom) setTimeout(() => explodeAt(P.x, P.y + 1, P.z, D.boom, D.bdmg, by, P.type === 'barrel' ? 1 : P.type === 'tank' ? 1.7 : 1.3), 60);
  if (D.fire && !inPit(P.x, P.z)) { const gy = groundAt(P.x, P.z, P.y + 1); if (P.y - gy < 4) spawnFire(P.x, P.z, D.fire, P.type === 'tank' ? 7 : 5.5, H.pl.has(by) ? by : by === 'e' ? 'e' : null); }
}
function explodeAt(x, y, z, rad, dmg, by, size = 1, wn = 'Explosion') {
  emitAll({ t: 'boom', x, y, z, s: size }); wreckBlast(x, y, z, rad, dmg, by);
  const K = HZ.crane; if (K.carry && Math.hypot(x - K.x - Math.cos(K.ang) * K.r, y - K.hy, z - K.z - Math.sin(K.ang) * K.r) < rad + 2) craneDrop(H.pl.has(by) ? by : null);
  const ef = by === 'e' && wn === 'Mortar' ? 0.35 : 1;
  for (const E of [...H.en.values()]) { const d = Math.hypot(E.x - x, E.y + 2 * E.s - y, E.z - z); if (d < rad + 1.5 * E.s) { const f = 1 - d / (rad + 1.5 * E.s) * 0.6; if (shieldUp(E) && d > 1.5 * E.s && frontal(E, x, z)) { damageEnemy(E, 'shield', dmg * f * 0.75 * ef, by, wn); damageEnemy(E, 'core', dmg * f * 0.25 * ef, by, wn); } else damageEnemy(E, 'core', dmg * f * ef, by, wn); if (H.pl.has(by)) stat(by).dmg += dmg * f; const a = Math.atan2(E.x - x, E.z - z); E.kx += Math.sin(a) * 14 * f / E.s; E.kz += Math.cos(a) * 14 * f / E.s; } }
  for (const P of [...H.pr.values()]) { if (P.held) continue; const d = Math.hypot(P.x - x, P.z - z); if (d < rad * 1.4 && d > 0.01) { damageProp(P.id, dmg * 0.6 * (1 - d / (rad * 1.4)), by); if (P.type !== 'pillar' && H.pr.has(P.id)) { const f = (1 - d / (rad * 1.4)) * 14 / PROPS[P.type].mass; P.vx += (P.x - x) / d * f; P.vz += (P.z - z) / d * f; P.vy += f * 0.8; P.wx = rnd(-4, 4); P.wz = rnd(-4, 4); P.rest = false; } } }
  for (const p of H.pl.values()) { if (p.down || ally(by, p.id)) continue; const d = Math.hypot(p.x - x, p.y + 2.5 - y, p.z - z); if (d < rad + 1) { const own = by && by !== 'e'; const vsHit = (G.vs || hackPair(by, p.id)) && own && by !== p.id; if (vsHit) { p.lastBy = by; p.lastW = wn; } if (own && !vsHit) continue; hurtPlayer(p, dmg * (1 - d / (rad + 1)) * (vsHit ? 0.35 : 0.7), 'core', x, z); } }
  rdBlast(x, y, z, rad, dmg, by); // repair drones in the blast (drone.js)
}
function hurtPlayer(p, a, zone, sx, sz, kb) { if (hackHurt(p, a)) return; if (vsShielded(p.id)) return; if (G.titanMode && G.titan === p.id) a *= clamp(3 / Math.max(1, H.pl.size - 1), 0.6, 1); if (!G.vs) a *= DIFF; if (a < 0.5) return; kingHurt(p, a); const m = { t: 'dmg', to: p.id, a: +a.toFixed(1), z: zone, x: sx, zz: sz }; if (kb) m.kb = [+kb[0].toFixed(1), +kb[1].toFixed(1)]; if (p.id === NET.myId) onClient(m); else toOne(p.id, m); }
function propsStep(dt) {
  const chk = (H.supT = (H.supT || 0) - dt) <= 0; if (chk) H.supT = 0.2;
  for (const P of H.pr.values()) {
    const D = PROPS[P.type];
    if (P.mg) { magnetProp(P, dt); continue; } // caught in a magnet storm (hack.js)
    if (P.held === 'crane') { const K = HZ.crane; P.x = K.x + Math.cos(K.ang) * K.r; P.z = K.z + Math.sin(K.ang) * K.r; P.y = K.hy - 0.45 - D.h; P.rx *= 0.9; P.rz *= 0.9; P.dirty = true; continue; }
    if (P.held) {
      // (a pilot first: a friend's connection id is a string of its own, and one in sixteen begins with an e, which was read as an enemy's number: that friend could never carry anything)
      const h = H.pl.get(P.held) || (typeof P.held === 'string' && P.held[0] === 'e' ? H.en.get(+P.held.slice(1)) : undefined);
      if (!h) { P.held = 0; P.rest = false; continue; }
      if (h.def) { P.x = h.x; P.y = h.y + 5.5 * h.s; P.z = h.z; P.ry = h.yaw; }
      else { const [x, y, z] = heldPose(h.x, h.y, h.z, h.yaw, P.type); P.x = x; P.y = y - 0.3; P.z = z; P.ry = h.yaw; P.rx = P.rz = 0; }
      P.dirty = true; continue;
    }
    if (P.rest) {
      // anything left hanging when what held it up is gone comes down (stacked blocks topple)
      if (!chk || P.y < 0.3 || P.type === 'pillar' || groundAt(P.x, P.z, P.y + 0.1, 0.3) > P.y - 0.3) continue;
      P.rest = false; P.fall = 1; P.by = H.brk && G.t - H.brk[1] < 3 ? H.brk[0] : null;
      if (P.type === 'block') { P.vx = rnd(-1.6, 1.6); P.vz = rnd(-1.6, 1.6); P.wx = rnd(-1.4, 1.4); P.wz = rnd(-1.4, 1.4); }
    }
    if (P.col && P.type === 'block') { const i = COL.indexOf(P.col); if (i >= 0) COL.splice(i, 1); P.col = null; }
    if (P.vent > 0) { P.vent -= dt; P.vx += P.vdx * 60 * dt; P.vz += P.vdz * 60 * dt; P.vy = Math.min(4, P.vy + 34 * dt); const hs = Math.hypot(P.vx, P.vz); if (hs > 30) { P.vx *= 30 / hs; P.vz *= 30 / hs; } P.fall = 0; if (P.vent <= 0) { damageProp(P.id, 999, P.by); continue; } }
    P.vy -= 28 * dt; if (P.type === 'drop') { if (P.vy < -14) P.vy = -14; P.ry += 0.4 * dt; } P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt; P.rx += P.wx * dt; P.rz += P.wz * dt; P.dirty = true;
    const sp = Math.hypot(P.vx, P.vy, P.vz);
    const [nx, nz, hitW, hc] = pushOut(P.x, P.z, D.r * 0.8, P.y, D.h);
    // a car thrown into a stack of blocks (or a pillar) hits it hard and shoves it
    if (hitW && hc && hc.pid && sp > 8) { const B = H.pr.get(hc.pid); if (B && B !== P) { damageProp(B.id, sp * D.mass * 1.5, P.by); if (H.pr.has(B.id) && B.type === 'block') { B.rest = false; B.fall = 1; B.by = P.by; B.vx += P.vx * 0.4; B.vz += P.vz * 0.4; B.wx = rnd(-2, 2); B.wz = rnd(-2, 2); } } }
    const thru = hitW && hc && hc.wid !== undefined && sp > 6 && wreckHit(hc.wid, sp * D.mass * 4, P.by, P.x - P.vx, P.z - P.vz, 'prop');
    if (hitW && !thru) { if (sp > 14) { damageProp(P.id, sp * 1.2, P.by); if (!H.pr.has(P.id)) continue; } P.vx *= -0.3; P.vz *= -0.3; }
    if (thru) { P.vx *= 0.7; P.vz *= 0.7; } else { P.x = nx; P.z = nz; }
    if (P.fall && P.vy < -6) { crushCheck(P, D); if (!H.pr.has(P.id)) continue; }
    const gy = groundAt(P.x, P.z, P.y, 1.5);
    if (P.y <= gy) {
      if (P.vy < -10) { emitAll({ t: 'dust', x: P.x, z: P.z, n: 8, s: D.r, snd: 1 }); if (sp > 16) { damageProp(P.id, sp * 0.8, P.by); if (!H.pr.has(P.id)) continue; } }
      P.y = gy; P.vy = Math.abs(P.vy) > 6 ? -P.vy * 0.25 : 0; P.vx *= 0.82; P.vz *= 0.82; P.wx *= 0.8; P.wz *= 0.8;
      if (P.type === 'drop' && !P.landed) { P.landed = 1; emitAll({ t: 'dust', x: P.x, z: P.z, n: 30, s: 4, shake: 0.7, snd: 1 }); }
      if (Math.hypot(P.vx, P.vz) < 0.6 && Math.abs(P.vy) < 0.5) { const q = P.type === 'block' ? Math.PI / 2 : Math.PI; P.rest = true; P.vx = P.vz = P.vy = 0; P.rx = Math.round(P.rx / q) * q; P.rz = Math.round(P.rz / q) * q; P.by = null; P.fall = 0; P.hitE = null; P.hitT = null; P.hitP = null; if (P.type === 'block') P.col = addCol(P.x, P.z, 2.8, 2.8, P.y, P.y + 2.8, { pid: P.id }); }
    }
    // thrown props smash into enemies, and enemy-thrown props smash players
    if (sp > 9) {
      if (P.by && P.by !== 'e') for (const E of [...H.en.values()]) {
        if (P.hitT && P.hitT.has(E.id)) continue; // (one hit a flight: the mark is the prop's and goes when it is thrown again or comes to rest. On the enemy it stayed for good, and the same car flew through it ever after)
        const dx = E.x - P.x, dz = E.z - P.z, dy = E.y + 2.5 * E.s - P.y; if (Math.hypot(dx, dz) < D.r + 1.5 * E.s && Math.abs(dy) < 3 * E.s) {
          (P.hitT || (P.hitT = new Set())).add(E.id); const dmg = sp * D.mass * 2.6; const st = stat(P.by); st.dmg += dmg;
          const killed = damageEnemy(E, 'core', dmg, P.by, 'flying ' + P.type); if (killed) stat(P.by).pkills++;
          E.kx += P.vx * 0.6 / E.s; E.kz += P.vz * 0.6 / E.s; P.vx *= 0.35; P.vz *= 0.35; emitAll({ t: 'boom', x: P.x, y: P.y + 1, z: P.z, s: 0.4 });
          damageProp(P.id, 30, P.by); if (!H.pr.has(P.id)) break;
        }
      }
      // propPk (hack.js): 1 for enemy throws and in versus; in co-op only the hacked pilot and the crew, and storm junk at reduced damage
      if (P.by) for (const p of H.pl.values()) { if (p.down || P.hitP === p.id || p.id === P.by || ally(P.by, p.id)) continue; const pk = propPk(P, p); if (!pk) continue; if (Math.hypot(p.x - P.x, p.z - P.z) < D.r + 1.4 && P.y < p.y + 5) { P.hitP = p.id; if (P.by !== 'e' && (G.vs || pk === 1)) { p.lastBy = P.by; p.lastW = P.mgB ? 'Magnet storm' : 'flying ' + P.type; } hurtPlayer(p, 22 * D.mass * pk, 'core', P.x, P.z); P.vx *= 0.3; P.vz *= 0.3; damageProp(P.id, 40, G.teamMode ? P.by : 'e'); break; } }
    }
  }
}

// something heavy falling on mechs: crane drops, toppling blocks, the airdrop crate
function crushCheck(P, D) {
  const hit = P.hitE || (P.hitE = new Set()), byP = H.pl.has(P.by) ? P.by : null;
  for (const E of [...H.en.values()]) { if (hit.has(E.id) || !E.landed) continue; if (Math.hypot(E.x - P.x, E.z - P.z) < D.r + 1.3 * E.s && P.y < E.y + 5 * E.s && P.y > E.y + 0.5) { hit.add(E.id); damageEnemy(E, 'core', Math.min(260, 45 * D.mass), byP || (E.last && H.pl.has(E.last.by) ? E.last.by : 'hz'), 'falling ' + P.type); emitAll({ t: 'dust', x: E.x, z: E.z, n: 10, s: 2, shake: 0.4, snd: 1 }); } }
  for (const p of H.pl.values()) { if (p.down || hit.has(p.id) || p.id === byP || (byP && !G.vs) || ally(byP, p.id)) continue; if (Math.hypot(p.x - P.x, p.z - P.z) < D.r + 1.2 && P.y < p.y + 5 && P.y > p.y + 0.5) { hit.add(p.id); if (byP) p.lastBy = byP; p.lastW = 'falling ' + P.type; hurtPlayer(p, Math.min(70, 22 * D.mass), 'core', P.x, P.z); } }
}

// ----- hazards: compactor, magnet crane, molten pit (timing lives here, the look in world.js) -----
function hzBy(E) { return E.last && H.pl.has(E.last.by) ? E.last.by : 'hz'; }
function hazardsStep(dt) {
  const t0 = HZ.ct % COMP_CYCLE; HZ.ct += dt; const t1 = HZ.ct % COMP_CYCLE;
  if (t0 < COMP_DOWN && t1 >= COMP_DOWN) compactorSlam();
  craneStep(dt);
  for (const c of CONSOLES) if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
  if (HZ.erupt > 0) { HZ.erupt = Math.max(0, HZ.erupt - dt); if (!HZ.erupt) HZ.pitBy = null; }
  HZ.pitT = (HZ.pitT || 0) - dt; if (HZ.pitT <= 0) { HZ.pitT = 0.25; pitBurn(0.25); firesBurn(0.25); }
  for (const P of [...H.pr.values()]) if (P.burn > 0 && (P.burn -= dt) <= 0) damageProp(P.id, 9999, P.burnBy);
  HZ.msgT -= dt; if (HZ.msgT <= 0) { HZ.msgT = 0.1; const K = HZ.crane; if (NET.online && (NET.conns.size || NET.bc)) toAll({ t: 'hz', a: [+HZ.ct.toFixed(2), +K.ang.toFixed(3), +K.r.toFixed(2), +K.hy.toFixed(2), K.mag, ...CONSOLES.map(c => +c.cd.toFixed(1)), +(HZ.erupt || 0).toFixed(2), HZ.gate && HZ.gate.open ? 1 : 0] }); }
}
function compactorSlam() {
  const C = HZ.comp, inside = (x, z) => inCompactor(x, z, 0.8), by = H.pl.has(HZ.compBy) ? HZ.compBy : null; HZ.compBy = null;
  emitAll({ t: 'dust', x: C.x, z: C.z, n: 40, s: 7, shake: 1.4, snd: 1 });
  for (const p of H.pl.values()) if (!p.down && inside(p.x, p.z) && p.y < 4 && !ally(by, p.id)) { p.lastW = C.name; if (G.vs && by && by !== p.id) p.lastBy = by; hurtPlayer(p, 170, 'core', C.x, C.z); }
  for (const E of [...H.en.values()]) if (E.landed && inside(E.x, E.z) && E.y < 4) { damageEnemy(E, 'legs', 300, by || hzBy(E), C.name); if (H.en.has(E.id)) damageEnemy(E, 'core', 600, by || hzBy(E), C.name); }
  for (const P of [...H.pr.values()]) if (!P.held && inside(P.x, P.z) && P.y < 4) damageProp(P.id, 9999, by || (H.pl.has(P.by) ? P.by : null));
}
function pitBurn(dt) {
  // an eruption reaches past the rim and up into the air, and burns three times as hot
  const er = HZ.erupt > 0, pad = er ? 5 : 0, top = er ? 4 : 0.8, k = er ? 3 : 1, by = er && H.pl.has(HZ.pitBy) ? HZ.pitBy : null;
  for (const p of H.pl.values()) if (!p.down && inPit(p.x, p.z, pad) && p.y < top) { p.lastW = HZ.pit.name; if (G.vs && by && by !== p.id && !ally(by, p.id)) p.lastBy = by; else if (by && (!G.vs || ally(by, p.id)) && !inPit(p.x, p.z)) continue; hurtPlayer(p, 20 * dt * (er ? 2 : 1), 'legs', p.x, p.z); }
  for (const E of [...H.en.values()]) if (E.landed && inPit(E.x, E.z, pad) && E.y < top) { damageEnemy(E, 'legs', 45 * dt * k, by || hzBy(E), HZ.pit.name); if (H.en.has(E.id)) damageEnemy(E, 'core', 22 * dt * k, by || hzBy(E), HZ.pit.name); }
  if (er) for (const P of [...H.pr.values()]) if (!P.held && P.type !== 'drop' && inPit(P.x, P.z, pad) && !inPit(P.x, P.z) && P.y < top) damageProp(P.id, 30 * dt, by);
  for (const P of [...H.pr.values()]) if (!P.held && P.type !== 'drop' && inPit(P.x, P.z) && P.y < 1) { emitAll({ t: 'dust', x: P.x, z: P.z, n: 6, s: 1.5 }); damageProp(P.id, 9999, H.pl.has(P.by) ? P.by : null); }
}
function craneStep(dt) {
  const K = HZ.crane;
  const q = K.rush ? 3 : 1, rot = (ta, sp) => { const d = angDiff(K.ang, ta); K.ang += clamp(d, -sp * q * dt, sp * q * dt); return Math.abs(d); };
  const mv = (cur, tgt, sp) => cur + clamp(tgt - cur, -sp * q * dt, sp * q * dt);
  const polar = (x, z) => [Math.atan2(z - K.z, x - K.x), Math.hypot(x - K.x, z - K.z)];
  const ok = (x, z) => { const d = Math.hypot(x - K.x, z - K.z); return d > K.reach[0] && d < K.reach[1]; };
  K.timer -= dt;
  if (K.st === 'idle') {
    K.mag = 0; K.ang += 0.1 * dt; K.r = mv(K.r, 16 + Math.sin(HZ.ct * 0.2) * 6, 3); K.hy = mv(K.hy, 16, 4);
    if (K.timer <= 0) { const c = [...H.pr.values()].filter(P => !P.held && P.rest && ['car', 'van', 'wreck', 'barrel'].includes(P.type) && ok(P.x, P.z) && !hazardZone(P.x, P.z)); if (c.length) { K.tgt = pick(c).id; K.st = 'seek'; K.timer = 0; } else K.timer = 4; }
  } else if (K.st === 'seek' || K.st === 'lower') {
    const P = H.pr.get(K.tgt); if (!P || P.held || (!P.rest && K.st === 'seek') || K.timer < -25) { K.st = 'idle'; K.timer = 3; K.rush = 0; return; }
    const [a, d] = polar(P.x, P.z), da = rot(a, 0.55); K.r = mv(K.r, d, 6);
    if (K.st === 'seek') { K.hy = mv(K.hy, 16, 4); if (da < 0.02 && Math.abs(K.r - d) < 0.3) K.st = 'lower'; }
    else { K.mag = 1; const ty = P.y + PROPS[P.type].h + 0.45; K.hy = mv(K.hy, ty, 7); if (K.hy - ty < 0.1) { P.held = 'crane'; P.rest = false; P.dirty = true; K.carry = P.id; K.st = 'lift'; emitAll({ t: 'hzfx', k: 'clamp' }); } }
  } else if (K.st === 'lift' || K.st === 'carry') {
    const P = H.pr.get(K.carry); if (!P || P.held !== 'crane') { K.carry = 0; K.st = 'idle'; K.timer = 6; K.rush = 0; return; }
    if (K.st === 'lift') { K.hy = mv(K.hy, 17, 5); if (K.hy > 16.9) { if (!K.rush) craneTarget(); K.st = 'carry'; K.timer = 0; } return; }
    let [tx, tz] = K.dt; const T = K.dtE && (H.en.get(K.dtE) || H.pl.get(K.dtE)); if (T && ok(T.x, T.z)) { tx = T.x; tz = T.z; }
    const [a, d] = polar(tx, tz), r = clamp(d, K.reach[0] + 1, K.reach[1] - 1), da = rot(a, 0.42); K.r = mv(K.r, r, 4);
    if ((da < 0.03 && Math.abs(K.r - r) < 0.5) || K.timer < -20) craneDrop(K.rush || null, !!K.rush);
  }
}
// where the crane drops its load: onto an enemy in co-op, onto a pilot in versus, into the compactor, or anywhere
function craneTarget() {
  const K = HZ.crane, ok = (x, z) => { const d = Math.hypot(x - K.x, z - K.z); return d > K.reach[0] && d < K.reach[1]; };
  const c = G.vs ? [...H.pl.values()].filter(p => !p.down && ok(p.x, p.z)) : [...H.en.values()].filter(E => E.landed && ok(E.x, E.z));
  K.dtE = 0;
  if (c.length) { const T = pick(c); K.dtE = T.id; K.dt = [T.x, T.z]; }
  else if (Math.random() < 0.4 && ok(HZ.comp.x, HZ.comp.z)) K.dt = [HZ.comp.x, HZ.comp.z];
  else { const a = rnd(6.283), d = rnd(K.reach[0] + 2, K.reach[1] - 2); K.dt = [K.x + Math.cos(a) * d, K.z + Math.sin(a) * d]; }
}
function craneDrop(by, rush) {
  const K = HZ.crane, P = H.pr.get(K.carry); by = H.pl.has(by) ? by : null;
  if (P && P.held === 'crane') { P.held = 0; P.rest = false; P.vx = P.vz = 0; P.vy = rush ? -12 : -2; P.wx = rnd(-1, 1); P.wz = rnd(-1, 1); P.by = by; P.fall = 1; P.hitE = null; P.hitP = null; P.dirty = true; }
  K.carry = 0; K.mag = 0; K.st = 'idle'; K.timer = rnd(8, 14); K.rush = 0; emitAll({ t: 'hzfx', k: 'release', by: rush ? null : by });
  if (by && !rush) { const p = H.pl.get(by); if (p) feed2(`<b>${esc(p.name)}</b> shot the magnet loose`); }
}
// a console sets its hazard off now: the host checks the pilot is at it and it has recharged
function hzUse(from, m) {
  const p = H.pl.get(from), c = CONSOLES[m.k], say = x => { if (from === NET.myId) onClient(x); else toOne(from, x); };
  if (!p || p.down || !c || Math.hypot(p.x - c.x, p.z - c.z) > 7 || c.cd > 0 || consoleBusy(c)) return;
  if (c.k === 'comp') { HZ.ct += COMP_SLAM - 1.5 - HZ.ct % COMP_CYCLE; HZ.compBy = from; }
  else if (c.k === 'crane') { if (!craneRush(from, +m.ax, +m.az)) return say({ t: 'hzno', k: 'crane' }); }
  else if (c.k === 'gate') { if (!HZ.gate) return; HZ.gate.open = HZ.gate.open ? 0 : 1; for (const q of CONSOLES) if (q.k === 'gate') q.cd = q.max; emitAll({ t: 'hzuse', k: m.k, by: from, o: HZ.gate.open }); feed2(`<b>${esc(p.name)}</b> ${HZ.gate.open ? 'opened' : 'closed'} the north gate`); return; }
  else { HZ.erupt = ERUPT_T; HZ.pitBy = from; for (let i = 0; i < 3; i++) { const [qx, qz, qw, qd] = HZ.pit.rs.length > 1 ? pitRect() : HZ.pit.rs[0]; emitAll({ t: 'boom', x: qx + rnd(-qw / 3, qw / 3), y: 1, z: qz + rnd(-qd / 3, qd / 3), s: 1.2 }); } if (MAP.hz.pit.rim) { const P = HZ.pit; for (const s of [-1, 1]) spawnFire(P.x + s * (P.w / 2 + 3), P.z + rnd(-3, 3), 3, ERUPT_T + 2, from); } }
  c.cd = c.max; emitAll({ t: 'hzuse', k: m.k, by: from });
  feed2(`<b>${esc(p.name)}</b> ${c.did || (c.k === 'comp' ? 'slammed the compactor' : c.k === 'crane' ? 'called a crane drop' : 'set off the molten pit')}`);
}
// the crane swings at full speed to the spot the pilot aimed at (or the nearest target there) and drops what it holds, grabbing the nearest metal first if it holds nothing
function craneRush(by, ax, az) {
  const K = HZ.crane, ok = (x, z) => { const d = Math.hypot(x - K.x, z - K.z); return d > K.reach[0] && d < K.reach[1]; };
  const pool = G.vs ? [...H.pl.values()].filter(q => !q.down && q.id !== by && !ally(by, q.id)) : [...H.en.values()].filter(E => E.landed);
  if (!isFinite(ax) || !isFinite(az)) { ax = K.x; az = K.z; }
  let T = null, bd = 12; for (const e of pool) { const d = Math.hypot(e.x - ax, e.z - az); if (d < bd && ok(e.x, e.z)) { bd = d; T = e; } }
  const a = Math.atan2(az - K.z, ax - K.x), d = clamp(Math.hypot(ax - K.x, az - K.z), K.reach[0] + 1, K.reach[1] - 1);
  const mx = K.x + Math.cos(K.ang) * K.r, mz = K.z + Math.sin(K.ang) * K.r;
  if (!K.carry) { const c = [...H.pr.values()].filter(P => !P.held && P.rest && ['car', 'van', 'wreck', 'barrel', 'tank', 'crate'].includes(P.type) && ok(P.x, P.z) && !hazardZone(P.x, P.z)); if (!c.length) return false; c.sort((A, B) => Math.hypot(A.x - mx, A.z - mz) - Math.hypot(B.x - mx, B.z - mz)); K.tgt = c[0].id; K.st = 'seek'; K.timer = 0; }
  else { K.st = 'carry'; K.timer = 0; }
  K.rush = by; K.dtE = T ? T.id : 0; K.dt = [K.x + Math.cos(a) * d, K.z + Math.sin(a) * d]; return true;
}
// fire puddles from burst barrels, tanks and wrecks: they burn what stands in them and cook off other barrels
function spawnFire(x, z, r, d, by) {
  if (inPit(x, z)) return; if (H.fires.length >= 10) H.fires.shift();
  const F = { id: H.fireId++, x: +x.toFixed(1), z: +z.toFixed(1), r, t: d, by }; H.fires.push(F); emitAll({ t: 'fire', id: F.id, x: F.x, z: F.z, r, d });
}
function firesBurn(dt) {
  for (let i = H.fires.length - 1; i >= 0; i--) {
    const F = H.fires[i]; F.t -= dt; if (F.t <= 0) { H.fires.splice(i, 1); continue; }
    const pb = H.pl.has(F.by) ? F.by : null, gy = groundAt(F.x, F.z, 3);
    for (const p of H.pl.values()) if (!p.down && Math.hypot(p.x - F.x, p.z - F.z) < F.r + 0.6 && p.y < gy + 1.2) { if ((pb && !G.vs && F.by !== 'e') || ally(pb, p.id)) continue; if (G.vs && pb && pb !== p.id) p.lastBy = pb; p.lastW = 'Fire'; hurtPlayer(p, 14 * dt, 'legs', F.x, F.z); }
    for (const E of [...H.en.values()]) if (E.landed && Math.hypot(E.x - F.x, E.z - F.z) < F.r + 1.2 * E.s && E.y < gy + 1.2) { damageEnemy(E, 'legs', 30 * dt, pb || hzBy(E), 'Fire'); if (H.en.has(E.id)) damageEnemy(E, 'core', 10 * dt, pb || hzBy(E), 'Fire'); }
    for (const P of [...H.pr.values()]) if (!P.held && PROPS[P.type].boom && Math.hypot(P.x - F.x, P.z - F.z) < F.r + PROPS[P.type].r && P.y < gy + 1) damageProp(P.id, (P.type === 'barrel' || P.type === 'tank' ? 9 : 14) * dt, pb);
  }
}
function craneShot(from) { if (HZ.crane.carry) craneDrop(from); }

// ----- breakable environment (the pieces live in world.js): the host keeps their health, picks which way things fall and crushes what they land on -----
// how: shot, blast, melee (hammer, bash, ram: x2.5), prop (a thrown prop), crush (something fell on it), stomp. Returns true when the piece is down
function wreckHit(id, dmg, by, sx, sz, how) {
  const o = WK.all[id]; if (!o || !(dmg > 0)) return false;
  if (o.kind === 'seg') {
    if (o.st >= 3) return true; const K = WKIND[o.k];
    o.hp -= dmg * (how === 'shot' ? K.shot : how === 'blast' ? K.blast : how === 'melee' ? 2.5 : 1);
    const s = o.hp <= 0 ? 3 : o.hp < o.max * 0.34 ? 2 : o.hp < o.max * 0.67 ? 1 : 0;
    if (s > o.st) { emitAll({ t: 'wk', i: id, s, x: sx == null ? null : +(+sx).toFixed(1), z: sz == null ? null : +(+sz).toFixed(1) }); const p = s === 3 && K.rub && H.pl.get(by); if (p) feed2(`<b>${esc(p.name)}</b> blew a hole in the ${o.k === 'wall' ? 'district wall' : 'containers'}`); }
    return o.st >= 3;
  }
  if (o.st) return true;
  o.hp -= dmg * (how === 'blast' ? 3 : how === 'melee' ? 2.5 : 1); if (o.hp > 0) return false;
  // it falls away from what hit it, along one of the four axes (a billboard only on its face or its back)
  let vx = o.x - (sx == null ? o.x + rnd(-1, 1) : sx), vz = o.z - (sz == null ? o.z + rnd(-1, 1) : sz); if (Math.abs(vx) + Math.abs(vz) < 0.01) vx = 1;
  const d = o.k === 'sign' ? o.nrm + ((o.nrm ? vz : vx) < 0 ? 1 : 0) : Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 0 : 1) : (vz > 0 ? 2 : 3);
  o.by = H.pl.has(by) ? by : null; o.landT = WK_FALL; emitAll({ t: 'wkt', i: id, d });
  const p = H.pl.get(by); if (p) feed2(`<b>${esc(p.name)}</b> brought down a ${WTOP[o.k].name}`);
  return true;
}
// an explosion hits every piece within its reach, harder up close
function wreckBlast(x, y, z, rad, dmg, by) {
  for (const o of WK.all) { if (o.kind === 'seg' ? o.st >= 3 : o.st) continue; const bx = wkBoxes(o); if (!bx.length || y > bx[0].y1 + rad || y < -rad) continue; const d = wkDist(o, x, z); if (d < rad) wreckHit(o.id, dmg * (1 - d / rad * 0.6), by, x, z, 'blast'); }
}
// a shell that stops inside a piece
function wreckPoint(x, y, z, dmg, by) { for (const o of WK.all) for (const c of wkBoxes(o)) if (x > c.x0 - 0.4 && x < c.x1 + 0.4 && z > c.z0 - 0.4 && z < c.z1 + 0.4 && y > c.y0 - 0.4 && y < c.y1 + 0.4) return wreckHit(o.id, dmg, by, x - 1, z - 1, 'shot'); }
function wreckStep(dt) {
  // a falling top lands: it crushes the mechs, props and wall pieces under it
  for (const o of WK.tops) if (o.landT > 0 && (o.landT -= dt) <= 0) wreckLand(o);
  // the Juggernaut walks straight through, an enemy that has stopped getting anywhere bashes what it is stuck on, a pilot dashing or sprinting flat out rams through
  for (const E of H.en.values()) { if (!E.landed) continue; const big = E.s > 2, stuck = (E.pgT || 0) > 1.2; if (!big && !stuck) continue; for (const o of WK.all) if (!(o.kind === 'seg' ? o.st >= 3 : o.st) && wkDist(o, E.x, E.z) < 1.5 * E.s + 0.5) wreckHit(o.id, big ? 9999 : 60 * dt, 'e', E.x, E.z, 'crush'); }
  for (const p of H.pl.values()) {
    if (p.down) continue; if (G.titanMode && G.titan === p.id) { for (const o of WK.all) if (!(o.kind === 'seg' ? o.st >= 3 : o.st) && wkDist(o, p.x, p.z) < 1.5 * TITAN_S + 0.5) wreckHit(o.id, 9999, p.id, p.x, p.z, 'crush'); continue; } // the Titan walks through everything
    if (!(p.spd > 16) || (p.wkT || 0) > G.t) continue; for (const o of WK.all) if (!(o.kind === 'seg' ? o.st >= 3 : o.st) && wkDist(o, p.x, p.z) < 2) { p.wkT = G.t + 0.6; wreckHit(o.id, (p.spd - 12) * 10, p.id, p.x, p.z, 'crush'); emitAll({ t: 'dust', x: p.x, z: p.z, n: 6, s: 1.5, snd: 1 }); break; } }
  // everyone gets the whole state every 2 s (and the gate), so a missed message heals
  H.wkT = (H.wkT || 0) - dt; if (H.wkT <= 0) { H.wkT = 2; if (NET.online && (NET.conns.size || NET.bc)) toAll({ t: 'wks', s: wkState(), g: HZ.gate && HZ.gate.open ? 1 : 0 }); }
}
function wreckLand(o) {
  const T = WTOP[o.k], [dx, dz] = WK_DIR[o.dir], byP = o.by && H.pl.has(o.by) ? o.by : null, wn = 'falling ' + T.name;
  const under = (x, z, r) => { const a = (x - o.x) * dx + (z - o.z) * dz, q = Math.abs((x - o.x) * dz - (z - o.z) * dx); return a > -0.5 && a < T.h + 0.5 && q < T.hw + r; };
  for (const E of [...H.en.values()]) if (E.landed && E.y < 4 && under(E.x, E.z, 1.3 * E.s)) { damageEnemy(E, 'core', T.dmg, byP || hzBy(E), wn); emitAll({ t: 'dust', x: E.x, z: E.z, n: 10, s: 2, shake: 0.4, snd: 1 }); }
  for (const p of H.pl.values()) { if (p.down || p.id === byP || (byP && !G.vs) || ally(byP, p.id) || p.y > 4 || !under(p.x, p.z, 1.2)) continue; if (byP) p.lastBy = byP; p.lastW = wn; hurtPlayer(p, Math.min(70, T.dmg * 0.3), 'core', o.x, o.z); }
  for (const P of [...H.pr.values()]) if (!P.held && P.type !== 'drop' && P.y < 3 && under(P.x, P.z, PROPS[P.type].r)) damageProp(P.id, 150, byP);
  for (const q of WK.all) if (q !== o && !(q.kind === 'seg' ? q.st >= 3 : q.st)) for (const c of wkBoxes(q)) { const cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2; if (under(cx, cz, Math.max(c.x1 - c.x0, c.z1 - c.z0) / 2)) { wreckHit(q.id, 400, byP, o.x, o.z, 'crush'); break; } }
  wkLanded(o, true);
}

// ----- airdrops: a crate of rare parts and a repair kit drops mid-fight -----
function airdropStep(dt) {
  if (G.vs) { H.dropT -= dt; if (H.dropT <= 0) { H.dropT = 180; spawnDrop(); } return; }
  if (G.wstate === 'fight' && G.wave >= H.dropWave) { H.dropWave = G.wave + (Math.random() < 0.5 ? 2 : 3); H.dropIn = rnd(10, 20); }
  if (H.dropIn > 0) { H.dropIn -= dt; if (H.dropIn <= 0) spawnDrop(); }
}
function spawnDrop(x, z) {
  if (x === undefined) {
    const pl = [...H.pl.values()].filter(p => !p.down);
    for (let i = 0; i < 80; i++) {
      let cx, cz; if (G.vs || !pl.length) { cx = rnd(-ARENA + 14, ARENA - 14); cz = rnd(-ARENA + 14, ARENA - 14); } else { const p = pick(pl), a = rnd(6.283), d = rnd(22, 45); cx = p.x + Math.cos(a) * d; cz = p.z + Math.sin(a) * d; }
      if (Math.abs(cx) > ARENA - 10 || Math.abs(cz) > ARENA - 10 || hazardZone(cx, cz, 5) || pushOut(cx, cz, 3.5, 0, 6)[2] || groundAt(cx, cz, 60) > 0.5) continue;
      x = cx; z = cz; break;
    }
    if (x === undefined) { x = MAP.spawn[0]; z = MAP.spawn[1] - 4; }
  }
  const id = H.nextProp++, P = { id, type: 'drop', x, y: 90, z, rx: 0, ry: rnd(6), rz: 0, vx: 0, vy: -14, vz: 0, wx: 0, wz: 0, hp: PROPS.drop.hp, held: 0, rest: false, dirty: true, fall: 1, by: null };
  H.pr.set(id, P); emitAll({ t: 'ps', p: [id, 'drop', x, P.y, z, P.ry] }); emitAll({ t: 'drop', x: Math.round(x), z: Math.round(z), where: whereName(x, z) });
  return P;
}
function rarePart(used) {
  const pref = { arm: ['rail', 'rockets', 'hammer', 'grapple'], legs: ['hopper', 'sprinter'], core: ['overclock', 'magnet', 'bulwark'] };
  for (let t = 0; t < 30; t++) {
    const k = pick(['arm', 'arm', 'legs', 'core']), ids = Object.keys(PARTS[k]), rare = ids.filter(i => PARTS[k][i].rare), def = (pref[k] || []).filter(i => PARTS[k][i]);
    const id = pick(rare.length ? rare : def.length ? def : ids); if (!used.has(k + id)) { used.add(k + id); return [k, id]; }
  }
  return ['arm', Object.keys(PARTS.arm)[0]];
}
function openDrop(P, by, broke) {
  if (!H.pr.has(P.id)) return; H.pr.delete(P.id); emitAll({ t: 'pd', id: P.id, q: 1 });
  const n = 2 + (Math.random() < 0.5 ? 1 : 0), a0 = rnd(6.283), at = i => [P.x + Math.cos(a0 + i / n * 6.283) * 3.2, P.z + Math.sin(a0 + i / n * 6.283) * 3.2];
  fieldWeapon(...at(0), null); const [k, id] = rarePart(new Set()); elitePart(k, id, ...at(1)); if (n > 2) spawnPickup(pick(['arm', 'legs', 'core']), null, ...at(2), 0, { kit: 'mk' });
  emitAll({ t: 'fix', x: +P.x.toFixed(1), z: +P.z.toFixed(1), r: 14, only: G.vs && H.pl.has(by) ? by : 0 });
  const p = H.pl.get(by); feed2(p ? `<b>${esc(p.name)}</b> ${broke ? 'smashed' : 'cracked'} the airdrop` : 'The airdrop burst open');
}

// ----- enemies -----
// type is 'gunner' or 'gunner|5' (elite bits). at: drop in next to this spot (a drone swarm, a boss escort)
function spawnEnemy(type, at) {
  let el = 0; if (type.indexOf('|') > 0) { el = type.split('|')[1] | 0; type = type.split('|')[0]; }
  const D = ENEMIES[type], np = H.np, w = G.wave;
  let x, z, tries = at ? 50 : 0;
  // drop in on a ring around one pilot, on their side of the district wall, clear of walls and hazards
  const pl = [...H.pl.values()].filter(p => !p.down), A = pl.length ? pick(pl) : { x: MAP.spawn[0], z: MAP.spawn[1] - 2 }, side = mapSide(A.x, A.z);
  do { const a = Math.random() * 6.283, d = rnd(38, 80); x = clamp(A.x + Math.cos(a) * d, -ARENA + 10, ARENA - 10); z = clamp(A.z + Math.sin(a) * d, -ARENA + 10, ARENA - 10); tries++; } while (tries < 50 && (pl.some(p => Math.hypot(p.x - x, p.z - z) < 34) || pushOut(x, z, 2, 0, 5)[2] || hazardZone(x, z, 3) || mapSide(x, z) !== side || groundAt(x, z, 60) > 0.5));
  // no clear spot on the ring: fall back to the open ground on that side farthest from the crew
  if (at) { [x, z] = pushOut(clamp(at[0] + rnd(-4, 4), -ARENA + 10, ARENA - 10), clamp(at[1] + rnd(-4, 4), -ARENA + 10, ARENA - 10), 2, 0, 5); }
  else if (tries >= 50) { const pts = MAP.drops[side ? 0 : 1]; let bd = -1; for (const [px, pz] of pts) { const dm = pl.length ? Math.min(...pl.map(p => Math.hypot(p.x - px, p.z - pz))) : 99; if (dm > bd && !pushOut(px, pz, 2, 0, 5)[2]) { bd = dm; x = px; z = pz; } } }
  const mult = (1 + (type === 'boss' ? WAVE.bossP : WAVE.hpP) * (np - 1)) * (1 + WAVE.hpW * (w - 1)), em = elNames(el).reduce((a, X) => a * X.hp, 1);
  const hp = {}; for (const k in D.hp) hp[k] = D.hp[k] * mult * (D.fly ? 1 : em);
  const E = { id: uid(), type, def: D, s: D.scale, el, x, y: D.fly ? 34 : 45, z, vy: D.fly ? -16 : -30, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp, max: Object.assign({}, hp), arms: { la: !!D.la, ra: !!D.ra }, cd: { la: rnd(1, 2.5), ra: rnd(1.5, 3) }, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(2, 4), charge: 0, throwCd: rnd(3, 6), carry: 0, landed: false, last: null };
  // flankers: from wave 5 a growing share swing wide and come in from the side (fan: how far round, in radians)
  const ag = waveAgg(w); E.fan = !D.fly && !D.mortar && !D.thrower && type !== 'lancer' && w >= 5 && Math.random() < 0.2 + 0.55 * ag ? (Math.random() < 0.5 ? -1 : 1) * rnd(0.7, 1.25) : 0;
  if (el & ELITES.shield.bit) E.shp = E.shmax = ELITES.shield.shp * mult * (type === 'boss' ? 3 : D.scale > 1.2 ? 1.5 : 1);
  if (D.mortar) E.mcd = rnd(3, 5); if (D.fly) { E.orb = rnd(6.283); E.orbR = rnd(8, 13); E.orbD = Math.random() < 0.5 ? 1 : -1; E.pkCd = rnd(2, 4); E.zapCd = rnd(1.5, 3); }
  if (el & ELITES.berserk.bit) E.lgCd = rnd(1.5, 3);
  H.en.set(E.id, E); return E;
}
function damageEnemy(E, zone, dmg, by, wpn) {
  if (!H.en.has(E.id) || hackIs(by)) return false; // a hacked pilot's shots do not hurt its escort
  dmg = rdDmg(E, dmg, by); // marked by a repair drone: +15% from the crew (drone.js)
  E.last = { by, wpn };
  // a Shielded elite's energy shield soaks every hit that lands on it, until it breaks
  if (zone === 'shield') { if (shieldUp(E)) { E.shp -= dmg; if (E.shp <= 0) { E.shp = 0; E.shT = ELITES.shield.reT; emitAll({ t: 'shbrk', id: E.id }); } return false; } zone = 'core'; }
  if (E.def.fly) zone = zone === 'vent' ? 'vent' : 'core';
  if ((E.el & ELITES.armored.bit) && zone !== 'vent') dmg *= ELITES.armored.take;
  if (zone === 'vent') { zone = 'core'; dmg *= 3; }
  if ((zone === 'la' || zone === 'ra') && !E.arms[zone]) zone = 'core';
  if (zone === 'prop') zone = 'core';
  E.hp[zone] -= dmg;
  if ((zone === 'la' || zone === 'ra') && E.hp[zone] <= 0 && E.arms[zone]) {
    E.arms[zone] = false; E.hp.core -= 10;
    // a shot-off arm drops as scrap: mostly an upgrade kit or salvage, sometimes the weapon itself (an elite's comes upgraded)
    if (Math.random() < 0.55 && !isSup(E.def[zone])) fieldDrop(['arm', E.def[zone]], E.x + rnd(-3, 3), E.z + rnd(-3, 3), E.el, 0.15);
  }
  if (zone === 'legs' && E.hp.legs < 0) { E.hp.core += E.hp.legs; E.hp.legs = 0; }
  if (E.hp.core <= 0) { killEnemy(E); return true; }
  return false;
}
function killEnemy(E) {
  H.en.delete(E.id);
  const L = E.last || {}; const p = H.pl.get(L.by);
  if (p) stat(L.by).kills++;
  emitAll({ t: 'edie', id: E.id, by: L.by });
  feed2(p ? `<b>${esc(p.name)}</b>'s ${esc(L.wpn || 'scrap')} scrapped a ${E.def.name}` : L.by === 'hz' ? `The ${esc(L.wpn || 'yard')} scrapped a ${E.def.name}` : `A ${E.def.name} blew itself apart`);
  // drop parts
  const D = E.def, opts = [];
  if (E.arms.la && D.la) opts.push(['arm', D.la]); if (E.arms.ra && D.ra) opts.push(['arm', D.ra]);
  opts.push(['legs', D.legs], ['core', D.core]);
  const n = E.type === 'boss' ? 4 : D.fly ? (G.wev === 'scrap' && Math.random() < 0.2 ? 1 : 0) : E.type === 'scrapper' ? (Math.random() < (G.wev === 'scrap' ? 0.6 : 0.3) ? 1 : 0) : (Math.random() < (G.wev === 'scrap' || E.el ? 0.95 : 0.75) ? 1 : 0);
  // a Volatile elite goes off a beat after it dies: a ring on the ground shows the blast
  if (E.el & ELITES.volatile.bit) { const V = ELITES.volatile, r = V.boom * Math.max(1, E.s * 0.8); H.vb.push({ x: E.x, y: E.y + 1.5 * E.s, z: E.z, r, t: V.fuse, dmg: V.bdmg * waveDmg(G.wave) }); emitAll({ t: 'vwarn', x: +E.x.toFixed(2), z: +E.z.toFixed(2), r, d: V.fuse }); }
  // (the Juggernaut's spread on a ring, so the super weapon in the middle is easy to pick out)
  // the Juggernaut: two Mk kits, a mod kit and an elite part round the ring. Everyone else: one roll of the field drop table, and now and then a field weapon
  for (let i = 0; i < n; i++) { const a = i * 1.571 + 0.4, x = E.x + Math.cos(a) * 4.5, z = E.z + Math.sin(a) * 4.5; if (E.type !== 'boss') { fieldDrop(pick(opts), E.x + rnd(-2.5, 2.5), E.z + rnd(-2.5, 2.5), E.el, 0.1); continue; } if (i < 2) spawnPickup(i ? pick(['legs', 'core']) : 'arm', null, x, z, 0, { kit: 'mk' }); else if (i === 2) modDrop(x, z); else elitePart(...pick([['arm', 'rail'], ['arm', 'rockets'], ['legs', 'tread'], ['core', 'bulwark']]), x, z); }
  if (E.type !== 'boss' && !D.fly && fldOk() && Math.random() < (E.el ? 0.12 : E.s > 1.05 || E.type === 'lancer' ? 0.03 : 0.012)) { H.fldK = (H.fldK || 0) + 1; fieldWeapon(E.x + rnd(-2, 2), E.z + rnd(-2, 2), `The ${E.el ? 'elite ' : ''}${esc(E.def.name)} dropped a`); }
  // every Juggernaut leaves one super weapon: its cannon, then its mortar, taking turns
  if (E.type === 'boss') { const id = ['jcannon', 'mortar'][(H.bossN = (H.bossN || 0) + 1) % 2 ? 0 : 1]; supDrop(id, E.x, E.z, `The Juggernaut dropped the <b>${esc(partName('arm', id))}</b>: limited shots`); }
  if (D.wreck) {
    const wr = [...H.pr.values()].filter(P => P.type === 'wreck' && P.rest && !P.held); if (wr.length >= 12) { H.pr.delete(wr[0].id); emitAll({ t: 'pd', id: wr[0].id, q: 1 }); }
    const id = H.nextProp++; const P = { id, type: 'wreck', x: E.x, y: groundAt(E.x, E.z, E.y + 2), z: E.z, rx: 0, ry: E.yaw, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, hp: PROPS.wreck.hp * (E.s > 2 ? 3 : 1), held: 0, rest: true, dirty: true }; H.pr.set(id, P); emitAll({ t: 'ps', p: [id, 'wreck', P.x, P.y, P.z, P.ry] }); }
  if (H.carry) { }
  for (const P of H.pr.values()) if (P.held === 'e' + E.id) { P.held = 0; P.rest = false; }
}
// ex: what else a pickup is. { kit: 'mk' } a Mk kit for any part of that kind (part null), { kit: 'mod', mod } a mod kit, { kit: 'fix' } salvage that patches every limb,
// { mk: 1, mods: [mod] } a whole part that comes upgraded (an elite part). Nothing: a stock part, or a super or field weapon with its shots
function spawnPickup(slot, part, x, z, ammo, ex) {
  // too much scrap on the ground: the oldest stock part or kit goes. Super and field weapons are never cleared for room
  if (H.pk.size > 16) { const old = [...H.pk.values()].find(K => !isSup(K.part)); if (old) { H.pk.delete(old.id); emitAll({ t: 'pk-', id: old.id }); } }
  [x, z] = pushOut(x, z, 1, 0, 5);
  const sup = isSup(part), id = uid(), K = Object.assign({ id, slot, part, x, z, t: sup ? 150 : ex && ex.mk ? 90 : 60 }, ex || {}); if (sup) K.ammo = ammo > 0 ? ammo : PARTS.arm[part].ammo;
  const m = { t: 'pk+', id, slot, part, x, z, ammo: K.ammo }; for (const k of ['kit', 'mod', 'mk', 'mods']) if (K[k] !== undefined) m[k] = K[k];
  H.pk.set(id, K); emitAll(m); return K;
}
// ----- field drops -----
// every part a standing pilot carries (stock or upgraded, never a super): the mod kits that drop are ones the crew can use
function crewParts() { const o = []; for (const p of H.pl.values()) if (!p.down) for (const s of ['la', 'ra', 'legs', 'core']) if (p[s] && !isSup(p[s])) o.push([SLOTKIND[s], p[s]]); return o; }
// a mod kit that fits a part someone carries, from the source weapon's own mods first (a Scatter drops Extra Pellets when someone has a Scatter)
function modDrop(x, z, src) {
  const have = crewParts(), fits = k => have.some(([kind, id]) => modFits(k, kind, id)), own = src ? Object.keys(MODS).filter(k => MODS[k].on && MODS[k].on.includes(src) && fits(k)) : [];
  const ok = own.length && Math.random() < 0.6 ? own : Object.keys(MODS).filter(fits); if (!ok.length) return spawnPickup('arm', null, x, z, 0, { kit: 'fix' });
  const mod = pick(ok), M = MODS[mod]; return spawnPickup(M.on || M.kind === 'arm' ? 'arm' : M.kind === '*' ? pick(['arm', 'legs', 'core']) : M.kind, null, x, z, 0, { kit: 'mod', mod });
}
// an elite part: a whole part, already Mk II, with one mod built in. The rare, worthwhile swap
function elitePart(kind, id, x, z) { const ms = Object.keys(MODS).filter(k => modFits(k, kind, id)), own = ms.filter(k => MODS[k].on); return spawnPickup(kind, id, x, z, 0, { mk: 1, mods: [pick(own.length && Math.random() < 0.7 ? own : ms)] }); }
// one roll of the drop table for a part an enemy carried (o: [kind, id]). An elite drops its part upgraded 4 times in 10.
// Otherwise: 4 in 10 Mk kits, a fifth mod kits, salvage, and only `whole` of the time the plain part itself
function fieldDrop(o, x, z, el, whole) {
  let r = Math.random();
  if (el) { if (r < 0.4) return elitePart(o[0], o[1], x, z); r = (r - 0.4) / 0.6; }
  if (r < 0.4) return spawnPickup(o[0], null, x, z, 0, { kit: 'mk' });
  if (r < 0.62) return modDrop(x, z, o[1]);
  if (r < 1 - whole) return spawnPickup(o[0], null, x, z, 0, { kit: 'fix' });
  return spawnPickup(o[0], o[1], x, z);
}
// field weapons: no more than two on the ground, and kills give at most two a wave
function fldOk() { if (H.fldW !== G.wave) { H.fldW = G.wave; H.fldK = 0; } return (H.fldK || 0) < 2 && [...H.pk.values()].filter(K => isFld(K.part)).length < 2; }
function fieldWeapon(x, z, txt) {
  const there = new Set([...H.pk.values()].map(K => K.part)), opts = FIELDW.filter(k => !there.has(k)), id = pick(opts.length ? opts : FIELDW);
  return supDrop(id, x, z, txt ? `${txt} <b>${esc(partName('arm', id))}</b>: ${PARTS.arm[id].ammo} shots` : null);
}
// the Shock Launcher's blast: everything in it stops dead for a moment (the Juggernaut for half as long) and a charging rail shot fizzles
function stunAt(x, y, z, r, d) {
  const ids = []; for (const E of H.en.values()) { if (Math.hypot(E.x - x, E.y + 2 * E.s - y, E.z - z) > r + 1.5 * E.s) continue; E.stun = Math.max(E.stun || 0, d * (E.s > 2 ? 0.5 : 1)); if (E.charge > 0) { E.charge = 0; E.cd[E.chSide] = 2; } ids.push(E.id); }
  if (ids.length) emitAll({ t: 'stun', ids, d });
}
// g: gravity for shells that arc, w: the weapon name the feed credits
function spawnProj(k, x, y, z, vx, vy, vz, owner, dmg, splash = 0, g = 0, w) {
  const id = uid(), J = { id, k, x, y, z, vx, vy, vz, owner, dmg, splash, g, w, life: g ? 7 : 4 }; H.pj.set(id, J);
  const m = { t: 'pj', id, k, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), vx: +vx.toFixed(2), vy: +vy.toFixed(2), vz: +vz.toFixed(2) }; if (g) m.g = g; emitAll(m); return J;
}
function projEnd(J, boom) { H.pj.delete(J.id); if (!J.splash) wreckPoint(J.x, J.y, J.z, J.dmg, J.owner); const big = J.k === 'pmortar' || J.k === 'emortar'; emitAll({ t: 'px', id: J.id, x: +J.x.toFixed(2), y: +J.y.toFixed(2), z: +J.z.toFixed(2), b: boom || big ? (big ? (J.k === 'emortar' ? 1.1 : 1.7) : J.k === 'prock' ? 0.6 : 0.5) : 0 }); if (J.splash) explodeAt(J.x, J.y, J.z, J.splash, J.dmg * (J.owner === 'e' ? 1 : 0.7), J.owner, 0, J.w); if (J.stun) stunAt(J.x, J.y, J.z, J.splash, J.stun); }
function projStep(dt) {
  for (const J of [...H.pj.values()]) {
    const steps = J.k === 'rail' ? 4 : 1, sdt = dt / steps; let done = false;
    for (let s = 0; s < steps && !done; s++) {
      J.vy -= J.g * sdt; J.x += J.vx * sdt; J.y += J.vy * sdt; J.z += J.vz * sdt; J.life -= sdt;
      if (J.life <= 0) { projEnd(J, false); done = true; break; }
      // props block everything (that is how car shields work)
      for (const P of H.pr.values()) {
        const D = PROPS[P.type]; if (P.held && P.held === J.owner) continue;
        const cy = P.y + D.h / 2, rr = P.held ? D.r + 0.6 : D.r; const dx = J.x - P.x, dz = J.z - P.z;
        if (P.type === 'pillar' ? (Math.abs(dx) < 1.4 && Math.abs(dz) < 1.4 && J.y < P.y + 9) : (dx * dx + dz * dz < rr * rr && Math.abs(J.y - cy) < D.h / 2 + (P.held ? 1.3 : 0.6))) {
          damageProp(P.id, J.dmg * (J.owner === 'e' ? 1.3 : 1), J.owner); projEnd(J, J.splash > 0); done = true; break;
        }
      }
      if (done) break;
      if (pointSolid(J.x, J.y, J.z) || J.y < groundAt(J.x, J.z, J.y)) { projEnd(J, J.splash > 0); done = true; break; }
      if (J.owner === 'e') {
        if (rdProj(J)) { projEnd(J, J.splash > 0); done = true; break; } // a repair drone in the way (drone.js)
        for (const p of H.pl.values()) {
          if (p.down) continue; const dx = J.x - p.x, dz = J.z - p.z, h = J.y - p.y, ts = bigS(p.id);
          if (dx * dx + dz * dz < (1.7 * ts) ** 2 && h > 0 && h < 5.2 * ts) {
            const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
            const zone = h < 2.2 ? 'legs' : Math.abs(right) > 0.75 ? (right < 0 ? 'la' : 'ra') : 'core';
            hurtPlayer(p, J.dmg, zone, J.x - J.vx, J.z - J.vz); projEnd(J, J.splash > 0); done = true; break;
          }
        }
      } else {
        if (G.vs || hackOn()) for (const p of H.pl.values()) { if (p.down || p.id === J.owner || ally(J.owner, p.id) || (!G.vs && !hackPair(J.owner, p.id))) continue; const dx = J.x - p.x, dz = J.z - p.z, h = J.y - p.y, ts = bigS(p.id); if (dx * dx + dz * dz < 2.9 * ts * ts && h > 0 && h < 5.2 * ts) { p.lastBy = J.owner; p.lastW = J.w || 'Rocket Pod'; hurtPlayer(p, J.dmg * 0.4, 'core', J.x, J.z); projEnd(J, true); done = true; break; } }
        if (done) break;
        if (!hackIs(J.owner)) for (const E of H.en.values()) { const dx = J.x - E.x, dz = J.z - E.z, h = J.y - E.y; if (dx * dx + dz * dz < (1.7 * E.s) ** 2 && h > 0 && h < 5.5 * E.s) { damageEnemy(E, shieldUp(E) && frontal(E, J.x - J.vx * 0.1, J.z - J.vz * 0.1) ? 'shield' : h < 2.3 * E.s ? 'legs' : 'core', J.dmg * 0.5, J.owner, J.w || 'Rocket Pod'); stat(J.owner).dmg += J.dmg; projEnd(J, true); done = true; break; } }
      }
    }
  }
}
function enemyFire(E, side, tgt) {
  const id = E.def[side], s = E.s, sx = side === 'la' ? -1 : 1;
  const ox = E.x + Math.cos(E.yaw) * sx * 1.8 * s - Math.sin(E.yaw) * 1.5 * s, oz = E.z - Math.sin(E.yaw) * sx * 1.8 * s - Math.cos(E.yaw) * 1.5 * s, oy = E.y + (E.hp.legs > 0 ? 3.3 : 1.6) * s;
  const d = Math.hypot(tgt.x - ox, tgt.z - oz), inac = id === 'rail' ? 0.3 : clamp(d / 25, 0.6, 2.4) * (1 - 0.3 * waveAgg(G.wave)) * (G.wev === 'blackout' ? 1.2 : 1);
  const tx = tgt.x + rnd(-inac, inac), ty = tgt.y + 2.6 + rnd(-inac, inac) * 0.6, tz = tgt.z + rnd(-inac, inac);
  const sp = ESPEED[id], dx = tx - ox, dy = ty - oy, dz = tz - oz, L = Math.hypot(dx, dy, dz);
  const bossM = E.def.dmgM || 1, dmg = EDMG[id] * bossM * waveDmg(G.wave);
  const n = id === 'scatter' ? 4 : 1;
  for (let i = 0; i < n; i++) { const j = id === 'scatter' ? 0.09 : 0; spawnProj(id, ox, oy, oz, (dx / L + rnd(-j, j)) * sp, (dy / L + rnd(-j, j) * 0.5) * sp, (dz / L + rnd(-j, j)) * sp, 'e', dmg, id === 'rockets' ? 5 : 0); }
}
// ----- enemy pathing: gate waypoints, cheap feeler steering, hops over low cover, ramps up to the deck, hazards avoided unless knocked in -----
// the gate (or bridge) to cross the map's dividing line by: the one that is the least detour for this enemy and its target. The line runs along z at x = D.at (the yard's district wall) or along x at z = D.at (the foundry's channel), hw is half its thickness
function gateWay(E, T) {
  const D = MAP.div, ax = D.axis === 'x', ev = ax ? E.x : E.z, eu = ax ? E.z : E.x, tu = ax ? T.z : T.x, at = (v, u) => ax ? [v, u] : [u, v];
  const ways = wallWays(); if (E.xing !== undefined && !ways.includes(E.gate)) E.xing = undefined;
  const wx = D.at, s = E.xing !== undefined ? (E.xing ? -1 : 1) : ev < wx ? -1 : 1, cost = g => Math.abs(g - eu) + Math.abs(g - tu) * 0.6, g = E.xing !== undefined ? E.gate : ways.reduce((a, b) => cost(b) < cost(a) - 4 ? b : a, E.gate !== undefined && ways.includes(E.gate) ? E.gate : D.def); E.gate = g;
  if (E.xing === undefined && Math.abs(eu - g) > 3.5 && Math.abs(ev - wx) > D.hw + 1) return at(wx + s * (D.hw + 5), g);
  E.xing = s < 0; return at(wx - s * (D.hw + 7), g);
}
// a pilot up on a deck (DECKS: the yard's central deck, a catwalk, the hull) is reached by one of its ramps: walk to 3 m past its foot, then up it to 5 m onto the deck
function onDeck(T) { for (const D of DECKS) if (T.x > D.x0 && T.x < D.x1 && T.z > D.z0 && T.z < D.z1 && T.y > D.y - 2) return D; return null; }
function rampWay(E, D) {
  let R = null, bd = 1e9; for (const q of D.ramps) { const d = Math.hypot(E.x - q.tx - q.ux * (q.len + 3), E.z - q.tz - q.uz * (q.len + 3)); if (d <= bd) { bd = d; R = q; } }
  const dx = E.x - R.tx, dz = E.z - R.tz, al = dx * R.ux + dz * R.uz, lat = Math.abs(dx * R.uz - dz * R.ux), rh = clamp(1 - al / R.len, 0, 1) * R.h;
  if (E.rup && (lat > 3.8 || al > R.len + 8 || E.y < rh - 1.5)) E.rup = false; else if (!E.rup && (Math.hypot(al - R.len - 3, lat) < 3 || (lat < 2.2 && al < R.len + 5 && E.y > rh - 1))) E.rup = true;
  const k = E.rup ? -5 : R.len + 3; return [R.tx + R.ux * k, R.tz + R.uz * k];
}
// sight from an enemy's eye to a point, through the static boxes (props are ignored: shooting at a car someone hides behind is fair)
function losClear(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  for (const c of COL) {
    let u = (c.x0 - ax) * ix, v = (c.x1 - ax) * ix, t0 = Math.min(u, v), t1 = Math.max(u, v); if (t1 <= 0 || t0 >= 1) continue;
    u = (c.y0 - ay) * iy; v = (c.y1 - ay) * iy; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 >= t1 || t1 <= 0 || t0 >= 1) continue;
    u = (c.z0 - az) * iz; v = (c.z1 - az) * iz; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); if (t0 < t1 && t1 > 0 && t0 < 1) return false;
  }
  return true;
}
// what a feeler finds at x,z: 0 clear, 1 a low box it can hop onto, 2 blocked (wall, parked car, hazard, map edge)
function feel(E, x, z) {
  const r = 1.4 * E.s, y = E.y, ht = 4.5 * E.s, L = ARENA - 1 - r; let f = 0;
  if (x < -L || x > L || z < -L || z > L) return 2;
  if (!E.inHz && hazardZone(x, z, 0.5 + r)) return 2;
  for (const c of COL) { if (c.y1 <= y + 0.9 || c.y0 >= y + ht || x < c.x0 - r || x > c.x1 + r || z < c.z0 - r || z > c.z1 + r) continue; if (c.y1 - y > 3.1 || !E.hop) return 2; f = 1; }
  if (E.edge && !E.hv && y > 1.5 && groundAt(x, z, y + 0.5) < y - 2) return 2;
  if (E.unst < 2) for (const P of H.pr.values()) { if (P.held || P.type === 'pillar' || P.type === 'block') continue; const q = PROPS[P.type].r + r; if (q > 2.4 && (P.x - x) * (P.x - x) + (P.z - z) * (P.z - z) < q * q) return 2; }
  return f;
}
const STEER_A = [0, 0.5, 1, 1.5, 2.1, 2.7, -0.5, -1, -1.5, -2.1, -2.7];
// feel ahead along the wanted heading; when something is in the way swing to its preferred side first (so it follows a wall round its end), then the other, or hop a low box
function steer(E, ux, uz, dt, climb) {
  const a0 = Math.atan2(ux, uz);
  E.stT -= dt; if (E.stT > 0 && Math.abs(angDiff(E.sa0, a0)) < 0.5) { const a = a0 + E.sw; return [Math.sin(a), Math.cos(a)]; }
  E.stT = 0.2 + Math.random() * 0.08; E.sa0 = a0; const L = 2.2 + 2 * E.s; let hopO = null, freeO = null;
  for (const o of STEER_A) {
    const a = a0 + o * E.side, sx = Math.sin(a), sz = Math.cos(a), f1 = feel(E, E.x + sx * L * 0.5, E.z + sz * L * 0.5), f = f1 === 2 ? 2 : Math.max(f1, feel(E, E.x + sx * L, E.z + sz * L));
    if (f === 0) { freeO = o; break; } if (f === 1 && hopO === null) hopO = o;
  }
  let o = freeO;
  if (hopO !== null && (freeO === null || (climb && Math.abs(hopO) <= Math.abs(freeO)) || Math.abs(freeO) > 1.2)) { o = hopO; if (!E.hv && E.y - groundAt(E.x, E.z, E.y) < 0.2) { E.hv = 12.5; E.stT = 0.5; } }
  if (o === null) { if (!E.edge) { o = Math.PI; E.side = -E.side; } else { E.sw = 0; return [0, 0]; } }
  E.sw = o * E.side; const a = a0 + E.sw; return [Math.sin(a), Math.cos(a)];
}
// ----- elites, drones, mortars and wave events -----
const shieldUp = E => (E.el & ELITES.shield.bit) && E.shp > 0;
// the elite bits plus state: 32 shield broken, 64 winding up (berserker lunge, drone dive, mortar about to fire)
function elBits(E) { return (E.el | 0) | ((E.el & ELITES.shield.bit) && !(E.shp > 0) ? 32 : 0) | (E.lw > 0 || E.dw > 0 || E.mw > 0 ? 64 : 0); }
// is a point in front of an enemy (inside its shield's arc)?
function frontal(E, x, z) { const dx = x - E.x, dz = z - E.z, L = Math.hypot(dx, dz) || 1; return (dx * -Math.sin(E.yaw) + dz * -Math.cos(E.yaw)) / L > 0.45; }
// weapons that do not hit by a ray (so never land on the shield mesh): the host blocks them from the front instead
const NORAY = { Flamer: 1, 'Arc Coil': 1, 'Wrecking Hammer': 1, Ram: 1, Bash: 1, Stomp: 1 };
// a pilot's pull on enemy attention: near, hurt, or cut off from the crew (more so as the waves get more aggressive)
function pickTarget(E, pl, ag) {
  let tgt = null, best = 1e9;
  for (const p of pl) { const d = Math.hypot(p.x - E.x, p.z - E.z), hf = p.hpf === undefined ? 1 : clamp(p.hpf, 0, 1), sc = d + (p === E.tgt ? -6 : 0) - ag * (20 * (1 - hf) + (p.iso ? 12 : 0)); if (sc < best) { best = sc; tgt = p; } }
  return tgt;
}
// drones: orbit the target at a few meters up, zap now and then, and dive in to peck after a short windup (a beep and a flashing eye)
function droneStep(E, dt, tgt, ag) {
  const D = E.def, gy = groundAt(E.x, E.z, E.y + 1), dmgK = waveDmg(G.wave); let ax = E.x, az = E.z, ay = gy + 6;
  E.pkCd -= dt; E.zapCd -= dt; E.atkT = (E.atkT || 0) + dt;
  // sight to the target a few times a second; out of sight for a while (under the deck, behind a stack) it drops to the target's level to find a way in
  E.losT = (E.losT || 0) - dt; if (tgt && E.losT <= 0) { E.losT = 0.35; E.see = losClear(E.x, E.y + 0.5, E.z, tgt.x, tgt.y + 2.6, tgt.z); } E.blindT = E.see ? 0 : (E.blindT || 0) + dt;
  if (tgt) {
    const dx = tgt.x - E.x, dz = tgt.z - E.z, d = Math.hypot(dx, dz) || 1;
    if (E.dv > 0) { // diving at where the target was when the windup ended
      E.dv -= dt; const tx = E.dvx - E.x, ty = E.dvy - E.y, tz = E.dvz - E.z, L = Math.hypot(tx, ty, tz) || 1, sp = 24;
      E.vx = tx / L * sp; E.vz = tz / L * sp; E.y += ty / L * sp * dt;
      for (const p of H.pl.values()) if (!p.down && Math.hypot(p.x - E.x, p.z - E.z) < 2.3 && E.y - p.y < 5.5 && E.y - p.y > -1) { hurtPlayer(p, D.peck * dmgK, 'core', E.x, E.z); emitAll({ t: 'dust', x: E.x, z: E.z, n: 4, s: 1 }); E.dv = 0; break; }
      if (L < 1.2 || E.dv <= 0) { E.dv = 0; E.pkCd = rnd(3, 5) / (1 + 0.4 * ag); E.vx = -E.vx * 0.6; E.vz = -E.vz * 0.6; E.atkT = 0; }
      E.x += E.vx * dt; E.z += E.vz * dt; [E.x, E.z] = pushOut(E.x, E.z, 0.6, E.y, 1); E.y = Math.max(E.y, groundAt(E.x, E.z, E.y + 1) + 0.8); E.yaw = Math.atan2(-E.vx, -E.vz); return;
    }
    if (E.dw > 0) { E.dw -= dt; E.vx *= 0.9; E.vz *= 0.9; if (E.dw <= 0) { E.dv = 1.3; E.dvx = tgt.x; E.dvy = tgt.y + 2.4; E.dvz = tgt.z; } }
    else {
      E.orb += dt * E.orbD * (0.6 + 0.3 * ag) * 12 / E.orbR; ax = tgt.x + Math.cos(E.orb) * E.orbR; az = tgt.z + Math.sin(E.orb) * E.orbR; ay = E.blindT > 4 ? tgt.y + 2.2 : Math.max(groundAt(ax, az, tgt.y + 6), tgt.y) + 4.5 + Math.sin(G.t * 2 + E.id) * 0.8;
      if (d < 22 && E.pkCd <= 0) { if (E.see) { E.dw = 0.55; emitAll({ t: 'ewind', id: E.id, k: 'dive' }); } else E.pkCd = 0.6; }
      if (d < 30 && E.zapCd <= 0) { E.zapCd = rnd(2.2, 3.6) / (1 + 0.3 * ag); if (E.see) { E.atkT = 0; const ox = E.x, oy = E.y + 0.6, oz = E.z, inac = 1.4 * (1 - 0.3 * ag), tx = tgt.x + rnd(-inac, inac) - ox, ty = tgt.y + 2.4 - oy, tz = tgt.z + rnd(-inac, inac) - oz, L = Math.hypot(tx, ty, tz) || 1, sp = ESPEED.autocannon; spawnProj('autocannon', ox, oy, oz, tx / L * sp, ty / L * sp, tz / L * sp, 'e', EDMG.autocannon * 0.7 * dmgK); } }
    }
    E.yaw += angDiff(E.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 6);
  }
  if (!(E.dw > 0)) { const gx = ax - E.x, gz = az - E.z, L = Math.hypot(gx, gz), sp = D.speed * Math.min(1, L / 4); E.vx += ((L ? gx / L : 0) * sp - E.vx) * Math.min(1, dt * 2.5); E.vz += ((L ? gz / L : 0) * sp - E.vz) * Math.min(1, dt * 2.5); }
  // keep apart from each other, inside the yard, above the roofs
  for (const O of H.en.values()) { if (O === E || !O.def.fly) continue; const dx = E.x - O.x, dz = E.z - O.z, d = Math.hypot(dx, dz); if (d < 2.4 && d > 0.01) { E.vx += dx / d * 6 * dt; E.vz += dz / d * 6 * dt; } }
  E.x = clamp(E.x + (E.vx + E.kx) * dt, -ARENA + 3, ARENA - 3); E.z = clamp(E.z + (E.vz + E.kz) * dt, -ARENA + 3, ARENA - 3); E.kx *= Math.pow(0.04, dt); E.kz *= Math.pow(0.04, dt);
  [E.x, E.z] = pushOut(E.x, E.z, 0.8, E.y, 1.2);
  const floor = groundAt(E.x, E.z, E.y + 1) + 1.5; E.y += (Math.max(ay, floor) - E.y) * Math.min(1, dt * 2); if (E.y < floor - 0.8) E.y = floor - 0.8;
  // no attack for 35 s (somewhere it cannot get at anyone): it drops back in fresh, so a wave never stalls on a drone
  if (E.atkT > 35) { H.en.delete(E.id); H.q.unshift('drone'); }
}
// a mortar walker lobs a shell onto the target (a spotter is enough: any enemy that sees the pilot). A ring marks the spot for the whole flight
function mortarStep(E, dt, tgt, d, ag) {
  if (E.mw > 0) { E.mw -= dt; if (E.mw <= 0 && tgt) mortarFire(E, tgt, ag); return; }
  E.mcd -= dt; if (E.mcd > 0 || !tgt || d < 10 || d > 85) return;
  const spotted = E.see || [...H.en.values()].some(O => O !== E && O.tgt === tgt && O.see);
  if (!spotted) { E.mcd = 1; return; }
  E.mw = 0.7; emitAll({ t: 'ewind', id: E.id, k: 'mortar' });
}
function mortarFire(E, tgt, ag) {
  const s = E.s, ox = E.x + Math.sin(E.yaw) * 0.8 * s, oy = E.y + 6 * s, oz = E.z + Math.cos(E.yaw) * 0.8 * s, sc = 3.2 * (1 - 0.45 * ag) * (G.wev === 'blackout' ? 1.25 : 1);
  const a = rnd(6.283), r = Math.sqrt(Math.random()) * sc, tx = tgt.x + Math.cos(a) * r, tz = tgt.z + Math.sin(a) * r, ty = groundAt(tx, tz, tgt.y + 2);
  const d = Math.hypot(tx - ox, tz - oz), T = clamp(1.7 + d / 55, 1.9, 2.9), g = 30, splash = 6.5;
  spawnProj('emortar', ox, oy, oz, (tx - ox) / T, (ty - oy + 0.5 * g * T * T) / T, (tz - oz) / T, 'e', EDMG.emortar * waveDmg(G.wave), splash, g, 'Mortar');
  emitAll({ t: 'mwarn', x: +tx.toFixed(2), z: +tz.toFixed(2), r: splash + 0.6, d: +T.toFixed(2) }); // the ring is the reach of the blast on a pilot
  E.mcd = rnd(6, 8.5) / (1 + 0.35 * ag); E.atkT = 0;
}
// a berserker closes in, winds up (it rears back and roars) and lunges: a hit knocks the pilot back
function lungeStep(E, dt, tgt, d) {
  const B = ELITES.berserk; E.lgCd -= dt;
  if (E.lt > 0) {
    E.lt -= dt; const sp = 28; E.vx = E.lux * sp; E.vz = E.luz * sp;
    for (const p of H.pl.values()) if (!p.down && Math.hypot(p.x - E.x, p.z - E.z) < 2.4 * E.s + 1.3 && Math.abs(p.y - E.y) < 4) { hurtPlayer(p, B.lunge * waveDmg(G.wave) * (E.def.dmgM || 1), 'core', E.x, E.z, [E.lux * 16, E.luz * 16]); emitAll({ t: 'dust', x: p.x, z: p.z, n: 10, s: 2, shake: 0.6 }); E.lt = 0; break; }
    if (E.lt <= 0) { E.lt = 0; E.lgCd = rnd(3.5, 5.5); E.vx *= 0.2; E.vz *= 0.2; }
    return true;
  }
  if (E.lw > 0) { E.lw -= dt; E.vx *= 0.85; E.vz *= 0.85; if (E.lw <= 0) { const dx = tgt.x - E.x, dz = tgt.z - E.z, L = Math.hypot(dx, dz) || 1; E.lux = dx / L; E.luz = dz / L; E.lt = clamp(L / 28 + 0.12, 0.2, 0.55); } return true; }
  if (tgt && E.lgCd <= 0 && d < 11 && d > 2 && E.see && Math.abs(tgt.y - E.y) < 3) { E.lw = 0.6; emitAll({ t: 'ewind', id: E.id, k: 'lunge' }); return true; }
  return false;
}
// once a step: volatile fuses, repairer auras, shields coming back up, scrap rain
function foesStep(dt) {
  H.vb = H.vb || [];
  for (let i = H.vb.length - 1; i >= 0; i--) { const V = H.vb[i]; V.t -= dt; if (V.t <= 0) { H.vb.splice(i, 1); explodeAt(V.x, V.y, V.z, V.r, V.dmg, 'e', 1.4, 'Volatile'); } }
  H.healT = (H.healT || 0) - dt; const tick = H.healT <= 0; if (tick) H.healT = 0.5;
  for (const E of H.en.values()) {
    if (E.shT > 0) { E.shT -= dt; if (E.shT <= 0) { E.shp = E.shmax * 0.5; emitAll({ t: 'shup', id: E.id }); } }
    if (!tick || !(E.el & ELITES.repair.bit) || !E.landed) continue;
    const A = ELITES.repair; for (const O of H.en.values()) { if (Math.hypot(O.x - E.x, O.z - E.z) > A.aura) continue; const k = A.heal * 0.5 * (O === E ? 0.5 : 1); for (const z in O.hp) { if (z === 'la' || z === 'ra' ? !O.arms[z] : z === 'legs' ? !(O.hp.legs > 0) : false) continue; O.hp[z] = Math.min(O.max[z], O.hp[z] + O.max[z] * k); } if (O.shmax && O.shp > 0) O.shp = Math.min(O.shmax, O.shp + O.shmax * k); }
  }
  if (G.wev === 'scrap' && G.wstate === 'fight') { H.rainT = (H.rainT || 6) - dt; if (H.rainT <= 0) { H.rainT = rnd(7, 11); const pl = [...H.pl.values()].filter(p => !p.down); if (pl.length) { const p = pick(pl), a = rnd(6.283), r = rnd(6, 14), ks = pick(['arm', 'arm', 'legs', 'core']), x = clamp(p.x + Math.cos(a) * r, -ARENA + 6, ARENA - 6), z = clamp(p.z + Math.sin(a) * r, -ARENA + 6, ARENA - 6); fieldDrop([ks, pick(Object.keys(PARTS[ks]))], x, z, 0, 0.1); emitAll({ t: 'dust', x, z, n: 10, s: 2, snd: 1 }); } } }
}
// which event a wave brings: a boss variant every 10th, otherwise every few waves from wave 7 (never two in a row)
function waveEvent(n) {
  if (n % 10 === 0) return (n / 10) % 2 ? 'warlord' : 'twin';
  if (n >= 4 && n < 7 && n !== 5 && magnetEarly()) return 'magnet'; // a magnet storm can come early, once (hack.js)
  if (n % 5 === 0 || n < 7) { H.evGap = (H.evGap || 0) + 1; return null; }
  H.evGap = (H.evGap || 0) + 1; if (H.evGap < 2 || (H.evGap < 4 && Math.random() < 0.5)) return null;
  H.evGap = 0; const opts = ['blackout', 'scrap', 'pack', 'swarm', 'magnet'].filter(k => k !== H.evLast); return H.evLast = pick(opts);
}
function enemiesStep(dt) {
  const pl = [...H.pl.values()].filter(p => !p.down && !hackIs(p.id)); // enemies leave a hacked pilot alone
  const list = [...H.en.values()], ag = waveAgg(G.wave), BK = ELITES.berserk.bit;
  // a pilot more than 28 m from every crewmate is cut off: aggressive waves single them out
  for (const p of pl) p.iso = pl.length > 1 && pl.every(o => o === p || Math.hypot(o.x - p.x, o.z - p.z) > 28);
  foesStep(dt);
  for (const E of list) {
    const D = E.def, s = E.s;
    if (!H.en.has(E.id)) continue;
    if (E.stun > 0) E.stun -= dt; // stunned: no target, so it neither walks nor fires (a knock still moves it)
    if (D.fly) { if (!E.landed) { E.y += E.vy * dt; if (E.y <= groundAt(E.x, E.z, 60) + 7) E.landed = true; continue; } if (E.stun > 0) continue; E.tgt = pickTarget(E, pl, ag); droneStep(E, dt, E.tgt, ag); continue; }
    if (!E.landed) { E.vy -= 40 * dt; E.y += E.vy * dt; const gy = groundAt(E.x, E.z, E.y); if (E.y <= gy) { E.y = gy; E.landed = true; emitAll({ t: 'dust', x: E.x, z: E.z, n: 14 * s, s: 3 * s, shake: 0.5 * s, snd: 1 }); } continue; }
    if (E.side === undefined) { E.side = Math.random() < 0.5 ? 1 : -1; E.stT = 0; E.hv = 0; E.hop = D.legs !== 'tread' && s < 2; E.see = false; E.blind = 0; E.losT = 0; E.pgT = 0; E.lostT = 0; E.relocT = 0; E.unst = 0; E.wantT = 0; }
    const tgt = E.stun > 0 ? null : pickTarget(E, pl, ag); E.tgt = tgt;
    let mx = 0, mz = 0, go = false, climb = false, gx = 0, gz = 0;
    const noArms = !E.arms.la && !E.arms.ra;
    E.inHz = hazardZone(E.x, E.z, 0.3);
    if (tgt) {
      const dx = tgt.x - E.x, dz = tgt.z - E.z, d = Math.hypot(dx, dz) || 1;
      // line of sight to the target, a few times a second
      E.losT -= dt; if (E.losT <= 0) { E.losT = 0.25 + Math.random() * 0.15; E.see = losClear(E.x, E.y + 3.2 * s, E.z, tgt.x, tgt.y + 2.6, tgt.z); }
      E.blind = E.see ? 0 : E.blind + dt;
      // where it walks to: the target, a gate through the district wall, a ramp up to the deck, or a car to pick up
      gx = tgt.x; gz = tgt.z;
      // crossing the district wall goes through a gate, and once in the gate it walks on through before turning
      // (a line with `tall` only stops enemies taller than that: the drydock's hull, which the others walk under)
      const DV = MAP.div && !(MAP.div.tall > 4.5 * s) ? MAP.div : null, ev = DV && DV.axis === 'x' ? E.x : E.z; if (!DV) E.xing = undefined;
      if (E.xing !== undefined && (E.xing ? ev > DV.at + DV.hw + 4 : ev < DV.at - DV.hw - 4)) E.xing = undefined;
      const wayG = DV && (E.xing !== undefined || mapSide(E.x, E.z) !== mapSide(tgt.x, tgt.z)) ? gateWay(E, tgt) : null, deck = wayG ? null : onDeck(tgt);
      if (wayG) { gx = wayG[0]; gz = wayG[1]; }
      else if ((E.ramp = tgt.y - E.y > 2.5 && deck && (E.ramp || (d < (deck.far || 26) && (noArms || E.blind > 1))))) { [gx, gz] = rampWay(E, deck); }
      else if (tgt.y - E.y > 2) climb = true;
      if (!wayG && D.thrower && !E.carry && E.throwCd <= 0 && d < 50) { const C = E.want && H.pr.get(E.want); if (C && !C.held && Math.hypot(C.x - E.x, C.z - E.z) < 18 && (E.wantT += dt) < 7) { gx = C.x; gz = C.z; } else { E.badWant = E.want; E.want = 0; E.wantT = 0; E.throwCd = Math.max(E.throwCd, 3); } }
      const hurt = E.hp.core < E.max.core * 0.4, bk = E.el & BK;
      // hurt and a Repairer nearby: fall back to it until mended. Flankers swing wide of the straight line in, so the crew is hit from two sides
      if (!wayG && !E.ramp && !E.carry && gx === tgt.x && gz === tgt.z && !noArms) {
        if (E.hp.core < E.max.core * (E.mend ? 0.75 : 0.35) && !(E.el & ELITES.repair.bit)) { let R = null, rd = 45; for (const O of H.en.values()) if ((O.el & ELITES.repair.bit) && O !== E) { const od = Math.hypot(O.x - E.x, O.z - E.z); if (od < rd) { rd = od; R = O; } } E.mend = !!R; if (R && rd > 5) { gx = R.x; gz = R.z; } }
        else E.mend = false;
        if (!E.mend && E.fan && d > 20 && d < 70 && !E.unst && Math.abs(tgt.y - E.y) < 2) { const a = Math.atan2(E.x - tgt.x, E.z - tgt.z) + E.fan, r = Math.min(d * 0.75, 30), fx = tgt.x + Math.sin(a) * r, fz = tgt.z + Math.cos(a) * r; if (mapSide(fx, fz) === mapSide(tgt.x, tgt.z) && !pushOut(fx, fz, 2, 0, 5)[2] && !hazardZone(fx, fz, 3)) { gx = fx; gz = fz; } }
      }
      const gl = Math.hypot(gx - E.x, gz - E.z) || 1, ux = (gx - E.x) / gl, uz = (gz - E.z) / gl;
      E.yaw += angDiff(E.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * (E.lt > 0 ? 1 : 4));
      // a pilot low on armor gets pushed: the closer they all come
      const rk = (tgt.hpf !== undefined && tgt.hpf < 0.35 ? 1 - 0.4 * ag : 1) * (bk ? 0.3 : 1);
      if (noArms) { mx = ux * 1.4; mz = uz * 1.4; go = true; if (d < 3.2 * s && Math.abs(tgt.y - E.y) < 4) { killEnemy(E); explodeAt(E.x, E.y + 2, E.z, 6 * s, 30, 'e', 0.8); continue; } }
      else if (wayG || gx !== tgt.x || d > D.range * (hurt ? 0.95 : 0.8) * rk || E.blind > 1.2) { mx = ux; mz = uz; go = true; }
      else if (!bk && d < D.range * (hurt ? 0.6 : 0.35) * rk) { mx = -ux * 0.75; mz = -uz * 0.75; }
      else { E.strafeT -= dt; if (E.strafeT <= 0) { E.strafe *= -1; E.strafeT = rnd(1.5, 4); } const k = E.relocT > 0 ? 1.1 : 0.7; mx = -uz * E.strafe * k + ux * 0.2; mz = ux * E.strafe * k + uz * 0.2; }
      E.relocT -= dt;
      // fire: only with the target in sight, or just after losing it (suppressing the cover it ducked behind)
      if (bk && lungeStep(E, dt, tgt, d)) { mx = 0; mz = 0; go = false; }
      if (D.mortar) { mortarStep(E, dt, tgt, d, ag); if (E.mw > 0) { mx *= 0.2; mz *= 0.2; } }
      if (!noArms && d < D.range * 1.3 && E.blind < 1.5 && !(D.mortar && d > 40)) for (const side of ['la', 'ra']) {
        if (!E.arms[side] || !D[side]) continue;
        E.cd[side] -= dt;
        if (E.cd[side] <= 0) {
          if (D[side] === 'rail' && !E.charge) { if (E.see) { E.charge = 1.1; E.chSide = side; emitAll({ t: 'charge', id: E.id, d: 1.1 }); E.cd[side] = 99; } }
          else if (D[side] !== 'rail') { enemyFire(E, side, tgt); E.atkT = 0; E.cd[side] = EREST[D[side]] * rnd(0.8, 1.3) * (D.rof || 1) / ((1 + 0.3 * ag) * (bk ? ELITES.berserk.rof : 1)); }
        }
      }
      // a charging rail fires where it was aimed: a target that ducks behind cover makes it hit the cover. Then the sniper relocates
      if (E.charge > 0) { E.charge -= dt; mx *= 0.2; mz *= 0.2; if (E.charge <= 0) { E.charge = 0; E.atkT = 0; if (E.arms[E.chSide]) enemyFire(E, E.chSide, tgt); E.cd[E.chSide] = EREST.rail * rnd(0.9, 1.3); E.relocT = 1.6; E.strafe *= -1; } }
      // throwers walk to a nearby car, carry it in front as a shield while they close in, then hurl it
      if (D.thrower) {
        E.throwCd -= dt;
        if (!E.carry && E.throwCd <= 0 && d < 50) {
          for (const P of H.pr.values()) { if (P.held || !PROPS[P.type].grab || P.type === 'barrel' || P.type === 'crate' || P.type === 'tank' || P.vent > 0 || P.burn > 0) continue; const pd = Math.hypot(P.x - E.x, P.z - E.z); if (pd < 6 * s) { P.held = 'e' + E.id; P.rest = false; E.carry = P.id; E.carryT = d > 30 ? rnd(2.5, 4) : 1.1; E.want = 0; break; } if (!E.want && pd < 16 && P.id !== E.badWant && !hazardZone(P.x, P.z, 3)) E.want = P.id; }
          if (!E.carry && !E.want) E.throwCd = 2;
        }
        if (E.carry) {
          E.carryT -= dt; mx *= 0.55; mz *= 0.55;
          const P = H.pr.get(E.carry);
          if (!P || P.held !== 'e' + E.id) { E.carry = 0; E.throwCd = rnd(4, 7); }
          else if ((E.carryT <= 0 && d < 36 && E.see) || E.carryT < -5) {
            const T = clamp(d / 26, 0.5, 1.6), dy = tgt.y + 2 - P.y;
            P.held = 0; P.by = 'e'; P.hitP = null; P.vx = (tgt.x - P.x) / T; P.vz = (tgt.z - P.z) / T; P.vy = (dy + 14 * T * T) / T; P.wx = rnd(-3, 3); P.wz = rnd(-3, 3);
            E.carry = 0; E.throwCd = rnd(5, 9); emitAll({ t: 'snd', n: 'throw', from: 'e' });
          }
        }
      }
    }
    // steer round walls, cars and hazards; no progress toward where it is going flips the side it goes round by
    if (!tgt) { E.lt = 0; E.lw = 0; E.mw = 0; }
    E.edge = !go; const mm = Math.hypot(mx, mz); if (mm > 0.05) { const [sx, sz] = steer(E, mx / mm, mz / mm, dt, climb); mx = sx * mm; mz = sz * mm; }
    if (go) {
      const gd = Math.hypot(gx - E.x, gz - E.z);
      if (E.pgD === undefined || gd < E.pgD - 1.5) { if (E.pgD !== undefined) { E.unst = 0; E.pgT = 0; E.noPg = 0; } E.pgD = gd; E.pgx = gx; E.pgz = gz; } else if (Math.hypot(gx - E.pgx, gz - E.pgz) > 8) { E.pgD = gd; E.pgx = gx; E.pgz = gz; E.pgT += dt; } else E.pgT += dt;
      if (E.pgT > 3.5) { E.side = -E.side; E.stT = 0; E.pgT = 0; E.pgD = undefined; E.unst = (E.unst || 0) + 1; if (E.unst % 3 === 0) { E.detT = 2.2; E.detA = rnd(6.283); } }
      E.noPg = (E.noPg || 0) + dt;
    } else { E.pgD = undefined; E.pgT = 0; if (E.see) E.noPg = 0; }
    if (E.detT > 0) { E.detT -= dt; const a = E.detA; if (feel(E, E.x + Math.sin(a) * 3, E.z + Math.cos(a) * 3) === 2) E.detA += 1.3; mx = Math.sin(E.detA); mz = Math.cos(E.detA); }
    // lost for good (target out of sight for 40 s, 50 s walking without getting closer, or a minute without a shot): it drops back in fresh, out of every pilot's view (after 70 s even in view, so a wave never stalls)
    E.lostT = E.see ? 0 : E.lostT + dt; E.atkT = (E.atkT || 0) + dt; const lost = Math.max(E.lostT, (E.noPg || 0) - 10, E.atkT - 20);
    if (lost > 40 && (lost > 70 || !pl.some(p => losClear(E.x, E.y + 3.2 * s, E.z, p.x, p.y + 2.6, p.z)))) { H.en.delete(E.id); for (const P of H.pr.values()) if (P.held === 'e' + E.id) { P.held = 0; P.rest = false; } H.q.unshift(E.type + (E.el ? '|' + E.el : '')); continue; }
    const sp = D.speed * (E.hp.legs > 0 ? 1 : 0.4) * (noArms ? 1.3 : 1) * (E.el & BK ? ELITES.berserk.speed : 1) * (1 + 0.12 * ag);
    if (E.stun > 0) E.vx = E.vz = 0; else if (!(E.lt > 0)) { E.vx += (mx * sp - E.vx) * Math.min(1, dt * 3); E.vz += (mz * sp - E.vz) * Math.min(1, dt * 3); }
    const px = E.x, pz = E.z, knocked = Math.hypot(E.kx, E.kz) > 3;
    E.x += (E.vx + E.kx) * dt; E.z += (E.vz + E.kz) * dt; E.kx *= Math.pow(0.04, dt); E.kz *= Math.pow(0.04, dt);
    // never walks into the pit or the compactor on its own: only a knock (a hit, a blast, a thrown car) puts it in
    if (!E.inHz && !knocked && hazardZone(E.x, E.z, 0.3)) { E.x = px; E.z = pz; E.vx *= 0.3; E.vz *= 0.3; E.stT = 0; }
    // separation
    for (const O of list) { if (O === E || O.def.fly || !H.en.has(O.id)) continue; const dx = E.x - O.x, dz = E.z - O.z, d = Math.hypot(dx, dz), r = 1.6 * (E.s + O.s); if (d < r && d > 0.01) { E.x += dx / d * (r - d) * 0.5; E.z += dz / d * (r - d) * 0.5; } }
    for (const P of H.pr.values()) { if (P.held || P.type === 'pillar' || (P.type === 'block' && P.rest)) continue; const dx = E.x - P.x, dz = E.z - P.z, d = Math.hypot(dx, dz), r = PROPS[P.type].r + 1.4 * s; if (d < r && d > 0.01 && P.y < E.y + 3 * s) { if (s > 2 && P.rest) { damageProp(P.id, 200, 'e'); continue; } const M = PROPS[P.type].mass, k = P.type === 'block' || M > 3 ? 0 : s / (s + M), o = r - d; E.x += dx / d * o * (1 - k); E.z += dz / d * o * (1 - k); if (k) { [P.x, P.z] = pushOut(P.x - dx / d * o * k, P.z - dz / d * o * k, PROPS[P.type].r * 0.8, P.y, PROPS[P.type].h); P.y = Math.max(P.y, groundAt(P.x, P.z, P.y + 1)); P.dirty = true; } } }
    [E.x, E.z] = pushOut(E.x, E.z, 1.5 * s, E.y, 4.5 * s);
    // the boss crushes pillars in its path
    if (s > 2) for (const P of H.pr.values()) if (P.type === 'pillar' && Math.hypot(P.x - E.x, P.z - E.z) < 5) damageProp(P.id, 400, 'e');
    const gy = groundAt(E.x, E.z, E.y);
    if (E.hv) { E.hv -= 32 * dt; E.y += E.hv * dt; if (E.y <= gy && E.hv < 0) { E.y = gy; E.hv = 0; } }
    else E.y = gy > E.y ? gy : Math.max(gy, E.y - 20 * dt);
  }
}

// ----- waves -----
// an elite roll for one enemy: none before wave 6, then a growing share; a second modifier from wave 16. force: always one
function eliteRoll(type, n, force) {
  const ok = ELITEOK[type]; if (!ok || n < WAVE.el0 && !force) return '';
  const p = force ? 1 : Math.min(WAVE.elMax, WAVE.el1 + WAVE.elW * (n - WAVE.el0)); if (Math.random() >= p) return '';
  let el = ELITES[pick(ok)].bit; if (n >= WAVE.el2 && ok.length > 1 && Math.random() < Math.min(0.3, 0.03 * (n - WAVE.el2 + 1))) { const b = ELITES[pick(ok)].bit; if (!((el | b) === (ELITES.armored.bit | ELITES.shield.bit))) el |= b; }
  return '|' + el;
}
function waveList(n, np, ev) {
  const boss = n % 5 === 0, L = [], nn = Math.min(n, WAVE.cntK) + Math.max(0, n - WAVE.cntK) * WAVE.cntW2 / WAVE.cntW;
  let cnt = Math.round((WAVE.cnt0 + nn * WAVE.cntW) * (1 + WAVE.cntP * (np - 1)) * (boss ? 0.4 : 1) * (ev === 'pack' ? 0.55 : 1));
  // the mix grows heavier with the wave: lancers from wave 4 and bruisers from 3 (more of them for a bigger crew) get more common, scrappers fewer, mortar walkers from 6
  const lan = n >= 4 ? Math.min(0.18, 0.08 + 0.008 * n) : 0, bru = n >= 3 ? Math.min(0.24, 0.1 + 0.01 * n + 0.01 * (np - 1)) : 0, mor = n >= 6 ? Math.min(0.13, 0.05 + 0.008 * (n - 6)) : 0, scr = n < 3 ? 0.55 : Math.max(0.18, 0.34 - 0.01 * n);
  for (let i = 0; i < cnt; i++) { const r = Math.random(), t = r < lan ? 'lancer' : r < lan + bru ? 'bruiser' : r < lan + bru + mor ? 'mortar' : r < lan + bru + mor + scr ? 'scrapper' : 'gunner'; L.push(t + eliteRoll(t, n, ev === 'pack' && t !== 'scrapper')); }
  // at least one elite from wave 6, so the first one is a sure thing
  if (n >= WAVE.el0 && !L.some(t => t.includes('|'))) { const i = L.findIndex(t => t.startsWith('gunner') || t.startsWith('bruiser')); if (i >= 0) L[i] += eliteRoll(L[i], n, true); }
  if (n === 5 || n === 8) L.splice(2, 0, ...(np > 1 || n === 8 ? ['bruiser', 'bruiser'] : ['bruiser']));
  // drone swarms from wave 4, a few more as the waves go on (a swarm is 3 to 6 drones that drop in together)
  const sw = (n >= 4 ? 1 + Math.floor((n - 4) / 6) : 0) + (ev === 'swarm' ? 3 : 0), sz = Math.min(6, 3 + Math.floor(np / 2) + (n >= 14 ? 1 : 0));
  for (let k = 0; k < sw; k++) L.splice(Math.min(L.length, 2 + Math.floor((k + 1) * L.length / (sw + 1))), 0, ...Array(sz).fill('drone'));
  if (boss) {
    const nb = Math.max(ev === 'twin' ? 2 : 1, Math.floor(n / 10)) + (np >= 5 && n >= 15 ? 1 : 0);
    for (let i = 0; i < nb; i++) L.splice(3 + i * 4, 0, 'boss');
    // the warlord brings a shielded escort that drops in beside it
    if (ev === 'warlord') L.splice(4, 0, ...['gunner', 'bruiser', 'gunner'].slice(0, 2 + (np > 2 ? 1 : 0)).map(t => t + '|' + ELITES.shield.bit + '|esc'));
  }
  return L;
}
function wavesStep(dt) {
  if (H.over) return;
  airdropStep(dt);
  if (G.kingMode) return kingStep(dt); // Junk King: the King's budget and cards, the clock, the end (king.js)
  if (G.vs) {
    G.wstate = H.vx && H.vx.sd ? 'sd' : 'vs'; G.wtimer -= dt;
    if (G.titanMode && (!G.titan || !H.pl.has(G.titan))) setTitan(pick([...H.pl.keys()]));
    vsStep(dt); // the core, and a team with nobody left (versus.js)
    if (G.wtimer <= 0 && !H.over) vsTimeUp(); // the leader wins; a tie goes to sudden death, and a tie there (or in Titan) is a draw
    return;
  }
  if (G.wstate === 'pre' || G.wstate === 'break' || G.wstate === 'clear') {
    G.wtimer -= dt; if (G.wstate !== 'fight') G.wev = null;
    if (G.wtimer <= 0) { G.wave++; G.wstate = 'fight'; if (G.wave === 1) { H.evGap = 0; H.evLast = null; } H.vb = []; G.wev = waveEvent(G.wave); H.q = diffList(waveList(G.wave, H.np, G.wev)); hackWave(); H.spawnT = 0.5; const m = { t: 'wave', n: G.wave, st: 'fight' }; if (G.wev) m.ev = G.wev; emitAll(m); }
  } else if (G.wstate === 'fight') {
    H.spawnT -= dt;
    const cap = WAVE.cap0 + H.np * WAVE.capP + (G.wave > 6 ? WAVE.capLate : 0);
    // drones count a third each against the cap; a swarm drops in together, and an escort beside its boss
    let used = 0; for (const E of H.en.values()) used += E.def.fly ? 0.34 : 1;
    if (H.q.length && H.spawnT <= 0 && used < cap) {
      const E = spawnEnemy(H.q.shift().replace('|esc', '')); H.spawnT = G.wave % 5 === 0 ? 2.2 : Math.max(0.5, 1.1 - G.wave * 0.03);
      while (H.q.length && (E.def.fly ? H.q[0] === 'drone' : H.q[0].endsWith('|esc'))) spawnEnemy(H.q.shift().replace('|esc', ''), [E.x, E.z]);
    }
    if (!H.q.length && !H.en.size && !hackHold()) {
      G.wstate = 'clear'; G.wtimer = 14; emitAll({ t: 'wave', n: G.wave, st: 'clear' });
      // fresh scrap between waves near the crew: Mk kits, mod kits for what they carry, salvage. And new cars rain in
      if (!dftClear()) for (let i = 0; i < Math.min(3, H.np + 1); i++) { const ks = pick(['arm', 'arm', 'legs', 'core']), r = Math.random(), [x, z] = lootSpot(); if (r < 0.45) spawnPickup(ks, null, x, z, 0, { kit: 'mk' }); else if (r < 0.8) modDrop(x, z); else spawnPickup(ks, null, x, z, 0, { kit: 'fix' }); }
      for (let i = 0; i < 3 && H.pr.size < 85; i++) { const id = H.nextProp++; const type = pick(['car', 'car', 'barrel', 'van', 'crate']); const P = { id, type, x: rnd(-MAP.rain, MAP.rain), y: 30 + i * 4, z: rnd(-MAP.rain, MAP.rain), rx: 0, ry: rnd(6), rz: 0, vx: 0, vy: -5, vz: 0, wx: rnd(-1, 1), wz: 0, hp: PROPS[type].hp, held: 0, rest: false, dirty: true }; [P.x, P.z] = pushOut(P.x, P.z, 3, 0, 5); if (hazardZone(P.x, P.z, 3)) [P.x, P.z] = pushOut(MAP.spawn[0] + rnd(-12, 12), MAP.spawn[1] + rnd(-8, 8), 3, 0, 5); H.pr.set(id, P); emitAll({ t: 'ps', p: [id, type, P.x, P.y, P.z, P.ry] }); }
    }
  }
  G.alive = H.en.size + H.q.length;
  const up = [...H.pl.values()].filter(p => !hackIs(p.id)); // a hacked pilot is not crew while the hack lasts
  if (up.length && up.every(p => p.down)) { H.allDownT += dt; if (H.allDownT > 2.5) finish(false); } else H.allDownT = 0;
}
function finish(win, winner, ex) {
  H.over = true;
  const ids = vsOrder([...H.pl.keys()]), S = id => stat(id), name = id => (H.pl.get(id) || {}).name || '?';
  const best = (k, lo) => { let b = null; for (const id of ids) { const v = S(id)[k]; if (b === null || (lo ? v < S(b)[k] : v > S(b)[k])) b = id; } return b; };
  const aw = [];
  const add = (title, k, fmt, lo) => { const b = best(k, lo); if (b !== null && (lo || S(b)[k] > 0)) aw.push({ title, who: name(b), what: fmt(S(b)[k]) }); };
  add('Most Scrap', 'kills', v => v + ' mechs scrapped');
  add('Heavy Hitter', 'dmg', v => Math.round(v) + ' damage dealt');
  add('Car Crusher', 'throws', v => v + ' things thrown');
  add('Most Parts Swapped', 'swaps', v => v + ' parts bolted on');
  add('Field Medic', 'revives', v => v + ' crew rebooted');
  add('Never Died', 'downs', v => v === 0 ? 'Not downed once' : 'Fewest downs: ' + v, true);
  rdAward(aw, ids, name); // Guardian Angel: the most patched from a repair drone (drone.js)
  add('Best Traitor', 'hdmg', v => Math.round(v) + ' damage dealt while hacked');
  const rows = ids.map(id => [name(id), S(id).kills, Math.round(S(id).dmg), S(id).throws, S(id).swaps, S(id).downs, S(id).score, teamOf(id)]);
  emitAll(Object.assign({ t: 'over', win, wave: G.wave, aw, rows, ids, vs: G.vs, winner: winner ? name(winner) : null }, ex || {}));
}

function buildSnap(full) {
  // an enemy: id, type, x, y, z, yaw, limbs, core health, scale, and (only when it has any) its elite and state bits
  const e = [...H.en.values()].map(E => { const a = [E.id, E.type, +E.x.toFixed(2), +E.y.toFixed(2), +E.z.toFixed(2), +E.yaw.toFixed(2), (E.arms.la ? 1 : 0) | (E.arms.ra ? 2 : 0) | (E.hp.legs > 0 ? 4 : 0), +(E.hp.core / E.max.core).toFixed(2), E.s], b = elBits(E); if (b) a.push(b); return a; });
  const p = []; for (const P of H.pr.values()) if (full || P.dirty || P.held) p.push([P.id, +P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.rx.toFixed(2), +P.ry.toFixed(2), +P.rz.toFixed(2), P.held || 0]);
  const pl = [...H.pl.values()].map(q => [q.id, q.x, q.y, q.z, q.yaw, q.pitch, q.down, q.held, q.od, vsFl(q), q.spd, q.hpf]);
  return kingSnap(rdSnap(hackSnap(vsSnap({ t: 's', e, p, pl, w: [G.wave, G.wstate, +G.wtimer.toFixed(1), H.en.size + H.q.length, G.wev || 0], full, ti: G.titan })))); // kingSnap, rdSnap, hackSnap: the repair drones (drone.js)
}
function hostStep(dt) {
  if (H.over) return;
  wavesStep(dt); hackStep(dt); enemiesStep(dt); projStep(dt); propsStep(dt); hazardsStep(dt); wreckStep(dt);
  rdHostStep(dt); dftStep(dt); // repair drones, the salvage draft (drone.js, draft.js)
  for (const K of [...H.pk.values()]) { K.t -= dt; if (K.t <= 0) { H.pk.delete(K.id); emitAll({ t: 'pk-', id: K.id }); } }
  H.snapT -= dt; H.fullT -= dt;
  const full = H.fullT <= 0;
  if (H.snapT <= 0 || full) {
    H.snapT = 0.05; if (full) H.fullT = 2;
    const snap = buildSnap(full); if (NET.online && (NET.conns.size || NET.bc)) toAll(snap);
    applySnap(snap); for (const P of H.pr.values()) P.dirty = false;
  } else hostView();
}
