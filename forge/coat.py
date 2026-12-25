# SPDX-License-Identifier: GPL-3.0-or-later
"""Casaco do investigador: superficie do traje inflada, simulada ate a pose."""
from pathlib import Path
import numpy as np
import teo, sit, drape, human as H, face as F


OUT = Path(__file__).with_name('coat.npz')


def garment(v, floor=.2):
    return [q for q in H.group_faces('helper-tights') if v[q][:, 1].min() > floor]


def animate(v, W, B, steps):
    out = []
    for k in range(steps):
        t = k / (steps - 1)
        R, P = B.solve(t * t * (3 - 2 * t))
        out.append(B.skin(v, W, R, P))
    return out


def make(steps=42, settle=34):
    v = teo.build()
    B = sit.seated(teo.bones)
    # corpo de colisao: tronco, bracos, pescoco e quadril
    bf = [q for q in H.group_faces('body') if v[q][:, 1].min() > -1.5 and v[q][:, 1].max() < 7.9]
    bf, used, (bv, bw) = H.compact(bf, v, teo.W)
    body = animate(bv, bw, B, steps)
    # roupa
    gf = garment(v)
    gf, gused, (gv, gw) = H.compact(gf, v, teo.W)
    n = H.normals(gv, H.triangles(gf))
    arm = F.smooth(1.9, 2.6, np.abs(gv[:, 0]))
    off = .22 * (1 - arm) + .17 * arm
    neck = F.smooth(6.0, 6.6, gv[:, 1]) * (1 - F.smooth(.7, 1.1, np.abs(gv[:, 0])))
    off = off * (1 - neck) + .05 * neck
    gv = gv + n * off[:, None]
    # barra do casaco mais solta
    low = F.smooth(2.6, .3, gv[:, 1]) * (1 - arm)
    gv[:, 0] *= 1 + .12 * low
    gv[:, 2] = gv[:, 2] * (1 + .15 * low)
    S1, q1 = H.catmull_clark(len(gv), gf)
    gv, gw, neck = S1 @ gv, S1 @ gw, S1 @ neck
    cloth = animate(gv, gw, B, steps)
    border = np.zeros(len(gv))
    from collections import Counter
    c = Counter()
    for q in q1:
        for a, b in zip(q, q[1:] + q[:1]):
            c[(min(a, b), max(a, b))] += 1
    rim = np.unique([i for e, k in c.items() if k == 1 for i in e])
    top = rim[gv[rim, 1] > 5.5]
    border[top] = 1
    pins = np.maximum(border, F.smooth(.7, 1, neck))
    cuffs = rim[np.abs(gv[rim, 0]) > 4]
    pins[cuffs] = .75
    base = rim[(gv[rim, 1] < 1) & (np.abs(gv[rim, 0]) < 4)]
    pins[base] = 0
    D = sit.DESK
    table = (np.array([[-8, D - .06, 2.35], [8, D - .06, 2.35], [8, D - .06, 9], [-8, D - .06, 9], [-8, D - 1.2, 2.35], [8, D - 1.2, 2.35], [8, D - 1.2, 9], [-8, D - 1.2, 9]], float),
             [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]])
    print('roupa', len(gv), 'corpo', len(bv))
    out = drape.simulate(body, bf, cloth, q1, pins, settle=settle, grow=.035, mass=.45, bend=2.2, tension=14)
    np.savez(OUT, v=out, w=gw, f=np.array(q1), start=cloth[-1], rest=gv, neck=neck)
    return out


if __name__ == '__main__':
    make()
