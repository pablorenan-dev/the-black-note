// Formas orgânicas feitas em código: tubos de seção variável e lâminas (penas).
import * as THREE from '../../vendor/three.module.min.js';

const V = (p) => (p.isVector3 ? p : new THREE.Vector3(...p));

export function finish(position, index, uv) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Tubo ao longo de uma espinha. stations: [ponto, meia largura, meia altura, altura de baixo?]
export function loft(stations, { sides = 14, steps = 5, up = [0, 1, 0] } = {}) {
  const path = new THREE.CatmullRomCurve3(stations.map(([p]) => V(p)), false, 'centripetal');
  const last = stations.length - 1;
  const total = last * steps;
  const position = [];
  const uv = [];
  const index = [];
  const at = (k, t) => {
    const x = t * last;
    const i = Math.min(last - 1, Math.floor(x));
    const f = x - i;
    const s = f * f * (3 - 2 * f);
    const read = (j) => stations[j][k] ?? stations[j][2];
    return read(i) * (1 - s) + read(i + 1) * s;
  };
  const top = V(up);
  for (let r = 0; r <= total; r++) {
    const t = r / total;
    const p = path.getPoint(t);
    const tangent = path.getTangent(t);
    const side = new THREE.Vector3().crossVectors(top, tangent).normalize();
    const over = new THREE.Vector3().crossVectors(tangent, side).normalize();
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const w = at(1, t) * c;
      const h = (s > 0 ? at(2, t) : at(3, t)) * s;
      position.push(p.x + side.x * w + over.x * h, p.y + side.y * w + over.y * h, p.z + side.z * w + over.z * h);
      uv.push(k / sides, t);
    }
  }
  for (let r = 0; r < total; r++) for (let k = 0; k < sides; k++) {
    const a = r * sides + k;
    const b = r * sides + ((k + 1) % sides);
    index.push(a, b, b + sides, a, b + sides, a + sides);
  }
  return finish(position, index, uv);
}

// Lâmina curva: pena, mecha, franja. points: curva da raiz à ponta; out: para
// onde a face larga olha.
export function blade(points, out, width, { thick = 0.12, steps = 10, tip = 0.02, blunt = 0.7 } = {}) {
  const path = new THREE.CatmullRomCurve3(points.map(V), false, 'centripetal');
  const face = V(out).clone().normalize();
  const position = [];
  const uv = [];
  const index = [];
  const ring = [[-1, 0], [-0.35, 0.8], [0.35, 0.8], [1, 0], [0, -0.35]];
  for (let r = 0; r <= steps; r++) {
    const t = r / steps;
    const p = path.getPoint(t);
    const tangent = path.getTangent(t);
    const normal = face.clone().addScaledVector(tangent, -face.dot(tangent)).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, normal);
    const w = width * (t < blunt ? 0.45 + 0.55 * Math.sin((Math.PI / 2) * (t / blunt)) : Math.max(tip, Math.sqrt(1 - ((t - blunt) / (1 - blunt)) ** 2)));
    for (const [a, b] of ring) {
      position.push(p.x + side.x * a * w + normal.x * b * w * thick, p.y + side.y * a * w + normal.y * b * w * thick, p.z + side.z * a * w + normal.z * b * w * thick);
      uv.push(a * 0.5 + 0.5, t);
    }
  }
  const n = ring.length;
  for (let r = 0; r < steps; r++) for (let k = 0; k < n; k++) {
    const a = r * n + k;
    const b = r * n + ((k + 1) % n);
    index.push(a, b, b + n, a, b + n, a + n);
  }
  return finish(position, index, uv);
}

export function merge(list) {
  const position = [];
  const normal = [];
  const uv = [];
  const index = [];
  for (const g of list) {
    const base = position.length / 3;
    position.push(...g.getAttribute('position').array);
    normal.push(...g.getAttribute('normal').array);
    uv.push(...g.getAttribute('uv').array);
    if (g.index) for (const i of g.index.array) index.push(i + base);
    else for (let i = 0; i < g.getAttribute('position').count; i++) index.push(i + base);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

export const mirrorX = (g) => {
  const c = g.clone().scale(-1, 1, 1);
  const { index } = c;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    index.setX(i, index.getX(i + 1));
    index.setX(i + 1, a);
  }
  c.computeVertexNormals();
  return c;
};
