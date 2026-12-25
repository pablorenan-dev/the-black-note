# SPDX-License-Identifier: GPL-3.0-or-later
"""Monta o investigador completo, ja na pose de escrita, e exporta para o jogo."""
from pathlib import Path
import numpy as np
import teo, sit, human as H, face as F, hair as C
from inkmodel import Model, seen_from_outside, prune
from mathutils.bvhtree import BVHTree

HERE = Path(__file__).parent
OUT = HERE.parent / 'site/models/teo.json'
RUN = [('base', None, 'pelvis'), ('spine', 'base', 'spine_02'), ('chest', 'spine', 'spine_03'), ('neck', 'chest', 'neck_01'), ('head', 'neck', 'head'), ('tail', 'head', None),
       ('clavicle_l', 'chest', 'clavicle_l'), ('upperarm_l', 'clavicle_l', 'upperarm_l'), ('lowerarm_l', 'upperarm_l', 'lowerarm_l'), ('hand_l', 'lowerarm_l', 'hand_l'),
       ('clavicle_r', 'chest', 'clavicle_r'), ('upperarm_r', 'clavicle_r', 'upperarm_r'), ('lowerarm_r', 'upperarm_r', 'lowerarm_r'), ('hand_r', 'lowerarm_r', 'hand_r')]

rest = teo.build()
B = sit.seated(teo.bones)
R, P = B.solve()
names = [b['name'] for b in teo.bones]
ey = F.landmarks(rest)['eye']['l'][1]


def run_weights(W):
    """Pesos do esqueleto completo -> ossos do jogo."""
    index = {src: k for k, (_, _, src) in enumerate(RUN) if src}
    out = np.zeros((len(W), len(RUN)))
    for k, n in enumerate(names):
        if n in index: j = index[n]
        elif any(n.startswith(f) for f in ('index', 'middle', 'ring', 'pinky', 'thumb')): j = index['hand_' + n[-1]]
        elif n == 'spine_01': j = index['spine_02']
        else: j = 0
        out[:, j] += W[:, k]
    return out


hi = names.index('head')
head_at = lambda p: (np.asarray(p) - B.head[hi]) @ R[hi].T + P[hi]
head_n = lambda n: np.asarray(n) @ R[hi].T
knot = head_at([0, ey - .42, -.66])
model = Model([(n, p, knot if s is None else P[names.index(s)]) for n, p, s in RUN])

# ---- pele: cabeca (com expressoes) e maos ----------------------------------
EXPR = {'blink': {'eye-left-closure': 1, 'eye-right-closure': 1}, 'narrow': {'eye-left-slit': .55, 'eye-right-slit': .55, 'eyebrows-left-down': .6, 'eyebrows-right-down': .6},
        'wide': {'eye-left-opened-up': .8, 'eye-right-opened-up': .8, 'eyebrows-left-up': .8, 'eyebrows-right-up': .8}, 'smile': {'mouth-corner-puller': .5, 'mouth-angles-up': .35}, 'frown': {'mouth-depression': .45, 'mouth-angles-down': .4}}
shapes = {k: teo.build(e) for k, e in EXPR.items()}
Wr = run_weights(teo.W)


def skin_part(keep):
    f = [q for q in H.group_faces('body') if keep(q)]
    S, q = H.catmull_clark(len(rest), f)
    used = np.unique(np.concatenate([np.array(x) for x in q]))
    return S[used], H.triangles(H.compact(q, np.zeros((S.shape[0], 1)))[0])


handw = teo.W[:, [k for k, n in enumerate(names) if n.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))]].sum(1)
Sh, th = skin_part(lambda q: rest[q][:, 1].min() > 5.75 and np.abs(rest[q][:, 0]).max() < 1.05)
face0 = Sh @ rest
skin = F.Skin(face0, th)
strokes0 = teo.merge(F.strokes(rest, skin, {**teo.STYLE, 'mouth_y': F.landmarks(rest)['nose'][1] - .33}))
eyes0 = {s: F.eye_patch(rest, s) for s in 'lr'}
n0 = F.relax_normals(H.normals(face0, th), th, teo.face_weight(face0), 10)

# o que fica escondido pelo cabelo, pelos olhos e dentro da boca sai do modelo
(hv, hn, htri, huv), _ = teo.hair(ey)
allv = np.vstack([face0] + [e[0] for e in eyes0.values()])
alltri = np.vstack([th, eyes0['l'][2] + len(face0), eyes0['r'][2] + len(face0) + len(eyes0['l'][0])])
tree = BVHTree.FromPolygons([tuple(p) for p in allv], [tuple(map(int, t)) for t in alltri])
low = face0[th][:, :, 1].mean(1) < 6.35
keep = seen_from_outside(face0, th, tree, reach=3.) & ~low
wh = Sh @ teo.W
R1 = np.array(R)
posed = lambda v, w: B.skin(v, w, R1, P)
v, tri, (w, wr, nn, ink, soft, *deltas) = prune(face0, th[keep], wh, Sh @ Wr, n0, teo.hairline(face0, ey)[1], teo.face_weight(face0),
                                               *[posed(Sh @ s, wh) - posed(face0, wh) for s in shapes.values()])
print('cabeca', len(face0), '->', len(v))
model.add('rosto', 'skin', posed(v, w), B.skin_normals(nn, w, R1), tri, weights=wr, field=np.column_stack([ink, soft]), morphs=dict(zip(EXPR, deltas)), outline=1)

# tracos do rosto acompanham as expressoes
sv, sn, st = strokes0
morph = {}
for key, s in shapes.items():
    sk = F.Skin(Sh @ s, th)
    try:
        a = teo.merge(F.strokes(s, sk, {**teo.STYLE, 'mouth_y': F.landmarks(rest)['nose'][1] - .33}))[0]
        morph[key] = head_n(a - sv)
    except AssertionError as e:
        print('traco sem expressao', key, e)
model.add('tracos', 'line', head_at(sv), head_n(sn), st, bone='head', morphs=morph, double=True)
for s in 'lr':
    a, b, c, uv = eyes0[s]
    model.add(f'olho_{s}', 'eye', head_at(a), head_n(b), c, bone='head', uv=uv)

# cabelo: o rabo de cavalo tem osso proprio
back = np.zeros(len(hv), bool)
parts = np.where((hv[:, 2] < -.6) & (hv[:, 1] < ey - .4))[0]
wt = np.zeros((len(hv), len(RUN)))
t = F.smooth(-.62, -.78, hv[:, 2]) * F.smooth(ey - .3, ey - .5, hv[:, 1])
wt[:, model.index['tail']] = t
wt[:, model.index['head']] = 1 - t
model.add('cabelo', 'hair', head_at(hv), head_n(hn), htri, weights=wt, uv=huv, outline=1)

Sm, tm = skin_part(lambda q: handw[q].min() > .12)
m0 = Sm @ rest
wm = Sm @ teo.W
mp = posed(m0, wm)
model.add('maos', 'skin', mp, H.normals(mp, tm), tm, weights=Sm @ Wr, field=np.column_stack([np.full(len(mp), -1.), np.zeros(len(mp))]), outline=1)

# ---- casaco ------------------------------------------------------------------
z = np.load(HERE / 'coat.npz')
q = z['f'].tolist()
S2, q2 = H.catmull_clark(len(z['v']), q)
cv, cr, cw = S2 @ z['v'], S2 @ z['rest'], S2 @ z['w']
tc = H.triangles(q2)
cut = cr[tc][:, :, 1].max(1) < 6.42
tc = tc[cut]
cn = H.normals(cv, H.triangles(q2))
rest_tree = BVHTree.FromPolygons([tuple(p) for p in cr], [tuple(map(int, t)) for t in tc])
cwr = run_weights(cw)


def on_coat(xy, lift):
    """Leva pontos do molde (vistos de frente, em repouso) para o casaco ja vestido."""
    pts, nor, wei = [], [], []
    for (x, y), l in zip(xy, lift):
        loc, _, face, _ = rest_tree.ray_cast((x, y, 9.), (0, 0, -1.))
        assert loc is not None, (x, y)
        a = tc[face]
        b = np.clip(np.linalg.lstsq(np.vstack([cr[a].T, np.ones(3)]), np.append(np.array(loc), 1), rcond=None)[0], 0, 1)
        b /= b.sum()
        n = b @ cn[a]; n /= np.linalg.norm(n)
        pts.append(b @ cv[a] + n * l); nor.append(n); wei.append(b @ cwr[a])
    return np.array(pts), np.array(nor), np.array(wei)


def along(points, n):
    p = np.array(points, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    s = np.linspace(0, d[-1], n)
    s = np.sort(np.r_[s, d[1:-1]])[:n] if n > len(p) else s
    return np.column_stack([np.interp(s, d, p[:, k]) for k in range(p.shape[1])])


def strip(inner, outer, n, m, lift, side=1):
    a, b = along(inner, n), along(outer, n)
    xy, uv, lf = [], [], []
    for i in range(n):
        for k in range(m):
            t = k / (m - 1)
            p = a[i] * (1 - t) + b[i] * t
            xy.append([p[0] * side, p[1]]); uv.append([t, i / (n - 1)]); lf.append(lift(t, i / (n - 1)))
    v, nn, w = on_coat(xy, lf)
    # apara as ondulacoes do tecido por baixo: a lapela e entretelada
    g = v.reshape(n, m, 3)
    for _ in range(10):
        g[1:-1] = g[1:-1] * .5 + (g[2:] + g[:-2]) * .25
    v = g.reshape(-1, 3)
    tris = []
    for i in range(n - 1):
        for k in range(m - 1):
            p, r = i * m + k, (i + 1) * m + k
            tris += [[p, p + 1, r + 1], [p, r + 1, r]] if side > 0 else [[p, r + 1, p + 1], [p, r, r + 1]]
    tris = np.array(tris)
    return v, H.normals(v, tris), tris, w, np.array(uv)


hw = np.interp(cr[:, 1], [3.5, 4.4, 5.4, 6.4], [-.02, .17, .36, .56])
shirt = np.where(cr[:, 2] > 0, hw - np.abs(cr[:, 0]), -1)
tree = BVHTree.FromPolygons([tuple(p) for p in cv], [tuple(map(int, t)) for t in tc])
keep = seen_from_outside(cv, tc, tree, reach=9., rays=26)
v, tri, (nn, wr, fld) = prune(cv, tc[keep], cn, cwr, shirt)
print('casaco', len(cv), '->', len(v))
model.add('casaco', 'coat', v, nn, tri, weights=wr, field=np.column_stack([fld, np.zeros(len(v))]), outline=1)
for side in (1, -1):
    s = 'l' if side > 0 else 'r'
    a = strip([(.02, 3.5), (.2, 4.4), (.38, 5.4), (.5, 6.05)], [(.05, 3.45), (.55, 4.1), (.92, 4.85), (1.04, 5.32), (.78, 5.42), (.94, 5.66), (.7, 6.12)], 34, 6, lambda t, y: .05 + .05 * (1 - t), side)
    model.add(f'lapela_{s}', 'lapel', a[0], a[1], a[2], weights=a[3], uv=a[4], outline=1, double=True)
    a = strip([(.03, 6.02), (.3, 6.2), (.5, 6.3)], [(.1, 5.86), (.36, 5.62), (.58, 6.05)], 12, 5, lambda t, y: .1, side)
    model.add(f'colarinho_{s}', 'cloth', a[0], a[1], a[2], weights=a[3], uv=a[4], outline=1, double=True)
a = strip([(-.07, 3.42), (-.17, 3.8), (-.13, 5.0), (-.085, 5.82), (-.13, 6.0), (-.1, 6.12)], [(.07, 3.42), (.17, 3.8), (.13, 5.0), (.085, 5.82), (.13, 6.0), (.1, 6.12)], 26, 5, lambda t, y: .05 + .05 * np.sin(np.pi * t) + (.05 if y > .9 else 0))
model.add('gravata', 'tie', a[0], a[1], a[2], weights=a[3], uv=a[4], outline=1, double=True)

# ---- golas e punhos: aneis --------------------------------------------------


def ring(rows, weights, look, name, close=False, uv=True):
    """rows: lista de aneis (n, 3) de baixo para cima."""
    m, n = len(rows), len(rows[0])
    v = np.concatenate(rows)
    tris = []
    for r in range(m - 1):
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            p, q, a, b = r * n + i, r * n + j, (r + 1) * n + i, (r + 1) * n + j
            tris += [[p, q, b], [p, b, a]]
    tris = np.array(tris)
    u = np.column_stack([np.tile(np.linspace(0, 1, n), m), np.repeat(np.linspace(0, 1, m), n)])
    nn = H.normals(v, tris)
    model.add(name, look, v, nn, tris, weights=weights if weights.ndim == 2 else np.tile(weights, (len(v), 1)), uv=u, double=True, outline=1)


def mixw(**k):
    w = np.zeros(len(RUN))
    for n, x in k.items(): w[model.index[n]] = x
    return w


full = lambda **k: np.array([[k.get(n, 0) for n in names]])
ni, ci = names.index('neck_01'), names.index('spine_03')
def lbs(p, neckw):
    p = np.asarray(p)
    a = (p - B.head[ni]) @ R[ni].T + P[ni]
    b = (p - B.head[ci]) @ R[ci].T + P[ci]
    return a * neckw + b * (1 - neckw)


# gola alta do casaco, aberta na frente
th_ = np.radians(np.linspace(-138, 138, 45))
rows = []
for k in np.linspace(0, 1, 6):
    side = np.abs(np.sin(th_)); front = F.smooth(np.radians(70), np.radians(138), np.abs(th_))
    h = (.72 + .1 * side) * (1 - .35 * front)
    rx, rz = .72 + .2 * k + .06 * np.sin(np.pi * k), .66 + .14 * k
    p = np.column_stack([np.sin(th_) * rx * (1 + .1 * front * k), 6.02 + h * k - .28 * front, .2 - np.cos(th_) * rz + .1 * k])
    rows.append(lbs(p, .35 * k))
wn = np.concatenate([np.tile(mixw(chest=1 - .35 * k, neck=.35 * k), (45, 1)) for k in np.linspace(0, 1, 6)])
ring(rows, wn, 'collar', 'gola')
# colarinho da camisa
th_ = np.radians(np.linspace(-168, 168, 41))
rows = []
for k in np.linspace(0, 1, 4):
    front = F.smooth(np.radians(80), np.radians(168), np.abs(th_))
    p = np.column_stack([np.sin(th_) * (.6 - .03 * k), 6.1 + .55 * k - .22 * front, .27 - np.cos(th_) * (.6 - .02 * k) + .06 * k])
    rows.append(lbs(p, .5))
ring(rows, np.tile(mixw(chest=.5, neck=.5), (41 * 4, 1)), 'cloth', 'colarinho')
# punhos da camisa
for s in 'lr':
    e, wst = P[names.index(f'lowerarm_{s}')], P[names.index(f'hand_{s}')]
    ax = (wst - e) / np.linalg.norm(wst - e)
    pts = mp[np.abs((mp - wst) @ ax) < .06]
    pts = pts[np.linalg.norm(pts - wst, axis=1) < .7]
    c = pts.mean(0)
    u, sv_, vt = np.linalg.svd(pts - c)
    a1 = vt[0] - np.dot(vt[0], ax) * ax; a1 /= np.linalg.norm(a1); a2 = np.cross(ax, a1)
    r1, r2 = np.abs((pts - c) @ a1).max() + .05, np.abs((pts - c) @ a2).max() + .05
    t = np.linspace(0, 2 * np.pi, 24, endpoint=False)
    rows = [c + ax * d + np.outer(np.cos(t) * r1 * g, a1) + np.outer(np.sin(t) * r2 * g, a2) for d, g in ((-.55, 1.02), (-.1, 1.06), (.16, 1.08), (.17, 1.0))]
    ring(rows, mixw(**{f'lowerarm_{s}': .75, f'hand_{s}': .25}), 'cloth', f'punho_{s}', close=True)

nib, up = B.pen
print(model.save(OUT, desk=sit.DESK, nib=[float(x) for x in nib], pen=[float(x) for x in up], face=[float(x) for x in R[hi] @ [0, 0, 1]], crown=[float(x) for x in R[hi] @ [0, 1, 0]]))
for m in model.meshes: print(' ', m['name'], m['count'])
