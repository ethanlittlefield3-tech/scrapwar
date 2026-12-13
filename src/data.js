// ---------- data ----------
const PARTS = {
  arm: {
    autocannon: { name: 'Autocannon', kind: 'hit', dmg: 9, rate: 0.11, heat: 3.2, spread: 0.012, range: 130, armor: 80, col: 0xffc24a, desc: 'Fast and steady, low heat' },
    rail: { name: 'Rail Laser', kind: 'hit', dmg: 75, rate: 1.05, heat: 24, spread: 0, range: 240, pierce: true, armor: 65, col: 0x6ff6ff, desc: 'Huge hit that pierces, runs hot' },
    scatter: { name: 'Scatter Cannon', kind: 'hit', dmg: 9, pellets: 9, rate: 0.68, heat: 13, spread: 0.065, range: 48, armor: 95, col: 0xff8a3d, desc: 'Shreds anything up close' },
    hammer: { name: 'Wrecking Hammer', kind: 'melee', dmg: 95, rate: 0.95, heat: 9, reach: 6, armor: 120, col: 0xffc21a, desc: 'Giant melee swing. Smashes limbs, cars and pillars' },
    grapple: { name: 'Grapple Hook', kind: 'hook', dmg: 15, rate: 1.1, heat: 6, range: 75, armor: 90, col: 0x9fd0ff, desc: 'Zip across the yard, yank enemies, steal cars from afar' },
    rockets: { name: 'Rocket Pod', kind: 'proj', dmg: 48, splash: 6.5, rate: 0.72, heat: 15, speed: 62, armor: 85, col: 0xff5a2a, desc: 'Splash damage, knocks back' },
  },
  legs: {
    strider: { name: 'Strider Legs', speed: 11, jump: 11, armor: 100, eye: 4.4, desc: 'Balanced. Shift sprints' },
    sprinter: { name: 'Sprinter Legs', speed: 14.5, jump: 10, armor: 75, eye: 4.5, desc: 'Fast. Shift dashes and rams' },
    tread: { name: 'Tread Walker', speed: 8.2, jump: 5, armor: 170, eye: 3.9, desc: 'Slow tank. Shift stomps' },
    hopper: { name: 'Hopper Jets', speed: 10.5, jump: 13, armor: 85, eye: 4.4, desc: 'Shift fires jump jets' },
  },
  core: {
    reactor: { name: 'Cold Reactor', armor: 120, heatCap: 150, cool: 44, ult: 1, grab: 1, desc: 'Big heat sink, runs cool' },
    bulwark: { name: 'Bulwark Core', armor: 190, heatCap: 100, cool: 30, ult: 1, grab: 1, desc: 'Thick armor plating' },
    overclock: { name: 'Overclock Core', armor: 110, heatCap: 105, cool: 36, ult: 1.9, grab: 1, desc: 'Overdrive charges fast' },
    magnet: { name: 'Magnet Core', armor: 125, heatCap: 100, cool: 33, ult: 1, grab: 1.9, desc: 'Grab from far, throw harder' },
  },
};
const SLOTS = [['la', 'arm', 'Left arm'], ['ra', 'arm', 'Right arm'], ['legs', 'legs', 'Legs'], ['core', 'core', 'Core']];
const SLOTKIND = { la: 'arm', ra: 'arm', legs: 'legs', core: 'core' };
const PAINTS = [0xffc21a, 0x2f8cff, 0xe8452c, 0x35c96b, 0xb05cff, 0xf2f2f2];
const PAINTCSS = PAINTS.map(c => '#' + c.toString(16).padStart(6, '0'));
const DECALS = ['★', '⚡', '☠', '✚', '◆', '⚙'];

const ENEMIES = {
  scrapper: { name: 'Scrapper', scale: 0.72, hp: { core: 42, la: 18, ra: 18, legs: 26 }, speed: 10, range: 20, la: 'autocannon', ra: null, legs: 'sprinter', core: 'reactor', col: 0x6b5a48, wreck: false },
  gunner: { name: 'Gunner', scale: 1, hp: { core: 95, la: 36, ra: 36, legs: 55 }, speed: 6.8, range: 38, la: 'autocannon', ra: 'autocannon', legs: 'strider', core: 'reactor', col: 0x5d6660, wreck: true },
  bruiser: { name: 'Bruiser', scale: 1.25, hp: { core: 230, la: 70, ra: 70, legs: 110 }, speed: 4.8, range: 30, la: 'rockets', ra: 'scatter', legs: 'tread', core: 'bulwark', col: 0x6e4a3a, wreck: true, thrower: true },
  lancer: { name: 'Lancer', scale: 1, hp: { core: 75, la: 30, ra: 30, legs: 40 }, speed: 6.2, range: 80, la: 'rail', ra: null, legs: 'hopper', core: 'overclock', col: 0x4d4f63, wreck: true },
  boss: { name: 'Juggernaut', scale: 2.7, hp: { core: 2600, la: 520, ra: 520, legs: 900 }, speed: 3.4, range: 70, la: 'rockets', ra: 'rail', legs: 'tread', core: 'bulwark', col: 0x3d2b25, wreck: true, thrower: true },
};
// damage enemy weapons deal to players, per projectile
const EDMG = { hammer: 0, grapple: 0, autocannon: 4.2, scatter: 3.2, rockets: 15, rail: 24 };
const ESPEED = { autocannon: 58, scatter: 52, rockets: 30, rail: 190 };
const EREST = { autocannon: 0.55, scatter: 1.9, rockets: 2.8, rail: 4.2 };

const PROPS = {
  car: { hp: 130, r: 2.0, mass: 2, grab: true, boom: 7, bdmg: 55, h: 1.5 },
  van: { hp: 170, r: 2.4, mass: 2.6, grab: true, boom: 7.5, bdmg: 60, h: 2.2 },
  barrel: { hp: 22, r: 0.8, mass: 0.6, grab: true, boom: 6.5, bdmg: 75, h: 1.3 },
  crate: { hp: 45, r: 1.1, mass: 0.9, grab: true, boom: 0, h: 1.6 },
  wreck: { hp: 70, r: 1.8, mass: 2.2, grab: true, boom: 5, bdmg: 35, h: 1.8 },
  pillar: { hp: 220, r: 1.5, mass: 9, grab: false, boom: 0, h: 9 },
  block: { hp: 110, r: 1.4, mass: 3, grab: false, boom: 0, h: 2.8 },
  drop: { hp: 260, r: 1.6, mass: 6, grab: false, boom: 0, h: 2.2 },
};

const WAVES = 10;
const VS_TIME = 20 * 60, TITAN_S = 2.2;
const MODES = { coop: ['Waves', 'Waves: hold out together against endless, harder waves. A Juggernaut every 5th. One reboot each.'], vs: ['Versus Scrapyard', 'Versus: free-for-all for 20 minutes. Most scraps wins, and kills drop the victim\'s parts.'], titan: ['Versus Titan', 'Titan: one pilot is a giant mech against everyone for 20 minutes. Scrap the Titan (3 points) to become it.'] };
const PUBLIC_URL = 'https://ethanlittlefield3-tech.github.io/scrapwar/';
const TIPS = ['Shoot the glowing chest vent for triple damage', 'Press E by a car to lift it as a shield, then click to throw it', 'Shot-off arms drop as parts. Hold E on a glowing part to bolt it on', 'Bolting on a part fully repairs that limb', 'Red laser on you? A Lancer is about to fire. Get behind something', 'Barrels and cars explode when destroyed', 'R vents heat in an emergency', 'Q fires Overdrive when the meter is full', 'A mech with no arms charges in and blows up', 'Concrete pillars break. Containers do not'];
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
