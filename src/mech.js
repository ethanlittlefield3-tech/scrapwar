// ---------- mech models built from parts ----------
const DECALTEX = {};
function decalTex(i) {
  if (DECALTEX[i]) return DECALTEX[i];
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.font = 'bold 48px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(DECALS[i] || '★', 32, 35);
  const t = new THREE.CanvasTexture(c); return DECALTEX[i] = t;
}
function tagMesh(o, zone) { o.traverse(m => { if (m.isMesh) m.userData.zone = zone; }); return o; }
// rigid parts are merged to cut draw calls: every mesh under g, reached through groups that do not move on their own (not in keep), joins one mesh per hit zone for lit parts and one for glowing parts.
// Each part keeps its exact look: its color, roughness, metalness and glow ride on its vertices (vMat). A merged mesh casts and takes shadows if any of its parts did.
// Parts with a texture, see-through or two-sided ones merge only with parts of the same material. Meshes marked userData.solo (the vent, whose material blinks) and meshes with children stay as they are.
// paint patterns are drawn in the shader from each vertex's pattern code and second color (aPat: rgb = trim, w = PATTERNS index), in the merged part's own space,
// so a pattern costs no texture and no extra draw call. Code 0 (solid paint, and everything that is not paint) leaves the color alone
const PATGLSL = `float swRK = 0.;
float swH(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float swN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(swH(i), swH(i + vec3(1., 0., 0.)), f.x), mix(swH(i + vec3(0., 1., 0.)), swH(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(swH(i + vec3(0., 0., 1.)), swH(i + vec3(1., 0., 1.)), f.x), mix(swH(i + vec3(0., 1., 1.)), swH(i + vec3(1., 1., 1.)), f.x), f.y), f.z); }
void swPattern(inout vec3 col) {
  if (vPat.w < .5) return; vec3 p = vPP; float k = 0.; int c = int(vPat.w + .5); vec3 sc = vPat.rgb;
  if (c == 1) k = smoothstep(.46, .54, abs(fract((p.x + p.y + p.z) * 1.1) - .5) * 2.);
  else if (c == 2) k = smoothstep(.5, .54, (swN(p * 1.3) + .5 * swN(p * 2.9 + 7.)) / 1.5);
  else if (c == 3) { vec3 q = floor(p * 4.) / 4.; k = step(.52, (swN(q * 1.4) + .5 * swN(q * 3.1 + 7.)) / 1.5); }
  else if (c == 4) { float n = (swN(p * 2.4) + .5 * swN(p * 6.1 + 3.) + .25 * swN(p * 13.)) / 1.75; k = smoothstep(.55, .63, n); swRK = k; col *= 1. - .3 * smoothstep(.4, .55, n); sc = mix(vec3(.17, .055, .018), vec3(.06, .025, .012), swN(p * 9.)); }
  else k = smoothstep(.6, .66, abs(fract(abs(p.x) - p.y) - .5) * 2.);
  col = mix(col, sc, k);
}
`;
function vMat(lit) {
  if (!lit) return MAT.vglow || (MAT.vglow = new THREE.MeshBasicMaterial({ vertexColors: true }));
  if (MAT.vpbr) return MAT.vpbr; const m = MAT.vpbr = new THREE.MeshStandardMaterial({ vertexColors: true });
  m.onBeforeCompile = sh => {
    sh.vertexShader = 'attribute vec2 aRM;\nattribute vec3 aEm;\nvarying vec2 vRM;\nvarying vec3 vEm;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvRM = aRM; vEm = aEm;');
    sh.vertexShader = 'attribute vec4 aPat;\nvarying vec4 vPat;\nvarying vec3 vPP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPat = aPat; vPP = position;');
    sh.fragmentShader = 'varying vec4 vPat;\nvarying vec3 vPP;\n' + PATGLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tswPattern(diffuseColor.rgb);');
    sh.fragmentShader = 'varying vec2 vRM;\nvarying vec3 vEm;\n' + sh.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vRM.x, 0.95, swRK);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vEm;');
  };
  return m;
}
function bakeKind(M) { if (M.map || M.transparent || M.side !== THREE.FrontSide || M.vertexColors || M.alphaTest) return M.uuid; return M.isMeshStandardMaterial && !M.isMeshPhysicalMaterial && !M.emissiveMap && !M.roughnessMap && !M.metalnessMap && !M.normalMap ? 'lit' : M.type === 'MeshBasicMaterial' ? 'glow' : M.uuid; }
// each part's look rides on its vertices: color, roughness and metalness, glow, and the paint pattern code
function bakeAttrs(geo, e) {
  const n = geo.attributes.position.count, col = new Float32Array(n * 3), rm = new Float32Array(n * 2), em = new Float32Array(n * 3), pa = new Float32Array(n * 4); let o = 0;
  for (const it of e.list) { const M = it.m.material, c = it.m.geometry.attributes.position.count, ei = M.emissiveIntensity ?? 0; for (let i = o; i < o + c; i++) { col[i * 3] = M.color.r; col[i * 3 + 1] = M.color.g; col[i * 3 + 2] = M.color.b; if (e.kind === 'lit') { rm[i * 2] = M.roughness; rm[i * 2 + 1] = M.metalness; em[i * 3] = M.emissive.r * ei; em[i * 3 + 1] = M.emissive.g * ei; em[i * 3 + 2] = M.emissive.b * ei; if (it.m.userData.pat) pa.set(it.m.userData.pat, i * 4); } } o += c; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (e.kind === 'lit') { geo.setAttribute('aRM', new THREE.BufferAttribute(rm, 2)); geo.setAttribute('aEm', new THREE.BufferAttribute(em, 3)); geo.setAttribute('aPat', new THREE.BufferAttribute(pa, 4)); }
}
function bake(g, keep) {
  const groups = new Map(), rel = new THREE.Matrix4();
  const subs = [], walk = o => { for (const c of o.children) { if (keep && keep.has(c)) continue; if (c.isMesh) { if (!c.userData.solo && !c.children.length) add(c); } else if (!c.isSprite && c.children.length) { subs.push(c); walk(c); } } };
  const add = m => {
    rel.identity(); for (let o = m; o !== g; o = o.parent) { o.updateMatrix(); rel.premultiply(o.matrix); }
    const z = m.userData.zone, kind = bakeKind(m.material), k = kind + '|' + (z || ''); let e = groups.get(k);
    if (!e) groups.set(k, e = { list: [], kind, zone: z, cast: false, recv: false });
    e.list.push({ geometry: m.geometry, matrix: rel.clone(), m }); e.cast = e.cast || m.castShadow; e.csr = Math.max(e.csr || 0, m.castShadow ? (m.userData.csr || 9) : 0); e.recv = e.recv || m.receiveShadow;
  };
  walk(g);
  for (const e of groups.values()) {
    const v = e.kind === 'lit' || e.kind === 'glow'; if (e.list.length < 2 && !v) continue;
    for (const it of e.list) it.m.parent.remove(it.m);
    const geo = mergeGeo(e.list);
    if (v) bakeAttrs(geo, e);
    const me = new THREE.Mesh(geo, v ? vMat(e.kind === 'lit') : e.list[0].m.material); me.castShadow = e.cast; if (e.cast) me.userData.csr = e.csr; me.receiveShadow = e.recv; me.matrixAutoUpdate = false; if (e.zone !== undefined) me.userData.zone = e.zone; g.add(me);
  }
  // groups left empty go; the ones still holding something stay put relative to g
  for (let i = subs.length - 1; i >= 0; i--) { const o = subs[i]; if (!o.children.length) o.parent.remove(o); else { o.updateMatrix(); o.matrixAutoUpdate = false; } }
  return g;
}

// legs are skinned: every part rides one bone (the hip, knee and ankle groups themselves, the legs group as the pelvis), so the whole leg set is one draw call per kind (lit, glowing)
// and each joint still bends on its own. The parts keep the same vertex look as bake(). M.legSrc keeps the parts per bone so a shot-off leg can tumble away as wreckage
function vMatS(lit) { const k = lit ? 'vpbrS' : 'vglowS'; if (MAT[k]) return MAT[k]; const b = vMat(lit), m = b.clone(); m.skinning = true; if (lit) m.onBeforeCompile = b.onBeforeCompile; return MAT[k] = m; }
function skinBake(L, bones, M) {
  const idx = new Map(bones.map((b, i) => [b, i])), groups = new Map(), rel = new THREE.Matrix4(), src = [];
  const add = (m, bi) => {
    const kind = bakeKind(m.material); if (kind !== 'lit' && kind !== 'glow') return;
    rel.identity(); for (let o = m; o !== L; o = o.parent) { o.updateMatrix(); rel.premultiply(o.matrix); }
    const z = m.userData.zone, k = kind + '|' + (z || ''); let e = groups.get(k);
    if (!e) groups.set(k, e = { list: [], kind, zone: z, cast: false, recv: false, csr: 0 });
    const it = { geometry: m.geometry, matrix: rel.clone(), m, bi }; e.list.push(it); src.push(it); e.cast = e.cast || m.castShadow; e.csr = Math.max(e.csr, m.castShadow ? (m.userData.csr || 9) : 0); e.recv = e.recv || m.receiveShadow;
  };
  const walk = (o, bi) => { for (const c of [...o.children]) { if (c.isMesh) { if (!c.userData.solo && !c.children.length) add(c, bi); } else if (!c.isSprite) walk(c, idx.has(c) ? idx.get(c) : bi); } };
  walk(L, 0);
  for (const it of src) it.m.parent.remove(it.m);
  let p = L; while (p.parent) p = p.parent; p.updateMatrixWorld(true);
  const sk = new THREE.Skeleton(bones), meshes = [];
  for (const e of groups.values()) {
    const geo = mergeGeo(e.list); bakeAttrs(geo, e);
    const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); let o = 0;
    for (const it of e.list) { const c = it.geometry.attributes.position.count; for (let i = o; i < o + c; i++) { si[i * 4] = it.bi; sw[i * 4] = 1; } o += c; }
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.boundingSphere.radius *= 1.2;
    const me = new THREE.SkinnedMesh(geo, vMatS(e.kind === 'lit')); me.castShadow = e.cast; if (e.cast) me.userData.csr = e.csr; me.receiveShadow = e.recv; if (e.zone !== undefined) me.userData.zone = e.zone;
    L.add(me); me.updateMatrixWorld(true); me.bind(sk, me.matrixWorld); meshes.push(me);
  }
  M.skel = sk; M.legSrc = src; M.bones = bones; SKELS.add(sk); return meshes;
}
// a skeleton's bone texture lives on the GPU until disposed: every few seconds the ones no longer in a live scene (a picked-up part, legs shot off) let theirs go.
// One that shows up again simply gets a new texture
const SKELS = new Set();
function skelSweep() { for (const S of SKELS) { let o = S.bones[0]; while (o.parent) o = o.parent; if (o !== R.scene && !(typeof MENU !== 'undefined' && o === MENU.scene)) { S.dispose(); SKELS.delete(S); } } }

// weapon model, barrel points down -z
function weaponModel(id, paint) {
  const g = new THREE.Group(), dk = mat(0x2a2c30, { metalness: 0.7, roughness: 0.4 }), pt = mat(paint), P = PARTS.arm[id];
  if (id === 'autocannon') {
    g.add(box(0.7, 0.7, 1.4, pt, 0, 0, 0)); const b = cyl(0.14, 0.14, 2.2, dk, 8); b.rotation.x = Math.PI / 2; b.position.set(0, 0.05, -1.7); g.add(b);
    const d = cyl(0.35, 0.35, 0.5, dk, 10); d.rotation.z = Math.PI / 2; d.position.set(0, -0.35, 0.1); g.add(d);
    g.add(box(0.16, 0.16, 0.2, glow(P.col), 0, 0.05, -2.8));
  } else if (id === 'rail') {
    g.add(box(0.55, 0.8, 2.8, pt, 0, 0, -0.8)); g.add(box(0.12, 0.12, 2.6, glow(P.col), 0.3, 0.1, -0.9)); g.add(box(0.12, 0.12, 2.6, glow(P.col), -0.3, 0.1, -0.9));
    g.add(box(0.3, 0.3, 0.6, dk, 0, 0.1, -2.4)); g.add(box(0.2, 0.2, 0.1, glow(P.col), 0, 0.1, -2.75));
  } else if (id === 'scatter') {
    g.add(box(0.95, 0.85, 1.2, pt, 0, 0, 0));
    for (const [x, y] of [[-0.25, 0.15], [0.25, 0.15], [0, -0.2]]) { const b = cyl(0.17, 0.2, 1.3, dk, 8); b.rotation.x = Math.PI / 2; b.position.set(x, y, -1.2); g.add(b); }
    g.add(box(1.0, 0.15, 0.15, glow(P.col), 0, 0.5, -0.3));
  } else if (id === 'hammer') {
    const h = cyl(0.13, 0.13, 3.2, dk, 8); h.rotation.x = Math.PI / 2; h.position.set(0, 0, -1.3); g.add(h);
    g.add(box(1.5, 1.1, 1.1, pt, 0, 0, -2.9)); g.add(box(1.56, 0.22, 1.16, mat(0x1a1a1a), 0, 0.25, -2.9)); g.add(box(1.56, 0.22, 1.16, mat(0x1a1a1a), 0, -0.25, -2.9));
    g.add(box(0.5, 0.5, 0.5, dk, 0, 0, 0.2));
  } else if (id === 'grapple') {
    g.add(box(0.6, 0.6, 1.5, pt, 0, 0, -0.2)); const sp = cyl(0.3, 0.3, 0.4, dk, 12); sp.rotation.z = Math.PI / 2; sp.position.set(0, 0.1, 0.2); g.add(sp);
    const b = cyl(0.12, 0.12, 1.2, dk, 8); b.rotation.x = Math.PI / 2; b.position.set(0, 0, -1.4); g.add(b);
    for (const a of [0, 2.1, 4.2]) { const c = box(0.08, 0.5, 0.08, glow(P.col), Math.cos(a) * 0.22, Math.sin(a) * 0.22, -2.05); c.rotation.x = 0.5; g.add(c); }
  } else if (id === 'flamer') {
    g.add(box(0.75, 0.75, 1.3, pt, 0, 0, 0)); const tk = cyl(0.32, 0.32, 1.1, mat(0x8a2a1a), 10); tk.rotation.x = Math.PI / 2; tk.position.set(0, -0.5, 0.2); g.add(tk);
    const n = cyl(0.12, 0.26, 1.6, dk, 8); n.rotation.x = -Math.PI / 2; n.position.set(0, 0.05, -1.4); g.add(n);
    g.add(box(0.14, 0.14, 0.14, glow(P.col), 0, -0.15, -2.15)); g.add(box(0.8, 0.12, 0.12, glow(0xff3a1a), 0, 0.42, 0.3));
  } else if (id === 'arc') {
    g.add(box(0.65, 0.7, 1.6, pt, 0, 0, -0.1)); const r = cyl(0.1, 0.1, 1.4, dk, 8); r.rotation.x = Math.PI / 2; r.position.set(0, 0.05, -1.5); g.add(r);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.3 - i * 0.04, 0.06, 6, 14), glow(P.col)); c.position.set(0, 0.05, -1.1 - i * 0.45); g.add(c); }
    g.add(box(0.2, 0.2, 0.2, glow(0xffffff), 0, 0.05, -2.25));
  } else if (id === 'shield') {
    g.add(box(0.55, 0.6, 0.9, dk, 0, 0, 0.2));
    const pl = new THREE.Group(); pl.position.set(0, 0.1, -0.7); g.add(pl); g.userData.plate = pl;
    pl.add(box(1.9, 2.6, 0.16, pt, 0, 0, 0)); pl.add(box(2.0, 0.14, 0.24, dk, 0, 1.25, 0)); pl.add(box(2.0, 0.14, 0.24, dk, 0, -1.25, 0));
    pl.add(box(1.1, 0.28, 0.06, glow(P.col), 0, 0.55, -0.1)); for (const x of [-0.7, 0.7]) pl.add(box(0.12, 2.2, 0.08, mat(0x1a1a1a), x, -0.1, -0.1));
  } else if (P.sup) return P.fld ? fieldModel(id, P, dk) : superModel(id, P, dk);
  else {
    g.add(box(1.1, 1.0, 1.4, pt, 0, 0, -0.2));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const t = cyl(0.14, 0.14, 0.1, glow(P.col), 8); t.rotation.x = Math.PI / 2; t.position.set(-0.32 + i * 0.32, -0.2 + j * 0.4, -0.92); g.add(t); }
  }
  return g;
}

// super weapons: oversized, black and yellow hazard bands, glowing in their own color. They keep their colors whoever bolts them on
function hazBands(g, w, h, z0, n, len) { const yl = mat(0xffc21a, { metalness: 0.3, roughness: 0.6 }), bk = mat(0x141414, { roughness: 0.7 }); for (let i = 0; i < n; i++) g.add(box(w, h, len / n, i % 2 ? bk : yl, 0, 0, z0 - (i + 0.5) * len / n)); }
function superModel(id, P, dk) {
  const g = new THREE.Group(), gl = glow(P.col), hv = mat(0x24262a, { metalness: 0.75, roughness: 0.35 });
  if (id === 'jcannon') {
    g.add(box(1.15, 1.15, 2.0, hv, 0, 0, 0.1)); hazBands(g, 1.2, 0.5, 0.9, 6, 1.8); g.add(box(1.25, 0.35, 0.5, gl, 0, 0.5, 0.75));
    const b = cyl(0.34, 0.42, 3.4, dk, 12); b.rotation.x = Math.PI / 2; b.position.set(0, 0.05, -2.4); g.add(b);
    for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 6, 16), gl); c.position.set(0, 0.05, -1.4 - i * 0.8); g.add(c); }
    const mz = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 6, 16), gl); mz.position.set(0, 0.05, -4.1); g.add(mz); g.add(box(0.36, 0.36, 0.1, glow(0xffffff), 0, 0.05, -4.05));
    for (const sx of [-1, 1]) g.add(box(0.14, 0.14, 2.6, gl, sx * 0.48, -0.42, -1.7));
  } else if (id === 'mortar') {
    g.add(box(1.4, 1.0, 1.7, hv, 0, -0.1, 0)); hazBands(g, 1.45, 0.3, 0.85, 5, 1.7);
    const t = cyl(0.5, 0.55, 2.5, dk, 12); t.rotation.x = Math.PI / 2 - 0.45; t.position.set(0, 0.55, -1.05); g.add(t);
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.11, 6, 16), gl); r.rotation.x = -0.45; r.position.set(0, 1.05, -2.15); g.add(r);
    const dr = cyl(0.42, 0.42, 0.9, hv, 12); dr.rotation.z = Math.PI / 2; dr.position.set(0, -0.35, 0.55); g.add(dr);
    for (let i = 0; i < 4; i++) { const sh = cyl(0.12, 0.12, 0.5, gl, 6); sh.rotation.x = Math.PI / 2; sh.position.set(-0.45 + i * 0.3, 0.55, 0.85); g.add(sh); }
  } else {
    g.add(box(1.05, 1.05, 1.9, hv, 0, 0, 0.1)); hazBands(g, 1.1, 0.35, 1.0, 6, 1.9);
    for (const sx of [-1, 1]) { const n = cyl(0.2, 0.28, 0.5, dk, 8); n.rotation.x = Math.PI / 2; n.position.set(sx * 0.32, -0.15, 1.2); g.add(n); g.add(box(0.22, 0.22, 0.06, gl, sx * 0.32, -0.15, 1.46)); }
    g.add(box(1.7, 1.45, 1.3, dk, 0, 0, -1.55)); g.add(box(1.76, 0.2, 1.36, mat(0xffc21a), 0, 0.5, -1.55));
    for (let i = 0; i < 4; i++) g.add(box(0.34, 0.36, 0.34, hv, -0.6 + i * 0.4, 0.28, -2.3)); g.add(box(1.6, 0.12, 0.1, gl, 0, -0.05, -2.24));
  }
  const h = halo(P.col, 2.2, 0.6); h.position.set(0, 0.1, id === 'jcannon' ? -4.2 : id === 'mortar' ? -2.2 : -2.4); h.raycast = () => { }; g.add(h);
  g.userData.mz = id === 'jcannon' ? -4.3 : id === 'mortar' ? -2.4 : -2.5;
  return g;
}

// cfg: {la,ra,legs,core,color,decal,scale,enemy} and the look from lookCfg(): trim, visor, pat, trink, dpos (all plain numbers here)
function buildMech(cfg) {
  const s = cfg.scale || 1, paint = cfg.color, root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const eye = cfg.enemy ? enemyCol() : cfg.visor ?? 0x6ff6ff, trim = cfg.enemy ? 0x3a3532 : cfg.trim ?? 0x4a4d52;
  const pt = mat(paint, { metalness: 0.45, roughness: 0.55 }), dk = mat(0x2b2d31, { metalness: 0.6, roughness: 0.5 }), mid = mat(trim, { metalness: 0.5, roughness: 0.6 });
  const M = { root, body, cfg, legs: [], arms: {}, phase: 0, hipY: 2.4 };
  // legs
  const L = new THREE.Group(); body.add(L); tagMesh(L, 'legs'); M.legG = L;
  const legType = cfg.legs;
  if (legType === 'hover') {
    M.hipY = 2.1;
    for (const sx of [-1, 1]) { const t = new THREE.Group(); t.position.set(sx * 0.95, 0.75, 0); const sk = box(0.8, 0.5, 2.8, pt, 0, 0, 0); sk.rotation.x = 0.06; t.add(sk); t.add(box(0.9, 0.18, 3.0, dk, 0, -0.3, 0)); t.add(box(0.6, 0.06, 2.4, glow(0x6ff6ff), 0, -0.41, 0)); t.add(box(0.3, 1.2, 0.5, mid, -sx * 0.25, 0.65, 0)); L.add(t); M.legs.push(t); }
    M.rig = { kind: 'hover', parts: M.legs.slice() };
    L.add(box(1.7, 0.5, 1.1, mid, 0, 1.95, 0)); const fan = cyl(0.55, 0.55, 0.3, dk, 14); fan.position.set(0, 1.95, 0.75); fan.rotation.x = Math.PI / 2; L.add(fan); L.add(box(0.7, 0.08, 0.08, glow(0x6ff6ff), 0, 1.95, 0.92)); tagMesh(L, 'legs');
  } else if (legType === 'tread') {
    M.hipY = 1.9;
    for (const sx of [-1, 1]) { const t = new THREE.Group(); t.position.set(sx * 1.0, 0, 0); t.add(box(0.9, 1.3, 3, dk, 0, 0.65, 0)); t.add(box(1.0, 0.3, 3.2, mat(0x151515), 0, 0.15, 0)); t.add(box(0.6, 0.8, 1.6, pt, 0, 1.4, 0)); for (const z of [-1.1, 0, 1.1]) { const w = cyl(0.36, 0.36, 0.08, mat(0x2a2a2a, { metalness: 0.7, roughness: 0.5 }), 10); w.rotation.z = Math.PI / 2; w.position.set(sx * 0.47, 0.62, z); t.add(w); } L.add(t); M.legs.push(t); }
    L.add(box(1.6, 0.6, 1.2, mid, 0, 1.7, 0)); M.rig = { kind: 'tread', parts: M.legs.slice() };
  } else {
    // thigh, shin and foot each on their own joint (hip, knee, ankle), so animMech can plant the foot and bend the knee. The sprinter's knee bends backward
    const rev = legType === 'sprinter', thin = rev ? 0.75 : 1; M.rig = { kind: 'walk', rev, legs: [] };
    for (const sx of [-1, 1]) {
      const hip = new THREE.Group(); hip.position.set(sx * 0.8, 2.4, 0); hip.rotation.order = 'ZXY'; L.add(hip);
      const th = box(0.55 * thin, 1.3, 0.6 * thin, pt, 0, -0.6, rev ? 0.25 : -0.1); th.rotation.x = rev ? -0.35 : 0.15; hip.add(th);
      hip.add(box(0.7 * thin, 0.42, 0.42, dk, 0, -0.02, 0));
      const knee = new THREE.Group(); knee.position.set(0, -1.2, rev ? 0.45 : -0.2); hip.add(knee);
      const sh = box(0.45 * thin, 1.3, 0.5 * thin, mid, 0, -0.6, rev ? -0.3 : 0.1); sh.rotation.x = rev ? 0.45 : -0.15; knee.add(sh); knee.add(box(0.62 * thin, 0.34, 0.34, dk, 0, 0, 0));
      const ank = new THREE.Group(); ank.position.set(0, -1.1, rev ? -0.15 : 0); knee.add(ank);
      ank.add(box(0.85 * thin, 0.25, 1.3, dk, 0, -0.05, rev ? 0 : -0.15)); ank.add(box(0.5 * thin, 0.18, 0.5, mid, 0, 0.12, rev ? -0.1 : -0.25));
      let jet = null;
      if (legType === 'hopper') { const j = cyl(0.22, 0.3, 0.6, dk, 8); j.position.set(0, -0.4, 0.45); knee.add(j); jet = new THREE.Group(); jet.position.set(0, -0.68, 0.45); knee.add(jet); const f = cyl(0.18, 0.05, 0.4, glow(0xff8a2a), 8); f.position.set(0, -0.17, 0); f.rotation.x = Math.PI; jet.add(f); }
      M.legs.push(hip); tagMesh(hip, 'legs');
      const kp = knee.position, ap = ank.position;
      M.rig.legs.push({ sx, hip, knee, ank, jet, l1: Math.hypot(kp.y, kp.z), l2: Math.hypot(ap.y, ap.z), a1r: Math.atan2(-kp.z, -kp.y), a2r: Math.atan2(-ap.z, -ap.y), hx: sx * 0.8, hy: 2.4, ay: 2.4 + kp.y + ap.y, az: kp.z + ap.z });
    }
    L.add(box(1.5, 0.5, 1, mid, 0, 2.5, 0));
  }
  // core
  const C = new THREE.Group(); C.position.y = M.hipY + 0.9; body.add(C); M.core = C;
  const core = cfg.core;
  const cw = core === 'bulwark' ? 2.6 : 2.2, ch = core === 'bulwark' ? 1.8 : 1.6;
  C.add(box(cw, ch, 2, pt, 0, 0.3, 0));
  C.add(box(cw * 0.8, 0.6, 1.4, mid, 0, -0.6, 0.1));
  const glass = box(1.3, 0.55, 0.1, mat(cfg.enemy ? 0x330000 : 0x0d2630, { emissive: cfg.enemy ? eye : new THREE.Color(eye).multiplyScalar(0.3).getHex(), emissiveIntensity: cfg.enemy ? 0.9 : 0.8, metalness: 0.9, roughness: 0.1 }), 0, 0.6, -1.02); C.add(glass);
  if (core === 'reactor') { for (const sx of [-0.5, 0.5]) { const t = cyl(0.35, 0.35, 1.5, mid, 10); t.position.set(sx, 0.4, 1.2); C.add(t); C.add(box(0.15, 1.2, 0.15, glow(0x6ff6ff), sx, 0.4, 1.58)); } }
  if (core === 'bulwark') { C.add(box(cw + 0.3, 0.3, 2.3, dk, 0, 1.25, 0)); C.add(box(0.3, ch, 2.2, dk, cw / 2 + 0.1, 0.3, 0)); C.add(box(0.3, ch, 2.2, dk, -cw / 2 - 0.1, 0.3, 0)); }
  if (core === 'overclock') { for (let i = 0; i < 4; i++) { const f = box(0.1, 0.8, 1, mid, -0.45 + i * 0.3, 1.4, 0.4); C.add(f); } C.add(box(1.2, 0.1, 0.1, glow(0x7dff6a), 0, 0.9, 1.02)); }
  if (core === 'patch') { C.add(box(0.9, 0.9, 0.5, mid, 0, 0.5, 1.2)); C.add(box(0.6, 0.18, 0.1, glow(0x7dff6a), 0, 0.5, 1.47)); C.add(box(0.18, 0.6, 0.1, glow(0x7dff6a), 0, 0.5, 1.47)); for (const sx of [-0.75, 0.75]) C.add(box(0.12, 0.7, 0.12, dk, sx, 1.4, 0.3)); }
  if (core === 'magnet') { const r = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.16, 8, 20), mat(0xb03030, { metalness: 0.8 })); r.position.set(0, 0.5, 1.15); C.add(r); C.add(box(0.5, 0.5, 0.3, glow(0x9fd0ff), 0, 0.5, 1.15)); }
  tagMesh(C, 'core');
  // visor slit and hazard trim
  C.add(box(1.0, 0.1, 0.05, glow(eye), 0, 0.72, -1.08));
  C.add(box(cw + 0.04, 0.12, 2.04, cfg.enemy ? mat(0x8a2a1a) : mat(0x222428), 0, -0.25, 0));
  if (cfg.enemy && cfg.scale > 2) { for (const sx of [-1, 1]) { const sp = box(0.3, 1.6, 0.3, mat(0x1a1a1a), sx * 0.9, 1.9, 0.5); sp.rotation.z = sx * 0.3; C.add(sp); C.add(box(0.2, 0.2, 0.2, glow(eye), sx * 1.15, 2.7, 0.5)); } C.add(box(cw + 0.6, 0.5, 0.6, mat(0x2a2a2a), 0, 1.3, -0.9)); }
  if (cfg.enemy && cfg.core === 'bulwark' && cfg.scale <= 2) { for (let i = 0; i < 3; i++) C.add(box(0.15, 0.5, 0.15, mat(0x1a1a1a), -0.6 + i * 0.6, 1.35, -0.6)); }
  // weak point vent: glowing chest grille
  const vent = box(0.7, 0.35, 0.12, glow(0xff7a1a), 0, -0.1, -1.03); vent.userData.zone = 'vent'; vent.userData.solo = true; C.add(vent); M.vent = vent; const vh = halo(0xff7a1a, 1.6, 0.55); vh.position.set(0, -0.1, -1.2); vh.raycast = () => { }; C.add(vh); M.vh = vh;
  const gh = halo(eye, 1.4, 0.35); gh.position.set(0, 0.72, -1.2); gh.raycast = () => { }; C.add(gh); M.gh = gh;
  // antenna / head lamp
  C.add(box(0.08, 1, 0.08, dk, cw / 2 - 0.3, 1.6, 0.6));
  // decal: dark on light paint, light on dark paint, where the pilot put it
  const dp = cfg.enemy ? 4 : cfg.dpos | 0, dmat = dp === 4 ? null : new THREE.MeshBasicMaterial({ map: decalTex(cfg.decal || 0), transparent: true, depthWrite: false, color: new THREE.Color(paint).getHSL({}).l > 0.42 ? 0x111111 : 0xeeeeee });
  const decal = (par, sz, x, y, z, ry, rx) => { const dm = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz), dmat); dm.position.set(x, y, z); dm.rotation.set(rx || 0, ry, 0, 'YXZ'); dm.castShadow = false; par.add(dm); };
  if (dp === 0 || dp === 3) { const dx = cw / 2 + (core === 'bulwark' ? 0.26 : 0.01); decal(C, 0.9, dx, 0.35, 0.2, Math.PI / 2); decal(C, 0.9, -dx, 0.35, 0.2, -Math.PI / 2); }
  if (dp === 1 || dp === 3) decal(C, 0.5, -0.78, 0.06, -1.015, Math.PI);
  if (!cfg.enemy && cfg.trink) { const t = trinketModel(cfg.trink, paint, trim), ty = core === 'bulwark' ? 1.4 : 1.1; t.position.set(-cw / 2 + 0.45, ty, -0.55); t.scale.setScalar(2.4); C.add(t); if (cfg.trink === 2) { t.position.y += 0.6; C.add(box(0.05, 0.64, 0.05, dk, -cw / 2 + 0.45, ty + 0.3, -0.55)); } }
  // arms
  for (const side of ['la', 'ra']) {
    const id = cfg[side]; const A = new THREE.Group(); const sx = side === 'la' ? -1 : 1;
    A.position.set(sx * (cw / 2 + 0.55), 0.4, 0); C.add(A);
    if (id) { A.add(box(0.7, 0.7, 0.9, mid, 0, 0.35, 0)); const pad = box(0.95, 0.35, 1.15, pt, sx * 0.08, 0.82, 0); pad.rotation.z = -sx * 0.22; A.add(pad); A.add(box(0.98, 0.08, 1.18, dk, sx * 0.08, 0.66, 0)); const w = weaponModel(id, paint); w.position.set(0, -0.2, -0.3); A.add(w); M.arms[side] = A; tagMesh(A, side); A.userData.wpn = w; if (dp === 2 || dp === 3) { const dg = new THREE.Group(); dg.position.set(sx * 0.08, 0.82, 0); dg.rotation.z = -sx * 0.22; A.add(dg); decal(dg, 0.62, 0, 0.18, 0, 0, -Math.PI / 2); } }
  }
  root.scale.setScalar(s); M.scale = s;
  root.traverse(m => { if (m.isMesh) m.castShadow = bigCaster(m, s); });
  // merge within each part that moves on its own: legs (each swinging leg), core (bobs), each arm (shot off, raised)
  C.traverse(m => { if (m.isMesh && m.userData.zone === undefined) m.userData.zone = 'core'; });
  // the pattern rides on the painted parts' vertices (see PATGLSL): its code and the trim as the second color
  if (!cfg.enemy && cfg.pat) { const pm = new Set([pt, mat(paint)]), tc = lin(patCol(paint, trim)), code = [tc.r, tc.g, tc.b, cfg.pat | 0]; root.traverse(m => { if (m.isMesh && pm.has(m.material)) m.userData.pat = code; }); }
  const keep = new Set([C, ...Object.values(M.arms)]);
  for (const g of keep) bake(g, keep);
  const bones = [L]; for (const l of M.legs) l.traverse(o => { if (!o.isMesh && (o === l || (M.rig.legs && M.rig.legs.some(q => q.knee === o || q.ank === o || q.jet === o)))) bones.push(o); });
  skinBake(L, bones, M);
  for (const s2 of ['la', 'ra']) if (M.arms[s2]) M.arms[s2].userData.bp = M.arms[s2].position.clone();
  M.an = animState(); return M;
}
// cockpit trinkets: small, about 0.3 tall, standing on y = 0 (the dice hang from y = 0). userData.sw is the part that sways, about its own origin
function trinketModel(i, paint, trim) {
  const g = new THREE.Group(), sw = new THREE.Group(), soft = mat(paint, { roughness: 0.95, metalness: 0 }), skin = mat(0xe8c39e, { roughness: 0.8, metalness: 0 }), ink = mat(0x141414, { roughness: 0.6 }), sp = (r, m, x, y, z, p = sw) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), m); o.position.set(x, y, z); p.add(o); return o; };
  g.add(sw); g.userData.sw = sw; g.userData.kind = i;
  if (i === 1) { // bobblehead: a little pilot on a spring
    g.add(cyl(0.07, 0.08, 0.03, mat(0x2b2d31), 10)); const b = cyl(0.035, 0.05, 0.11, soft, 8); b.position.y = 0.07; g.add(b);
    sw.position.y = 0.13; const sp1 = cyl(0.012, 0.012, 0.04, mat(0xb8b8b8, { metalness: 0.9 }), 6); sp1.position.y = 0.02; sw.add(sp1);
    sp(0.075, skin, 0, 0.1, 0); const hm = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), soft); hm.position.y = 0.105; sw.add(hm);
    sw.add(box(0.1, 0.022, 0.012, glow(0x6ff6ff), 0, 0.105, 0.078)); sp(0.012, ink, -0.025, 0.075, 0.068); sp(0.012, ink, 0.025, 0.075, 0.068);
  } else if (i === 2) { // fuzzy dice on a cord
    const cord = box(0.008, 0.12, 0.008, ink, 0, -0.06, 0); sw.add(cord);
    for (const [x, y, r] of [[-0.035, -0.15, 0.4], [0.04, -0.17, -0.3]]) { const d = new THREE.Group(); d.position.set(x, y, 0); d.rotation.set(r, r * 1.7, 0.2); sw.add(d); d.add(box(0.07, 0.07, 0.07, soft)); for (const [a, b] of [[-0.018, 0.018], [0, 0], [0.018, -0.018]]) { d.add(box(0.012, 0.012, 0.004, mat(0xf4f4f4), a, b, 0.036)); d.add(box(0.004, 0.012, 0.012, mat(0xf4f4f4), 0.036, a, b)); } }
  } else if (i === 3) { // plushie: a round little bot with button eyes
    sp(0.085, soft, 0, 0.085, 0, g); sw.position.y = 0.16; sp(0.07, soft, 0, 0.05, 0); sp(0.028, soft, -0.055, 0.105, 0); sp(0.028, soft, 0.055, 0.105, 0);
    sp(0.014, ink, -0.025, 0.06, 0.064); sp(0.014, ink, 0.025, 0.06, 0.064); sw.add(box(0.06, 0.03, 0.02, mat(trim, { roughness: 0.9 }), 0, 0.02, 0.066));
    for (const sx of [-1, 1]) sp(0.03, soft, sx * 0.08, 0.06, 0.02, g);
  } else if (i === 4) { // hula dancer on a spring
    g.add(cyl(0.065, 0.075, 0.03, mat(0x6a3a1a), 10)); const sk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.09, 10), mat(0x7a9a2a, { roughness: 1 })); sk.position.y = 0.075; g.add(sk);
    sw.position.y = 0.11; const t = cyl(0.03, 0.04, 0.09, skin, 8); t.position.y = 0.045; sw.add(t); sp(0.04, skin, 0, 0.12, 0); const hair = sp(0.043, ink, 0, 0.13, -0.008); hair.scale.set(1, 0.9, 0.9);
    const lei = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.012, 5, 12), mat(0xff5aa0, { roughness: 0.9 })); lei.rotation.x = Math.PI / 2; lei.position.y = 0.085; sw.add(lei);
    for (const sx of [-1, 1]) { const ar = box(0.018, 0.08, 0.018, skin, sx * 0.05, 0.1, 0); ar.rotation.z = sx * 2.2; sw.add(ar); }
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = false; m.receiveShadow = false; } });
  return g;
}
// ---------- enemy looks: the stock mechs, the drone, the mortar walker's tube, and the elite dress ----------
function enemyModel(type, sc, el) {
  const D = ENEMIES[type] || ENEMIES.gunner; let M;
  if (D.fly) M = droneModel(D, sc);
  else { M = buildMech({ la: D.la, ra: D.ra, legs: D.legs, core: D.core, color: D.col, scale: sc, enemy: true }); if (D.mortar) mortarTube(M, D); }
  if (el & 31) eliteDress(M, el);
  return M;
}
// a drone: a boxy body on four rotors, one glowing eye in front and the vent at the back. It all counts as core
function droneModel(D, s) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const pt = mat(D.col, { metalness: 0.5, roughness: 0.55 }), dk = mat(0x24262a, { metalness: 0.6, roughness: 0.5 }), bl = mat(0x111111, { roughness: 0.6 }), eye = enemyCol();
  const C = new THREE.Group(); C.position.y = 2; body.add(C);
  C.add(box(1.6, 0.6, 1.8, pt, 0, 0, 0)); C.add(box(1.1, 0.35, 1.3, dk, 0, 0.45, 0.1)); C.add(box(0.3, 0.3, 0.9, dk, 0, -0.42, -0.55)); C.add(box(0.5, 0.12, 1.4, mat(0x8a2a1a), 0, 0.12, 0));
  const rot = [];
  for (const [x, z] of [[-1.35, -1.15], [1.35, -1.15], [-1.35, 1.15], [1.35, 1.15]]) {
    const a = box(Math.hypot(x, z) * 0.75, 0.14, 0.2, dk, x * 0.5, 0.1, z * 0.5); a.rotation.y = -Math.atan2(z, x); C.add(a);
    const h = cyl(0.7, 0.7, 0.14, dk, 14); h.position.set(x, 0.2, z); C.add(h);
    const r = new THREE.Group(); r.position.set(x, 0.32, z); r.add(box(1.3, 0.04, 0.16, bl)); r.add(box(0.16, 0.04, 1.3, bl)); C.add(r); rot.push(r);
  }
  const ey = box(0.9, 0.18, 0.08, glow(eye), 0, 0.05, -0.93); ey.userData.solo = true; C.add(ey);
  const gh = halo(eye, 1.8, 0.5); gh.position.set(0, 0.05, -1.1); gh.raycast = () => { }; C.add(gh);
  C.add(box(0.5, 0.06, 0.5, glow(0xff3a1a), 0, -0.33, 0.2));
  tagMesh(C, 'core');
  const vent = box(0.6, 0.28, 0.1, glow(0xff7a1a), 0, 0, 0.93); vent.userData.zone = 'vent'; vent.userData.solo = true; C.add(vent);
  root.scale.setScalar(s); root.traverse(m => { if (m.isMesh) m.castShadow = bigCaster(m, s); });
  bake(C, new Set(rot));
  return { root, body, core: C, cfg: { legs: 'hover', enemy: true, scale: s }, legs: [], arms: {}, phase: 0, hipY: 1, scale: s, vent, eye: ey, rot, drone: true };
}
// the mortar walker's tube on its back: it rears up to fire
function mortarTube(M, D) {
  const C = M.core, pt = mat(D.col, { metalness: 0.45, roughness: 0.55 }), dk = mat(0x24262a, { metalness: 0.6, roughness: 0.5 });
  const b = box(1.5, 0.5, 1.3, dk, 0, 1.3, 0.55); C.add(b); tagMesh(b, 'core');
  const T = new THREE.Group(); T.position.set(0, 1.5, 0.7); T.rotation.x = 0.55; C.add(T); M.tube = T;
  const t = cyl(0.42, 0.52, 2.5, pt, 12); t.position.y = 1.15; T.add(t);
  for (const y of [0.45, 1.6]) { const r = cyl(0.56, 0.56, 0.18, dk, 12); r.position.y = y; T.add(r); }
  const mz = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.08, 6, 16), glow(0xff6a1a)); mz.rotation.x = Math.PI / 2; mz.position.y = 2.4; T.add(mz);
  tagMesh(T, 'core'); T.traverse(m => { if (m.isMesh) m.castShadow = bigCaster(m, M.scale); }); bake(T);
}
// what marks an elite: a ring of its color at the feet, a soft halo of it over the head, and its own gear (plates, spikes, a shield, fuel cans, a repair cross).
// More than one modifier: a ring for each
function eliteDress(M, el) {
  const X = elNames(el), s = M.scale, root = M.root, C = M.core, dk = mat(0x1e2024, { metalness: 0.6, roughness: 0.5 }), g = new THREE.Group(); C.add(g);
  M.el = { rings: [], col: X[0].col };
  X.forEach((A, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(2.1 + i * 0.45, 0.1, 6, 40), glow(A.col)); r.rotation.x = Math.PI / 2; r.position.y = 0.3 + i * 0.25; r.raycast = () => { }; root.add(r); M.el.rings.push(r); });
  const hl = halo(X[0].col, 3.4, 0.45); hl.position.set(0, 1.9, -0.2); hl.raycast = () => { }; C.add(hl); M.el.halo = hl;
  g.add(box(1.3, 0.12, 0.12, glow(X[0].col), 0, 1.12, -1.0)); // a brow light in its color, under the antenna
  if (el & ELITES.armored.bit) {
    const pl = mat(0x7d8b9c, { metalness: 0.85, roughness: 0.35 }), c = ELITES.armored.col;
    for (const sx of [-1, 1]) { g.add(box(0.6, 1.15, 0.16, pl, sx * 0.82, 0.4, -1.12)); g.add(box(0.2, 1.7, 2.1, pl, sx * 1.32, 0.3, 0)); }
    g.add(box(2.4, 0.22, 1.9, pl, 0, 1.3, 0));
    // the vent stays bare, framed in the elite's color: shoot there
    g.add(box(0.95, 0.06, 0.06, glow(c), 0, 0.12, -1.1)); g.add(box(0.95, 0.06, 0.06, glow(c), 0, -0.32, -1.1)); g.add(box(0.06, 0.5, 0.06, glow(c), -0.46, -0.1, -1.1)); g.add(box(0.06, 0.5, 0.06, glow(c), 0.46, -0.1, -1.1));
    for (const side of ['la', 'ra']) { const A = M.arms[side]; if (!A) continue; const sp = new THREE.Group(); sp.add(box(1.15, 0.22, 1.35, pl, 0, 1.08, 0)); tagMesh(sp, side); A.add(sp); bake(sp); }
  }
  if (el & ELITES.berserk.bit) {
    const c = ELITES.berserk.col;
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) { const sp = box(0.16, 0.85, 0.16, dk, sx * (0.6 + k * 0.25), 1.35, 0.3 + k * 0.3); sp.rotation.z = sx * -0.5; sp.rotation.x = 0.4; g.add(sp); const tp = box(0.17, 0.2, 0.17, glow(c), sx * (0.78 + k * 0.25), 1.72, 0.45 + k * 0.3); g.add(tp); }
    g.add(box(1.1, 0.09, 0.06, glow(c), 0, 0.45, -1.07));
  }
  if (el & ELITES.shield.bit) {
    const c = ELITES.shield.col, sm = new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.55, 4.6, 18, 1, true, Math.PI - 1.05, 2.1), sm); sh.position.y = 2.7; sh.userData.zone = 'shield'; sh.castShadow = false; root.add(sh);
    for (const y of [0.4, 5.0]) { const e = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.06, 4, 20, 2.1), glow(c)); e.rotation.set(-Math.PI / 2, 0, Math.PI / 2 - 1.05); e.position.y = y; e.raycast = () => { }; sh.add(e); e.position.y = y - 2.7; }
    M.el.shield = sh; M.el.shR = sh.raycast; g.add(box(0.6, 0.35, 0.25, glow(c), 0, 1.0, -0.95));
  }
  if (el & ELITES.volatile.bit) {
    const c = ELITES.volatile.col;
    for (const sx of [-0.55, 0.55]) { const k = cyl(0.32, 0.32, 1.2, mat(0x8a5a10, { metalness: 0.5, roughness: 0.5 }), 10); k.position.set(sx, 1.1, 1.2); g.add(k); g.add(box(0.7, 0.14, 0.7, glow(c), sx, 1.25, 1.2)); g.add(box(0.7, 0.14, 0.7, glow(c), sx, 0.85, 1.2)); }
    const vh = halo(c, 2.4, 0.6); vh.position.set(0, 1.1, 1.3); vh.raycast = () => { }; C.add(vh); M.el.vh = vh;
  }
  if (el & ELITES.repair.bit) {
    const c = ELITES.repair.col, A = ELITES.repair;
    g.add(box(0.14, 1.0, 0.14, dk, 0, 1.7, 0.4)); g.add(box(0.9, 0.28, 0.12, glow(c), 0, 2.35, 0.4)); g.add(box(0.28, 0.9, 0.12, glow(c), 0, 2.35, 0.4));
    const am = new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const au = new THREE.Mesh(new THREE.RingGeometry((A.aura - 0.35) / s, A.aura / s, 56), am); au.rotation.x = -Math.PI / 2; au.position.y = 0.12 / s; au.raycast = () => { }; au.castShadow = false; root.add(au); M.el.aura = au;
  }
  tagMesh(g, 'core'); g.traverse(m => { if (m.isMesh) m.castShadow = bigCaster(m, s); }); bake(g);
  return M;
}
function enemyCol() { return ENEMYCOLS[(typeof CFG !== 'undefined' && CFG.ecol | 0) || 0] || ENEMYCOLS[0]; }
// legs shot off: they tumble away as wreckage and the body drops onto its stumps
// quiet: only the crawl, for a mech built again that had lost its legs already (no legs flying off, sparks or crash a second time)
function dropLegsM(M, quiet) {
  if (M.crawl) return; M.crawl = true;
  const L = M.legG; const p = new THREE.Vector3(); M.root.getWorldPosition(p);
  M.body.remove(L);
  // each leg tumbles away whole: its parts are put back together from the skinning's source list, in the leg's own rest space
  if (!quiet) for (const part of M.legs) {
    const c = legPiece(M, part); c.scale.multiplyScalar(M.scale); const q = new THREE.Vector3(); part.getWorldPosition(q);
    c.position.set(0, 0, 0); c.rotation.set(0, M.root.rotation.y, 0);
    debris(p.x + (q.x - p.x) * 1.2, 1.2 * M.scale, p.z + (q.z - p.z) * 1.2, 0, 1, rnd(-5, 5), 6, rnd(-5, 5), c);
  }
  if (!quiet) { sparks(p.x, 2 * M.scale, p.z, 30, 10); smoke(p.x, 1, p.z, 8, 2, 0.2, 2); sfxAt('smash', p.x, p.z, 1.2); }
  // stumps
  const st = new THREE.Group(); for (const sx of [-0.6, 0.6]) st.add(box(0.5, 0.6, 0.5, mat(0x1a1a1a), sx, M.hipY - 0.2, 0)); M.body.add(bake(st));
}
function legPiece(M, part) {
  const g = new THREE.Group(), inv = new THREE.Matrix4().makeTranslation(part.position.x, part.position.y, part.position.z).invert(), sub = new Set(); part.traverse(o => sub.add(o));
  for (const it of M.legSrc || []) { if (!sub.has(M.bones[it.bi])) continue; const m = new THREE.Mesh(it.geometry, it.m.material); m.matrix.multiplyMatrices(inv, it.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); g.add(m); }
  return bake(g);
}
// ---------- animation: walk cycles, aiming arms, recoil, hit reactions, idles. State lives in M.an (animState); a view sets an.aimP / an.aimY (arm pitch, torso twist),
// an.raise (shield up), an.chg (a rail charging) and calls mechFire / mechHit / mechStagger. animMech reads the mech's own motion from how its root moved
const smooth01 = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
// per leg type: stride at full speed (the mech's own units), cadence limits (steps a second), foot lift, body bob, crouch, side sway and roll
const LEGK = {
  strider: { S: 1.7, c0: 1.0, c1: 2.3, lift: 0.5, bob: 0.1, cr: 0.17, sway: 0.11, roll: 0.035 },
  sprinter: { S: 2.1, c0: 1.5, c1: 3.4, lift: 0.45, bob: 0.06, cr: 0.12, sway: 0.06, roll: 0.022 },
  hopper: { S: 1.6, c0: 1.2, c1: 2.5, lift: 0.7, bob: 0.17, cr: 0.2, sway: 0.08, roll: 0.03 },
};
// arm recoil per weapon: how far it kicks back, how much the muzzle climbs, how fast it settles, and chatter (shake while it settles)
const RECOIL = { autocannon: { back: 0.24, climb: 0.07, d: 15, ch: 0.06 }, rail: { back: 0.75, climb: 0.34, d: 2.4, gl: 1 }, rockets: { back: 0.36, climb: 0.15, d: 4.5, ch: 0.05 }, scatter: { back: 0.55, climb: 0.24, d: 4, pump: 1 }, flamer: { back: 0.06, climb: 0.02, d: 10, ch: 0.04 }, arc: { back: 0.1, climb: 0.04, d: 8, ch: 0.07 }, grapple: { back: 0.26, climb: 0.1, d: 6 }, hammer: { back: 0, climb: 0, d: 2 }, shield: { back: 0, climb: 0, d: 5 }, jcannon: { back: 0.95, climb: 0.32, d: 2, gl: 1 }, mortar: { back: 0.6, climb: 0.36, d: 2.4 } };
function animState() { return { px: null, pz: 0, py: 0, yaw: 0, vf: 0, vs: 0, vy: 0, yr: 0, ph: 0, amp: 0, cr: 0.1, land: 0, air: 0, lean: 0, acc: 0, bk: 0, pt: 0, aimP: 0, aimY: 0, ap: 0, ay: 0, k: { la: 0, ra: 0 }, sw: { la: 0, ra: 0 }, pump: { la: 0, ra: 0 }, gl: { la: 0, ra: 0 }, raise: { la: 0, ra: 0 }, chg: 0, fl: 0, fx: 0, fz: 0, st: 0, ss: 1, flex: 0, ev: 0, fpx: 0, fpz: 0, s0: [0, 1], lodT: 0, seed: Math.random() * 10, dying: 0 }; }
function mechFire(M, side) {
  const A = M.an; if (!A || !M.arms[side]) return; const id = M.cfg[side], K = RECOIL[id] || RECOIL.autocannon;
  if (id === 'hammer') { if (A.sw[side] <= 0.05) A.sw[side] = 1; return; }
  A.k[side] = 1; if (K.pump) A.pump[side] = 1; if (K.gl) A.gl[side] = 1;
}
// a hit: a flinch away from where it came from (dx, dz: the shot's direction in the world), bigger for heavier hits
function mechHit(M, amt, dx, dz) { const A = M.an; if (!A) return; const y = M.root.rotation.y, c = Math.cos(y), s = Math.sin(y), L = Math.hypot(dx, dz) || 1; A.fx = (dx * c - dz * s) / L; A.fz = (dx * s + dz * c) / L; A.fl = Math.min(1.2, A.fl + amt); }
function mechStagger(M, side) { const A = M.an; if (!A) return; A.st = 1; A.ss = side === 'la' ? 1 : -1; A.fl = Math.min(1.2, A.fl + 0.6); }
function animMech(M, dt, speed, t) {
  const A = M.an || (M.an = animState()), r = M.root, s = r.scale.x || 1;
  A.ev = 0;
  const menu = typeof MENU !== 'undefined' && r.parent === MENU.scene;
  // far away: the pose is updated a few times a second, and not at all past 160 m
  if (!menu && typeof R !== 'undefined' && R.cam && r.parent) {
    const cd = Math.hypot(r.position.x - R.cam.position.x, r.position.z - R.cam.position.z);
    if (cd > 60 && !A.dying) { A.lodT += dt; if (cd > 160 || A.lodT < (cd > 110 ? 0.25 : 0.1)) return; dt = A.lodT; }
    A.lodT = 0;
  }
  if (A.px === null) { A.px = r.position.x; A.pz = r.position.z; A.py = r.position.y; A.yaw = r.rotation.y; }
  const idt = 1 / Math.max(dt, 1e-3), y = r.rotation.y, sy = Math.sin(y), cy = Math.cos(y), dx = (r.position.x - A.px) * idt / s, dz = (r.position.z - A.pz) * idt / s, vy = (r.position.y - A.py) * idt / s;
  const k = Math.min(1, dt * 8), vf0 = A.vf;
  A.vf = lerp(A.vf, -dx * sy - dz * cy, k); A.vs = lerp(A.vs, dx * cy - dz * sy, k); A.vy = lerp(A.vy, vy, Math.min(1, dt * 10)); A.yr = menu ? 0 : lerp(A.yr, clamp(angDiff(A.yaw, y) * idt, -4, 4), k);
  A.acc = lerp(A.acc, (A.vf - vf0) * idt, Math.min(1, dt * 4));
  A.px = r.position.x; A.pz = r.position.z; A.py = r.position.y; A.yaw = y;
  // in the air (dropping in, jumping, a hopper's hop): falling or rising fast. Landing hard dips the body
  const air = Math.abs(A.vy) > 3.5 / Math.sqrt(s) && !menu;
  if (A.air > 0.6 && !air && A.vy0 < -4) { A.land = Math.min(1, -A.vy0 / 14); A.ev |= 2; }
  A.vy0 = A.vy; A.air = lerp(A.air, air ? 1 : 0, Math.min(1, dt * (air ? 6 : 12))); A.land = Math.max(0, A.land - dt * 2.6);
  A.lean = 0;
  if (M.drone) animDrone(M, A, dt, t);
  else if (M.crawl) animCrawl(M, A, dt, t);
  else if (M.rig && M.rig.kind === 'walk') animWalk(M, A, dt, t);
  else if (M.rig && M.rig.kind === 'hover') animHover(M, A, dt, t);
  else if (M.rig) animTread(M, A, dt, t);
  if (!M.drone) animUpper(M, A, dt, t);
  // idles: the visor flickers now and then, the vent breathes
  if (M.gh) M.gh.scale.setScalar(1.4 * (0.92 + 0.08 * Math.sin(t * 3 + A.seed) - (Math.sin(t * 0.7 + A.seed * 3) > 0.985 ? 0.5 : 0)));
  if (M.vh) M.vh.scale.setScalar(1.6 * (0.84 + 0.16 * Math.sin(t * 1.7 + A.seed)));
  A.fl = Math.max(0, A.fl - dt * 3.2); A.st = Math.max(0, A.st - dt * 1.5); A.flex = Math.max(0, A.flex - dt);
}
// two joints, one plane: the hip rolls the leg toward the foot, then the thigh and shin pitch so the ankle lands on the target, the foot set to pitch fp
function legIK(Lg, rev, tx, ty, tz, fp) {
  const dx = tx - Lg.hx, dy = ty - Lg.hy, dz = tz, g = Math.atan2(dx, -dy), v = Math.hypot(dx, dy), b = Math.atan2(-dz, v);
  const d = clamp(Math.hypot(v, dz), 0.4, (Lg.l1 + Lg.l2) * 0.999), l1 = Lg.l1, l2 = Lg.l2;
  const a1 = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)), a2 = Math.acos(clamp((l2 * l2 + d * d - l1 * l1) / (2 * l2 * d), -1, 1));
  const t1 = rev ? b - a1 : b + a1, t2 = rev ? b + a2 : b - a2;
  Lg.hip.rotation.set(t1 - Lg.a1r, 0, g); Lg.knee.rotation.x = (t2 - t1) - (Lg.a2r - Lg.a1r); Lg.ank.rotation.set(fp - (t2 - Lg.a2r), 0, -g);
}
function animWalk(M, A, dt, t) {
  const K = LEGK[M.cfg.legs] || LEGK.strider, B = M.body, rev = M.rig.rev, sp = Math.hypot(A.vf, A.vs), ve = Math.hypot(sp, A.yr * 1.1);
  A.amp = lerp(A.amp, A.air > 0.5 ? 0 : smooth01((ve - 0.25) / 1.2), Math.min(1, dt * 6));
  const c = clamp(ve / K.S, K.c0, K.c1); if (A.amp > 0.02) A.ph += dt * Math.PI * c;
  A.cr = lerp(A.cr, K.cr * (0.55 + 0.45 * A.amp) + A.land * 0.55 + A.dying * 0.9, Math.min(1, dt * 9));
  const ph = A.ph, fr = (ph / Math.PI) % 1, am = A.amp, ak = A.air;
  const bx = -K.sway * am * Math.sin(ph), by = -A.cr - K.bob * am * Math.cos(6.2832 * (fr - 0.1)) + Math.sin(t * 1.3 + A.seed) * 0.02 * (1 - am);
  B.position.set(bx, by, 0); B.rotation.z = K.roll * am * Math.sin(ph) - A.vs * 0.012;
  A.lean = clamp(-A.vf * 0.008, -0.07, 0.07) - A.acc * 0.006;
  for (let i = 0; i < 2; i++) {
    const Lg = M.rig.legs[i], sph = (ph / Math.PI + i) % 2;
    // the stride is how far the foot moves under the body while it is down: the body's velocity plus the turn, over one step
    let Sx = (A.vs + A.yr * Lg.az) / c, Sz = (-A.vf - A.yr * Lg.hx) / c; const Sl = Math.hypot(Sx, Sz), Sm = K.S * 1.25; if (Sl > Sm) { Sx *= Sm / Sl; Sz *= Sm / Sl; }
    let o, lift = 0, fp;
    if (sph < 1) { o = 0.5 - sph; fp = sph < 0.12 ? 0.22 * (1 - sph / 0.12) : -0.55 * smooth01((sph - 0.68) / 0.32); }
    else { const w = sph - 1, e = smooth01(w); o = -0.5 + e; lift = K.lift * Math.pow(Math.sin(Math.PI * w), 0.8); fp = lerp(-0.55, 0.22, smooth01(w / 0.85)); }
    fp *= am; lift *= am; const heel = fp < 0 ? 0.55 * Math.sin(-fp) : 0;
    let tx = Lg.hx + Sx * o * am - bx, ty = Lg.ay + lift + heel - by, tz = Lg.az + Sz * o * am;
    if (ak > 0.01) { tx = lerp(tx, Lg.hx * 1.08 - bx, ak); ty = lerp(ty, Lg.ay + 0.95 - by, ak); tz = lerp(tz, Lg.az - 0.4, ak); fp = lerp(fp, 0.35, ak); }
    legIK(Lg, rev, tx, ty, tz, fp);
    if (Lg.jet) { const j = 0.55 + 1.7 * ak + 0.6 * Math.max(0, Math.sin(ph * 2)) * am + Math.sin(t * 47 + i) * 0.12; Lg.jet.scale.set(1, j, 1); }
    // a foot comes down: where, for the dust and the stomp
    if (sph < A.s0[i] && am > 0.35) { A.ev |= 1; const sc = M.root.scale.x, lx = (Lg.hx + Sx * 0.5) * sc, lz = (Lg.az + Sz * 0.5) * sc, y = M.root.rotation.y; A.fpx = M.root.position.x + lx * Math.cos(y) + lz * Math.sin(y); A.fpz = M.root.position.z - lx * Math.sin(y) + lz * Math.cos(y); }
    A.s0[i] = sph;
  }
}
function animHover(M, A, dt, t) {
  const B = M.body, P = M.rig.parts, sp = Math.hypot(A.vf, A.vs);
  A.bk = lerp(A.bk, clamp(-A.vs * 0.035 - A.yr * 0.12, -0.3, 0.3), Math.min(1, dt * 4)); A.pt = lerp(A.pt, clamp(-A.vf * 0.012 - A.acc * 0.01, -0.14, 0.1), Math.min(1, dt * 4));
  B.position.set(0, 0.25 + Math.sin(t * 2.6 + A.seed) * 0.1 - A.land * 0.5 - A.dying * 0.6, 0); B.rotation.x = A.pt; B.rotation.z = A.bk;
  for (let i = 0; i < P.length; i++) { P[i].rotation.x = Math.sin(t * 2.1 + i * 1.7 + A.seed) * 0.035 - A.pt * 0.4; P[i].rotation.z = A.bk * 0.35 + Math.sin(t * 1.6 + i) * 0.02; }
  A.amp = Math.min(1, sp / 6);
}
function animTread(M, A, dt, t) {
  const B = M.body, P = M.rig.parts, sp = Math.hypot(A.vf, A.vs) + Math.abs(A.yr) * 1.5, m = Math.min(sp / 3, 1);
  B.position.set(0, Math.sin(t * 30) * 0.02 * m + Math.sin(t * 7.3 + A.seed) * 0.015 * m - A.land * 0.3 - A.dying * 0.25, 0); B.rotation.z = clamp(-A.yr * 0.025, -0.04, 0.04) + Math.sin(t * 5.1) * 0.008 * m;
  for (let i = 0; i < P.length; i++) P[i].rotation.x = Math.sin(t * 9 + i * 2.3) * 0.012 * m;
  A.lean = clamp(A.acc * 0.012, -0.09, 0.09); A.amp = m;
  // treads churn up dirt while they roll
  A.td = (A.td || 0) + sp * dt; if (A.td > 2.2 && sp > 1) { A.td = 0; A.ev |= 4; }
}
function animDrone(M, A, dt, t) {
  A.bk = lerp(A.bk, clamp(-A.vs * 0.045 - A.yr * 0.16, -0.55, 0.55), Math.min(1, dt * 5)); A.pt = lerp(A.pt, clamp(-A.vf * 0.03, -0.35, 0.2), Math.min(1, dt * 5));
  M.body.position.y = Math.sin(t * 3.1 + A.seed) * 0.18 - A.dying * 1.5; M.body.rotation.z = A.bk + A.dying * t * 9 % 6.283; M.core.rotation.x = A.pt;
}
function animCrawl(M, A, dt, t) {
  const B = M.body, sp = Math.hypot(A.vf, A.vs) + Math.abs(A.yr);
  A.amp = lerp(A.amp, smooth01((sp - 0.2) / 1.2), Math.min(1, dt * 5)); if (A.amp > 0.03) A.ph += dt * (2.2 + sp * 0.6);
  const ph = A.ph, pull = Math.max(0, Math.sin(ph)), am = A.amp;
  B.position.set(0, -(M.hipY - 0.55) + Math.abs(Math.sin(ph)) * 0.12 * am, -0.25 * pull * am); B.rotation.z = Math.sin(ph) * 0.08 * am; B.rotation.x = 0.12 + 0.07 * pull * am;
  if (Math.sin(ph) > 0 && A.s0[0] <= 0 && am > 0.3) { A.ev |= 8; A.fpx = M.root.position.x - Math.sin(M.root.rotation.y) * 2 * M.root.scale.x; A.fpz = M.root.position.z - Math.cos(M.root.rotation.y) * 2 * M.root.scale.x; }
  A.s0[0] = Math.sin(ph);
}
// the torso twists to its target and leans with the gait, the arms pitch to aim, kick on each shot, swing the hammer, raise the shield, and flinch with hits
function animUpper(M, A, dt, t) {
  const C = M.core; if (!C) return; const am = A.amp, ph = A.ph, crawl = M.crawl ? am : 0;
  A.ay = lerp(A.ay, clamp(A.aimY, -0.7, 0.7), Math.min(1, dt * 5)); A.ap = lerp(A.ap, clamp(A.aimP, -0.6, 0.6), Math.min(1, dt * 7));
  const f2 = A.fl * A.fl * 0.7, sg = Math.sin((1 - A.st) * 20) * A.st * 0.16 * A.ss, fx = A.flex > 0 ? Math.sin((1 - A.flex / 1.4) * Math.PI) : 0;
  C.rotation.set(A.lean + f2 * 0.28 * A.fz + A.dying * 0.3 - fx * 0.12, A.ay + 0.05 * Math.sin(ph) * am + (A.flex > 0 ? Math.sin((1 - A.flex / 1.4) * 9.4) * 0.3 * fx : 0), -M.body.rotation.z * 0.5 - f2 * 0.28 * A.fx + sg);
  for (const side of ['la', 'ra']) {
    const Ar = M.arms[side]; if (!Ar || !Ar.userData.bp) continue; const bp = Ar.userData.bp, sx = side === 'la' ? -1 : 1, id = M.cfg[side], K = RECOIL[id] || RECOIL.autocannon;
    const kk = A.k[side], kp = kk * kk, rz = A.raise[side];
    A.k[side] = Math.max(0, kk - dt * K.d); A.pump[side] = Math.max(0, A.pump[side] - dt * 2.4); A.sw[side] = Math.max(0, A.sw[side] - dt / 0.62);
    let rx = A.ap + K.climb * kp + Math.sin(t * 0.9 + A.seed + sx) * 0.018 + Math.sin(ph + (sx > 0 ? Math.PI : 0)) * 0.05 * am * (1 - crawl), pz = bp.z + K.back * kp, py = bp.y + 0.2 * rz, px = bp.x * (1 - 0.45 * rz);
    if (A.sw[side] > 0) { const u = 1 - A.sw[side]; rx += u < 0.35 ? 1.15 * smooth01(u / 0.35) : u < 0.55 ? lerp(1.15, -1.05, smooth01((u - 0.35) / 0.2)) : -1.05 * (1 - smooth01((u - 0.55) / 0.45)); pz += u < 0.35 ? 0.3 * smooth01(u / 0.35) : u < 0.6 ? -0.5 : -0.5 * (1 - smooth01((u - 0.6) / 0.4)); }
    if (A.pump[side] > 0) { const u = 1 - A.pump[side]; if (u > 0.3) py -= Math.sin((u - 0.3) / 0.7 * Math.PI) * 0.14; }
    if (crawl) rx -= crawl * (0.55 + 0.45 * Math.sin(ph + (sx > 0 ? Math.PI : 0)));
    rx -= rz * A.ap; if (fx) rx += fx * (sx > 0 ? 0.9 : 0.5);
    Ar.position.set(px, py - A.dying * 0.4, pz - 0.8 * rz); Ar.rotation.set(rx, rz * sx * 0.1, K.ch ? (Math.random() - 0.5) * K.ch * kk : 0);
    // a rail glows down its barrel as it charges and after the shot
    const g = Math.max(A.gl[side], id === 'rail' && A.chg > 0 ? 0.25 + 0.75 * A.chg + Math.sin(t * 40) * 0.1 : 0); A.gl[side] = Math.max(0, A.gl[side] - dt * 1.3);
    let gs = Ar.userData.gsp; if (g > 0.02 && !gs && K.gl) { gs = Ar.userData.gsp = halo(PARTS.arm[id] ? PARTS.arm[id].col : 0x9ff0ff, 1, 0.9); gs.raycast = () => { }; gs.position.set(0, -0.1, id === 'jcannon' ? -4.5 : -3.1); Ar.add(gs); }
    if (gs) { gs.visible = g > 0.02; gs.scale.setScalar(0.4 + 2.6 * g); }
  }
}
// the garage pedestal: a short flex when a part changes
function mechFlex(M) { if (M.an) M.an.flex = 1.4; }
function casterCut() { return QCUR === 'high' ? 0.5 : 0.85; }
function bigCaster(m, s) {
  if (m.material && m.material.isMeshBasicMaterial) return false; const g = m.geometry; if (!g) return false; if (!g.boundingSphere) g.computeBoundingSphere();
  const k = Math.max(m.scale.x, m.scale.y, m.scale.z) * s; m.userData.csr = g.boundingSphere.radius * k; return m.userData.csr > casterCut();
}
function disposeMech(M) { M.root.parent && M.root.parent.remove(M.root); M.root.traverse(m => { if (m.isMesh && m.geometry) m.geometry.dispose(); }); if (M.skel) { M.skel.dispose(); SKELS.delete(M.skel); } }

// first-person arms: the barrels glow dull red to orange as the heat rises (uHeat 0..1, set by fpFx), most toward the muzzle (down -z), least on rough plating
function heatMat() {
  if (MAT.vheat) return MAT.vheat; const b = vMat(true), m = b.clone(), u = { value: 0 }; m.userData.u = u;
  m.onBeforeCompile = sh => { b.onBeforeCompile(sh); sh.uniforms.uHeat = u; sh.fragmentShader = 'uniform float uHeat;\n' + sh.fragmentShader.replace('totalEmissiveRadiance = vEm;', 'totalEmissiveRadiance = vEm + uHeat * uHeat * vec3(2.4, 0.6, 0.12) * (1.0 - smoothstep(-2.6, -0.5, vPP.z)) * (1.0 - 0.6 * smoothstep(0.45, 0.65, vRM.x));'); };
  return MAT.vheat = m;
}
// first-person arm on the camera rig
function fpArm(id, side, paint) {
  const g = new THREE.Group(); if (!id) return g;
  const w = weaponModel(id, 0x3e4146), sup = PARTS.arm[id] && PARTS.arm[id].sup; g.add(w); w.add(box(0.12, 0.72, 0.5, mat(paint), side === 'la' ? 0.36 : -0.36, 0, 0.2)); g.userData.plate = w.userData.plate; g.userData.mz = w.userData.mz;
  g.scale.setScalar(sup ? 0.68 : 0.8); g.position.set(side === 'la' ? (sup ? -2.0 : -1.8) : (sup ? 2.0 : 1.8), sup ? -1.5 : -1.38, -3.3); g.rotation.set(0.1, side === 'la' ? -0.1 : 0.1, 0);
  const pl = w.userData.plate, keep = pl ? new Set([pl]) : null; bake(w, keep); if (pl) bake(pl);
  w.traverse(m => { if (m.material === MAT.vpbr) m.material = heatMat(); });
  g.traverse(m => { if (m.isMesh) { m.castShadow = false; m.renderOrder = 2; } });
  return g;
}

// pickup model: part floating with a light beam. ex (field drops): kit 'mk' a crate with a chevron per Mk in the tier color, 'mod' a green canister, 'fix' salvage with a green cross;
// mk on a whole part: an elite part, its ring and beam in the tier color. Field weapons get a shorter beacon than the boss supers
function pickupModel(slot, part, ex) {
  const g = new THREE.Group(), kind = SLOTKIND[slot] || slot, inner = new THREE.Group(); g.add(inner); ex = ex || {};
  let m;
  const S = kind === 'arm' && isSup(part) ? PARTS.arm[part] : null, F = S && S.fld, bc = S ? S.col : ex.kit === 'mk' ? TIERS[1].col : ex.kit ? MODCOL : ex.mk ? TIERS[clamp(ex.mk, 1, MAXTIER)].col : 0xffc21a;
  if (ex.kit) {
    m = new THREE.Group(); const dk = mat(0x2a2c30, { metalness: 0.7, roughness: 0.4 });
    if (ex.kit === 'mod') { const c = cyl(0.45, 0.45, 1.1, mat(0x8a8f96, { metalness: 0.6, roughness: 0.4 }), 10); m.add(c); for (const y of [-0.3, 0.3]) { const r = cyl(0.5, 0.5, 0.1, glow(MODCOL), 10); r.position.y = y; m.add(r); } m.add(box(0.3, 0.2, 0.3, dk, 0, 0.62, 0)); }
    else { m.add(box(1.2, 0.8, 0.9, mat(ex.kit === 'fix' ? 0x6a5a40 : 0x3e4146, { metalness: 0.5, roughness: 0.6 }), 0, 0, 0)); m.add(box(1.26, 0.12, 0.96, dk, 0, 0.25, 0));
      if (ex.kit === 'fix') { m.add(box(0.6, 0.16, 0.05, glow(MODCOL), 0, 0, -0.47)); m.add(box(0.16, 0.6, 0.05, glow(MODCOL), 0, 0, -0.47)); }
      else for (const z of [-0.47, 0.47]) for (const sx of [-1, 1]) { const c = box(0.42, 0.1, 0.05, glow(bc), sx * 0.15, 0.02, z); c.rotation.z = sx * 0.6; m.add(c); } }
    m = bake(m); m.scale.setScalar(0.9);
  }
  else if (kind === 'arm') { m = bake(weaponModel(part, 0x8a8f96)); m.scale.setScalar(S ? 0.75 : 0.8); }
  else if (kind === 'legs') { const T = buildMech({ legs: part, core: 'reactor', color: 0x8a8f96 }); m = T.legG; m.scale.setScalar(0.5); m.position.y = -0.6; }
  else { const T = buildMech({ legs: 'strider', core: part, color: 0x8a8f96 }); m = T.core; m.position.y = 0; m.scale.setScalar(0.55); }
  inner.add(m); inner.position.y = 1.4;
  // a super weapon's beacon reaches the sky like an airdrop's, in its own color (a field weapon's and an elite part's reach higher than scrap, not as high)
  const big = S || ex.mk, bh = S && !F ? 120 : big ? 40 : 14, beam = new THREE.Mesh(new THREE.CylinderGeometry(big ? 0.7 : 0.28, big ? 1.1 : 0.5, bh, 10, 1, true), new THREE.MeshBasicMaterial({ color: lin(bc), transparent: true, opacity: S ? 0.2 : ex.mk ? 0.12 : 0.05, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.y = bh / 2; g.add(beam);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(big ? 1.8 : 1.2, big ? 0.12 : 0.07, 6, 24), glow(bc)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.1; g.add(ring);
  if (S) { const h = halo(S.col, F ? 3.5 : 5, 0.7); h.position.y = 1.4; g.add(h); g.userData.beam = beam; g.userData.ring = ring; }
  g.userData.inner = inner;
  return g;
}

// props
function propModel(type, seed) {
  if (WORLD_PROPS[type]) return WORLD_PROPS[type](seed);
  const g = new THREE.Group(), r = mulberry(seed);
  if (type === 'car' || type === 'van') {
    const cols = [0x8a2a1e, 0x2a4a7a, 0x6a6a5a, 0x3a5a3a, 0x7a6a2a, 0x4a4a4a]; const c = mat(cols[Math.floor(r() * cols.length)], { roughness: 0.6, metalness: 0.5 });
    const L = type === 'van' ? 4.8 : 4.2, H = type === 'van' ? 1.9 : 1.0;
    g.add(box(2, H, L, c, 0, 0.45 + H / 2, 0));
    if (type === 'car') g.add(box(1.8, 0.75, 2.1, c, 0, 1.75, 0.2)); else g.add(box(1.9, 0.2, 1, c, 0, 2.5, -1.8));
    const gl = mat(0x101820, { metalness: 0.9, roughness: 0.15 });
    g.add(box(1.7, 0.55, 0.06, gl, 0, type === 'car' ? 1.75 : 2.0, type === 'car' ? -0.88 : -2.42));
    for (const [x, z] of [[-1, 1.3], [1, 1.3], [-1, -1.3], [1, -1.3]]) { const w = cyl(0.45, 0.45, 0.35, mat(0x111111), 10); w.rotation.z = Math.PI / 2; w.position.set(x, 0.45, z); g.add(w); }
    // rust patches
    for (let i = 0; i < 3; i++) g.add(box(0.05, rnd(0.3, 0.7), rnd(0.4, 1), mat(0x6a3a1a), (r() < 0.5 ? -1 : 1) * 1.01, 0.7 + r() * 0.4, rnd(-1.5, 1.5)));
  } else if (type === 'barrel') {
    const b = cyl(0.6, 0.6, 1.3, mat(0xc92a1a, { roughness: 0.5 }), 12); b.position.y = 0.65; g.add(b);
    g.add(cyl(0.62, 0.62, 0.15, mat(0xffc21a), 12).translateY(0.95)); g.add(cyl(0.62, 0.62, 0.15, mat(0xffc21a), 12).translateY(0.35));
  } else if (type === 'crate') {
    const c = mat(0x7a5a32, { roughness: 0.9, metalness: 0.1 }); g.add(box(1.8, 1.6, 1.8, c, 0, 0.8, 0)); g.add(box(1.85, 0.2, 1.85, mat(0x4a3520), 0, 1.4, 0)); g.add(box(1.85, 0.2, 1.85, mat(0x4a3520), 0, 0.2, 0));
  } else if (type === 'pillar') {
    const c = mat(0x5c5752, { roughness: 0.95, metalness: 0 }); g.add(box(2.6, 9, 2.6, c, 0, 4.5, 0)); for (let i = 0; i < 3; i++) g.add(box(2.66, 0.35, 2.66, mat(0x3a3632), 0, 2 + i * 2.6, 0)); g.add(box(2.66, 0.5, 2.66, mat(0xc9a11a), 0, 8.6, 0)); g.add(box(2.9, 0.6, 2.9, mat(0x6a6560), 0, 0.3, 0)); g.add(box(0.2, 9, 0.2, mat(0xffc21a), 1.31, 4.5, 1.31));
  } else if (type === 'wreck') {
    const c = mat(0x2a2522, { roughness: 0.9 }); g.add(box(2.4, 1.6, 2, c, 0, 0.9, 0)); g.add(box(0.7, 0.7, 2.2, mat(0x1a1a1a), 1.4, 0.5, 0.2)); const f = box(0.5, 0.3, 0.1, glow(0x662200), 0, 1.0, -1.02); g.add(f);
    g.rotation.z = rnd(-0.3, 0.3);
  }
  g.traverse(m => { if (m.isMesh) { m.castShadow = bigCaster(m, 1); m.receiveShadow = true; } });
  return bake(g);
}
