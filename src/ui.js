// ---------- cockpit HUD ----------
const CRACKS = [];
function drawCracks() {
  const c = $('glass'), x = c.getContext('2d'), w = c.width, h = c.height; x.clearRect(0, 0, w, h);
  const lvl = Math.max(0, G.crack);
  for (let i = 0; i < lvl && i < CRACKS.length; i++) {
    const k = CRACKS[i], cx = k.x * w, cy = k.y * h;
    x.strokeStyle = 'rgba(230,245,255,.55)'; x.lineWidth = 1.4; x.shadowColor = '#000'; x.shadowBlur = 3;
    for (const ray of k.rays) { x.beginPath(); x.moveTo(cx, cy); let px = cx, py = cy; for (const [a, l] of ray) { px += Math.cos(a) * l * w; py += Math.sin(a) * l * w; x.lineTo(px, py); } x.stroke(); }
    x.beginPath(); x.arc(cx, cy, 6 + i * 2, 0, 7); x.stroke();
    x.strokeStyle = 'rgba(230,245,255,.25)'; for (const r of [0.03, 0.06]) { x.beginPath(); x.arc(cx, cy, r * w, k.a0, k.a0 + 2); x.stroke(); }
  }
}
function seedCracks() { CRACKS.length = 0; const r = mulberry(99); const spots = [[0.22, 0.25], [0.8, 0.3], [0.65, 0.65], [0.3, 0.62], [0.5, 0.18]]; for (const [sx, sy] of spots) { const rays = []; for (let i = 0; i < 7; i++) { let a = r() * 6.28; const seg = []; for (let j = 0; j < 5; j++) { a += (r() - 0.5) * 0.7; seg.push([a, 0.015 + r() * 0.03]); } rays.push(seg); } CRACKS.push({ x: sx, y: sy, rays, a0: r() * 6 }); } }
let hudT = 0;
function hudUpdate(dt) {
  const me = G.me; if (!me) return;
  const C = myStat('core');
  // glass cracks follow core armor
  const f = me.hp.core / me.max.core, lvl = f > 0.8 ? 0 : f > 0.6 ? 1 : f > 0.4 ? 2 : f > 0.2 ? 4 : 5;
  if (lvl !== G.crack) { G.crack = lvl; drawCracks(); }
  G.hurtT = Math.max(0, G.hurtT - dt); $('vign').style.opacity = Math.min(1, G.hurtT * 2.4 + (f < 0.25 && !me.down ? 0.25 + Math.sin(G.t * 6) * 0.15 : 0));
  $('od').style.opacity = me.od > 0 ? 0.8 : 0;
  $('steam').style.opacity = me.lock > 0 ? 0.85 : Math.max(+$('steam').style.opacity - dt, clamp((me.heat / C.heatCap - 0.7) * 1.2, 0, 0.35));
  const hd = $('hdir'); if (G.t - G.lastHurt < 0.9 && G.hurtDir !== undefined) { hd.style.opacity = 1 - (G.t - G.lastHurt) / 0.9; hd.style.transform = `rotate(${(-(G.hurtDir) + me.yaw + Math.PI) }rad)`; } else hd.style.opacity = 0;
  compass(); dnUpdate(); trinketUpdate(dt);
  hudT -= dt; if (hudT > 0) return; hudT = 0.08;
  let boss = null; for (const E of G.ev.values()) if (E.type === 'boss') boss = E;
  let tf = null; if (G.titanMode && G.titan) tf = G.titan === NET.myId ? (me.hp.core / me.max.core) : (G.rv.get(G.titan) || {}).hpf;
  $('boss').classList.toggle('hide', !boss && tf == null); $('boss').firstChild.textContent = boss ? 'JUGGERNAUT' : 'TITAN: ' + (G.titan === NET.myId ? 'YOU' : ((G.rv.get(G.titan) || {}).name || '')).toUpperCase(); if (boss || tf != null) $('bossbar').style.width = (boss ? boss.hpf : tf || 0) * 100 + '%';
  hackBarHud(boss); // a hacked crewmate's shield takes the boss bar (hack.js)
  const col = (k) => { if (!me.max[k] || me.hp[k] <= 0) return '#3a1010'; const v = me.hp[k] / me.max[k]; return v > 0.6 ? '#3fd6c8' : v > 0.3 ? '#ffc21a' : '#ff3b2f'; };
  $('lC').setAttribute('fill', col('core')); $('lLA').setAttribute('fill', col('la')); $('lRA').setAttribute('fill', col('ra')); $('lLG').setAttribute('fill', col('legs'));
  const pc = k => me.max[k] ? Math.max(0, Math.round(me.hp[k] / me.max[k] * 100)) + '%' : '--';
  const lt = `<span>CORE ${pc('core')} · ${upHud('core')}</span><span>L ARM ${me.hp.la > 0 ? pc('la') : 'LOST'}</span><span>R ARM ${me.hp.ra > 0 ? pc('ra') : 'LOST'}</span><span>LEGS ${me.hp.legs > 0 ? pc('legs') : 'CRIPPLED'} · ${upHud('legs')}</span>`;
  if ($('ltxt')._h !== lt) { $('ltxt').innerHTML = lt; $('ltxt')._h = lt; }
  const wl = me.hp.la > 0 && me.la ? (PAD.act ? 'LT · ' : TOUCH.act ? '' : 'L-click · ') + armLbl('la') : 'Left arm LOST', wr = me.hp.ra > 0 && me.ra ? armLbl('ra') + (PAD.act ? ' · RT' : TOUCH.act ? '' : ' · R-click') : 'Right arm LOST';
  if ($('wL')._h !== wl) { $('wL').innerHTML = wl; $('wL')._h = wl; } if ($('wR')._h !== wr) { $('wR').innerHTML = wr; $('wR')._h = wr; }
  supHud();
  const hp = clamp(me.heat / C.heatCap, 0, 1); $('heat').firstChild.style.width = hp * 100 + '%'; $('htx').textContent = me.lock > 0 ? 'LOCKED' : me.od > 0 ? 'OVERDRIVE' : Math.round(hp * 100) + '%';
  $('ult').firstChild.style.width = me.ult + '%'; $('utx').textContent = me.ult >= 100 ? 'READY' : Math.floor(me.ult) + '%';
  $('led1').className = 'led' + (f < 0.3 || me.hp.la <= 0 || me.hp.ra <= 0 ? ' on' : '');
  $('led2').className = 'led' + (me.lock > 0 || hp > 0.85 ? ' on' : '');
  for (const id of ['sL', 'sC', 'sR']) $(id).classList.toggle('flk', f < 0.25 && !me.down);
  $('xh').className = (G.aimE ? 'lock' : '') + (G.t - KC.t < 0.35 ? ' kill' : '');
  // wave readout
  if (G.vs) vsHud(); // the clock, the live scoreboard, the core and the spawn shield (versus.js)
  else if (G.kingMode) kingCrewHud(); // Junk King: the clock and the King's name (king.js)
  else { $('wv').textContent = G.wave ? `WAVE ${G.wave}` : 'GET READY';
  $('ws').textContent = dftWs() || (G.wstate === 'fight' ? `${G.alive} hostiles left` : G.wstate === 'clear' || G.wstate === 'break' || G.wstate === 'pre' ? `Next drop in ${Math.max(0, Math.ceil(G.wtimer))}s` : ''); } // dftWs: the salvage draft holds the break (draft.js)
  if (!G.vs) $('vsb').classList.add('hide'); $('wtip').textContent = !G.vs && G.wstate !== 'fight' ? 'Tip: ' + TIPS[Math.floor(G.t / 6) % TIPS.length] : '';
  radar();
}
// an arm's HUD name: the weapon, its Mk in the tier color and a green dot per mod (or a super's shots)
function armLbl(s) { const me = G.me, u = (me.up || {})[s], t = u ? u.t | 0 : 0, n = u && u.m ? u.m.length : 0; return esc(PARTS.arm[me[s]].name) + (t ? ` <b style="color:${hexCss(TIERS[t].col)}">${TIERS[t].n}</b>` : '') + (n ? ` <b style="color:${hexCss(MODCOL)}" title="${esc(u.m.map(k => MODS[k].name).join(', '))}">${'●'.repeat(n)}</b>` : '') + supCount(s) + frankLbl(s); }
// legs and core in the limb readout: 'Strider Legs Mk II ●'
function upHud(s) { const me = G.me, u = (me.up || {})[s], t = u ? u.t | 0 : 0, n = u && u.m ? u.m.length : 0; return esc(PARTS[s][me[s]].name) + (t ? ` <b style="color:${hexCss(TIERS[t].col)}">${TIERS[t].n}</b>` : '') + (n ? ` <b style="color:${hexCss(MODCOL)}">${'●'.repeat(n)}</b>` : ''); }
function radar() {
  const c = $('radar'), x = c.getContext('2d'), W = c.width, me = G.me, sc = W / 2 / 80;
  x.clearRect(0, 0, W, W); x.save(); x.translate(W / 2, W / 2);
  x.strokeStyle = '#1d5a5a'; x.lineWidth = 1; for (const r of [0.33, 0.66, 1]) { x.beginPath(); x.arc(0, 0, r * W / 2 - 2, 0, 7); x.stroke(); }
  const sweep = (G.t * 2) % 6.283; x.fillStyle = 'rgba(111,246,255,.08)'; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, W / 2 - 2, sweep, sweep + 0.6); x.fill();
  x.rotate(me.yaw);
  const dot = (wx, wz, col, r) => { const dx = (wx - me.x) * sc, dz = (wz - me.z) * sc; if (dx * dx + dz * dz > (W / 2 - 4) ** 2) return; x.fillStyle = col; x.beginPath(); x.arc(dx, dz, r, 0, 7); x.fill(); };
  for (const P of G.pv.values()) if (PROPS[P.type].grab && P.type !== 'barrel') dot(P.x, P.z, '#5a6a6a', 2.5);
  for (const K of G.kv.values()) dot(K.x, K.z, '#ffc21a', 4);
  const ec = ecss(); for (const E of G.ev.values()) dot(E.x, E.z, ec, 3 + E.s * 1.5);
  for (const v of G.rv.values()) dot(v.x, v.z, hackCol(v), 4);
  worldRadar(x, me, sc, W);
  vsRadar(x, me, sc, W); // the core and any bounty (versus.js)
  for (const M of COM.mk.values()) { const dx = clamp((M.x - me.x) * sc, -W / 2 + 6, W / 2 - 6), dz = clamp((M.z - me.z) * sc, -W / 2 + 6, W / 2 - 6); x.save(); x.translate(dx, dz); x.rotate(-me.yaw + Math.PI / 4); x.fillStyle = M.col; x.fillRect(-4, -4, 8, 8); x.strokeStyle = '#000'; x.lineWidth = 1.5; x.strokeRect(-4, -4, 8, 8); x.restore(); x.strokeStyle = M.col; x.globalAlpha = 1 - (G.t * 1.2 % 1); x.beginPath(); x.arc(dx, dz, 6 + (G.t * 1.2 % 1) * 10, 0, 7); x.stroke(); x.globalAlpha = 1; }
  x.restore();
  x.fillStyle = vsCol(me); x.beginPath(); x.moveTo(W / 2, W / 2 - 7); x.lineTo(W / 2 - 5, W / 2 + 5); x.lineTo(W / 2 + 5, W / 2 + 5); x.fill();
}
function tagsUpdate() {
  const v3 = new THREE.Vector3(), w = innerWidth, h = innerHeight;
  for (const v of G.rv.values()) {
    v3.set(v.x, v.y + 6.2, v.z).project(R.cam);
    const show = v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1;
    v.tag.style.display = show ? '' : 'none'; if (!show) continue;
    v.tag.style.left = ((v3.x + 1) / 2 * w) + 'px'; v.tag.style.top = ((1 - v3.y) / 2 * h) + 'px';
    const t = esc(v.name) + upTag(v.info) + (v.dead ? '<em>SCRAPPED</em>' : v.down ? (G.vs ? '' : '<em>DOWN: hold E near them</em>') : vsTag(v) + hackTag(v)); if (v.tag._h !== t) { v.tag.innerHTML = t; v.tag._h = t; }
  }
}
const EBARS = [];
function enemyBars() {
  const v3 = new THREE.Vector3(), w = innerWidth, h = innerHeight, me = G.me; let n = 0;
  // elites always show their bar, with their name tag in their color (a boss elite only its tag)
  const list = [...G.ev.values()].filter(E => (E.hpf < 0.999 || E.el & 31) && (E.type !== 'boss' || E.el & 31)).map(E => [E, Math.hypot(E.x - me.x, E.z - me.z)]).filter(a => a[1] < 70).sort((a, b) => a[1] - b[1]).slice(0, 8);
  for (const [E, d] of list) {
    v3.set(E.x, E.y + 5.6 * E.s, E.z).project(R.cam); if (v3.z > 1 || Math.abs(v3.x) > 1 || Math.abs(v3.y) > 1) continue;
    let b = EBARS[n]; if (!b) { b = document.createElement('div'); b.className = 'eb'; b.innerHTML = '<i></i><b style="position:absolute;left:50%;bottom:7px;transform:translateX(-50%);font-size:11px;font-weight:700;letter-spacing:.06em;white-space:nowrap;text-shadow:0 1px 3px #000"></b>'; $('tags').appendChild(b); EBARS[n] = b; }
    const X = E.el & 31 ? elNames(E.el) : null, tg = X ? X.map(A => A.name).join(' ').toUpperCase() + ' ' + (ENEMIES[E.type] || {}).name.toUpperCase() : '';
    if (b._t !== tg) { b._t = tg; b.lastChild.textContent = tg; b.lastChild.style.color = X ? '#' + X[0].col.toString(16).padStart(6, '0') : ''; }
    b.style.display = ''; b.style.left = ((v3.x + 1) / 2 * w) + 'px'; b.style.top = ((1 - v3.y) / 2 * h) + 'px'; b.style.width = Math.max(24, 70 - d) + 'px'; b.firstChild.style.width = (E.type === 'boss' ? 0 : E.hpf * 100) + '%'; b.style.background = E.type === 'boss' ? 'transparent' : ''; b.style.borderColor = E.type === 'boss' ? 'transparent' : ''; n++;
  }
  for (let i = n; i < EBARS.length; i++) EBARS[i].style.display = 'none';
}
function feed(html) { const d = document.createElement('div'); d.innerHTML = html; $('feed').prepend(d); while ($('feed').children.length > 6) $('feed').lastChild.remove(); setTimeout(() => d.remove(), 6200); }
let bannerTO;
function banner(t, sub, dur = 1.6) { const b = $('banner'); b.innerHTML = esc(t) + (sub ? `<small>${esc(sub)}</small>` : ''); b.style.opacity = 1; clearTimeout(bannerTO); bannerTO = setTimeout(() => b.style.opacity = 0, dur * 1000); }
// crew table: the host is marked, everyone else shows their round trip to the host (from the host's pings)
function crewTable() {
  if (G.kingMode) return kingCrewTable(); // Junk King: the King on top (king.js)
  if (G.vs) return vsCrewTable(); // versus: score, scraps and downs, best first (versus.js)
  const rows = [[G.me.name, G.me, NET.myId]].concat([...G.rv.values()].map(v => [v.name, v, v.id])), hid = NET.host ? NET.myId : 'h' + NET.code, P = G.pings || {};
  const ping = id => { if (!NET.online) return '<td class="pg">solo</td>'; if (id === hid) return '<td class="pg"><span class="hst">HOST</span></td>'; const v = +P[id]; return Number.isFinite(v) && v >= 0 ? `<td class="pg ${v < 90 ? 'ok' : v < 180 ? 'mid' : 'bad'}">${Math.round(v)} ms</td>` : '<td class="pg">--</td>'; };
  $('tab').innerHTML = `<table><tr><th>Pilot</th><th>Ping</th><th>Status</th><th>Left</th><th>Right</th><th>Legs</th><th>Core</th></tr>${rows.map(([n, v, id]) => { const i = v.info || v; return `<tr><td style="color:${paintCss(v.color)}"><i style="background:${paintCss(v.color)}"></i>${esc(n)}${id === NET.myId ? ' (you)' : ''}</td>${ping(id)}<td>${v.dead ? 'SCRAPPED' : v.down ? 'DOWN' : 'OK'}</td><td>${esc(partName('la', i.la))}</td><td>${esc(partName('ra', i.ra))}</td><td>${esc(partName('legs', i.legs))}</td><td>${esc(partName('core', i.core))}</td></tr>`; }).join('')}</table>`;
}
// the host times a round trip to each pilot every 2 s and shares the results
let pingT = 0;
function pingTick() {
  const now = performance.now(); if (!NET.host || !NET.online || now < pingT) return; pingT = now + 2000;
  for (const id of H.pl.keys()) if (id !== NET.myId) toOne(id, { t: 'png', c: now });
  const p = {}; for (const q of H.pl.values()) p[q.id] = q.id === NET.myId ? 0 : q.ping ?? -1; emitAll({ t: 'pings', p });
}
// ---------- compass strip: headings, enemies, crew and parts on a band at the top ----------
function compass() {
  const c = $('cmp'), x = c.getContext('2d'), W = c.width, Hh = c.height, me = G.me, hd = -me.yaw, half = Math.PI * 0.5, px = a => W / 2 + a / half * (W / 2 - 8);
  x.clearRect(0, 0, W, Hh); x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 15) {
    const a = angDiff(hd, d * Math.PI / 180); if (Math.abs(a) > half) continue; const X = px(a); x.globalAlpha = 1 - Math.pow(Math.abs(a) / half, 3);
    if (d % 90 === 0) { x.font = '700 15px Oxanium,"Chakra Petch",sans-serif'; x.fillStyle = d === 0 ? '#ffc21a' : '#fff'; x.fillText('NESW'[d / 90], X, 12); }
    else if (d % 45 === 0) { x.font = '600 11px Oxanium,"Chakra Petch",sans-serif'; x.fillStyle = '#9fe'; x.fillText(['NE', 'SE', 'SW', 'NW'][(d - 45) / 90], X, 12); }
    else { x.fillStyle = '#6aa'; x.fillRect(X - 0.5, 8, 1, 8); }
  }
  const mark = (wx, wz, col, r, shape) => { const b = Math.atan2(wx - me.x, -(wz - me.z)), a = angDiff(hd, b); if (Math.abs(a) > half) return; const X = px(a); x.globalAlpha = 1 - Math.pow(Math.abs(a) / half, 3) * 0.7; x.fillStyle = col; x.beginPath(); if (shape === 2) { x.moveTo(X, 17); x.lineTo(X + r, 17 + r); x.lineTo(X, 17 + r * 2); x.lineTo(X - r, 17 + r); } else if (shape) { x.moveTo(X, 23); x.lineTo(X - r, 23 + r * 1.6); x.lineTo(X + r, 23 + r * 1.6); } else x.arc(X, 27, r, 0, 7); x.fill(); };
  for (const K of G.kv.values()) if (Math.hypot(K.x - me.x, K.z - me.z) < 90) mark(K.x, K.z, '#ffc21a', 2.5);
  const ec = ecss(); for (const E of G.ev.values()) if (Math.hypot(E.x - me.x, E.z - me.z) < 120) mark(E.x, E.z, ec, E.s > 2 ? 6 : 3.5, 1);
  for (const v of G.rv.values()) if (!v.dead) mark(v.x, v.z, hackCol(v), 4);
  vsCompass(mark); // the core and any bounty (versus.js)
  hackCompass(mark); // a magnet storm's point (hack.js)
  for (const M of COM.mk.values()) mark(M.x, M.z, M.col, 6, 2);
  x.globalAlpha = 1;
}
// ---------- floating damage numbers: one number per target, adding up while the hits keep coming ----------
const DN = [], DNV = new THREE.Vector3();
function dmgNums(h) {
  if (CFG.dnum === 0 || !G.me || G.mode !== 'game' || !Array.isArray(h)) return;
  for (const [id, zone, dmg] of h) {
    const T = typeof id === 'number' ? G.ev.get(id) : typeof id === 'string' && id[0] === 'r' ? G.rv.get(id.slice(1)) : null; if (!T || !(dmg > 0) || (typeof id === 'string' && T.fl & 128)) continue; // nothing lands on a spawn shield
    const crit = zone === 'vent', v = dmg * (typeof id === 'string' ? (crit ? 0.6 : 0.45) : crit ? 3 : 1); let n = DN.find(d => d.T === T && G.t - d.t0 < 0.4);
    if (!n) { const el = document.createElement('b'); $('dnums').appendChild(el); n = { T, v: 0, crit: false, born: G.t, el, ox: rnd(-0.8, 0.8), x: T.x, z: T.z, y: (T.y || 0) + 5.4 * (T.s || 1) }; DN.push(n); }
    n.v += v; n.t0 = G.t; n.crit = n.crit || crit; n.el.textContent = Math.round(n.v); n.el.className = n.crit ? 'cr' : '';
  }
  while (DN.length > 24) DN.shift().el.remove();
}
function dnUpdate() {
  const w = innerWidth, h = innerHeight;
  for (let i = DN.length - 1; i >= 0; i--) {
    const n = DN[i], age = G.t - n.born, idle = G.t - n.t0; if (idle > 0.9) { n.el.remove(); DN.splice(i, 1); continue; }
    if (G.ev.has(n.T.id) || G.rv.has(n.T.id)) { n.x = n.T.x; n.z = n.T.z; }
    DNV.set(n.x + n.ox, n.y + Math.min(age, 1.2) * 1.4, n.z).project(R.cam); if (DNV.z > 1) { n.el.style.opacity = 0; continue; }
    const pop = 1 + Math.max(0, 0.35 - idle) * 1.2;
    n.el.style.left = ((DNV.x + 1) / 2 * w) + 'px'; n.el.style.top = ((1 - DNV.y) / 2 * h) + 'px'; n.el.style.opacity = clamp(1 - (idle - 0.5) / 0.4, 0, 1); n.el.style.transform = `translate(-50%,-50%) scale(${pop.toFixed(2)})`;
  }
}
function dnClear() { for (const n of DN) n.el.remove(); DN.length = 0; }
// ---------- kill confirmation: a stamp under the crosshair, counting quick multi-kills ----------
const KC = { t: -9, n: 0 };
function killConfirm(name, pilot) {
  if (!G.me || G.mode !== 'game') return; const k = $('kc'); KC.n = G.t - KC.t < 4 ? KC.n + 1 : 1; KC.t = G.t;
  k.firstChild.textContent = (pilot ? 'PILOT SCRAPPED' : 'SCRAPPED') + (KC.n > 1 ? ' ×' + KC.n : ''); $('kcn').textContent = name || '';
  k.classList.remove('on'); void k.offsetWidth; k.classList.add('on'); sfx('crit', 0.5);
}
// ---------- the cockpit trinket: stands on the dash (the dice hang from the roof) and sways with every step, turn and hit ----------
const TRK = { m: null, a: 0, b: 0, va: 0, vb: 0, pl: 0, pf: 0, py: 0, dh: 140, dT: 0 };
function cockpitTrinket() {
  if (TRK.m) { R.cam.remove(TRK.m); TRK.m = null; } const L = lookCfg(G.me); if (!L.trink) return;
  const g = trinketModel(L.trink, L.color, L.trim); g.traverse(m => { if (m.isMesh) m.renderOrder = 2; }); R.cam.add(g); TRK.m = g; TRK.kind = L.trink; TRK.a = TRK.b = TRK.va = TRK.vb = 0; TRK.py = G.me.yaw;
}
function trinketUpdate(dt) {
  const g = TRK.m, me = G.me; if (!g || !me || dt <= 0) return;
  g.visible = !FC.on && !me.dead && !G.spec;
  if ((TRK.dT -= dt) <= 0) { TRK.dT = 0.5; const d = $('dash'); TRK.dh = d ? d.getBoundingClientRect().height : 140; }
  const D = 1.5, tv = Math.tan(R.cam.fov * Math.PI / 360) * D, th = tv * R.cam.aspect, hang = TRK.kind === 2;
  g.position.set((hang ? -0.42 : -0.2) * th, (hang ? 0.86 : -1 + 2 * (TRK.dh - 4) / innerHeight) * tv, -D); g.scale.setScalar(tv * 0.5);
  const cy = Math.cos(me.yaw), sy = Math.sin(me.yaw), lat = me.vx * cy - me.vz * sy, fwd = -(me.vx * sy + me.vz * cy), idt = 1 / Math.max(dt, 1e-3);
  const ax = clamp((lat - TRK.pl) * idt, -60, 60), af = clamp((fwd - TRK.pf) * idt, -60, 60), yr = clamp(angDiff(TRK.py, me.yaw) * idt, -8, 8); TRK.pl = lat; TRK.pf = fwd; TRK.py = me.yaw;
  const k = hang ? 30 : 80, c = hang ? 1.6 : 3, sh = CFG.shake === 0 ? 0 : FX.shake, step = Math.sin(me.bob * 2) * Math.min(Math.hypot(me.vx, me.vz) / 10, 1);
  TRK.va += (-k * TRK.a - c * TRK.va + af * 0.045 - (G.dip || 0) * 18 + step * 2.2 + rnd(-1, 1) * sh * 14) * dt;
  TRK.vb += (-k * TRK.b - c * TRK.vb + ax * 0.045 - yr * 0.9 + rnd(-1, 1) * sh * 14) * dt;
  TRK.a = clamp(TRK.a + TRK.va * dt, -0.8, 0.8); TRK.b = clamp(TRK.b + TRK.vb * dt, -0.8, 0.8);
  const sw = g.userData.sw; sw.rotation.x = TRK.a; sw.rotation.z = TRK.b + (TRK.kind === 4 ? Math.sin(G.t * 3) * 0.12 : 0);
}
function bootSequence() {
  const b = $('boot'); b.style.opacity = 1; b.classList.remove('hide');
  ['sL', 'sC', 'sR'].forEach(id => $(id).classList.add('off'));
  const lines = ['SCRAPWAR OS 0.9 ............ OK', 'REACTOR IGNITION ........... OK', 'LIMB SERVOS ................ OK', 'WEAPON BUS ................. ARMED', 'GLASS INTEGRITY ............ 100%', '', 'PILOT ' + G.me.name.toUpperCase() + ', THE YARD IS YOURS.'];
  let i = 0; b.textContent = '';
  const step = () => {
    if (i < lines.length) { b.textContent += lines[i] + '\n'; sfx('boot', 0.6); if (i === 1) $('sL').classList.remove('off'); if (i === 2) $('sC').classList.remove('off'); if (i === 3) $('sR').classList.remove('off'); i++; setTimeout(step, 230); }
    else { b.style.opacity = 0; setTimeout(() => b.classList.add('hide'), 600); }
  };
  step();
}

// ---------- garage / menu ----------
const MENU = { scene: null, cam: null, peds: [], t: 0, rot: 0, spin: 0, dragT: -99, drag: null };
function menuInit() {
  const S = new THREE.Scene(); MENU.scene = S; S.background = skyTexture(); S.fog = new THREE.Fog(0x6a3226, 20, 90);
  S.add(new THREE.HemisphereLight(0xffb27a, 0x2a1d18, 0.9));
  const d = new THREE.DirectionalLight(0xffa060, 1.4); d.position.set(-10, 14, 8); d.castShadow = true; d.shadow.mapSize.set(1024, 1024); S.add(d);
  const sp = new THREE.SpotLight(0xffe0b0, 1.2, 60, 0.5, 0.6); sp.position.set(0, 22, 12); S.add(sp);
  const g = new THREE.Mesh(new THREE.CircleGeometry(60, 40), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 1 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; S.add(g);
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.28, r = 28 + rnd(10); const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(3, 8), rnd(4, 12), 5), mat(0x2a1a14)); m.position.set(Math.cos(a) * r, 2, Math.sin(a) * r - 10); S.add(m); }
  MENU.cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200); R.menuCam = MENU.cam;
}
function menuMechs(list) {
  MENU.sig = '';
  const was = MENU.peds.map(p => p.sig); for (const p of MENU.peds) { disposeMech(p.M); MENU.scene.remove(p.ped); }
  MENU.peds = [];
  const n = list.length, gap = 7;
  list.forEach((c, i) => {
    const M = buildMech(Object.assign({ la: c.la, ra: c.ra, legs: c.legs, core: c.core }, lookCfg(c)));
    const x = (i - (n - 1) / 2) * gap; M.root.position.set(x, 0.6, 0); MENU.scene.add(M.root);
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3, 0.6, 24), mat(0x2a2c30, { metalness: 0.7 })); ped.position.set(x, 0.3, 0); ped.receiveShadow = true; MENU.scene.add(ped);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.08, 6, 40), glow(paintOf(c.color))); ring.rotation.x = Math.PI / 2; ring.position.y = 0.62; ped.add(ring); ring.position.set(0, 0.31, 0);
    const sig = [c.la, c.ra, c.legs, c.core].join(); if (was[i] && was[i] !== sig) mechFlex(M); // a part changed: the mech flexes it
    MENU.peds.push({ M, ped, sig });
  });
  MENU.span = Math.max(1, n);
}
function menuRender(dt) {
  MENU.t += dt; const span = MENU.span || 1, narrow = innerWidth < 760 && innerHeight > 500; // a phone held sideways keeps the two-column garage
  const dist = span === 1 ? 13 : 15 + span * 3.2, a = Math.sin(MENU.t * 0.15) * 0.35;
  const off = narrow ? 0 : 0.32 * dist * (innerWidth / innerHeight) * 0.35;
  MENU.cam.position.set(Math.sin(a) * dist + off, 5.5 + span * 0.4, Math.cos(a) * dist);
  MENU.cam.lookAt(off, 3.2, 0);
  // the pedestals turn on their own until the pilot drags them (mouse, touch or the right stick), then coast to a stop and wait a moment
  if (!MENU.drag) { MENU.rot += MENU.spin * dt; MENU.spin *= Math.exp(-dt * 3.5); if (MENU.t - MENU.dragT > 4) MENU.rot += dt * 0.4; }
  MENU.peds.forEach((p, i) => { p.M.root.rotation.y = MENU.rot + i; animMech(p.M, dt, 0, MENU.t); });
  post(MENU.scene, MENU.cam);
}
// stat bars: a short label, a bar filled to f (0..1) and an optional value. 'hot' bars are costs, drawn warm
function statBar(label, f, val, hot) { return `<span class="st${hot ? ' hot' : ''}"><em>${label}</em><i><b style="width:${Math.round(clamp(f, 0.04, 1) * 100)}%"></b></i>${val !== undefined ? `<u>${val}</u>` : ''}</span>`; }
function partBars(kind, id) {
  if (kind === 'arm') { const a = armStat(id); return [['DMG', a.dps / 110], ['RANGE', Math.sqrt(a.range / 240)], ['HEAT', a.hps / 35, 1], ['ARMOR', a.armor / 190]]; }
  if (kind === 'legs') { const L = PARTS.legs[id]; return [['SPEED', L.speed / 14.5], ['JUMP', L.jump / 13], ['ARMOR', L.armor / 190], ['GRIP', L.acc / 11]]; }
  const C = PARTS.core[id]; return [['ARMOR', C.armor / 190], ['SINK', C.heatCap / 150], ['COOL', C.cool / 44], ['CHARGE', C.ult / 1.9]];
}
// cycling a part shows what changed against the part it replaced, in the pickup prompt's green and red
function cmpHtml(slot, kind) {
  const C = G.cmp; if (!C || C.slot !== slot || C.prev === CFG[slot]) return '';
  const d = partDiff(kind, CFG[slot], C.prev); return `<div class="cmp"><em>vs ${esc(partName(slot, C.prev))}:</em>${d.length ? d.map(([l, v, good]) => `<span class="${good ? 'up' : 'dn'}">${v > 0 ? '+' : ''}${v} ${l}</span>`).join('') : '<em>same numbers</em>'}</div>`;
}
function slotsHtml() {
  return SLOTS.map(([slot, kind, label]) => { const P = PARTS[kind][CFG[slot]], n = Object.keys(PARTS[kind]), i = n.indexOf(CFG[slot]) + 1; return `<div class="slot"><b>${label}<small>${i}/${n.length}</small></b><button data-s="${slot}" data-d="-1" aria-label="Previous ${label}">‹</button><div class="nm">${esc(P.name)}<small>${esc(P.desc)}</small><div class="mini">${partBars(kind, CFG[slot]).map(b => statBar(b[0], b[1], undefined, b[2])).join('')}</div>${cmpHtml(slot, kind)}</div><button data-s="${slot}" data-d="1" aria-label="Next ${label}">›</button></div>`; }).join('');
}
function summaryHtml() {
  const S = loadoutStat(CFG), su = S.sustain, B = G.cmp && G.cmp.stat;
  const dl = (k, f = 1, hiGood = true) => { if (!B || !Number.isFinite(S[k]) || !Number.isFinite(B[k])) return ''; const v = Math.round((S[k] - B[k]) * f) / f; return Math.abs(v) < 0.5 / f ? '' : `<small class="${(v > 0) === hiGood ? 'up' : 'dn'}">${v > 0 ? '+' : ''}${v}</small>`; };
  return statBar('Firepower', S.dps / 200, Math.round(S.dps) + ' dps' + dl('dps')) + statBar('Range', Math.sqrt(S.range / 240), Math.round(S.range) + ' m' + dl('range')) + statBar('Armor', S.armor / 650, Math.round(S.armor) + dl('armor')) + statBar('Speed', S.speed / 14.5, S.speed + ' m/s' + dl('speed', 10)) + statBar('Jump', S.jump / 13, S.jump + dl('jump')) + statBar('Heat', su === Infinity ? 0.04 : clamp(1 - su / 25, 0.04, 1), su === Infinity ? 'runs cool' : 'hot in ' + Math.max(1, Math.round(su)) + 's', 1);
}
function classHtml() {
  const C = CLASSES[CFG.cls], same = C && SLOTS.every(([slot]) => C[slot] === CFG[slot]);
  return `<div class="cls">${Object.entries(CLASSES).map(([k, c]) => `<button data-cls="${k}" class="${k === CFG.cls ? 'on' : ''}" aria-pressed="${k === CFG.cls}">${c.name}</button>`).join('')}</div><p class="perk"><b>Perk:</b> ${esc(C ? C.perk : '')}${same ? '' : ' <span>· custom loadout</span>'}</p>`;
}
// ---------- look: every color row is presets plus a free picker; patterns, decal spots and trinkets are chips ----------
CFG.shake = CFG.shake ?? 1; CFG.dnum = CFG.dnum ?? 1; CFG.hs = clamp(+CFG.hs || 1, 0.8, 1.3); CFG.ecol = ixOf(CFG.ecol, ENEMYCOLS.length); Object.assign(CFG, lookOf(CFG));
const LOOKROWS = { color: ['paints', PAINTS, 'pcol', 'Paint', null], trim: ['trims', TRIMS, 'tcol', 'Trim', TRIMNAMES], visor: ['visors', VISORS, 'vcol', 'Visor', VISORNAMES] };
function swatchRow(key) {
  const [, list, pid, label, names] = LOOKROWS[key], cur = CFG[key], custom = typeof cur === 'string', attr = key === 'color' ? 'data-c' : `data-k="${key}" data-i`;
  return list.map((c, i) => `<button class="sw${!custom && cur === i ? ' on' : ''}" ${attr}="${i}" style="background:${colCss(i, list)}" aria-label="${label} ${names ? names[i] : i + 1}" title="${names ? names[i] : ''}"></button>`).join('') + `<label class="sw pick${custom ? ' on' : ''}" title="Any color" style="${custom ? 'background:' + colCss(cur, list) : ''}"><input type="color" id="${pid}" data-k="${key}" value="${colCss(cur, list)}" aria-label="Pick any ${label.toLowerCase()} color"></label>`;
}
const chips = (list, key, cur, pre) => list.map((n, i) => `<button class="chip${i === cur ? ' on' : ''}" data-${key}="${i}" aria-pressed="${i === cur}">${pre ? pre(i) : ''}${n}</button>`).join('');
// presets: three named slots in this browser, holding the class, the parts and the whole look
const PRESETKEY = 'scrapwar.presets', PKEYS = ['cls', 'la', 'ra', 'legs', 'core', 'color', 'trim', 'visor', 'pat', 'trink', 'decal', 'dpos'];
let PRESETS = []; try { PRESETS = JSON.parse(localStorage.getItem(PRESETKEY) || '[]'); } catch (e) { } if (!Array.isArray(PRESETS)) PRESETS = [];
function presetsHtml() {
  return [0, 1, 2].map(i => { const P = PRESETS[i] && typeof PRESETS[i] === 'object' ? PRESETS[i] : null, L = P && lookOf(P); return `<div class="pset"><button data-pl="${i}"${P ? '' : ' disabled'} aria-label="Load preset ${i + 1}">${P ? `<i style="background:${paintCss(L.color)};box-shadow:0 0 0 3px ${colCss(L.trim, TRIMS)}"></i><span>${esc(String(P.name || 'Preset ' + (i + 1)).slice(0, 16))}</span><small>${esc(partName('la', P.la))} · ${esc(partName('ra', P.ra))}</small>` : `<span style="color:var(--dim)">Empty slot ${i + 1}</span>`}</button><button class="sv" data-psv="${i}" aria-label="Save to slot ${i + 1}">${P ? 'Save over' : 'Save'}</button></div>`; }).join('');
}
function savePreset(i) {
  const P = { name: ($('pname').value.replace(/[<>]/g, '').trim() || `${(CLASSES[CFG.cls] || {}).name || 'Mech'} ${i + 1}`).slice(0, 16) }; for (const k of PKEYS) P[k] = CFG[k];
  PRESETS[i] = P; try { localStorage.setItem(PRESETKEY, JSON.stringify(PRESETS)); } catch (e) { } $('pname').value = ''; renderGarage(); msg(`Saved "${P.name}" to slot ${i + 1}.`);
}
function loadPreset(i) {
  const P = PRESETS[i]; if (!P) return; G.cmp = null;
  for (const [slot, kind] of SLOTS) if (PARTS[kind][P[slot]]) CFG[slot] = P[slot]; if (CLASSES[P.cls]) CFG.cls = P.cls; Object.assign(CFG, lookOf(P)); cfgChanged(); msg(`Loaded "${String(P.name || '').slice(0, 16)}".`);
}
// randomize: a pleasing look (a bold paint, a darker or contrasting trim, a visor that glows against both); with all, a random class and parts too
function randomize(all) {
  G.cmp = null; const hx = (h, s, l) => '#' + new THREE.Color().setHSL((h + 1) % 1, s, l).getHexString(), h = Math.random();
  CFG.color = Math.random() < 0.35 ? Math.floor(Math.random() * PAINTS.length) : hx(h, rnd(0.5, 0.9), rnd(0.38, 0.58));
  CFG.trim = Math.random() < 0.5 ? Math.floor(Math.random() * TRIMS.length) : hx(h + pick([0, 0.5, 0.08]), rnd(0.2, 0.6), rnd(0.12, 0.3));
  CFG.visor = Math.random() < 0.6 ? Math.floor(Math.random() * VISORS.length) : hx(h + 0.5, 1, 0.6);
  CFG.pat = Math.random() < 0.3 ? 0 : 1 + Math.floor(Math.random() * (PATTERNS.length - 1)); CFG.trink = Math.floor(Math.random() * TRINKETS.length);
  CFG.decal = Math.floor(Math.random() * DECALS.length); CFG.dpos = Math.floor(Math.random() * (DECALPOS.length - 1));
  if (all) { CFG.cls = pick(Object.keys(CLASSES)); for (const [slot, kind] of SLOTS) CFG[slot] = pick(Object.keys(PARTS[kind])); }
  cfgChanged();
}
function renderGarage() {
  for (const k in LOOKROWS) $(LOOKROWS[k][0]).innerHTML = swatchRow(k);
  const pa = paintCss(CFG.color), tb = '#' + patCol(paintOf(CFG.color), colOf(CFG.trim, TRIMS)).toString(16).padStart(6, '0');
  $('pats').innerHTML = chips(PATTERNS, 'pat', CFG.pat, i => `<i class="pv${i}" style="--a:${pa};--b:${tb}"></i>`);
  $('dposs').innerHTML = chips(DECALPOS, 'dp', CFG.dpos); $('trinks').innerHTML = chips(TRINKETS, 'tk', CFG.trink); $('presets').innerHTML = presetsHtml();
  $('decals').innerHTML = DECALS.map((d, i) => `<button class="dc${i === CFG.decal ? ' on' : ''}" data-d="${i}" aria-label="Decal ${i + 1}">${d}</button>`).join('');
  $('slots').innerHTML = slotsHtml(); $('slots2').innerHTML = slotsHtml();
  $('cls').innerHTML = $('cls2').innerHTML = classHtml(); $('sum').innerHTML = $('sum2').innerHTML = summaryHtml();
  if (G.mode === 'menu') menuMechs([CFG]);
}
function cfgChanged() { saveCfg(); renderGarage(); if (G.mode === 'lobby') toHost({ t: 'info', p: myInfo() }); }
function cycle(slot, d) { const kind = SLOTKIND[slot], ks = Object.keys(PARTS[kind]), prev = CFG[slot], stat = loadoutStat(CFG); CFG[slot] = ks[(ks.indexOf(CFG[slot]) + d + ks.length) % ks.length]; G.cmp = { slot, prev: G.cmp && G.cmp.slot === slot ? G.cmp.prev : prev, stat: G.cmp && G.cmp.slot === slot ? G.cmp.stat : stat }; cfgChanged(); }
function pickClass(k) { const C = CLASSES[k]; if (!C) return; G.cmp = null; CFG.cls = k; for (const [slot] of SLOTS) CFG[slot] = C[slot]; cfgChanged(); }
function renderLobby() {
  if (G.mode !== 'lobby') return;
  const RO = G.roster || [], ids = new Set(RO.map(p => p.id)), now = performance.now();
  // who came and went, as quiet lines in the chat
  if (LOB.seen) { for (const p of RO) if (!LOB.seen.has(p.id) && p.id !== NET.myId) chatLine(`<span class="sys">${esc(p.name)} joined</span>`); for (const [id, n] of LOB.seen) if (!ids.has(id)) chatLine(`<span class="sys">${esc(n)} left</span>`); }
  LOB.seen = new Map(RO.map(p => [p.id, p.name]));
  $('plist').innerHTML = RO.map(p => { const L = lookOf(p), E = LOB.emo[p.id]; return `<li><i class="chipc" style="background:linear-gradient(135deg,${paintCss(L.color)} 55%,${colCss(L.trim, TRIMS)} 55%);--v:${colCss(L.visor, VISORS)}"></i><span>${esc(p.name)}${p.id === NET.myId ? ' (you)' : ''}${Object.prototype.hasOwnProperty.call(CLASSES, p.cls) ? ` <em>${CLASSES[p.cls].name}</em>` : ''}${E && now - E.t < 3200 ? `<span class="emo">${esc(E.x)}</span>` : ''}<span class="lks">${PATTERNS[L.pat]}${L.trink ? ' · ' + TRINKETS[L.trink] : ''}</span></span><small>${esc(partName('la', p.la))} · ${esc(partName('ra', p.ra))}<br>${esc(partName('legs', p.legs))} · ${esc(partName('core', p.core))}</small><em class="rd${p.rdy ? ' on' : ''}">${p.rdy ? 'READY' : 'NOT READY'}</em></li>`; }).join('');
  $('pcount').textContent = `${RO.length} / 6`;
  $('bStart').classList.toggle('hide', !NET.host); $('bMode').classList.toggle('hide', !NET.host);
  const mode = G.lobbyMode || 'coop', o = NET.host ? myOpts() : cleanOpts(G.lobbyOpts);
  $('bMode').textContent = 'Mode: ' + MODES[mode][0]; $('lmode').textContent = (NET.host ? '' : MODES[mode][0] + '. ') + MODES[mode][1].replace('20 minutes', o.vt + ' minutes') + vsLobbyNote(mode, o);
  vsLobby(RO, mode); // the two team columns (versus.js)
  kingLobby(RO, mode); // the King slot (king.js)
  syncOpts();
  const me = RO.find(p => p.id === NET.myId), rdy = !!(me && me.rdy), nr = RO.filter(p => p.rdy).length, cd = G.lobbyCd | 0, lc = $('lcd');
  $('bReady').textContent = rdy ? 'Ready! (press to cancel)' : 'Ready up'; $('bReady').classList.toggle('on', rdy); $('bReady').setAttribute('aria-pressed', rdy);
  lc.classList.toggle('hide', !cd); if (cd && cd !== LOB.shown) { lc.innerHTML = `STARTING IN ${cd}<small>Everyone is ready. Cancel your ready to stop the clock</small>`; lc.classList.remove('pulse'); void lc.offsetWidth; lc.classList.add('pulse'); uiSnd('tick'); } LOB.shown = cd;
  $('lmsg').textContent = `${nr} of ${RO.length} ready. ` + (NET.host ? 'Share the code or the invite link. The match starts when everyone is ready, or press Start now.' : 'The host picks the mode and the options.');
  // the pedestals only rebuild when a mech or its look changes, not on every ready or countdown tick
  const sig = JSON.stringify(RO.map(p => [p.id, p.la, p.ra, p.legs, p.core, lookOf(p)]));
  if (sig !== MENU.sig || !RO.length) { menuMechs(RO.length ? RO : [CFG]); MENU.sig = sig; }
}
function msg(t) { $('msg').textContent = t; }
function toLobby() { $('lookaway').appendChild($('lookbox')); G.mode = 'lobby'; MENU.sig = ''; $('garage').classList.add('hide'); $('lobby').classList.remove('hide'); $('lcode').textContent = NET.code; renderLobby(); }
function toMenu() {
  $('pause').classList.add('hide'); G.wasLocked = false;
  netLeave(); G.mode = 'menu'; G.roster = []; G.lobbyMode = G.lobbyTms = G.lobbyKg = null; LOB.seen = null; LOB.emo = {}; LOB.end = LOB.cd = 0; G.lobbyOpts = null; G.lobbyCd = 0; $('lchatlog').innerHTML = ''; $('lcd').classList.add('hide'); $('lookhome').appendChild($('lookbox')); $('hud').classList.add('hide'); $('over').classList.add('hide'); $('menu').classList.remove('hide'); $('garage').classList.remove('hide'); $('lobby').classList.add('hide');
  if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) { }
  cleanupMatch(); renderGarage();
}
function wireMenu() {
  $('name').value = CFG.name || ''; $('name').addEventListener('input', e => { CFG.name = e.target.value.replace(/[<>]/g, ''); saveCfg(); });
  $('panel').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; audioInit();
    if (b.dataset.c !== undefined) { CFG.color = +b.dataset.c; cfgChanged(); }
    else if (b.classList.contains('dc')) { CFG.decal = +b.dataset.d; cfgChanged(); }
    else if (b.dataset.k && b.dataset.i !== undefined) { CFG[b.dataset.k] = +b.dataset.i; cfgChanged(); }
    else if (b.dataset.pat !== undefined) { CFG.pat = +b.dataset.pat; cfgChanged(); }
    else if (b.dataset.dp !== undefined) { CFG.dpos = +b.dataset.dp; cfgChanged(); }
    else if (b.dataset.tk !== undefined) { CFG.trink = +b.dataset.tk; cfgChanged(); }
    else if (b.dataset.pl !== undefined) loadPreset(+b.dataset.pl);
    else if (b.dataset.psv !== undefined) savePreset(+b.dataset.psv);
    else if (b.id === 'bRandLook' || b.id === 'bRandAll') randomize(b.id === 'bRandAll');
    else if (b.dataset.cls) pickClass(b.dataset.cls);
    else if (b.dataset.s) cycle(b.dataset.s, +b.dataset.d);
  });
  // free paint: the picker previews live on the pedestal, and the crew hears about it when you let go
  let pcT = 0;
  const pk = e => e.target.type === 'color' && LOOKROWS[e.target.dataset.k] && HEXRE.test(e.target.value) ? e.target.dataset.k : null;
  $('panel').addEventListener('input', e => { const k = pk(e); if (!k) return; CFG[k] = e.target.value.toLowerCase(); const l = e.target.parentNode; l.style.background = CFG[k]; l.classList.add('on'); for (const b of $(LOOKROWS[k][0]).querySelectorAll('button.sw')) b.classList.remove('on'); clearTimeout(pcT); pcT = setTimeout(() => { saveCfg(); if (G.mode === 'menu') menuMechs([CFG]); }, 80); });
  $('panel').addEventListener('change', e => { const k = pk(e); if (k) { CFG[k] = e.target.value.toLowerCase(); cfgChanged(); } });
  $('pname').addEventListener('keydown', e => { if (e.key === 'Enter') { const i = PRESETS.findIndex(P => !P); savePreset(i >= 0 ? i : Math.min(PRESETS.length, 2)); } });
  // drag the pedestal to turn the mech
  const cv = $('cv'), menuOn = () => G.mode === 'menu' || G.mode === 'lobby';
  cv.addEventListener('pointerdown', e => { if (!menuOn()) return; MENU.drag = { x: e.clientX, t: performance.now() }; MENU.spin = 0; $('spinhint').classList.add('gone'); try { cv.setPointerCapture(e.pointerId); } catch (er) { } });
  cv.addEventListener('pointermove', e => { const D = MENU.drag; if (!D) return; const now = performance.now(), da = (e.clientX - D.x) * 0.011; MENU.rot += da; MENU.spin = lerp(MENU.spin, da / Math.max(0.008, (now - D.t) / 1000), 0.5); D.x = e.clientX; D.t = now; MENU.dragT = MENU.t; });
  const up = () => { if (MENU.drag && performance.now() - MENU.drag.t > 90) MENU.spin = 0; MENU.drag = null; }; cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  $('keys').innerHTML = [['Mouse', 'Aim (click the screen first)'], ['Left / right click', 'Fire left / right arm. Hold to raise a shield'], ['W A S D', 'Walk'], ['Space', 'Jump'], ['Shift', 'Leg boost: sprint, dash-ram, stomp, jets or hover boost'], ['E', 'Pick up cars, barrels, crates, wrecks'], ['Click or E', 'Throw what you hold. Right-click drops it'], ['Hold E', 'Bolt on a glowing part, or reboot a crewmate'], ['V', 'Shoulder bash: lunge and smash what is in front'], ['Q', 'Overdrive when the meter is full'], ['F', 'Fullscreen'], ['R', 'Emergency heat vent'], ['H / Tab', 'Horn / crew status'], ['Z / Middle click', 'Ping what you aim at. Hold Z for quick chat'], ['1 - 4', 'Quick chat lines'], ['Arrows, J, K', 'Keyboard-only aim and fire']].map(([k, v]) => `<dt><kbd>${k}</kbd></dt><dd style="margin:0">${v}</dd>`).join('');
  $('bHow').onclick = () => { const h = $('howto'), open = h.classList.contains('hide'); if (open) h.innerHTML = howtoHtml(); h.classList.toggle('hide', !open); $('bHow').textContent = open ? 'Hide how to play' : 'How to play'; $('bHow').setAttribute('aria-expanded', open); };
  const solo = want => { if (trying) return; TUT.want = want; H.mode = 'coop'; audioInit(); NET.onMsg = hostMsg; NET.onClientMsg = onClient; NET.host = true; NET.online = false; NET.myId = 'p0'; H.pl.clear(); H.pl.set('p0', Object.assign(myInfo(), { x: 0, y: 0, z: 0, yaw: 0, down: 0, held: 0, fl: 7 })); hostStart(); };
  // the first solo run teaches the controls (once); Training does it on purpose, and the first drop waits for you
  $('bSolo').onclick = () => solo(tutSeen() ? '' : 'first'); $('bTrain').onclick = () => solo('train');
  // (one attempt at a time: a double click on Join made two connections, and everything the host sent arrived twice all match)
  let trying = false, tryT = 0; const busy = () => { trying = true; clearTimeout(tryT); tryT = setTimeout(() => { trying = false; }, 20000); }; // (20 s: a room service that never answers must not leave the buttons dead)
  $('bHost').onclick = () => {
    if (trying) return; audioInit(); if (!netSupported()) return msg('Multiplayer is off on this page. Open ' + PUBLIC_URL + ' to host a room.');
    msg('Opening a room...'); NET.onMsg = hostMsg; NET.onClientMsg = onClient; NET.onPeerLeave = id => { H.pl.delete(id); if (G.mode === 'game') emitAll({ t: 'gone', id }); else lobbyBroadcast(); };
    busy(); hostRoom((err) => { trying = false; if (err) return msg('Could not open a room (' + err + '). If you are inside Claude, open ' + PUBLIC_URL + ' to play together.'); H.pl.clear(); H.mode = 'coop'; G.mode = 'lobby'; hostMsg(NET.myId, { t: 'hello', p: myInfo() }); toLobby(); msg(''); });
  };
  const join = () => {
    if (trying) return; audioInit(); const code = $('code').value.trim().toUpperCase(); if (code.length !== 5) return msg('Room codes have 5 letters.');
    if (!netSupported()) return msg('Multiplayer is off on this page. Open ' + PUBLIC_URL + ' to join a room.');
    msg('Joining ' + code + '...'); NET.onClientMsg = onClient; NET.onClose = () => { if (G.mode !== 'menu') { toMenu(); msg('The host left, so the match ended.'); } };
    busy(); joinRoom(code, err => { trying = false; if (err) { netLeave(); return msg(err); } G.mode = 'lobby'; toHost({ t: 'hello', p: myInfo() }); toLobby(); msg(''); });
  };
  $('bJoin').onclick = join; $('code').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  $('bStart').onclick = () => { if (NET.host) hostStart(); };
  $('bMode').onclick = () => { if (!NET.host) return; H.mode = { coop: 'vs', vs: 'titan', titan: 'team', team: 'king', king: 'coop' }[H.mode || 'coop']; if (H.mode === 'team') teamShuffle(); lobbyOptChanged('Mode: ' + MODES[H.mode][0]); };
  $('bLeave').onclick = () => { if (!NET.host) toHost({ t: 'bye' }); toMenu(); };
  $('bCopy').onclick = () => { const url = location.href.split('#')[0] + '#' + NET.code; try { navigator.clipboard.writeText(url).then(() => $('bCopy').textContent = 'Copied invite link', () => $('bCopy').textContent = url); } catch (e) { $('bCopy').textContent = url; } };
  $('bAgain').onclick = () => {
    if (!NET.online) return toMenu();
    if (NET.host) { H.over = false; for (const p of H.pl.values()) p.down = 0; toAll({ t: 'tolobby' }); backToLobby(); lobbyBroadcast(); }
    else { toHost({ t: 'bye' }); toMenu(); }
  };
  const h = location.hash.slice(1).toUpperCase(); if (/^[A-Z0-9]{5}$/.test(h)) { $('code').value = h; msg('Invite found. Pick your loadout, then press Join.'); }
}

// ---------- match lifecycle ----------
function hostStart() {
  if (!kingStartOk()) return; // Junk King needs 2 players (king.js)
  const seed = (Math.random() * 1e9) | 0;
  const roster = [...H.pl.values()].map(p => Object.assign({ id: p.id, name: p.name, cls: p.cls, la: p.la, ra: p.ra, legs: p.legs, core: p.core }, lookOf(p)));
  H.en.clear(); H.pr.clear(); H.pk.clear(); H.pj.clear(); H.q = []; H.stats = {}; H.over = false; H.np = roster.length; H.allDownT = 0;
  // the host's match options ride along: the map (training is always in the yard), the weather (or the seed's pick), the difficulty as one number, the versus length and the Titan's armor
  const o = myOpts(), D = DIFFS.find(d => d[0] === o.diff), map = mapPick(TUT.want && !NET.online ? MAPS[0].id : o.map, seed); for (const p of H.pl.values()) p.rdy = 0; LOB.end = LOB.cd = 0;
  buildArena(seed, map); hostSpawnProps(seed); hackHostStart();
  const m = { t: 'start', seed, roster, props: propList(), mode: H.mode || 'coop', tod: TOD[o.wx] ? o.wx : todPick(seed), wx: o.wx, map, diff: D ? D[2] : 1, vt: o.vt, th: o.th };
  Object.assign(m, vsHostStart(o)); // versus extras at the end: obj, lim and, in Team Scrap, tms (versus.js)
  Object.assign(m, kingHostStart(o)); // Junk King: kg, the King's id (king.js)
  toAll(m); startMatch(m, true);
}
function cleanupMatch() {
  for (const s of ['la', 'ra']) if (G.fpArms[s]) G.fpArms[s].visible = true; G.spec = null;
  for (const b of EBARS) b.style.display = 'none'; dnClear(); markClear(); if (TUT.on) { TUT.on = false; $('tut').classList.add('hide'); $('bSkipTut').classList.add('hide'); } if (TRK.m) { R.cam.remove(TRK.m); TRK.m = null; } KC.t = -9; $('kc').classList.remove('on'); G.pings = {};
  $('downed').firstChild.innerHTML = 'SYSTEMS DOWN<small>Hold on. A crewmate can reboot you: they stand close and hold E.</small>';
  for (const E of G.ev.values()) disposeMech(E.M); for (const v of G.rv.values()) { disposeMech(v.M); v.tag.remove(); }
  G.ev.clear(); G.pv.clear(); G.kv.clear(); G.rv.clear(); G.jv.clear(); G.me = null; G.hold = null; vsCleanup(); hackCleanup(); kingCleanup();
  rdCleanup(); dftCleanup(); // repair drones, the salvage draft (drone.js, draft.js)
}
function startMatch(m, already) {
  cleanupMatch();
  if (!already) buildArena(m.seed, mapId(m.map));
  fxInit(m);
  // (the clock starts at 0 again, so everything stamped on the last match's clock goes too: a bash, a ping or a red hit arc from minute ten of the match before stood in the way until this match got that far)
  G.bashT = 0; G.lastHurt = 0; G.hurtDir = undefined; G.fireT = null; G.rdHit = 0; COM.cd = 0; G.mouse.l = G.mouse.r = false; G.throwLatch = false;
  G.seed = m.seed; G.wave = 0; G.wstate = 'pre'; G.wtimer = 7; G.t = 0; G.crack = -1; G.vs = m.mode === 'vs' || m.mode === 'titan'; G.titanMode = m.mode === 'titan'; G.titan = null; G.score = {};
  vsStart(m); // teams, the objective and the score limit (versus.js)
  DIFF = Number.isFinite(+m.diff) ? clamp(+m.diff, 0.5, 2) : 1; G.titanHp = Number.isFinite(+m.th) ? clamp(+m.th, 0.5, 3) : 1; G.vsMin = VTIMES.includes(+m.vt) ? +m.vt : VS_TIME / 60; if (G.vs) G.wtimer = G.vsMin * 60;
  for (const p of m.props) addPropView(p);
  const idx = m.roster.findIndex(p => p.id === NET.myId);
  const mine = m.roster[idx] || myInfo();
  G.me = makeMe(Object.assign({}, mine, { id: NET.myId }), Math.max(0, idx));
  if (G.vs) { const sp = MAP.vsp[Math.max(0, idx) % MAP.vsp.length]; G.me.x = sp[0]; G.me.z = sp[1]; G.me.yaw = Math.atan2(sp[0], sp[1]); }
  vsSpawnStart(m); // Team Scrap: each team starts together, the two as far apart as the map allows
  G.me.y = groundAt(G.me.x, G.me.z, 10);
  for (const p of m.roster) if (p.id !== NET.myId) updateRemoteInfo(p);
  buildFpArms();
  G.mode = 'game'; $('menu').classList.add('hide'); $('hud').classList.remove('hide'); $('over').classList.add('hide'); $('downed').classList.add('hide');
  seedCracks(); R.fit(); warmShaders(); bootSequence();
  if (NET.host) { for (const p of H.pl.values()) { const r = m.roster.findIndex(q => q.id === p.id); const sp = makeMe(p, r); Object.assign(p, { x: sp.x, z: sp.z, y: 0, down: 0, up: {}, lastBy: null, lastW: null, wkT: 0 }); } }
  kingStart(m); // Junk King: the King leaves his mech behind and looks down from above (king.js)
  if (TUT.want && !NET.online && !G.vs) tutStart(TUT.want === 'train'); TUT.want = '';
  if (MAPS.length > 1 && !TUT.on) setTimeout(() => { if (G.mode === 'game') banner(MAP.name.toUpperCase(), MAP.blurb ? 'Map: ' + MAP.blurb : '', 1.3); }, 350); // name the map first, then the mode
  setTimeout(() => { if (G.mode === 'game') { if (G.titanMode) banner('TITAN', 'One giant mech against everyone. Scrap the Titan to become it', 3); else if (G.vs) banner(...vsIntro(), 3); else if (G.kingMode) banner(...kingIntro(), 3); else if (TUT.on) banner('TRAINING', TUT.hold ? 'Follow the steps on the left. The first drop waits for you' : 'Follow the steps on the left before the first drop', 2.5); else banner('FIRST DROP IN 7s', 'Grab a car. Shoot the glowing chest vents', 2.5); } }, 1900);
}
function warmShaders() {
  try {
    const W = new THREE.Group(), ms = []; W.position.set(0, -60, 0);
    for (const k in ENEMIES) { const D = ENEMIES[k]; const M = buildMech({ la: D.la, ra: D.ra, legs: D.legs, core: D.core, color: D.col, scale: D.scale || 1, enemy: true }); W.add(M.root); ms.push(M); }
    for (const k of ['autocannon', 'scatter', 'rockets', 'rail', 'prock']) W.add(projMesh(k));
    W.add(pickupModel('arm', 'rail'));
    R.scene.add(W); R.r.compile(R.scene, R.cam); R.scene.remove(W); ms.forEach(disposeMech);
  } catch (e) { }
}
function backToLobby() {
  cleanupMatch(); G.mode = 'lobby';
  // (the host's record of a pilot still held the parts and upgrades the match ended with, and the next match was built from it: everyone says again what they picked in the garage)
  if (NET.online) toHost({ t: 'info', p: Object.assign(myInfo(), { up: {} }) }); $('hud').classList.add('hide'); $('over').classList.add('hide'); $('menu').classList.remove('hide'); $('pause').classList.add('hide');
  $('garage').classList.add('hide'); $('lobby').classList.remove('hide'); $('lookaway').appendChild($('lookbox')); $('lcode').textContent = NET.code; renderGarage(); renderLobby();
}
// a still of a pilot's mech for the results, drawn off screen into a picture
function mechSnap(I, size = 300) {
  let M = null, rt = null;
  try {
    const S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100); S.add(new THREE.HemisphereLight(0xffd6b0, 0x2a1d18, 1.1));
    const d = new THREE.DirectionalLight(0xffe0c0, 1.7); d.position.set(-6, 10, -8); S.add(d); const r2 = new THREE.DirectionalLight(0x9fe8ff, 0.7); r2.position.set(8, 4, 6); S.add(r2);
    M = buildMech(Object.assign({ la: I.la, ra: I.ra, legs: I.legs, core: I.core }, lookCfg(I))); M.root.rotation.y = -0.55; S.add(M.root);
    cam.position.set(0, 4.4, -11.8); cam.lookAt(0, 2.8, 0);
    rt = new THREE.WebGLRenderTarget(size, size); rt.texture.encoding = THREE.sRGBEncoding;
    const prev = R.r.getRenderTarget(), cc = R.r.getClearColor(new THREE.Color()), ca = R.r.getClearAlpha();
    R.r.setRenderTarget(rt); R.r.setClearColor(0x000000, 0); R.r.clear(); R.r.render(S, cam);
    const px = new Uint8Array(size * size * 4); R.r.readRenderTargetPixels(rt, 0, 0, size, size, px); R.r.setRenderTarget(prev); R.r.setClearColor(cc, ca);
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), img = x.createImageData(size, size);
    for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    x.putImageData(img, 0, 0); return c.toDataURL();
  } catch (e) { return null; } finally { if (M) disposeMech(M); if (rt) rt.dispose(); }
}
function gameOver(m) {
  $('bAgain').textContent = !NET.online ? 'Back to garage' : NET.host ? 'Back to lobby with this crew' : 'Leave room';
  $('owait').textContent = NET.online && !NET.host ? 'Or wait here: when the host heads back to the lobby, you go with them.' : '';
  G.mode = 'over'; if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) { }
  if (m.kg) return kingOver(m); // Junk King: KING WINS or CREW SURVIVES (king.js)
  const wt = m.vs && teamOk(m.wt) ? m.wt : -1; $('otitle').style.color = wt >= 0 ? TEAMS[wt].css : '';
  $('otitle').textContent = m.vs ? (wt >= 0 ? TEAMS[wt].name + ' WINS' : m.winner ? m.winner.toUpperCase() + ' WINS' : 'DRAW') : m.win ? 'YARD HELD' : 'SCRAPPED';
  stinger(m.vs ? ((wt >= 0 ? teamOf(NET.myId) === wt : m.winner && G.me && m.winner === G.me.name) ? 'win' : 'lose') : m.win ? 'win' : 'lose');
  $('osub').textContent = m.vs ? vsOverSub(m) : `${NET.online ? 'Your crew' : 'You'} held out until wave ${m.wave}.`;
  $('awards').innerHTML = (m.aw || []).map(a => `<div><b>${esc(a.title)}</b>${esc(a.who)}<br><small>${esc(a.what)}</small></div>`).join('');
  // the MVP: the winner in versus, otherwise most scraps, then most damage. Their card shows a snapshot of their mech
  const rows = Array.isArray(m.rows) ? m.rows : [], ids = Array.isArray(m.ids) ? m.ids : [], num = v => Number.isFinite(+v) ? Math.round(+v) : 0;
  const infoOf = i => { const id = ids[i]; return id === NET.myId ? G.me : id && G.rv.get(id) ? G.rv.get(id).info : null; }, pc = i => { const I = infoOf(i); return I ? paintCss(I.color) : '#8a8f96'; };
  let mi = -1; rows.forEach((r, i) => { if (mi < 0 || num(r[1]) > num(rows[mi][1]) || (num(r[1]) === num(rows[mi][1]) && num(r[2]) > num(rows[mi][2]))) mi = i; });
  if (m.vs && m.winner) { const w = rows.findIndex(r => r[0] === m.winner); if (w >= 0) mi = w; }
  if (wt >= 0) { const w = rows.findIndex(r => r[7] === wt); if (w >= 0) mi = w; } // the winning team's best pilot (the rows come best first)
  const mv = $('mvp'), show = mi >= 0 && (num(rows[mi][1]) > 0 || num(rows[mi][2]) > 0); mv.classList.toggle('hide', !show);
  if (show) {
    const r = rows[mi], I = infoOf(mi), snap = I ? mechSnap(I) : null;
    mv.style.setProperty('--pc', pc(mi));
    mv.innerHTML = `${snap ? `<img class="snap" src="${snap}" alt="">` : '<i class="snap"></i>'}<div><div class="t">MVP</div><div class="n" style="color:${pc(mi)}">${esc(r[0])}</div><div class="k">${m.vs ? `<span><b>${num(r[6])}</b>points</span>` : ''}<span><b>${num(r[1])}</b>scraps</span><span><b>${num(r[2])}</b>damage</span><span><b>${num(r[3])}</b>thrown</span><span><b>${num(r[4])}</b>parts</span></div>${I ? `<div class="ld">${esc(partName('la', I.la))} · ${esc(partName('ra', I.ra))} · ${esc(partName('legs', I.legs))} · ${esc(partName('core', I.core))}</div>` : ''}</div>`;
  }
  $('ostats').innerHTML = `<table class="otab"><tr><th>Pilot</th><th>Scraps</th><th>Damage</th><th>Thrown</th><th>Parts</th><th>Downs</th></tr>${rows.map((r, i) => { const best = k => rows.every(q => num(q[k]) <= num(r[k])) && num(r[k]) > 0; return `<tr class="${ids[i] === NET.myId ? 'me' : ''}" style="--pc:${pc(i)}"><td>${esc(r[0])}${ids[i] === NET.myId ? ' <small style="color:var(--dim)">(you)</small>' : ''}${i === mi && show ? '<span class="crown">MVP</span>' : ''}</td>${[1, 2, 3, 4, 5].map(k => `<td class="${k < 5 && best(k) && rows.length > 1 ? 'top' : ''}">${num(r[k])}</td>`).join('')}</tr>`; }).join('')}</table>`;
  if (m.vs) $('ostats').innerHTML = vsOverTable(m, rows, ids, mi, show, pc); // versus: the ordered scoreboard, and the team totals (versus.js)
  $('over').classList.remove('hide');
}

// ---------- lobby: match options (the host picks, everyone sees them), ready-up with a countdown, chat and emotes ----------
const WEATHERS = [['random', 'Random'], ['dusk', 'Dusk'], ['night', 'Night'], ['storm', 'Dust storm'], ['morning', 'Morning']];
const DIFFS = [['relaxed', 'Relaxed', 0.75, 'fewer, softer enemies'], ['normal', 'Normal', 1, 'as designed'], ['brutal', 'Brutal', 1.35, 'more enemies, harder hits']];
const VTIMES = [10, 20, 30], TITANHP = [[0.75, 'Light (x0.75)'], [1, 'Standard'], [1.5, 'Heavy (x1.5)'], [2, 'Colossal (x2)']];
const EMOTES = ['Ready!', 'Wait', 'GG', "Let's go"], QUICK = ['Need help!', 'On my way', 'Fall back', 'Nice one!'];
const LOB = { end: 0, cd: 0, emo: {}, seen: null, shown: 0, sayT: [] };
GLYPH.ping = ['Z', '▶'];
function cleanOpts(o) { o = o && typeof o === 'object' ? o : {}; return { wx: WEATHERS.some(w => w[0] === o.wx) ? o.wx : 'random', map: o.map === 'random' || MAPS.some(m => m.id === o.map) ? o.map : MAPS[0].id, diff: DIFFS.some(d => d[0] === o.diff) ? o.diff : 'normal', vt: VTIMES.includes(+o.vt) ? +o.vt : 20, th: TITANHP.some(t => t[0] === +o.th) ? +o.th : 1, obj: VOBJS.some(v => v[0] === o.obj) ? o.obj : 'kills', lim: SLIMITS.includes(+o.lim) ? +o.lim : 0 }; }
function myOpts() { return CFG.lopts = cleanOpts(CFG.lopts); }
// the map option: the host picks in the lobby (everyone sees it), solo picks in the garage. 'random' is settled by the match seed when the match starts
function mapPick(id, seed) { return id === 'random' ? MAPS[((seed >>> 0) % 7919) % MAPS.length].id : mapId(id); }
function mapLabel(id) { const m = MAPS.find(m => m.id === id); return m ? m.name : 'Random'; }
function syncMapOpt(o, mine) { const l = $('oMap'), s = $('sMap'); if (!l) return; l.value = o.map; l.disabled = !NET.host; s.value = mine.map; }
function wireMapOpt() {
  const opts = [...MAPS.map(m => [m.id, m.name + (m.blurb ? ' · ' + m.blurb : '')]), ['random', 'Random']].map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
  $('lopts').insertAdjacentHTML('afterbegin', `<label id="lmap">Map<select id="oMap">${opts}</select></label>`); $('soloopts').insertAdjacentHTML('afterbegin', `<label>Map<select id="sMap">${opts}</select></label>`);
  for (const id of ['oMap', 'sMap']) $(id).addEventListener('change', e => {
    const lob = id === 'oMap'; if (lob && !NET.host) return syncOpts();
    const o = myOpts(); o.map = e.target.value; CFG.lopts = cleanOpts(o); saveCfg(); syncOpts();
    if (lob && G.mode === 'lobby') lobbyOptChanged('Map: ' + mapLabel(CFG.lopts.map));
  });
}
// text a player typed: no control, zero-width or direction characters, one space between words, 80 characters at most. It is only ever shown escaped
function chatClean(s) { return String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80); }
// the host adds these to every lobby message (lobbyBroadcast in host.js)
function lobbyExtra() { lobbyCheck(); return { opts: myOpts(), cd: LOB.cd }; }
// everyone ready: a 5 second countdown starts. Anyone dropping their ready, or a new pilot joining, stops it
function lobbyCheck() {
  if (G.mode !== 'lobby' || !NET.host) { LOB.end = 0; LOB.cd = 0; return; }
  const all = H.pl.size > 0 && (H.mode !== 'king' || H.pl.size >= 2) && [...H.pl.values()].every(p => p.rdy); // (Junk King needs two: alone, the countdown ran out, was refused and began again every 5 seconds)
  if (all && !LOB.end) { LOB.end = performance.now() + 5000; LOB.cd = 5; } else if (!all) { LOB.end = 0; LOB.cd = 0; }
}
function lobbyTick() {
  if (G.mode !== 'lobby' || !NET.host || !LOB.end) return;
  const left = Math.ceil((LOB.end - performance.now()) / 1000);
  if (left <= 0) { LOB.end = 0; LOB.cd = 0; hostStart(); return; }
  if (left !== LOB.cd) { LOB.cd = left; lobbyBroadcast(); }
}
// the host changed something: everyone gets a line in the chat, and a running countdown starts over so nobody is surprised
function lobbyOptChanged(txt) { if (LOB.end) { LOB.end = performance.now() + 5000; LOB.cd = 5; } lobbyBroadcast(); emitAll({ t: 'chat', sys: 1, x: txt }); }
// at the host: ready flags, chat lines and map pings from every pilot (hostMsg hands over what it does not know)
function lobbyMsg(from, m) {
  const p = H.pl.get(from); if (!p || !m) return; const now = performance.now();
  if (m.t === 'team') return vsTeamPick(from, m);
  if (m.t === 'kgclaim' || m.t === 'kgcard' || m.t === 'kgel') return kingHostMsg(from, m); // Junk King (king.js)
  if (m.t === 'rdy') { if (G.mode !== 'lobby') return; p.rdy = m.r ? 1 : 0; lobbyBroadcast(); }
  else if (m.t === 'chat') {
    // at most 4 lines in 6 seconds, half a second apart
    p.chatTs = (p.chatTs || []).filter(t => now - t < 6000); if (p.chatTs.length >= 4 || now - (p.chatTs[p.chatTs.length - 1] || -1e9) < 500) return;
    let x = '', k = ''; if (Number.isInteger(m.e) && EMOTES[m.e]) { x = EMOTES[m.e]; k = 'e'; } else if (Number.isInteger(m.q) && QUICK[m.q]) { x = QUICK[m.q]; k = 'q'; } else x = chatClean(m.x);
    if (!x) return; p.chatTs.push(now);
    emitAll({ t: 'chat', id: from, n: String(p.name || 'Pilot').slice(0, 14), x, k, c: p.color });
  } else if (m.t === 'mk') {
    if (G.mode !== 'game' || now - (p.mkT || 0) < 450) return; p.mkT = now;
    const num = (v, a) => Number.isFinite(+v) ? +clamp(+v, -a, a).toFixed(1) : 0, e = m.e;
    const ok = e != null && (typeof e === 'string' ? (e[0] === 'r' && H.pl.has(e.slice(1))) || (e[0] === 'p' && H.pr.has(+e.slice(1))) : H.en.has(e));
    emitAll({ t: 'mk', id: from, n: String(p.name || 'Pilot').slice(0, 14), k: MK[m.k] ? m.k : 'go', x: num(m.x, 400), y: num(m.y, 200), z: num(m.z, 400), e: ok ? e : null, c: p.color });
  }
}
// at every client: chat lines and pings as the host relays them
function commsMsg(m) {
  if (m.t === 'mk') return markAdd(m);
  const x = chatClean(m.x); if (!x) return;
  if (m.sys) { chatLine(`<span class="sys">${esc(x)}</span>`); return; }
  const n = chatClean(m.n).slice(0, 14) || 'Pilot', col = paintCss(m.c);
  if (m.k === 'e') { LOB.emo[m.id] = { x, t: performance.now() }; setTimeout(renderLobby, 3300); }
  chatLine(`<b style="color:${col}">${esc(n)}</b> ${m.k ? `<span class="em">${esc(x)}</span>` : esc(x)}`);
  if (G.mode === 'game') feed(`<b style="color:${col}">${esc(n)}</b>: ${esc(x)}`);
  uiSnd('chat', 0.8); renderLobby();
}
function chatLine(html) { const ul = $('lchatlog'); if (!ul) return; const li = document.createElement('li'); li.innerHTML = html; ul.appendChild(li); while (ul.children.length > 30) ul.firstChild.remove(); ul.scrollTop = ul.scrollHeight; }
function sayChat() {
  const inp = $('lchat'), x = chatClean(inp.value); if (!x || !NET.online) { inp.value = ''; return; }
  const now = performance.now(); LOB.sayT = LOB.sayT.filter(t => now - t < 6000); if (LOB.sayT.length >= 4) { chatLine('<span class="sys">Easy there: wait a moment before the next line.</span>'); return; }
  LOB.sayT.push(now); toHost({ t: 'chat', x }); inp.value = '';
}
function optLabel(k, v) { return k === 'wx' ? 'Weather: ' + WEATHERS.find(w => w[0] === v)[1] : k === 'diff' ? 'Difficulty: ' + DIFFS.find(d => d[0] === v)[1] : k === 'vt' ? 'Match length: ' + v + ' minutes' : 'Titan armor: ' + TITANHP.find(t => t[0] === v)[1]; }
// the option pickers: live for the host (and in the garage for solo), read-only for everyone else
function syncOpts() {
  const mine = myOpts(), inLobby = G.mode === 'lobby', o = inLobby && !NET.host ? cleanOpts(G.lobbyOpts) : mine, mode = inLobby ? (G.lobbyMode || 'coop') : 'coop';
  for (const [id, k] of [['oWx', 'wx'], ['oDiff', 'diff'], ['oVt', 'vt'], ['oTh', 'th']]) { $(id).value = String(o[k]); $(id).disabled = !NET.host; }
  $('sWx').value = mine.wx; $('sDiff').value = mine.diff; syncMapOpt(o, mine);
  $('ldiff').classList.toggle('hide', mode !== 'coop'); $('lvt').classList.toggle('hide', mode === 'coop'); $('lth').classList.toggle('hide', mode !== 'titan');
  vsSyncOpts(o, mode);
}
function wireLobby() {
  const fill = (id, list) => { $(id).innerHTML = list.map(([v, n, , d]) => `<option value="${v}">${n}${d ? ' · ' + d : ''}</option>`).join(''); };
  wireMapOpt();
  fill('oWx', WEATHERS); fill('sWx', WEATHERS); fill('oDiff', DIFFS); fill('sDiff', DIFFS); fill('oVt', VTIMES.map(v => [v, v + ' minutes'])); fill('oTh', TITANHP);
  for (const [id, k] of [['oWx', 'wx'], ['oDiff', 'diff'], ['oVt', 'vt'], ['oTh', 'th'], ['sWx', 'wx'], ['sDiff', 'diff']]) $(id).addEventListener('change', e => {
    const lob = id[0] === 'o'; if (lob && !NET.host) return syncOpts();
    const o = myOpts(); o[k] = k === 'vt' || k === 'th' ? +e.target.value : e.target.value; CFG.lopts = cleanOpts(o); saveCfg(); syncOpts();
    if (lob && G.mode === 'lobby') lobbyOptChanged(optLabel(k, CFG.lopts[k]));
  });
  $('bReady').onclick = () => { const me = (G.roster || []).find(p => p.id === NET.myId), r = !(me && me.rdy); toHost({ t: 'rdy', r: r ? 1 : 0 }); uiSnd(r ? 'ready' : 'unready'); };
  $('emos').innerHTML = EMOTES.map((t, i) => `<button data-emo="${i}">${esc(t)}</button>`).join('');
  $('emos').addEventListener('click', e => { const b = e.target.closest('button'); if (b && NET.online) toHost({ t: 'chat', e: +b.dataset.emo }); });
  $('bSay').onclick = sayChat; $('lchat').addEventListener('keydown', e => { if (e.key === 'Enter') sayChat(); });
  // every real click on a button ticks on the interface bus (the pad's own presses already make a sound). A tap that nozoom.js passed on
  // by hand is a real one too: it carries detail 1, where a click made by el.click(), as the pad's are, carries 0
  addEventListener('click', e => { if (!e.isTrusted && e.detail !== 1) return; const b = e.target.closest && e.target.closest('button'); if (b && !b.disabled) uiSnd('click'); }, true);
  vsWireLobby(fill); syncOpts();
}

// ---------- in-match comms: map pings on what you aim at, and four quick lines ----------
// [label, icon, color, seconds it stays]
const MK = { foe: ['ENEMY HERE', '!', '#ff5a3a', 7], go: ['GO HERE', '▼', '#6ff6ff', 10], help: ['NEED HELP', '+', '#ffc21a', 10], car: ['CAR HERE', 'C', '#9fe8d0', 10], part: ['PART HERE', 'P', '#ffc21a', 12], hz: ['CONSOLE', '◆', '#6ff6ff', 12] };
const COM = { mk: new Map(), wheel: false, zT: 0, cd: 0, geo: null, rgeo: null, v3: null };
function markTarget(e) { if (e == null) return null; if (typeof e === 'string') { if (e[0] === 'r') return G.rv.get(e.slice(1)) || null; if (e[0] === 'p') return G.pv.get(+e.slice(1)) || null; } return G.ev.get(e) || null; }
// what is under the crosshair: an enemy (or a rival in versus), a downed crewmate, a car, a part, or else the ground you look at
function pingPress() {
  const me = G.me; if (!me || G.mode !== 'game' || G.t < COM.cd) return; COM.cd = G.t + 0.5;
  const o = R.cam.position, f = camFwd(new THREE.Vector3()), v = new THREE.Vector3(); let best = null, bs = 1e9;
  const take = (x, y, z, r, m, bias = 0) => { v.set(x - o.x, y - o.y, z - o.z); const d = v.length(); if (d > 180 || d < 1.5) return; const a = v.normalize().angleTo(f), tol = Math.atan(r / d) + 0.035; if (a > tol) return; const s = a / tol + d / 300 + bias; if (s < bs) { bs = s; best = Object.assign({ x, y: y - r * 0.5, z }, m); } };
  if (me.down || me.dead) best = { k: 'help', x: me.x, y: me.y, z: me.z };
  else {
    for (const E of G.ev.values()) take(E.x, E.y + 2.6 * E.s, E.z, 2.4 * E.s, { k: 'foe', e: E.id, y0: E.y });
    for (const r of G.rv.values()) { if (G.vs && !r.down && !vsMate(r.id)) take(r.x, r.y + 2.6, r.z, 2.2, { k: 'foe', e: 'r' + r.id }); else if (!G.vs && r.down && !r.dead) take(r.x, r.y + 1.5, r.z, 2.2, { k: 'help' }); }
    for (const P of G.pv.values()) if (P.type === 'car' || P.type === 'van') take(P.x, P.y + 1, P.z, 2.4, { k: 'car', e: 'p' + P.id }, 0.15);
    for (const K of G.kv.values()) take(K.x, (K.m ? K.m.position.y : 0) + 1, K.z, 1.8, { k: 'part' }, 0.1);
    if (best && best.y0 !== undefined) best.y = best.y0;
    if (!best) { let t = 60; if (f.y < -0.01) t = Math.min(150, (o.y - 0.5) / -f.y); const x = clamp(o.x + f.x * t, -ARENA, ARENA), z = clamp(o.z + f.z * t, -ARENA, ARENA); best = { k: 'go', x, z, y: groundAt(x, z, 40) }; }
  }
  toHost({ t: 'mk', k: best.k, x: +best.x.toFixed(1), y: +(best.y || 0).toFixed(1), z: +best.z.toFixed(1), e: best.e });
}
function markBeam(col) {
  if (!COM.geo) { COM.geo = new THREE.CylinderGeometry(0.16, 0.16, 44, 6, 1, true); COM.geo.translate(0, 22, 0); COM.rgeo = new THREE.RingGeometry(1.1, 1.45, 28); COM.rgeo.rotateX(-Math.PI / 2); }
  const g = new THREE.Group(), m1 = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), m2 = m1.clone();
  const r = new THREE.Mesh(COM.rgeo, m2); r.position.y = 0.2; g.add(new THREE.Mesh(COM.geo, m1), r); g.userData.mats = [m1, m2]; return g;
}
function markAdd(m) {
  if (G.mode !== 'game' || !G.me) return; const D = MK[m.k] || MK.go, id = m.id; markDel(id);
  const n = chatClean(m.n).slice(0, 14), pc = paintCss(m.c), el = document.createElement('div'); el.className = 'mk new'; el.style.setProperty('--mc', D[2]);
  el.innerHTML = `<b><i>${D[1]}</i></b><span style="border-left-color:${pc}">${n ? `<em style="color:${pc};font-style:normal">${esc(n)}</em> ` : ''}${D[0]}<small></small></span>`; $('marks').appendChild(el);
  const beam = markBeam(D[2]), x = +m.x || 0, y = +m.y || 0, z = +m.z || 0; beam.position.set(x, y, z); R.scene.add(beam);
  const T = markTarget(m.e), M = { k: m.k, x, y, z, e: T ? m.e : null, t: G.t, life: m.life || D[3], el, beam, col: D[2], dd: -1 };
  COM.mk.set(id, M); setTimeout(() => el.classList.remove('new'), 600);
  if (!m.quiet) uiSnd('ping', id === NET.myId ? 0.6 : 1);
  if (id !== NET.myId && !m.quiet) feed(`<b style="color:${pc}">${esc(n)}</b> pinged: ${esc(D[0].toLowerCase())}`);
}
function markDel(id) { const M = COM.mk.get(id); if (!M) return; M.el.remove(); R.scene.remove(M.beam); for (const m of M.beam.userData.mats) m.dispose(); COM.mk.delete(id); }
function markClear() { for (const id of [...COM.mk.keys()]) markDel(id); wheelShow(false); COM.zT = 0; }
function marksUpdate() {
  if (!COM.mk.size) return; const w = innerWidth, h = innerHeight, me = G.me, v3 = COM.v3 || (COM.v3 = new THREE.Vector3());
  for (const [id, M] of COM.mk) {
    const age = G.t - M.t; if (age > M.life) { markDel(id); continue; }
    // a ping on an enemy, a rival or a car rides along with it; when it is gone the ping fades out a second later
    if (M.e != null) { const T = markTarget(M.e); if (T) { M.x = T.x; M.y = T.y; M.z = T.z; M.hs = T.s || 1; } else { M.e = null; M.life = Math.min(M.life, age + 1); } }
    M.beam.position.set(M.x, M.y, M.z); const fade = clamp(M.life - age, 0, 1), pulse = 0.28 + 0.1 * Math.sin(G.t * 6);
    M.beam.userData.mats[0].opacity = pulse * fade; M.beam.userData.mats[1].opacity = (pulse + 0.25) * fade; M.beam.children[1].scale.setScalar(1 + (age * 1.4) % 1.2);
    v3.set(M.x, M.y + (M.k === 'foe' ? 5.6 * (M.hs || 1) + 0.8 : 3), M.z).project(R.cam); let sx = v3.x, sy = v3.y; const behind = v3.z > 1; if (behind) { sx = -sx; sy = -sy; }
    const edge = behind || Math.abs(sx) > 0.92 || Math.abs(sy) > 0.86; if (edge) { const k = Math.max(Math.abs(sx) / 0.92, Math.abs(sy) / 0.86); if (k < 1e-3) { sx = 0; sy = -0.86; } else { sx /= k; sy /= k; } }
    M.el.style.left = ((sx + 1) / 2 * w) + 'px'; M.el.style.top = ((1 - sy) / 2 * h) + 'px'; M.el.style.opacity = fade; M.el.classList.toggle('edge', edge);
    const dd = Math.round(Math.hypot(M.x - me.x, M.z - me.z)); if (dd !== M.dd) { M.dd = dd; M.el.querySelector('small').textContent = dd + ' m'; }
  }
}
function wheelShow(on) {
  COM.wheel = on; const q = $('qwheel'); if (!q) return; q.classList.toggle('hide', !on);
  if (on) q.innerHTML = QUICK.map((t, i) => `<div class="q${i}">${PAD.act ? padGlyph('ABXY'[i]) : TOUCH.act ? `<kbd class="tg">${'↓→←↑'[i]}</kbd>` : `<kbd>${i + 1}</kbd>`}${esc(t)}</div>`).join('') + '<div class="qt">QUICK CHAT</div>';
}
function quickLine(i) {
  if (!QUICK[i] || G.mode !== 'game' || !G.me) return; const now = performance.now(); if (now < (COM.qT || 0)) return; COM.qT = now + 700;
  toHost({ t: 'chat', q: i }); if (i === 0) setTimeout(() => G.me && G.mode === 'game' && toHost({ t: 'mk', k: 'help', x: +G.me.x.toFixed(1), y: +G.me.y.toFixed(1), z: +G.me.z.toFixed(1) }), 500);
  wheelShow(false); COM.zT = 0;
}
// tap the ping key (Z, middle click, or the pad's d-pad right) to ping; hold it a moment for the quick-chat wheel, then pick a line
function wireComms() {
  addEventListener('keydown', e => {
    if (G.mode !== 'game' || (e.target && e.target.tagName === 'INPUT')) return;
    if (e.code === 'KeyZ' && !e.repeat && !COM.zT) COM.zT = performance.now();
    const d = /^Digit([1-4])$/.exec(e.code); if (d && !e.repeat) quickLine(+d[1] - 1);
  });
  addEventListener('keyup', e => { if (e.code !== 'KeyZ') return; const held = COM.zT; COM.zT = 0; if (COM.wheel) wheelShow(false); else if (held && G.mode === 'game') pingPress(); });
  $('cv').addEventListener('mousedown', e => { if (e.button === 1 && G.mode === 'game') { e.preventDefault(); pingPress(); } });
}
function commsTick() { if (COM.zT && !COM.wheel && performance.now() - COM.zT > 280) wheelShow(true); }

// ---------- training: a short walk through the controls, on the first solo run or from the Training button ----------
const TUTKEY = 'scrapwar.tut', TUT = { on: false, want: '', hold: false, i: 0, okT: 0, drawT: 0 };
function tutSeen() { try { return !!localStorage.getItem(TUTKEY); } catch (e) { return true; } }
const loKey = me => [me.la, me.ra, me.legs, me.core].join();
const tutThrows = () => (H.stats[NET.myId] || {}).throws || 0;
// open ground near the pilot, ahead if it can be: not under a deck or on a container, not in a hazard
function tutAhead(d) {
  const me = G.me;
  for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, 3.14]) for (const k of [1, 0.6, 1.5]) { const a = me.yaw + da, x = clamp(me.x - Math.sin(a) * d * k, -ARENA + 6, ARENA - 6), z = clamp(me.z - Math.cos(a) * d * k, -ARENA + 6, ARENA - 6); if (groundAt(x, z, 40) < 0.3 && !hazardZone(x, z, 2)) return [x, z]; }
  return [me.x, me.z];
}
function tutMark(k, x, y, z, e) { markAdd({ id: 'tut', k, x, y, z, e, n: 'Training', life: 1e6, quiet: 1 }); }
const TSTEPS = [
  { t: () => `${keyGlyph('move')} Walk a few steps`, ok: (T, me) => Math.hypot(me.x - T.x0, me.z - T.z0) > 7 },
  { t: () => `${keyGlyph('aim')} Look around`, s: () => TOUCH.act ? 'Drag on the right half of the screen' : 'Click the screen first if the mouse does not turn you', ok: T => T.turn > 2 },
  { t: () => `${keyGlyph('fire1')} Fire your left arm`, s: 'Each arm is its own weapon', ok: T => T.fl },
  { t: () => `${keyGlyph('fire2')} Fire your right arm`, s: 'Hold both to fire together', ok: T => T.fr },
  { t: () => `Walk to the marked car and press ${keyGlyph('use')} to lift it`, s: 'Held up, a car blocks shots from the front', go: () => { const [x, z] = tutAhead(10), id = H.nextProp++, P = { id, type: 'car', x, y: 3, z, rx: 0, ry: rnd(6), rz: 0, vx: 0, vy: -5, vz: 0, wx: 0, wz: 0, hp: PROPS.car.hp, held: 0, rest: false, dirty: true }; [P.x, P.z] = pushOut(P.x, P.z, 3, 0, 5); H.pr.set(id, P); emitAll({ t: 'ps', p: [id, 'car', P.x, P.y, P.z, P.ry] }); tutMark('car', P.x, 0, P.z, 'p' + id); }, ok: (T, me) => !!me.held },
  { t: () => `${keyGlyph('click')} Throw it`, s: 'Thrown cars hit hard, and explode when wrecked', ok: T => tutThrows() > T.th },
  { t: () => `Hold ${keyGlyph('use')} on the glowing part to bolt it on`, s: 'A new part fully repairs that limb', go: (T, me) => { const p = Object.keys(PARTS.arm).find(k => !PARTS.arm[k].sup && k !== me.la && k !== me.ra && k !== 'shield'), [x, z] = tutAhead(7), K = p && spawnPickup('arm', p, x, z); if (K) tutMark('part', K.x, 0, K.z); }, ok: (T, me) => loKey(me) !== T.lo },
  { t: () => `${keyGlyph('vent')} Vent your heat`, s: 'Firing builds heat. Too much locks your arms', go: (T, me) => { me.heat = Math.max(me.heat, PARTS.core[me.core].heatCap * 0.7); }, ok: (T, me) => me.ventT > G.t },
  { t: () => `${keyGlyph('od')} Overdrive is charged: use it`, s: 'Hits fill it. No heat, faster fire, half damage taken', go: (T, me) => { me.ult = 100; }, ok: (T, me) => me.od > 0 },
  { t: () => `Hold ${keyGlyph('use')} at the marked console`, s: 'Consoles turn the yard\'s hazards on your enemies', go: (T, me) => { const c = CONSOLES.filter(c => c.cd <= 0).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0] || CONSOLES[0]; tutMark('hz', c.x, 0, c.z); }, ok: () => CONSOLES.some(c => c.cd > 0 && c.cd > c.max - 4) },
];
function tutStart(hold) {
  Object.assign(TUT, { on: true, hold, i: 0, okT: 0 }); $('tut').classList.remove('hide'); $('bSkipTut').classList.remove('hide');
  if (!hold && G.wstate === 'pre') G.wtimer = 45; // a first solo run: the first drop waits 45 s, a Training run waits until you are done
  tutBegin();
}
function tutBegin() {
  const me = G.me; markDel('tut'); if (!me) return;
  if (TUT.i >= TSTEPS.length) return tutDone(true);
  Object.assign(TUT, { x0: me.x, z0: me.z, turn: 0, yaw: me.yaw, pitch: me.pitch, fl: 0, fr: 0, cl: me.cd.la, cr: me.cd.ra, th: tutThrows(), lo: loKey(me) });
  const S = TSTEPS[TUT.i]; if (S.go) try { S.go(TUT, me); } catch (e) { }
  tutDraw(false);
}
function tutDraw(ok) {
  const S = TSTEPS[TUT.i], n = TSTEPS.length, el = $('tut'); if (!S) return; TUT.drawT = G.t + 0.5; el.classList.toggle('ok', !!ok);
  el.innerHTML = `<div class="tt"><span>TRAINING</span><span>${TUT.i + 1} / ${n}</span></div><div class="tx">${ok ? '✓ ' : ''}${S.t()}${S.s ? `<small>${esc(typeof S.s === 'function' ? S.s() : S.s)}</small>` : ''}</div><div class="pips">${TSTEPS.map((x, i) => `<i class="${i < TUT.i || (ok && i === TUT.i) ? 'd' : i === TUT.i ? 'c' : ''}"></i>`).join('')}</div><div class="sk">${keyGlyph('pause')} then Skip training to stop</div>`;
}
function tutTick() {
  if (!TUT.on || G.mode !== 'game' || !G.me) return; const me = G.me;
  if (TUT.hold && G.wstate === 'pre') { G.wtimer = Math.max(G.wtimer, 8); const w = $('ws'), t = 'The first drop waits until training is done'; if (w.textContent !== t) w.textContent = t; }
  TUT.turn += Math.abs(angDiff(TUT.yaw, me.yaw)) + Math.abs(me.pitch - TUT.pitch); TUT.yaw = me.yaw; TUT.pitch = me.pitch;
  if (me.cd.la > TUT.cl + 1e-3) TUT.fl = 1; if (me.cd.ra > TUT.cr + 1e-3) TUT.fr = 1; TUT.cl = me.cd.la; TUT.cr = me.cd.ra;
  if (TUT.okT) { if (G.t - TUT.okT > 0.9) { TUT.okT = 0; TUT.i++; tutBegin(); } return; }
  if (TSTEPS[TUT.i].ok(TUT, me)) { TUT.okT = G.t; uiSnd('step2'); tutDraw(true); } else if (G.t > TUT.drawT) tutDraw(false);
}
function tutDone(done) {
  if (!TUT.on) return; TUT.on = false; markDel('tut'); $('tut').classList.add('hide'); $('bSkipTut').classList.add('hide');
  try { localStorage.setItem(TUTKEY, '1'); } catch (e) { }
  if (G.mode === 'game' && !G.vs && G.wstate === 'pre') G.wtimer = Math.min(G.wtimer, 8);
  if (done) { banner('TRAINING COMPLETE', 'The first drop is coming. Good hunting', 2.6); stinger('clear'); }
}
function howtoHtml() {
  const k = keyGlyph;
  return `<h3>THE IDEA</h3><p>Pilot a junkyard mech with up to 5 friends. <b>Waves</b>: hold the yard against endless drops, with a Juggernaut every 5th. <b>Versus</b>: everyone for themselves, most scraps wins. <b>Titan</b>: one giant mech against everyone. Scrap it to become it.</p>
<h3>FIGHTING</h3><p>${k('fire1')} ${k('fire2')} fire each arm. Hit the glowing chest vents for triple damage. Firing builds heat: ${k('vent')} vents it. Hits charge Overdrive, ${k('od')}.</p>
<h3>SCRAP</h3><p>Wrecks drop scrap. Hold ${k('use')} on it: <b>Mk kits</b> raise a part you carry to Mk II, then Mk III (more damage, less heat, more armor), <b>mods</b> add an effect like Extra Pellets or Coolant (2 per part), <b>salvage</b> patches you up. Elites and airdrops drop <b>elite parts</b> (Mk II with a mod built in) and <b>special weapons</b> with limited shots you can't get in the garage. Upgrades last until that limb is shot off or you go down. Juggernauts drop super weapons.</p>
<h3>THE YARD</h3><p>${k('use')} lifts cars and barrels as a shield, ${k('click')} throws them. Consoles slam the compactor, swing the crane or set off the molten pit. Jump pads throw you onto the decks.</p>
<h3>CREW</h3><p>A downed crewmate comes back if you hold ${k('use')} beside them. ${k('ping')} pings what you aim at; hold it for quick chat. ${k('crew')} shows the crew.</p>
<p style="color:var(--dim);margin-top:8px">New here? <b>Training</b> walks you through it in about two minutes.</p>`;
}

// ---------- input ----------
function wireInput() {
  const cv = $('cv');
  addEventListener('keydown', e => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (G.mode !== 'game' || kingIs()) return; // the King's keys are his own (king.js)
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault();
    audioInit();
    if (!G.keys[e.code]) {
      if (e.code === 'KeyE') interactPress();
      if (e.code === 'KeyG') scavSwap();
      if (e.code === 'KeyF') toggleFull();
      if (e.code === 'KeyV') bash();
      if (e.code === 'KeyC') fcToggle();
      if (e.code === 'KeyQ') overdrive();
      if (e.code === 'KeyR') vent();
      if (e.code === 'KeyH') { sfx('horn'); toHost({ t: 'snd', n: 'horn' }); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') boostPress();
      if (e.code === 'Tab') { crewTable(); $('tab').classList.remove('hide'); }
    }
    G.keys[e.code] = true;
  });
  addEventListener('keyup', e => { G.keys[e.code] = false; if (e.code === 'Tab') $('tab').classList.add('hide'); });
  addEventListener('blur', () => { G.keys = {}; G.mouse.l = G.mouse.r = false; });
  cv.addEventListener('mousedown', e => {
    if (G.mode !== 'game' || kingIs()) return; audioInit();
    if (!G.locked) { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (er) { } }
    if (G.me && G.me.dead && !rdFlying()) { if (FC.on) fcExit(); else specNext(); return; } // flying a repair drone, the buttons fire its beam and mark (drone.js)
    if (e.button === 0) G.mouse.l = true; if (e.button === 2) G.mouse.r = true;
  });
  addEventListener('mouseup', e => { if (e.button === 0) G.mouse.l = false; if (e.button === 2) G.mouse.r = false; });
  addEventListener('contextmenu', e => { if (G.mode === 'game') e.preventDefault(); });
  document.addEventListener('pointerlockchange', () => { G.locked = document.pointerLockElement === cv; if (!G.locked) G.mouse.l = G.mouse.r = false; $('pause').classList.toggle('hide', G.locked || G.mode !== 'game' || !G.wasLocked || dftFree()); if (G.locked) G.wasLocked = true; });
  $('sens').value = CFG.sens || 1; $('sens2').value = CFG.sens || 1;
  // the mixer: master, effects, music (subtle by default) and interface
  for (const [a, b, k, d] of [['vol', 'vol2', 'vol', 1], ['sfxv', 'sfxv2', 'sfxv', 1], ['mus', 'mus2', 'music', 0.5], ['uiv', 'uiv2', 'uiv', 1]]) { $(a).value = $(b).value = CFG[k] ?? d; for (const id of [a, b]) $(id).addEventListener('input', e => { CFG[k] = +e.target.value; $(a).value = $(b).value = CFG[k]; saveCfg(); if (k === 'uiv') { mixTick(0); uiSnd('click'); } }); }
  for (const id of ['sens', 'sens2']) $(id).addEventListener('input', e => { CFG.sens = +e.target.value; $('sens').value = $('sens2').value = CFG.sens; saveCfg(); });
  const fovT = () => { $('fovv').textContent = $('fovv2').textContent = CFG.fov + '°'; };
  $('fov').value = $('fov2').value = CFG.fov; fovT(); for (const id of ['fov', 'fov2']) $(id).addEventListener('input', e => { CFG.fov = +e.target.value; $('fov').value = $('fov2').value = CFG.fov; fovT(); saveCfg(); });
  $('inv').checked = $('inv2').checked = !!CFG.inv; for (const id of ['inv', 'inv2']) $(id).addEventListener('change', e => { CFG.inv = e.target.checked ? 1 : 0; $('inv').checked = $('inv2').checked = !!CFG.inv; saveCfg(); });
  for (const id of ['bFull', 'bFull2']) $(id).onclick = toggleFull;
  document.addEventListener('fullscreenchange', () => { const t = document.fullscreenElement ? 'Exit fullscreen' : 'Fullscreen (F)'; $('bFull').textContent = $('bFull2').textContent = t; });
  for (const id of ['qual', 'qual2']) { $(id).value = CFG.q || 'auto'; $(id).addEventListener('change', e => { CFG.q = e.target.value; $('qual').value = $('qual2').value = CFG.q; saveCfg(); applyQuality(CFG.q === 'auto' ? (TOUCH.phone ? 'low' : 'high') : CFG.q); }); }
  // view settings: enemy color, HUD size, screen shake, damage numbers (garage and pause share them)
  const applyHud = () => { const h = $('hud'); h.style.setProperty('--hs', CFG.hs * hudK()); h.style.setProperty('--en', ecss()); $('hscv').textContent = $('hscv2').textContent = Math.round(CFG.hs * 100) + '%'; };
  for (const [a, b, k, kind] of [['ecol', 'ecol2', 'ecol', 'sel'], ['hsc', 'hsc2', 'hs', 'range'], ['shk', 'shk2', 'shake', 'chk'], ['dnum', 'dnum2', 'dnum', 'chk']]) {
    const set = () => { for (const id of [a, b]) { if (kind === 'chk') $(id).checked = !!CFG[k]; else $(id).value = CFG[k]; } };
    set(); for (const id of [a, b]) $(id).addEventListener(kind === 'range' ? 'input' : 'change', e => { CFG[k] = kind === 'chk' ? (e.target.checked ? 1 : 0) : kind === 'sel' ? ixOf(+e.target.value, ENEMYCOLS.length) : clamp(+e.target.value, 0.8, 1.3); set(); saveCfg(); applyHud(); if (k === 'dnum' && !CFG.dnum) dnClear(); });
  }
  applyHud();
  $('bResume').onclick = () => { try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (er) { } };
  $('bSkipTut').onclick = () => { tutDone(false); banner('TRAINING SKIPPED', 'How to play in the garage has the short version', 2); try { const p = cv.requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (er) { } };
  $('bQuit').onclick = () => { if (!NET.host) toHost({ t: 'bye' }); toMenu(); };
  addEventListener('mousemove', e => { if (!G.locked || !G.me || G.mode !== 'game') return; const s = 0.0022 * (CFG.sens || 1); if (FC.on) { FC.yaw -= e.movementX * s; FC.pitch = clamp(FC.pitch - e.movementY * s, -1.45, 1.45); return; } G.me.yaw -= e.movementX * s; G.me.pitch = clamp(G.me.pitch - e.movementY * s * (CFG.inv ? -1 : 1), -1.1, 1.1); });
}

// ---------- main loop ----------
let last = performance.now(), qT = 0, qN = 0, lowQ = false;
let qDown = false, qUp = 0; // auto starts on Medium, moves up to High once if a match runs smoothly, and only ever steps down after that
function autoQuality(dt) {
  qT += dt; qN++;
  if (qT > 4) { const fps = qN / qT; qT = 0; qN = 0; if ((CFG.q || 'auto') !== 'auto') return; if (fps < 42 && QCUR !== 'low') { qDown = true; qUp = 0; applyQuality(QCUR === 'high' ? 'med' : 'low'); } else if (!qDown && QCUR === 'med' && G.mode === 'game' && fps > 57) { if (++qUp >= 3) applyQuality('high'); } else qUp = 0; }
}
function applyQuality(level) {
  const q = QL[level], hiChanged = (QCUR === 'high') !== (level === 'high'); QCUR = level; if (!R.r) return; const shChanged = R.r.shadowMap.enabled !== q.sh || hiChanged;
  if (R.scene) { const cut = casterCut(); R.scene.traverse(o => { if (o.userData.qhi) o.visible = level === 'high'; if (o.userData.qlo) o.visible = level !== 'high'; if (o.isMesh && o.userData.csr !== undefined) o.castShadow = o.userData.csr > cut; }); }
  R.r.setPixelRatio(Math.min(devicePixelRatio, q.pr)); R.r.shadowMap.enabled = q.sh;
  if (R.sun) { R.sun.castShadow = q.sh; R.sun.shadow.mapSize.set(q.map, q.map); if (R.sun.shadow.map) { R.sun.shadow.map.dispose(); R.sun.shadow.map = null; } }
  if (shChanged) for (const S of [R.scene, MENU.scene]) if (S) S.traverse(o => { if (o.material) o.material.needsUpdate = true; });
  R.fit();
}
function toggleFull() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else { const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { if (G.mode === 'game') try { const q = $('cv').requestPointerLock(); if (q && q.catch) q.catch(() => { }); } catch (e) { } }, () => { }); }
  } catch (e) { }
}
function frame(now) {
  requestAnimationFrame(frame);
  const real = Math.max(0, Math.min(0.25, (now - last) / 1000)), dt = Math.min(0.05, real); last = now;
  padPoll(dt); touchFrame(dt);
  if (G.mode === 'game' && G.t > 3) autoQuality(dt);
  MUS.on = G.mode === 'game'; mixTick(dt); lobbyTick(); commsTick();
  if (G.mode === 'game' || G.mode === 'over') {
    // The host steps what everyone shares by the time that really passed, in slices of 50 ms: one step of 50 ms at most
    // for every picture ran the enemies, the shots and the clocks in slow motion for the whole room when the host drew under 20 a second.
    if (!NET.host) G.t += dt;
    if (G.me && G.mode === 'game') updateMe(dt);
    if (NET.host) { for (let left = real; left > 0.0005; left -= 0.05) { const s = Math.min(0.05, left); G.t += s; hostStep(s); } if (G.mode === 'game') pingTick(); }
    viewsUpdate(dt); fxUpdate(dt);
    if (G.me) { hudUpdate(dt); tagsUpdate(); enemyBars(); marksUpdate(); tutTick(); }
    kingFrame(dt); post(R.scene, R.cam); kingAfter(); // the King's camera and screen (king.js)
  } else menuRender(dt);
}
function splash() {
  const sp = $('splash'); if (!sp) return;
  const go = () => { if (sp.classList.contains('out')) return; sp.classList.add('out'); setTimeout(() => sp.remove(), 800); };
  sp.addEventListener('click', go); addEventListener('keydown', go, { once: true });
  setTimeout(go, QS.get('nosplash') ? 0 : 3400);
}
// keep the host's match running when its tab is in the background (browsers pause hidden tabs' animation frames)
function bgTicker() {
  try {
    const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' })));
    w.onmessage = () => {
      if (!document.hidden || G.mode !== 'game' || !NET.host || !NET.online) return;
      const dt = 0.05; G.t += dt;
      if (G.me) { G.me.vx = G.me.vz = 0; G.sendT = 0; updateMe(dt); }
      hostStep(dt); pingTick(); viewsUpdate(dt);
    };
  } catch (e) { }
}
function boot() {
  splash(); bgTicker();
  NET.onClientMsg = onClient; NET.onMsg = hostMsg;
  wireMenu(); wireInput(); wireLobby(); wireComms();
  try { initRenderer(); menuInit(); applyQuality(!CFG.q || CFG.q === 'auto' ? autoQ() : CFG.q); }
  catch (e) { $('panel').insertAdjacentHTML('afterbegin', '<p style="background:#5a1a10;padding:10px;border-radius:6px">This browser could not start 3D graphics (WebGL). Try Chrome or Edge, and turn on hardware acceleration in its settings.</p>'); $('bSolo').disabled = $('bHost').disabled = $('bJoin').disabled = true; return; }
  renderGarage();
  requestAnimationFrame(frame);
  window.__SW = { G, H, NET, CFG };
}
boot();
