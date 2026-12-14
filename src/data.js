// ---------- data ----------
const PARTS = {
  arm: {
    autocannon: { name: 'Autocannon', kind: 'hit', dmg: 9, rate: 0.11, heat: 3.2, spread: 0.012, range: 130, armor: 80, col: 0xffc24a, desc: 'Fast and steady, low heat' },
    rail: { name: 'Rail Laser', kind: 'hit', dmg: 75, rate: 1.05, heat: 24, spread: 0, range: 240, pierce: true, armor: 65, col: 0x6ff6ff, desc: 'Huge hit that pierces, runs hot' },
    scatter: { name: 'Scatter Cannon', kind: 'hit', dmg: 9, pellets: 9, rate: 0.68, heat: 17, spread: 0.065, range: 48, armor: 95, col: 0xff8a3d, desc: 'Shreds anything up close' },
    hammer: { name: 'Wrecking Hammer', kind: 'melee', dmg: 95, rate: 1.05, heat: 13, reach: 6, armor: 120, col: 0xffc21a, desc: 'Giant melee swing. Smashes limbs, cars and pillars' },
    grapple: { name: 'Grapple Hook', kind: 'hook', dmg: 15, rate: 1.1, heat: 6, range: 75, armor: 90, col: 0x9fd0ff, desc: 'Zip across the yard, yank enemies, steal cars from afar' },
    rockets: { name: 'Rocket Pod', kind: 'proj', dmg: 48, splash: 6.5, rate: 0.72, heat: 17, speed: 62, armor: 85, col: 0xff5a2a, desc: 'Splash damage, knocks back' },
    flamer: { name: 'Flamer', kind: 'flame', dmg: 5.5, rate: 0.08, heat: 2.5, range: 17, cone: 0.4, armor: 100, col: 0xff7a1a, desc: 'Close cone of fire. Hits everything in front' },
    arc: { name: 'Arc Coil', kind: 'hit', dmg: 26, rate: 0.4, heat: 8, spread: 0.004, range: 60, chain: 2, armor: 80, col: 0x8fb8ff, desc: 'Lightning that jumps to 2 more enemies' },
    shield: { name: 'Riot Shield', kind: 'shield', dmg: 0, rate: 0.5, heat: 0, block: 0.8, wear: 0.6, armor: 170, col: 0x9fd0ff, desc: 'Hold fire to raise. Blocks 80% from the front' },
  },
  legs: {
    strider: { name: 'Strider Legs', speed: 11, jump: 11, armor: 100, eye: 4.4, acc: 7, dec: 8, stride: 3.4, bob: 0.11, desc: 'Balanced. Shift sprints' },
    sprinter: { name: 'Sprinter Legs', speed: 14.5, jump: 10, armor: 75, eye: 4.5, acc: 11, dec: 10, stride: 3.2, bob: 0.08, desc: 'Fast and snappy. Shift dashes and rams' },
    tread: { name: 'Tread Walker', speed: 8.2, jump: 5, armor: 170, eye: 3.9, acc: 3.2, dec: 4.5, stride: 2, bob: 0.03, desc: 'Slow, heavy tank. Shift stomps' },
    hopper: { name: 'Hopper Jets', speed: 10.5, jump: 13, armor: 85, eye: 4.4, acc: 6.5, dec: 6.5, air: 4, stride: 3.2, bob: 0.1, desc: 'Shift fires jump jets' },
    hover: { name: 'Hover Skids', speed: 12.5, jump: 8, armor: 80, eye: 4.1, acc: 3, dec: 1.5, air: 2, stride: 0, bob: 0.03, desc: 'Glides and drifts. Shift fires a boost' },
  },
  core: {
    reactor: { name: 'Cold Reactor', armor: 120, heatCap: 150, cool: 34, ult: 1, grab: 1, desc: 'Big heat sink, runs cool' },
    bulwark: { name: 'Bulwark Core', armor: 190, heatCap: 100, cool: 24, ult: 1, grab: 1, desc: 'Thick armor plating' },
    overclock: { name: 'Overclock Core', armor: 110, heatCap: 105, cool: 28, ult: 1.9, grab: 1, desc: 'Overdrive charges fast' },
    magnet: { name: 'Magnet Core', armor: 125, heatCap: 100, cool: 26, ult: 1, grab: 1.9, desc: 'Grab from far, throw harder' },
    patch: { name: 'Patch Core', armor: 115, heatCap: 95, cool: 26, ult: 1, grab: 1, regen: 5, desc: 'Slowly repairs every limb out of fire' },
  },
};
// super weapons: unique arm parts that only bosses drop (the Juggernaut in Waves, the dethroned Titan in Versus Titan). They run on their own ammo, not heat,
// and when the ammo runs out they fall off and the arm goes back to the part they replaced. They are not enumerable, so the garage, the airdrops,
// the random scrap and the enemies never see them, but PARTS.arm[id] still finds them everywhere a part is looked up
const SUPERS = {
  jcannon: { name: 'Juggernaut Cannon', kind: 'beam', sup: 1, ammo: 10, dmg: 210, rate: 1.5, charge: 0.45, heat: 0, range: 300, kb: 34, armor: 230, col: 0xff4a1a, desc: 'Charge-up beam that pierces everything in line and hurls it back', fx: 'charged beam, 210 dmg, pierces all, huge knockback' },
  mortar: { name: 'Siege Mortar', kind: 'lob', sup: 1, ammo: 12, dmg: 170, splash: 12, rate: 1.15, heat: 0, range: 150, grav: 34, armor: 210, col: 0xffd21a, desc: 'Lobs huge shells onto the crosshair. Wide blast', fx: 'lobs shells on the crosshair, 170 dmg, 12 m blast' },
  fist: { name: 'Titan Fist', kind: 'fist', sup: 1, ammo: 8, dmg: 240, reach: 9, lunge: 30, kb: 46, rate: 1.2, heat: 0, armor: 260, col: 0xb05cff, desc: 'Rocket punch: lunges in and smashes everything in a wide arc', fx: 'rocket punch, 240 dmg, lunges 9 m, sends them flying' },
};
for (const k in SUPERS) Object.defineProperty(PARTS.arm, k, { value: SUPERS[k], enumerable: false });
const isSup = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(SUPERS, id);
// the one-line effect a pickup prompt shows for a part
function partFx(kind, id) {
  const P = PARTS[kind] && PARTS[kind][id]; if (!P) return '';
  if (P.fx) return P.fx;
  if (kind === 'arm') return P.kind === 'shield' ? `blocks ${Math.round(P.block * 100)}% from the front` : P.kind === 'melee' ? `melee, ${P.dmg} dmg` : P.kind === 'hook' ? `grapple, zips and yanks, ${P.range} m` : P.kind === 'flame' ? `fire cone, ${P.range} m` : P.kind === 'proj' ? `rockets, ${P.dmg} dmg splash` : (P.pellets ? `${P.pellets} pellets × ${P.dmg} dmg` : `${P.dmg} dmg`) + (P.pierce ? ', pierces' : '') + (P.chain ? `, chains to ${P.chain} more` : '') + `, ${P.range} m`;
  return P.desc;
}
// what a pickup changes against the part it replaces: [label, difference, higher is better] for each stat that moves
function partDiff(kind, id, cur) {
  const a = (k, i) => kind === 'arm' ? armStat(i) : PARTS[k][i] || {}, A = a(kind, id), B = cur ? a(kind, cur) : {}, out = [];
  const rows = kind === 'arm' ? [['dps', 'dps', 1], ['range', 'm range', 1], ['hps', 'heat/s', 0], ['armor', 'armor', 1]] : kind === 'legs' ? [['speed', 'speed', 1], ['jump', 'jump', 1], ['armor', 'armor', 1]] : [['armor', 'armor', 1], ['heatCap', 'heat sink', 1], ['cool', 'cooling', 1]];
  for (const [k, lbl, good] of rows) { const d = (A[k] || 0) - (B[k] || 0); if (Math.abs(d) >= 0.5) out.push([lbl, Math.round(d), good ? d > 0 : d < 0]); }
  return out;
}
const SLOTS = [['la', 'arm', 'Left arm'], ['ra', 'arm', 'Right arm'], ['legs', 'legs', 'Legs'], ['core', 'core', 'Core']];
const SLOTKIND = { la: 'arm', ra: 'arm', legs: 'legs', core: 'core' };
const PAINTS = [0xffc21a, 0x2f8cff, 0xe8452c, 0x35c96b, 0xb05cff, 0xf2f2f2];
const PAINTCSS = PAINTS.map(c => '#' + c.toString(16).padStart(6, '0'));
// a paint is a preset index or a '#rrggbb' string from the color picker; anything else falls back to preset 0
const HEXRE = /^#[0-9a-f]{6}$/i;
function paintCss(c) { return typeof c === 'string' && HEXRE.test(c) ? c.toLowerCase() : PAINTCSS[(c | 0) >= 0 && (c | 0) < PAINTS.length ? c | 0 : 0]; }
function paintOf(c) { return parseInt(paintCss(c).slice(1), 16); }
// the rest of a mech's look, all free: a trim color (the joints, shins and the belt), a pattern over the paint, the visor glow, where the decal sits and a cockpit trinket.
// Colors work like paint (a preset index or '#rrggbb'), the rest are list indexes. lookOf() turns anything a peer sends into a safe look
const TRIMS = [0x4a4d52, 0x1c1d21, 0xe4ded2, 0xffc21a, 0xc23a22, 0x2c5a8a];
const TRIMNAMES = ['Gunmetal', 'Black', 'Bone', 'Hazard', 'Red', 'Navy'];
const VISORS = [0x6ff6ff, 0xffb21a, 0x7dff6a, 0xff4fd8, 0xa98bff, 0xf4f4f4];
const VISORNAMES = ['Cyan', 'Amber', 'Green', 'Pink', 'Violet', 'White'];
const PATTERNS = ['Solid', 'Hazard', 'Camo', 'Digital', 'Rust-worn', 'Chevrons'];
const TRINKETS = ['None', 'Bobblehead', 'Fuzzy dice', 'Plushie', 'Hula dancer'];
const DECALPOS = ['Sides', 'Chest', 'Shoulders', 'All over', 'Off'];
// enemy glow (visor, radar, health bars): red, or a colorblind-friendly magenta or white
const ENEMYCOLS = [0xff2a1a, 0xff3cf0, 0xf4f4f4], ENEMYCOLNAMES = ['Red', 'Magenta', 'White'];
const ecss = () => '#' + enemyCol().toString(16).padStart(6, '0');
function colCss(c, list) { const css = list.map(v => '#' + v.toString(16).padStart(6, '0')); return typeof c === 'string' && HEXRE.test(c) ? c.toLowerCase() : css[(c | 0) >= 0 && (c | 0) < list.length ? c | 0 : 0]; }
const colOf = (c, list) => parseInt(colCss(c, list).slice(1), 16);
const ixOf = (v, n) => Number.isInteger(v) && v >= 0 && v < n ? v : 0;
const colSafe = (c, n) => typeof c === 'string' ? (HEXRE.test(c) ? c.toLowerCase() : 0) : ixOf(c, n);
function lookOf(p) { p = p || {}; return { color: colSafe(p.color, PAINTS.length), trim: colSafe(p.trim, TRIMS.length), visor: colSafe(p.visor, VISORS.length), pat: ixOf(p.pat, PATTERNS.length), trink: ixOf(p.trink, TRINKETS.length), decal: ixOf(p.decal, DECALS.length), dpos: ixOf(p.dpos, DECALPOS.length) }; }
// a pattern's second color is the trim, unless the trim is too close to the paint to read: then a dark shade of the paint
function patCol(paint, trim) { const ch = (c, i) => (c >> (16 - i * 8)) & 255; let d = 0; for (let i = 0; i < 3; i++) d += Math.abs(ch(paint, i) - ch(trim, i)); if (d > 110) return trim; let o = 0; for (let i = 0; i < 3; i++) o = o << 8 | Math.round(ch(paint, i) * 0.32); return o; }
// the look as buildMech takes it: plain numbers
function lookCfg(p) { const L = lookOf(p); return { color: paintOf(L.color), trim: colOf(L.trim, TRIMS), visor: colOf(L.visor, VISORS), pat: L.pat, trink: L.trink, decal: L.decal, dpos: L.dpos }; }
// classes: a quick-pick loadout plus one small pilot perk. Everything stays editable after picking
function partsOf(m, inGame) {
  m = m || {}; const C = typeof m.cls === 'string' && Object.prototype.hasOwnProperty.call(CLASSES, m.cls) ? m.cls : 'assault', D = CLASSES[C];
  const ok = (T, id, def, arm) => { if (arm && inGame && id === null) return null; if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(T, id)) return def; if (isSup(id) && !inGame) return def; return id; };
  return { cls: C, la: ok(PARTS.arm, m.la, D.la, 1), ra: ok(PARTS.arm, m.ra, D.ra, 1), legs: ok(PARTS.legs, m.legs, D.legs), core: ok(PARTS.core, m.core, D.core) };
}
var CLASSES = {
  assault: { name: 'Assault', la: 'autocannon', ra: 'rockets', legs: 'strider', core: 'reactor', perk: 'Weapons run 15% cooler' },
  brawler: { name: 'Brawler', la: 'hammer', ra: 'flamer', legs: 'sprinter', core: 'overclock', perk: 'Hammer and bash hit 20% harder' },
  sniper: { name: 'Sniper', la: 'autocannon', ra: 'rail', legs: 'hopper', core: 'reactor', perk: '+20% damage on hits past 40 m' },
  tank: { name: 'Tank', la: 'shield', ra: 'rockets', legs: 'tread', core: 'bulwark', perk: 'Takes 10% less damage' },
  scout: { name: 'Scout', la: 'grapple', ra: 'autocannon', legs: 'hover', core: 'overclock', perk: 'Boost recharges 30% faster' },
  engineer: { name: 'Engineer', la: 'arc', ra: 'scatter', legs: 'strider', core: 'patch', perk: 'Bolts on parts and reboots twice as fast' },
};
const DECALS = ['★', '⚡', '☠', '✚', '◆', '⚙'];

const ENEMIES = {
  scrapper: { name: 'Scrapper', scale: 0.72, hp: { core: 42, la: 18, ra: 18, legs: 26 }, speed: 10, range: 20, la: 'autocannon', ra: null, legs: 'sprinter', core: 'reactor', col: 0x6b5a48, wreck: false },
  gunner: { name: 'Gunner', scale: 1, hp: { core: 95, la: 36, ra: 36, legs: 55 }, speed: 6.8, range: 38, la: 'autocannon', ra: 'autocannon', legs: 'strider', core: 'reactor', col: 0x5d6660, wreck: true },
  bruiser: { name: 'Bruiser', scale: 1.25, hp: { core: 230, la: 70, ra: 70, legs: 110 }, speed: 4.8, range: 30, la: 'rockets', ra: 'scatter', legs: 'tread', core: 'bulwark', col: 0x6e4a3a, wreck: true, thrower: true },
  lancer: { name: 'Lancer', scale: 1, hp: { core: 75, la: 30, ra: 30, legs: 40 }, speed: 6.2, range: 80, la: 'rail', ra: null, legs: 'hopper', core: 'overclock', col: 0x4d4f63, wreck: true },
  boss: { name: 'Juggernaut', scale: 2.7, hp: { core: 1000, la: 280, ra: 280, legs: 460 }, speed: 3.4, range: 70, dmgM: 1.3, rof: 0.75, la: 'rockets', ra: 'rail', legs: 'tread', core: 'bulwark', col: 0x3d2b25, wreck: true, thrower: true },
  // drones come in swarms: small fast flyers that orbit a pilot, zap, and dive in to peck (a beep and a flashing eye first). Every hit lands on the core, so splash and scatter shred them
  drone: { name: 'Drone', scale: 0.55, hp: { core: 15, la: 1, ra: 1, legs: 1 }, speed: 12, range: 14, la: null, ra: null, legs: 'hover', core: 'reactor', col: 0x5a524a, wreck: false, fly: 1, peck: 6.5 },
  // the mortar walker hangs back and lobs shells from the tube on its back: a red circle marks where each one lands, so keep moving
  mortar: { name: 'Mortar Walker', scale: 1.1, hp: { core: 115, la: 40, ra: 40, legs: 70 }, speed: 5.4, range: 70, la: 'autocannon', ra: null, legs: 'strider', core: 'bulwark', col: 0x5a6040, wreck: true, mortar: 1 },
};
// elite modifiers, one bit each in the snapshot (32: its shield is broken, 64: winding up an attack). From wave 6, more of them every wave.
// take: share of damage that gets through (the Armored plates: everything but the vent). shp: the Shielded energy shield at wave 1 (it grows like hp), back up after reT seconds.
// boom/bdmg: the Volatile blast a beat after it dies. aura/heal: the Repairer mends every limb in reach by this share of full each second (itself at half)
const ELITES = {
  armored: { bit: 1, name: 'Armored', col: 0xa8c4e8, hp: 1.3, take: 0.45 },
  berserk: { bit: 2, name: 'Berserker', col: 0xff2a1a, hp: 1.15, speed: 1.45, rof: 1.25, lunge: 22 },
  shield: { bit: 4, name: 'Shielded', col: 0x2f9dff, hp: 1, shp: 75, reT: 9 },
  volatile: { bit: 8, name: 'Volatile', col: 0xffa21a, hp: 1, boom: 8, bdmg: 44, fuse: 0.85 },
  repair: { bit: 16, name: 'Repairer', col: 0x45ff6a, hp: 1.1, aura: 13, heal: 0.035 },
};
const ELITEOK = { scrapper: ['berserk', 'volatile'], gunner: ['armored', 'berserk', 'shield', 'volatile', 'repair'], bruiser: ['armored', 'shield', 'repair', 'volatile'], lancer: ['armored', 'shield', 'volatile'], mortar: ['armored', 'shield', 'repair'], boss: ['armored'] };
const elNames = el => Object.values(ELITES).filter(X => el & X.bit);
// wave events: [banner, what it means]. Boss waves every 10th bring a variant; the others come every few waves from wave 7
const WEVENTS = { blackout: ['BLACKOUT', 'The lamps are out. Watch for their visors'], scrap: ['SCRAP RAIN', 'Parts are falling all wave long'], pack: ['ELITE PACK', 'Fewer of them, and every one is elite'], swarm: ['DRONE SWARM', 'Splash and scatter shred drones'], warlord: ['WARLORD', 'The Juggernaut brings a shielded escort'], twin: ['TWIN JUGGERNAUTS', 'Two of them. Split their fire'] };
// damage enemy weapons deal to players, per projectile
// flamer, arc and shield are player-only parts: no enemy carries them
const EDMG = { hammer: 0, grapple: 0, flamer: 0, arc: 0, shield: 0, autocannon: 4.2, scatter: 3.2, rockets: 15, rail: 24, emortar: 30 };
const ESPEED = { autocannon: 58, scatter: 52, rockets: 30, rail: 190 };
const EREST = { autocannon: 0.55, scatter: 1.9, rockets: 2.8, rail: 4.2 };
// how waves grow, per wave (W) and per extra pilot (P). Counts and toughness scale a little with the crew (a crew's edge is spreading the fire); enemy damage, elites and aggression only with the wave
// cntW2: the count grows slower past cntK, so late waves get harder (elites, aggression, damage) more than longer. dmgW2: extra damage per wave past cntK
// elite share from el0 (el1 at that wave, +elW a wave, up to elMax); a second modifier from wave el2. agg: aggression 0..1 from wave agg0 to agg1 (flanking, focus fire, rate and aim)
const WAVE = { cnt0: 4, cntW: 1.2, cntW2: 0.5, cntK: 9, cntP: 0.25, hpW: 0.06, hpP: 0.04, bossP: 0.6, dmg0: 0.65, dmgW: 0.05, dmgW2: 0.03, cap0: 4, capP: 1.1, capLate: 1, el0: 6, el1: 0.1, elW: 0.03, elMax: 0.42, el2: 16, agg0: 4, agg1: 16 };
const waveDmg = w => WAVE.dmg0 + WAVE.dmgW * (w - 1) + WAVE.dmgW2 * Math.max(0, w - WAVE.cntK);
const waveAgg = w => clamp((w - WAVE.agg0) / (WAVE.agg1 - WAVE.agg0), 0, 1);

const PROPS = {
  car: { hp: 130, r: 2.0, mass: 2, grab: true, boom: 7, bdmg: 55, h: 1.5, burn: 1, fire: 3 },
  van: { hp: 170, r: 2.4, mass: 2.6, grab: true, boom: 7.5, bdmg: 60, h: 2.2, burn: 1, fire: 3.5 },
  barrel: { hp: 22, r: 0.8, mass: 0.6, grab: true, boom: 6.5, bdmg: 75, h: 1.3, fire: 3.5 },
  crate: { hp: 45, r: 1.1, mass: 0.9, grab: true, boom: 0, h: 1.6 },
  wreck: { hp: 70, r: 1.8, mass: 2.2, grab: true, boom: 5, bdmg: 35, h: 1.8, burn: 1, fire: 2.5 },
  // gas tank: shot hard it vents and rockets off, then blows up big and leaves a wide fire
  tank: { hp: 50, r: 0.9, mass: 1.2, grab: true, boom: 9, bdmg: 85, h: 2.3, fire: 5, vent: 1 },
  pillar: { hp: 220, r: 1.5, mass: 9, grab: false, boom: 0, h: 9 },
  block: { hp: 110, r: 1.4, mass: 3, grab: false, boom: 0, h: 2.8 },
  drop: { hp: 260, r: 1.6, mass: 6, grab: false, boom: 0, h: 2.2 },
};

const WAVES = 10;
const VS_TIME = 20 * 60, TITAN_S = 2.2;
const MODES = { coop: ['Waves', 'Waves: hold out together against endless, harder waves. A Juggernaut every 5th. One reboot each.'], vs: ['Versus Scrapyard', 'Versus: free-for-all for 20 minutes. Most scraps wins, and kills drop the victim\'s parts.'], titan: ['Versus Titan', 'Titan: one pilot is a giant mech against everyone for 20 minutes. Scrap the Titan (3 points) to become it.'] };
const PUBLIC_URL = 'https://ethanlittlefield3-tech.github.io/scrapwar/';
const TIPS = ['Shoot the glowing chest vent for triple damage', 'Scrap the Juggernaut for a super weapon with limited shots', 'G picks which arm a part bolts onto', 'Press E by a car to lift it as a shield, then click to throw it', 'Shot-off arms drop as parts. Hold E on a glowing part to bolt it on', 'Bolting on a part fully repairs that limb', 'Red laser on you? A Lancer is about to fire. Get behind something', 'Barrels and cars explode when destroyed', 'R vents heat in an emergency', 'Q fires Overdrive when the meter is full', 'A mech with no arms charges in and blows up', 'Concrete pillars break. Containers do not', 'A glowing ring marks an elite: blue shields block from the front, so flank them', 'Kill the green Repairer first: it mends everything near it', 'Amber Volatiles blow up a beat after they die. Back off', 'A red circle on the ground is a mortar shell on its way'];
const ARENA = 104; // half size: junkyard in the west and middle, the clean district east of x = 56

// ---------- utils ----------
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
function mulberry(s) { return function () { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function angDiff(a, b) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let UID = 1;
const uid = () => UID++;
function partName(slot, id) { const k = SLOTKIND[slot] || slot; return PARTS[k] && PARTS[k][id] ? PARTS[k][id].name : id; }
// ---------- garage stats: one number per part for the bars, and a summary for a whole loadout ----------
function armStat(id) {
  const P = PARTS.arm[id]; if (!P) return { dps: 0, range: 0, hps: 0, armor: 0 };
  const dps = P.kind === 'shield' ? 0 : P.dmg * (P.pellets || 1) / P.rate * (P.chain ? 1.3 : 1);
  const range = P.kind === 'melee' || P.kind === 'fist' ? P.reach : P.kind === 'proj' ? 120 : P.range || 0;
  return { dps, range, hps: P.heat / P.rate, armor: P.armor };
}
function loadoutStat(c) {
  const a = armStat(c.la), b = armStat(c.ra), L = PARTS.legs[c.legs], C = PARTS.core[c.core];
  const hps = a.hps + b.hps, net = hps - C.cool;
  return { dps: a.dps + b.dps, range: Math.max(a.range, b.range), armor: a.armor + b.armor + L.armor + C.armor, speed: L.speed, jump: L.jump, sustain: net <= 0 ? Infinity : C.heatCap / net };
}
