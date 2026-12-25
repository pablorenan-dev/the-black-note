# SPDX-License-Identifier: GPL-3.0-or-later
from pathlib import Path
import numpy as np
import human as H, face as F, hair as C, pack

MACRO = {
    'caucasian-male-young': .62, 'asian-male-young': .38,
    'universal-male-young-averagemuscle-averageweight': .45, 'universal-male-young-averagemuscle-minweight': .55,
    'male-young-averagemuscle-minweight-idealproportions': .8,
}
DETAIL = {
    'chin-width-decr': .5, 'chin-prominent-incr': .25, 'head-oval': .35, 'head-fat-decr': .5, 'head-age-incr': .25,
    '*-cheek-bones-incr': .45, '*-cheek-volume-decr': .5,
    'nose-scale-horiz-decr': .75, 'nose-flaring-decr': .8, 'nose-nostrils-width-decr': .7, 'nose-point-width-decr': .7, 'nose-greek-incr': .35, 'nose-volume-decr': .35, 'nose-scale-vert-decr': .15,
    'mouth-scale-horiz-decr': .35, 'mouth-upperlip-height-decr': .55, 'mouth-lowerlip-height-decr': .3, 'mouth-upperlip-volume-decr': .5, 'mouth-angles-down': .25,
    'forehead-temple-decr': .3, 'neck-scale-horiz-decr': .35, 'neck-scale-depth-decr': .25, 'neck-scale-vert-incr': .25,
    '*-eye-bag-decr': .6, '*-eye-eyefold-up': .3, '*-ear-scale-decr': .4, '*-ear-wing-decr': .5, 'head-scale-depth-decr': .2,
}
PROPORTION = dict(eye_w=1.32, eye_h=1.6, eye_in=.15, eye_out=.38, eye_tilt=.05, jaw=.13, chin_y=6.5, chin_len=.05, chin_out=.02, skull=.1, skull_w=.03, narrow=.035)

base = H.shape({**MACRO, **DETAIL})
bones = H.rig(base)
W = H.skin_weights(bones)
lm = F.landmarks(base)
mask = F.head_mask(base, bones, W)
PROPORTION['chin_y'] = lm['eye']['l'][1] - 1.2


def build(extra=None):
    v = base if not extra else H.shape({**MACRO, **DETAIL, **extra})
    return F.anime(v, lm, mask, PROPORTION)


STYLE = dict(flick=.12, flick_up=.05, lash=.05, lower=.012, fold=.075, crease=.009, brow=[(-.2, .125), (-.12, .165), (.03, .215), (.15, .205), (.25, .15)], brow_w=.062, mouth=.2, mouth_y=None, lip=.008)


def merge(parts):
    v, n, t, k = [], [], [], 0
    for _, a, b, c in parts:
        v.append(a); n.append(b); t.append(c + k); k += len(a)
    return np.concatenate(v), np.concatenate(n), np.concatenate(t)


def face_weight(v):
    c = np.array([0, lm['eye']['l'][1] - .2, 1.45])
    d = np.linalg.norm((v - c) / [.8, 1.1, .75], axis=1)
    return 1 - F.smooth(.75, 1.1, d)


def hairline(v, ey):
    """Campo da linha do cabelo: positivo onde ha cabelo pintado no couro."""
    p = v - np.array([0, ey, .43])
    az = np.degrees(np.arctan2(np.abs(p[:, 0]), p[:, 2]))
    at = [0, 25, 42, 52, 60, 68, 76, 84, 100, 118, 135, 160, 180]
    lo = [.66, .6, .46, .24, -.06, -.3, -.34, .16, .26, .0, -.55, -1.0, -1.05]
    return np.interp(az, at, lo), p[:, 1] - np.interp(az, at, lo)


def hair(ey):
    """ey = altura dos olhos. Repartido no lado esquerdo dele: a franja cai para o
    direito, o outro lado vai preso num rabo de cavalo baixo."""
    s = C.Scalp((0, ey + .17, .43), (.84, 1.06, 1.0))
    L = []
    def add(root, end, width, **k): L.append(C.lock(s, root, (end[0], ey + end[1], end[2]), width, **k))
    knot = np.array([0, -.42, -.66])
    K = lambda dx=0, dy=0: (knot[0] + dx, knot[1] + dy, knot[2])
    # tudo que vai para tras termina no no do rabo de cavalo
    for az, el, dx, dy, w in [(38, 60, .1, .1, .2), (52, 48, .13, .04, .19), (62, 34, .14, -.03, .17), (76, 22, .12, -.1, .16),
                              (75, 66, .06, .14, .24), (120, 72, .02, .16, .26), (180, 74, 0, .16, .28), (-120, 72, -.03, .16, .26), (-78, 62, -.08, .12, .25), (-88, 40, -.12, .02, .24), (-100, 18, -.12, -.1, .2)]:
        add((az, el), K(dx, dy), w, lift=.1, bulge=.1, drop=.22, thick=.26, tip=.35, blunt=.7, n=16, keep=1.035)
    # rabo de cavalo
    for dx, dz, ln, w in [(0, -.1, .98, .15), (.11, -.02, .8, .11), (-.12, -.04, .86, .11), (.05, .1, .7, .1), (-.06, .08, .74, .1)]:
        base = np.array([dx * .3, ey - .42, -.68])
        end = base + np.array([dx * 1.5, -ln, dz - .1])
        t = np.linspace(0, 1, 12)
        curve = C.bezier((base, base + [dx * .4, .02, -.3], base + [dx * 1.5, -ln * .5, -.3 + dz], end), 12)
        wd = np.where(t < .35, .5 + .5 * np.sin(np.pi / 2 * t / .35), np.maximum(1 - (np.clip(t - .35, 0, 1) / .65) ** 1.7, .02)) * w
        L.append(C.blade(curve, np.tile([0, .1, -1.], (12, 1)), wd, wd * .6 + .008))
    # franja: nasce no repartido e varre para o lado direito dele
    add((20, 60), (-.9, -.52, .92), .19, lift=.34, bulge=.16, drop=.5, bend=(-.06, .1, .12), n=16)
    add((18, 58), (-.78, -.34, 1.28), .19, lift=.36, bulge=.17, drop=.5, bend=(-.04, .1, .12), n=16)
    add((20, 55), (-.6, -.16, 1.54), .18, lift=.36, bulge=.16, drop=.5, bend=(-.02, .08, .1), n=16)
    add((21, 53), (-.38, -.02, 1.7), .15, lift=.34, bulge=.15, drop=.55, n=14)
    add((22, 52), (-.17, .12, 1.76), .11, lift=.32, bulge=.14, drop=.6, n=14)
    # mecha fina que escapa entre os olhos
    add((23, 51), (.02, -.26, 1.88), .055, lift=.34, bulge=.16, drop=.7, thick=.5, n=14)
    # lado direito, por cima da orelha
    add((-40, 52), (-.95, -.72, .62), .18, lift=.2, bulge=.14, drop=.45, n=14)
    add((-62, 44), (-.94, -.62, .34), .17, lift=.16, bulge=.13, drop=.4, n=14)
    # mecha solta na frente da orelha esquerda
    add((50, 34), (.84, -.66, 1.0), .055, lift=.16, bulge=.12, drop=.5, thick=.5, n=14)
    return C.join(L), s


if __name__ == '__main__':
    v = build()
    lm2 = F.landmarks(v)
    STYLE['mouth_y'] = lm2['nose'][1] - .33
    f = [q for q in H.group_faces('body') if v[q][:, 1].min() > 4.6]
    S, q = H.catmull_clark(len(v), f)
    vv = S @ v
    q, used, (vv,) = H.compact(q, vv)
    t = H.triangles(q)
    skin = F.Skin(vv, t)
    n = F.relax_normals(H.normals(vv, t), t, face_weight(vv), 10)
    ink = hairline(vv, lm2['eye']['l'][1])[1]
    meshes = [pack.mesh('pele', vv, n, t, 'skin', uv=np.column_stack([ink, face_weight(vv)]), outline=2)]
    for s in 'lr':
        a, b, c, uv = F.eye_patch(v, s)
        meshes.append(pack.mesh('olho-' + s, a, b, c, 'eye', uv=uv, shadow=False))
    a, b, c = merge(F.strokes(v, skin, STYLE))
    meshes.append(pack.mesh('tracos', a, b, c, 'line', double=True, shadow=False))
    (a, b, c, uv), _ = hair(lm2['eye']['l'][1])
    meshes.append(pack.mesh('cabelo', a, b, c, 'hair', uv=uv, outline=1.2, outlineColor=0x3c3c3c))
    pack.save(Path(__file__).with_name('teo.json'), meshes)
    print(vv.shape, {k: (x if k != 'eye' else x['l']) for k, x in lm2.items()})
