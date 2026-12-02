// Unit tests for src/rider3d.js (GDD 11u): the Rider camera, the rider's own view over the cockpit at the eye Petr set
// up in Blender (COCKPIT, exported by tools/export_cockpit.py), drawn by Chase's 3D world with the cockpit in its own
// pass. There is no WebGL here: the renderer is a stand-in that records what is drawn; three.js itself runs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, placeAt } = require('./load');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (tol ${tol})`);
const DEG = Math.PI / 180;
// a renderer stand-in: records render and depth-clear calls; WebGL counts as working
function stubRenderer(G) {
  const log = [];
  const r = { render: (scene, cam) => log.push(['render', scene, cam]), clear: () => log.push(['clear']), clearDepth: () => log.push(['clearDepth']), setClearColor() { }, setPixelRatio() { }, setSize() { }, capabilities: { getMaxAnisotropy: () => 8 }, localClippingEnabled: true };
  Object.assign(G.GL3D, { ok: true, renderer: r, cam: new G.THREE.Camera(), scene: new G.THREE.Scene(), canvas: { style: {}, width: 1, height: 1 } });
  G.GL3D.lights = G.gl3DAddLights(G.GL3D.scene);
  return log;
}
// practice on the Hangar Straight with the Rider camera, WebGL stubbed, the bike upright and steady
function rider(kmh = 100, lo = {}) {
  const g = load(lo); const { G } = g;
  const log = stubRenderer(G);
  G.UI.opts.train = 'off'; G.UI.launch('practice', {}); G.setCamMode('rider');
  const b = G.W.player, hs = G.T.corners.find(c => c.name === 'Hangar Straight');
  placeAt(G, b, hs.s + 100, 0); b.trainHold = false; b.v = kmh / 3.6; b.lean = 0; b.aLong = 0;
  G.CAM.init = false; G.updateCamera(1 / 60);
  return Object.assign(g, { b, log, ls: k => JSON.parse(g.env.ls.getItem(k)) });
}
const set = (G, k) => G.RIDER_SET.find(d => d.k === k);

test('riderOn, lowV, cam3D: Rider is drawn by the 3D world with its own values; Behind where Chase cannot be used', () => {
  const { G } = rider();
  assert.equal(G.CAM.mode, 'rider'); assert.equal(G.riderOn(), true); assert.equal(G.lowOn(), true); assert.equal(G.lowV(), G.RIDER_VAL);
  assert.equal(G.cam3D('rider'), true); assert.equal(G.cam3D('low'), true); assert.equal(G.cam3D('behind'), false);
  G.setCamMode('low'); assert.equal(G.lowV(), G.LOW_VAL); assert.equal(G.riderOn(), false);
  const n = load().G; n.setCamMode('rider'); assert.equal(n.CAM.mode, 'behind', 'no WebGL');
});
test('riderLoad, riderStore, riderSave, riderSet, riderReset: Rider keeps its values; an own camera made from it has its own', () => {
  const { G, ls } = rider();
  assert.deepEqual({ ...G.RIDER_DEF }, { fwd: 0, up: 0, side: 0, down: G.COCKPIT.down, fov: G.COCKPIT.fov, roll: 0, vib: 1.5, range: 600, haze: 40, zoom: 1, zs: 1, zFrom: 100, vv0: 150, vv1: 330, vs: 100 }, 'the eye and view of the file, horizon level (question 1)');
  near(G.COCKPIT.fov, 71.5, 0.05, 'the 50 mm viewport lens'); near(G.COCKPIT.down, 15.2, 0.05);
  assert.equal(G.riderSet(set(G, 'fwd'), 99, true), 20, 'clamped'); assert.equal(ls('sgp_cam_rider').fwd, 20); assert.equal(G.riderStore(), G.RIDER_MINE);
  G.riderSet(set(G, 'vv0'), 300, false); G.riderSet(set(G, 'vv1'), 200, false); assert.equal(G.RIDER_VAL.vv0, 190, 'vision speeds 10 apart');
  const o = G.ownSaveAs('rider', 'Low eye'); assert.equal(o.base, 'rider'); G.setCamMode(o.id);
  assert.equal(G.RIDER_CUR, o.id); assert.equal(G.riderStore(), o.values); G.riderSet(set(G, 'up'), -10, true);
  assert.equal(G.ownGet(o.id).values.up, -10); assert.equal(G.RIDER_MINE.up, 0, 'Rider keeps its own');
  G.riderReset(); assert.equal(G.RIDER_VAL.up, 0, 'back to saved'); assert.equal(G.riderSave(), true);
  assert.equal(G.riderLoad(null), G.RIDER_VAL); assert.equal(G.RIDER_CUR, null); G.riderReset(); assert.equal(G.RIDER_VAL.fwd, 0);
  const g2 = load({ storage: { sgp_cam_rider: { down: 22, fov: 'x', side: 99 } } }).G; assert.equal(g2.RIDER_VAL.down, 22); assert.equal(g2.RIDER_VAL.fov, g2.COCKPIT.fov); assert.equal(g2.RIDER_VAL.side, 20);
});
test('riderPoint, riderUnit: a bike-frame point in the Chase frame; a vector made 1 long', () => {
  const { G } = load(); const f = { O: [1, 2, 3], X: [1, 0, 0], Y: [0, 2, 0], Z: [0, 0, 1] };
  assert.deepEqual(G.riderPoint(f, [1, 1, 1]), [2, 4, 4]); assert.deepEqual(G.riderUnit([3, 0, 4]), [0.6, 0, 0.8]); assert.deepEqual(G.riderUnit([0, 0, 0]), [0, 0, 0]);
});
test('riderEye: at rest the eye is the file\'s, looking 15 deg down with the world\'s up; it rides with the bike', () => {
  const { G, b } = rider(0); const E = G.COCKPIT.eye, e = G.riderEye(b);
  near(e.eye[2], E[2], 1e-6, 'eye height'); near(Math.hypot(e.eye[0] - b.x, e.eye[1] + b.y), Math.hypot(E[0], E[1]), 1e-6, 'behind the centre');
  near(Math.asin(-e.dir[2]) / DEG, G.COCKPIT.down, 1e-6); near(e.up[2], 1, 1e-12);
  near(Math.atan2(-e.dir[1], e.dir[0]), b.h, 1e-6, 'along the heading');
  b.lean = 50 * DEG; const r = G.riderEye(b); b.lean = -50 * DEG; const l = G.riderEye(b);
  const hs = [E[2] * Math.cos(50 * DEG) + E[1] * Math.sin(50 * DEG), E[2] * Math.cos(50 * DEG) - E[1] * Math.sin(50 * DEG)]; // the file's eye is 1.5 cm left of the centre line
  near(Math.min(r.eye[2], l.eye[2]), Math.min(...hs), 0.005, 'lower in a corner'); near(Math.max(r.eye[2], l.eye[2]), Math.max(...hs), 0.005);
  const side = q => (q.eye[0] - b.x) * -Math.sin(b.h) + (q.eye[1] + b.y) * -Math.cos(b.h);
  near(side(r), -side(l), 0.04, 'to the inside, either way'); assert.ok(Math.abs(side(r)) > 0.8);
  near(Math.abs(r.up[0]) + Math.abs(r.up[1]), 0, 1e-12, 'roll 0: the horizon level'); near(r.up[2], 1, 1e-12); near(Math.asin(-r.dir[2]) / DEG, G.COCKPIT.down, 1e-6);
  G.RIDER_VAL.roll = 100; const t = G.riderEye(b); near(t.up[2], Math.cos(50 * DEG), 1e-6, 'roll 100 %: the world tilts with the bike');
  G.RIDER_VAL.roll = 0; b.lean = 0; G.RIDER_VAL.up = 10; near(G.riderEye(b).eye[2], E[2] + 0.1, 1e-6, 'Eye up'); G.RIDER_VAL.up = 0;
  G.RIDER_VAL.fwd = 10; near(Math.hypot(G.riderEye(b).eye[0] - b.x, G.riderEye(b).eye[1] + b.y), Math.abs(E[0] + 0.1), 0.02, 'Eye forward'); G.RIDER_VAL.fwd = 0;
  b.aLong = -12; assert.ok(G.riderEye(b).dir[2] < e.dir[2], 'braking: the nose dips, the view with it');
  b.crashed = true; b.crash = { rd: { x: b.x + 10, y: b.y } }; G.LOW.eye = [b.x, -b.y, 1]; const c = G.riderEye(b);
  assert.deepEqual(c.eye, [b.x, -b.y, 1], 'the camera stays'); near(c.dir[0], 10, 1e-9, 'and watches the rider');
});
test('riderFov: the field of view across the screen as the camera\'s up and down, through Zoom', () => {
  const { G } = rider(); const v = 2 * Math.atan(Math.tan(71.5 * DEG / 2) / (G.VW / G.VH)) / DEG;
  near(G.riderFov(71.5), v, 1e-9); G.RIDER_VAL.zoom = 2; assert.ok(G.riderFov(71.5) < v * 0.6, 'zoomed in');
});
test('riderGeometry, riderTexture, riderPaintMaterial: the cockpit decoded; textures wait for their image; paint to team colours', () => {
  const { G } = load(); const C = G.COCKPIT;
  for (const role of ['yoke', 'bodyA', 'bodyB', 'screen', 'dash']) {
    const g = G.riderGeometry(C[role]), n = g.attributes.position.count;
    assert.equal(g.attributes.normal.count, n); assert.equal(g.attributes.uv.count, n); assert.ok(g.index.count % 3 === 0 && g.index.count > 0, role);
    assert.equal(g.attributes.normal.normalized, true);
  }
  const y = G.riderGeometry(C.yoke); assert.ok(y.index.count / 3 > 20000, 'the yoke at full detail');
  const p = y.attributes.position.array; let z1 = -9; for (let i = 2; i < p.length; i += 3) { z1 = Math.max(z1, p[i]); } assert.ok(z1 < C.eye[2] && z1 > 0.8, 'the bars below the eye');
  const t = G.riderTexture(C.yoke.tex); assert.equal(t.image.width, 1, 'a placeholder until the image loads');
  const m = G.riderPaintMaterial(t), sh = { uniforms: {}, fragmentShader: 'void main() {\n#include <map_fragment>\n}' }; m.onBeforeCompile(sh);
  assert.equal(sh.uniforms.c1, m.userData.paint.c1); assert.match(sh.fragmentShader, /uniform vec3 c1;/); assert.match(sh.fragmentShader, /c1 \* min/);
});
test('riderInit, riderPaint: five cockpit meshes; the tank and shell take the player\'s team colours', () => {
  const { G } = load(); const R = G.riderInit();
  assert.equal(R.meshes.length, 5); assert.equal(G.riderInit(), R, 'built once'); assert.equal(R.meshes.at(-1).material, R.mats.screen);
  assert.equal(R.mats.screen.transparent, true); near(R.mats.screen.opacity, 0.2, 1e-9); assert.equal(R.mats.screen.depthWrite, false);
  assert.equal(G.riderPaint(2), true); assert.equal(R.mats.bodyA.userData.paint.c1.value.getHexString(), new G.THREE.Color(G.TEAMS[2].c1).getHexString());
  assert.equal(G.riderPaint(2), false, 'unchanged'); assert.equal(R.mats.bodyB.userData.paint, undefined, 'frame and engine as they are');
});
test('riderDashInit, riderRpmLights, riderRpmColour, riderDashDraw: gear, speed and 12 rpm lights, 10 times a second at most', () => {
  const { G, b } = rider(); const D = G.riderDashInit();
  assert.equal(D.c.width, 256); assert.equal(G.riderDashInit(), D);
  assert.equal(G.riderRpmLights(8000), 0); assert.equal(G.riderRpmLights(G.PHYS.redline), 12); assert.equal(G.riderRpmLights(0), 0);
  assert.equal(G.riderRpmColour(0), '#2bd14a'); assert.equal(G.riderRpmColour(11), '#ff3326');
  b.gear = 3; b.v = 200 / 3.6; b.rpm = 12000; D.at = -1; D.key = '';
  assert.equal(G.riderDashDraw(b, 1000), true); assert.ok(D.g.calls.some(k => k[0] === 'fillText' && k[1] === '3')); assert.ok(D.g.calls.some(k => k[0] === 'fillText' && k[1] === '200'));
  assert.equal(G.riderDashDraw(b, 1050), false, 'within a tenth of a second'); assert.equal(G.riderDashDraw(b, 1200), false, 'nothing changed');
  b.gear = 0; assert.equal(G.riderDashDraw(b, 1400), true); assert.ok(D.g.calls.some(k => k[0] === 'fillText' && k[1] === 'N'));
});
test('riderCockpit, riderNearDepth, lowDraw: the cockpit first (the world behind it skipped), the world without the player\'s bike, the screen glass last; none while down', () => {
  const { G, b, log } = rider(200); log.length = 0;
  assert.equal(G.lowDraw([b]), true);
  const name = new Map([[G.RIDER.scene, 'cockpit'], [G.LOW.scene, 'ground'], [G.WALLS3D.scene, 'scenery'], [G.GL3D.scene, 'bikes'], [G.RIDER.glass, 'glass']]);
  const seq = log.filter(k => k[0] === 'render').map(k => name.get(k[1]) || '?');
  assert.deepEqual(seq, ['cockpit', 'ground', 'scenery', 'glass'], 'no bikes pass: the player\'s bike is not drawn');
  assert.equal(G.LOW.base.material.depthTest, true, 'the ground tests depth in Rider'); assert.equal(G.LOW.base.material.depthWrite, false);
  const cam = log.find(k => k[1] === G.RIDER.scene)[2]; near(cam.near, 0.02, 1e-9, 'its own near plane'); near(cam.fov, G.LOW.cam.fov, 1e-9);
  const m = G.RIDER.meshes[0].matrixWorld.elements; near(m[12], b.x, 0.01); near(m[13], -b.y, 0.01, 'on the bike');
  const sh = { fragmentShader: 'void main() {\n  gl_FragColor = vec4(1.0);\n}\n' }; G.RIDER.mats.yoke.onBeforeCompile(sh);
  assert.match(sh.fragmentShader, /gl_FragDepth = gl_FragCoord\.z \* 0\.001;\n}$/, 'drawn at a thousandth of its depth'); assert.equal(G.RIDER.mats.yoke.customProgramCacheKey(), 'riderNear');
  const p = { fragmentShader: 'void main() {\n#include <map_fragment>\n}', uniforms: {} }; G.RIDER.mats.bodyA.onBeforeCompile(p);
  assert.match(p.fragmentShader, /c1 \* min/); assert.match(p.fragmentShader, /gl_FragDepth/, 'the paint kept'); assert.equal(G.RIDER.mats.bodyA.customProgramCacheKey(), 'riderNearPaint');
  G.setCamMode('low'); log.length = 0; G.lowDraw([b]); assert.equal(G.LOW.base.material.depthTest, false, 'Chase as before');
  log.length = 0; b.crashed = true; b.crash = { rd: { x: b.x, y: b.y } }; assert.equal(G.riderCockpit(G.GL3D.renderer, b, G.LOW.cam), false);
  assert.equal(log.length, 0);
});
test('camEdKind, camEdStep, camEdLines: Camera edit moves the eye, the look and the view in Rider', () => {
  const { G } = rider(); G.camEdOpen();
  assert.equal(G.camEdKind(), 'rider'); assert.equal(G.camEdStep('KeyW', 1), 1, 'W: eye forward 1 cm'); assert.equal(G.camEdStep('KeyR', 1), 1);
  assert.equal(G.camEdStep('KeyD', 1), 1, 'D: to the right'); near(G.camEdStep('KeyY', 1), G.COCKPIT.down + 0.5, 1e-9, 'Y: look down');
  const L = G.camEdLines(); assert.equal(L[0], 'CAMERA EDIT · Rider'); assert.equal(L[1], 'W S  eye forward, back  1 cm'); assert.match(L.join('\n'), /Y H {2}look down/);
  assert.equal(G.camEdAhead(), 600 * 0.4); assert.equal(G.camEdLimit(), 'view distance');
});
test('UI.camRows, UI.camIn: Rider\'s own sliders in the pause menu, Reset back to the file\'s view', () => {
  const { G, env } = rider(); G.W.paused = true; G.UI.camIn(true); const $ = id => env.doc.getElementById(id);
  assert.equal($('camTitle').textContent, 'Camera tuning (Rider)'); assert.ok($('camrider_fov')); assert.ok($('camrider_roll')); assert.equal($('cam_a'), null);
  const rg = $('camrider_down'); rg.value = '20'; rg.fire('input'); assert.equal(G.RIDER_VAL.down, 20);
  $('camReset').click(); near(G.RIDER_VAL.down, G.COCKPIT.down, 1e-9); assert.equal(G.UI.camRows('rider').length, G.RIDER_SET.length);
});
test('camCode, camParse: a Rider camera can be copied and pasted', () => {
  const { G } = rider(); G.RIDER_VAL.down = 18;
  const c = G.camParse(G.camCode('rider')); assert.equal(c.base, 'rider'); assert.equal(c.values.down, 18); assert.equal(c.values.roll, 0);
});
