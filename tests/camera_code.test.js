#!/usr/bin/env node
// Copy camera / Paste camera test (GDD 11q-e): Copy camera in the pause menu shows the camera's line (and puts it on
// the clipboard where the browser allows it), Paste camera in a clean browser adds it as an own camera with the same
// values and switches to it, and a camera added to the game is reached with C before the own cameras.
// Usage: node tests/camera_code.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => { /* not granted for file:// pages: the box is checked instead */ });
  const page = await ctx.newPage();
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  const ready = () => page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 });
  const S = (fn, arg) => page.evaluate(fn, arg);
  const start = cam => S(c => { const G = window.__sgp; Object.assign(G.UI.opts, { cam: c, train: 'off' }); G.UI.launch('practice', {}); G.setCamModeX(c); }, cam);
  const pause = async () => { await page.keyboard.press('Escape'); await until(() => { const b = document.getElementById('camCopy'); return b && b.offsetParent !== null; }); };
  await page.goto(FILE); await ready();
  await S(() => localStorage.clear()); await page.reload(); await ready();

  await start('close'); await until(() => window.__sgp.UI.state === 'play');
  await S(() => { const G = window.__sgp; G.CAM_VAL.close.zoom = 2.5; G.CAM_VAL.close.a = 48; G.setCamModeX('behind'); G.setCamModeX('close'); });
  await pause();
  await page.click('#camCopy'); await until(() => !document.getElementById('ownDlg').hidden);
  await until(() => /^Copied\./.test(document.getElementById('ownMsg').textContent)).catch(() => { /* clipboard blocked: the box asks to copy it */ });
  await page.screenshot({ path: path.join(__dirname, '..', 'shots', 'camera_copy.png') });
  const box = await S(() => ({ line: document.getElementById('ownCode').value, msg: document.getElementById('ownMsg').textContent, sel: document.activeElement.id }));
  check('Copy camera shows the line of the camera in use, focused', /^SGPCAM1 \{"name":"CLOSE","base":"close"/.test(box.line) && box.line.includes('"zoom":2.5') && box.sel === 'ownCode', box);
  const clip = await S(() => navigator.clipboard.readText().catch(() => null));
  check('the line is on the clipboard, or the box asks to copy it', clip === box.line ? /^Copied\./.test(box.msg) : box.msg === 'Select the line and copy it.', { clip: clip === box.line, msg: box.msg });
  await page.click('#ownCancel'); await until(() => document.getElementById('ownDlg').hidden);

  await S(() => localStorage.clear()); await page.reload(); await ready(); await start('behind'); await until(() => window.__sgp.UI.state === 'play');
  await pause(); await page.click('#camPaste'); await until(() => !document.getElementById('ownDlg').hidden);
  await page.fill('#ownCode', 'not a camera'); await page.click('#ownOk');
  check('a line that is not a camera is refused', await S(() => document.getElementById('ownMsg').textContent === 'Not a camera code.' && window.__sgp.OWN.list.length === 0));
  await page.fill('#ownCode', 'Here you go: ' + box.line); await page.click('#ownOk'); await until(() => window.__sgp.OWN.list.length === 1);
  const got = await S(() => { const G = window.__sgp, o = G.OWN.list[0]; return { name: o.name, base: o.base, zoom: o.values.zoom, a: o.values.a, id: G.CAM.id, tz: G.TILT.zoom, saved: JSON.parse(localStorage.getItem('sgp_cams_own')).length }; });
  check('Paste camera adds it as an own camera with the same values, in use and saved', got.name === 'CLOSE' && got.base === 'close' && got.zoom === 2.5 && got.a === 48 && got.id === 'own1' && got.tz === 2.5 && got.saved === 1, got);

  await S(() => { const G = window.__sgp; G.addLoad([{ id: 'add1', name: 'Test added', base: 'behind', values: { zoom: 0.5 } }]); G.UI.togglePause(); });
  await until(() => !window.__sgp.W.paused); await S(() => window.__sgp.setCamModeX('close'));
  const seen = [];
  for (let k = 0; k < 5; k++) { const was = await S(() => window.__sgp.CAM.id); await page.keyboard.press('KeyC'); await until(w => window.__sgp.CAM.id !== w, was); seen.push(await S(() => ({ id: window.__sgp.CAM.id, zoom: window.__sgp.TILT.zoom }))); }
  const ids = seen.map(s => s.id), add = seen.find(s => s.id === 'add1');
  check('C reaches the added camera before the own cameras, with its values', ids.includes('add1') && ids.indexOf('add1') < ids.indexOf('own1') && add && add.zoom === 0.5, seen);

  await browser.close();
  console.log(fails.length ? `${fails.length} of 5 camera code checks FAILED` : 'all 5 camera code checks passed');
  if (fails.length) { process.exitCode = 1; }
})().catch(e => { console.error(e); process.exit(1); });
