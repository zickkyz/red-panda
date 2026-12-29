"""Builds the red panda Roblox outfit with Blender's Python module.

    pip install bpy pillow      (or: blender -b -P build.py)
    python build.py [outdir] [--no-render]

1 Blender unit = 1 stud. The avatar stands on z=0 and faces -Y.
"""
import bpy, math, os, sys, json
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

ARGS = [a for a in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]) if not a.endswith('.py')]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = next((os.path.abspath(a) for a in ARGS if not a.startswith('-')), HERE)
os.makedirs(OUT, exist_ok=True)
TEX = 1024
HEAD = np.array([0, 0, 4.6])

def hx(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255
RUST, RUSTD, OCHRE, CREAM = hx('c4501c'), hx('8a2f12'), hx('e9a35c'), hx('fff1dd')
DARK, NOSE, GREEN, GREEND = hx('3a1f1a'), hx('1b1110'), hx('6fae5a'), hx('3f7a3c')
GOLD, PAD = hx('f0b63a'), hx('d98f86')

# ---------- small numeric helpers ----------
def hash3(i):
    i = i.astype(np.int64)
    n = (i[..., 0] * 73856093) ^ (i[..., 1] * 19349663) ^ (i[..., 2] * 83492791)
    n = (n ^ (n >> 13)) * 1274126177 & 0x7fffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535
def noise(p):
    f = np.floor(p); t = p - f; t = t * t * (3 - 2 * t); r = 0
    for c in range(8):
        o = np.array([c & 1, c >> 1 & 1, c >> 2 & 1])
        r = r + hash3(f + o) * np.prod(np.where(o, t, 1 - t), -1)
    return r
def fur(q): return 0.55 * noise(q) + 0.45 * noise(q * 2.1 + 7.3)
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * np.asarray(t)[..., None]
def tri(x): return np.abs((x % 1) * 2 - 1)          # 1..0..1, one tooth per unit

# ---------- mesh accumulator: rest = paint space, flow = fur-stroke space ----------
class Acc:
    def __init__(s): s.v, s.f, s.rest, s.flow, s.part, s.n = [], [], [], [], [], 0
    def add(s, v, f, part, rest=None, flow=None):
        v = np.asarray(v, float); rest = v if rest is None else np.asarray(rest, float)
        flow = rest * 12 if flow is None else np.asarray(flow, float)
        s.v.append(v); s.rest.append(rest); s.flow.append(flow); s.part += [part] * len(f)
        s.f += [tuple(i + s.n for i in q) for q in f]; s.n += len(v)

def tube_faces(rings, n, closed=False):
    f = []
    for i in range(rings if closed else rings - 1):
        for j in range(n):
            a, b, c, d = i * n + j, i * n + (j + 1) % n, ((i + 1) % rings) * n + (j + 1) % n, ((i + 1) % rings) * n + j
            f.append((a, b, c, d))
    return f

def ball(c, r, n=12, m=8, warp=None):
    """Closed UV sphere; returns verts, faces, unit rest coordinates."""
    u = [(0, 0, 1)]
    for i in range(1, m):
        t = math.pi * i / m
        u += [(math.sin(t) * math.cos(2 * math.pi * j / n), math.sin(t) * math.sin(2 * math.pi * j / n), math.cos(t)) for j in range(n)]
    u.append((0, 0, -1)); u = np.array(u); L = len(u) - 1
    f = [(0, 1 + j, 1 + (j + 1) % n) for j in range(n)]
    f += [tuple(k + 1 for k in q) for q in tube_faces(m - 1, n)]
    b = 1 + (m - 2) * n
    f += [(L, b + (j + 1) % n, b + j) for j in range(n)]
    v = u * np.array(r)
    if warp: v = warp(u, v)
    return v + np.array(c), f, u

def tuft(base, tip, w, d, bend=(0, 0, 0)):
    """Chunky curved lock of fur, closed."""
    base, tip = np.array(base, float), np.array(tip, float); ax = tip - base; ax /= np.linalg.norm(ax)
    s = np.cross(ax, d); s /= np.linalg.norm(s); t = np.cross(s, ax)
    v, rest = [], []
    for k, u in enumerate((0, .4, .75)):
        c = base + (tip - base) * u + np.array(bend) * math.sin(math.pi * u); r = w * (1, .85, .45)[k]
        for a in range(6):
            q = a * math.pi / 3; v.append(c + s * r * math.cos(q) + t * r * .5 * math.sin(q)); rest.append((math.cos(q), math.sin(q), u))
    v += [base - ax * w * .3, tip]; rest += [(0, 0, 0), (0, 0, 1)]
    f = tube_faces(3, 6) + [(18, (j + 1) % 6, j) for j in range(6)] + [(19, 12 + j, 12 + (j + 1) % 6) for j in range(6)]
    return np.array(v), f, np.array(rest)

def lock(p, n, d, L, w, lift):
    """Cheap curved lock lying on a surface (10 triangles, closed): base p, normal n, direction d."""
    n = n / np.linalg.norm(n); d = d - n * n.dot(d); d /= np.linalg.norm(d); s = np.cross(d, n); v = []
    for c, k in ((p - n * .05, 1.), (p + d * L * .5 + n * (lift * .75 + .02), .8)): v += [c - s * w * k, c + n * w * .55 * k, c + s * w * k]
    v.append(p + d * L + n * lift)
    return np.array(v), tube_faces(2, 3) + [(2, 1, 0), (3, 4, 6), (4, 5, 6), (5, 3, 6)], np.array([0, 0, 0, .5, .5, .5, 1.])

# ---------- hood ----------
def shell(d, grow=0.0):
    """Superellipsoid radius along direction d (head-local)."""
    ax = np.array([.90, .86, 1.08 if d[2] > 0 else .74]) + grow
    return 1 / (np.sum((np.abs(d) / ax) ** 2.5) ** (1 / 2.5))
def hdir(th, ph): return np.array([math.sin(th) * math.cos(ph), -math.cos(th), math.sin(th) * math.sin(ph)])
def on_shell(x, z, out=0.0):
    lo, hi = 0.0, 2.0
    for _ in range(40):                                  # march y so that (x,y,z) sits on the shell
        y = (lo + hi) / 2; p = np.array([x, -y, z]); r = np.linalg.norm(p)
        lo, hi = (y, hi) if r < shell(p / r) else (lo, y)
    return np.array([x, -lo - out, z])

def make_hood():
    A = Acc(); N, R = 36, 10; v, rest, flow = [], [], []
    def rim(ph):
        lo, hi = .05, 1.5
        for _ in range(30):
            m = (lo + hi) / 2; d = hdir(m, ph); p = d * shell(d)
            q = (p[0] / .60) ** 2 + ((p[2] + .06) / .50) ** 2
            lo, hi = (m, hi) if q < 1 else (lo, m)
        return lo
    rims = [rim(2 * math.pi * j / N) for j in range(N)]
    def put(th, ph, grow):
        d = hdir(th, ph); p = d * shell(d, grow); p[2] = max(p[2], -.66 - .3 * grow)
        v.append(p); rest.append(p); flow.append((math.cos(ph) * 9 * math.sin(th), math.sin(ph) * 9 * math.sin(th), th * 2.2))
    for i in range(R):                                   # outer, rim -> back
        for j in range(N): put(rims[j] + (math.pi - rims[j]) * (i / R) ** 1.05, 2 * math.pi * j / N, .035 * math.exp(-i * 1.2))
    nin = 4
    for i in range(nin):                                 # inner lining, back -> rim
        for j in range(N): put(rims[j] + (math.pi - rims[j]) * ((nin - 1 - i) / nin), 2 * math.pi * j / N, -.12)
    f = []
    for i in range(R - 1): f += [(i * N + j, (i + 1) * N + j, (i + 1) * N + (j + 1) % N, i * N + (j + 1) % N) for j in range(N)]
    o = R * N
    for i in range(nin - 1): f += [(o + i * N + j, o + (i + 1) * N + j, o + (i + 1) * N + (j + 1) % N, o + i * N + (j + 1) % N) for j in range(N)]
    l = o + (nin - 1) * N
    f += [(l + j, j, (j + 1) % N, l + (j + 1) % N) for j in range(N)]
    a = len(v); put(math.pi, 0, 0); put(math.pi, 0, -.12)
    f += [((R - 1) * N + j, a, (R - 1) * N + (j + 1) % N) for j in range(N)] + [(a + 1, o + j, o + (j + 1) % N) for j in range(N)]
    A.add(v, f, 'hood', rest, flow)
    for s in (-1, 1):                                    # ears
        def warp(u, p):
            x, y, z = u.T; r2 = x * x + z * z
            w = .36 * (1 - .30 * np.clip(z, 0, 1) ** 1.5); h = np.where(z > 0, .46, .34)
            yy = y * .13; yy = np.where(y < 0, yy + .17 * np.clip(1 - r2 / .62, 0, 1), yy)
            q = np.stack([x * w, yy, z * h], -1); a = s * .50
            q = np.stack([q[:, 0] * math.cos(a) + q[:, 2] * math.sin(a), q[:, 1], -q[:, 0] * math.sin(a) + q[:, 2] * math.cos(a)], -1)
            b = s * .22; return np.stack([q[:, 0] * math.cos(b) - q[:, 1] * math.sin(b), q[:, 0] * math.sin(b) + q[:, 1] * math.cos(b), q[:, 2]], -1)
        # poles of the ball point along y so that the cup is evenly tessellated
        bv, bf, bu = ball((0, 0, 0), (1, 1, 1), 14, 9); bu = np.stack([bu[:, 0], -bu[:, 2], bu[:, 1]], -1)
        A.add(warp(bu, None) + np.array([s * .66, .02, .94]), bf, 'ear', bu, np.stack([bu[:, 0] * 7, bu[:, 1] * 3, bu[:, 2] * 2], -1))
        for k, (dx, dz) in enumerate(((-.10, .20), (0.02, .27), (.13, .17))):   # ear fluff
            t = tuft((s * .60 + dx * .5, -.02, .78), (s * (.66) + dx + s * .06, -.17, .82 + dz), .075, (0, -1, 0)); A.add(t[0], t[1], 'fluff', t[2])
        for x, z, L, dz in ((.70, -.02, .30, -.10), (.72, -.24, .33, -.17), (.66, -.45, .28, -.20)):  # cheek tufts
            b = on_shell(x, z, -.05); t = tuft(s_flip(b, s), s_flip(b + np.array([L, .02, dz]), s), .13, (0, -1, 0), (0, -.03, 0)); A.add(t[0], t[1], 'fluff', t[2])
        e = on_shell(.40, .70, -.03); eb = ball(s_flip(e, s), (.115, .075, .135), 12, 8); A.add(eb[0], eb[1], 'eye', eb[2] * np.array([s, 1, 1]))
        g = on_shell(.365, .755, .035); gb = ball(s_flip(g, s) if s > 0 else (-.435, g[1], g[2]), (.032, .02, .036), 6, 4); A.add(gb[0], gb[1], 'glint', gb[2])
    m = on_shell(0, .60); mz = ball(m + np.array([0, .0, 0]), (.31, .24, .20), 16, 9); A.add(mz[0], mz[1], 'muzzle', mz[2], mz[2] * 5)
    nb = ball(m + np.array([0, -.225, .085]), (.105, .07, .07), 10, 6, lambda u, p: p * np.stack([1 + .25 * u[:, 2], np.ones(len(u)), np.ones(len(u))], -1)); A.add(nb[0], nb[1], 'nose', nb[2])
    for x, h, b in ((-.12, .20, -.05), (0, .27, 0), (.12, .20, .05)):            # crown tuft
        t = tuft((x, -.12, 1.02), (x * 1.9, -.30, 1.06 + h), .10, (0, -1, 0), (0, .06, .03)); A.add(t[0], t[1], 'crown', t[2])
    M = 300; rng = np.random.default_rng(4)              # overlapping 3D locks over the top, sides and back
    for i in range(M):
        z = 1 - 2 * (i + .5) / M; a = i * 2.399963; d = np.array([math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), z]); p = d * shell(d)
        face = p[1] < -.12 and p[2] < .88 or p[1] < -.42
        if face or p[2] < -.46 or np.linalg.norm(p - [math.copysign(.62, p[0]), .02, .86]) < .27: continue
        n = np.array([np.sign(p[k]) * abs(p[k] / ax) ** 1.5 / ax for k, ax in enumerate((.90, .86, 1.08 if p[2] > 0 else .74))])
        q = lock(p, n, np.array([rng.uniform(-.6, .6) + p[0] * .25, .75, -.85]), rng.uniform(.30, .50), rng.uniform(.105, .145), rng.uniform(.02, .10))
        h = rng.random(); A.add(q[0], q[1], 'lock', np.stack([q[2], q[2] * 0 + h, q[2] * 0], -1), q[0] * 9)
    return A
def s_flip(p, s): return np.array([p[0] * s, p[1], p[2]])

# ---------- tail ----------
def make_tail():
    A = Acc(); K = np.array([(0, .38, 2.28), (.05, .85, 2.05), (.50, 1.35, 1.98), (1.20, 1.62, 2.40), (1.72, 1.62, 3.15), (1.95, 1.50, 4.05), (1.72, 1.36, 4.85)])
    def cr(t):
        t = t * (len(K) - 1); i = min(int(t), len(K) - 2); t -= i
        p = [K[max(0, i - 1)], K[i], K[i + 1], K[min(len(K) - 1, i + 2)]]
        return .5 * (2 * p[1] + (p[2] - p[0]) * t + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3)
    P = np.array([cr(t) for t in np.linspace(0, 1, 400)]); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; L = s[-1]
    at = lambda u: np.array([np.interp(u, s, P[:, k]) for k in range(3)])
    N, bands, per = 24, 9, 7; v, rest, flow = [], [], []; nrm = np.array([1., 0, 0])
    rows = [(b + k / per) / bands for b in range(bands) for k in range(per)]
    for u in rows:
        q = u * bands; saw = q % 1; c = at(u * L); T = at(min(u * L + .02, L)) - at(max(u * L - .02, 0)); T /= np.linalg.norm(T)
        nrm = nrm - T * nrm.dot(T); nrm /= np.linalg.norm(nrm); B = np.cross(T, nrm)
        rad = np.interp(u, [0, .10, .3, .6, .82, .93, 1], [.17, .28, .46, .60, .54, .38, .12]) * (.90 + .17 * saw ** 1.3)
        for j in range(N):                               # every other column reaches further: shaggy steps
            a = 2 * math.pi * j / N; jag = (.085 if j % 2 else -.03) * saw ** 2 * min(1, u * 6) * (1 - u * .4)
            rr = rad * (1 + (.05 if j % 2 else -.03) * saw)
            v.append(c + T * jag + (nrm * math.cos(a) + B * math.sin(a)) * rr)
            rest.append((math.cos(a), math.sin(a), q)); flow.append((math.cos(a) * 7, math.sin(a) * 7, q * 1.5))
    f = tube_faces(len(rows), N); n = len(v)
    v += [at(0), at(L) + (at(L) - at(L - .05)) * 2.4]; rest += [(0, 0, 0), (0, 0, bands)]; flow += [(0, 0, 0), (0, 0, bands * 1.5)]
    f += [(n, (j + 1) % N, j) for j in range(N)] + [(n + 1, n - N + j, n - N + (j + 1) % N) for j in range(N)]
    A.add(v, f, 'tail', rest, flow); rng = np.random.default_rng(2)
    for i in range(96):                                  # loose locks, each in the colour of the band it grows from
        u = .10 + .80 * ((i + .5) / 96) ** .85; T = at(u * L + .02) - at(u * L - .02); T /= np.linalg.norm(T); a = i * 2.399963
        X = np.cross(T, [0, 0, 1.]); X /= np.linalg.norm(X); n = X * math.cos(a) + np.cross(T, X) * math.sin(a)
        rad = np.interp(u, [0, .10, .3, .6, .82, .93, 1], [.17, .28, .46, .60, .54, .38, .12])
        q = lock(at(u * L) + n * rad * .97, n, T, rng.uniform(.34, .46) * (.6 + .6 * rad), .07 + .10 * rad, .13)
        A.add(q[0], q[1], 'tail', [(math.cos(a), math.sin(a), math.floor(u * bands) + .45)] * 7, q[0] * 7)
    return A

# ---------- leaf-green scarf with a gold bell ----------
def make_scarf():
    A = Acc(); M, N = 56, 14; v, rest = [], []
    for i in range(M):
        p = 2 * math.pi * i / M; c = np.array([.82 * math.cos(p), .64 * math.sin(p), 4.05 + .05 * math.sin(p)]); o = np.array([math.cos(p), math.sin(p), 0])
        for j in range(N):
            a = 2 * math.pi * j / N; r = .185 * (1 + .13 * math.cos(3 * a + 4 * p))
            v.append(c + o * r * math.cos(a) + np.array([0, 0, 1.15 * r * math.sin(a)])); rest.append((p, a, 0))
    A.add(v, tube_faces(M, N, True), 'scarf', rest, np.array([(math.cos(a) * 3, math.sin(a) * 3, math.cos(p) * 9) for p, a, _ in rest]))
    for s, ln in ((-1, .92), (1, .74)):                  # hanging ends
        rows, C = 9, 7; v, rest = [], []
        for side in (-1, 1):
            for i in range(rows):
                u = i / (rows - 1); w = .11 + .11 * u
                for j in range(C):
                    x = 2 * j / (C - 1) - 1; z = -ln * u + (.07 * (abs(x) - .5) if i == rows - 1 else 0)
                    y = -.70 + .06 * math.cos(x * 4 + s) * u + .10 * min(1, u * 2.2) + side * -.028 * (1 if abs(x) < 1 else .5)
                    v.append((s * (.10 + .17 * u) + x * w, y, 3.93 + z)); rest.append((x, side, u))
        g = rows * C; q = [(i * C + j, i * C + j + 1, (i + 1) * C + j + 1, (i + 1) * C + j) for i in range(rows - 1) for j in range(C - 1)]
        f = q + [tuple(k + g for k in reversed(t)) for t in q]
        edge = [j for j in range(C)] + [i * C + C - 1 for i in range(1, rows)] + [(rows - 1) * C + j for j in range(C - 2, -1, -1)] + [i * C for i in range(rows - 2, 0, -1)]
        f += [(edge[k], edge[k] + g, edge[(k + 1) % len(edge)] + g, edge[(k + 1) % len(edge)]) for k in range(len(edge))]
        A.add(v, f, 'end', rest)
    k = ball((0, -.80, 3.98), (.17, .13, .15), 14, 10); A.add(k[0], k[1], 'knot', k[2])
    rng = np.random.default_rng(3)                       # cream 3D ruff spilling over chest, shoulders and back
    for row, (L, dz) in enumerate(((.46, -.02), (.34, .03))):
        for i in range(30):
            p = 2 * math.pi * (i + .5 * row) / 30; c, y = math.cos(p), math.sin(p); fb = abs(y) > .45
            if fb: b = np.array([.86 * c, math.copysign(.53, y), 3.93 + dz]); n = np.array([0, math.copysign(1, y), .15]); d = np.array([c * .35, 0, -1])
            else: b = np.array([.84 * c, .60 * y, 4.02 + dz]); n = np.array([0, 0, 1.]); d = np.array([math.copysign(1, c), y * .5, 0])
            q = lock(b, n, d, L * rng.uniform(.85, 1.15), .115, .07 + .03 * row); A.add(q[0], q[1], 'ruff', np.stack([q[2], q[2] * 0, q[2] * 0], -1), q[0] * 9)
    b = ball((0, -.85, 3.77), (.115, .115, .115), 16, 12); A.add(b[0], b[1], 'bell', b[2])
    return A

# ---------- paint ----------
def paint(part, r, q):
    n = fur(q); shade = .80 + .36 * n
    x, y, z = r[:, 0], r[:, 1], r[:, 2]; ax = np.abs(x)
    if part == 'hood':
        c = mix(RUST, OCHRE, .22 * ss(.5, .85, n)); c = mix(c, RUSTD, .55 * ss(.1, .9, y) * ss(.9, .2, z))
        w = .05 * (n - .5); front = ss(-.25, -.45, y)
        rim = np.sqrt((x / .60) ** 2 + ((z + .06) / .50) ** 2) + w * 1.5
        c = mix(c, CREAM, front * ss(1.42, 1.30, rim) * ss(.28, .38, ax + .3 * (z < 0)))         # pale cheeks round the face
        brow = np.sqrt(((ax - .43) / .22) ** 2 + ((z - .90 + .25 * (ax - .43)) / .095) ** 2) + w * 2
        c = mix(c, CREAM, front * ss(1.08, .92, brow))
        patch = np.sqrt(((ax - .40) / .185) ** 2 + ((z - .69) / .185) ** 2) + w
        tear = ss(.085, .06, np.abs(ax - .46 - .30 * (.62 - z)) + w) * ss(.70, .6, z) * ss(.05, .2, z)
        c = mix(c, RUSTD, front * np.maximum(ss(1.05, .9, patch), tear) * .92)
        inside = np.array([np.linalg.norm(p) < shell(p / max(np.linalg.norm(p), 1e-6)) - .07 for p in r])
        return np.where(inside[:, None], mix(DARK, RUSTD, .35)[None] * shade[:, None], c * shade[:, None])
    if part == 'ear':
        e = np.sqrt(x * x + z * z) + .10 * (n - .5); fr = ss(.12, -.05, y)
        c = mix(RUST, RUSTD, ss(.2, .8, y) * .6); c = mix(c, CREAM, fr * ss(.60, .70, e)); c = mix(c, DARK, fr * ss(.66, .56, e)); return c * shade[:, None]
    if part == 'fluff': return mix(hx('f3dcc0'), CREAM, ss(.0, .5, z)) * (.92 + .1 * noise(r * 5))[:, None]
    if part == 'crown': return mix(RUST, OCHRE, ss(.35, 1, z) * .8) * (.9 + .15 * noise(r * 5))[:, None]
    if part == 'lock': return mix(mix(RUST, OCHRE, .10 + .18 * y), OCHRE, ss(.5, 1, x) * (.05 + .3 * y)) * (.88 + .22 * n)[:, None]
    if part == 'ruff': return mix(hx('e8c9a4'), CREAM, ss(0, .6, x)) * (.93 + .1 * n)[:, None]
    if part == 'eye': return mix(NOSE, hx('5b2a12'), ss(-.1, -.8, z) * .9)
    if part == 'glint': return np.ones((len(r), 3))
    if part == 'nose': return mix(NOSE, hx('6a5550'), ss(.45, .9, z) * ss(.1, -.4, y))
    if part == 'muzzle':
        c = np.repeat(CREAM[None], len(r), 0) * (.90 + .14 * n)[:, None]
        mouth = np.minimum(np.abs(z + .22 + .9 * (ax - .22) ** 2 * -1 + .02), 9) ; m = ss(.045, .02, mouth) * ss(.42, .36, ax) * ss(0, -.3, y)
        m = np.maximum(m, ss(.035, .018, ax) * ss(-.25, -.2, z) * ss(.35, .25, z) * ss(0, -.3, y)); return mix(c, DARK, m)
    if part == 'tail':
        a = np.arctan2(y, x) / (2 * math.pi); e = z + .16 * tri(a * 12) + .25 * (n - .5); b = np.floor(e)
        t = e - b; c = np.where((b % 2 == 0)[:, None], RUST, hx('eeb877')); c = mix(c, c * .78, ss(.35, 0, t))
        c = mix(c, DARK, ss(7.9, 8.1, e)); return c * shade[:, None]
    if part in ('scarf', 'knot', 'end'):
        if part == 'scarf': k = .5 + .5 * np.cos(3 * y + 4 * x); c = mix(GREEND, GREEN, .35 + .65 * k)
        elif part == 'knot': c = mix(GREEND, GREEN, ss(-.9, .5, z + .25 * np.sin(x * 9)))
        else:
            c = mix(GREEN, GREEND, .25 * tri(x * 1.5)); c = mix(c, CREAM, ss(.70, .72, z) * ss(.80, .78, z)); c = mix(c, CREAM, ss(.85, .87, z) * ss(.91, .89, z))
        return c * (.93 + .12 * n)[:, None]
    if part == 'bell':
        c = mix(hx('c98218'), GOLD, ss(-.8, .4, z)); c = mix(c, hx('fff0b0'), ss(.86, .95, z * .7 - y * .6 - x * .35))
        slit = np.maximum(ss(.10, .06, ax) * ss(-.15, -.2, z), ss(.2, .14, np.hypot(x, z + .2))) * ss(0, -.3, y); band = ss(.09, .06, np.abs(z - .18))
        return mix(mix(c, hx('a8650f'), band), DARK, slit)

def finish(A, name, origin, base):
    """Joins the parts, unwraps, bakes colour + soft occlusion to one PNG, moves the origin to the attachment."""
    v = np.concatenate(A.v) + base; rest, flow = np.concatenate(A.rest), np.concatenate(A.flow)
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(p) for p in v], [], A.f); me.validate(); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    assert len(me.polygons) == len(A.f)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.006, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT'); me.shade_smooth(); me.calc_loop_triangles()
    bvh = BVHTree.FromPolygons([tuple(p) for p in v], A.f); rng = np.random.default_rng(1)
    D = rng.normal(size=(56, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; ao = np.ones(len(v))
    for i, vert in enumerate(me.vertices):
        nn = np.array(vert.normal); h = t = 0
        for d in D:
            w = d.dot(nn)
            if w > .1:
                hit = bvh.ray_cast(Vector(v[i] + nn * .015), Vector(d), .55); t += w; h += w * (1 - hit[3] / .55) if hit[0] else 0
        ao[i] = 1 - .55 * h / t if t else 1
    uv = np.array([tuple(l.uv) for l in me.uv_layers.active.data])
    buf = np.zeros((TEX * TEX, 3)); got = np.zeros(TEX * TEX, bool); bag = {}
    for tr in me.loop_triangles:
        a, b, c = uv[list(tr.loops)] * TEX - .5; vi = list(tr.vertices)
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int); x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int)
        X, Y = np.meshgrid(np.arange(max(x0, 0), min(x1, TEX - 1) + 1), np.arange(max(y0, 0), min(y1, TEX - 1) + 1)); X, Y = X.ravel(), Y.ravel()
        det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(det) < 1e-9: continue
        w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / det; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / det
        k = (w1 >= -.02) & (w2 >= -.02) & (w1 + w2 <= 1.02)
        W = np.stack([1 - w1 - w2, w1, w2], -1)[k]
        bag.setdefault(A.part[tr.polygon_index], []).append((Y[k] * TEX + X[k], W @ rest[vi], W @ flow[vi], W @ ao[vi]))
    for part, L in bag.items():
        i, r, q, o = (np.concatenate([l[k] for l in L]) for k in range(4))
        buf[i] = np.clip(paint(part, r, q), 0, 1) * (o if part not in ('lock', 'tail', 'ruff') else .45 + .55 * o)[:, None]; got[i] = True
    buf, got = buf.reshape(TEX, TEX, 3), got.reshape(TEX, TEX)
    for _ in range(10):                                  # bleed colour past island edges
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            m = ~got & np.roll(got, sh, ax); buf[m] = np.roll(buf, sh, ax)[m]; got |= m
    buf[~got] = RUST
    path = save_png(buf[::-1], f'textures/{name}.png')
    ob.data.materials.append(material(name, path))
    me.transform(__import__('mathutils').Matrix.Translation(-Vector(origin))); ob.location = origin
    c = np.array([tuple(p.co) for p in me.vertices]); lo, hi = c.min(0), c.max(0); ctr = (lo + hi) / 2
    e = {}
    for p in me.polygons:
        for k in p.edge_keys: e[k] = e.get(k, 0) + 1
    # studio axes: x = -blender x, y = blender z, z = blender y (front -Y -> front -Z)
    info = dict(tris=len(me.loop_triangles), open_edges=sum(n != 2 for n in e.values()), size=[round(float(k), 4) for k in (hi - lo)[[0, 2, 1]]],
                center=[round(float(k), 4) for k in (-ctr[0], ctr[2], ctr[1])], lo=[round(float(k), 3) for k in lo], hi=[round(float(k), 3) for k in hi])
    lim = dict(RedPandaHood=((1.5, 1.5, 2), (1.5, 1.5, 2)), RedPandaTail=((5, 1.5, 3.5), (5, 3, 3.5)), RedPandaScarf=((1.5, 1, 1.5), (1.5, 1, 1.5)))[name]
    print(name, info)
    assert info['tris'] <= 4000 and not info['open_edges'] and all(lo >= -np.array(lim[0])) and all(hi <= np.array(lim[1])), name + ' breaks a Roblox accessory limit'
    return ob, info

def save_png(a, rel):
    from PIL import Image
    p = os.path.join(OUT, rel); os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, optimize=True); return p

def material(name, path=None, color=None, rough=.75, clip=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = rough
    if path:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value = (*(np.array(color) ** 2.2), 1)
    return m

# ---------- classic shirt / trousers, painted from 3D so every seam lines up ----------
def faces(w, d):
    """name -> (centre-relative position at s,t in 0..1, s to image right, t down; perimeter coordinate)."""
    X, Y = w / 2, d / 2                                  # +x = character's left when it faces -Y
    return {'F': lambda s, t: (-X + w * s, -Y + 0 * s, 1 - 2 * t, w * s), 'L': lambda s, t: (X + 0 * s, -Y + d * s, 1 - 2 * t, w + d * s),
            'B': lambda s, t: (X - w * s, Y + 0 * s, 1 - 2 * t, w + d + w * s), 'R': lambda s, t: (-X + 0 * s, Y - d * s, 1 - 2 * t, 2 * w + d + d * s),
            'U': lambda s, t: (-X + w * s, Y - d * t, 1 + 0 * s, w * s), 'D': lambda s, t: (-X + w * s, -Y + d * t, -1 + 0 * s, w * s)}
TORSO = dict(F=(231, 74, 128, 128), R=(165, 74, 64, 128), L=(361, 74, 64, 128), B=(427, 74, 128, 128), U=(231, 8, 128, 64), D=(231, 204, 128, 64))
RLIMB = dict(L=(19, 355, 64, 128), B=(85, 355, 64, 128), R=(151, 355, 64, 128), F=(217, 355, 64, 128), U=(217, 289, 64, 64), D=(217, 485, 64, 64))
LLIMB = dict(F=(308, 355, 64, 128), L=(374, 355, 64, 128), B=(440, 355, 64, 128), R=(506, 355, 64, 128), U=(308, 289, 64, 64), D=(308, 485, 64, 64))

def tooth(p, k, amp, seed, per):
    i = np.floor(p * k) % (per * k); h = hash3(np.stack([i, i * 0 + seed, i * 0], -1)); return (1 - tri(p * k)) * amp * (.55 + .75 * h)
def cloth_torso(x, y, z, p, face):
    n = fur(np.stack([x * 13, y * 13, z * 3.2], -1)); c = mix(RUST, OCHRE, .35 * ss(.5, .85, n)); c = mix(c, RUSTD, .30 * ss(.2, -1, z))
    if face == 'F':
        a = np.arctan2(z + .2, x); r = np.hypot(x / .66, (z + .22) / .72) - .13 * tri(a * 17 / (2 * math.pi)) * (.35 + noise(np.stack([x * 5, z * 5, x * 0], -1))) + .06 * (n - .5)
        c = mix(c, OCHRE, ss(1.06, 1.0, r)); c = mix(c, DARK * 1.15, ss(.97, .93, r))
        bib = z - (.42 + .55 * np.abs(x)) + tooth(p, 5, .20, 3, 6); c = mix(c, CREAM, ss(-.02, .03, bib))
    if face == 'B': c = mix(c, RUSTD, .75 * ss(.26, .10, np.abs(x) + .12 * (n - .5)))
    return c * (.80 + .36 * n)[..., None]
def cloth_limb(x, y, z, p, face, cut, leg):
    n = fur(np.stack([x * 13, y * 13, z * 3.2], -1)); c = mix(RUST, OCHRE, .35 * ss(.5, .85, n)); e = z - cut + tooth(p, 4, .30, 5 + leg, 4)
    c = mix(c, OCHRE, ss(.10, .06, e)); c = mix(c, DARK * 1.1, ss(.02, -.02, e)); c = c * (.80 + .36 * n)[..., None]
    if face == 'F':                                      # toes
        for tx in (-.17, .17): c = mix(c, NOSE, ss(.028, .012, np.abs(x - tx)) * ss(-.70, -.74, z))
        for tx in (-.33, 0, .33): c = mix(c, CREAM, ss(1, .85, np.hypot((x - tx) / .05, (z + .93) / .075)))
    if face == 'D':
        pad = np.hypot(x / .27, (y - .13) / .20)
        for tx, ty in ((-.29, -.16), (0, -.27), (.29, -.16)): pad = np.minimum(pad, np.hypot((x - tx) / .105, (y - ty) / .125))
        c = mix(c, PAD, ss(1.03, .93, pad))
    return c
def make_cloth():
    H, Wd, S = 559, 585, 4; from PIL import Image; out = {}
    for name, cut, leg in (('Shirt', -.10, 0), ('Pants', .05, 1)):
        img = np.zeros((H, Wd, 4))
        for lay, kind in ((TORSO, 0), (RLIMB, 1), (LLIMB, 1)):
            fc = faces(1 if kind else 2, 1)
            for k, (px, py, w, h) in lay.items():
                s, t = np.meshgrid((np.arange(w * S) + .5) / (w * S), (np.arange(h * S) + .5) / (h * S)); x, y, z, p = fc[k](s, t)
                c = cloth_limb(x, y, z, p, k, cut, leg) if kind else cloth_torso(x, y, z, p, k)
                img[py:py + h, px:px + w, :3] = np.clip(c, 0, 1).reshape(h, S, w, S, 3).mean((1, 3)); img[py:py + h, px:px + w, 3] = 1
        p = os.path.join(OUT, f'RedPanda{name}.png'); Image.fromarray((img * 255 + .5).astype(np.uint8), 'RGBA').save(p, optimize=True); out[name] = p
    return out

# ---------- preview mannequin (classic proportions) ----------
def make_avatar(cloth):
    col = bpy.data.collections.new('Mannequin (preview only)'); bpy.context.scene.collection.children.link(col); mats = {k: material(k, p, rough=.85) for k, p in cloth.items()}
    def box(name, w, c, lay, mat):
        f3 = faces(w, 1); v, f, uv = [], [], []
        for k, (px, py, pw, ph) in lay.items():
            for s, t in ((0, 1), (1, 1), (1, 0), (0, 0)):
                x, y, z, _ = f3[k](np.float64(s), np.float64(t)); v.append((x + c[0], y + c[1], z + c[2])); uv.append(((px + s * pw) / 585, 1 - (py + t * ph) / 559))
            n = len(v); f.append((n - 4, n - 3, n - 2, n - 1))
        me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); u = me.uv_layers.new()
        for i, l in enumerate(u.data): l.uv = uv[me.loops[i].vertex_index]
        me.materials.append(mats[mat]); col.objects.link(bpy.data.objects.new(name, me))
    g = .004
    box('Torso', 2, (0, 0, 3), TORSO, 'Shirt'); box('RightArm', 1, (-1.5 - g, 0, 3), RLIMB, 'Shirt'); box('LeftArm', 1, (1.5 + g, 0, 3), LLIMB, 'Shirt')
    box('RightLeg', 1, (-.5 - g, 0, 1), RLIMB, 'Pants'); box('LeftLeg', 1, (.5 + g, 0, 1), LLIMB, 'Pants')
    skin, ink = material('Skin', color=hx('f2c9a0'), rough=.6), material('Ink', color=NOSE, rough=.4)
    def link(o, m):
        for c in o.users_collection: c.objects.unlink(o)
        col.objects.link(o); o.data.materials.append(m)
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.6, depth=1.2, location=HEAD); h = bpy.context.object; h.name = 'Head'; link(h, skin)
    b = h.modifiers.new('b', 'BEVEL'); b.width = .18; b.segments = 6; h.data.shade_smooth()
    for s in (-1, 1): bpy.ops.mesh.primitive_uv_sphere_add(radius=1, location=(s * .19, -.565, 4.66), scale=(.055, .03, .10)); link(bpy.context.object, ink)
    v = []; me = bpy.data.meshes.new('Smile'); K = 14
    for i in range(K):
        a = math.radians(205 + 130 * i / (K - 1)); x, z = .24 * math.cos(a), 4.55 + .22 * math.sin(a); y = -math.sqrt(.36 - x * x) - .004; v += [(x, y, z - .016), (x, y, z + .016)]
    me.from_pydata(v, [], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(K - 1)]); o = bpy.data.objects.new('Smile', me); col.objects.link(o); me.materials.append(ink)
    return col

def render(views):
    import addon_utils
    addon_utils.enable('cycles'); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = False
    try: sc.cycles.use_denoising = True
    except Exception: pass
    sc.view_settings.view_transform = 'Standard'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.80, .88, .80, 1); bg.inputs[1].default_value = .55
    bpy.ops.mesh.primitive_plane_add(size=200); bpy.context.object.name = 'Floor'; bpy.context.object.data.materials.append(material('Floor', color=hx('dfe8d6'), rough=1))
    piv = bpy.data.objects.new('Rig', None); sc.collection.objects.link(piv)
    for loc, e, s in (((-5, -7, 9), 620, 3), ((7, -5, 5), 200, 5), ((2, 8, 9), 420, 3)):
        l = bpy.data.lights.new('L', 'AREA'); l.energy = e; l.size = s; o = bpy.data.objects.new('L', l); o.location = loc; o.rotation_euler = (Vector((0, 0, 3)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); o.parent = piv; sc.collection.objects.link(o)
    cam = bpy.data.objects.new('Cam', bpy.data.cameras.new('Cam')); sc.collection.objects.link(cam); sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = 800, 1000
    for name, ang, h, dist, tz, lens in views:
        a = math.radians(ang); piv.rotation_euler = (0, 0, a); t = Vector((0, 0, tz)); cam.location = (math.sin(a) * dist, -math.cos(a) * dist, h); cam.data.lens = lens
        cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(OUT, 'preview', name + '.png'); bpy.ops.render.render(write_still=True)

def export(obs):
    turn = __import__('mathutils').Matrix.Rotation(math.pi, 4, 'Z')
    for ob in obs:
        c = ob.copy(); c.data = ob.data.copy(); bpy.context.scene.collection.objects.link(c); nm = ob.name; ob.name = nm + '_src'; c.name = nm; c.location = (0, 0, 0)
        bpy.ops.object.select_all(action='DESELECT'); c.select_set(True); bpy.context.view_layer.objects.active = c; os.makedirs(os.path.join(OUT, 'models'), exist_ok=True)
        # settings from Roblox's Blender guide: Z forward, Y up, FBX unit scale, textures embedded
        bpy.ops.export_scene.fbx(filepath=os.path.join(OUT, 'models', nm + '.fbx'), use_selection=True, axis_forward='Z', axis_up='Y', apply_scale_options='FBX_SCALE_UNITS',
                                 path_mode='COPY', embed_textures=True, object_types={'MESH'}, add_leaf_bones=False, bake_anim=False, bake_space_transform=True)
        c.data.transform(turn); bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'models', nm + '.glb'), use_selection=True, export_format='GLB')
        bpy.data.objects.remove(c); ob.name = nm

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'NONE'
specs = {}; obs = []
for fn, name, origin, base in ((make_hood, 'RedPandaHood', (0, 0, 5.2), HEAD), (make_tail, 'RedPandaTail', (0, .5, 3), np.zeros(3)), (make_scarf, 'RedPandaScarf', (0, 0, 4), np.zeros(3))):
    o, specs[name] = finish(fn(), name, origin, base); obs.append(o)
ATT = dict(RedPandaHood=('Hat', 'HatAttachment'), RedPandaTail=('Back', 'BodyBackAttachment'), RedPandaScarf=('Neck', 'NeckAttachment'))
rows = '\n'.join('\t%s = { size = Vector3.new(%s, %s, %s), center = Vector3.new(%s, %s, %s), kind = "%s", attachment = "%s" },' % (n, *s['size'], *s['center'], *ATT[n]) for n, s in specs.items())
open(os.path.join(OUT, 'studio-setup.lua'), 'w').write(open(os.path.join(HERE, 'studio-setup.template.lua')).read().replace('--[[ITEMS]]', rows.strip()))
export(obs); make_avatar(make_cloth())
if '--no-render' not in ARGS:
    render([('front', 0, 3.6, 13, 2.95, 62), ('three-quarter', -32, 4.6, 13, 2.95, 62), ('back', 150, 4.4, 13, 2.95, 62), ('face', -14, 4.9, 7, 4.55, 75)])
bpy.ops.file.pack_all(); bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'red-panda-outfit.blend'), compress=True)
