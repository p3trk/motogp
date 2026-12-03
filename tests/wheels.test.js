#!/usr/bin/env node
// Wheels that read as wheels (GDD 11t): a rival bike stands across the road in front of the Chase camera, side on.
// - The bikes' shaders compile (no WebGL error in the console).
// - Standing, the rear rim really turns: its pixels change when the wheel turns by half a spoke gap (36 degrees), and
//   come back (nearly) when it turns by a whole gap (72 degrees: five spokes), so it turns about its axle.
// - At 250 km/h the blur discs cover the spokes: the same half-gap turn changes the wheel much less than standing.
// - The steered front rim turns with its tyre: with the bike at 45 degrees to the camera, steering towards and away
//   from the camera changes the on-screen width of the rim the same way as the tyre's (a rim that did not steer keeps it).
// Usage: node tests/wheels.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [], errors = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  page.on('console', m => { if (m.type() === 'error' || /shader|WebGLProgram/i.test(m.text())) { errors.push(m.text().slice(0, 300)); } });
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(async () => {
    const S = window.__sgp; Object.assign(S.UI.opts, { cam: 'low', train: 'off', blur: 'off', fx: 'off', gfx: '3d' }); S.UI.launch('race', {}); S.setCamModeX('low');
    const W = S.W, b = W.player, T = S.T, c = T.corners.find(q => q.name === 'Hangar Straight'), i = T.idx(c.s + 100), h = T.H[i];
    Object.assign(b, { x: T.X[i], y: T.Y[i], h, i, s: c.s + 100, v: 0 });
    S.CAM.init = false; W.paused = false; await new Promise(r => setTimeout(r, 600)); W.paused = true;
    const o = W.bikes.find(k => !k.isPlayer);
    Object.assign(o, { x: b.x + 4.5 * Math.cos(h) - 2.2 * Math.sin(h), y: b.y + 4.5 * Math.sin(h) + 2.2 * Math.cos(h), h: h + Math.PI / 2, v: 0, lean: 0, aLong: 0, crashed: false, dnf: false });
    window.__o = o; window.__h0 = h;
    // draws the frame with the rival's wheels at angle a, speed kmh, steering st, yaw (from side on) and the tyre's colour
    // (false: the tyre hidden)
    window.__draw = (a, kmh, st = 0, yaw = 0, tyre = null) => {
      o.v = kmh / 3.6; o.h = window.__h0 + Math.PI / 2 + yaw; o.ctl.steer = st; o.wheels = { x: o.x, y: o.y, f: a, r: a, cover: 0 };
      const wheel = S.gl3DMesh(o).find(m => m.userData.role === 'wheel').material, col = wheel.color.getHex();
      if (tyre === false) { wheel.visible = false; } else if (tyre !== null) { wheel.color.setHex(tyre); }
      S.drawWorldX(); const cv = S.screenX(); wheel.color.setHex(col); wheel.visible = true; return cv;
    };
    // a wheel's box on screen (device px): its axle (BIKE3DMODEL pivot along the bike) and 0.33 m about it
    window.__box = rear => {
      const p = rear ? -0.673 : 0.705, z = rear ? 0.31 : 0.275, x = o.x + p * Math.cos(o.h), y = o.y + p * Math.sin(o.h);
      const k = document.getElementById('game').width / innerWidth, g = S.hillZ(x, y), c = S.lowProjectPt(x, -y, z + g), u = S.lowProjectPt(x, -y, z + g + 0.33); // above the ground (the hills, GDD 12a)
      const r = Math.abs(u[1] - c[1]) * k; return [Math.round(c[0] * k - r), Math.round(c[1] * k - r), Math.round(2 * r), Math.round(2 * r)];
    };
    // the pixels of the box that differ by more than 40 levels between two frames: their count and their x extent
    window.__diff = (A, B, box) => {
      const a = A.getContext('2d').getImageData(...box).data, d = B.getContext('2d').getImageData(...box).data, xs = [];
      let sum = 0;
      for (let i = 0; i < a.length; i += 4) { const e = Math.abs(a[i] - d[i]) + Math.abs(a[i + 1] - d[i + 1]) + Math.abs(a[i + 2] - d[i + 2]); sum += e; if (e > 40) { xs.push((i / 4) % box[2]); } }
      xs.sort((p, q) => p - q);
      return { n: xs.length, mean: sum / (a.length / 4), width: xs.length ? xs[Math.floor(xs.length * 0.97)] - xs[Math.floor(xs.length * 0.03)] : 0 };
    };
  });

  // 1-3) the rear rim turns about its axle; the blur hides the spokes at speed
  const turn = await page.evaluate(() => {
    const box = window.__box(true), D = window.__diff, d = window.__draw;
    const s0 = d(0, 0), sHalf = d(Math.PI / 5, 0), sGap = d(2 * Math.PI / 5, 0);
    const f0 = d(0, 250), fHalf = d(Math.PI / 5, 250);
    return { box, half: D(s0, sHalf, box), gap: D(s0, sGap, box), fast: D(f0, fHalf, box), still: D(s0, d(0, 0), box) };
  });
  check('the bikes\' shaders compile', errors.length === 0, errors);
  check('standing, the rim does not change between two frames', turn.still.n === 0, turn.still);
  check('standing, half a spoke gap changes the rear rim', turn.half.n > 150, turn.half);
  check('a whole spoke gap (72 degrees) gives the rim back: it turns about its axle', turn.gap.mean < 0.35 * turn.half.mean, { gap: turn.gap.mean, half: turn.half.mean });
  check('at 250 km/h the blur discs hide the spokes', turn.fast.mean < 0.5 * turn.half.mean, { fast: turn.fast.mean, half: turn.half.mean });

  // 4) the steered front rim turns with its tyre: the bike at 45 degrees to the camera, steered towards and away
  const steer = await page.evaluate(() => {
    const D = window.__diff, d = window.__draw, yaw = -Math.PI / 4, out = {};
    for (const st of [1, -1]) {
      const plain = d(0, 0, st, yaw), box = window.__box(false);
      const bare = d(0, 0, st, yaw, false); // the rim's own width, the tyre hidden (the steered tyre hides different parts of it)
      out[st] = { rim: D(bare, d(Math.PI / 5, 0, st, yaw, false), box).width, tyre: D(plain, d(0, 0, st, yaw, 0x00ff00), box).width };
    }
    return out;
  });
  const tyre = steer[1].tyre - steer[-1].tyre, rim = steer[1].rim - steer[-1].rim; // a rim that did not steer would keep its width
  check('steering changes the front tyre\'s width on screen (the view sees it)', Math.abs(tyre) >= 8, steer);
  check('the front rim\'s width changes the same way, by at least half as much: it steers with the tyre', Math.sign(rim) === Math.sign(tyre) && Math.abs(rim) >= 0.5 * Math.abs(tyre), { rim, tyre });

  await browser.close();
  if (fails.length) { console.log(`\n${fails.length} check(s) failed`); process.exit(1); }
  console.log('\nall wheel checks passed');
})();
