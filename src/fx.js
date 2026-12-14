// ---------- effects: particles, debris, tracers, flashes ----------
const QL = { low: { pr: 0.75, sh: false, map: 512, deb: 35, part: 0.45 }, med: { pr: 1, sh: true, map: 1024, deb: 70, part: 0.75 }, high: { pr: 1.6, sh: true, map: 2048, deb: 110, part: 1 } };
let QCUR = 'high';
const FX = { sys: [], debris: [], tracers: [], lights: [], shake: 0 };
let DOT_TEX = null;
function dotTex() {
  if (DOT_TEX) return DOT_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return DOT_TEX = new THREE.CanvasTexture(c);
}
const HALO = {};
function halo(col, size, op = 0.8) {
  const k = col + '|' + op; const m = HALO[k] || (HALO[k] = new THREE.SpriteMaterial({ map: dotTex(), color: lin(col).multiplyScalar(1.15), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sp = new THREE.Sprite(m); sp.scale.set(size, size, 1); return sp;
}
function makePsys(n, blending, size) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.PointsMaterial({ size, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending, sizeAttenuation: true, opacity: blending === THREE.NormalBlending ? 0.55 : 0.95 });
  if (blending === THREE.AdditiveBlending) m.color.setScalar(2.4); // hot sparks bloom
  const p = new THREE.Points(g, m); p.frustumCulled = false;
  const P = { pts: p, n, pos, col, vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), base: new Float32Array(n * 3), grav: new Float32Array(n), i: 0 };
  for (let i = 0; i < n; i++) pos[i * 3 + 1] = -999;
  return P;
}
function fxInit() {
  FX.sys = [makePsys(1600, THREE.AdditiveBlending, 0.45), makePsys(700, THREE.NormalBlending, 3.2)];
  FX.sys.forEach(s => R.scene.add(s.pts));
  FX.debris = []; FX.tracers = []; FX.lights = []; FX.projs = new Map(); BALLS.length = 0;
  for (let i = 0; i < (QCUR === 'high' ? 3 : 2); i++) { const l = new THREE.PointLight(0xff9040, 0, 26, 2); l.position.y = -50; R.scene.add(l); FX.lights.push({ l, t: 0, max: 0 }); }
  const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0, -0.5);
  for (let i = 0; i < 50; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; R.scene.add(m); FX.tracers.push({ m, t: 0 }); }
}
function emit(si, x, y, z, vx, vy, vz, r, g, b, life, grav = 0) {
  if (QCUR !== 'high' && Math.random() > QL[QCUR].part) return;
  const s = FX.sys[si], i = s.i; s.i = (s.i + 1) % s.n;
  s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z; s.vel[i * 3] = vx; s.vel[i * 3 + 1] = vy; s.vel[i * 3 + 2] = vz;
  s.base[i * 3] = r; s.base[i * 3 + 1] = g; s.base[i * 3 + 2] = b; s.life[i] = life; s.max[i] = life; s.grav[i] = grav;
}
function sparks(x, y, z, n = 12, sp = 10, c = [1, 0.7, 0.3]) { for (let i = 0; i < n; i++) emit(0, x, y, z, rnd(-sp, sp), rnd(0, sp * 1.2), rnd(-sp, sp), c[0], c[1], c[2], rnd(0.2, 0.6), 25); }
function smoke(x, y, z, n = 6, sp = 2, dark = 0.25, life = 2) { for (let i = 0; i < n; i++) { const v = dark + rnd(0.1); emit(1, x + rnd(-1, 1), y + rnd(0, 1), z + rnd(-1, 1), rnd(-sp, sp), rnd(1, 3), rnd(-sp, sp), v, v * 0.9, v * 0.85, rnd(life * 0.6, life), -1); } }
function dust(x, z, n = 4, s = 1) { for (let i = 0; i < n; i++) emit(1, x + rnd(-1, 1) * s, 0.3, z + rnd(-1, 1) * s, rnd(-2, 2), rnd(0.5, 1.5), rnd(-2, 2), 0.45, 0.36, 0.28, rnd(0.6, 1.2), -0.5); }
function flash(x, y, z, int = 3, t = 0.15, c = 0xff9040) {
  let best = FX.lights[0]; for (const L of FX.lights) if (L.t <= 0 || L.t < best.t) { best = L; if (L.t <= 0) break; }
  best.l.position.set(x, y, z); best.l.color.setHex(c); best.l.intensity = int; best.t = t; best.max = t; best.int = int;
}
const BALLS = [];
function fireball(x, y, z, size) {
  let b = BALLS.find(o => o.t <= 0); if (!b) { if (BALLS.length > 10) return; b = { s: new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })), t: 0 }; R.scene.add(b.s); BALLS.push(b); }
  if (!b.s.parent) R.scene.add(b.s);
  b.s.position.set(x, y + 1, z); b.t = b.max = 0.55; b.size = size * 9; b.s.visible = true;
}
function explosion(x, y, z, size = 1) {
  fireball(x, y, z, size);
  for (let i = 0; i < 50 * size; i++) { const a = rnd(Math.PI * 2), u = rnd(-1, 1), sp = rnd(4, 16) * size, k = Math.sqrt(1 - u * u); emit(0, x, y, z, Math.cos(a) * k * sp, Math.abs(u) * sp + 3, Math.sin(a) * k * sp, 1, rnd(0.35, 0.75), 0.15, rnd(0.3, 0.9), 12); }
  smoke(x, y, z, 14 * size, 4 * size, 0.18, 3); flash(x, y + 2, z, 6 * size, 0.45);
  for (let i = 0; i < 6 * size; i++) debris(x, y + 1, z, pick([0x3a3532, 0x2a2622, 0x6a3a1a]), rnd(0.3, 0.9));
  FX.shake = Math.max(FX.shake, clamp(1.4 * size - (G.me ? Math.hypot(x - G.me.x, z - G.me.z) / 30 : 0), 0, 1.6));
  sfxAt('boom', x, z, Math.min(1.3, 0.7 + size * 0.3));
}
const DEB_G = new THREE.BoxGeometry(1, 1, 1);
function debris(x, y, z, col, s, vx, vy, vz, mesh) {
  if (FX.debris.length > QL[QCUR].deb) debOut(FX.debris.shift());
  const m = mesh || new THREE.Mesh(DEB_G, mat(col)); if (!mesh) m.scale.set(s, s * rnd(0.4, 1), s * rnd(0.5, 1.4)); m.castShadow = false;
  m.position.set(x, y, z); R.scene.add(m);
  FX.debris.push({ m, vx: vx ?? rnd(-9, 9), vy: vy ?? rnd(5, 14), vz: vz ?? rnd(-9, 9), rx: rnd(-8, 8), rz: rnd(-8, 8), t: 6, smoke: mesh ? 1.5 : 0, own: !!mesh });
}
// a torn-off limb owns its geometry once it is gone (the shared debris box does not)
function debOut(d) { R.scene.remove(d.m); if (d.own) d.m.traverse(o => { if (o.isMesh && o.geometry) o.geometry.dispose(); }); }
function tracer(x, y, z, x2, y2, z2, col = 0xffc24a, w = 0.08, t = 0.07) {
  const T = FX.tracers.find(o => o.t <= 0) || FX.tracers[0];
  const d = Math.hypot(x2 - x, y2 - y, z2 - z); T.m.position.set(x, y, z); T.m.lookAt(x2, y2, z2); T.m.scale.set(w, w, d);
  T.m.material.color.setHex(col).convertSRGBToLinear().multiplyScalar(3); T.m.material.opacity = 1; T.m.visible = true; T.t = t; T.max = t;
}
function fxUpdate(dt) {
  for (const s of FX.sys) {
    const P = s.pos, V = s.vel, drag = s === FX.sys[1] ? 0.97 : 0.99; let live = 0;
    for (let i = 0; i < s.n; i++) {
      if (s.life[i] <= 0) continue;
      s.life[i] -= dt; const j = i * 3; live++;
      if (s.life[i] <= 0) { P[j + 1] = -999; continue; }
      V[j + 1] -= s.grav[i] * dt; V[j] *= drag; V[j + 2] *= drag;
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt; if (P[j + 1] < 0.05) { P[j + 1] = 0.05; V[j + 1] *= -0.3; }
      const f = s.life[i] / s.max[i]; s.col[j] = s.base[j] * f; s.col[j + 1] = s.base[j + 1] * f; s.col[j + 2] = s.base[j + 2] * f;
    }
    // nothing alive and nothing just died: the buffers on the GPU are already right
    if (live || s.dirty) { s.pts.geometry.attributes.position.needsUpdate = true; s.pts.geometry.attributes.color.needsUpdate = true; } s.dirty = live > 0;
  }
  for (let i = FX.debris.length - 1; i >= 0; i--) {
    const d = FX.debris[i]; d.t -= dt; const m = d.m;
    d.vy -= 28 * dt; m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt; m.rotation.x += d.rx * dt; m.rotation.z += d.rz * dt;
    const gy = groundAt(m.position.x, m.position.z, m.position.y) + 0.15;
    if (m.position.y < gy) { m.position.y = gy; d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6; d.rx *= 0.5; d.rz *= 0.5; }
    if (d.smoke > 0) { d.smoke -= dt; if (Math.random() < 0.4) smoke(m.position.x, m.position.y, m.position.z, 1, 0.5, 0.15, 1.2); if (Math.random() < 0.3) sparks(m.position.x, m.position.y, m.position.z, 2, 4); }
    if (d.t <= 0) { debOut(d); FX.debris.splice(i, 1); }
  }
  for (const b of BALLS) if (b.t > 0) { b.t -= dt; const f = 1 - b.t / b.max; b.s.scale.setScalar(b.size * (0.4 + f * 0.9)); b.s.material.opacity = Math.max(0, 1 - f * f); b.s.material.color.setRGB(1, 0.75 - f * 0.4, 0.35 - f * 0.3).multiplyScalar(2.2 - f * 1.2); if (b.t <= 0) b.s.visible = false; }
  for (const T of FX.tracers) if (T.t > 0) { T.t -= dt; T.m.material.opacity = Math.max(0, T.t / T.max); if (T.t <= 0) T.m.visible = false; }
  for (const L of FX.lights) if (L.t > 0) { L.t -= dt; L.l.intensity = Math.max(0, L.t / L.max) * L.int; if (L.t <= 0) L.l.intensity = 0; }
}
// visual projectile meshes (both host and clients draw these)
const PROJ_G = new THREE.SphereGeometry(1, 8, 6);
function projMesh(kind) {
  const col = { autocannon: 0xff5a3a, scatter: 0xff7a3a, rockets: 0xff9a3a, rail: 0xff2a6a, prock: 0xffd04a, pmortar: 0xffd21a }[kind] || 0xff5a3a;
  const m = new THREE.Mesh(PROJ_G, glow(col)); const s = kind === 'pmortar' ? 0.6 : kind === 'rockets' || kind === 'prock' ? 0.35 : kind === 'rail' ? 0.3 : 0.22;
  m.scale.set(s, s, kind === 'rail' ? 4 : kind === 'autocannon' ? 2.5 : 1.6);
  const h = halo(col, 1, 0.9); h.scale.set(1.4 / s, 1.4 / s, 1); m.add(h); return m;
}
