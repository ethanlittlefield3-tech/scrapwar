// ---------- spectator free camera ----------
// C toggles it while scrapped in co-op waves (instead of watching a crewmate) or while waiting to rebuild in versus.
// Mouse looks, WASD flies where you look, Space / Shift rise and sink, hold Q to go fast. Stays inside the yard (ARENA).
const FC = { on: false, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0, hint: null };
function fcAllowed() { const me = G.me; return !!me && G.mode === 'game' && (G.vs ? !!me.down : !!me.dead); }
function fcToggle() {
  if (FC.on) return fcExit();
  if (!fcAllowed()) return;
  const c = R.cam; c.rotation.order = 'YXZ';
  Object.assign(FC, { on: true, x: c.position.x, y: c.position.y + 1.5, z: c.position.z, yaw: c.rotation.y, pitch: clamp(c.rotation.x, -1.45, 1.45), vx: 0, vy: 0, vz: 0 });
  for (const v of G.rv.values()) v.M.root.visible = true;
}
function fcExit() {
  FC.on = false;
  for (const v of G.rv.values()) v.M.root.visible = true;
  for (const s of ['la', 'ra']) if (G.fpArms[s]) G.fpArms[s].visible = true;
}
function freeCam(dt) {
  const K = G.keys, sp = K.KeyQ ? 46 : 16;
  FC.yaw += ((K.ArrowLeft ? 1 : 0) - (K.ArrowRight ? 1 : 0)) * 2.3 * dt; FC.pitch = clamp(FC.pitch + ((K.ArrowUp ? 1 : 0) - (K.ArrowDown ? 1 : 0)) * 1.6 * dt, -1.45, 1.45);
  const f = clamp((K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0) + (G.padF || 0), -1, 1), s = clamp((K.KeyD ? 1 : 0) - (K.KeyA ? 1 : 0) + (G.padS || 0), -1, 1), u = (K.Space ? 1 : 0) - (K.ShiftLeft || K.ShiftRight ? 1 : 0);
  const sy = Math.sin(FC.yaw), cy = Math.cos(FC.yaw), cp = Math.cos(FC.pitch), spt = Math.sin(FC.pitch);
  const tx = (-sy * cp * f + cy * s) * sp, ty = (spt * f + u) * sp, tz = (-cy * cp * f - sy * s) * sp, k = Math.min(1, dt * 7);
  FC.vx += (tx - FC.vx) * k; FC.vy += (ty - FC.vy) * k; FC.vz += (tz - FC.vz) * k;
  const L = ARENA; FC.x = clamp(FC.x + FC.vx * dt, -L, L); FC.z = clamp(FC.z + FC.vz * dt, -L, L); FC.y = clamp(FC.y + FC.vy * dt, 1.2, 60);
  const c = R.cam; c.rotation.order = 'YXZ'; c.rotation.set(FC.pitch, FC.yaw, 0); c.position.set(FC.x, FC.y, FC.z);
  for (const s2 of ['la', 'ra']) if (G.fpArms[s2]) G.fpArms[s2].visible = false;
  return true;
}
// one line under the SCRAPPED banner; the red overlay steps aside while flying
function fcHint() {
  const ok = fcAllowed(), k = keyGlyph, p = PAD.act || TOUCH.act, t = !ok ? '' : FC.on ? (G.vs ? `${k('cam')} back to your mech` : rdHas() ? `${k('cam')} back to your drone` : `${k('cam')} or ${k('next')} follow a pilot`) + (p ? ` · ${k('move')} ${k('aim')} fly · ${k('jump')} / ${k('boost')} up, down · hold ${k('od')} fast` : ' · <kbd>WASD</kbd> fly · <kbd>Space</kbd> / <kbd>Shift</kbd> up, down · hold <kbd>Q</kbd> fast') : G.vs ? `${k('cam')} free camera` : `${k('cam')} free camera · ${k('next')} next pilot`;
  if (t === FC.hint) return; FC.hint = t;
  const h = $('fchint'); if (h) { h.innerHTML = t; h.classList.toggle('hide', !t); }
  $('downed').classList.toggle('fc', FC.on && ok); $('glass').style.visibility = FC.on && ok ? 'hidden' : ''; // no cockpit glass outside the cockpit
}
// waves, scrapped: watch a crewmate or fly. true when the camera is handled
function specView(dt) {
  fcHint(); if (!FC.on) return spectate(dt);
  const d = $('downed').firstChild, t = 'SCRAPPED<small>Free camera</small>'; if (d._h !== t) { d.innerHTML = t; d._h = t; }
  return freeCam(dt);
}
// end of every updateMe: drop the free camera the moment you are back (rebuilt, new match), else fly
function fcTail(dt) { if (FC.on && !fcAllowed()) fcExit(); if (FC.on) freeCam(dt); fcHint(); }
