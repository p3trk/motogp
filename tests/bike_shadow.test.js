#!/usr/bin/env node
// The bike sits on the road (GDD 11r): its own shadow along the world sun, the tyre spots and the soft patch.
// - Chase and Behind, standing: the road where the rider's shadow falls (away from the north-west sun) is darker with
//   the shadows on than with them off (test switch PERF.noShade), and the road on the sun side of the bike is not.
// - Chase at Copse at full lean: the shadow (the pixels it darkens) lies further to the inside of the turn than the
//   same bike drawn upright.
// - Chase draws no oval of its own any more (LOW.shadows is gone).
// The frame cost is measured with tools/shadow_cost.js on a GPU (headless software rendering does not show it).
// Usage: node tests/bike_shadow.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(() => {
    // places the player at a corner (offset in metres) at a speed in a camera, lets it ride for ms (or until it leans past
    // lean), then pauses
    window.__place = async (cam, corner, off, kmh, lean = 0) => {
      const S = window.__sgp; Object.assign(S.UI.opts, { cam, train: 'off', blur: 'off', fx: 'off', gfx: '3d' }); S.UI.launch('practice', {}); S.setCamModeX(cam);
      const W = S.W, b = W.player, T = S.T, c = T.corners.find(q => q.name === corner), s = ((c.s + off) % T.L + T.L) % T.L, i = T.idx(s);
      Object.assign(b, { x: T.X[i], y: T.Y[i], h: T.H[i], i, s, v: kmh / 3.6, trainHold: kmh === 0, autopilot: kmh > 0 });
      S.CAM.init = false; W.paused = false;
      for (let t = 0; t < 100; t++) { await new Promise(r => setTimeout(r, 50)); if (lean ? Math.abs(b.lean) > lean : t > 10) { break; } }
      W.paused = true; await new Promise(r => setTimeout(r, 100));
    };
    // the screen (game canvas with the 3D canvas over it) after drawing the world with the shadows on or off
    window.__shot = on => { const S = window.__sgp; S.PERF.noShade = !on; S.drawWorldX(); const c = S.screenX(); S.PERF.noShade = false; return c; };
    // the mean brightness of a 7 x 7 px square at a css point
    window.__lum = (c, [x, y]) => {
      const k = c.width / innerWidth, d = c.getContext('2d').getImageData(Math.round(x * k) - 3, Math.round(y * k) - 3, 7, 7).data;
      let s = 0; for (let i = 0; i < d.length; i += 4) { s += d[i] + d[i + 1] + d[i + 2]; } return s / (d.length / 4) / 3;
    };
    // a ground point (game metres) on screen in the camera in use, css px
    window.__scr = (x, y) => { const S = window.__sgp; return S.lowOn() ? S.lowProjectPt(x, -y, S.hillZ(x, y)) : S.worldToScreen(x, y); }; // on the ground (the hills, GDD 12a)
  });

  // 1) standing: the rider's shadow falls away from the sun (+x, +y on the map); on the sun side the road is unchanged
  for (const cam of ['low', 'behind']) {
    const r = await page.evaluate(async cam => {
      await window.__place(cam, 'Hangar Straight', 100, 0);
      const S = window.__sgp, b = S.W.player, VS = cam === 'low' ? 1 : S.PHYS.VS * S.CAM.boost, k = VS / Math.tan(40 * Math.PI / 180) / Math.SQRT2;
      const shade = window.__scr(b.x + 1.0 * k, b.y + 1.0 * k), sun = window.__scr(b.x - 1.0 * k, b.y - 1.0 * k); // 1 m up: the rider's back
      const on = window.__shot(true), off = window.__shot(false);
      return { shadeOn: window.__lum(on, shade), shadeOff: window.__lum(off, shade), sunOn: window.__lum(on, sun), sunOff: window.__lum(off, sun) };
    }, cam);
    const name = cam === 'low' ? 'Chase' : 'Behind';
    check(`${name}: the road in the bike's shadow (away from the sun) is darker with the shadow on`, r.shadeOn < r.shadeOff * 0.85, r);
    check(`${name}: the road on the sun side of the bike is not darkened`, Math.abs(r.sunOn - r.sunOff) < 2, r);
  }

  // 2) at full lean the shadow lies to the inside of the turn
  {
    const r = await page.evaluate(async () => {
      await window.__place('low', 'Copse', -120, 220, 0.6);
      const S = window.__sgp, b = S.W.player, lean = b.lean;
      // the pixels the shades darken, their mean screen x (css px), in a box around the bike
      const centre = () => {
        const on = window.__shot(true).getContext('2d'), off = window.__shot(false).getContext('2d'), k = document.getElementById('game').width / innerWidth;
        const p = window.__scr(b.x, b.y), x0 = Math.round((p[0] - 250) * k), y0 = Math.round((p[1] - 200) * k), w = Math.round(500 * k), h = Math.round(260 * k);
        const A = on.getImageData(x0, y0, w, h).data, B = off.getImageData(x0, y0, w, h).data;
        let sx = 0, n = 0; for (let i = 0; i < A.length; i += 4) { const d = (B[i] + B[i + 1] + B[i + 2]) - (A[i] + A[i + 1] + A[i + 2]); if (d > 30) { sx += (i / 4) % w; n++; } }
        return { x: n ? (x0 + sx / n) / k - p[0] : 0, n };
      };
      const leaned = centre(); b.lean = 0; const upright = centre(); b.lean = lean;
      return { lean: lean * 180 / Math.PI, leaned, upright };
    });
    const inside = Math.sign(r.lean); // a right turn (positive lean) has its inside on the right of the Chase view
    check('Chase at full lean: the shadow lies further to the inside of the turn than upright', Math.abs(r.lean) > 30 && r.leaned.n > 200 && (r.leaned.x - r.upright.x) * inside > 15, r);
  }

  // 3) the old oval is gone
  check('Chase draws no oval of its own', await page.evaluate(() => window.__sgp.LOW.shadows === undefined));

  await browser.close();
  if (fails.length) { console.log(`\n${fails.length} check(s) failed`); process.exit(1); }
  console.log('\nall bike shadow checks passed');
})();
