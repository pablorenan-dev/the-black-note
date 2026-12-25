# SPDX-License-Identifier: GPL-3.0-or-later
"""Cabelo em mechas: cada mecha e uma lamina curva que nasce no couro cabeludo."""
import numpy as np
import human as H


class Scalp:
    def __init__(self, center, radii):
        self.c, self.r = np.array(center, float), np.array(radii, float)

    def at(self, az, el, k=1.):
        a, e = np.radians(az), np.radians(el)
        d = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])
        return self.c + d * self.r * k

    def out(self, p):
        d = (np.asarray(p) - self.c) / self.r ** 2
        return d / np.linalg.norm(d, axis=-1, keepdims=True)

    def push(self, p, k=1.04):
        """Garante que nada entre na cabeca."""
        d = (p - self.c) / self.r
        m = np.linalg.norm(d, axis=-1, keepdims=True)
        return np.where(m < k, self.c + d / np.maximum(m, 1e-6) * k * self.r, p)


def bezier(P, n):
    t = np.linspace(0, 1, n)[:, None]
    a, b, c, d = map(np.asarray, P)
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d


def blade(curve, out, width, thick, seed=0, ring=6):
    """Lamina de secao em lente. uv.x = volta, uv.y = da raiz a ponta."""
    k = len(curve)
    tan = np.gradient(curve, axis=0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    nor = out - (out * tan).sum(1, keepdims=True) * tan
    nor /= np.linalg.norm(nor, axis=1, keepdims=True)
    side = np.cross(tan, nor)
    t = np.linspace(0, 1, k)
    ang = np.linspace(0, 2 * np.pi, ring, endpoint=False)
    # secao: larga no lado, com quina suave por fora e achatada por dentro
    cx, cy = np.cos(ang), np.sin(ang)
    cy = np.where(cy > 0, cy, cy * .45)
    rows, uv = [], []
    for i in range(k):
        rows.append(curve[i] + np.outer(cx * width[i], side[i]) + np.outer(cy * thick[i], nor[i]))
        uv.append(np.column_stack([cx * .5 + .5, np.full(ring, t[i])]))
    v = np.concatenate(rows)
    uv = np.concatenate(uv)
    tris = []
    for i in range(k - 1):
        for a in range(ring):
            b = (a + 1) % ring
            p, q, r, s = i * ring + a, i * ring + b, (i + 1) * ring + a, (i + 1) * ring + b
            tris += [[p, r, s], [p, s, q]]
    return v, np.array(tris), uv


def lock(scalp, root, end, width, lift=.12, drop=.35, bulge=.1, thick=.34, n=12, tip=.0, bend=(0, 0, 0), blunt=.62, keep=1.03):
    """Mecha de root (az, el) ate end (x, y, z)."""
    R = scalp.at(*root, .97)
    E = np.array(end, float)
    nr, ne = scalp.out(R), scalp.out(E)
    L = np.linalg.norm(E - R)
    P1 = R + nr * lift * 1.6 + (E - R) * .28 + np.array(bend) * .5
    P2 = E + ne * bulge + np.array([0, drop * L * .6, 0]) + (R - E) * .12 + np.array(bend)
    c = bezier((R, P1, P2, E), n)
    c[:-2] = scalp.push(c[:-2], keep)
    t = np.linspace(0, 1, n)
    w = np.where(t < blunt, .55 + .45 * np.sin(np.pi / 2 * t / blunt), np.maximum(1 - ((t - blunt) / (1 - blunt)) ** 1.5, tip)) * width
    w[-1] = max(tip * width, .004)
    out = scalp.out(c)
    return blade(c, out, w, w * thick + .008)


def join(parts):
    v, n, t, uv, k = [], [], [], [], 0
    for a, tri, u in parts:
        v.append(a); n.append(H.normals(a, tri)); t.append(tri + k); uv.append(u); k += len(a)
    return np.concatenate(v), np.concatenate(n), np.concatenate(t), np.concatenate(uv)
