// --- the Nose cam (GDD 11x): the TV onboard look, a camera bolted to the bike's nose with no part of the bike in view,
// the picture tilting with the lean (Horizon roll 100 %), and one round gauge on the HUD (speed, lean, rpm, gears)
// instead of the dashboard (Petr's video, shots/reference/dash/). Drawn by Chase's 3D world, as Rider, but with no
// cockpit pass and without the player's bike, so it costs less than Chase. Inside the code the camera is 'nose'.
const NOSE_SET = [
  { k: 'fwd', lbl: 'Eye forward', unit: 'cm', min: -40, max: 40, step: 1 },
  { k: 'up', lbl: 'Eye up', unit: 'cm', min: -40, max: 40, step: 1 },
  { k: 'side', lbl: 'Eye side', unit: 'cm', min: -40, max: 40, step: 1 }, // to the bike's right (+) or left (-)
  { k: 'down', lbl: 'Look down', unit: '°', min: 0, max: 30, step: 0.5 },
  { k: 'fov', lbl: 'Field of view (across)', unit: '°', min: 50, max: 110, step: 0.5 },
  { k: 'roll', lbl: 'Horizon roll', unit: '%', min: 0, max: 100, step: 5 }, // 100: the world tilts with the bike; 0: the horizon level
  { k: 'vib', lbl: 'Vibration', unit: 'px', min: 0, max: 4, step: 0.5 },
  ...LOW_SET.filter(d => ['range', 'haze', 'zoom', 'zs', 'zFrom', 'vv0', 'vv1', 'vs'].includes(d.k)), // shared with Chase (GDD 11q-b to 11s)
];
const NOSE_DEF = Object.freeze({ fwd: 0, up: 0, side: 0, down: 4, fov: 80, roll: 100, vib: 1.5, range: 600, haze: 40, zoom: 1, zs: 1, zFrom: 100, vv0: 150, vv1: 330, vs: 100 });
const NOSE_KEY = 'sgp_cam_nose';
// NOSE_VAL: the values in use, the Nose cam's own (NOSE_MINE, saved in 'sgp_cam_nose') or an own or added camera made
// from it (NOSE_CUR is its id, as RIDER_CUR for Rider)
const NOSE_VAL = Object.assign({}, NOSE_DEF);
try {
  const s = JSON.parse(localStorage.getItem(NOSE_KEY) || 'null');
  if (s && typeof s === 'object') for (const d of NOSE_SET) { const v = +s[d.k]; if (d.k in s && isFinite(v)) NOSE_VAL[d.k] = clamp(v, d.min, d.max); }
} catch { /* saved values unreadable or storage blocked: the defaults stay */ }
const NOSE_MINE = Object.assign({}, NOSE_VAL);
let NOSE_CUR = null;
// eye: the camera on the nose in bike metres (forward, left, up); vib: the vibration's size as Rider's (RIDER_BODY.vib)
// gauge: its share of the screen height, its least size (css px) and the gap under it; lean: the lean arc's full scale
// and colour steps (deg); rpm: the rpm arc's start, colour steps and shift light (as the dashboard's)
const NOSE_FIX = {
  eye: [0.55, 0, 0.80],
  gauge: { share: 0.3, min: 200, pad: 16 },
  lean: { full: 64, steps: [[45, '#3ad17a'], [52, '#ffcf1f'], [58, '#ff8a1f'], [Infinity, '#e3312a']], big: 50 },
  rpm: { from: 4000, steps: [[14000, '#3ad17a'], [16500, '#ffcf1f'], [Infinity, '#e3312a']], shift: 17300 },
};
// t: the vibration's clock (s); tilt: the horizon's tilt on screen now (radians, + its right end down); base: the
// gauge's still parts, drawn once per size
const NOSE = { t: 0, tilt: 0, base: null };

// puts the values of the Nose cam (id null) or of own or added camera id made from it into NOSE_VAL; returns NOSE_VAL
function noseLoad(id) {
  const o = id ? camEntry(id) : null; NOSE_CUR = o ? id : null;
  return Object.assign(NOSE_VAL, o ? o.values : NOSE_MINE);
}
// where the values of the Nose cam in use are kept
function noseStore() { const o = NOSE_CUR && camEntry(NOSE_CUR); return o ? o.values : NOSE_MINE; }
// saves them; false when the storage is blocked or full
function noseSave() {
  if (NOSE_CUR && camEntry(NOSE_CUR)) { return camKeep(NOSE_CUR); }
  try { localStorage.setItem(NOSE_KEY, JSON.stringify(NOSE_MINE)); return true; } catch { return false; }
}
// sets one tuning value (display units), clamped, saved when asked; returns the value kept
function noseSet(d, v, save) {
  v = +v; if (!isFinite(v)) { v = NOSE_DEF[d.k]; }
  v = clamp(v, d.min, d.max); NOSE_VAL[d.k] = v; noseStore()[d.k] = v; visPair(d.k, v, NOSE_VAL, noseStore());
  if (save) { noseSave(); }
  return v;
}
// back to the defaults (an own camera: to its saved values; an added one: to the values as added), saved
function noseReset() {
  const o = NOSE_CUR && camEntry(NOSE_CUR);
  Object.assign(noseStore(), o ? o.saved : NOSE_DEF); Object.assign(NOSE_VAL, noseStore()); noseSave();
}
// the Nose cam is in use
function noseOn() { return CAM.mode === 'nose' && lowAvail(); }
// the vibration's clock runs on dt seconds
function noseTick(dt) { NOSE.t += dt; return NOSE.t; }
// the camera's vibration now (radians: up, across, roll) for bike b: Rider's fine vibration above 10 Hz (GDD 11u-b),
// growing with speed to full at 250 km/h, 1.5 times on a kerb, scaled by the Vibration slider; no slow sway (the
// camera is bolted to the bike); none while the game is still or with Speed effects off
function noseSway(b, vfov) {
  if (!fxLive() || b.crashed) { return [0, 0, 0]; }
  const P = RIDER_BODY, kmh = b.v * 3.6, k = sstep(kmh / P.full) * NOSE_VAL.vib / 1.5;
  T.project(b.x, b.y, b.i ?? -1, VIBP);
  const kerb = kmh > 50 && T.surface(VIBP.i, VIBP.s, VIBP.d) === SURF.KERB ? P.kerb : 1, f = vfov * Math.PI / 180;
  const ch = (m, ph) => riderNoise(NOSE.t, P.vib.hz, ph) * m / 0.41;
  return [k * kerb * ch(P.vib.amp * f, 3), k * kerb * ch(P.vib.amp * f, 4), k * kerb * ch(P.vib.roll * Math.PI / 180, 5)];
}
// the eye, the view and the camera's up for bike b in the Chase frame (sx, sy: shake in metres): on the nose
// (NOSE_FIX.eye moved by the Eye sliders), fixed to the bike, the view and roll as Rider's (riderLook). While the
// rider is down the camera stays and watches the rider. Keeps the horizon's tilt on screen for the gauge
function noseEye(b, sx = 0, sy = 0) {
  const V = NOSE_VAL, fov = riderFov(V.fov);
  if (b.crashed && b.crash && LOW.eye) {
    const e = LOW.eye, r = b.crash.rd; NOSE.tilt = 0;
    return { eye: e, dir: [r.x - e[0], -r.y - e[1], 0.5 - e[2]], up: [0, 0, 1], fov };
  }
  const f = gl3DBikeFrame(b, lowMap, 1), E = NOSE_FIX.eye;
  const eye = riderPoint(f, [E[0] + V.fwd / 100, E[1] - V.side / 100, E[2] + V.up / 100 + kerbJolt(b)]); // the kerb's bump (GDD 11z)
  const out = riderLook(f, V, eye, noseSway(b, fov), sx, sy); out.fov = fov;
  const d = out.dir, u = out.up; // the camera's right (dir x up): its rise is the horizon's tilt on screen
  NOSE.tilt = Math.asin(clamp(d[0] * u[1] - d[1] * u[0], -1, 1));
  return out;
}

// --- the gauge (GDD 11x 2), on the HUD layer
// the gauge's radius (css px) for a screen vh px tall
function noseGaugeR(vh) { return Math.max(NOSE_FIX.gauge.min, vh * NOSE_FIX.gauge.share) / 2; }
// the colour of a step list ([[upTo, colour], ...]) at value v
function noseStepCol(steps, v) { return steps.find(s => v <= s[0])[1]; }
// the lean arc's colour for deg degrees of lean; red while the tyres slide
function noseLeanCol(deg, slip) { return slip > 0.08 ? '#e3312a' : noseStepCol(NOSE_FIX.lean.steps, deg); }
// the rpm arc's share lit (0..1) at rpm, from 4,000 to the redline
function noseRpmShare(rpm) { return clamp((rpm - NOSE_FIX.rpm.from) / (PHYS.redline - NOSE_FIX.rpm.from), 0, 1); }
// the gauge's still parts for radius R (css px) at pixel ratio dpr: the see-through disc, the grey band, the thin outer
// ring, the ticks at 9, 12 and 6 o'clock and the black centre; a canvas 2.3 R across, made again only when R or dpr change
function noseGaugeBase(R, dpr) {
  const key = R + '|' + dpr;
  if (NOSE.base && NOSE.base.key === key) { return NOSE.base; }
  const S = Math.ceil(2.3 * R * dpr), c = mkCanvas(S, S), g = c.getContext('2d'), m = S / 2 / dpr;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const ring = (r, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(m, m, r, 0, TAU); g.stroke(); };
  g.fillStyle = 'rgba(14,18,22,.55)'; g.beginPath(); g.arc(m, m, R, 0, TAU); g.fill();
  ring(R * 0.93, R * 0.05, 'rgba(190,196,202,.35)'); ring(R, 1.5, 'rgba(235,240,245,.75)');
  g.strokeStyle = '#f4f6f8'; g.lineWidth = 2.5; g.beginPath();
  for (const [x, y] of [[-1, 0], [0, -1], [0, 1]]) { g.moveTo(m + x * R * 0.96, m + y * R * 0.96); g.lineTo(m + x * R * 1.13, m + y * R * 1.13); }
  g.stroke();
  g.fillStyle = 'rgba(42,47,52,.7)'; g.beginPath(); g.arc(m, m, R * 0.86, 0, Math.PI); g.fill(); // the darker lower band behind the gears
  g.fillStyle = 'rgba(5,7,9,.9)'; g.beginPath(); g.arc(m, m, R * 0.5, 0, TAU); g.fill();
  NOSE.base = { key, c, size: S / dpr };
  return NOSE.base;
}
// one bar of an arc around the gauge's centre (cx, cy): radius r, width w, from angle a0 to a1, in colour col
function noseSeg(cx, cy, r, w, a0, a1, col) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(cx, cy, r, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke(); }
// the lean arc for bike b: 16 bars a side from 12 o'clock towards the lean's side, each lit in the colour of the lean it
// stands for (red while sliding); the empty bars faint on both sides
function noseLeanArc(b, cx, cy, R) {
  const L = NOSE_FIX.lean, deg = Math.abs(b.lean || 0) * 180 / Math.PI, side = (b.lean || 0) < 0 ? -1 : 1;
  const n = 16, step = Math.PI / 2 / n, lit = Math.round(Math.min(deg, L.full) / L.full * n);
  for (let k = 0; k < n; k++) {
    for (const sd of [-1, 1]) {
      const a = -Math.PI / 2 + sd * k * step, on = sd === side && k < lit;
      noseSeg(cx, cy, R * 0.8, R * 0.13, a + sd * step * 0.12, a + sd * step * 0.88, on ? noseLeanCol((k + 1) / n * L.full, b.slip) : 'rgba(255,255,255,.07)');
    }
  }
  return lit;
}
// the rpm arc for bike b around the bottom of the centre, left to right, 30 bars in the dashboard's colours, flashing
// blue at the shift point (now: ms); returns the bars lit
function noseRpmArc(b, cx, cy, R, now) {
  const F = NOSE_FIX.rpm, rpm = b.rpmVis || b.rpm || 0, nr = 30, lit = Math.ceil(noseRpmShare(rpm) * nr), flash = rpm > F.shift && (now / 70 | 0) % 2;
  for (let k = 0; k < nr; k++) {
    const a = Math.PI - (k + 0.1) / nr * Math.PI, at = F.from + (k + 1) / nr * (PHYS.redline - F.from);
    let col = 'rgba(255,255,255,.08)'; if (k < lit) { col = flash ? '#4cc3ff' : noseStepCol(F.steps, at); }
    noseSeg(cx, cy, R * 0.56, R * 0.07, a, a - 0.8 / nr * Math.PI, col);
  }
  return lit;
}
// the gears 1 to 6 around the bottom, the one in use large and yellow; N in neutral, A with the automatic gearbox
function noseGears(b, cx, cy, R) {
  for (let g = 1; g <= 6; g++) {
    const a = (90 + (3.5 - g) * 19) * Math.PI / 180, on = g === b.gear, r = R * 0.73;
    txt(String(g), cx + Math.cos(a) * r, cy + Math.sin(a) * r, on ? R * 0.2 : R * 0.1, on ? gearCol(b) : 'rgba(220,190,60,.55)', on ? 800 : 600, 'center');
  }
  if (b.gear < 1) { txt('N', cx, cy + R * 0.73, R * 0.2, '#ffcf1f', 800, 'center'); }
  if (b.auto) { txt('A', cx + R * 0.5, cy + R * 0.8, R * 0.09, '#8d9aa4', 700, 'center'); }
}
// the horizon line and the needle at right angles to it, turned by the horizon's tilt t: the true level and vertical
// in the picture; the throttle (right, green) and brake (left, red) bars of controls ctl on the centre's middle line
function noseLevel(t, ctl, cx, cy, R) {
  const c = Math.cos(t), s = Math.sin(t);
  ctx.strokeStyle = 'rgba(235,240,245,.85)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (const k of [-1, 1]) { ctx.moveTo(cx + k * c * R * 0.5, cy + k * s * R * 0.5); ctx.lineTo(cx + k * c * R * 1.15, cy + k * s * R * 1.15); }
  ctx.stroke();
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(cx + s * R * 0.5, cy - c * R * 0.5); ctx.lineTo(cx + s * R * 1.18, cy - c * R * 1.18); ctx.stroke();
  const bw = R * 0.44, bh = Math.max(2, R * 0.035), thr = clamp(ctl.thr || 0, 0, 1), brk = clamp(ctl.brk || 0, 0, 1);
  ctx.fillStyle = '#7ed321'; ctx.fillRect(cx, cy - bh / 2, bw * thr, bh);
  ctx.fillStyle = '#e3312a'; ctx.fillRect(cx - bw * brk, cy - bh / 2, bw * brk, bh);
}
// the centre for bike b: km/h large and mph under it; from 50 deg of lean the lean large (in the lean arc's colour)
// with LEAN ANGLE and km/h under it
function noseCentre(b, cx, cy, R) {
  const deg = Math.abs(b.lean || 0) * 180 / Math.PI, kmh = Math.round(b.v * 3.6), big = deg >= NOSE_FIX.lean.big;
  const rows = big ? [Math.round(deg) + '°', 'LEAN ANGLE', String(kmh), 'km/h'] : [String(kmh), 'km/h', String(Math.round(kmh / 1.609344)), 'mph'];
  txt(rows[0], cx, cy - R * 0.22, R * 0.27, big ? noseLeanCol(deg, b.slip) : '#fff', 800, 'center');
  txt(rows[1], cx, cy - R * 0.06, R * 0.075, '#e9edf0', 700, 'center');
  txt(rows[2], cx, cy + R * 0.17, R * 0.17, '#fff', 700, 'center');
  txt(rows[3], cx, cy + R * 0.3, R * 0.065, '#c9d2d8', 600, 'center');
  return rows;
}
// the race number tab on the right of the gauge, the number of bike b in team colour 1 (fictional numbers and teams, GDD 15)
function noseTab(b, cx, cy, R) {
  const tx = cx + R * 1.06, tw = R * 0.62, th = R * 0.34, Tm = TEAMS[clamp(b.team | 0, 0, TEAMS.length - 1)];
  ctx.fillStyle = 'rgba(30,34,38,.85)'; ctx.fillRect(tx, cy - th / 2 + R * 0.12, tw, th);
  ctx.fillStyle = '#dfe6ec'; ctx.fillRect(tx + tw + 3, cy - th / 2 + R * 0.08, 3, th + R * 0.08);
  txt(String(b.num ?? ''), tx + tw / 2, cy + R * 0.12, th * 0.75, Tm.c1, 800, 'center', true);
}
// the gauge for bike b, centred across the screen, its bottom 16 px above the screen's edge: the still parts, then the
// moving ones (lean arc, rpm arc, gears, horizon line and needle with the pedal bars, centre, number tab). Returns its
// centre and radius
function drawNoseGauge(b) {
  const R = noseGaugeR(VH), cx = VW / 2, cy = VH - NOSE_FIX.gauge.pad - R * 1.13, base = noseGaugeBase(R, DPR);
  ctx.drawImage(base.c, cx - base.size / 2, cy - base.size / 2, base.size, base.size);
  noseLeanArc(b, cx, cy, R); noseRpmArc(b, cx, cy, R, performance.now());
  ctx.textBaseline = 'middle';
  noseGears(b, cx, cy, R); noseLevel(NOSE.tilt, b.ctl || {}, cx, cy, R); noseCentre(b, cx, cy, R); noseTab(b, cx, cy, R);
  ctx.textBaseline = 'alphabetic';
  return { cx, cy, R };
}
