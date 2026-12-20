// ---------- headless phone test: no zoom by accident (src/nozoom.js) ----------
// A phone's browser zooms a page when a button is tapped twice or two fingers move apart, and an iPhone ignores what the
// page says about it. This opens the built game on a phone-sized touch screen as a browser that ignores the page's zoom
// settings, and checks the garage, a solo match and the Junk King's map with real fingers: nothing zooms, every tap still
// counts once, and a page that is zoomed anyway says how to get back and lets the pinch through, in a match too.
// Usage: bash tools/build.sh && node tests/zoom.mjs   (needs Playwright with Chromium). Screenshots land in tests/out/.
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium, devices } = playwright;

const PORT = 8097, BASE = `http://127.0.0.1:${PORT}/?nosplash=1`;
mkdirSync('tests/out', { recursive: true });
const page0 = readFileSync('index.html');
const http = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page0); }).listen(PORT, '127.0.0.1');

const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
// CI runners draw slower than a desktop: TEST_SLOW=2 gives every wait twice as long
const SLOW = Math.max(1, +process.env.TEST_SLOW || 1);
const errors = [];
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 250 }); return true; } catch { return false; } };

// a phone: its own browser profile, touch, and the size of a phone held sideways
async function phone() {
  const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
  await ctx.addInitScript(() => {
    try { localStorage['scrapwar.tut'] = '1'; } catch (e) { } // skip first-run training
    // an iPhone has no fullscreen for a page, and a fullscreen page cannot zoom at all, which would hide everything checked here
    for (const k of ['fullscreenEnabled', 'webkitFullscreenEnabled']) Object.defineProperty(Document.prototype, k, { get: () => false, configurable: true });
  });
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); // no internet needed
  return ctx;
}
async function open(ctx, name, url) {
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 * SLOW });
  await waitFor(p, () => typeof G !== 'undefined' && G.mode === 'menu');
  return p;
}
// how far the page is zoomed in: the page's width over the width the window shows (1 = not at all)
const zoomOf = p => p.evaluate(() => Math.round(document.documentElement.clientWidth / visualViewport.width * 100) / 100);
// what fingers did reaches the page's own numbers with its next frame: wait for two of them, however slowly the machine draws
const drawn = async p => { await p.waitForTimeout(350); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))); };
// a browser that ignores what the page asks for, as Safari does on an iPhone: no scale limits, no touch-action
const likeSafari = async p => {
  await p.evaluate(() => { document.querySelector('meta[name=viewport]').content = 'width=device-width,initial-scale=1'; const s = document.createElement('style'); s.textContent = '*{touch-action:auto!important}'; document.head.appendChild(s); });
  await drawn(p);
};
// the middle of something on the page
const mid = (p, sel) => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; }, sel);
// real fingers on a page, through the browser's own touch input
async function fingers(p) {
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  // two of them on a line through x, y, from d0 to d1 px from the middle (apart, or together)
  const pinch = async (x, y, d0, d1) => {
    const pts = d => [{ x: x - d, y, id: 1 }, { x: x + d, y, id: 2 }];
    await touch('touchStart', pts(d0)); for (let i = 1; i <= 12; i++) { await touch('touchMove', pts(d0 + (d1 - d0) * i / 12)); await p.waitForTimeout(16); }
    await touch('touchEnd', []); await drawn(p);
  };
  const shows = () => ev(p, () => [Math.round(visualViewport.width / 2), Math.round(visualViewport.height / 2), visualViewport.width]);
  // two fingers closing in the middle of what shows. While the page is zoomed, x and y count from the corner of the part that shows and
  // in the page's own px, so that part is only as wide as the window over the zoom: a finger put outside it is on no screen at all
  const pinchIn = async () => { const [x, y, w] = await shows(); await pinch(x, y, Math.round(w * 0.35), Math.round(w * 0.05)); };
  // the browser's own zoom, which the page never sees as touches: in, and back out whatever the page does (about the middle of what shows)
  const browserZoom = async k => { const [x, y] = await shows(); await cdp.send('Input.synthesizePinchGesture', { x, y, scaleFactor: k, relativeSpeed: 800 }); };
  // (a page a check found zoomed is put back first, so the next check stands by itself)
  const backOut = async () => { for (let i = 0; i < 3 && (await zoomOf(p)) > 1; i++) { await browserZoom(0.25); await drawn(p); } };
  return { touch, pinch, pinchIn, browserZoom, backOut };
}

try {
  const ctx = await phone(), p = await open(ctx, 'phone', BASE), { touch, pinch, pinchIn, browserZoom, backOut } = await fingers(p);
  ok('The game loads to the garage on a phone, with the touch controls in use', await waitFor(p, () => typeof G !== 'undefined' && G.mode === 'menu' && TOUCH.dev && TOUCH.act && !!document.querySelector('#panel .slot button')), await ev(p, () => `${innerWidth} x ${innerHeight}`));
  await likeSafari(p);

  // ---- the garage ----
  const pm = await mid(p, '#panel');
  await pinch(pm[0], pm[1], 30, 150);
  ok('In the garage, two fingers moving apart do not zoom the page', (await zoomOf(p)) === 1, `zoom ${await zoomOf(p)}`);
  await backOut();

  const s0 = await ev(p, () => document.getElementById('panel').scrollTop);
  await touch('touchStart', [{ x: pm[0], y: 300, id: 1 }]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: pm[0], y: 300 - i * 18, id: 1 }]); await p.waitForTimeout(16); }
  await touch('touchEnd', []);
  const scrolled = await waitFor(p, s => document.getElementById('panel').scrollTop > s + 60, s0, 5000);
  ok('...and one finger still scrolls its list', scrolled, `from ${s0} to ${await ev(p, () => Math.round(document.getElementById('panel').scrollTop))} px`);

  // two quick taps in one place are a double tap to the browser, and must still be two taps to the game, each counted once.
  // The arrow beside a part steps to the next part; every tap is written down with what it hit, and every tick the buttons make is counted
  const slot = await ev(p, () => {
    const b = [...document.querySelectorAll('#panel .slot button[data-d="1"]')].find(b => Object.keys(PARTS[SLOTKIND[b.dataset.s]]).length >= 3); if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    window.__taps = []; addEventListener('click', e => { const t = e.target.closest('button') || e.target; window.__taps.push((t.dataset && t.dataset.s ? `${t.dataset.s} ${t.dataset.d > 0 ? 'next' : 'previous'}` : t.id || t.tagName) + (e.isTrusted ? '' : ' (passed on by hand)')); }, true);
    window.__ticks = 0; const snd = window.uiSnd; window.uiSnd = (name, ...a) => { if (name === 'click') window.__ticks++; return snd(name, ...a); };
    return b.dataset.s;
  });
  await drawn(p);
  const arrow = `#panel .slot button[data-s="${slot}"][data-d="1"]`, part = () => ev(p, s => { const ks = Object.keys(PARTS[SLOTKIND[s]]); return [ks.indexOf(CFG[s]), ks.length]; }, slot);
  const ab = await mid(p, arrow), [i0, n] = await part();
  for (let i = 0; i < 2; i++) { await touch('touchStart', [{ x: ab[0], y: ab[1], id: 1 }]); await p.waitForTimeout(40); await touch('touchEnd', []); await p.waitForTimeout(70); }
  const two = await waitFor(p, () => window.__taps.length >= 2, null, 5000); await drawn(p);
  const [i2] = await part(), taps2 = await ev(p, () => ({ reached: window.__taps.slice(), ticks: window.__ticks }));
  ok('Two quick taps on the arrow beside a part are two steps: none is lost to a double tap, none counts twice, and nothing zooms', two && taps2.reached.length === 2 && i2 === (i0 + 2) % n && (await zoomOf(p)) === 1, `${JSON.stringify(taps2.reached)}, ${slot} went from ${i0 + 1} to ${i2 + 1} of ${n}, zoom ${await zoomOf(p)}`);
  ok('...and each of the two makes the button tick', taps2.ticks === 2, `${taps2.ticks} ticks`);
  await backOut();

  // a tap while another finger is down: to a browser two fingers are a pinch, and it gives the second no click of its own
  const cvAt = await ev(p, () => { const e = document.elementFromPoint(200, 180); return e ? e.id || e.tagName : ''; });
  await ev(p, () => { window.__taps.length = 0; }); const [i3] = await part(), ab2 = await mid(p, arrow);
  await touch('touchStart', [{ x: 200, y: 180, id: 1 }]); await p.waitForTimeout(60);
  await touch('touchStart', [{ x: 200, y: 180, id: 1 }, { x: ab2[0], y: ab2[1], id: 2 }]); await p.waitForTimeout(40);
  await touch('touchEnd', [{ x: ab2[0], y: ab2[1], id: 2 }]); // (lifts only the finger that is named)
  const one = await waitFor(p, () => window.__taps.length >= 1, null, 5000); await drawn(p);
  await touch('touchEnd', []); await drawn(p);
  const [i4] = await part(), taps1 = await ev(p, () => window.__taps.slice());
  ok('A tap on an arrow counts, once, while another finger rests on the mech', one && taps1.length === 1 && i4 === (i3 + 1) % n && (await zoomOf(p)) === 1, `the resting finger is on ${cvAt}; ${JSON.stringify(taps1)}, ${slot} went from ${i3 + 1} to ${i4 + 1} of ${n}, zoom ${await zoomOf(p)}`);
  await backOut();

  // ---- zoomed anyway ----
  // Safari tells a page about a pinch with an event of its own, and a page that refuses it has no pinch at all: play that event by hand
  const safariPinch = () => ev(p, () => { const e = new Event('gesturestart', { bubbles: true, cancelable: true }); document.body.dispatchEvent(e); return e.defaultPrevented; });
  const refused0 = await safariPinch();
  await ev(p, () => { window.__fits = 0; addEventListener('resize', () => window.__fits++); });
  await browserZoom(2);
  const bar = await waitFor(p, () => { const b = document.getElementById('nk-unzoom'); return !!b && /Pinch two fingers together/.test(b.textContent); }, null, 5000), z1 = await zoomOf(p);
  await p.screenshot({ path: 'tests/out/zoom-garage.png' });
  ok('A page that is zoomed anyway says how to get back', bar && z1 > 1.5, `zoomed to ${z1}, ${bar ? 'the bar is up' : 'no bar'}`);
  const refused1 = await safariPinch();
  ok("Safari's own pinch is refused while the page is not zoomed, and let through once it is, so it can zoom back out", refused0 === true && refused1 === false, `refused before: ${refused0}, refused while zoomed: ${refused1}`);

  // a match can start while the page is zoomed. On an iPhone it then fits its picture to the part of the window that shows (the window of
  // the test browser keeps its size), so when the zoom ends the page has to be told to fit itself again
  const forW = () => ev(p, () => Math.round(document.getElementById('cv').width / R.r.getPixelRatio()));
  await ev(p, () => document.getElementById('bSolo').click());
  const inMatch = await waitFor(p, () => G.mode === 'game' && !!G.me, null, 60000); await drawn(p);
  const zm = await zoomOf(p);
  for (let i = 0; i < 3 && (await zoomOf(p)) > 1; i++) await pinchIn();
  const z2 = await zoomOf(p);
  ok('In a match too a pinch zooms the page back out: the play surface steps aside while the page is zoomed', inMatch && zm > 1.5 && z2 === 1 && await waitFor(p, () => !document.getElementById('nk-unzoom'), null, 5000), `the match started zoomed to ${zm}, then ${z2}`);
  await backOut();
  const told = await waitFor(p, () => window.__fits > 0, null, 5000), w1 = await forW(), wAll = await ev(p, () => innerWidth);
  ok('...and then the picture is told to fit the whole window again', told && w1 === wAll, `told ${await ev(p, () => window.__fits)} times; the picture is drawn for a window ${w1} px wide, the window is ${wAll}`);
  await p.screenshot({ path: 'tests/out/zoom-match.png' });

  // ---- a match: the stick thumb on the left, the aim thumb on the right ----
  await p.bringToFront(); const yaw0 = await ev(p, () => G.me.yaw);
  await touch('touchStart', [{ x: 150, y: 250, id: 1 }]); await touch('touchStart', [{ x: 150, y: 250, id: 1 }, { x: 650, y: 150, id: 2 }]);
  for (let i = 1; i <= 10; i++) { await touch('touchMove', [{ x: 150 - i * 6, y: 250, id: 1 }, { x: 650 + i * 6, y: 150, id: 2 }]); await p.waitForTimeout(30); }
  const both = await waitFor(p, y => G.padS < -0.5 && Math.abs(G.me.yaw - y) > 0.05, yaw0, 5000), was = await ev(p, y => `stick ${G.padS.toFixed(2)}, turned ${(G.me.yaw - y).toFixed(2)}`, yaw0);
  await touch('touchEnd', []); await drawn(p);
  ok('In a match the stick thumb and the aim thumb moving apart do not zoom the game, and both keep working', both && (await zoomOf(p)) === 1, `zoom ${await zoomOf(p)}, ${was}`);
  await ctx.close();

  // ---- the Junk King: on his map two fingers are his own zoom ----
  // The King looks down on the yard and pinches to move in and out. That is the game's doing, by the fingers themselves: the browser must
  // stay out of it, and the game must still get both fingers. A King and one crew mech in one browser (?net=local needs no room service)
  const ctx2 = await phone(), king = await open(ctx2, 'king', BASE + '&net=local'), K = await fingers(king);
  await king.click('#bHost'); await waitFor(king, () => G.mode === 'lobby' && !!NET.code);
  for (let i = 0; i < 5 && (await ev(king, () => H.mode)) !== 'king'; i++) await king.click('#bMode');
  const crew = await open(ctx2, 'crew', BASE + '&net=local');
  await crew.fill('#code', await ev(king, () => NET.code)); await crew.click('#bJoin');
  await waitFor(king, () => H.pl.size === 2 && !document.getElementById('bStart').disabled); await king.bringToFront(); await king.click('#bStart');
  const crowned = await waitFor(king, () => G.mode === 'game' && kingIs(), null, 60000) && await waitFor(crew, () => G.mode === 'game' && !!G.me, null, 60000);
  await likeSafari(king); await king.bringToFront(); await drawn(king);
  const kAt = await ev(king, () => { const e = document.elementFromPoint(430, 150); return e ? e.id || e.tagName : ''; }), td0 = await ev(king, () => KG.cam.td);
  await K.pinch(430, 150, 40, 140);
  const closer = await waitFor(king, t => KG.cam.td < t - 5, td0, 5000), td1 = await ev(king, () => KG.cam.td);
  await king.screenshot({ path: 'tests/out/zoom-king.png' });
  ok("On the Junk King's map two fingers moving apart bring his own view closer, and the page does not zoom", crowned && closer && (await zoomOf(king)) === 1, `the fingers are on ${kAt}; his view went from ${Math.round(td0)} m to ${Math.round(td1)} m, the page's zoom ${await zoomOf(king)}`);
} catch (e) { ok('Test run finished without crashing', false, e.message); }

ok('No page threw an error', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); http.close();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
