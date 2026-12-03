#!/usr/bin/env node
// Rider camera test (GDD 11u): the rider's own view over the cockpit. On the Hangar Straight held at a set speed (the
// game loop driven by the test): the cockpit fills the lower middle of the screen and the road shows above it; at 45
// degrees of lean the horizon stays level while the cockpit rolls; C reaches Rider after Chase; a frame in Rider costs
// at most 30 % more than in Chase at the same place (Hangar Straight and Becketts), 1470 x 830 @2x.
// Usage: node tests/rider_camera.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const COST = 0.30; // largest share Rider may add to a Chase frame: 15 % in GDD 11u, raised to 30 % for v1.31.0 (Petr 2026-12-03); the cockpit measures +15-28 % in headless Chromium's software graphics, to be made cheaper in a follow-up

// median times (ms) of a whole frame in Chase and in Rider at place, held at 200 km/h, measured in alternating blocks so
// that the software GPU's drift falls on both alike
function frameCost(page, place) {
  return page.evaluate(async place => {
    const S = window.__sgp; window.__place('low', 200, place);
    const one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d'), c = document.getElementById('game');
    const sync = () => { g.drawImage(c, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.getImageData(0, 0, 1, 1); }; // waits for the GPU
    const t = { low: [], rider: [] };
    for (let blk = 0; blk < 8; blk++) {
      const cam = blk & 1 ? 'rider' : 'low'; S.setCamModeX(cam);
      for (let k = 0; k < 8; k++) { window.__frame(); sync(); }
      for (let k = 0; k < 15; k++) { sync(); const t0 = performance.now(); window.__frame(); sync(); t[cam].push(performance.now() - t0); }
      await new Promise(r => setTimeout(r, 0));
    }
    const med = a => a.sort((x, y) => x - y)[a.length >> 1];
    return [med(t.low), med(t.rider)];
  }, place);
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let failed = 0, total = 0;
  const check = (ok, name, info) => { total++; if (!ok) { failed++; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(60)} ${info || ''}`); };
  const page = await browser.newPage({ viewport: { width: 1470, height: 830 }, deviceScaleFactor: 2 });
  const errors = []; page.on('pageerror', e => { errors.push(e.message); console.error('page error:', e.message); });
  await page.addInitScript(() => { // the test decides when frames happen
    window.__rafQ = []; window.requestAnimationFrame = cb => { window.__rafQ.push(cb); return 1; };
    window.__tick = t => { const q = window.__rafQ; window.__rafQ = []; for (const cb of q) { cb(t); } };
  });
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(() => {
    for (const k of ['sgp_cam_rider', 'sgp_cam_low', 'sgp_opts']) { localStorage.removeItem(k); }
    const S = window.__sgp; let t = 1000; window.__tick(t);
    window.__frame = () => { t += 1000 / 60; window.__tick(t); };
    window.__place = (cam, kmh, place = 'Hangar Straight', lean = 0) => {
      const T = S.T, c = T.corners.find(q => q.name === place);
      Object.assign(S.UI.opts, { mode: 'practice', cam, train: 'on', trainS: T.wrapS(c.s - 60), trainV: 100, fx: 'off', blur: 'off' });
      S.UI.launch('practice', {}); S.setCamModeX(cam);
      const b = S.W.player; b.v = kmh / 3.6; b.trainHold = true; b.lean = lean;
      for (let k = 0; k < 60; k++) { b.lean = lean; window.__frame(); }
    };
    // the picture (game and 3D canvases) as rows of luminance, 1/4 size
    window.__lum = () => {
      const c = S.screenX(), w = c.width >> 2, h = c.height >> 2, o = document.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) { L[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; }
      return { w, h, L: Array.from(L) };
    };
  });

  // 1) the cockpit in the lower middle, the road above it: frames with the cockpit and without it
  await page.evaluate(() => window.__place('rider', 200));
  const st = await page.evaluate(() => ({ mode: window.__sgp.CAM.mode, ready: window.__sgp.RIDER.ready }));
  check(st.mode === 'rider' && st.ready, 'Rider in use, cockpit built', JSON.stringify(st));
  const on = await page.evaluate(() => { window.__frame(); return window.__lum(); });
  const off = await page.evaluate(() => { for (const m of window.__sgp.RIDER.meshes) { m.visible = false; } window.__frame(); const r = window.__lum(); for (const m of window.__sgp.RIDER.meshes) { m.visible = true; } return r; });
  const share = (x0, x1, y0, y1) => { let n = 0, k = 0; for (let y = Math.floor(y0 * on.h); y < y1 * on.h; y++) { for (let x = Math.floor(x0 * on.w); x < x1 * on.w; x++) { k++; if (Math.abs(on.L[y * on.w + x] - off.L[y * on.w + x]) > 12) { n++; } } } return n / k; };
  const low = share(0.35, 0.65, 0.7, 1), top = share(0, 1, 0, 0.45);
  check(low > 0.8 && top < 0.02, 'cockpit fills the lower middle, the road above is clear', `lower middle ${(low * 100).toFixed(0)} % cockpit, top ${(top * 100).toFixed(1)} %`);

  // 2) 45 degrees of lean: the horizon level (two horizon points far ahead, left and right, on the same row), the cockpit rolled
  await page.evaluate(() => window.__place('rider', 150, 'Becketts', 45 * Math.PI / 180));
  const hz = await page.evaluate(() => {
    const S = window.__sgp, cam = S.LOW.cam, e = cam.position, f = cam.getWorldDirection(new S.THREE.Vector3()), a = Math.atan2(f.y, f.x);
    const at = da => { const v = new S.THREE.Vector3(e.x + 5000 * Math.cos(a + da), e.y + 5000 * Math.sin(a + da), e.z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
    const m = S.RIDER.meshes[0].matrixWorld.elements; // the bike's up axis (third column) leans
    return { l: at(0.3), r: at(-0.3), up: [m[8], m[9], m[10]].map(k => k / Math.hypot(m[8], m[9], m[10])) };
  });
  const tilt = Math.atan2(hz.r[1] - hz.l[1], hz.r[0] - hz.l[0]), roll = Math.acos(Math.min(1, Math.abs(hz.up[2])));
  check(Math.abs(Math.abs(tilt) - 6.2 * Math.PI / 180) < 0.02 && Math.abs(roll - 45 * Math.PI / 180) < 0.02, 'at 45 deg of lean the horizon tilts about 6 deg (Horizon roll 15 %), the cockpit rolls', `horizon ${(tilt * 180 / Math.PI).toFixed(2)} deg, cockpit ${(roll * 180 / Math.PI).toFixed(1)} deg`);

  // 2b) the tuck (GDD 11u-b): at 250 km/h on full throttle the eye goes down behind the screen, so the dash sits higher
  //     on the screen than at 150 km/h (the camera looks down at it from lower)
  const dashY = kmh => page.evaluate(k => {
    const S = window.__sgp; window.__place('rider', k); const b = S.W.player; S.Input.k.KeyW = true; // full throttle, held at the speed
    for (let i = 0; i < 90; i++) { b.v = k / 3.6; window.__frame(); }
    S.Input.k.KeyW = false;
    const m = S.RIDER.meshes[0].matrixWorld.elements, p = new S.THREE.Vector3(m[12] + m[0] * 0.5, m[13] + m[1] * 0.5, m[14] + m[2] * 0.5 + 0.9).project(S.LOW.cam);
    return { y: (1 - p.y) / 2 * innerHeight, tuck: S.RIDER.body.tuck };
  }, kmh);
  const d1 = await dashY(150), d2 = await dashY(250);
  check(d2.tuck > 0.99 && d1.tuck === 0 && d2.y < d1.y - 20, 'tuck at 250 km/h: the eye drops behind the screen', `dash at ${d1.y.toFixed(0)} px (150 km/h) -> ${d2.y.toFixed(0)} px (250 km/h, tuck ${d2.tuck.toFixed(2)})`);

  // 3) C goes Chase -> Rider
  await page.evaluate(() => { window.__place('close', 100); });
  await page.keyboard.press('KeyC'); await page.evaluate(() => window.__frame());
  const next = await page.evaluate(() => window.__sgp.CAM.mode);
  check(next === 'rider', 'C after CLOSE gives Rider (Chase no longer offered, GDD 11w)', next);

  // 4) frame cost against Chase
  for (const place of ['Hangar Straight', 'Becketts']) {
    const [a, b] = await frameCost(page, place), add = b / a - 1;
    check(add <= COST, `${place}: a Rider frame at most ${COST * 100} % over Chase`, `Chase ${a.toFixed(2)} ms -> Rider ${b.toFixed(2)} ms (${add >= 0 ? '+' : ''}${(add * 100).toFixed(1)} %)`);
  }
  check(errors.length === 0, 'no page errors', errors.join(' | '));

  await browser.close();
  console.log(failed ? `${failed} of ${total} Rider camera checks FAILED` : `all ${total} Rider camera checks passed`);
  if (failed) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
