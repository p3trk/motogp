// --- real-time 3D bikes (GDD 11l-b): three.js draws the bikes on a transparent canvas, in the tilted view.
// The 3D camera uses the same projection as worldToScreen (CSS perspective(P) rotateX(a)), so a bike lands where the
// road under it is. The bikes are composited after the road warp and the speed blur, as the 2D bikes are seen.
// If WebGL or three.js is missing, or the view is not tilted, the 2D sprites are drawn as before.
const GL3D = { ok: null, canvas: null, renderer: null, scene: null, cam: null, meshes: new Map(), geo: null, fog: null, fogU: { fogCa: { value: 0 }, fogSa: { value: 1 } } }; // meshes: bike -> its role meshes
function gl3DInit() {
  if (GL3D.ok !== null) return GL3D.ok;
  GL3D.ok = false;
  try {
    if (typeof THREE === 'undefined') return false;
    const canvas = document.createElement('canvas');
    // its own page layer between the world and the HUD: the browser composites it, no copy into the 2D canvas (GDD 11n)
    canvas.id = 'gl3d'; canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none';
    cv.after(canvas);
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, stencil: true }); // stencil: the bike shadows darken each pixel once (GDD 11r)
    renderer.setClearColor(0x000000, 0); renderer.autoClear = false; // gl3DDraw clears once, then draws the ground and the bikes
    GL3D.canvas = canvas; GL3D.renderer = renderer; GL3D.scene = new THREE.Scene(); GL3D.cam = new THREE.Camera();
    GL3D.lights = gl3DAddLights(GL3D.scene); // turned to the Chase camera each frame there (GDD 11o phase 6)
    GL3D.ok = true;
  } catch { /* no WebGL here: the 2D bikes are drawn */ }
  return GL3D.ok;
}
// the lights of the 3D scenes (bikes, walls): ambient, the sun from the viewer's side above, and a soft fill from the
// other side so the shadow side is not black; directions in the view frame (the walls scene turns them to the sun
// fixed in the world each frame, sunLightPlace); returns the sun and the fill
function gl3DAddLights(scene) {
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(0.35, -0.5, 0.8); scene.add(sun);
  const fill = new THREE.DirectionalLight(0xdfe8ff, 0.5); fill.position.set(-0.6, 0.4, 0.3); scene.add(fill);
  return { sun, fill };
}
// clip = M * [u, Y, Z, 1]; ndc = clip / w. Screen x = VW/2 + u*P/w, screen y = VH + Y*P/w, w = P - Z: the worldToScreen
// projection, with the road plane at height Y (down the screen) and Z (towards the viewer). Depth: nearer is smaller.
function gl3DProjection(P) {
  return [2 * P / VW, 0, 0, 0,
    0, -2 * P / VH, 1, -P,
    0, 0, -1, 0,
    0, 0, -1, P];
}
// a ground point (x, y) in metres, lifted z metres, in the projection frame (u, Y, Z) of gl3DProjection
function gl3DPlanePoint(x, y, z) {
  const [cx, cy] = worldToCanvas(x, y);
  const u = cx - RW / 2, v = cy - RH, hpx = z * CAM.ppm, a = tiltA(), sa = Math.sin(a), ca = Math.cos(a);
  return [u, v * ca - hpx * sa, v * sa + hpx * ca];
}
// the model frame of one bike: metres in the bike's own axes (+x forward, +y left, +z up) scaled by VS, placed on the road.
// map takes a game point (x, y, height z) into the drawing frame: the tilted camera's (default) or the Chase camera's
// (GDD 11o phase 6, lowMap), which draws at real size (VS 1)
function gl3DBikeFrame(b, map = gl3DPlanePoint, VS = PHYS.VS * CAM.boost) {
  const c = Math.cos(b.h), s = Math.sin(b.h);
  const O = map(b.x, b.y, 0);
  const sub = p => [p[0] - O[0], p[1] - O[1], p[2] - O[2]];
  const fw = sub(map(b.x + c, b.y + s, 0)), lf = sub(map(b.x - s, b.y + c, 0)), up = sub(map(b.x, b.y, 1));
  // lean: the bike rolls about its forward axis through the contact point, so the wheels stay on the road.
  // Positive lean is a right turn (core.js: curvature = G tan(lean) / v^2, which turns the heading clockwise on screen),
  // so the bike rolls to its right: the up axis moves to the right of the bike's centre line.
  const L = -(b.lean || 0), cl = Math.cos(L), sl = Math.sin(L);
  let X = fw, Y = lf.map((k, i) => k * cl + up[i] * sl), Z = up.map((k, i) => -lf[i] * sl + k * cl);
  // pitch from load transfer, about the rear axle (about 0.65 m behind the centre, estimated): nose up under acceleration
  const P = gl3DPitch(b), cp = Math.cos(P), sp = Math.sin(P);
  const Xw = X.map((k, i) => k * cp + Z[i] * sp), Zw = Z.map((k, i) => -X[i] * sp + k * cp);
  const Ow = O.map((k, i) => k + 0.65 * VS * (Xw[i] - X[i])); // keep the rear axle on its contact point while the bike pitches
  // a left-handed map (Chase's, which flips the game's y) would draw the model mirrored: its left axis is turned round
  // after the lean, so the lean keeps its direction (found on the Onboard branch, GDD 11p 1f)
  const det = fw[0] * (lf[1] * up[2] - lf[2] * up[1]) - fw[1] * (lf[0] * up[2] - lf[2] * up[0]) + fw[2] * (lf[0] * up[1] - lf[1] * up[0]);
  const Ys = det < 0 ? -VS : VS;
  return { O: Ow, X: Xw.map(k => k * VS), Y: Y.map(k => k * Ys), Z: Zw.map(k => k * VS) };
}
// a 4x4 row-major matrix whose columns are the bike's axes and whose last column is its origin
function gl3DMatrix(f) {
  return [f.X[0], f.Y[0], f.Z[0], f.O[0],
    f.X[1], f.Y[1], f.Z[1], f.O[1],
    f.X[2], f.Y[2], f.Z[2], f.O[2],
    0, 0, 0, 1];
}
// the exported model (src/bike3dmodel.js) in bike metres: decoded once, one indexed mesh per role
const GL3D_DARK = '#1b1b1b'; // the same dark as tools/render_bike_sprites.py
// pitch from load transfer (GDD 11l-b): acceleration moves weight to the rear (nose up), braking to the front (nose down).
// The chassis pitches until the suspension balances the moment: theta = m a h / K, with the pitch stiffness
// K = sum of k d^2 over the springs (k in N/m at the wheel, d the distance of that axle from the centre of mass).
// Values (GDD 11l-b, checked online 2026-11-17): fork 0.85-1.0 kg/mm per leg = 9 N/mm, so kf = 9000 N/m per leg
// (Cane Creek and VTR1000 spring-rate guides); centre of mass about 20 in = 0.5 m high and 52/48 front/rear (Tony
// Foale via Cycle World / msgroup); the rear wheel rate kr = 40000 N/m is an assumption (shock 80-160 N/mm times the
// linkage motion ratio squared), not a sourced figure.
const GL3D_PITCH = { h: 0.5, kf: 9000, df: 0.71, kr: 40000, dr: 0.76 };
function gl3DPitch(b) {
  const m = PHYS.massBike + PHYS.massRider, P = GL3D_PITCH;
  const K = 2 * P.kf * P.df * P.df + P.kr * P.dr * P.dr;
  return (b.aLong || 0) * m * P.h / K;
}
function gl3DDecode(s, Type) {
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) { u8[i] = bin.charCodeAt(i); }
  return new Type(u8.buffer);
}
function gl3DGeometry(role) {
  if (!GL3D.geo) GL3D.geo = {};
  if (!GL3D.geo[role]) {
    const m = BIKE3DMODEL[role], geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(gl3DDecode(m.pos, Float32Array), 3));
    geo.setIndex(new THREE.BufferAttribute(gl3DDecode(m.idx, Uint32Array), 1));
    if (m.morph) { // the rider's lean poses, baked in Blender with the hands on the grips (int16, BIKE3DMODEL.poseScale per metre)
      geo.morphAttributes.position = m.morph.map(t => new THREE.BufferAttribute(Float32Array.from(gl3DDecode(t, Int16Array), q => q / BIKE3DMODEL.poseScale), 3));
    }
    geo.computeVertexNormals();
    GL3D.geo[role] = geo;
  }
  return GL3D.geo[role];
}
// the rider's roles: skin, suit, the suit's stripes, and the helmet's shell, visor and trim. Only the player's bike has them (GDD 11l-b)
const GL3D_RIDER_ROLES = ['rider', 'suit', 'stripe', 'helmet', 'visor', 'trim'];
function gl3DColour(team, role) {
  const T = TEAMS[team];
  if (role === 'body') return T.c1;
  if (role === 'screen') return T.c2;
  if (role === 'suit') return T.suit;   // the team's suit (the team list in core.js: the design by name)
  if (role === 'stripe') return T.accent; // the suit's bands: the team's accent colour
  if (role === 'helmet') return T.helmet;
  if (role === 'trim') return T.suit;     // the helmet's stripe, sweeps and spoiler: the suit colour, so they show on the shell
  if (role === 'visor') return '#0d1116';
  if (role === 'rider') return '#d9b08c'; // skin: head, neck and hands
  return GL3D_DARK;
}
// the roles of the exported model: every entry with a mesh (not the pivots or the pose list); the rims are not roles of
// their own, they are joined into the body's mesh (gl3DBodyGeometry, GDD 11s)
const GL3D_RIMS = ['rimF', 'rimR'];
function gl3DRoles() { return Object.keys(BIKE3DMODEL).filter(r => BIKE3DMODEL[r] && BIKE3DMODEL[r].pos && !GL3D_RIMS.includes(r)); }
// the front wheel turns with steering about the vertical axis through its axle (the pivot in the exported model).
// Steer is positive for a right turn, and a right turn turns the front wheel to the right (negative bike y).
// Lock is 0.35 rad (20 degrees). Rotation is about the model's z axis, then the bike frame moves the result.
function gl3DWheelFrame(f, steer) {
  const th = -(steer || 0) * 0.35, c = Math.cos(th), sn = Math.sin(th), p = BIKE3DMODEL.pivot;
  const rp = [c * p[0] - sn * p[1], sn * p[0] + c * p[1], p[2]];           // the pivot after the turn, model metres
  const ax = [f.X, f.Y, f.Z];
  const X = f.X.map((_, i) => c * f.X[i] + sn * f.Y[i]);
  const Y = f.X.map((_, i) => -sn * f.X[i] + c * f.Y[i]);
  const O = f.O.map((o, i) => o + (p[0] - rp[0]) * ax[0][i] + (p[1] - rp[1]) * ax[1][i] + (p[2] - rp[2]) * ax[2][i]);
  return { O, X, Y, Z: f.Z };
}
// the finish of each role (GDD 11l-b): gloss on the bodywork and helmet, glass on the screen and visor, satin suit, a
// faint sheen on the tyres and dark parts (GDD 11s); the skin is matte
const GL3D_FINISH = {
  body: { specular: 0x9a9a9a, shininess: 70 }, screen: { specular: 0xffffff, shininess: 120, transparent: true, opacity: 0.85 },
  helmet: { specular: 0xaaaaaa, shininess: 90 }, trim: { specular: 0xaaaaaa, shininess: 90 },
  visor: { specular: 0xffffff, shininess: 140 }, suit: { specular: 0x222222, shininess: 30 }, stripe: { specular: 0x222222, shininess: 30 },
  wheel: { specular: 0x2a2a2a, shininess: 18 }, dark: { specular: 0x2a2a2a, shininess: 18 }
};
// a bike material, with the haze by distance along the ground like the walls (walls3DFog, gl3DHaze); the body's also
// turns the rims and shows the blur discs (gl3DSpinShader)
function gl3DMaterial(role, colour) {
  const opts = { color: new THREE.Color(colour), side: THREE.DoubleSide }, finish = GL3D_FINISH[role];
  const mat = walls3DFog(finish ? new THREE.MeshPhongMaterial(Object.assign(opts, finish)) : new THREE.MeshLambertMaterial(opts), GL3D.fogU);
  return role === 'body' ? gl3DSpinShader(mat) : mat;
}

// --- wheels that read as wheels (GDD 11s): the rims turn with the distance the bike moves (so a paused game or replay
// stands still), the front one also with the steering; above 20 km/h a blur disc fades in over each rim (75 % cover from
// 45 km/h) and the spokes' turn is held at 25 degrees a frame, so they never seem to run backwards. The rims and discs
// are part of the body's mesh (aRim: 0 body, 1 front rim, 2 rear rim, 3 front disc, 4 rear disc): no draw added.
// Discs: rings from the hub (6 cm) to the rim's barrel (18 cm), just outside the spokes on both sides (the spokes lie
// within 1.6 cm of the front wheel's middle, 3 cm of the rear's), team colour darkened to 55 %.
const GL3D_WHEEL = {
  rF: 0.275, rR: 0.307, step: 25 * Math.PI / 180, blurLo: 20 / 3.6, blurHi: 45 / 3.6, cover: 0.75,
  disc: { inner: 0.06, outer: 0.18, yF: 0.024, yR: 0.034, seg: 32, dark: 0.55 }
};
// the angles of a bike's wheels for this frame (radians, forward: the top moves forward) and the discs' cover (0..0.75):
// each wheel turns by the distance moved since the last frame over its radius, at most 25 degrees a frame
function gl3DWheelSpin(b) {
  const W = GL3D_WHEEL, w = b.wheels || (b.wheels = { x: b.x, y: b.y, f: 0, r: 0, cover: 0 });
  const d = Math.hypot(b.x - w.x, b.y - w.y);
  w.x = b.x; w.y = b.y;
  w.f = (w.f + Math.min(d / W.rF, W.step)) % (2 * Math.PI);
  w.r = (w.r + Math.min(d / W.rR, W.step)) % (2 * Math.PI);
  w.cover = W.cover * clamp(((b.v || 0) - W.blurLo) / (W.blurHi - W.blurLo), 0, 1);
  return w;
}
// a flat ring in the wheel's plane (x, z about the axle c, at the side offset y): positions and indices from base
function gl3DDisc(c, y, base) {
  const D = GL3D_WHEEL.disc, pos = [], idx = [];
  for (let k = 0; k < D.seg; k++) {
    const a = 2 * Math.PI * k / D.seg, ca = Math.cos(a), sa = Math.sin(a);
    pos.push(c[0] + D.inner * ca, c[1] + y, c[2] + D.inner * sa, c[0] + D.outer * ca, c[1] + y, c[2] + D.outer * sa);
    const i = base + 2 * k, j = base + 2 * ((k + 1) % D.seg);
    idx.push(i, i + 1, j + 1, i, j + 1, j);
  }
  return { pos, idx };
}
// the body's mesh: the bodywork (its vertices first, unchanged), the two rims and the four blur discs, each vertex
// marked by aRim; built once
function gl3DBodyGeometry() {
  if (!GL3D.geo) GL3D.geo = {};
  if (GL3D.geo.bodyAll) { return GL3D.geo.bodyAll; }
  const pos = [], idx = [], rim = [], D = GL3D_WHEEL.disc;
  const add = (p, ix, mark) => { const base = pos.length / 3; for (const v of p) { pos.push(v); } for (const i of ix) { idx.push(base + i); } for (let k = 0; k < p.length / 3; k++) { rim.push(mark); } };
  add(gl3DDecode(BIKE3DMODEL.body.pos, Float32Array), gl3DDecode(BIKE3DMODEL.body.idx, Uint32Array), 0);
  GL3D_RIMS.forEach((r, k) => { if (BIKE3DMODEL[r]) { add(gl3DDecode(BIKE3DMODEL[r].pos, Float32Array), gl3DDecode(BIKE3DMODEL[r].idx, Uint32Array), k + 1); } });
  for (const [c, y, mark] of [[BIKE3DMODEL.pivot, D.yF, 3], [BIKE3DMODEL.pivotR, D.yR, 4]]) {
    if (!c) { continue; }
    for (const side of [1, -1]) { const d = gl3DDisc(c, side * y, 0); add(d.pos, d.idx, mark); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('aRim', new THREE.BufferAttribute(new Float32Array(rim), 1));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  geo.computeVertexNormals();
  GL3D.geo.bodyAll = geo;
  return geo;
}
// the body material's turning (after the haze of walls3DFog): the vertex shader turns the rim vertices and normals
// about their axle (uSpin.x front, .y rear), then the front ones with the steering about the vertical through the front
// axle (uSpin.z, as gl3DWheelFrame); the fragment shader darkens the discs and drops their pixels by a 4 x 4 screen
// pattern (even; a gradient noise was tried and gave diagonal streaks), keeping the share uSpin.w. Uniforms per material, so per bike: userData.spin
function gl3DSpinShader(mat) {
  const fog = mat.onBeforeCompile, p = BIKE3DMODEL.pivot || [0, 0, 0], q = BIKE3DMODEL.pivotR || [0, 0, 0];
  const U = { uSpin: { value: [0, 0, 0, 0] }, uPivF: { value: p.slice() }, uPivR: { value: q.slice() } };
  mat.userData.spin = U;
  mat.onBeforeCompile = sh => {
    fog(sh);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = GL3D_SPIN_VS + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = rimTurn(objectNormal, vec3(0.0));')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed = rimTurn(transformed, vec3(1.0)); vRim = aRim;');
    sh.fragmentShader = GL3D_SPIN_FS + sh.fragmentShader
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (vRim > 2.5 && rimDither(gl_FragCoord.xy) >= uSpin.w) discard;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n if (vRim > 2.5) diffuseColor.rgb *= ' + GL3D_WHEEL.disc.dark.toFixed(2) + ';');
  };
  return mat;
}
// rimTurn(v, w): v a position (w 1) or a direction (w 0) in model metres, turned as its aRim says
const GL3D_SPIN_VS = `attribute float aRim; uniform vec4 uSpin; uniform vec3 uPivF; uniform vec3 uPivR; varying float vRim;
vec3 spinY(vec3 d, float a) { float c = cos(a), s = sin(a); return vec3(d.x * c + d.z * s, d.y, -d.x * s + d.z * c); }
vec3 turnZ(vec3 d, float a) { float c = cos(a), s = sin(a); return vec3(c * d.x - s * d.y, s * d.x + c * d.y, d.z); }
vec3 rimTurn(vec3 v, vec3 w) {
  if (aRim < 0.5) return v;
  bool front = aRim < 1.5 || (aRim > 2.5 && aRim < 3.5);
  vec3 c = (front ? uPivF : uPivR) * w, d = v - c;
  d = spinY(d, front ? uSpin.x : uSpin.y);
  if (front) d = turnZ(d, uSpin.z);
  return c + d;
}
`;
const GL3D_SPIN_FS = `uniform vec4 uSpin; varying float vRim;
float rimDither(vec2 f) {
  ivec2 q = ivec2(mod(f, 4.0));
  const float m[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
  return (m[q.x + 4 * q.y] + 0.5) / 16.0;
}
`;
// a bike's body material gets this frame's wheel angles, steering and disc cover
function gl3DSpinSet(mat, w, steer) {
  const u = mat.userData.spin;
  if (!u) { return; }
  const v = u.uSpin.value;
  v[0] = w.f; v[1] = w.r; v[2] = -(steer || 0) * 0.35; v[3] = w.cover;
}
// the bikes' haze for this frame: the haze colour of the ground, from near to far (haze depth), the depth taken along
// the ground (ca, sa: cos and sin of the tilt, as walls3DPlace) or from the eye (ca 0, sa 1: Chase); returns the fog
function gl3DHaze(ca, sa, near, far) {
  if (!GL3D.fog) { GL3D.fog = new THREE.Fog(0xc9d8de, near, far); }
  GL3D.fog.near = near; GL3D.fog.far = far; GL3D.fogU.fogCa.value = ca; GL3D.fogU.fogSa.value = sa;
  return GL3D.fog;
}
function gl3DMesh(b) { // one mesh per role for each bike, kept for that bike; team colours set here. Only the player's bike has a rider
  if (GL3D.meshes.has(b)) return GL3D.meshes.get(b);
  const roles = gl3DRoles().filter(role => !GL3D_RIDER_ROLES.includes(role) || b.isPlayer);
  const list = roles.map(role => {
    const geo = role === 'body' ? gl3DBodyGeometry() : gl3DGeometry(role);
    const mesh = new THREE.Mesh(geo, gl3DMaterial(role, gl3DColour(b.team, role))); mesh.userData.role = role;
    mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    GL3D.scene.add(mesh); return mesh;
  });
  // the tail light: a small box at the back of the bike, lit red while braking (gl3DDraw)
  const lightMat = walls3DFog(new THREE.MeshLambertMaterial({ color: 0x5a0d0a, emissive: 0x000000 }), GL3D.fogU);
  const light = new THREE.Mesh(gl3DLightGeometry(), lightMat);
  light.userData.role = 'light'; light.frustumCulled = false; light.matrixAutoUpdate = false;
  GL3D.scene.add(light); list.push(light);
  GL3D.meshes.set(b, list);
  return list;
}
// the tail light, in bike metres: at the rear end of the tail, measured on the exported model
function gl3DLightGeometry() {
  if (!GL3D.lightGeo) { const g = new THREE.BoxGeometry(0.05, 0.14, 0.04); g.translate(-0.74, 0, 0.88); GL3D.lightGeo = g; }
  return GL3D.lightGeo;
}
// a bike drawn in 3D: 3D is on, the view is tilted or Chase (GDD 11o phase 6), the bike is running (crashed and
// retired bikes stay 2D)
function gl3DOn(b) { return useBike3D() && (camTilted() || lowOn()) && !b.crashed && !b.dnf && gl3DInit(); }
// draws the bikes in list on the transparent canvas and composites it over the current frame
// bikes that have left the session (end of a race, a new session) lose their meshes; the others not drawn in 3D
// this frame (crashed, retired, out of view) are hidden, so no bike stays frozen on screen
function gl3DPrune(list) {
  const live = new Set(W.bikes);
  for (const [b, meshes] of GL3D.meshes) {
    const gone = !live.has(b);
    if (gone) { for (const m of meshes) { GL3D.scene.remove(m); m.material.dispose(); } GL3D.meshes.delete(b); continue; }
    if (!list.includes(b)) for (const m of meshes) m.visible = false;
  }
}
// the rider's pose for a lean: weights for the baked poses (BIKE3DMODEL.poseLean, radians), blending the two poses
// either side of the lean on its side of upright. The base mesh is the upright pose. The poses hang off to the inside
// of the turn with the hands on the grips and the feet on the pegs (tools/export_bike_models.py, pose_rider).
function gl3DPoseWeights(lean) {
  const P = BIKE3DMODEL.poseLean || [], w = P.map(() => 0), L = lean || 0;
  if (!P.length || L === 0) return w;
  const side = P.map((p, i) => [Math.abs(p), i]).filter(([, i]) => Math.sign(P[i]) === Math.sign(L)).sort((u, v) => u[0] - v[0]);
  const a = Math.abs(L);
  let lo = [0, -1];
  for (const hi of side) {
    if (a <= hi[0]) {
      const t = (a - lo[0]) / (hi[0] - lo[0]);
      w[hi[1]] = t;
      if (lo[1] >= 0) { w[lo[1]] = 1 - t; }
      return w;
    }
    lo = hi;
  }
  if (lo[1] >= 0) w[lo[1]] = 1; // beyond the last pose: hold it
  return w;
}
// one bike's meshes for this frame: placed on the road, the front wheel steered, the rider posed for the lean, and
// the tail light lit while braking, the wheels turned (GDD 11s), and its shadow added (near: within 60 m of the camera, GDD 11r); map and VS as gl3DBikeFrame
function gl3DPlaceBike(b, map = gl3DPlanePoint, VS = PHYS.VS * CAM.boost, near = true) {
  const f = gl3DBikeFrame(b, map, VS), mat = gl3DMatrix(f), wmat = gl3DMatrix(gl3DWheelFrame(f, b.ctl && b.ctl.steer));
  const pose = gl3DPoseWeights(b.lean), spin = gl3DWheelSpin(b);
  const braking = (b.ctl && b.ctl.brk > 0.3) && b.v > 5; // the same rule as the 2D brake glow (drawBike)
  const light = braking ? 0xff2a1a : 0x5a0d0a;
  for (const m of gl3DMesh(b)) {
    const role = m.userData.role;
    if (m.morphTargetInfluences) { pose.forEach((v, i) => { m.morphTargetInfluences[i] = v; }); }
    if (role === 'light') { m.material.color.setHex(light); m.material.emissive.setHex(braking ? light : 0x000000); }
    if (role === 'body') { gl3DSpinSet(m.material, spin, b.ctl && b.ctl.steer); }
    m.visible = true; m.matrix.set(...(role === 'wheel' ? wmat : mat)); m.matrixWorld.copy(m.matrix);
  }
  updateBikeMotion(b, performance.now()); // the fork and squat for the tyre spots (the 2D drawing moves them for 2D bikes)
  gl3DPlaceShade(b, f, map, VS, near, pose);
}

// --- the bike sits on the road (GDD 11r): its own shadow along the world sun, a dark spot under each tyre, and a faint
// soft patch under the bike. Model metres; the spots and the patch lie on the road, not leaned. All bikes' shades are
// drawn together, five draws whatever the number of bikes (one mesh per bike and part cost 25-35 % frame time with
// 22 bikes on the M4: the cost was the number of draws, not the triangles).
const GL3D_SHADE = {
  parts: { bike: ['body', 'rimF', 'rimR', 'dark'], wheel: ['wheel'], rider: ['rider', 'suit', 'helmet'] }, // the outline by frame; screen, visor, trim, stripes and light lie inside it
  alpha: 0.3, far: 60, cell: 0.04, cap: 40,                    // 30 % black (the scenery's are about 28 %); full shadow within 60 m of the camera
  spot: { len: 0.30, wide: 0.16, alpha: 0.6, rear: -0.72, grow: 0.3 }, // the front spot sits under the front axle (BIKE3DMODEL.pivot)
  patch: { len: 1.8, wide: 0.6, alpha: 0.15, side: 0.55 }
};
// the stencil numbers of WebGL (three.js passes them through; our bundle does not export its names)
const GL_STENCIL = { equal: 514, incr: 7682 };
// the soft round texture of the spots and the patch: black, opaque in the middle, fading out; drawn once
function gl3DSoftTexture() {
  if (GL3D.softTex) { return GL3D.softTex; }
  const c = mkCanvas(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  GL3D.softTex = new THREE.CanvasTexture(c);
  return GL3D.softTex;
}
// the material of one kind of shade: 'shadow' (flat black, each pixel darkened once through the stencil), 'spot' or
// 'patch' (the soft texture); all hazed like the bikes, none writes depth
function gl3DShadeMaterial(kind) {
  const opts = { transparent: true, depthWrite: false, side: THREE.DoubleSide };
  if (kind === 'shadow') {
    Object.assign(opts, { color: 0x000000, opacity: GL3D_SHADE.alpha, stencilWrite: true, stencilRef: 0, stencilFunc: GL_STENCIL.equal, stencilZPass: GL_STENCIL.incr });
  } else {
    Object.assign(opts, { map: gl3DSoftTexture(), opacity: GL3D_SHADE[kind].alpha });
  }
  return walls3DFog(new THREE.MeshBasicMaterial(opts), GL3D.fogU);
}
// a coarse copy of some roles' meshes joined into one, for their shadow: the vertices merged on a 4 cm grid (the
// first one of each cell is kept, with its pose offsets), the triangles that collapse or repeat dropped; a sixth of the
// triangles over the whole outline (the bike's body about half, the rider much less), within a few centimetres; built once per part. The roles joined have the same poses
// (the rider's) or none.
function gl3DShadeGeometry(roles) {
  if (!GL3D.shadeGeo) { GL3D.shadeGeo = {}; }
  const key = roles.join();
  if (GL3D.shadeGeo[key]) { return GL3D.shadeGeo[key]; }
  const acc = { cells: new Map(), pos: [], morph: [], tris: [], seen: new Set() };
  for (const role of roles) { gl3DShadeJoin(acc, gl3DGeometry(role)); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(acc.pos), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(acc.tris), 1));
  if (acc.morph.length) { geo.morphAttributes.position = acc.morph.map(a => new THREE.BufferAttribute(new Float32Array(a), 3)); }
  GL3D.shadeGeo[key] = geo;
  return geo;
}
// adds one mesh to the coarse shadow being built (acc: the grid cells so far, the kept positions and pose offsets, the
// triangles and the set of those already in): each vertex goes to its 4 cm cell, the first vertex of a cell is kept
function gl3DShadeJoin(acc, src) {
  const p = src.attributes.position.array, idx = src.index.array, poses = src.morphAttributes.position || [], cell = GL3D_SHADE.cell;
  poses.forEach((a, j) => { if (!acc.morph[j]) { acc.morph[j] = []; } });
  const rep = new Int32Array(p.length / 3);
  for (let i = 0; i < rep.length; i++) {
    const k = Math.round(p[3 * i] / cell) + ',' + Math.round(p[3 * i + 1] / cell) + ',' + Math.round(p[3 * i + 2] / cell);
    if (!acc.cells.has(k)) {
      acc.cells.set(k, acc.pos.length / 3); acc.pos.push(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      poses.forEach((a, j) => { acc.morph[j].push(a.array[3 * i], a.array[3 * i + 1], a.array[3 * i + 2]); });
    }
    rep[i] = acc.cells.get(k);
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = rep[idx[t]], b = rep[idx[t + 1]], c = rep[idx[t + 2]], k = [a, b, c].sort((u, v) => u - v).join();
    if (a !== b && b !== c && a !== c && !acc.seen.has(k)) { acc.seen.add(k); acc.tris.push(a, b, c); }
  }
}
// the shade meshes of all bikes, built once per scene: the shadows of the bikes and of their front wheels and the
// tyre spots and patches as instances (up to 40 bikes), the player's rider's shadow as one posed mesh; drawn among the
// transparent meshes before the screen: the patches, then the shadows, then the spots
function gl3DShade() {
  if (GL3D.shade && GL3D.shade.scene === GL3D.scene) { return GL3D.shade; }
  const S = GL3D_SHADE, make = (m, order) => { m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; m.userData.role = 'shade'; GL3D.scene.add(m); return m; };
  if (!GL3D.quadGeo) { GL3D.quadGeo = new THREE.PlaneGeometry(1, 1); }
  const inst = (geo, kind, order) => make(new THREE.InstancedMesh(geo, gl3DShadeMaterial(kind), S.cap), order);
  GL3D.shade = {
    scene: GL3D.scene,
    patch: inst(GL3D.quadGeo, 'patch', -3),
    bike: inst(gl3DShadeGeometry(S.parts.bike), 'shadow', -2),
    wheel: inst(gl3DShadeGeometry(S.parts.wheel), 'shadow', -2),
    rider: make(new THREE.Mesh(gl3DShadeGeometry(S.parts.rider), gl3DShadeMaterial('shadow')), -2),
    spot: inst(GL3D.quadGeo, 'spot', -1)
  };
  return GL3D.shade;
}
// a new frame of shades: no instances, no rider
function gl3DShadeBegin() {
  const sh = gl3DShade();
  for (const k of ['patch', 'bike', 'wheel', 'spot']) { sh[k].count = 0; }
  sh.rider.visible = false;
  return sh;
}
// the frame's shades are placed: the instance lists are sent; all of them hidden by the test switch PERF.noShade
function gl3DShadeEnd() {
  const sh = gl3DShade();
  for (const k of ['patch', 'bike', 'wheel', 'spot']) { sh[k].instanceMatrix.needsUpdate = true; sh[k].visible = !PERF.noShade && sh[k].count > 0; }
  if (PERF.noShade) { sh.rider.visible = false; }
  return sh;
}
// one instance more of a shade with the frame f (no more than the cap); written straight into the instance matrices,
// column by column (our bundle has no Matrix4)
function gl3DShadeAdd(inst, f) {
  if (inst.count >= GL3D_SHADE.cap) { return; }
  const a = inst.instanceMatrix.array, o = 16 * inst.count++;
  [f.X, f.Y, f.Z, f.O].forEach((v, j) => { a[o + 4 * j] = v[0]; a[o + 4 * j + 1] = v[1]; a[o + 4 * j + 2] = v[2]; a[o + 4 * j + 3] = j === 3 ? 1 : 0; });
}
// the drawing-frame point of the game point (x, y) on the road and the drawing-frame vectors of the game's unit x, y
// and height at that point (map is affine: the tilted cameras' plane or Chase's frame)
function gl3DGroundBasis(x, y, map) {
  const O = map(x, y, 0), sub = p => p.map((k, i) => k - O[i]);
  return { O, E: [sub(map(x + 1, y, 0)), sub(map(x, y + 1, 0)), sub(map(x, y, 1))] };
}
function gl3DDet(a, b, c) { return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
// a frame of the bike (gl3DBikeFrame or gl3DWheelFrame) flattened onto the road along the sun: every point is moved
// by its height (in game metres as drawn) times the sun's ground offset per metre (1.19, sunShadowDir without the
// scenery's height scale); points on the road stay where they are
function gl3DFlatten(f, b, map) {
  const { O, E } = gl3DGroundBasis(b.x, b.y, map), D = gl3DDet(E[0], E[1], E[2]);
  const [dx, dy] = sunShadowDir().map(k => k / WALL_HS);
  const flat = v => { // v in game units by Cramer's rule, moved onto the road, back into the drawing frame
    const gx = gl3DDet(v, E[1], E[2]) / D, gy = gl3DDet(E[0], v, E[2]) / D, gz = gl3DDet(E[0], E[1], v) / D;
    const sx = gx + gz * dx, sy = gy + gz * dy;
    return E[0].map((k, i) => k * sx + E[1][i] * sy);
  };
  const o = flat(f.O.map((k, i) => k - O[i]));
  return { O: O.map((k, i) => k + o[i]), X: flat(f.X), Y: flat(f.Y), Z: flat(f.Z) };
}
// the frames of the two tyre spots and the patch, flat on the road along the bike's heading (a plane of 1 x 1 scaled to
// the spot): the front spot under the front axle moved back by the fork, the rear one moved forward by the squat, each
// growing by up to 30 % with them; the patch between the tyres, moved to the inside of the turn with the lean
function gl3DContactSpots(b, map, VS) {
  const c = Math.cos(b.h), s = Math.sin(b.h), { O, E } = gl3DGroundBasis(b.x, b.y, map), S = GL3D_SHADE;
  const fw = E[0].map((k, i) => (k * c + E[1][i] * s) * VS), lf = E[0].map((k, i) => (-k * s + E[1][i] * c) * VS), up = E[2].map(k => k * VS);
  const at = (along, left, len, wide) => ({ O: O.map((k, i) => k + fw[i] * along + lf[i] * left), X: fw.map(k => k * len), Y: lf.map(k => k * wide), Z: up });
  const fk = b.fork || 0, sq = b.squat || 0, gf = 1 + S.spot.grow * fk / FORK_TRAVEL, gr = 1 + S.spot.grow * sq / SQUAT_TRAVEL;
  return {
    front: at(BIKE3DMODEL.pivot[0] - fk, 0, S.spot.len * gf, S.spot.wide * gf),
    rear: at(S.spot.rear + sq, 0, S.spot.len * gr, S.spot.wide * gr),
    patch: at(0, S.patch.side * Math.sin(b.lean || 0), S.patch.len, S.patch.wide)
  };
}
// adds a bike's shades (f: its frame, pose: the rider's pose weights): the patch and the tyre spots always; near the
// camera the shadow of the bike, of its front wheel (from its steered frame) and, on the player's bike, of the rider
function gl3DPlaceShade(b, f, map, VS, near, pose) {
  const sh = gl3DShade(), spots = gl3DContactSpots(b, map, VS);
  gl3DShadeAdd(sh.patch, spots.patch); gl3DShadeAdd(sh.spot, spots.front); gl3DShadeAdd(sh.spot, spots.rear);
  if (!near) { return; }
  const flat = gl3DFlatten(f, b, map);
  gl3DShadeAdd(sh.bike, flat); gl3DShadeAdd(sh.wheel, gl3DFlatten(gl3DWheelFrame(f, b.ctl && b.ctl.steer), b, map));
  if (b.isPlayer) {
    const r = sh.rider; r.matrix.set(...gl3DMatrix(flat)); r.matrixWorld.copy(r.matrix); r.visible = true;
    pose.forEach((v, i) => { r.morphTargetInfluences[i] = v; });
  }
}
// a bike near enough to the point (x, y) for its full shadow (GDD 11r: 60 m)
function gl3DShadeNear(b, x, y) { return Math.hypot(b.x - x, b.y - y) <= GL3D_SHADE.far; }
// show or hide the 3D layer; the style is written only when it changes
function gl3DShow(on) {
  const c = GL3D.canvas;
  if (!c || !c.style || GL3D.shown === on) return;
  GL3D.shown = on; c.style.display = on ? 'block' : 'none';
}
// the 3D canvas at the game canvas's size; resized only when the page size changes: setSize rewrites the canvas size
// every call, which reallocates the canvas
function gl3DSize() {
  const w = cv.width, h = cv.height;
  if (GL3D.w !== w || GL3D.h !== h) { GL3D.renderer.setPixelRatio(1); GL3D.renderer.setSize(w, h, false); GL3D.w = w; GL3D.h = h; }
}
function gl3DDraw(list) {
  if (!gl3DInit()) return false;
  gl3DPrune(list);
  const ground = ground3DOn(); // the ground is drawn on this canvas too (GDD 11o)
  gl3DShow(list.length > 0 || ground);
  if (!list.length && !ground) return false;
  const P = tiltP();
  gl3DSize();
  GL3D.cam.projectionMatrix.set(...gl3DProjection(P)); GL3D.cam.matrixWorldInverse.identity();
  let t = performance.now();
  gl3DShadeBegin(); for (const b of list) { gl3DPlaceBike(b, undefined, undefined, gl3DShadeNear(b, CAM.x, CAM.y)); } gl3DShadeEnd();
  GL3D.renderer.clear();
  if (ground) { ground3DRender(); }
  if (list.length) { // in the haze of the ground's far 22 % (drawWorldLayer, walls3DPlace), so no bike stays sharp where the track has faded
    const a = tiltA(), sa = Math.sin(a);
    GL3D.scene.fog = gl3DHaze(Math.cos(a), sa, (1 - TILT.haze) * RH * sa, RH * sa); // Haze depth (GDD 11q-b)
    GL3D.renderer.render(GL3D.scene, GL3D.cam); GL3D.scene.fog = null;
  }
  perfAdd('gl3d', t); PERF.gl3d = list.length;
  return true;
}
