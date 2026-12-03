// --- own cameras and Camera edit (GDD 11q). An own camera is a copy of Behind, CLOSE or Chase (its base) with its own
// values, saved under a name in localStorage 'sgp_cams_own' and picked like the built-in cameras (C, start screen,
// replay). Camera edit moves the camera in use with the keys, with the game frozen (Space plays it on autopilot).
const OWN_KEY = 'sgp_cams_own', OWN_MAX = 6, OWN_NAME_MAX = 14, OWN_BASES = ['behind', 'close', 'low', 'rider', 'nose'];
const OWN = { list: [] }; // { id: 'own1', name, base, values, saved }, values in the base's slider units

// the sliders of a camera base: Chase's or the tilted cameras'
function ownSet(base) { return { low: LOW_SET, rider: RIDER_SET, nose: NOSE_SET }[base] || CAM_SET; }
// a base's default values (display units)
function ownDefaults(base) { return { low: LOW_DEF, rider: RIDER_DEF, nose: NOSE_DEF }[base] || CAM_DEF[base]; }
// values for a base from src: each setting clamped to its slider, missing or unreadable ones taken from fill
function ownValues(base, src, fill) {
  const out = {}, s = src && typeof src === 'object' ? src : {};
  for (const d of ownSet(base)) { const v = +s[d.k]; out[d.k] = clamp(d.k in s && isFinite(v) ? v : fill[d.k], d.min, d.max); }
  return out;
}
// a saved own camera made safe (known base, id own<n>, name trimmed to 14 characters, values clamped), or null
function ownClean(o) {
  if (!o || typeof o !== 'object' || !OWN_BASES.includes(o.base) || !/^own\d+$/.test(o.id)) { return null; }
  const name = String(o.name ?? '').trim().slice(0, OWN_NAME_MAX); if (!name) { return null; }
  const values = ownValues(o.base, o.values, ownDefaults(o.base));
  return { id: o.id, name, base: o.base, values, saved: ownValues(o.base, o.saved, values) };
}
// reads the own cameras from localStorage: unusable entries and repeated ids dropped, at most 6
function ownLoad() {
  let s;
  try { s = JSON.parse(localStorage.getItem(OWN_KEY) || 'null'); } catch { s = null; } // unreadable or storage blocked: none
  const ids = new Set(), list = [];
  for (const o of Array.isArray(s) ? s.map(ownClean) : []) {
    if (o && !ids.has(o.id) && list.length < OWN_MAX) { ids.add(o.id); list.push(o); }
  }
  OWN.list = list;
  return list;
}
// writes the own cameras; false when the storage is blocked or full
function ownSave() { try { localStorage.setItem(OWN_KEY, JSON.stringify(OWN.list)); return true; } catch { return false; } }
// the own camera with this id, or null
function ownGet(id) { return OWN.list.find(o => o.id === id) || null; }
// the own camera with this name (spaces at the ends and letter case ignored), or null
function ownFind(name) { const n = String(name ?? '').trim().toLowerCase(); return OWN.list.find(o => o.name.toLowerCase() === n) || null; }
// the first free "My camera <n>"
function ownNextName() { let n = 1; while (ownFind('My camera ' + n)) { n++; } return 'My camera ' + n; }
// a new id, one above the highest in use
function ownNewId() { return 'own' + (1 + Math.max(0, ...OWN.list.map(o => +o.id.slice(3)))); }
// --- cameras added to the game (GDD 11q-e): lines made with Copy camera, in every player's game. Each is
// { id: 'add<n>', name, base, values } (values in the base's slider units, missing ones take the base's defaults).
const CAM_ADDED = Object.freeze([]);
// ADDED.list: { id, name, base, values, saved, added } like an own camera; saved are the values as added (Reset). The
// settings a player changed are kept in localStorage 'sgp_cams_added' as { id: { setting: value } }
const ADD_KEY = 'sgp_cams_added', ADDED = { list: [] };
// reads the added cameras from src (CAM_ADDED) with the player's changes; unusable entries and repeated ids dropped
function addLoad(src) {
  let s;
  try { s = JSON.parse(localStorage.getItem(ADD_KEY) || 'null'); } catch { s = null; } // unreadable or storage blocked: as added
  const mine = s && typeof s === 'object' ? s : {}, ids = new Set(), list = [];
  for (const a of Array.isArray(src) ? src : []) {
    const name = a && typeof a === 'object' ? String(a.name ?? '').trim().slice(0, OWN_NAME_MAX) : '';
    if (!name || !OWN_BASES.includes(a.base) || !/^add\d+$/.test(a.id) || ids.has(a.id)) { continue; }
    const saved = ownValues(a.base, a.values, ownDefaults(a.base));
    ids.add(a.id); list.push({ id: a.id, name, base: a.base, values: ownValues(a.base, mine[a.id], saved), saved, added: true });
  }
  ADDED.list = list;
  return list;
}
// writes the settings of the added cameras that differ from the values as added; false when the storage is blocked or full
function addSave() {
  const out = {};
  for (const a of ADDED.list) {
    const d = {}; for (const k in a.values) if (a.values[k] !== a.saved[k]) { d[k] = a.values[k]; }
    if (Object.keys(d).length) { out[a.id] = d; }
  }
  try { localStorage.setItem(ADD_KEY, JSON.stringify(out)); return true; } catch { return false; }
}
// the own or added camera with this id, or null for the built-in ones
function camEntry(id) { return ownGet(id) || ADDED.list.find(a => a.id === id) || null; }
// saves camera id's values where they are kept: with the added cameras or with the own cameras
function camKeep(id) { const o = camEntry(id); return o && o.added ? addSave() : ownSave(); }
// the base of camera id (an own or added camera's, or the built-in id itself)
function camBase(id) { const o = camEntry(id); return o ? o.base : id; }
// the name shown for camera id
function camName(id) { const o = camEntry(id); return o ? o.name : CAM_NAME[id]; }
// the C order: the built-in cameras, then the added cameras and the own cameras in the order made
function camOrder() { return CAM_ORDER.concat(camMine().map(o => o.id)); }
// the added and own cameras offered: not those made from Chase, which is no longer offered (GDD 11w; they stay saved)
function camMine() { return ADDED.list.concat(OWN.list).filter(o => o.base !== 'low'); }
// the values (display units) of camera id, the live object its sliders change; null for an unknown id
function camValues(id) {
  const o = camEntry(id); if (o) { return o.values; }
  if (id === 'low') { return LOW_CUR ? LOW_MINE : LOW_VAL; }
  if (id === 'rider') { return RIDER_CUR ? RIDER_MINE : RIDER_VAL; }
  if (id === 'nose') { return NOSE_CUR ? NOSE_MINE : NOSE_VAL; }
  return CAM_VAL[id] || null;
}
// saves the values of camera id as an own camera named name. replace: the id of the own camera it overwrites (same
// name, or the one picked when 6 are kept), which keeps its id and place. Returns the own camera, or { err } with err
// 'name' (empty name), 'taken' (another own camera has the name; o: that camera) or 'full' (6 kept, none to replace)
function ownSaveAs(id, name, replace) { return ownPut(name, camBase(id), camValues(id), replace); }
// keeps a copy of values (of base) as an own camera named name; replace and the result as ownSaveAs
function ownPut(name, base, vals, replace) {
  name = String(name ?? '').trim().slice(0, OWN_NAME_MAX); if (!name) { return { err: 'name' }; }
  const same = ownFind(name), r = replace ? ownGet(replace) : null;
  if (same && same !== r) { return { err: 'taken', o: same }; }
  if (!r && OWN.list.length >= OWN_MAX) { return { err: 'full' }; }
  const values = Object.assign({}, vals), o = r || { id: ownNewId() };
  Object.assign(o, { name, base, values, saved: Object.assign({}, values) });
  if (!r) { OWN.list.push(o); }
  ownSave();
  return o;
}
// renames own camera id; returns it, or { err } with 'name' (empty), 'taken' (another own camera has the name), 'gone'
function ownRename(id, name) {
  const o = ownGet(id); if (!o) { return { err: 'gone' }; }
  name = String(name ?? '').trim().slice(0, OWN_NAME_MAX); if (!name) { return { err: 'name' }; }
  const same = ownFind(name); if (same && same !== o) { return { err: 'taken', o: same }; }
  o.name = name; ownSave();
  return o;
}
// deletes own camera id; returns it, or null
function ownDelete(id) {
  const o = ownGet(id); if (!o) { return null; }
  OWN.list = OWN.list.filter(x => x !== o); delete CAM_VAL[id]; delete CAM_DEF[id];
  if (LOW_CUR === id) { lowLoad(null); }
  ownSave();
  return o;
}
ownLoad();
addLoad(CAM_ADDED);

// --- Copy camera and Paste camera (GDD 11q-e): one line of text, 'SGPCAM1 ' and the camera as JSON
const CAM_CODE = 'SGPCAM1';
// a value rounded to a tenth of its slider step (a Shift step), or to 4 digits on a slider that moves in ratios
function camRound(d, v) {
  const r = d.log ? +(+v).toPrecision(4) : +(Math.round(v / (d.step / 10)) * (d.step / 10)).toFixed(4);
  return clamp(r, d.min, d.max);
}
// the line for camera id, or null for an unknown id
function camCode(id) {
  const vals = camValues(id); if (!vals) { return null; }
  const base = camBase(id), values = {};
  for (const d of ownSet(base)) { values[d.k] = camRound(d, vals[d.k]); }
  return CAM_CODE + ' ' + JSON.stringify({ name: camName(id), base, values });
}
// reads a line (other text around it allowed) into { name, base, values }, or { err: 'code' }
function camParse(text) {
  const t = String(text ?? ''), i = t.indexOf(CAM_CODE), j = t.lastIndexOf('}');
  if (i < 0 || j < i) { return { err: 'code' }; }
  let o; try { o = JSON.parse(t.slice(i + CAM_CODE.length, j + 1)); } catch { return { err: 'code' }; }
  if (!o || typeof o !== 'object' || !OWN_BASES.includes(o.base) || o.base === 'low') { return { err: 'code' }; } // Chase is no longer offered (GDD 11w)
  const name = String(o.name ?? '').trim().slice(0, OWN_NAME_MAX); if (!name) { return { err: 'code' }; }
  return { name, base: o.base, values: ownValues(o.base, o.values, ownDefaults(o.base)) };
}
// adds the camera of a line as an own camera under its name; replace and the result as ownSaveAs, or { err: 'code' }
function ownPaste(text, replace) { const c = camParse(text); return c.err ? c : ownPut(c.name, c.base, c.values, replace); }

// --- Camera edit mode
// key -> [setting, direction] for each kind of camera; one press moves one slider step (Shift: a tenth)
const CAMED_KEYS = {
  tilt: { KeyW: ['p', -1], ArrowUp: ['p', -1], KeyS: ['p', 1], ArrowDown: ['p', 1], KeyR: ['a', 1], KeyF: ['a', -1], KeyA: ['bike', -1], ArrowLeft: ['bike', -1], KeyD: ['bike', 1], ArrowRight: ['bike', 1], KeyT: ['zoom', 1], KeyG: ['zoom', -1], KeyZ: ['wk', -1], KeyX: ['wk', 1], KeyQ: ['hk', -1], KeyE: ['hk', 1], KeyI: ['haze', -1], KeyK: ['haze', 1], KeyU: ['zs', -1], KeyJ: ['zs', 1] },
  low: { KeyW: ['dist', -1], ArrowUp: ['dist', -1], KeyS: ['dist', 1], ArrowDown: ['dist', 1], KeyR: ['height', 1], KeyF: ['height', -1], KeyA: ['side', -1], ArrowLeft: ['side', -1], KeyD: ['side', 1], ArrowRight: ['side', 1], KeyT: ['zoom', 1], KeyG: ['zoom', -1], KeyY: ['down', 1], KeyH: ['down', -1], KeyZ: ['fov', -1], KeyX: ['fov', 1], KeyQ: ['range', -1], KeyE: ['range', 1], KeyI: ['haze', 1], KeyK: ['haze', -1], KeyU: ['zs', -1], KeyJ: ['zs', 1] },
  rider: { KeyW: ['fwd', 1], ArrowUp: ['fwd', 1], KeyS: ['fwd', -1], ArrowDown: ['fwd', -1], KeyR: ['up', 1], KeyF: ['up', -1], KeyA: ['side', -1], ArrowLeft: ['side', -1], KeyD: ['side', 1], ArrowRight: ['side', 1], KeyT: ['zoom', 1], KeyG: ['zoom', -1], KeyY: ['down', 1], KeyH: ['down', -1], KeyZ: ['fov', -1], KeyX: ['fov', 1], KeyQ: ['range', -1], KeyE: ['range', 1], KeyI: ['haze', 1], KeyK: ['haze', -1], KeyU: ['zs', -1], KeyJ: ['zs', 1] }, // GDD 11u
};
CAMED_KEYS.nose = CAMED_KEYS.rider; // the Nose cam moves as Rider (GDD 11x)
const CAMED_HELP = [['W S', { tilt: 'camera distance', low: 'closer, further', rider: 'eye forward, back', nose: 'eye forward, back' }], ['R F', { tilt: 'tilt', low: 'up, down', rider: 'eye up, down', nose: 'eye up, down' }], ['A D', { tilt: 'bike lower, higher', low: 'left, right', rider: 'eye left, right', nose: 'eye left, right' }], ['T G', 'zoom in, out'], ['Y H', { low: 'look down', rider: 'look down', nose: 'look down' }], ['Z X', { tilt: 'ground narrower, wider', low: 'view narrower, wider', rider: 'view narrower, wider', nose: 'view narrower, wider' }], ['Q E', { tilt: 'ground depth', low: 'view distance', rider: 'view distance', nose: 'view distance' }], ['I K', { tilt: 'haze thinner, thicker', low: 'haze later, sooner', rider: 'haze later, sooner', nose: 'haze later, sooner' }], ['U J', 'zoom out at speed less, more']];
// on: editing; from: where it was entered ('play' riding, 'pause' the pause menu, 'replay'); start: the values then (undo);
// run: playing on autopilot; auto: the player's autopilot before; held: seconds each held key has been down
// peek: seconds left showing the view as at 300 km/h, after U or J (GDD 11q-f)
const CAMED = { on: false, from: null, start: null, run: false, auto: false, held: {}, rate: 8, delay: 0.25, peek: 0, peekT: 1 };
// the speed (m/s) the zoom out at speed uses: 300 km/h for a moment after U or J in Camera edit, else v (GDD 11q-f)
function camZoomV(v) { return CAMED.on && CAMED.peek > 0 ? 300 / 3.6 : v; }

// the key set of the camera in use
function camEdKind() { return cam3D(CAM.mode) ? CAM.mode : 'tilt'; }
// edit mode can be used: a session or a replay, a camera with sliders, not on a touch screen
function camEdCan() { return (UI.state === 'play' || UI.state === 'replay') && camMoves() && !TouchCtl.on; }
// a setting of the camera in use, display units
function camEdGet(d) { return cam3D(CAM.mode) ? lowV()[d.k] : camGet(d); }
// sets a setting of the camera in use (clamped and saved, as its slider does) and shows it at once; returns the value
function camEdPut(d, v) {
  if (CAM.mode === 'low') { return lowSet(d, v, true); }
  if (CAM.mode === 'rider') { return riderSet(d, v, true); }
  if (CAM.mode === 'nose') { return noseSet(d, v, true); }
  v = camSet(d, v, true); if (d.rs) { resize(); } CAM.init = false;
  return v;
}
// moves the setting of key code by n steps (fine: a tenth of a step); returns the new value, or null for other keys
function camEdStep(code, n, fine) {
  const m = CAMED_KEYS[camEdKind()][code]; if (!m) { return null; }
  const d = ownSet(CAM.mode).find(s => s.k === m[0]);
  if (d.k === 'zs') { CAMED.peek = CAMED.peekT; } // show it as at 300 km/h for a moment
  if (d.log) { return camEdPut(d, camEdGet(d) * (fine ? 1.01 : 1.1) ** (m[1] * n)); } // Zoom: in equal ratios (GDD 11q-d)
  return camEdPut(d, +(camEdGet(d) + m[1] * d.step * n * (fine ? 0.1 : 1)).toFixed(4));
}
// metres of road ahead of the bike before the haze starts: Chase, Haze start of the View distance; Behind and CLOSE,
// from the bike's row on the ground picture to the haze band, at the current zoom (GDD 11q-b)
function camEdAhead() {
  if (cam3D(CAM.mode)) { return lowV().range * lowV().haze / 100; }
  return Math.max(0, Math.min(RH * (1 - TILT.haze), camEdTop()) - tiltBikeH()) / CAM.ppm;
}
// the ground depth (canvas px) seen at the top of the screen now, Infinity when the horizon is on screen (GDD 11q-c)
function camEdTop() {
  const P = tiltP(), a = tiltA(), den = P * Math.cos(a) - VH * Math.sin(a);
  return den > 0 ? VH * P / den : Infinity;
}
// what ends the clear view (GDD 11q-c): Chase its View distance; Behind and CLOSE the top of the screen, the haze (To
// screen top, or a thick haze), or the Ground depth
function camEdLimit() {
  if (cam3D(CAM.mode)) { return 'view distance'; }
  if (camEdTop() < RH * (1 - TILT.haze)) { return 'screen top'; }
  return tiltAuto() ? 'haze' : 'ground depth';
}
// the edit panel's lines: title, one line per key pair with the setting's value, and the other keys
function camEdLines() {
  const kind = camEdKind(), set = ownSet(CAM.mode);
  const lines = ['CAMERA EDIT · ' + camName(CAM.id)];
  for (const [keys, what] of CAMED_HELP) {
    const label = typeof what === 'string' ? what : what[kind]; if (!label) { continue; } // a key pair this camera does not use
    const d = set.find(s => s.k === CAMED_KEYS[kind]['Key' + keys[0]][0]);
    const unit = d.unit && !d.unit.startsWith('×') ? ' ' + d.unit : '';
    let val = +camEdGet(d).toFixed(2) + unit;
    if (d.log) { val = '×' + camEdGet(d).toFixed(2); } else if (d.k === 'hk' && tiltAuto()) { val = 'to screen top'; }
    if (d.k === 'zs') { val = '×' + camEdGet(d).toFixed(2) + ' at 300 km/h' + (CAMED.peek > 0 ? ' (shown now)' : ''); }
    lines.push(`${keys}  ${label}  ${val}`);
  }
  lines.push(`clear ahead ≈ ${Math.round(camEdAhead())} m · limit: ${camEdLimit()}`);
  lines.push('Shift fine · Space ' + (CAMED.from === 'replay' ? 'play/pause' : 'autopilot/freeze'), '0 zoom ×1 · Enter save as new · Backspace undo · Esc done');
  return lines;
}
// enters edit mode: the game (or the replay) is frozen and the pause menu hidden; false when it cannot be used
function camEdOpen() {
  if (CAMED.on || !camEdCan()) { return false; }
  const b = W.player, held = W.paused ? 'pause' : 'play', from = UI.state === 'replay' ? 'replay' : held;
  Object.assign(CAMED, { on: true, from, start: Object.assign({}, camValues(CAM.id)), run: false, held: {}, auto: !!(b && b.autopilot) });
  if (from === 'replay') { RP.playing = false; } else { W.paused = true; $('pause').hidden = true; }
  if (document.activeElement && document.activeElement.blur) { document.activeElement.blur(); } // Space and Enter must not press the button that opened it
  UI.camEdShow(true);
  HUD.msg('CAMERA EDIT', camName(CAM.id), '#4cc3ff', 2);
  return true;
}
// leaves edit mode, keeping the changes: back to the pause menu, to riding or to the replay it came from; quiet: only
// switch it off (the session is ending)
function camEdClose(quiet) {
  if (!CAMED.on) { return false; }
  CAMED.on = false; CAMED.held = {}; CAMED.run = false;
  const b = W.player;
  if (CAMED.from !== 'replay' && b) { b.autopilot = CAMED.auto; }
  if (!quiet && UI.state === 'play' && CAMED.from === 'pause') { W.paused = true; $('pause').hidden = false; UI.camIn(camTuned()); }
  else if (!quiet && UI.state === 'play' && CAMED.from === 'play') { W.paused = false; }
  UI.camEdShow(false);
  return true;
}
// Space: plays the session on autopilot or freezes it again (a replay plays and pauses); returns whether it plays
function camEdRun() {
  if (CAMED.from === 'replay') { RP.toggle(); return RP.playing; }
  const b = W.player;
  CAMED.run = !CAMED.run; W.paused = !CAMED.run;
  if (b) { b.autopilot = CAMED.run || CAMED.auto; if (CAMED.run) { b.trainHold = false; } } // a bike held on the spot rides off
  return CAMED.run;
}
// Backspace: the camera back to its values when edit mode started
function camEdUndo() {
  const s = CAMED.start; if (!s) { return 0; }
  let n = 0;
  for (const d of ownSet(CAM.mode)) { if (d.k in s) { camEdPut(d, s[d.k]); n++; } }
  return n;
}
// a key pressed in edit mode; returns true when it was used
function camEdKey(code, fine) {
  if (code === 'Escape' || code === 'KeyV') { camEdClose(); return true; }
  if (code === 'Space') { camEdRun(); return true; }
  if (code === 'Backspace') { camEdUndo(); return true; }
  if (code === 'Digit0' || code === 'Numpad0') { camEdPut(ownSet(CAM.mode).find(d => d.k === 'zoom'), 1); return true; } // zoom back to 1x (GDD 11q-d)
  if (code === 'Enter' || code === 'NumpadEnter') { UI.ownDialog('save'); return true; }
  if (code === 'KeyC') { // another camera: edit goes on with it (every camera can be moved since Top-down went, GDD 11y)
    camCycle();
    if (camMoves()) { CAMED.start = Object.assign({}, camValues(CAM.id)); UI.camEdShow(true); } else { camEdClose(); }
    return true;
  }
  if (camEdStep(code, 1, fine) === null) { return false; }
  CAMED.held[code] = 0;
  return true;
}
// keydown for Camera edit: V enters it; while on, every key goes to it (the riding keys move the camera, no page
// scroll). Returns true when the key was taken, so the game does not see it
function camEdKeydown(e) {
  if (!CAMED.on) { return e.code === 'KeyV' && !e.repeat && (UI.state === 'play' || UI.state === 'replay') && camEdOpen(); }
  const used = !e.repeat && camEdKey(e.code, e.shiftKey);
  if (used || GAME_KEYS.has(e.code) || e.code in CAMED_KEYS.tilt || e.code in CAMED_KEYS.low || e.code in CAMED_KEYS.rider) { e.preventDefault(); }
  return true;
}
// every frame in edit mode: held keys keep moving the camera after a short delay (8 steps a second), the panel is
// refreshed, and edit mode ends when it can no longer be used (session over, replay closed)
function camEdFrame(dt) {
  if (!CAMED.on) { return false; }
  if (!camEdCan()) { camEdClose(true); return false; }
  const fine = !!(Input.k.ShiftLeft || Input.k.ShiftRight);
  for (const code of Object.keys(CAMED.held)) {
    if (!Input.k[code]) { delete CAMED.held[code]; continue; }
    CAMED.held[code] += dt;
    if (CAMED.held[code] > CAMED.delay) { camEdStep(code, CAMED.rate * dt, fine); }
  }
  if (CAMED.peek > 0) { CAMED.peek -= dt; if (CAMED.peek <= 0) { CAMED.peek = 0; CAM.init = false; } } // back to the real speed: snap the zoom
  UI.camEdShow(true);
  return true;
}
