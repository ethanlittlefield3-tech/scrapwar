// ---------- king.js: Junk King. One player commands the yard from above with a budget of scrap; everyone else survives the clock in their mechs ----------
// The host decides everything: who is King, the budget, every card the King plays (checked: cost, cooldown, the spot, the unit cap) and the end.
// The King has no mech: in H.pl he is flagged p.king with down 2, so every loop that skips downed pilots (targets, damage, spawns, all-down) skips him.
// On the King's own screen G.me is null and the camera hangs over the arena (kingFrame); every other client simply never builds a mech for him.
MODES.king = ['Junk King', 'Junk King: one player is the King, watching from above and spending scrap on enemies, strikes and hazards. The crew wins by surviving 20 minutes; the King wins the moment every crew mech is down.'];
// the cards. u: the enemy type it drops (cnt: how many for a crew of nc), w: its weight against the unit cap, el: it can be made elite,
// r: the radius of its ring, now: it needs no spot, lock: unlocks after a few minutes. Costs are in scrap, cooldowns in seconds
const KCARDS = [
  { id: 'scrap', n: 'Scrappers', k: '1', cost: 14, cd: 5, u: 'scrapper', cnt: nc => 3 + (nc > 2 ? 1 : 0), w: 0.6, el: 1, r: 4, tip: 'a pack of fast rushers' },
  { id: 'gunner', n: 'Gunner', k: '2', cost: 18, cd: 4, u: 'gunner', w: 1, el: 1, r: 3, tip: 'strafes and fires' },
  { id: 'lancer', n: 'Lancer', k: '3', cost: 24, cd: 7, u: 'lancer', w: 1, el: 1, r: 3, tip: 'long-range rail shot' },
  { id: 'bruiser', n: 'Bruiser', k: '4', cost: 32, cd: 9, u: 'bruiser', w: 1.5, el: 1, r: 3.5, tip: 'heavy, throws cars' },
  { id: 'drones', n: 'Drone swarm', k: '5', cost: 26, cd: 12, u: 'drone', cnt: nc => Math.min(6, 3 + Math.floor(nc / 2)), w: 0.34, el: 0, r: 4, tip: 'small flyers that dive' },
  { id: 'mortar', n: 'Mortar walker', k: '6', cost: 34, cd: 14, u: 'mortar', w: 1.3, el: 1, r: 3.5, tip: 'lobs shells from range' },
  { id: 'boss', n: 'Juggernaut', k: '7', cost: 170, cd: 150, u: 'boss', w: 3, el: 1, r: 6, lock: 1, tip: 'the big one' },
  { id: 'strike', n: 'Mortar strike', k: '8', cost: 22, cd: 9, r: 6.5, tip: 'three shells, 2 s warning' },
  { id: 'cars', n: 'Car rain', k: '9', cost: 24, cd: 14, r: 7, tip: 'cars fall on the spot' },
  { id: 'hazard', n: 'Hazard', k: '0', cost: 28, cd: 12, r: 5, tip: 'fire a press, pit or crane' },
  { id: 'blackout', n: 'Blackout', k: 'B', cost: 45, cd: 80, now: 1, tip: 'lights out for 20 s' },
];
const KG_EL = 1.6, KG_SAFE = 16, KG_PRE = 8, KG_LOOT = 90, KG_MAX = 300, KG_BO = 20, KG_COL = '#c86bff', KG_PITCH = 1.15;
const KW = { scrapper: 0.6, gunner: 1, lancer: 1, bruiser: 1.5, drone: 0.34, mortar: 1.3, boss: 3 };
const kgCard = id => KCARDS.find(C => C.id === id);
const kgCost = (C, el) => Math.round(C.cost * (el ? KG_EL : 1));
const kgRate = (nc, f) => (0.6 + 0.5 * nc) * (1 + 1.8 * f); // scrap a second: more for a bigger crew, and it ramps up through the match
const kgCap = nc => WAVE.cap0 + nc * WAVE.capP + 1 + (G.wave > 6 ? WAVE.capLate : 0); // the co-op cap, so the host never runs more than a wave would
const kgClock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const KG = { on: false, cam: { x: 0, z: 0, d: 90, tx: 0, tz: 0, td: 90 }, sel: -1, s: null, hov: null, keys: {}, rings: new Map(), eRings: [], tags: new Map(), ghost: null, hz: [], fog: null, pts: new Map(), pinch: null, drag: null, mx: -1, my: -1, onCv: false, pad: { x: 0, y: 0, z: 0, prev: {} }, toastT: 0, hudT: 0, mapT: 0, sig: {}, roster: [], left: false, crewI: 0 };
H.kgL = undefined; // the lobby's King slot: { id, dflt } (dflt: the host by default, until someone claims it), null when empty
H.kg = null;       // this match, at the host

// ===== who is King: the lobby slot =====
function kingIs() { return KG.on && G.mode === 'game'; }
function kingLobbyFix() {
  if (H.kgL === undefined || (H.kgL && H.kgL.dflt && !H.pl.has(H.kgL.id))) H.kgL = H.pl.has(NET.myId) ? { id: NET.myId, dflt: 1 } : null; // the host by default (a new room has a new host id)
  if (H.kgL && !H.pl.has(H.kgL.id)) H.kgL = null; // a King who left frees the slot
}
function kingLobbyExtra() { if (H.mode !== 'king') return {}; kingLobbyFix(); return { kg: H.kgL ? [H.kgL.id, H.kgL.dflt ? 1 : 0] : ['', 0] }; }
// a pilot claims the crown (v 1) or steps down (v 0). Only in the lobby, in Junk King, not too often; a crown someone claimed stays theirs until they step down
function kingClaim(from, m) {
  const p = H.pl.get(from), now = performance.now(); if (!p || G.mode !== 'lobby' || H.mode !== 'king' || (m.v !== 0 && m.v !== 1)) return;
  if (now - (p.kgT || 0) < 400) return; p.kgT = now; kingLobbyFix();
  const L = H.kgL, nm = String(p.name || 'Pilot').slice(0, 14), say = x => { if (from === NET.myId) onClient({ t: 'chat', sys: 1, x }); else toOne(from, { t: 'chat', sys: 1, x }); };
  if (m.v === 1) {
    if (L && L.id === from) return;
    if (L && !L.dflt) { const h = H.pl.get(L.id); return say(`${h ? String(h.name).slice(0, 14) : 'Someone'} holds the crown. They have to step down first`); }
    H.kgL = { id: from, dflt: 0 }; emitAll({ t: 'chat', sys: 1, x: `${nm} claimed the crown: ${nm} is the Junk King` });
  } else { if (!L || L.id !== from) return; H.kgL = null; emitAll({ t: 'chat', sys: 1, x: `${nm} stepped down. Claim the crown, or a random pilot gets it` }); }
  if (LOB.end) { LOB.end = now + 5000; LOB.cd = 5; } lobbyBroadcast();
}
// the host's start button: Junk King needs a King and at least one crew mech
function kingStartOk() {
  if (H.mode !== 'king' || H.pl.size >= 2) return true;
  LOB.end = LOB.cd = 0; emitAll({ t: 'chat', sys: 1, x: 'Junk King needs at least 2 players: one King and a crew. Share the code' }); lobbyBroadcast(); return false;
}
// every client: the King box in the lobby, a KING badge in the crew list, and the start button explains itself
function kingLobby(RO, mode) {
  const box = $('lking'); if (!box) return; const on = mode === 'king'; box.classList.toggle('hide', !on);
  const bs = $('bStart'); if (!on) { if (bs.dataset.kg) { bs.disabled = false; bs.title = ''; bs.textContent = 'Start now'; delete bs.dataset.kg; } return; }
  const L = Array.isArray(G.lobbyKg) ? G.lobbyKg : ['', 0], id = String(L[0] || ''), h = RO.find(p => p.id === id), mine = !!h && id === NET.myId, few = RO.length < 2;
  const who = h ? `<b>${esc(h.name)}</b>${mine ? ' (you)' : ''}${L[1] ? '<small>by default, as host. Anyone can claim it</small>' : ''}` : '<b class="no">Nobody</b><small>a random pilot gets it at the start</small>';
  const btn = mine ? '<button data-kg="0">Step down</button>' : !h || L[1] ? '<button data-kg="1">Claim the crown</button>' : '<button disabled>Taken</button>';
  const t = `<div class="kgk">${KGI.crown}<div><em>JUNK KING</em>${who}</div>${btn}</div><p>The King watches from above and spends scrap on enemies, strikes and hazards. The crew wins by surviving the clock.${few ? ' <b class="few">Needs at least 2 players.</b>' : ''}</p>`;
  if (box._h !== t) { box.innerHTML = t; box._h = t; }
  [...$('plist').children].forEach((li, i) => { if (RO[i] && RO[i].id === id && h) li.querySelector('span').insertAdjacentHTML('afterbegin', '<b class="kgbadge">KING</b> '); });
  if (NET.host) { bs.dataset.kg = 1; bs.disabled = few; bs.title = few ? 'Junk King needs at least 2 players' : ''; bs.textContent = few ? 'Start now (needs 2 players)' : 'Start now'; }
}

// ===== the host: the match =====
// called from hostStart (after the versus extras): the King, and the match state. What it returns rides at the very end of the start message
function kingHostStart(o) {
  H.kg = null; if (H.mode !== 'king') return {};
  kingLobbyFix(); const id = H.kgL && H.pl.has(H.kgL.id) ? H.kgL.id : pick([...H.pl.keys()]), p = H.pl.get(id), total = (VTIMES.includes(+o.vt) ? +o.vt : 20) * 60;
  H.kg = { id, name: p ? String(p.name || 'The King').slice(0, 14) : 'The King', left: false, ai: false, nc: Math.max(1, H.pl.size - 1), total, t: 0, bud: 60, rate: 0, el: 0, cd: {}, st: { drop: 0, dmg: 0, downs: 0, spent: 0, cards: 0 }, pend: [], lootT: KG_LOOT, dirT: 3, boT: 0, dn: {}, msgT: 0, lock: clamp(total * 0.25, 150, 240) };
  return { kg: id };
}
// every client, at the end of startMatch: take the King out of the world, and put the King's own screen in the sky
function kingStart(m) {
  if (NET.host) for (const p of H.pl.values()) p.king = 0;
  G.kingMode = m.mode === 'king'; G.kingId = null; KG.s = null; KG.left = false; KG.roster = Array.isArray(m.roster) ? m.roster : [];
  if (!G.kingMode) return;
  const id = typeof m.kg === 'string' && KG.roster.some(p => p.id === m.kg) ? m.kg : null, K = KG.roster.find(p => p.id === id);
  G.kingId = id; G.kingName = K ? String(K.name || 'The King').slice(0, 14) : 'Nobody';
  DIFF = 1; G.wave = 1; G.wstate = 'pre'; G.wev = null; G.wtimer = (G.vsMin || 20) * 60;
  const v = id && G.rv.get(id); if (v) { disposeMech(v.M); v.tag.remove(); G.rv.delete(id); }
  if (NET.host && H.kg) {
    for (const p of H.pl.values()) if (p.id === id) Object.assign(p, { king: 1, down: 2, x: 0, y: -60, z: 0, held: 0 }); else { p.king = 0; H.kg.dn[p.id] = 0; }
    H.np = H.kg.nc = Math.max(1, [...H.pl.values()].filter(p => !p.king).length);
  }
  if (id === NET.myId) kingViewOn();
}
function kingIntro() {
  if (KG.on) return ['YOU ARE THE JUNK KING', `Spend scrap to drop enemies on the crew. Scrap every mech within ${G.vsMin} minutes`];
  return ['JUNK KING', `${G.kingName} is the King, watching from above. Survive ${G.vsMin} minutes`];
}
// the King's mech-side messages are refused: no position, no shots, no pickups. He may chat, ping, play cards and leave
function kingMayMsg(from, m) { return !G.kingMode || !m || from !== G.kingId || ['bye', 'pong', 'chat', 'mk', 'kgcard', 'kgel'].includes(m.t); }
function kingHostMsg(from, m) {
  if (m.t === 'kgclaim') return kingClaim(from, m);
  const K = H.kg; if (!K || !G.kingMode || G.mode !== 'game' || H.over || from !== K.id || K.left) return; // only the King, in his match
  const now = performance.now(); if (now - (K.msgT || 0) < 100) return; K.msgT = now;
  const no = why => toOne(from, { t: 'kgno', c: typeof m.c === 'string' ? m.c.slice(0, 12) : '', why });
  if (m.t === 'kgel') { if (m.v === 0 || m.v === 1) K.el = m.v; return; }
  const C = typeof m.c === 'string' ? kgCard(m.c) : null; if (!C) return no('Unknown card');
  const x = typeof m.x === 'number' ? m.x : NaN, z = typeof m.z === 'number' ? m.z : NaN;
  const why = kingUse(C, C.now ? 0 : x, C.now ? 0 : z); if (why) no(why);
}
// the crew as points: every mech that is not scrapped for good (downed ones too)
function kgCrewPts() {
  if (NET.host && H.kg) return [...H.pl.values()].filter(p => !p.king && p.down !== 2).map(p => [p.x, p.z]);
  const o = []; for (const v of G.rv.values()) if (!v.dead) o.push([v.x, v.z]); if (G.me && !G.me.dead) o.push([G.me.x, G.me.z]); return o;
}
// is this a spot the card can go? '' when it is, the reason when not. The King's screen and the host run the same check
function kgSpotWhy(C, x, z, crew) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 'Pick a spot on the ground';
  const lim = ARENA - (C.u ? 8 : 3); if (Math.abs(x) > lim || Math.abs(z) > lim) return 'Outside the yard';
  if (!C.u) return '';
  if (pushOut(x, z, C.u === 'boss' ? 3.5 : 2, 0, 5)[2] || groundAt(x, z, 60) > 0.5) return 'Blocked: pick open ground';
  if (hazardZone(x, z, 2)) return 'Too close to a hazard';
  for (const p of crew) if (Math.hypot(p[0] - x, p[1] - z) < KG_SAFE) return `Too close to a crew mech (${KG_SAFE} m)`;
  return '';
}
// which hazard a click means: a console, the press or the pit themselves, or a spot in the crane's reach. null: none near
function kgHazAt(x, z) {
  let best = null, bd = 1e9;
  CONSOLES.forEach((c, i) => {
    let d = Math.hypot(c.x - x, c.z - z);
    if (c.k === 'comp' && inCompactor(x, z, 4)) d = 0;
    else if (c.k === 'pit' && inPit(x, z, 4)) d = 0;
    else if (c.k === 'crane') { const r = Math.hypot(x - HZ.crane.x, z - HZ.crane.z); if (r > HZ.crane.reach[0] && r < HZ.crane.reach[1]) d = Math.min(d, 3); }
    if (d < bd) { bd = d; best = { i, k: c.k, x, z }; }
  });
  return bd <= 9 ? best : null;
}
function kgHazWhy(hz) { const c = CONSOLES[hz.i]; if (!c) return 'No hazard there'; if (c.cd > 0) return `The ${c.name} is recharging (${Math.ceil(c.cd)} s)`; if (consoleBusy(c)) return c.busy || `The ${c.name} is already going`; return ''; }
function kgUsed() { let u = 0; for (const E of H.en.values()) u += KW[E.type] || 1; return u; }
// play a card at a spot. '' when it went, the reason when it did not. The director uses it too
function kingUse(C, x, z) {
  const K = H.kg; if (!K || H.over) return 'The match is over';
  if (G.wstate === 'pre') return `The yard opens in ${Math.ceil(KG_PRE - K.t)} s`;
  if (K.cd[C.id] > 0) return `${C.n} is recharging (${Math.ceil(K.cd[C.id])} s)`;
  if (C.lock && K.t < K.lock) return `${C.n} unlocks in ${kgClock(K.lock - K.t)}`;
  const el = !!(C.el && K.el && ELITEOK[C.u]), cost = kgCost(C, el);
  if (K.bud + 1e-6 < cost) return `Not enough scrap (${cost} needed)`;
  if (!C.now) { const why = kgSpotWhy(C, x, z, kgCrewPts()); if (why) return why; }
  const n = C.u ? (C.cnt ? C.cnt(K.nc) : 1) : 0;
  if (C.u && kgUsed() + C.w * n > kgCap(K.nc) + 1) return 'Too many units on the field. Wait for some to fall';
  if (C.id === 'cars' && H.pr.size + 3 > kgPropCap()) return 'Too much junk on the field already. Wait for some to be scrapped';
  let hz = null; if (C.id === 'hazard') { hz = kgHazAt(x, z); if (!hz) return 'Pick a hazard: its console, the press, the pit, or a spot under the crane'; const why = kgHazWhy(hz); if (why) return why; if (hz.k === 'crane' && !kgCrane(x, z)) return 'Nothing in reach for the magnet to lift'; }
  K.bud -= cost; K.cd[C.id] = C.cd; K.st.spent += cost; K.st.cards++; if (el) K.el = 0;
  const fx = { t: 'kgfx', c: C.id, x: +x.toFixed(1), z: +z.toFixed(1) };
  if (C.u) { kgDrop(C, x, z, n, el); fx.n = n; if (el) fx.el = 1; }
  else if (C.id === 'strike') K.pend.push({ c: 'strike', t: 1.6, x, z });
  else if (C.id === 'cars') K.pend.push({ c: 'cars', t: 0.75, x, z });
  else if (C.id === 'hazard') { kgHazFire(hz); fx.k = hz.i; }
  else if (C.id === 'blackout') { G.wev = 'blackout'; K.boT = KG_BO; }
  emitAll(fx); return '';
}
// drop the units in a small ring round the spot (never closer to the crew than the spot itself)
function kgDrop(C, x, z, n, el) {
  const K = H.kg, crew = kgCrewPts(), near = (a, b) => crew.some(p => Math.hypot(p[0] - a, p[1] - b) < KG_SAFE - 0.5);
  for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + rnd(0.6), r = n > 1 ? 2.5 + rnd(1.5) : 0; let [ex, ez] = pushOut(x + Math.cos(a) * r, z + Math.sin(a) * r, 2, 0, 5);
    if (near(ex, ez) || hazardZone(ex, ez, 1)) { ex = x; ez = z; }
    const E = spawnEnemy(C.u + (el ? '|' + ELITES[pick(ELITEOK[C.u])].bit : ''), [ex, ez]); E.x = ex; E.z = ez; E.kg = 1;
  }
  K.st.drop += n;
}
// the magnet swings to the spot and lets go of what it holds (grabbing the nearest metal first): it falls on whoever is under it
function kgCrane(ax, az) {
  const K = HZ.crane, ok = (x, z) => { const d = Math.hypot(x - K.x, z - K.z); return d > K.reach[0] && d < K.reach[1]; };
  const a = Math.atan2(az - K.z, ax - K.x), d = clamp(Math.hypot(ax - K.x, az - K.z), K.reach[0] + 1, K.reach[1] - 1), mx = K.x + Math.cos(K.ang) * K.r, mz = K.z + Math.sin(K.ang) * K.r;
  if (!K.carry) { const c = [...H.pr.values()].filter(P => !P.held && P.rest && ['car', 'van', 'wreck', 'barrel', 'tank', 'crate'].includes(P.type) && ok(P.x, P.z) && !hazardZone(P.x, P.z)); if (!c.length) return false; c.sort((A, B) => Math.hypot(A.x - mx, A.z - mz) - Math.hypot(B.x - mx, B.z - mz)); K.tgt = c[0].id; K.st = 'seek'; K.timer = 0; }
  else { K.st = 'carry'; K.timer = 0; }
  K.rush = 'king'; K.dtE = 0; K.dt = [K.x + Math.cos(a) * d, K.z + Math.sin(a) * d]; return true;
}
// a console's hazard, set off by the King: nobody owns it, so it hurts the crew (and the King's own units) like the yard does
function kgHazFire(hz) {
  const c = CONSOLES[hz.i];
  if (c.k === 'comp') { HZ.ct += COMP_SLAM - 1.5 - HZ.ct % COMP_CYCLE; HZ.compBy = null; }
  else if (c.k === 'pit') { HZ.erupt = ERUPT_T; HZ.pitBy = null; for (let i = 0; i < 3; i++) { const [qx, qz, qw, qd] = HZ.pit.rs.length > 1 ? pitRect() : HZ.pit.rs[0]; emitAll({ t: 'boom', x: qx + rnd(-qw / 3, qw / 3), y: 1, z: qz + rnd(-qd / 3, qd / 3), s: 1.2 }); } if (MAP.hz.pit.rim) { const P = HZ.pit; for (const s of [-1, 1]) spawnFire(P.x + s * (P.w / 2 + 3), P.z + rnd(-3, 3), 3, ERUPT_T + 2, null); } }
  else if (c.k === 'gate') { if (HZ.gate) { HZ.gate.open = HZ.gate.open ? 0 : 1; for (const q of CONSOLES) if (q.k === 'gate') q.cd = q.max; emitAll({ t: 'hzuse', k: hz.i, by: H.kg.id, o: HZ.gate.open }); } return; }
  c.cd = c.max; emitAll({ t: 'hzuse', k: hz.i, by: H.kg.id });
}
// a strike lands, or the cars come down
const kgPropCap = () => (H.kg && H.kg.pr0 !== undefined ? H.kg.pr0 : H.pr.size) + 36;
function kgLand(P) {
  if (P.c === 'strike') {
    const dmg = EDMG.emortar * waveDmg(G.wave) * 1.1;
    for (let i = 0; i < 3; i++) { const a = rnd(6.283), r = i ? rnd(2, 3.5) : 0, x = P.x + Math.cos(a) * r, z = P.z + Math.sin(a) * r, gy = groundAt(x, z, 40); spawnProj('emortar', x, gy + 18 + i * 3, z, 0, -45, 0, 'e', dmg, 5.5, 0, 'Mortar'); }
  } else if (P.c === 'cars') {
    const n = 3 + Math.floor(H.kg.nc / 2);
    for (let i = 0; i < n && H.pr.size < kgPropCap(); i++) { const id = H.nextProp++, type = pick(['car', 'car', 'van', 'barrel']), a = rnd(6.283), r = i ? rnd(1.5, 5) : 0; const Q = { id, type, x: P.x + Math.cos(a) * r, y: 24 + i * 3, z: P.z + Math.sin(a) * r, rx: 0, ry: rnd(6), rz: 0, vx: 0, vy: -10, vz: 0, wx: rnd(-1, 1), wz: rnd(-1, 1), hp: PROPS[type].hp, held: 0, rest: false, dirty: true, fall: 1, by: null }; [Q.x, Q.z] = pushOut(Q.x, Q.z, 2, 20, 5); H.pr.set(id, Q); emitAll({ t: 'ps', p: [id, type, Q.x, Q.y, Q.z, Q.ry] }); }
  }
}
// every 90 s: fresh scrap near the middle so the crew keeps upgrading, like a cleared wave
function kgLoot() {
  for (let i = 0; i < Math.min(3, H.kg.nc + 1); i++) { const ks = pick(['arm', 'arm', 'legs', 'core']), r = Math.random(), [x, z] = lootSpot(); if (r < 0.45) spawnPickup(ks, null, x, z, 0, { kit: 'mk' }); else if (r < 0.8) modDrop(x, z); else spawnPickup(ks, null, x, z, 0, { kit: 'fix' }); }
  emitAll({ t: 'kgfx', c: 'loot' });
}
// the host's step, from wavesStep in place of the waves
function kingStep(dt) {
  const K = H.kg; if (!K || H.over) return;
  if (K.pr0 === undefined) K.pr0 = H.pr.size; // the yard's own junk; car rain may add a few dozen on top
  K.t += dt; G.wtimer = Math.max(0, K.total - K.t);
  const f = clamp(K.t / K.total, 0, 1); G.wave = 1 + Math.floor(f * 10); // the threat tier: enemy armor and damage grow with it, and airdrops come every few tiers
  if (G.wstate === 'pre' && K.t >= KG_PRE) { G.wstate = 'fight'; emitAll({ t: 'kgfx', c: 'go' }); }
  if (K.id && !K.left && !H.pl.has(K.id)) { K.left = true; feed2(`<b>${esc(K.name)}</b>, the King, left the yard. It runs itself now`); emitAll({ t: 'kgfx', c: 'left' }); }
  const crew = [...H.pl.values()].filter(p => !p.king);
  K.rate = G.wstate === 'fight' ? kgRate(K.nc, f) : 0; K.bud = Math.min(KG_MAX, K.bud + K.rate * dt);
  for (const c in K.cd) if (K.cd[c] > 0) K.cd[c] = Math.max(0, K.cd[c] - dt);
  for (const p of crew) { const was = K.dn[p.id] | 0, now = p.down ? 1 : 0; if (now && !was) { K.st.downs++; K.bud = Math.min(KG_MAX, K.bud + 12); } K.dn[p.id] = now; } // a crew mech going down pays the King a bonus
  for (let i = K.pend.length - 1; i >= 0; i--) { const P = K.pend[i]; if ((P.t -= dt) <= 0) { K.pend.splice(i, 1); kgLand(P); } }
  if (K.boT > 0 && (K.boT -= dt) <= 0) { K.boT = 0; G.wev = null; emitAll({ t: 'kgfx', c: 'lights' }); }
  if (G.wstate === 'fight' && (K.lootT -= dt) <= 0) { K.lootT = KG_LOOT; kgLoot(); }
  while (H.q.length) spawnEnemy(String(H.q.shift()).replace('|esc', '')); // a drone that gave up drops back in
  if ((K.left || K.ai || !K.id) && G.wstate === 'fight') kgDirector(dt);
  G.alive = H.en.size;
  if (!crew.length) return kingFinish(false, 'empty');
  if (crew.every(p => p.down)) { H.allDownT += dt; if (H.allDownT > 1.2) return kingFinish(false, 'down'); } else H.allDownT = 0;
  if (G.wtimer <= 0) kingFinish(true, 'time');
}
// what the King's screen needs, in every snapshot: [budget, rate, cooldowns in card order, elite armed, units out, unit cap, seconds until the boss unlocks, 1 director, mechs dropped]
function kingSnap(m) {
  const K = H.kg; if (!K || !G.kingMode) return m;
  m.kg = [+K.bud.toFixed(1), +K.rate.toFixed(2), KCARDS.map(C => +(K.cd[C.id] || 0).toFixed(1)), K.el ? 1 : 0, +kgUsed().toFixed(1), +kgCap(K.nc).toFixed(1), Math.max(0, Math.ceil(K.lock - K.t)), K.left || K.ai || !K.id ? 1 : 0, K.st.drop];
  return m;
}
// damage the crew takes while the King rules (enemy fire, strikes, hazards), for his results
function kingHurt(p, a) { const K = H.kg; if (K && G.kingMode && !p.king) K.st.dmg += a; }
// the end: the crew's awards and table without the King, and the King's own numbers
function kingFinish(win, why) {
  const K = H.kg; if (H.over) return; G.wev = null;
  const ids = [...H.pl.keys()].filter(id => id !== K.id), S = id => stat(id), name = id => (H.pl.get(id) || {}).name || '?', aw = [];
  const add = (title, k, fmt, lo) => { let b = null; for (const id of ids) { const v = S(id)[k]; if (b === null || (lo ? v < S(b)[k] : v > S(b)[k])) b = id; } if (b !== null && (lo || S(b)[k] > 0)) aw.push({ title, who: name(b), what: fmt(S(b)[k]) }); };
  add('Most Scrap', 'kills', v => v + ' mechs scrapped'); add('Heavy Hitter', 'dmg', v => Math.round(v) + ' damage dealt'); add('Car Crusher', 'throws', v => v + ' things thrown');
  add('Most Parts Swapped', 'swaps', v => v + ' parts bolted on'); add('Field Medic', 'revives', v => v + ' crew rebooted'); add('Never Died', 'downs', v => v === 0 ? 'Not downed once' : 'Fewest downs: ' + v, true);
  const rows = ids.map(id => [name(id), S(id).kills, Math.round(S(id).dmg), S(id).throws, S(id).swaps, S(id).downs, S(id).score, -1]);
  finish(win, null, { kg: { id: K.id || '', n: K.name, why, drop: K.st.drop, dmg: Math.round(K.st.dmg), downs: K.st.downs, spent: Math.round(K.st.spent), cards: K.st.cards, t: Math.round(K.t), min: Math.round(K.total / 60), left: K.left ? 1 : 0 }, aw, rows, ids });
}
// ----- the director: spends the budget when the King has left (or as an AI King in tests) -----
function kgFindSpot(C) {
  const crew = [...H.pl.values()].filter(p => !p.king && !p.down), pts = kgCrewPts(); if (!crew.length) return null;
  for (let i = 0; i < 40; i++) { const A = pick(crew), a = rnd(6.283), d = rnd(KG_SAFE + 6, 48), x = A.x + Math.cos(a) * d, z = A.z + Math.sin(a) * d; if (!kgSpotWhy(C, x, z, pts)) return [x, z]; }
  for (const side of MAP.drops) for (const [x, z] of side) if (!kgSpotWhy(C, x, z, pts)) return [x, z];
  return null;
}
function kgDirector(dt) {
  const K = H.kg; if ((K.dirT -= dt) > 0) return; K.dirT = rnd(1.2, 2.6);
  const crew = [...H.pl.values()].filter(p => !p.king && !p.down); if (!crew.length) return;
  const ok = C => !(K.cd[C.id] > 0) && !(C.lock && K.t < K.lock) && K.bud >= kgCost(C, 0);
  // a pilot standing in the press or the pit: set it off
  const hz = kgCard('hazard'); if (ok(hz)) for (const p of crew) if (inCompactor(p.x, p.z, 1) || inPit(p.x, p.z, 3)) { const h = kgHazAt(p.x, p.z); if (h && !kgHazWhy(h) && !kingUse(hz, p.x, p.z)) return; }
  // the Juggernaut as soon as it can (one at a time)
  const boss = kgCard('boss'); if (ok(boss) && ![...H.en.values()].some(E => E.type === 'boss')) { const s = kgFindSpot(boss); if (s && !kingUse(boss, s[0], s[1])) return; }
  if (K.bud < 18) return;
  const W = { scrap: 3, gunner: 4, lancer: 2, bruiser: 2, drones: 2, mortar: 1.5, strike: 2, cars: 1, blackout: K.bud > 100 ? 0.3 : 0 };
  const opts = KCARDS.filter(C => W[C.id] && ok(C)); if (!opts.length) return;
  let r = Math.random() * opts.reduce((a, C) => a + W[C.id], 0), C = opts[0]; for (const o of opts) { r -= W[o.id]; if (r <= 0) { C = o; break; } }
  if (C.u) { if (kgUsed() + C.w * (C.cnt ? C.cnt(K.nc) : 1) > kgCap(K.nc) + 1) return; K.el = C.el && K.bud > 110 && Math.random() < 0.3 ? 1 : 0; const s = kgFindSpot(C); if (s) kingUse(C, s[0], s[1]); K.el = 0; }
  else if (C.now) kingUse(C, 0, 0);
  else { const p = pick(crew), a = rnd(6.283), d = rnd(1, 4); kingUse(C, clamp(p.x + Math.cos(a) * d, -ARENA + 4, ARENA - 4), clamp(p.z + Math.sin(a) * d, -ARENA + 4, ARENA - 4)); }
}

// ===== every client =====
function kingSnapIn(a) {
  if (!G.kingMode || !Array.isArray(a)) return; const n = v => Number.isFinite(+v) ? +v : 0;
  KG.s = { bud: n(a[0]), rate: n(a[1]), cd: KCARDS.map((C, i) => Array.isArray(a[2]) ? n(a[2][i]) : 0), el: a[3] === 1, used: n(a[4]), cap: n(a[5]), lock: n(a[6]), dir: a[7] === 1, drop: n(a[8]) };
}
function kingMsg(m) {
  if (!G.kingMode || G.mode !== 'game') return;
  const C = typeof m.c === 'string' ? kgCard(m.c) : null, x = +m.x, z = +m.z, me = G.me, w = Number.isFinite(x) && Number.isFinite(z) ? whereName(x, z) : '', king = `<b style="color:${KG_COL}">${KG.on ? 'You' : esc(G.kingName)}</b>`;
  if (m.t === 'kgno') { kgToast(String(m.why || 'Not there').slice(0, 90), 1); uiSnd('unready', 0.7); return; }
  if (m.c === 'go') { if (KG.on) banner('THE YARD IS YOURS', 'Pick a card, then a spot on the ground', 2.4); else banner('THE KING IS AWAKE', 'Enemies drop where the King points. Watch for purple rings', 2.4); sfx('wave'); return; }
  if (m.c === 'left') { KG.left = true; banner('THE KING LEFT', 'The yard runs itself now. Survive the clock', 2.6); sfx('alarm', 0.6); return; }
  if (m.c === 'loot') { banner('SALVAGE DROP', 'Fresh scrap in the middle. Patched up 25%', 2.2); if (me && !me.down) repair(0.25); sfx('pickup'); return; }
  if (m.c === 'lights') { feed('The lights are back on'); return; }
  if (!C || !Number.isFinite(x) || !Number.isFinite(z)) return;
  if (C.u) { const k = m.n | 0; warnRing(x, z, C.r + 1, 1.6, 0xc86bff, 0); foeSfx('event', x, z, 0.8); feed(`${king} dropped ${C.id === 'drones' ? 'a swarm of ' + k + ' drones' : C.cnt ? k + ' ' + esc(C.n) : (m.el ? 'an elite ' : 'a ') + esc(C.n)} ${esc(w)}`); if (C.id === 'boss' && !KG.on) banner('JUGGERNAUT INBOUND', 'The King spent big: ' + w, 2.4); }
  else if (C.id === 'strike') { warnRing(x, z, C.r + 0.6, 2, 0xff2a1a, 0); if (me && Math.hypot(x - me.x, z - me.z) < C.r + 8) { foeSfx('incoming', undefined, undefined, 1, 2); banner('', 'Mortar strike on you: move!', 1.2); } feed(`${king} called a mortar strike ${esc(w)}`); }
  else if (C.id === 'cars') { warnRing(x, z, C.r, 2, 0xffa21a, 1); if (me && Math.hypot(x - me.x, z - me.z) < C.r + 6) banner('', 'Cars falling on you: move!', 1.2); feed(`${king} made it rain cars ${esc(w)}`); }
  else if (C.id === 'hazard') { const c = CONSOLES[m.k | 0]; if (c && !KG.on) banner('THE KING SET OFF THE ' + String(c.name).toUpperCase(), c.k === 'gate' ? 'The north gate is moving' : 'Get clear of it', 1.8); feed(`${king} set off the ${esc(c ? c.name : 'hazard')}`); }
  else if (C.id === 'blackout') { banner('BLACKOUT', KG.on ? 'Lights out for 20 seconds' : 'The King cut the lights for 20 seconds', 2.4); foeSfx('event'); }
}
// the crew's HUD in Junk King: the clock and who the King is, no wave counter
function kingCrewHud() {
  $('wv').textContent = G.wstate === 'pre' ? 'JUNK KING · GET READY' : 'SURVIVE · ' + kgClock(G.wtimer); $('wv').classList.toggle('sd', G.wtimer < 60 && G.wstate === 'fight');
  $('ws').textContent = KG.left ? 'The King left: the yard runs itself' : `King: ${G.kingName} · ${G.alive | 0} hostiles out`;
  if (!$('tab').classList.contains('hide')) kingCrewTable();
}
// the Tab list: the King on top, marked, then the crew
function kingCrewTable() {
  const hid = NET.host ? NET.myId : 'h' + NET.code, P = G.pings || {}, K = KG.roster.find(p => p.id === G.kingId);
  const ping = id => { if (!NET.online) return '<td class="pg">solo</td>'; if (id === hid) return '<td class="pg"><span class="hst">HOST</span></td>'; const v = +P[id]; return Number.isFinite(v) && v >= 0 ? `<td class="pg ${v < 90 ? 'ok' : v < 180 ? 'mid' : 'bad'}">${Math.round(v)} ms</td>` : '<td class="pg">--</td>'; };
  const rows = (G.me ? [[G.me.name, G.me, NET.myId]] : []).concat([...G.rv.values()].map(v => [v.name, v, v.id]));
  let h = `<table><tr><th>Pilot</th><th>Ping</th><th>Status</th><th>Left</th><th>Right</th><th>Legs</th><th>Core</th></tr>`;
  if (K) h += `<tr class="kgrow"><td style="color:${KG_COL}"><span class="hst kgt">KING</span> ${esc(K.name)}${K.id === NET.myId ? ' (you)' : ''}</td>${ping(K.id)}<td>${KG.left ? 'LEFT' : 'IN COMMAND'}</td><td colspan="4" style="text-align:left;color:var(--dim)">no mech: watches from above${KG.s ? ` · ${Math.floor(KG.s.bud)} scrap` : ''}</td></tr>`;
  for (const [n, v, id] of rows) { const i = v.info || v; h += `<tr><td style="color:${paintCss(v.color)}"><i style="background:${paintCss(v.color)}"></i>${esc(n)}${id === NET.myId ? ' (you)' : ''}</td>${ping(id)}<td>${v.dead ? 'SCRAPPED' : v.down ? 'DOWN' : 'OK'}</td><td>${esc(partName('la', i.la))}</td><td>${esc(partName('ra', i.ra))}</td><td>${esc(partName('legs', i.legs))}</td><td>${esc(partName('core', i.core))}</td></tr>`; }
  h += '</table>'; const T = $('tab'); if (T._kh !== h) { T.innerHTML = h; T._kh = h; }
}
// the results: KING WINS or CREW SURVIVES, the King's numbers, the crew's awards and table
function kingOver(m) {
  const K = m.kg && typeof m.kg === 'object' ? m.kg : {}, num = v => Number.isFinite(+v) ? Math.round(+v) : 0, crewWin = !!m.win, mine = K.id && K.id === NET.myId, kn = esc(String(K.n || 'The King').slice(0, 14));
  $('otitle').textContent = crewWin ? 'CREW SURVIVES' : 'KING WINS'; $('otitle').style.color = crewWin ? 'var(--cy)' : KG_COL;
  stinger(mine ? (crewWin ? 'lose' : 'win') : crewWin ? 'win' : 'lose');
  $('osub').textContent = crewWin ? `The crew held out ${num(K.min)} minutes against ${String(K.n || 'the King').slice(0, 14)}.` + (K.left ? ' The King left halfway; the yard ran itself.' : '') : K.why === 'empty' ? 'The crew left the yard.' : K.left ? `The yard scrapped every crew mech at ${kgClock(num(K.t))}, after ${String(K.n || 'the King').slice(0, 14)} left.` : `${String(K.n || 'The King').slice(0, 14)} scrapped every crew mech at ${kgClock(num(K.t))}.`;
  const kc = `<div class="kgover"><div class="kt">${KGI.crown}<span>THE KING</span><b>${kn}${mine ? ' (you)' : ''}</b></div><div class="kk"><span><b>${num(K.drop)}</b>mechs dropped</span><span><b>${num(K.dmg)}</b>damage to the crew</span><span><b>${num(K.downs)}</b>downs caused</span><span><b>${num(K.spent)}</b>scrap spent</span></div></div>`;
  $('awards').innerHTML = (m.aw || []).map(a => `<div><b>${esc(a.title)}</b>${esc(a.who)}<br><small>${esc(a.what)}</small></div>`).join('');
  const rows = Array.isArray(m.rows) ? m.rows : [], ids = Array.isArray(m.ids) ? m.ids : [], infoOf = i => { const id = ids[i]; return id === NET.myId ? G.me : id && G.rv.get(id) ? G.rv.get(id).info : null; }, pc = i => { const I = infoOf(i); return I ? paintCss(I.color) : '#8a8f96'; };
  let mi = -1; rows.forEach((r, i) => { if (mi < 0 || num(r[1]) > num(rows[mi][1]) || (num(r[1]) === num(rows[mi][1]) && num(r[2]) > num(rows[mi][2]))) mi = i; });
  const mv = $('mvp'), show = mi >= 0 && (num(rows[mi][1]) > 0 || num(rows[mi][2]) > 0); mv.classList.toggle('hide', !show);
  if (show) { const r = rows[mi], I = infoOf(mi), snap = I ? mechSnap(I) : null; mv.style.setProperty('--pc', pc(mi)); mv.innerHTML = `${snap ? `<img class="snap" src="${snap}" alt="">` : '<i class="snap"></i>'}<div><div class="t">CREW MVP</div><div class="n" style="color:${pc(mi)}">${esc(r[0])}</div><div class="k"><span><b>${num(r[1])}</b>scraps</span><span><b>${num(r[2])}</b>damage</span><span><b>${num(r[3])}</b>thrown</span><span><b>${num(r[4])}</b>parts</span></div></div>`; }
  $('ostats').innerHTML = kc + `<table class="otab"><tr><th>Crew</th><th>Scraps</th><th>Damage</th><th>Thrown</th><th>Parts</th><th>Downs</th></tr>${rows.map((r, i) => `<tr class="${ids[i] === NET.myId ? 'me' : ''}" style="--pc:${pc(i)}"><td>${esc(r[0])}${ids[i] === NET.myId ? ' <small style="color:var(--dim)">(you)</small>' : ''}${i === mi && show ? '<span class="crown">MVP</span>' : ''}</td>${[1, 2, 3, 4, 5].map(k => `<td>${num(r[k])}</td>`).join('')}</tr>`).join('')}</table>`;
  $('over').classList.remove('hide');
}
function kingCleanup() {
  G.kingMode = false; G.kingId = null; KG.on = false; KG.s = null; KG.sel = -1; KG.left = false; KG.pts.clear(); KG.pinch = KG.drag = null;
  document.body.classList.remove('kingon'); const k = $('kg'); if (k) k.classList.add('hide');
  for (const R2 of KG.rings.values()) for (const o of R2.m) kgDispose(o); KG.rings.clear(); for (const o of KG.eRings) kgDispose(o); KG.eRings.length = 0; for (const o of KG.hz) kgDispose(o); KG.hz.length = 0;
  if (KG.ghost) { kgDispose(KG.ghost); KG.ghost = null; } for (const t of KG.tags.values()) t.remove(); KG.tags.clear(); $('tab')._kh = '';
}

// ===== the King's screen: a camera over the arena, his cards along the bottom =====
const KGI = {
  crown: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 18h18l1-11-6 4-4-7-4 7-6-4z" fill="currentColor"/><path d="M3 21h18" stroke="currentColor" stroke-width="2"/></svg>',
  scrap: 'M3 13h5v5H3zM9.5 7h5v5h-5zM16 13h5v5h-5zM5.5 18v3M12 12v3M18.5 18v3', gunner: 'M8 3h8v6H8zM5 9h14v7H5zM8 16v5M16 16v5M2 11h3M19 11h3', lancer: 'M3 21L19 5M14 3h7v7M5 13l6 6',
  bruiser: 'M5 3h14v11H5zM2 14h20v3H2zM7 17v4M17 17v4M9 7h6', drones: 'M12 10v4M10 12h4M5 5l5 5M19 5l-5 5M5 19l5-5M19 19l-5-5M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4z', mortar: 'M3 21h9l2-6H6zM9 15C10 7 17 4 21 9M18 6l3 3-3 2',
  boss: 'M12 2l8 4v7c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.5 11h2.5M13 11h2.5M9 16h6', strike: 'M12 7a7 7 0 1 0 .01 0zM12 12.5v1M12 1v6M9 4l3 3 3-3', cars: 'M3 16h18v4H3zM6 16l2-4h8l2 4M7 20v2M17 20v2M12 2v6M9 5l3 3 3-3',
  hazard: 'M12 3L22 20H2zM12 9v5M12 17v1', blackout: 'M20 14A8 8 0 1 1 10 4a6 6 0 0 0 10 10z', elite: 'M12 2l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z',
};
const kgIcon = k => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="${KGI[k]}"/></svg>`;
function kgBuildUi() {
  if ($('kg')) return;
  const d = document.createElement('div'); d.id = 'kg'; d.className = 'hide';
  d.innerHTML = `<div id="kgtags"></div><div id="kgret" class="hide"></div>
<div id="kgcrew"></div>
<div id="kgclk"><small>CREW SURVIVES IN</small><b>20:00</b><em></em></div>
<div id="kgside"><canvas id="kgmap" width="200" height="200" aria-label="Map: tap to look there"></canvas><div class="kgbt"><button id="kgbCrew">CREW</button><button id="kgbMenu" aria-label="Menu">${typeof IC === 'object' && IC.menu ? IC.menu : 'MENU'}</button></div></div>
<div id="kgtoast"></div>
<div id="kgbot"><div id="kgtip"></div><div id="kgbar"><div id="kgbud"><small>SCRAP</small><b id="kgbn">0</b><span id="kgbr"></span><i class="bb"><u id="kgbf"></u></i><span id="kgcap"></span></div>
<button id="kgel" class="kc"><kbd>E</kbd>${kgIcon('elite')}<b>Elite</b><span class="co"><i class="nd">next drop </i>×${KG_EL}</span></button>
<div id="kgcards">${KCARDS.map((C, i) => `<button class="kc" data-i="${i}" title="${esc(C.n)}: ${esc(C.tip)}"><kbd>${C.k}</kbd>${kgIcon(C.id)}<b>${esc(C.n)}</b><span class="co">${C.cost}</span><i class="sw"></i><em class="cdn"></em></button>`).join('')}</div></div></div>`;
  $('hud').insertBefore(d, $('pause'));
  $('kgcards').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) kgPick(+b.dataset.i); });
  $('kgel').onclick = () => kgElite();
  $('kgbMenu').onclick = () => kgPause(true);
  $('kgbCrew').onclick = () => { const T = $('tab'), open = T.classList.contains('hide'); if (open) kingCrewTable(); T.classList.toggle('hide', !open); };
  const mp = $('kgmap'), mapGo = e => { const r = mp.getBoundingClientRect(), s = (r.width / 2 - 6) / ARENA; KG.cam.tx = clamp((e.clientX - r.left - r.width / 2) / s, -ARENA, ARENA); KG.cam.tz = clamp((e.clientY - r.top - r.height / 2) / s, -ARENA, ARENA); };
  mp.addEventListener('pointerdown', e => { if (!kingIs()) return; e.preventDefault(); mapGo(e); KG.mapDrag = e.pointerId; try { mp.setPointerCapture(e.pointerId); } catch (er) { } });
  mp.addEventListener('pointermove', e => { if (KG.mapDrag === e.pointerId) mapGo(e); });
  mp.addEventListener('pointerup', () => { KG.mapDrag = null; }); mp.addEventListener('pointercancel', () => { KG.mapDrag = null; });
}
function kingViewOn() {
  KG.on = true; G.me = null; kgBuildUi(); document.body.classList.add('kingon'); $('kg').classList.remove('hide'); $('boot').classList.add('hide'); $('tab').classList.add('hide');
  for (const s of ['la', 'ra']) if (G.fpArms[s]) G.fpArms[s].visible = false; if (TRK.m) { R.cam.remove(TRK.m); TRK.m = null; }
  if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) { }
  const [cx, cz] = kgCrewMid(); KG.cam = { x: cx, z: cz, tx: cx, tz: cz, d: kgZmax() * 0.6, td: kgZmax() * 0.6 }; KG.sel = -1; KG.sig = {}; KG.hov = null; KG.keys = {}; KG.pad.x = KG.pad.y = KG.pad.z = 0;
  R.cam.fov = 50; R.cam.updateProjectionMatrix(); kgCam(0);
}
const kgZmax = () => ARENA * 1.9, kgZmin = () => 26;
function kgCrewMid() { let x = 0, z = 0, n = 0; for (const v of G.rv.values()) if (!v.dead) { x += v.tx; z += v.tz; n++; } return n ? [x / n, z / n] : [MAP.spawn[0], MAP.spawn[1]]; }
// the camera: hangs over the target at a steep tilt, north up
function kgCam(dt) {
  const C = KG.cam, k = dt ? Math.min(1, dt * 9) : 1;
  C.td = clamp(C.td, kgZmin(), kgZmax()); const lim = Math.max(8, ARENA * 0.95 - C.td * 0.33); C.tx = clamp(C.tx, -lim, lim); C.tz = clamp(C.tz, -lim, lim);
  C.x += (C.tx - C.x) * k; C.z += (C.tz - C.z) * k; C.d += (C.td - C.d) * k;
  R.cam.rotation.order = 'YXZ'; R.cam.rotation.set(-KG_PITCH, 0, 0); R.cam.position.set(C.x, C.d * Math.sin(KG_PITCH), C.z + C.d * Math.cos(KG_PITCH));
  if (R.cam.fov !== 50) { R.cam.fov = 50; R.cam.updateProjectionMatrix(); }
}
// a point on the screen to the ground (the y = 0 plane)
const KGV = new THREE.Vector3(), KGRAY = new THREE.Raycaster(), KGP = new THREE.Vector2();
function kgGround(sx, sy) {
  KGP.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1); R.cam.updateMatrixWorld(); KGRAY.setFromCamera(KGP, R.cam);
  const o = KGRAY.ray.origin, d = KGRAY.ray.direction; if (d.y > -0.01) return null;
  // march down the ray from 30 m up to the ground plane: the first spot where it meets a roof, a stack or the press is under the pointer
  const ta = Math.max(0, (30 - o.y) / d.y), tb = -o.y / d.y, n = 48;
  for (let i = 0; i <= n; i++) { const t = ta + (tb - ta) * i / n, x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y <= groundAt(x, z, y) + 0.01) return [x, z]; }
  return [o.x + d.x * tb, o.z + d.z * tb];
}
const kgMpp = () => 2 * KG.cam.d * Math.tan(25 * Math.PI / 180) / innerHeight; // meters a pixel at the target
// pick a card (a card that needs no spot goes at once); the same card again puts it away
function kgPick(i) {
  if (!kingIs() || i < 0 || i >= KCARDS.length) return; audioInit(); const C = KCARDS[i];
  if (C.now) { kgSend(C, 0, 0); return; }
  KG.sel = KG.sel === i ? -1 : i; uiSnd('click'); KG.sig.tip = '';
}
function kgSend(C, x, z) { toHost({ t: 'kgcard', c: C.id, x: +(+x).toFixed(1), z: +(+z).toFixed(1) }); }
function kgElite() { if (!kingIs()) return; toHost({ t: 'kgel', v: KG.s && KG.s.el ? 0 : 1 }); if (KG.s) KG.s.el = !KG.s.el; uiSnd('click'); }
function kgPlace(x, z) {
  const C = KCARDS[KG.sel]; if (!C) return;
  const why = kgWhyHere(C, x, z); if (why) { kgToast(why, 1); uiSnd('unready', 0.7); return; }
  kgSend(C, x, z); uiSnd('ready', 0.8); if (!KG.keys.ShiftLeft && !KG.keys.ShiftRight) KG.sel = -1;
}
// what the King's own screen can tell before asking the host: cooldown, scrap, the spot
function kgWhyHere(C, x, z) {
  const S = KG.s, i = KCARDS.indexOf(C); if (!S) return 'Waiting for the host';
  if (G.wstate === 'pre') return 'The yard opens in a moment';
  if (S.cd[i] > 0) return `${C.n} is recharging (${Math.ceil(S.cd[i])} s)`;
  if (C.lock && S.lock > 0) return `${C.n} unlocks in ${kgClock(S.lock)}`;
  if (S.bud + 1e-6 < kgCost(C, C.el && S.el)) return `Not enough scrap (${kgCost(C, C.el && S.el)} needed)`;
  if (C.id === 'hazard') { const h = kgHazAt(x, z); return !h ? 'Pick a hazard: its console, the press, the pit, or a spot under the crane' : kgHazWhy(h); }
  return kgSpotWhy(C, x, z, kgCrewPts());
}
function kgToast(t, bad) { const e = $('kgtoast'); if (!e) return; e.textContent = t; e.className = 'on' + (bad ? ' bad' : ''); KG.toastT = 2.2; }
function kgPause(on) { const p = $('pause'); if (on) { p.classList.remove('hide'); $('pmsg').textContent = 'The match keeps running. Your units keep fighting.'; } else p.classList.add('hide'); }
// ----- per frame on the King's screen (from frame, just before the render) -----
function kingFrame(dt) {
  if (!kingIs()) return;
  const C = KG.cam, K = KG.keys, sp = C.td * 1.1 * dt, P = KG.pad;
  const kx = (K.KeyD || K.ArrowRight ? 1 : 0) - (K.KeyA || K.ArrowLeft ? 1 : 0) + P.x, kz = (K.KeyS || K.ArrowDown ? 1 : 0) - (K.KeyW || K.ArrowUp ? 1 : 0) + P.y;
  if (!pauseShown()) { C.tx += kx * sp; C.tz += kz * sp; C.td *= Math.pow(1.9, P.z * dt * 1.6) * Math.pow(1.9, ((K.KeyQ ? 1 : 0) - (K.KeyR ? 1 : 0)) * dt); }
  kgCam(dt);
  // fog pushed back by the height we look from (put back after the render in kingAfter)
  const f = R.scene && R.scene.fog; if (f) { const a = C.d * 0.95; KG.fog = [f, a]; f.near += a; f.far += a * 1.15; }
  // where a card would go: under the pointer, or the middle of the screen with a pad
  const sel = KCARDS[KG.sel] || null, padAim = PAD.act; $('kgret').classList.toggle('hide', !padAim);
  let spot = null; if (padAim) spot = kgGround(innerWidth / 2, innerHeight / 2); else if (KG.onCv && KG.mx >= 0) spot = kgGround(KG.mx, KG.my);
  KG.hov = spot && sel ? { x: spot[0], z: spot[1], why: kgWhyHere(sel, spot[0], spot[1]) } : null;
  kgGhost(sel); kgRings(sel); kgTags();
  if ((KG.toastT -= dt) <= 0 && KG.toastT > -1) { KG.toastT = -2; $('kgtoast').className = ''; }
  if ((KG.hudT -= dt) <= 0) { KG.hudT = 0.1; kgHud(sel); }
  if ((KG.mapT -= dt) <= 0) { KG.mapT = 0.1; kgMap(); }
}
function kingAfter() { if (KG.fog) { const [f, a] = KG.fog; f.near -= a; f.far -= a * 1.15; KG.fog = null; } }
// ----- 3D marks: the ghost ring, a ring under every crew mech (and their 16 m no-drop zone while a unit card is up), the hazards while the hazard card is up, a dot under each enemy -----
function kgMat(col, op, dt) { return new THREE.MeshBasicMaterial({ color: lin(col), transparent: true, opacity: op, depthWrite: false, depthTest: !!dt, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }); }
function kgMesh(geo, col, op, dt) { const m = new THREE.Mesh(geo, kgMat(col, op, dt)); m.rotation.x = -Math.PI / 2; m.raycast = () => { }; m.renderOrder = 5; return m; }
function kgFlat(geo, col, op, dt) { const m = kgMesh(geo, col, op, dt); R.scene.add(m); return m; }
function kgDispose(o) { if (!o) return; if (o.parent) o.parent.remove(o); o.traverse(q => { if (q.isMesh) { q.geometry.dispose(); q.material.dispose(); } }); }
const KG_RING = () => new THREE.RingGeometry(0.86, 1, 48), KG_DISC = () => new THREE.CircleGeometry(1, 40);
function kgGhost(sel) {
  if (!KG.ghost) { const g = new THREE.Group(), a = kgMesh(KG_RING(), 0x6ff6ff, 0.95), b = kgMesh(KG_DISC(), 0x6ff6ff, 0.16); g.add(a, b); g.userData = { a, b }; R.scene.add(g); KG.ghost = g; }
  const g = KG.ghost, h = KG.hov; g.visible = !!(sel && h); if (!g.visible) return;
  let x = h.x, z = h.z, r = sel.r || 3;
  if (sel.id === 'hazard') { const hz = kgHazAt(x, z); if (hz && hz.k !== 'crane') { const c = CONSOLES[hz.i]; if (hz.k === 'comp' && inCompactor(x, z, 4)) { x = HZ.comp.x; z = HZ.comp.z; r = HZ.comp.w * 0.75; } else if (hz.k === 'pit' && inPit(x, z, 4)) { const q = HZ.pit.rs.reduce((b, q) => Math.hypot(q[0] - h.x, q[1] - h.z) < Math.hypot(b[0] - h.x, b[1] - h.z) ? q : b); x = q[0]; z = q[1]; r = Math.max(q[2], q[3]) * 0.6; } else { x = c.x; z = c.z; } } }
  const col = h.why ? 0xff3b2f : sel.u ? 0xc86bff : sel.id === 'strike' ? 0xff6a2b : 0x6ff6ff, y = groundAt(x, z, 40) + 0.15;
  g.position.set(x, y, z); g.scale.setScalar(r); g.userData.a.material.color.copy(lin(col)); g.userData.b.material.color.copy(lin(col)); g.userData.b.material.opacity = 0.12 + 0.06 * Math.sin(G.t * 6);
}
function kgRings(sel) {
  const zk = Math.max(1, KG.cam.d / 70), seen = new Set();
  for (const v of G.rv.values()) {
    seen.add(v.id); let R2 = KG.rings.get(v.id);
    if (!R2) { R2 = { m: [kgFlat(KG_RING(), 0x6ff6ff, 0.9), kgFlat(KG_RING(), 0xff3b2f, 0.35), kgFlat(KG_DISC(), 0xff3b2f, 0.05)] }; KG.rings.set(v.id, R2); }
    const [hl, ex, ed] = R2.m, y = v.y + 0.2, col = v.dead ? 0x777777 : v.down ? 0xff3b2f : 0x6ff6ff;
    hl.position.set(v.x, y, v.z); hl.scale.setScalar(2.4 * zk * (v.down ? 1 + 0.15 * Math.sin(G.t * 8) : 1)); hl.material.color.copy(lin(col));
    const zone = !!(sel && sel.u) && !v.dead; ex.visible = ed.visible = zone; if (zone) { ex.position.set(v.x, y + 0.02, v.z); ed.position.set(v.x, y + 0.01, v.z); ex.scale.setScalar(KG_SAFE); ed.scale.setScalar(KG_SAFE); }
  }
  for (const [id, R2] of KG.rings) if (!seen.has(id)) { for (const o of R2.m) kgDispose(o); KG.rings.delete(id); }
  // a dot under every enemy (the King's own units), sized for the zoom; elites in their color
  let i = 0; for (const E of G.ev.values()) {
    let m = KG.eRings[i]; if (!m) { m = kgFlat(KG_DISC(), 0xff5a3a, 0.5, 1); KG.eRings[i] = m; } i++;
    m.visible = true; m.position.set(E.x, E.y + 0.12, E.z); m.scale.setScalar(Math.max(1.4, 1.1 * E.s) * Math.max(1, KG.cam.d / 90));
    const el = elNames((E.el | 0) & 31)[0]; m.material.color.copy(lin(el ? el.col : 0xff5a3a));
  }
  for (; i < KG.eRings.length; i++) KG.eRings[i].visible = false;
  // the hazard card: a ring on every console, green when ready
  const hzOn = !!(sel && sel.id === 'hazard');
  if (hzOn && !KG.hz.length) for (let j = 0; j < CONSOLES.length; j++) KG.hz.push(kgFlat(KG_RING(), 0x7dff6a, 0.85));
  KG.hz.forEach((m, j) => { const c = CONSOLES[j]; m.visible = hzOn && !!c; if (!m.visible) return; const ok = c.cd <= 0 && !consoleBusy(c); m.position.set(c.x, groundAt(c.x, c.z, 20) + 0.2, c.z); m.scale.setScalar(4 * (1 + 0.08 * Math.sin(G.t * 5 + j))); m.material.color.copy(lin(ok ? 0x7dff6a : 0x777777)); });
}
// name and armor over every crew mech
function kgTags() {
  const box = $('kgtags'), v3 = KGV, w = innerWidth, h = innerHeight, seen = new Set();
  for (const v of G.rv.values()) {
    seen.add(v.id); let t = KG.tags.get(v.id); if (!t) { t = document.createElement('div'); t.className = 'kgtag'; box.appendChild(t); KG.tags.set(v.id, t); }
    v3.set(v.x, v.y + 6.5, v.z).project(R.cam); const show = v3.z < 1 && Math.abs(v3.x) < 1.05 && Math.abs(v3.y) < 1.05; t.style.display = show ? '' : 'none'; if (!show) continue;
    t.style.transform = `translate(${((v3.x + 1) / 2 * w).toFixed(0)}px,${((1 - v3.y) / 2 * h).toFixed(0)}px) translate(-50%,-100%)`;
    const hp = clamp(v.hpf === undefined ? 1 : +v.hpf, 0, 1), st = v.dead ? 'SCRAPPED' : v.down ? 'DOWN' : '', s = `<span style="color:${paintCss(v.color)}">${esc(v.name)}</span>${st ? `<em>${st}</em>` : `<u><s style="width:${(hp * 100).toFixed(0)}%;background:${hp > 0.6 ? '#3fd6c8' : hp > 0.3 ? '#ffc21a' : '#ff3b2f'}"></s></u>`}`;
    if (t._h !== s) { t.innerHTML = s; t._h = s; t.classList.toggle('dn', !!st); }
  }
  for (const [id, t] of KG.tags) if (!seen.has(id)) { t.remove(); KG.tags.delete(id); }
}
// the King's HUD, ten times a second: budget, cards, clock, crew, the line of help
function kgHud(sel) {
  const S = KG.s || { bud: 0, rate: 0, cd: KCARDS.map(() => 0), el: false, used: 0, cap: 0, lock: 0, dir: false, drop: 0 }, set = (id, v, html) => { if (KG.sig[id] === v) return; KG.sig[id] = v; const e = $(id); if (html) e.innerHTML = v; else e.textContent = v; };
  set('kgbn', String(Math.floor(S.bud))); set('kgbr', `+${S.rate.toFixed(1)}/s`); $('kgbf').style.width = (S.bud / KG_MAX * 100).toFixed(1) + '%';
  set('kgcap', `UNITS ${S.used.toFixed(S.used % 1 ? 1 : 0)} / ${Math.floor(S.cap + 1)}`);
  const el = $('kgel'); el.classList.toggle('on', S.el);
  KCARDS.forEach((C, i) => {
    const b = $('kgcards').children[i], cd = S.cd[i] || 0, cost = kgCost(C, C.el && S.el), lock = C.lock && S.lock > 0, poor = S.bud + 1e-6 < cost, cls = 'kc' + (KG.sel === i ? ' sel' : '') + (cd > 0 || lock ? ' cd' : '') + (poor ? ' poor' : '') + (C.el && S.el ? ' elite' : '') + (lock ? ' lock' : '');
    if (b.className !== cls) b.className = cls;
    const co = b.querySelector('.co'), ct = String(cost); if (co.textContent !== ct) co.textContent = ct;
    b.querySelector('.sw').style.setProperty('--p', cd > 0 ? (cd / C.cd * 100).toFixed(1) + '%' : '0%');
    const cn = b.querySelector('.cdn'), cv = lock ? kgClock(S.lock) : cd > 0 ? String(Math.ceil(cd)) : ''; if (cn.textContent !== cv) cn.textContent = cv;
  });
  const pre = G.wstate === 'pre', ck = $('kgclk'), clk = `<small>${pre ? 'THE YARD OPENS IN' : 'CREW SURVIVES IN'}</small><b>${pre ? Math.max(0, Math.ceil(G.wtimer - (G.vsMin || 20) * 60 + KG_PRE)) + 's' : kgClock(G.wtimer)}</b><em>${S.dir || KG.left ? 'AUTO: the director plays' : `Threat ${G.wave | 0} · ${S.drop | 0} dropped`}</em>`;
  set('kgclk', clk, 1); ck.classList.toggle('lo', G.wtimer < 60 && !pre);
  const crew = [...G.rv.values()], up = crew.filter(v => !v.down).length;
  set('kgcrew', `<div class="h">CREW <b>${up}</b> / ${crew.length} standing</div>` + crew.map(v => { const hp = clamp(v.hpf === undefined ? 1 : +v.hpf, 0, 1); return `<div class="r${v.down ? ' dn' : ''}"><i style="background:${paintCss(v.color)}"></i><span>${esc(v.name)}</span>${v.dead ? '<em>SCRAPPED</em>' : v.down ? '<em>DOWN</em>' : `<u><s style="width:${(hp * 100).toFixed(0)}%"></s></u>`}</div>`; }).join(''), 1);
  const k = PAD.act ? 'pad' : TOUCH.act ? 'touch' : 'kb', h = KG.hov;
  let tip = '';
  if (sel) { const what = sel.u ? `drop ${sel.cnt ? 'the ' + sel.n : 'a ' + sel.n}` : sel.id === 'strike' ? 'call the strike' : sel.id === 'cars' ? 'rain cars' : 'set it off'; tip = (h && h.why ? `<b class="bad">${esc(h.why)}</b> · ` : '') + (k === 'pad' ? `${padGlyph('A')} ${what} at the middle · ${padGlyph('B')} cancel` : k === 'touch' ? `Tap the ground to ${what} · tap the card again to cancel` : `Click the ground to ${what} · right-click or <kbd>Esc</kbd> to cancel · hold <kbd>Shift</kbd> to keep the card`) + (sel.id === 'hazard' ? ' · green rings: ready consoles' : sel.u ? ` · not within ${KG_SAFE} m of the crew (red rings)` : ''); }
  else tip = k === 'pad' ? `${padGlyph('LB')} ${padGlyph('RB')} pick a card · left stick pan · ${padGlyph('LT')} ${padGlyph('RT')} zoom · ${padGlyph('Y')} elite · ${padGlyph('X')} find the crew` : k === 'touch' ? 'Tap a card, then the ground · drag to pan · pinch to zoom' : 'Pick a card <kbd>1</kbd>-<kbd>0</kbd>, then click the ground · <kbd>WASD</kbd> or drag to pan · wheel to zoom · <kbd>Space</kbd> find the crew';
  set('kgtip', tip, 1);
  document.body.classList.toggle('kgpad', k === 'pad');
}
// the whole map in a corner: crew, enemies, hazards, and the part the camera sees
function kgMap() {
  const c = $('kgmap'); if (!c) return; const x = c.getContext('2d'), W = c.width, s = (W / 2 - 6) / ARENA, at = (wx, wz) => [wx * s, wz * s];
  x.clearRect(0, 0, W, W); x.save(); x.translate(W / 2, W / 2);
  x.fillStyle = 'rgba(12,14,16,.82)'; x.fillRect(-W / 2, -W / 2, W, W); x.strokeStyle = 'rgba(111,246,255,.35)'; x.lineWidth = 1.5; x.strokeRect(-ARENA * s, -ARENA * s, ARENA * 2 * s, ARENA * 2 * s);
  try { worldRadar(x, { x: 0, z: 0, yaw: 0 }, s, W); } catch (e) { }
  const ec = ecss(); for (const E of G.ev.values()) { const [px, pz] = at(E.x, E.z); x.fillStyle = ec; x.beginPath(); x.arc(px, pz, E.s > 2 ? 4.5 : 2.6, 0, 7); x.fill(); }
  for (const v of G.rv.values()) { const [px, pz] = at(v.x, v.z); x.fillStyle = v.dead ? '#777' : v.down ? '#ff3b2f' : '#6ff6ff'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.arc(px, pz, 4.5, 0, 7); x.fill(); x.stroke(); }
  // the camera's footprint on the ground
  const q = [[0, 0], [innerWidth, 0], [innerWidth, innerHeight], [0, innerHeight]].map(([a, b]) => kgGround(a, b) || kgGround(a, Math.max(b, innerHeight * 0.3)));
  if (q.every(Boolean)) { x.strokeStyle = 'rgba(255,255,255,.85)'; x.lineWidth = 1.5; x.beginPath(); q.forEach(([gx, gz], i) => { const [px, pz] = at(clamp(gx, -ARENA, ARENA), clamp(gz, -ARENA, ARENA)); if (i) x.lineTo(px, pz); else x.moveTo(px, pz); }); x.closePath(); x.stroke(); }
  if (KG.hov) { const [px, pz] = at(KG.hov.x, KG.hov.z); x.strokeStyle = KG.hov.why ? '#ff3b2f' : KG_COL; x.lineWidth = 2; x.beginPath(); x.arc(px, pz, 5, 0, 7); x.stroke(); }
  x.restore();
}
function kgFind() { const vs = [...G.rv.values()].filter(v => !v.dead); if (!vs.length) return; const v = vs[KG.crewI++ % vs.length]; KG.cam.tx = v.x; KG.cam.tz = v.z; KG.cam.td = Math.min(KG.cam.td, 70); }
// ----- input: keys, mouse and touch on the canvas, the pad -----
function kgKey(e, down) {
  if (!kingIs() || (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) return;
  KG.keys[e.code] = down; if (!down) return; if (e.repeat) return;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
  audioInit();
  if (e.code === 'Escape') { if (pauseShown()) kgPause(false); else if (KG.sel >= 0) KG.sel = -1; else kgPause(true); return; }
  if (pauseShown()) return;
  const i = KCARDS.findIndex(C => C.k === e.key.toUpperCase() || ('Digit' + C.k === e.code) || ('Key' + C.k === e.code)); if (i >= 0) return kgPick(i);
  if (e.code === 'KeyE') return kgElite();
  if (e.code === 'Space') return kgFind();
  if (e.code === 'KeyF') return toggleFull();
  if (e.code === 'Tab') { kingCrewTable(); $('tab').classList.remove('hide'); }
}
addEventListener('keydown', e => kgKey(e, true)); addEventListener('keyup', e => kgKey(e, false));
addEventListener('blur', () => { KG.keys = {}; });
// the pad, from padGame when there is no mech: left stick pans, right stick pans finely, triggers zoom, bumpers pick a card, A places it in the middle, B cancels, Y elite, X finds the crew, View the crew list
function kingPad(gp, b, dn, dt) {
  if (!kingIs()) return; const P = KG.pad;
  const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0, 0.15, 1.4), [rx, ry] = stick(gp.axes[2] || 0, gp.axes[3] || 0, 0.15, 1.6);
  P.x = lx + rx * 0.4; P.y = ly + ry * 0.4;
  const lt = gp.buttons[PB.LT] ? gp.buttons[PB.LT].value : 0, rt = gp.buttons[PB.RT] ? gp.buttons[PB.RT].value : 0; P.z = lt - rt;
  if (dn(PB.RB) || dn(PB.LB)) { const n = KCARDS.length, d = dn(PB.RB) ? 1 : -1; let i = KG.sel; do { i += d; if (i >= n) i = -1; if (i < -1) i = n - 1; } while (i >= 0 && KCARDS[i].now); KG.sel = i; uiSnd('click'); }
  if (dn(PB.A)) { const C = KCARDS[KG.sel]; if (C) { const g = kgGround(innerWidth / 2, innerHeight / 2); if (g) kgPlace(g[0], g[1]); } }
  if (dn(PB.B)) KG.sel = -1;
  if (dn(PB.Y)) kgElite();
  if (dn(PB.X)) kgFind();
  if (dn(PB.UP)) kgPick(KCARDS.findIndex(C => C.now)); // the d-pad up plays the Blackout
  const T = $('tab'); if (b(PB.VIEW)) { if (T.classList.contains('hide')) { kingCrewTable(); T.classList.remove('hide'); } } else if (PAD.prev[PB.VIEW]) T.classList.add('hide');
}
// where the King's ears are: the middle of his view (audio.js pans and fades by it)
function kingEar() { return KG.on && G.mode === 'game' ? { x: KG.cam.x, z: KG.cam.z, yaw: 0 } : null; }

const KG_CSS = `
body.kingon #glass,body.kingon #frame,body.kingon #xh,body.kingon #hit,body.kingon #compass,body.kingon #dash,body.kingon #help,body.kingon #ammo,body.kingon #prompt,body.kingon #tctl,body.kingon #steam,body.kingon #vign,body.kingon #od,body.kingon #supfx,body.kingon #hdir,body.kingon #vshield,body.kingon #downed,body.kingon #boot,body.kingon #top,body.kingon #kc,body.kingon #tags,body.kingon #dnums,body.kingon #tut,body.kingon #qwheel,body.kingon #boss{display:none!important}
body.kingon canvas#cv{touch-action:none;cursor:crosshair}
body.kingon #feed{top:auto;bottom:calc(132px*var(--kk,1));right:12px;width:min(360px,34vw)}
body.kingon #banner{top:20%}
#kg{position:absolute;inset:0;pointer-events:none;--kk:1;font-family:"Chakra Petch",system-ui,sans-serif}
#kg button,#kgmap{pointer-events:auto}
#kgtags{position:absolute;inset:0;overflow:hidden}
.kgtag{position:absolute;left:0;top:0;text-align:center;font-size:13px;font-weight:700;text-shadow:0 1px 3px #000,0 0 6px #000;white-space:nowrap;line-height:1.1}
.kgtag u{display:block;width:54px;height:5px;margin:3px auto 0;background:#000b;border:1px solid #0009;border-radius:3px;overflow:hidden}.kgtag s{display:block;height:100%}
.kgtag em{display:block;font-style:normal;font-size:11px;color:#ff5a4a;letter-spacing:.08em}
#kgret{position:absolute;left:50%;top:50%;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 2px #0008}
#kgret::after{content:"";position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;background:#fff;border-radius:50%}
#kgcrew{position:absolute;left:12px;top:12px;min-width:200px;max-width:min(260px,30vw);background:#0b0c0ee0;border:1px solid #6ff6ff33;border-left:3px solid var(--cy);border-radius:8px;padding:7px 10px;font-size:13px}
#kgcrew .h{font-size:11px;letter-spacing:.14em;color:var(--dim);margin-bottom:3px}#kgcrew .h b{color:var(--cy);font-size:13px}
#kgcrew .r{display:flex;align-items:center;gap:7px;padding:2px 0}#kgcrew .r i{width:9px;height:9px;border-radius:50%;flex:none}#kgcrew .r span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#kgcrew .r u{width:62px;height:6px;background:#000;border-radius:3px;overflow:hidden;flex:none}#kgcrew .r s{display:block;height:100%;background:#3fd6c8}
#kgcrew .r em{font-style:normal;font-size:11px;color:#ff5a4a;letter-spacing:.08em}#kgcrew .r.dn span{color:#998}
#kgclk{position:absolute;left:50%;top:10px;transform:translateX(-50%);text-align:center;background:linear-gradient(90deg,#0000,#000c 18%,#000c 82%,#0000);padding:4px 48px 6px;text-shadow:0 2px 4px #000}
#kgclk small{display:block;font-size:11px;letter-spacing:.22em;color:${KG_COL}}#kgclk b{display:block;font-family:"Russo One",system-ui;font-weight:400;font-size:34px;line-height:1.05;color:#fff;letter-spacing:.04em}#kgclk em{display:block;font-style:normal;font-size:12px;color:var(--dim)}
#kgclk.lo b{color:#ff5a3a}
#kgside{position:absolute;right:12px;top:12px;width:calc(176px*var(--kk,1))}
#kgmap{display:block;width:100%;aspect-ratio:1;border-radius:8px;border:1px solid #6ff6ff44;box-shadow:0 4px 14px #0008;cursor:pointer;touch-action:none}
.kgbt{display:flex;gap:6px;margin-top:6px;justify-content:flex-end}.kgbt button{background:#0b0c0ee0;color:#ddd;border:1px solid #ffffff2a;border-radius:6px;padding:4px 10px;font-size:12px;letter-spacing:.1em;display:flex;align-items:center;min-height:30px}
.kgbt svg{width:18px;height:18px}
#kgtoast{position:absolute;left:50%;bottom:calc(150px*var(--kk,1));transform:translateX(-50%);background:#000d;border:1px solid #fff3;color:#fff;padding:6px 14px;border-radius:6px;font-size:14px;opacity:0;transition:opacity .2s;white-space:nowrap}
#kgtoast.on{opacity:1}#kgtoast.bad{border-color:#ff3b2f;color:#ffb3ad}
#kgbot{position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;padding:0 8px 8px;background:linear-gradient(#0000,#000a 40%)}
#kgtip{font-size:13px;color:#e8e2d8;text-shadow:0 1px 3px #000;margin-bottom:5px;text-align:center;max-width:96vw}#kgtip .bad{color:#ff7a6a}
#kgtip kbd,#kg kbd{font:inherit;font-size:11px;background:#2a2d31;border:1px solid #555;border-bottom-width:2px;border-radius:4px;padding:0 4px;color:#fff}
#kgbar{display:flex;align-items:stretch;gap:6px;max-width:100%}
#kgbud{display:grid;grid-template-columns:auto auto;grid-template-rows:auto auto auto auto;align-content:center;column-gap:6px;min-width:calc(112px*var(--kk,1));background:#0b0c0ef0;border:1px solid #ffc21a55;border-radius:8px;padding:4px 10px}
#kgbud small{grid-column:1/-1;font-size:10px;letter-spacing:.22em;color:var(--hz)}#kgbud b{font-family:"Russo One",system-ui;font-weight:400;font-size:calc(30px*var(--kk,1));line-height:1;color:#fff}
#kgbud #kgbr{align-self:end;font-size:12px;color:var(--ok)}#kgbud .bb{grid-column:1/-1;display:block;height:4px;background:#000;border-radius:2px;margin:3px 0;overflow:hidden}#kgbud .bb u{display:block;height:100%;background:var(--hz)}
#kgbud #kgcap{grid-column:1/-1;font-size:10px;letter-spacing:.1em;color:var(--dim)}
#kgcards{display:flex;gap:5px}
#kg .kc{position:relative;width:calc(72px*var(--kk,1));height:calc(84px*var(--kk,1));background:linear-gradient(#24272c,#15171a);color:#eee;border:1px solid #ffffff22;border-radius:8px;padding:4px 3px 3px;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:1px;overflow:hidden;box-shadow:0 2px 6px #0008}
#kg .kc kbd{position:absolute;left:3px;top:3px;font-size:10px;padding:0 3px}
#kg .kc .ic{width:calc(26px*var(--kk,1));height:calc(26px*var(--kk,1));margin-top:calc(6px*var(--kk,1));color:#d9c6ff}
#kg .kc b{font-size:calc(11px*var(--kk,1));font-weight:700;line-height:1.05;text-align:center;letter-spacing:.01em}
#kg .kc .co{margin-top:auto;font-size:calc(12px*var(--kk,1));font-weight:700;color:var(--hz)}#kg .kc .co::before{content:"";display:inline-block;width:7px;height:7px;margin-right:3px;border:2px solid currentColor;border-radius:50%;vertical-align:0}
#kg .kc .sw{position:absolute;inset:0;background:conic-gradient(#000b var(--p,0%),#0000 0);pointer-events:none}
#kg .kc .cdn{position:absolute;left:0;right:0;top:calc(10px*var(--kk,1));height:calc(32px*var(--kk,1));display:flex;align-items:center;justify-content:center;font-style:normal;font-family:"Russo One",system-ui;font-size:calc(20px*var(--kk,1));color:#fff;text-shadow:0 2px 4px #000;pointer-events:none}
#kg .kc.sel{border-color:${KG_COL};box-shadow:0 0 0 2px ${KG_COL},0 0 18px ${KG_COL}88;transform:translateY(-4px)}
#kg .kc.poor .co{color:#ff5a4a}#kg .kc.poor .ic,#kg .kc.cd .ic{opacity:.45}
#kg .kc.lock .cdn{font-size:calc(14px*var(--kk,1))}#kg .kc.elite{border-color:#ffd24a99}
#kg #kgel{width:calc(64px*var(--kk,1))}#kg #kgel .ic{color:#888}#kg #kgel .co{font-size:10px;line-height:1.1;color:var(--dim);text-align:center}#kg #kgel .co::before{display:none}#kg #kgel .co i{font-style:normal}#kg #kgel.on{border-color:#ffd24a;box-shadow:0 0 0 2px #ffd24a,0 0 16px #ffd24a66}#kg #kgel.on .ic{color:#ffd24a}#kg #kgel.on .co{color:#ffd24a}
body.touchon #kg .kc kbd,body.touchon #kg #kgel kbd{display:none}
@media (max-width:1060px){#kg{--kk:.86}#kgclk b{font-size:28px}}
@media (max-width:900px),(max-height:560px){#kg{--kk:.74}#kgcrew{font-size:12px;min-width:160px;padding:5px 8px}#kgcrew .r u{width:44px}#kgclk{padding:2px 30px 4px}#kgclk b{font-size:24px}#kgclk em{font-size:11px}#kgtip{font-size:12px;margin-bottom:3px}#kg #kgel .co .nd{display:none}}
@media (max-height:430px){#kg{--kk:.68}#kgside{width:118px}.kgbt button{min-height:34px;padding:2px 8px}#kgcrew{max-width:190px}#kgcrew .r{padding:0}#kgclk small{font-size:10px}body.kingon #feed{width:min(300px,30vw);bottom:118px}#kg .kc b{font-size:8.5px;letter-spacing:-.02em}}
@media (max-width:640px){#kg .kc b{display:none}#kg .kc .ic{margin-top:calc(10px*var(--kk,1))}}
body.kgpad #kg .kc kbd{display:none}
#lking .kgk{display:flex;align-items:center;gap:10px;padding:8px 10px;background:#160f1c;border:1px solid ${KG_COL}66;border-left:3px solid ${KG_COL};border-radius:6px;margin:6px 0}
#lking .kgk .ic{width:28px;height:28px;color:#ffd24a;flex:none}#lking .kgk>div{flex:1;font-size:15px}#lking em{display:block;font-style:normal;font-size:11px;letter-spacing:.2em;color:${KG_COL}}#lking small{display:block;color:var(--dim);font-size:12px}#lking .no{color:var(--dim)}
#lking button{background:${KG_COL};color:#180c22;border:0;border-radius:6px;padding:8px 12px;font-weight:700}#lking button[disabled]{background:#333;color:#888}
#lking p{margin:0 0 6px;font-size:13px;color:var(--dim)}#lking .few{color:#ff7a6a}
#plist .kgbadge{font-size:10px;letter-spacing:.1em;color:#180c22;background:${KG_COL};border-radius:3px;padding:0 4px;font-style:normal}
#tab .kgt{background:${KG_COL}}
.kgover{display:flex;align-items:center;gap:16px;flex-wrap:wrap;background:#160f1c;border:1px solid ${KG_COL}55;border-left:4px solid ${KG_COL};border-radius:8px;padding:10px 14px;margin:0 0 12px}
.kgover .kt{display:flex;align-items:center;gap:8px}.kgover .kt .ic{width:26px;height:26px;color:#ffd24a}.kgover .kt span{font-size:11px;letter-spacing:.2em;color:${KG_COL}}.kgover .kt b{font-size:18px}
.kgover .kk{display:flex;gap:16px;flex-wrap:wrap}.kgover .kk span{font-size:12px;color:var(--dim)}.kgover .kk b{display:block;font-family:"Russo One",system-ui;font-weight:400;font-size:22px;color:#fff}
`;
(function kgWire() {
  const cv = $('cv'); if (!cv) return;
  const st = document.createElement('style'); st.id = 'kgcss'; st.textContent = KG_CSS; document.head.appendChild(st);
  const local = e => [e.clientX, e.clientY];
  cv.addEventListener('pointerdown', e => {
    if (!kingIs()) return; e.preventDefault(); audioInit(); try { cv.setPointerCapture(e.pointerId); } catch (er) { }
    KG.pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), b: e.button, touch: e.pointerType !== 'mouse', moved: false });
    KG.mx = e.clientX; KG.my = e.clientY; KG.onCv = true;
    if (KG.pts.size === 2) { const [a, b] = [...KG.pts.values()]; KG.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), td: KG.cam.td, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; for (const p of KG.pts.values()) p.moved = true; }
  });
  cv.addEventListener('pointermove', e => {
    if (!kingIs()) return; KG.mx = e.clientX; KG.my = e.clientY; KG.onCv = true;
    const p = KG.pts.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (Math.hypot(p.x - p.x0, p.y - p.y0) > (p.touch ? 12 : 6)) p.moved = true;
    if (KG.pinch && KG.pts.size >= 2) { const [a, b] = [...KG.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, m = kgMpp(); KG.cam.td = clamp(KG.pinch.td * KG.pinch.d / Math.max(20, d), kgZmin(), kgZmax()); KG.cam.tx -= (mx - KG.pinch.mx) * m; KG.cam.tz -= (my - KG.pinch.my) * m / Math.sin(KG_PITCH); KG.pinch.mx = mx; KG.pinch.my = my; return; }
    // drag to pan: the ground follows the pointer (left drag with no card up, right or middle drag always, one finger)
    if (p.moved && (p.touch || p.b !== 0 || KG.sel < 0 || KG.drag)) { KG.drag = true; const m = kgMpp(); KG.cam.tx -= dx * m; KG.cam.tz -= dy * m / Math.sin(KG_PITCH); KG.cam.x = KG.cam.tx; KG.cam.z = KG.cam.tz; }
  });
  const up = e => {
    const p = KG.pts.get(e.pointerId); KG.pts.delete(e.pointerId); if (KG.pts.size < 2) KG.pinch = null; if (!p || !kingIs()) { if (!KG.pts.size) KG.drag = null; return; }
    const tap = !p.moved && performance.now() - p.t < (p.touch ? 450 : 900) && e.type === 'pointerup';
    if (!KG.pts.size) KG.drag = null;
    if (!tap) return;
    if (p.b === 2) { KG.sel = -1; return; }
    if (KG.sel >= 0) { const g = kgGround(e.clientX, e.clientY); if (g) kgPlace(g[0], g[1]); }
    if (p.touch) KG.onCv = false; // no hover after a finger lifts
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('pointerleave', () => { KG.onCv = false; });
  cv.addEventListener('wheel', e => { if (!kingIs()) return; e.preventDefault(); const f = Math.pow(1.0015, e.deltaY), g = kgGround(e.clientX, e.clientY), C = KG.cam, nd = clamp(C.td * f, kgZmin(), kgZmax()); if (g && nd < C.td) { const k = 1 - nd / C.td; C.tx += (g[0] - C.tx) * k; C.tz += (g[1] - C.tz) * k; } C.td = nd; }, { passive: false });
  cv.addEventListener('contextmenu', e => { if (kingIs()) e.preventDefault(); });
  // the pause screen's resume button only closes the pause for the King (no pointer lock: he needs the cursor)
  const pz = $('pause'); if (pz) pz.addEventListener('click', e => { if (kingIs() && e.target.closest && e.target.closest('#bResume')) { e.stopPropagation(); kgPause(false); } }, true);
  const lb = $('lteams'); if (lb) { const box = document.createElement('div'); box.id = 'lking'; box.className = 'hide'; lb.insertAdjacentElement('afterend', box); box.addEventListener('click', e => { const b = e.target.closest('button[data-kg]'); if (b && !b.disabled && G.mode === 'lobby') { toHost({ t: 'kgclaim', v: +b.dataset.kg }); uiSnd('click'); } }); }
})();
