# SPDX-License-Identifier: GPL-3.0-or-later
"""Pose do investigador a mesa: escreve com a direita, segura a pagina com a esquerda."""
import numpy as np
from scipy.optimize import least_squares
from pose import Body, turn, unit

DESK = 2.72  # altura do tampo nas coordenadas do corpo
PEN_PAST = .37  # quanto a pena passa das pontas dos dedos


def hand_axes(B, s):
    """Eixos da mao no repouso: dedos, lado do indicador, palma."""
    d, n = B.palm(s)
    rad = unit(np.cross(n, d))
    if np.dot(rad, B.head[B.i[f'index_01_{s}']] - B.head[B.i[f'pinky_01_{s}']]) < 0:
        rad = -rad
    return np.column_stack([d, rad, n])


def finger_fk(B, s, finger, Rs):
    """Posicao das juntas e da ponta com rotacoes locais Rs (repouso como base)."""
    ids = [B.i[f'{finger}_0{k}_{s}'] for k in (1, 2, 3)]
    R, p, prev, out = np.eye(3), None, None, []
    for k, i in enumerate(ids):
        p = B.head[i] if k == 0 else p + R @ (B.head[i] - prev)
        prev = B.head[i]
        R = R @ Rs[k]
        out.append(p)
    out.append(p + R @ (B.tail[ids[2]] - B.head[ids[2]]))
    return out


def grip(B, s='r'):
    """Resolve os dedos em volta da caneta. Devolve angulos, direcao e ponta da pena (eixos da mao)."""
    L = hand_axes(B, s)
    wr = B.head[B.i[f'hand_{s}']]
    G = np.array([1.36, .36, .66])          # onde os dedos se encontram
    web = np.array([.93, .47, .06])         # apoio no vao do polegar
    pd = unit(G - web)
    w = lambda p: wr + L @ np.asarray(p)
    side = np.array([0, 1., 0])
    back = unit(np.cross(side, pd))
    if back[0] < 0:
        back = -back
    goal = {'index': G + .1 * back, 'thumb': G + .115 * side - .05 * pd, 'middle': G - .09 * side - .02 * back + .1 * pd}
    nr = L[:, 2]
    angles = {}
    for f in ('index', 'middle'):
        def rots(a):
            Rs = []
            for k in range(3):
                i = B.i[f'{f}_0{k + 1}_{s}']
                d = unit(B.tail[i] - B.head[i])
                R = turn(np.cross(d, nr), a[k])
                if k == 0:
                    R = R @ turn(nr, a[3])
                Rs.append(R)
            return Rs
        start = np.array([38, 42, 14, 0.])
        res = least_squares(lambda a: np.concatenate([(finger_fk(B, s, f, rots(a))[-1] - w(goal[f])) * 30, (a - start) * .012]), start)
        angles[f] = rots(res.x)
    def trots(a):
        i = [B.i[f'thumb_0{k}_{s}'] for k in (1, 2, 3)]
        r = a[:3]
        ang = np.linalg.norm(r)
        R0 = turn(r, np.degrees(ang)) if ang > 1e-6 else np.eye(3)
        ax = unit(np.cross(B.tail[i[1]] - B.head[i[1]], nr + .8 * L[:, 0] - .3 * L[:, 1]))
        return [R0, turn(ax, a[3] * 40), turn(ax, a[4] * 40)]
    res = least_squares(lambda a: np.concatenate([(finger_fk(B, s, 'thumb', trots(a))[-1] - w(goal['thumb'])) * 30, a[:3] * .5, (a[3:] - [.35, .5]) * .6]), np.array([0, 0, 0, .3, .5]))
    angles['thumb'] = trots(res.x)
    return angles, pd, G + pd * PEN_PAST


def seated(bones, lean=13, look=(20, 6), nib=(-.62, 3.95), palm_at=(1.95, 3.45), aim_at=38, pen_tilt=42, roll=-32):
    B = Body(bones)
    X, Y, Z = np.eye(3)
    B.local('spine_01', turn(X, lean * .3))
    B.local('spine_02', turn(X, lean * .35))
    B.local('spine_03', turn(X, lean * .35))
    B.local('neck_01', turn(X, look[0] * .45 - lean * .3) @ turn(Y, look[1] * .4))
    B.local('head', turn(X, look[0] * .55) @ turn(Y, look[1] * .6) @ turn(Z, -4))
    B.local('clavicle_l', turn(Z, -5) @ turn(Y, -8))
    B.local('clavicle_r', turn(Z, 4) @ turn(Y, 10))
    _, P = B.solve()
    # ---- direita: a pena toca o papel em nib, a mao descansa no lado do mindinho
    angles, pd, tip = grip(B)
    for f, Rs in angles.items():
        for k, R in enumerate(Rs):
            B.local(f'{f}_0{k + 1}_r', R)
    B.curl('r', 'ring', (54, 58, 30), spread=2)
    B.curl('r', 'pinky', (58, 58, 32), spread=-2)
    L = hand_axes(B, 'r')
    # L e um terno espelhado (mao direita): H tambem precisa ser. O giro em torno
    # da pena abaixa o pulso ate a mao descansar no papel.
    tilt = np.radians(pen_tilt)
    pw = np.array([0, -np.sin(tilt), np.cos(tilt)])
    up = unit(np.array([0, 1, 0]) - pw[1] * pw)
    e1h = unit(pd - pd[1] * np.array([0, 1, 0]))
    Mh = np.column_stack([e1h, [0, 1, 0], np.cross(e1h, [0, 1, 0])])
    hand = turn(pw, roll) @ np.column_stack([pw, up, -np.cross(pw, up)]) @ Mh.T
    # gira em torno da vertical ate os dedos seguirem a linha do antebraco
    now = np.degrees(np.arctan2(hand[0, 0], hand[2, 0]))
    hand = turn([0, 1, 0], aim_at - now) @ hand
    wrist = np.array([nib[0], DESK + .01, nib[1]]) - hand @ tip
    B.arm('r', P[B.i['upperarm_r']], wrist, (-1.0, -.5, -.45), hand[:, 0], hand[:, 2])
    B.pen = (np.array([nib[0], DESK + .01, nib[1]]), -(hand @ pd))
    # ---- esquerda: mao aberta sobre a pagina
    B.arm('l', P[B.i['upperarm_l']], (palm_at[0], DESK + .42, palm_at[1]), (1.0, -.6, -.55), unit([-.62, -.24, .74]), unit([-.05, -1, -.3]))
    B.curl('l', 'index', (2, 10, 6), spread=5)
    B.curl('l', 'middle', (3, 10, 6), spread=1)
    B.curl('l', 'ring', (5, 12, 7), spread=-4)
    B.curl('l', 'pinky', (6, 14, 8), spread=-10)
    return B
