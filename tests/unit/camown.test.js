// Unit tests for src/camown.js (GDD 11q): own cameras (saved copies of Behind, CLOSE or Chase under a name) and Camera
// edit (moving the camera in use with the keys, the game frozen), with the pause-menu buttons and the name box in ui.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load, placeAt } = require('./load');

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ''} ${a} vs ${b} (tol ${tol})`);
// a renderer stand-in so Chase can be used (as in chase3d.test.js)
function stubRenderer(G) {
  const r = { render() { }, clear() { }, setClearColor() { }, setPixelRatio() { }, setSize() { }, capabilities: { getMaxAnisotropy: () => 8 }, localClippingEnabled: true };
  Object.assign(G.GL3D, { ok: true, renderer: r, cam: new G.THREE.Camera(), scene: new G.THREE.Scene(), canvas: { style: {} } });
  G.GL3D.lights = G.gl3DAddLights(G.GL3D.scene);
}
// a practice session with camera cam; lo: load options; chase: WebGL stubbed so Chase works
function play(cam = 'behind', lo = {}, chase = false) {
  const g = load(lo); const { G } = g;
  if (chase) stubRenderer(G);
  G.UI.opts.train = 'off'; G.UI.opts.cam = cam; G.UI.launch('practice', {});
  return Object.assign(g, { b: G.W.player, $: id => g.env.doc.getElementById(id), ls: k => JSON.parse(g.env.ls.getItem(k)) });
}
const own = (id, name, base, values) => ({ id, name, base, values: values || {} });

// --- own cameras: the store ---------------------------------------------------
test('ownSet, ownDefaults: Chase has its sliders and defaults, Behind and CLOSE the tilted ones', () => {
  const { G } = load();
  assert.equal(G.ownSet('low'), G.LOW_SET); assert.equal(G.ownSet('close'), G.CAM_SET);
  assert.equal(G.ownDefaults('low'), G.LOW_DEF); assert.equal(G.ownDefaults('close').a, 55); assert.equal(G.ownDefaults('behind').a, 40);
});
test('ownValues: every setting of the base, clamped to its slider, missing or bad ones from fill', () => {
  const { G } = load();
  const v = G.ownValues('low', { dist: 99, height: 'x', side: -1.5, junk: 3 }, G.LOW_DEF);
  assert.deepEqual(Object.keys(v), G.LOW_SET.map(d => d.k));
  assert.equal(v.dist, 8, 'clamped'); assert.equal(v.height, G.LOW_DEF.height, 'not a number: fill'); assert.equal(v.side, -1.5); assert.equal(v.junk, undefined);
  assert.equal(G.ownValues('behind', null, G.CAM_DEF.behind).p, 1.3);
});
test('ownClean: a saved own camera made safe, or null', () => {
  const { G } = load();
  assert.equal(G.ownClean(null), null); assert.equal(G.ownClean(own('own1', 'A', 'chase')), null, 'Top-down is not a base');
  assert.equal(G.ownClean(own('x1', 'A', 'low')), null, 'bad id'); assert.equal(G.ownClean(own('own1', '   ', 'low')), null, 'no name');
  const o = G.ownClean(own('own2', '  A very long camera name ', 'close', { a: 90 }));
  assert.equal(o.name, 'A very long ca', '14 characters'); assert.equal(o.values.a, 70, 'clamped'); assert.equal(o.values.p, 1.8, 'CLOSE default');
  assert.deepEqual(o.saved, o.values, 'saved values default to the values');
});
test('ownLoad, ownSave: kept in the browser, bad data dropped, at most 6', () => {
  const list = [own('own1', 'One', 'behind'), own('own1', 'Dup', 'close'), { bad: 1 }, ...[2, 3, 4, 5, 6, 7, 8].map(n => own('own' + n, 'C' + n, 'low'))];
  const { G, env } = load({ storage: { sgp_cams_own: list } });
  assert.deepEqual(G.OWN.list.map(o => o.id), ['own1', 'own2', 'own3', 'own4', 'own5', 'own6']); assert.equal(G.OWN.list[0].name, 'One');
  G.OWN.list[0].name = 'Renamed'; assert.equal(G.ownSave(), true); assert.equal(JSON.parse(env.ls.getItem('sgp_cams_own'))[0].name, 'Renamed');
  env.ls.full = true; assert.equal(G.ownSave(), false, 'storage full');
  env.ls.setItem = () => { }; env.ls.getItem = () => '{not json'; assert.deepEqual(G.ownLoad(), [], 'unreadable: none');
});
test('ownGet, ownFind, ownNextName, ownNewId: looking up and naming', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own3', 'My camera 1', 'behind'), own('own7', 'Low shot', 'low')] } });
  assert.equal(G.ownGet('own7').name, 'Low shot'); assert.equal(G.ownGet('own9'), null);
  assert.equal(G.ownFind('  low SHOT ').id, 'own7'); assert.equal(G.ownFind('x'), null);
  assert.equal(G.ownNextName(), 'My camera 2'); assert.equal(G.ownNewId(), 'own8');
  G.OWN.list = []; assert.equal(G.ownNewId(), 'own1'); assert.equal(G.ownNextName(), 'My camera 1');
});
test('camBase, camName, camOrder, camMine: own cameras sit between Rider and Top-down; one made from Chase is hidden but kept (GDD 11w)', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'Wide', 'behind'), own('own2', 'Low', 'low')] } });
  assert.deepEqual(G.camOrder(), ['behind', 'close', 'rider', 'nose', 'own1', 'chase']); assert.deepEqual(G.camMine().map(o => o.id), ['own1']); assert.equal(G.OWN.list.length, 2, 'kept');
  assert.equal(G.camBase('own2'), 'low'); assert.equal(G.camBase('close'), 'close');
  assert.equal(G.camName('own1'), 'Wide'); assert.equal(G.camName('low'), 'Chase');
});
test('camValues: the live values of a camera', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'Wide', 'behind')] } });
  assert.equal(G.camValues('own1'), G.OWN.list[0].values); assert.equal(G.camValues('close'), G.CAM_VAL.close);
  assert.equal(G.camValues('low'), G.LOW_VAL); assert.equal(G.camValues('chase'), null);
});
test('ownSaveAs: saves a copy of the camera, asks before replacing a name, keeps at most 6', () => {
  const { G, env } = load(); G.setCamMode('close');
  const o = G.ownSaveAs('close', ' Close wide ');
  assert.equal(o.id, 'own1'); assert.equal(o.base, 'close'); assert.equal(o.name, 'Close wide'); assert.deepEqual(o.values, G.CAM_VAL.close);
  assert.notEqual(o.values, G.CAM_VAL.close, 'a copy'); assert.deepEqual(o.saved, o.values);
  assert.equal(JSON.parse(env.ls.getItem('sgp_cams_own'))[0].name, 'Close wide');
  assert.deepEqual(G.ownSaveAs('close', '  '), { err: 'name' });
  const t = G.ownSaveAs('behind', 'close WIDE'); assert.equal(t.err, 'taken'); assert.equal(t.o, o);
  const r = G.ownSaveAs('behind', 'close WIDE', 'own1'); assert.equal(r, o, 'replaced in place'); assert.equal(o.base, 'behind'); assert.equal(G.OWN.list.length, 1);
  for (let n = 2; n <= 6; n++) G.ownSaveAs('behind', 'C' + n);
  assert.deepEqual(G.ownSaveAs('behind', 'Seventh'), { err: 'full' });
  const k = G.ownSaveAs('low', 'Seventh', 'own3'); assert.equal(k.id, 'own3'); assert.equal(k.name, 'Seventh'); assert.equal(G.OWN.list.length, 6);
});
test('ownRename: a new name, not one another camera has', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'A', 'behind'), own('own2', 'B', 'low')] } });
  assert.equal(G.ownRename('own1', ' Front ').name, 'Front'); assert.equal(G.ownRename('own1', 'FRONT').name, 'FRONT', 'its own name in other letters');
  assert.equal(G.ownRename('own1', 'b').err, 'taken'); assert.equal(G.ownRename('own1', '').err, 'name'); assert.equal(G.ownRename('own9', 'x').err, 'gone');
});
test('ownDelete: removed with its values; Chase values come back if it was in use', () => {
  const { G, env } = play('behind', { storage: { sgp_cams_own: [own('own1', 'A', 'behind'), own('own2', 'Low', 'low', { dist: 7 })] } }, true);
  G.setCamMode('own1'); assert.ok(G.CAM_VAL.own1);
  assert.equal(G.ownDelete('own1').name, 'A'); assert.equal(G.CAM_VAL.own1, undefined); assert.equal(G.ownGet('own1'), null);
  G.setCamMode('own2'); assert.equal(G.LOW_VAL.dist, 7); G.ownDelete('own2'); assert.equal(G.LOW_VAL.dist, G.LOW_DEF.dist);
  assert.deepEqual(JSON.parse(env.ls.getItem('sgp_cams_own')), []); assert.equal(G.ownDelete('own2'), null);
});

// --- own cameras in use ----------------------------------------------------------
test('setCamMode: an own camera is drawn as its base with its own values; Behind keeps its own', () => {
  const { G } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Steep', 'behind', { a: 60 })] } });
  G.setCamMode('own1'); assert.equal(G.CAM.id, 'own1'); assert.equal(G.CAM.mode, 'behind'); near(G.TILT.a * 180 / Math.PI, 60, 1e-9); assert.equal(G.camTilted(), true);
  G.setCamMode('behind'); assert.equal(G.CAM.id, 'behind'); near(G.TILT.a * 180 / Math.PI, 40, 1e-9, 'Behind unchanged');
  G.setCamMode('own1'); G.OWN.list[0].values.a = 30; G.setCamMode('own1'); near(G.TILT.a * 180 / Math.PI, 60, 1e-9, 'same camera: not loaded again');
  G.setCamMode('own1', true); near(G.TILT.a * 180 / Math.PI, 30, 1e-9, 'force: loaded again');
});
test('setCamMode: an own camera made from Chase falls back to Behind where Chase cannot be used', () => {
  const { G } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Low', 'low')] } });
  G.setCamMode('own1'); assert.equal(G.CAM.mode, 'behind'); assert.equal(G.CAM.id, 'behind');
});
test('lowLoad, lowStore, lowSave: an own Chase camera has its own values; Chase keeps its own', () => {
  const { G, env } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Low', 'low', { height: 1 })] } }, true);
  G.setCamMode('own1'); assert.equal(G.LOW_VAL.height, 1); assert.equal(G.lowStore(), G.OWN.list[0].values);
  const d = G.LOW_SET.find(k => k.k === 'height'); G.lowSet(d, 1.2, true);
  assert.equal(JSON.parse(env.ls.getItem('sgp_cams_own'))[0].values.height, 1.2); assert.equal(env.ls.getItem('sgp_cam_low'), null, 'Chase not written');
  G.lowReset(); assert.equal(G.LOW_VAL.height, 1, 'Reset to saved');
  G.setCamMode('low'); assert.equal(G.LOW_VAL.height, G.LOW_DEF.height); assert.equal(G.lowStore(), G.LOW_MINE);
  G.lowSet(d, 2, true); assert.equal(JSON.parse(env.ls.getItem('sgp_cam_low')).height, 2); assert.equal(G.lowSave(), true);
  assert.equal(G.lowLoad('own1').height, 1);
});
test('lowEye: the Side offset slides the eye to the bike\'s right and nothing else', () => {
  const { G, b } = play('behind', {}, true); G.setCamMode('low');
  const hs = G.T.corners.find(c => c.name === 'Hangar Straight'); placeAt(G, b, hs.s + 100, 0); b.v = 30; G.LOW.yawL = b.h;
  const e0 = G.lowEye(b); G.LOW_VAL.side = 1.5; const e1 = G.lowEye(b); G.LOW_VAL.side = 0;
  const right = [-Math.sin(b.h), -Math.cos(b.h)]; // the bike's right in the Chase frame (y up)
  near(e1.eye[0] - e0.eye[0], 1.5 * right[0], 1e-9); near(e1.eye[1] - e0.eye[1], 1.5 * right[1], 1e-9); assert.equal(e1.eye[2], e0.eye[2]);
  assert.deepEqual(e1.dir, e0.dir, 'still looking along the heading');
});
test('camCycle: own cameras after Chase, before Top-down, by name; one made from Chase skipped without Chase', () => {
  const { G } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Wide', 'behind'), own('own2', 'Low', 'low')] } });
  G.camCycle(); G.camCycle(); assert.equal(G.CAM.id, 'own1', 'Chase skipped'); assert.equal(G.HUD.m.sub, 'Wide'); assert.equal(G.UI.opts.cam, 'own1');
  G.camCycle(); assert.equal(G.CAM.id, 'chase', 'Low skipped'); G.camCycle(); assert.equal(G.CAM.id, 'behind');
});
test('UI.camOpts: own cameras on the start screen before Top-down, rebuilt only when they change', () => {
  const { G, $ } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Wide', 'behind')] } });
  const btns = () => $('optCam').querySelectorAll('button').map(b => b.dataset.v);
  assert.deepEqual(btns(), ['behind', 'close', 'rider', 'nose', 'own1', 'chase']); assert.equal(G.UI.camOpts(), false, 'unchanged');
  $('optCam').querySelector('[data-v="own1"]').click(); assert.equal(G.UI.opts.cam, 'own1');
  assert.equal($('optCam').querySelector('[data-v="own1"]').getAttribute('aria-pressed'), 'true');
  G.ownSaveAs('behind', 'Second'); assert.equal(G.UI.camOpts(), true); assert.deepEqual(btns(), ['behind', 'close', 'rider', 'nose', 'own1', 'own2', 'chase']);
});
test('UI.init: a start-screen camera that no longer exists falls back to Behind', () => {
  assert.equal(load({ storage: { sgp_opts: { cam: 'low' } } }).G.UI.opts.cam, 'rider', 'a saved Chase becomes Rider (GDD 11w)');
  const { G } = load({ storage: { sgp_opts: { cam: 'own4' }, sgp_cams_own: [own('own1', 'Wide', 'behind')] } }); assert.equal(G.UI.opts.cam, 'behind');
  const k = load({ storage: { sgp_opts: { cam: 'own1' }, sgp_cams_own: [own('own1', 'Wide', 'behind')] } }); assert.equal(k.G.UI.opts.cam, 'own1');
});
test('UI.camIn: own cameras get Rename, Delete and Reset to saved; built-in ones do not', () => {
  const { G, $ } = play('behind'); G.W.paused = true; G.UI.camIn(true);
  assert.equal($('camRename').hidden, true); assert.equal($('camDelete').hidden, true); assert.equal($('camReset').textContent, 'Reset to defaults');
  assert.equal($('pauseCam').querySelectorAll('button').at(-1), $('camReset'), 'reset stays the last button');
  const o = G.ownSaveAs('behind', 'Mine'); G.setCamMode(o.id); G.UI.camSync();
  assert.equal($('camTitle').textContent, 'Camera tuning (Mine)'); assert.equal($('camRename').hidden, false); assert.equal($('camReset').textContent, 'Reset to saved');
  const rg = $('cam_zMax'); rg.value = '28'; rg.fire('input'); assert.equal(o.values.zMax, 28); $('camReset').click(); assert.equal(o.values.zMax, 20, 'back to saved'); assert.equal(G.TILT.zMax, 20);
  $('camDelete').click(); assert.equal($('camDelete').textContent, 'Sure?'); assert.ok(G.ownGet(o.id), 'not yet');
  $('camDelete').click(); assert.equal(G.ownGet(o.id), null); assert.equal(G.CAM.id, 'behind'); assert.equal(G.UI.opts.cam, 'behind');
});

// --- the name box --------------------------------------------------------------------
test('UI.ownDialog, UI.ownDlgMake, UI.ownDialogOk, UI.ownDlgOpen, UI.ownDlgClose: Save as new camera names it and switches to it', () => {
  const { G, $ } = play('close'); G.W.paused = true; G.UI.camIn(true);
  $('camSaveNew').click(); assert.equal(G.UI.ownDlgOpen(), true); assert.equal($('ownName').value, 'My camera 1'); assert.equal($('ownRepl').hidden, true);
  $('ownName').value = ''; assert.equal(G.UI.ownDialogOk().err, 'name'); assert.equal($('ownMsg').textContent, 'Type a name.');
  $('ownName').value = 'Close low'; $('ownName').fire('keydown', { code: 'Enter' });
  assert.equal(G.UI.ownDlgOpen(), false); assert.equal(G.CAM.id, 'own1'); assert.equal(G.CAM.mode, 'close'); assert.equal(G.UI.opts.cam, 'own1'); assert.equal(G.HUD.m.t, 'CAMERA SAVED');
  G.UI.ownDialog('save'); $('ownName').value = 'close LOW'; G.UI.ownDialogOk(); assert.match($('ownMsg').textContent, /Press Save again/); assert.equal(G.OWN.list.length, 1);
  G.UI.ownDialogOk(); assert.equal(G.OWN.list.length, 1, 'replaced'); assert.equal(G.OWN.list[0].name, 'close LOW');
  G.UI.ownDialog('rename'); assert.equal($('ownName').value, 'close LOW'); $('ownName').value = 'Low'; $('ownOk').click(); assert.equal(G.OWN.list[0].name, 'Low');
  G.UI.ownDialog('save'); $('ownName').fire('keydown', { code: 'Escape' }); assert.equal(G.UI.ownDlgOpen(), false); assert.equal(G.UI.dlg, null);
  G.setCamMode('behind'); assert.equal(G.UI.ownDialog('rename'), false, 'Rename only for own cameras');
});
test('UI.ownDialog: with 6 own cameras it asks which one to replace', () => {
  const { G, $ } = play('behind', { storage: { sgp_cams_own: [1, 2, 3, 4, 5, 6].map(n => own('own' + n, 'C' + n, 'close')) } });
  G.UI.ownDialog('save'); assert.equal($('ownRepl').hidden, false); assert.equal($('ownRepl').querySelectorAll('option').length, 6);
  $('ownRepl').value = 'own4'; $('ownName').value = 'New'; G.UI.ownDialogOk();
  assert.equal(G.OWN.list.length, 6); assert.equal(G.ownGet('own4').name, 'New'); assert.equal(G.ownGet('own4').base, 'behind'); assert.equal(G.CAM.id, 'own4');
});

// --- Camera edit -------------------------------------------------------------------------
test('camEdKind, camEdCan, camEdGet, camEdPut: the camera in use, set as its slider does', () => {
  const { G } = play('behind');
  assert.equal(G.camEdKind(), 'tilt'); assert.equal(G.camEdCan(), true);
  const d = G.CAM_SET.find(k => k.k === 'p'); assert.equal(G.camEdGet(d), 1.3); assert.equal(G.camEdPut(d, 9), 2.5, 'clamped'); assert.equal(G.CAM_VAL.behind.p, 2.5);
  G.setCamMode('chase'); assert.equal(G.camEdCan(), false, 'Top-down: nothing to move');
  G.UI.toMenu(); G.setCamMode('behind'); assert.equal(G.camEdCan(), false, 'not in the menu');
});
test('camEdStep: one key, one slider step; Shift a tenth; other keys do nothing', () => {
  const { G } = play('behind');
  near(G.camEdStep('KeyW', 1), 1.25, 1e-9, 'W closer'); near(G.camEdStep('ArrowDown', 1), 1.3, 1e-9, 'down further');
  near(G.camEdStep('KeyR', 1), 41, 1e-9, 'R tilt more'); near(G.camEdStep('KeyA', 1), 19, 1e-9, 'A bike lower');
  near(G.camEdStep('KeyT', 1), 1.1, 1e-9, 'T zoom in x1.1'); near(G.camEdStep('KeyG', 1), 1, 1e-9); near(G.camEdStep('KeyX', 1), 2.35, 1e-9, 'X ground wider');
  near(G.camEdStep('KeyS', 1, true), 1.305, 1e-9, 'Shift: a tenth'); assert.equal(G.camEdStep('KeyB', 1), null);
  for (let k = 0; k < 100; k++) { G.camEdStep('KeyR', 1); }
  assert.equal(G.CAM_VAL.behind.a, 70, 'never past the range');
});
test('camEdStep: Chase keys move distance, height, side, look (Y/H) and view', () => {
  const { G } = play('behind', {}, true); G.setCamMode('low');
  near(G.camEdStep('KeyW', 1), 4.4, 1e-9); near(G.camEdStep('KeyR', 1), 1.7, 1e-9); near(G.camEdStep('KeyD', 1), 0.1, 1e-9);
  near(G.camEdStep('ArrowLeft', 2), -0.1, 1e-9); near(G.camEdStep('KeyY', 1), 6.5, 1e-9, 'Y look down'); near(G.camEdStep('KeyZ', 1), 59, 1e-9);
  assert.equal(G.LOW_VAL.side, -0.1);
});
test('camEdLines: the camera name, each key pair with its value, and the other keys', () => {
  const { G } = play('behind', {}, true);
  let L = G.camEdLines(); assert.equal(L[0], 'CAMERA EDIT · Behind'); assert.equal(L[1], 'W S  camera distance  1.3'); assert.equal(L[2], 'R F  tilt  40 °');
  assert.equal(L.length, 12); assert.equal(L[4], 'T G  zoom in, out  ×1.00'); assert.equal(L[6], 'Q E  ground depth  2.9'); assert.equal(L[7], 'I K  haze thinner, thicker  22 %'); assert.equal(L[8], 'U J  zoom out at speed less, more  ×1.40 at 300 km/h'); assert.match(L[9], /^clear ahead ≈ \d+ m · limit: (screen top|ground depth|haze)$/); assert.match(L.at(-1), /Enter save as new/);
  G.setCamMode('low'); L = G.camEdLines(); assert.equal(L[1], 'W S  closer, further  4.5 m'); assert.equal(L[3], 'A D  left, right  0 m'); assert.equal(L[4], 'T G  zoom in, out  ×1.00'); assert.equal(L[5], 'Y H  look down  6 °'); assert.equal(L.length, 13, 'Chase has Y/H'); assert.equal(L[9], 'U J  zoom out at speed less, more  ×1.00 at 300 km/h');
});
test('camEdOpen, camEdClose: frozen with the menu hidden; back to riding or to the pause menu', () => {
  const { G, $, b } = play('behind');
  assert.equal(G.camEdOpen(), true); assert.equal(G.W.paused, true); assert.equal($('pause').hidden, true); assert.equal($('camEd').hidden, false);
  assert.equal(G.HUD.m.t, 'CAMERA EDIT'); assert.equal(G.camEdOpen(), false, 'already on');
  assert.equal(G.camEdClose(), true); assert.equal(G.W.paused, false, 'back to riding'); assert.equal($('camEd').hidden, true); assert.equal(G.camEdClose(), false);
  G.UI.togglePause(); G.camEdOpen(); assert.equal(G.CAMED.from, 'pause'); assert.equal($('pause').hidden, true);
  G.camEdClose(); assert.equal(G.W.paused, true); assert.equal($('pause').hidden, false, 'back to the pause menu'); assert.equal(b.autopilot, false);
  G.setCamMode('chase'); G.UI.togglePause(); assert.equal(G.camEdOpen(), false, 'Top-down');
});
test('camEdOpen: in a replay it pauses the replay', () => {
  const { G } = play('behind'); G.UI.state = 'replay'; G.RP.playing = true;
  G.camEdOpen(); assert.equal(G.RP.playing, false); assert.equal(G.CAMED.from, 'replay');
  G.camEdRun(); assert.equal(G.RP.playing, true, 'Space plays the replay'); G.camEdClose();
});
test('camEdRun: Space plays on autopilot, Space again freezes; the rider gets the controls back after', () => {
  const { G, b } = play('behind'); b.trainHold = true; G.camEdOpen();
  assert.equal(G.camEdRun(), true); assert.equal(G.W.paused, false); assert.equal(b.autopilot, true); assert.equal(b.trainHold, false);
  assert.equal(G.camEdRun(), false); assert.equal(G.W.paused, true);
  G.camEdRun(); G.camEdClose(); assert.equal(b.autopilot, false); assert.equal(G.W.paused, false);
});
test('camEdUndo: back to the values edit mode started with', () => {
  const { G } = play('behind'); G.camEdOpen(); G.camEdStep('KeyW', 3); G.camEdStep('KeyR', 5);
  assert.equal(G.camEdUndo(), G.CAM_SET.length); assert.equal(G.CAM_VAL.behind.p, 1.3); assert.equal(G.CAM_VAL.behind.a, 40);
  G.CAMED.start = null; assert.equal(G.camEdUndo(), 0);
});
test('camEdKey: edit keys used, others not; C goes on with the next camera and stops at Top-down', () => {
  const { G, $ } = play('behind'); G.camEdOpen();
  assert.equal(G.camEdKey('KeyW'), true); assert.equal(G.CAMED.held.KeyW, 0); assert.equal(G.camEdKey('KeyB'), false);
  assert.equal(G.camEdKey('Backspace'), true); assert.equal(G.CAM_VAL.behind.p, 1.3);
  assert.equal(G.camEdKey('Enter'), true); assert.equal(G.UI.ownDlgOpen(), true); G.UI.ownDlgClose();
  G.camEdKey('KeyC'); assert.equal(G.CAM.id, 'close'); assert.equal(G.CAMED.on, true); assert.match($('camEd').textContent, /CLOSE/);
  G.camEdKey('KeyC'); assert.equal(G.CAM.id, 'chase'); assert.equal(G.CAMED.on, false, 'Top-down: edit ends');
  G.setCamMode('behind'); G.camEdOpen(); G.camEdKey('Space'); assert.equal(G.CAMED.run, true); G.camEdKey('Escape'); assert.equal(G.CAMED.on, false);
});
test('camEdFrame: a held key keeps moving after a short delay, 8 steps a second; ends with the session', () => {
  const { G } = play('behind'); G.camEdOpen();
  G.Input.k.KeyW = true; G.camEdKey('KeyW'); near(G.CAM_VAL.behind.p, 1.25, 1e-9);
  G.camEdFrame(0.2); near(G.CAM_VAL.behind.p, 1.25, 1e-9, 'not before the delay');
  for (let k = 0; k < 60; k++) G.camEdFrame(1 / 60);
  near(G.CAM_VAL.behind.p, 1.25 - 0.05 * 8 * 0.95, 0.02, 'about 8 steps in a second');
  G.Input.k.KeyW = false; G.camEdFrame(1 / 60); assert.deepEqual({ ...G.CAMED.held }, {});
  G.UI.toMenu(); assert.equal(G.CAMED.on, false); assert.equal(G.camEdFrame(1 / 60), false);
});
test('UI.camEdShow: the edit panel shows the lines and hides', () => {
  const { G, $ } = play('behind'); assert.equal(G.UI.camEdShow(false), false, 'not built yet');
  G.UI.camEdShow(true); assert.equal($('camEd').textContent, G.camEdLines().join('\n')); G.UI.camEdShow(false); assert.equal($('camEd').hidden, true);
});
test('camEdKeydown: V enters Camera edit, the riding keys then move the camera, V leaves', () => {
  const { G, env, b } = play('behind');
  env.fireWin('keydown', { code: 'KeyV' }); assert.equal(G.CAMED.on, true);
  const e = env.fireWin('keydown', { code: 'KeyW' }); assert.equal(e.defaultPrevented, true); near(G.CAM_VAL.behind.p, 1.25, 1e-9);
  env.fireWin('keydown', { code: 'KeyO' }); assert.equal(b.gear, 1, 'no shift while editing');
  G.UI.ownDialog('save'); env.fireWin('keydown', { code: 'KeyV' }); assert.equal(G.CAMED.on, true, 'the name box has the keys'); G.UI.ownDlgClose();
  env.fireWin('keydown', { code: 'KeyV' }); assert.equal(G.CAMED.on, false); assert.equal(G.W.paused, false);
});

// --- view distance and haze (GDD 11q-b) ----------------------------------------------------
test('lowHaze: the Chase fog runs from Haze start to the View distance; defaults as before (240 to 600 m)', () => {
  const { G } = play('behind', {}, true); G.setCamMode('low'); G.lowInit();
  let f = G.lowHaze(); assert.equal(f, G.LOW.fog); near(f.near, 240, 1e-9); near(f.far, 600, 1e-9);
  G.LOW_VAL.range = 1000; G.LOW_VAL.haze = 70; f = G.lowHaze(); near(f.near, 700, 1e-9); near(f.far, 1000, 1e-9);
});
test('lowTiles: the tiles reach the View distance', () => {
  const { G, b } = play('behind', {}, true); G.setCamMode('low');
  const far = R => { G.LOW_VAL.range = R; return Math.max(...G.lowTiles(b.x, b.y, b.h, 60).map(q => q.near)); };
  const f6 = far(600), f12 = far(1200);
  assert.ok(f6 <= 600 && f12 <= 1200 && f12 > 700, `${f6} ${f12}`);
  const n6 = (far(600), G.lowTiles(b.x, b.y, b.h, 60).length), n12 = (far(1200), G.lowTiles(b.x, b.y, b.h, 60).length);
  assert.ok(n12 > n6 && n12 < 2 * n6, `more tiles, but far ones are coarse: ${n6} -> ${n12}`);
});
test('camEdStep: Q/E and I/K move the view distance and the haze', () => {
  const { G } = play('behind', {}, true);
  near(G.camEdStep('KeyE', 1), 2.95, 1e-9, 'E: deeper ground'); near(G.camEdStep('KeyQ', 1), 2.9, 1e-9);
  near(G.camEdStep('KeyI', 1), 21, 1e-9, 'I: thinner haze'); near(G.TILT.haze, 0.21, 1e-9); near(G.camEdStep('KeyK', 2), 23, 1e-9);
  G.setCamMode('low');
  assert.equal(G.camEdStep('KeyE', 1), 700); assert.equal(G.camEdStep('KeyQ', 10), 300, 'never under 300 m');
  assert.equal(G.camEdStep('KeyI', 1), 45, 'I: haze later'); assert.equal(G.camEdStep('KeyK', 1), 40);
});
test('camEdAhead: metres before the haze; a thinner haze or a deeper ground shows more', () => {
  const { G } = play('behind', {}, true); G.CAM.init = false; G.updateCamera(1 / 60);
  const a0 = G.camEdAhead(); near(a0, (G.RH * 0.78 - G.tiltBikeH()) / G.CAM.ppm, 1e-9); assert.ok(a0 > 50 && a0 < 200, String(a0));
  const d = G.CAM_SET.find(k => k.k === 'haze'); G.camEdPut(d, 10); G.updateCamera(1 / 60); assert.ok(G.camEdAhead() > a0 * 1.1, 'thinner haze');
  G.setCamMode('low'); G.LOW_VAL.range = 800; G.LOW_VAL.haze = 50; assert.equal(G.camEdAhead(), 400);
});
test('walls3DPlace, gl3DDraw, drawWorldLayer: the tilted haze band follows Haze depth (22 % by default)', () => {
  const { G } = play('behind', {}, true); G.CAM.init = false; G.updateCamera(1 / 60);
  const sa = Math.sin(G.tiltA());
  G.walls3DPlace(); near(G.WALLS3D.scene.fog.near, 0.78 * G.RH * sa, 1e-6, 'default as before');
  G.camSet(G.CAM_SET.find(k => k.k === 'haze'), 10, false);
  G.walls3DPlace(); near(G.WALLS3D.scene.fog.near, 0.9 * G.RH * sa, 1e-6, 'walls');
  let fog = null; G.GL3D.renderer.render = s => { if (s === G.GL3D.scene) fog = s.fog && { near: s.fog.near }; };
  G.gl3DDraw([G.W.player]); assert.ok(fog, 'the bikes were drawn'); near(fog.near, 0.9 * G.RH * sa, 1e-6, 'bikes');
  const Ly = G.LAYERS[0], c = Ly.g; c.calls.length = 0; G.ctx = c; G.drawWorldLayer(Ly, 0, 0); G.ctx = G.mainCtx;
  const grad = c.calls.filter(k => k[0] === 'createLinearGradient').at(-1); near(grad[4], 0.1 * G.RH, 1e-6, '2D haze on the ground');
});

// --- far view (GDD 11q-c) -------------------------------------------------------------------------
const WIN = { window: { innerWidth: 1470, innerHeight: 830 } };
// screen height above the bottom edge of the ground's far edge at depth D (canvas px), as projectTilted draws it
const edgeU = (G, D) => { const P = G.tiltP(), a = G.tiltA(); return D * Math.cos(a) * P / (P + D * Math.sin(a)); };
test('tiltTopDepth: where the ground meets the top of the screen: Behind 3.7, CLOSE 8.4 screens (plus 3 %)', () => {
  const { G } = play('behind', WIN);
  near(G.tiltTopDepth(), 3.68 * 1.03, 0.02); G.CAM.w = 0; near(edgeU(G, G.tiltTopDepth() / 1.03 * G.VH), G.VH, 1, 'the far edge at the screen top');
  G.setCamMode('close'); near(G.tiltTopDepth(), 8.44 * 1.03, 0.03);
  const d = G.CAM_SET.find(k => k.k === 'a'); G.camSet(d, 50, false); const t50 = G.tiltTopDepth(); G.camSet(d, 58, false);
  assert.ok(G.tiltTopDepth() > t50, 'grows with the tilt'); G.camSet(d, 70, false); assert.equal(G.tiltTopDepth(), 20, 'horizon on screen: 20 screens');
});
test('tiltAuto, tiltDepth: the last Ground depth step is To screen top', () => {
  const { G } = play('behind', WIN); const d = G.CAM_SET.find(k => k.k === 'hk');
  assert.equal(G.tiltAuto(), false); assert.equal(G.tiltDepth(), 2.9); assert.equal(d.max, 6.05);
  G.camSet(d, 6.05, false); assert.equal(G.tiltAuto(), true); assert.equal(G.tiltDepth(), G.tiltTopDepth());
  G.camSet(d, 6, false); assert.equal(G.tiltAuto(), false);
});
test('resize, tiltHalfW: beyond 6 screens a wide, soft distant band; below, the two bands as before', () => {
  const { G } = play('close', WIN); assert.equal(G.LAYERS.length, 2); assert.equal(G.tiltHalfW(), G.RW / 2);
  G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.resize();
  assert.equal(G.LAYERS.length, 3); near(G.RH, 8.44 * 1.03 * 830, 30);
  const [far, nearL, dist] = G.LAYERS;
  assert.equal(far.y0, G.RH - 6 * 830, 'the far band covers the last 6 screens'); assert.equal(dist.y0, 0); assert.equal(dist.h, far.y0 + dist.hB + 4);
  assert.equal(dist.dpr, 0.15); assert.ok(dist.w > G.RW, 'wider than the ground'); assert.equal(G.tiltHalfW(), dist.w / 2);
  assert.ok(dist.c.width * dist.c.height < 5e6, `${dist.c.width} x ${dist.c.height}`); assert.equal(nearL.y0 + nearL.h, G.RH);
  G.camSet(G.CAM_SET.find(k => k.k === 'a'), 70, false); G.resize(); near(G.RH, 20 * 830, 1, '20 screens with the horizon on screen');
  assert.ok(G.LAYERS[2].c.width * G.LAYERS[2].c.height < 6e6, 'about 4-5 million pixels at 20 screens');
});
test('projectTilted: the distant band is drawn over the top of the far band, fading in', () => {
  const { G } = play('close', WIN); G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.resize(); G.CAM.init = false; G.updateCamera(1 / 60);
  const c = G.mainCtx; c.calls.length = 0; G.projectTilted();
  const draws = c.calls.filter(k => k[0] === 'drawImage'), dist = G.LAYERS[2].c;
  assert.ok(draws.some(k => k[1] === dist), 'distant band drawn'); assert.ok(draws.some(k => k[1] === G.LAYERS[0].c), 'far band drawn');
});
test('ground3DPlace: the distant band above the far band, fading in over its top; hidden without it', () => {
  const { G } = play('close', WIN); G.ground3DInit(); G.ground3DPlace(); assert.equal(G.GROUND.quads[4].visible, false);
  G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.resize(); G.ground3DPlace();
  const [, , , qDF, qD] = G.GROUND.quads, far = G.LAYERS[0], dist = G.LAYERS[2];
  const yOf = q => { const p = q.geometry.attributes.position.array; return [p[1], p[7]]; }, rowOf = cy => G.groundPoint(0, cy)[1];
  assert.equal(qD.visible, true); near(yOf(qD)[0], rowOf(0), 0.01, 'distant top at the far edge'); near(yOf(qD)[1], rowOf(far.y0), 0.01, 'meets the far band');
  near(yOf(qDF)[1], rowOf(far.y0 + dist.hB), 0.01, 'fades in over hB'); assert.equal(qD.material.map.image, dist.c);
  const col = qDF.geometry.attributes.color.array; assert.equal(col[3], 1); assert.equal(col[11], 0);
});
test('drawWorldLayer: the haze reaches into every band under it (distant and far)', () => {
  const { G } = play('close', WIN); G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.camSet(G.CAM_SET.find(k => k.k === 'haze'), 40, false); G.resize();
  G.CAM.init = false; G.updateCamera(1 / 60); const far = G.LAYERS[0]; assert.ok(far.y0 < 0.4 * G.RH, 'sanity: the far band starts inside the haze');
  const c = far.g; c.calls.length = 0; G.ctx = c; G.drawWorldLayer(far, 0, 0); G.ctx = G.mainCtx;
  const grad = c.calls.filter(k => k[0] === 'createLinearGradient').at(-1); near(grad[2], -far.y0, 1e-6); near(grad[4], 0.4 * G.RH - far.y0, 1e-6);
});
test('walls3DVisible: pieces beside the ground are kept while the distant band is wider', () => {
  const { G } = play('close', WIN); G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.resize(); G.walls3DPlace();
  near(G.WALLS3D.clip[1].constant, G.tiltHalfW(), 1e-9, 'side cut at the distant band'); assert.ok(G.tiltHalfW() > G.RW / 2);
});
test('camEdTop, camEdLimit: the screen top ends Behind\'s view, To screen top leaves the haze, Chase its distance', () => {
  const { G } = play('behind', WIN, true); G.CAM.init = false; G.updateCamera(1 / 60); G.CAM.w = 0;
  near(G.camEdTop(), 3.68 * 830, 30); G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6, false); G.resize();
  assert.equal(G.camEdLimit(), 'screen top', 'depth 6 is past the screen top');
  G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 2, false); G.resize(); assert.equal(G.camEdLimit(), 'ground depth');
  G.camSet(G.CAM_SET.find(k => k.k === 'hk'), 6.05, false); G.resize(); assert.equal(G.camEdLimit(), 'haze');
  const ahead = G.camEdAhead(); assert.ok(ahead > 100 && ahead < 220, String(ahead));
  G.camSet(G.CAM_SET.find(k => k.k === 'a'), 70, false); G.resize(); G.updateCamera(1 / 60); assert.equal(G.camEdTop(), Infinity, 'horizon on screen');
  G.setCamMode('low'); assert.equal(G.camEdLimit(), 'view distance');
});
test('lowTiles: out to 4000 m with 320 and 640 m tiles far away; within the texture cap', () => {
  const { G, b } = play('behind', {}, true); G.setCamMode('low');
  const at = R => { G.LOW_VAL.range = R; return G.lowTiles(b.x, b.y, b.h, 60); };
  const t12 = at(1200), t40 = at(4000), LV = G.lowLevels();
  assert.ok(t12.length < 110, `1200 m now draws fewer tiles than the 124 it drew with 160 m tiles at most: ${t12.length}`);
  assert.ok(t40.length <= 160, `4000 m: ${t40.length} tiles, about 1.3x what 1200 m drew before (124)`);
  assert.ok(Math.max(...t40.map(q => q.near)) > 2500, 'reaches far'); assert.ok(t40.length <= G.LOW_FIX.texCap, 'within the texture cap');
  for (const q of t40) { // a 640 m tile splits while its nearest point is within 1500 m, so its quarters reach 1500 + 640 x 1.42 m
    const M = LV[q.k].m;
    if (q.near < 600) { assert.ok(M <= 160, `${M} m tile at ${q.near} m`); }
    if (q.near > 1500 + 640 * Math.SQRT2) { assert.equal(M, 640, `${M} m tile at ${q.near} m`); }
  }
});

// --- zoom range x10 (GDD 11q-d) ---------------------------------------------------------------------
test('updateCamera: Zoom multiplies the tilted cameras\' zoom, 0.1x to 10x', () => {
  const { G } = play('behind'); G.CAM.init = false; G.updateCamera(1 / 60); const p1 = G.CAM.ppm;
  const d = G.CAM_SET.find(k => k.k === 'zoom'); assert.equal(d.min, 0.1); assert.equal(d.max, 10);
  G.camSet(d, 10, false); G.CAM.init = false; G.updateCamera(1 / 60); near(G.CAM.ppm, 10 * p1, 1e-9);
  G.camSet(d, 0.1, false); G.CAM.init = false; G.updateCamera(1 / 60); near(G.CAM.ppm, 0.1 * p1, 1e-9);
  assert.equal(G.camSet(d, 50, false), 10, 'clamped');
});
test('lowZoomFov: a telephoto lens: 60 deg at 10x is 6.6 deg; at most 150 deg', () => {
  const { G } = play('behind', {}, true); G.setCamMode('low');
  near(G.lowZoomFov(60), 60, 1e-9); G.LOW_VAL.zoom = 10; near(G.lowZoomFov(60), 6.6, 0.05);
  G.LOW_VAL.zoom = 0.1; assert.equal(G.lowZoomFov(60), 150); G.LOW_VAL.zoom = 2; const b = G.W.player; near(G.lowEye(b).fov, G.lowZoomFov(60 + G.CAM.w * 10 * G.LOW_VAL.wd / 100), 1e-9);
  G.LOW_VAL.zoom = 1;
});
test('camEdStep, camEdKey: T/G zoom x1.1 a step (Shift x1.01), 24 steps to 10x; 0 back to 1x', () => {
  const { G } = play('behind', {}, true); G.camEdOpen();
  near(G.camEdStep('KeyT', 1, true), 1.01, 1e-9); G.camEdKey('Digit0'); assert.equal(G.TILT.zoom, 1);
  for (let k = 0; k < 24; k++) { G.camEdStep('KeyT', 1); }
  assert.ok(G.TILT.zoom > 9.8 && G.TILT.zoom <= 10, String(G.TILT.zoom)); G.camEdStep('KeyT', 5); assert.equal(G.TILT.zoom, 10);
  G.camEdKey('Numpad0'); assert.equal(G.TILT.zoom, 1);
  G.setCamMode('low'); near(G.camEdStep('KeyG', 2), 1 / 1.21, 1e-9); G.camEdKey('Digit0'); assert.equal(G.LOW_VAL.zoom, 1);
});
test('UI.camRows: the Zoom slider moves in equal ratios, 1x in the middle; its box shows the factor', () => {
  const { G, $ } = play('behind'); G.W.paused = true; G.UI.camIn(true);
  const rg = $('cam_zoom'); assert.equal(+rg.min, -1); assert.equal(+rg.max, 1); assert.equal(+rg.value, 0);
  rg.value = '0.5'; rg.fire('input'); near(G.TILT.zoom, Math.sqrt(10), 1e-9); near(+rg.parentNode.querySelectorAll('input').find(e => e.type === 'number').value, 3.16, 1e-9);
  rg.value = '-1'; rg.fire('input'); near(G.TILT.zoom, 0.1, 1e-9);
});
test('drawWorldLayer: zoomed far out, the tilted ground uses the 320 and 640 m tiles', () => {
  const { G } = play('behind'); G.camSet(G.CAM_SET.find(k => k.k === 'zoom'), 0.1, false); G.CAM.init = false; G.updateCamera(1 / 60);
  const Ly = G.LAYERS[0]; G.ctx = Ly.g; G.drawWorldLayer(Ly, 0, 0); G.ctx = G.mainCtx;
  assert.ok(G.LOW.far.some(L => L.map.size > 0), 'far levels used'); assert.equal(G.TLV[0].map.size, 0, 'no 40 m tiles');
});

// --- Copy camera, Paste camera, cameras added to the game (GDD 11q-e) ------------------------------------------
const ADD = [{ id: 'add1', name: 'Low wide', base: 'low', values: { dist: 3.2, height: 0.9, fov: 75 } }, { id: 'add2', name: 'Far behind', base: 'behind', values: { a: 40, zoom: 0.5 } }];
test('camRound: a tenth of the slider step; 4 digits on a ratio slider; kept inside the slider', () => {
  const { G } = load(); const d = k => G.LOW_SET.find(x => x.k === k);
  assert.equal(G.camRound(d('dist'), 4.56789), 4.57); assert.equal(G.camRound(d('range'), 1234), 1230);
  assert.equal(G.camRound(d('zoom'), 1.0201234), 1.02); assert.equal(G.camRound(d('dist'), 99), 8);
});
test('camCode, camParse: a line for every camera but Top-down, read back to the same values', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'Mine', 'close', { a: 50 })] } });
  G.RIDER_VAL.fov = 71; G.CAM_VAL.behind.zoom = 2.5;
  for (const id of ['behind', 'close', 'rider', 'own1']) {
    const t = G.camCode(id); assert.match(t, /^SGPCAM1 \{/);
    const c = G.camParse(t); assert.equal(c.name, G.camName(id)); assert.equal(c.base, G.camBase(id));
    for (const k in c.values) near(c.values[k], G.camValues(id)[k], 0.03, id + ' ' + k); // rounded to a tenth of the slider step
  }
  assert.equal(G.camParse(G.camCode('rider')).values.fov, 71); assert.deepEqual(G.camParse(G.camCode('low')), { err: 'code' }, 'Chase: refused (GDD 11w)'); assert.equal(G.camParse(G.camCode('own1')).values.a, 50);
  assert.equal(G.camCode('chase'), null);
  const c = G.camParse('here it is: ' + G.camCode('behind') + ' thanks'); assert.equal(c.name, 'Behind', 'text around the line');
});
test('camParse: bad lines rejected; missing settings take the defaults, values kept inside the sliders', () => {
  const { G } = load();
  for (const t of ['', 'hello', '{"name":"X","base":"low"}', 'SGPCAM1 {broken', 'SGPCAM1 {"name":"X","base":"top"}', 'SGPCAM1 {"name":"  ","base":"low"}', 'SGPCAM1 null}', null]) {
    assert.deepEqual(G.camParse(t), { err: 'code' }, String(t));
  }
  const c = G.camParse('SGPCAM1 {"name":"A very long camera name","base":"rider","values":{"fwd":99,"fov":"x"}}');
  assert.equal(c.name, 'A very long ca'); assert.equal(c.values.fwd, 20); assert.equal(c.values.fov, G.RIDER_DEF.fov); assert.equal(c.values.zoom, 1);
  assert.deepEqual(G.camParse('SGPCAM1 {"name":"Low","base":"low","values":{}}'), { err: 'code' }, 'a camera made from Chase is refused (GDD 11w)');
});
test('ownPut, ownPaste, ownSaveAs: a pasted line becomes an own camera; a taken name and 6 kept ask as Save as new does', () => {
  const { G, env } = load();
  const t = 'SGPCAM1 {"name":"Low wide","base":"rider","values":{"up":-5}}';
  const o = G.ownPaste(t); assert.equal(o.id, 'own1'); assert.equal(o.base, 'rider'); assert.equal(o.values.up, -5); assert.deepEqual(o.saved, o.values);
  assert.equal(JSON.parse(env.ls.getItem('sgp_cams_own'))[0].name, 'Low wide');
  assert.equal(G.ownPaste(t).err, 'taken'); assert.equal(G.ownPaste(t, 'own1').id, 'own1'); assert.equal(G.OWN.list.length, 1);
  assert.deepEqual(G.ownPaste('nope'), { err: 'code' });
  const s = G.ownSaveAs('close', 'Copy'); assert.equal(s.base, 'close'); assert.notEqual(s.values, G.CAM_VAL.close, 'a copy');
  assert.equal(G.ownPut('', 'low', G.LOW_DEF).err, 'name');
  for (let n = 3; n <= 6; n++) { G.ownPut('C' + n, 'behind', G.CAM_DEF.behind); }
  assert.equal(G.ownPaste(t.replace('Low wide', 'Seventh')).err, 'full');
});
test('addLoad, camEntry, camOrder, camBase, camName: added cameras after Chase, before own cameras; bad entries dropped', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'Mine', 'behind')] } });
  assert.deepEqual(G.ADDED.list, [], 'none added yet'); assert.deepEqual(G.CAM_ADDED, []);
  G.addLoad([...ADD, ADD[0], { id: 'x1', name: 'Bad id', base: 'low' }, { id: 'add9', name: '', base: 'low' }, { id: 'add8', name: 'No base' }, null]);
  assert.deepEqual(G.camOrder(), ['behind', 'close', 'rider', 'nose', 'add2', 'own1', 'chase'], 'add1 is made from Chase: hidden (GDD 11w)');
  assert.equal(G.camEntry('add2').name, 'Far behind'); assert.equal(G.camEntry('own1').name, 'Mine'); assert.equal(G.camEntry('behind'), null);
  assert.equal(G.camBase('add1'), 'low'); assert.equal(G.camName('add2'), 'Far behind');
  const a = G.camEntry('add1'); assert.equal(a.values.dist, 3.2); assert.equal(a.values.side, 0, 'missing: default'); assert.deepEqual(a.saved, a.values);
  assert.equal(G.addLoad('x').length, 0, 'not a list');
});
test('addSave, camKeep, camValues: a player\'s changes to an added camera are kept (only what differs) and loaded again', () => {
  const { G, env } = load();
  G.addLoad(ADD); const a = G.camEntry('add2'); assert.equal(G.camValues('add2'), a.values);
  a.values.a = 45; assert.equal(G.camKeep('add2'), true); assert.deepEqual(JSON.parse(env.ls.getItem('sgp_cams_added')), { add2: { a: 45 } });
  G.addLoad(ADD); assert.equal(G.camEntry('add2').values.a, 45); assert.equal(G.camEntry('add2').saved.a, 40);
  const later = [{ id: 'add2', name: 'Far behind', base: 'behind', values: { a: 40, zoom: 0.4 } }];
  G.addLoad(later); assert.equal(G.camEntry('add2').values.zoom, 0.4, 'a later release changes what the player did not'); assert.equal(G.camEntry('add2').values.a, 45);
  env.ls.full = true; assert.equal(G.addSave(), false, 'storage full');
  env.ls.full = false; G.ownPut('Mine', 'behind', G.CAM_DEF.behind); G.ownGet('own1').values.a = 33; G.camKeep('own1');
  assert.equal(JSON.parse(env.ls.getItem('sgp_cams_own'))[0].values.a, 33, 'an own camera saves with the own cameras');
});
test('setCamMode, lowLoad, lowSave, lowReset, camSave: an added camera is tuned like Behind, kept, and Reset brings back the values as added', () => {
  const g = play('behind', {}, true); const { G, env, $ } = g; G.addLoad(ADD);
  G.setCamMode('add2'); assert.equal(G.CAM.mode, 'behind'); assert.equal(G.CAM.id, 'add2'); near(G.TILT.a, 40 * Math.PI / 180, 1e-6, 'tilt as added');
  G.W.paused = true; G.UI.camIn(true);
  assert.equal($('camTitle').textContent, 'Camera tuning (Far behind)'); assert.equal($('camRename').hidden, true); assert.equal($('camDelete').hidden, true); assert.equal($('camReset').textContent, 'Reset to defaults');
  const rg = $('cam_zMax'); rg.value = '28'; rg.fire('input'); assert.equal(G.camEntry('add2').values.zMax, 28); assert.equal(g.ls('sgp_cams_added').add2.zMax, 28);
  assert.equal(G.CAM_VAL.behind.zMax, G.CAM_DEF.behind.zMax, 'Behind keeps its own');
  $('camReset').click(); assert.equal(G.camEntry('add2').values.zMax, G.CAM_DEF.behind.zMax); assert.equal(G.camEntry('add2').values.a, 40); assert.deepEqual(g.ls('sgp_cams_added'), {});
  G.setCamMode('add1'); assert.equal(G.CAM.mode, 'low'); assert.equal(G.LOW_CUR, 'add1'); assert.equal(G.LOW_VAL.dist, 3.2);
  G.lowSet(G.LOW_SET.find(d => d.k === 'dist'), 5, true); assert.equal(g.ls('sgp_cams_added').add1.dist, 5); assert.equal(G.LOW_MINE.dist, G.LOW_DEF.dist, 'Chase keeps its own');
  G.lowReset(); assert.equal(G.LOW_VAL.dist, 3.2);
  G.setCamMode('low'); assert.equal(G.LOW_VAL.dist, G.LOW_DEF.dist); assert.equal(env.ls.getItem('sgp_cams_own'), null, 'nothing saved as own');
});
test('UI.camOpts, camCycle: added cameras on the start screen and in the C order before the own cameras', () => {
  const { G, $ } = play('behind', { storage: { sgp_cams_own: [own('own1', 'Mine', 'behind')] } }); G.addLoad(ADD);
  assert.equal(G.UI.camOpts(), true); const v = $('optCam').querySelectorAll('button').map(b => b.dataset.v);
  assert.deepEqual(v.slice(v.indexOf('rider')), ['rider', 'nose', 'add2', 'own1', 'chase'], 'add1 (made from Chase) not offered'); assert.equal(G.UI.camOpts(), false, 'unchanged');
  G.setCamMode('close'); G.camCycle(); assert.equal(G.CAM.id, 'add2', 'Rider and Nose cam skipped without 3D, add1 hidden'); assert.equal(G.UI.opts.cam, 'add2');
  G.camCycle(); assert.equal(G.CAM.id, 'own1');
});
test('UI.ownDialog, UI.ownDialogOk, UI.camClip: Copy camera shows the line; Paste camera adds it and switches to it', () => {
  const { G, $ } = play('close'); G.W.paused = true; G.UI.camIn(true);
  $('camCopy').click(); assert.equal(G.UI.ownDlgOpen(), true); assert.equal($('ownTitle').textContent, 'Copy camera');
  const line = $('ownCode').value; assert.equal(line, G.camCode('close')); assert.equal($('ownCode').hidden, false); assert.equal($('ownName').hidden, true); assert.equal($('ownOk').hidden, true);
  assert.equal($('ownCode').readOnly, true); assert.equal($('ownMsg').textContent, 'Select the line and copy it.'); assert.equal(G.UI.camClip(line), false, 'no clipboard here');
  $('ownCancel').click(); assert.equal(G.UI.ownDlgOpen(), false);
  $('camPaste').click(); assert.equal($('ownTitle').textContent, 'Paste camera'); assert.equal($('ownCode').value, ''); assert.equal($('ownCode').readOnly, false); assert.equal($('ownOk').textContent, 'Add');
  $('ownCode').value = 'nonsense'; G.UI.ownDialogOk(); assert.equal($('ownMsg').textContent, 'Not a camera code.'); assert.equal(G.OWN.list.length, 0);
  $('ownCode').value = line; $('ownOk').click(); assert.equal(G.UI.ownDlgOpen(), false); assert.equal(G.CAM.id, 'own1'); assert.equal(G.CAM.mode, 'close'); assert.equal(G.OWN.list[0].name, 'CLOSE'); assert.equal(G.HUD.m.t, 'CAMERA ADDED');
  G.UI.ownDialog('paste'); $('ownCode').value = line; G.UI.ownDialogOk(); assert.match($('ownMsg').textContent, /CLOSE exists\. Press Add again/); G.UI.ownDialogOk(); assert.equal(G.OWN.list.length, 1, 'replaced');
  G.UI.ownDialog('save'); assert.equal($('ownName').hidden, false); assert.equal($('ownCode').hidden, true); assert.equal($('ownOk').hidden, false); assert.equal($('ownCancel').textContent, 'Cancel');
  $('ownName').value = 'Two'; G.UI.ownDialogOk(); G.UI.ownDialog('paste'); $('ownCode').fire('keydown', { code: 'Escape' }); assert.equal(G.UI.ownDlgOpen(), false);
  G.setCamMode('chase'); assert.equal(G.UI.ownDialog('copy'), false, 'Top-down has nothing to copy');
});
test('UI.camClip: on the clipboard where the browser allows it, and the box says Copied', async () => {
  const { G, $ } = play('behind'); let got = null;
  globalThis.navigator ??= {}; const old = globalThis.navigator.clipboard;
  try {
    Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText: t => { got = t; return Promise.resolve(); } }, configurable: true });
    G.UI.ownDialog('copy'); await Promise.resolve(); await Promise.resolve();
    assert.equal(got, G.camCode('behind')); assert.match($('ownMsg').textContent, /^Copied\./);
    Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('blocked')) }, configurable: true });
    G.UI.ownDialog('copy'); await Promise.resolve(); await Promise.resolve(); assert.equal($('ownMsg').textContent, 'Select the line and copy it.', 'blocked: select it');
  } finally { Object.defineProperty(globalThis.navigator, 'clipboard', { value: old, configurable: true }); }
});

// --- Zoom out at speed (GDD 11q-f) -------------------------------------------------------------------------------
// the zoom (px/m) of the camera in use at kmh, snapped
const ppmAt = (G, kmh) => { G.W.player.v = kmh / 3.6; G.CAM.init = false; G.updateCamera(1 / 60); return G.CAM.ppm; };
test('speedZoom: 1 up to the start speed, s at 300 km/h, on in a straight line beyond', () => {
  const { G } = load();
  assert.equal(G.speedZoom(100 / 3.6, 2, 160), 1); assert.equal(G.speedZoom(160 / 3.6, 2, 160), 1);
  near(G.speedZoom(300 / 3.6, 2, 160), 2, 1e-9); near(G.speedZoom(230 / 3.6, 3, 160), 2, 1e-9, 'half way: half'); near(G.speedZoom(370 / 3.6, 2, 160), 1.5 + 1, 1e-9, 'beyond');
  near(G.speedZoom(300 / 3.6, 1, 0), 1, 1e-12, 'x1: never');
});
test('updateCamera: the default zoom out at speed keeps today\'s zoom within 3 % (Behind, CLOSE, Top-down at 1470 x 830)', () => {
  const S = 1037.5, old = { behind: v => Math.min(20, S / (30 + v * 0.5)), close: v => Math.min(30, S / (12 + v * 0.3)), chase: v => Math.min(24, S / (34 + v * 0.95)) };
  const { G } = play('behind', { width: 1470, height: 830 });
  for (const m of ['behind', 'close', 'chase']) {
    G.setCamMode(m);
    for (const kmh of [0, 100, 160, 200, 250, 300]) { const p = ppmAt(G, kmh), o = old[m](kmh / 3.6); assert.ok(Math.abs(p / o - 1) < 0.03, `${m} ${kmh} km/h: ${p} vs ${o}`); }
  }
});
test('updateCamera: Zoom out at speed x3 from 0 km/h shows a 3x shorter bike at 300 km/h; Zoom out from moves the start', () => {
  const { G } = play('behind'); const d = k => G.CAM_SET.find(x => x.k === k);
  G.camSet(d('zs'), 3, false); G.camSet(d('zFrom'), 0, false);
  near(ppmAt(G, 0) / ppmAt(G, 300), 3, 1e-9); near(ppmAt(G, 0) / ppmAt(G, 150), 2, 1e-9);
  G.camSet(d('zFrom'), 200, false); near(ppmAt(G, 0) / ppmAt(G, 200), 1, 1e-9); near(ppmAt(G, 0) / ppmAt(G, 300), 3, 1e-9);
  assert.equal(G.camSet(d('zs'), 9, false), 4); assert.equal(G.camSet(d('zFrom'), 400, false), 250);
});
test('lowZoomFov, lowEye: Chase at x2 has the view of Zoom 0.5x at 300 km/h, unchanged below the start speed', () => {
  const { G, b } = play('low', {}, true); G.LOW_VAL.zs = 2; G.LOW_VAL.zFrom = 100;
  near(G.lowZoomFov(60, 300 / 3.6), 2 * Math.atan(Math.tan(Math.PI / 6) * 2) * 180 / Math.PI, 1e-9); near(G.lowZoomFov(60, 50 / 3.6), 60, 1e-9);
  G.CAM.v = 300 / 3.6; G.CAM.w = 0; assert.ok(G.lowEye(b).fov > 80, 'wider at speed'); G.CAM.v = 0; near(G.lowEye(b).fov, 60, 1e-9);
});
test('camZsOld: a changed Zoom speed factor or Zoom base turns into the nearest Zoom out at speed, once, saved without zK', () => {
  const { G } = load();
  const s = { zK: 1, zBase: 30, zMax: 20 }; assert.equal(G.camZsOld(s, 'behind'), true);
  near(s.zs, 20 / (1037.5 / (30 + 250 / 3)), 1e-9); near(s.zFrom, (1037.5 / 20 - 30) * 3.6, 1e-9);
  assert.equal(G.camZsOld({ zK: 0.5, zBase: 30 }, 'behind'), false, 'the defaults: the new defaults');
  assert.equal(G.camZsOld({ zs: 2, zK: 1 }, 'behind'), false, 'already new'); assert.equal(G.camZsOld({ a: 40 }, 'close'), false);
  const g = load({ storage: { sgp_cam: { zK: 1.2 } } }); near(g.G.CAM_VAL.behind.zs, 20 / (1037.5 / (30 + 100)), 1e-9); // zK 1 was the default before 1.24.0: moved to the default
  const saved = JSON.parse(g.env.ls.getItem('sgp_cam')); assert.equal(saved.zK, undefined); near(saved.zs, g.G.CAM_VAL.behind.zs, 1e-9);
});
test('topSet, topReset, UI.camIn: Top-down has its own panel (zoom out at speed, start speed, Zoom), saved; no Adjust, Save as new or Copy', () => {
  const g = play('chase'); const { G, $ } = g; G.W.paused = true; G.UI.camIn(true);
  assert.equal($('pauseCam').hidden, false); assert.equal($('camTitle').textContent, 'Camera tuning (Top-down)');
  assert.ok($('camtop_zs')); assert.ok($('camtop_zoom')); assert.equal($('cam_a'), null, 'no tilted sliders');
  for (const id of ['camAdjust', 'camSaveNew', 'camCopy', 'camRename', 'camDelete']) { assert.equal($(id).hidden, true, id); }
  assert.equal($('camPaste').hidden, false);
  const rg = $('camtop_zs'); rg.value = '1.5'; rg.fire('input'); assert.equal(G.TOP_VAL.zs, 1.5); assert.equal(g.ls('sgp_cam_top').zs, 1.5);
  assert.equal(G.topSet(G.TOP_SET[1], 999, false), 250);
  $('camReset').click(); assert.deepEqual({ ...G.TOP_VAL }, { zs: 2.6, zFrom: 35, zoom: 1 }); assert.equal(g.ls('sgp_cam_top').zFrom, 35);
  G.topSet(G.TOP_SET[2], 2, true); assert.equal(load({ storage: { sgp_cam_top: { zoom: 2, zs: 'x' } } }).G.TOP_VAL.zoom, 2);
  G.setCamMode('behind'); G.UI.camSync(); assert.equal($('camAdjust').hidden, false); assert.equal($('camSaveNew').hidden, false); assert.ok($('cam_zs'));
});
test('camZoomV, camEdStep, camEdFrame: U/J step Zoom out at speed and show the view as at 300 km/h for a second', () => {
  const { G } = play('behind'); G.camEdOpen(); const p0 = ppmAt(G, 0);
  assert.equal(G.camZoomV(10), 10); near(G.camEdStep('KeyJ', 1), 1.45, 1e-9); near(G.camEdStep('KeyU', 1, true), 1.445, 1e-9, 'Shift: a tenth');
  assert.equal(G.CAMED.peek, 1); near(G.camZoomV(0), 300 / 3.6, 1e-9);
  G.updateCamera(0.0001); near(G.CAM.ppm, p0 / 1.445, 1e-6, 'shows 300 km/h while frozen'); assert.match(G.camEdLines()[8], /×1\.45 at 300 km\/h \(shown now\)/);
  G.camEdFrame(0.6); assert.ok(G.CAMED.peek > 0); G.camEdFrame(0.5); assert.equal(G.CAMED.peek, 0); assert.equal(G.CAM.init, false, 'snaps back');
  G.updateCamera(0.0001); near(G.CAM.ppm, p0, 1e-6); assert.equal(G.camZoomV(10), 10);
  G.camEdClose(); G.CAMED.peek = 1; assert.equal(G.camZoomV(10), 10, 'only while editing');
});
test('camCode, camParse: camera lines carry Zoom out at speed and its start speed; older lines take the defaults', () => {
  const { G } = load(); G.CAM_VAL.behind.zs = 2.2; G.CAM_VAL.behind.zFrom = 90;
  const c = G.camParse(G.camCode('behind')); assert.equal(c.values.zs, 2.2); assert.equal(c.values.zFrom, 90);
  const o = G.camParse('SGPCAM1 {"name":"Old","base":"rider","values":{"fwd":4}}'); assert.equal(o.values.zs, 1); assert.equal(o.values.zFrom, 100);
});
