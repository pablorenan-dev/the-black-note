# SPDX-License-Identifier: GPL-3.0-or-later
"""Maos da entidade: compridas e finas, em tres poses. Origem no pulso,
dedos para +z, palma para baixo (-y), polegar para -x (mao esquerda)."""
from pathlib import Path
import numpy as np
import human as H, sit
from pose import Body, turn, unit
from inkmodel import Model, prune

shape = H.shape({'caucasian-female-young': 1, 'universal-female-young-averagemuscle-minweight': 1, 'female-young-averagemuscle-minweight-idealproportions': .8,
                 '*-hand-fingers-length-incr': 1.6, '*-hand-fingers-diameter-decr': .7, '*-hand-scale-incr': .4})
bones = H.rig(shape)
W = H.skin_weights(bones)
names = [b['name'] for b in bones]
FING = ('index', 'middle', 'ring', 'pinky', 'thumb')
model = Model([('mao', None, (0, 0, 0))])


def export(name, side, angles, thumb):
    B = Body(bones)
    for f, (a, spread) in angles.items():
        B.curl(side, f, a, spread=spread)
    L = sit.hand_axes(B, side)
    for k, (axis, deg) in enumerate(thumb):
        B.local(f'thumb_0{k + 1}_{side}', turn(L @ np.array(axis, float), deg))
    hand = [k for k, n in enumerate(names) if n.endswith('_' + side) and n.startswith(('hand',) + FING)]
    w = W[:, hand].sum(1)
    f = [q for q in H.group_faces('body') if w[q].min() > .3]
    S, q = H.catmull_clark(len(shape), f)
    R, P = B.solve()
    v = B.skin(S @ shape, S @ W, R, P)
    q, used, (v,) = H.compact(q, v)
    t = H.triangles(q)
    n = H.normals(v, t)
    # eixos da mao -> x: lado do polegar negativo, y: dorso, z: dedos
    M = np.column_stack([-L[:, 1], -L[:, 2], L[:, 0]])
    if np.linalg.det(M) < 0:
        M[:, 0] *= -1
    o = B.head[names.index(f'hand_{side}')]
    v, n = (v - o) @ M, n @ M
    model.add(name, 'skin', v, n, t, bone='mao', field=np.column_stack([np.full(len(v), -1.), np.ones(len(v))]), outline=1)
    print(name, len(v), v.min(0).round(2), v.max(0).round(2))


export('aponta', 'l', {'index': ((4, 8, 4), 0), 'middle': ((38, 52, 28), 0), 'ring': ((50, 58, 30), 0), 'pinky': ((54, 58, 30), 0)}, [((0, 0, 1), 0), ((0, 1, 0), 0), ((0, 1, 0), 0)])
export('repousa', 'l', {'index': ((-8, 26, 18), 9), 'middle': ((-10, 28, 18), 2), 'ring': ((-8, 28, 18), -6), 'pinky': ((-6, 26, 18), -14)}, [((0, 0, 1), 8), ((0, 1, 0), 0), ((0, 1, 0), 0)])
export('segura', 'r', {'index': ((58, 70, 34), 0), 'middle': ((64, 74, 36), 0), 'ring': ((68, 76, 36), 0), 'pinky': ((70, 76, 36), 0)}, [((1, 0, 0), -30), ((0, 1, 0), -20), ((0, 1, 0), -20)])
print(model.save(Path(__file__).parents[1] / 'site/models/maos.json'))
