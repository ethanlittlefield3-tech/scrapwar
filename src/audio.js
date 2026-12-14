// ---------- sound, all made in code ----------
const AU = { ctx: null, master: null, noise: null, servo: null, servoG: null };
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  try {
    const C = new (window.AudioContext || window.webkitAudioContext)();
    AU.ctx = C; AU.master = C.createGain(); AU.master.gain.value = 0.55;
    const comp = C.createDynamicsCompressor(); AU.master.connect(comp); comp.connect(C.destination);
    const b = C.createBuffer(1, C.sampleRate * 1.5, C.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    AU.noise = b;
    // servo whine loop
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 90;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 6;
    const g = C.createGain(); g.gain.value = 0; o.connect(f); f.connect(g); g.connect(AU.master); o.start();
    AU.servo = o; AU.servoG = g;
  } catch (e) { AU.ctx = null; }
}
function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
function nz(t, dur, type, freq, q, vol, a = 0.004) {
  const C = AU.ctx, s = C.createBufferSource(); s.buffer = AU.noise;
  const f = C.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = C.createGain(); env(g, t, a, vol, dur);
  s.connect(f); f.connect(g); g.connect(AU.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  return f;
}
function tone(t, dur, type, f0, f1, vol, a = 0.004) {
  const C = AU.ctx, o = C.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = C.createGain(); env(g, t, a, vol, dur); o.connect(g); g.connect(AU.master); o.start(t); o.stop(t + dur + 0.05);
}
// v = volume 0..1 (already distance-scaled)
function sfx(name, v = 1) {
  if (!AU.ctx || v < 0.02) return;
  const t = AU.ctx.currentTime;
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
  }
}
// play at a world position, scaled by distance from the listener
function sfxAt(name, x, z, v = 1) { if (!G.me) return sfx(name, v); const d = Math.hypot(x - G.me.x, z - G.me.z); sfx(name, v / (1 + d / 18)); }

// ---------- a simple industrial beat while the yard is hot ----------
const MUS = { next: 0, step: 0, on: false };
function musicTick() {
  if (!AU.ctx || !MUS.on) return;
  const C = AU.ctx, spb = 60 / 112 / 2; // eighth notes at 112 bpm
  if (MUS.next < C.currentTime) MUS.next = C.currentTime + 0.05;
  while (MUS.next < C.currentTime + 0.2) {
    const t = MUS.next, st = MUS.step % 16, inten = clamp((G.wave || 1) / 12, 0.1, 1), fight = G.wstate === 'fight' || G.vs;
    const v = (CFG.music ?? 0.6) * (fight ? 1 : 0.45);
    if (v > 0.01) {
      if (st % 4 === 0 || (st === 10 && inten > 0.3)) { tone(t, 0.25, 'sine', 120, 38, 0.5 * v); }
      if (st % 8 === 4) nz(t, 0.18, 'bandpass', 1800, 0.8, 0.28 * v);
      if (st % 2 === 1 && fight) nz(t, 0.04, 'highpass', 7000, 1, 0.07 * v);
      if (fight && st % 4 === 2) { const notes = [55, 55, 65.4, 49]; tone(t, 0.22, 'sawtooth', notes[Math.floor(MUS.step / 16) % 4], notes[Math.floor(MUS.step / 16) % 4] * 0.98, 0.07 * v * (0.5 + inten)); }
    }
    MUS.next += spb; MUS.step++;
  }
}
