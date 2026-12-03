// Unit tests for src/nose3d.js (GDD 11x): the Nose cam, a camera on the bike's nose drawn by Chase's 3D world without
// the cockpit and without the player's bike, the picture tilting with the lean, and the round gauge on the HUD.
// There is no WebGL here: the renderer is a stand-in that records what is drawn; three.js itself runs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, placeAt, ops, texts } = require('./load');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (tol ${tol})`);
const DEG = Math.PI / 180;
// a renderer stand-in: records render calls; WebGL counts as working
function stubRenderer(G) {
  const log = [];
  const r = { render: (scene, cam) => log.push(['render', scene, cam]), clear: () => log.push(['clear']), clearDepth: () => log.push(['clearDepth']), setClearColor() { }, setPixelRatio() { }, setSize() { }, capabilities: { getMaxAnisotropy: () => 8 }, localClippingEnabled: true };
  Object.assign(G.GL3D, { ok: true, renderer: r, cam: new G.THREE.Camera(), scene: new G.THREE.Scene(), canvas: { style: {}, width: 1, height: 1 } });
  G.GL3D.lights = G.gl3DAddLights(G.GL3D.scene);
  return log;
}
// practice on the Hangar Straight with the Nose cam, WebGL stubbed, the bike upright and steady
function nose(kmh = 100, lo = {}) {
  const g = load(lo); const { G } = g;
  const log = stubRenderer(G);
  G.UI.opts.train = 'off'; G.UI.launch('practice', {}); G.setCamMode('nose');
  const b = G.W.player, hs = G.T.corners.find(c => c.name === 'Hangar Straight');
  placeAt(G, b, hs.s + 100, 0); b.trainHold = false; b.v = kmh / 3.6; b.lean = 0; b.aLong = 0;
  G.CAM.init = false; G.updateCamera(1 / 60);
  return Object.assign(g, { b, log, ls: k => JSON.parse(g.env.ls.getItem(k)) });
}
const set = (G, k) => G.NOSE_SET.find(d => d.k === k);
// the camera's right axis (dir x up): horizontal when the horizon is level
const rgt = e => { const d = e.dir, u = e.up, r = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], n = Math.hypot(...r); return r.map(k => k / n); };

test('noseOn, lowOn, lowV, cam3D, setCamMode: the Nose cam is drawn by the 3D world with its own values; Behind where Chase cannot be used', () => {
  const { G } = nose();
  assert.equal(G.CAM.mode, 'nose'); assert.equal(G.noseOn(), true); assert.equal(G.lowOn(), true); assert.equal(G.lowV(), G.NOSE_VAL); assert.equal(G.cam3D('nose'), true);
  assert.equal(G.CAM_NAME.nose, 'Nose cam'); assert.equal(G.camName('nose'), 'Nose cam');
  G.setCamMode('rider'); assert.equal(G.noseOn(), false); assert.equal(G.lowV(), G.RIDER_VAL);
  const n = load().G; n.setCamMode('nose'); assert.equal(n.CAM.mode, 'behind', 'no WebGL');
});
test('camCycle, UI.camOpts: C goes Rider, Nose cam, Behind (Top-down removed, GDD 11y); the start screen offers it where Chase can be used', () => {
  const { G, env } = nose(); G.setCamMode('rider');
  assert.deepEqual(G.camOrder(), ['behind', 'close', 'rider', 'nose']);
  G.camCycle(); assert.equal(G.CAM.mode, 'nose'); G.camCycle(); assert.equal(G.CAM.mode, 'behind');
  const bt = [...env.doc.getElementById('optCam').querySelectorAll('button')].find(e => e.dataset.v === 'nose');
  assert.ok(bt, 'a Nose cam button'); assert.equal(bt.textContent, 'Nose cam');
});
test('noseLoad, noseStore, noseSave, noseSet, noseReset: the Nose cam keeps its values; an own camera made from it has its own', () => {
  const { G, ls } = nose();
  assert.deepEqual({ ...G.NOSE_DEF }, { fwd: 0, up: 0, side: 0, down: 4, fov: 80, roll: 100, vib: 1.5, range: 600, haze: 40, zoom: 1, zs: 1, zFrom: 100, vv0: 150, vv1: 330, vs: 100 }, 'roll 100 %: the picture tilts');
  assert.equal(G.NOSE_SET.some(d => d.k === 'body' || d.k === 'tuck'), false, 'no body motion, no tuck');
  assert.equal(G.noseSet(set(G, 'fwd'), 99, true), 40, 'clamped at 40 cm'); assert.equal(ls('sgp_cam_nose').fwd, 40); assert.equal(G.noseStore(), G.NOSE_MINE);
  G.noseSet(set(G, 'vv0'), 300, false); G.noseSet(set(G, 'vv1'), 200, false); assert.equal(G.NOSE_VAL.vv0, 190, 'vision speeds 10 apart');
  assert.equal(G.noseSet(set(G, 'fov'), 'x', false), 80, 'unreadable: the default');
  const o = G.ownSaveAs('nose', 'High nose'); assert.equal(o.base, 'nose'); G.setCamMode(o.id);
  assert.equal(G.NOSE_CUR, o.id); assert.equal(G.noseStore(), o.values); G.noseSet(set(G, 'up'), 10, true);
  assert.equal(G.ownGet(o.id).values.up, 10); assert.equal(G.NOSE_MINE.up, 0, 'the Nose cam keeps its own');
  G.noseReset(); assert.equal(G.NOSE_VAL.up, 0, 'back to saved'); assert.equal(G.noseSave(), true);
  assert.equal(G.noseLoad(null), G.NOSE_VAL); assert.equal(G.NOSE_CUR, null); G.noseReset(); assert.equal(G.NOSE_VAL.fwd, 0);
  const g2 = load({ storage: { sgp_cam_nose: { down: 9, fov: 'x', side: 99 } } }).G; assert.equal(g2.NOSE_VAL.down, 9); assert.equal(g2.NOSE_VAL.fov, 80); assert.equal(g2.NOSE_VAL.side, 40);
});
test('noseEye, riderLook: on the nose 0.55 m ahead and 0.80 m up, 4 deg down; the picture tilts with the full lean at roll 100 %, level at 0', () => {
  const { G, b } = nose(0); const e = G.noseEye(b);
  near(e.eye[2], 0.8, 1e-6, 'eye height'); near((e.eye[0] - b.x) * Math.cos(b.h) + (-e.eye[1] - b.y) * Math.sin(b.h), 0.55, 1e-6, 'ahead of the centre');
  near(Math.asin(-e.dir[2]) / DEG, 4, 1e-6, 'looking down'); near(rgt(e)[2], 0, 1e-12, 'upright: level'); near(G.NOSE.tilt, 0, 1e-12);
  near(Math.atan2(-e.dir[1], e.dir[0]), b.h, 1e-6, 'along the heading');
  b.lean = 45 * DEG; const t = G.noseEye(b); near(Math.abs(Math.asin(rgt(t)[2])) / DEG, 45, 0.5, 'roll 100 %: the world tilts by the lean');
  near(Math.abs(G.NOSE.tilt) / DEG, 45, 0.5, 'the gauge\'s horizon line follows'); assert.ok(t.eye[2] < 0.8, 'the eye goes down with the bike');
  G.NOSE_VAL.roll = 0; near(rgt(G.noseEye(b))[2], 0, 1e-9, 'roll 0: level'); near(G.NOSE.tilt, 0, 1e-9); G.NOSE_VAL.roll = 100;
  b.lean = 0; G.NOSE_VAL.up = 10; near(G.noseEye(b).eye[2], 0.9, 1e-6, 'Eye up'); G.NOSE_VAL.up = 0;
  const f = { O: [0, 0, 1], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }, l = G.riderLook(f, { down: 0, roll: 0 }, [0, 0, 1], [0, 0, 0], 0, 0.1);
  near(l.dir[0], 1, 1e-12); near(l.up[2], 1, 1e-12); near(l.eye[2], 1.1, 1e-12, 'shake moves the eye along up');
  b.crashed = true; b.crash = { rd: { x: b.x + 5, y: b.y } }; G.LOW.eye = [b.x, -b.y, 1]; const w = G.noseEye(b);
  assert.deepEqual(w.eye, [b.x, -b.y, 1], 'down: the camera stays'); near(w.dir[0], 5, 1e-9, 'and watches the rider'); assert.equal(G.NOSE.tilt, 0);
});
test('riderEye: Rider\'s view is unchanged by riderLook (level at roll 0, tilted at 100 %)', () => {
  const g = load(); const { G } = g; stubRenderer(G); G.UI.opts.train = 'off'; G.UI.launch('practice', {}); G.setCamMode('rider');
  const b = G.W.player; placeAt(G, b, 500, 0); b.v = 0; b.lean = 50 * DEG; G.RIDER_VAL.roll = 0;
  assert.equal(G.CAM.mode, 'rider'); near(rgt(G.riderEye(b))[2], 0, 1e-9); G.RIDER_VAL.roll = 100; near(Math.abs(Math.asin(rgt(G.riderEye(b))[2])) / DEG, 50, 0.5);
});
test('lowDraw: the Nose cam draws the ground, scenery and other bikes, no cockpit and not the player\'s bike', () => {
  const { G, b, log } = nose(200); const o = { ...b, ctl: { ...b.ctl } }; G.W.bikes.push(o); placeAt(G, o, b.s + 30, 2); log.length = 0;
  assert.equal(G.lowDraw([b, o]), true);
  const seq = log.filter(k => k[0] === 'render').map(k => k[1]);
  assert.equal(seq.includes(G.RIDER.scene), false, 'no cockpit'); assert.ok(seq.includes(G.LOW.scene)); assert.ok(seq.includes(G.GL3D.scene), 'the other bike');
  assert.equal(G.GL3D.meshes.has(b), false, 'the player\'s bike is never built'); assert.ok(G.GL3D.meshes.has(o));
  assert.equal(G.LOW.base.material.depthTest, false, 'the ground as Chase');
});
test('noseTick, noseSway: fine vibration growing with speed, stronger on kerbs, scaled by Vibration; none when still', () => {
  const { G, b } = nose(250); const vf = 50;
  assert.equal(G.noseTick(0.5) - G.noseTick(0), 0); const t0 = G.NOSE.t; G.noseTick(0.25); near(G.NOSE.t - t0, 0.25, 1e-12);
  const sd = [0, 0, 0]; for (let k = 0; k < 600; k++) { G.NOSE.t = k / 600; G.noseSway(b, vf).forEach((v, i) => { sd[i] += v * v; }); }
  near(Math.sqrt(sd[0] / 600) / (vf * DEG), 0.0017, 0.0006, 'about 0.17 % of the view'); near(Math.sqrt(sd[2] / 600) / DEG, 0.3, 0.12, 'roll about 0.3 deg');
  G.NOSE.t = 0.123; const a = G.noseSway(b, vf); G.NOSE_VAL.vib = 3; const d = G.noseSway(b, vf); near(d[0], a[0] * 2, 1e-12, 'Vibration 3: twice'); G.NOSE_VAL.vib = 1.5;
  b.v = 0; assert.deepEqual(G.noseSway(b, vf).map(Math.abs), [0, 0, 0], 'none at rest'); b.v = 250 / 3.6;
  G.W.paused = true; assert.deepEqual(G.noseSway(b, vf), [0, 0, 0], 'none while paused'); G.W.paused = false;
  G.UI.opts.fx = 'off'; assert.deepEqual(G.noseSway(b, vf), [0, 0, 0], 'none with Speed effects off');
});
test('noseGaugeR, noseStepCol, noseLeanCol, noseRpmShare: 30 % of the screen height across (200 px at least); the colours by lean and rpm', () => {
  const { G } = load();
  assert.equal(G.noseGaugeR(830), 124.5); assert.equal(G.noseGaugeR(500), 100, 'the least size');
  assert.equal(G.noseStepCol([[1, 'a'], [Infinity, 'b']], 1), 'a'); assert.equal(G.noseStepCol([[1, 'a'], [Infinity, 'b']], 2), 'b');
  assert.equal(G.noseLeanCol(30, 0), '#3ad17a'); assert.equal(G.noseLeanCol(50, 0), '#ffcf1f'); assert.equal(G.noseLeanCol(55, 0), '#ff8a1f'); assert.equal(G.noseLeanCol(60, 0), '#e3312a');
  assert.equal(G.noseLeanCol(20, 0.2), '#e3312a', 'red while sliding');
  assert.equal(G.noseRpmShare(3000), 0); assert.equal(G.noseRpmShare(11000), 0.5); assert.equal(G.noseRpmShare(G.PHYS.redline + 500), 1);
});
test('noseGaugeBase: the still parts drawn once per size and pixel ratio', () => {
  const { G } = load(); const a = G.noseGaugeBase(100, 2);
  assert.equal(G.noseGaugeBase(100, 2), a, 'kept'); assert.equal(a.c.width, Math.ceil(2.3 * 100 * 2)); near(a.size, 230, 0.5);
  assert.ok(ops(a.c.getContext('2d'), 'arc').length >= 4, 'disc, rings, band, centre');
  const b = G.noseGaugeBase(120, 2); assert.notEqual(b, a, 'new size: drawn again'); assert.notEqual(G.noseGaugeBase(120, 1), b, 'new pixel ratio: drawn again');
});
test('drawNoseGauge: km/h and mph under 50 deg, the lean and km/h from 50; gear in use large; number tab; centred low', () => {
  const { G, b } = nose(272); const c = G.ctx; b.gear = 5; b.num = 25;
  c.calls.length = 0; const at = G.drawNoseGauge(b); const tx = texts(c);
  assert.ok(tx.includes('272') && tx.includes('km/h') && tx.includes('169') && tx.includes('mph'), tx.join(' ')); assert.ok(tx.includes('25'), 'race number');
  near(at.cx, G.VW / 2, 1e-9); near(at.cy + at.R * 1.13, G.VH - 16, 1e-9, 'its bottom 16 px above the edge');
  const five = ops(c, 'fillText').find(o => o[1] === '5'); const four = ops(c, 'fillText').find(o => o[1] === '4');
  assert.ok(five && four); assert.equal(ops(c, 'drawImage').length, 1, 'the still parts copied');
  b.lean = 55 * DEG; c.calls.length = 0; G.drawNoseGauge(b); const t2 = texts(c);
  assert.ok(t2.includes('55°') && t2.includes('LEAN ANGLE') && t2.includes('272'), t2.join(' ')); assert.equal(t2.includes('mph'), false);
  b.gear = 0; c.calls.length = 0; G.drawNoseGauge(b); assert.ok(texts(c).includes('N'), 'neutral');
});
test('drawHUD: in the Nose cam the gauge replaces the dashboard and the status panel; Top HUD compact, Set lean steering', () => {
  const { G, b } = nose(200); G.drawHUD(1 / 60); const tx = texts(G.ctx);
  assert.ok(tx.includes('mph'), 'the gauge'); assert.equal(tx.includes('KM/H'), false, 'no dashboard'); assert.equal(tx.includes('FUEL'), false, 'no status panel');
  assert.equal(G.hudMode(), 'compact'); assert.equal(G.steerMode(), 'set');
  G.setCamMode('low'); G.ctx.calls.length = 0; G.drawHUD(1 / 60); const t2 = texts(G.ctx); assert.ok(t2.includes('KM/H') && t2.includes('FUEL'), 'Chase as before'); assert.ok(b.v > 0);
});
test('camEdKind, camEdStep, camEdLines, UI.camRows, camCode, camParse: Camera edit, the tuning panel and Copy camera work for the Nose cam', () => {
  const { G, env } = nose(); G.camEdOpen();
  assert.equal(G.camEdKind(), 'nose'); assert.equal(G.camEdStep('KeyW', 1), 1, 'W: eye forward'); near(G.camEdStep('KeyY', 1), 4.5, 1e-9, 'Y: look down');
  const L = G.camEdLines(); assert.equal(L[0], 'CAMERA EDIT · Nose cam'); assert.equal(L[1], 'W S  eye forward, back  1 cm');
  assert.equal(G.camEdAhead(), 600 * 0.4); assert.equal(G.camEdLimit(), 'view distance');
  G.W.paused = true; G.UI.camIn(true); const $ = id => env.doc.getElementById(id);
  assert.equal($('camTitle').textContent, 'Camera tuning (Nose cam)'); assert.ok($('camnose_roll')); assert.equal(G.UI.camRows('nose').length, G.NOSE_SET.length);
  const rg = $('camnose_down'); rg.value = '10'; rg.fire('input'); assert.equal(G.NOSE_VAL.down, 10);
  $('camReset').click(); assert.equal(G.NOSE_VAL.down, 4);
  G.NOSE_VAL.down = 7; const c = G.camParse(G.camCode('nose')); assert.equal(c.base, 'nose'); assert.equal(c.values.down, 7); assert.equal(c.values.roll, 100);
});
test('noseSeg, noseLeanArc, noseRpmArc, noseGears, noseLevel, noseCentre, noseTab: the gauge\'s moving parts', () => {
  const { G, b } = nose(200); const c = G.ctx, D = G.PHYS.redline;
  c.calls.length = 0; G.noseSeg(10, 20, 5, 2, 1, 0.5, '#123'); const arc = ops(c, 'arc')[0]; assert.deepEqual(arc.slice(1, 6), [10, 20, 5, 0.5, 1], 'angles in order');
  b.lean = 32 * DEG; assert.equal(G.noseLeanArc(b, 0, 0, 100), 8, 'half the scale: half the bars'); b.lean = -80 * DEG; assert.equal(G.noseLeanArc(b, 0, 0, 100), 16, 'all at the limit');
  b.lean = 0; c.calls.length = 0; assert.equal(G.noseLeanArc(b, 0, 0, 100), 0); assert.equal(ops(c, 'arc').length, 32, 'empty bars on both sides');
  b.rpmVis = 4000; assert.equal(G.noseRpmArc(b, 0, 0, 100, 0), 0); b.rpmVis = (4000 + D) / 2; assert.equal(G.noseRpmArc(b, 0, 0, 100, 0), 15);
  b.rpmVis = 17500; c.calls.length = 0; G.noseRpmArc(b, 0, 0, 100, 70); assert.ok(c.calls.some(k => k[0] === '=strokeStyle' && k[1] === '#4cc3ff'), 'flashing blue at the shift point');
  b.gear = 3; b.auto = true; c.calls.length = 0; G.noseGears(b, 0, 0, 100); const g = ops(c, 'fillText');
  assert.deepEqual(g.map(k => k[1]), ['1', '2', '3', '4', '5', '6', 'A']); assert.ok(c.calls.some(k => k[0] === '=font' && /800 20px/.test(k[1])), 'the gear in use large');
  c.calls.length = 0; G.noseLevel(0, { thr: 1, brk: 0 }, 0, 0, 100); const r = ops(c, 'fillRect'); near(r[0][3], 44, 1e-9, 'full throttle bar'); assert.equal(r[1][3], 0, 'no brake');
  const ln = ops(c, 'lineTo'); near(ln[0][1], -115, 1e-9); near(ln[0][2], 0, 1e-9, 'level line'); near(ln[2][2], -118, 1e-9, 'needle up');
  b.lean = 0; b.v = 100 / 3.6; assert.deepEqual(G.noseCentre(b, 0, 0, 100), ['100', 'km/h', '62', 'mph']);
  b.lean = 52 * DEG; assert.deepEqual(G.noseCentre(b, 0, 0, 100), ['52°', 'LEAN ANGLE', '100', 'km/h']);
  b.num = 77; c.calls.length = 0; G.noseTab(b, 0, 0, 100); assert.deepEqual(texts(c), ['77']); assert.equal(c.calls.find(k => k[0] === '=fillStyle' && k[1] === G.TEAMS[b.team].c1)[1], G.TEAMS[b.team].c1);
});
