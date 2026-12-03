#!/usr/bin/env node
// Nose cam test (GDD 11x): the TV onboard look, a camera on the bike's nose with the round gauge on the HUD. On the
// Hangar Straight held at a set speed (the game loop driven by the test): the gauge sits in the lower middle of the
// screen, the dashboard and status panel are gone, nothing of the player's bike is drawn; at 45 degrees of lean the
// picture tilts with the bike (Horizon roll 100 %) and the gauge's horizon line with it; C reaches the Nose cam after
// Rider; a frame in the Nose cam costs at most 5 % more than in Chase at the same place, 1470 x 830 @2x. Screenshots in
// shots/nose_cam/.
// Usage: node tests/nose_camera.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const COST = 0.05; // largest share the Nose cam may add to a Chase frame (GDD 11x: the noise of this measurement)
const SHOTS = path.join(__dirname, '..', 'shots', 'nose_cam');

// median times (ms) of a whole frame in Chase and in the Nose cam at place, held at 200 km/h, measured in alternating blocks so
// that the software GPU's drift falls on both alike
function frameCost(page, place) {
  return page.evaluate(async place => {
    const S = window.__sgp; window.__place('low', 200, place);
    const one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d'), c = document.getElementById('game');
    const sync = () => { g.drawImage(c, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.getImageData(0, 0, 1, 1); }; // waits for the GPU
    const t = { low: [], nose: [] };
    for (let blk = 0; blk < 8; blk++) {
      const cam = blk & 1 ? 'nose' : 'low'; S.setCamModeX(cam);
      for (let k = 0; k < 8; k++) { window.__frame(); sync(); }
      for (let k = 0; k < 15; k++) { sync(); const t0 = performance.now(); window.__frame(); sync(); t[cam].push(performance.now() - t0); }
      await new Promise(r => setTimeout(r, 0));
    }
    const med = a => a.sort((x, y) => x - y)[a.length >> 1];
    return [med(t.low), med(t.nose)];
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
    for (const k of ['sgp_cam_nose', 'sgp_cam_low', 'sgp_opts']) { localStorage.removeItem(k); }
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

  require('fs').mkdirSync(SHOTS, { recursive: true });
  const shot = async name => { await page.evaluate(() => window.__frame()); await page.screenshot({ path: path.join(SHOTS, name) }); };

  // 1) the Nose cam in use: the gauge in the lower middle, no dashboard, nothing of the player's bike drawn
  await page.evaluate(() => window.__place('nose', 272));
  const st = await page.evaluate(() => {
    const S = window.__sgp, b = S.W.player, R = S.noseGaugeR(innerHeight);
    return { mode: S.CAM.mode, on: S.noseOn(), base: !!S.NOSE.base, R, mine: (S.GL3D.meshes.get(b) || []).some(m => m.visible) };
  });
  check(st.mode === 'nose' && st.on && st.base, 'Nose cam in use, the gauge drawn', JSON.stringify(st));
  check(Math.abs(st.R * 2 - 0.3 * 830) < 1, 'the gauge is 30 % of the screen height across', (st.R * 2).toFixed(0) + ' px');
  check(!st.mine, 'the player\'s bike is not drawn');
  await page.evaluate(() => window.__frame());
  const png = (await page.screenshot()).toString('base64');
  const hud = await page.evaluate(async png => { // white pixels of the screen: the lower middle (gauge) and the lower left (where the dashboard is in the other cameras)
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const busy = (x0, y0, x1, y1) => { const d = g.getImageData(x0 * c.width, y0 * c.height, (x1 - x0) * c.width, (y1 - y0) * c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) { n++; } } return n / (d.length / 4); };
    return { mid: busy(0.42, 0.7, 0.58, 0.98), left: busy(0, 0.8, 0.25, 0.98) };
  }, png);
  check(hud.mid > 0.005 && hud.mid < 0.2 && hud.left < 0.001, 'white gauge marks in the lower middle, no dashboard bottom left', `middle ${(hud.mid * 100).toFixed(1)} %, left ${(hud.left * 100).toFixed(2)} % white`);
  await shot('straight_272.png');

  // 2) 45 degrees of lean: the picture tilts with the bike (two horizon points far ahead, left and right), the gauge's line with it
  await page.evaluate(() => window.__place('nose', 150, 'Becketts', 45 * Math.PI / 180));
  const hz = await page.evaluate(() => {
    const S = window.__sgp, cam = S.LOW.cam, e = cam.position, f = cam.getWorldDirection(new S.THREE.Vector3()), a = Math.atan2(f.y, f.x);
    const at = da => { const v = new S.THREE.Vector3(e.x + 5000 * Math.cos(a + da), e.y + 5000 * Math.sin(a + da), e.z).project(cam); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; };
    return { l: at(0.3), r: at(-0.3), gauge: S.NOSE.tilt };
  });
  const tilt = Math.atan2(hz.r[1] - hz.l[1], hz.r[0] - hz.l[0]);
  check(Math.abs(Math.abs(tilt) - 45 * Math.PI / 180) < 0.03 && Math.abs(hz.gauge - tilt) < 0.03, 'at 45 deg of lean the horizon tilts 45 deg, the gauge\'s line with it', `horizon ${(tilt * 180 / Math.PI).toFixed(1)} deg, gauge line ${(hz.gauge * 180 / Math.PI).toFixed(1)} deg`);
  await shot('becketts_45.png');
  await page.evaluate(() => window.__place('nose', 140, 'Becketts', 55 * Math.PI / 180));
  await shot('becketts_55.png');

  // 3) C goes Rider -> Nose cam -> Behind (Top-down removed, GDD 11y)
  await page.evaluate(() => { window.__place('rider', 100); });
  await page.keyboard.press('KeyC'); await page.evaluate(() => window.__frame());
  const next = await page.evaluate(() => window.__sgp.CAM.mode);
  await page.keyboard.press('KeyC'); await page.evaluate(() => window.__frame());
  const next2 = await page.evaluate(() => window.__sgp.CAM.mode);
  check(next === 'nose' && next2 === 'behind', 'C after Rider gives the Nose cam, then Behind', next + ', ' + next2);

  // 4) frame cost against Chase
  for (const place of ['Hangar Straight', 'Becketts']) {
    const [a, b] = await frameCost(page, place), add = b / a - 1;
    check(add <= COST, `${place}: a Nose cam frame at most ${COST * 100} % over Chase`, `Chase ${a.toFixed(2)} ms -> Nose cam ${b.toFixed(2)} ms (${add >= 0 ? '+' : ''}${(add * 100).toFixed(1)} %)`);
  }
  check(errors.length === 0, 'no page errors', errors.join(' | '));

  await browser.close();
  console.log(failed ? `${failed} of ${total} Nose cam checks FAILED` : `all ${total} Nose cam checks passed`);
  if (failed) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
