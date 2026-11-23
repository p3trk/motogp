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
test('camBase, camName, camOrder: own cameras sit between Chase and Top-down', () => {
  const { G } = load({ storage: { sgp_cams_own: [own('own1', 'Wide', 'behind'), own('own2', 'Low', 'low')] } });
  assert.deepEqual(G.camOrder(), ['behind', 'close', 'low', 'own1', 'own2', 'chase']);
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
  assert.deepEqual(btns(), ['behind', 'close', 'low', 'own1', 'chase']); assert.equal(G.UI.camOpts(), false, 'unchanged');
  $('optCam').querySelector('[data-v="own1"]').click(); assert.equal(G.UI.opts.cam, 'own1');
  assert.equal($('optCam').querySelector('[data-v="own1"]').getAttribute('aria-pressed'), 'true');
  G.ownSaveAs('behind', 'Second'); assert.equal(G.UI.camOpts(), true); assert.deepEqual(btns(), ['behind', 'close', 'low', 'own1', 'own2', 'chase']);
});
test('UI.init: a start-screen camera that no longer exists falls back to Behind', () => {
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
test('UI.ownDialog, UI.ownDialogOk, UI.ownDlgOpen, UI.ownDlgClose: Save as new camera names it and switches to it', () => {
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
  near(G.camEdStep('KeyT', 1), 21, 1e-9, 'T zoom in'); near(G.camEdStep('KeyX', 1), 2.35, 1e-9, 'X ground wider');
  near(G.camEdStep('KeyS', 1, true), 1.305, 1e-9, 'Shift: a tenth'); assert.equal(G.camEdStep('KeyU', 1), null);
  for (let k = 0; k < 100; k++) { G.camEdStep('KeyR', 1); }
  assert.equal(G.CAM_VAL.behind.a, 70, 'never past the range');
});
test('camEdStep: Chase keys move distance, height, side, look and view', () => {
  const { G } = play('behind', {}, true); G.setCamMode('low');
  near(G.camEdStep('KeyW', 1), 4.4, 1e-9); near(G.camEdStep('KeyR', 1), 1.7, 1e-9); near(G.camEdStep('KeyD', 1), 0.1, 1e-9);
  near(G.camEdStep('ArrowLeft', 2), -0.1, 1e-9); near(G.camEdStep('KeyT', 1), 6.5, 1e-9); near(G.camEdStep('KeyZ', 1), 59, 1e-9);
  assert.equal(G.LOW_VAL.side, -0.1);
});
test('camEdLines: the camera name, each key pair with its value, and the other keys', () => {
  const { G } = play('behind', {}, true);
  let L = G.camEdLines(); assert.equal(L[0], 'CAMERA EDIT · Behind'); assert.equal(L[1], 'W S  camera distance  1.3'); assert.equal(L[2], 'R F  tilt  40 °');
  assert.equal(L.length, 11); assert.equal(L[6], 'Q E  ground depth  2.9'); assert.equal(L[7], 'I K  haze thinner, thicker  22 %'); assert.match(L[8], /^clear ahead ≈ \d+ m before the haze$/); assert.match(L.at(-1), /Enter save as new/);
  G.setCamMode('low'); L = G.camEdLines(); assert.equal(L[1], 'W S  closer, further  4.5 m'); assert.equal(L[3], 'A D  left, right  0 m'); assert.equal(L[4], 'T G  look down  6 °');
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
  assert.equal(G.camEdKey('KeyW'), true); assert.equal(G.CAMED.held.KeyW, 0); assert.equal(G.camEdKey('KeyU'), false);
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
  assert.equal(G.camEdStep('KeyE', 1), 650); assert.equal(G.camEdStep('KeyQ', 10), 300, 'never under 300 m');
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
