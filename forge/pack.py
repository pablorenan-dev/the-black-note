# SPDX-License-Identifier: GPL-3.0-or-later
import base64, json
import numpy as np
def b64(a, t): return base64.b64encode(np.ascontiguousarray(a).astype(t).tobytes()).decode()
def mesh(name, v, n, tris, look, uv=None, **kw):
    m = {'name': name, 'position': b64(v, '<f4'), 'normal': b64(n, '<f4'), 'index': b64(tris.ravel(), '<u4'), 'look': look, **kw}
    if uv is not None: m['uv'] = b64(uv, '<f4')
    return m
def save(path, meshes): json.dump({'meshes': meshes}, open(path, 'w'))
