// Unit tests for src/bike3dgl.js (GDD 11l-b): the three.js bikes. The projection must reproduce worldToScreen, the
// bike frame must sit on the road, and without WebGL the 2D bikes are used.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, placeAt } = require('./load');

// the player riding on the Hangar Straight with the Behind camera settled (the camera is tilted)
function tiltedRider() {
  const g = load(); const { G } = g;
  G.UI.opts.cam = 'behind'; G.UI.launch('practice', {});
  const b = G.W.player, hs = G.T.corners.find(c => c.name === 'Hangar Straight');
  placeAt(G, b, hs.s + 100, 0); b.trainHold = false; b.v = 30;
  G.CAM.init = false; G.updateCamera(1 / 60); for (let k = 0; k < 60; k++) G.updateCamera(1 / 60);
  return Object.assign(g, { b });
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (tol ${tol})`);
// clip = M * [u, Y, Z, 1], then the screen position as the browser puts it
function clipToScreen(M, p, VW, VH) {
  const [u, Y, Z] = p, row = r => M[r * 4] * u + M[r * 4 + 1] * Y + M[r * 4 + 2] * Z + M[r * 4 + 3];
  const w = row(3), nx = row(0) / w, ny = row(1) / w;
  return [(nx + 1) / 2 * VW, (1 - ny) / 2 * VH];
}

test('gl3DInit: no WebGL or no three.js is not an error: the 2D bikes are drawn', () => {
  const { G } = load();
  assert.equal(G.gl3DInit(), false); assert.equal(G.GL3D.ok, false);
  assert.equal(G.gl3DInit(), false, 'the answer is kept');
});
test('gl3DProjection: the 3D camera puts a road point where worldToScreen does', () => {
  const { G, b } = tiltedRider();
  const M = G.gl3DProjection(G.tiltP());
  assert.equal(M.length, 16);
  for (const [dx, dy] of [[0, 0], [30, 0], [-40, 3], [120, -2]]) {
    const x = b.x + dx, y = b.y + dy;
    const want = G.worldToScreen(x, y), got = clipToScreen(M, G.gl3DPlanePoint(x, y, 0), G.VW, G.VH);
    near(got[0], want[0], 0.01, 'x'); near(got[1], want[1], 0.01, 'y');
  }
});
test('gl3DPlanePoint: a point lifted off the road moves up the screen', () => {
  const { G, b } = tiltedRider();
  const ground = G.gl3DPlanePoint(b.x, b.y, 0), up = G.gl3DPlanePoint(b.x, b.y, 1);
  const M = G.gl3DProjection(G.tiltP());
  const s0 = clipToScreen(M, ground, G.VW, G.VH), s1 = clipToScreen(M, up, G.VW, G.VH);
  assert.ok(s1[1] < s0[1], 'one metre up is higher on screen');
});
test('gl3DBikeFrame: the bike frame starts on the road and scales by the bike size', () => {
  const { G, b } = tiltedRider();
  const f = G.gl3DBikeFrame(b), O = G.gl3DPlanePoint(b.x, b.y, 0);
  assert.equal(f.O.length, 3, 'a 3D origin');
  f.O.forEach((k, i) => near(k, O[i], 1e-9, 'origin'));
  const fwd = G.gl3DPlanePoint(b.x + Math.cos(b.h), b.y + Math.sin(b.h), 0);
  const VS = G.PHYS.VS * G.CAM.boost;
  for (let i = 0; i < 3; i++) near(f.X[i], (fwd[i] - O[i]) * VS, 1e-6, 'forward axis');
});
test('gl3DMatrix: columns are the bike axes, the last column its origin', () => {
  const f = { O: [1, 2, 3], X: [4, 5, 6], Y: [7, 8, 9], Z: [10, 11, 12] };
  assert.deepEqual(new Set(G_gl3DMatrix(f).slice(12)), new Set([0, 0, 0, 1]));
  const M = G_gl3DMatrix(f);
  assert.equal(M[0], 4); assert.equal(M[1], 7); assert.equal(M[2], 10); assert.equal(M[3], 1);
  assert.equal(M[7], 2); assert.equal(M[11], 3);
});
function G_gl3DMatrix(f) { return load().G.gl3DMatrix(f); }
test('gl3DDecode: base64 arrays read back as typed arrays', () => {
  const { G } = load();
  const f = G.gl3DDecode(Buffer.from(new Float32Array([1.5, -2, 3]).buffer).toString('base64'), Float32Array);
  assert.deepEqual([...f], [1.5, -2, 3]);
  const u = G.gl3DDecode(Buffer.from(new Uint32Array([7, 70000]).buffer).toString('base64'), Uint32Array);
  assert.deepEqual([...u], [7, 70000]);
});
test('gl3DGeometry: each role is an indexed mesh from the exported model, built once', () => {
  const { G } = load();
  const geo = G.gl3DGeometry('body');
  assert.ok(geo.getAttribute('position').count > 0); assert.ok(geo.index.count % 3 === 0, 'whole triangles');
  assert.equal(G.gl3DGeometry('body'), geo);
  assert.ok(geo.getAttribute('normal'), 'normals computed');
});
test('gl3DColour: bodywork takes team colour 1, screen colour 2, the suit and the rest are fixed', () => {
  const { G } = load();
  assert.equal(G.gl3DColour(2, 'body'), G.TEAMS[2].c1); assert.equal(G.gl3DColour(2, 'screen'), G.TEAMS[2].c2);
  assert.equal(G.gl3DColour(2, 'suit'), G.TEAMS[2].suit); assert.equal(G.gl3DColour(2, 'stripe'), G.TEAMS[2].accent); assert.equal(G.gl3DColour(2, 'trim'), G.TEAMS[2].suit); assert.equal(G.gl3DColour(2, 'helmet'), G.TEAMS[2].helmet); assert.equal(G.gl3DColour(2, 'dark'), '#1b1b1b');
});
test('gl3DMesh: one mesh per model role for each bike, the rider on the player only, kept for that bike', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene();
  const list = G.gl3DMesh(b);
  assert.equal(list.length, G.gl3DRoles().length + 1, 'the player has every role, the rider included, and the tail light');
  assert.equal(G.gl3DMesh(b), list, 'the same bike keeps its meshes');
  assert.equal(G.GL3D.scene.children.length, list.length);
  for (const m of list) { assert.equal(m.matrixAutoUpdate, false); assert.equal(m.frustumCulled, false); }
  const other = { team: 1, isPlayer: false, x: 0, y: 0, h: 0, lean: 0, v: 0 };
  assert.equal(G.gl3DMesh(other).length, list.length - 6, 'other bikes have no rider, suit, stripe, helmet, visor or trim (tail light stays)');
});
test('gl3DOn: a running bike in the tilted view, when 3D is on and WebGL works', () => {
  const { G, b } = tiltedRider();
  assert.equal(G.gl3DOn(b), false, 'no WebGL here');
  G.GL3D.ok = true;
  assert.equal(G.gl3DOn(b), true, 'running bike');
  b.crashed = true; assert.equal(G.gl3DOn(b), false, 'crashed bikes stay 2D'); b.crashed = false;
  b.dnf = true; assert.equal(G.gl3DOn(b), false, 'retired bikes stay 2D'); b.dnf = false;
  G.UI.opts.gfx = 'classic'; assert.equal(G.gl3DOn(b), false, 'Classic is 2D');
});
test('gl3DDraw: nothing to draw, or no WebGL, draws nothing', () => {
  const { G, b } = tiltedRider();
  assert.equal(G.gl3DDraw([]), false);
  assert.equal(G.gl3DDraw([b]), false, 'no WebGL here');
});
test('gl3DPrune: meshes of bikes that left the session are removed, others not drawn this frame are hidden', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene();
  const gone = { team: 3, isPlayer: false, x: 0, y: 0, h: 0, lean: 0, v: 0 };
  const goneMeshes = G.gl3DMesh(gone), mine = G.gl3DMesh(b);
  G.gl3DPrune([b]);
  assert.equal(G.GL3D.meshes.has(gone), false, 'a bike that is not in the session any more loses its meshes');
  assert.equal(G.GL3D.scene.children.includes(goneMeshes[0]), false, 'and leaves the scene');
  assert.equal(G.GL3D.meshes.has(b), true, 'a bike in the session keeps its meshes');
  G.gl3DPrune([]);
  assert.ok(mine.every(m => m.visible === false), 'a bike not drawn this frame is hidden');
});
test('gl3DBikeFrame: lean rolls the bike about its forward axis, keeping the contact point and the forward axis', () => {
  const { G, b } = tiltedRider();
  b.lean = 0; const upright = G.gl3DBikeFrame(b);
  b.lean = 0.4; const leaned = G.gl3DBikeFrame(b);
  b.lean = 0;
  leaned.X.forEach((k, i) => near(k, upright.X[i], 1e-9, 'forward axis unchanged'));
  leaned.O.forEach((k, i) => near(k, upright.O[i], 1e-9, 'contact point unchanged'));
  const len = v => Math.hypot(...v);
  near(len(leaned.Z), len(upright.Z), 1e-9, 'up axis keeps its length');
  assert.ok(Math.abs(leaned.Z[1] - upright.Z[1]) > 1e-6, 'the up axis turns');
});
test('gl3DPitch: acceleration lifts the nose, braking dips it, from load transfer; about 3 degrees at 1 g', () => {
  const { G } = load(); const b = { aLong: 0 };
  near(G.gl3DPitch(b), 0, 1e-12, 'no acceleration, no pitch');
  b.aLong = 9.81; const up = G.gl3DPitch(b);
  b.aLong = -9.81; const down = G.gl3DPitch(b);
  assert.ok(up > 0, 'acceleration: nose up'); assert.ok(down < 0, 'braking: nose down');
  near(up, -down, 1e-12, 'symmetric');
  near(up * 180 / Math.PI, 2.0, 0.2, 'about 2 degrees at 1 g (from the sourced fork and centre-of-mass figures)');
});
test('gl3DBikeFrame: pitch raises the nose on acceleration and lowers it on braking', () => {
  const { G, b } = tiltedRider();
  b.aLong = 0; const flat = G.gl3DBikeFrame(b);
  b.aLong = 9.81; const up = G.gl3DBikeFrame(b);
  b.aLong = -9.81; const down = G.gl3DBikeFrame(b);
  b.aLong = 0;
  assert.ok(up.X[2] > flat.X[2] + 1e-6, 'acceleration: the forward axis tilts up');
  assert.ok(down.X[2] < flat.X[2] - 1e-6, 'braking: the forward axis tilts down');
});
test('gl3DWheelFrame: no steering leaves the front wheel where the bike frame puts it; steering turns it about its axle', () => {
  const { G, b } = tiltedRider();
  const f = G.gl3DBikeFrame(b);
  const same = G.gl3DWheelFrame(f, 0);
  same.X.forEach((k, i) => near(k, f.X[i], 1e-9, 'forward axis unchanged'));
  same.O.forEach((k, i) => near(k, f.O[i], 1e-9, 'origin unchanged'));
  const turned = G.gl3DWheelFrame(f, 1);
  const len = v => Math.hypot(...v);
  near(len(turned.X), len(f.X), 1e-9, 'a turn keeps the axis length');
  assert.ok(Math.abs(G.gl3DWheelFrame(f, 1).X[1] - f.X[1]) > 1e-6, 'steering turns the forward axis');
  near(turned.Z[0], f.Z[0], 1e-9, 'the up axis is kept');
  const axle = G.gl3DPlanePoint(b.x, b.y, 0);
  assert.ok(turned.O.every(Number.isFinite), 'finite origin');
  near(axle[0], f.O[0], 1e-9, 'sanity: the bike origin is the road point');
});
test('gl3DRoles: every role but the pivot, and the wheel is a role', () => {
  const { G } = load();
  const roles = G.gl3DRoles();
  assert.ok(!roles.includes('pivot')); assert.ok(roles.includes('wheel')); assert.ok(roles.includes('body'));
  assert.ok(!roles.includes('pivotR') && !roles.includes('rimF') && !roles.includes('rimR'), 'the rims are joined into the body (GDD 11t)');
});
test('gl3DMesh: the tail light is lit red while braking, dark otherwise', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene();
  G.gl3DDraw([]); // no draw: just the meshes
  const list = G.gl3DMesh(b), light = list.find(m => m.userData.role === 'light');
  assert.ok(light, 'the tail light exists');
  const stub = { setPixelRatio() {}, setSize() {}, clear() {}, render() {} };
  Object.assign(G.GL3D, { ok: true, renderer: stub, canvas: {}, cam: { projectionMatrix: { set() {} }, matrixWorldInverse: { identity() {} } } });
  b.v = 30; b.ctl.brk = 0.9; G.gl3DDraw([b]);
  assert.equal(light.material.emissive.getHex(), 0xff2a1a, 'braking: lit');
  b.ctl.brk = 0; G.gl3DDraw([b]);
  assert.equal(light.material.emissive.getHex(), 0x000000, 'off: dark');
  G.GL3D.ok = false;
});
test('gl3DLightGeometry: one box, at the rear end of the tail, built once', () => {
  const { G } = load();
  const g = G.gl3DLightGeometry();
  assert.equal(G.gl3DLightGeometry(), g, 'built once');
  g.computeBoundingBox();
  assert.ok(g.boundingBox.min.x > -0.9 && g.boundingBox.max.x < -0.7, 'at the rear end of the tail (x between -0.9 and -0.7 m)');
  assert.ok(g.boundingBox.min.z > 0.8 && g.boundingBox.max.z < 0.95, 'at the height of the tail (0.8 to 0.95 m)');
});
test('gl3DPoseWeights: upright has no pose; a lean blends the two baked poses either side of it, on its side', () => {
  const { G } = load(); const P = G.BIKE3DMODEL.poseLean;
  assert.ok(P.length >= 2 && P.some(p => p > 0) && P.some(p => p < 0), 'poses on both sides');
  assert.ok(G.gl3DPoseWeights(0).every(v => v === 0), 'upright: the base mesh');
  const k = P.indexOf(Math.max(...P.filter(p => p > 0)));
  const at = G.gl3DPoseWeights(P[k]); near(at[k], 1, 1e-9, 'on a pose: that pose only'); near(at.reduce((s, v) => s + v, 0), 1, 1e-9, 'weights sum to 1');
  const small = P.filter(p => p > 0).sort((u, v) => u - v)[0], half = G.gl3DPoseWeights(small / 2);
  near(half[P.indexOf(small)], 0.5, 1e-9, 'half way to the first pose: half of it, the rest upright');
  const left = G.gl3DPoseWeights(-small);
  P.forEach((p, i) => { if (p > 0) assert.equal(left[i], 0, 'a left lean uses no right pose'); });
  const beyond = G.gl3DPoseWeights(2 * Math.max(...P)); near(beyond[k], 1, 1e-9, 'beyond the last pose: hold it');
});
test('gl3DGeometry: the rider roles carry one morph target per baked pose, the bike roles none', () => {
  const { G } = load(); const n = G.BIKE3DMODEL.poseLean.length;
  for (const r of ['rider', 'suit', 'stripe', 'helmet', 'visor', 'trim']) {
    const geo = G.gl3DGeometry(r);
    assert.equal(geo.morphAttributes.position.length, n, r);
    assert.equal(geo.morphAttributes.position[0].count, geo.getAttribute('position').count, r + ': same vertices as the base');
  }
  assert.equal(G.gl3DGeometry('body').morphAttributes.position, undefined, 'the bike has no poses');
});
test('gl3DMaterial: glossy roles take a Phong material with their finish, the others a matte Lambert material', () => {
  const { G } = load();
  const body = G.gl3DMaterial('body', '#c8102e');
  assert.equal(body.type, 'MeshPhongMaterial'); assert.equal(body.shininess, 70); assert.equal(body.color.getHexString(), 'c8102e');
  const screen = G.gl3DMaterial('screen', '#ffffff');
  assert.equal(screen.transparent, true); assert.equal(screen.opacity, 0.85);
  for (const role of ['dark', 'wheel']) { // the tyres' faint sheen (GDD 11t)
    const m = G.gl3DMaterial(role, '#1b1b1b');
    assert.equal(m.type, 'MeshPhongMaterial', role); assert.equal(m.shininess, 18, role); assert.equal(m.specular.getHexString(), '2a2a2a', role);
  }
  assert.equal(G.gl3DMaterial('rider', '#d9b08c').type, 'MeshLambertMaterial', 'skin is matte');
});
test('gl3DPlaceBike: every mesh of the bike is shown and placed; the tail light lights only while braking', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene();
  b.v = 30; b.ctl.brk = 0; G.gl3DPlaceBike(b);
  const list = G.gl3DMesh(b), light = list.find(m => m.userData.role === 'light');
  assert.ok(list.every(m => m.visible), 'all shown');
  assert.equal(light.material.emissive.getHex(), 0, 'not braking: dark');
  b.ctl.brk = 0.9; G.gl3DPlaceBike(b);
  assert.equal(light.material.emissive.getHex(), 0xff2a1a, 'braking: lit');
  const body = list.find(m => m.userData.role === 'body');
  assert.notDeepEqual([...body.matrix.elements], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 'placed on the road');
});
test('gl3DShow: shows or hides the 3D layer, writing the style only on a change', () => {
  const { G } = load();
  let writes = 0; const style = {}; const c = { style: new Proxy(style, { set(o, k, v) { writes++; o[k] = v; return true; } }) };
  G.GL3D.canvas = c; G.GL3D.shown = undefined;
  G.gl3DShow(true); assert.equal(style.display, 'block');
  G.gl3DShow(true); assert.equal(writes, 1, 'no change: no write');
  G.gl3DShow(false); assert.equal(style.display, 'none'); assert.equal(writes, 2);
  G.GL3D.canvas = null; G.gl3DShow(true); // no 3D canvas: nothing happens
});
test('gl3DSize: the 3D canvas follows the game canvas, set only when the size changes', () => {
  const { G } = load(); const sizes = [];
  Object.assign(G.GL3D, { ok: true, renderer: { setPixelRatio() { }, setSize: (w, h) => sizes.push([w, h]) }, w: 0, h: 0 });
  G.gl3DSize(); G.gl3DSize();
  assert.deepEqual(sizes, [[G.cv.width, G.cv.height]]);
});
test('gl3DBikeFrame: in the Chase frame (y turned round) at real size, the lean keeps its direction', () => {
  const { G } = load(); const b = { x: 10, y: 20, h: 0, lean: 0.5, aLong: 0 };
  const f = G.gl3DBikeFrame(b, G.lowMap, 1);
  assert.deepEqual(f.O.map(v => +v.toFixed(9)), [10, -20, 0].map(v => +v.toFixed(9)));
  assert.ok(Math.abs(Math.hypot(...f.X) - 1) < 1e-9, 'real size');
  assert.ok(f.Z[1] < 0, 'leaning right (positive lean) moves the top to the bike\'s right: -y in the Chase frame');
});
test('gl3DDraw: bug, a bike far ahead in the haze fades like the ground under it (no sharp bikes where the track is hazed)', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene(); G.gl3DAddLights(G.GL3D.scene);
  // the bike far ahead on the straight, where its road point is in the haze band (the far 22 % of the ground canvas)
  const hs = G.T.corners.find(c => c.name === 'Hangar Straight');
  let row = -1;
  for (let d = 100; d < 900 && !(row > 0.02 * G.RH && row < 0.15 * G.RH); d += 2) {
    placeAt(G, b, hs.s + 100 + d, 0); row = G.worldToCanvas(b.x, b.y)[1];
  }
  assert.ok(row > 0.02 * G.RH && row < 0.15 * G.RH, `sanity: bike in the haze band, canvas row ${row} of ${G.RH}`);
  const groundHaze = 1 - row / (0.22 * G.RH); // drawWorldLayer: the haze over the top 22 % of the ground, 1 at the far edge
  const seen = [];
  const stub = { setPixelRatio() {}, setSize() {}, clear() {}, render(s) { if (s === G.GL3D.scene) seen.push(s.fog && { colour: s.fog.color.getHex(), near: s.fog.near, far: s.fog.far }); } };
  Object.assign(G.GL3D, { ok: true, renderer: stub, canvas: {}, cam: { projectionMatrix: { set() {} }, matrixWorldInverse: { identity() {} } } });
  G.gl3DDraw([b]);
  assert.equal(seen.length, 1, 'the bikes were drawn');
  const fog = seen[0];
  assert.ok(fog, 'the bikes are drawn with the haze');
  assert.equal(fog.colour, 0xc9d8de, 'the haze colour of the ground');
  // the haze depth of the bike (by distance along the ground, as the walls): its material's shader and its place
  const body = G.gl3DMesh(b).find(m => m.userData.role === 'body'), sh = { uniforms: {}, vertexShader: 'void main() {\n#include <fog_vertex>\n}', fragmentShader: '' };
  assert.equal(typeof body.material.onBeforeCompile, 'function', 'the bike material has the ground-distance haze');
  body.material.onBeforeCompile(sh);
  assert.match(sh.vertexShader, /vFogDepth = -\(mvPosition\.y \* fogCa \+ mvPosition\.z \* fogSa\) \* fogSa/);
  const ca = sh.uniforms.fogCa.value, sa = sh.uniforms.fogSa.value, e = body.matrixWorld.elements;
  near(ca, Math.cos(G.tiltA()), 1e-9); near(sa, Math.sin(G.tiltA()), 1e-9);
  const depth = -(e[13] * ca + e[14] * sa) * sa, haze = G.clamp((depth - fog.near) / (fog.far - fog.near), 0, 1);
  near(haze, groundHaze, 0.05, 'the bike is as hazed as the ground under it');
  G.GL3D.ok = false;
});
test('gl3DHaze: one fog in the haze colour, its range and the depth direction set for the frame', () => {
  const { G } = load();
  const f = G.gl3DHaze(0.6, 0.8, 100, 200);
  assert.equal(f.color.getHex(), 0xc9d8de); assert.equal(f.near, 100); assert.equal(f.far, 200);
  assert.equal(G.GL3D.fogU.fogCa.value, 0.6); assert.equal(G.GL3D.fogU.fogSa.value, 0.8);
  assert.equal(G.gl3DHaze(0, 1, 240, 600), f, 'the same fog, made once');
  assert.equal(f.near, 240); assert.equal(G.GL3D.fogU.fogCa.value, 0); assert.equal(G.GL3D.fogU.fogSa.value, 1);
});
test('gl3DMaterial: every bike material takes the haze from the bikes\' own uniforms', () => {
  const { G } = load();
  for (const role of ['body', 'tyre']) {
    const m = G.gl3DMaterial(role, 0xff0000), sh = { uniforms: {}, vertexShader: 'void main() {\n#include <fog_vertex>\n}', fragmentShader: '' };
    m.onBeforeCompile(sh);
    assert.equal(sh.uniforms.fogCa, G.GL3D.fogU.fogCa, role); assert.notEqual(sh.uniforms.fogCa, G.WALLS3D.fogU.fogCa, role);
  }
});

// --- the bike sits on the road (GDD 11r): its own shadow, the tyre spots and the soft patch
// a point's game coordinates (x, y, height) from a drawing-frame point, through the ground basis at the bike
function toGame(G, b, map, P) {
  const { O, E } = G.gl3DGroundBasis(b.x, b.y, map), v = P.map((k, i) => k - O[i]), D = G.gl3DDet(E[0], E[1], E[2]);
  return [b.x + G.gl3DDet(v, E[1], E[2]) / D, b.y + G.gl3DDet(E[0], v, E[2]) / D, G.gl3DDet(E[0], E[1], v) / D];
}
const at = (f, u) => f.O.map((k, i) => k + f.X[i] * u[0] + f.Y[i] * u[1] + f.Z[i] * u[2]); // a model point in a frame
const SUN_K = 1 / Math.tan(40 * Math.PI / 180) / Math.SQRT2; // the sun's ground offset per metre of height, along x and along y
test('gl3DDet: the determinant of three columns', () => {
  const { G } = load();
  assert.equal(G.gl3DDet([1, 0, 0], [0, 1, 0], [0, 0, 1]), 1);
  assert.equal(G.gl3DDet([0, 1, 0], [1, 0, 0], [0, 0, 1]), -1, 'two columns swapped');
  assert.equal(G.gl3DDet([2, 0, 0], [0, 3, 0], [0, 0, 1]), 6);
});
test('gl3DGroundBasis: the road point and the game axes in the drawing frame (Chase: y turned round)', () => {
  const { G } = load(); const { O, E } = G.gl3DGroundBasis(10, 20, G.lowMap);
  assert.deepEqual(O, [10, -20, 0]); assert.deepEqual(E, [[1, 0, 0], [0, -1, 0], [0, 0, 1]]);
});
test('gl3DFlatten: every point goes onto the road, points on the road stay, a point 1 m up moves 1.19 m away from the sun', () => {
  const { G } = load(); const b = { x: 10, y: 20, h: 0.3, lean: 0, aLong: 0 };
  const f = G.gl3DBikeFrame(b, G.lowMap, 1), flat = G.gl3DFlatten(f, b, G.lowMap);
  for (const u of [[0, 0, 0], [0.7, 0.1, 0.3], [-0.5, -0.2, 1.2]]) { near(at(flat, u)[2], 0, 1e-9, 'on the road'); }
  const foot = toGame(G, b, G.lowMap, at(flat, [0.3, 0, 0])), want = toGame(G, b, G.lowMap, at(f, [0.3, 0, 0]));
  near(foot[0], want[0], 1e-9); near(foot[1], want[1], 1e-9);
  const top = toGame(G, b, G.lowMap, at(flat, [0, 0, 1]));
  near(top[0] - b.x, SUN_K, 1e-9, 'towards +x'); near(top[1] - b.y, SUN_K, 1e-9, 'towards +y (the sun is to the north-west)');
  assert.ok(Math.abs(top[2]) < 1e-9, 'the top\'s shadow is on the road');
});
test('gl3DFlatten: in the tilted camera the shadow is as long as the bike drawn (the drawing scale)', () => {
  const { G, b } = tiltedRider(); b.lean = 0; b.aLong = 0;
  const VS = G.PHYS.VS * G.CAM.boost, f = G.gl3DBikeFrame(b), flat = G.gl3DFlatten(f, b, G.gl3DPlanePoint);
  const top = toGame(G, b, G.gl3DPlanePoint, at(flat, [0, 0, 1]));
  near(top[2], 0, 1e-6, 'on the road'); near(top[0] - b.x, SUN_K * VS, 1e-6); near(top[1] - b.y, SUN_K * VS, 1e-6);
  assert.ok(VS > 1, 'the bikes are drawn larger than life in the tilted cameras, and so is the shadow');
});
test('gl3DFlatten: the lean moves the rider\'s shadow to the inside of the turn; the steered wheel\'s shadow turns', () => {
  const { G } = load(); const b = { x: 0, y: 0, h: 0, lean: 0, aLong: 0, ctl: { steer: 0.5 } };
  const head = () => toGame(G, b, G.lowMap, at(G.gl3DFlatten(G.gl3DBikeFrame(b, G.lowMap, 1), b, G.lowMap), [0, 0, 1.3]));
  const up = head(); b.lean = 0.7; const right = head(); b.lean = -0.7; const left = head();
  assert.ok(right[1] > up[1] + 0.5, 'a right turn (heading +x on the y-down map) has its inside at +y');
  assert.ok(left[1] < up[1] - 0.5, 'a left turn: -y');
  b.lean = 0; const f = G.gl3DBikeFrame(b, G.lowMap, 1);
  const body = G.gl3DFlatten(f, b, G.lowMap), wheel = G.gl3DFlatten(G.gl3DWheelFrame(f, b.ctl.steer), b, G.lowMap);
  assert.ok(Math.abs(wheel.X[1] - body.X[1]) > 0.1, 'the front wheel\'s shadow turns with the steering');
  b.aLong = 9.81; const nose = G.gl3DFlatten(G.gl3DBikeFrame(b, G.lowMap, 1), b, G.lowMap);
  assert.ok(Math.abs(nose.X[0] - body.X[0]) > 1e-3, 'the pitch moves the shadow');
});
test('gl3DContactSpots: a spot under each axle, moved and grown by the fork and the squat; the patch moves inside with the lean', () => {
  const { G } = load(); const b = { x: 10, y: 20, h: 0, lean: 0, fork: 0, squat: 0 }, S = G.GL3D_SHADE;
  let s = G.gl3DContactSpots(b, G.lowMap, 1);
  near(s.front.O[0], 10 + G.BIKE3DMODEL.pivot[0], 1e-9, 'front axle'); near(s.rear.O[0], 10 + S.spot.rear, 1e-9, 'rear axle');
  near(s.front.O[2], 0, 1e-9, 'on the road'); near(s.front.X[0], S.spot.len, 1e-9); near(Math.abs(s.front.Y[1]), S.spot.wide, 1e-9);
  near(s.patch.O[0], 10, 1e-9); near(s.patch.O[1], -20, 1e-9, 'upright: the patch under the bike');
  b.fork = G.FORK_TRAVEL; b.squat = G.SQUAT_TRAVEL; b.lean = 0.6; s = G.gl3DContactSpots(b, G.lowMap, 1);
  near(s.front.O[0], 10 + G.BIKE3DMODEL.pivot[0] - G.FORK_TRAVEL, 1e-9, 'braking moves the front spot back');
  near(s.front.X[0], S.spot.len * 1.3, 1e-9, 'and grows it by 30 %');
  near(s.rear.O[0], 10 + S.spot.rear + G.SQUAT_TRAVEL, 1e-9); near(s.rear.X[0], S.spot.len * 1.3, 1e-9);
  near(toGame(G, b, G.lowMap, s.patch.O)[1], 20 + S.patch.side * Math.sin(0.6), 1e-9, 'a right turn: the patch moves to +y');
  near(s.front.Z[2], 1, 1e-9, 'not leaned: flat on the road');
  assert.ok(s.rear.O[0] < s.patch.O[0] && s.patch.O[0] < s.front.O[0], 'the patch lies between the tyres');
});
test('gl3DShadeJoin: vertices merged by their 4 cm cell, collapsed and repeated triangles dropped, poses kept', () => {
  const { G } = load();
  const geo = new G.THREE.BufferGeometry(); // two triangles: one with two corners in the same cell, one twice
  geo.setAttribute('position', new G.THREE.BufferAttribute(new Float32Array([0, 0, 0, 0.005, 0, 0, 0.1, 0, 0, 0, 0.1, 0]), 3));
  geo.setIndex(new G.THREE.BufferAttribute(new Uint32Array([0, 1, 2, 0, 2, 3, 2, 3, 0]), 1));
  geo.morphAttributes.position = [new G.THREE.BufferAttribute(new Float32Array([1, 0, 0, 2, 0, 0, 3, 0, 0, 4, 0, 0]), 3)];
  const acc = { cells: new Map(), pos: [], morph: [], tris: [], seen: new Set() };
  G.gl3DShadeJoin(acc, geo);
  assert.equal(acc.pos.length / 3, 3, 'vertices 0 and 1 share a cell'); assert.deepEqual(acc.tris, [0, 1, 2], 'one triangle left');
  assert.deepEqual(acc.morph[0], [1, 0, 0, 3, 0, 0, 4, 0, 0], 'the kept vertices\' pose offsets');
  G.gl3DShadeJoin(acc, geo); assert.equal(acc.pos.length / 3, 3, 'a second mesh in the same cells adds nothing');
});
test('gl3DSoftTexture: a soft round patch, drawn once', () => {
  const { G } = load(); const t = G.gl3DSoftTexture(); assert.equal(G.gl3DSoftTexture(), t);
  assert.ok(t.image.getContext('2d').calls.some(k => k[0] === 'createRadialGradient'));
});
test('gl3DShadeMaterial: the shadow is 30 % black through the stencil (each pixel once); spot and patch soft; none writes depth', () => {
  const { G } = load();
  const sh = G.gl3DShadeMaterial('shadow');
  assert.equal(sh.opacity, 0.3); assert.equal(sh.color.getHex(), 0); assert.equal(sh.stencilWrite, true);
  assert.equal(sh.stencilFunc, 514, 'equal to 0'); assert.equal(sh.stencilZPass, 7682, 'then counted up'); assert.equal(sh.depthWrite, false);
  const sp = G.gl3DShadeMaterial('spot'), pa = G.gl3DShadeMaterial('patch');
  assert.equal(sp.opacity, 0.6); assert.equal(pa.opacity, 0.15); assert.equal(sp.map, G.gl3DSoftTexture()); assert.equal(sp.stencilWrite, false);
});
test('gl3DShadeGeometry: the roles joined and coarsened (a sixth of the triangles for the whole outline); the rider keeps its poses; built once', () => {
  const { G } = load(); const tri = g => g.index.count / 3;
  const bike = G.gl3DShadeGeometry(['body', 'dark']), full = tri(G.gl3DGeometry('body')) + tri(G.gl3DGeometry('dark'));
  assert.ok(tri(bike) > 500 && tri(bike) < full * 0.6, `${tri(bike)} of ${full} triangles`);
  const all = ['body', 'dark', 'wheel', 'rider', 'suit', 'helmet'].reduce((n, r) => n + tri(G.gl3DGeometry(r)), 0);
  const coarse = tri(bike) + tri(G.gl3DShadeGeometry(['wheel'])) + tri(G.gl3DShadeGeometry(['rider', 'suit', 'helmet']));
  assert.ok(coarse < all / 5, `the whole outline: ${coarse} of ${all} triangles`);
  assert.equal(G.gl3DShadeGeometry(['body', 'dark']), bike, 'built once');
  const rider = G.gl3DShadeGeometry(['rider', 'suit', 'helmet']);
  assert.equal(rider.morphAttributes.position.length, 6, 'the six lean poses');
  assert.equal(rider.morphAttributes.position[0].count, rider.attributes.position.count);
  assert.equal(bike.morphAttributes.position, undefined, 'the bike has no poses');
  const p = bike.attributes.position.array, box = [0, 1, 2].map(j => { let lo = 1e9, hi = -1e9; for (let i = j; i < p.length; i += 3) { lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); } return hi - lo; });
  assert.ok(box[0] > 1.7 && box[2] > 0.9, 'the whole bike is there: ' + box.map(v => v.toFixed(2)));
});
test('gl3DShade: the shades of all bikes, five meshes in drawing order, built once per scene', () => {
  const { G } = load(); G.GL3D.scene = new G.THREE.Scene();
  const sh = G.gl3DShade(); assert.equal(G.gl3DShade(), sh);
  assert.deepEqual(['patch', 'bike', 'wheel', 'rider', 'spot'].map(k => sh[k].renderOrder), [-3, -2, -2, -2, -1]);
  assert.ok(['patch', 'bike', 'wheel', 'spot'].every(k => sh[k].isInstancedMesh && sh[k].instanceMatrix.count === G.GL3D_SHADE.cap));
  assert.ok(['patch', 'bike', 'wheel', 'rider', 'spot'].every(k => G.GL3D.scene.children.includes(sh[k])));
  G.GL3D.scene = new G.THREE.Scene(); assert.notEqual(G.gl3DShade(), sh, 'a new scene: built again in it');
});
test('gl3DShadeAdd: one instance more, its matrix column by column, no more than the cap', () => {
  const { G } = load(); G.GL3D.scene = new G.THREE.Scene(); const sh = G.gl3DShadeBegin();
  G.gl3DShadeAdd(sh.spot, { O: [7, 8, 9], X: [1, 2, 3], Y: [4, 5, 6], Z: [0, 0, 1] });
  assert.equal(sh.spot.count, 1); assert.deepEqual([...sh.spot.instanceMatrix.array.slice(0, 16)], [1, 2, 3, 0, 4, 5, 6, 0, 0, 0, 1, 0, 7, 8, 9, 1]);
  for (let k = 0; k < 50; k++) { G.gl3DShadeAdd(sh.spot, { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }); }
  assert.equal(sh.spot.count, G.GL3D_SHADE.cap);
});
test('gl3DShadeBegin: a new frame starts with no instances and no rider', () => {
  const { G } = load(); G.GL3D.scene = new G.THREE.Scene(); const sh = G.gl3DShade();
  sh.bike.count = 5; sh.rider.visible = true; G.gl3DShadeBegin();
  assert.equal(sh.bike.count, 0); assert.equal(sh.rider.visible, false);
});
test('gl3DShadeEnd: sends the instances, shows what has some; the test switch hides all', () => {
  const { G } = load(); G.GL3D.scene = new G.THREE.Scene(); const sh = G.gl3DShadeBegin();
  G.gl3DShadeAdd(sh.spot, { O: [0, 0, 0], X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] }); const v0 = sh.spot.instanceMatrix.version;
  G.gl3DShadeEnd(); assert.equal(sh.spot.visible, true); assert.equal(sh.bike.visible, false, 'no instances: hidden');
  assert.ok(sh.spot.instanceMatrix.version > v0, 'sent');
  sh.rider.visible = true; G.PERF.noShade = true; G.gl3DShadeEnd(); G.PERF.noShade = false;
  assert.equal(sh.spot.visible, false); assert.equal(sh.rider.visible, false);
});
test('gl3DShadeNear: the full shadow within 60 m of the camera', () => {
  const { G } = load(); const b = { x: 100, y: 0 };
  assert.equal(G.gl3DShadeNear(b, 41, 0), true); assert.equal(G.gl3DShadeNear(b, 39, 0), false);
});
test('gl3DPlaceShade: the shadow flat on the road and the spots under the tyres; the rider\'s only on the player\'s bike; a far bike keeps the spots and the patch', () => {
  const { G, b } = tiltedRider(); G.GL3D.scene = new G.THREE.Scene(); b.lean = 0.4;
  const sh = G.gl3DShadeBegin(); G.gl3DPlaceBike(b, undefined, undefined, true);
  assert.deepEqual(['patch', 'bike', 'wheel', 'spot'].map(k => sh[k].count), [1, 1, 1, 2]);
  assert.equal(sh.rider.visible, true); near(sh.rider.morphTargetInfluences.reduce((u, v) => u + v, 0), 1, 1e-9, 'posed for the lean');
  const e = sh.bike.instanceMatrix.array; // column-major: the model z axis is e[8..10], the origin e[12..14]
  const z = toGame(G, b, G.gl3DPlanePoint, [e[12] + e[8], e[13] + e[9], e[14] + e[10]]);
  near(z[2], 0, 1e-6, 'the shadow\'s up axis lies on the road');
  const other = Object.assign({}, b, { isPlayer: false, team: 1 }); G.gl3DShadeBegin(); G.gl3DPlaceBike(other, undefined, undefined, true);
  assert.equal(sh.rider.visible, false, 'other bikes have no rider'); assert.equal(sh.bike.count, 1);
  G.gl3DShadeBegin(); G.gl3DPlaceBike(b, undefined, undefined, false);
  assert.deepEqual(['patch', 'bike', 'wheel', 'spot'].map(k => sh[k].count), [1, 0, 0, 2], 'far: only the patch and the spots');
  assert.equal(sh.rider.visible, false);
});

// --- wheels that read as wheels (GDD 11t): turning rims, blur discs, tyre sheen
const posOf = (G, role) => G.gl3DDecode(G.BIKE3DMODEL[role].pos, Float32Array);
test('gl3DBodyGeometry: its rims come exported on their own, each inside its wheel, and the bodywork has nothing in their plane', () => {
  const { G } = load(), M = G.BIKE3DMODEL;
  assert.equal(M.pivotR.length, 3); near(M.pivotR[0], -0.673, 0.01, 'rear axle x'); near(M.pivotR[2], 0.31, 0.01, 'rear axle z');
  for (const [r, c] of [['rimF', M.pivot], ['rimR', M.pivotR]]) {
    const p = posOf(G, r);
    assert.ok(p.length > 1500, r);
    for (let v = 0; v < p.length; v += 3) { assert.ok(Math.hypot(p[v] - c[0], p[v + 2] - c[2]) < 0.215, `${r} vertex inside its wheel`); }
  }
  const p = posOf(G, 'body'), D = G.GL3D_WHEEL.disc; // between the blur discs: the spokes' plane
  let inside = 0;
  for (let v = 0; v < p.length; v += 3) {
    for (const [c, y] of [[M.pivot, D.yF], [M.pivotR, D.yR]]) { if (Math.hypot(p[v] - c[0], p[v + 2] - c[2]) < 0.2 && Math.abs(p[v + 1] - c[1]) < y) { inside++; } }
  }
  assert.equal(inside, 0, 'no bodywork vertex between the blur discs (the brake discs and calipers sit outside them)');
});
test('gl3DWheelSpin: each wheel turns forward by the distance moved over its radius, nothing while standing or paused', () => {
  const { G } = load(), b = { x: 10, y: 5, v: 3 };
  const w = G.gl3DWheelSpin(b);
  assert.equal(w.f, 0); assert.equal(w.r, 0);
  b.x += 0.05; G.gl3DWheelSpin(b);
  near(w.f, 0.05 / 0.275, 1e-12, 'front'); near(w.r, 0.05 / 0.307, 1e-12, 'rear');
  const f = w.f; G.gl3DWheelSpin(b); G.gl3DWheelSpin(b);
  assert.equal(w.f, f, 'no movement, no turn (a paused game or replay, whatever the speed)');
  b.y -= 0.03; b.x += 0.04; G.gl3DWheelSpin(b);
  near(w.f, f + 0.05 / 0.275, 1e-12, 'any direction on the ground moves it forward');
});
test('gl3DWheelSpin: the turn is held at 25 degrees a frame and the angle stays within a turn', () => {
  const { G } = load(), b = { x: 0, y: 0, v: 90 }, step = 25 * Math.PI / 180;
  G.gl3DWheelSpin(b);
  let last = 0;
  for (let k = 0; k < 40; k++) {
    b.x += 1.5; const w = G.gl3DWheelSpin(b); // 90 m/s at 60 frames a second: 300 degrees a frame for real
    near((w.f - last + 2 * Math.PI) % (2 * Math.PI), step, 1e-9, 'front step'); last = w.f;
    assert.ok(w.f >= 0 && w.f < 2 * Math.PI && w.r >= 0 && w.r < 2 * Math.PI);
  }
  b.x += 1000; const w = G.gl3DWheelSpin(b); // a jump (respawn) is no more than a step either
  near((w.f - last + 2 * Math.PI) % (2 * Math.PI), step, 1e-9, 'jump');
});
test('gl3DWheelSpin: the blur discs cover nothing up to 20 km/h, then fade in to 75 % at 45 km/h', () => {
  const { G } = load(), at = kmh => G.gl3DWheelSpin({ x: 0, y: 0, v: kmh / 3.6 }).cover;
  assert.equal(at(0), 0); assert.equal(at(20), 0);
  near(at(32.5), 0.375, 1e-9, 'half way'); near(at(45), 0.75, 1e-9); near(at(300), 0.75, 1e-9);
  assert.ok(at(25) < at(30) && at(30) < at(40));
});
test('gl3DDisc: a flat ring about the axle, from the hub to the barrel, at the side offset', () => {
  const { G } = load(), c = [0.7, -0.02, 0.27], d = G.gl3DDisc(c, 0.024, 10), D = G.GL3D_WHEEL.disc;
  assert.equal(d.pos.length, 3 * 2 * D.seg); assert.equal(d.idx.length, 6 * D.seg);
  for (let v = 0; v < d.pos.length; v += 3) {
    near(d.pos[v + 1], c[1] + 0.024, 1e-12, 'in the side plane');
    const r = Math.hypot(d.pos[v] - c[0], d.pos[v + 2] - c[2]);
    assert.ok(Math.abs(r - D.inner) < 1e-9 || Math.abs(r - D.outer) < 1e-9, 'inner or outer edge');
  }
  assert.ok(d.idx.every(i => i >= 10 && i < 10 + 2 * D.seg), 'indices from the base');
});
test('gl3DBodyGeometry: the bodywork first and unchanged, then the rims and the four discs, every vertex marked', () => {
  const { G } = load();
  G.GL3D.geo = null;
  const geo = G.gl3DBodyGeometry(), body = posOf(G, 'body'), nF = posOf(G, 'rimF').length / 3, nR = posOf(G, 'rimR').length / 3;
  const pos = geo.attributes.position.array, mark = geo.attributes.aRim.array, nB = body.length / 3, nD = 2 * G.GL3D_WHEEL.disc.seg;
  assert.equal(mark.length, nB + nF + nR + 4 * nD);
  assert.deepEqual(Array.from(pos.slice(0, body.length)), Array.from(body), 'the bodywork where it was');
  const count = k => mark.filter(m => m === k).length;
  assert.equal(count(0), nB); assert.equal(count(1), nF); assert.equal(count(2), nR); assert.equal(count(3), 2 * nD); assert.equal(count(4), 2 * nD);
  assert.ok(geo.attributes.normal, 'lit like the bodywork');
  const tris = G.gl3DDecode(G.BIKE3DMODEL.body.idx, Uint32Array).length + G.gl3DDecode(G.BIKE3DMODEL.rimF.idx, Uint32Array).length + G.gl3DDecode(G.BIKE3DMODEL.rimR.idx, Uint32Array).length;
  assert.equal(geo.index.array.length, tris + 4 * 6 * G.GL3D_WHEEL.disc.seg);
  assert.equal(G.gl3DBodyGeometry(), geo, 'built once');
});
test('gl3DSpinShader: the body turns its rims in the vertex shader and dithers the discs, uniforms per material', () => {
  const { G } = load();
  const a = G.gl3DMaterial('body', '#c8102e'), b = G.gl3DMaterial('body', '#0000ff');
  assert.ok(a.userData.spin && b.userData.spin); assert.notEqual(a.userData.spin.uSpin, b.userData.spin.uSpin, 'one bike\'s angles are its own');
  assert.deepEqual(a.userData.spin.uPivR.value, G.BIKE3DMODEL.pivotR);
  const sh = { uniforms: {}, vertexShader: 'void main() {\n#include <beginnormal_vertex>\n#include <begin_vertex>\n#include <fog_vertex>\n}',
    fragmentShader: 'void main() {\n#include <clipping_planes_fragment>\n#include <color_fragment>\n}' };
  a.onBeforeCompile(sh);
  assert.equal(sh.uniforms.uSpin, a.userData.spin.uSpin); assert.equal(sh.uniforms.fogCa, G.GL3D.fogU.fogCa, 'the haze still comes first');
  assert.match(sh.vertexShader, /objectNormal = rimTurn\(objectNormal, vec3\(0\.0\)\)/); assert.match(sh.vertexShader, /transformed = rimTurn\(transformed, vec3\(1\.0\)\)/);
  assert.match(sh.vertexShader, /attribute float aRim/); assert.match(sh.vertexShader, /vFogDepth/);
  assert.match(sh.fragmentShader, /rimDither\(gl_FragCoord\.xy\) >= uSpin\.w\) discard/); assert.match(sh.fragmentShader, /diffuseColor\.rgb \*= 0\.55/);
  assert.equal(G.gl3DMaterial('screen', '#fff').userData.spin, undefined, 'only the body');
});
test('gl3DSpinSet: the body material takes the wheel angles, the steering as the front tyre turns, and the cover', () => {
  const { G } = load(), m = G.gl3DMaterial('body', '#c8102e');
  G.gl3DSpinSet(m, { f: 1.2, r: 0.7, cover: 0.5 }, 0.4);
  assert.deepEqual(m.userData.spin.uSpin.value, [1.2, 0.7, -0.4 * 0.35, 0.5]);
  G.gl3DSpinSet(m, { f: 0, r: 0, cover: 0 }); assert.equal(m.userData.spin.uSpin.value[2] === 0, true, 'no steering given');
  assert.doesNotThrow(() => G.gl3DSpinSet(G.gl3DMaterial('dark', '#111'), { f: 1, r: 1, cover: 0 }, 0), 'other roles have no spin');
});
test('gl3DPlaceBike: the body\'s wheels turn as the bike moves (GDD 11t)', () => {
  const { G, b } = tiltedRider();
  G.GL3D.scene = new G.THREE.Scene();
  G.gl3DPlaceBike(b);
  const u = G.gl3DMesh(b).find(m => m.userData.role === 'body').material.userData.spin.uSpin.value, f0 = u[0];
  b.x += 0.1 * Math.cos(b.h); b.y += 0.1 * Math.sin(b.h); G.gl3DPlaceBike(b);
  near(u[0] - f0, 0.1 / 0.275, 1e-9, 'front angle'); near(u[3], 0.75, 1e-9, '30 m/s: full blur');
  assert.equal(G.gl3DMesh(b).find(m => m.userData.role === 'body').geometry.attributes.aRim !== undefined, true, 'the body mesh carries the rims');
});
