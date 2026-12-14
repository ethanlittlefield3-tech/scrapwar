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

// the map: junkyard in the west and middle (the old yard sits around 0,0), a clean district east of the wall at x = 56
const DISTRICT_X = 56;
const HZ = { ct: 0, comp: { x: -88, z: -24, w: 12, py: 15.5, col: null }, crane: { x: -62, z: -20, ang: 0, r: 16, hy: 16, mag: 0, ta: 0, tr: 16, thy: 16, reach: [8, 29] }, pit: { x: 18, z: -88, w: 22, d: 12 }, V: null, alarmT: 0, msgT: 0 };
const COMP_CYCLE = 26, COMP_WARN = 16, COMP_SLAM = 19.5, COMP_DOWN = 19.85, COMP_RISE = 21.5, COMP_TOP = 15.5;
function compactorY(ct) { const t = ct % COMP_CYCLE; if (t < COMP_SLAM) return COMP_TOP; if (t < COMP_DOWN) { const f = (t - COMP_SLAM) / (COMP_DOWN - COMP_SLAM); return COMP_TOP * (1 - f * f); } if (t < COMP_RISE) return 0; return COMP_TOP * Math.min(1, (t - COMP_RISE) / (COMP_CYCLE - COMP_RISE)); }
function inRect(x, z, cx, cz, w, d, pad = 0) { return Math.abs(x - cx) < w / 2 + pad && Math.abs(z - cz) < d / 2 + pad; }
function inCompactor(x, z, pad = 0) { const c = HZ.comp; return inRect(x, z, c.x, c.z, c.w, c.w, pad); }
function inPit(x, z, pad = 0) { const p = HZ.pit; return inRect(x, z, p.x, p.z, p.w, p.d, pad); }
function hazardZone(x, z, pad = 0) { return inCompactor(x, z, pad + 1) || inPit(x, z, pad + 1); }
// hazard consoles: hold the use key at one to set its hazard off now (the compactor slams, the crane drops its load where you aim, the pit erupts), then it recharges
const CONSOLES = [{ k: 'comp', x: -78, z: -34, cd: 0, max: 40, word: 'SLAM', name: 'compactor', col: 0xff4a1a }, { k: 'crane', x: -47, z: -31, cd: 0, max: 30, word: 'DROP', name: 'magnet crane', col: 0x6ff6ff }, { k: 'pit', x: 36, z: -79, cd: 0, max: 45, word: 'ERUPT', name: 'molten pit', col: 0xffa020 }];
const ERUPT_T = 4.5;
function consoleBusy(c) { if (c.k === 'comp') return HZ.ct % COMP_CYCLE >= COMP_WARN; if (c.k === 'pit') return (HZ.erupt || 0) > 0; return false; }
function consoleNear(me) { for (let i = 0; i < CONSOLES.length; i++) { const c = CONSOLES[i]; if (Math.hypot(c.x - me.x, c.z - me.z) < 5 && me.y < 3) return { kind: 'hz', id: i, ready: c.cd <= 0 && !consoleBusy(c) }; } return null; }
function consoleText(it) { const c = CONSOLES[it.id]; if (c.cd > 0) return `${c.word} console recharging <small>(${Math.ceil(c.cd)}s)</small>`; if (consoleBusy(c)) return c.k === 'comp' ? 'The compactor is already coming down' : 'The pit is already erupting'; return `Hold ${keyGlyph('use')} to ${c.word} the ${c.name} <small>(${c.k === 'crane' ? 'drops its load where you aim' : c.k === 'pit' ? 'burns everything near the rim' : 'crushes everything inside'})</small>`; }
// tell the host which console, and for the crane, the spot on the ground the camera looks at
function consoleUse(it) { const v = new THREE.Vector3(); R.cam.getWorldDirection(v); const o = R.cam.position; let ax = null, az = null; if (v.y < -0.02) { const t = Math.min(140, -o.y / v.y); ax = o.x + v.x * t; az = o.z + v.z * t; } else { ax = o.x + v.x * 60; az = o.z + v.z * 60; } toHost({ t: 'hzuse', k: it.id, ax: +ax.toFixed(1), az: +az.toFixed(1) }); }
// jump pads: step on one and it throws the mech along its arrow ([x, z, vx, vy, vz]): two onto the central deck, two onto container tops
const JPADS = [[0, -15, 0, 23, 10.5], [0, 15, 0, 23, -10.5], [-24, -14.5, 0, 22, -6.5], [24, 14.5, 0, 22, 6.5]];

// free the GPU memory of the last match's scene. Cached materials (MAT) stay, so their shaders don't recompile
function disposeScene(S) {
  if (!S) return; if (S.background && S.background.isTexture) S.background.dispose(); if (S.environment) S.environment.dispose(); const keep = new Set([...Object.values(MAT), ...(typeof HALO !== 'undefined' ? Object.values(HALO) : [])]);
  S.traverse(o => { if (o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; } if (o.geometry) o.geometry.dispose(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (m.map) m.map.dispose(); if (m.emissiveMap) m.emissiveMap.dispose(); if (!keep.has(m)) m.dispose(); } });
}
function buildArena(seed) {
  disposeScene(R.scene);
  const S = new THREE.Scene(); R.scene = S; COL.length = 0; RAMPS.length = 0; STATIC_MESHES.length = 0; SBATCH.length = 0;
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
  const r = mulberry(seed);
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
    const along = k + 6.5, h = r() < 0.4 ? 5.2 : 2.6, skip = r() < 0.38, m = cont[Math.floor(r() * 4)];
    if (side === 3 || skip) continue;
    const x = side < 2 ? along : -73.5, z = side < 2 ? (side === 0 ? -73.5 : 73.5) : along;
    if (side < 2 && along > 44) continue; if (side === 2 && along > -42 && along < -4) continue; if (side === 0 && along > -2 && along < 34) continue;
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
    rp.position.set((x0 + x1) / 2, 2.6, 0); rp.rotation.z = sx * Math.atan2(5.5, len); rp.castShadow = rp.receiveShadow = true; sadd(rp, 1);
    RAMPS.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: -3.5, z1: 3.5, hx: sx, len, h: 5.5, xs: x0 });
  }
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
    sadd(cyl(0.2, 0.25, 10, dark).translateX(x).translateY(5).translateZ(z));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), glow(0xffd28a)); b.position.set(x, 10, z); sadd(b);
    const l = new THREE.PointLight(0xffb060, 1.1, 30, 2); l.position.set(x, 9.5, z); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(9, 24), new THREE.MeshBasicMaterial({ color: lin(0x6a4020), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending })); pool.rotation.x = -Math.PI / 2; pool.position.set(x, 0.06, z); pool.userData.qlo = 1; pool.visible = QCUR !== 'high'; S.add(pool);
    const h = halo(0xffc070, 7, 0.5); h.position.set(x, 10, z); S.add(h);
  }
  buildDistrict(S, r);
  buildHazards(S);
  flushStatic();
  // first person rig (arms attach to the camera)
  S.add(R.cam);
  return r;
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
  for (const [x, z] of [[66, -50], [66, 50], [100, -56], [100, 58], [70, -14], [70, 14]]) { sadd(box(0.35, 8, 0.35, white, x, 4, z), 1); addCol(x, z, 0.4, 0.4, 0, 8); strip(0.5, 1.2, 0.5, x, 8.4, z); const h = halo(0x7ff6ee, 5, 0.45); h.position.set(x, 8.5, z); S.add(h); }
  HZ.V = Object.assign(HZ.V || {}, { ring });
}

// hazards: the crushing compactor, the magnet crane and the molten pit
function buildHazards(S) {
  const V = HZ.V || (HZ.V = {}), C = HZ.comp, K = HZ.crane, P = HZ.pit;
  HZ.ct = 0; HZ.alarmT = 0; HZ.msgT = 0; Object.assign(K, { ang: -0.6, r: 16, hy: 16, mag: 0, ta: -0.6, tr: 16, thy: 16, st: 'idle', timer: 6, carry: 0, tgt: 0, dtE: 0, dt: [K.x, K.z] }); C.py = COMP_TOP;
  const steel = mat(0x4a4744, { metalness: 0.7, roughness: 0.45 }), dark = mat(0x23201e), yel = mat(0xffc21a, { metalness: 0.4, roughness: 0.5 }), stripeM = new THREE.MeshStandardMaterial({ map: stripeTexture(), roughness: 0.7, metalness: 0.3 });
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
  jib.add(box(3.4, 3, 3.4, mat(0xd99a1a, { metalness: 0.4 }), 0, 1.5, 0)); jib.add(box(32, 1.2, 1.4, yel, 15, 3.4, 0)); jib.add(box(9, 1.2, 1.4, yel, -5.5, 3.4, 0)); jib.add(box(3, 2.6, 2.4, mat(0x444444, { roughness: 0.9 }), -9, 2, 0));
  const glass = box(0.1, 1.2, 2.4, mat(0x1a2a33, { metalness: 0.9, roughness: 0.1 }), 1.75, 1.9, 0); jib.add(glass);
  const trolley = box(2, 0.8, 2, dark, 16, 2.4, 0); jib.add(trolley); V.trolley = trolley;
  const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 5), dark); S.add(cable); V.cable = cable;
  const mag = new THREE.Group(); mag.add(cyl(1.7, 1.9, 0.9, mat(0x2a2c30, { metalness: 0.8, roughness: 0.35 }), 16)); const mring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.12, 6, 28), glow(0x203038)); mring.rotation.x = Math.PI / 2; mring.position.y = -0.45; mag.add(mring);
  mag.add(box(1, 0.7, 1, mat(0xc0281a), 0, 0.75, 0)); const mh = halo(0x6ff6ff, 6, 0.6); mh.raycast = () => { }; mh.position.y = -0.6; mh.visible = false; mag.add(mh);
  mag.userData.pid = 'crane'; S.add(mag); STATIC_MESHES.push(mag); V.mag = mag; V.mring = mring; V.mhalo = mh;
  // molten pit: a low broken rim, glowing slag that eats anything that stands or lands in it
  const lt = lavaTexture(); lt.repeat.set(P.w / 10, P.d / 10);
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(P.w, P.d), new THREE.MeshBasicMaterial({ map: lt, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); lava.rotation.x = -Math.PI / 2; lava.position.set(P.x, 0.04, P.z); S.add(lava); V.lava = lava;
  const crust = new THREE.Mesh(new THREE.PlaneGeometry(P.w + 3, P.d + 3), new THREE.MeshStandardMaterial({ color: lin(0x1c1410), roughness: 1, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); crust.rotation.x = -Math.PI / 2; crust.position.set(P.x, 0.02, P.z); crust.receiveShadow = true; S.add(crust);
  const rimM = mat(0x3a3430, { roughness: 0.9 });
  for (const [x0, x1, z0, z1] of [[-P.w / 2 - 1.5, -3, -P.d / 2 - 1.5, -P.d / 2], [3, P.w / 2 + 1.5, -P.d / 2 - 1.5, -P.d / 2], [-P.w / 2 - 1.5, -2, P.d / 2, P.d / 2 + 1.5], [4, P.w / 2 + 1.5, P.d / 2, P.d / 2 + 1.5], [-P.w / 2 - 1.5, -P.w / 2, -P.d / 2, -2], [P.w / 2, P.w / 2 + 1.5, 2, P.d / 2]]) {
    const w = x1 - x0, d = z1 - z0, x = P.x + (x0 + x1) / 2, z = P.z + (z0 + z1) / 2; sadd(box(w, 0.7, d, rimM, x, 0.35, z), 1); addCol(x, z, w, d, 0, 0.7);
  }
  for (const [x, z] of [[-1, -1], [1, 1], [-1, 1]]) { const h = halo(0xff7a20, 16, 0.35); h.position.set(P.x + x * P.w / 4, 1.2, P.z + z * P.d / 5); S.add(h); }
  V.pitLight = null; { const l = new THREE.PointLight(0xff6a20, 1.8, 34, 2); l.position.set(P.x, 3, P.z); l.userData.qhi = 1; l.visible = QCUR === 'high'; S.add(l); V.pitLight = l; }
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
    c.cd = 0; const H = c.k === 'comp' ? HZ.comp : c.k === 'crane' ? HZ.crane : HZ.pit;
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
  for (const rp of RAMPS) if (x > rp.x0 && x < rp.x1 && z > rp.z0 && z < rp.z1) { const t = clamp(1 - Math.abs(x - rp.xs) / rp.len, 0, 1); const rh = t * rp.h; if (rh <= y + step + 0.6 && rh > h) h = rh; }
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
const LANDMARKS = [['by the compactor', -88, -24], ['under the magnet crane', -62, -20], ['by the molten pit', 18, -88], ['on the plaza', 80, 0], ['at the north tower', 84, -66], ['at the south tower', 84, 70], ['on the deck', 0, 0]];
function whereName(x, z) {
  let best = null, bd = 22; for (const [n, lx, lz] of LANDMARKS) { const d = Math.hypot(x - lx, z - lz); if (d < bd) { bd = d; best = n; } } if (best) return best;
  const ns = z < -35 ? 'north' : z > 35 ? 'south' : '', ew = x > DISTRICT_X ? '' : x < -35 ? 'west' : x > 25 ? 'east' : '';
  if (x > DISTRICT_X) return 'in the ' + (ns ? ns + ' ' : '') + 'district';
  return ns || ew ? `in the ${ns}${ns && ew ? '-' : ''}${ew} yard` : 'in the middle of the yard';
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
    case 'hz': if (!NET.host) { HZ.ct = m.a[0]; K.ta = m.a[1]; K.tr = m.a[2]; K.thy = m.a[3]; K.mag = m.a[4]; if (m.a.length > 8) { for (let i = 0; i < CONSOLES.length; i++) CONSOLES[i].cd = m.a[5 + i]; HZ.erupt = m.a[8]; } } break;
    case 'hzuse': { const c = CONSOLES[m.k]; if (!c) break; c.cd = c.max; if (c.k === 'pit') HZ.erupt = ERUPT_T; sparks(c.x, 2, c.z, 16, 5, [0.5, 1, 0.9]); sfxAt('supon', c.x, c.z, 1.2); if (c.k !== 'comp') sfxAt('alarm', c.x, c.z, 1.4);
      if (m.by === NET.myId) banner(c.k === 'comp' ? 'COMPACTOR SLAM' : c.k === 'crane' ? 'CRANE DROP' : 'PIT ERUPTION', c.k === 'comp' ? 'The press comes down in a second' : c.k === 'crane' ? 'The magnet swings to where you aimed' : 'Slag sprays over the rim for a few seconds', 1.6); break; }
    case 'hzno': banner('', m.k === 'crane' ? 'Nothing in reach for the magnet to lift' : 'Not ready yet', 1.2); break;
    case 'fire': addFire(m); break;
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
  V.lava.material.map.offset.set((HZ.ct * 0.015) % 1, Math.sin(HZ.ct * 0.25) * 0.06);
  if (Math.random() < 0.9) emit(0, P.x + rnd(-P.w / 2, P.w / 2), 0.2, P.z + rnd(-P.d / 2, P.d / 2), rnd(-0.6, 0.6), rnd(2, 5), rnd(-0.6, 0.6), 1, rnd(0.4, 0.6), 0.1, rnd(0.6, 1.4), -1);
  if (V.pitLight) V.pitLight.intensity = 1.7 + Math.sin(HZ.ct * 3.1) * 0.25 + Math.sin(HZ.ct * 7.3) * 0.1;
  for (const E of G.ev.values()) if (inPit(E.x, E.z) && E.y < 0.8 && Math.random() < 0.5) { sparks(E.x, 0.5, E.z, 3, 4, [1, 0.5, 0.1]); if (Math.random() < 0.2) smoke(E.x, 1, E.z, 1, 0.5, 0.2, 1.2); }
  if (me && !me.down && inPit(me.x, me.z) && me.y < 0.8 && Math.random() < 0.5) { sparks(me.x, 0.4, me.z, 2, 4, [1, 0.5, 0.1]); FX.shake = Math.max(FX.shake, 0.1); }
  // eruption: slag sprays high over the rim
  const er = HZ.erupt || 0; if (!NET.host && er > 0) HZ.erupt = Math.max(0, er - dt);
  V.lava.material.color.setScalar(er > 0 ? 1.6 + Math.sin(HZ.ct * 20) * 0.3 : 1);
  if (er > 0) { for (let i = 0; i < 6; i++) emit(0, P.x + rnd(-P.w / 2, P.w / 2), 0.4, P.z + rnd(-P.d / 2, P.d / 2), rnd(-5, 5), rnd(8, 20), rnd(-5, 5), 1, rnd(0.35, 0.6), 0.05, rnd(0.8, 1.6), 22); if (Math.random() < 0.25) smoke(P.x + rnd(-8, 8), 2, P.z + rnd(-4, 4), 2, 2, 0.15, 2.5); if (V.pitLight) V.pitLight.intensity = 4 + Math.random() * 2; if (me) { const d = Math.hypot(me.x - P.x, me.z - P.z); if (d < 40) FX.shake = Math.max(FX.shake, 0.25 * (1 - d / 40)); } if (Math.random() < dt * 3) sfxAt('flamer', P.x, P.z, 2); }
  // consoles: the screen glows and the bar fills as it recharges, the lamp blinks when ready
  if (!NET.host) for (const c of CONSOLES) if (c.cd > 0) c.cd = Math.max(0, c.cd - dt);
  for (let i = 0; i < CONSOLES.length; i++) {
    const c = CONSOLES[i], v = V.cons && V.cons[i]; if (!v) continue; const rdy = c.cd <= 0 && !consoleBusy(c), f = 1 - c.cd / c.max;
    v.bar.scale.x = Math.max(0.02, f); v.bar.position.x = -0.85 * (1 - f); v.bar.material = rdy ? glow(c.col) : glow(0x802010);
    v.scr.material.color.setScalar(rdy ? 1.4 + Math.sin(HZ.ct * 5) * 0.25 : 0.3); if (!rdy) v.scr.material.color.r = 0.75;
    const on = rdy && ((HZ.ct * 2) | 0) % 2 === 0; v.lamp.material = rdy ? glow(c.col) : glow(0x331008); v.hl.visible = on;
  }
  // fire puddles, burning wrecks and venting gas tanks
  firesUpdate(dt);
  for (const Q of G.pv.values()) {
    if (Q.burn) { const h = PROPS[Q.type].h; for (let i = 0; i < 2; i++) flameLick(Q.x + rnd(-1.2, 1.2), Q.y + h * 0.8, Q.z + rnd(-1.2, 1.2), 0.8); if (Math.random() < 0.3) smoke(Q.x, Q.y + h, Q.z, 1, 0.8, 0.12, 2.2); }
    if (Q.vent > 0) { Q.vent -= dt; for (let i = 0; i < 2; i++) emit(flameIdx(), Q.x, Q.y + 1, Q.z, rnd(-3, 3), rnd(-6, -2), rnd(-3, 3), 1, 0.8, 0.45, rnd(0.15, 0.3), 0); for (let i = 0; i < 3; i++) emit(0, Q.x, Q.y + 0.6, Q.z, rnd(-3, 3), rnd(-6, -2), rnd(-3, 3), 1, 0.85, 0.5, rnd(0.2, 0.4), 0); if (Math.random() < 0.6) smoke(Q.x, Q.y, Q.z, 1, 1, 0.7, 1); }
  }
  // jump pads throw the pilot standing on them
  if (me && !me.down && me.ground && me.y < 0.7) for (const [x, z, vx, vy, vz] of JPADS) if (Math.hypot(me.x - x, me.z - z) < 2.2) { me.vx = vx + (x - me.x) * 0.85; me.vy = vy; me.vz = vz + (z - me.z) * 0.85; me.ground = false; me.y += 0.1; me.zipT = 1.6; FX.shake = Math.max(FX.shake, 0.35); sfx('jet', 1.2); sfx('supchg', 0.5); dust(x, z, 12, 2.5); toHost({ t: 'jpad' }); break; }
  // plaza halo ring
  V.ring.rotation.y += dt * 0.7; V.ring.rotation.x = Math.PI / 2 + Math.sin(HZ.ct * 0.6) * 0.25;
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
  const p = at(HZ.pit.x, HZ.pit.z); if (p) { x.fillStyle = 'rgba(255,110,30,.55)'; x.fillRect(p[0] - HZ.pit.w * sc / 2, p[1] - HZ.pit.d * sc / 2, HZ.pit.w * sc, HZ.pit.d * sc); }
  const t = HZ.ct % COMP_CYCLE, c = at(HZ.comp.x, HZ.comp.z); if (c) { x.strokeStyle = t >= COMP_WARN && t < COMP_DOWN && (G.t * 4 | 0) % 2 ? '#ff3a1a' : 'rgba(255,194,26,.6)'; x.lineWidth = 2; const s = HZ.comp.w * sc; x.strokeRect(c[0] - s / 2, c[1] - s / 2, s, s); }
  // consoles that are ready: a small dot in the hazard's color; fire puddles: orange dots
  for (const c of CONSOLES) if (c.cd <= 0 && !consoleBusy(c)) { const q = at(c.x, c.z); if (q) { x.fillStyle = '#' + c.col.toString(16).padStart(6, '0'); x.beginPath(); x.arc(q[0], q[1], 2.5, 0, 7); x.fill(); } }
  if (HZ.fires) for (const f of HZ.fires) { const q = at(f.x, f.z); if (q) { x.fillStyle = 'rgba(255,120,30,.6)'; x.beginPath(); x.arc(q[0], q[1], Math.max(2, f.r * sc), 0, 7); x.fill(); } }
  // super weapons on the ground: a pulsing ring in their color, pinned to the edge when far
  for (const K of G.kv.values()) if (isSup(K.part)) { const q = at(K.x, K.z, 1); x.strokeStyle = supCss(K.part); x.lineWidth = 2.5; x.beginPath(); x.arc(q[0], q[1], 4 + Math.sin(G.t * 6) * 1.5, 0, 7); x.stroke(); }
  for (const D of G.pv.values()) if (D.type === 'drop') { const q = at(D.x, D.z, 1); x.fillStyle = '#5ff3e6'; x.save(); x.translate(q[0], q[1]); x.rotate(Math.PI / 4); const s = 4 + Math.sin(G.t * 6) * 1.2; x.fillRect(-s, -s, s * 2, s * 2); x.restore(); }
}
