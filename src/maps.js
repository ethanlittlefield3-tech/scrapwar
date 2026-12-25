// ---------- the other maps: The Foundry (small, close quarters) and The Drydock (big, open) ----------
// A map is one MAPS entry (its fields are listed above mapSet in world.js) and one builder that lays out its ground, walls, cover, ramps, lamps and breakable pieces.
// The three hazards, the consoles and the jump pads are built by world.js from the entry, in the colors of its look.

// a box whose texture repeats every t meters on every face (the stock box stretches it over each face)
function tbox(w, h, d, m, x, y, z, t = 8) { const me = box(w, h, d, m, x, y, z), u = me.geometry.attributes.uv, k = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const j = f * 4 + i; u.setXY(j, u.getX(j) * k[f][0] / t, u.getY(j) * k[f][1] / t); } return me; }
// sky, fog, the three lights and the ground. Colors are written as they should look (sRGB)
function mapSetup(S, o) {
  S.background = skyTex(o.sky); S.fog = new THREE.Fog(lin(o.fog[0]), o.fog[1], o.fog[2]);
  S.add(new THREE.HemisphereLight(lin(o.hemi[0]), lin(o.hemi[1]), o.hemi[2]));
  const sun = new THREE.DirectionalLight(lin(o.sun[0]), o.sun[1]); sun.position.set(-60, 45, -40); sun.castShadow = QL[QCUR].sh;
  sun.shadow.mapSize.set(QL[QCUR].map, QL[QCUR].map); const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.far = 240; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  S.add(sun); S.add(sun.target); R.sun = sun;
  const rim = new THREE.DirectionalLight(lin(o.rim[0]), o.rim[1]); rim.position.set(50, 30, 60); S.add(rim);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), new THREE.MeshStandardMaterial({ map: o.ground, roughness: o.rough || 0.9, metalness: o.metal || 0.08 })); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; S.add(gnd); STATIC_MESHES.push(gnd);
}
// a lamp post that topples: its halo, its floor pool and (on High, for the ones that get one) a real light. fx.js makes them flicker and adds the shafts
function workLamp(S, x, z, lit, col = 0xffb060, hcol = 0xffc070) {
  const o = wkTop('lamp', x, z, 0), e = { x, z };
  if (lit) { const l = new THREE.PointLight(col, 1.1, 30, 2); l.position.set(x, 9.5, z); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l); o.fx.push(l); e.l = l; }
  const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: lin(0x6a4020), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.06, z); if (lit) { pool.userData.qlo = 1; pool.visible = QCUR !== 'high'; } S.add(pool);
  const h = halo(hcol, 7, 0.5); h.position.set(x, 10, z); S.add(h); o.fx.push(pool, h); e.h = h; e.p = pool; LAMPS.push(e); return o;
}
// a deck on posts with a ramp down along x at one or both ends (dir -1 west, 1 east), like the yard's central deck. It is listed in DECKS so the enemy climbs it by the ramps
// a gap between a solid and the outer wall that is narrower than a pilot is closed (the solid's box is stretched to the wall), so nobody wedges through it
function sealWalls() {
  const W = ARENA + 0.5, g = 3;
  for (const c of COL) {
    if (c.pid || c.y0 > 4.5 || c.y1 < 0.9) continue;
    if (W - c.x1 > 0.01 && W - c.x1 < g) c.x1 = W; if (c.x0 + W > 0.01 && c.x0 + W < g) c.x0 = -W;
    if (W - c.z1 > 0.01 && W - c.z1 < g) c.z1 = W; if (c.z0 + W > 0.01 && c.z0 + W < g) c.z0 = -W;
  }
}
function rampDeck(x0, x1, z0, z1, y, ends, M) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, len = Math.round(y / 0.39), D = { x0: x0 - 0.5, x1: x1 + 0.5, z0: z0 - 0.5, z1: z1 + 0.5, y, ramps: [] };
  sadd(box(w, 0.8, d, M.deck, cx, y - 0.4, cz), 1); addCol(cx, cz, w, d, y - 0.8, y);
  for (let i = 0, n = Math.max(2, Math.round(w / 11) + 1); i < n; i++) for (const z of [z0 + 1, z1 - 1]) { const x = x0 + 1.5 + (w - 3) * i / (n - 1); sadd(box(1, y - 0.8, 1, M.post, x, (y - 0.8) / 2, z), 1); addCol(x, z, 1, 1, 0, y - 0.8); }
  for (const z of [z0 + 0.2, z1 - 0.2]) { sadd(box(w, 0.15, 0.15, M.rail, cx, y + 1, z)); for (let x = x0 + 0.2; x <= x1; x += 4) sadd(box(0.15, 1, 0.15, M.post, x, y + 0.5, z)); }
  for (const sx of ends) {
    const xa = sx < 0 ? x0 : x1, xb = xa + sx * len, rp = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(len, y) + 0.3, 0.6, d - 1), M.deck);
    rp.position.set((xa + xb) / 2, y / 2 - 0.15, cz); rp.rotation.z = -sx * Math.atan2(y, len); rp.castShadow = rp.receiveShadow = true; sadd(rp, 1);
    RAMPS.push({ x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: z0 + 0.5, z1: z1 - 0.5, hx: sx, len, h: y, xs: xa }); D.ramps.push({ tx: xa, tz: cz, ux: sx, uz: 0, len, h: y });
  }
  DECKS.push(D); return D;
}
// a ramp that climbs along z from the ground at z0 to height h at z1 (a gangway)
function rampZ(x, z0, z1, h, wid, m) {
  const len = Math.abs(z1 - z0), s = Math.sign(z1 - z0), rp = new THREE.Mesh(new THREE.BoxGeometry(wid, 0.6, Math.hypot(len, h) + 0.4), m);
  rp.position.set(x, h / 2 - 0.3, (z0 + z1) / 2); rp.rotation.x = -s * Math.atan2(h, len); rp.castShadow = rp.receiveShadow = true; sadd(rp, 1);
  RAMPS.push({ x0: x - wid / 2, x1: x + wid / 2, z0: Math.min(z0, z1), z1: Math.max(z0, z1), len, h, zs: z1 });
  return { tx: x, tz: z1, ux: 0, uz: -s, len, h };
}
function foundryGround() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = mulberry(11);
  x.fillStyle = '#4a433e'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) { const px = (i % 4) * 128, py = (i >> 2) * 128, v = 60 + r() * 22 | 0; x.fillStyle = `rgb(${v + 10},${v + 2},${v - 4})`; x.fillRect(px + 2, py + 2, 124, 124); }
  for (let i = 0; i < 2400; i++) { const v = 30 + r() * 60 | 0; x.fillStyle = `rgba(${v + 22},${v + 8},${v},${0.18 + r() * 0.3})`; const s = 1 + r() * 5; x.fillRect(r() * 512, r() * 512, s, s); }
  x.strokeStyle = 'rgba(12,9,8,.75)'; x.lineWidth = 3; for (let i = 0; i <= 512; i += 128) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
  x.fillStyle = 'rgba(150,140,130,.35)'; for (let i = 0; i < 16; i++) for (const [a, b] of [[10, 10], [118, 10], [10, 118], [118, 118]]) x.fillRect((i % 4) * 128 + a - 2, (i >> 2) * 128 + b - 2, 4, 4);
  for (let i = 0; i < 16; i++) { const px = r() * 512, py = r() * 512, rad = 30 + r() * 60, g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(12,9,8,${0.22 + r() * 0.2})`); g.addColorStop(1, 'rgba(12,9,8,0)'); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
  for (let i = 0; i < 14; i++) { x.fillStyle = `rgba(150,70,24,${0.1 + r() * 0.14})`; x.beginPath(); x.ellipse(r() * 512, r() * 512, 8 + r() * 30, 5 + r() * 14, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function dockGround() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'), r = mulberry(23);
  x.fillStyle = '#59646d'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) { const v = 84 + r() * 14 | 0; x.fillStyle = `rgb(${v},${v + 9},${v + 17})`; x.fillRect((i % 4) * 128 + 1, (i >> 2) * 128 + 1, 126, 126); }
  for (let i = 0; i < 1800; i++) { const v = 60 + r() * 80 | 0; x.fillStyle = `rgba(${v},${v + 6},${v + 12},${0.08 + r() * 0.16})`; const s = 1 + r() * 4; x.fillRect(r() * 512, r() * 512, s, s); }
  x.strokeStyle = 'rgba(28,36,44,.75)'; x.lineWidth = 2; for (let i = 0; i <= 512; i += 128) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 512); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); }
  for (let i = 0; i < 10; i++) { x.strokeStyle = `rgba(22,28,34,${0.1 + r() * 0.12})`; x.lineWidth = 5 + r() * 6; x.beginPath(); const y0 = r() * 512; x.moveTo(0, y0); x.bezierCurveTo(170, y0 + r() * 80 - 40, 340, y0 + r() * 80 - 40, 512, y0 + r() * 60 - 30); x.stroke(); }
  for (let i = 0; i < 12; i++) { x.fillStyle = `rgba(24,32,40,${0.1 + r() * 0.12})`; x.beginPath(); x.ellipse(r() * 512, r() * 512, 10 + r() * 40, 6 + r() * 22, r() * 3, 0, 7); x.fill(); }
  x.fillStyle = 'rgba(70,225,215,.6)'; x.fillRect(0, 254, 512, 4); x.fillRect(254, 0, 4, 60); x.fillStyle = 'rgba(235,180,40,.55)'; for (let i = 0; i < 512; i += 48) x.fillRect(i, 126, 26, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(22, 22); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
// a clean shipping container side: ribs and a door seam
function contTexture(base) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 128; i += 8) { const g = x.createLinearGradient(i, 0, i + 8, 0); g.addColorStop(0, 'rgba(0,0,0,.22)'); g.addColorStop(0.5, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(0,0,0,.22)'); x.fillStyle = g; x.fillRect(i, 0, 8, 128); }
  x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, 0, 128, 5); x.fillRect(0, 123, 128, 5); const g = x.createLinearGradient(0, 80, 0, 128); g.addColorStop(0, 'rgba(20,24,28,0)'); g.addColorStop(1, 'rgba(20,24,28,.35)'); x.fillStyle = g; x.fillRect(0, 80, 128, 48);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
// the thruster's blast strip: scorched plate with a white-hot streak down the middle that fades to blue at the edges
function blastTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = mulberry(9);
  x.fillStyle = '#10161c'; x.fillRect(0, 0, 256, 256);
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(20,70,120,0)'); g.addColorStop(0.3, 'rgba(30,110,190,.5)'); g.addColorStop(0.5, 'rgba(120,205,250,.85)'); g.addColorStop(0.7, 'rgba(30,110,190,.5)'); g.addColorStop(1, 'rgba(20,70,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(6,10,14,${0.25 + r() * 0.45})`; const w = 20 + r() * 90; x.fillRect(r() * 256 - w / 2, r() * 256, w, 2 + r() * 5); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(190,235,255,${0.2 + r() * 0.4})`; const w = 16 + r() * 60; x.fillRect(r() * 256, 88 + r() * 80, w, 1 + r() * 3); }
  x.fillStyle = 'rgba(4,6,8,.5)'; for (let i = 0; i < 256; i += 32) x.fillRect(i, 0, 2, 256);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}

// ===== The Foundry: a smelting works, half size 66. A slag channel runs east-west through the middle under three bridges =====
MAPS.push({
  id: 'foundry', name: 'The Foundry', blurb: 'small, close quarters', size: 66, spawn: [0, 32], build: 'buildFoundry', seal: 1,
  hz: {
    comp: { x: 22, z: -26, name: 'Stamping Press' }, crane: { x: -30, z: 24 },
    pit: { x: 0, z: 0, w: 132, d: 12, rs: [[-57, 0, 18, 12], [-20, 0, 24, 12], [20, 0, 24, 12], [57, 0, 18, 12]], lights: [[-20, 0], [20, 0]], name: 'Slag Channel' },
  },
  look: { frame: 0xd9661a, cab: 0xb8501a, steel: 0x45413e, dark: 0x1f1c1b },
  consoles: [
    { k: 'comp', x: 35, z: -26, max: 40, word: 'SLAM', name: 'stamping press', col: 0xff4a1a, ban: ['PRESS SLAM', 'The die comes down in a second'], busy: 'The press is already coming down', did: 'slammed the stamping press' },
    { k: 'crane', x: -12, z: 22, max: 30, word: 'DROP', name: 'ladle crane', col: 0x6ff6ff, did: 'called a crane drop' },
    { k: 'pit', x: 12, z: 14.5, face: [12, 0], max: 45, word: 'FLOOD', name: 'slag channel', col: 0xffa020, tip: 'burns everything near both banks', ban: ['SLAG FLOOD', 'Molten slag sprays over both banks for a few seconds'], busy: 'The channel is already flooding', did: 'flooded the slag channel' },
  ],
  // two over the channel (north and south), one onto the furnace catwalk, one onto the casting gantry
  pads: [[-20, 15, 0, 21, -26], [11, -15, 0, 21, 26], [0, -32, 0, 23, -10.5], [36, 37, 0, 23, 10.5]],
  landmarks: [['by the stamping press', 22, -26, 14], ['under the ladle crane', -30, 24, 14], ['on the west bridge', -40, 0, 11], ['on the middle bridge', 0, 0, 11], ['on the east bridge', 40, 0, 11], ['on the furnace catwalk', 0, -43, 12], ['at the casting gantry', 36, 48, 13]],
  // the channel: cross it by a bridge
  div: { axis: 'z', at: 0, hw: 7, def: 0, ways() { return [-40, 0, 40]; } },
  drops: [[[-54, -30], [58, -44], [-8, -22], [56, -14], [-24, -31], [44, -14]], [[-34, 52], [54, 56], [16, 56], [-14, 16], [46, 16], [-40, 56]]],
  loot: [-16, 16, 20, 44], rain: 44,
  vsp: [[-58, -38], [-6, -24], [57, -47], [52, -13], [-58, 38], [-24, 58], [14, 60], [54, 32]],
  zones: [[-40, -24], [45, -35], [-4, -22], [-48, 36], [20, 30], [0, 52]],
  rad: [[-40, 0, 16, 15, 'rgba(150,160,165,.75)'], [0, 0, 16, 15, 'rgba(150,160,165,.75)'], [40, 0, 16, 15, 'rgba(150,160,165,.75)'], [0, -43, 44, 8, 'rgba(150,160,165,.4)'], [36, 48, 24, 8, 'rgba(150,160,165,.4)']],
  props: {
    near: { crane: [['car', 2, 10, 24], ['wreck', 2, 10, 24], ['barrel', 2, 10, 24]], pit: [['car', 1, 10, 16, [-40, 14]], ['barrel', 2, 9, 14, [0, -14]], ['car', 1, 10, 16, [40, -14]]], comp: [['car', 1, 11, 16]] },
    pillars: [[-24, -12], [28, 12], [-46, -30], [48, 40], [-10, 46], [10, -50]],
    scatter: [['car', 5], ['van', 3], ['barrel', 8], ['crate', 9]],
    park: [[-9, 22, 'car'], [9, 23, 'van']],
    depots: [[-54, -8], [50, -52], [-52, 60], [58, 8]], tanks: 2,
  },
  where(x, z) { const ew = x < -22 ? 'west ' : x > 22 ? 'east ' : ''; return Math.abs(z) < 8 ? `by the ${ew}channel` : `on the ${z < 0 ? 'north' : 'south'}${ew ? '-' + ew.trim() : ''} bank`; },
  // weather: the works keeps its own smoke and glow
  tod: {
    night: { sky: [[0, '#020203'], [0.4, '#0a0808'], [0.56, '#2a100a'], [0.63, '#5a1f0c'], [0.7, '#140908'], [1, '#050303']], fog: [0x0a0504, 36, 190], hemi: [0x58423c, 0x1c0f0a, 0.75], sun: [0x8a6a5a, 0.55], rim: [0x4a5ac8, 0.5] },
    storm: { sky: [[0, '#2a211c'], [0.4, '#4a362a'], [0.58, '#6e4a30'], [0.66, '#5a3a26'], [1, '#1e1510']], fog: [0x33241a, 14, 120], hemi: [0xb89880, 0x40281c, 1], sun: [0xffa870, 0.8], rim: [0x8a7868, 0.3] },
    morning: { sky: [[0, '#3c3a3c'], [0.42, '#6a625e'], [0.56, '#a08878'], [0.64, '#b89474'], [0.7, '#4a3c36'], [1, '#1e1917']], fog: [0x4a3c34, 42, 220], hemi: [0xc8b8ac, 0x40302a, 1.05], sun: [0xffe0c0, 1.15], rim: [0x8a9ab8, 0.35] },
  },
});
function buildFoundry(S, r) {
  const A = ARENA, CH = 6;
  mapSetup(S, { sky: [[0, '#08070b'], [0.36, '#1e1216'], [0.5, '#5e2817'], [0.58, '#c8581e'], [0.63, '#f59a48'], [0.69, '#4a2114'], [1, '#150c0a']], fog: [0x7a3d26, 42, 225], hemi: [0xe2c4ae, 0x6a4030, 0.85], sun: [0xffb47a, 1.5], rim: [0x8aa2f0, 0.5], ground: foundryGround(), rough: 0.85, metal: 0.25 });
  const iron = mat(0x4a4440, { metalness: 0.7, roughness: 0.5 }), ironL = mat(0x7b726a, { metalness: 0.6, roughness: 0.55 }), rust = mat(0x8a4526, { roughness: 0.85, metalness: 0.3 }), dark = mat(0x26221f, { roughness: 0.8, metalness: 0.4 }), yel = mat(0xffb01a, { metalness: 0.3, roughness: 0.55 }), silver = mat(0xaab0b6, { metalness: 0.85, roughness: 0.32 });
  const wallM = new THREE.MeshStandardMaterial({ map: panelTexture('#5c4a42', 'rgba(16,10,8,.7)'), roughness: 0.9, metalness: 0.15 }), stripeM = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.7, metalness: 0.3 });
  const hot = glow(0xff6a14), white = glow(0xffc66a), ember = glow(0x9a2c0a);
  const lit = (w, h, d, m, x, y, z) => { const b = box(w, h, d, m, x, y, z); b.castShadow = false; sadd(b); return b; };
  // skyline: stacks and sheds beyond the walls, a few with a burning top
  const far = mat(0x241815, { roughness: 1 });
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * Math.PI * 2 + r() * 0.1, d = 118 + r() * 60, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (i % 3 === 0) { const h = 40 + r() * 45, c = cyl(2.5, 4, h, far, 8); c.position.set(x, h / 2 - 1, z); c.castShadow = false; sadd(c); if (i % 6 === 0) { const g = cyl(2.7, 2.7, 1.2, hot, 8); g.position.set(x, h - 1, z); g.castShadow = false; sadd(g); } }
    else { const h = 14 + r() * 26, w = 18 + r() * 26, m = box(w, h, w * 0.7, far, x, h / 2 - 1, z); m.rotation.y = a; m.castShadow = m.receiveShadow = false; sadd(m); if (i % 4 === 1) { const g = box(w * 0.5, 1.2, 0.4, ember, x - Math.cos(a) * w * 0.36, h * 0.55, z - Math.sin(a) * w * 0.36); g.rotation.y = a + Math.PI / 2; g.castShadow = false; sadd(g); } }
  }
  // the hall's walls: dark panels on a striped footing, buttresses, a row of lit windows up high
  for (const [x, z, w, d] of [[0, -A - 1.5, A * 2 + 6, 2], [0, A + 1.5, A * 2 + 6, 2], [-A - 1.5, 0, 2, A * 2 + 6], [A + 1.5, 0, 2, A * 2 + 6]]) {
    sadd(tbox(w, 14, d, wallM, x, 7, z, 14), 1); addCol(x, z, w, d, 0, 14); const ax = w > d, s = ax ? -Math.sign(z) : -Math.sign(x);
    sadd(ax ? tbox(w, 1.1, 0.5, stripeM, x, 0.55, z + s * 1.1, 2.2) : tbox(0.5, 1.1, d, stripeM, x + s * 1.1, 0.55, z, 2.2)); sadd(ax ? box(w, 0.8, 2.6, dark, x, 14.3, z) : box(2.6, 0.8, d, dark, x, 14.3, z));
    for (let k = -A + 11; k < A; k += 22) { if (ax) { sadd(box(2.4, 15, 1.2, iron, k, 7.5, z + s * 1.4)); lit(7, 1.6, 0.3, ember, k + 11, 10.5, z + s * 1.05); } else { sadd(box(1.2, 15, 2.4, iron, x + s * 1.4, 7.5, k)); if (Math.abs(k + 11) > 12) lit(0.3, 1.6, 7, ember, x + s * 1.05, 10.5, k + 11); } }
  }
  // the channel: curbs along both banks, three plated bridges with a portal over each, the pour at the west wall and the drain at the east
  const HZP = MAP.hz.pit.rs;
  for (const [x, , w] of HZP) for (const s of [-1, 1]) { sadd(box(w, 0.7, 1.5, dark, x, 0.35, s * (CH + 0.75)), 1); addCol(x, s * (CH + 0.75), w, 1.5, 0, 0.7); lit(w, 0.12, 0.2, hot, x, 0.5, s * (CH + 0.02)); }
  for (const bx of [-40, 0, 40]) {
    sadd(box(16, 0.3, CH * 2 + 3, ironL, bx, 0.15, 0), 1); addCol(bx, 0, 16, CH * 2 + 3, 0, 0.3);
    for (let z = -CH; z <= CH; z += 3) sadd(box(15.2, 0.08, 0.25, dark, bx, 0.34, z));
    for (const sx of [-1, 1]) {
      sadd(tbox(0.8, 0.7, CH * 2 + 3, stripeM, bx + sx * 7.6, 0.35, 0, 1.6), 1); addCol(bx + sx * 7.6, 0, 0.8, CH * 2 + 3, 0, 0.7);
      for (const sz of [-1, 1]) { sadd(box(1, 9.5, 1, iron, bx + sx * 7.6, 4.75, sz * (CH + 1.6)), 1); addCol(bx + sx * 7.6, sz * (CH + 1.6), 1, 1, 0, 9.5); lit(1.1, 0.5, 1.1, hot, bx + sx * 7.6, 6.2, sz * (CH + 1.6)); }
      sadd(box(0.8, 0.9, CH * 2 + 4.2, iron, bx + sx * 7.6, 9.6, 0), 1);
    }
    for (const sz of [-1, 1]) { sadd(box(16.2, 0.9, 0.8, iron, bx, 9.6, sz * (CH + 1.6)), 1); sadd(tbox(6, 1.4, 0.3, stripeM, bx, 9.6, sz * (CH + 2.05), 2.8)); }
  }
  sadd(box(5, 9, 18, iron, -A + 2.5, 4.5, 0), 1); addCol(-A + 2.5, 0, 5, 18, 0, 9); lit(0.4, 3.2, 9, white, -A + 5.1, 2.4, 0); lit(0.5, 4.4, 10.6, hot, -A + 5.05, 2.6, 0); sadd(box(5.6, 1, 19, rust, -A + 2.5, 9.4, 0)); { const h = halo(0xff7a20, 22, 0.5); h.position.set(-A + 7, 3, 0); S.add(h); }
  sadd(box(4, 6, 16, iron, A - 2, 3, 0), 1); addCol(A - 2, 0, 4, 16, 0, 6); lit(0.4, 1.6, 10, ember, A - 4.1, 1.4, 0); for (let z = -4; z <= 4; z += 2) sadd(box(0.5, 3, 0.4, dark, A - 4.2, 1.5, z));
  // three furnaces along the north wall: a glowing mouth, banded shell, a stack with a burning top
  const stacks = [];
  for (const fx of [-38, 0, 38]) {
    const fz = -58.5; sadd(box(14, 16, 13, iron, fx, 8, fz), 1); addCol(fx, fz - 0.2, 14, 13.6, 0, 16);
    for (const y of [5.6, 10.6, 15.7]) sadd(box(14.5, 0.7, 13.5, rust, fx, y, fz));
    for (const sx of [-1, 1]) { sadd(box(1.4, 6.4, 1.6, ironL, fx + sx * 3.9, 3.2, fz + 7.1), 1); addCol(fx + sx * 3.9, fz + 7.1, 1.4, 1.6, 0, 6.4); lit(0.3, 1.2, 0.3, hot, fx + sx * 6.2, 8, fz + 6.6); }
    sadd(box(9.4, 1.4, 1.8, ironL, fx, 6.9, fz + 7.1), 1); sadd(tbox(10.4, 0.5, 2.6, stripeM, fx, 7.85, fz + 7.2, 2));
    lit(6.4, 5.6, 0.3, hot, fx, 2.9, fz + 6.56); lit(4.6, 3.8, 0.3, white, fx, 2.5, fz + 6.62); sadd(box(6.4, 0.5, 2.4, dark, fx, 0.25, fz + 7.4), 1); addCol(fx, fz + 7.4, 6.4, 2.4, 0, 0.5);
    const st = cyl(2.2, 2.9, 22, iron, 12); st.position.set(fx + 2, 27, fz - 1); sadd(st, 1); const cap = cyl(2.5, 2.5, 0.8, hot, 12); cap.position.set(fx + 2, 37.6, fz - 1); cap.castShadow = false; sadd(cap); const b2 = cyl(2.6, 2.6, 0.7, rust, 12); b2.position.set(fx + 2, 30, fz - 1); sadd(b2);
    const h = halo(0xff7a20, 20, 0.55); h.position.set(fx, 3.2, fz + 8.6); S.add(h); const h2 = halo(0xff8a30, 12, 0.5); h2.position.set(fx + 2, 38.5, fz - 1); S.add(h2); stacks.push([fx + 2, 38.5, fz - 1, fx, fz + 7.2]);
    if (!fx) { const l = new THREE.PointLight(0xff6a20, 1.7, 36, 2); l.position.set(fx, 4, fz + 10); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l); }
  }
  // pipes along the north wall between the furnaces
  for (const y of [11.5, 13]) { const p = cyl(0.55, 0.55, A * 2 - 6, rust, 8); p.rotation.z = Math.PI / 2; p.position.set(0, y, -A + 1.2); sadd(p); }
  // the furnace catwalk (jump pad from the south, ramps at both ends) and the casting gantry in the south-east with a ladle hung over it
  const DM = { deck: ironL, post: dark, rail: yel };
  rampDeck(-22, 22, -47, -39, 5.5, [-1, 1], DM);
  rampDeck(24, 48, 44, 52, 5.5, [-1], DM);
  sadd(box(1.2, 16, 1.2, iron, 50, 8, 56), 1); addCol(50, 56, 1.2, 1.2, 0, 16); sadd(box(1.2, 16, 1.2, iron, 22, 8, 56), 1); addCol(22, 56, 1.2, 1.2, 0, 16); sadd(box(30, 1.2, 1.4, iron, 36, 16.4, 56), 1);
  sadd(box(0.9, 1, 9, iron, 40, 16.2, 52.5)); { const c = cyl(0.08, 0.08, 1.8, dark, 5); c.position.set(40, 15, 49); sadd(c); }
  // ladles: big pots of molten steel (the one on the gantry hook hangs clear overhead)
  const ladle = (x, z, y, s) => {
    const b = cyl(2.6 * s, 2.1 * s, 4.4 * s, iron, 14); b.position.set(x, y + 2.2 * s, z); sadd(b, 1); const rm = cyl(2.8 * s, 2.8 * s, 0.5 * s, rust, 14); rm.position.set(x, y + 4.3 * s, z); sadd(rm);
    const t = cyl(2.35 * s, 2.35 * s, 0.2, white, 14); t.position.set(x, y + 4.5 * s, z); t.castShadow = false; sadd(t); for (const sx of [-1, 1]) sadd(box(0.9 * s, 0.9 * s, 0.9 * s, dark, x + sx * 2.7 * s, y + 3 * s, z));
    const h = halo(0xff8a30, 9 * s, 0.45); h.position.set(x, y + 5.2 * s, z); S.add(h); if (!y) addCol(x, z, 4.6 * s, 4.6 * s, 0, 4.5 * s);
  };
  ladle(40, 49, 10.6, 0.8); ladle(-55, 50, 0, 1); ladle(-46, 58, 0, 0.85); ladle(-59, -60, 0, 0.9);
  // slag heaps (round blockers a mech can hop onto) with embers still glowing in them
  const slagM = [mat(0x3a322e, { roughness: 1 }), mat(0x4a3830, { roughness: 1 })];
  for (const [x, z, s] of [[-54, -22, 6], [57, -33, 5], [-55, -50, 5], [52, 14, 5], [-20, 45, 5], [4, 60, 5.5], [-58, 26, 4.5]]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.9, 7), slagM[Math.floor(r() * 2)]); m.position.set(x, s * 0.45, z); m.rotation.y = r() * 3; m.castShadow = m.receiveShadow = true; sadd(m, 1); addCol(x, z, s * 1.1, s * 1.1, 0, s * 0.55);
    for (let i = 0; i < 7; i++) { const a = r() * 6.28, d = s * (0.25 + r() * 0.55), j = box(0.5 + r() * 0.9, 0.3 + r() * 0.4, 0.5 + r() * 0.9, i < 4 ? ember : dark, x + Math.cos(a) * d, (s - d) * 0.86 + 0.1, z + Math.sin(a) * d); j.rotation.set(r() * 3, r() * 3, r() * 3); j.castShadow = false; sadd(j); }
  }
  // ingot stacks: hard cover, three bars to a layer, the fresh ones still hot on top
  const ingots = (x, z, rot, n, glowTop) => {
    const w = rot ? 3.3 : 6.2, d = rot ? 6.2 : 3.3; addCol(x, z, w, d, 0, n * 0.8);
    for (let l = 0; l < n; l++) for (let i = -1; i <= 1; i++) { const top = glowTop && l === n - 1, b = box(rot ? 0.95 : 6.2, 0.72, rot ? 6.2 : 0.95, top ? hot : silver, x + (rot ? i * 1.1 : 0), l * 0.8 + 0.4, z + (rot ? 0 : i * 1.1)); if (top) b.castShadow = false; sadd(b, 1); }
    if (glowTop) { const h = halo(0xff7a20, 8, 0.35); h.position.set(x, n * 0.8 + 0.6, z); S.add(h); }
  };
  ingots(-30, -22, 0, 3, 1); ingots(-52, -38, 1, 5, 0); ingots(50, -46, 0, 4, 0); ingots(13, 24, 0, 3, 0); ingots(-8, 52, 0, 5, 1); ingots(56, 40, 1, 3, 1); ingots(-52, 14, 0, 4, 0); ingots(30, -14, 0, 3, 0);
  // containers: two solid stacks by the walls, the rest can be blown open
  const cont = [rustTexture('#7a3d22'), rustTexture('#4a4640'), rustTexture('#6b2222')].map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.4 }));
  for (const [x, z, rot, n] of [[-62, -34, 1, 2], [62, 26, 1, 2], [-36, 63, 0, 1], [30, 63, 0, 2]]) for (let l = 0; l < n; l++) solidBox(12.2, 2.6, 2.6, cont[Math.floor(r() * 3)], x, l * 2.6, z, rot ? Math.PI / 2 : 0);
  wkSeg('cont', 22, -11, 12.6, 0, CONT_TINT[0]); wkSeg('cont', -44, 44, 12.6, 0, CONT_TINT[3]); wkSeg('cont', -14, -58, 12.6, 1, CONT_TINT[0]); wkSeg('cont', 58, -56, 12.6, 0, CONT_TINT[3]);
  // sheet-metal walls and fences: cover that tears open
  for (const z of [-33, -27, -21]) wkSeg('sheet', -14, z, 6, 1);
  for (const x of [25, 31, 37]) wkSeg('sheet', x, 24, 6, 0);
  for (const z of [36, 42]) wkSeg('sheet', -42, z, 6, 1);
  for (const x of [51, 57]) wkSeg('fence', x, -22, 6, 0);
  for (const z of [47, 53]) wkSeg('fence', 8, z, 6, 1);
  for (const x of [-27, -21]) wkSeg('fence', x, -52, 6, 0);
  // lamp posts that topple: the two on the darker south bank have a real light (the north bank has the furnaces')
  for (const [x, z, l] of [[-30, -34, 0], [48, -12, 0], [-2, 45, 1], [-50, 42, 1], [-56, -10, 0], [56, 50, 0]]) workLamp(S, x, z, l);
  // slim signal posts with an amber light on top: they topple too
  for (const [x, z] of [[-48, 16], [28, 12], [-30, -13], [58, -30], [-62, 52], [22, 60]]) { const o = wkTop('post', x, z, 0), h = halo(0xffa040, 5, 0.5); h.position.set(x, 8.5, z); S.add(h); o.fx.push(h); }
  // smoke off the stacks and flames in the furnace mouths
  HZ.V.tick = dt => { const cp = R.cam.position; for (const [x, y, z, mx, mz] of stacks) { if (Math.random() < dt * 5) emit(1, x + rnd(-1, 1), y, z + rnd(-1, 1), FX.wind[0] * 0.5 + rnd(-0.5, 0.5), rnd(3, 5), FX.wind[1] * 0.5 + rnd(-0.5, 0.5), 0.16, 0.12, 0.11, rnd(5, 8), 0, 0.5, 1.5); if (Math.hypot(cp.x - mx, cp.z - mz) < 90 && Math.random() < dt * 22) flameLick(mx + rnd(-2.6, 2.6), rnd(0.6, 3.6), mz - 0.3, 0.7); } };
}

// ===== The Drydock: a clean shipyard, half size 106. A half-built hull stands on blocks in the middle: fight around it, under it and on its deck =====
MAPS.push({
  id: 'drydock', name: 'The Drydock', blurb: 'big, open', size: 106, spawn: [0, 64], build: 'buildDrydock', seal: 1,
  hz: { comp: { x: -62, z: 66, name: 'Plate Press' }, crane: { x: 66, z: 62 }, pit: { x: 34, z: -82, w: 44, d: 10, look: 'blast', name: 'Thruster Wash' } },
  look: { frame: 0xe6eaec, cab: 0x2f6f8f, steel: 0x8a949c, dark: 0x2a3138 },
  consoles: [
    { k: 'comp', x: -48, z: 66, max: 40, word: 'SLAM', name: 'plate press', col: 0xff4a1a, ban: ['PLATE PRESS', 'The ram comes down in a second'], busy: 'The press is already coming down', did: 'slammed the plate press' },
    { k: 'crane', x: 48, z: 54, max: 30, word: 'DROP', name: 'magnet crane', col: 0x6ff6ff },
    { k: 'pit', x: 38, z: -66, face: [38, -82], max: 45, word: 'FIRE', name: 'thruster', col: 0x6ad0ff, tip: 'its wash burns the whole strip', ban: ['TEST FIRE', 'The thruster burns down the strip for a few seconds'], busy: 'The thruster is already firing', did: 'test-fired the thruster' },
  ],
  // onto the hull's deck: from the north and the south side, up through the hatch from under it, and at the bow and the stern
  pads: [[24, -24, 0, 27, 13.5], [-30, 24, 0, 27, -13.5], [0, 0, 9, 27, 0], [72, 0, -13.5, 27, 0], [-72, 0, 13.5, 27, 0]],
  landmarks: [['at the test stand', 40, -82, 26], ['by the plate press', -62, 66, 14], ['under the magnet crane', 66, 62, 14], ['at the bow', 68, 0, 12], ['at the stern', -68, 0, 12]],
  // the hull: everyone walks under it but the Juggernaut, which has to go round the bow or the stern
  div: { axis: 'z', at: 0, hw: 14, def: 72, tall: 6, ways() { return [-72, 72]; } },
  drops: [[[-60, -50], [40, -56], [84, -8], [-8, -64], [-84, -70], [-76, -14]], [[-56, 44], [48, 40], [-76, 14], [0, 86], [84, 84], [84, 12]]],
  loot: [-18, 18, 46, 78], rain: 60,
  vsp: [[-72, -52], [0, -62], [76, -40], [92, 4], [84, 34], [18, 84], [-30, 54], [-76, 8]],
  zones: [[-50, -56], [24, -46], [-76, -20], [80, -8], [-28, 42], [36, 54], [0, 90]],
  rad: [[-13, 0, 94, 26, 'rgba(190,225,235,.8)'], [41, 0, 14, 18, 'rgba(190,225,235,.8)'], [54, 0, 12, 10, 'rgba(190,225,235,.8)']],
  props: {
    // stacked blocks on the aprons: a wall and a pylon to the north, steps and a pylon to the south
    blocks() { const b = []; for (let i = 0; i < 4; i++) for (let l = 0; l < 2; l++) b.push([i * 2.8, -46, l]); for (const [x, z] of [[-56, -52], [52, -36], [-46, 28]]) for (let l = 0; l < 3; l++) b.push([x, z, l]); for (let c = 0; c < 3; c++) for (let l = 0; l < 3 - c; l++) b.push([40 + c * 2.8, 30, l]); return b; },
    near: { crane: [['car', 3, 10, 26], ['wreck', 2, 10, 26], ['barrel', 2, 10, 26]], pit: [['car', 2, 4, 12, [28, -68]], ['barrel', 2, 4, 10, [16, -68]]], comp: [['car', 1, 12, 20]] },
    pillars: [[-74, -30], [-8, -28], [46, -30], [78, -62], [-70, 34], [-4, 36], [70, 29], [-20, -68]],
    scatter: [['car', 8], ['van', 5], ['barrel', 10], ['crate', 14]],
    park: [[-9, 50, 'car'], [0, 50, 'van'], [9, 50, 'car']],
    depots: [[-80, -44], [96, -12], [-70, 50], [22, 52], [90, -60], [-30, -80]], tanks: 3,
    // nothing loose is put down on the road round the hull, which the Juggernaut takes (it is too tall to walk under)
    clear: [[-80, 80, 15, 25], [-80, 80, -25, -15], [64, 80, -25, 25], [-80, -64, -25, 25]],
  },
  where(x, z) { if (Math.abs(z) < 17 && Math.abs(x) < 64) return 'by the hull'; if (x < -84) return 'in the west container canyon'; if (z < -84 && x < 0) return 'in the north container canyon'; return `on the ${z < 0 ? 'north' : 'south'}${x < -35 ? '-west' : x > 35 ? '-east' : ''} apron`; },
  tod: { storm: { sky: [[0, '#4e5a62'], [0.4, '#77858c'], [0.56, '#9aa6aa'], [0.66, '#7f8b90'], [1, '#3c464c']], fog: [0x6f7f88, 16, 135], hemi: [0xc8d6de, 0x4a5258, 1.05], sun: [0xe6eef2, 0.85], rim: [0x90a8b8, 0.3], mote: [0.55, 0.62, 0.66], plume: null } },
});
function buildDrydock(S, r) {
  const A = ARENA, HY0 = 7.6, HY = 9;
  mapSetup(S, { sky: [[0, '#24466f'], [0.34, '#5a8cb8'], [0.52, '#a6cade'], [0.6, '#f0e2c8'], [0.64, '#dde6e6'], [0.7, '#93a7b2'], [1, '#5c6a74']], fog: [0xb8d0dc, 80, 360], hemi: [0xdcecfa, 0x7c8890, 0.8], sun: [0xffeccf, 1.55], rim: [0x8fd8f5, 0.4], ground: dockGround(), rough: 0.7, metal: 0.12 });
  const white = mat(0xe6eaec, { roughness: 0.35, metalness: 0.15 }), trim = mat(0x2a3138, { roughness: 0.4, metalness: 0.6 }), steelB = mat(0x5c6e7c, { metalness: 0.6, roughness: 0.45 }), under = mat(0x3d4b58, { metalness: 0.5, roughness: 0.6 }), yel = mat(0xf2b01a, { metalness: 0.3, roughness: 0.5 });
  const panel = new THREE.MeshStandardMaterial({ map: panelTexture('#bcc6cd', 'rgba(70,88,100,.6)'), roughness: 0.42, metalness: 0.2 }), hullM = new THREE.MeshStandardMaterial({ map: panelTexture('#7f93a3', 'rgba(26,38,50,.7)', 'rgba(200,225,235,.35)'), roughness: 0.5, metalness: 0.45 }), stripeM = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.7, metalness: 0.3 });
  const teal = glow(0x5ff3e6), warm = glow(0xffb45a), red = glow(0xff4a3a);
  const lit = (w, h, d, m, x, y, z) => { const b = box(w, h, d, m, x, y, z); b.castShadow = false; sadd(b); return b; };
  // skyline: towers and far cranes inland, the open sea and two ships to the south
  const farT = mat(0x7a93a6, { roughness: 0.8, metalness: 0.2 });
  for (let i = 0; i < 40; i++) {
    const a = Math.PI + (i + 0.5) / 40 * Math.PI + (r() - 0.5) * 0.05, d = 190 + r() * 50, x = Math.cos(a) * d * 1.1, z = Math.sin(a) * d;
    if (i % 4 === 1) { const h = 46 + r() * 20; for (const s of [-1, 1]) { const l = box(3, h, 3, farT, x + s * 14 * Math.sin(a), h / 2, z - s * 14 * Math.cos(a)); l.castShadow = l.receiveShadow = false; sadd(l); } const b = box(4, 4, 40, farT, x, h, z); b.rotation.y = -a; b.castShadow = b.receiveShadow = false; sadd(b); }
    else { const h = 30 + r() * 70, w = 10 + r() * 14, m = box(w, h, w, farT, x, h / 2 - 1, z); m.castShadow = m.receiveShadow = false; sadd(m); if (i % 2) lit(0.8, h * 0.8, 0.8, teal, x + (x > 0 ? -1 : 1) * w / 2, h * 0.45, z + w / 2); }
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(440, 116), new THREE.MeshStandardMaterial({ color: lin(0x2a6478), roughness: 0.28, metalness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.02, A + 3 + 58); S.add(sea);
  for (const [x, z, l] of [[-90, A + 78, 70], [70, A + 96, 90]]) { const h = box(l, 9, 14, farT, x, 4.5, z); h.castShadow = false; sadd(h); const t = box(l * 0.2, 10, 10, farT, x - l * 0.25, 14, z); t.castShadow = false; sadd(t); lit(l * 0.18, 0.8, 0.3, teal, x - l * 0.25, 16, z - 5.1); }
  // the yard walls: clean panels with a light strip on three sides, the quay's low parapet and bollards on the south
  for (const [x, z, w, d] of [[0, -A - 1.5, A * 2 + 6, 2], [-A - 1.5, 0, 2, A * 2 + 6], [A + 1.5, 0, 2, A * 2 + 6]]) { sadd(tbox(w, 9, d, panel, x, 4.5, z, 12), 1); addCol(x, z, w, d, 0, 9); lit(w + 0.1, 0.25, d + 0.1, teal, x, 7.5, z); sadd(box(w + 0.3, 0.4, d + 0.3, trim, x, 9.2, z)); }
  sadd(box(A * 2 + 6, 1.4, 1.6, white, 0, 0.7, A + 1.3), 1); addCol(0, A + 1.3, A * 2 + 6, 1.6, 0, 40); sadd(tbox(A * 2 + 6, 0.5, 0.2, stripeM, 0, 0.9, A + 0.42, 2)); lit(A * 2 + 6, 0.1, 0.1, teal, 0, 1.45, A + 0.6); // (the box that stops you is taller than the parapet: nobody hops into the sea)
  for (let x = -A + 10; x < A; x += 16) { const b = cyl(0.55, 0.7, 1.1, trim, 10); b.position.set(x, 1.95, A + 1.3); sadd(b); }
  // ----- the hull: a deck 9 m up on keel blocks and shores, plated in some bays, open frames in the others, a hatch amidships -----
  const slab = (x0, x1, z0, z1) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; sadd(tbox(x1 - x0, HY - HY0 - 0.3, z1 - z0, hullM, cx, (HY0 + 0.3 + HY) / 2, cz, 12), 1); sadd(box(x1 - x0, 0.3, z1 - z0, under, cx, HY0 + 0.15, cz), 1); addCol(cx, cz, x1 - x0, z1 - z0, HY0, HY); };
  slab(-60, -6, -13, 13); slab(6, 34, -13, 13); slab(-6, 6, -13, -4); slab(-6, 6, 4, 13); slab(34, 48, -9, 9); slab(48, 60, -5, 5);
  // frames and the keel girder under the deck (above every head: nothing to bump into)
  for (let x = -56; x <= 32; x += 8) if (Math.abs(x) > 7) sadd(box(0.6, 0.9, 25.4, steelB, x, HY0 - 0.45, 0));
  sadd(box(52, 1, 1.4, steelB, -33, HY0 - 0.5, 0)); sadd(box(52, 1, 1.4, steelB, 33, HY0 - 0.5, 0)); sadd(box(0.6, 0.9, 17.4, steelB, 41, HY0 - 0.45, 0)); sadd(box(0.6, 0.9, 9.4, steelB, 54, HY0 - 0.45, 0));
  // keel blocks down the middle, shores along both sides
  for (const x of [-52, -36, -20, 20, 41, 54]) { sadd(box(3, HY0, 3, trim, x, HY0 / 2, 0), 1); addCol(x, 0, 3, 3, 0, HY0); sadd(tbox(3.1, 0.8, 3.1, stripeM, x, 1.2, 0, 1.6)); }
  for (const x of [-44, -28, -12, 12, 28]) for (const s of [-1, 1]) { sadd(box(1.6, HY0, 1.6, steelB, x, HY0 / 2, s * 10.5), 1); addCol(x, s * 10.5, 1.6, 1.6, 0, HY0); sadd(box(2.4, 0.5, 2.4, trim, x, 0.25, s * 10.5)); }
  // plated bays: the hull's side from the ground to a bulwark above the deck, with a light strip; elsewhere bare frames stand along the deck's edge
  const plates = { '-1': [[-58, -40], [-14, 10]], 1: [[-58, -42], [-16, 4], [24, 34]] }, open = { '-1': [-24, 24], 1: [16, -30] };
  for (const s of [-1, 1]) {
    for (const [x0, x1] of plates[s]) { const cx = (x0 + x1) / 2, z = s * 12.65; sadd(tbox(x1 - x0, 9.4, 0.7, hullM, cx, 5.5, z, 12), 1); sadd(box(x1 - x0 + 0.2, 0.8, 0.9, trim, cx, 0.4, z), 1); addCol(cx, z, x1 - x0, 0.9, 0, 10.2); lit(x1 - x0, 0.2, 0.1, teal, cx, 8.3, z + s * 0.4); sadd(box(x1 - x0 + 0.2, 0.25, 0.9, trim, cx, 10.3, z)); }
    { let a = -60; for (const [x0, x1] of [...plates[s], [34, 34]]) { if (x0 > a) { const cx = (a + x0) / 2; sadd(tbox(x0 - a, 3.2, 0.7, hullM, cx, HY - 1.6, s * 12.65, 12), 1); addCol(cx, s * 12.65, x0 - a, 0.7, HY - 3.2, HY); lit(x0 - a, 0.15, 0.1, teal, cx, HY - 0.7, s * 13.02); } a = x1; } }
    for (const [x0, x1, z] of [[34, 48, 8.65], [48, 60, 4.65]]) { sadd(tbox(x1 - x0, 3.2, 0.7, hullM, (x0 + x1) / 2, HY - 1.6, s * z, 12), 1); addCol((x0 + x1) / 2, s * z, x1 - x0, 0.7, HY - 3.2, HY); lit(x1 - x0, 0.15, 0.1, teal, (x0 + x1) / 2, HY - 0.7, s * (z + 0.37)); }
    for (let x = -57; x <= 33; x += 6) { if (plates[s].some(([a, b]) => x > a - 1 && x < b + 1) || open[s].some(o => Math.abs(x - o) < 5.5)) continue; sadd(box(0.8, 3.6, 0.8, white, x, HY + 1.8, s * 12.5), 1); addCol(x, s * 12.5, 0.8, 0.8, HY, HY + 3.6); lit(0.9, 0.25, 0.9, teal, x, HY + 3.3, s * 12.5); }
    for (const [x, z] of [[37, 8.6], [45, 8.6], [51, 4.6], [57, 4.6]]) { sadd(box(0.7, 2.6, 0.7, white, x, HY + 1.3, s * z), 1); addCol(x, s * z, 0.7, 0.7, HY, HY + 2.6); }
  }
  // the hatch's coaming, the bridge tower aft, deck modules and a plate stack as cover on deck
  for (const [x, z, w, d] of [[0, -4.3, 13.2, 0.6], [0, 4.3, 13.2, 0.6], [-6.3, 0, 0.6, 8], [6.3, 0, 0.6, 8]]) { sadd(box(w, 0.5, d, white, x, HY + 0.25, z), 1); addCol(x, z, w, d, HY, HY + 0.5); lit(w, 0.08, d, teal, x, HY + 0.52, z); }
  sadd(tbox(14, 10, 12, hullM, -39, HY + 5, 0, 12), 1); addCol(-39, 0, 14, 12, HY, HY + 10); lit(14.1, 1.2, 12.1, teal, -39, HY + 7.6, 0); sadd(box(15, 0.5, 13, trim, -39, HY + 10.25, 0)); sadd(box(8, 3, 7, white, -39, HY + 12, 0), 1);
  { const m = cyl(0.15, 0.25, 9, trim, 6); m.position.set(-39, HY + 18, 0); sadd(m); const b = halo(0xff4a3a, 2.4, 0.9); b.position.set(-39, HY + 22.7, 0); S.add(b); sadd(box(4.4, 0.3, 1, white, -36, HY + 14, 0)); }
  for (const [x, z, w, h, d, m] of [[-18, 7, 6, 3, 4, white], [16, -7, 6, 3, 4, white], [28, 5, 5, 1.6, 4, steelB], [41, 0, 4, 2.4, 5, trim], [-55, -8, 4, 1.6, 5, steelB]]) { sadd(box(w, h, d, m, x, HY + h / 2, z), 1); addCol(x, z, w, d, HY, HY + h); if (m === white) lit(w + 0.05, 0.12, d + 0.05, teal, x, HY + h - 0.5, z); }
  // gangways up to the deck from both sides: the enemy climbs by them too
  const DK = { x0: -60.5, x1: 60.5, z0: -13.5, z1: 13.5, y: HY, far: 40, ramps: [rampZ(-24, -37, -13, HY, 7, steelB), rampZ(16, 37, 13, HY, 7, steelB)] }; DECKS.push(DK);
  for (const [x, z0, s] of [[-24, -13, -1], [16, 13, 1]]) { for (const f of [0.3, 0.62]) for (const sx of [-1, 1]) sadd(box(0.5, HY * (1 - f) - 0.4, 0.5, trim, x + sx * 3, (HY * (1 - f) - 0.4) / 2, z0 + s * 24 * f)); for (const sx of [-1, 1]) { const rl = box(0.15, 0.15, 25.6, yel, x + sx * 3.4, HY / 2 + 0.9, z0 + s * 12); rl.rotation.x = s * Math.atan2(HY, 24); sadd(rl); } }
  // work lights under the hull: warm against the steel
  for (const x of [-44, -12, 28]) { lit(1.4, 0.3, 1.4, warm, x, HY0 - 1.1, 0); const h = halo(0xffc070, 3.5, 0.45); h.position.set(x, HY0 - 1.4, 0); S.add(h); const pool = new THREE.Mesh(new THREE.CircleGeometry(8, 22), new THREE.MeshBasicMaterial({ color: lin(0x6a4a2a), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(x + 4, 0.06, 0); S.add(pool); }
  // two goliath cranes straddle the hull: legs to hide behind, the girder far overhead
  for (const gx of [-40, 40]) {
    for (const s of [-1, 1]) { sadd(box(3.5, 40, 3.5, white, gx, 20, s * 46), 1); addCol(gx, s * 46, 3.5, 3.5, 0, 40); sadd(box(8, 2, 5, trim, gx, 1, s * 46), 1); addCol(gx, s * 46, 8, 5, 0, 2); lit(0.3, 30, 0.3, teal, gx - 1.8, 22, s * 46 - s * 1.8); sadd(tbox(3.7, 1.2, 3.7, stripeM, gx, 3, s * 46, 1.8)); }
    sadd(box(6, 4.5, 98, white, gx, 42.2, 0), 1); sadd(box(6.4, 0.6, 99, trim, gx, 39.8, 0)); lit(0.2, 0.3, 96, teal, gx - 3.05, 42, 0);
    const tz = gx < 0 ? 18 : -22; sadd(box(7, 2.4, 5, steelB, gx, 38.4, tz)); const c = cyl(0.12, 0.12, 12, trim, 5); c.position.set(gx, 31.2, tz); sadd(c); sadd(box(2, 2.4, 1.4, yel, gx, 24.2, tz));
    for (const s of [-1, 1]) { const b = halo(0xff4a3a, 2.6, 0.9); b.position.set(gx, 45.2, s * 48); S.add(b); }
  }
  // ----- the thruster test stand in the north-east: the engine in its cradle fires west down a scorched strip into a blast deflector -----
  const P = HZ.pit, tx = P.x + P.w / 2, tz = P.z;
  sadd(tbox(14, 9, 14, panel, tx + 9, 4.5, tz, 12), 1); addCol(tx + 9, tz, 14, 14, 0, 9); sadd(box(14.4, 0.5, 14.4, trim, tx + 9, 9.25, tz)); lit(0.15, 0.25, 14.1, teal, tx + 1.95, 7.5, tz);
  { const nz = cyl(3.5, 2.1, 7, steelB, 18); nz.rotation.z = Math.PI / 2; nz.position.set(tx - 1.5, 4.6, tz); sadd(nz, 1); addCol(tx - 1.5, tz, 7, 6.6, 0, 8.2); const rg = cyl(3.7, 3.7, 0.5, trim, 18); rg.rotation.z = Math.PI / 2; rg.position.set(tx - 4.9, 4.6, tz); sadd(rg);
    for (const s of [-1, 1]) { sadd(box(5, 4.6, 0.8, trim, tx - 1, 2.3, tz + s * 3.6), 1); } }
  const core = new THREE.Mesh(new THREE.CircleGeometry(3.1, 20), new THREE.MeshBasicMaterial({ color: lin(0x8fdcff).multiplyScalar(HDR_GLOW) })); core.rotation.y = -Math.PI / 2; core.position.set(tx - 5.2, 4.6, tz); S.add(core);
  const ch = halo(0x7fd8ff, 9, 0.45); ch.position.set(tx - 6, 4.6, tz); S.add(ch);
  for (const s of [-1, 1]) { sadd(tbox(P.w, 0.6, 0.8, stripeM, P.x, 0.3, tz + s * (P.d / 2 + 0.4), 1.6), 1); addCol(P.x, tz + s * (P.d / 2 + 0.4), P.w, 0.8, 0, 0.6); }
  const dx = P.x - P.w / 2 - 3; sadd(box(3, 9, 16, trim, dx, 4.5, tz), 1); addCol(dx, tz, 3, 16, 0, 9); { const d = box(0.6, 10.5, 15.6, steelB, dx + 2.6, 4.6, tz); d.rotation.z = -0.32; sadd(d, 1); } sadd(tbox(3.2, 1, 16.2, stripeM, dx, 8.6, tz, 2));
  // fuel spheres and their pipes in the corner behind the stand
  for (const [x, z] of [[88, -92], [97, -78]]) { const s = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 12), white); s.position.set(x, 6.4, z); s.castShadow = true; sadd(s, 1); const b = cyl(3, 3.6, 1.6, trim, 14); b.position.set(x, 0.8, z); sadd(b); addCol(x, z, 8, 8, 0, 11); const g = cyl(5.05, 5.05, 0.3, teal, 18); g.position.set(x, 6.4, z); g.castShadow = false; sadd(g); }
  { const p = cyl(0.5, 0.5, 20, steelB, 8); p.rotation.z = Math.PI / 2; p.position.set(80, 9.6, -86); sadd(p); }
  // ----- container canyons along the west and north edges, a row in the east -----
  const cm = ['#dfe5e8', '#2f6f8f', '#1f8f9c', '#e08a2c'].map(c => new THREE.MeshStandardMaterial({ map: contTexture(c), roughness: 0.6, metalness: 0.35 })), cpick = () => { const v = r(); return cm[v < 0.4 ? 0 : v < 0.7 ? 1 : v < 0.9 ? 2 : 3]; };
  const stack = (x, z, rot, n) => { for (let l = 0; l < n; l++) solidBox(12.2, 2.6, 2.6, cpick(), x, l * 2.6, z, rot ? Math.PI / 2 : 0); };
  for (let z = -91; z <= 91; z += 13) stack(-102.5, z, 1, r() < 0.45 ? 3 : 2);
  for (const z of [-91, -78, -52, -39, -13, 0, 26, 39, 65, 78]) stack(-89, z, 1, r() < 0.3 ? 3 : 2);
  wkSeg('cont', -89, 13, 12.6, 1, 0xdfe5e8); wkSeg('cont', -89, 52, 12.6, 1, 0x2f6f8f);
  for (let x = -76; x <= -11; x += 13) stack(x, -102.5, 0, r() < 0.45 ? 3 : 2);
  for (const x of [-70, -57, -31]) stack(x, -89, 0, 2); wkSeg('cont', -18, -89, 12.6, 0, 0x1f8f9c);
  for (let z = -39; z <= 39; z += 13) stack(102.5, z, 1, r() < 0.45 ? 3 : 2);
  for (const z of [-26, 26]) stack(90, z, 1, 2); wkSeg('cont', 90, -52, 12.6, 1, 0xdfe5e8); wkSeg('cont', -30, 96, 12.6, 0, 0x2f6f8f); stack(40, 98, 0, 2); stack(-84, 96, 0, 1);
  // low clean barriers and hull-plate stacks on the aprons: something to duck behind on the long sight lines
  for (const [x, z, ry] of [[-6, -34, 0], [46, -40, 1], [-82, -38, 1], [82, -14, 0], [-40, 31, 0], [30, 32, 1], [-10, 80, 0], [74, 40, 1], [-40, -70, 0], [20, -56, 0]]) { const w = ry ? 2 : 6, d = ry ? 6 : 2; sadd(box(w, 1.4, d, white, x, 0.7, z), 1); addCol(x, z, w, d, 0, 1.4); lit(w + 0.05, 0.1, d + 0.05, teal, x, 1.2, z); sadd(box(w - 0.6, 0.3, d - 0.6, trim, x, 1.5, z)); }
  for (const [x, z, n] of [[-34, -52, 3], [62, -50, 2], [-58, 32, 2], [56, 29, 3], [8, 40, 2], [-22, 70, 3]]) { addCol(x, z, 7, 4, 0, n * 0.9); for (let l = 0; l < n; l++) sadd(box(7 - l * 0.3, 0.8, 4 - l * 0.2, l % 2 ? steelB : under, x + (r() - 0.5) * 0.4, l * 0.9 + 0.4, z), 1); }
  // blast screens (panels that can be blown open), glass, fences
  for (const x of [-64, -56]) wkSeg('wall', x, -36, 8, 0); for (const x of [58, 66]) wkSeg('wall', x, -30, 8, 0); for (const z of [30, 38]) wkSeg('wall', -20, z, 8, 1); for (const x of [58, 66]) wkSeg('wall', x, 34, 8, 0);
  for (const x of [-6, 0, 6]) wkSeg('glass', x, -54, 6, 0); for (const z of [-27, -21]) wkSeg('glass', 84, z, 6, 1); for (const x of [-9, -3, 3]) wkSeg('glass', x, 42, 6, 0); for (const z of [-3, 3]) wkSeg('glass', -84, z, 6, 1);
  for (const x of [-71, -65, -59, -53]) wkSeg('fence', x, 52, 6, 0); for (const z of [45, 51, 57]) wkSeg('fence', 44, z + 36, 6, 1); for (const x of [16, 22, 28]) wkSeg('fence', x, -70, 6, 0);
  // warm work lamps (four with a real light), slim light posts and two billboards: all of them topple
  for (const [x, z, l] of [[-10, -44, 1], [52, -46, 1], [-52, 40, 1], [28, 46, 1], [-70, -70, 0], [84, 20, 0]]) workLamp(S, x, z, l);
  for (const [x, z] of [[-80, -56], [-80, 30], [80, 76], [-20, 100], [30, 100], [84, -56], [0, -94], [-50, 88]]) { const o = wkTop('post', x, z, 0), h = halo(0x7ff6ee, 5, 0.45); h.position.set(x, 8.5, z); S.add(h); o.fx.push(h); }
  wkTop('sign', -66, -62, 0); wkTop('sign', 82, 14, Math.PI / 2);
  // the engine's core flickers, and roars white while it fires
  HZ.V.tick = () => { const er = HZ.erupt > 0, k = er ? 1.7 + Math.random() * 0.6 : 0.2 + Math.sin(HZ.ct * 9) * 0.03 + Math.sin(HZ.ct * 23) * 0.025; core.material.color.copy(lin(er ? 0xe8f8ff : 0x2f9fe0)).multiplyScalar(HDR_GLOW * k); ch.scale.setScalar(er ? 34 + Math.random() * 6 : 9); };
}
