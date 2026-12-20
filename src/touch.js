// ---------- touch: phones and tablets ----------
// In a match a floating stick on the left half walks (analog, through G.padF / G.padS like the pad's left stick) and a drag on the right half aims.
// The buttons go through the keyboard's own handlers (synthetic key events, touchKey) and the fire buttons set G.mouse like the triggers, so every
// rule stays in one place. Holding a fire button and sliding the same finger aims while it fires. As with the pad, the last device touched wins:
// a touch shows the touch controls and touch words in every hint (keyGlyph), a real key, the mouse or the pad hands them back.
const TOUCH = { dev: false, phone: false, act: false, held: {}, stick: null, aim: null, btn: new Map(), lastT: 0, k: 1, uiT: 0, sig: '', rot: false, boostB: false, fire: { l: false, r: false } };
{
  const mq = q => { try { return matchMedia(q).matches; } catch (e) { return false; } };
  TOUCH.dev = QS.get('touch') === '1' || (QS.get('touch') !== '0' && (mq('(pointer: coarse)') || (navigator.maxTouchPoints > 0 && !mq('(any-pointer: fine)'))));
  TOUCH.phone = TOUCH.dev && Math.min(screen.width, screen.height) < 600;
}
CFG.tsens = CFG.tsens ?? 1;
if (TOUCH.phone) QL.low.pr = 1; // a phone on Low draws one pixel per CSS pixel: sharp enough on a small screen, and no bloom or shadows
// what auto quality starts on: Low on a phone, Medium elsewhere (it may still move up once on a fast machine)
function autoQ() { return TOUCH.phone ? 'low' : 'med'; }
// the HUD shrinks on short screens (a phone held sideways), on top of the player's own HUD size
function hudK() { return innerHeight < 520 ? clamp(innerHeight / 520, 0.72, 1) : 1; }
// the word on each on-screen button, for hints and prompts
const TGLYPH = { use: 'USE', od: 'OD', vent: 'VENT', boost: 'BOOST', jump: 'JUMP', bash: 'BASH', horn: 'HORN', crew: 'CREW', fire1: 'L FIRE', fire2: 'R FIRE', click: 'THROW', drop: 'DROP', cam: 'CAM', next: 'NEXT', pause: '☰', move: 'Left thumb', aim: 'Right thumb', back: '☰', swap: 'SWAP', ping: 'PING' };
function touchGlyph(a) { const t = TGLYPH[a]; return t ? `<kbd class="tg">${t}</kbd>` : `<kbd>${esc(String(a))}</kbd>`; }

// ---- the controls: [id, label, key (or what it does), corner, x and y of its center from that corner, size], in px at the base scale ----
const IC = { menu: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>', full: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>' };
const TBTN = [
  ['fr', 'R FIRE', 'fire', 'br', 70, 164, 90], ['fl', 'L FIRE', 'fire', 'br', 160, 50, 74], ['jump', 'JUMP', 'Space', 'br', 54, 54, 64],
  ['bash', 'BASH', 'KeyV', 'br', 252, 46, 60], ['boost', 'BOOST', 'boost', 'br', 336, 46, 60],
  ['use', 'USE', 'KeyE', 'br', 176, 160, 66], ['swap', 'SWAP', 'KeyG', 'br', 176, 240, 56], ['cam', 'CAM', 'KeyC', 'br', 176, 160, 66],
  ['vent', 'VENT', 'KeyR', 'tr', 40, 40, 56], ['od', 'OD', 'KeyQ', 'tr', 106, 40, 56], ['ping', 'PING', 'KeyZ', 'tr', 172, 40, 56],
  ['menu', IC.menu, 'menu', 'tl', 36, 36, 56], ['crew', 'CREW', 'Tab', 'tl', 100, 36, 56], ['full', IC.full, 'full', 'tl', 164, 36, 56],
];
const TBK = Object.fromEntries(TBTN.map(b => [b[0], b[2]]));
const USEWORD = { grab: 'GRAB', throw: 'THROW', scav: 'BOLT ON', rev: 'REBOOT', open: 'OPEN', hz: 'USE' };
function touchBuild() {
  const box = document.createElement('div'); box.id = 'tctl';
  // sizes never drop under 56 px, however short the screen
  const pos = (c, x, y, s) => { const h = c[1] === 'r' ? 'right' : 'left', v = c[0] === 'b' ? 'bottom' : 'top', z = `max(56px, calc(${s}px * var(--tk)))`, p = n => `calc(${n}px * var(--tk) - ${z} / 2)`; return `${h}:${p(x)};${v}:${p(y)};width:${z};height:${z}`; };
  box.innerHTML = '<div id="tstick"><i></i></div>' + TBTN.map(([id, l, k, c, x, y, s]) => `<div class="tb${k === 'fire' ? ' fire' : ''}${c === 'tl' ? ' sq' : ''}${id === 'use' || id === 'swap' || id === 'cam' ? ' ctx hide' : ''}" id="tb_${id}" data-tb="${id}" role="button" aria-label="${id === 'menu' ? 'Pause' : id === 'full' ? 'Fullscreen' : l}" style="${pos(c, x, y, s)}"><b>${l}</b><small></small></div>`).join('');
  $('hud').insertBefore(box, $('pause'));
  box.addEventListener('touchstart', tDown, { passive: false }); box.addEventListener('touchmove', tMove, { passive: false });
  box.addEventListener('touchend', tUp, { passive: false }); box.addEventListener('touchcancel', tUp, { passive: false });
  // portrait in a match: turn the phone (iOS cannot lock the screen; Android can once fullscreen)
  const r = document.createElement('div'); r.id = 'rotate'; r.className = 'hide';
  r.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="20" y="6" width="24" height="44" rx="4" fill="none" stroke="#ffc21a" stroke-width="3"/><circle cx="32" cy="44" r="2" fill="#ffc21a"/><path d="M50 52a20 20 0 0 1-30 6" fill="none" stroke="#6ff6ff" stroke-width="3" stroke-linecap="round"/><path d="M17 53l3 5 5-3" fill="none" stroke="#6ff6ff" stroke-width="3" stroke-linecap="round"/></svg><b>Turn your phone sideways</b><small>SCRAPWAR plays in landscape. The match keeps running.</small><button class="big" id="bRotFull">Fullscreen</button>';
  document.body.appendChild(r); $('bRotFull').onclick = touchFull;
  // the pause screen's line for touch
  const pm = $('pmsg'); if (pm) pm.insertAdjacentHTML('afterend', '<p id="tmsg" class="tonly">The match keeps running for your crew. Tap Back to the cockpit to carry on.</p>');
}
// ---- input ----
function touchKey(code, down) { if (!!TOUCH.held[code] === down) return; TOUCH.held[code] = down; dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); }
function shiftSync() { const S = TOUCH.stick; touchKey('ShiftLeft', TOUCH.boostB || !!(S && S.boost)); }
function touchRelease() {
  if (COM.zT) COM.zT = 0; // a ping held when the controls go away is dropped, not sent
  for (const c in TOUCH.held) if (TOUCH.held[c]) touchKey(c, false);
  if (TOUCH.fire.l) G.mouse.l = false; if (TOUCH.fire.r) G.mouse.r = false; TOUCH.fire.l = TOUCH.fire.r = false;
  if (TOUCH.stick) { G.padF = G.padS = 0; } TOUCH.stick = TOUCH.aim = null; TOUCH.boostB = false; TOUCH.btn.clear();
  if (COM.wheel) wheelShow(false);
  document.querySelectorAll('#tctl .dn').forEach(e => e.classList.remove('dn')); stickDraw();
}
function touchSetAct(on) {
  if (TOUCH.act === on) return; TOUCH.act = on; document.body.classList.toggle('touchon', on);
  if (on) { if (PAD.act) padSetAct(false); } else { touchRelease(); G.aimE = null; }
  TOUCH.sig = '';
}
function inGame() { return G.mode === 'game' && G.me && !pauseShown() && !TOUCH.rot; }
// The play surface refuses every touch, so the browser never scrolls, selects or zooms under the controls. Only while the page is zoomed all
// the same (NOZ.zoomed, nozoom.js) it lets them through as well, or the pinch that zooms back out would be refused with the rest
function tDown(e) {
  if (e.cancelable && !NOZ.zoomed) e.preventDefault(); TOUCH.lastT = performance.now(); touchSetAct(true);
  if (!inGame()) return;
  for (const t of e.changedTouches) {
    const el = t.target && t.target.closest ? t.target.closest('[data-tb]') : null;
    if (el && !el.classList.contains('hide')) { btnDown(el, t); continue; }
    if (t.clientX < innerWidth * 0.5) { if (!TOUCH.stick) stickDown(t); }
    else if (!TOUCH.aim) TOUCH.aim = { id: t.identifier, x: t.clientX, y: t.clientY };
  }
}
function tMove(e) {
  if (e.cancelable && !NOZ.zoomed) e.preventDefault(); if (!inGame()) return;
  for (const t of e.changedTouches) {
    const S = TOUCH.stick, A = TOUCH.aim, B = TOUCH.btn.get(t.identifier);
    if (S && S.id === t.identifier) { S.x = t.clientX; S.y = t.clientY; stickUpd(); }
    else if (A && A.id === t.identifier) { aimBy(t.clientX - A.x, t.clientY - A.y); A.x = t.clientX; A.y = t.clientY; }
    else if (B) { if (B.id === 'fl' || B.id === 'fr') aimBy(t.clientX - B.x, t.clientY - B.y); B.x = t.clientX; B.y = t.clientY; }
  }
}
function tUp(e) {
  if (e.cancelable && !NOZ.zoomed) e.preventDefault();
  for (const t of e.changedTouches) {
    const S = TOUCH.stick, A = TOUCH.aim, B = TOUCH.btn.get(t.identifier);
    if (S && S.id === t.identifier) { TOUCH.stick = null; G.padF = G.padS = 0; shiftSync(); stickDraw(); }
    else if (A && A.id === t.identifier) TOUCH.aim = null;
    else if (B) { TOUCH.btn.delete(t.identifier); btnUp(B); }
  }
}
// the floating stick: its base lands under the thumb (kept on screen), the knob follows to the rim, and a thumb that runs past drags the base along.
// Pushed past the rim, forward, Strider and hover legs sprint (the boost button does every leg's boost)
function stickDown(t) { const R = 58 * TOUCH.k, m = R + 8, x = clamp(t.clientX, m, innerWidth - m), y = clamp(t.clientY, m, innerHeight - m); TOUCH.stick = { id: t.identifier, x0: x, y0: y, x: t.clientX, y: t.clientY, R, boost: false }; stickUpd(); }
function stickUpd() {
  const S = TOUCH.stick; if (!S) return; let dx = S.x - S.x0, dy = S.y - S.y0, d = Math.hypot(dx, dy); const far = S.R * 1.45;
  if (d > far) { S.x0 = S.x - dx / d * far; S.y0 = S.y - dy / d * far; dx = S.x - S.x0; dy = S.y - S.y0; d = far; }
  const m = Math.min(d, S.R) / S.R, r = m < 0.1 ? 0 : (m - 0.1) / 0.9, k = d > 0 ? r / d : 0;
  G.padS = dx * k; G.padF = -dy * k;
  const me = G.me, can = me && (me.legs === 'strider' || me.legs === 'hover') && -dy > d * 0.6;
  S.boost = can && (S.boost ? d > S.R * 1.12 : d > S.R * 1.32); shiftSync(); stickDraw();
}
function stickDraw() {
  const el = $('tstick'); if (!el) return; const S = TOUCH.stick;
  if (!S) { el.className = ''; el.style.transform = `translate(${Math.round(104 * TOUCH.k)}px,${Math.round(innerHeight - 112 * TOUCH.k)}px)`; el.firstChild.style.transform = ''; return; }
  const dx = S.x - S.x0, dy = S.y - S.y0, d = Math.hypot(dx, dy), c = d > S.R ? S.R / d : 1;
  el.className = 'on' + (S.boost ? ' bst' : ''); el.style.transform = `translate(${Math.round(S.x0)}px,${Math.round(S.y0)}px)`; el.firstChild.style.transform = `translate(${Math.round(dx * c)}px,${Math.round(dy * c)}px)`;
}
// aim: straight from the finger, no acceleration. A drag the height of the screen turns about 150 degrees at speed 1; half as fast over a target
function aimBy(dx, dy) {
  const me = G.me; if (!me || (!dx && !dy)) return;
  const s = 2.6 / Math.max(320, Math.min(innerWidth, innerHeight)) * (CFG.tsens || 1) * (G.aimE && !FC.on ? 0.5 : 1), inv = CFG.inv ? -1 : 1;
  if (FC.on) { FC.yaw -= dx * s; FC.pitch = clamp(FC.pitch - dy * s, -1.45, 1.45); return; }
  if (me.dead && !rdFlying()) return;
  me.yaw -= dx * s; me.pitch = clamp(me.pitch - dy * s * inv, -1.1, 1.1);
}
function btnDown(el, t) {
  const id = el.dataset.tb, me = G.me; el.classList.add('dn'); TOUCH.btn.set(t.identifier, { id, el, x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY });
  if (id === 'fl' || id === 'fr') { if (me.dead && !G.vs && !rdFlying()) { if (FC.on) fcExit(); else specNext(); return; } const s = id === 'fl' ? 'l' : 'r'; G.mouse[s] = true; TOUCH.fire[s] = true; return; }
  if (id === 'menu') return touchPause(true);
  if (id === 'full') return touchFull();
  if (id === 'boost') { TOUCH.boostB = true; return shiftSync(); }
  touchKey(TBK[id], true);
}
function btnUp(B) {
  B.el.classList.remove('dn'); const id = B.id;
  if (id === 'fl' || id === 'fr') { const s = id === 'fl' ? 'l' : 'r'; if (TOUCH.fire[s]) { G.mouse[s] = false; TOUCH.fire[s] = false; } return; }
  if (id === 'boost') { TOUCH.boostB = false; return shiftSync(); }
  if (id === 'menu' || id === 'full') return;
  // ping: held, it opens the quick-chat wheel; slide toward a line and let go to say it (down, right, left, up as the wheel shows them)
  if (id === 'ping' && COM.wheel) { const dx = B.x - B.x0, dy = B.y - B.y0; if (Math.hypot(dx, dy) > 24 * TOUCH.k) quickLine(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 2) : (dy > 0 ? 0 : 3)); }
  touchKey(TBK[id], false);
}
function touchPause(on) {
  if (on) { touchRelease(); $('pause').classList.remove('hide'); if (G.locked && document.exitPointerLock) try { document.exitPointerLock(); } catch (e) { } }
  else $('pause').classList.add('hide');
}
// ---- fullscreen, and landscape where the browser can lock it ----
function fsOn() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function fsOk() { return !!(document.fullscreenEnabled || document.webkitFullscreenEnabled); }
function touchLock() { try { const o = screen.orientation; if (o && o.lock) { const p = o.lock('landscape'); if (p && p.catch) p.catch(() => { }); } } catch (e) { } }
function touchFull() {
  const d = document, el = d.documentElement;
  try {
    if (fsOn()) { (d.exitFullscreen || d.webkitExitFullscreen).call(d); return; }
    const f = el.requestFullscreen || el.webkitRequestFullscreen; if (!f) return;
    const p = f.call(el, { navigationUI: 'hide' }); if (p && p.then) p.then(touchLock, () => { }); else touchLock();
  } catch (e) { }
}
// ---- sound: iOS and Android start Web Audio only from a touch ----
function touchAudio() {
  try {
    audioInit(); const C = AU.ctx; if (!C || C.state === 'running') return;
    if (C.resume) { const p = C.resume(); if (p && p.catch) p.catch(() => { }); }
    // older iOS also wants a sound started inside the touch: one silent sample
    const s = C.createBufferSource(); s.buffer = C.createBuffer(1, 1, 22050); s.connect(C.destination); s.start(0);
  } catch (e) { }
}
// ---- the aim assist on touch: the stick-style slowdown over a target, and while firing a gentle pull onto an enemy right next to the crosshair.
// The pull is for co-op enemies only; in versus a rival only slows the aim, so a phone has no edge over a laptop ----
const TAV = new THREE.Vector3();
function touchAssist(dt) {
  const me = G.me; if (FC.on || me.dead || me.held || !(TOUCH.fire.l || TOUCH.fire.r) || G.vs) return;
  const o = R.cam.position; let best = null, bs = 0.07;
  for (const E of G.ev.values()) {
    TAV.set(E.x - o.x, E.y + 2.6 * E.s - o.y, E.z - o.z); const d = TAV.length(); if (d > 140 || d < 3) continue;
    const ty = Math.atan2(-TAV.x, -TAV.z), tp = Math.atan2(TAV.y, Math.hypot(TAV.x, TAV.z)), ey = angDiff(me.yaw, ty), ep = tp - me.pitch, e = Math.hypot(ey, ep) - Math.atan(1.2 * E.s / d);
    if (e < bs) { bs = e; best = [ey, ep]; }
  }
  if (best) { const k = Math.min(1, dt * 3); me.yaw += best[0] * k; me.pitch = clamp(me.pitch + best[1] * k, -1.1, 1.1); }
}
// ---- the frame (from frame in ui.js, after the pad) ----
function touchFrame(dt) {
  if (PAD.act && TOUCH.act) touchSetAct(false);
  const rot = TOUCH.dev && G.mode === 'game' && innerHeight > innerWidth * 1.05;
  if (rot !== TOUCH.rot) { TOUCH.rot = rot; $('rotate').classList.toggle('hide', !rot); $('bRotFull').classList.toggle('hide', !fsOk()); if (rot) touchRelease(); }
  if (!TOUCH.act) return;
  const live = inGame(), ctl = $('tctl'); ctl.classList.toggle('paused', G.mode === 'game' && !live);
  if (!live) { if (TOUCH.stick || TOUCH.aim || TOUCH.btn.size) touchRelease(); return; }
  const me = G.me; G.aimE = me.dead ? null : padOnTarget();
  if (TOUCH.stick) stickUpd();
  touchAssist(dt);
  if ((TOUCH.uiT -= dt) <= 0) { TOUCH.uiT = 0.1; touchUi(); }
}
// which buttons show and what they say, ten times a second
function touchUi() {
  const me = G.me, it = G.hint, spec = me.dead && !G.vs && !rdFlying(), fc = FC.on && fcAllowed();
  const armNm = s => !me[s] ? 'empty' : me.hp[s] > 0 ? PARTS.arm[me[s]].name : 'LOST';
  const fl = spec ? ['NEXT', ''] : me.held ? ['THROW', ''] : ['L FIRE', armNm('la')], fr = spec ? ['NEXT', ''] : me.held ? ['DROP', ''] : ['R FIRE', armNm('ra')];
  const use = it && !me.down && !spec ? [USEWORD[it.kind] || 'USE', it.kind === 'scav' || it.kind === 'rev' || it.kind === 'open' || it.kind === 'hz' ? 'hold' : ''] : null;
  const swap = !!(it && ((it.kind === 'scav' && !it.no && (SLOTKIND[it.slot] || it.slot) === 'arm') || (it.kind === 'rip' && !it.no)) && !spec);
  const odR = me.ult >= 100, ventOk = !(me.ventT > G.t) && me.heat >= 5;
  const vis = { use: !!use, swap, cam: fcAllowed() && !use, bash: !spec, vent: !spec, jump: !spec || fc, boost: !spec || fc, od: !spec || fc, full: fsOk() };
  const dr = rdTouch(vis, fl, fr); // flying a repair drone: beam, mark, up and down (drone.js)
  const sig = JSON.stringify([fl, fr, use, vis, odR, ventOk, me.ult | 0]); if (sig === TOUCH.sig) return; TOUCH.sig = sig;
  const set = (id, b, s) => { const e = $('tb_' + id); if (!e) return; if (e.firstChild.textContent !== b) e.firstChild.textContent = b; if (e.lastChild.textContent !== s) e.lastChild.textContent = s; };
  set('fl', fl[0], fl[1]); set('fr', fr[0], fr[1]); if (use) set('use', use[0], use[1]);
  set('od', 'OD', odR ? 'ready' : Math.floor(me.ult) + '%'); set('jump', dr ? 'UP' : 'JUMP', ''); set('bash', dr ? 'DOWN' : 'BASH', '');
  for (const [id, v] of Object.entries(vis)) { const e = $('tb_' + id); if (e && e.classList.contains('hide') === v) { e.classList.toggle('hide', !v); if (!v) { for (const [tid, B] of TOUCH.btn) if (B.id === id) { TOUCH.btn.delete(tid); btnUp(B); } } } }
  $('tb_od').classList.toggle('rdy', odR && !spec); $('tb_od').classList.toggle('off', !odR); $('tb_vent').classList.toggle('off', !ventOk);
  $('tb_fl').classList.toggle('off', !dr && !spec && !me.held && !(me.la && me.hp.la > 0)); $('tb_fr').classList.toggle('off', !dr && !spec && !me.held && !(me.ra && me.hp.ra > 0));
}
// ---- wiring ----
function touchResize() {
  TOUCH.k = clamp(Math.min(innerWidth, innerHeight) / 390, 0.82, 1.35); document.documentElement.style.setProperty('--tk', TOUCH.k.toFixed(3));
  const h = $('hud'); if (h && CFG.hs) h.style.setProperty('--hs', CFG.hs * hudK()); stickDraw();
}
touchBuild(); touchResize(); addEventListener('resize', touchResize);
if (TOUCH.dev) document.body.classList.add('touchdev');
touchSetAct(TOUCH.dev);
// any touch makes touch the active device; a real mouse press, a key outside a text field, or the pad hands it back
addEventListener('touchstart', () => { TOUCH.lastT = performance.now(); touchSetAct(true); touchAudio(); }, { capture: true, passive: true });
addEventListener('touchend', () => { TOUCH.lastT = performance.now(); touchAudio(); }, { capture: true, passive: true });
addEventListener('pointerdown', e => { if (e.isTrusted && e.pointerType === 'mouse' && performance.now() - TOUCH.lastT > 1000) touchSetAct(false); }, true);
addEventListener('keydown', e => { if (e.isTrusted && TOUCH.act && !(e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName))) touchSetAct(false); }, true);
addEventListener('blur', () => { if (TOUCH.act) touchRelease(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && TOUCH.act) touchRelease(); });
// no long-press menu or text selection callout on the game (text fields keep theirs)
addEventListener('contextmenu', e => { if (TOUCH.act && !(e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName))) e.preventDefault(); });
// No zoom by accident (nozoom.js). An iPhone ignores what the page says about zooming, so a double tap on a garage arrow zoomed the page, and
// then nothing zoomed it back: the play surface refused every touch and Safari's own pinch was refused everywhere. Now the play surface is
// refused as before, in the menus a second finger and the second of two quick taps are refused and passed on as a click, so each tap still
// counts once, and a page that is zoomed anyway gets all of it lifted and a bar that says how to get back
const NOZ = noZoom({ surface: '#tctl' });
// on touch the pause screen's buttons close it (there is no mouse to grab), and the fullscreen buttons also turn a phone sideways
addEventListener('click', e => {
  if (!TOUCH.act || !e.target.closest) return; const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'bResume' || b.id === 'bSkipTut') setTimeout(() => touchPause(false), 0);
  if (b.id === 'bFull' || b.id === 'bFull2') { e.stopImmediatePropagation(); e.preventDefault(); touchFull(); }
  // starting or joining a match on a phone goes fullscreen and sideways where the browser allows it
  if (TOUCH.phone && /^(bSolo|bTrain|bHost|bJoin)$/.test(b.id) && fsOk() && !fsOn()) touchFull();
  if (b.id === 'bJoin' || b.id === 'bSay') { const a = document.activeElement; if (a && a.tagName === 'INPUT') a.blur(); }
}, true);
document.addEventListener('fullscreenchange', () => { if (fsOn() && TOUCH.dev) touchLock(); });
// text fields: the right on-screen keyboard, and the field scrolled into view above it
for (const [id, cap, hint] of [['name', 'words', 'done'], ['code', 'characters', 'go'], ['pname', 'words', 'done'], ['lchat', 'sentences', 'send']]) { const e = $(id); if (!e) continue; e.setAttribute('autocapitalize', cap); e.setAttribute('enterkeyhint', hint); e.setAttribute('autocorrect', 'off'); e.setAttribute('spellcheck', 'false'); }
document.addEventListener('focusin', e => { const t = e.target; if (TOUCH.act && t && t.tagName === 'INPUT' && t.type === 'text') setTimeout(() => { try { t.scrollIntoView({ block: 'center' }); } catch (er) { } }, 350); });
// settings: touch look speed, in the garage and on the pause screen
for (const id of ['tsens', 'tsens2']) if ($(id)) { $(id).value = CFG.tsens; $(id).addEventListener('input', e => { CFG.tsens = +e.target.value; for (const j of ['tsens', 'tsens2']) if ($(j)) $(j).value = CFG.tsens; saveCfg(); }); }
