#!/usr/bin/env node
// Zoom out at speed test (GDD 11q-f): Behind set to x3 from 0 km/h shows the bike about 3x shorter on screen at
// 300 km/h than when standing, the default Behind barely changes up to 160 km/h, and Top-down's panel slider works.
// Usage: node tests/speed_zoom.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const page = await browser.newPage({ viewport: { width: 1470, height: 830 } });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  const ready = () => page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  const S = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(FILE); await ready();
  await S(() => localStorage.clear()); await page.reload(); await ready();
  await S(() => { const G = window.__sgp; Object.assign(G.UI.opts, { cam: 'behind', train: 'off' }); G.UI.launch('practice', {}); G.setCamModeX('behind'); G.W.paused = true; });
  // the bike's length on screen at kmh: its nose and tail 1 m either side of its centre, projected after a drawn frame
  const lenAt = async kmh => {
    await S(k => { const G = window.__sgp; G.W.player.v = k / 3.6; G.CAM.init = false; window.__f = false; requestAnimationFrame(() => requestAnimationFrame(() => { window.__f = true; })); }, kmh);
    await page.waitForFunction(() => window.__f);
    return S(() => { const G = window.__sgp, b = G.W.player, c = Math.cos(b.h), s = Math.sin(b.h); const a = G.worldToScreenX(b.x + c, b.y + s), z = G.worldToScreenX(b.x - c, b.y - s); return Math.hypot(a[0] - z[0], a[1] - z[1]); });
  };
  const d0 = await lenAt(0), d160 = await lenAt(160), d300 = await lenAt(300);
  check('default Behind: the same up to 160 km/h, about 1.4x shorter at 300 km/h', Math.abs(d160 / d0 - 1) < 0.02 && Math.abs(d0 / d300 - 1.4) < 0.1, { d0, d160, d300 });
  await S(() => { const G = window.__sgp; G.camSetX('zs', 3); G.camSetX('zFrom', 0); });
  const s0 = await lenAt(0), s300 = await lenAt(300);
  check('x3 from 0 km/h: the bike about 3x shorter at 300 km/h', Math.abs(s0 / s300 - 3) < 0.25, { s0, s300, k: s0 / s300 });
  await S(() => { const G = window.__sgp; G.setCamModeX('chase'); G.UI.camIn(true); const rg = document.getElementById('camtop_zs'); rg.value = 1; rg.dispatchEvent(new Event('input', { bubbles: true })); });
  const t0 = await S(() => window.__sgp.TOP_VAL.zs);
  const p0 = await lenAt(0), p300 = await lenAt(300);
  check('Top-down: Zoom out at speed x1 from its panel keeps the same zoom at 300 km/h', t0 === 1 && Math.abs(p0 / p300 - 1) < 0.02, { zs: t0, p0, p300 });
  await browser.close();
  console.log(fails.length ? `${fails.length} of 3 zoom out at speed checks FAILED` : 'all 3 zoom out at speed checks passed');
  if (fails.length) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
