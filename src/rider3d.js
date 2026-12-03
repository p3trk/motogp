// --- the Rider camera (GDD 11u): the rider's own view over the cockpit, at the eye Petr set up in Blender (the
// cockpit-view scene's Layout viewport, exported with the cockpit by tools/export_cockpit.py into COCKPIT). The world
// is Chase's 3D world (GDD 11o phase 6, the 'low' pipeline) seen from that eye; the camera is fixed to the bike, the
// horizon stays level and the cockpit rolls in the view (Horizon roll 0 %, the choice of GDD 11p 1h). The cockpit
// (yoke, bars, switches, tank, fairing, dash) is drawn first, with its own near plane and at a thousandth of its depth,
// so the GPU skips the world behind it; the screen glass is drawn last, over the road.
// The player's normal 3D bike is not drawn in this camera (the eye is inside it). Inside the code the camera is 'rider'.
const RIDER_SET = [
  { k: 'fwd', lbl: 'Eye forward', unit: 'cm', min: -20, max: 20, step: 1 },
  { k: 'up', lbl: 'Eye up', unit: 'cm', min: -20, max: 20, step: 1 },
  { k: 'side', lbl: 'Eye side', unit: 'cm', min: -20, max: 20, step: 1 }, // to the bike's right (+) or left (-)
  { k: 'down', lbl: 'Look down', unit: '°', min: 0, max: 30, step: 0.5 },
  { k: 'fov', lbl: 'Field of view (across)', unit: '°', min: 50, max: 100, step: 0.5 },
  { k: 'roll', lbl: 'Horizon roll', unit: '%', min: 0, max: 100, step: 5 }, // 0: the horizon level, the cockpit rolls; 100: the world tilts with the bike
  { k: 'body', lbl: 'Body motion', unit: '%', min: 0, max: 200, step: 5 }, // GDD 11u-b: the eye moves into corners, sways and vibrates with the rider
  { k: 'tuck', lbl: 'Tuck', unit: '%', min: 0, max: 100, step: 5 }, // GDD 11u-b: the eye goes down behind the screen on the straights
  { k: 'vib', lbl: 'Vibration', unit: 'px', min: 0, max: 4, step: 0.5 },
  ...LOW_SET.filter(d => ['range', 'haze', 'zoom', 'zs', 'zFrom', 'vv0', 'vv1', 'vs'].includes(d.k)), // shared with Chase (GDD 11q-b to 11s)
];
const RIDER_DEF = Object.freeze({ fwd: 0, up: 0, side: 0, down: COCKPIT.down, fov: COCKPIT.fov, roll: 15, body: 100, tuck: 100, vib: 1.5, range: 600, haze: 40, zoom: 1, zs: 1, zFrom: 100, vv0: 150, vv1: 330, vs: 100 });
const RIDER_KEY = 'sgp_cam_rider';
// RIDER_VAL: the values of the Rider camera in use, Rider's own (RIDER_MINE, saved in 'sgp_cam_rider') or an own or
// added camera made from Rider (RIDER_CUR is its id, as LOW_CUR for Chase)
const RIDER_VAL = Object.assign({}, RIDER_DEF);
try {
  const s = JSON.parse(localStorage.getItem(RIDER_KEY) || 'null');
  if (s && typeof s === 'object') for (const d of RIDER_SET) { const v = +s[d.k]; if (d.k in s && isFinite(v)) RIDER_VAL[d.k] = clamp(v, d.min, d.max); }
} catch { /* saved values unreadable or storage blocked: the defaults stay */ }
const RIDER_MINE = Object.assign({}, RIDER_VAL);
let RIDER_CUR = null;
// near: the cockpit pass's near plane (m), the bars are a few cm from the eye; dashHz: dash redraws a second;
// glass: the screen's tint and opacity; paint: the brightness (linear) of the model's red paint and of its light grey
// stripes, the team colours are scaled by the texel's brightness against these
const RIDER_FIX = { near: 0.02, far: 4, dashHz: 10, glass: [0x20262b, 0.2], paint: { red: 0.6, white: 0.5 } };
const RIDER = { ready: false, scene: null, glass: null, cam: null, meshes: [], mats: {}, dash: null, team: -1, body: { lean: null, tuck: 0, t: 0, off: [0, 0, 0] } };
// the rider's body under the camera (GDD 11u-b, measured on a real onboard, shots/reference/track): side and near: the
// eye's move to the inside of the turn and nearer the dash (m per degree of lean); lag: its delay (s); tuck: above v
// km/h with the throttle at least thr open, lean under lean degrees and no brake, the eye goes down and forward (m),
// in over tin seconds, out over tout; sway and vib: the view's turn (share of the screen height up and down and
// across, and degrees of roll) at full speed (full km/h), at about hz (three mixed frequencies each)
const RIDER_BODY = {
  side: 0.0025, near: 0.0015, lag: 0.3,
  tuck: { v: 200, thr: 0.9, lean: 10, down: 0.09, fwd: 0.05, tin: 0.7, tout: 0.4 },
  sway: { amp: 0.006, roll: 0.8, hz: [0.47, 0.61, 0.83] }, vib: { amp: 0.0017, roll: 0.3, hz: [11.3, 13.7, 17.1] }, full: 250, kerb: 1.5,
};

// puts the values of Rider (id null) or of own or added camera id made from it into RIDER_VAL; returns RIDER_VAL
function riderLoad(id) {
  const o = id ? camEntry(id) : null; RIDER_CUR = o ? id : null;
  return Object.assign(RIDER_VAL, o ? o.values : RIDER_MINE);
}
// where the values of the Rider camera in use are kept
function riderStore() { const o = RIDER_CUR && camEntry(RIDER_CUR); return o ? o.values : RIDER_MINE; }
// saves them; false when the storage is blocked or full
function riderSave() {
  if (RIDER_CUR && camEntry(RIDER_CUR)) { return camKeep(RIDER_CUR); }
  try { localStorage.setItem(RIDER_KEY, JSON.stringify(RIDER_MINE)); return true; } catch { return false; }
}
// sets one tuning value (display units), clamped, saved when asked; returns the value kept
function riderSet(d, v, save) {
  v = +v; if (!isFinite(v)) { v = RIDER_DEF[d.k]; }
  v = clamp(v, d.min, d.max); RIDER_VAL[d.k] = v; riderStore()[d.k] = v; visPair(d.k, v, RIDER_VAL, riderStore());
  if (save) { riderSave(); }
  return v;
}
// back to the defaults (an own camera: to its saved values; an added one: to the values as added), saved
function riderReset() {
  const o = RIDER_CUR && camEntry(RIDER_CUR);
  Object.assign(riderStore(), o ? o.saved : RIDER_DEF); Object.assign(RIDER_VAL, riderStore()); riderSave();
}
// the Rider camera is in use
function riderOn() { return CAM.mode === 'rider' && lowAvail(); }

// the rider's body for bike b over dt seconds: the lean followed with a lag, the tuck eased in and out; returns the
// eye's offset in bike metres (forward, left, up), scaled by the Body motion and Tuck sliders (GDD 11u-b)
function riderBody(b, dt) {
  const B = RIDER.body, P = RIDER_BODY, T = P.tuck, lean = b.lean || 0, deg = Math.abs(lean) * 180 / Math.PI;
  B.lean = B.lean === null || !CAM.init ? lean : B.lean + (lean - B.lean) * (1 - Math.exp(-dt / P.lag));
  B.t += dt;
  const on = b.v * 3.6 > T.v && (b.ctl ? b.ctl.thr : 0) >= T.thr && !(b.ctl && b.ctl.brk > 0.05) && deg < T.lean && !b.crashed;
  B.tuck = clamp(B.tuck + (on ? dt / T.tin : -dt / T.tout), 0, 1);
  const L = B.lean * 180 / Math.PI, a = Math.abs(L), w = RIDER_VAL.body / 100, k = sstep(B.tuck) * RIDER_VAL.tuck / 100;
  B.off = [P.near * a * w + T.fwd * k, -P.side * L * w, -P.near * a * w - T.down * k]; // positive lean turns right: the inside is the bike's right (-y)
  return B.off;
}
// smooth noise in -1..1 at time t: three mixed sines of the frequencies hz (seeded by phase), about 0.41 standard deviation
function riderNoise(t, hz, phase) {
  return (Math.sin(2 * Math.PI * hz[0] * t + phase) + Math.sin(2 * Math.PI * hz[1] * t + 2.1 * phase + 1) + Math.sin(2 * Math.PI * hz[2] * t + 3.7 * phase + 2)) / 3;
}
// the view's sway and vibration now (radians: up, across, roll) for bike b: slow sway at about 0.6 Hz and fine vibration
// above 10 Hz, growing with speed to full at 250 km/h, 1.5 times on a kerb, scaled by the Vibration and Body motion
// sliders; none while the game is still (paused, menus) or with Speed effects off (as the other cameras' shake)
function riderSway(b, vfov) {
  if (!fxLive() || b.crashed) { return [0, 0, 0]; }
  const P = RIDER_BODY, t = RIDER.body.t, kmh = b.v * 3.6, k = sstep(kmh / P.full) * RIDER_VAL.vib / 1.5 * RIDER_VAL.body / 100;
  T.project(b.x, b.y, b.i ?? -1, VIBP);
  const kerb = kmh > 50 && T.surface(VIBP.i, VIBP.s, VIBP.d) === SURF.KERB ? P.kerb : 1, f = vfov * Math.PI / 180, D = Math.PI / 180;
  const ch = (S, m, ph) => riderNoise(t, S.hz, ph) * m / 0.41; // m is the standard deviation
  return [0, 1, 2].map(i => k * (i < 2 ? ch(P.sway, P.sway.amp * f, i) + kerb * ch(P.vib, P.vib.amp * f, i + 3) : ch(P.sway, P.sway.roll * D, 2) + kerb * ch(P.vib, P.vib.roll * D, 5)));
}
// a point of the bike frame f (bike metres: +x forward, +y left, +z up) in the Chase frame
function riderPoint(f, p) { return [0, 1, 2].map(i => f.O[i] + f.X[i] * p[0] + f.Y[i] * p[1] + f.Z[i] * p[2]); }
// a vector made 1 long
function riderUnit(v) { const n = Math.hypot(...v) || 1; return v.map(k => k / n); }
// the eye, the view and the camera's up for bike b, in the Chase frame (sx, sy: shake in metres): the eye at
// COCKPIT.eye moved by the Eye sliders, fixed to the bike (lean, pitch); the view Look down below the bike's forward
// axis. Horizon roll 0: the camera's up is the world's, so the horizon stays level and the cockpit rolls; 1: the
// bike's up, so the world tilts. While the rider is down the camera stays and watches the rider (as Chase)
function riderEye(b, sx = 0, sy = 0) {
  const V = RIDER_VAL, fov = riderFov(V.fov);
  if (b.crashed && b.crash && LOW.eye) {
    const e = LOW.eye, r = b.crash.rd;
    return { eye: e, dir: [r.x - e[0], -r.y - e[1], 0.5 - e[2]], up: [0, 0, 1], fov };
  }
  const f = gl3DBikeFrame(b, lowMap, 1), E = COCKPIT.eye;
  const o = RIDER.body.off, eye = riderPoint(f, [E[0] + V.fwd / 100 + o[0], E[1] - V.side / 100 + o[1], E[2] + V.up / 100 + o[2] + kerbJolt(b)]); // the body's offset (GDD 11u-b), the kerb's bump (11z)
  const out = riderLook(f, V, eye, riderSway(b, fov), sx, sy); out.fov = fov;
  return out;
}
// the view from eye (Chase frame) on the bike frame f with the values V (Look down, Horizon roll): the view V.down
// below the bike's forward axis; roll 0: the camera's up is the world's (level horizon), 1: the bike's (the world
// tilts); sway [up, across, roll] in radians turns it a little; sx, sy (metres) shake the eye. Returns { eye, dir, up }
function riderLook(f, V, eye, sway, sx = 0, sy = 0) {
  const X = riderUnit(f.X), Z = riderUnit(f.Z), d = V.down * Math.PI / 180, cd = Math.cos(d), sd = Math.sin(d);
  const h = riderUnit([X[0], X[1], 0]), pitch = Math.asin(clamp(X[2], -1, 1)), dl = d - pitch; // level: below the horizontal heading
  const dir0 = [h[0] * Math.cos(dl), h[1] * Math.cos(dl), -Math.sin(dl)], dir1 = X.map((k, i) => k * cd - Z[i] * sd);
  const w = V.roll / 100, dir0w = riderUnit(dir0.map((k, i) => k + (dir1[i] - k) * w)), up0 = riderUnit([Z[0] * w, Z[1] * w, 1 - w + Z[2] * w]);
  const cross = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
  const r0 = riderUnit(cross(dir0w, up0)), [su, sa, sr] = sway; // sway and vibration (GDD 11u-b): small turns of the view
  const dir = riderUnit(dir0w.map((k, i) => k + up0[i] * su + r0[i] * sa));
  let up = up0.map((k, i) => k + r0[i] * sr); const dot = up[0] * dir[0] + up[1] * dir[1] + up[2] * dir[2];
  up = riderUnit(up.map((k, i) => k - dir[i] * dot));
  const right = riderUnit(cross(dir, up));
  return { eye: eye.map((k, i) => k + right[i] * sx + up[i] * sy), dir, up };
}
// the vertical field of view (deg) of the camera for fov degrees across the screen, through Zoom and zoom out at speed
function riderFov(fov) { return lowZoomFov(2 * Math.atan(Math.tan(fov * Math.PI / 360) / (VW / VH)) * 180 / Math.PI, CAM.v); }

// the cockpit's geometry for one role of COCKPIT: int16 positions, int8 normals, uint16 UVs
function riderGeometry(m) {
  const g = new THREE.BufferGeometry(), S = COCKPIT.posScale;
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(gl3DDecode(m.pos, Int16Array), q => q / S), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(gl3DDecode(m.nrm, Int8Array), 3, true));
  g.setAttribute('uv', new THREE.BufferAttribute(gl3DDecode(m.uv, Uint16Array), 2, true));
  g.setIndex(new THREE.BufferAttribute(gl3DDecode(m.idx, m.big ? Uint32Array : Uint16Array), 1));
  return g;
}
// a texture from a JPEG data URI: a 1 px dark grey until the image has loaded, then the image (no image where the
// page has none: unit tests)
function riderTexture(uri) {
  const c = mkCanvas(1, 1), g = c.getContext('2d'); g.fillStyle = '#292929'; g.fillRect(0, 0, 1, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (typeof Image === 'undefined') { return t; }
  const img = new Image();
  img.onload = () => { t.dispose(); t.image = img; t.needsUpdate = true; }; // dispose: the GPU allocates it again at the image's size
  img.src = uri;
  return t;
}
// the painted bodywork's material: the model's texture with its red paint turned into team colour 1 and its white
// stripe into team colour 2, keeping the texture's shading (GDD 11u question 2: fictional teams)
function riderPaintMaterial(tex) {
  const m = new THREE.MeshPhongMaterial({ map: tex, shininess: 50, specular: 0x333333 });
  const u = { c1: { value: new THREE.Color('#c8102e') }, c2: { value: new THREE.Color('#f4f4f4') } };
  m.userData.paint = u;
  m.onBeforeCompile = sh => {
    sh.uniforms.c1 = u.c1; sh.uniforms.c2 = u.c2;
    sh.fragmentShader = 'uniform vec3 c1; uniform vec3 c2;\n' + sh.fragmentShader.replace('#include <map_fragment>', [
      '#include <map_fragment>',
      '#ifdef USE_MAP',
      '  vec3 tx = sampledDiffuseColor.rgb; float mn = min(tx.r, min(tx.g, tx.b)), mx = max(tx.r, max(tx.g, tx.b)), rd = tx.r - max(tx.g, tx.b);',
      // red: how red the texel is; white: light and not red (the stripes, and the light blobs of the tank's pattern,
      // grey or beige), so the paint becomes the team's two colours with no third one left between them
      '  float red = smoothstep(0.08, 0.35, rd), white = smoothstep(0.2, 0.4, mn) * (1.0 - red);',
      `  diffuseColor.rgb = diffuseColor.rgb * (1.0 - red - white) + c1 * min(1.3, mx / ${RIDER_FIX.paint.red.toFixed(2)}) * red + c2 * min(1.2, mn / ${RIDER_FIX.paint.white.toFixed(2)}) * white;`,
      '#endif'].join('\n'));
  };
  return m;
}
// the material drawn at a thousandth of its depth: the cockpit, drawn first, is then nearer than anything in the world
// (the world's nearest things, 0.1 m away, are at about 0.1 of the depth range), so the GPU skips the world's pixels
// behind it; the cockpit's own parts keep their order
function riderNearDepth(m) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    if (prev) { prev.call(m, sh, r); }
    sh.fragmentShader = sh.fragmentShader.replace(/\}\s*$/, '  gl_FragDepth = gl_FragCoord.z * 0.001;\n}');
  };
  m.customProgramCacheKey = () => 'riderNear' + (m.userData.paint ? 'Paint' : '');
  return m;
}
// the scenes of the cockpit (the solid parts, and the screen glass on its own), their meshes placed by the bike's frame
// each frame, their own lights; built once
function riderInit() {
  if (RIDER.ready) { return RIDER; }
  RIDER.scene = new THREE.Scene(); RIDER.glass = new THREE.Scene(); RIDER.cam = new THREE.PerspectiveCamera(60, 1, RIDER_FIX.near, RIDER_FIX.far);
  RIDER.lights = gl3DAddLights(RIDER.scene);
  const M = RIDER.mats;
  M.yoke = new THREE.MeshPhongMaterial({ map: riderTexture(COCKPIT.yoke.tex), shininess: 40, specular: 0x444444 });
  M.bodyA = riderPaintMaterial(riderTexture(COCKPIT.bodyA.tex)); // the tank and fairing shell: team colours
  M.bodyB = new THREE.MeshPhongMaterial({ map: riderTexture(COCKPIT.bodyB.tex), shininess: 30, specular: 0x333333 }); // frame and engine parts as they are
  M.screen = new THREE.MeshBasicMaterial({ color: RIDER_FIX.glass[0], transparent: true, opacity: RIDER_FIX.glass[1], depthWrite: false, side: THREE.DoubleSide });
  M.dash = riderDashInit().mat;
  for (const k in M) { riderNearDepth(M[k]); }
  for (const role of ['yoke', 'bodyA', 'bodyB', 'dash', 'screen']) {
    const mesh = new THREE.Mesh(riderGeometry(COCKPIT[role]), M[role]); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = role === 'screen' ? 1 : 0;
    (role === 'screen' ? RIDER.glass : RIDER.scene).add(mesh); RIDER.meshes.push(mesh);
  }
  RIDER.ready = true;
  return RIDER;
}
// the player's team colours on the painted bodywork; returns whether they changed
function riderPaint(team) {
  if (RIDER.team === team) { return false; }
  const T = TEAMS[clamp(team | 0, 0, TEAMS.length - 1)];
  const u = RIDER.mats.bodyA.userData.paint; u.c1.value.set(T.c1); u.c2.value.set(T.c2);
  RIDER.team = team;
  return true;
}
// the dash display: a 256 x 128 canvas on the dash face (the exporter gives it flat UVs, left to right, bottom to top)
function riderDashInit() {
  if (RIDER.dash) { return RIDER.dash; }
  const c = mkCanvas(256, 128), tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  RIDER.dash = { c, g: c.getContext('2d'), tex, mat: new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), at: -1, key: '' };
  return RIDER.dash;
}
// the number of the 12 rpm lights lit at rpm: from 8,000 rpm to the redline (from GDD 11p 1g)
function riderRpmLights(rpm) { return clamp(Math.round((rpm - 8000) / (PHYS.redline - 8000) * 12), 0, 12); }
// the colour of rpm light k (0 = left), by the rpm it stands for: green to 14,000, yellow to 16,500, red above
function riderRpmColour(k) {
  const at = 8000 + (k + 1) / 12 * (PHYS.redline - 8000);
  if (at <= 14000) { return '#2bd14a'; }
  return at <= 16500 ? '#ffd21f' : '#ff3326';
}
// redraws the dash for bike b at most 10 times a second (now in ms), and only when what it shows changed: the rpm
// lights along the top (flashing at the limiter), the gear large on the left, the speed in km/h on the right
function riderDashDraw(b, now) {
  const D = riderDashInit();
  if (D.at >= 0 && now - D.at < 1000 / RIDER_FIX.dashHz) { return false; }
  D.at = now;
  const rpm = b.rpmVis || b.rpm || 0, lit = riderRpmLights(rpm), blink = rpm > PHYS.redline - 150 && Math.floor(now / 100) % 2 === 0;
  const kmh = Math.round(b.v * 3.6), key = lit + '|' + blink + '|' + b.gear + '|' + kmh;
  if (key === D.key) { return false; }
  D.key = key;
  const g = D.g; g.fillStyle = '#07090b'; g.fillRect(0, 0, 256, 128);
  for (let k = 0; k < 12; k++) { g.fillStyle = k < lit && !blink ? riderRpmColour(k) : '#1b1f24'; g.fillRect(14 + k * 19.5, 8, 15, 12); }
  g.fillStyle = '#e9edf0'; g.fillRect(10, 30, 236, 88); g.fillStyle = '#0a0c0e';
  g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = 'bold 76px monospace'; g.fillText(b.gear > 0 ? String(b.gear) : 'N', 62, 76);
  g.textAlign = 'right'; g.font = 'bold 44px monospace'; g.fillText(String(kmh), 236, 70); g.font = '16px monospace'; g.fillText('km/h', 236, 104);
  D.tex.needsUpdate = true;
  return true;
}
// draws the cockpit of bike b with the camera cam (its own near plane), placed by the bike's frame: glass false, the
// solid parts, first, before the world; glass true, the screen, last, over the world. Nothing while the rider is down
// (the camera watches the rider). Returns whether it drew
function riderCockpit(r, b, cam, glass = false) {
  if (b.crashed && b.crash) { return false; }
  riderInit();
  if (glass) { r.render(RIDER.glass, RIDER.cam); return true; }
  riderPaint(b.team); riderDashDraw(b, performance.now());
  const mat = gl3DMatrix(gl3DBikeFrame(b, lowMap, 1));
  for (const m of RIDER.meshes) { m.matrix.set(...mat); m.matrixWorld.copy(m.matrix); }
  const c = RIDER.cam; c.position.copy(cam.position); c.quaternion.copy(cam.quaternion); c.fov = cam.fov; c.aspect = cam.aspect;
  c.updateProjectionMatrix(); c.updateMatrixWorld();
  const ws = (az, el) => [Math.cos(az) * Math.cos(el), -Math.sin(az) * Math.cos(el), Math.sin(el)]; // the world's sun, as lowLights
  RIDER.lights.sun.position.set(...ws(SUN.az, SUN.el)); RIDER.lights.fill.position.set(...ws(SUN.az + Math.PI, 30 * Math.PI / 180));
  r.render(RIDER.scene, c);
  return true;
}
