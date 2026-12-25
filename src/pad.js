// ---------- controller (Xbox / standard gamepad) ----------
// Polled once a frame (padPoll, from frame in ui.js). The last device touched wins: a pad press or stick swaps every on-screen hint
// to pad glyphs, a key or the mouse swaps them back. In a match the buttons feed the same paths as the keyboard (G.keys, G.mouse),
// so every rule stays in one place; the sticks are analog (G.padF / G.padS for walking, yaw and pitch turned here directly).
// In the menus a focus ring walks the visible controls of the current screen.
const PAD = { act: false, idx: -1, id: '', prev: [], ax: [0, 0, 0, 0], held: {}, foc: null, focSel: '', navDir: '', navT: 0, accT: 0, kick: { la: 0, ra: 0 }, swing: { la: 0, ra: 0 }, shk: 0, hurt: 0, step: 0, rumUntil: 0, rumS: 0, trig: { l: false, r: false }, latch: false, paused: false, toastT: 0 };
const PB = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// each action's key on the keyboard and its button on the pad; keyGlyph(action) gives the one for the device in use, as HTML
const GLYPH = { use: ['E', 'X'], od: ['Q', 'Y'], vent: ['R', 'LB'], boost: ['Shift', 'RB'], jump: ['Space', 'A'], bash: ['V', 'B'], horn: ['H', 'R3'], crew: ['Tab', 'View'], fire1: ['L-click', 'LT'], fire2: ['R-click', 'RT'], click: ['Click', 'LT'], drop: ['Right-click', 'RT'], cam: ['C', '▲'], next: ['Click', 'RT'], pause: ['Esc', 'Menu'], move: ['WASD', 'LS'], aim: ['Mouse', 'RS'], back: ['Esc', 'B'], swap: ['G', '◀'] };
function padGlyph(b) { const c = { A: 'ga', B: 'gb', X: 'gx', Y: 'gy' }[b] || (/^[LR][TB]$/.test(b) ? 'gt' : 'gs'); return `<kbd class="gp ${c}">${b}</kbd>`; }
function keyGlyph(action) { const g = GLYPH[action]; if (!g) return `<kbd>${esc(String(action))}</kbd>`; return PAD.act ? padGlyph(g[1]) : TOUCH.act ? touchGlyph(action) : `<kbd>${g[0]}</kbd>`; }
CFG.psens = CFG.psens ?? 1; CFG.rumble = CFG.rumble ?? 1;

function padGet() {
  let list = []; try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { }
  let gp = list && PAD.idx >= 0 ? list[PAD.idx] : null;
  if (!gp || !gp.connected) { gp = null; for (const p of list || []) if (p && p.connected && (!gp || (p.mapping === 'standard' && gp.mapping !== 'standard'))) gp = p; }
  return gp;
}
// radial deadzone, rescaled so the stick still reaches 1, then a power curve for fine control near the middle
function stick(x, y, dz, curve) { const m = Math.hypot(x, y); if (m < dz) return [0, 0, 0]; const r = Math.min(1, (Math.min(m, 0.98) - dz) / (0.98 - dz)), k = Math.pow(r, curve) / m; return [x * k, y * k, r]; }
function padToast(t) {
  let d = $('padtoast'); if (!d) { d = document.createElement('div'); d.id = 'padtoast'; document.body.appendChild(d); }
  d.innerHTML = t; d.classList.add('on'); clearTimeout(PAD.toastT); PAD.toastT = setTimeout(() => d.classList.remove('on'), 2600);
}
function padSetAct(on) {
  if (PAD.act === on) return; PAD.act = on; PAD.wake = on; document.body.classList.toggle('padon', on);
  if (!on) { padRelease(); G.aimE = null; } // nothing the pad held stays held once the keyboard or mouse takes over
  padHints(); padFocusShow();
}
// every hint that is not rebuilt by the HUD on its own
const PADKB = {};
function padHints() {
  const swap = (id, pad) => { const e = $(id); if (!e) return; if (PADKB[id] === undefined) PADKB[id] = e.innerHTML; e.innerHTML = PAD.act ? pad : PADKB[id]; };
  const g = padGlyph;
  swap('help', `${g('LS')} move · ${g('RS')} aim · ${g('LT')} ${g('RT')} fire arms · ${g('A')} jump<br>${g('X')} grab/throw/bolt-on (hold) · ${g('RB')} or ${g('L3')} boost · ${g('Y')} overdrive<br>${g('B')} bash · ${g('LB')} vent · ${g('▼')} drop · ${g('▶')} ping (hold: quick chat) · ${g('R3')} horn · ${g('View')} crew · ${g('Menu')} pause`);
  const ob = document.querySelector('#sC .lbl b'); if (ob) ob.innerHTML = PAD.act ? g('Y') : 'Q';
  swap('pmsg', `The match keeps running for your crew. ${g('A')} picks, ${g('◀')} ${g('▶')} change a slider, ${g('B')} or ${g('Menu')} goes back to the cockpit.`);
}
// ---- rumble: short and subtle, never on a device that cannot ----
function padRumble(strong, weak, ms) {
  if (!PAD.act || !CFG.rumble) return; const gp = padGet(), va = gp && gp.vibrationActuator; if (!va || !va.playEffect) return;
  const now = performance.now(); if (now < PAD.rumUntil && strong + weak < PAD.rumS) return; PAD.rumUntil = now + ms; PAD.rumS = strong + weak;
  try { const p = va.playEffect(va.type || 'dual-rumble', { startDelay: 0, duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }); if (p && p.catch) p.catch(() => { }); } catch (e) { }
}
function padFeel() {
  const me = G.me; if (!me || G.mode !== 'game') { PAD.shk = FX.shake; return; }
  let done = false;
  if (G.lastHurt !== PAD.hurt) { PAD.hurt = G.lastHurt; if (G.lastHurt > 0) { padRumble(clamp(FX.shake * 0.9, 0.25, 0.8), 0.4, 160); done = true; } }
  for (const s of ['la', 'ra']) {
    const a = G.fpArms[s], u = a && a.userData; if (!u) continue; const k = u.kick || 0, w = u.swing || 0, P = PARTS.arm[me[s]];
    if (P && (k > PAD.kick[s] + 0.3 || w > PAD.swing[s] + 0.3) && P.heat >= 6) { const m = clamp(P.heat / 24, 0.25, 1); if (!done) padRumble(m * 0.5, 0.15 + m * 0.3, 60 + m * 90); done = true; }
    PAD.kick[s] = k; PAD.swing[s] = w;
  }
  const d = FX.shake - PAD.shk; if (!done && d > 0.18) { padRumble(clamp(d * 0.6, 0, 0.9), clamp(d * 0.5, 0, 0.8), 110 + Math.min(d, 1) * 160); done = true; }
  PAD.shk = FX.shake;
  // heavy feet: one soft thump each time a Strider or Tread foot plants (the same count footstep() uses)
  const st = Math.floor(me.bob / Math.PI + 0.5); if (st !== PAD.step) { PAD.step = st; if (!done && me.ground && me.hp.legs > 0 && (me.legs === 'tread' || me.legs === 'strider')) padRumble(me.legs === 'tread' ? 0.12 : 0.06, me.legs === 'tread' ? 0.1 : 0.08, 55); }
}
// ---- in a match: buttons go through the keyboard's own handlers ----
function padKey(code, down) {
  if (!!PAD.held[code] === down) return; PAD.held[code] = down;
  dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
}
function padRelease() { for (const c in PAD.held) if (PAD.held[c]) padKey(c, false); if (PAD.trig.l) G.mouse.l = false; if (PAD.trig.r) G.mouse.r = false; PAD.trig.l = PAD.trig.r = false; PAD.latch = false; G.padF = G.padS = 0; }
function pauseShown() { return !$('pause').classList.contains('hide'); }
function padPause(on) {
  if (on) { padRelease(); $('pause').classList.remove('hide'); PAD.paused = true; PAD.foc = null; if (G.locked && document.exitPointerLock) try { document.exitPointerLock(); } catch (e) { } }
  else { $('pause').classList.add('hide'); PAD.paused = false; padFocusShow(); }
}
const TRIG_ON = 0.35, TRIG_OFF = 0.25;
function padGame(gp, b, dn, dt) {
  const me = G.me; if (!me) return kingPad(gp, b, dn, dt); // no mech: the King's pad (king.js)
  // left stick: walk. A gentle 1.2 curve keeps a light push at a walk and full tilt at the legs' top speed
  const [lx, ly] = stick(gp.axes[0] || 0, gp.axes[1] || 0, 0.15, 1.2); G.padF = -ly; G.padS = lx;
  // right stick: aim. Square curve, no smoothing; past 92% for a moment it speeds up so a full turn stays quick
  const [rx, ry, rm] = stick(gp.axes[2] || 0, gp.axes[3] || 0, 0.12, 2);
  if (rm > 0.92) PAD.accT = Math.min(PAD.accT + dt, 0.5); else PAD.accT = Math.max(0, PAD.accT - dt * 4);
  const acc = 1 + 0.6 * clamp((PAD.accT - 0.15) / 0.35, 0, 1);
  // aim slowdown over a target, eased off while whipping around at full tilt
  G.aimE = me.dead ? null : padOnTarget(); const slow = G.aimE && PAD.accT < 0.15 ? 0.5 : 1;
  const ys = 3.4 * (CFG.psens || 1) * acc * slow * dt, ps = 2.3 * (CFG.psens || 1) * Math.min(acc, 1.25) * slow * dt, inv = CFG.inv ? -1 : 1;
  if (FC.on) { FC.yaw -= rx * ys; FC.pitch = clamp(FC.pitch - ry * ps * inv, -1.45, 1.45); }
  else if (!me.dead || rdFlying()) { me.yaw -= rx * ys; me.pitch = clamp(me.pitch - ry * ps * inv, -1.1, 1.1); }
  // triggers fire the arms (with a little hysteresis); scrapped, RT steps to the next pilot or leaves the free camera
  const lt = gp.buttons[PB.LT] ? gp.buttons[PB.LT].value : 0, rt = gp.buttons[PB.RT] ? gp.buttons[PB.RT].value : 0;
  const tl = PAD.trig.l ? lt > TRIG_OFF : lt > TRIG_ON, tr = PAD.trig.r ? rt > TRIG_OFF : rt > TRIG_ON;
  // (scrapped: a trigger let go is still let go, or the arm it held fires by itself in the next match and the drone's beam holds itself on)
  if (me.dead && !G.vs && !rdFlying()) { if (PAD.trig.l && !tl) G.mouse.l = false; if (PAD.trig.r && !tr) G.mouse.r = false; if (tr && !PAD.trig.r) { if (FC.on) fcExit(); else specNext(); } }
  else { if (tl !== PAD.trig.l) G.mouse.l = tl; if (tr !== PAD.trig.r) G.mouse.r = tr; }
  PAD.trig.l = tl; PAD.trig.r = tr;
  // the quick-chat wheel (hold the d-pad right) takes the face buttons while it is open
  if (COM.wheel) { [PB.A, PB.B, PB.X, PB.Y].forEach((k, i) => { if (dn(k)) quickLine(i); }); padKey('Space', false); padKey('KeyV', false); padKey('KeyE', false); padKey('KeyQ', false); }
  else { padKey('Space', b(PB.A)); padKey('KeyV', b(PB.B)); padKey('KeyE', b(PB.X)); padKey('KeyQ', b(PB.Y)); }
  padKey('KeyZ', b(PB.RIGHT)); padKey('KeyR', b(PB.LB)); padKey('KeyH', b(PB.R3)); padKey('Tab', b(PB.VIEW)); padKey('KeyG', b(PB.LEFT));
  // boost: hold RB, or click L3 to sprint until the stick comes back to the middle
  if (dn(PB.L3)) PAD.latch = !PAD.latch; if (PAD.latch && Math.hypot(lx, ly) < 0.25) PAD.latch = false;
  padKey('ShiftLeft', b(PB.RB) || PAD.latch);
  if (dn(PB.UP)) fcToggle();
  if (dn(PB.DOWN) && me.held) dropHeld();
}
// is the crosshair on an enemy (or a rival in versus)? A cone check against each body, no ray
const PADV = new THREE.Vector3(), PADF = new THREE.Vector3();
function padOnTarget() {
  const o = R.cam.position, f = camFwd(PADF), cands = [...G.ev.values()];
  if (G.vs) for (const v of G.rv.values()) if (!v.down && !vsMate(v.id)) cands.push({ id: 'r' + v.id, x: v.x, y: v.y, z: v.z, s: G.titan === v.id ? TITAN_S : 1 });
  for (const E of cands) { PADV.set(E.x - o.x, E.y + 2.6 * E.s - o.y, E.z - o.z); const d = PADV.length(); if (d > 160 || d < 1) continue; if (PADV.normalize().angleTo(f) < Math.atan(1.5 * E.s / d)) return E.id; }
  return null;
}
// ---- menus: a focus ring over the current screen's controls ----
function padRoot() {
  if (G.mode === 'game') return pauseShown() ? $('pause') : null;
  if (G.mode === 'over') return $('over');
  if (G.mode === 'lobby') return $('lobby');
  return $('garage');
}
const FOCSEL = 'button,input,select';
function padVisible(el) { if (el.disabled) return false; const r = el.getClientRects(); if (!r.length) return false; if (el.type === 'color') return true; const s = getComputedStyle(el); return s.visibility !== 'hidden' && s.opacity !== '0'; }
function padFocusables(root) { return [...root.querySelectorAll(FOCSEL)].filter(padVisible); }
function padSel(el) { if (el.id) return '#' + el.id; const a = el.parentElement && el.parentElement.closest('[id]'); return (a ? '#' + a.id + ' ' : '') + el.tagName.toLowerCase() + Object.entries(el.dataset).map(([k, v]) => `[data-${k}="${v}"]`).join(''); }
function padRing(el) { return el && el.type === 'color' ? el.parentElement : el; }
function padFocus(el) {
  const old = padRing(PAD.foc); if (old) old.classList.remove('padfoc');
  PAD.foc = el; PAD.focSel = el ? padSel(el) : '';
  if (document.activeElement && document.activeElement !== el && /INPUT|SELECT/.test(document.activeElement.tagName)) document.activeElement.blur();
  padFocusShow(); if (el) padScroll(el);
}
function padFocusShow() { document.querySelectorAll('.padfoc').forEach(e => e.classList.remove('padfoc')); const r = padRing(PAD.foc); if (r && PAD.act && PAD.foc.isConnected) r.classList.add('padfoc'); }
function padScroll(el) {
  const pn = $('panel'), r = padRing(el).getBoundingClientRect();
  if (pn && pn.contains(el) && !$('play').contains(el)) { const pr = pn.getBoundingClientRect(), pl = $('play'), bot = pl.getClientRects().length ? pl.getBoundingClientRect().top : pr.bottom; if (r.bottom > bot - 8) pn.scrollTop += r.bottom - bot + 24; else if (r.top < pr.top + 8) pn.scrollTop -= pr.top - r.top + 24; }
  else try { padRing(el).scrollIntoView({ block: 'nearest' }); } catch (e) { }
}
function padDefault(root) {
  const pref = { garage: 'bSolo', lobby: 'bReady', pause: 'bResume', over: 'bAgain' }[root.id], e = pref && $(pref);
  return e && padVisible(e) ? e : padFocusables(root)[0] || null;
}
// spatial move: the nearest control that way, weighing distance across the move more than along it
function padMove(root, dx, dy) {
  const cur = PAD.foc; if (!cur) return padFocus(padDefault(root));
  const c = padRing(cur).getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = 1e9;
  for (const el of padFocusables(root)) {
    if (el === cur) continue; const r = padRing(el).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const along = (x - cx) * dx + (y - cy) * dy; if (along < 4) continue;
    // a row's own edges count: moving down from a wide button finds what sits under any part of it
    const gap = dx ? Math.max(0, Math.max(r.top, c.top) - Math.min(r.bottom, c.bottom)) : Math.max(0, Math.max(r.left, c.left) - Math.min(r.right, c.right));
    const ortho = dx ? Math.abs(y - cy) : Math.abs(x - cx), sc = along + (gap > 0 ? ortho * 2.5 : ortho * 0.3);
    if (sc < bs) { bs = sc; best = el; }
  }
  if (best) { padFocus(best); sfx('clank', 0.12); }
}
function padNudge(el, d) {
  if (el.type === 'range') { const mn = +el.min || 0, mx = +el.max || 1, st = (mx - mn) / 20; el.value = clamp(+el.value + d * st, mn, mx); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  if (el.tagName === 'SELECT') { el.selectedIndex = (el.selectedIndex + d + el.options.length) % el.options.length; el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  if (el.type === 'color') { const c = new THREE.Color(el.value), hsl = {}; c.getHSL(hsl); c.setHSL((hsl.h + d / 24 + 1) % 1, Math.max(hsl.s, 0.6), clamp(hsl.l, 0.3, 0.6)); el.value = '#' + c.getHexString(); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; }
  return false;
}
function padActivate(el) {
  audioInit(); sfx('boot', 0.35);
  if (el.tagName === 'SELECT') return padNudge(el, 1);
  if (el.type === 'range') return;
  if (el.type === 'text') { el.focus(); return; } // type the name or room code on the keyboard
  if (el.type === 'color') { padNudge(el, 1); return; }
  el.click();
}
function padBack() {
  const a = document.activeElement; if (a && a.tagName === 'INPUT' && a.type === 'text') { a.blur(); return; }
  if (G.mode === 'game' && pauseShown()) return padPause(false);
  if (G.mode === 'lobby') $('bLeave').click();
}
function padMenu(root, b, dn, dt, gp) {
  // the first press after waking (or on a new screen) only shows the ring where it lands
  let fresh = PAD.wake;
  // a new screen ignores A and B for a moment, so a press mashed at the end of a match does not skip the results
  const tnow = performance.now(); if (root.id !== PAD.root) { PAD.root = root.id; PAD.guard = tnow + (G.mode === 'over' ? 800 : 250); } const calm = tnow >= PAD.guard;
  if (!PAD.foc || !PAD.foc.isConnected || !root.contains(PAD.foc) || !padVisible(PAD.foc)) { const again = PAD.focSel && root.querySelector(PAD.focSel), ok = again && padVisible(again); padFocus(ok ? again : padDefault(root)); if (!ok) fresh = true; }
  // d-pad or left stick, repeating while held
  const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0;
  const dir = b(PB.UP) || ay < -0.55 ? 'u' : b(PB.DOWN) || ay > 0.55 ? 'd' : b(PB.LEFT) || ax < -0.55 ? 'l' : b(PB.RIGHT) || ax > 0.55 ? 'r' : '';
  if (dir !== PAD.navDir) { PAD.navDir = dir; PAD.navT = 0.38; if (dir && !fresh) padDir(root, dir); }
  else if (dir && (PAD.navT -= dt) <= 0) { PAD.navT = 0.11; padDir(root, dir); }
  if (dn(PB.A) && PAD.foc && !fresh && calm) padActivate(PAD.foc);
  if (dn(PB.B) && calm) padBack();
  if (dn(PB.MENU) && G.mode === 'game') padPause(false);
  if ((dn(PB.LB) || dn(PB.RB)) && (G.mode === 'menu' || G.mode === 'lobby')) { const ks = Object.keys(CLASSES), i = ks.indexOf(CFG.cls); pickClass(ks[(i + (dn(PB.RB) ? 1 : -1) + ks.length) % ks.length]); sfx('clank', 0.3); }
  // right stick scrolls a long panel
  const ry = gp.axes[3] || 0; if (Math.abs(ry) > 0.2) { const pn = root.closest('#panel') || root.querySelector('.box') || root; pn.scrollTop += ry * 900 * dt; }
  // and turns the mech on its pedestal, sideways
  const rx = gp.axes[2] || 0; if (Math.abs(rx) > 0.25 && (G.mode === 'menu' || G.mode === 'lobby')) { MENU.rot += rx * 2.8 * dt; MENU.spin = 0; MENU.dragT = MENU.t; $('spinhint').classList.add('gone'); }
  padFocusShow();
}
function padDir(root, d) {
  const el = PAD.foc;
  if (el && (d === 'l' || d === 'r') && (el.type === 'range' || el.tagName === 'SELECT' || el.type === 'color')) { padNudge(el, d === 'r' ? 1 : -1); return; }
  padMove(root, d === 'l' ? -1 : d === 'r' ? 1 : 0, d === 'u' ? -1 : d === 'd' ? 1 : 0);
}
// ---- the frame ----
function padPoll(dt) {
  const gp = padGet();
  if (!gp) { if (PAD.idx >= 0) { PAD.idx = -1; padRelease(); padToast('Controller disconnected'); padSetAct(false); } return; }
  if (gp.index !== PAD.idx) { const first = PAD.idx < 0; PAD.idx = gp.index; PAD.prev = []; if (first) padToast(`${padGlyph('A')} Controller connected${gp.mapping === 'standard' ? '' : ' (unknown layout, buttons may differ)'}`); }
  const btn = i => { const x = gp.buttons[i]; return !!x && (x.pressed || x.value > 0.5); };
  const now = gp.buttons.map((x, i) => btn(i)), b = i => !!now[i], dn = i => !!now[i] && !PAD.prev[i];
  // any press or a real stick push makes the pad the active device
  if (now.some((v, i) => v && !PAD.prev[i]) || gp.axes.some(v => Math.abs(v) > 0.4)) padSetAct(true);
  const sp = $('splash'); if (sp && !sp.classList.contains('out') && (dn(PB.A) || dn(PB.MENU))) { sp.click(); PAD.prev = now; return; }
  if (PAD.act) {
    const root = padRoot();
    if (G.mode === 'game' && !root) { PAD.root = '';
      if (dn(PB.MENU)) padPause(true); else padGame(gp, b, dn, dt);
    } else if (root) { if (G.mode === 'game') padRelease(); padMenu(root, b, dn, dt, gp); }
  }
  padFeel();
  PAD.prev = now; PAD.wake = false;
}
// keyboard or mouse use hands the hints back
addEventListener('keydown', e => { if (e.isTrusted) padSetAct(false); }, true);
addEventListener('mousedown', e => { if (e.isTrusted) padSetAct(false); }, true);
addEventListener('mousemove', e => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) > 6) padSetAct(false); }, true);
addEventListener('gamepaddisconnected', () => { }); // polling notices; the listener keeps some browsers reporting pads
addEventListener('gamepadconnected', () => { });
// settings: stick look speed and rumble, in the garage and on the pause screen
for (const [a, b2] of [['psens', 'psens2']]) { if (!$(a)) break; $(a).value = $(b2).value = CFG.psens; for (const id of [a, b2]) $(id).addEventListener('input', e => { CFG.psens = +e.target.value; $(a).value = $(b2).value = CFG.psens; saveCfg(); }); }
for (const id of ['rumb', 'rumb2']) if ($(id)) { $(id).checked = !!CFG.rumble; $(id).addEventListener('change', e => { CFG.rumble = e.target.checked ? 1 : 0; for (const j of ['rumb', 'rumb2']) if ($(j)) $(j).checked = !!CFG.rumble; saveCfg(); if (CFG.rumble) padRumble(0.4, 0.3, 120); }); }
