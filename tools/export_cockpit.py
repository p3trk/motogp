"""Export the cockpit for the Rider camera (GDD 11u) from Petr's cockpit-view scene.

Run from the project root (models/ is not in git):
  /Applications/Blender.app/Contents/MacOS/Blender -b \
      "models/Ducati_Lenovo_Team_MotoGP26/source/Ducati Lenovo Team/Ducati rider debranded without stand - cockpit view.blend" \
      -P tools/export_cockpit.py -- --js src/cockpit3d.js

The eye, the look and the lens come from the file's Layout viewport (the view Petr set up), so moving that view in
Blender and exporting again moves the Rider camera. The scene is put in the frame of the bike export
(tools/export_bike_models.py, tools/render_bike_sprites.place_scene): bike forward +X, left +Y, up +Z, scaled so the
bike is BIKE_LEN long and centred, so the cockpit sits where the game's bike sits.

Only what the camera can see is kept: triangles with a corner inside a cone of CONE degrees around the view and
within REACH metres of the eye (the camera is fixed to the bike, so the bike's lean only turns the picture about the
view axis; the cone covers every turn). Each part becomes one indexed mesh with its own role:
  yoke    Part3: top yoke, fork caps, clip-ons, grips, switches, levers   textured, full detail
  bodyA   Part1: tank, fairing shell                                     textured, paint recoloured by the game
  bodyB   Part4: frame, engine and other mechanical parts                textured as they are
  screen  Part2: windscreen                                              smoked glass
  dash    Part7: dash face                                               the game's dash texture (planar UVs)
Positions int16 (POS_SCALE per metre), normals int8, UVs uint16 (0..1), indices uint16/uint32, textures JPEG; all
base64, written to src/cockpit3d.js.
"""
import array
import base64
import math
import os
import sys
import tempfile

import bpy
import bmesh
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render_bike_sprites as rbs  # noqa: E402  (BIKE_LEN, the same frame as the bike export)

PARTS = {'Part3': 'yoke', 'Part1': 'bodyA', 'Part4': 'bodyB', 'Part2': 'screen', 'Part7': 'dash'}
CONE = 62          # deg: half angle of the kept cone around the view (fov up to 100 deg across, any roll, eye moved)
REACH = 3.0        # m from the eye
POS_SCALE = 8192   # int16 units per metre (range +-4 m)
TEX = {'yoke': 1024, 'bodyA': 1024, 'bodyB': 1024}   # texture sizes (px)
# marks left in the debranded textures, painted over with the colour at a nearby texel: role -> [(u0, v0, u1, v1, u, v)]
# (UV, v up): Part1's "brembo" text in the bottom right corner
MARKS = {'bodyA': [(0.90, 0.05, 0.99, 0.10, 0.95, 0.20)]}
BUDGET = {'bodyA': 6000, 'bodyB': 5000}   # triangles after the crop: the tank and fairing are smooth, the yoke keeps its detail


def script_args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return {argv[k].lstrip('-'): argv[k + 1] for k in range(0, len(argv) - 1, 2)}


def layout_view():
    """The Layout screen's 3D view: its camera matrix (world) and lens. The viewport's field of view at a lens of L mm
    is that of a camera with a 72 mm sensor (Blender's viewport zoom factor 2)."""
    best = None
    for scr in bpy.data.screens:
        for area in scr.areas:
            if area.type != 'VIEW_3D':
                continue
            for sp in area.spaces:
                if sp.type == 'VIEW_3D' and sp.region_3d.view_perspective == 'PERSP':
                    key = (scr.name == 'Layout', area.width * area.height)
                    if best is None or key > best[0]:
                        best = (key, sp.region_3d.view_matrix.inverted(), sp.lens)
    if best is None:
        raise SystemExit('no perspective 3D view in the file')
    return best[1], best[2]


def frame_matrix():
    """The matrix from the file's world to the game's bike frame: turn 90 degrees about Z (forward -Y becomes +X),
    scale to BIKE_LEN, centre on the origin in x and y (as render_bike_sprites.place_scene does)."""
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    turn = Matrix.Rotation(math.pi / 2, 4, 'Z')
    pts = [turn @ (o.matrix_world @ Vector(c)) for o in meshes for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    s = rbs.BIKE_LEN / (hi.x - lo.x)
    centre = (lo + hi) / 2 * s
    return Matrix.Translation((-centre.x, -centre.y, -lo.z * s)) @ Matrix.Scale(s, 4) @ turn, s


def cropped_mesh(obj, M, eye, fwd):
    """obj's evaluated mesh in the game frame, with only the triangles that have a corner in the view cone."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = obj.evaluated_get(dg).to_mesh().copy()
    obj.evaluated_get(dg).to_mesh_clear()
    me.transform(M @ obj.matrix_world)
    bm = bmesh.new()
    bm.from_mesh(me)
    cosc = math.cos(math.radians(CONE))

    def seen(v):
        d = v.co - eye
        n = d.length
        return n < REACH and (n < 0.05 or d.dot(fwd) > cosc * n)
    gone = [f for f in bm.faces if not any(seen(v) for v in f.verts)]
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(me)
    bm.free()
    return me


def decimated(me, tris):
    """me decimated (collapse, UVs kept) to about tris triangles; me itself when it has fewer."""
    me.calc_loop_triangles()
    if len(me.loop_triangles) <= tris:
        return me
    tmp = bpy.data.objects.new('tmp_dec', me)
    bpy.context.scene.collection.objects.link(tmp)
    dec = tmp.modifiers.new('Dec', 'DECIMATE')
    dec.ratio = tris / len(me.loop_triangles)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    out = tmp.evaluated_get(dg).to_mesh().copy()
    tmp.evaluated_get(dg).to_mesh_clear()
    bpy.data.objects.remove(tmp)
    bpy.data.meshes.remove(me)
    bm = bmesh.new()
    bm.from_mesh(out)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(out)
    bm.free()
    return out


def wrap01(u):
    """A texture coordinate in 0..1 (repeats folded back in, as the texture repeats)."""
    return u - math.floor(u) if u < -0.0001 or u > 1.0001 else min(1.0, max(0.0, u))


def mesh_arrays(me, planar=None):
    """Indexed arrays from a triangulated mesh: one vertex per (corner position, uv, normal)."""
    me.calc_loop_triangles()
    uvl = me.uv_layers.active.data if me.uv_layers.active else None
    normals = me.corner_normals
    keys, pos, nrm, uv, idx = {}, [], [], [], []
    for t in me.loop_triangles:
        for li in t.loops:
            vi = me.loops[li].vertex_index
            co = me.vertices[vi].co
            n = normals[li].vector
            if planar:
                u, v = planar(co)
            elif uvl:
                u, v = uvl[li].uv
            else:
                u = v = 0.0
            u, v = wrap01(u), wrap01(v)
            k = (vi, round(u, 4), round(v, 4), round(n.x, 2), round(n.y, 2), round(n.z, 2))
            if k not in keys:
                keys[k] = len(pos) // 3
                pos.extend(co)
                nrm.extend(n)
                uv.extend((u, v))
            idx.append(keys[k])
    return pos, nrm, uv, idx


def b64(arr):
    return base64.b64encode(arr.tobytes()).decode('ascii')


def base_image(obj):
    """The image wired to the Base Color of obj's material."""
    mat = obj.material_slots[0].material
    for link in mat.node_tree.links:
        if link.to_socket.name == 'Base Color' and link.from_node.type == 'TEX_IMAGE':
            return link.from_node.image
    return None


def uv_mask(uv, idx, size, grow=4):
    """The texels (size x size, Blender's rows bottom to top) under the triangles' UVs, grown by grow px so the
    texture's smoothing and mipmaps never reach a blanked texel."""
    import numpy as np
    m = np.zeros((size, size), dtype=bool)
    P = np.array(uv, dtype=np.float64).reshape(-1, 2) * (size - 1)
    for k in range(0, len(idx), 3):
        a, b, c = P[idx[k]], P[idx[k + 1]], P[idx[k + 2]]
        x0, y0 = int(max(0, math.floor(min(a[0], b[0], c[0])))), int(max(0, math.floor(min(a[1], b[1], c[1]))))
        x1, y1 = int(min(size - 1, math.ceil(max(a[0], b[0], c[0])))), int(min(size - 1, math.ceil(max(a[1], b[1], c[1]))))
        ys, xs = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-12:
            m[y0:y1 + 1, x0:x1 + 1] = True     # a sliver: its box
            continue
        l1 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / d
        l2 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / d
        e = 1.5 / max(1.0, abs(d) ** 0.5)      # about a texel of tolerance
        m[y0:y1 + 1, x0:x1 + 1] |= (l1 >= -e) & (l2 >= -e) & (1 - l1 - l2 >= -e)
    for _ in range(grow):
        g = m.copy()
        g[1:] |= m[:-1]; g[:-1] |= m[1:]; g[:, 1:] |= m[:, :-1]; g[:, :-1] |= m[:, 1:]
        m = g
    return m


def jpeg_b64(img, size, mask=None, marks=()):
    """img scaled to size x size as a JPEG data URI (quality 85); texels outside mask are blanked to dark grey (the
    cockpit never shows them: smaller files, and no marks left in parts that are not drawn)."""
    import numpy as np
    cp = img.copy()
    cp.scale(size, size)
    if mask is not None:
        px = np.empty(size * size * 4, dtype=np.float32)
        cp.pixels.foreach_get(px)
        px = px.reshape(size, size, 4)
        px[~mask] = (0.16, 0.16, 0.16, 1.0)
        for u0, v0, u1, v1, u, v in marks:
            px[int(v0 * size):int(v1 * size), int(u0 * size):int(u1 * size)] = px[int(v * size), int(u * size)]
        cp.pixels.foreach_set(px.ravel())
        print('TEXELS used', round(float(mask.mean()) * 100, 1), '%')
    path = os.path.join(tempfile.mkdtemp(), 'tex.jpg')
    scene = bpy.context.scene
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 85
    cp.save_render(path, scene=scene)
    with open(path, 'rb') as f:
        data = f.read()
    bpy.data.images.remove(cp)
    return 'data:image/jpeg;base64,' + base64.b64encode(data).decode('ascii')


def main():
    a = script_args()
    js_path = a.get('js', os.path.join('src', 'cockpit3d.js'))
    view, lens = layout_view()
    M, s = frame_matrix()
    R = M.to_3x3().normalized()
    eye = M @ view.translation
    fwd = (R @ (view.to_3x3() @ Vector((0, 0, -1)))).normalized()
    fov = math.degrees(2 * math.atan(72 / (2 * lens)))     # across the picture
    down = math.degrees(math.asin(-fwd.z))
    print('VIEW eye', tuple(round(v, 4) for v in eye), 'fwd', tuple(round(v, 4) for v in fwd), 'fov', round(fov, 2), 'down', round(down, 2), 'scale', round(s, 4))

    roles = {}
    for name, role in PARTS.items():
        obj = bpy.data.objects[name]
        me = cropped_mesh(obj, M, eye, fwd)
        if role in BUDGET:
            me = decimated(me, BUDGET[role])
        planar = None
        if role == 'dash':   # the dash face: u left to right as the rider sees it (-y), v bottom to top (z)
            ys = [v.co.y for v in me.vertices]
            zs = [v.co.z for v in me.vertices]
            y0, y1, z0, z1 = min(ys), max(ys), min(zs), max(zs)
            planar = lambda co: ((y1 - co.y) / (y1 - y0 or 1), (co.z - z0) / (z1 - z0 or 1))  # noqa: E731
        pos, nrm, uv, idx = mesh_arrays(me, planar)
        bpy.data.meshes.remove(me)
        d = roles.setdefault(role, {'pos': [], 'nrm': [], 'uv': [], 'idx': [], 'img': None})
        base = len(d['pos']) // 3
        d['pos'] += pos
        d['nrm'] += nrm
        d['uv'] += uv
        d['idx'] += [i + base for i in idx]
        if role in TEX:
            d.setdefault('imgs', []).append(base_image(obj))
        print('PART', name, role, 'verts', len(pos) // 3, 'tris', len(idx) // 3)

    lines = [f"  eye: [{eye.x:.4f}, {eye.y:.4f}, {eye.z:.4f}],", f"  down: {down:.2f},", f"  fov: {fov:.2f},",
             f"  posScale: {POS_SCALE},"]
    total = 0
    for role, d in roles.items():
        n = len(d['pos']) // 3
        pos = array.array('h', [max(-32767, min(32767, round(v * POS_SCALE))) for v in d['pos']])
        nrm = array.array('b', [max(-127, min(127, round(v * 127))) for v in d['nrm']])
        uv = array.array('H', [round(v * 65535) for v in d['uv']])
        idx = array.array('H' if n < 65536 else 'I', d['idx'])
        tex = ''
        imgs = [i for i in d.get('imgs', []) if i]
        if role in TEX and imgs:
            tex = f", tex: '{jpeg_b64(imgs[0], TEX[role], uv_mask(d['uv'], d['idx'], TEX[role]), MARKS.get(role, ()))}'"
        lines.append(f"  {role}: {{ pos: '{b64(pos)}', nrm: '{b64(nrm)}', uv: '{b64(uv)}', idx: '{b64(idx)}', big: {str(n >= 65536).lower()}{tex} }},")
        total += len(d['idx']) // 3
        print('ROLE', role, 'verts', n, 'tris', len(d['idx']) // 3)
    print('TOTAL tris', total)
    body = ('// Generated by tools/export_cockpit.py (GDD 11u) from the cockpit-view scene. Do not edit by hand.\n'
            'const COCKPIT = {\n' + '\n'.join(lines) + '\n};\n')
    with open(js_path, 'w', encoding='ascii') as f:
        f.write(body)
    print('WROTE', js_path, os.path.getsize(js_path), 'bytes')


if __name__ == '__main__':
    main()
