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
  for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(20,14,10,.35)'; x.lineWidth = 2 + r() * 5; x.beginPath(); x.moveTo(r() * 512, r() * 512); x.lineTo(r() * 512, r() * 512); x.stroke(); }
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
  const me = box(w, h, d, m, x, y + h / 2, z); me.rotation.y = rotY; R.scene.add(me); STATIC_MESHES.push(me);
  const s = Math.abs(Math.sin(rotY)) > 0.5; addCol(x, z, s ? d : w, s ? w : d, y, y + h); return me;
}

function buildArena(seed) {
  const S = new THREE.Scene(); R.scene = S; COL.length = 0; RAMPS.length = 0; STATIC_MESHES.length = 0;
  S.background = skyTexture();
  S.fog = new THREE.Fog(0x8a4630, 40, 190);
  // warm low sun for the key, a dusky violet sky fill so shade reads cool, warm bounce off the dirt
  S.add(new THREE.HemisphereLight(0xc8b4c8, 0x4a2c1c, 0.85));
  const sun = new THREE.DirectionalLight(0xffa060, 1.8); sun.position.set(-60, 45, -40); sun.castShadow = true;
  sun.shadow.mapSize.set(QL[QCUR].map, QL[QCUR].map); sun.castShadow = QL[QCUR].sh; const sc = sun.shadow.camera; sc.left = sc.bottom = -85; sc.right = sc.top = 85; sc.far = 220; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  S.add(sun); S.add(sun.target); R.sun = sun;
  const rim = new THREE.DirectionalLight(0x6a8cff, 0.55); rim.position.set(50, 30, 60); S.add(rim);
  // ground
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95, metalness: 0.05 }));
  gnd.rotation.x = -Math.PI / 2; gnd.receiveShadow = true; S.add(gnd); STATIC_MESHES.push(gnd);
  // distant junk silhouettes
  const far = mat(0x2a1a14, { roughness: 1 });
  for (let i = 0; i < 46; i++) { const a = i / 46 * Math.PI * 2, d = 120 + rnd(40); const h = rnd(6, 26); const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(8, 20), h, 5), far); m.position.set(Math.cos(a) * d, h / 2 - 1, Math.sin(a) * d); S.add(m); }
  const r = mulberry(seed);
  const cont = [rustTexture('#7a3d22'), rustTexture('#2f4a5a'), rustTexture('#5a5f2f'), rustTexture('#6b2222')].map(t => new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, metalness: 0.4 }));
  // perimeter of stacked containers
  for (let side = 0; side < 4; side++) {
    for (let k = -ARENA; k < ARENA; k += 13) {
      const along = k + 6.5, h = r() < 0.4 ? 5.2 : 2.6;
      const x = side < 2 ? along : (side === 2 ? -ARENA - 1.5 : ARENA + 1.5), z = side < 2 ? (side === 0 ? -ARENA - 1.5 : ARENA + 1.5) : along;
      const m = cont[Math.floor(r() * 4)];
      if (side < 2) solidBox(12.6, h, 3, m, x, 0, z); else solidBox(3, h, 12.6, m, x, 0, z);
      if (h > 3) continue;
    }
  }
  // gates where enemies come in: dark gaps marked with lights
  // central deck with ramps
  const steel = mat(0x5b5550, { metalness: 0.6, roughness: 0.6 }), dark = mat(0x2b2724);
  const deck = box(26, 0.8, 12, steel, 0, 5.1, 0); S.add(deck); STATIC_MESHES.push(deck); addCol(0, 0, 26, 12, 4.7, 5.5);
  for (const sx of [-11, 11]) for (const sz of [-4.5, 4.5]) { const p = box(1, 4.7, 1, dark, sx, 2.35, sz); S.add(p); STATIC_MESHES.push(p); addCol(sx, sz, 1, 1, 0, 4.7); }
  // railings
  for (const sz of [-5.8, 5.8]) { const rl = box(26, 0.15, 0.15, mat(0xffc21a), 0, 6.5, sz); S.add(rl); for (let x = -12; x <= 12; x += 4) S.add(box(0.15, 1, 0.15, dark, x, 6, sz)); }
  for (const sx of [-1, 1]) {
    const len = 14, x0 = sx * 13, x1 = sx * (13 + len);
    const rp = new THREE.Mesh(new THREE.BoxGeometry(len + 0.6, 0.6, 7), steel);
    rp.position.set((x0 + x1) / 2, 2.6, 0); rp.rotation.z = sx * Math.atan2(5.5, len); rp.castShadow = rp.receiveShadow = true; S.add(rp); STATIC_MESHES.push(rp);
    RAMPS.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: -3.5, z1: 3.5, hx: sx, len, h: 5.5, xs: x0 });
  }
  // crane wreck
  const crane = mat(0xc98a1a, { metalness: 0.5 });
  const cx = -38, cz = 34;
  for (let i = 0; i < 6; i++) { const seg = box(2.2, 4, 2.2, crane, cx, 2 + i * 4, cz); S.add(seg); }
  addCol(cx, cz, 2.2, 2.2, 0, 24);
  const boom = box(34, 1.6, 1.6, crane, cx + 15, 22, cz - 3); boom.rotation.z = -0.35; boom.rotation.y = 0.3; S.add(boom);
  const cab = box(5, 4, 5, mat(0x8a5a1a), cx + 2, 2, cz + 4); S.add(cab); STATIC_MESHES.push(cab); addCol(cx + 2, cz + 4, 5, 5, 0, 4);
  // scrap piles (round blockers)
  const pileM = [mat(0x3d332b, { roughness: 1 }), mat(0x4f3a2a, { roughness: 1 }), mat(0x34312e, { roughness: 1 })];
  const piles = [[42, -40, 8], [-46, -30, 7], [30, 44, 6], [55, 10, 5], [-58, 8, 6], [10, -56, 6], [-20, 56, 5]];
  for (const [x, z, s] of piles) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(s, s * 0.9, 7), pick(pileM)); m.position.set(x, s * 0.45, z); m.rotation.y = r() * 3; m.castShadow = m.receiveShadow = true; S.add(m); STATIC_MESHES.push(m);
    addCol(x, z, s * 1.1, s * 1.1, 0, s * 0.55);
    for (let i = 0; i < 6; i++) { const j = box(rnd(1, 3), rnd(0.3, 1), rnd(1, 3), pick([mat(0x6a5040), mat(0x444a50), mat(0x7a3020)]), x + rnd(-s, s), s * 0.3 + rnd(s * 0.4), z + rnd(-s, s)); j.rotation.set(rnd(3), rnd(3), rnd(3)); S.add(j); }
  }
  // containers inside the yard as hard cover
  const inner = [[-24, -22, 0], [24, 22, 0], [-26, 18, Math.PI / 2], [28, -20, Math.PI / 2], [0, -34, 0], [0, 36, 0], [-50, -52, 0.6], [52, 52, -0.6], [50, -56, 0], [-54, 50, Math.PI / 2]];
  for (const [x, z, ry] of inner) { const m = cont[Math.floor(r() * 4)]; const rr = Math.abs(Math.sin(ry)) > 0.5 ? Math.PI / 2 : 0; solidBox(12.2, 2.6, 2.6, m, x, 0, z, rr); if (r() < 0.4) solidBox(12.2, 2.6, 2.6, cont[Math.floor(r() * 4)], x, 2.6, z, rr); }
  // lamp posts for light pools
  const lampM = glow(0xffd28a);
  for (const [x, z] of [[-36, -36], [36, -36], [-36, 36], [36, 36]]) {
    S.add(cyl(0.2, 0.25, 10, dark).translateX(x).translateY(5).translateZ(z));
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), lampM); b.position.set(x, 10, z); S.add(b);
    const l = new THREE.PointLight(0xffb060, 1.1, 30, 2); l.position.set(x, 9.5, z); S.add(l);
    const h = halo(0xffc070, 7, 0.5); h.position.set(x, 10, z); S.add(h);
  }
  // first person rig (arms attach to the camera)
  S.add(R.cam);
  return r;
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
  let hit = false;
  for (const c of COL) {
    if (c.y1 <= y + 0.9 || c.y0 >= y + ht) continue;
    const nx = clamp(x, c.x0, c.x1), nz = clamp(z, c.z0, c.z1); let dx = x - nx, dz = z - nz; const d2 = dx * dx + dz * dz;
    if (d2 < rad * rad) {
      hit = true;
      if (d2 > 1e-6) { const d = Math.sqrt(d2); x = nx + dx / d * rad; z = nz + dz / d * rad; }
      else { const l = x - c.x0, rr = c.x1 - x, t = z - c.z0, b = c.z1 - z, m = Math.min(l, rr, t, b); if (m === l) x = c.x0 - rad; else if (m === rr) x = c.x1 + rad; else if (m === t) z = c.z0 - rad; else z = c.z1 + rad; }
    }
  }
  const L = ARENA - 0.5 - rad; x = clamp(x, -L, L); z = clamp(z, -L, L);
  return [x, z, hit];
}
function pointSolid(x, y, z) { if (y < 0) return true; for (const c of COL) if (x > c.x0 && x < c.x1 && z > c.z0 && z < c.z1 && y > c.y0 && y < c.y1) return true; return Math.abs(x) > ARENA + 3 || Math.abs(z) > ARENA + 3; }
