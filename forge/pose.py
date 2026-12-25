# SPDX-License-Identifier: GPL-3.0-or-later
"""Pose por cinematica direta, com braços resolvidos por alvo (ombro, cotovelo, mao)."""
import numpy as np


def unit(a):
    a = np.asarray(a, float)
    return a / np.linalg.norm(a)


def frame(d, u):
    """Base ortonormal com eixo principal d e referencia u."""
    d = unit(d)
    u = unit(np.asarray(u, float) - np.dot(u, d) * d)
    return np.column_stack([d, u, np.cross(d, u)])


def turn(axis, degrees):
    a, t = unit(axis), np.radians(degrees)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def slerp(R, t):
    """Fracao t de uma rotacao R."""
    ang = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if ang < 1e-6:
        return np.eye(3)
    ax = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]])
    if np.linalg.norm(ax) < 1e-9:
        return R if t > .5 else np.eye(3)
    return turn(ax, np.degrees(ang) * t)


class Body:
    def __init__(self, bones):
        self.bones = bones
        self.i = {b['name']: k for k, b in enumerate(bones)}
        self.parent = [self.i.get(b['parent'], -1) for b in bones]
        self.head = np.array([b['head'] for b in bones])
        self.tail = np.array([b['tail'] for b in bones])
        self.world = [np.eye(3) for _ in bones]  # rotacao absoluta em relacao ao repouso
        self.set = [False] * len(bones)

    def rest_dir(self, n):
        return unit(self.tail[self.i[n]] - self.head[self.i[n]])

    def palm(self, s):
        """Normal da palma no repouso (sai da palma) e direcao dos dedos."""
        w = self.head[self.i[f'hand_{s}']]
        a, b = self.head[self.i[f'index_01_{s}']] - w, self.head[self.i[f'pinky_01_{s}']] - w
        d = unit(self.head[self.i[f'middle_01_{s}']] - w)
        n = np.cross(b, a) if s == 'l' else np.cross(a, b)
        return d, unit(n)

    def local(self, n, R):
        """Rotacao extra em eixos do repouso, por cima da do pai."""
        k = self.i[n]
        self.set[k] = ('local', R)

    def absolute(self, n, R):
        self.set[self.i[n]] = ('abs', R)

    def solve(self, t=1.):
        """Matrizes (R, origem) de cada osso. t interpola do repouso a pose."""
        R, P = [], []
        for k in range(len(self.bones)):
            p = self.parent[k]
            Rp = R[p] if p >= 0 else np.eye(3)
            Pp = P[p] + Rp @ (self.head[k] - self.head[p]) if p >= 0 else self.head[k]
            s = self.set[k]
            if not s:
                Rk = Rp
            elif s[0] == 'local':
                Rk = Rp @ slerp(s[1], t)
            else:
                Rk = slerp(s[1], t)
            R.append(Rk); P.append(Pp)
        return np.array(R), np.array(P)

    def skin(self, v, W, R, P):
        out = np.zeros_like(v)
        for k in range(len(self.bones)):
            w = W[:, k:k + 1]
            if w.any():
                out += w * ((v - self.head[k]) @ R[k].T + P[k])
        return out

    def skin_normals(self, n, W, R):
        out = np.zeros_like(n)
        for k in range(len(self.bones)):
            w = W[:, k:k + 1]
            if w.any():
                out += w * (n @ R[k].T)
        return out / np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-9)

    # ---- atalhos de pose ----
    def arm(self, s, shoulder, wrist, elbow_hint, hand_dir, palm_normal):
        """Aponta braco e antebraco para o pulso (alvo) e orienta a mao."""
        U, L, Hn = f'upperarm_{s}', f'lowerarm_{s}', f'hand_{s}'
        a = np.linalg.norm(self.head[self.i[L]] - self.head[self.i[U]])
        b = np.linalg.norm(self.head[self.i[Hn]] - self.head[self.i[L]])
        to = np.asarray(wrist, float) - shoulder
        d = min(np.linalg.norm(to), (a + b) * .995)
        to = unit(to)
        ca = np.clip((a * a + d * d - b * b) / (2 * a * d), -1, 1)
        side = unit(np.asarray(elbow_hint, float) - np.dot(elbow_hint, to) * to)
        elbow = shoulder + to * a * ca + side * a * np.sqrt(1 - ca * ca)
        d1, d2 = unit(elbow - shoulder), unit(shoulder + to * d - elbow)
        # eixo da dobradica: no repouso e na pose
        r1, r2 = self.rest_dir(U), self.rest_dir(L)
        hinge_rest = unit(np.cross(r1, r2))
        hinge = unit(np.cross(d1, d2))
        self.absolute(U, frame(d1, hinge) @ frame(r1, hinge_rest).T)
        hr, nr = self.palm(s)
        RH = frame(hand_dir, palm_normal) @ frame(hr, nr).T
        # o antebraco gira metade do caminho ate a mao, para o punho nao torcer
        base = frame(d2, hinge) @ frame(r2, hinge_rest).T
        want = RH @ nr
        flat = lambda x: unit(x - np.dot(x, d2) * d2)
        a0, a1 = flat(base @ nr), flat(want)
        ang = np.degrees(np.arctan2(np.dot(np.cross(a0, a1), d2), np.dot(a0, a1)))
        self.absolute(L, turn(d2, ang * .55) @ base)
        self.absolute(Hn, RH)
        return elbow, ang

    def curl(self, s, finger, angles, spread=0, roll=0):
        """Dobra as tres falanges (graus). spread abre no plano da palma."""
        _, nr = self.palm(s)
        for k, ang in enumerate(angles):
            n = f'{finger}_0{k + 1}_{s}'
            j = self.i[n]
            d = unit(self.tail[j] - self.head[j])
            ax = np.cross(d, nr)  # girar em torno dele leva o dedo para a palma
            R = turn(ax, ang)
            if k == 0 and spread:
                R = R @ turn(nr, spread if s == 'l' else -spread)
            if roll and k == 0:
                R = turn(d, roll if s == 'l' else -roll) @ R
            self.local(n, R)
