// Frame cost of the bike shadows (GDD 11r): 22 bikes around the player at Club, Behind and Chase, shades on vs off.
// Usage: GPU=1 node tools/shadow_cost.js [index.html]   (needs Playwright; GPU=1 uses the Mac GPU, without it software rendering)
/* global window, document */
const path = require('path');
const { chromium } = require('playwright');
const FILE = 'file://' + path.resolve(process.argv[2] || 'index.html');
(async () => {
  const browser = await chromium.launch(process.env.GPU ? { args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] } : {});
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(FILE); await page.waitForFunction(() => window.__sgp && document.getElementById('loading').hidden);
  console.log(await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; }));
  for (const cam of ['behind', 'low']) {
    const r = await page.evaluate(async cam => {
      const S = window.__sgp; Object.assign(S.UI.opts, { cam, train: 'off', blur: 'off', fx: 'on', gfx: '3d' }); S.UI.launch('race', {}); S.setCamModeX(cam);
      const T = S.T, c = T.corners.find(q => q.name === 'Club');
      S.W.bikes.forEach((b, k) => { // the field in a bunch: 2 abreast, 8 m apart, the player in the middle
        const s = ((c.s - 100 + (k >> 1) * 8 - 40) % T.L + T.L) % T.L, i = T.idx(s), side = (k & 1 ? 1.5 : -1.5);
        Object.assign(b, { x: T.X[i] - Math.sin(T.H[i]) * side, y: T.Y[i] + Math.cos(T.H[i]) * side, h: T.H[i], i, s, v: 50, lean: 0.3 });
      });
      S.CAM.init = false; S.W.paused = false; S.frameX(performance.now()); S.W.paused = true;
      const cv = document.getElementById('game'), one = document.createElement('canvas'); one.width = one.height = 1; const g = one.getContext('2d');
      const sync = () => { g.drawImage(cv, 0, 0, 1, 1); if (S.GL3D.canvas && S.GL3D.shown) { g.drawImage(S.GL3D.canvas, 0, 0, 1, 1); } g.getImageData(0, 0, 1, 1); };
      const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], t = { off: [], all: [] }, modes = Object.keys(t);
      for (let k = 0; k < 20; k++) { S.drawWorldX(); } sync();
      for (let blk = 0; blk < 120; blk++) { // 30 frames in a row, one sync at each end: the frame time of the pipeline
        const m = modes[blk % 2]; S.PERF.noShade = m === 'off'; S.drawWorldX(); sync();
        const t0 = performance.now(); for (let k = 0; k < 30; k++) { S.drawWorldX(); } sync(); t[m].push((performance.now() - t0) / 30);
        await new Promise(res => setTimeout(res, 0));
      }
      S.PERF.noShade = false;
      const r = { bikes: S.W.bikes.filter(S.gl3DOn).length, pair: med(t.all.map((v, k) => v / t.off[k])) }; for (const m of modes) { r[m] = med(t[m]); }
      return r;
    }, cam);
    console.log(cam, `bikes ${r.bikes}: ${r.off.toFixed(2)} ms -> ${r.all.toFixed(2)} ms (+${((r.all / r.off - 1) * 100).toFixed(1)} %; paired +${((r.pair - 1) * 100).toFixed(1)} %)`);
  }
  await browser.close();
})();
