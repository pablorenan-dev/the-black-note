# SPDX-License-Identifier: GPL-3.0-or-later
"""Rosto estilizado: deforma a cabeca realista para um desenho de anime adulto
e gera os tracos de tinta (cilios, sobrancelhas, boca) como fitas sobre a pele."""
import bpy  # precisa vir antes de mathutils
import numpy as np
from scipy.spatial import cKDTree
import human as H

LASH_UP = {'l': [14749, 14748, 14747, 14746, 14745, 14744, 14742, 14743, 14760, 14761, 14762, 14763]}
LASH_LO = {'l': [14751, 14752, 14753, 14754, 14755, 14756, 14757, 14758, 14759]}
# o lado direito espelha a numeracao: acha pelo vertice simetrico na malha base
_base = H.load_obj()[0]
_tree = cKDTree(_base[14600:15000])
def _mirror(ids):
    p = _base[ids] * [-1, 1, 1]
    d, i = _tree.query(p)
    assert d.max() < 1e-3, d.max()
    return [int(k) + 14600 for k in i]
LASH_UP['r'] = _mirror(LASH_UP['l'])
LASH_LO['r'] = _mirror(LASH_LO['l'])


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def landmarks(v):
    eye = {s: (v[LASH_UP[s]].mean(0) + v[LASH_LO[s]].mean(0)) / 2 for s in 'lr'}
    body = v[:13380]
    mid = body[np.abs(body[:, 0]) < .02]
    ey = eye['l'][1]
    nose = mid[(mid[:, 1] < ey - .15) & (mid[:, 1] > ey - .6)]
    nose = nose[np.argmax(nose[:, 2])]
    return {'eye': eye, 'nose': nose, 'top': body[:, 1].max()}


def head_mask(v, bones, weights):
    names = [b['name'] for b in bones]
    w = weights[:, names.index('head')].copy()
    # helpers (olhos, cilios, dentes) pertencem inteiros a cabeca
    w[14598:15328] = 1
    return w


def anime(v, lm, mask, p):
    """p: dicionario de proporcoes. Devolve a malha deformada."""
    v = v.copy()
    out = v.copy()
    # olhos maiores
    for s in 'lr':
        c = lm['eye'][s]
        d = v - c
        r = np.sqrt((d[:, 0] / 1.0) ** 2 + (d[:, 1] * 1.35) ** 2)
        w = (1 - smooth(p['eye_in'], p['eye_out'], r)) * (v[:, 2] > .7) * mask
        out[:, 0] += (p['eye_w'] - 1) * d[:, 0] * w
        out[:, 1] += (p['eye_h'] - 1) * d[:, 1] * w
        # inclina o canto de fora
        side = 1 if s == 'l' else -1
        out[:, 1] += p['eye_tilt'] * d[:, 0] * side * w
    v = out
    ey = lm['eye']['l'][1]
    chin = p['chin_y']
    t = np.clip((ey - .1 - v[:, 1]) / (ey - .1 - chin), 0, 1.25)
    k = 1 - p['jaw'] * smooth(0, 1, t) * mask
    v[:, 0] *= k
    # queixo mais longo e um pouco a frente
    low = smooth(.55, 1.0, t) * mask * smooth(.7, 1.3, v[:, 2])
    v[:, 1] -= p['chin_len'] * low
    v[:, 2] += p['chin_out'] * low
    # cranio
    up = smooth(ey + .1, lm['top'], v[:, 1]) * mask
    v[:, 1] += p['skull'] * up
    v[:, 0] *= 1 + p['skull_w'] * up
    # largura geral
    v[:, 0] *= 1 - p['narrow'] * mask
    return v


def ribbon(points, normal, width, lift=.006, across=3):
    """Fita ao longo de uma curva: points (k,3), normal (k,3), width(t)->(acima, abaixo)."""
    k = len(points)
    tan = np.gradient(points, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    side = np.cross(normal, tan)
    side /= np.linalg.norm(side, axis=1, keepdims=True)
    t = np.linspace(0, 1, k)
    up, down = width(t)
    rows = []
    for a in np.linspace(0, 1, across):
        off = up * (1 - a) - down * a
        rows.append(points + side * off[:, None] + normal * lift)
    v = np.stack(rows, 1).reshape(-1, 3)
    n = np.repeat(normal, across, axis=0)
    tris = []
    for i in range(k - 1):
        for a in range(across - 1):
            p, q = i * across + a, (i + 1) * across + a
            tris += [[p, q, q + 1], [p, q + 1, p + 1]]
    return v, n, np.array(tris)


def resample(points, n, smoothness=3):
    """Curva suave (Catmull-Rom centripeta simplificada) com n pontos."""
    from scipy.interpolate import splprep, splev
    tck, _ = splprep(np.asarray(points).T, s=0, k=min(smoothness, len(points) - 1))
    return np.array(splev(np.linspace(0, 1, n), tck)).T


class Skin:
    """Superficie da pele para apoiar tracos: projeta pontos vistos de frente (x, y)."""
    def __init__(self, v, tris):
        from mathutils.bvhtree import BVHTree
        self.v, self.t = v, np.asarray(tris)
        self.n = H.normals(v, self.t)
        self.tree = BVHTree.FromPolygons([tuple(p) for p in v], [tuple(map(int, t)) for t in self.t])

    def _normal(self, face, point):
        a, b, c = self.v[self.t[face]]
        m = np.column_stack([a, b, c])
        w = np.clip(np.linalg.lstsq(m, point, rcond=None)[0], 0, 1)
        n = (self.n[self.t[face]] * w[:, None]).sum(0)
        return n / np.linalg.norm(n)

    def project(self, xy, z0=8.):
        return self.cast([(x, y, z0) for x, y in xy], (0, 0, -1))

    def cast(self, origins, direction):
        pts, nrm = [], []
        for o in origins:
            loc, _, face, _ = self.tree.ray_cast(tuple(o), tuple(direction))
            assert loc is not None, f'raio perdido em {o}'
            pts.append(tuple(loc)); nrm.append(self._normal(face, np.array(loc)))
        return np.array(pts), np.array(nrm)

    def nearest(self, points):
        pts, nrm = [], []
        for o in points:
            loc, _, face, _ = self.tree.find_nearest(tuple(o))
            pts.append(tuple(loc)); nrm.append(self._normal(face, np.array(loc)))
        return np.array(pts), np.array(nrm)


def relax_normals(n, tris, weight, steps=6):
    """Suaviza as normais onde weight > 0: a sombra do rosto fica limpa."""
    import scipy.sparse as sp
    k = len(n)
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]])
    A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (k, k)).tocsr()
    A = ((A + A.T) > 0).astype(float)
    A = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    m = n.copy()
    w = weight[:, None]
    for _ in range(steps):
        m = m * (1 - .7 * w) + (A @ m) * .7 * w
        m /= np.linalg.norm(m, axis=1, keepdims=True)
    return m


# ---- Olhos e tracos ---------------------------------------------------------

def eye_patch(v, side):
    """Superficie do olho, encaixada atras das palpebras. uv = posicao no olho."""
    up, lo = v[LASH_UP[side]], v[LASH_LO[side]]
    pts = np.vstack([up, lo])
    x, y, z = pts.T
    A = np.column_stack([np.ones_like(x), x, y, x * x, y * y])
    q = np.linalg.lstsq(np.vstack([A, [0, 0, 0, 0, .4]]), np.append(z, -.4 * .9), rcond=None)[0]
    n = 13
    U, L = resample(up, n), resample(np.vstack([up[:1], lo, up[-1:]]), n)
    c = (up.mean(0) + lo.mean(0)) / 2
    half = np.ptp(up[:, 0]) / 2
    rows, uv = [], []
    for t in np.linspace(-.3, 1.3, 9):
        p = L * (1 - t) + U * t
        p = c + (p - c) * [1.06, 1, 1]
        z = q[0] + q[1] * p[:, 0] + q[2] * p[:, 1] + q[3] * p[:, 0] ** 2 + q[4] * p[:, 1] ** 2
        rows.append(np.column_stack([p[:, 0], p[:, 1], z - .012]))
        uv.append(np.column_stack([(p[:, 0] - c[0]) / half, (p[:, 1] - c[1]) / half]))
    vv, uv = np.concatenate(rows), np.concatenate(uv)
    tris = []
    for r in range(8):
        for i in range(n - 1):
            a, b = r * n + i, (r + 1) * n + i
            tris += [[a, a + 1, b + 1], [a, b + 1, b]]
    tris = np.array(tris)
    nn = H.normals(vv, tris)
    if nn[:, 2].mean() < 0:
        tris = tris[:, ::-1]; nn = -nn
    return vv, nn, tris, uv


def taper(peak, start, end, power=.7):
    """Largura do traco: cresce de start ate peak e some em end (fracoes)."""
    def width(t):
        w = np.where(t < peak, start + (1 - start) * np.clip(t / peak, 0, 1) ** power, end + (1 - end) * np.clip((1 - t) / (1 - peak), 0, 1) ** power)
        return w
    return width


def strokes(v, skin, style):
    """Fitas de tinta do rosto na forma atual (as mesmas fitas, em ordem fixa)."""
    out = []
    front = np.array([0, 0, 1.])
    for side, sx in (('l', 1), ('r', -1)):
        up, lo = v[LASH_UP[side]][::-1], v[LASH_LO[side]][::-1]  # de dentro para fora
        c = (up.mean(0) + lo.mean(0)) / 2
        lid = up[:-3]  # as ultimas viram para baixo no canto; o traco segue reto para fora
        flick = [lid[-1] + np.array([sx * style['flick'] * k, style['flick_up'] * k * k - .012 * k, -.03 * k]) for k in (.5, 1)]
        curve = resample(np.vstack([lid, flick]), 26)
        n = np.tile(front, (26, 1)) + np.column_stack([np.linspace(-.1, .75, 26) * sx, np.zeros(26), np.zeros(26)])
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        w = taper(.68, .25, .02)
        out.append(('cilio', *ribbon(curve, n, lambda t: (style['lash'] * w(t) * sx, style['lash'] * .3 * w(t) * sx), lift=.012)))
        low = resample(lo[len(lo) // 3:], 14)
        n = np.tile(front, (14, 1)) + np.column_stack([np.linspace(.2, .7, 14) * sx, np.zeros(14), np.zeros(14)])
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        w2 = taper(.75, .1, .2)
        out.append(('inferior', *ribbon(low, n, lambda t: (0 * t, style['lower'] * w2(t) * sx), lift=.01)))
        # dobra da palpebra
        fold = np.column_stack([up[2:, 0], up[2:, 1] + style['fold'] * np.linspace(.55, 1, len(up) - 2)])
        p, n = skin.project(resample(fold, 16, 3) if False else fold)
        curve = resample(p, 18); nn = resample(n, 18)
        w3 = taper(.55, .1, .1)
        out.append(('dobra', *ribbon(curve, nn, lambda t: (style['crease'] * w3(t) * sx, 0 * t), lift=.008)))
        # sobrancelha
        brow = np.array([[c[0] + sx * a, c[1] + b] for a, b in style['brow']])
        p, n = skin.project(resample(brow, 20))
        w4 = taper(.3, .55, .0, .85)
        out.append(('sobrancelha', *ribbon(p, n, lambda t: (style['brow_w'] * .5 * w4(t) * sx, style['brow_w'] * .5 * w4(t) * sx), lift=.014)))
    # boca: segue o encontro dos labios
    xs = np.linspace(-style['mouth'], style['mouth'], 17)
    ny = style['mouth_y']
    ys = np.linspace(ny + .1, ny - .1, 41)
    seam = []
    for x in xs:
        p, _ = skin.project([(x, y) for y in ys])
        curv = p[:, 2] - (np.roll(p[:, 2], 4) + np.roll(p[:, 2], -4)) / 2
        curv[:4] = curv[-4:] = 1
        seam.append(ys[np.argmin(curv)])
    seam = np.convolve(np.pad(seam, 2, mode='edge'), np.ones(5) / 5, 'valid')
    p, n = skin.project(np.column_stack([xs, seam]))
    p[:, 2] += .012
    m = lambda t: np.sin(np.pi * np.clip(t, .02, .98)) ** .6
    out.append(('boca', *ribbon(resample(p, 24), resample(n, 24), lambda t: (style['lip'] * m(t), style['lip'] * m(t)), lift=.012)))
    return out
