# SPDX-License-Identifier: GPL-3.0-or-later
"""Formato final dos modelos: JSON com vetores quantizados em base64."""
import base64, json
import numpy as np


def b64(a):
    return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()


def quant(a, bits=16):
    lo, hi = a.min(0), a.max(0)
    span = np.maximum(hi - lo, 1e-6)
    q = np.round((a - lo) / span * (2 ** bits - 1)).astype('<u2')
    return q, lo, span


class Model:
    def __init__(self, bones):
        """bones: lista de (nome, pai, posicao na pose exportada)."""
        self.bones = [{'name': n, 'parent': p, 'at': [round(float(x), 5) for x in at]} for n, p, at in bones]
        self.index = {b['name']: i for i, b in enumerate(self.bones)}
        self.meshes = []

    def add(self, name, look, v, n, tris, weights=None, bone=None, uv=None, field=None, morphs=None, **extra):
        """weights: (n, len(bones)) ou bone: nome de um osso so."""
        k = len(v)
        tris = np.asarray(tris)
        pos, lo, span = quant(v)
        m = {'name': name, 'look': look, 'count': int(k), 'position': b64(pos), 'min': [round(float(x), 6) for x in lo], 'span': [round(float(x), 6) for x in span],
             'normal': b64(np.round(np.clip(n, -1, 1) * 127).astype('i1')),
             'index': b64(tris.ravel().astype('<u2' if k < 65536 else '<u4')), 'wide': bool(k >= 65536), **extra}
        if weights is None:
            m['bone'] = self.index[bone]
        else:
            order = np.argsort(-weights, axis=1)[:, :4]
            w = np.take_along_axis(weights, order, 1)
            w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
            q = np.round(w * 255).astype(int)
            q[:, 0] += 255 - q.sum(1)
            m['skinIndex'] = b64(order.astype('u1'))
            m['skinWeight'] = b64(q.astype('u1'))
        if uv is not None:
            m['uv'] = b64(np.asarray(uv, '<f4'))
        if field is not None:
            m['field'] = b64(np.asarray(field, '<f4'))
        if morphs:
            m['morphs'] = {}
            for key, d in morphs.items():
                moved = np.where(np.abs(d).max(1) > 4e-4)[0]
                scale = float(np.abs(d).max()) or 1
                m['morphs'][key] = {'index': b64(moved.astype('<u2')), 'delta': b64(np.round(d[moved] / scale * 32767).astype('<i2')), 'scale': round(scale, 6)}
        self.meshes.append(m)
        return m

    def save(self, path, **meta):
        json.dump({**meta, 'bones': self.bones, 'meshes': self.meshes}, open(path, 'w'), separators=(',', ':'))
        import os
        return {'kb': os.path.getsize(path) // 1024, 'vertices': sum(m['count'] for m in self.meshes)}


def seen_from_outside(v, tris, tree, reach=6., rays=40, seed=3):
    """Faces que algum raio liga ao lado de fora (descarta o que nunca aparece)."""
    from mathutils import Vector
    rng = np.random.default_rng(seed)
    d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1, keepdims=True)
    c = v[tris].mean(1)
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
    keep = np.zeros(len(tris), bool)
    for i in range(len(tris)):
        for r in d:
            s = r if np.dot(r, fn[i]) > 0 else -r
            if abs(np.dot(s, fn[i])) < .12:
                continue
            if tree.ray_cast(Vector(c[i] + fn[i] * .004 + s * .002), Vector(s), reach)[0] is None:
                keep[i] = True
                break
    return keep


def prune(v, tris, *arrays):
    used = np.unique(tris)
    m = np.full(len(v), -1); m[used] = np.arange(len(used))
    return v[used], m[tris], [None if a is None else a[used] for a in arrays]
