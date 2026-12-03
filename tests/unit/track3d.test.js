// Unit tests for src/track3d.js (GDD 11o, phase 1): the ground drawn by the GPU. A ground point must land where
// worldToScreen puts it, the near and far bands must cross-fade as in projectTilted, and the speed blur must run only
// at speed. There is no WebGL here: the renderer is a stand-in that records what is drawn.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, placeAt } = require('./load');

// the player on the Hangar Straight with the CLOSE camera settled (tilted), resized so the ground bands exist
function tilted() {
  const g = load(); const { G } = g;
  G.UI.opts.cam = 'close'; G.UI.launch('practice', {});
  const b = G.W.player, hs = G.T.corners.find(c => c.name === 'Hangar Straight');
  placeAt(G, b, hs.s + 100, 0); b.trainHold = false; b.v = 30;
  G.CAM.init = false; for (let k = 0; k < 60; k++) G.updateCamera(1 / 60);
  return Object.assign(g, { b });
}
// a renderer stand-in: records render calls and render targets
function stubRenderer(G) {
  const log = [];
  const r = { render: (scene) => log.push(['render', scene]), setRenderTarget: t => log.push(['target', t]), clear: () => log.push(['clear']), setClearColor() {} };
  Object.assign(G.GL3D, { ok: true, renderer: r, cam: new G.THREE.Camera() });
  return log;
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (tol ${tol})`);
function clipToScreen(M, [u, Y, Z], VW, VH) {
  const row = r => M[r * 4] * u + M[r * 4 + 1] * Y + M[r * 4 + 2] * Z + M[r * 4 + 3];
  const w = row(3); return [(row(0) / w + 1) / 2 * VW, (1 - row(1) / w) / 2 * VH];
}

test('ground3DOn: only with 3D graphics, a tilted camera and WebGL', () => {
  const { G } = tilted();
  assert.equal(G.ground3DOn(), false, 'no WebGL here');
  G.GL3D.ok = true; assert.equal(G.ground3DOn(), true);
  G.UI.opts.gfx = 'classic'; assert.equal(G.ground3DOn(), false, 'Classic keeps the 2D ground'); G.UI.opts.gfx = '3d';
  G.CAM.mode = 'rider'; assert.equal(G.ground3DOn(), false, 'not tilted: Rider draws its own 3D world');
});
test('groundPoint: a ground point lands where worldToScreen puts it, through the 3D camera', () => {
  const { G, b } = tilted();
  const M = G.gl3DProjection(G.tiltP());
  assert.equal(G.groundPoint(G.RW / 2, G.RH)[0], 0, 'bottom centre of the ground is the frame origin');
  for (const [dx, dy] of [[0, 0], [40, 5], [120, -30], [10, 25]]) {
    const x = b.x + dx * Math.cos(b.h) - dy * Math.sin(b.h), y = b.y + dx * Math.sin(b.h) + dy * Math.cos(b.h);
    const [cx, cy] = G.worldToCanvas(x, y), [sx, sy] = G.worldToScreen(x, y);
    const [px, py] = clipToScreen(M, G.groundPoint(cx, cy), G.VW, G.VH);
    near(px, sx, 0.01, 'x'); near(py, sy, 0.01, 'y');
  }
});
test('groundQuad: corners, texture rows and alpha go to the geometry', () => {
  const { G } = tilted();
  G.ground3DInit(); const q = G.GROUND.quads[1];
  G.groundQuad(q, 10, 20, 30, 40, 0.8, 0.2, 1, 0);
  const pos = q.geometry.attributes.position.array, uv = q.geometry.attributes.uv.array, col = q.geometry.attributes.color.array;
  assert.deepEqual([...pos.slice(0, 3)].map(v => +v.toFixed(3)), G.groundPoint(10, 20).map(v => +Math.fround(v).toFixed(3)));
  assert.deepEqual([...uv].map(v => +v.toFixed(3)), [0, 0.8, 1, 0.8, 1, 0.2, 0, 0.2]);
  assert.deepEqual([col[3], col[7], col[11], col[15]], [1, 1, 0, 0], 'opaque at the top, clear at the bottom');
  assert.equal(q.visible, true);
});
test('groundTexture: one texture per canvas, renewed when the canvas changes size', () => {
  const { G } = load();
  const c = G.mkCanvas(64, 32), t = G.groundTexture(c);
  assert.equal(G.groundTexture(c), t, 'kept while the size is the same');
  assert.equal(t.colorSpace, G.THREE.SRGBColorSpace); assert.equal(t.generateMipmaps, false);
  c.width = 128; const t2 = G.groundTexture(c);
  assert.notEqual(t2, t, 'new size: new texture'); assert.equal(t2.userData.w, 128);
});
test('ground3DInit: five ground quads drawn in order, the two fades see-through, built once', () => {
  const { G } = load();
  G.ground3DInit(); const qs = G.GROUND.quads, scene = G.GROUND.scene;
  assert.equal(qs.length, 5); assert.deepEqual(qs.map(q => q.renderOrder), [0, 1, 2, 3, 4]);
  assert.deepEqual(qs.map(q => q.material.transparent), [false, true, false, true, false]);
  assert.ok(qs.every(q => !q.material.depthWrite), 'the bikes are drawn over the ground');
  G.ground3DInit(); assert.equal(G.GROUND.scene, scene); assert.equal(G.GROUND.quads.length, 5);
});
test('ground3DPlace: near band at the bottom, far band above, cross-faded where they overlap (as projectTilted)', () => {
  const { G } = tilted();
  G.ground3DInit(); G.ground3DPlace();
  const [qN, qFade, qFar] = G.GROUND.quads, far = G.LAYERS[0], nearL = G.LAYERS[1];
  const yOf = q => { const p = q.geometry.attributes.position.array; return [p[1], p[7]]; }; // plane rows of the top and bottom edges
  const rowOf = cy => G.groundPoint(0, cy)[1];
  near(yOf(qN)[0], rowOf(nearL.y0), 0.01, 'near top'); near(yOf(qN)[1], rowOf(nearL.y0 + nearL.h), 0.01, 'near bottom');
  near(yOf(qFar)[0], rowOf(0), 0.01, 'far top'); near(yOf(qFar)[1], rowOf(G.RH - nearL.h), 0.01, 'far meets the near top');
  near(yOf(qFade)[1], rowOf(G.RH - nearL.h + far.hB), 0.01, 'fade ends hB into the near band');
  assert.equal(qN.material.map.image, nearL.c); assert.equal(qFar.material.map.image, far.c); assert.equal(qFade.material.map, qFar.material.map);
});
test('ground3DRender: the ground is drawn, then the walls (GDD 11o phase 2); no blur pass any more (GDD 11s)', () => {
  const { G } = tilted();
  const log = stubRenderer(G); G.CAM.v = 340 / 3.6;
  G.ground3DRender();
  assert.deepEqual(log.map(e => e[1]), [G.GROUND.scene, G.WALLS3D.scene]);
  log.length = 0; G.PERF.noWalls = true; G.ground3DRender();
  assert.deepEqual(log.map(e => e[1]), [G.GROUND.scene], 'test switch 7: no walls');
});
test('drawSky: no sky, one haze colour over the whole canvas behind the ground', () => {
  const { G } = tilted();
  const g = G.mainCtx; g.calls.length = 0;
  G.drawSky(g);
  const rects = g.calls.filter(c => c[0] === 'fillRect');
  assert.equal(rects.length, 1); assert.deepEqual(rects[0].slice(1), [0, 0, G.VW, G.VH]);
  assert.deepEqual(g.calls.filter(c => c[0] === '=fillStyle').map(c => c[1]), ['#c9d8de']);
  assert.equal(g.calls.filter(c => c[0] === 'drawImage').length, 0, 'no clouds');
});
