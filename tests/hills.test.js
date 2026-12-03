#!/usr/bin/env node
// Hills test (GDD 12a phase C): the Rider and Nose cam world stands on the real ground. Before Vale (the steepest drop
// of the lap) the picture with hills differs from the same view with the hills switched off; the bike and the camera
// sit on the road's height; the tilted cameras (Behind) draw the same picture as before; a frame in Rider and in the
// Nose cam costs at most 5 % more with the hills than without (Hangar Straight and Becketts, 1470 x 830 @2x).
// Usage: node tests/hills.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const COST = 0.05;

// median frame times (ms) in cam at place with the hills on and off, alternating blocks so the GPU's drift falls on both
function frameCost(page, cam, place) {
  return page.evaluate(async ([cam, place]) => {
    const S = window.__sgp; S.HILL.off = false; window.__place(cam, 200, place);
    const one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d'), c = document.getElementById('game');
    const sync = () => { g.drawImage(c, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.getImageData(0, 0, 1, 1); };
    const t = { on: [], off: [] };
    for (let blk = 0; blk < 8; blk++) {
      const k = blk & 1 ? 'off' : 'on'; S.HILL.off = k === 'off';
      for (let i = 0; i < 8; i++) { window.__frame(); sync(); }
      for (let i = 0; i < 15; i++) { sync(); const t0 = performance.now(); window.__frame(); sync(); t[k].push(performance.now() - t0); }
      await new Promise(r => setTimeout(r, 0));
    }
    S.HILL.off = false;
    const med = a => a.sort((x, y) => x - y)[a.length >> 1];
    return [med(t.off), med(t.on)];
  }, [cam, place]);
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let failed = 0, total = 0;
  const check = (ok, name, info) => { total++; if (!ok) { failed++; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(64)} ${info || ''}`); };
  const page = await browser.newPage({ viewport: { width: 1470, height: 830 }, deviceScaleFactor: 2 });
  const errors = []; page.on('pageerror', e => { errors.push(e.message); console.error('page error:', e.message); });
  await page.addInitScript(() => {
    window.__rafQ = []; window.requestAnimationFrame = cb => { window.__rafQ.push(cb); return 1; };
    window.__tick = t => { const q = window.__rafQ; window.__rafQ = []; for (const cb of q) { cb(t); } };
  });
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(() => {
    for (const k of ['sgp_cam_rider', 'sgp_cam_low', 'sgp_cam_nose', 'sgp_opts']) { localStorage.removeItem(k); }
    const S = window.__sgp; let t = 1000; window.__tick(t);
    window.__frame = () => { t += 1000 / 60; window.__tick(t); };
    window.__place = (cam, kmh, place = 'Hangar Straight', off = 0) => {
      const T = S.T, c = T.corners.find(q => q.name === place);
      Object.assign(S.UI.opts, { mode: 'practice', cam, train: 'on', trainS: T.wrapS(c.s - 60 + off), trainV: 100, fx: 'off', blur: 'off' });
      S.UI.launch('practice', {}); S.setCamModeX(cam);
      const b = S.W.player; b.v = kmh / 3.6; b.trainHold = true;
      for (let k = 0; k < 60; k++) { window.__frame(); }
    };
    // the picture (game and 3D canvases) as luminance, 1/4 size, read in the same task as the frame that drew it
    window.__lum = () => {
      window.__frame();
      const c = S.screenX(), w = c.width >> 2, h = c.height >> 2, o = document.createElement('canvas'); o.width = w; o.height = h;
      const g = o.getContext('2d'); g.drawImage(c, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) { L[i] = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3; }
      return Array.from(L);
    };
  });
  const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

  // 1) the hills show before Vale, in both cameras, and the bike and the eye sit on the road's height
  for (const cam of ['nose', 'rider']) {
    const r = await page.evaluate(cam => {
      const S = window.__sgp; S.HILL.off = false; window.__place(cam, 160, 'Vale', -270);
      const b = S.W.player, on = window.__lum(), z = S.hillZ(b.x, b.y), eye = S.LOW.eye[2];
      S.HILL.off = true; window.__frame(); const off = window.__lum(); S.HILL.off = false;
      return { on, off, z, eye, live: S.hillLive() };
    }, cam);
    const d = diff(r.on, r.off);
    check(r.live && d > 2, `${cam}: the hills change the picture before Vale`, `mean luminance change ${d.toFixed(1)}`);
    check(r.z > 3 && r.eye > r.z && r.eye < r.z + 2, `${cam}: the eye rides on the road's height`, `road ${r.z.toFixed(2)} m, eye ${r.eye.toFixed(2)} m`);
  }

  // 2) Behind (a tilted camera, which shares the walls scene) draws exactly as with the hills off
  const tilt = await page.evaluate(() => {
    const S = window.__sgp; S.HILL.off = false; window.__place('behind', 160, 'Vale', -270); const on = window.__lum();
    S.HILL.off = true; const off = window.__lum(); S.HILL.off = false; return { on, off, mode: S.CAM.mode };
  });
  const td = diff(tilt.on, tilt.off);
  check(td < 0.5, 'Behind stays flat (the tilted cameras are not raised)', `${tilt.mode}: mean luminance change ${td.toFixed(2)}`);

  // 3) frame cost with and without the hills
  for (const cam of (process.env.HILL_CAMS || 'rider,nose').split(',')) {
    for (const place of ['Hangar Straight', 'Becketts']) {
      const [a, b] = await frameCost(page, cam, place), add = b / a - 1;
      check(add <= COST, `${cam}, ${place}: a frame with hills at most ${COST * 100} % slower`, `flat ${a.toFixed(2)} ms -> hills ${b.toFixed(2)} ms (${add >= 0 ? '+' : ''}${(add * 100).toFixed(1)} %)`);
    }
  }
  check(errors.length === 0, 'no page errors', errors.join(' | '));

  await browser.close();
  console.log(failed ? `${failed} of ${total} hills checks FAILED` : `all ${total} hills checks passed`);
  if (failed) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
