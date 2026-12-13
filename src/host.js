// ---------- host: the master copy of the match ----------
function hostMsg(from, m) {
  switch (m.t) {
    case 'hello': case 'info': {
      const p = Object.assign({}, m.p, { id: from });
      const ex = H.pl.get(from);
      if (!ex && G.mode === 'game') { toOne(from, { t: 'full', msg: 'That room is mid-match. Try again when it ends.' }); return; }
      if (!ex && H.pl.size >= 6) { toOne(from, { t: 'full', msg: 'That room is full: 6 pilots max.' }); return; }
      if (ex) Object.assign(ex, p); else H.pl.set(from, Object.assign(p, { x: 0, y: 0, z: 0, yaw: 0, down: 0, held: 0, fl: 7 }));
      if (G.mode === 'game') emitAll({ t: 'pinfo', p }); else lobbyBroadcast();
      break;
    }
    case 'bye': H.pl.delete(from); lobbyBroadcast(); break;
    case 'st': { const p = H.pl.get(from); if (!p) return; const s = m.s; p.x = s[0]; p.y = s[1]; p.z = s[2]; p.yaw = s[3]; p.pitch = s[4]; p.down = p.down === 2 && !G.vs ? 2 : s[5]; p.held = s[6]; p.od = s[7]; p.fl = s[8]; p.spd = s[9]; p.hpf = s[10]; break; }
    case 'tr': toAll(Object.assign({}, m, { from }), from); if (from !== NET.myId) onClient(Object.assign({}, m, { from })); break;
    case 'snd': toAll(Object.assign({}, m, { from }), from); if (from !== NET.myId) onClient(Object.assign({}, m, { from })); break;
    case 'hit': {
      const st = stat(from);
      for (const [id, zone, dmg] of m.h) {
        if (typeof id === 'string' && id[0] === 'p') { damageProp(+id.slice(1), dmg, from); continue; }
        if (typeof id === 'string' && id[0] === 'r') { const q = H.pl.get(id.slice(1)); if (q && !q.down && G.vs && q.id !== from) { q.lastBy = from; q.lastW = m.w; st.dmg += dmg * 0.45; hurtPlayer(q, dmg * (G.titan === from ? 1.7 : 1) * (zone === 'vent' ? 0.6 : 0.45), zone === 'vent' ? 'core' : zone, (H.pl.get(from) || q).x, (H.pl.get(from) || q).z); } continue; }
        const E = H.en.get(id); if (!E) continue; st.dmg += dmg; damageEnemy(E, zone, dmg, from, m.w);
      }
      if (m.kbs) for (const [id, kx, kz] of m.kbs) { const E = H.en.get(id); if (E) { E.kx += kx / E.s; E.kz += kz / E.s; } }
      if (m.kb) { const E = H.en.get(m.kb[0]); if (E) { E.kx += m.kb[1] / E.s; E.kz += m.kb[2] / E.s; } }
      const tot = m.h.reduce((a, h) => a + h[2], 0); if (from !== NET.myId) toOne(from, { t: 'ult', a: tot * 0.12 }); else onClient({ t: 'ult', a: tot * 0.12 });
      break;
    }
    case 'rocket': spawnProj('prock', m.x, m.y, m.z, m.vx, m.vy, m.vz, from, PARTS.arm.rockets.dmg, PARTS.arm.rockets.splash); break;
    case 'grab': { const P = H.pr.get(m.id); if (P && !P.held && PROPS[P.type].grab) { P.held = from; P.rest = false; P.dirty = true; } break; }
    case 'throw': { const P = H.pr.get(m.id); if (P && P.held === from) { const p = H.pl.get(from); P.held = 0; P.vx = m.vx; P.vy = m.vy; P.vz = m.vz; P.wx = rnd(-3, 3); P.wz = rnd(-3, 3); P.by = from; P.rest = false; P.dirty = true; if (p) { const [x, y, z] = heldPose(p.x, p.y, p.z, p.yaw, P.type); P.x = x; P.y = y; P.z = z; } if (Math.hypot(m.vx, m.vz) > 5) stat(from).throws++; } break; }
    case 'kick': { const P = H.pr.get(m.id); if (P && !P.held && P.type !== 'pillar') { P.vx = m.vx / PROPS[P.type].mass; P.vy = m.vy; P.vz = m.vz / PROPS[P.type].mass; P.by = from; P.rest = false; P.wx = rnd(-4, 4); } else if (P && P.type === 'pillar') damageProp(P.id, 60, from); break; }
    case 'stomp': {
      for (const E of H.en.values()) { const d = Math.hypot(E.x - m.x, E.z - m.z); if (d < 10 + E.s) { damageEnemy(E, 'legs', 45 * (1 - d / 14), from, 'Stomp'); const a = Math.atan2(E.x - m.x, E.z - m.z); E.kx += Math.sin(a) * 18 / E.s; E.kz += Math.cos(a) * 18 / E.s; } }
      for (const P of H.pr.values()) { const d = Math.hypot(P.x - m.x, P.z - m.z); if (d < 11 && !P.held && P.type !== 'pillar') { P.vy = 9 / PROPS[P.type].mass + 3; P.wx = rnd(-3, 3); P.rest = false; P.by = from; } }
      emitAll({ t: 'dust', x: m.x, z: m.z, n: 25, s: 6, shake: 0.6 });
      break;
    }
    case 'scav': {
      const K = H.pk.get(m.id); if (!K) return; H.pk.delete(m.id);
      const slot = K.slot === 'arm' ? m.slot : K.slot; stat(from).swaps++;
      emitAll({ t: 'pk-', id: m.id, by: from, slot, part: K.part });
      const p = H.pl.get(from); if (p) feed2(`<b>${esc(p.name)}</b> bolted on a ${esc(partName(K.slot, K.part))}`);
      break;
    }
    case 'dead': { const p = H.pl.get(from); if (p) { p.down = 2; feed2(`<b>${esc(p.name)}</b> is scrapped for good`); } break; }
    case 'rev': { const p = H.pl.get(m.id); if (p && p.down === 1) { stat(from).revives++; p.down = 0; emitAll({ t: 'rev', to: m.id }); const r = H.pl.get(from); feed2(`<b>${esc(r ? r.name : '?')}</b> rebooted <b>${esc(p.name)}</b>`); } break; }
    case 'down': { const p = H.pl.get(from); if (p && p.down === 2) break; if (p && G.vs) { vsKill(p); p.down = 1; setTimeout(() => { p.down = 0; }, 3800); for (const P of H.pr.values()) if (P.held === from) { P.held = 0; P.rest = false; } break; } if (p) { p.down = 1; stat(from).downs++; feed2(`<b>${esc(p.name)}</b> is down. Reboot them!`); for (const P of H.pr.values()) if (P.held === from) { P.held = 0; P.rest = false; } } break; }
  }
}
function setTitan(id) { G.titan = id; emitAll({ t: 'titan', id }); const p = H.pl.get(id); if (p) feed2(`<b>${esc(p.name)}</b> is the TITAN`); }
function vsKill(p) {
  stat(p.id).downs++;
  const k = H.pl.get(p.lastBy), wasTitan = G.titanMode && G.titan === p.id;
  if (wasTitan) setTitan(k && k.id !== p.id ? k.id : pick([...H.pl.keys()].filter(id => id !== p.id)) || p.id);
  if (k && k.id !== p.id) { stat(k.id).kills += wasTitan ? 3 : 1; feed2(`<b>${esc(k.name)}</b>'s ${esc(p.lastW || 'scrap')} scrapped <b>${esc(p.name)}</b>`); }
  else feed2(`<b>${esc(p.name)}</b> scrapped themselves`);
  p.lastBy = null;
  // the victim drops one of their parts for the hunters
  const o = pick([['arm', p.la], ['arm', p.ra], ['legs', p.legs], ['core', p.core]].filter(x => x[1])); if (o) spawnPickup(o[0], o[1], p.x, p.z);
  const s = {}; for (const id of H.pl.keys()) s[id] = stat(id).kills; emitAll({ t: 'score', s });
}
function feed2(txt) { emitAll({ t: 'kill', txt }); }
function emitAll(m) { toAll(m); onClient(m); }
function stat(id) { return H.stats[id] || (H.stats[id] = { kills: 0, dmg: 0, downs: 0, swaps: 0, throws: 0, pkills: 0, revives: 0 }); }
function lobbyBroadcast() { const players = [...H.pl.values()].map(p => ({ id: p.id, name: p.name, color: p.color, decal: p.decal, cls: p.cls, la: p.la, ra: p.ra, legs: p.legs, core: p.core })); emitAll({ t: 'lobby', players, mode: H.mode || 'coop' }); }

// ----- props -----
function hostSpawnProps(seed) {
  const r = mulberry(seed * 3 + 1); let id = 1;
  const add = (type, x, z, ry) => { const P = { id: id++, type, x, y: 0, z, rx: 0, ry, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, hp: PROPS[type].hp, held: 0, rest: true, dirty: true }; H.pr.set(P.id, P); return P; };
  const free = (x, z, rad) => { for (const c of COL) if (x > c.x0 - rad && x < c.x1 + rad && z > c.z0 - rad && z < c.z1 + rad) return false; for (const P of H.pr.values()) if (Math.hypot(P.x - x, P.z - z) < rad + PROPS[P.type].r + 1) return false; return Math.abs(x) < ARENA - 6 && Math.abs(z) < ARENA - 6; };
  const place = (type, n) => { let k = 0; for (let tries = 0; tries < 400 && k < n; tries++) { const x = (r() * 2 - 1) * (ARENA - 8), z = (r() * 2 - 1) * (ARENA - 8); if (Math.hypot(x, z - 22) < 10) continue; if (free(x, z, PROPS[type].r + 1)) { add(type, x, z, r() * Math.PI * 2); k++; } } };
  // pillars: rows of destructible cover
  for (const [x, z] of [[-14, -14], [14, -14], [-14, 14], [14, 14], [-40, 0], [40, 0], [0, -48], [0, 50], [-30, -46], [30, 46]]) if (free(x, z, 2)) { const P = add('pillar', x, z, 0); P.col = addCol(x, z, 2.6, 2.6, 0, 9, { pid: P.id }); }
  place('car', 12); place('van', 4); place('barrel', 12); place('crate', 10);
  // a parking row of cars right in front of the crew
  for (let i = 0; i < 3; i++) { const x = -9 + i * 9, z = 8; if (free(x, z, 2.2)) add(i === 1 ? 'van' : 'car', x, z, Math.PI / 2 + rnd(-0.2, 0.2)); }
  for (const P of H.pr.values()) P.y = P.type === 'pillar' ? 0 : groundAt(P.x, P.z, 3);
  H.nextProp = id;
}
function propList() { return [...H.pr.values()].map(P => [P.id, P.type, +P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.ry.toFixed(2)]); }
function damageProp(id, dmg, by) {
  const P = H.pr.get(id); if (!P) return; P.hp -= dmg; if (P.hp > 0) return;
  H.pr.delete(id); if (P.col) { const i = COL.indexOf(P.col); if (i >= 0) COL.splice(i, 1); }
  emitAll({ t: 'pd', id });
  const D = PROPS[P.type]; if (D.boom) setTimeout(() => explodeAt(P.x, P.y + 1, P.z, D.boom, D.bdmg, by, P.type === 'barrel' ? 1 : 1.3), 60);
}
function explodeAt(x, y, z, rad, dmg, by, size = 1) {
  emitAll({ t: 'boom', x, y, z, s: size });
  for (const E of [...H.en.values()]) { const d = Math.hypot(E.x - x, E.y + 2 * E.s - y, E.z - z); if (d < rad + 1.5 * E.s) { const f = 1 - d / (rad + 1.5 * E.s) * 0.6; damageEnemy(E, 'core', dmg * f, by, 'Explosion'); const a = Math.atan2(E.x - x, E.z - z); E.kx += Math.sin(a) * 14 * f / E.s; E.kz += Math.cos(a) * 14 * f / E.s; } }
  for (const P of [...H.pr.values()]) { if (P.held) continue; const d = Math.hypot(P.x - x, P.z - z); if (d < rad * 1.4 && d > 0.01) { damageProp(P.id, dmg * 0.6 * (1 - d / (rad * 1.4)), by); if (P.type !== 'pillar' && H.pr.has(P.id)) { const f = (1 - d / (rad * 1.4)) * 14 / PROPS[P.type].mass; P.vx += (P.x - x) / d * f; P.vz += (P.z - z) / d * f; P.vy += f * 0.8; P.wx = rnd(-4, 4); P.wz = rnd(-4, 4); P.rest = false; } } }
  for (const p of H.pl.values()) { if (p.down) continue; const d = Math.hypot(p.x - x, p.y + 2.5 - y, p.z - z); if (d < rad + 1) { const own = by && by !== 'e'; const vsHit = G.vs && own && by !== p.id; if (vsHit) { p.lastBy = by; p.lastW = 'Explosion'; } if (own && !vsHit) continue; hurtPlayer(p, dmg * (1 - d / (rad + 1)) * (vsHit ? 0.5 : 0.7), 'core', x, z); } }
}
function hurtPlayer(p, a, zone, sx, sz) { if (a < 0.5) return; const m = { t: 'dmg', to: p.id, a: +a.toFixed(1), z: zone, x: sx, zz: sz }; if (p.id === NET.myId) onClient(m); else toOne(p.id, m); }
function propsStep(dt) {
  for (const P of H.pr.values()) {
    const D = PROPS[P.type];
    if (P.held) {
      const h = typeof P.held === 'string' && P.held[0] === 'e' ? H.en.get(+P.held.slice(1)) : H.pl.get(P.held);
      if (!h) { P.held = 0; P.rest = false; continue; }
      if (h.def) { P.x = h.x; P.y = h.y + 5.5 * h.s; P.z = h.z; P.ry = h.yaw; }
      else { const [x, y, z] = heldPose(h.x, h.y, h.z, h.yaw, P.type); P.x = x; P.y = y - 0.3; P.z = z; P.ry = h.yaw; P.rx = P.rz = 0; }
      P.dirty = true; continue;
    }
    if (P.rest) continue;
    P.vy -= 28 * dt; P.x += P.vx * dt; P.y += P.vy * dt; P.z += P.vz * dt; P.rx += P.wx * dt; P.rz += P.wz * dt; P.dirty = true;
    const sp = Math.hypot(P.vx, P.vy, P.vz);
    const [nx, nz, hitW] = pushOut(P.x, P.z, D.r * 0.8, P.y, D.h);
    if (hitW) { if (sp > 14) { damageProp(P.id, sp * 1.2, P.by); if (!H.pr.has(P.id)) continue; } P.vx *= -0.3; P.vz *= -0.3; }
    P.x = nx; P.z = nz;
    const gy = groundAt(P.x, P.z, P.y, 1.5);
    if (P.y <= gy) {
      if (P.vy < -10) { emitAll({ t: 'dust', x: P.x, z: P.z, n: 8, s: D.r, snd: 1 }); if (sp > 16) { damageProp(P.id, sp * 0.8, P.by); if (!H.pr.has(P.id)) continue; } }
      P.y = gy; P.vy = Math.abs(P.vy) > 6 ? -P.vy * 0.25 : 0; P.vx *= 0.82; P.vz *= 0.82; P.wx *= 0.8; P.wz *= 0.8;
      if (Math.hypot(P.vx, P.vz) < 0.6 && Math.abs(P.vy) < 0.5) { P.rest = true; P.vx = P.vz = P.vy = 0; P.rx = Math.round(P.rx / Math.PI) * Math.PI; P.rz = Math.round(P.rz / Math.PI) * Math.PI; P.by = null; }
    }
    // thrown props smash into enemies, and enemy-thrown props smash players
    if (sp > 9) {
      if (P.by && P.by !== 'e') for (const E of [...H.en.values()]) {
        if (E.hitBy === P.id) continue;
        const dx = E.x - P.x, dz = E.z - P.z, dy = E.y + 2.5 * E.s - P.y; if (Math.hypot(dx, dz) < D.r + 1.5 * E.s && Math.abs(dy) < 3 * E.s) {
          E.hitBy = P.id; const dmg = sp * D.mass * 2.6; const st = stat(P.by); st.dmg += dmg;
          const killed = damageEnemy(E, 'core', dmg, P.by, 'flying ' + P.type); if (killed) stat(P.by).pkills++;
          E.kx += P.vx * 0.6 / E.s; E.kz += P.vz * 0.6 / E.s; P.vx *= 0.35; P.vz *= 0.35; emitAll({ t: 'boom', x: P.x, y: P.y + 1, z: P.z, s: 0.4 });
          damageProp(P.id, 30, P.by); if (!H.pr.has(P.id)) break;
        }
      }
      if (P.by === 'e' || (G.vs && P.by)) for (const p of H.pl.values()) { if (p.down || P.hitP === p.id || p.id === P.by) continue; if (Math.hypot(p.x - P.x, p.z - P.z) < D.r + 1.4 && P.y < p.y + 5) { P.hitP = p.id; if (G.vs && P.by !== 'e') { p.lastBy = P.by; p.lastW = 'flying ' + P.type; } hurtPlayer(p, 22 * D.mass, 'core', P.x, P.z); P.vx *= 0.3; P.vz *= 0.3; damageProp(P.id, 40, 'e'); break; } }
    }
  }
}

// ----- enemies -----
function spawnEnemy(type) {
  const D = ENEMIES[type], np = H.np, w = G.wave;
  let x, z, tries = 0;
  do { x = (Math.random() * 2 - 1) * (ARENA - 10); z = (Math.random() * 2 - 1) * (ARENA - 10); tries++; } while (tries < 40 && ([...H.pl.values()].some(p => Math.hypot(p.x - x, p.z - z) < 34) || pushOut(x, z, 2, 0, 5)[2]));
  const mult = (1 + 0.32 * (np - 1)) * (1 + 0.07 * (w - 1));
  const hp = {}; for (const k in D.hp) hp[k] = D.hp[k] * mult;
  const E = { id: uid(), type, def: D, s: D.scale, x, y: 45, z, vy: -30, yaw: 0, vx: 0, vz: 0, kx: 0, kz: 0, hp, max: Object.assign({}, hp), arms: { la: !!D.la, ra: !!D.ra }, cd: { la: rnd(1, 2.5), ra: rnd(1.5, 3) }, strafe: Math.random() < 0.5 ? 1 : -1, strafeT: rnd(2, 4), charge: 0, throwCd: rnd(3, 6), carry: 0, landed: false, last: null };
  H.en.set(E.id, E); return E;
}
function damageEnemy(E, zone, dmg, by, wpn) {
  if (!H.en.has(E.id)) return false;
  E.last = { by, wpn };
  if (zone === 'vent') { zone = 'core'; dmg *= 3; }
  if ((zone === 'la' || zone === 'ra') && !E.arms[zone]) zone = 'core';
  if (zone === 'prop') zone = 'core';
  E.hp[zone] -= dmg;
  if ((zone === 'la' || zone === 'ra') && E.hp[zone] <= 0 && E.arms[zone]) {
    E.arms[zone] = false; E.hp.core -= 10;
    // a shot-off arm drops as a part you can bolt on
    if (Math.random() < 0.55) spawnPickup('arm', E.def[zone], E.x + rnd(-3, 3), E.z + rnd(-3, 3));
  }
  if (zone === 'legs' && E.hp.legs < 0) { E.hp.core += E.hp.legs; E.hp.legs = 0; }
  if (E.hp.core <= 0) { killEnemy(E); return true; }
  return false;
}
function killEnemy(E) {
  H.en.delete(E.id);
  const L = E.last || {}; const p = H.pl.get(L.by);
  if (p) stat(L.by).kills++;
  emitAll({ t: 'edie', id: E.id });
  feed2(p ? `<b>${esc(p.name)}</b>'s ${esc(L.wpn || 'scrap')} scrapped a ${E.def.name}` : `A ${E.def.name} blew itself apart`);
  // drop parts
  const D = E.def, opts = [];
  if (E.arms.la && D.la) opts.push(['arm', D.la]); if (E.arms.ra && D.ra) opts.push(['arm', D.ra]);
  opts.push(['legs', D.legs], ['core', D.core]);
  const n = E.type === 'boss' ? 4 : E.type === 'scrapper' ? (Math.random() < 0.3 ? 1 : 0) : (Math.random() < 0.75 ? 1 : 0);
  for (let i = 0; i < n; i++) { const o = E.type === 'boss' ? [['arm', 'rail'], ['arm', 'rockets'], ['legs', 'tread'], ['core', 'bulwark']][i] : pick(opts); spawnPickup(o[0], o[1], E.x + rnd(-2.5, 2.5), E.z + rnd(-2.5, 2.5)); }
  if (D.wreck) {
    const wr = [...H.pr.values()].filter(P => P.type === 'wreck' && P.rest && !P.held); if (wr.length >= 12) { H.pr.delete(wr[0].id); emitAll({ t: 'pd', id: wr[0].id, q: 1 }); }
    const id = H.nextProp++; const P = { id, type: 'wreck', x: E.x, y: groundAt(E.x, E.z, E.y + 2), z: E.z, rx: 0, ry: E.yaw, rz: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, hp: PROPS.wreck.hp * (E.s > 2 ? 3 : 1), held: 0, rest: true, dirty: true }; H.pr.set(id, P); emitAll({ t: 'ps', p: [id, 'wreck', P.x, P.y, P.z, P.ry] }); }
  if (H.carry) { }
  for (const P of H.pr.values()) if (P.held === 'e' + E.id) { P.held = 0; P.rest = false; }
}
function spawnPickup(slot, part, x, z) {
  if (H.pk.size > 16) { const [oid] = H.pk.keys(); H.pk.delete(oid); emitAll({ t: 'pk-', id: oid }); }
  [x, z] = pushOut(x, z, 1, 0, 5);
  const id = uid(); H.pk.set(id, { id, slot, part, x, z, t: 60 }); emitAll({ t: 'pk+', id, slot, part, x, z });
}
function spawnProj(k, x, y, z, vx, vy, vz, owner, dmg, splash = 0) {
  const id = uid(); H.pj.set(id, { id, k, x, y, z, vx, vy, vz, owner, dmg, splash, life: 4 });
  emitAll({ t: 'pj', id, k, x: +x.toFixed(2), y: +y.toFixed(2), z: +z.toFixed(2), vx: +vx.toFixed(2), vy: +vy.toFixed(2), vz: +vz.toFixed(2) });
}
function projEnd(J, boom) { H.pj.delete(J.id); emitAll({ t: 'px', id: J.id, x: +J.x.toFixed(2), y: +J.y.toFixed(2), z: +J.z.toFixed(2), b: boom ? (J.k === 'prock' ? 0.6 : 0.5) : 0 }); if (J.splash) explodeAt(J.x, J.y, J.z, J.splash, J.dmg * (J.owner === 'e' ? 1 : 0.7), J.owner, 0); }
function projStep(dt) {
  for (const J of [...H.pj.values()]) {
    const steps = J.k === 'rail' ? 4 : 1, sdt = dt / steps; let done = false;
    for (let s = 0; s < steps && !done; s++) {
      J.x += J.vx * sdt; J.y += J.vy * sdt; J.z += J.vz * sdt; J.life -= sdt;
      if (J.life <= 0) { projEnd(J, false); done = true; break; }
      if (pointSolid(J.x, J.y, J.z) || J.y < groundAt(J.x, J.z, J.y)) { projEnd(J, J.splash > 0); done = true; break; }
      // props block everything (that is how car shields work)
      for (const P of H.pr.values()) {
        const D = PROPS[P.type]; if (P.held && P.held === J.owner) continue;
        const cy = P.y + D.h / 2, rr = P.held ? D.r + 0.6 : D.r; const dx = J.x - P.x, dz = J.z - P.z;
        if (P.type === 'pillar' ? (Math.abs(dx) < 1.4 && Math.abs(dz) < 1.4 && J.y < P.y + 9) : (dx * dx + dz * dz < rr * rr && Math.abs(J.y - cy) < D.h / 2 + (P.held ? 1.3 : 0.6))) {
          damageProp(P.id, J.dmg * (J.owner === 'e' ? 1.3 : 1), J.owner); projEnd(J, J.splash > 0); done = true; break;
        }
      }
      if (done) break;
      if (J.owner === 'e') {
        for (const p of H.pl.values()) {
          if (p.down) continue; const dx = J.x - p.x, dz = J.z - p.z, h = J.y - p.y, ts = G.titan === p.id ? TITAN_S : 1;
          if (dx * dx + dz * dz < (1.7 * ts) ** 2 && h > 0 && h < 5.2 * ts) {
            const right = dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw);
            const zone = h < 2.2 ? 'legs' : Math.abs(right) > 0.75 ? (right < 0 ? 'la' : 'ra') : 'core';
            hurtPlayer(p, J.dmg, zone, J.x - J.vx, J.z - J.vz); projEnd(J, J.splash > 0); done = true; break;
          }
        }
      } else {
        if (G.vs) for (const p of H.pl.values()) { if (p.down || p.id === J.owner) continue; const dx = J.x - p.x, dz = J.z - p.z, h = J.y - p.y, ts = G.titan === p.id ? TITAN_S : 1; if (dx * dx + dz * dz < 2.9 * ts * ts && h > 0 && h < 5.2 * ts) { p.lastBy = J.owner; p.lastW = 'Rocket Pod'; hurtPlayer(p, J.dmg * 0.4, 'core', J.x, J.z); projEnd(J, true); done = true; break; } }
        if (done) break;
        for (const E of H.en.values()) { const dx = J.x - E.x, dz = J.z - E.z, h = J.y - E.y; if (dx * dx + dz * dz < (1.7 * E.s) ** 2 && h > 0 && h < 5.5 * E.s) { damageEnemy(E, h < 2.3 * E.s ? 'legs' : 'core', J.dmg * 0.5, J.owner, 'Rocket Pod'); stat(J.owner).dmg += J.dmg; projEnd(J, true); done = true; break; } }
      }
    }
  }
}
function enemyFire(E, side, tgt) {
  const id = E.def[side], s = E.s, sx = side === 'la' ? -1 : 1;
  const ox = E.x + Math.cos(E.yaw) * sx * 1.8 * s - Math.sin(E.yaw) * 1.5 * s, oz = E.z - Math.sin(E.yaw) * sx * 1.8 * s - Math.cos(E.yaw) * 1.5 * s, oy = E.y + (E.hp.legs > 0 ? 3.3 : 1.6) * s;
  const d = Math.hypot(tgt.x - ox, tgt.z - oz), inac = id === 'rail' ? 0.3 : clamp(d / 25, 0.6, 2.4);
  const tx = tgt.x + rnd(-inac, inac), ty = tgt.y + 2.6 + rnd(-inac, inac) * 0.6, tz = tgt.z + rnd(-inac, inac);
  const sp = ESPEED[id], dx = tx - ox, dy = ty - oy, dz = tz - oz, L = Math.hypot(dx, dy, dz);
  const bossM = E.type === 'boss' ? 1.6 : 1, dmg = EDMG[id] * bossM * (0.72 + 0.06 * (G.wave - 1));
  const n = id === 'scatter' ? 4 : 1;
  for (let i = 0; i < n; i++) { const j = id === 'scatter' ? 0.09 : 0; spawnProj(id, ox, oy, oz, (dx / L + rnd(-j, j)) * sp, (dy / L + rnd(-j, j) * 0.5) * sp, (dz / L + rnd(-j, j)) * sp, 'e', dmg, id === 'rockets' ? 5 : 0); }
}
function enemiesStep(dt) {
  const pl = [...H.pl.values()].filter(p => !p.down);
  const list = [...H.en.values()];
  for (const E of list) {
    const D = E.def, s = E.s;
    if (!E.landed) { E.vy -= 40 * dt; E.y += E.vy * dt; const gy = groundAt(E.x, E.z, E.y); if (E.y <= gy) { E.y = gy; E.landed = true; emitAll({ t: 'dust', x: E.x, z: E.z, n: 14 * s, s: 3 * s, shake: 0.5 * s, snd: 1 }); } continue; }
    let tgt = null, td = 1e9; for (const p of pl) { const d = Math.hypot(p.x - E.x, p.z - E.z); if (d < td) { td = d; tgt = p; } }
    let mx = 0, mz = 0;
    const noArms = !E.arms.la && !E.arms.ra;
    if (tgt) {
      const dx = tgt.x - E.x, dz = tgt.z - E.z, d = td || 1, ux = dx / d, uz = dz / d;
      E.yaw += angDiff(E.yaw, Math.atan2(-dx, -dz)) * Math.min(1, dt * 4);
      if (noArms) { mx = ux * 1.4; mz = uz * 1.4; if (d < 3.2 * s) { killEnemy(E); explodeAt(E.x, E.y + 2, E.z, 6 * s, 30, 'e', 0.8); continue; } }
      else if (d > D.range * 0.8) { mx = ux; mz = uz; }
      else if (d < D.range * 0.35) { mx = -ux * 0.7; mz = -uz * 0.7; }
      else { E.strafeT -= dt; if (E.strafeT <= 0) { E.strafe *= -1; E.strafeT = rnd(1.5, 4); } mx = -uz * E.strafe * 0.7 + ux * 0.2; mz = ux * E.strafe * 0.7 + uz * 0.2; }
      // fire
      if (!noArms && d < D.range * 1.3) for (const side of ['la', 'ra']) {
        if (!E.arms[side] || !D[side]) continue;
        E.cd[side] -= dt;
        if (E.cd[side] <= 0) {
          if (D[side] === 'rail' && !E.charge) { E.charge = 1.1; E.chSide = side; emitAll({ t: 'charge', id: E.id, d: 1.1 }); E.cd[side] = 99; }
          else if (D[side] !== 'rail') { enemyFire(E, side, tgt); E.cd[side] = EREST[D[side]] * rnd(0.8, 1.3) * (E.type === 'boss' ? 0.6 : 1); }
        }
      }
      if (E.charge > 0) { E.charge -= dt; mx *= 0.2; mz *= 0.2; if (E.charge <= 0) { E.charge = 0; if (E.arms[E.chSide]) enemyFire(E, E.chSide, tgt); E.cd[E.chSide] = EREST.rail * rnd(0.9, 1.3); } }
      // throwers grab nearby cars and hurl them
      if (D.thrower) {
        E.throwCd -= dt;
        if (!E.carry && E.throwCd <= 0 && d < 40) { for (const P of H.pr.values()) { if (P.held || !PROPS[P.type].grab || P.type === 'barrel') continue; if (Math.hypot(P.x - E.x, P.z - E.z) < 6 * s) { P.held = 'e' + E.id; P.rest = false; E.carry = P.id; E.carryT = 1.1; break; } } if (!E.carry) E.throwCd = 2; }
        if (E.carry) {
          E.carryT -= dt; mx *= 0.3; mz *= 0.3;
          const P = H.pr.get(E.carry);
          if (!P || P.held !== 'e' + E.id) { E.carry = 0; E.throwCd = rnd(4, 7); }
          else if (E.carryT <= 0) {
            const T = clamp(d / 26, 0.5, 1.6), dy = tgt.y + 2 - P.y;
            P.held = 0; P.by = 'e'; P.hitP = null; P.vx = (tgt.x - P.x) / T; P.vz = (tgt.z - P.z) / T; P.vy = (dy + 14 * T * T) / T; P.wx = rnd(-3, 3); P.wz = rnd(-3, 3);
            E.carry = 0; E.throwCd = rnd(5, 9); emitAll({ t: 'snd', n: 'throw', from: 'e' });
          }
        }
      }
    }
    const sp = D.speed * (E.hp.legs > 0 ? 1 : 0.4) * (noArms ? 1.3 : 1);
    E.vx += (mx * sp - E.vx) * Math.min(1, dt * 3); E.vz += (mz * sp - E.vz) * Math.min(1, dt * 3);
    E.x += (E.vx + E.kx) * dt; E.z += (E.vz + E.kz) * dt; E.kx *= Math.pow(0.04, dt); E.kz *= Math.pow(0.04, dt);
    // separation
    for (const O of list) { if (O === E || !H.en.has(O.id)) continue; const dx = E.x - O.x, dz = E.z - O.z, d = Math.hypot(dx, dz), r = 1.6 * (E.s + O.s); if (d < r && d > 0.01) { E.x += dx / d * (r - d) * 0.5; E.z += dz / d * (r - d) * 0.5; } }
    for (const P of H.pr.values()) { if (P.held || P.type === 'pillar') continue; const dx = E.x - P.x, dz = E.z - P.z, d = Math.hypot(dx, dz), r = PROPS[P.type].r + 1.4 * s; if (d < r && d > 0.01) { if (s > 2 && P.rest) { damageProp(P.id, 200, 'e'); continue; } E.x = P.x + dx / d * r; E.z = P.z + dz / d * r; } }
    const ox = E.x, oz = E.z;
    [E.x, E.z] = pushOut(E.x, E.z, 1.5 * s, E.y, 4.5 * s);
    if (Math.hypot(E.x - ox, E.z - oz) > 0.001) { E.stuck = (E.stuck || 0) + dt; if (E.stuck > 0.6) { E.strafe *= -1; E.stuck = 0; E.kx += -E.vz * 0.8; E.kz += E.vx * 0.8; } }
    // the boss crushes pillars in its path
    if (s > 2) for (const P of H.pr.values()) if (P.type === 'pillar' && Math.hypot(P.x - E.x, P.z - E.z) < 5) damageProp(P.id, 400, 'e');
    const gy = groundAt(E.x, E.z, E.y); E.y = gy > E.y ? gy : Math.max(gy, E.y - 20 * dt);
  }
}

// ----- waves -----
function waveList(n, np) {
  const boss = n % 5 === 0, L = [], cnt = Math.round((3 + n * 1.6) * (1 + 0.45 * (np - 1)) * (boss ? 0.5 : 1));
  for (let i = 0; i < cnt; i++) { const r = Math.random(); L.push(n >= 4 && r < 0.16 ? 'lancer' : n >= 3 && r < 0.32 ? 'bruiser' : r < (n < 3 ? 0.55 : 0.6) ? 'scrapper' : 'gunner'); }
  if (n === 5 || n === 8) L.splice(2, 0, 'bruiser', 'bruiser');
  if (boss) for (let i = 0; i < Math.max(1, Math.floor(n / 10) + (np > 3 && n >= 10 ? 1 : 0)); i++) L.splice(3 + i * 4, 0, 'boss');
  return L;
}
function wavesStep(dt) {
  if (H.over) return;
  if (G.vs) {
    G.wstate = 'vs'; G.wtimer -= dt;
    if (G.titanMode && (!G.titan || !H.pl.has(G.titan))) setTitan(pick([...H.pl.keys()]));
    if (G.wtimer <= 0) { let best = null; for (const id of H.pl.keys()) if (!best || stat(id).kills > stat(best).kills) best = id; finish(true, best); }
    return;
  }
  if (G.wstate === 'pre' || G.wstate === 'break' || G.wstate === 'clear') {
    G.wtimer -= dt;
    if (G.wtimer <= 0) { G.wave++; G.wstate = 'fight'; H.q = waveList(G.wave, H.np); H.spawnT = 0.5; emitAll({ t: 'wave', n: G.wave, st: 'fight' }); }
  } else if (G.wstate === 'fight') {
    H.spawnT -= dt;
    const cap = 5 + H.np * 2 + (G.wave > 6 ? 2 : 0);
    if (H.q.length && H.spawnT <= 0 && H.en.size < cap) { spawnEnemy(H.q.shift()); H.spawnT = G.wave % 5 === 0 ? 2.2 : Math.max(0.5, 1.1 - G.wave * 0.03); }
    if (!H.q.length && !H.en.size) {
      G.wstate = 'clear'; G.wtimer = 14; emitAll({ t: 'wave', n: G.wave, st: 'clear' });
      // fresh scrap between waves: drop a part near the crew, and new cars rain in
      for (let i = 0; i < Math.min(3, H.np + 1); i++) { const ks = pick(['arm', 'arm', 'legs', 'core']); const part = pick(Object.keys(PARTS[ks])); spawnPickup(ks, part, rnd(-20, 20), rnd(-10, 30)); }
      for (let i = 0; i < 3 && H.pr.size < 85; i++) { const id = H.nextProp++; const type = pick(['car', 'car', 'barrel', 'van', 'crate']); const P = { id, type, x: rnd(-40, 40), y: 30 + i * 4, z: rnd(-40, 40), rx: 0, ry: rnd(6), rz: 0, vx: 0, vy: -5, vz: 0, wx: rnd(-1, 1), wz: 0, hp: PROPS[type].hp, held: 0, rest: false, dirty: true }; [P.x, P.z] = pushOut(P.x, P.z, 3, 0, 5); H.pr.set(id, P); emitAll({ t: 'ps', p: [id, type, P.x, P.y, P.z, P.ry] }); }
    }
  }
  G.alive = H.en.size + H.q.length;
  const up = [...H.pl.values()];
  if (up.length && up.every(p => p.down)) { H.allDownT += dt; if (H.allDownT > 2.5) finish(false); } else H.allDownT = 0;
}
function finish(win, winner) {
  H.over = true;
  const ids = [...H.pl.keys()], S = id => stat(id), name = id => (H.pl.get(id) || {}).name || '?';
  const best = (k, lo) => { let b = null; for (const id of ids) { const v = S(id)[k]; if (b === null || (lo ? v < S(b)[k] : v > S(b)[k])) b = id; } return b; };
  const aw = [];
  const add = (title, k, fmt, lo) => { const b = best(k, lo); if (b !== null && (lo || S(b)[k] > 0)) aw.push({ title, who: name(b), what: fmt(S(b)[k]) }); };
  add('Most Scrap', 'kills', v => v + ' mechs scrapped');
  add('Heavy Hitter', 'dmg', v => Math.round(v) + ' damage dealt');
  add('Car Crusher', 'throws', v => v + ' things thrown');
  add('Most Parts Swapped', 'swaps', v => v + ' parts bolted on');
  add('Field Medic', 'revives', v => v + ' crew rebooted');
  add('Never Died', 'downs', v => v === 0 ? 'Not downed once' : 'Fewest downs: ' + v, true);
  const rows = ids.map(id => [name(id), S(id).kills, Math.round(S(id).dmg), S(id).throws, S(id).swaps, S(id).downs]);
  emitAll({ t: 'over', win, wave: G.wave, aw, rows, vs: G.vs, winner: winner ? name(winner) : null });
}

function buildSnap(full) {
  const e = [...H.en.values()].map(E => [E.id, E.type, +E.x.toFixed(2), +E.y.toFixed(2), +E.z.toFixed(2), +E.yaw.toFixed(2), (E.arms.la ? 1 : 0) | (E.arms.ra ? 2 : 0) | (E.hp.legs > 0 ? 4 : 0), +(E.hp.core / E.max.core).toFixed(2), E.s]);
  const p = []; for (const P of H.pr.values()) if (full || P.dirty || P.held) p.push([P.id, +P.x.toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.rx.toFixed(2), +P.ry.toFixed(2), +P.rz.toFixed(2), P.held || 0]);
  const pl = [...H.pl.values()].map(q => [q.id, q.x, q.y, q.z, q.yaw, q.pitch, q.down, q.held, q.od, q.fl, q.spd, q.hpf]);
  return { t: 's', e, p, pl, w: [G.wave, G.wstate, +G.wtimer.toFixed(1), H.en.size + H.q.length], full, ti: G.titan };
}
function hostStep(dt) {
  wavesStep(dt); enemiesStep(dt); projStep(dt); propsStep(dt);
  for (const K of [...H.pk.values()]) { K.t -= dt; if (K.t <= 0) { H.pk.delete(K.id); emitAll({ t: 'pk-', id: K.id }); } }
  H.snapT -= dt; H.fullT -= dt;
  const full = H.fullT <= 0;
  if (H.snapT <= 0 || full) {
    H.snapT = 0.05; if (full) H.fullT = 2;
    const snap = buildSnap(full); if (NET.online && (NET.conns.size || NET.bc)) toAll(snap);
    applySnap(snap); for (const P of H.pr.values()) P.dirty = false;
  } else applySnap(buildSnap(false));
}
