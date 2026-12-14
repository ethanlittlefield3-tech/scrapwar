// ---------- effects: particles, debris, tracers, flashes ----------
const QL = { low: { pr: 0.75, sh: false, map: 512, deb: 35, part: 0.45 }, med: { pr: 1, sh: true, map: 1024, deb: 70, part: 0.75 }, high: { pr: 1.6, sh: true, map: 2048, deb: 110, part: 1 } };
let QCUR = 'high';
// caps for the visual effects pass: ambient motes, damage smoke rate, scorch marks, smoke columns, wind-blown scraps
const FXQ = { low: { amb: 70, dmg: 0.45, sc: 4, col: 2, pap: 5 }, med: { amb: 150, dmg: 0.75, sc: 8, col: 4, pap: 9 }, high: { amb: 240, dmg: 1, sc: 14, col: 6, pap: 14 } };
const FX = { sys: [], debris: [], tracers: [], lights: [], shake: 0, wind: [2, 1], tod: 'dusk' };
let DOT_TEX = null;
function dotTex() {
  if (DOT_TEX) return DOT_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.75)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64); return DOT_TEX = new THREE.CanvasTexture(c);
}
// fire: a soft falloff with no plateau. smoke: a few soft lumps so puffs read as cloud, not discs
let SOFT_TEX = null, PUFF_TEX = null;
function softTex() { if (SOFT_TEX) return SOFT_TEX; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,.62)'); g.addColorStop(0.5, 'rgba(255,255,255,.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return SOFT_TEX = new THREE.CanvasTexture(c); }
function puffTex() { if (PUFF_TEX) return PUFF_TEX; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); for (const [px, py, r, a] of [[32, 32, 30, 0.55], [24, 27, 16, 0.4], [41, 30, 15, 0.38], [33, 41, 14, 0.35], [29, 21, 11, 0.3], [40, 40, 10, 0.3]]) { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); } return PUFF_TEX = new THREE.CanvasTexture(c); }
const HALO = {};
function halo(col, size, op = 0.8) {
  const k = col + '|' + op; const m = HALO[k] || (HALO[k] = new THREE.SpriteMaterial({ map: dotTex(), color: lin(col).multiplyScalar(1.15), transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
  const sp = new THREE.Sprite(m); sp.scale.set(size, size, 1); return sp;
}
// per-particle size (attribute ps) on top of the material's size, so smoke grows and flames shrink
function psizeMat(m) { m.onBeforeCompile = sh => { sh.vertexShader = 'attribute float ps;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * ps;'); }; return m; }
// kind: 0 sparks (additive), 1 smoke (normal blend, fades in and out, drifts with the wind), 2 fire and hot glow (additive, cools from yellow to red)
function makePsys(n, blending, size, kind = 0, k = 2.4) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), col = new Float32Array(n * 4), ps = new Float32Array(n);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('ps', new THREE.BufferAttribute(ps, 1));
  const m = psizeMat(new THREE.PointsMaterial({ size, map: kind === 1 ? puffTex() : kind === 2 ? softTex() : dotTex(), vertexColors: true, transparent: true, depthWrite: false, blending, sizeAttenuation: true, opacity: blending === THREE.NormalBlending ? 0.6 : 0.95 }));
  if (blending === THREE.AdditiveBlending) m.color.setScalar(k); // hot sparks bloom
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.visible = false;
  const P = { pts: p, n, pos, col, ps, kind, wk: [0.15, 0.8, 0.35][kind], vel: new Float32Array(n * 3), life: new Float32Array(n), max: new Float32Array(n), base: new Float32Array(n * 3), grav: new Float32Array(n), s0: new Float32Array(n), s1: new Float32Array(n), i: 0 };
  for (let i = 0; i < n; i++) pos[i * 3 + 1] = -999;
  return P;
}
function fxInit(m) {
  FX.sys = [makePsys(1600, THREE.AdditiveBlending, 0.45, 0), makePsys(900, THREE.NormalBlending, 3.2, 1), makePsys(700, THREE.AdditiveBlending, 1.4, 2, 1.25)];
  FX.sys.forEach(s => R.scene.add(s.pts));
  if (FX.dead) for (const c of FX.dead) disposeMech(c.M);
  FX.debris = []; FX.tracers = []; FX.lights = []; FX.projs = new Map(); FX.dead = []; BALLS.length = 0;
  for (let i = 0; i < (QCUR === 'high' ? 3 : 2); i++) { const l = new THREE.PointLight(0xff9040, 0, 26, 2); l.position.y = -50; R.scene.add(l); FX.lights.push({ l, t: 0, max: 0 }); }
  const tg = new THREE.BoxGeometry(1, 1, 1); tg.translate(0, 0, -0.5);
  for (let i = 0; i < 50; i++) { const m = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0xffc24a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; R.scene.add(m); FX.tracers.push({ m, t: 0 }); }
  fxPools(); fxWorld(m || {});
}
function emit(si, x, y, z, vx, vy, vz, r, g, b, life, grav = 0, s0 = 1, s1 = s0) {
  if (QCUR !== 'high' && Math.random() > QL[QCUR].part) return;
  const s = FX.sys[si], i = s.i; s.i = (s.i + 1) % s.n;
  s.pos[i * 3] = x; s.pos[i * 3 + 1] = y; s.pos[i * 3 + 2] = z; s.vel[i * 3] = vx; s.vel[i * 3 + 1] = vy; s.vel[i * 3 + 2] = vz;
  s.base[i * 3] = r; s.base[i * 3 + 1] = g; s.base[i * 3 + 2] = b; s.life[i] = life; s.max[i] = life; s.grav[i] = grav; s.s0[i] = s0; s.s1[i] = s1;
}
function sparks(x, y, z, n = 12, sp = 10, c = [1, 0.7, 0.3]) { for (let i = 0; i < n; i++) emit(0, x, y, z, rnd(-sp, sp), rnd(0, sp * 1.2), rnd(-sp, sp), c[0], c[1], c[2], rnd(0.2, 0.6), 25); }
function smoke(x, y, z, n = 6, sp = 2, dark = 0.25, life = 2) { for (let i = 0; i < n; i++) { const v = dark + rnd(0.1); emit(1, x + rnd(-1, 1), y + rnd(0, 1), z + rnd(-1, 1), rnd(-sp, sp), rnd(1, 3), rnd(-sp, sp), v, v * 0.9, v * 0.85, rnd(life * 0.6, life), -1, 0.55, 1.5); } }
function dust(x, z, n = 4, s = 1) { for (let i = 0; i < n; i++) emit(1, x + rnd(-1, 1) * s, 0.3, z + rnd(-1, 1) * s, rnd(-2, 2), rnd(0.5, 1.5), rnd(-2, 2), 0.45, 0.36, 0.28, rnd(0.6, 1.2), -0.5, 0.5, 1.2); }
// licking flames: rise, shrink and cool from yellow to red
function fxFire(x, y, z, n = 3, sp = 0.5, sz = 1) { for (let i = 0; i < n; i++) emit(2, x + rnd(-sp, sp), y + rnd(0, sp), z + rnd(-sp, sp), rnd(-0.6, 0.6), rnd(1.2, 3), rnd(-0.6, 0.6), 1, rnd(0.42, 0.62), 0.14, rnd(0.3, 0.6), -4, sz, sz * 0.3); }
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
  fireball(x, y, z, size); const k = Math.min(size, 2.2), gy = groundAt(x, z, y + 0.5), low = y - gy < 3.5;
  flareCard(x, y + 1, z, 16 * k);
  for (let i = 0; i < 50 * size; i++) { const a = rnd(Math.PI * 2), u = rnd(-1, 1), sp = rnd(4, 16) * size, k = Math.sqrt(1 - u * u); emit(0, x, y, z, Math.cos(a) * k * sp, Math.abs(u) * sp + 3, Math.sin(a) * k * sp, 1, rnd(0.35, 0.75), 0.15, rnd(0.3, 0.9), 12); }
  // a rolling fire core, then the smoke it leaves
  for (let i = 0; i < 16 * k; i++) { const a = rnd(Math.PI * 2), sp = rnd(1, 5) * k; emit(2, x + rnd(-0.6, 0.6), y + rnd(0, 1.2), z + rnd(-0.6, 0.6), Math.cos(a) * sp, rnd(0.5, 2.5) * k, Math.sin(a) * sp, 1, rnd(0.45, 0.7), 0.18, rnd(0.3, 0.6), -1, 2.4 * k, 1 * k); }
  smoke(x, y, z, 14 * size, 4 * size, 0.18, 3); flash(x, y + 2, z, 6 * size, 0.45);
  if (low) { shockRing(x, gy, z, 11 * k); for (let i = 0; i < 18 * k; i++) { const a = rnd(Math.PI * 2), sp = rnd(8, 15) * k; emit(1, x + Math.cos(a) * 1.2, gy + 0.4, z + Math.sin(a) * 1.2, Math.cos(a) * sp, rnd(0.2, 1.2), Math.sin(a) * sp, 0.42, 0.35, 0.27, rnd(0.8, 1.5), 0, 0.6, 1.6); } scorch(x, gy, z, 3.2 * k); }
  smokeColumn(x, low ? gy : y, z, k);
  for (let i = 0; i < 6 * size; i++) debris(x, y + 1, z, pick([0x3a3532, 0x2a2622, 0x6a3a1a]), rnd(0.3, 0.9));
  for (let i = 0; i < Math.min(4, 2 * size); i++) { debris(x, y + 1, z, pick([0x2a2622, 0x4a3020]), rnd(0.2, 0.45), rnd(-13, 13), rnd(10, 19), rnd(-13, 13)); FX.debris[FX.debris.length - 1].burn = rnd(1.2, 2.4); }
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
  // shots from other mechs get a muzzle star (a lancer's charge line, t 0.05, does not); a rail leaves a cooling afterglow
  if (t > 0.055 && R.cam && R.cam.position.distanceToSquared(T.m.position) > 30) starAt(x, y, z, col, w >= 0.2 ? 3.4 : 2.2);
  if (w >= 0.2 && t >= 0.2) railGlow(x, y, z, x2, y2, z2, col, d);
}
function fxUpdate(dt) {
  const wx = FX.wind[0], wz = FX.wind[1];
  for (const s of FX.sys) {
    const P = s.pos, V = s.vel, C = s.col, kind = s.kind, drag = kind === 1 ? 0.97 : 0.99, ww = s.wk * dt; let live = 0;
    for (let i = 0; i < s.n; i++) {
      if (s.life[i] <= 0) continue;
      s.life[i] -= dt; const j = i * 3, c = i * 4; live++;
      if (s.life[i] <= 0) { P[j + 1] = -999; s.ps[i] = 0; continue; }
      V[j + 1] -= s.grav[i] * dt; V[j] *= drag; V[j + 2] *= drag;
      P[j] += V[j] * dt + wx * ww; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt + wz * ww; if (P[j + 1] < 0.05) { P[j + 1] = 0.05; V[j + 1] *= -0.3; }
      const f = s.life[i] / s.max[i]; s.ps[i] = s.s1[i] + (s.s0[i] - s.s1[i]) * f;
      const lk = s.lk || 1; C[c] = s.base[j] * lk; C[c + 1] = s.base[j + 1] * lk; C[c + 2] = s.base[j + 2] * lk;
      if (kind === 1) C[c + 3] = Math.min(1, (1 - f) * 6, f * 1.5); // smoke puffs in, then thins out
      else if (kind === 2) { C[c + 1] *= 0.35 + 0.65 * f; C[c + 2] *= f * f; C[c + 3] = Math.min(1, f * 1.6); }
      else C[c + 3] = f;
    }
    // nothing alive and nothing just died: the buffers on the GPU are already right, and an empty pool costs no draw call
    if (live || s.dirty) { const A = s.pts.geometry.attributes; A.position.needsUpdate = A.color.needsUpdate = A.ps.needsUpdate = true; } s.dirty = live > 0; s.pts.visible = live > 0;
  }
  for (let i = FX.debris.length - 1; i >= 0; i--) {
    const d = FX.debris[i]; d.t -= dt; const m = d.m;
    d.vy -= 28 * dt; m.position.x += d.vx * dt; m.position.y += d.vy * dt; m.position.z += d.vz * dt; m.rotation.x += d.rx * dt; m.rotation.z += d.rz * dt;
    const gy = groundAt(m.position.x, m.position.z, m.position.y) + 0.15;
    if (m.position.y < gy) { m.position.y = gy; d.vy *= -0.3; d.vx *= 0.6; d.vz *= 0.6; d.rx *= 0.5; d.rz *= 0.5; }
    if (d.burn > 0) { d.burn -= dt; d.ft = (d.ft || 0) + dt; if (d.ft > 0.045) { d.ft = 0; fxFire(m.position.x, m.position.y, m.position.z, 1, 0.12, 0.55); if (Math.random() < 0.8) emit(1, m.position.x, m.position.y, m.position.z, rnd(-0.3, 0.3), rnd(0.3, 1), rnd(-0.3, 0.3), 0.12, 0.11, 0.1, rnd(1, 1.8), -0.6, 0.3, 1.1); } }
    if (d.smoke > 0) { d.smoke -= dt; if (Math.random() < 0.4) smoke(m.position.x, m.position.y, m.position.z, 1, 0.5, 0.15, 1.2); if (Math.random() < 0.3) sparks(m.position.x, m.position.y, m.position.z, 2, 4); }
    if (d.t <= 0) { debOut(d); FX.debris.splice(i, 1); }
  }
  for (const b of BALLS) if (b.t > 0) { b.t -= dt; const f = 1 - b.t / b.max; b.s.scale.setScalar(b.size * (0.4 + f * 0.9)); b.s.material.opacity = Math.max(0, 1 - f * f); b.s.material.color.setRGB(1, 0.75 - f * 0.4, 0.35 - f * 0.3).multiplyScalar(2.2 - f * 1.2); if (b.t <= 0) b.s.visible = false; }
  for (const T of FX.tracers) if (T.t > 0) { T.t -= dt; T.m.material.opacity = Math.max(0, T.t / T.max); if (T.t <= 0) T.m.visible = false; }
  for (const L of FX.lights) if (L.t > 0) { L.t -= dt; L.l.intensity = Math.max(0, L.t / L.max) * L.int; if (L.t <= 0) L.l.intensity = 0; }
  fxPoolsUpdate(dt); fxAmb(dt); ckUpdate(dt); corpseUpdate(dt); if ((FX.skT = (FX.skT || 0) + dt) > 4) { FX.skT = 0; skelSweep(); }
}
// ---------- visual effects pass: pooled sprites and decals, damage states, ambience, time of day, cockpit glass ----------
const FXV = new THREE.Vector3(), FXV2 = new THREE.Vector3(), FXM = new THREE.Matrix4(), FXQT = new THREE.Quaternion(), FXE = new THREE.Euler(), FXS = new THREE.Vector3(), FXC = new THREE.Color();
const FXTEX = {};
function cvTex(k, w, h, draw) { if (FXTEX[k]) return FXTEX[k]; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return FXTEX[k] = new THREE.CanvasTexture(c); }
// six-point muzzle star with a hot core
function starTex() { return cvTex('star', 128, 128, (x) => { x.translate(64, 64); x.globalCompositeOperation = 'lighter'; for (let i = 0; i < 6; i++) { const L = i % 2 ? 38 : 63, w = i % 2 ? 3 : 5; x.save(); x.rotate(i * Math.PI / 3 + 0.2); const g = x.createLinearGradient(0, 0, L, 0); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -w); x.lineTo(L, 0); x.lineTo(0, w); x.fill(); x.restore(); } const g = x.createRadialGradient(0, 0, 0, 0, 0, 26); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); }); }
function ringTex() { return cvTex('ring', 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.62, 'rgba(255,255,255,0)'); g.addColorStop(0.86, 'rgba(255,255,255,.9)'); g.addColorStop(0.93, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }); }
// scorch: drawn as how much each texel darkens the ground (subtractive), a burnt core with splashes and streaks
function scorchTex() { return cvTex('scorch', 128, 128, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 128, 128); const r = mulberry(77); const blot = (cx, cy, rad, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2); }; x.globalCompositeOperation = 'lighter'; blot(64, 64, 52, 0.55); blot(64, 64, 30, 0.35); for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = 18 + r() * 26; blot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 5 + r() * 9, 0.18); } x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 2; for (let i = 0; i < 22; i++) { const a = r() * 6.28, l = 30 + r() * 30; x.beginPath(); x.moveTo(64 + Math.cos(a) * 10, 64 + Math.sin(a) * 10); x.lineTo(64 + Math.cos(a) * l, 64 + Math.sin(a) * l); x.stroke(); } }); }
function addSprite(tex, pool, n) { for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.t = 0; R.scene.add(s); pool.push(s); } }
// built per match with the scene (disposeScene frees them). Everything starts drawn once so warmShaders compiles it, then hides when idle
function fxPools() {
  FX.flares = []; FX.stars = []; FX.rings = []; FX.cols = []; addSprite(dotTex(), FX.flares, 3); addSprite(starTex(), FX.stars, 6);
  const rg = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: ringTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); m.t = 0; m.scale.setScalar(0.01); R.scene.add(m); FX.rings.push(m); }
  const sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), sn = FXQ.high.sc;
  const sm = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: scorchTex(), transparent: true, depthWrite: false, blending: THREE.SubtractiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), sn);
  sm.frustumCulled = false; FX.sc = { m: sm, a: [], i: 0 }; FXM.makeScale(0, 0, 0); for (let i = 0; i < sn; i++) { sm.setMatrixAt(i, FXM); sm.setColorAt(i, FXC.setRGB(0, 0, 0)); FX.sc.a.push({ t: 0 }); } R.scene.add(sm);
  const cg = new THREE.CylinderGeometry(0.055, 0.055, 0.28, 6).rotateZ(Math.PI / 2), cn = 20;
  const cm = new THREE.InstancedMesh(cg, mat(0xd9a441, { metalness: 0.9, roughness: 0.3 }), cn); cm.frustumCulled = false; cm.castShadow = false;
  FX.cas = { m: cm, o: [], i: 0 }; for (let i = 0; i < cn; i++) { cm.setMatrixAt(i, FXM); FX.cas.o.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: 0, t: 0 }); } R.scene.add(cm);
  FX.sys.push(makePsys(150, THREE.NormalBlending, 30, 1)); FX.sys[3].wk = 0.8; R.scene.add(FX.sys[3].pts); // distant smoke plumes
}
function flareCard(x, y, z, sz) { const s = FX.flares && (FX.flares.find(o => o.t <= 0) || FX.flares[0]); if (!s) return; s.position.set(x, y, z); s.t = s.max = 0.1; s.sz = sz; s.material.opacity = 1; s.visible = true; }
function starAt(x, y, z, col, sz) { const s = FX.stars && (FX.stars.find(o => o.t <= 0) || FX.stars[0]); if (!s) return; s.position.set(x, y, z); s.material.color.copy(lin(col)).multiplyScalar(2.2); s.material.rotation = rnd(6.28); s.scale.setScalar(sz * rnd(0.85, 1.15)); s.t = 0.055; s.material.opacity = 1; s.visible = true; }
function shockRing(x, y, z, r) { const m = FX.rings && (FX.rings.find(o => o.t <= 0) || FX.rings[0]); if (!m) return; m.position.set(x, y + 0.2, z); m.t = m.max = 0.42; m.r = r; m.visible = true; }
function scorch(x, y, z, r) { const S = FX.sc; if (!S) return; const n = FXQ[QCUR].sc, i = S.i = (S.i + 1) % n, o = S.a[i]; o.t = o.max = 26; FXQT.setFromAxisAngle(FXV.set(0, 1, 0), rnd(6.28)); FXM.compose(FXV2.set(x, y + 0.05, z), FXQT, FXS.set(r * rnd(0.85, 1.2), 1, r * rnd(0.85, 1.2))); S.m.setMatrixAt(i, FXM); S.m.instanceMatrix.needsUpdate = true; S.on = true; }
function smokeColumn(x, y, z, k) { const C = FX.cols; if (!C) return; if (C.length >= FXQ[QCUR].col) C.shift(); C.push({ x, y, z, k, t: 5 + 2 * k, max: 5 + 2 * k, a: 0 }); }
// the rail's ionized path: a thin line that cools for most of a second, with motes hanging along it
function railGlow(x, y, z, x2, y2, z2, col, d) {
  const T = FX.tracers.find(o => o.t <= 0); if (T) { T.m.position.set(x, y, z); T.m.lookAt(x2, y2, z2); T.m.scale.set(0.06, 0.06, d); T.m.material.color.setHex(col).convertSRGBToLinear().multiplyScalar(1.4); T.m.material.opacity = 1; T.m.visible = true; T.t = T.max = 0.9; }
  const c = lin(col), n = Math.min(36, d / 1.4 | 0); for (let i = 0; i < n; i++) { const f = Math.random(); emit(2, x + (x2 - x) * f, y + (y2 - y) * f, z + (z2 - z) * f, rnd(-0.3, 0.3), rnd(0.1, 0.6), rnd(-0.3, 0.3), c.r * 0.6 + 0.4, c.g * 0.6 + 0.4, c.b * 0.6 + 0.4, rnd(0.5, 1.1), -0.3, 0.32, 0.12); }
}
// first person: a star-shaped flash on the arm, a wisp of muzzle smoke, brass out of the autocannon
function fxMuzzle(arm, id, col, side) {
  let mf = arm.userData.mf; if (!mf) { mf = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); mf.position.set(0, 0, -3.1); mf.renderOrder = 3; arm.add(mf); arm.userData.mf = mf; }
  mf.visible = true; mf.material.color.copy(lin(col)).multiplyScalar(2.4); mf.material.rotation = rnd(6.28); mf.scale.setScalar((id === 'scatter' ? 3.4 : id === 'rail' ? 3.1 : 2.3) * rnd(0.85, 1.15));
  clearTimeout(arm.userData.mfT); arm.userData.mfT = setTimeout(() => mf.visible = false, 55);
  if (Math.random() < 0.45) { FXV.set(0, 0.1, -3.4); arm.localToWorld(FXV); emit(1, FXV.x, FXV.y, FXV.z, rnd(-0.4, 0.4), rnd(0.4, 1), rnd(-0.4, 0.4), 0.5, 0.48, 0.45, rnd(0.35, 0.6), -0.5, 0.18, 0.5); }
  if (id === 'autocannon') casing(arm, side);
}
function casing(arm, side) {
  const C = FX.cas, me = G.me; if (!C || !me) return; const o = C.o[C.i = (C.i + 1) % C.o.length], sx = side === 'la' ? -1 : 1;
  o.p.set(sx * 0.45, 0.35, -1.5); arm.localToWorld(o.p); FXV.setFromMatrixColumn(R.cam.matrixWorld, 0);
  const sp = rnd(3.5, 5.5); o.v.set(FXV.x * sx * sp + (me.vx || 0), rnd(3, 5), FXV.z * sx * sp + (me.vz || 0)); o.r.set(rnd(6), rnd(6), 0); o.w = rnd(-22, 22); o.t = 1.6; C.on = true;
}
// damaged mechs (enemies and other pilots): smoke and sparks from a hurt core, fire when it is nearly gone, hot glowing metal at torn stumps.
// fl: bit 1 left arm, 2 right arm, 4 legs still on. Runs at about 10 ticks a second, fewer far away and on lower quality. No lights.
function dmgFx(V, dt, hpf, fl, s, M) {
  if (!M || !M.core || !R.cam || hpf === undefined) return; const cp = R.cam.position, d = Math.hypot(V.x - cp.x, V.z - cp.z); if (d > 120) return;
  const lostA = M.arms.la && !(fl & 1), lostB = M.arms.ra && !(fl & 2), lostL = M.crawl; if (hpf >= 0.6 && !lostA && !lostB && !lostL) return;
  V.dfa = (V.dfa || 0) + dt * 10 * FXQ[QCUR].dmg * (d < 50 ? 1 : 0.45); let n = V.dfa | 0; if (!n) return; V.dfa -= n; n = Math.min(n, 3);
  M.core.getWorldPosition(FXV); const cx = FXV.x, cy = FXV.y + 0.9 * s, cz = FXV.z;
  for (let k = 0; k < n; k++) {
    if (hpf < 0.6 && Math.random() < (0.6 - hpf) * 1.8) { const v = hpf < 0.35 ? 0.1 : 0.32; emit(1, cx + rnd(-0.4, 0.4) * s, cy, cz + rnd(-0.4, 0.4) * s, rnd(-0.3, 0.3), rnd(1.5, 2.6), rnd(-0.3, 0.3), v, v * 0.95, v * 0.9, rnd(1.2, 2.2), -0.4, 0.3 * s, 0.9 * s); }
    if (hpf < 0.35 && Math.random() < 0.1) sparks(cx + rnd(-0.6, 0.6) * s, cy - 0.4 * s, cz + rnd(-0.6, 0.6) * s, 5, 5, [1, 0.75, 0.35]);
    if (hpf < 0.2) { fxFire(cx, cy - 0.3 * s, cz, 2, 0.35 * s, 0.9 * Math.sqrt(s)); if (Math.random() < 0.3) emit(1, cx, cy + 0.6 * s, cz, rnd(-0.2, 0.2), rnd(2, 3), rnd(-0.2, 0.2), 0.07, 0.065, 0.06, rnd(1.8, 2.6), -0.6, 0.4 * s, 1.3 * s); }
    for (const side of ['la', 'ra']) { if (side === 'la' ? !lostA : !lostB) continue; M.arms[side].getWorldPosition(FXV2); stump(FXV2.x, FXV2.y + 0.3 * s, FXV2.z, s); }
    if (lostL) { M.root.getWorldPosition(FXV2); stump(FXV2.x, FXV2.y + 0.9 * s, FXV2.z, s); }
  }
}
function stump(x, y, z, s) {
  emit(2, x + rnd(-0.15, 0.15) * s, y, z + rnd(-0.15, 0.15) * s, 0, 0.15, 0, 1, 0.42, 0.12, rnd(0.18, 0.26), 0, 0.42 * s, 0.32 * s); // hot metal glow
  if (Math.random() < 0.18) emit(0, x, y, z, rnd(-1.5, 1.5), rnd(0, 2), rnd(-1.5, 1.5), 1, 0.7, 0.3, rnd(0.3, 0.6), 22);
  if (Math.random() < 0.22) emit(1, x, y + 0.2, z, rnd(-0.2, 0.2), rnd(1, 1.8), rnd(-0.2, 0.2), 0.2, 0.19, 0.18, rnd(0.9, 1.5), -0.3, 0.2 * s, 0.7 * s);
}
// ---------- what moving mechs kick up: footfalls (a puff, or a stomp with dust and a shake for the big ones), tread dirt, a hard landing, a legless crawl's scrape.
// Read from the walk's events (M.an.ev, see animMech). Nothing past 90 m
function mechSteps(V, M, s) {
  const A = M.an; if (!A || !A.ev || !R.cam) return; const cp = R.cam.position, d = Math.hypot(V.x - cp.x, V.z - cp.z); if (d > 90) return;
  const gy = V.y;
  if (A.ev & 1) {
    if (s > 1.6) { dust(A.fpx, A.fpz, 10, 1.4 * s / 2); for (let i = 0; i < 8; i++) { const a = rnd(6.283), sp = rnd(3, 6); emit(1, A.fpx, gy + 0.3, A.fpz, Math.cos(a) * sp, rnd(0.2, 0.8), Math.sin(a) * sp, 0.44, 0.36, 0.28, rnd(0.6, 1.1), 0, 0.5, 1.4); } sfxAt('step', A.fpx, A.fpz, 1.5); FX.shake = Math.max(FX.shake, 0.45 / (1 + d / 20)); }
    else if (s > 0.9) { emit(1, A.fpx, gy + 0.2, A.fpz, rnd(-0.8, 0.8), rnd(0.4, 1), rnd(-0.8, 0.8), 0.45, 0.37, 0.29, rnd(0.5, 0.9), -0.3, 0.4 * s, 1.1 * s); if (d < 26 && Math.random() < 0.5) sfxAt('step', A.fpx, A.fpz, 0.3); }
    else if (Math.random() < 0.6) emit(1, A.fpx, gy + 0.15, A.fpz, rnd(-0.5, 0.5), rnd(0.3, 0.8), rnd(-0.5, 0.5), 0.45, 0.37, 0.29, rnd(0.4, 0.7), -0.3, 0.3, 0.8);
  }
  if (A.ev & 4) { const y = M.root.rotation.y, c = Math.cos(y), sn = Math.sin(y); for (const sx of [-1, 1]) { const lx = sx * 1.0 * s, lz = 1.5 * s; emit(1, V.x + lx * c + lz * sn, gy + 0.3, V.z - lx * sn + lz * c, rnd(-0.6, 0.6), rnd(0.5, 1.4), rnd(-0.6, 0.6), 0.45, 0.37, 0.29, rnd(0.6, 1.1), -0.3, 0.5 * s, 1.3 * s); } if (s > 2) { if (Math.random() < 0.5) sfxAt('tread', V.x, V.z, 1.2); FX.shake = Math.max(FX.shake, 0.22 / (1 + d / 18)); } }
  if (A.ev & 2) { shockRing(V.x, gy, V.z, 3.5 * s); for (let i = 0; i < 12; i++) { const a = rnd(6.283), sp = rnd(4, 9) * Math.sqrt(s); emit(1, V.x + Math.cos(a) * s, gy + 0.3, V.z + Math.sin(a) * s, Math.cos(a) * sp, rnd(0.3, 1.2), Math.sin(a) * sp, 0.44, 0.36, 0.28, rnd(0.7, 1.3), 0, 0.6 * s, 1.6 * s); } sparks(V.x, gy + 0.4, V.z, 8, 6); }
  if (A.ev & 8) { dust(A.fpx, A.fpz, 2, 0.6 * s); if (Math.random() < 0.5) sparks(A.fpx, gy + 0.3, A.fpz, 4, 3); }
}
// dropping in from the sky: retro thrusters burn under the feet, brighter as the ground comes up, and a streak marks the way down when it is first seen
function dropFx(E, dt) {
  const M = E.M, A = M.an; if (!A || M.drone || !R.cam) return; if (!(A.vy < -5)) return;
  if (!E.dropT) { E.dropT = 1; tracer(E.x, E.y + 70, E.z, E.x, E.y + 4 * E.s, E.z, 0xffb070, 0.35 * E.s, 0.45); }
  const s = E.s, y = M.root.rotation.y, c = Math.cos(y), sn = Math.sin(y), n = QCUR === 'low' ? 1 : 2;
  for (const sx of [-1, 1]) { const lx = sx * 0.8 * s, x = E.x + lx * c, z = E.z - lx * sn; for (let i = 0; i < n; i++) emit(2, x + rnd(-0.2, 0.2) * s, E.y + 0.3 * s, z + rnd(-0.2, 0.2) * s, rnd(-1, 1), rnd(-14, -8), rnd(-1, 1), 1, rnd(0.5, 0.75), 0.25, rnd(0.15, 0.3), 0, 1.1 * s, 0.3 * s); }
  if (Math.random() < 0.25) flash(E.x, E.y, E.z, 3 * s, 0.08, 0xff9a40);
}
// a shot lands. What it hits decides the burst: metal throws hot sparks, dirt a puff and clods, glass glittering shards, stone grey grit, wood splinters
function impact(x, y, z, kind, big) {
  const k = big ? 2 : 1;
  if (kind === 'metal') { sparks(x, y, z, 6 * k, 7 + k, [1, 0.72, 0.36]); emit(0, x, y, z, 0, 0, 0, 1, 0.9, 0.7, 0.06, 0, 2.4 * k, 0.6); }
  else if (kind === 'glass') { for (let i = 0; i < 10 * k; i++) emit(0, x, y, z, rnd(-4, 4), rnd(0, 5), rnd(-4, 4), 0.7, 0.95, 1, rnd(0.3, 0.8), 30, 0.7, 0.5); sparks(x, y, z, 2, 4, [0.9, 1, 1]); }
  else if (kind === 'wood') { for (let i = 0; i < 4 * k; i++) emit(1, x, y, z, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), 0.42, 0.3, 0.17, rnd(0.4, 0.7), 22, 0.16, 0.12); emit(1, x, y, z, 0, 0.6, 0, 0.5, 0.42, 0.32, 0.6, -0.4, 0.3, 0.9); }
  else if (kind === 'dirt') { for (let i = 0; i < 2 * k; i++) emit(1, x + rnd(-0.2, 0.2), y + 0.1, z + rnd(-0.2, 0.2), rnd(-1.2, 1.2), rnd(1.5, 3.2), rnd(-1.2, 1.2), 0.44, 0.35, 0.26, rnd(0.6, 1), 3, 0.3 * k, 1 * k); for (let i = 0; i < 4 * k; i++) emit(1, x, y + 0.1, z, rnd(-2.5, 2.5), rnd(3, 6), rnd(-2.5, 2.5), 0.22, 0.17, 0.12, rnd(0.4, 0.7), 24, 0.14, 0.11); }
  else { for (let i = 0; i < 3 * k; i++) emit(1, x, y, z, rnd(-1.5, 1.5), rnd(0.5, 2.5), rnd(-1.5, 1.5), 0.56, 0.54, 0.5, rnd(0.5, 0.9), 6, 0.25 * k, 0.9 * k); sparks(x, y, z, 2 * k, 5, [0.9, 0.8, 0.6]); }
}
// the surface a ray hit: the breakable walls and glass know their kind, props theirs, the ground is dirt, the rest metal or stone by its material
function surfKind(r) {
  const wid = typeof wkPick === 'function' ? wkPick(r) : undefined; if (wid !== undefined) { const k = WK.all[wid].k; return k === 'glass' ? 'glass' : k === 'wall' ? 'stone' : 'metal'; }
  for (let o = r.object; o; o = o.parent) if (o.userData.pid !== undefined) { const P = G.pv.get(o.userData.pid); return P && P.type === 'crate' ? 'wood' : P && P.type === 'pillar' ? 'stone' : 'metal'; }
  if (r.face && Math.abs(r.face.normal.y) > 0.7 && r.point.y < 0.6) return 'dirt';
  const m = r.object.material; return m && m.metalness > 0.45 ? 'metal' : 'stone';
}
// ---------- deaths: a walker buckles and topples, treads and hover skids slump, a drone spins down trailing smoke; it burns a beat, then blows,
// and the wreck it leaves (hidden till then) drops into place. A torn-off arm jerks, bursts and flies off trailing smoke, and the mech staggers
function mechDeath(E) {
  const M = E.M; if (!M || !M.root.parent) return; const D = FX.dead || (FX.dead = []), A = M.an || (M.an = animState());
  let fx = A.fl > 0.05 ? A.fx : rnd(-0.5, 0.5), fz = A.fl > 0.05 ? A.fz : rnd(0.4, 1); const L = Math.hypot(fx, fz) || 1; fx /= L; fz /= L;
  if (M.el) { for (const r of M.el.rings) r.visible = false; for (const k of ['halo', 'aura', 'shield', 'vh']) if (M.el[k]) M.el[k].visible = false; }
  M.root.rotation.order = 'YXZ'; A.k.la = A.k.ra = 0;
  const kind = M.drone ? 'fly' : M.crawl || M.cfg.legs === 'tread' || M.cfg.legs === 'hover' ? 'slump' : 'fall';
  D.push({ M, x: E.x, y: E.y, z: E.z, s: E.s, t: 0, boom: E.type === 'boss' ? 1.7 : kind === 'fly' ? 1.4 : 1.05, fx, fz, kind, vy: 0, hit: 0, wk: null, boss: E.type === 'boss' });
  if (D.length > 8) corpseBoom(D[0]);
  M.core.getWorldPosition(FXV); sparks(FXV.x, FXV.y, FXV.z, 18, 9); flash(FXV.x, FXV.y, FXV.z, 3 * E.s, 0.18, 0xff7030); sfxAt('smash', E.x, E.z, 1);
}
function corpseUpdate(dt) {
  const D = FX.dead; if (!D) return;
  for (let i = D.length - 1; i >= 0; i--) {
    const c = D[i], M = c.M, r = M.root, u = c.t += dt, s = c.s; M.an.dying = Math.min(1, u * 2.5);
    if (c.kind === 'fall') { const th = Math.min(1.4, 0.25 * u + 2.6 * u * u); r.rotation.x = th * c.fz; r.rotation.z = -th * c.fx; r.position.y = c.y - Math.min(0.5, u * 0.5) * s; if (th >= 1.4 && !c.hit) { c.hit = 1; const hx = c.x + c.fx * 3.5 * s, hz = c.z + c.fz * 3.5 * s; dust(hx, hz, 14, 1.5 * s); shockRing(hx, c.y, hz, 4 * s); sfxAt('smash', hx, hz, 1.3); FX.shake = Math.max(FX.shake, 0.35 * s / (1 + (G.me ? Math.hypot(hx - G.me.x, hz - G.me.z) : 99) / 20)); } }
    else if (c.kind === 'slump') { const k = smooth01(u / 0.6); r.rotation.x = 0.22 * k * c.fz; r.rotation.z = -0.18 * k * c.fx; r.position.y = c.y - 0.35 * k * s; if (k >= 1 && !c.hit) { c.hit = 1; dust(c.x, c.z, 10, 1.4 * s); } }
    else { c.vy -= 26 * dt; c.y += c.vy * dt; r.position.y = c.y; r.rotation.x += dt * 2; const gy = groundAt(c.x, c.z, c.y + 1); if (c.y < gy + 0.4) c.t = Math.max(c.t, c.boom); }
    animMech(M, dt, 0, G.t);
    if (Math.random() < 0.6) { M.core.getWorldPosition(FXV); emit(1, FXV.x, FXV.y + 0.5 * s, FXV.z, rnd(-0.3, 0.3), rnd(1.5, 2.5), rnd(-0.3, 0.3), 0.1, 0.095, 0.09, rnd(1.2, 2), -0.5, 0.4 * s, 1.4 * s); if (Math.random() < 0.35) fxFire(FXV.x, FXV.y, FXV.z, 1, 0.3 * s, 0.8 * Math.sqrt(s)); if (Math.random() < 0.15) sparks(FXV.x, FXV.y, FXV.z, 5, 5); }
    if (c.boss && u > 0.6 && !c.b1) { c.b1 = 1; M.core.getWorldPosition(FXV); explosion(FXV.x + rnd(-2, 2), FXV.y, FXV.z + rnd(-2, 2), 1); }
    if (c.t >= c.boom) corpseBoom(c);
  }
}
function corpseBoom(c) {
  const D = FX.dead, i = D.indexOf(c); if (i < 0) return; D.splice(i, 1); const M = c.M, s = c.s;
  M.core.getWorldPosition(FXV); explosion(FXV.x, FXV.y, FXV.z, s * 1.1); for (let k = 0; k < 4; k++) debris(FXV.x, FXV.y + s, FXV.z, 0x333333, s);
  disposeMech(M);
  if (c.wk && c.wk.m) { c.wk.m.visible = true; c.wk.settle = 1; }
}
// the wreck left by a death drops the last bit into place and rocks to rest (game.js calls this after placing a prop)
function wreckSettle(P, dt) { if (!(P.settle > 0)) return; P.settle = Math.max(0, P.settle - dt * 2.4); const k = P.settle * P.settle; P.m.position.y += k * 1.8; P.m.rotation.z += Math.sin(P.settle * 14) * 0.12 * P.settle; if (!P.settle) dust(P.x, P.z, 8, 1.6); }
// a dying mech near a wreck that just turned up: hide the wreck until the mech blows
function corpseWreck(P) { if (!FX.dead || P.type !== 'wreck') return; const c = FX.dead.find(c => !c.wk && Math.hypot(c.x - P.x, c.z - P.z) < 3.5); if (c) { c.wk = P; P.m.visible = false; } }
function limbFx(E, side, p, c) {
  mechStagger(E.M, side); sparks(p.x, p.y, p.z, 40, 13); emit(0, p.x, p.y, p.z, 0, 0, 0, 1, 0.85, 0.5, 0.1, 0, 4 * E.s, 1); flash(p.x, p.y, p.z, 4, 0.15, 0xffa040); smoke(p.x, p.y, p.z, 4, 1.5, 0.2, 1.5);
  const d = FX.debris[FX.debris.length - 1]; if (d && d.m === c) { d.smoke = 3; d.burn = 1.2; d.rx = rnd(-16, 16); d.rz = rnd(-16, 16); }
}
// ---------- first person: hot barrels, venting steam, the rail's ready glow, the rocket pod's reload flicker, the hammer's arc ----------
function fpFx(dt) {
  const me = G.me; if (!me || !G.fpArms) return; const C = PARTS.core[me.core], hk = clamp(me.heat / (C ? C.heatCap : 100), 0, 1);
  if (MAT.vheat) MAT.vheat.userData.u.value = lerp(MAT.vheat.userData.u.value, me.od > 0 ? 0 : hk, Math.min(1, dt * 6));
  const venting = me.lock > 0 && !me.down;
  for (const side of ['la', 'ra']) {
    const a = G.fpArms[side], id = me[side]; if (!a || !id || !a.userData.base || me.hp[side] <= 0) continue; const P = PARTS.arm[id], U = a.userData, sx = side === 'la' ? 1 : -1;
    if ((venting || hk > 0.8) && Math.random() < (venting ? 0.9 : 0.25)) { FXV.set(sx * 0.5, 0.45, -0.6); a.localToWorld(FXV); FXV2.set(sx * 0.6, 1, 0.1).transformDirection(a.matrixWorld); const sp = rnd(2, 4); emit(1, FXV.x, FXV.y, FXV.z, FXV2.x * sp + me.vx, FXV2.y * sp, FXV2.z * sp + me.vz, 0.78, 0.8, 0.82, rnd(0.3, 0.55), -1, 0.12, 0.7); }
    let g = 0, flick = false;
    if (id === 'rail') { const f = 1 - clamp(me.cd[side] / P.rate, 0, 1); g = f < 1 ? f * 0.55 : 0.6 + Math.sin(G.t * 6) * 0.08; }
    else if (id === 'rockets' && me.cd[side] > 0.05) { g = Math.random() < 0.5 ? 0.35 : 0.1; flick = true; }
    let gs = U.gsp; if (g > 0 && !gs) { gs = U.gsp = halo(P.col, 1, 0.8); gs.raycast = () => { }; gs.renderOrder = 3; gs.position.set(0, id === 'rail' ? 0.1 : 0, id === 'rail' ? -2.85 : -1.0); a.add(gs); }
    if (gs) { gs.visible = g > 0.02; gs.scale.setScalar((flick ? 1.4 : 0.8) * g + 0.1); }
    // the hammer's head leaves a streak of hot sparks along its swing
    if (id === 'hammer' && U.swing > 0.05 && U.swing < 0.75) { FXV.set(0, 0, -2.9); a.localToWorld(FXV); if (U.hp) { for (let i = 0; i < 4; i++) { const f = i / 4; emit(0, lerp(U.hp.x, FXV.x, f), lerp(U.hp.y, FXV.y, f), lerp(U.hp.z, FXV.z, f), me.vx, me.vy, me.vz, 1, 0.75, 0.4, 0.14, 0, 1.6, 0.3); } } else U.hp = new THREE.Vector3(); U.hp.copy(FXV); } else if (U.hp) U.hp = null;
  }
}
// ---------- time of day and weather: picked from the match seed so every client agrees, or forced by the host (start message field tod) ----------
const TOD = {
  dusk: { lk: 1, wind: 2.2, mote: [1, 0.66, 0.38], ms: 0.09, add: 1, shaft: 0.55, lamp: 1, plume: [0.13, 0.09, 0.08], dirt: 0.5 },
  night: { lk: 0.42, sky: [[0, '#04060d'], [0.38, '#0b1224'], [0.54, '#1a2440'], [0.61, '#2b3150'], [0.68, '#10131b'], [1, '#07080b']], fog: [0x171d2e, 40, 215], hemi: [0x7084b8, 0x1e1814, 0.8], sun: [0x9ab4ff, 0.8], rim: [0x5a7aff, 0.65], wind: 1.2, mote: [0.5, 0.6, 0.85], ms: 0.08, add: 1, shaft: 1.25, lamp: 1.7, plume: [0.07, 0.075, 0.09], dirt: 0.42 },
  storm: { lk: 0.95, sky: [[0, '#5e4630'], [0.4, '#8c6a46'], [0.56, '#b08658'], [0.66, '#94704a'], [1, '#3a2c20']], fog: [0x9c7a54, 16, 135], hemi: [0xe6d0b0, 0x5a4028, 1.1], sun: [0xffcc96, 0.95], rim: [0xc0a080, 0.3], wind: 11, mote: [0.5, 0.39, 0.26], ms: 0.32, add: 0, shaft: 0.7, lamp: 1.25, plume: null, dirt: 0.85, streak: 1 },
  morning: { lk: 1.05, sky: [[0, '#56626f'], [0.42, '#86909c'], [0.56, '#aeb3b8'], [0.64, '#9e9a94'], [0.7, '#5c5854'], [1, '#2a2826']], fog: [0x8b9198, 45, 235], hemi: [0xc8d2e0, 0x4a4440, 1.15], sun: [0xfff0dc, 1.2], rim: [0x9ab0d0, 0.35], wind: 3.2, mote: [0.75, 0.75, 0.78], ms: 0.08, add: 1, shaft: 0.3, lamp: 0.7, plume: [0.2, 0.2, 0.21], dirt: 0.5 }
};
const TODS = ['dusk', 'dusk', 'night', 'storm', 'morning'];
function todPick(seed) { const q = (typeof QS !== 'undefined' && QS.get('tod')) || CFG.tod; if (TOD[q]) return q; return TODS[((seed >>> 0) % 9973) % TODS.length]; }
function skyTex(stops) { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 256); for (const [o, col] of stops) g.addColorStop(o, col); x.fillStyle = g; x.fillRect(0, 0, 4, 256); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }
// a map may change a weather for itself (MAP.tod: its own sky, fog and light)
function todOf(tod) { const o = MAP.tod && MAP.tod[tod]; return o ? Object.assign({}, TOD[tod], o) : TOD[tod]; }
function fxSky(tod, r) {
  const T = todOf(tod), S = R.scene; FX.tod = tod; FX.sys[1].lk = T.lk; const a = r() * 6.28; FX.wind = [Math.cos(a) * T.wind, Math.sin(a) * T.wind];
  if (T.sky) { if (S.background && S.background.isTexture) S.background.dispose(); S.background = skyTex(T.sky); if (S.fog) { S.fog.color.setHex(T.fog[0]); S.fog.near = T.fog[1]; S.fog.far = T.fog[2]; } }
  S.traverse(o => { if (!T.sky) return; if (o.isHemisphereLight) { o.color.setHex(T.hemi[0]); o.groundColor.setHex(T.hemi[1]); o.intensity = T.hemi[2]; } else if (o.isDirectionalLight) { const k = o === R.sun ? T.sun : T.rim; o.color.setHex(k[0]); o.intensity = k[1]; } });
  // in the dust storm far glows skip the fog, so enemy visors and vents still read through it
  const nf = tod !== 'storm', ms = [vMat(false), ...Object.values(HALO)]; for (const m of ms) if (m.fog !== nf) { m.fog = nf; m.needsUpdate = true; }
}
// cheap light shafts: one merged additive mesh, faint cones under the lamps and a heat column over the molten pit
const SHAFT_VS = 'attribute vec3 tint; varying vec2 vUv; varying vec3 vT; varying float vF; void main() { vUv = uv; vT = tint; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))) * (1.0 - smoothstep(50.0, 160.0, -mv.z)); gl_Position = projectionMatrix * mv; }';
const SHAFT_FS = 'uniform float op; varying vec2 vUv; varying vec3 vT; varying float vF; void main() { float a = vF * vF * vUv.y * vUv.y * op; gl_FragColor = vec4(vT * a, 1.0); }';
function shaftMesh(list, op) {
  let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), tint = new Float32Array(nv * 3), idx = new Uint16Array(ni); let vo = 0, io = 0;
  for (const [g, mx, t, flip] of list) { g.applyMatrix4(mx); const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const j = (vo + i) * 3; pos[j] = P.getX(i); pos[j + 1] = P.getY(i); pos[j + 2] = P.getZ(i); nor[j] = N.getX(i); nor[j + 1] = N.getY(i); nor[j + 2] = N.getZ(i); tint[j] = t[0]; tint[j + 1] = t[1]; tint[j + 2] = t[2]; uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = flip ? 1 - U.getY(i) : U.getY(i); } for (let i = 0; i < g.index.count; i++) idx[io++] = g.index.getX(i) + vo; vo += P.count; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { op: { value: op } }, vertexShader: SHAFT_VS, fragmentShader: SHAFT_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.frustumCulled = false; return m;
}
function fxWorld(m) {
  const tod = m.tod && TOD[m.tod] ? m.tod : todPick(m.seed | 0), T = todOf(tod), r = mulberry((m.seed | 0) ^ 0x5f3a1); fxSky(tod, r); const S = R.scene;
  // lamps (the map's builder lists them in LAMPS: the post's halo, its light, its floor pool): brighter at night, one with a failing ballast
  FX.lamps = []; const lamps = LAMPS.map(e => Object.assign({}, e)), bad = lamps[r() * lamps.length | 0];
  for (const e of lamps) { e.h.scale.setScalar(7 * (T.lamp > 1 ? 1.3 : 1)); if (e.l) { e.l.intensity = e.li = 1.1 * T.lamp; e.l.distance = 30 * (T.lamp > 1 ? 1.25 : 1); } if (e.p) { e.p.material.opacity = e.po = Math.min(0.6, 0.35 * T.lamp); } }
  if (bad) { bad.h.material = bad.h.material.clone(); bad.ho = bad.h.material.opacity; bad.t = 2; bad.off = 0; FX.lamps.push(bad); }
  // light shafts
  const list = []; for (const e of lamps) list.push([new THREE.CylinderGeometry(0.35, 5.2, 9.6, 14, 1, true), FXM.makeTranslation(e.x, 4.8, e.z).clone(), e.tint || [2.6, 1.85, 1.1], 0]);
  if (typeof HZ !== 'undefined' && HZ.pit && HZ.pit.look !== 'blast') for (const [px, pz, pw, pd] of HZ.pit.rs) list.push([new THREE.CylinderGeometry(1.2, 1, 13, 18, 1, true), new THREE.Matrix4().compose(FXV.set(px, 6.5, pz), FXQT.identity(), FXS.set(pw * 0.48, 1, pd * 0.5)), [1.2, 0.48, 0.14], 1]); // (a thruster's strip has no column of hot air over it until it fires)
  if (list.length) { FX.shaft = shaftMesh(list, 0.3 * T.shaft); S.add(FX.shaft); }
  // drifting motes (dust, pollen-bright specks, storm grit) in a box that follows the camera
  const n = Math.round(FXQ[QCUR].amb * (tod === 'storm' ? 1.7 : 1)), mg = new THREE.BufferGeometry(), mp = new Float32Array(n * 3), mc = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { mp[i * 3] = rnd(-30, 30); mp[i * 3 + 1] = rnd(0.3, 14); mp[i * 3 + 2] = rnd(-30, 30); const b = rnd(0.35, 1) * (T.add ? 0.32 : 1); mc[i * 3] = T.mote[0] * b; mc[i * 3 + 1] = T.mote[1] * b; mc[i * 3 + 2] = T.mote[2] * b; ph[i] = rnd(6.28); }
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('color', new THREE.BufferAttribute(mc, 3));
  const mm = new THREE.Points(mg, new THREE.PointsMaterial({ size: T.ms, map: dotTex(), vertexColors: true, transparent: true, depthWrite: false, opacity: T.add ? 1 : 0.55, blending: T.add ? THREE.AdditiveBlending : THREE.NormalBlending })); mm.frustumCulled = false; S.add(mm); FX.motes = { m: mm, p: mp, ph, n, ox: 0, oz: 0 };
  // wind-blown paper and scrap
  const pn = Math.round(FXQ[QCUR].pap * (tod === 'storm' ? 1.6 : 1)), pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.38), mat(0xffffff, { side: THREE.DoubleSide, roughness: 1, metalness: 0 }), pn); pm.frustumCulled = false; pm.castShadow = false;
  FX.paper = { m: pm, o: [] }; for (let i = 0; i < pn; i++) { pm.setColorAt(i, FXC.setHex(pick([0xcfc6b0, 0xb9ae94, 0x8a6a4a, 0x6a5a50, 0xd8d2c4]))); FX.paper.o.push({ x: rnd(-32, 32), z: rnd(-32, 32), y: 0.1, ph: rnd(6.28), k: rnd(0.5, 1.2), rx: rnd(6), ry: rnd(6), gy: 0 }); } S.add(pm);
  // distant smoke plumes beyond the yard (none in the storm: the dust hides the horizon)
  FX.plumes = []; if (T.plume) for (let i = 0; i < 3; i++) { const a = r() * 6.28, d = 150 + r() * 25; FX.plumes.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, a: r() }); }
  FX.craneT = 3; FX.cdt = 0; FX.ember = 0; FX.amb = T; ckInit(T);
}
function fxAmb(dt) {
  const cp = R.cam && R.cam.position; if (!cp || !FX.motes) return; const wx = FX.wind[0], wz = FX.wind[1], t = G.t;
  // motes wrap around the camera
  const M = FX.motes, p = M.p; for (let i = 0; i < M.n; i++) { const j = i * 3, w = Math.sin(t * 0.7 + M.ph[i]); p[j] += (wx * 0.6 + w * 0.4) * dt; p[j + 1] += Math.cos(t * 0.5 + M.ph[i]) * 0.15 * dt; p[j + 2] += (wz * 0.6 + Math.cos(t * 0.6 + M.ph[i]) * 0.4) * dt; if (p[j] - cp.x > 30) p[j] -= 60; else if (p[j] - cp.x < -30) p[j] += 60; if (p[j + 2] - cp.z > 30) p[j + 2] -= 60; else if (p[j + 2] - cp.z < -30) p[j + 2] += 60; if (p[j + 1] < 0.2) p[j + 1] = 14; else if (p[j + 1] > 14.5) p[j + 1] = 0.3; }
  M.m.geometry.attributes.position.needsUpdate = true;
  // paper skitters with the wind, lifts in gusts and settles
  const Pp = FX.paper, ws = Math.hypot(wx, wz) || 1; for (let i = 0; i < Pp.o.length; i++) { const o = Pp.o[i], gust = Math.max(0, Math.sin(t * 0.9 + o.ph)) ** 3, sp = (0.35 + gust * 1.4) * o.k; o.x += wx * sp * dt; o.z += wz * sp * dt; if (o.x - cp.x > 32) o.x -= 64; else if (o.x - cp.x < -32) o.x += 64; if (o.z - cp.z > 32) o.z -= 64; else if (o.z - cp.z < -32) o.z += 64; if ((i + (FX.frame | 0)) % 6 === 0) o.gy = groundAt(o.x, o.z, 30); const air = gust * (0.6 + ws * 0.12) * o.k; o.y = o.gy + 0.04 + air; o.rx += (air > 0.05 ? 7 : 0.4) * dt * o.k; o.ry += (air > 0.05 ? 4 : 0.2) * dt; FXE.set(air > 0.05 ? o.rx : -Math.PI / 2 + Math.sin(o.rx) * 0.15, o.ry, 0); FXQT.setFromEuler(FXE); FXM.compose(FXV.set(o.x, o.y, o.z), FXQT, FXS.set(1, 1, 1)); Pp.m.setMatrixAt(i, FXM); }
  Pp.m.instanceMatrix.needsUpdate = true; FX.frame = (FX.frame | 0) + 1;
  // plumes
  for (const pl of FX.plumes) { pl.a += dt; if (pl.a > 0.4) { pl.a = 0; const c = FX.amb.plume, v = rnd(0.85, 1.15); emit(3, pl.x + rnd(-3, 3), rnd(0, 6), pl.z + rnd(-3, 3), rnd(-0.6, 0.6), rnd(2.2, 3.2), rnd(-0.6, 0.6), c[0] * v, c[1] * v, c[2] * v, rnd(12, 16), 0, 0.3, 1.35); } }
  // embers lift off the molten pit and ride the wind
  if (typeof HZ !== 'undefined' && HZ.pit) { const bl = HZ.pit.look === 'blast'; FX.ember += dt * 6 * Math.min(3, HZ.pit.rs.length); while (FX.ember > 1) { FX.ember--; const [px, pz, pw, pd] = pitRect(); emit(0, px + rnd(-pw / 2, pw / 2), 0.6, pz + rnd(-pd / 2, pd / 2), wx * 0.3 + rnd(-0.4, 0.4), rnd(1.5, 3.2), wz * 0.3 + rnd(-0.4, 0.4), bl ? 0.5 : 1, bl ? rnd(0.75, 0.9) : rnd(0.35, 0.55), bl ? 1 : 0.08, rnd(2.5, 4.5), -0.25); } }
  // the crane's trolley grinds out sparks now and then
  FX.craneT -= dt; if (FX.craneT <= 0 && typeof HZ !== 'undefined' && HZ.V && HZ.V.trolley) { FX.craneT = rnd(2.5, 6); HZ.V.trolley.getWorldPosition(FXV); if (FXV.distanceTo(cp) < 130) for (let i = 0; i < 14; i++) emit(0, FXV.x + rnd(-0.8, 0.8), FXV.y - 0.4, FXV.z + rnd(-0.8, 0.8), rnd(-3, 3), rnd(-1, 2), rnd(-3, 3), 1, rnd(0.6, 0.85), 0.35, rnd(0.6, 1.3), 22); }
  // a failing lamp: steady, then a burst of flicker with a spit of sparks
  for (const e of FX.lamps) { e.t -= dt; if (e.t <= 0) { if (e.bad) { e.bad = 0; e.t = rnd(3, 8); } else { e.bad = 1; e.t = rnd(0.5, 1.4); for (let i = 0; i < 6; i++) emit(0, e.x, 9.8, e.z, rnd(-2, 2), rnd(-1, 1), rnd(-2, 2), 1, 0.85, 0.55, rnd(0.4, 0.8), 22); } } const on = !e.bad || Math.sin(t * 41) + Math.sin(t * 27.3) < 0.6 ? 1 : 0.12; if (on !== e.on) { e.on = on; e.h.material.opacity = e.ho * on; if (e.l) e.l.intensity = e.li * on; if (e.p) e.p.material.opacity = e.po * on; } }
}
// pooled things that run on their own clock: flare cards, muzzle stars, rings, scorches, smoke columns, casings
function fxPoolsUpdate(dt) {
  if (!FX.flares) return;
  for (const s of FX.flares) { if (s.t <= 0) { s.visible = false; continue; } s.t -= dt; const f = Math.max(0, s.t / s.max); s.scale.setScalar(s.sz * (1.15 - f * 0.4)); s.material.color.setRGB(1, 0.86, 0.66).multiplyScalar(5 * f); if (s.t <= 0) s.visible = false; }
  for (const s of FX.stars) { if (s.t <= 0) { s.visible = false; continue; } s.t -= dt; if (s.t <= 0) s.visible = false; }
  for (const m of FX.rings) { if (m.t <= 0) { m.visible = false; continue; } m.t -= dt; const f = 1 - Math.max(0, m.t / m.max), e = 1 - (1 - f) ** 3; m.scale.setScalar(Math.max(0.01, m.r * e)); m.material.opacity = (1 - f) ** 1.5; m.material.color.setRGB(1, 0.78, 0.55).multiplyScalar(1.35); if (m.t <= 0) m.visible = false; }
  const S = FX.sc; if (S.on) { let any = false; for (let i = 0; i < S.a.length; i++) { const o = S.a[i]; if (o.t <= 0) continue; o.t -= dt; any = true; const a = Math.min(1, o.t / 8, (o.max - o.t) * 6); S.m.setColorAt(i, FXC.setRGB(0.85 * a, 0.88 * a, 0.92 * a)); if (o.t <= 0) { FXM.makeScale(0, 0, 0); S.m.setMatrixAt(i, FXM); S.m.instanceMatrix.needsUpdate = true; } } S.m.instanceColor.needsUpdate = true; S.on = any; } S.m.visible = S.on;
  for (let i = FX.cols.length - 1; i >= 0; i--) { const c = FX.cols[i]; c.t -= dt; if (c.t <= 0) { FX.cols.splice(i, 1); continue; } const f = c.t / c.max; c.a += dt * 9 * f * FXQ[QCUR].dmg; while (c.a > 1) { c.a--; const v = rnd(0.09, 0.16); emit(1, c.x + rnd(-0.7, 0.7) * c.k, c.y + 0.4, c.z + rnd(-0.7, 0.7) * c.k, rnd(-0.4, 0.4), rnd(2.2, 3.6), rnd(-0.4, 0.4), v, v * 0.95, v * 0.9, rnd(3.5, 5), -0.15, 0.6 * c.k, 2.3 * c.k); if (f > 0.75) fxFire(c.x, c.y + 0.2, c.z, 1, 0.6 * c.k, 1.2 * c.k); } }
  const C = FX.cas; if (C.on) { let any = false; for (let i = 0; i < C.o.length; i++) { const o = C.o[i]; if (o.t <= 0) continue; o.t -= dt; any = true; o.v.y -= 26 * dt; o.p.addScaledVector(o.v, dt); const gy = groundAt(o.p.x, o.p.z, o.p.y + 0.3) + 0.05; if (o.p.y < gy) { o.p.y = gy; o.v.y *= -0.35; o.v.x *= 0.5; o.v.z *= 0.5; o.w *= 0.5; } o.r.x += o.w * dt; o.r.y += o.w * 0.6 * dt; FXQT.setFromEuler(o.r); const k = o.t <= 0 ? 0 : Math.min(1, o.t / 0.3); FXM.compose(o.p, FXQT, FXS.set(k, k, k)); C.m.setMatrixAt(i, FXM); } C.m.instanceMatrix.needsUpdate = true; C.on = any; } C.m.visible = C.on;
}
// ---------- cockpit glass: grime and a faint reflection, heat haze at the edges, storm grit streaking past, the displays flickering when the core is failing ----------
const CK = {};
function ckInit(T) {
  const hud = $('hud'); if (!hud) return;
  if (!CK.dirt) {
    const st = document.createElement('style'); st.textContent = '#ckdirt,#ckhaze,#ckstreak,#ckscan{position:absolute;pointer-events:none}#ckdirt{inset:0;width:100%;height:100%}#ckhaze{inset:-4%;opacity:0;background:radial-gradient(ellipse at 50% 46%,#0000 50%,rgba(255,150,70,.14) 72%,rgba(255,100,40,.4));animation:ckw 1.7s ease-in-out infinite alternate}@keyframes ckw{to{transform:scale(1.04) translateY(-.8%)}}#ckstreak{inset:-50%;display:none;opacity:.55;animation:cks .55s linear infinite}@keyframes cks{to{transform:translate(-400px,200px)}}#ckscan{left:0;right:0;top:0;height:14%;opacity:0;background:linear-gradient(#0000,rgba(150,235,255,.08) 40%,rgba(230,250,255,.16) 50%,#0000);animation:ckr 2.4s linear infinite}@keyframes ckr{from{transform:translateY(-100%)}to{transform:translateY(720%)}}';
    document.head.appendChild(st); const ref = $('tags');
    const mk = (tag, id) => { const e = document.createElement(tag); e.id = id; hud.insertBefore(e, ref); return e; };
    CK.dirt = mk('canvas', 'ckdirt'); CK.haze = mk('div', 'ckhaze'); CK.streak = mk('div', 'ckstreak'); CK.scan = mk('div', 'ckscan'); CK.els = [CK.dirt, CK.haze, CK.streak, CK.scan];
    const c = CK.dirt; c.width = 1280; c.height = 800; const x = c.getContext('2d'), r = mulberry(4242);
    // reflection: two soft diagonal bands
    for (const [o, w, a] of [[0.18, 160, 0.035], [0.3, 60, 0.025]]) { x.save(); x.translate(1280 * o, 0); x.rotate(0.5); const g = x.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(220,235,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w, -400, w * 2, 2000); x.restore(); }
    // grime toward the frame and a dusty lower lip
    const v = x.createRadialGradient(640, 380, 260, 640, 400, 860); v.addColorStop(0, 'rgba(60,45,30,0)'); v.addColorStop(1, 'rgba(60,45,30,.32)'); x.fillStyle = v; x.fillRect(0, 0, 1280, 800);
    const b = x.createLinearGradient(0, 560, 0, 800); b.addColorStop(0, 'rgba(120,95,70,0)'); b.addColorStop(1, 'rgba(120,95,70,.22)'); x.fillStyle = b; x.fillRect(0, 560, 1280, 240);
    for (let i = 0; i < 9; i++) { const sx = r() * 1280, sy = r() * 800, g = x.createRadialGradient(sx, sy, 0, sx, sy, 40 + r() * 90); g.addColorStop(0, 'rgba(200,190,170,.05)'); g.addColorStop(1, 'rgba(200,190,170,0)'); x.fillStyle = g; x.fillRect(sx - 140, sy - 140, 280, 280); }
    for (let i = 0; i < 420; i++) { let sx = r() * 1280, sy = r() * 800; const e = Math.max(Math.abs(sx / 640 - 1), Math.abs(sy / 400 - 1)); if (e < 0.55 && r() < 0.75) continue; x.fillStyle = `rgba(${r() < 0.5 ? '210,200,180' : '40,32,24'},${0.08 + r() * 0.22})`; x.beginPath(); x.arc(sx, sy, 0.6 + r() * 1.8, 0, 7); x.fill(); }
    // storm grit: short diagonal streaks on a tile that loops seamlessly
    const sc = document.createElement('canvas'); sc.width = 400; sc.height = 200; const sxx = sc.getContext('2d'); for (let i = 0; i < 46; i++) { const px = 20 + r() * 340, py = 10 + r() * 170, l = 14 + r() * 30; sxx.strokeStyle = `rgba(225,200,160,${0.12 + r() * 0.25})`; sxx.lineWidth = 0.8 + r() * 1.2; sxx.beginPath(); sxx.moveTo(px, py); sxx.lineTo(px + l * 0.89, py - l * 0.45); sxx.stroke(); }
    CK.streak.style.backgroundImage = `url(${sc.toDataURL()})`;
  }
  CK.dirt.style.opacity = T.dirt; CK.streak.style.display = T.streak ? 'block' : 'none'; CK.haze.style.opacity = 0; CK.hz = 0; CK.flk = 0; CK.fon = false; CK.scan.style.opacity = 0; CK.sc = 0; CK.vis = null;
}
function ckUpdate(dt) {
  const me = G.me; if (!me || !CK.dirt) return;
  const vis = $('glass').style.visibility; if (CK.vis !== vis) { CK.vis = vis; for (const e of CK.els) e.style.visibility = vis; }
  const C = PARTS.core[me.core], hp = me.max.core ? Math.max(0, me.hp.core) / me.max.core : 1, ht = C ? clamp(me.heat / C.heatCap, 0, 1) : 0;
  const hz = me.od > 0 || me.down ? 0 : Math.round(clamp((ht - 0.3) / 0.6, 0, 1) * 20) / 20 * 0.9; if (hz !== CK.hz) { CK.hz = hz; CK.haze.style.opacity = hz; }
  const bad = hp < 0.3 && !me.down; if (bad && CK.flk <= 0 && Math.random() < dt * (0.8 + (0.3 - hp) * 14)) CK.flk = rnd(0.05, 0.14); CK.flk -= dt;
  const on = CK.flk > 0; if (on !== CK.fon) { CK.fon = on; for (const id of ['sL', 'sC', 'sR']) { const e = $(id); if (e) { e.style.transform = on ? `translateX(${rnd(-3, 3) | 0}px)` : ''; e.style.filter = on ? 'brightness(1.7) contrast(1.2)' : ''; } } }
  const sc = bad ? (on ? 1 : 0.45) : 0; if (sc !== CK.sc) { CK.sc = sc; CK.scan.style.opacity = sc; }
  // smoke from your own failing core curls up past the glass
  if (bad && R.cam && Math.random() < dt * 2.5) { FXV.set(rnd(-2.5, 2.5), -2.2, -4.5); R.cam.localToWorld(FXV); emit(1, FXV.x, FXV.y, FXV.z, rnd(-0.3, 0.3), rnd(1.2, 2), rnd(-0.3, 0.3), 0.16, 0.15, 0.14, rnd(1, 1.6), -0.5, 0.25, 0.8); }
}
// visual projectile meshes (both host and clients draw these)
const PROJ_G = new THREE.SphereGeometry(1, 8, 6);
function projMesh(kind) {
  const col = { autocannon: 0xff5a3a, scatter: 0xff7a3a, rockets: 0xff9a3a, rail: 0xff2a6a, prock: 0xffd04a, pmortar: 0xffd21a, emortar: 0xff5a1a }[kind] || 0xff5a3a;
  const m = new THREE.Mesh(PROJ_G, glow(col)); const s = kind === 'pmortar' || kind === 'emortar' ? 0.6 : kind === 'rockets' || kind === 'prock' ? 0.35 : kind === 'rail' ? 0.3 : 0.22;
  m.scale.set(s, s, kind === 'rail' ? 4 : kind === 'autocannon' ? 2.5 : 1.6);
  const h = halo(col, 1, 0.9); h.scale.set(1.4 / s, 1.4 / s, 1); m.add(h); return m;
}
