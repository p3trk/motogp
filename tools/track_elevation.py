#!/usr/bin/env python3
"""Track heights for src/track.txt from the Environment Agency LIDAR terrain model (GDD 12a).

Steps:
  1. Place the TUMFTM centreline (local metres, north up) on the British National Grid (EPSG:27700).
     The fit below was found by matching it to the OpenStreetMap raceway ways (trimmed ICP, similarity
     transform): median distance 0.98 m, 90 % within 2.8 m. --refit OSM1.xml,OSM2.xml,... finds it again.
  2. Download the EA "LIDAR Composite DTM 1m" for the circuit's box through its WCS (Open Government
     Licence v3.0), cached in shots/elevation/raw/.
  3. For each track point take the median of 9 heights across 80 % of the track width (rejects kerbs and
     drains), replace points more than 0.4 m off a 60 m running median (none at Silverstone), smooth along
     the lap with a Gaussian of sigma 15 m.
  4. Write shots/elevation/profile.csv and profile.png; with --write add the height (metres, 2 decimals,
     relative to the lowest point) as a 5th column of src/track.txt.
  5. With --write also write src/land.txt: the ground of the estate as a grid of 8 m cells (each the mean of
     its 64 LIDAR pixels) over the track's box plus 500 m, in the game's frame (x = TUMFTM x, y = -TUMFTM y),
     heights relative to the same lowest track point. Format: "x0,y0,cell,w,h;" then base64 of little-endian
     int16 centimetres, row by row (y rising), x0/y0 = the centre of the first cell.

Only numpy and Pillow are needed (no GDAL or pyproj): the WGS84 to National Grid conversion follows the
Ordnance Survey guide, and the GeoTIFF reader handles the uncompressed float32 files the WCS returns.
"""
import argparse, json, math, os, struct, sys, urllib.request
import xml.etree.ElementTree as ET
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'shots', 'elevation')
WCS = 'https://environment.data.gov.uk/spatialdata/lidar-composite-digital-terrain-model-dtm-1m/wcs'
COVERAGE = '13787b9a-26a4-4775-8523-806d13af58fc__Lidar_Composite_Elevation_DTM_1m'
UA = {'User-Agent': 'track-elevation-tool/1.0'}
# TUMFTM metres -> National Grid: P = s * R @ p + t (rotation -0.776 deg = grid convergence, scale = grid scale factor)
FIT = {'s': 0.9991345570542133, 'R': [[0.9999081792587546, 0.013551127312562578], [-0.013551127312562604, 0.9999081792587549]],
       't': [467039.47958293266, 241562.54511107056]}
CORNERS = [['Abbey', 75], ['Farm', 118], ['Village', 176], ['Loop', 200], ['Aintree', 236], ['Wellington', 310], ['Brooklands', 404],
           ['Luffield', 448], ['Woodcote', 498], ['National', 560], ['Copse', 612], ['Maggotts', 726], ['Becketts', 762], ['Chapel', 805],
           ['Hangar', 900], ['Stowe', 1004], ['Vale', 1098], ['Club', 1145], ['Hamilton', 1172]]


def wgs84_to_bng(lat, lon):
    """WGS84 degrees -> OSGB36 National Grid easting, northing (Helmert 7-parameter shift, about 3 m accuracy, then Transverse Mercator)."""
    a, b = 6378137.0, 6356752.3141
    e2 = 1 - b * b / (a * a)
    la, lo = math.radians(lat), math.radians(lon)
    nu = a / math.sqrt(1 - e2 * math.sin(la) ** 2)
    x, y, z = nu * math.cos(la) * math.cos(lo), nu * math.cos(la) * math.sin(lo), (1 - e2) * nu * math.sin(la)
    tx, ty, tz, s = -446.448, 125.157, -542.060, 20.4894e-6
    rx, ry, rz = [math.radians(v / 3600) for v in (-0.1502, -0.2470, -0.8421)]
    x2, y2, z2 = tx + (1 + s) * x - rz * y + ry * z, ty + rz * x + (1 + s) * y - rx * z, tz - ry * x + rx * y + (1 + s) * z
    a, b = 6377563.396, 6356256.909
    e2 = 1 - b * b / (a * a)
    p = math.hypot(x2, y2)
    la = math.atan2(z2, p * (1 - e2))
    for _ in range(10):
        nu = a / math.sqrt(1 - e2 * math.sin(la) ** 2)
        la = math.atan2(z2 + e2 * nu * math.sin(la), p)
    lo = math.atan2(y2, x2)
    F0, la0, lo0, N0, E0 = 0.9996012717, math.radians(49), math.radians(-2), -100000, 400000
    n = (a - b) / (a + b)
    nu = a * F0 / math.sqrt(1 - e2 * math.sin(la) ** 2)
    rho = a * F0 * (1 - e2) / (1 - e2 * math.sin(la) ** 2) ** 1.5
    eta2 = nu / rho - 1
    dl, sl = la - la0, la + la0
    M = b * F0 * ((1 + n + 1.25 * n ** 2 + 1.25 * n ** 3) * dl - (3 * n + 3 * n ** 2 + 21 / 8 * n ** 3) * math.sin(dl) * math.cos(sl)
                  + (15 / 8 * n ** 2 + 15 / 8 * n ** 3) * math.sin(2 * dl) * math.cos(2 * sl) - 35 / 24 * n ** 3 * math.sin(3 * dl) * math.cos(3 * sl))
    sn, c, t = math.sin(la), math.cos(la), math.tan(la)
    d = lo - lo0
    north = (M + N0 + nu / 2 * sn * c * d ** 2 + nu / 24 * sn * c ** 3 * (5 - t * t + 9 * eta2) * d ** 4
             + nu / 720 * sn * c ** 5 * (61 - 58 * t * t + t ** 4) * d ** 6)
    east = (E0 + nu * c * d + nu / 6 * c ** 3 * (nu / rho - t * t) * d ** 3
            + nu / 120 * c ** 5 * (5 - 18 * t * t + t ** 4 + 14 * eta2 - 58 * t * t * eta2) * d ** 5)
    return east, north


def read_track(path):
    return np.array([[float(v) for v in r.split(',')] for r in open(path).read().strip().split(';')])


def place(trk, fit):
    return (fit['s'] * (np.array(fit['R']) @ trk[:, :2].T)).T + np.array(fit['t'])


# ---- step 1 (only with --refit): fit the centreline to OSM ----
def osm_points(paths, step=2.0):
    roots = [ET.parse(p).getroot() for p in paths.split(',')]
    nodes = {n.get('id'): (float(n.get('lat')), float(n.get('lon'))) for r in roots for n in r.iter('node')}
    ways = {w.get('id'): w for r in roots for w in r.iter('way')}
    pts = []
    for w in ways.values():
        t = {x.get('k'): x.get('v') for x in w.iter('tag')}
        name = t.get('name') or ''
        if t.get('highway') != 'raceway' or t.get('sport') != 'motor' or 'raceway' in t or t.get('surface') in ('unpaved', 'dirt'):
            continue
        if 'Stowe Circuit' in name or 'pit' in name.lower():
            continue
        q = [wgs84_to_bng(*nodes[x.get('ref')]) for x in w.iter('nd') if x.get('ref') in nodes]
        for (x0, y0), (x1, y1) in zip(q, q[1:]):
            k = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
            pts += [(x0 + (x1 - x0) * j / k, y0 + (y1 - y0) * j / k) for j in range(k)]
    return np.array(pts)


def nearest(P, Q):
    idx, dist = np.empty(len(P), int), np.empty(len(P))
    for i in range(0, len(P), 500):
        d = ((P[i:i + 500, None, :] - Q[None, :, :]) ** 2).sum(2)
        j = d.argmin(1)
        idx[i:i + 500], dist[i:i + 500] = j, np.sqrt(d[np.arange(len(j)), j])
    return idx, dist


def fit_similarity(A, B):
    """Least-squares B ~ s R A + t (Umeyama)."""
    ma, mb = A.mean(0), B.mean(0)
    A0, B0 = A - ma, B - mb
    U, S, Vt = np.linalg.svd(B0.T @ A0 / len(A))
    D = np.diag([1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (A0 ** 2).sum(1).mean()
    return s, R, mb - s * R @ ma


def rot(deg):
    th = math.radians(deg)
    return np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])


def refit(trk, osm_paths):
    A, Q = trk[:, :2], osm_points(osm_paths)
    best = None
    for ang in (-3, -1.5, 0, 1.5, 3):  # TUMFTM is north up: search a small rotation and a translation grid at scale 1
        A0 = (rot(ang) @ A.T).T
        c = Q.mean(0) - A0.mean(0)
        for dx in range(-400, 401, 25):
            for dy in range(-400, 401, 25):
                t0 = c + (dx, dy)
                score = np.median(nearest(A0[::8] + t0, Q)[1])
                if best is None or score < best[0]:
                    best = (score, ang, t0)
    _, ang, t = best
    s, R = 1.0, rot(ang)
    for it in range(80):  # trimmed ICP
        j, d = nearest((s * (R @ A.T)).T + t, Q)
        m = d < (20 if it < 20 else 6)
        s, R, t = fit_similarity(A[m], Q[j[m]])
    d = nearest((s * (R @ A.T)).T + t, Q)[1]
    print(f'fit: scale {s:.5f}, rotation {math.degrees(math.atan2(R[1, 0], R[0, 0])):.3f} deg, '
          f'distance to OSM median {np.median(d):.2f} m, 90 % {np.percentile(d, 90):.2f} m')
    return {'s': s, 'R': R.tolist(), 't': t.tolist()}


# ---- step 2: the terrain model ----
def fetch_dtm(P, path, margin=520):
    if os.path.exists(path):
        return
    x0, y0 = (np.floor(P.min(0)) - margin).astype(int)
    x1, y1 = (np.ceil(P.max(0)) + margin).astype(int)
    url = (f'{WCS}?service=WCS&version=2.0.1&request=GetCoverage&CoverageId={COVERAGE}&format=image/tiff'
           f'&subset=E({x0},{x1})&subset=N({y0},{y1})')
    print('downloading', url)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
        data = r.read()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(data)


def read_geotiff(path):
    """Uncompressed float32 GeoTIFF (strips or tiles) -> heights, x of the left edge, y of the top edge, pixel size x, y."""
    b = open(path, 'rb').read()
    E = '>' if b[:2] == b'MM' else '<'
    off = struct.unpack(E + 'I', b[4:8])[0]
    size = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8}
    fmt = {1: 'B', 3: 'H', 4: 'I', 5: 'II', 11: 'f', 12: 'd'}
    tags = {}
    for k in range(struct.unpack(E + 'H', b[off:off + 2])[0]):
        e = off + 2 + 12 * k
        tag, typ, cnt = struct.unpack(E + 'HHI', b[e:e + 8])
        n = size[typ] * cnt
        p = e + 8 if n <= 4 else struct.unpack(E + 'I', b[e + 8:e + 12])[0]
        tags[tag] = b[p:p + n] if typ == 2 else struct.unpack(E + fmt[typ] * cnt, b[p:p + n])
    W, H = tags[256][0], tags[257][0]
    if tags[259][0] != 1 or tags[258][0] != 32:
        sys.exit('expected an uncompressed float32 GeoTIFF')
    if 273 in tags:
        Z = np.frombuffer(b''.join(b[o:o + c] for o, c in zip(tags[273], tags[279])), dtype=E + 'f4').reshape(H, W).astype(float)
    else:
        tw, th = tags[322][0], tags[323][0]
        across = -(-W // tw)
        Z = np.full((-(-H // th) * th, across * tw), np.nan)
        for k, (o, c) in enumerate(zip(tags[324], tags[325])):
            r, q = divmod(k, across)
            Z[r * th:(r + 1) * th, q * tw:(q + 1) * tw] = np.frombuffer(b[o:o + c], dtype=E + 'f4').reshape(th, tw)
        Z = Z[:H, :W]
    Z[Z < -1000] = np.nan
    if 34264 in tags:
        M = tags[34264]
        return Z, M[3], M[7], M[0], -M[5]
    sx, sy = tags[33550][:2]
    i, j, _, X, Y, _ = tags[33922][:6]
    return Z, X - i * sx, Y + j * sy, sx, sy


def bilinear(dtm, x, y):
    Z, x0, y0, sx, sy = dtm
    c, r = (x - x0) / sx - 0.5, (y0 - y) / sy - 0.5
    c0, r0 = np.floor(c).astype(int), np.floor(r).astype(int)
    fc, fr = c - c0, r - r0

    def g(rr, cc):
        return Z[np.clip(rr, 0, Z.shape[0] - 1), np.clip(cc, 0, Z.shape[1] - 1)]
    return g(r0, c0) * (1 - fc) * (1 - fr) + g(r0, c0 + 1) * fc * (1 - fr) + g(r0 + 1, c0) * (1 - fc) * fr + g(r0 + 1, c0 + 1) * fc * fr


# ---- step 3: the lap profile ----
def sample(trk, P, dtm):
    n = len(P)
    T = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.c_[-T[:, 1], T[:, 0]]  # left normal; TUMFTM column 3 = width to the right, column 4 = to the left
    z = np.empty(n)
    for k in range(n):
        offs = np.linspace(-trk[k, 2] * 0.8, trk[k, 3] * 0.8, 9)
        z[k] = np.nanmedian(bilinear(dtm, P[k, 0] + N[k, 0] * offs, P[k, 1] + N[k, 1] * offs))
    return z


def smooth_lap(z, ds, sigma=15.0, dip=0.4):
    n = len(z)
    zm = np.array([np.median(z[(i + np.arange(-6, 7)) % n]) for i in range(n)])
    bad = np.abs(z - zm) > dip
    sig = max(1, round(sigma / ds))
    k = np.arange(-4 * sig, 4 * sig + 1)
    w = np.exp(-0.5 * (k / sig) ** 2)
    w /= w.sum()
    zc = np.where(bad, zm, z)
    return np.array([np.dot(w, zc[(i + k) % n]) for i in range(n)]), bad


def plot(path, s, L, z, zs):
    from PIL import Image, ImageDraw
    W, H, m = 1600, 640, 70
    img = Image.new('RGB', (W, H), 'white')
    g = ImageDraw.Draw(img)
    z0, z1 = np.floor(zs.min()) - 1, np.ceil(zs.max()) + 1

    def X(v):
        return m + v / L * (W - 2 * m)

    def Y(v):
        return H - m - (v - z0) / (z1 - z0) * (H - 2 * m - 80)
    for zz in np.arange(z0, z1 + 0.1, 2):
        g.line((m, Y(zz), W - m, Y(zz)), fill='#e4e4e4')
        g.text((10, Y(zz) - 6), f'{zz:.0f} m', fill='#666')
    for k, (nm, i) in enumerate(CORNERS):
        g.line((X(s[i]), Y(zs[i]), X(s[i]), 60), fill='#dddddd')
        g.text((X(s[i]) - 20, 36 + 14 * (k % 2)), nm, fill='#333')
    g.line([(X(a), Y(b)) for a, b in zip(s, z)], fill='#bbbbbb', width=1)
    g.line([(X(a), Y(b)) for a, b in zip(s, zs)], fill='#1f5fbf', width=3)
    g.text((m, H - 36), 'Height above sea level along the lap from the TUMFTM start (EA LIDAR DTM 1 m). Grey: raw, blue: smoothed.', fill='#333')
    img.save(path)


def land_grid(trk, fit, dtm, base, cell=8.0, margin=500.0):
    """Mean ground height per cell of the game frame (x, -y of TUMFTM) -> (x0, y0, w, h, int16 cm relative to base)."""
    gx, gy = trk[:, 0], -trk[:, 1]
    x0, y0 = math.floor(gx.min() - margin), math.floor(gy.min() - margin)
    w, h = int(math.ceil((gx.max() + margin - x0) / cell)), int(math.ceil((gy.max() + margin - y0) / cell))
    sub = (np.arange(8) + 0.5) / 8 * cell - cell / 2  # 8 x 8 points per cell, 1 m apart
    cx = x0 + cell / 2 + np.arange(w) * cell
    out = np.empty((h, w))
    R, t, sc = np.array(fit['R']), np.array(fit['t']), fit['s']
    for r in range(h):
        cy = y0 + cell / 2 + r * cell
        X = (cx[:, None, None] + sub[None, :, None] + 0 * sub[None, None, :]).ravel()
        Y = (cy + 0 * cx[:, None, None] + sub[None, None, :] + 0 * sub[None, :, None]).ravel()
        E = sc * (R[0, 0] * X + R[0, 1] * -Y) + t[0]
        N = sc * (R[1, 0] * X + R[1, 1] * -Y) + t[1]
        out[r] = np.nanmean(bilinear(dtm, E, N).reshape(w, 64), axis=1)
    cm = np.clip(np.round((out - base) * 100), -32768, 32767).astype('<i2')
    return x0 + cell / 2, y0 + cell / 2, w, h, cm


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--track', default=os.path.join(ROOT, 'src', 'track.txt'))
    ap.add_argument('--refit', metavar='OSM_XML[,OSM_XML...]', help='fit the centreline to OSM raceway ways again (OSM API map downloads)')
    ap.add_argument('--sigma', type=float, default=15.0, help='smoothing along the lap, metres (default 15)')
    ap.add_argument('--write', action='store_true', help='write the height as the 5th column of the track file')
    a = ap.parse_args()
    trk = read_track(a.track)
    fit = refit(trk, a.refit) if a.refit else FIT
    os.makedirs(OUT, exist_ok=True)
    json.dump(fit, open(os.path.join(OUT, 'fit.json'), 'w'), indent=1)
    P = place(trk, fit)
    tif = os.path.join(OUT, 'raw', 'dtm1m_wide.tif')
    fetch_dtm(P, tif)
    dtm = read_geotiff(tif)
    z = sample(trk, P, dtm)
    seg = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1)
    s, L = np.r_[0, np.cumsum(seg[:-1])], seg.sum()
    ds = L / len(z)
    zs, bad = smooth_lap(z, ds, a.sigma)
    grade = (np.roll(zs, -1) - np.roll(zs, 1)) / (2 * ds) * 100
    np.savetxt(os.path.join(OUT, 'profile.csv'), np.c_[s, P, z, zs, grade], fmt='%.3f', delimiter=',',
               header='s,E,N,z_raw,z_smooth,grade_pct', comments='')
    plot(os.path.join(OUT, 'profile.png'), s, L, z, zs)
    print(f'{len(z)} points, {L:.0f} m; height {zs.min():.2f} to {zs.max():.2f} m above sea level (range {zs.max() - zs.min():.2f} m); '
          f'grade {grade.min():.1f} % to {grade.max():.1f} %; dips replaced: {int(bad.sum())}')
    if a.write:
        rel = zs - zs.min()
        rows = [','.join(f'{v:g}' for v in r[:4]) + f',{h:.2f}' for r, h in zip(trk, rel)]
        open(a.track, 'w').write(';'.join(rows))
        print('wrote', a.track)
        import base64
        gx0, gy0, w, h, cm = land_grid(trk, fit, dtm, zs.min())
        land = os.path.join(os.path.dirname(a.track), 'land.txt')
        open(land, 'w').write(f'{gx0:g},{gy0:g},8,{w},{h};' + base64.b64encode(cm.tobytes()).decode())
        print(f'wrote {land}: {w} x {h} cells, {cm.min() / 100:.2f} to {cm.max() / 100:.2f} m, {os.path.getsize(land)} bytes')


if __name__ == '__main__':
    main()
