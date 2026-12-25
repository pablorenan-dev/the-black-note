# SPDX-License-Identifier: GPL-3.0-or-later
"""Corpo humano parametrico a partir da malha base CC0 do MakeHuman/MPFB.
Eixos: x = esquerda do personagem, y = cima, z = frente. Unidade: decimetro."""
import gzip, json, os, re
from pathlib import Path
import numpy as np
import scipy.sparse as sp

DATA = Path(os.environ.get('MPFB2', Path(__file__).with_name('mpfb2'))) / 'src/mpfb/data'
_cache = {}


def load_obj():
    if 'obj' in _cache:
        return _cache['obj']
    verts, uvs, faces, face_uv, group, groups = [], [], [], [], None, {}
    for line in open(DATA / '3dobjs/base.obj'):
        if line.startswith('v '):
            verts.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('vt '):
            uvs.append([float(x) for x in line.split()[1:3]])
        elif line.startswith('g '):
            group = line.split()[1]
        elif line.startswith('f '):
            parts = [p.split('/') for p in line.split()[1:]]
            groups.setdefault(group, []).append(len(faces))
            faces.append([int(p[0]) - 1 for p in parts])
            face_uv.append([int(p[1]) - 1 for p in parts])
    _cache['obj'] = (np.array(verts), np.array(uvs), faces, face_uv, groups)
    return _cache['obj']


_index = None


def target_file(name):
    global _index
    if _index is None:
        _index = {}
        for p in (DATA / 'targets').rglob('*.target.gz'):
            _index.setdefault(p.name[:-10], []).append(p)
    return _index[name][0]


def target(name):
    """Deslocamentos (19158 x 3) de um morph do MakeHuman."""
    if name not in _cache:
        d = np.zeros((19158, 3))
        for line in gzip.open(target_file(name), 'rt'):
            if line.startswith('#') or not line.strip():
                continue
            i, x, y, z = line.split()
            d[int(i)] = [float(x), float(y), float(z)]
        _cache[name] = d
    return _cache[name]


def shape(weights):
    v = load_obj()[0].copy()
    for name, w in weights.items():
        names = [name.replace('*', s) for s in 'lr'] if '*' in name else [name]
        for n in names:
            v += w * target(n)
    return v


def group_faces(*names):
    _, _, faces, _, groups = load_obj()
    return [faces[i] for n in names for i in groups[n]]


def joints(v):
    """Centro de cada cubo de articulacao."""
    _, _, faces, _, groups = load_obj()
    out = {}
    for g, ids in groups.items():
        if g.startswith('joint-'):
            out[g[6:]] = v[np.unique([i for f in ids for i in faces[f]])].mean(0)
    return out


# ---- Subdivisao de Catmull-Clark como operador linear ----------------------

def catmull_clark(n, faces):
    """Devolve (S, novas_faces): S @ V aplica a subdivisao a qualquer atributo."""
    edges, edge_faces = {}, []
    face_edges = []
    for fi, f in enumerate(faces):
        fe = []
        for a, b in zip(f, f[1:] + f[:1]):
            k = (a, b) if a < b else (b, a)
            if k not in edges:
                edges[k] = len(edges)
                edge_faces.append([])
            edge_faces[edges[k]].append(fi)
            fe.append(edges[k])
        face_edges.append(fe)
    ne, nf = len(edges), len(faces)
    F = sp.lil_matrix((nf, n))
    for fi, f in enumerate(faces):
        for i in f:
            F[fi, i] = 1 / len(f)
    F = F.tocsr()
    pairs = np.array(list(edges.keys()))
    M = sp.coo_matrix((np.full(2 * ne, .5), (np.repeat(np.arange(ne), 2), pairs.ravel())), (ne, n)).tocsr()
    inner = np.array([len(x) == 2 for x in edge_faces])
    r, c = [], []
    for e, fs in enumerate(edge_faces):
        if len(fs) == 2:
            r += [e, e]
            c += fs
    EF = sp.coo_matrix((np.full(len(r), .5), (r, c)), (ne, nf)).tocsr()
    D = sp.diags(np.where(inner, .5, 1.))
    E = D @ M + sp.diags(np.where(inner, .5, 0.)) @ EF @ F
    vf = [[] for _ in range(n)]
    ve = [[] for _ in range(n)]
    for fi, f in enumerate(faces):
        for i in f:
            vf[i].append(fi)
    for e, (a, b) in enumerate(pairs):
        ve[a].append(e)
        ve[b].append(e)
    rows, cols, vals = [], [], []
    rows_f, cols_f, vals_f = [], [], []
    for i in range(n):
        es = ve[i]
        if not es:
            rows.append(i); cols.append(i); vals.append(1.)
            continue
        border = [e for e in es if not inner[e]]
        if border:
            rows.append(i); cols.append(i); vals.append(.75)
            for e in border[:2]:
                a, b = pairs[e]
                rows.append(i); cols.append(b if a == i else a); vals.append(.125)
            continue
        k = len(es)
        rows.append(i); cols.append(i); vals.append((k - 3) / k + 1 / k)
        for e in es:
            a, b = pairs[e]
            rows.append(i); cols.append(b if a == i else a); vals.append(1 / (k * k))
        for f in vf[i]:
            rows_f.append(i); cols_f.append(f); vals_f.append(1 / (k * len(vf[i])))
    P = sp.coo_matrix((vals, (rows, cols)), (n, n)).tocsr() + sp.coo_matrix((vals_f, (rows_f, cols_f)), (n, nf)).tocsr() @ F
    S = sp.vstack([P, E, F]).tocsr()
    quads = []
    for fi, f in enumerate(faces):
        fe = face_edges[fi]
        for j, i in enumerate(f):
            quads.append([i, n + fe[j], n + ne + fi, n + fe[j - 1]])
    return S, quads


def compact(faces, *arrays):
    """Descarta vertices que nenhuma face usa."""
    used = np.unique(np.concatenate([np.array(f) for f in faces]))
    remap = np.full(max(used) + 1, -1)
    remap[used] = np.arange(len(used))
    return [[int(remap[i]) for i in f] for f in faces], used, [a[used] for a in arrays]


def triangles(faces):
    out = []
    for f in faces:
        for k in range(1, len(f) - 1):
            out.append([f[0], f[k], f[k + 1]])
    return np.array(out, dtype=np.int64)


def normals(v, tris):
    fn = np.cross(v[tris[:, 1]] - v[tris[:, 0]], v[tris[:, 2]] - v[tris[:, 0]])
    n = np.zeros_like(v)
    for k in range(3):
        np.add.at(n, tris[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


# ---- Esqueleto --------------------------------------------------------------

def rig(v, name='game_engine'):
    bones = json.load(open(DATA / f'rigs/standard/rig.{name}.json'))
    bones = bones.get('bones', bones)
    j = joints(v)
    out, done = [], set()

    def pos(d):
        if d['strategy'] == 'CUBE':
            return j[d['cube_name'][6:]]
        if d['strategy'] == 'MEAN':
            return v[d['vertex_indices']].mean(0)
        if d['strategy'] == 'VERTEX':
            return v[d['vertex_index']]
        raise ValueError(d['strategy'])

    def add(n):
        if n in done:
            return
        b = bones[n]
        if b.get('parent'):
            add(b['parent'])
        done.add(n)
        out.append({'name': n, 'parent': b.get('parent') or None, 'head': pos(b['head']), 'tail': pos(b['tail'])})
    for n in bones:
        add(n)
    return out


def skin_weights(bones, name='game_engine', n=19158):
    w = json.load(open(DATA / f'rigs/standard/weights.{name}.json'))['weights']
    W = np.zeros((n, len(bones)))
    for k, b in enumerate(bones):
        for i, x in w.get(b['name'], []):
            W[i, k] = x
    s = W.sum(1, keepdims=True)
    return np.where(s > 0, W / np.maximum(s, 1e-9), 0)
