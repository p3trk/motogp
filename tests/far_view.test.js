#!/usr/bin/env node
// Far view test (GDD 11q-c): Behind with Ground depth To screen top shows ground, not haze, at the top of the screen;
// Chase at 4000 m shows ground 2500 m ahead; and the frame cost of the far settings stays within 1.6 times the defaults.
// Zoom (GDD 11q-d): at 10x the bike is about 10 times longer on screen; at 0.1x the frame cost stays within 1.6 times 1x.
// Usage: node tests/far_view.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));
const COST = 1.6, HAZE = [201, 216, 222];

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const page = await browser.newPage({ viewport: { width: 1470, height: 830 } });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  await page.addInitScript(() => { try { localStorage.clear(); } catch { /* storage may be blocked */ } });
  await page.goto(FILE);
  await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.evaluate(() => {
    // the player on the Hangar Straight at speed in a camera, ridden a moment on autopilot, then paused
    window.__place = async (cam, set) => {
      const S = window.__sgp; Object.assign(S.UI.opts, { cam, train: 'off', blur: 'off', fx: 'on', gfx: '3d' }); S.UI.launch('practice', {}); S.setCamModeX(cam);
      const W = S.W, b = W.player, T = S.T, c = T.corners.find(q => q.name === 'Hangar Straight'), s = c.s + 150, i = T.idx(s);
      Object.assign(b, { x: T.X[i], y: T.Y[i], h: T.H[i], i, s, v: 250 / 3.6, trainHold: false, autopilot: true });
      if (set) { set(S); }
      S.CAM.init = false; W.paused = false; await new Promise(r => setTimeout(r, 400)); W.paused = true;
      for (let k = 0; k < 120; k++) { S.drawWorldX(); } // the tiles baked (a few each frame)
    };
    window.__px = ([x, y]) => {
      const S = window.__sgp, k = document.getElementById('game').width / innerWidth; S.drawWorldX();
      return [...S.screenX().getContext('2d').getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)];
    };
    // median ms of drawing the world, the GPU work waited for
    window.__cost = async () => {
      const S = window.__sgp, med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
      const c = document.getElementById('game'), one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d');
      const sync = () => { g.drawImage(c, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.getImageData(0, 0, 1, 1); };
      const t = [];
      for (let blk = 0; blk < 4; blk++) {
        for (let k = 0; k < 40; k++) { sync(); const t0 = performance.now(); S.drawWorldX(); sync(); if (k >= 10) t.push(performance.now() - t0); }
        await new Promise(res => setTimeout(res, 0));
      }
      return med(t);
    };
    // Ground depth To screen top and a thin haze in the tilted camera in use
    window.__far = S => { const D = (k, v) => S.camSetX(k, v); D('hk', 6.05); D('haze', 5); S.resizeX(); };
  });
  const dist = c => Math.hypot(c[0] - HAZE[0], c[1] - HAZE[1], c[2] - HAZE[2]);

  // a) Behind: the top of the screen is haze colour by default, ground with To screen top
  await page.evaluate(() => window.__place('behind'));
  const top0 = await page.evaluate(() => window.__px([735, 4]));
  const c0 = await page.evaluate(() => window.__cost());
  await page.evaluate(() => window.__place('behind', window.__far));
  const s1 = await page.evaluate(() => { const S = window.__sgp; return { layers: S.layersX(), auto: S.tiltAuto(), RHs: +(S.RHX() / 830).toFixed(2) }; });
  const top1 = await page.evaluate(() => window.__px([735, 4]));
  const c1 = await page.evaluate(() => window.__cost());
  check('Behind default: haze colour at the screen top (the view ended before it)', dist(top0) < 12, top0);
  check('Behind To screen top: ground at the screen top, not haze', dist(top1) > 30, { top1, ...s1 });
  check(`Behind To screen top: frame cost at most ${COST} times the default`, c1 <= COST * c0, { def: +c0.toFixed(2), far: +c1.toFixed(2), k: +(c1 / c0).toFixed(2) });

  // b) CLOSE To screen top: the distant band (deeper than 6 screens)
  await page.evaluate(() => window.__place('close'));
  const d0 = await page.evaluate(() => window.__cost());
  await page.evaluate(() => window.__place('close', window.__far));
  const sC = await page.evaluate(() => ({ layers: window.__sgp.layersX(), RH: window.__sgp.RHX() }));
  const d1 = await page.evaluate(() => window.__cost());
  check('CLOSE To screen top: the distant band is used', sC.layers === 3, sC);
  check(`CLOSE To screen top: frame cost at most ${COST} times the default`, d1 <= COST * d0, { def: +d0.toFixed(2), far: +d1.toFixed(2), k: +(d1 / d0).toFixed(2) });

  // c) Chase at 4000 m: ground 2500 m ahead, and the frame cost
  await page.evaluate(() => window.__place('low'));
  const e0 = await page.evaluate(() => window.__cost());
  const set4k = () => window.__place('low', S => { S.LOW_VAL.range = 4000; S.LOW_VAL.haze = 90; });
  await page.evaluate(set4k);
  const far = await page.evaluate(() => {
    const S = window.__sgp, b = S.W.player, p = S.lowProjectPt(b.x + Math.cos(b.h) * 2500, -(b.y + Math.sin(b.h) * 2500), 0);
    return { p, tiles: S.LOW.tiles, px: p ? window.__px(p) : null };
  });
  const e1 = await page.evaluate(() => window.__cost());
  check('Chase 4000 m: the ground 2500 m ahead is drawn, not haze', far.px && dist(far.px) > 30, far);
  check(`Chase 4000 m: frame cost at most ${COST} times 600 m`, e1 <= COST * e0, { def: +e0.toFixed(2), far: +e1.toFixed(2), k: +(e1 / e0).toFixed(2), tiles: far.tiles });

  // d) Zoom (GDD 11q-d), Behind at low speed: 10x makes the bike about 10x longer; 0.1x costs at most 1.6x
  const zoomAt = z => page.evaluate(async z => {
    await window.__place('behind', S => { S.camSetX('zoom', z); }); const S = window.__sgp, b = S.W.player;
    b.v = 5; S.CAM.init = false; S.drawWorldX(); // low speed: the speed term does not cap the zoom
    const c = Math.cos(b.h), s = Math.sin(b.h), a = S.worldToScreenX(b.x + c, b.y + s), q = S.worldToScreenX(b.x - c, b.y - s);
    return { len: Math.hypot(a[0] - q[0], a[1] - q[1]), ppm: S.CAM.ppm };
  }, z);
  const z1 = await zoomAt(1), z10 = await zoomAt(10);
  check('Zoom 10x: the bike about 10 times longer on screen', z10.len / z1.len > 8 && z10.len / z1.len < 12, { x1: +z1.len.toFixed(1), x10: +z10.len.toFixed(1), k: +(z10.len / z1.len).toFixed(2) });
  await zoomAt(1); const f1 = await page.evaluate(() => window.__cost());
  await zoomAt(0.1); const f01 = await page.evaluate(() => window.__cost());
  check(`Zoom 0.1x: frame cost at most ${COST} times 1x`, f01 <= COST * f1, { x1: +f1.toFixed(2), x01: +f01.toFixed(2), k: +(f01 / f1).toFixed(2) });

  await browser.close();
  console.log(fails.length ? `${fails.length} far view check(s) FAILED` : 'all far view checks passed');
  if (fails.length) process.exitCode = 1;
})();
