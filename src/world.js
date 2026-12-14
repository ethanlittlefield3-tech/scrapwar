// ---------- renderer, scene, arena ----------
const R = { r: null, scene: null, cam: null, sun: null, fpRig: null, menuScene: null, menuCam: null };
const COL = []; // static boxes {x0,x1,z0,z1,y0,y1,pid?}
const RAMPS = []; // {x0,x1,z0,z1,axis,h0,h1}
const STATIC_MESHES = []; // for hitscan blocking
const MAT = {};
// hex colors are authored as sRGB: convert to linear so they render as picked (three r128 takes hex as linear)
function lin(c) { return new THREE.Color(c).convertSRGBToLinear(); }
function mat(c, o = {}) { const k = c + JSON.stringify(o); if (MAT[k]) return MAT[k]; const m = new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.75, metalness: 0.35 }, o)); m.color = lin(c); if (o.emissive !== undefined) m.emissive = lin(o.emissive); return MAT[k] = m; }
// glowing parts are HDR so the bloom (post.js) picks them out and nothing else
function glow(c) { const k = 'g' + c; return MAT[k] || (MAT[k] = new THREE.MeshBasicMaterial({ color: lin(c).multiplyScalar(HDR_GLOW) })); }
function box(w, h, d, m, x = 0, y = 0, z = 0) { const me = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); me.position.set(x, y, z); me.castShadow = true; me.receiveShadow = true; return me; }
function cyl(rt, rb, h, m, seg = 10) { const me = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m); me.castShadow = true; return me; }

function initRenderer() {
  const r = new THREE.WebGLRenderer({ canvas: $('cv'), antialias: true, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(devicePixelRatio, 1.6));
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  r.outputEncoding = THREE.sRGBEncoding; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
  R.r = r;
  const cam = new THREE.PerspectiveCamera(78, 1, 0.1, 400); R.cam = cam;
  const fit = () => { const w = innerWidth, h = innerHeight; r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); if (R.menuCam) { R.menuCam.aspect = w / h; R.menuCam.updateProjectionMatrix(); } const g = $('glass'); g.width = w; g.height = h; drawCracks(); };
  addEventListener('resize', fit);
  R.fit = fit;
}

function skyTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#1d1430'); g.addColorStop(0.38, '#6b2f3a'); g.addColorStop(0.55, '#e0662a'); g.addColorStop(0.62, '#ffb35a'); g.addColorStop(0.7, '#5a3426'); g.addColorStop(1, '#22150f');
  x.fillStyle = g; x.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#4a3a2c'; x.fillRect(0, 0, 512, 512);
  const r = mulberry(7);
  for (let i = 0; i < 2600; i++) { const v = 40 + r() * 50 | 0; x.fillStyle = `rgba(${v + 30},${v + 10},${v - 8},${0.25 + r() * 0.4})`; const s = 1 + r() * 6; x.fillRect(r() * 512, r() * 512, s, s); }
  for (let i = 0; i < 14; i++) { x.strokeStyle = 'rgba(30,22,16,.16)'; x.lineWidth = 3 + r() * 6; x.beginPath(); x.moveTo(r() * 512, r() * 512); x.lineTo(r() * 512, r() * 512); x.stroke(); }
  for (let i = 0; i < 30; i++) { x.fillStyle = 'rgba(15,12,10,.4)'; x.beginPath(); x.ellipse(r() * 512, r() * 512, 10 + r() * 40, 6 + r() * 25, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(14, 14); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function rustTexture(base) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 9; i++) { x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(i * 14 + 2, 0, 3, 128); }
  for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(${120 + rnd(60)},${50 + rnd(30)},20,${rnd(0.35)})`; x.beginPath(); x.arc(rnd(128), rnd(128), rnd(1, 7), 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}

function addCol(x, z, w, d, y0, y1, extra) { const c = Object.assign({ x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, y0, y1 }, extra || {}); COL.push(c); return c; }
function solidBox(w, h, d, m, x, y, z, rotY = 0) {
  const me = box(w, h, d, m, x, y + h / 2, z); me.rotation.y = rotY; sadd(me, 1);
  const s = Math.abs(Math.sin(rotY)) > 0.5; addCol(x, z, s ? d : w, s ? w : d, y, y + h); return me;
}

// static geometry is batched: every mesh added with sadd() is merged with the others that share its material, to keep draw calls low
const SBATCH = [];
function sadd(me, solid) { me.updateMatrix(); SBATCH.push([me, solid]); return me; }
function mergeGeo(list) {
  let nv = 0, ni = 0; for (const me of list) { const g = me.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let vo = 0, io = 0;
  for (const me of list) {
    const g = me.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; nm.getNormalMatrix(me.matrix);
    for (let i = 0; i < P.count; i++) { const j = (vo + i) * 3; v.fromBufferAttribute(P, i).applyMatrix4(me.matrix); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z; if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z; } if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); } }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count; g.dispose();
  }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); out.setIndex(new THREE.BufferAttribute(idx, 1)); out.computeBoundingSphere(); return out;
}
function flushStatic() {
  const groups = new Map();
  for (const [me, solid] of SBATCH) { const k = me.material.uuid + (solid ? 's' : '') + (me.castShadow ? 'c' : ''); let g = groups.get(k); if (!g) groups.set(k, g = { list: [], solid, sh: me.castShadow }); g.list.push(me); }
  for (const g of groups.values()) { const m = new THREE.Mesh(mergeGeo(g.list), g.list[0].material); m.castShadow = g.sh; m.receiveShadow = true; m.matrixAutoUpdate = false; R.scene.add(m); if (g.solid) STATIC_MESHES.push(m); }
  SBATCH.length = 0;
}
function panelTexture(base, line, strip) {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = base; x.fillRect(0, 0, 256, 256);
  const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(1, 'rgba(0,0,0,.07)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
  x.strokeStyle = line; x.lineWidth = 2; for (let i = 0; i <= 256; i += 64) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(256, i); x.stroke(); }
  if (strip) { x.fillStyle = strip; x.fillRect(0, 124, 256, 3); x.fillRect(124, 0, 3, 40); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function stripeTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#2b2a28'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#e0a81a';
  for (let i = -128; i < 256; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 16, 0); x.lineTo(i + 16 + 128, 128); x.lineTo(i + 128, 128); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}
function lavaTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), r = mulberry(5);
  x.fillStyle = '#ff6a12'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,230,120,.9)'); g.addColorStop(1, 'rgba(255,120,20,0)'); x.save(); x.translate(r() * 256, r() * 256); x.scale(10 + r() * 30, 6 + r() * 18); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, 7); x.fill(); x.restore(); }
  for (let i = 0; i < 26; i++) { x.fillStyle = 'rgba(60,14,4,.55)'; x.beginPath(); x.ellipse(r() * 256, r() * 256, 6 + r() * 20, 3 + r() * 10, r() * 3, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}

// the yard: junkyard in the west and middle (the old yard sits around 0,0), a clean district east of the wall at x = 56
const DISTRICT_X = 56;
// the three hazards of the map in play (mapSet moves them to where MAP.hz puts them): the press, the magnet crane and the pit (one or more burning rectangles, rs)
const HZ = { ct: 0, comp: { x: -88, z: -24, w: 12, py: 15.5, col: null }, crane: { x: -62, z: -20, ang: 0, r: 16, hy: 16, mag: 0, ta: 0, tr: 16, thy: 16, reach: [8, 29] }, pit: { x: 18, z: -88, w: 22, d: 12 }, V: null, alarmT: 0, msgT: 0 };
const COMP_CYCLE = 26, COMP_WARN = 16, COMP_SLAM = 19.5, COMP_DOWN = 19.85, COMP_RISE = 21.5, COMP_TOP = 15.5;
function compactorY(ct) { const t = ct % COMP_CYCLE; if (t < COMP_SLAM) return COMP_TOP; if (t < COMP_DOWN) { const f = (t - COMP_SLAM) / (COMP_DOWN - COMP_SLAM); return COMP_TOP * (1 - f * f); } if (t < COMP_RISE) return 0; return COMP_TOP * Math.min(1, (t - COMP_RISE) / (COMP_CYCLE - COMP_RISE)); }
function inRect(x, z, cx, cz, w, d, pad = 0) { return Math.abs(x - cx) < w / 2 + pad && Math.abs(z - cz) < d / 2 + pad; }
function inCompactor(x, z, pad = 0) { const c = HZ.comp; return inRect(x, z, c.x, c.z, c.w, c.w, pad); }
function inPit(x, z, pad = 0) { const rs = HZ.pit.rs; if (!rs) { const p = HZ.pit; return inRect(x, z, p.x, p.z, p.w, p.d, pad); } for (const q of rs) if (inRect(x, z, q[0], q[1], q[2], q[3], pad)) return true; return false; }
// one of the pit's rectangles, picked by area: [x, z, w, d]
function pitRect() { const rs = HZ.pit.rs; if (!rs || rs.length < 2) return rs ? rs[0] : [HZ.pit.x, HZ.pit.z, HZ.pit.w, HZ.pit.d]; let a = 0; for (const q of rs) a += q[2] * q[3]; let t = Math.random() * a; for (const q of rs) { t -= q[2] * q[3]; if (t <= 0) return q; } return rs[0]; }
function hazardZone(x, z, pad = 0) { return inCompactor(x, z, pad + 1) || inPit(x, z, pad + 1); }
// hazard consoles: hold the use key at one to set its hazard off now (the compactor slams, the crane drops its load where you aim, the pit erupts), then it recharges
// a console may carry its own words: ban [title, line] for the banner, tip for the prompt, busy while its hazard runs, did for the feed, face [x, z] to look at
const CONSOLES = [];
const ERUPT_T = 4.5;
function consoleBusy(c) { if (c.k === 'comp') return HZ.ct % COMP_CYCLE >= COMP_WARN; if (c.k === 'pit') return (HZ.erupt || 0) > 0; return false; }
function consoleNear(me) { for (let i = 0; i < CONSOLES.length; i++) { const c = CONSOLES[i]; if (Math.hypot(c.x - me.x, c.z - me.z) < 5 && me.y < 3) return { kind: 'hz', id: i, ready: c.cd <= 0 && !consoleBusy(c) }; } return null; }
function consoleText(it) { const c = CONSOLES[it.id]; if (!c) return ''; if (c.k === 'gate') return c.cd > 0 ? 'The north gate is moving' : `Hold ${keyGlyph('use')} to ${HZ.gate && HZ.gate.open ? 'CLOSE' : 'OPEN'} the north gate <small>(${HZ.gate && HZ.gate.open ? 'shut, enemies go round by the other gates' : 'lets the crew and the enemy through'})</small>`; if (c.cd > 0) return `${c.word} console recharging <small>(${Math.ceil(c.cd)}s)</small>`; if (consoleBusy(c)) return c.busy || (c.k === 'comp' ? 'The compactor is already coming down' : 'The pit is already erupting'); return `Hold ${keyGlyph('use')} to ${c.word} the ${c.name} <small>(${c.tip || (c.k === 'crane' ? 'drops its load where you aim' : c.k === 'pit' ? 'burns everything near the rim' : 'crushes everything inside')})</small>`; }
// tell the host which console, and for the crane, the spot on the ground the camera looks at
function consoleUse(it) { const v = new THREE.Vector3(); R.cam.getWorldDirection(v); const o = R.cam.position; let ax = null, az = null; if (v.y < -0.02) { const t = Math.min(140, -o.y / v.y); ax = o.x + v.x * t; az = o.z + v.z * t; } else { ax = o.x + v.x * 60; az = o.z + v.z * 60; } toHost({ t: 'hzuse', k: it.id, ax: +ax.toFixed(1), az: +az.toFixed(1) }); }
// jump pads: step on one and it throws the mech along its arrow ([x, z, vx, vy, vz]): two onto the central deck, two onto container tops
const JPADS = [];
// decks the enemy climbs by their ramps ({ x0, x1, z0, z1, y, ramps: [{ tx, tz, ux, uz, len, h }] }: the top of each ramp and the way down it), and lamp posts for fx.js ({ x, z, h, l, p }): each map's builder fills them
const DECKS = [], LAMPS = [];
const LANDMARKS = [];

// ---------- maps: everything that depends on the map comes from its MAPS entry (data.js starts the table with the yard, maps.js adds the others) ----------
// size: half the arena. spawn: the middle of the crew's front row. hz: where the press, the crane and the pit stand. consoles, pads, landmarks: as CONSOLES, JPADS and LANDMARKS.
// div: the line the enemy AI has to cross by a gate or a bridge ({ axis, at, hw, def, ways(), tall: only for enemies taller than this }), or none. drops: fallback enemy drop points, [this side, the far side].
// loot [x0, x1, z0, z1] and rain (half size): where wave-clear scrap and cars come down. props: what hostSpawnProps lays out. where(x, z): a name for a spot with no landmark near.
// build: the name of its builder. look: colors for the hazards. gate: it has the north gate. rad: outlines for the radar. tod: per-weather changes to TOD (fx.js)
Object.assign(MAPS[0], {
  size: 104, spawn: [0, 22], build: 'buildYard', gate: 1,
  hz: { comp: { x: -88, z: -24 }, crane: { x: -62, z: -20 }, pit: { x: 18, z: -88, w: 22, d: 12, rim: 1 } },
  consoles: [{ k: 'comp', x: -78, z: -34, max: 40, word: 'SLAM', name: 'compactor', col: 0xff4a1a }, { k: 'crane', x: -47, z: -31, max: 30, word: 'DROP', name: 'magnet crane', col: 0x6ff6ff }, { k: 'pit', x: 36, z: -79, max: 45, word: 'ERUPT', name: 'molten pit', col: 0xffa020 },
    // the north gate's two consoles, one each side of the wall: they slide the gate shut or open
    { k: 'gate', x: 49.5, z: -45, max: 3, word: 'GATE', name: 'north gate', col: 0xffb020 }, { k: 'gate', x: 64.5, z: -44, max: 3, word: 'GATE', name: 'north gate', col: 0xffb020 }],
  // two onto the central deck, two onto container tops
  pads: [[0, -15, 0, 23, 10.5], [0, 15, 0, 23, -10.5], [-24, -14.5, 0, 22, -6.5], [24, 14.5, 0, 22, 6.5]],
  landmarks: [['by the compactor', -88, -24], ['under the magnet crane', -62, -20], ['by the molten pit', 18, -88], ['on the plaza', 80, 0], ['at the north tower', 84, -66], ['at the south tower', 84, 70], ['on the deck', 0, 0]],
  // the district wall: the gates (the north one only while open) and every breach
  div: { axis: 'x', at: DISTRICT_X + 1, hw: 1, def: 0, ways() { const w = []; if (!HZ.gate || HZ.gate.open) w.push(-56); w.push(0, 56); for (const o of WK.segs) if (o.k === 'wall' && o.st >= 3) w.push(o.z); return w; } },
  drops: [[[-60, 62], [-34, -62], [30, -30], [-84, 4], [40, 72], [0, 82], [-20, -40]], [[96, -30], [96, 30], [70, -84], [70, 84], [100, 0], [74, -46]]],
  loot: [-20, 20, -10, 30], rain: 40,
  props: {
    // stacked blocks in the clean district: a wall facing the middle gate, two pylons, climbable steps by each tower. Break a low one and the rest come down
    blocks() { const b = []; for (let i = 0; i < 5; i++) for (let l = 0; l < 3; l++) b.push([68, -5.6 + i * 2.8, l]); for (const s of [-1, 1]) for (let l = 0; l < 4; l++) b.push([92, s * 16, l]); for (const s of [-1, 1]) for (let c = 0; c < 3; c++) for (let l = 0; l < 3 - c; l++) b.push([72, s * (70 - c * 2.8), l]); return b; },
    near: { crane: [['car', 3, 10, 26], ['wreck', 2, 10, 26], ['barrel', 2, 10, 26]], pit: [['car', 2, 12, 22], ['barrel', 2, 10, 20]], comp: [['car', 1, 12, 20]] },
    pillars: [[-14, -14], [14, -14], [-14, 14], [14, 14], [-40, 0], [40, 0], [0, -48], [0, 50], [-30, -46], [30, 46]],
    scatter: [['car', 9], ['van', 5], ['barrel', 10], ['crate', 12], ['car', 3, 80, 0, 16, 40]],
    // a parking row of cars right in front of the crew
    park: [[-9, 8, 'car'], [0, 8, 'van'], [9, 8, 'car']],
    depots: [[-30, -6], [22, -46], [-62, 40], [40, 30], [-84, -50], [96, -24], [100, 78]], tanks: 3,
  },
  where(x, z) {
    const ns = z < -35 ? 'north' : z > 35 ? 'south' : '', ew = x > DISTRICT_X ? '' : x < -35 ? 'west' : x > 25 ? 'east' : '';
    if (x > DISTRICT_X) return 'in the ' + (ns ? ns + ' ' : '') + 'district';
    return ns || ew ? `in the ${ns}${ns && ew ? '-' : ''}${ew} yard` : 'in the middle of the yard';
  },
});
// put a map in play: its size, its hazards, its consoles, pads and landmarks. An id nobody knows is the yard
function mapSet(id) {
  MAP = MAPS.find(m => m.id === id) || MAPS[0]; ARENA = MAP.size; const h = MAP.hz, p = h.pit;
  Object.assign(HZ.comp, { x: h.comp.x, z: h.comp.z, name: h.comp.name || 'Compactor' });
  Object.assign(HZ.crane, { x: h.crane.x, z: h.crane.z, reach: h.crane.reach || [8, 29] });
  Object.assign(HZ.pit, { x: p.x, z: p.z, w: p.w, d: p.d, rs: p.rs || [[p.x, p.z, p.w, p.d]], name: p.name || 'Molten Pit', look: p.look || 'lava' });
  CONSOLES.length = 0; for (const c of MAP.consoles) CONSOLES.push(Object.assign({}, c, { cd: 0 }));
  JPADS.length = 0; JPADS.push(...MAP.pads); LANDMARKS.length = 0; LANDMARKS.push(...MAP.landmarks);
  return MAP;
}
function mapId(id) { return MAPS.some(m => m.id === id) ? id : MAPS[0].id; }
// which side of the map's dividing line a spot is on (true everywhere on a map with none)
function mapSide(x, z) { const D = MAP.div; return !D || (D.axis === 'x' ? x : z) < D.at; }
// where wave-clear scrap comes down: in the map's loot box, clear of the hazards
function lootSpot() { const L = MAP.loot; let x = 0, z = 0; for (let i = 0; i < 12; i++) { x = rnd(L[0], L[1]); z = rnd(L[2], L[3]); if (!hazardZone(x, z, 2)) break; } return [x, z]; }

// free the GPU memory of the last match's scene. Cached materials (MAT) stay, so their shaders don't recompile
function disposeScene(S) {
  if (!S) return; if (S.background && S.background.isTexture) S.background.dispose(); if (S.environment) S.environment.dispose(); const keep = new Set([...Object.values(MAT), ...(typeof HALO !== 'undefined' ? Object.values(HALO) : [])]);
  S.traverse(o => { if (o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); if (!keep.has(m)) m.dispose(); } });
}
// build the arena of a match: map is a MAPS id (none, or one nobody knows: the yard)
function buildArena(seed, map) {
  mapSet(map); disposeScene(R.scene);
  const S = new THREE.Scene(); R.scene = S; COL.length = 0; RAMPS.length = 0; DECKS.length = 0; LAMPS.length = 0; STATIC_MESHES.length = 0; SBATCH.length = 0; wkReset(); HZ.V = {};
  const r = mulberry(seed);
  ({ buildYard, buildFoundry, buildDrydock })[MAP.build](S, r);
  buildHazards(S);
  wkBuild(S);
  if (MAP.seal) sealWalls();
  flushStatic();
  // first person rig (arms attach to the camera)
  S.add(R.cam);
  return r;
}
function buildYard(S, r) {
  S.background = skyTexture();
  S.fog = new THREE.Fog(0x8a4630, 50, 250);
  // warm low sun for the key, a dusky violet sky fill so shade reads cool, warm bounce off the dirt
  S.add(new THREE.HemisphereLight(0xc8b4c8, 0x4a2c1c, 0.85));
  const sun = new THREE.DirectionalLight(0xffa060, 1.8); sun.position.set(-60, 45, -40); sun.castShadow = true;
  sun.shadow.mapSize.set(QL[QCUR].map, QL[QCUR].map); sun.castShadow = QL[QCUR].sh; const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.far = 240; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  S.add(sun); S.add(sun.target); R.sun = sun;
  const rim = new THREE.DirectionalLight(0x6a8cff, 0.55); rim.position.set(50, 30, 60); S.add(rim);
  // ground
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(440, 440), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, metalness: 0.05 }));
  gnd.material.map.repeat.set(18, 18); gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; S.add(gnd); STATIC_MESHES.push(gnd);
  // distant skyline: junk heaps to the west, clean towers to the east
  const far = mat(0x2a1a14, { roughness: 1 }), farT = mat(0x1c1a22, { roughness: 0.8, metalness: 0.2 });
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * Math.PI * 2, ca = Math.cos(a), d = ca > 0.55 ? 205 + rnd(40) : 160 + rnd(50);
    if (ca > 0.55) { const h = rnd(30, 90), w = rnd(10, 22); const m = box(w, h, w, farT, ca * d, h / 2 - 1, Math.sin(a) * d); m.castShadow = m.receiveShadow = false; sadd(m); if (i % 2) { const s = box(0.8, h * 0.8, 0.8, glow(0x5ff3e6), ca * d - w / 2, h * 0.45, Math.sin(a) * d - w / 2); s.castShadow = false; sadd(s); } }
    else { const h = rnd(8, 30); const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(10, 24), h, 5), far); m.position.set(ca * d, h / 2 - 1, Math.sin(a) * d); sadd(m); }
  }
  const cont = [rustTexture('#7a3d22'), rustTexture('#2f4a5a'), rustTexture('#5a5f2f'), rustTexture('#6b2222')].map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.4 }));
  const contBox = (x, z, rot, stack) => { const m = cont[Math.floor(r() * 4)]; solidBox(12.2, 2.6, 2.6, m, x, 0, z, rot); if (stack) solidBox(12.2, 2.6, 2.6, cont[Math.floor(r() * 4)], x, 2.6, z, rot); };
  // junkyard outer wall of stacked containers (west, and the north and south up to the district)
  for (let k = -ARENA; k < DISTRICT_X - 4; k += 13) { for (const zs of [-1, 1]) { const h = r() < 0.4 ? 5.2 : 2.6; solidBox(12.6, h, 3, cont[Math.floor(r() * 4)], k + 6.5, 0, zs * (ARENA + 1.5)); } }
  for (let k = -ARENA; k < ARENA; k += 13) { const h = r() < 0.4 ? 5.2 : 2.6; solidBox(3, h, 12.6, cont[Math.floor(r() * 4)], -ARENA - 1.5, 0, k + 6.5); }
  // the old yard's wall, now a broken inner ring with gaps to run through
  for (let side = 0; side < 4; side++) for (let k = -72; k < 72; k += 13) {
    const along = k + 6.5, h = r() < 0.4 ? 5.2 : 2.6, skip = r() < 0.38, mi = Math.floor(r() * 4), m = cont[mi];
    if (side === 3 || skip) continue;
    const x = side < 2 ? along : -73.5, z = side < 2 ? (side === 0 ? -73.5 : 73.5) : along;
    if (side < 2 && along > 44) continue; if (side === 2 && along > -42 && along < -4) continue; if (side === 0 && along > -2 && along < 34) continue;
    // every other single-height container in the ring can be blown open (it leaves a crushed, walkable wreck)
    if (h < 3 && ((k + 72) / 13 + side) % 2 === 0) { wkSeg('cont', x, z, 12.6, side < 2 ? 0 : 1, CONT_TINT[mi]); continue; }
    if (side < 2) solidBox(12.6, h, 3, m, x, 0, z); else solidBox(3, h, 12.6, m, x, 0, z);
  }
  // central deck with ramps
  const steel = mat(0x5b5550, { metalness: 0.6, roughness: 0.6 }), dark = mat(0x2b2724), yel = mat(0xffc21a);
  sadd(box(26, 0.8, 12, steel, 0, 5.1, 0), 1); addCol(0, 0, 26, 12, 4.7, 5.5);
  for (const sx of [-11, 11]) for (const sz of [-4.5, 4.5]) { sadd(box(1, 4.7, 1, dark, sx, 2.35, sz), 1); addCol(sx, sz, 1, 1, 0, 4.7); }
  for (const sz of [-5.8, 5.8]) { sadd(box(26, 0.15, 0.15, yel, 0, 6.5, sz)); for (let x = -12; x <= 12; x += 4) sadd(box(0.15, 1, 0.15, dark, x, 6, sz)); }
  for (const sx of [-1, 1]) {
    const len = 14, x0 = sx * 13, x1 = sx * (13 + len);
    const rp = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.6, 7), steel);
    rp.position.set((x0 + x1) / 2, 2.6, 0); rp.rotation.z = -sx * Math.atan2(5.5, len); rp.castShadow = rp.receiveShadow = true; sadd(rp, 1);
    RAMPS.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: -3.5, z1: 3.5, hx: sx, len, h: 5.5, xs: x0 });
  }
  DECKS.push({ x0: -13.5, x1: 13.5, z0: -6.5, z1: 6.5, y: 5.5, ramps: [-1, 1].map(sx => ({ tx: sx * 13, tz: 0, ux: sx, uz: 0, len: 14, h: 5.5 })) });
  // crane wreck
  const crane = mat(0xc98a1a, { metalness: 0.5 });
  const cx = -38, cz = 34;
  for (let i = 0; i < 6; i++) sadd(box(2.2, 4, 2.2, crane, cx, 2 + i * 4, cz), 1);
  addCol(cx, cz, 2.2, 2.2, 0, 24);
  const boom = box(34, 1.6, 1.6, crane, cx + 15, 22, cz - 3); boom.rotation.z = -0.35; boom.rotation.y = 0.3; sadd(boom);
  sadd(box(5, 4, 5, mat(0x8a5a1a), cx + 2, 2, cz + 4), 1); addCol(cx + 2, cz + 4, 5, 5, 0, 4);
  // scrap piles (round blockers)
  const pileM = [mat(0x3d332b, { roughness: 1 }), mat(0x4f3a2a, { roughness: 1 }), mat(0x34312e, { roughness: 1 })], junkM = [mat(0x6a5040), mat(0x444a50), mat(0x7a3020)];
  const piles = [[42, -40, 8], [-46, -36, 6], [30, 44, 6], [44, 10, 5], [-58, 14, 5], [10, -56, 6], [-20, 56, 5], [-86, 86, 7], [-40, 86, 6], [8, 94, 5], [-94, 28, 6], [-80, -86, 7], [-44, -92, 6], [46, -88, 5], [-90, 60, 5]];
  for (const [x, z, s] of piles) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.9, 7), pileM[Math.floor(r() * 3)]); m.position.set(x, s * 0.45, z); m.rotation.y = r() * 3; m.castShadow = m.receiveShadow = true; sadd(m, 1);
    addCol(x, z, s * 1.1, s * 1.1, 0, s * 0.55);
    for (let i = 0; i < 6; i++) { const j = box(rnd(1, 3), rnd(0.3, 1), rnd(1, 3), pick(junkM), x + rnd(-s, s), s * 0.3 + rnd(s * 0.4), z + rnd(-s, s)); j.rotation.set(rnd(3), rnd(3), rnd(3)); sadd(j); }
  }
  // containers inside the yard as hard cover
  const inner = [[-24, -22, 0], [24, 22, 0], [-26, 18, Math.PI / 2], [28, -20, Math.PI / 2], [0, -34, 0], [0, 36, 0], [-50, -54, 0.6], [44, 54, -0.6], [40, -62, 0], [-54, 50, Math.PI / 2],
    [-88, 70, 0], [-60, 92, 0], [-18, 90, Math.PI / 2], [24, 86, 0], [-92, 44, Math.PI / 2], [-94, -60, Math.PI / 2], [-62, -94, 0], [-16, -86, Math.PI / 2], [-70, 24, 0]];
  for (const [x, z, ry] of inner) { const rr = Math.abs(Math.sin(ry)) > 0.5 ? Math.PI / 2 : 0; contBox(x, z, rr, r() < 0.4); }
  // lamp posts for light pools
  for (const [x, z] of [[-36, -36], [36, -36], [-36, 36], [36, 36]]) {
    const o = wkTop('lamp', x, z, 0);
    const l = new THREE.PointLight(0xffb060, 1.1, 30, 2); l.position.set(x, 9.5, z); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: lin(0x6a4020), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.06, z); pool.userData.qlo = 1; pool.visible = QCUR !== 'high'; S.add(pool);
    const h = halo(0xffc070, 7, 0.5); h.position.set(x, 10, z); S.add(h); o.fx.push(l, pool, h); LAMPS.push({ x, z, h, l, p: pool });
  }
  // fences and sheet-metal walls across the yard: cover that a few shots, a thrown car or a dash tears open
  for (const x of [-9, -3, 3, 9]) wkSeg('fence', x, 46, 6, 0);
  for (const z of [9, 15, 21, 27]) wkSeg('fence', -46, z, 6, 1);
  for (const z of [-27, -21, -15, -9]) wkSeg('sheet', 48, z, 6, 1);
  for (const x of [-37, -31, -25, -19]) wkSeg('sheet', x, -60, 6, 0);
  for (const x of [-63, -57, -51]) wkSeg('sheet', x, 66, 6, 0);
  buildDistrict(S, r);
}

// the clean district: light panels, teal strips, a plaza and two towers
function buildDistrict(S, r) {
  const X0 = DISTRICT_X, W = ARENA - X0, CXD = X0 + W / 2;
  const pTex = panelTexture('#d4d9dc', 'rgba(110,125,135,.55)'), panel = new THREE.MeshStandardMaterial({ map: pTex, roughness: 0.42, metalness: 0.2 });
  const panelD = new THREE.MeshStandardMaterial({ map: panelTexture('#5c6670', 'rgba(20,30,40,.6)'), roughness: 0.5, metalness: 0.4 });
  const teal = glow(0x5ff3e6), white = mat(0xe6eaec, { roughness: 0.35, metalness: 0.15 }), trim = mat(0x2a3138, { roughness: 0.4, metalness: 0.6 });
  // floor tiles over the yard dirt
  const fTex = panelTexture('#bfc6cb', 'rgba(90,104,112,.6)', 'rgba(70,220,210,.55)'); fTex.repeat.set(W / 8, (ARENA * 2 + 4) / 8);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W + 2, ARENA * 2 + 4), new THREE.MeshStandardMaterial({ map: fTex, roughness: 0.55, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(CXD + 1, 0.01, 0); floor.receiveShadow = true; S.add(floor);
  const strip = (w, h, d, x, y, z) => { const m = box(w, h, d, teal, x, y, z); m.castShadow = false; sadd(m); };
  // the dividing wall, three gates
  const gates = [[-62, -50], [-8, 8], [50, 62]], segs = [[-ARENA - 2, -62], [-50, -8], [8, 50], [62, ARENA + 2]];
  // four 8 m panels in the dividing wall can be blown open: a breach is a new way through for the crew and the enemy alike
  for (const [a, b] of [[-ARENA - 2, -62], [-50, -8], [8, 50], [62, ARENA + 2]]) { const c = a < -60 ? -82 : a < 0 ? -30 : a < 60 ? 30 : 82; segs.splice(segs.findIndex(q => q[0] === a), 1, [a, c - 4], [c + 4, b]); wkSeg('wall', X0 + 1, c, 8, 1); }
  for (const [a, b] of segs) { const L = b - a, z = (a + b) / 2; sadd(box(2, 4.6, L, panel, X0 + 1, 2.3, z), 1); addCol(X0 + 1, z, 2, L, 0, 4.6); sadd(box(2.3, 0.4, L, trim, X0 + 1, 4.8, z), 1); strip(2.35, 0.18, L, X0 + 1, 1.2, z); }
  for (const [a, b] of gates) {
    for (const z of [a - 1, b + 1]) { sadd(box(2.6, 11, 2, white, X0 + 1, 5.5, z), 1); addCol(X0 + 1, z, 2.6, 2, 0, 11); strip(0.2, 10, 0.3, X0 - 0.35, 5.5, z); strip(0.2, 10, 0.3, X0 + 2.35, 5.5, z); }
    sadd(box(2.6, 1.6, b - a + 4, white, X0 + 1, 11.6, (a + b) / 2), 1); addCol(X0 + 1, (a + b) / 2, 2.6, b - a + 4, 10.8, 12.4); strip(2.7, 0.2, b - a + 4, X0 + 1, 10.75, (a + b) / 2);
  }
  // outer walls of the district
  for (const zs of [-1, 1]) { sadd(box(W + 4, 9, 2, panel, CXD + 1, 4.5, zs * (ARENA + 1.5)), 1); addCol(CXD + 1, zs * (ARENA + 1.5), W + 4, 2, 0, 9); strip(W + 4, 0.25, 2.1, CXD + 1, 7.5, zs * (ARENA + 1.5)); }
  sadd(box(2, 9, ARENA * 2 + 6, panel, ARENA + 1.5, 4.5, 0), 1); addCol(ARENA + 1.5, 0, 2, ARENA * 2 + 6, 0, 9); strip(2.1, 0.25, ARENA * 2 + 6, ARENA + 1.5, 7.5, 0);
  // plaza: raised dais, rings of light, a spire with a turning halo ring
  const PX = CXD, PZ = 0;
  for (const [ri, ro] of [[13.4, 13.9], [6.6, 6.9]]) { const g = new THREE.Mesh(new THREE.RingGeometry(ri, ro, 48), teal); g.rotation.x = -Math.PI / 2; g.position.set(PX, 0.05, PZ); g.castShadow = false; sadd(g); }
  sadd(box(10, 0.6, 10, white, PX, 0.3, PZ), 1); addCol(PX, PZ, 10, 10, 0, 0.6); for (const s of [-1, 1]) { strip(10.1, 0.12, 0.12, PX, 0.55, PZ + s * 5); strip(0.12, 0.12, 10.1, PX + s * 5, 0.55, PZ); }
  sadd(box(1.4, 16, 1.4, trim, PX, 8.6, PZ), 1); addCol(PX, PZ, 1.4, 1.4, 0.6, 16.6); strip(0.15, 15, 1.45, PX, 8.6, PZ); strip(1.45, 15, 0.15, PX, 8.6, PZ);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.12, 6, 40), teal); ring.position.set(PX, 13, PZ); S.add(ring); const hr = halo(0x5ff3e6, 10, 0.35); hr.position.set(PX, 13, PZ); S.add(hr);
  // towers
  const tower = (x, z, w, d, h) => {
    sadd(box(w, h, d, panel, x, h / 2, z), 1); addCol(x, z, w, d, 0, h);
    sadd(box(w - 4, 8, d - 4, panelD, x, h + 4, z), 1); addCol(x, z, w - 4, d - 4, h, h + 8); sadd(cyl(0.15, 0.25, 10, trim).translateX(x).translateY(h + 13).translateZ(z));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) strip(0.35, h, 0.35, x + sx * (w / 2 + 0.05), h / 2, z + sz * (d / 2 + 0.05));
    for (let y = 7; y < h; y += 7) { sadd(box(w + 0.6, 0.6, d + 0.6, trim, x, y, z)); strip(w + 0.7, 0.14, d + 0.7, x, y - 0.38, z); }
    // a canopy over the door facing the plaza
    const fz = z > 0 ? -1 : 1; sadd(box(8, 0.5, 4, white, x, 5, z + fz * (d / 2 + 2)), 1); addCol(x, z + fz * (d / 2 + 2), 8, 4, 4.75, 5.25); strip(8.1, 0.12, 0.12, x, 4.72, z + fz * (d / 2 + 4)); sadd(box(4, 4.5, 0.2, panelD, x, 2.25, z + fz * (d / 2 + 0.05)));
    const b = halo(0xff4a3a, 2.4, 0.9); b.position.set(x, h + 18.2, z); S.add(b);
  };
  tower(84, -66, 14, 14, 38); tower(84, 70, 12, 16, 30);
  // low clean cover: planters with a light strip
  for (const [x, z, ry] of [[68, -32, 0], [98, -36, 0], [68, 36, 0], [98, 40, 0], [72, -92, 1], [96, 92, 1], [100, -10, 1], [64, 18, 1]]) {
    const w = ry ? 2 : 6, d = ry ? 6 : 2; sadd(box(w, 1.4, d, white, x, 0.7, z), 1); addCol(x, z, w, d, 0, 1.4); strip(w + 0.05, 0.1, d + 0.05, x, 1.2, z); sadd(box(w - 0.6, 0.3, d - 0.6, mat(0x2f5a3a, { roughness: 0.9 }), x, 1.5, z));
  }
  // slim light posts (glow only, no extra lights)
  for (const [x, z] of [[66, -50], [66, 50], [100, -56], [100, 58], [70, -14], [70, 14]]) { const o = wkTop('post', x, z, 0), h = halo(0x7ff6ee, 5, 0.45); h.position.set(x, 8.5, z); S.add(h); o.fx.push(h); }
  // billboards on two legs: shoot or ram the legs and the whole sign comes down flat, crushing what is under it
  wkTop('sign', 78, -40, 0); wkTop('sign', 92, 46, Math.PI / 2);
  // glass storefront panels: they shatter at a touch, so they hide you but don't protect you
  for (const x of [65, 71, 77]) wkSeg('glass', x, -24, 6, 0);
  for (const x of [89, 95, 101]) wkSeg('glass', x, 26, 6, 0);
  for (const z of [-53, -47]) wkSeg('glass', 76, z, 6, 1);
  HZ.V = Object.assign(HZ.V || {}, { ring });
}

// hazards: the crushing compactor, the magnet crane and the molten pit
function buildHazards(S) {
  const V = HZ.V || (HZ.V = {}), C = HZ.comp, K = HZ.crane, P = HZ.pit, LK = MAP.look || {};
  HZ.ct = 0; HZ.alarmT = 0; HZ.msgT = 0; Object.assign(K, { ang: -0.6, r: 16, hy: 16, mag: 0, ta: -0.6, tr: 16, thy: 16, st: 'idle', timer: 6, carry: 0, tgt: 0, dtE: 0, dt: [K.x, K.z] }); C.py = COMP_TOP;
  const steel = mat(LK.steel || 0x4a4744, { metalness: 0.7, roughness: 0.45 }), dark = mat(LK.dark || 0x23201e), yel = mat(LK.frame || 0xffc21a, { metalness: 0.4, roughness: 0.5 }), stripeM = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.7, metalness: 0.3 });
  // compactor: four posts, a housing up top and a press plate that slams every 26 seconds
  const hw = C.w / 2;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(C.w + 2, C.w + 2), stripeM); pad.material.map.repeat.set(4, 4); pad.rotation.x = -Math.PI / 2; pad.position.set(C.x, 0.03, C.z); pad.receiveShadow = true; sadd(pad);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { sadd(box(1.4, 20, 1.4, yel, C.x + sx * (hw + 0.9), 10, C.z + sz * (hw + 0.9)), 1); addCol(C.x + sx * (hw + 0.9), C.z + sz * (hw + 0.9), 1.4, 1.4, 0, 20); }
  sadd(box(C.w + 3.4, 3, C.w + 3.4, steel, C.x, 21.5, C.z), 1); addCol(C.x, C.z, C.w + 3.4, C.w + 3.4, 20, 23);
  sadd(box(1.4, 10, C.w + 1, stripeM, C.x - hw - 1.6, 5, C.z), 1); addCol(C.x - hw - 1.6, C.z, 1.4, C.w + 1, 0, 10);
  const plate = new THREE.Group(); plate.add(box(C.w - 0.2, 2.2, C.w - 0.2, steel, 0, 1.1, 0)); plate.add(box(C.w, 0.4, C.w, stripeM, 0, 0.2, 0)); for (let i = -1; i <= 1; i++) plate.add(box(C.w - 0.4, 0.5, 0.6, dark, 0, 2.4, i * 3.5));
  plate.position.set(C.x, COMP_TOP, C.z); S.add(plate); V.plate = plate;
  const pist = []; for (const sx of [-1, 1]) { const p = cyl(0.55, 0.55, 1, mat(0xb8bcc0, { metalness: 0.9, roughness: 0.25 }), 12); p.position.set(C.x + sx * 2.5, 0, C.z); S.add(p); pist.push(p); } V.pist = pist;
  C.col = addCol(C.x, C.z, C.w - 0.2, C.w - 0.2, COMP_TOP, COMP_TOP + 2.6);
  const beacons = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), glow(0x551a10)); b.position.set(C.x + sx * (hw + 0.9) + 0.8 * sx, 8, C.z + sz * (hw + 0.9) + 0.8 * sz); S.add(b); const h = halo(0xff3a1a, 9, 0.95); h.position.copy(b.position); h.visible = false; S.add(h); beacons.push([b, h]); } V.beacons = beacons;
  const edge = new THREE.Mesh(new THREE.RingGeometry(hw + 0.2, hw + 0.7, 4, 1), new THREE.MeshBasicMaterial({ color: 0xff4a1a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); edge.rotation.set(-Math.PI / 2, 0, Math.PI / 4); edge.scale.setScalar(Math.SQRT2); edge.position.set(C.x, 0.06, C.z); S.add(edge); V.edge = edge;
  // magnet crane: a tower, a turning jib with a trolley, a magnet on a cable. Shoot the magnet to drop what it carries
  sadd(box(2.6, 26, 2.6, yel, K.x, 13, K.z), 1); addCol(K.x, K.z, 2.6, 2.6, 0, 26); for (let y = 3; y < 26; y += 3) sadd(box(2.8, 0.25, 2.8, dark, K.x, y, K.z));
  sadd(box(5, 1.2, 5, dark, K.x, 0.6, K.z), 1); addCol(K.x, K.z, 5, 5, 0, 1.2);
  const jib = new THREE.Group(); jib.position.set(K.x, 26, K.z); S.add(jib); V.jib = jib;
  jib.add(box(3.4, 3, 3.4, mat(LK.cab || 0xd99a1a, { metalness: 0.4 }), 0, 1.5, 0)); jib.add(box(32, 1.2, 1.4, yel, 15, 3.4, 0)); jib.add(box(9, 1.2, 1.4, yel, -5.5, 3.4, 0)); jib.add(box(3, 2.6, 2.4, mat(0x444444, { roughness: 0.9 }), -9, 2, 0));
  const glass = box(0.1, 1.2, 2.4, mat(0x1a2a33, { metalness: 0.9, roughness: 0.1 }), 1.75, 1.9, 0); jib.add(glass);
  const trolley = box(2, 0.8, 2, dark, 16, 2.4, 0); jib.add(trolley); V.trolley = trolley;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 5), dark); S.add(cable); V.cable = cable;
  const mag = new THREE.Group(); mag.add(cyl(1.7, 1.9, 0.9, mat(0x2a2c30, { metalness: 0.8, roughness: 0.35 }), 16)); const mring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 6, 28), glow(0x203038)); mring.rotation.x = Math.PI / 2; mring.position.y = -0.45; mag.add(mring);
  mag.add(box(1, 0.7, 1, mat(0xc0281a), 0, 0.75, 0)); const mh = halo(0x6ff6ff, 6, 0.6); mh.raycast = () => { }; mh.position.y = -0.6; mh.visible = false; mag.add(mh);
  mag.userData.pid = 'crane'; S.add(mag); STATIC_MESHES.push(mag); V.mag = mag; V.mring = mring; V.mhalo = mh;
  // molten pit: a low broken rim, glowing slag that eats anything that stands or lands in it
  // (on other maps the same hazard is a slag channel in several stretches, or a thruster's blast strip: one mesh for all its rectangles, the texture laid 10 m to a tile)
  const lt = P.look === 'blast' ? blastTexture() : lavaTexture(), hot = P.look === 'blast' ? 0x7fd8ff : 0xff7a20;
  const lg = mergeGeo(P.rs.map(([x, z, w, d]) => { const g = new THREE.PlaneGeometry(w, d), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / 10, u.getY(i) * d / 10); const m = new THREE.Mesh(g); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.04, z); m.updateMatrix(); return m; }));
  const lava = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ map: lt, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); S.add(lava); V.lava = lava;
  if (MAP.hz.pit.rim) {
    const crust = new THREE.Mesh(new THREE.PlaneGeometry(P.w + 3, P.d + 3), new THREE.MeshStandardMaterial({ color: lin(0x1c1410), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); crust.rotation.x = -Math.PI / 2; crust.position.set(P.x, 0.02, P.z); crust.receiveShadow = true; S.add(crust);
    const rimM = mat(0x3a3430, { roughness: 0.9 });
    for (const [x0, x1, z0, z1] of [[-P.w / 2 - 1.5, -3, -P.d / 2 - 1.5, -P.d / 2], [3, P.w / 2 + 1.5, -P.d / 2 - 1.5, -P.d / 2], [-P.w / 2 - 1.5, -2, P.d / 2, P.d / 2 + 1.5], [4, P.w / 2 + 1.5, P.d / 2, P.d / 2 + 1.5], [-P.w / 2 - 1.5, -P.w / 2, -P.d / 2, -2], [P.w / 2, P.w / 2 + 1.5, 2, P.d / 2]]) {
      const w = x1 - x0, d = z1 - z0, x = P.x + (x0 + x1) / 2, z = P.z + (z0 + z1) / 2; sadd(box(w, 0.7, d, rimM, x, 0.35, z), 1); addCol(x, z, w, d, 0, 0.7);
    }
    for (const [x, z] of [[-1, -1], [1, 1], [-1, 1]]) { const h = halo(hot, 16, 0.35); h.position.set(P.x + x * P.w / 4, 1.2, P.z + z * P.d / 5); S.add(h); }
  } else for (const [x, z, w, d] of P.rs) for (let i = 0, n = Math.max(1, Math.round(Math.max(w, d) / 14)); i < n; i++) { const f = (i + 0.5) / n - 0.5, h = P.look === 'blast' ? halo(hot, 9, 0.16) : halo(hot, 15, 0.32); h.position.set(x + (w > d ? f * w : 0), 1.2, z + (w > d ? 0 : f * d)); S.add(h); }
  // a light over the pit (only the two longest stretches of a channel get one)
  V.pitLights = []; for (const [x, z] of MAP.hz.pit.lights || [[P.x, P.z]]) { const l = new THREE.PointLight(P.look === 'blast' ? 0x6ad0ff : 0xff6a20, 1.8, 34, 2); l.position.set(x, 3, z); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l); V.pitLights.push(l); } V.pitLight = V.pitLights[0] || null;
  HZ.erupt = 0; HZ.fires = []; buildConsoles(S, steel, dark, stripeM); buildPads(S);
}
// a console faces the player who stands at it, with its hazard behind: a striped pedestal, a slanted screen with a word and a charge bar, a lamp on a post
function consoleScreen(word, col) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'), h = '#' + new THREE.Color(col).getHexString();
  x.fillStyle = '#05080a'; x.fillRect(0, 0, 256, 128); x.strokeStyle = h; x.lineWidth = 6; x.strokeRect(6, 6, 244, 116);
  x.fillStyle = h; x.font = 'bold 58px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(word, 128, 58);
  for (let i = 0; i < 8; i++) { x.globalAlpha = 0.5; x.fillRect(22 + i * 28, 100, 18, 8); } x.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function buildConsoles(S, steel, dark, stripeM) {
  const V = HZ.V; V.cons = [];
  for (const c of CONSOLES) {
    c.cd = 0; const H = c.face ? { x: c.face[0], z: c.face[1] } : c.k === 'comp' ? HZ.comp : c.k === 'crane' ? HZ.crane : c.k === 'gate' ? { x: DISTRICT_X + 1, z: -56 } : HZ.pit;
    const g = new THREE.Group(); g.position.set(c.x, 0, c.z); g.rotation.y = Math.atan2(c.x - H.x, c.z - H.z); g.scale.setScalar(1.6);
    const st = [box(2.2, 1.3, 1.3, steel, 0, 0.65, -0.15), box(2.3, 0.3, 1.4, stripeM, 0, 0.15, -0.15), box(0.18, 3.4, 0.18, dark, 0.95, 1.7, -0.7)];
    const pan = new THREE.Group(); pan.position.set(0, 1.55, 0.1); pan.rotation.x = -0.6; g.add(pan);
    const slab = box(2.1, 1.15, 0.24, dark, 0, 0, 0); pan.add(slab); st.push(slab);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshBasicMaterial({ map: consoleScreen(c.word, c.col) })); scr.position.set(0, 0.06, 0.125); pan.add(scr);
    const bar = box(1.7, 0.1, 0.04, glow(c.col), 0, -0.48, 0.13); bar.castShadow = false; pan.add(bar);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), glow(c.col)); lamp.position.set(0.95, 3.5, -0.7); g.add(lamp);
    for (const m of st) if (!m.parent) g.add(m);
    g.updateMatrixWorld(true); for (const m of st) { m.matrixWorld.decompose(m.position, m.quaternion, m.scale); m.parent.remove(m); sadd(m, 1); }
    S.add(g); addCol(c.x, c.z, 3, 3, 0, 2.3);
    const hl = halo(c.col, 7, 0.8); lamp.getWorldPosition(hl.position); hl.raycast = () => { }; S.add(hl);
    V.cons.push({ scr, bar, lamp, hl, col: c.col });
  }
}
// jump pads: a flat ring with an arrow pointing where it throws you
function buildPads(S) {
  const pm = mat(0x2b2724, { roughness: 0.6, metalness: 0.6 }), g = glow(0x5ff3e6);
  for (const [x, z, vx, vy, vz] of JPADS) {
    const a = Math.atan2(vx, vz), base = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.6, 0.24, 20), pm); base.position.set(x, 0.12, z); base.receiveShadow = true; sadd(base);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.2, 28), g); ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.26, z); ring.castShadow = false; sadd(ring);
    for (let i = 0; i < 3; i++) { const ar = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 3), g); ar.rotation.order = 'YXZ'; ar.rotation.set(Math.PI / 2, a, 0); ar.position.set(x + Math.sin(a) * (i - 1) * 0.9, 0.28, z + Math.cos(a) * (i - 1) * 0.9); ar.scale.set(1, 1, 0.15); ar.castShadow = false; sadd(ar); }
  }
}

// ground height under x,z for something whose feet are at y
function groundAt(x, z, y, step = 1.0) {
  let h = 0;
  for (const c of COL) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && c.y1 <= y + step && c.y1 > h) h = c.y1;
  for (const rp of RAMPS) if (x > rp.x0 && x < rp.x1 && z > rp.z0 && z < rp.z1) { const t = clamp(1 - Math.abs(rp.zs === undefined ? x - rp.xs : z - rp.zs) / rp.len, 0, 1); const rh = t * rp.h; if (rh <= y + step + 0.6 && rh > h) h = rh; } // a ramp climbs along x to its top at xs, or along z to zs
  return h;
}
// push a circle at (x,z) radius rad with feet y and height ht out of static boxes. returns [x,z,hit]
function pushOut(x, z, rad, y, ht) {
  let hit = false, hc = null;
  for (const c of COL) {
    if (c.y1 <= y + 0.9 || c.y0 >= y + ht) continue;
    const nx = clamp(x, c.x0, c.x1), nz = clamp(z, c.z0, c.z1); let dx = x - nx, dz = z - nz; const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) {
      hit = true; hc = c;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); x = nx + dx / d * rad; z = nz + dz / d * rad; }
      else { const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b); if (m === l) x = c.x0 - rad; else if (m === rr) x = c.x1 + rad; else if (m === t) z = c.z0 - rad; else z = c.z1 + rad; }
    }
  }
  const L = ARENA - 0.5 - rad; x = clamp(x, -L, L); z = clamp(z, -L, L);
  return [x, z, hit, hc];
}
function pointSolid(x, y, z) { if (y < 0) return true; for (const c of COL) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y > c.y0 && y < c.y1) return true; return Math.abs(x) > ARENA + 3 || Math.abs(z) > ARENA + 3; }

// ---------- hazards and airdrops on every client (the host decides, everyone draws the same thing) ----------
// a name for a spot: the nearest landmark of the map in play (a landmark may carry its own reach as a fourth number), or the part of the map it is in
function whereName(x, z) {
  let best = null, bd = 1; for (const [n, lx, lz, lr] of LANDMARKS) { const d = Math.hypot(x - lx, z - lz) / (lr || 22); if (d < bd) { bd = d; best = n; } } if (best) return best;
  return MAP.where(x, z);
}
let BLOCK_MAT = null;
function blockMat() {
  if (BLOCK_MAT) return BLOCK_MAT;
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); x.fillStyle = '#5ff3e6'; x.fillRect(0, 60, 128, 7); x.fillRect(4, 4, 6, 6);
  const em = new THREE.CanvasTexture(c); em.encoding = THREE.sRGBEncoding;
  const t = panelTexture('#cdd3d7', 'rgba(80,94,104,.75)'); t.repeat.set(0.5, 0.5);
  return BLOCK_MAT = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: em, roughness: 0.45, metalness: 0.2 });
}
// extra prop models live here so the clean district and airdrops keep their look in one place
const WORLD_PROPS = {
  block() { const g = new THREE.Group(); g.add(box(2.8, 2.8, 2.8, blockMat(), 0, 1.4, 0)); return g; },
  tank() {
    const g = new THREE.Group(), red = mat(0xb8281c, { roughness: 0.45, metalness: 0.4 }), wh = mat(0xe6e2d8, { roughness: 0.5, metalness: 0.2 }), d = mat(0x2a2624, { metalness: 0.7, roughness: 0.4 });
    g.add(cyl(0.8, 0.8, 1.8, red, 14).translateY(1)); const top = new THREE.Mesh(new THREE.SphereGeometry(0.8, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), red); top.position.y = 1.9; g.add(top);
    for (const y of [0.55, 1.45]) g.add(cyl(0.83, 0.83, 0.22, wh, 14).translateY(y)); g.add(cyl(0.7, 0.75, 0.12, d, 14).translateY(0.06));
    g.add(cyl(0.12, 0.12, 0.45, d, 8).translateY(2.75)); g.add(box(0.6, 0.1, 0.1, d, 0, 2.95, 0)); return bake(g);
  },
  drop() {
    const g = new THREE.Group(), w = mat(0xe8ecee, { roughness: 0.4, metalness: 0.2 }), d = mat(0x2a3138, { roughness: 0.4, metalness: 0.6 }), t = glow(0x5ff3e6);
    g.add(box(2.4, 1.9, 2.4, w, 0, 0.95, 0)); for (const y of [0.15, 1.75]) g.add(box(2.5, 0.25, 2.5, d, 0, y, 0)); for (const s of [-1, 1]) { g.add(box(2.46, 0.14, 0.14, t, 0, 0.95, s * 1.2)); g.add(box(0.14, 0.14, 2.46, t, s * 1.2, 0.95, 0)); }
    const hl = halo(0x5ff3e6, 4, 0.8); hl.raycast = () => { }; hl.position.y = 2.4; g.add(hl);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.9, 220, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x5ff3e6, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false })); beam.position.y = 110; beam.castShadow = false; g.add(beam);
    const chute = new THREE.Group(); const can = new THREE.Mesh(new THREE.SphereGeometry(4.2, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2.6), new THREE.MeshStandardMaterial({ color: lin(0xf0f2f2), roughness: 0.8, side: THREE.DoubleSide })); can.position.y = 6; chute.add(can);
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6.3, 3), d); l.position.set(x * 1.4, 4.4, z * 1.4); l.rotation.set(z * 0.28, 0, -x * 0.28); chute.add(l); }
    beam.raycast = () => { }; beam.userData.solo = true; chute.traverse(o => o.raycast = () => { }); g.add(chute); g.userData.beam = beam; g.userData.chute = chute; return bake(g, new Set([chute]));
  },
};
function dropNear(me) { for (const P of G.pv.values()) if (P.type === 'drop' && Math.hypot(P.x - me.x, P.z - me.z) < 4.4 && P.ty - groundAt(P.tx, P.tz, P.ty + 0.5) < 0.3 && Math.abs(P.y - P.ty) < 0.3) return { kind: 'open', id: P.id }; return null; }
function worldMsg(m) {
  const K = HZ.crane;
  switch (m.t) {
    case 'hz': if (!NET.host) { HZ.ct = m.a[0]; K.ta = m.a[1]; K.tr = m.a[2]; K.thy = m.a[3]; K.mag = m.a[4]; const N = CONSOLES.length; if (m.a.length >= 7 + N) { for (let i = 0; i < N; i++) CONSOLES[i].cd = m.a[5 + i]; HZ.erupt = m.a[5 + N]; if (HZ.gate) HZ.gate.open = m.a[6 + N]; } } break;
    case 'hzuse': { const c = CONSOLES[m.k]; if (!c) break; c.cd = c.max; if (c.k === 'pit') HZ.erupt = ERUPT_T;
      if (c.k === 'gate') { if (HZ.gate) HZ.gate.open = m.o ? 1 : 0; sfxAt('alarm', c.x, c.z, 1); sfxAt('vent', DISTRICT_X, -56, 1.2); if (m.by === NET.myId) banner(m.o ? 'GATE OPENING' : 'GATE CLOSING', m.o ? 'The north gate slides open' : 'Enemies will have to go round by the other gates', 1.6); break; } sparks(c.x, 2, c.z, 16, 5, [0.5, 1, 0.9]); sfxAt('supon', c.x, c.z, 1.2); if (c.k !== 'comp') sfxAt('alarm', c.x, c.z, 1.4);
      if (m.by === NET.myId) { if (c.ban) banner(c.ban[0], c.ban[1], 1.6); else banner(c.k === 'comp' ? 'COMPACTOR SLAM' : c.k === 'crane' ? 'CRANE DROP' : 'PIT ERUPTION', c.k === 'comp' ? 'The press comes down in a second' : c.k === 'crane' ? 'The magnet swings to where you aimed' : 'Slag sprays over the rim for a few seconds', 1.6); } break; }
    case 'hzno': banner('', m.k === 'crane' ? 'Nothing in reach for the magnet to lift' : 'Not ready yet', 1.2); break;
    case 'fire': addFire(m); break;
    case 'wk': case 'wkt': case 'wks': wkMsg(m); break;
    case 'pfire': { const P = G.pv.get(m.id); if (P) { P.burn = 1; sfxAt('flamer', P.x, P.z, 1.5); } break; }
    case 'pvent': { const P = G.pv.get(m.id); if (P) { P.vent = m.d; sfxAt('vent', P.x, P.z, 1.6); } break; }
    case 'jpad': { const v = G.rv.get(m.from); if (v) { dust(v.x, v.z, 10, 2.5); sfxAt('jet', v.x, v.z, 1.2); } break; }
    case 'hzfx': { const x = K.x + Math.cos(K.ang) * K.r, z = K.z + Math.sin(K.ang) * K.r; if (m.k === 'clamp') { sfxAt('grab', x, z, 1.4); sparks(x, K.hy - 0.6, z, 14, 6, [0.5, 0.9, 1]); } else { sfxAt('clank', x, z, 1.6); sparks(x, K.hy - 0.6, z, 22, 9, [0.5, 0.9, 1]); if (m.by === NET.myId) banner('', 'Magnet released', 0.8); } break; }
    case 'drop': banner('AIRDROP INBOUND', 'Rare parts falling ' + m.where + '. Follow the beam', 2.6); feed(`<b>Airdrop</b> falling ${esc(m.where)}: rare parts inside`); sfx('wave', 0.8); break;
    case 'fix': { sparks(m.x, 2.4, m.z, 40, 10, [0.4, 1, 0.9]); flash(m.x, 3, m.z, 5, 0.4, 0x5ff3e6); sfxAt('pickup', m.x, m.z, 1.4); const me = G.me; if (me && !me.down && (m.only ? m.only === NET.myId : Math.hypot(me.x - m.x, me.z - m.z) < m.r)) { repair(0.5); banner('PATCHED UP', 'Airdrop repair kit: +50% to every part', 1.6); } break; }
  }
}
function worldUpdate(dt) {
  const V = HZ.V; if (!V || !V.plate || !R.scene) return;
  const C = HZ.comp, K = HZ.crane, P = HZ.pit, me = G.me;
  if (!NET.host) { HZ.ct += dt; const k = Math.min(1, dt * 8); K.ang += angDiff(K.ang, K.ta) * k; K.r = lerp(K.r, K.tr, k); K.hy = lerp(K.hy, K.thy, k); }
  // compactor: plate, pistons, warning beacons and alarm
  const t = HZ.ct % COMP_CYCLE, py = compactorY(HZ.ct); C.py = py; V.plate.position.y = py;
  for (const p of V.pist) { const len = Math.max(0.1, 20 - py - 2.6); p.scale.y = len; p.position.y = py + 2.6 + len / 2; }
  C.col.y0 = t >= COMP_SLAM && t < COMP_DOWN ? 99 : py; C.col.y1 = C.col.y0 + 2.6;
  const warn = t >= COMP_WARN && t < COMP_DOWN, blink = warn && ((HZ.ct * 4) | 0) % 2 === 0;
  for (const [b, h] of V.beacons) { b.material = blink ? glow(0xff3a1a) : glow(0x551a10); h.visible = blink; }
  V.edge.material.opacity = warn ? 0.65 + 0.35 * Math.sin(HZ.ct * 14) : 0; V.edge.visible = warn;
  if (warn) { HZ.alarmT -= dt; if (HZ.alarmT <= 0) { HZ.alarmT = 0.6; sfxAt('alarm', C.x, C.z, 1.6); } } else HZ.alarmT = 0;
  // magnet crane
  const mx = K.x + Math.cos(K.ang) * K.r, mz = K.z + Math.sin(K.ang) * K.r;
  V.jib.rotation.y = -K.ang; V.trolley.position.x = K.r; V.mag.position.set(mx, K.hy, mz); V.mag.rotation.y = -K.ang;
  const L = Math.max(0.1, 28 - K.hy - 0.5); V.cable.scale.y = L; V.cable.position.set(mx, K.hy + 0.5 + L / 2, mz);
  V.mring.material = K.mag ? glow(0x6ff6ff) : glow(0x203038); V.mhalo.visible = !!K.mag;
  if (K.mag && Math.random() < 0.5) emit(0, mx + rnd(-1.6, 1.6), K.hy - 0.5, mz + rnd(-1.6, 1.6), 0, rnd(-3, -1), 0, 0.4, 0.85, 1, 0.3, 0);
  if (me && !me.down && K.mag) { const dx = mx - me.x, dz = mz - me.z, d = Math.hypot(dx, dz); if (d < 9 && d > 0.6 && K.hy - me.y < 11) { const f = 45 * (1 - d / 9) * dt; me.vx += dx / d * f; me.vz += dz / d * f; if (Math.random() < 0.1) FX.shake = Math.max(FX.shake, 0.12); } }
  // molten pit: rolling slag, embers, sizzle on whatever stands in it
  // (a thruster's blast strip burns blue-white and its wash runs along the strip, away from the nozzle)
  const bl = P.look === 'blast', pc = bl ? [0.45, 0.8, 1] : [1, 0.5, 0.1], pk = bl ? 1 : Math.min(3, P.rs.length), pg = () => bl ? rnd(0.7, 0.9) : rnd(0.4, 0.6);
  if (bl) V.lava.material.map.offset.set((-HZ.ct * 0.6) % 1, 0); else V.lava.material.map.offset.set((HZ.ct * 0.015) % 1, Math.sin(HZ.ct * 0.25) * 0.06);
  for (let i = 0; i < pk; i++) if (Math.random() < 0.9) { const [qx, qz, qw, qd] = pitRect(); if (bl) emit(0, qx + rnd(-qw / 2, qw / 2), 0.3, qz + rnd(-qd / 2, qd / 2) * 0.7, rnd(-9, -4), rnd(0.5, 2.5), rnd(-0.5, 0.5), 0.5, pg(), 1, rnd(0.3, 0.7), 0); else emit(0, qx + rnd(-qw / 2, qw / 2), 0.2, qz + rnd(-qd / 2, qd / 2), rnd(-0.6, 0.6), rnd(2, 5), rnd(-0.6, 0.6), 1, pg(), 0.1, rnd(0.6, 1.4), -1); }
  for (const l of V.pitLights) l.intensity = 1.7 + Math.sin(HZ.ct * 3.1 + l.position.x) * 0.25 + Math.sin(HZ.ct * 7.3) * 0.1;
  for (const E of G.ev.values()) if (inPit(E.x, E.z) && E.y < 0.8 && Math.random() < 0.5) { sparks(E.x, 0.5, E.z, 3, 4, pc); if (Math.random() < 0.2) smoke(E.x, 1, E.z, 1, 0.5, 0.2, 1.2); }
  if (me && !me.down && inPit(me.x, me.z) && me.y < 0.8 && Math.random() < 0.5) { sparks(me.x, 0.4, me.z, 2, 4, pc); FX.shake = Math.max(FX.shake, 0.1); }
  // eruption: slag sprays high over the rim
  const er = HZ.erupt || 0; if (!NET.host && er > 0) HZ.erupt = Math.max(0, er - dt);
  V.lava.material.color.setScalar(er > 0 ? 1.6 + Math.sin(HZ.ct * 20) * 0.3 : 1);
  if (er > 0) {
    const near = me ? P.rs.reduce((a, q) => Math.min(a, Math.hypot(me.x - clamp(me.x, q[0] - q[2] / 2, q[0] + q[2] / 2), me.z - clamp(me.z, q[1] - q[3] / 2, q[1] + q[3] / 2))), 1e9) + Math.min(P.w, P.d) / 2 : 1e9, n = P.rs.length > 1 ? 14 : 6;
    for (let i = 0; i < n; i++) { const [qx, qz, qw, qd] = pitRect(); if (bl) { emit(0, qx + rnd(-qw / 2, qw / 2), rnd(0.4, 3), qz + rnd(-qd / 2, qd / 2), rnd(-40, -18), rnd(-1, 5), rnd(-3, 3), 0.55, rnd(0.8, 1), 1, rnd(0.35, 0.8), 0); if (i < 3) emit(flameIdx(), qx + rnd(-qw / 2, qw / 2), rnd(0.5, 3.5), qz + rnd(-qd / 2, qd / 2) * 0.8, rnd(-30, -14), rnd(0, 3), rnd(-2, 2), 0.5, 0.8, 1, rnd(0.3, 0.6), 0); } else emit(0, qx + rnd(-qw / 2, qw / 2), 0.4, qz + rnd(-qd / 2, qd / 2), rnd(-5, 5), rnd(8, 20), rnd(-5, 5), 1, rnd(0.35, 0.6), 0.05, rnd(0.8, 1.6), 22); }
    if (Math.random() < 0.25) { const [qx, qz, qw, qd] = pitRect(); smoke(qx + rnd(-qw / 2, qw / 2) * 0.7, 2, qz + rnd(-qd / 2, qd / 2) * 0.7, 2, 2, bl ? 0.5 : 0.15, 2.5); }
    for (const l of V.pitLights) l.intensity = 4 + Math.random() * 2; if (me && near < 40) FX.shake = Math.max(FX.shake, 0.25 * (1 - near / 40)); if (Math.random() < dt * 3) { const [qx, qz] = pitRect(); sfxAt('flamer', qx, qz, 2); }
  }
  // consoles: the screen glows and the bar fills as it recharges, the lamp blinks when ready
  if (!NET.host) for (const c of CONSOLES) if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
  for (let i = 0; i < CONSOLES.length; i++) {
    const c = CONSOLES[i], v = V.cons && V.cons[i]; if (!v) continue; const rdy = c.cd <= 0 && !consoleBusy(c), f = 1 - c.cd / c.max;
    v.bar.scale.x = Math.max(0.02, f); v.bar.position.x = -0.85 * (1 - f); v.bar.material = rdy ? glow(c.col) : glow(0x802010);
    v.scr.material.color.setScalar(rdy ? 1.4 + Math.sin(HZ.ct * 5) * 0.25 : 0.3); if (!rdy) v.scr.material.color.r = 0.75;
    const on = rdy && ((HZ.ct * 2) | 0) % 2 === 0; v.lamp.material = rdy ? glow(c.col) : glow(0x331008); v.hl.visible = on;
  }
  // fire puddles, burning wrecks and venting gas tanks; toppling posts and the north gate
  firesUpdate(dt); wkUpdate(dt);
  for (const Q of G.pv.values()) {
    if (Q.burn) { const h = PROPS[Q.type].h; for (let i = 0; i < 2; i++) flameLick(Q.x + rnd(-1.2, 1.2), Q.y + h * 0.8, Q.z + rnd(-1.2, 1.2), 0.8); if (Math.random() < 0.3) smoke(Q.x, Q.y + h, Q.z, 1, 0.8, 0.12, 2.2); }
    if (Q.vent > 0) { Q.vent -= dt; for (let i = 0; i < 2; i++) emit(flameIdx(), Q.x, Q.y + 1, Q.z, rnd(-3, 3), rnd(-6, -2), rnd(-3, 3), 1, 0.8, 0.45, rnd(0.15, 0.3), 0); for (let i = 0; i < 3; i++) emit(0, Q.x, Q.y + 0.6, Q.z, rnd(-3, 3), rnd(-6, -2), rnd(-3, 3), 1, 0.85, 0.5, rnd(0.2, 0.4), 0); if (Math.random() < 0.6) smoke(Q.x, Q.y, Q.z, 1, 1, 0.7, 1); }
  }
  // jump pads throw the pilot standing on them
  if (me && !me.down && me.ground && me.y < 0.7) for (const [x, z, vx, vy, vz] of JPADS) if (Math.hypot(me.x - x, me.z - z) < 2.2) { me.vx = vx + (x - me.x) * 0.85; me.vy = vy; me.vz = vz + (z - me.z) * 0.85; me.ground = false; me.y += 0.1; me.zipT = 1.6; FX.shake = Math.max(FX.shake, 0.35); sfx('jet', 1.2); sfx('supchg', 0.5); dust(x, z, 12, 2.5); toHost({ t: 'jpad' }); break; }
  // plaza halo ring
  if (V.ring) { V.ring.rotation.y += dt * 0.7; V.ring.rotation.x = Math.PI / 2 + Math.sin(HZ.ct * 0.6) * 0.25; }
  if (V.tick) V.tick(dt);
  // airdrops: the beam reaches from the ground into the sky, the chute folds on landing
  for (const D of G.pv.values()) if (D.type === 'drop') {
    const u = D.m.userData, gy = groundAt(D.x, D.z, D.y + 0.5), air = D.y - gy > 0.5;
    u.chute.visible = air; u.beam.position.y = 110 - (D.y - gy); u.beam.material.opacity = 0.2 + 0.08 * Math.sin(G.t * 4); if (!air) D.m.rotation.set(0, D.m.rotation.y, 0);
    if (!air && Math.random() < 0.15) emit(0, D.x + rnd(-1.2, 1.2), D.y + 2, D.z + rnd(-1.2, 1.2), 0, rnd(1, 3), 0, 0.4, 1, 0.9, 0.8, -1);
  }
  // clients keep a collision box under each stacked block so they can be climbed and used as cover
  if (!NET.host) for (const B of G.pv.values()) if (B.type === 'block') { const c = B.col || (B.col = addCol(B.tx, B.tz, 2.8, 2.8, B.ty, B.ty + 2.8, { pid: B.id })); c.x0 = B.tx - 1.4; c.x1 = B.tx + 1.4; c.z0 = B.tz - 1.4; c.z1 = B.tz + 1.4; c.y0 = B.ty; c.y1 = B.ty + 2.8; }
  // the sun's shadow box follows the camera, pushed ahead of where it looks
  if (R.sun && R.cam) { const cp = R.cam.position, yaw = me ? me.yaw : 0, s = 140 / (R.sun.shadow.mapSize.x || 1024), sx = Math.round((cp.x - Math.sin(yaw) * 30) / s) * s, sz = Math.round((cp.z - Math.cos(yaw) * 30) / s) * s; R.sun.target.position.set(sx, 0, sz); R.sun.position.set(sx - 60, 45, sz - 40); }
}
// fire puddles: the host times the damage, every client draws the flames for the same few seconds
let FIRE_MAT = null;
function addFire(m) {
  if (!R.scene) return; const F = HZ.fires || (HZ.fires = []); while (F.length >= 10) { const o = F.shift(); R.scene.remove(o.m); }
  const mt = FIRE_MAT || (FIRE_MAT = new THREE.MeshBasicMaterial({ color: lin(0xff6a1a).multiplyScalar(1.6), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  const d = new THREE.Mesh(new THREE.CircleGeometry(m.r, 18), mt); d.rotation.x = -Math.PI / 2; d.position.set(m.x, groundAt(m.x, m.z, 3) + 0.07, m.z); d.raycast = () => { }; R.scene.add(d);
  F.push({ x: m.x, z: m.z, r: m.r, t: m.d, d: m.d, m: d, y: d.position.y }); sfxAt('flamer', m.x, m.z, 2);
}
function firesUpdate(dt) {
  const F = HZ.fires; if (!F || !F.length) return; if (FIRE_MAT) FIRE_MAT.opacity = 0.45 + Math.sin(G.t * 13) * 0.08 + Math.sin(G.t * 31) * 0.05;
  for (let i = F.length - 1; i >= 0; i--) {
    const f = F[i]; f.t -= dt; if (f.t <= 0) { R.scene.remove(f.m); f.m.geometry.dispose(); F.splice(i, 1); continue; }
    const k = Math.min(1, f.t / 1.2); f.m.scale.setScalar(Math.max(0.05, k));
    const n = f.r * f.r * 0.3 * k; for (let j = 0; j < n; j++) if (Math.random() < 0.6) { const a = rnd(6.283), rr = Math.sqrt(Math.random()) * f.r * k; flameLick(f.x + Math.cos(a) * rr, f.y + 0.2, f.z + Math.sin(a) * rr); }
    if (Math.random() < 0.08 * f.r) smoke(f.x + rnd(-f.r, f.r) * 0.6, f.y + 1.5, f.z + rnd(-f.r, f.r) * 0.6, 1, 0.6, 0.1, 2.5);
  }
}
// flame tongues: one extra additive particle system with fat points, made once per match beside the ones in fx.js
function flameIdx() { if (!FX.sys) return 0; let i = FX.sys.indexOf(FX.flame); if (i < 0) { FX.flame = makePsys(500, THREE.AdditiveBlending, 1.7); R.scene.add(FX.flame.pts); i = FX.sys.push(FX.flame) - 1; } return i; }
function flameLick(x, y, z, s = 1) { emit(flameIdx(), x, y, z, rnd(-0.4, 0.4), rnd(2, 4.5) * s, rnd(-0.4, 0.4), 1, rnd(0.3, 0.55), 0.06, rnd(0.35, 0.7), -1.5); }
function inFire(x, z) { const F = HZ.fires; if (F) for (const f of F) if (Math.hypot(x - f.x, z - f.z) < f.r) return true; return false; }
// radar marks: airdrops (pinned to the edge when far), the compactor when it is about to slam, the pit
function worldRadar(x, me, sc, W) {
  const R2 = W / 2 - 5, at = (wx, wz, pin) => { let dx = (wx - me.x) * sc, dz = (wz - me.z) * sc; const d = Math.hypot(dx, dz); if (d > R2) { if (!pin) return null; dx *= R2 / d; dz *= R2 / d; } return [dx, dz]; };
  // the map's own outlines (a hull, bridges), clipped to the dial; then the pit, each of its rectangles
  const clip = (cx, cz, w, d) => { const x0 = Math.max(-R2, (cx - w / 2 - me.x) * sc), x1 = Math.min(R2, (cx + w / 2 - me.x) * sc), z0 = Math.max(-R2, (cz - d / 2 - me.z) * sc), z1 = Math.min(R2, (cz + d / 2 - me.z) * sc); return x1 > x0 && z1 > z0 && Math.hypot(Math.max(x0, Math.min(0, x1)), Math.max(z0, Math.min(0, z1))) < R2 ? [x0, z0, x1 - x0, z1 - z0] : null; };
  if (MAP.rad) for (const [cx, cz, w, d, col, fill] of MAP.rad) { const q = clip(cx, cz, w, d); if (!q) continue; if (fill) { x.fillStyle = col; x.fillRect(...q); } else { x.strokeStyle = col; x.lineWidth = 1.5; x.strokeRect(...q); } }
  if (HZ.pit.rs.length > 1 || MAP.rad) { x.fillStyle = HZ.pit.look === 'blast' ? 'rgba(110,210,255,.5)' : 'rgba(255,110,30,.55)'; for (const [cx, cz, w, d] of HZ.pit.rs) { const q = clip(cx, cz, w, d); if (q) x.fillRect(...q); } }
  else { const p = at(HZ.pit.x, HZ.pit.z); if (p) { x.fillStyle = 'rgba(255,110,30,.55)'; x.fillRect(p[0] - HZ.pit.w * sc / 2, p[1] - HZ.pit.d * sc / 2, HZ.pit.w * sc, HZ.pit.d * sc); } }
  const t = HZ.ct % COMP_CYCLE, c = at(HZ.comp.x, HZ.comp.z); if (c) { x.strokeStyle = t >= COMP_WARN && t < COMP_DOWN && (G.t * 4 | 0) % 2 ? '#ff3a1a' : 'rgba(255,194,26,.6)'; x.lineWidth = 2; const s = HZ.comp.w * sc; x.strokeRect(c[0] - s / 2, c[1] - s / 2, s, s); }
  // consoles that are ready: a small dot in the hazard's color; fire puddles: orange dots
  for (const c of CONSOLES) if (c.cd <= 0 && !consoleBusy(c)) { const q = at(c.x, c.z); if (q) { x.fillStyle = '#' + c.col.toString(16).padStart(6, '0'); x.beginPath(); x.arc(q[0], q[1], 2.5, 0, 7); x.fill(); } }
  if (HZ.fires) for (const f of HZ.fires) { const q = at(f.x, f.z); if (q) { x.fillStyle = 'rgba(255,120,30,.6)'; x.beginPath(); x.arc(q[0], q[1], Math.max(2, f.r * sc), 0, 7); x.fill(); } }
  // super weapons on the ground: a pulsing ring in their color, pinned to the edge when far
  for (const K of G.kv.values()) if (isSup(K.part)) { const q = at(K.x, K.z, 1); x.strokeStyle = supCss(K.part); x.lineWidth = 2.5; x.beginPath(); x.arc(q[0], q[1], 4 + Math.sin(G.t * 6) * 1.5, 0, 7); x.stroke(); }
  for (const D of G.pv.values()) if (D.type === 'drop') { const q = at(D.x, D.z, 1); x.fillStyle = '#5ff3e6'; x.save(); x.translate(q[0], q[1]); x.rotate(Math.PI / 4); const s = 4 + Math.sin(G.t * 6) * 1.2; x.fillRect(-s, -s, s * 2, s * 2); x.restore(); }
}

// ---------- breakable environment: walls, fences and glass that break open, lamp posts and billboards that topple, the north gate ----------
// the layout is fixed, so every client builds the same pieces under the same ids (WK.all). The host keeps their health and tells everyone when one dents or breaks ('wk') or starts to fall ('wkt'), and every 2 s sends the whole state ('wks') so nobody drifts
// shot / blast: what a bullet and an explosion do to it (explosives and the hammer open containers and walls), rub: it leaves a crushed wreck you can walk over
const WKIND = {
  fence: { hp: 120, h: 3.4, d: 0.22, shot: 1, blast: 2, deb: 0x8f979c, n: 6, ds: 0.35, sh: 0 },
  sheet: { hp: 230, h: 3.6, d: 0.3, shot: 1, blast: 2.5, deb: 0x7a4a2a, n: 9, ds: 0.6, sh: 1 },
  glass: { hp: 40, h: 3.8, d: 0.3, shot: 1, blast: 3, deb: 0xc8fff8, n: 16, ds: 0.3, sh: 0 },
  cont: { hp: 600, h: 2.6, d: 3, shot: 0.4, blast: 4, deb: 0x5a3a2a, n: 14, ds: 1.1, sh: 1, rub: 0x8a7a6a, tk: 1.8 },
  wall: { hp: 600, h: 4.6, d: 2, shot: 0.4, blast: 4, deb: 0xd4d9dc, n: 14, ds: 1, sh: 1, rub: 0xc8ced2 },
};
// h how far it reaches when down, hw half the width it crushes, dmg what it does to a mech under it, end how far short of flat it comes to rest
const WTOP = { lamp: { hp: 120, h: 10.4, hw: 1.2, dmg: 180, end: 0.05, name: 'lamp post' }, post: { hp: 90, h: 9, hw: 1, dmg: 140, end: 0.05, name: 'light post' }, sign: { hp: 300, h: 10.4, hw: 4.6, dmg: 320, end: 0.07, name: 'billboard' } };
const CONT_TINT = [0x7a3d22, 0x2f4a5a, 0x5a5f2f, 0x6b2222];
const WK = { all: [], segs: [], tops: [], parts: {}, im: {}, marks: null, sc: null };
const WK_FALL = 1.15, WK_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const WKM = new THREE.Matrix4(), WKM2 = new THREE.Matrix4(), WKQ = new THREE.Quaternion(), WKQ2 = new THREE.Quaternion(), WKV = new THREE.Vector3(), WKS = new THREE.Vector3(), WKA = new THREE.Vector3(), WKZ = new THREE.Vector3(0, 0, 1), WKC = new THREE.Color();
const WK_HIDE = new THREE.Matrix4().compose(new THREE.Vector3(0, -500, 0), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));
// last match's instanced meshes free their instance buffers (disposeScene frees their geometry)
function wkReset() { for (const k in WK.im) WK.im[k].dispose(); for (const P of [WK.marks, WK.sc]) if (P) P.I.dispose(); WK.all.length = 0; WK.segs.length = 0; WK.tops.length = 0; WK.parts = {}; WK.im = {}; WK.marks = WK.sc = null; HZ.gate = null; }
function wkLocal(x, y, z, ry, sx, sy, sz) { return new THREE.Matrix4().compose(WKV.set(x, y, z), WKQ.setFromAxisAngle(WKA.set(0, 1, 0), ry), WKS.set(sx, sy, sz)); }
function wkPart(o, k, m, list, c) { const L = WK.parts[k] || (WK.parts[k] = []); const p = { k, i: L.length, m, c }; L.push(o); (list || o.parts).push(p); return p; }
// a wall piece: k its kind, w its length, rot 0 runs along x, 1 along z
function wkSeg(k, x, z, w, rot, tint) {
  const K = WKIND[k], o = { id: WK.all.length, kind: 'seg', k, x, z, w, rot, hp: K.hp, max: K.hp, st: 0, tint: tint === undefined ? 0xffffff : tint, parts: [], rub: [] };
  const sx = rot ? K.d : w, sz = rot ? w : K.d, ry = rot ? Math.PI / 2 : 0, j = o.id * 1.7;
  o.col = addCol(x, z, sx, sz, 0, K.h, { wid: o.id }); o.hb = [o.col];
  wkPart(o, k, wkLocal(0, K.h / 2, 0, ry, w, K.h, K.d));
  if (K.rub) { const u = Math.sin(j * 3) * w * 0.2; wkPart(o, 'rub', wkLocal(0, 0.35, 0, ry + Math.sin(j) * 0.04, w * 0.96, 0.7, K.d * 1.25), o.rub); wkPart(o, 'rub', wkLocal(rot ? 0 : u, 0.75, rot ? u : 0, ry + 0.3 * Math.sin(j * 5), w * 0.4, 0.5, K.d * 0.9), o.rub); }
  WK.all.push(o); WK.segs.push(o); return o;
}
// something tall on a base: a lamp post, a district light post, or a billboard on two legs (ry turns the billboard)
function wkTop(k, x, z, ry) {
  const o = { id: WK.all.length, kind: 'top', k, x, z, ry, hp: WTOP[k].hp, max: WTOP[k].hp, st: 0, t: 0, ang: 0, dir: -1, parts: [], fx: [], cols: [] }, c = Math.cos(ry), s = Math.sin(ry);
  // posts, poles, legs and boards share one white mesh tinted per part, lamp heads and light strips one glowing mesh
  if (k === 'lamp') { wkPart(o, 'post', wkLocal(0, 5, 0, 0, 0.42, 10, 0.42), null, 0x3a3430); wkPart(o, 'post', wkLocal(0, 9.7, 0, 0, 1.4, 0.25, 0.9), null, 0x3a3430); wkPart(o, 'glowp', wkLocal(0, 9.5, 0, 0, 1.1, 0.2, 0.7), null, 0xffd28a); o.cols.push(addCol(x, z, 0.5, 0.5, 0, 10, { wid: o.id })); }
  else if (k === 'post') { wkPart(o, 'post', wkLocal(0, 4, 0, 0, 0.35, 8, 0.35)); wkPart(o, 'glowp', wkLocal(0, 8.4, 0, 0, 0.5, 1.2, 0.5), null, 0x5ff3e6); o.cols.push(addCol(x, z, 0.4, 0.4, 0, 8, { wid: o.id })); }
  else {
    for (const lx of [-3.5, 3.5]) { wkPart(o, 'post', wkLocal(lx * c, 3.5, -lx * s, ry, 0.5, 7, 0.5)); o.cols.push(addCol(x + lx * c, z - lx * s, 0.5, 0.5, 0, 7, { wid: o.id })); }
    wkPart(o, 'post', wkLocal(0, 8.6, 0, ry, 9, 3.6, 1.2), null, 0x2a3138); wkPart(o, 'screen', wkLocal(0.61 * s, 8.6, 0.61 * c, ry, 8.4, 3, 1)); wkPart(o, 'screen', wkLocal(-0.61 * s, 8.6, -0.61 * c, ry + Math.PI, 8.4, 3, 1));
    const n = Math.abs(s) > 0.5; o.cols.push(addCol(x, z, n ? 1.2 : 9, n ? 9 : 1.2, 6.8, 10.4, { wid: o.id })); o.nrm = n ? 0 : 2; // it falls on its face or its back
  }
  o.hb = o.cols.filter(c => c.y0 < 3); WK.all.push(o); WK.tops.push(o); return o;
}
function wkTex(k) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  if (k === 'fence') { c.width = 256; c.height = 128; x.strokeStyle = '#aab3b8'; x.lineWidth = 2; for (let i = -128; i < 256; i += 16) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 128, 128); x.stroke(); x.beginPath(); x.moveTo(i + 128, 0); x.lineTo(i, 128); x.stroke(); } x.fillStyle = '#6f777b'; x.fillRect(0, 0, 256, 7); x.fillRect(0, 121, 256, 7); x.fillRect(0, 0, 7, 128); x.fillRect(249, 0, 7, 128); x.fillRect(126, 0, 4, 128); }
  else if (k === 'sheet') { c.width = c.height = 128; x.fillStyle = '#8a5a3a'; x.fillRect(0, 0, 128, 128); for (let i = 0; i < 128; i += 8) { const g = x.createLinearGradient(i, 0, i + 8, 0); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(0.5, 'rgba(255,220,180,.12)'); g.addColorStop(1, 'rgba(0,0,0,.28)'); x.fillStyle = g; x.fillRect(i, 0, 8, 128); } for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(${90 + rnd(70)},${40 + rnd(30)},20,${rnd(0.4)})`; x.beginPath(); x.arc(rnd(128), rnd(128), rnd(1, 9), 0, 7); x.fill(); } const g = x.createLinearGradient(0, 90, 0, 128); g.addColorStop(0, 'rgba(20,12,6,0)'); g.addColorStop(1, 'rgba(20,12,6,.6)'); x.fillStyle = g; x.fillRect(0, 90, 128, 38); }
  else if (k === 'glass') { c.width = c.height = 128; x.fillStyle = 'rgba(150,235,230,.2)'; x.fillRect(0, 0, 128, 128); x.fillStyle = 'rgba(255,255,255,.22)'; x.beginPath(); x.moveTo(20, 128); x.lineTo(60, 0); x.lineTo(78, 0); x.lineTo(38, 128); x.fill(); x.strokeStyle = '#e8eef0'; x.lineWidth = 8; x.strokeRect(0, 0, 128, 128); x.fillStyle = '#5ff3e6'; x.fillRect(4, 118, 120, 3); }
  else if (k === 'screen') { c.width = 256; c.height = 96; const g = x.createLinearGradient(0, 0, 256, 96); g.addColorStop(0, '#06161a'); g.addColorStop(1, '#0c2a30'); x.fillStyle = g; x.fillRect(0, 0, 256, 96); x.fillStyle = '#5ff3e6'; x.font = 'bold 34px sans-serif'; x.textAlign = 'center'; x.fillText('DISTRICT 9', 128, 46); x.font = '15px sans-serif'; x.fillStyle = '#bff8f2'; x.fillText('CLEAN POWER  ·  CLEAN STREETS', 128, 74); x.fillRect(28, 84, 200, 2); }
  else if (k === 'hole') { c.width = c.height = 64; let g = x.createRadialGradient(32, 32, 4, 32, 32, 30); g.addColorStop(0, 'rgba(15,10,6,.85)'); g.addColorStop(0.5, 'rgba(25,18,12,.35)'); g.addColorStop(1, 'rgba(25,18,12,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.strokeStyle = 'rgba(210,200,180,.85)'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 12, 0, 7); x.stroke(); x.fillStyle = '#050403'; x.beginPath(); x.arc(32, 32, 10.5, 0, 7); x.fill(); x.strokeStyle = 'rgba(10,8,6,.7)'; x.lineWidth = 1.2; for (let i = 0; i < 5; i++) { const a = rnd(6.28); x.beginPath(); x.moveTo(32 + Math.cos(a) * 8, 32 + Math.sin(a) * 8); x.lineTo(32 + Math.cos(a) * rnd(14, 24), 32 + Math.sin(a) * rnd(14, 24)); x.stroke(); } }
  else { c.width = c.height = 128; const r = mulberry(31); const blot = (cx, cy, rad, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(12,8,5,${a})`); g.addColorStop(1, 'rgba(12,8,5,0)'); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); }; blot(64, 64, 56, 0.9); blot(64, 64, 30, 0.85); for (let i = 0; i < 12; i++) { const a = r() * 6.28, d = 20 + r() * 30; blot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 6 + r() * 10, 0.5); } }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
// materials go through mat() so they are cached across matches; the texture is made once and kept on the material
function wkMat(k) {
  const o = { fence: [0xffffff, { alphaTest: 0.5, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 }], sheet: [0xffffff, { metalness: 0.45, roughness: 0.7 }], glass: [0xffffff, { transparent: true, depthWrite: false, roughness: 0.1, metalness: 0.2 }],
    cont: [0xffffff, { metalness: 0.4, roughness: 0.8 }], wall: [0xffffff, { roughness: 0.42, metalness: 0.2 }], screen: [0x101418, { emissive: 0xffffff, roughness: 0.4 }], hole: [0xffffff, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 0.9 }], burn: [0xffffff, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -5, roughness: 1 }] }[k];
  const m = mat(o[0], Object.assign({ name: 'wk' + k }, o[1])); if (m.map) return m;
  const t = k === 'cont' ? rustTexture('#c4c0bc') : k === 'wall' ? panelTexture('#d4d9dc', 'rgba(110,125,135,.55)') : wkTex(k); if (k === 'wall') { t.repeat.set(2, 1); } if (k === 'screen') m.emissiveMap = t; m.map = t; m.needsUpdate = true; return m;
}
// one instanced mesh per kind of part, so every breakable piece in the map costs a handful of draw calls; a broken piece's instance is parked out of sight
function wkBuild(S) {
  const geo = { screen: () => new THREE.PlaneGeometry(1, 1) }, mats = { rub: mat(0x6a625a, { roughness: 1, metalness: 0.2 }), post: mat(0xe6eaec, { roughness: 0.35, metalness: 0.15 }), glowp: glow(0xffffff) };
  for (const k in WK.parts) {
    const L = WK.parts[k], K = WKIND[k], I = new THREE.InstancedMesh(geo[k] ? geo[k]() : new THREE.BoxGeometry(1, 1, 1), mats[k] || wkMat(k), L.length);
    I.frustumCulled = false; I.castShadow = K ? !!K.sh : k === 'post'; I.receiveShadow = true; if (k !== 'rub') I.userData.wk = L.map(o => o.id);
    for (let i = 0; i < L.length; i++) { I.setMatrixAt(i, WK_HIDE); I.setColorAt(i, WKC.setRGB(1, 1, 1)); }
    WK.im[k] = I; S.add(I); STATIC_MESHES.push(I); if (k === 'rub') I.visible = false; // nothing is broken yet
  }
  for (const o of WK.tops) for (const p of o.parts) if (p.c) WK.im[p.k].setColorAt(p.i, WKC.copy(lin(p.c)).multiplyScalar(p.k === 'post' ? 1.15 : 1));
  for (const o of WK.all) wkPose(o);
  // the north gate: a striped door that slides into the wall
  if (MAP.gate) {
  const door = box(1.2, 4.4, 12, mat(0xffffff, { metalness: 0.5, roughness: 0.5, name: 'wkgate' }), DISTRICT_X + 1, 2.2, -68); if (!door.material.map) { door.material.map = stripeTexture(); door.material.map.repeat.set(6, 2); door.material.needsUpdate = true; }
  S.add(door); STATIC_MESHES.push(door);
  const lamps = [halo(0x50ff70, 3.2, 0.9), halo(0xff3a2a, 3.2, 0.9)]; for (const h of lamps) { h.position.set(DISTRICT_X - 0.7, 9.4, -49); h.raycast = () => { }; S.add(h); }
  HZ.gate = { open: 1, p: 1, door, lamps, col: addCol(DISTRICT_X + 1, -56, 1.2, 12, 99, 99.1) };
  }
  // pooled marks: bullet holes and blast scorches on walls
  const pool = (k, n) => { const I = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), wkMat(k), n); I.frustumCulled = false; I.castShadow = false; I.receiveShadow = true; I.raycast = () => { }; for (let i = 0; i < n; i++) I.setMatrixAt(i, WK_HIDE); I.visible = false; S.add(I); return { I, n, own: new Int16Array(n).fill(-1), i: 0 }; };
  WK.marks = pool('hole', 120); WK.sc = pool('burn', 24);
}
// write a piece's parts into their instanced meshes: standing, dented (leaning, darker), broken (gone, its wreck shown) or falling
function wkPose(o) {
  WKM.makeTranslation(o.x, 0, o.z);
  if (o.kind === 'top') { if (o.dir >= 0 && o.ang) { const [dx, dz] = WK_DIR[o.dir]; WKM.multiply(WKM2.makeRotationAxis(WKA.set(dz, 0, -dx), o.ang)); } }
  else if (o.st && o.st < 3) WKM.multiply(WKM2.makeRotationAxis(o.rot ? WKA.set(0, 0, 1) : WKA.set(1, 0, 0), o.st * 0.03 * (o.id % 2 ? 1 : -1)));
  const gone = o.kind === 'seg' && o.st >= 3;
  for (const p of o.parts) { const I = WK.im[p.k]; if (!I) continue; I.setMatrixAt(p.i, gone ? WK_HIDE : WKM2.multiplyMatrices(WKM, p.m)); I.instanceMatrix.needsUpdate = true; }
  if (o.kind !== 'seg') return;
  const K = WKIND[o.k], f = (o.k === 'glass' ? [1, 1.4, 1.8] : [1, 0.78, 0.58])[Math.min(2, o.st)] * (K.tk || 1);
  for (const p of o.parts) { const I = WK.im[p.k]; if (I) { I.setColorAt(p.i, WKC.copy(lin(o.tint)).multiplyScalar(f)); I.instanceColor.needsUpdate = true; } }
  const I = WK.im.rub; if (I && gone && o.rub.length) I.visible = true; if (I) for (const p of o.rub) { I.setMatrixAt(p.i, gone ? WKM2.multiplyMatrices(WKM, p.m) : WK_HIDE); I.setColorAt(p.i, WKC.copy(lin(o.k === 'cont' ? o.tint : K.rub)).multiplyScalar(o.k === 'cont' ? 1.6 : 1)); I.instanceMatrix.needsUpdate = true; I.instanceColor.needsUpdate = true; }
}
// a piece dents (stage 1, 2) or breaks (3): it leans and darkens, then bursts into chunks thrown away from what hit it (sx, sz), and its collision box goes on every client
function wkSegSet(o, s, sx, sz, fx) {
  if (!(s > o.st)) return; const K = WKIND[o.k]; o.st = s;
  const ax = o.rot ? 0 : 1, az = o.rot ? 1 : 0; let nx = az, nz = ax; if (sx !== undefined && sx !== null && (o.x - sx) * nx + (o.z - sz) * nz < 0) { nx = -nx; nz = -nz; }
  if (s >= 3) {
    const i = COL.indexOf(o.col); if (i >= 0) COL.splice(i, 1);
    if (K.rub) o.rcol = o.rot ? addCol(o.x, o.z, K.d * 1.25, o.w, 0, 0.8) : addCol(o.x, o.z, o.w, K.d * 1.25, 0, 0.8);
    wkMarksOff(o.id);
    if (fx) {
      const n = Math.round(K.n * (QL[QCUR].part || 1));
      for (let j = 0; j < n; j++) { const u = rnd(-0.5, 0.5) * o.w, sp = rnd(4, 11); debris(o.x + u * ax, rnd(0.3, K.h), o.z + u * az, K.deb, K.ds * rnd(0.6, 1.3), nx * sp + rnd(-3, 3), rnd(2, 8), nz * sp + rnd(-3, 3)); }
      for (let j = 0; j < 4; j++) { const u = rnd(-0.5, 0.5) * o.w; dust(o.x + u * ax, o.z + u * az, 3, 1.5); }
      sparks(o.x, K.h * 0.5, o.z, o.k === 'glass' ? 34 : 18, 9, o.k === 'glass' ? [0.75, 1, 1] : [1, 0.7, 0.3]);
      if (o.k === 'glass') { sfxAt('clank', o.x, o.z, 1.6); sfxAt('smash', o.x, o.z, 0.7); } else if (K.rub) { sfxAt('boom', o.x, o.z, 0.9); sfxAt('smash', o.x, o.z, 1.4); smoke(o.x, 1, o.z, 8, 1.5, 0.3, 2.5); } else { sfxAt('smash', o.x, o.z, 1.2); sfxAt('clank', o.x, o.z, 1); }
      const me = G.me; if (me) FX.shake = Math.max(FX.shake, (K.rub ? 0.7 : 0.3) / (1 + Math.hypot(me.x - o.x, me.z - o.z) / 12));
    }
  } else if (fx) { const u = rnd(-0.4, 0.4) * o.w, y = rnd(0.5, K.h - 0.3); sparks(o.x + u * ax, y, o.z + u * az, 10, 6); for (let j = 0; j < 2; j++) debris(o.x + u * ax, y, o.z + u * az, K.deb, K.ds * 0.5, nx * rnd(3, 6), rnd(2, 5), nz * rnd(3, 6)); sfxAt('clank', o.x, o.z, 0.9); }
  wkPose(o);
}
// a top starts to fall along WK_DIR[d]: its light goes out, its collision goes; it lands WK_FALL seconds later
function wkTopple(o, d, instant) {
  if (o.st) return; o.st = 1; o.dir = d; o.t = instant ? WK_FALL : 0;
  for (const c of o.cols) { const i = COL.indexOf(c); if (i >= 0) COL.splice(i, 1); } o.cols.length = 0;
  for (const f of o.fx) { f.visible = false; f.userData.qhi = f.userData.qlo = 0; }
  for (const p of o.parts) if (p.k === 'glowp') { const I = WK.im[p.k]; if (I) { I.setColorAt(p.i, WKC.setRGB(0.1, 0.1, 0.1)); I.instanceColor.needsUpdate = true; } }
  wkMarksOff(o.id);
  if (!instant) { sparks(o.x, 0.6, o.z, 18, 7); sfxAt('clank', o.x, o.z, 1.4); sfxAt('smash', o.x, o.z, 0.6); }
}
// it lies where it fell: low rubble for a post, a slab of cover for a billboard
function wkLanded(o, fx) {
  if (o.st !== 1) return; o.st = 2; const T = WTOP[o.k]; o.ang = Math.PI / 2 - T.end; o.t = WK_FALL; wkPose(o);
  const [dx, dz] = WK_DIR[o.dir], lie = (a0, a1, hw, h) => { const L = a1 - a0, cx = o.x + dx * (a0 + a1) / 2, cz = o.z + dz * (a0 + a1) / 2; return addCol(cx, cz, dx ? L : hw * 2, dx ? hw * 2 : L, 0, h); };
  o.cols.push(o.k === 'sign' ? lie(6.8, 10.4, 4.5, 1.2) : lie(0.4, T.h - 0.6, 0.3, 0.6));
  if (fx) {
    for (let a = 1; a < T.h; a += 1.6) dust(o.x + dx * a, o.z + dz * a, 3, o.k === 'sign' ? 3 : 1.2);
    const x = o.x + dx * T.h * 0.7, z = o.z + dz * T.h * 0.7; sfxAt('smash', x, z, 1.6); sfxAt('boom', x, z, o.k === 'sign' ? 0.8 : 0.4); sparks(x, 0.5, z, 16, 8);
    const me = G.me; if (me) FX.shake = Math.max(FX.shake, (o.k === 'sign' ? 1 : 0.5) / (1 + Math.hypot(me.x - x, me.z - z) / 14));
  }
}
function wkState() { return WK.all.map(o => o.kind === 'seg' ? o.st : o.st ? String.fromCharCode(97 + o.dir) : '0').join(''); }
// the host's whole state, for a client that missed something
function wkSync(s) {
  if (typeof s !== 'string') return;
  for (let i = 0; i < WK.all.length && i < s.length; i++) { const o = WK.all[i], ch = s[i]; if (o.kind === 'seg') { const v = +ch; if (v > o.st) wkSegSet(o, v, null, null, false); } else if (ch !== '0' && !o.st) { const d = ch.charCodeAt(0) - 97; if (d >= 0 && d < 4) { wkTopple(o, d, true); wkLanded(o, false); } } }
}
function wkMsg(m) {
  const o = WK.all[m.i];
  if (m.t === 'wk') { if (o && o.kind === 'seg') wkSegSet(o, m.s | 0, m.x, m.z, true); }
  else if (m.t === 'wkt') { if (o && o.kind === 'top' && m.d >= 0 && m.d < 4) wkTopple(o, m.d | 0, false); }
  else if (m.t === 'wks' && !NET.host) { wkSync(m.s); if (HZ.gate && m.g !== undefined) HZ.gate.open = m.g; }
}
// per frame on every client: falling tops swing down, the gate slides
function wkUpdate(dt) {
  const g = HZ.gate;
  if (g) {
    const t = g.open ? 1 : 0;
    if (g.p !== t) {
      g.p = t > g.p ? Math.min(1, g.p + dt / 2.4) : Math.max(0, g.p - dt / 2.4); const z = -56 - g.p * 12, c = g.col; g.door.position.z = z;
      if (g.p > 0.97) { c.y0 = 99; c.y1 = 99.1; } else { c.y0 = 0; c.y1 = 4.4; c.z0 = Math.max(-62, z - 6); c.z1 = z + 6; }
      if (Math.random() < 0.4) sparks(DISTRICT_X + 1, 0.2, Math.min(-50, z + 6), 2, 3);
    }
    g.lamps[0].visible = g.p > 0.97; g.lamps[1].visible = g.p <= 0.97 && (g.p === 0 || ((G.t * 4) | 0) % 2 === 0);
  }
  for (const o of WK.tops) if (o.st === 1) { o.t += dt; const f = Math.min(1, o.t / WK_FALL); o.ang = f * f * (Math.PI / 2 - WTOP[o.k].end); wkPose(o); if (f >= 1) wkLanded(o, true); }
}
// the ways across the map's dividing line an enemy can take: in the yard the gates of the district wall and every breach, in the foundry the bridges
function wallWays() { return MAP.div ? MAP.div.ways() : []; }
// the collision boxes of a piece that is still up (a billboard's legs only: its board is out of reach)
const WK_NONE = [];
function wkBoxes(o) { return (o.kind === 'seg' ? o.st < 3 : !o.st) ? o.hb : WK_NONE; }
function wkDist(o, x, z) { let d = 1e9; for (const c of wkBoxes(o)) d = Math.min(d, Math.hypot(x - clamp(x, c.x0, c.x1), z - clamp(z, c.z0, c.z1))); return d; }
// the piece a ray hit (an instanced part knows whose it is)
function wkPick(r) { const L = r.object.userData.wk, id = L && r.instanceId !== undefined ? L[r.instanceId] : undefined, o = WK.all[id]; return o && (o.kind === 'seg' || !o.st) ? id : undefined; } // a fallen post is just scenery
// pieces in a melee arc: the hammer and the shoulder bash break through
function wkNear(ox, oz, inArc) { const out = []; for (const o of WK.all) for (const c of wkBoxes(o)) { if (inArc(clamp(ox, c.x0, c.x1), clamp(oz, c.z0, c.z1), 0.4)) { out.push(o.id); sparks(clamp(ox, c.x0, c.x1), 2, clamp(oz, c.z0, c.z1), 10, 7); break; } } return out; }
// pooled wall marks: each remembers the piece it sits on, so it goes when the piece goes
function wkMark(P, p, n, own, s) {
  if (!P) return; const lim = Math.min(P.n, P === WK.marks ? ({ low: 40, med: 80 }[QCUR] || P.n) : P.n), i = P.i = (P.i + 1) % lim;
  WKQ.setFromUnitVectors(WKZ, n).multiply(WKQ2.setFromAxisAngle(WKZ, rnd(6.283))); P.I.setMatrixAt(i, WKM.compose(WKV.copy(p).addScaledVector(n, 0.03), WKQ, WKS.set(s, s, s))); P.I.instanceMatrix.needsUpdate = true; P.own[i] = own; P.I.visible = true;
}
function wkMarksOff(id) { for (const P of [WK.marks, WK.sc]) if (P) for (let i = 0; i < P.n; i++) if (P.own[i] === id) { P.I.setMatrixAt(i, WK_HIDE); P.own[i] = -1; P.I.instanceMatrix.needsUpdate = true; } }
// a bullet hole where a shot hit a wall (r is the raycast hit)
function wkShotMark(r, big) {
  if (!WK.marks || !r.face) return; const o = r.object;
  if (o.isInstancedMesh) { o.getMatrixAt(r.instanceId, WKM); WKM.premultiply(o.matrixWorld); } else WKM.copy(o.matrixWorld);
  WKA.copy(r.face.normal).transformDirection(WKM); if (Math.abs(WKA.y) > 0.6) return;
  const id = wkPick(r); wkMark(WK.marks, r.point, WKA, id === undefined ? -1 : id, big ? rnd(1, 1.2) : rnd(0.5, 0.7));
}
// a blast scorches the wall faces next to it
function wallScorch(x, y, z, s) {
  if (!WK.sc) return; const R0 = 2.2 + 2 * s; let n = 0;
  for (const c of COL) {
    if (c.pid !== undefined || c.y1 - c.y0 < 1.5 || c.y0 > y + R0 || c.y1 < y - R0) continue;
    let px = clamp(x, c.x0, c.x1), pz = clamp(z, c.z0, c.z1); const d = Math.hypot(px - x, pz - z); if (d > R0) continue;
    if (d < 0.01) { const f = [x - c.x0, c.x1 - x, z - c.z0, c.z1 - z], m = Math.min(...f), k = f.indexOf(m); if (k === 0) { px = c.x0; WKA.set(-1, 0, 0); } else if (k === 1) { px = c.x1; WKA.set(1, 0, 0); } else if (k === 2) { pz = c.z0; WKA.set(0, 0, -1); } else { pz = c.z1; WKA.set(0, 0, 1); } }
    else { const ux = x - px, uz = z - pz; if (Math.abs(ux) > Math.abs(uz)) WKA.set(Math.sign(ux), 0, 0); else WKA.set(0, 0, Math.sign(uz)); }
    wkMark(WK.sc, WKS.set(px, clamp(y, c.y0 + 0.8, c.y1 - 0.4), pz), WKA, c.wid === undefined ? -1 : c.wid, (1.5 + 1.6 * s) * (1 - d / R0 * 0.5)); if (++n >= 2) break;
  }
}
