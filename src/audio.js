// ---------- sound, all made in code ----------
const AU = { ctx: null, master: null, sfx: null, mus: null, ui: null, dst: null, noise: null, servo: null, servoG: null, last: {}, hbT: 0, low: false, ws: '', over: '' };
// the mixer: master > effects, music and interface buses (CFG.vol, CFG.sfxv, CFG.music, CFG.uiv), set every frame by mixTick
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    AU.ctx = C; AU.master = C.createGain(); AU.master.gain.value = 0.55;
    const comp = C.createDynamicsCompressor(); AU.master.connect(comp); comp.connect(C.destination);
    const bus = v => { const g = C.createGain(); g.gain.value = v; g.connect(AU.master); return g; };
    AU.sfx = bus(1); AU.mus = bus(0.3); AU.ui = bus(0.8); AU.dst = AU.sfx;
    // music layers: calm between waves, drums in a fight, a boss line on top. Each fades on its own gain
    for (const k of ['calm', 'drum', 'boss']) { const g = C.createGain(); g.gain.value = 0; g.connect(AU.mus); MUS.L[k] = g; }
    const b = C.createBuffer(1, C.sampleRate * 1.5, C.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    AU.noise = b;
    // servo whine loop
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 90;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = C.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(AU.sfx); o.start();
    AU.servo = o; AU.servoG = g;
  } catch (e) { AU.ctx = null; }
}
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function nz(t, dur, type, freq, q, vol, a = 0.004, out) {
  const C = AU.ctx, s = C.createBufferSource(); s.buffer = AU.noise;
  const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = C.createGain(); env(g, t, a, vol, dur);
  s.connect(f); f.connect(g); g.connect(out || AU.dst || AU.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  return f;
}
function tone(t, dur, type, f0, f1, vol, a = 0.004, out) {
  const C = AU.ctx, o = C.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = C.createGain(); env(g, t, a, vol, dur); o.connect(g); g.connect(out || AU.dst || AU.master); o.start(t); o.stop(t + dur + 0.05);
}
// v = volume 0..1 (already distance-scaled); out = the node it plays into (the effects bus unless sfxAt or uiSnd says otherwise)
// the same sound fired again within 25 ms is dropped unless it is louder, so six autocannons do not stack into one wall of noise
function sfx(name, v = 1, out) {
  if (!AU.ctx || v < 0.02) return;
  const t = AU.ctx.currentTime, L = AU.last[name]; if (L && t - L[0] < 0.025 && v <= L[1]) return; AU.last[name] = [t, v];
  AU.dst = out || AU.sfx;
  try { sfxPlay(name, v, t); } finally { AU.dst = AU.sfx; }
}
function sfxPlay(name, v, t) {
  switch (name) {
    case 'autocannon': nz(t, 0.09, 'bandpass', 1800, 1.2, 0.5 * v); tone(t, 0.07, 'square', 220, 90, 0.15 * v); break;
    case 'scatter': nz(t, 0.25, 'lowpass', 2200, 0.7, 0.9 * v); tone(t, 0.15, 'sine', 120, 40, 0.5 * v); break;
    case 'rail': tone(t, 0.35, 'sawtooth', 1800, 120, 0.22 * v); tone(t, 0.5, 'sine', 3200, 400, 0.18 * v); nz(t, 0.2, 'highpass', 4000, 1, 0.3 * v); break;
    case 'rockets': nz(t, 0.45, 'bandpass', 700, 0.8, 0.6 * v, 0.03); tone(t, 0.3, 'triangle', 300, 900, 0.1 * v); break;
    case 'flamer': nz(t, 0.16, 'lowpass', 900 + rnd(300), 0.6, 0.32 * v, 0.02); nz(t, 0.08, 'bandpass', 2400, 1, 0.08 * v); break;
    case 'arc': tone(t, 0.14, 'sawtooth', 2600, 260, 0.13 * v); nz(t, 0.12, 'highpass', 5000, 1, 0.35 * v); tone(t + 0.04, 0.08, 'square', 1700, 600, 0.06 * v); break;
    case 'block': tone(t, 0.18, 'square', 330 + rnd(80), 180, 0.12 * v); nz(t, 0.14, 'bandpass', 1400, 2, 0.35 * v); break;
    case 'tread': nz(t, 0.12, 'lowpass', 260, 1, 0.3 * v); tone(t, 0.06, 'square', 140, 90, 0.05 * v); break;
    case 'ebolt': nz(t, 0.07, 'bandpass', 1200, 2, 0.25 * v); tone(t, 0.06, 'square', 600, 200, 0.06 * v); break;
    case 'boom': nz(t, 1.1, 'lowpass', 500, 0.6, 1.2 * v, 0.01); tone(t, 0.7, 'sine', 90, 30, 0.9 * v); nz(t, 0.3, 'bandpass', 2500, 0.8, 0.4 * v); break;
    case 'clank': tone(t, 0.12, 'square', 520 + rnd(200), 300, 0.12 * v); nz(t, 0.08, 'highpass', 3000, 2, 0.25 * v); break;
    case 'step': tone(t, 0.16, 'sine', 70, 35, 0.4 * v); nz(t, 0.1, 'lowpass', 300, 1, 0.25 * v); break;
    case 'hit': nz(t, 0.06, 'highpass', 2500, 1.5, 0.35 * v); tone(t, 0.05, 'square', 1500, 900, 0.07 * v); break;
    case 'crit': tone(t, 0.12, 'square', 1800, 2400, 0.12 * v); nz(t, 0.08, 'highpass', 3000, 2, 0.3 * v); break;
    case 'hurt': nz(t, 0.2, 'bandpass', 600, 1, 0.6 * v); tone(t, 0.15, 'square', 160, 60, 0.18 * v); break;
    case 'alarm': for (let i = 0; i < 3; i++) tone(t + i * 0.18, 0.12, 'square', 880, 880, 0.08 * v); break;
    case 'overheat': nz(t, 1.3, 'highpass', 1500, 0.5, 0.5 * v, 0.05); tone(t, 0.6, 'square', 440, 220, 0.08 * v); break;
    case 'vent': nz(t, 0.9, 'highpass', 2000, 0.4, 0.6 * v, 0.02); break;
    case 'grab': tone(t, 0.25, 'sawtooth', 120, 260, 0.15 * v); nz(t, 0.15, 'bandpass', 900, 3, 0.3 * v); break;
    case 'throw': nz(t, 0.4, 'bandpass', 400, 1, 0.6 * v, 0.05); tone(t, 0.3, 'sawtooth', 300, 80, 0.12 * v); break;
    case 'smash': nz(t, 0.5, 'lowpass', 900, 0.8, 0.9 * v); tone(t, 0.3, 'square', 140, 50, 0.2 * v); for (let i = 0; i < 4; i++) tone(t + rnd(0.2), 0.08, 'square', 600 + rnd(900), 300, 0.05 * v); break;
    case 'horn': tone(t, 0.6, 'sawtooth', 311, 311, 0.2 * v, 0.02); tone(t, 0.6, 'sawtooth', 392, 392, 0.16 * v, 0.02); break;
    case 'ult': tone(t, 0.8, 'sawtooth', 200, 1200, 0.18 * v); nz(t, 0.6, 'bandpass', 3000, 2, 0.3 * v, 0.1); break;
    case 'boot': tone(t, 0.12, 'square', 660, 660, 0.06 * v); break;
    case 'jet': nz(t, 0.25, 'bandpass', 500, 0.7, 0.35 * v, 0.04); break;
    case 'charge': tone(t, 1, 'sine', 300, 1600, 0.06 * v, 0.1); break;
    case 'wave': tone(t, 0.25, 'square', 330, 330, 0.12 * v); tone(t + 0.25, 0.45, 'square', 494, 494, 0.12 * v); break;
    case 'supchg': tone(t, 0.45, 'sawtooth', 120, 1400, 0.12 * v, 0.05); tone(t, 0.45, 'sine', 240, 2800, 0.08 * v, 0.05); nz(t, 0.45, 'bandpass', 1800, 3, 0.15 * v, 0.2); break;
    case 'jcan': nz(t, 1.0, 'lowpass', 700, 0.7, 1.1 * v, 0.005); tone(t, 0.8, 'sawtooth', 900, 60, 0.3 * v); tone(t, 0.9, 'sine', 70, 28, 0.9 * v); nz(t, 0.4, 'highpass', 3500, 1, 0.45 * v); break;
    case 'mortar': tone(t, 0.35, 'sine', 110, 40, 0.9 * v); nz(t, 0.5, 'lowpass', 450, 0.8, 0.9 * v, 0.005); tone(t + 0.1, 0.9, 'sine', 1400, 500, 0.04 * v, 0.1); break;
    case 'fist': nz(t, 0.35, 'bandpass', 600, 0.6, 0.8 * v, 0.03); tone(t, 0.3, 'sawtooth', 200, 700, 0.12 * v); tone(t + 0.17, 0.4, 'sine', 80, 30, 0.9 * v); nz(t + 0.17, 0.4, 'lowpass', 800, 0.8, 0.9 * v); break;
    case 'supon': tone(t, 0.18, 'square', 300, 300, 0.1 * v); tone(t + 0.15, 0.18, 'square', 450, 450, 0.1 * v); tone(t + 0.3, 0.5, 'sawtooth', 600, 1200, 0.12 * v); break;
    case 'supoff': tone(t, 0.5, 'sawtooth', 500, 60, 0.15 * v); nz(t, 0.4, 'bandpass', 1200, 1.5, 0.5 * v); for (let i = 0; i < 3; i++) tone(t + 0.15 + i * 0.12, 0.08, 'square', 500 + rnd(500), 250, 0.06 * v); break;
    case 'pickup': tone(t, 0.1, 'square', 600, 900, 0.1 * v); tone(t + 0.1, 0.15, 'square', 900, 1300, 0.1 * v); break;
    // interface: short and soft, on the interface bus
    case 'click': tone(t, 0.035, 'square', 1500, 1100, 0.035 * v); nz(t, 0.02, 'highpass', 5000, 1, 0.05 * v); break;
    case 'tick': tone(t, 0.07, 'sine', 1320, 1320, 0.12 * v); break;
    case 'go': tone(t, 0.12, 'square', 660, 660, 0.06 * v); tone(t + 0.12, 0.3, 'square', 990, 990, 0.07 * v); break;
    case 'ready': tone(t, 0.08, 'sine', 880, 880, 0.12 * v); tone(t + 0.08, 0.14, 'sine', 1320, 1320, 0.1 * v); break;
    case 'unready': tone(t, 0.12, 'sine', 700, 500, 0.1 * v); break;
    case 'chat': tone(t, 0.06, 'triangle', 1180, 1180, 0.09 * v); tone(t + 0.06, 0.08, 'triangle', 1580, 1580, 0.07 * v); break;
    case 'ping': tone(t, 0.09, 'sine', 1760, 1760, 0.14 * v); tone(t + 0.1, 0.22, 'sine', 2350, 2350, 0.1 * v, 0.01); tone(t, 0.2, 'triangle', 880, 880, 0.04 * v); break;
    case 'step2': tone(t, 0.1, 'sine', 990, 1480, 0.1 * v); tone(t + 0.09, 0.2, 'sine', 1480, 1480, 0.08 * v); break;
    case 'heart': tone(t, 0.13, 'sine', 62, 38, 0.55 * v, 0.01); tone(t + 0.17, 0.16, 'sine', 56, 34, 0.38 * v, 0.01); break;
  }
}
function uiSnd(name, v = 1) { audioInit(); sfx(name, v, AU.ui); }
// play at a world position: quieter with distance (big bangs carry further), panned left or right of where you face, and muffled far away
const FAR = { boom: 2.4, mortar: 2.2, jcan: 2.4, fist: 2.2, smash: 1.6, horn: 1.8, alarm: 1.6, supon: 1.6, rail: 1.4, charge: 1.3 };
function sfxAt(name, x, z, v = 1) {
  const me = G.me || kingEar(); if (!me || !AU.ctx) return sfx(name, v);
  const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz), g = v / (1 + Math.pow(d / (14 * (FAR[name] || 1)), 1.35));
  if (g < 0.02) return; if (d < 5) return sfx(name, g);
  try {
    const C = AU.ctx, lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = clamp(16000 / (1 + d / 22), 700, 16000); lp.Q.value = 0.5;
    let head = lp; if (C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = clamp((dx * Math.cos(me.yaw) - dz * Math.sin(me.yaw)) / d, -1, 1) * clamp(d / 12, 0, 1) * 0.75; lp.connect(p); p.connect(AU.sfx); } else lp.connect(AU.sfx);
    sfx(name, g, head);
  } catch (e) { sfx(name, g); }
}
// ---------- music: an industrial loop in three layers that follow the match ----------
// calm (a low pad and a soft pulse) between waves, drums and bass in a fight, a boss line when a Juggernaut or the Titan is near.
// Each layer has its own gain and crossfades over a couple of seconds; a layer at silence schedules nothing
const MUS = { next: 0, step: 0, on: false, L: {}, tg: { calm: 0, drum: 0, boss: 0 } };
const MROOT = [55, 55, 65.4, 49];
function musicTick() {
  if (!AU.ctx || !MUS.L.calm) return;
  const C = AU.ctx, now = C.currentTime, spb = 60 / 112 / 2; // eighth notes at 112 bpm
  const me = G.me, fight = G.wstate === 'fight' || G.vs;
  let boss = false; if (MUS.on) { for (const E of G.ev.values()) if (E.type === 'boss') { boss = true; break; } if (G.titanMode && G.titan && me) { const v = G.titan === NET.myId ? me : G.rv.get(G.titan); boss = !!v && Math.hypot(v.x - me.x, v.z - me.z) < 70; } }
  const tg = MUS.on ? { calm: fight ? 0.25 : 1, drum: fight ? 1 : 0, boss: boss ? 1 : 0 } : { calm: 0, drum: 0, boss: 0 };
  for (const k in tg) if (tg[k] !== MUS.tg[k]) { MUS.tg[k] = tg[k]; const g = MUS.L[k].gain; g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.setTargetAtTime(tg[k], now, k === 'drum' && tg[k] ? 0.4 : 1.6); }
  if (!MUS.on) { MUS.next = 0; return; }
  // stingers: a wave cleared, the match over
  if (AU.ws === 'fight' && G.wstate === 'clear') stinger('clear'); if (AU.ws && AU.ws !== 'fight' && G.wstate === 'fight' && !G.vs && G.wave % 5 === 0) stinger('boss'); AU.ws = G.wstate;
  if (MUS.next < now) MUS.next = now + 0.05;
  const on = k => MUS.tg[k] > 0 || MUS.L[k].gain.value > 0.01, Lc = MUS.L.calm, Ld = MUS.L.drum, Lb = MUS.L.boss;
  while (MUS.next < now + 0.2) {
    const t = MUS.next, st = MUS.step % 16, bar = Math.floor(MUS.step / 16), root = MROOT[bar % 4], inten = clamp((G.wave || 1) / 12, 0.1, 1);
    if (on('calm')) {
      if (st === 0) { tone(t, 3.8, 'triangle', root * 2, root * 2, 0.07, 1.2, Lc); tone(t, 3.8, 'sine', root * 3, root * 3, 0.04, 1.6, Lc); }
      if (st === 0 || st === 8) tone(t, 0.3, 'sine', 90, 36, 0.28, 0.004, Lc);
      if ((st === 6 || st === 13) && (bar + st) % 3 !== 0) tone(t, 0.6, 'sine', root * 8 * (st === 6 ? 1.5 : 2), root * 8 * (st === 6 ? 1.5 : 2), 0.025, 0.01, Lc);
    }
    if (on('drum')) {
      if (st % 4 === 0 || (st === 10 && inten > 0.3)) tone(t, 0.25, 'sine', 120, 38, 0.5, 0.004, Ld);
      if (st % 8 === 4) nz(t, 0.18, 'bandpass', 1800, 0.8, 0.28, 0.004, Ld);
      if (st % 2 === 1) nz(t, 0.04, 'highpass', 7000, 1, 0.07, 0.004, Ld);
      if (st % 4 === 2) tone(t, 0.22, 'sawtooth', root, root * 0.98, 0.07 * (0.5 + inten), 0.004, Ld);
    }
    if (on('boss')) {
      if (st === 6 || st === 14) { tone(t, 0.35, 'sine', 80, 45, 0.45, 0.004, Lb); nz(t, 0.25, 'lowpass', 400, 0.7, 0.3, 0.004, Lb); }
      if (st % 2 === 0) { const ar = [1, 1.19, 1.5, 1.19, 2, 1.5, 1.19, 1.06][st / 2]; tone(t, 0.18, 'square', root * 4 * ar, root * 4 * ar, 0.025, 0.004, Lb); }
      if (st === 0) tone(t, 1.6, 'sawtooth', root * 2, root * 1.96, 0.05, 0.05, Lb);
    }
    MUS.next += spb; MUS.step++;
  }
}
// short musical cues on the music bus, over whatever layer is playing
function stinger(k) {
  if (!AU.ctx) return; const t = AU.ctx.currentTime + 0.02, M = AU.mus;
  const ch = (ns, d, ty, vol, gap) => ns.forEach((f, i) => tone(t + i * gap, d, ty, f, f, vol, 0.02, M));
  if (k === 'clear') { ch([440, 554, 659, 880], 0.5, 'triangle', 0.09, 0.09); tone(t + 0.36, 1.4, 'sine', 1320, 1320, 0.04, 0.05, M); }
  else if (k === 'win') { ch([330, 415, 494, 659], 0.6, 'triangle', 0.1, 0.12); for (const f of [659, 831, 988]) tone(t + 0.5, 1.8, 'sawtooth', f / 2, f / 2, 0.035, 0.08, M); }
  else if (k === 'lose') { ch([392, 311, 262, 196], 0.6, 'triangle', 0.09, 0.22); tone(t + 0.6, 2.2, 'sine', 98, 92, 0.18, 0.2, M); }
  else if (k === 'boss') { tone(t, 1.4, 'sawtooth', 55, 52, 0.12, 0.1, M); tone(t, 1.4, 'sawtooth', 82.4, 78, 0.08, 0.1, M); }
}
// every frame: the mixer levels, the music, and the low-armor heartbeat
function mixTick(dt) {
  if (!AU.ctx) return;
  const lvl = (k, d) => clamp(Number.isFinite(+CFG[k]) ? +CFG[k] : d, 0, 1.5);
  AU.master.gain.value = 0.55 * lvl('vol', 1); AU.sfx.gain.value = lvl('sfxv', 1); AU.ui.gain.value = 0.8 * lvl('uiv', 1);
  const me = G.me, f = me && me.max ? me.hp.core / me.max.core : 1, low = G.mode === 'game' && me && !me.down && !me.dead && f < 0.3;
  // music sits under the action: half of the slider, ducked a little while your heart is pounding
  AU.mus.gain.value = 0.5 * lvl('music', 0.5) * (low ? 0.6 : 1);
  musicTick();
  // low armor: one warning beep as you cross into the red, then a soft heartbeat that quickens as the core gets worse
  if (low && !AU.low) sfx('alarm', 0.35); if (!low && f > 0.4) AU.low = false; else if (low) AU.low = true;
  if (low) { AU.hbT -= dt; if (AU.hbT <= 0) { AU.hbT = 0.62 + f * 1.6; sfx('heart', 0.5 + (0.3 - f)); } } else AU.hbT = 0;
}
