#!/usr/bin/env node
// Camera edit test (GDD 11q): V enters Camera edit with the game frozen, W shortens the camera distance (the horizon
// moves down the screen), Enter saves it as a named own camera, C reaches it, a reload keeps it, Delete in the pause menu removes it.
// Usage: node tests/camera_edit.test.js [path/to/index.html]   (needs Playwright + Chromium)
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || path.join(__dirname, '..', 'index.html'));

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const fails = [];
  const check = (name, ok, info) => { console.log((ok ? 'ok    ' : 'FAIL  ') + name + (info !== undefined ? '  ' + JSON.stringify(info) : '')); if (!ok) fails.push(name); };
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.on('pageerror', e => { console.error('page error:', e.message); process.exitCode = 1; });
  const ready = () => page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  await page.goto(FILE); await ready();
  await page.evaluate(() => localStorage.clear()); await page.reload(); await ready();
  const start = () => page.evaluate(() => { const S = window.__sgp; Object.assign(S.UI.opts, { cam: 'behind', train: 'off' }); S.UI.launch('practice', {}); S.setCamModeX('behind'); });
  const until = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 5000 });
  const S = fn => page.evaluate(fn);
  await start(); await until(() => window.__sgp.UI.state === 'play');
  // the bike's length on screen: its nose and tail 1 m either side of its centre, projected
  const bikeLen = () => S(() => { const G = window.__sgp, b = G.W.player, c = Math.cos(b.h), s = Math.sin(b.h); const a = G.worldToScreenX(b.x + c, b.y + s), z = G.worldToScreenX(b.x - c, b.y - s); return Math.hypot(a[0] - z[0], a[1] - z[1]); });
  const len0 = await bikeLen();

  await page.keyboard.press('KeyV'); await until(() => window.__sgp.CAMED.on);
  const st = await S(() => { const G = window.__sgp; return { on: G.CAMED.on, paused: G.W.paused, panel: !document.getElementById('camEd').hidden, menu: document.getElementById('pause').hidden }; });
  check('V enters Camera edit: frozen, panel shown, no pause menu', st.on && st.paused && st.panel && st.menu, st);
  const hz0 = await S(() => window.__sgp.horizonYX()), p0 = await S(() => window.__sgp.CAM_VAL.behind.p);
  // held keys keep moving the camera: hold until the value has moved well past one step
  await page.keyboard.down('KeyW'); await until(p => window.__sgp.CAM_VAL.behind.p < p - 0.15, p0); await page.keyboard.up('KeyW');
  const hz1 = await S(() => window.__sgp.horizonYX()), p1 = await S(() => window.__sgp.CAM_VAL.behind.p);
  check('holding W shortens the camera distance: the view changes (horizon lower)', p1 < p0 - 0.1 && hz1 > hz0 + 5, { p0, p1, hz0, hz1 });
  await page.keyboard.down('KeyT'); await until(() => window.__sgp.CAM_VAL.behind.zoom >= 1.3); await page.keyboard.up('KeyT');
  const lenT = await bikeLen(), z = await S(() => window.__sgp.CAM_VAL.behind.zoom);
  check('holding T zooms in (Zoom, GDD 11q-d): the bike grows on screen', z >= 1.3 && lenT > len0 * 1.2, { z, len0, lenT });
  // view distance and haze (GDD 11q-b): E deepens the ground, I thins the haze; both show more road before the haze
  const ahead0 = await S(() => window.__sgp.camEdAhead()), fog0 = await S(() => window.__sgp.WALLS3D.scene.fog.near);
  await page.keyboard.down('KeyE'); await until(() => window.__sgp.CAM_VAL.behind.hk >= 3.3); await page.keyboard.up('KeyE');
  await page.keyboard.down('KeyI'); await until(() => window.__sgp.CAM_VAL.behind.haze <= 15); await page.keyboard.up('KeyI');
  await until(f => window.__sgp.WALLS3D.scene.fog.near > f, fog0);
  const ahead1 = await S(() => window.__sgp.camEdAhead()), panel = await S(() => document.getElementById('camEd').textContent);
  check('E and I show more road before the haze, and the panel says how much', ahead1 > ahead0 * 1.2 && panel.includes('clear ahead ≈ ' + Math.round(ahead1) + ' m'), { ahead0, ahead1 });
  const moved = await S(() => window.__sgp.W.player.v);
  check('the riding keys do not ride the bike while editing', moved < 0.5, { v: moved });

  await page.keyboard.press('Enter'); await until(() => !document.getElementById('ownDlg').hidden);
  check('Enter opens the name box', true);
  await page.fill('#ownName', 'Test cam'); await page.keyboard.press('Enter'); await until(() => window.__sgp.OWN.list.length === 1);
  const saved = await S(() => { const G = window.__sgp; return { list: G.OWN.list.map(o => o.name), id: G.CAM.id, p: G.OWN.list[0].values.p, edit: G.CAMED.on }; });
  check('the camera is saved under its name and is in use, edit goes on', saved.list.join() === 'Test cam' && saved.id === 'own1' && Math.abs(saved.p - p1) < 1e-6 && saved.edit, saved);
  await page.keyboard.press('Escape'); await until(() => !window.__sgp.CAMED.on);
  check('Esc leaves Camera edit, riding again', await S(() => !window.__sgp.W.paused));

  await page.reload(); await ready(); await start(); await until(() => window.__sgp.UI.state === 'play');
  const after = await S(() => window.__sgp.OWN.list.map(o => o.name).join());
  check('a reload keeps the own camera', after === 'Test cam', after);
  const seen = [];
  for (let k = 0; k < 6; k++) { const was = await S(() => window.__sgp.CAM.id); await page.keyboard.press('KeyC'); await until(w => window.__sgp.CAM.id !== w, was); seen.push(await S(() => window.__sgp.CAM.id)); }
  check('C reaches the own camera after Nose cam, then back to Behind (Top-down removed, GDD 11y)', seen.includes('own1') && seen.indexOf('own1') < seen.lastIndexOf('behind') && !seen.includes('chase'), seen);
  await S(() => window.__sgp.setCamModeX('own1')); const pOwn = await S(() => window.__sgp.TILT.p);
  await S(() => window.__sgp.setCamModeX('close')); const pClose = await S(() => window.__sgp.TILT.p);
  check('the own camera draws with its own values', Math.abs(pOwn - p1) < 1e-6 && Math.abs(pClose - 1.8) < 1e-6, { pOwn, pClose });

  await S(() => window.__sgp.setCamModeX('own1'));
  await page.keyboard.press('Escape'); await until(() => window.__sgp.W.paused && !document.getElementById('pauseCam').hidden);
  check('the pause menu offers Rename and Delete for the own camera', await S(() => !document.getElementById('camRename').hidden && !document.getElementById('camDelete').hidden));
  await page.click('#camDelete'); await page.click('#camDelete'); await until(() => window.__sgp.OWN.list.length === 0);
  const gone = await S(() => { const G = window.__sgp; return { n: G.OWN.list.length, id: G.CAM.id, ls: localStorage.getItem('sgp_cams_own') }; });
  check('Delete (twice) removes it and goes back to Behind', gone.n === 0 && gone.id === 'behind' && gone.ls === '[]', gone);

  await S(() => window.__sgp.setCamModeX('low')); await page.keyboard.press('Escape'); await until(() => !window.__sgp.W.paused);
  await page.keyboard.press('KeyV'); await until(() => window.__sgp.CAMED.on && window.__sgp.LOW.fog);
  const cf0 = await S(() => window.__sgp.LOW.fog.near);
  await page.keyboard.down('KeyI'); await until(() => window.__sgp.LOW_VAL.haze >= 55); await page.keyboard.up('KeyI');
  await until(f => window.__sgp.LOW.fog.near > f, cf0);
  const cf1 = await S(() => ({ near: window.__sgp.LOW.fog.near, far: window.__sgp.LOW.fog.far }));
  check('Chase: I moves the haze start further away', cf1.near > cf0 + 50 && cf1.far === 600, { cf0, cf1 });
  await page.keyboard.press('KeyV');

  await browser.close();
  console.log(fails.length ? `${fails.length} Camera edit check(s) FAILED` : 'all Camera edit checks passed');
  if (fails.length) process.exitCode = 1;
})();
