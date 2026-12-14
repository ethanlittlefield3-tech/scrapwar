// ---------- draft.js: the salvage draft ----------
// Co-op: after every third wave (3, 6, 9 ...) the wave's scrap is a draft instead of loot on the ground. The host lays out one card more than there are
// pilots in mechs (3 to 7), from the same pools as the drops: a Mk kit, a mod, a special weapon with its shots, an elite part from wave 6, a full repair.
// Fewest scraps pick first, 10 s each, then the best fit is taken for them. A pick goes on the mech the way a pickup does (the same 'pk-' message);
// arm cards go on the arm the picker chooses. What nobody took drops in the yard. Scrapped pilots (drones) watch. The next wave waits for the draft.
const DF = { INTRO: 2.6, TURN: 10, AFTER: 8, DONE: 3.4 };
// this client's copy of the draft (from the host's 'dfs'), and what this pilot has picked out so far
const DFT = { st: '', n: 0, cards: [], k: [], sd: [], o: [], nm: [], i: 0, end: 0, left: [], sel: -1, side: {}, sig: '', freed: false, no: '', noT: 0, mine: false };

// ===== host =====
// from wavesStep on a wave clear: true when this clear's scrap goes to a draft
function dftClear() {
  if (G.vs || G.wave < 3 || G.wave % 3) return false;
  const ids = [...H.pl.values()].filter(p => p.down !== 2).map(p => p.id); if (!ids.length) return false;
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  ids.sort((a, b) => stat(a).kills - stat(b).kills); // fewest scraps first, ties in a random order
  const n = clamp(ids.length + 1, 3, 7);
  H.df = { n: H.dfN = (H.dfN || 0) + 1, cards: dftDeal(n), k: Array(n).fill(0), sd: Array(n).fill(0), o: ids, nm: ids.map(id => String((H.pl.get(id) || {}).name || '?').slice(0, 14)), i: 0, st: 'intro', t: DF.INTRO, def: [], left: [] };
  feed2('<b>SALVAGE DRAFT</b>: one card each, fewest scraps pick first'); dftSend(); return true;
}
// the cards: the drop pools, scaled to the wave (elite parts from wave 6, Mk III elites from 15). At most one repair and one special weapon
function dftDeal(n) {
  const w = G.wave, out = [], have = crewParts(), fits = k => have.some(([kind, id]) => modFits(k, kind, id)), key = C => [C.k, C.s, C.mod, C.part].join();
  let fix = 0, fld = 0;
  for (let tries = 0; out.length < n && tries < 80; tries++) {
    const r = Math.random(), eli = w >= 6 ? Math.min(0.22, 0.06 + 0.012 * w) : 0; let C;
    if (r < 0.13) { if (fix) continue; C = { k: 'fix', s: 'core' }; }
    else if (r < 0.25) { if (fld) continue; const id = pick(FIELDW); C = { k: 'fld', s: 'arm', part: id, ammo: PARTS.arm[id].ammo }; }
    else if (r < 0.25 + eli) { const kind = pick(['arm', 'arm', 'legs', 'core']), id = pick(Object.keys(PARTS[kind]).filter(i => !isSup(i))), ms = Object.keys(MODS).filter(k => modFits(k, kind, id)); C = { k: 'eli', s: kind, part: id, mk: w >= 15 ? 2 : 1, mods: ms.length ? [pick(ms)] : [] }; }
    else if (r < 0.64) C = { k: 'mk', s: pick(['arm', 'arm', 'legs', 'core']) };
    else { const ok = Object.keys(MODS).filter(fits); if (!ok.length) continue; const mod = pick(ok), M = MODS[mod]; C = { k: 'mod', s: M.on || M.kind === 'arm' ? 'arm' : M.kind === '*' ? pick(['arm', 'legs', 'core']) : M.kind, mod }; }
    if (tries < 50 && out.some(o => key(o) === key(C))) continue;
    if (C.k === 'fix') fix++; if (C.k === 'fld') fld++; out.push(C);
  }
  while (out.length < n) out.push({ k: 'mk', s: pick(['arm', 'legs', 'core']) });
  return out;
}
function dftSend() { const D = H.df; if (D) emitAll({ t: 'dfs', n: D.n, st: D.st, c: D.cards, k: D.k, sd: D.sd, o: D.o, nm: D.nm, i: D.i, d: +Math.max(0, D.t).toFixed(1), left: D.left }); }
// once a host step (after wavesStep): hold the break, run the turns, take the best fit when time runs out
function dftStep(dt) {
  const D = H.df; if (!D || G.vs || H.over) return;
  if (D.st === 'done') { if ((D.t -= dt) <= 0) H.df = null; return; }
  G.wtimer = Math.max(G.wtimer, DF.AFTER); D.t -= dt;
  if (D.st === 'intro') { if (D.t <= 0) dftTurn(D, 0); return; }
  const id = D.o[D.i], p = H.pl.get(id);
  if (!p || p.down === 2) return dftTurn(D, D.i + 1); // left the match, or scrapped: no pick
  if (p.down === 1) { if (!D.def.includes(id)) { D.def.push(id); D.o.push(id); D.nm.push(D.nm[D.i]); } return dftTurn(D, D.i + 1); } // downed: once to the back of the line
  if (D.t <= 0) { const b = dftBest(D, id); if (!b || dftApply(D, b[0], id, b[1], true)) dftTurn(D, D.i + 1); }
}
function dftTurn(D, i) { D.i = i; D.st = 'pick'; D.t = DF.TURN; if (i >= D.o.length || D.k.every(Boolean)) return dftEnd(D); dftSend(); }
// the cards nobody took drop in the yard, as the pickups they are
function dftEnd(D) {
  D.st = 'done'; D.t = DF.DONE; D.left = []; G.wtimer = DF.AFTER; // the next wave drops 8 s after the draft
  D.cards.forEach((C, i) => { if (D.k[i]) return; const [x, z] = lootSpot(); dftDrop(C, x, z); D.left.push(i); });
  if (D.left.length) feed2(`The leftover salvage dropped in the yard`);
  dftSend();
}
function dftDrop(C, x, z) {
  if (C.k === 'fix') return spawnPickup('arm', null, x, z, 0, { kit: 'fix' });
  if (C.k === 'mk') return spawnPickup(C.s, null, x, z, 0, { kit: 'mk' });
  if (C.k === 'mod') return spawnPickup(C.s, null, x, z, 0, { kit: 'mod', mod: C.mod });
  if (C.k === 'fld') return spawnPickup('arm', C.part, x, z, C.ammo);
  return spawnPickup(C.s, C.part, x, z, 0, { mk: C.mk, mods: C.mods });
}
// a pick from a client: only the pilot whose turn it is, a card still on the table, an arm for arm cards, and a kit that fits that part
function dftMsg(from, m) {
  const D = H.df; if (!D || G.vs || !m) return; const no = why => toOne(from, { t: 'dfn', why });
  if (D.st !== 'pick' || D.o[D.i] !== from) return no('Not your pick');
  const c = m.c; if (!Number.isInteger(c) || c < 0 || c >= D.cards.length || D.k[c]) return no('That card is gone');
  const why = dftApply(D, c, from, m.s, false); if (why) no(why);
}
// '' when the card went on, else why not. The kit check and the upgrade bookkeeping are the pickup's (hostMsg 'scav')
function dftApply(D, c, id, side, auto) {
  const C = D.cards[c], p = H.pl.get(id); if (!C || !p) return 'No such pilot';
  const arm = C.s === 'arm' && C.k !== 'fix'; if (arm && side !== 'la' && side !== 'ra') return 'Pick an arm';
  const slot = arm ? side : C.s, out = { t: 'pk-', id: 'df' + D.n + '.' + c, by: id, slot, part: null };
  if (C.k === 'mk' || C.k === 'mod') {
    const K = { kit: C.k, mod: C.mod }, bit = { la: 1, ra: 2, legs: 4 }[slot], u = (p.up = p.up || {})[slot];
    const bad = kitNo(K, slot, p[slot], u, !bit || !!((p.fl === undefined ? 7 : p.fl) & bit)); if (bad) return bad;
    const nu = { t: u ? u.t | 0 : 0, m: u && u.m ? u.m.slice() : [] }; if (C.k === 'mk') nu.t++; else nu.m.push(C.mod); p.up[slot] = nu;
    out.kit = C.k; if (C.k === 'mod') out.mod = C.mod;
  } else if (C.k === 'fld') { out.part = C.part; out.ammo = C.ammo; }
  else if (C.k === 'eli') { out.part = C.part; out.mk = C.mk; out.mods = C.mods; }
  D.k[c] = id; D.sd[c] = arm ? slot : 0; stat(id).swaps++;
  if (C.k === 'fix') toOne(id, { t: 'dff', to: id }); else emitAll(out);
  feed2(`<b>${esc(p.name)}</b> ${auto ? 'ran out of time and got' : 'drafted'} ${esc(dftName(C))}${arm ? ` (${slot === 'la' ? 'left' : 'right'} arm)` : ''}`);
  dftTurn(D, D.i + 1); return '';
}
// the best fit for a pilot, as the host knows their mech: a repair when hurt, else an upgrade that fits (on the less upgraded arm), else a part for a lost limb
function dftBest(D, id) {
  const p = H.pl.get(id); if (!p) return null; const fl = p.fl === undefined ? 7 : p.fl, up = p.up || {}, alive = s => s === 'core' || !!(fl & { la: 1, ra: 2, legs: 4 }[s]);
  const tier = s => up[s] ? up[s].t | 0 : 0, hurt = 1 - clamp(p.hpf === undefined ? 1 : p.hpf, 0, 1), lost = ['la', 'ra', 'legs'].filter(s => p[s] && !alive(s)).length;
  const weak = () => ['la', 'ra'].find(s => !p[s] || !alive(s)) || ['la', 'ra'].sort((a, b) => tier(a) - tier(b))[0];
  let best = null, bv = -1;
  D.cards.forEach((C, i) => {
    if (D.k[i]) return; let v = 0, side = null;
    if (C.k === 'fix') v = 0.8 + hurt * 4 + lost * 1.5;
    else if (C.k === 'mk' || C.k === 'mod') { const ok = (C.s === 'arm' ? ['la', 'ra'] : [C.s]).filter(s => !kitNo({ kit: C.k, mod: C.mod }, s, p[s], up[s], alive(s))).sort((a, b) => tier(a) - tier(b)); if (!ok.length) return; side = ok[0]; v = C.k === 'mk' ? 3 : 2.6; }
    else if (C.s === 'arm') { side = weak(); v = (C.k === 'fld' ? 2 : 2.4) + (!p[side] || !alive(side) ? 1.5 : 0) - tier(side) * 0.8; }
    else v = 2.2 + (!alive(C.s) ? 1.5 : 0) - tier(C.s) * 0.8;
    if (v > bv) { bv = v; best = [i, side]; }
  });
  return best;
}
// a card's name in a sentence: 'a Mk upgrade kit (legs)', 'the Coolant mod', 'the Harpoon Gun'
function dftName(C) {
  const kn = { arm: 'arm', legs: 'legs', core: 'core' }[C.s] || '';
  if (C.k === 'fix') return 'a full repair'; if (C.k === 'mk') return `a Mk upgrade kit (${kn})`;
  if (C.k === 'mod') return `the ${(MODS[C.mod] || {}).name || '?'} mod`; if (C.k === 'fld') return 'the ' + partName('arm', C.part);
  return 'an elite ' + upName(C.s, C.part, { t: C.mk | 0, m: [] });
}

// ===== every client =====
const dftOk = C => C && typeof C === 'object' && (C.k === 'fix' || ((C.s === 'arm' || C.s === 'legs' || C.s === 'core') && (C.k === 'mk' || (C.k === 'mod' && hasOwn(MODS, C.mod)) || ((C.k === 'fld' || C.k === 'eli') && PARTS[C.s] && PARTS[C.s][C.part]))));
function dftClient(m) {
  const me = G.me;
  if (m.t === 'dff') { if (me && m.to === NET.myId && !me.dead && !me.down) { repair(1); sfx('pickup'); sfx('supon', 0.35); banner('FULL REPAIR', 'Every limb patched to full', 1.6); } return; }
  if (m.t === 'dfn') { DFT.no = String(m.why || '').slice(0, 60); DFT.noT = G.t + 2.2; DFT.sig = ''; sfx('click', 0.5); return; }
  if (!Array.isArray(m.c) || m.c.length > 8 || !m.c.every(dftOk) || !Array.isArray(m.o) || !Array.isArray(m.k)) return;
  const was = DFT.mine, fresh = DFT.n !== m.n || DFT.i !== m.i || DFT.st !== m.st;
  Object.assign(DFT, { n: m.n, st: m.st, cards: m.c, k: m.k, sd: Array.isArray(m.sd) ? m.sd : [], o: m.o, nm: Array.isArray(m.nm) ? m.nm : [], i: m.i | 0, end: G.t + clamp(+m.d || 0, 0, 30), left: Array.isArray(m.left) ? m.left : [], sig: '' });
  DFT.mine = DFT.st === 'pick' && DFT.o[DFT.i] === NET.myId && !!me && !me.dead;
  if (fresh) { DFT.side = {}; DFT.sel = -1; DFT.armed = -1; DFT.no = ''; }
  if (DFT.mine && !was) {
    const best = DFT.cards.findIndex((C, i) => !DFT.k[i] && !dftWhy(C, i)); DFT.sel = best >= 0 ? best : DFT.cards.findIndex((C, i) => !DFT.k[i]);
    sfx('ready'); padRumble(0.3, 0.3, 120);
    // the mouse needs its pointer back to click a card (the pause screen stays away, see dftFree)
    if (G.locked && !PAD.act && !TOUCH.act && document.exitPointerLock) { DFT.freed = true; try { document.exitPointerLock(); } catch (e) { } }
  }
  if (!DFT.mine) DFT.freed = false;
  if (DFT.st === 'intro' && fresh) { sfx('wave', 0.6); }
}
function dftFree() { return DFT.freed && DFT.mine && G.mode === 'game'; }
// the wave readout while a draft is on
function dftWs() { if (!DFT.st || G.vs) return ''; const who = DFT.nm[DFT.i]; return DFT.st === 'intro' ? 'Salvage draft' : DFT.st === 'pick' ? (DFT.mine ? 'Salvage draft: your pick' : `Salvage draft: ${who || '?'} picks`) : 'Salvage draft done'; }
// for the picker: the arm a card goes on unless they choose (the one it fits, the less upgraded; a part goes where a part is missing or weakest)
function dftSide(C, i) {
  if (DFT.side[i]) return DFT.side[i]; const me = G.me; if (C.k === 'mk' || C.k === 'mod') { const ok = ['la', 'ra'].filter(s => !dftNo(C, s)).sort((a, b) => (((me.up || {})[a] || {}).t | 0) - (((me.up || {})[b] || {}).t | 0)); return ok[0] || 'la'; }
  return armForPart();
}
function dftNo(C, slot) { const me = G.me; if (C.k !== 'mk' && C.k !== 'mod') return ''; return kitNo({ kit: C.k, mod: C.mod }, slot, me[slot], (me.up || {})[slot], me.max[slot] > 0 && me.hp[slot] > 0); }
// why this card is no use to me ('' when it is)
function dftWhy(C, i) { if (C.k !== 'mk' && C.k !== 'mod') return ''; if (C.s === 'arm') return ['la', 'ra'].every(s => dftNo(C, s)) ? dftNo(C, dftSide(C, i)) : ''; return dftNo(C, C.s); }
// a card: its tag, name, color and one-line effect (the same words as the pickup prompts)
function dftCard(C) {
  const me = G.me, kind = C.s, u = me && (me.up || {});
  if (C.k === 'fix') return ['REPAIR', 'FULL REPAIR', hexCss(MODCOL), 'every limb repaired to full, lost limbs too'];
  if (C.k === 'mk') { const sl = kind === 'arm' ? null : kind, t = sl && u[sl] ? u[sl].t | 0 : 0; return ['UPGRADE', `MK KIT · ${kind.toUpperCase()}`, hexCss(TIERS[Math.min(MAXTIER, t + 1)].col), sl && me[sl] ? `${upName(kind, me[sl], u[sl])} → ${TIERS[Math.min(MAXTIER, t + 1)].n}: ${tierFx(kind, me[sl])}` : 'raises an arm one Mk (Mk II, then Mk III), fully repaired']; }
  if (C.k === 'mod') { const M = MODS[C.mod]; return ['MOD', M.name.toUpperCase(), hexCss(MODCOL), `${M.fx} · ${M.on ? 'fits the ' + M.on.map(i => PARTS.arm[i].name).join(', ') : M.kind === 'arm' ? 'fits any weapon that heats up' : M.kind === '*' ? 'fits any ' + kind : 'fits any ' + kind}`]; }
  const P = PARTS[kind][C.part];
  if (C.k === 'fld') return ['SPECIAL WEAPON', P.name.toUpperCase(), supCss(C.part), `${partFx('arm', C.part)} · ${C.ammo || P.ammo} shots`];
  const nu = { t: clamp(C.mk | 0, 1, MAXTIER), m: Array.isArray(C.mods) ? C.mods.filter(k => hasOwn(MODS, k)) : [] };
  return ['ELITE PART', ('ELITE ' + upName(kind, C.part, nu)).toUpperCase(), hexCss(TIERS[nu.t].col), partFx(kind, C.part) + nu.m.map(k => ` · ${MODS[k].name}: ${MODS[k].fx}`).join('')];
}
// for the picker: where it goes, and what it replaces or why it can't
function dftWhere(C, i) {
  const me = G.me; if (C.k === 'fix') return ['→ every limb', ''];
  const slot = C.s === 'arm' ? dftSide(C, i) : C.s, no = dftNo(C, slot), nm = SLOTNAME[slot];
  if (no) return [`→ ${nm}: ${no}`, 'bad'];
  if (C.k === 'mk' || C.k === 'mod') return [`→ ${nm}: ${upName(SLOTKIND[slot], me[slot], (me.up || {})[slot])}`, ''];
  const cur = me[slot], lost = !cur || !(me.hp[slot] > 0); return [`→ ${nm}: ${!cur ? 'empty' : (lost ? 'replaces lost ' : 'replaces ') + partName(slot, cur)}`, ''];
}
function dftEls() {
  if ($('dft')) return;
  const st = document.createElement('style'); st.textContent = DFT_CSS; document.head.appendChild(st);
  const d = document.createElement('div'); d.id = 'dft'; d.className = 'hide'; $('hud').insertBefore(d, $('pause'));
  d.addEventListener('click', e => { const cd = e.target.closest && e.target.closest('.cd'); if (!cd || !DFT.mine) return; const i = +cd.dataset.i, b = e.target.closest('button[data-s]'); if (b) { if (b.dataset.s) DFT.side[i] = b.dataset.s; DFT.sel = i; dftTake(); } else dftSelect(i); });
}
const DFT_CSS = `
#dft{position:absolute;left:50%;top:clamp(96px,20vh,150px);transform:translateX(-50%);width:min(980px,94vw);background:#0b0d0fe8;border:1px solid #ffc21a80;border-radius:10px;padding:8px 10px 9px;zoom:var(--hs);z-index:3;box-shadow:0 8px 30px #000a;font-size:13px;color:var(--ink)}
#dft .hd{display:flex;align-items:baseline;gap:10px}#dft .hd b{font-family:"Russo One";color:var(--hz);letter-spacing:.08em;font-size:17px;white-space:nowrap}
#dft .hd span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#fff;font-size:14px}#dft .hd span.me{color:var(--hz);font-weight:700}
#dft .hd tt{font-family:"Russo One";font-size:18px;color:#fff;min-width:2.4em;text-align:right}
#dft .bar{height:4px;background:#ffffff1a;border-radius:2px;margin:5px 0 7px;overflow:hidden}#dft .bar i{display:block;height:100%;width:100%;background:var(--hz);transform-origin:left}
#dft .cds{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:7px}
#dft .cd{position:relative;background:#16191d;border:1.5px solid #ffffff22;border-top:3px solid var(--cc);border-radius:7px;padding:5px 7px 7px;display:flex;flex-direction:column;gap:2px;min-height:122px;cursor:pointer;min-width:0}
#dft .cd u{position:absolute;top:3px;right:6px;text-decoration:none;font-weight:700;font-size:12px;color:#fff9}
#dft .cd em{font-style:normal;font-size:10px;letter-spacing:.08em;color:var(--cc);font-weight:700;padding-right:14px}
#dft .cd b{font-size:13.5px;line-height:1.15;color:#fff;overflow-wrap:anywhere}
#dft .cd>span{font-size:11.5px;line-height:1.3;color:#cfe;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
#dft .cd small{font-size:11px;line-height:1.25;color:var(--ok);margin-top:auto;padding-top:3px}#dft .cd.bad small{color:#ff7a6a}#dft .cd.bad{opacity:.7}
#dft .cd.sel{border-color:var(--hz);border-top-color:var(--cc);box-shadow:0 0 0 2px var(--hz),0 0 18px #ffc21a55;background:#221d10;opacity:1}
#dft .cd.tk{opacity:.42}#dft .cd.tk b,#dft .cd.tk>span{text-decoration:line-through #fff6}
#dft .cd i{font-style:normal;font-size:12px;font-weight:700;color:var(--hz);margin-top:auto;padding-top:3px}
#dft .go{display:flex;gap:5px;margin-top:5px}#dft .go button{flex:1;min-width:0;min-height:32px;padding:2px 4px;border-radius:6px;border:1.5px solid var(--hz);background:#3a2805;color:#fff;font:700 12px "Chakra Petch",system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}
#dft .go button.def{background:var(--hz);color:#1a1306}
#dft .ft{display:flex;flex-wrap:wrap;gap:4px 12px;align-items:baseline;margin-top:7px;font-size:12.5px;color:#cfe}
#dft .ft .ord{display:flex;flex-wrap:wrap;gap:2px 10px}#dft .ft .cur{color:var(--hz);font-weight:700}#dft .ft .dn{color:#8a9}#dft .ft .sk{color:#776;text-decoration:line-through}
#dft .ft .hint{margin-left:auto;color:#fff}#dft .ft kbd{font:inherit;color:var(--hz);font-weight:700}#dft .ft kbd.gp{color:#fff}#dft .ft kbd.gp.gy{color:#1a1306}
#dft .no{color:#ff7a6a;font-weight:700}
body.dfton #prompt,body.dfton #wtip{display:none!important}
#dft{pointer-events:none}body.dftme #dft{pointer-events:auto}
body.dfton #rdhud{display:none}
body.touchon #dft{left:calc(8px/var(--hs,1));right:calc(128px*var(--tk,1)/var(--hs,1));top:calc(72px*var(--tk,1)/var(--hs,1));width:auto;transform:none;padding:6px 8px 7px}
body.touchon #dft .go button{min-height:42px;font-size:12.5px}body.touchon #dft .cd{min-height:0}
body.touchon.dftme #tb_use,body.touchon.dftme #tb_swap,body.touchon.dftme #tb_cam{display:none!important}
@media (max-height:500px){#dft .hd b{font-size:15px}#dft .cd{min-height:104px;padding:4px 6px 6px}#dft .cd>span{-webkit-line-clamp:2}#dft .bar{margin:4px 0 5px}#dft .ft{margin-top:5px}}
`;
// every frame: the overlay, drawn again only when something in it changed; the countdown bar moves on its own
function dftView(dt) {
  dftEls(); const el = $('dft'), me = G.me;
  let on = G.mode === 'game' && !G.vs && !!DFT.st && !!me; if (on && DFT.st === 'done' && G.t > DFT.end + 0.3) { DFT.st = ''; on = false; }
  document.body.classList.toggle('dfton', on); document.body.classList.toggle('dftme', on && DFT.mine);
  if (!on) { if (!el.classList.contains('hide')) { el.classList.add('hide'); el.innerHTML = ''; DFT.sig = ''; } return; }
  el.classList.remove('hide');
  if (DFT.mine && (me.dead || DFT.st !== 'pick')) DFT.mine = false;
  const left = Math.max(0, DFT.end - G.t), dev = PAD.act ? 'p' : TOUCH.act ? 't' : 'k', no = G.t < DFT.noT ? DFT.no : '';
  const sig = JSON.stringify([DFT.n, DFT.st, DFT.i, DFT.k, DFT.sel, DFT.side, DFT.mine, dev, no, DFT.mine ? [me.la, me.ra, me.legs, me.core, me.up, me.hp.la > 0, me.hp.ra > 0, me.hp.legs > 0] : 0]);
  if (sig !== DFT.sig) { DFT.sig = sig; el.innerHTML = dftHtml(no); }
  const tt = el.querySelector('tt'); if (tt) { const s = DFT.st === 'done' ? '' : Math.ceil(left) + 's'; if (tt.textContent !== s) tt.textContent = s; }
  const bar = el.querySelector('.bar i'); if (bar) bar.style.transform = `scaleX(${DFT.st === 'pick' ? clamp(left / DF.TURN, 0, 1) : DFT.st === 'intro' ? clamp(left / DF.INTRO, 0, 1) : 0})`;
}
function dftHtml(no) {
  const me = G.me, k = keyGlyph, isPick = DFT.st === 'pick', who = DFT.nm[DFT.i] || '?';
  const head = DFT.st === 'intro' ? 'Pick one card each. Fewest scraps first' : DFT.st === 'done' ? (DFT.left.length ? 'Done. The leftovers dropped in the yard' : 'Done') : DFT.mine ? 'YOUR PICK' : `${esc(who)} picks`;
  const cards = DFT.cards.map((C, i) => {
    const [tag, name, col, fx] = dftCard(C), tk = DFT.k[i], live = DFT.mine && !tk, why = live ? dftWhy(C, i) : '', arm = C.s === 'arm' && C.k !== 'fix', sel = live && i === DFT.sel;
    let foot = '';
    if (tk) { const j = DFT.o.indexOf(tk); foot = `<i>${esc(j >= 0 ? DFT.nm[j] || '?' : '?')}${DFT.sd[i] ? ` · ${DFT.sd[i] === 'la' ? 'left' : 'right'} arm` : ''}</i>`; }
    else if (DFT.st === 'done') foot = '<i>IN THE YARD</i>';
    else if (live) { const [w, bad] = dftWhere(C, i); foot = `<small>${esc(w)}</small>`; if (sel && !why) { const s = dftSide(C, i); foot += arm ? `<div class="go"><button data-s="la" class="${s === 'la' ? 'def' : ''}">LEFT ARM</button><button data-s="ra" class="${s === 'ra' ? 'def' : ''}">RIGHT ARM</button></div>` : '<div class="go"><button data-s="" class="def">TAKE</button></div>'; } }
    return `<div class="cd${sel ? ' sel' : ''}${tk ? ' tk' : ''}${why ? ' bad' : ''}" data-i="${i}" style="--cc:${col}"><u>${i + 1}</u><em>${tag}</em><b>${esc(name)}</b><span>${esc(fx)}</span>${foot}</div>`;
  }).join('');
  const ord = DFT.o.map((id, j) => { const done = DFT.k.indexOf(id) >= 0 && j < DFT.i, later = j < DFT.i && DFT.o.indexOf(id, j + 1) > j; return `<span class="${j === DFT.i && isPick ? 'cur' : done ? 'dn' : j < DFT.i && !later ? 'sk' : ''}">${j + 1}. ${esc(DFT.nm[j] || '?')}${id === NET.myId ? ' (you)' : ''}${later ? ' (down: later)' : ''}</span>`; }).join('');
  const mePos = DFT.o.indexOf(NET.myId, DFT.i);
  const hint = no ? `<span class="no">${esc(no)}</span>` : DFT.mine ? (TOUCH.act ? `Tap a card, then ${k('dtake')}` : `${k('dsel')} choose · ${k('dside')} other arm · ${k('dtake')} take`) : me.dead ? 'Drones watch the draft' : isPick && mePos > DFT.i ? `You pick ${mePos - DFT.i === 1 ? 'next' : 'in ' + (mePos - DFT.i) + ' turns'}` : '';
  return `<div class="hd"><b>SALVAGE DRAFT</b><span class="${DFT.mine ? 'me' : ''}">${head}</span><tt></tt></div><div class="bar"><i></i></div><div class="cds">${cards}</div><div class="ft"><span class="ord">${ord}</span><span class="hint">${hint}</span></div>`;
}
// picking: keys while it is your turn (number keys, the arrows, G and E or Enter; on the pad the d-pad, Y and A), a click or a tap on the card
function dftSelect(i) { if (!DFT.mine || !DFT.cards[i] || DFT.k[i]) return; if (DFT.sel !== i) sfx('click', 0.6); DFT.sel = i; DFT.sig = ''; }
function dftMove(d) { const n = DFT.cards.length; for (let j = 1; j <= n; j++) { const i = ((DFT.sel < 0 ? (d > 0 ? -1 : 0) : DFT.sel) + d * j + n * 9) % n; if (!DFT.k[i]) return dftSelect(i); } }
function dftFlip() { const i = DFT.sel, C = DFT.cards[i]; if (!DFT.mine || !C || C.s !== 'arm' || C.k === 'fix') return; DFT.side[i] = dftSide(C, i) === 'la' ? 'ra' : 'la'; DFT.sig = ''; sfx('clank', 0.5); }
function dftTake() {
  const i = DFT.sel, C = DFT.cards[i]; if (!DFT.mine || !C || DFT.k[i]) return;
  const why = dftWhy(C, i); if (why) { DFT.no = why; DFT.noT = G.t + 2; DFT.sig = ''; sfx('click', 0.5); return; }
  const arm = C.s === 'arm' && C.k !== 'fix', s = arm ? dftSide(C, i) : undefined; if (arm && dftNo(C, s)) { DFT.no = dftNo(C, s); DFT.noT = G.t + 2; DFT.sig = ''; return; }
  toHost({ t: 'dfp', c: i, s });
  if (DFT.freed) { DFT.freed = false; try { const p = $('cv').requestPointerLock(); if (p && p.catch) p.catch(() => { }); } catch (e) { } }
}
addEventListener('keydown', e => {
  if (!DFT.mine || G.mode !== 'game' || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) || pauseShown()) return;
  const pad = !e.isTrusted && PAD.act; if (!e.isTrusted && !pad) return; // the touch buttons stay what they are
  const dg = /^(?:Digit|Numpad)([1-7])$/.exec(e.code); let used = true;
  if (dg && !pad) { const i = +dg[1] - 1; if (i === DFT.sel && DFT.armed === i) dftTake(); else { dftSelect(i); DFT.armed = i; } } // a number picks a card, the same number again takes it
  else if (pad) { if (e.code === 'KeyG') dftMove(-1); else if (e.code === 'KeyZ') dftMove(1); else if (e.code === 'Space' || e.code === 'KeyE') dftTake(); else if (e.code === 'KeyQ') dftFlip(); else used = false; }
  else if (e.code === 'ArrowLeft') dftMove(-1); else if (e.code === 'ArrowRight') dftMove(1); else if (e.code === 'KeyG') dftFlip(); else if (e.code === 'Enter' || e.code === 'KeyE') dftTake(); else used = false;
  if (used) { e.stopImmediatePropagation(); e.preventDefault(); }
}, true);
function dftCleanup() { H.df = null; Object.assign(DFT, { st: '', n: 0, cards: [], k: [], o: [], nm: [], i: 0, sel: -1, side: {}, sig: '', freed: false, no: '', mine: false }); document.body.classList.remove('dfton', 'dftme'); const el = $('dft'); if (el) { el.classList.add('hide'); el.innerHTML = ''; } }
Object.assign(GLYPH, { dsel: ['1-7', '◀ ▶'], dside: ['G', 'Y'], dtake: ['E', 'A'] });
Object.assign(TGLYPH, { dsel: 'TAP', dside: 'ARM', dtake: 'TAKE' });
