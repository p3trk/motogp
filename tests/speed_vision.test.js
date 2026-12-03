#!/usr/bin/env node
// Speed vision test (GDD 11s): at top speed the view narrows to where the rider looks, far ahead on the track; outside
// it the picture goes soft, greyer and darker, while the focus spot and the bike stay sharp. Puts the player on the
// Hangar Straight held at a set speed (no input, the game loop driven by the test) and compares frames (game canvas,
// 3D canvas and HUD canvas together) with Speed vision On and Off, in Behind and Chase at 1470 x 830 @2x. Also: no
// effect below the start speed, in Top-down, with Vision strength 0; and the frame cost limit (20 %).
// Usage: node tests/speed_vision.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const COST = 0.2; // largest share speed vision may add to drawing the frame
const diff = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { s += Math.abs(a[i] - b[i]); } return s / a.length / 255; };
const f1 = v => v.toFixed(1), pct = v => (v * 100).toFixed(1) + ' %';

// at 330 km/h in camera cam: full strength; the focus spot and the bike sharp; both side edges softer, greyer, darker
async function checkCam(page, cam, check) {
  const name = cam === 'low' ? 'Chase' : 'Behind';
  await page.evaluate(c => window.__place(c, 330), cam);
  const st = await page.evaluate(() => ({ s: window.__sgp.VIS.s, scr: window.__sgp.VIS.scr, mode: window.__sgp.CAM.mode, bike: window.__sgp.worldToScreenX(window.__sgp.W.player.x, window.__sgp.W.player.y) }));
  check(st.mode === cam && st.s === 1, `${name}: full strength at 330 km/h`, `strength ${st.s}  focus ${st.scr.map(Math.round).join(', ')}`);
  const [fx, fy] = st.scr, bx = st.bike[0], by = st.bike[1] - (cam === 'low' ? 60 : 4);
  const boxes = [[fx - 30, fy - 20, fx + 30, fy + 20], [bx - 8, by - 8, bx + 8, by + 8], [20, 0.42 * 830, 220, 0.62 * 830], [1470 - 220, 0.42 * 830, 1450, 0.62 * 830]];
  const [off, on] = [await page.evaluate(b => window.__stats(false, b), boxes), await page.evaluate(b => window.__stats(true, b), boxes)];
  const dF = diff(off[0].raw, on[0].raw), dB = diff(off[1].raw, on[1].raw);
  check(dF < 0.02, `${name}: the focus spot stays sharp`, `pixel difference ${pct(dF)}`);
  check(dB < 0.02, `${name}: the bike stays sharp`, `pixel difference ${pct(dB)}`);
  for (const [k, side] of [[2, 'left'], [3, 'right']]) {
    const a = off[k], b = on[k];
    check(b.det < 0.75 * a.det && b.col < 0.8 * a.col && b.lum < a.lum, `${name}: ${side} edge softer, greyer and darker`, `detail ${f1(a.det)} -> ${f1(b.det)}  colour ${f1(a.col)} -> ${f1(b.col)}  brightness ${f1(a.lum)} -> ${f1(b.lum)}`);
  }
}

// median time (ms) of a whole frame with speed vision on and off at 330 km/h in camera cam
function frameCost(page, cam) {
  return page.evaluate(async cam => {
    const S = window.__sgp; window.__place(cam, 330);
    const one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d'), hud = document.getElementById('hud'), c = document.getElementById('game');
    const sync = () => { g.drawImage(c, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.drawImage(hud, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1); }; // waits for the GPU
    const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], tOn = [], tOff = [];
    for (let k = 0; k < 30; k++) { S.UI.opts.blur = k & 1 ? 'on' : 'off'; window.__frame(); sync(); }
    for (let blk = 0; blk < 8; blk++) {
      const on = blk & 1; S.UI.opts.blur = on ? 'on' : 'off';
      for (let k = 0; k < 30; k++) { sync(); const t0 = performance.now(); window.__frame(); sync(); (on ? tOn : tOff).push(performance.now() - t0); }
      await new Promise(res => setTimeout(res, 0));
    }
    return { on: med(tOn), off: med(tOff), q: S.TILT.q };
  }, cam);
}

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let failed = 0, total = 0;
  const check = (ok, name, info) => { total++; if (!ok) { failed++; } console.log(`${ok ? 'PASS' : 'FAIL'}  ${name.padEnd(62)} ${info || ''}`); };
  const page = await browser.newPage({ viewport: { width: 1470, height: 830 }, deviceScaleFactor: 2 });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  // fake requestAnimationFrame: the test decides when frames happen, so nothing moves between two compared frames
  await page.addInitScript(() => {
    window.__rafQ = []; window.requestAnimationFrame = cb => { window.__rafQ.push(cb); return 1; };
    window.__tick = t => { const q = window.__rafQ; window.__rafQ = []; for (const cb of q) { cb(t); } };
  });
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(() => {
    for (const k of ['sgp_cam', 'sgp_cam_close', 'sgp_cam_low', 'sgp_opts']) { localStorage.removeItem(k); }
    const S = window.__sgp; let t = 1000; window.__tick(t);
    window.__frame = () => { t += 1000 / 60; window.__tick(t); };
    window.__place = (cam, kmh) => { // practice spot start on the Hangar Straight, held at this speed
      const T = S.T, c = T.corners.find(q => q.name === 'Hangar Straight');
      Object.assign(S.UI.opts, { mode: 'practice', cam, train: 'on', trainS: T.wrapS(c.s + 150), trainV: 100, fx: 'off', blur: 'on' });
      S.UI.launch('practice', {}); S.setCamModeX(cam);
      const b = S.W.player; b.v = kmh / 3.6; b.trainHold = true;
      for (let k = 0; k < 90; k++) { window.__frame(); } // bake the tiles around, let the eye settle
    };
    // one frame with Speed vision on or off: the picture as the player sees it (game, 3D and HUD canvases), and the
    // statistics of the boxes asked for (css px [x0, y0, x1, y1]): detail (mean step to the next pixel), colour
    // (mean max - min of r, g, b) and brightness
    window.__stats = (on, boxes) => {
      S.UI.opts.blur = on ? 'on' : 'off'; window.__frame();
      const c = S.screenX(), g = c.getContext('2d'); g.drawImage(document.getElementById('hud'), 0, 0, c.width, c.height);
      const k = c.width / innerWidth;
      return boxes.map(([x0, y0, x1, y1]) => {
        const X = Math.round(x0 * k), Y = Math.round(y0 * k), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), d = g.getImageData(X, Y, w, h).data;
        let det = 0, col = 0, lum = 0, n = 0, m = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4, r = d[i], gg = d[i + 1], bb = d[i + 2];
            col += Math.max(r, gg, bb) - Math.min(r, gg, bb); lum += (r + gg + bb) / 3; n++;
            if (x + 1 < w) { const j = i + 4; det += Math.abs(r - d[j]) + Math.abs(gg - d[j + 1]) + Math.abs(bb - d[j + 2]); m++; }
          }
        }
        return { det: det / m, col: col / n, lum: lum / n, raw: Array.from(d.subarray(0, Math.min(d.length, 4 * w * h))) };
      });
    };
  });

  for (const cam of ['behind', 'low']) { await checkCam(page, cam, check); }

  // none below the start speed, in Top-down, or with Vision strength 0
  await page.evaluate(() => window.__place('behind', 140));
  const slow = await page.evaluate(() => { window.__frame(); return window.__sgp.VIS.s; });
  check(slow === 0, 'below 150 km/h: nothing drawn', `strength ${slow}`);
  await page.evaluate(() => window.__place('chase', 330));
  const top = await page.evaluate(() => { window.__frame(); return window.__sgp.VIS.s; });
  check(top === 0, 'Top-down: nothing drawn', `strength ${top}`);
  await page.evaluate(() => { window.__place('behind', 330); window.__sgp.camSetX('vs', 0); window.__frame(); });
  const zero = await page.evaluate(() => window.__sgp.VIS.s);
  check(zero === 0, 'Vision strength 0: nothing drawn', `strength ${zero}`);
  await page.evaluate(() => window.__sgp.camSetX('vs', 100));

  // frame cost: median time of a whole frame with speed vision on and off, alternated in blocks (Behind and Chase)
  for (const cam of ['behind', 'low']) {
    const r = await frameCost(page, cam), add = r.on / r.off - 1;
    check(add <= COST && r.q === 1, `${cam === 'low' ? 'Chase' : 'Behind'}: frame cost of speed vision at most 20 %`, `frame ${r.off.toFixed(2)} ms -> ${r.on.toFixed(2)} ms (${add >= 0 ? '+' : ''}${pct(add)})`);
  }

  await browser.close();
  console.log(failed ? `${failed} of ${total} speed vision checks FAILED` : `all ${total} speed vision checks passed`);
  if (failed) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
