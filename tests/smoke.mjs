// ---------- headless smoke test: a room of 3 on one machine ----------
// Starts a local PeerJS broker and a static server, opens a host and 2 friends in headless Chromium,
// and checks the menu loads, a room opens, friends join, the match starts for everyone, a move reaches
// the host, the first wave arrives, solo play starts, and no page throws an error.
// Usage: bash tools/build.sh && node tests/smoke.mjs   (needs Playwright with Chromium). Screenshots land in tests/out/.
// Headless Chromium draws with SwiftShader (software), so expect ~10 fps.
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
const require = createRequire(import.meta.url);
let playwright; try { playwright = require('playwright'); } catch { playwright = await import('playwright'); }
const { chromium } = playwright;

const PORT = 8098, BASE = `http://127.0.0.1:${PORT}/?nosplash=1&peerhost=127.0.0.1&peerport=9000`;
mkdirSync('tests/out', { recursive: true });
const page0 = readFileSync('index.html');
const http = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end(page0); }).listen(PORT, '127.0.0.1');
const peer = spawn(process.execPath, ['tools/peerserver.cjs'], { stdio: 'ignore' });
await new Promise(r => setTimeout(r, 1000));

const results = []; const ok = (name, pass, info = '') => { results.push({ name, pass }); console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`); };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
// CI runners draw slower than a desktop: TEST_SLOW=2 gives every wait twice as long
const SLOW = Math.max(1, +process.env.TEST_SLOW || 1);
const errors = [];
async function open(name, url = BASE) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { try { localStorage['scrapwar.tut'] = '1'; } catch (e) { } }); // skip first-run training
  await ctx.route(/fonts\.(googleapis|gstatic)/, r => r.abort()); // no internet needed
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${name}: ${e.message}`));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 * SLOW }); return page;
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const waitFor = async (page, fn, arg, ms = 30000) => { try { await page.waitForFunction(fn, arg, { timeout: ms * SLOW, polling: 250 }); return true; } catch { return false; } };

try {
  const host = await open('host');
  ok('The game loads to the garage menu', await waitFor(host, () => typeof G !== 'undefined' && G.mode === 'menu' && !!document.getElementById('bHost')));
  await host.click('#bHost');
  ok('Host co-op room opens a room with a 5-letter code', await waitFor(host, () => G.mode === 'lobby' && /^[A-Z0-9]{5}$/.test(NET.code)));
  const code = await ev(host, () => NET.code);

  const friends = [];
  for (const n of ['Friend1', 'Friend2']) {
    const f = await open(n); await waitFor(f, () => typeof G !== 'undefined' && G.mode === 'menu');
    await f.fill('#code', code); await f.click('#bJoin'); friends.push(f);
  }
  const joined = await Promise.all(friends.map(f => waitFor(f, () => G.mode === 'lobby')));
  ok('Friends join with the room code and reach the lobby', joined.every(Boolean), joined.map(Number).join(''));
  ok('The host sees all 3 pilots in the lobby', await waitFor(host, () => H.pl.size === 3), String(await ev(host, () => H.pl.size)));
  await host.screenshot({ path: 'tests/out/lobby.png' });

  await host.click('#bStart');
  const all = [host, ...friends];
  const started = await Promise.all(all.map(p => waitFor(p, () => G.mode === 'game' && !!G.me)));
  ok('Start match puts every pilot in the match', started.every(Boolean), started.map(Number).join(''));

  // a friend holds W until they have walked 1.5 m (frame-rate independent), and the host sees it
  const f1 = friends[0], f1id = await ev(f1, () => NET.myId);
  const seen = () => ev(host, id => { const p = H.pl.get(id); return p ? [p.x, p.z] : null; }, f1id);
  await f1.bringToFront(); await f1.waitForTimeout(1000); const before = await seen(), own0 = await ev(f1, () => [G.me.x, G.me.z]);
  await f1.keyboard.down('KeyW');
  const walked = await waitFor(f1, o => Math.hypot(G.me.x - o[0], G.me.z - o[1]) > 1.5, own0);
  await f1.keyboard.up('KeyW');
  const hostSaw = await waitFor(host, ([id, b]) => { const p = H.pl.get(id); return p && b && Math.hypot(p.x - b[0], p.z - b[1]) > 1; }, [f1id, before]);
  const after = await seen(), moved = before && after ? Math.hypot(after[0] - before[0], after[1] - before[1]) : 0;
  ok('A friend walks with W and the host sees them move', walked && hostSaw, `${moved.toFixed(2)} m; walked ${walked}; fps-limited game time ${(await ev(f1, () => G.t)).toFixed(1)} s`);

  // headless draws ~5 fps and game time is capped per frame, so skip the 7 s countdown instead of waiting it out
  await host.bringToFront(); await ev(host, () => { if (G.wstate === 'pre') G.wtimer = 0.1; });
  ok('The first wave of enemies arrives', await waitFor(host, () => G.wave >= 1 && H.en.size > 0, null, 45000), `wave ${await ev(host, () => G.wave)}, ${await ev(host, () => H.en.size)} enemies`);
  await host.screenshot({ path: 'tests/out/match-host.png' }); await f1.screenshot({ path: 'tests/out/match-friend.png' });

  // solo, in a fresh tab once the room is closed
  for (const p of all) await p.context().close();
  const solo = await open('solo'); await waitFor(solo, () => typeof G !== 'undefined' && G.mode === 'menu');
  await solo.click('#bSolo');
  ok('Solo play starts a match', await waitFor(solo, () => G.mode === 'game' && !!G.me));
} catch (e) { ok('Test run finished without crashing', false, e.message); }

ok('No page threw an error', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close(); http.close(); peer.kill();
const failed = results.filter(r => !r.pass).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
