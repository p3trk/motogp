// --- 3D ground (GDD 11o, phase 1): the ground bands (near and far, GDD 11a) are drawn by the GPU as textured planes
// in the three.js scene of the 3D bikes, with the same camera (gl3DProjection). This replaces projectTilted's one
// drawImage per screen row (about 1,000 a frame, the cost that held Chrome and Brave at 30 fps, GDD 11n). Speed vision
// (GDD 11s) is drawn over it on the HUD canvas.
// The sky stays on the 2D game canvas under the 3D layer. Classic graphics, Top-down and machines without WebGL keep
// the 2D projection.
const GROUND = { ready: false, scene: null, quads: [], tex: new Map() };

// the ground is drawn in 3D: tilted camera, 3D graphics, WebGL running
function ground3DOn() { return useBike3D() && camTilted() && gl3DInit(); }

// a point of the ground canvas (css px of RW x RH) in the projection frame of gl3DProjection: the road plane
function groundPoint(cx, cy) {
  const v = cy - RH, a = tiltA();
  return [cx - RW / 2, v * Math.cos(a), v * Math.sin(a)];
}

// one textured quad of the ground: canvas rect x0..x1, y0..y1 (css px), texture rows v0..v1 (1 = top of the image),
// alpha a0 at the top edge and a1 at the bottom edge (the far band fades in over the near band)
function groundQuad(q, x0, y0, x1, y1, v0, v1, a0, a1) {
  const pos = q.geometry.attributes.position.array, uv = q.geometry.attributes.uv.array, col = q.geometry.attributes.color.array;
  const corners = [[x0, y0, 0, v0, a0], [x1, y0, 1, v0, a0], [x1, y1, 1, v1, a1], [x0, y1, 0, v1, a1]];
  corners.forEach(([cx, cy, u, v, a], i) => {
    pos.set(groundPoint(cx, cy), i * 3); uv[i * 2] = u; uv[i * 2 + 1] = v;
    col[i * 4] = col[i * 4 + 1] = col[i * 4 + 2] = 1; col[i * 4 + 3] = a;
  });
  q.geometry.attributes.position.needsUpdate = q.geometry.attributes.uv.needsUpdate = q.geometry.attributes.color.needsUpdate = true;
  q.visible = true;
}

// a canvas as a texture, made again when the canvas changes size (three.js keeps the GPU storage at its first size)
function groundTexture(c) {
  let t = GROUND.tex.get(c);
  if (t && (t.userData.w !== c.width || t.userData.h !== c.height)) { t.dispose(); t = null; }
  if (!t) {
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
    t.userData.w = c.width; t.userData.h = c.height; GROUND.tex.set(c, t);
  }
  t.needsUpdate = true;
  return t;
}

// the meshes: the ground quads (near band, far band fading in, far band, and the distant ones), built once
function ground3DInit() {
  if (GROUND.ready) { return; }
  GROUND.scene = new THREE.Scene();
  for (let k = 0; k < 5; k++) { // near, near fading into far, far, far fading into distant, distant (GDD 11q-c)
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(8), 2));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(16), 4));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: k === 1 || k === 3, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = k; GROUND.scene.add(m); GROUND.quads.push(m);
  }
  GROUND.ready = true;
}

// places the ground quads for this frame from the band layout of resize() (LAYERS: far, near and, beyond 6 screens,
// distant)
function ground3DPlace() {
  const far = LAYERS[0], near = LAYERS[1], hN = near.h, hB = far.hB, hF = hN - hB;
  const [qN, qFade, qFar] = GROUND.quads;
  qN.material.map = groundTexture(near.c); qFade.material.map = qFar.material.map = groundTexture(far.c);
  qN.material.needsUpdate = qFade.material.needsUpdate = qFar.material.needsUpdate = !qN.userData.mapped;
  qN.userData.mapped = true;
  const fv = cy => 1 - (cy - far.y0) / far.h; // texture row of the far band at canvas row cy
  groundQuad(qN, near.x0, near.y0, near.x0 + near.w, near.y0 + hN, 1, 0, 1, 1);
  groundQuad(qFade, far.x0, RH - hN, far.x0 + far.w, RH - hF, fv(RH - hN), fv(RH - hF), 1, 0); // fades in from hF up to hN
  groundQuad(qFar, far.x0, far.y0, far.x0 + far.w, RH - hN, 1, fv(RH - hN), 1, 1);
  const dist = LAYERS[2], [qDFade, qDist] = GROUND.quads.slice(3);
  if (!dist) { qDFade.visible = qDist.visible = false; return; }
  qDFade.material.map = qDist.material.map = groundTexture(dist.c); qDFade.material.needsUpdate = qDist.material.needsUpdate = !qDist.userData.mapped; qDist.userData.mapped = true;
  const dv = cy => 1 - (cy - dist.y0) / dist.h, yF = far.y0; // the distant band fades in over the far band's top dist.hB rows
  groundQuad(qDFade, dist.x0, yF, dist.x0 + dist.w, yF + dist.hB, dv(yF), dv(yF + dist.hB), 1, 0);
  groundQuad(qDist, dist.x0, dist.y0, dist.x0 + dist.w, yF, 1, dv(yF), 1, 1);
}

// draws the ground and the walls (GDD 11o phase 2) on the 3D canvas, which gl3DDraw has just cleared and set
// the camera of
function ground3DRender() {
  ground3DInit(); ground3DPlace();
  const r = GL3D.renderer, walls = walls3DOn();
  r.render(GROUND.scene, GL3D.cam);
  if (walls) walls3DRender(r);
}

// behind the ground on the 2D game canvas: one haze colour, the colour the far ground fades into, so no sky shows above
// the far edge (Petr 2026-11-20: no sky for now; the sky is to be worked on later, GDD 11o phase 5)
function drawSky(g) {
  g.setTransform(ODPR, 0, 0, ODPR, 0, 0);
  g.fillStyle = '#c9d8de'; g.fillRect(0, 0, VW, VH);
}
