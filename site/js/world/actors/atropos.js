// Átropos: máscara de porcelana costurada com fio vermelho, antenas de
// mariposa, manto de penas e uma tesoura grande demais para qualquer papel.
import * as THREE from '../../../vendor/three.module.min.js';
import { RED, ink, outline, shared } from '../ink.js';
import { loadModel } from '../model.js';
import { blade, finish, loft, merge, mirrorX } from '../shape.js';
import { approach, ease } from '../tween.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const reveal = { value: 0 };
const glow = { value: 1 }; // no duelo ela tem luz própria, fora da luminária
const VEIL = 'color *= uReveal * uGlow;';
const veiled = (options) => ink({
  ...options,
  uniforms: { ...options.uniforms, uReveal: reveal, uGlow: glow },
  chunks: { ...options.chunks, FRAGMENT_HEAD: `uniform float uReveal; uniform float uGlow;${options.chunks?.FRAGMENT_HEAD ?? ''}`, FRAGMENT_BODY: `${options.chunks?.FRAGMENT_BODY ?? ''}${VEIL}` },
});
const line = (width) => outline({ width, color: 0x000000 });

function dress(geometry, material, width = 1.6) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  if (width) mesh.add(new THREE.Mesh(geometry, line(width)));
  return mesh;
}

// ---- Máscara: rosto comprido, pintado no material para ficar sempre nítido ----
function maskGeometry() {
  const across = 30;
  const down = 40;
  const curve = (v, keys) => {
    const i = Math.max(0, keys.findIndex(([at]) => at > v) - 1);
    const [a, x] = keys[i];
    const [b, y] = keys[Math.min(keys.length - 1, i + 1)];
    const t = b === a ? 0 : THREE.MathUtils.clamp((v - a) / (b - a), 0, 1);
    return x + (y - x) * t * t * (3 - 2 * t);
  };
  const half = [[0, 0.03], [0.08, 0.2], [0.24, 0.36], [0.45, 0.52], [0.66, 0.63], [0.8, 0.6], [0.91, 0.46], [0.97, 0.27], [1, 0.02]];
  const deep = [[0, 0.3], [0.1, 0.5], [0.3, 0.58], [0.55, 0.62], [0.75, 0.6], [0.9, 0.44], [0.97, 0.26], [1, 0.1]];
  const position = [];
  const uv = [];
  const index = [];
  for (let r = 0; r <= down; r++) {
    const v = r / down;
    for (let c = 0; c <= across; c++) {
      const u = (c / across) * 2 - 1;
      const x = Math.sin((u * Math.PI) / 2) * curve(v, half);
      const y = -1.3 + v * 2.5;
      const ridge = Math.exp(-((u / 0.13) ** 2)) * Math.max(0, Math.sin(THREE.MathUtils.clamp((v - 0.32) / 0.34, 0, 1) * Math.PI)) * 0.13;
      const socket = Math.exp(-(((Math.abs(x) - 0.27) / 0.2) ** 2 + ((y - 0.16) / 0.17) ** 2)) * 0.09;
      const cheek = Math.exp(-(((Math.abs(x) - 0.3) / 0.16) ** 2 + ((y + 0.28) / 0.24) ** 2)) * 0.05;
      position.push(x, y, Math.cos((u * Math.PI) / 2) ** 0.72 * curve(v, deep) + ridge - socket + cheek);
      uv.push(c / across, v);
    }
  }
  for (let r = 0; r < down; r++) for (let c = 0; c < across; c++) {
    const a = r * (across + 1) + c;
    const b = a + across + 1;
    index.push(a, a + 1, b + 1, a, b + 1, b);
  }
  return finish(position, index, uv);
}

const maskInk = () => veiled({
  lit: 0xffffff, mid: 0xb0b0b0, shade: 0x101010, cut: [-0.12, 0.16],
  uniforms: { uGaze: { value: new THREE.Vector2() }, uRed: { value: new THREE.Color(RED) }, uSmile: { value: 0.05 }, uBlink: { value: 0 }, uAnger: { value: 0 }, uMaw: { value: 0 }, uCrack: { value: 0 }, uMend: { value: 0 } },
  chunks: {
    // uAnger: as pinturas de teatro que descem pela máscara; uMaw: a boca que
    // rasga a costura; uCrack: rachaduras; uMend: a primeira delas, já costurada
    FRAGMENT_HEAD: /* glsl */ `
      uniform vec2 uGaze; uniform vec3 uRed; uniform float uSmile; uniform float uBlink;
      uniform float uAnger; uniform float uMaw; uniform float uCrack; uniform float uMend;
      // pincelada que afina nas pontas: y = a + b t + c t², desenhada até "grow"
      float brush(vec2 p, float from, float to, vec3 k, float w, float grow) {
        float t = (p.x - from) / (to - from);
        float y = k.x + k.y * t + k.z * t * t;
        float body = w * smoothstep(0.0, 0.22, t) * (1.0 - smoothstep(0.35, 1.0, t / max(grow, 0.001)));
        return (body - abs(p.y - y)) * step(0.0, t) * step(t, grow) - 0.0005;
      }
      float seam(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }`,
    FRAGMENT_BODY: /* glsl */ `
      vec2 q = vLocal.xy;
      float s = sign(q.x);
      // olhos: fendas inclinadas, com uma pupila que segue quem joga
      vec2 e = vec2(abs(q.x) - 0.27, q.y - 0.13);
      e = mat2(0.94, -0.34, 0.34, 0.94) * e;
      vec2 m = vec2(abs(q.x), q.y);
      // raiva: sobrancelha, olheira, maçã do rosto e testa, uma depois da outra
      float paint = brush(m, 0.05, 0.66, vec3(0.2, 0.3, 0.26), 0.075, smoothstep(0.12, 0.5, uAnger));
      paint = max(paint, brush(m, 0.13, 0.66, vec3(0.0, -0.13, 0.27), 0.055, smoothstep(0.36, 0.7, uAnger)));
      paint = max(paint, brush(m, 0.15, 0.6, vec3(-0.24, -0.46, 0.3), 0.07, smoothstep(0.56, 0.9, uAnger)));
      paint = max(paint, brush(vec2(q.y, m.x), 0.42, 1.1, vec3(0.1, 0.16, -0.18), 0.05, smoothstep(0.68, 1.0, uAnger)));
      color = mix(color, uRed, edge(0.0, paint));
      float open = mix(mix(0.074, 0.088, uAnger), 0.006, uBlink);
      float lens = open * (1.0 - (e.x * e.x) / 0.049) - abs(e.y + 0.01 * cos(e.x * 9.0));
      lens = min(lens, mix(0.1, 0.016, smoothstep(0.1, 0.55, uAnger)) - e.y); // a pálpebra desce reta
      color = mix(color, vec3(0.0), edge(0.0, lens) * step(abs(e.x), 0.222));
      vec2 pupil = vec2(q.x - s * 0.27, q.y - 0.13) - uGaze * vec2(0.11, 0.035) + vec2(0.0, 0.02 * uAnger);
      color = mix(color, mix(vec3(1.0), uRed * 1.6, smoothstep(0.55, 0.8, uAnger)), (1.0 - edge(mix(0.03, 0.038, uAnger), length(pupil))) * edge(0.0, lens));
      // risco fino que desce de um olho só
      float tear = mix(0.008, 0.016, uAnger) - abs(q.x - 0.29 - 0.03 * sin(q.y * 4.0));
      color = mix(color, uRed * smoothstep(0.5, 0.75, uAnger), edge(0.0, tear) * step(-0.62, q.y) * step(q.y, 0.06));
      // rachaduras: testa até o olho, depois face até a boca
      float crack = min(min(seam(q, vec2(0.42, 1.0), vec2(0.2, 0.76)), seam(q, vec2(0.2, 0.76), vec2(0.37, 0.52))), min(seam(q, vec2(0.37, 0.52), vec2(0.22, 0.25)), seam(q, vec2(0.2, 0.76), vec2(0.04, 0.66))));
      float second = min(min(seam(q, vec2(-0.6, -0.02), vec2(-0.36, -0.24)), seam(q, vec2(-0.36, -0.24), vec2(-0.43, -0.46))), min(seam(q, vec2(-0.43, -0.46), vec2(-0.21, -0.68)), seam(q, vec2(-0.36, -0.24), vec2(-0.16, -0.3))));
      float first = max(uMend, clamp(uCrack, 0.0, 1.0));
      color = mix(color, vec3(0.0), 1.0 - edge(0.022 * first, crack));
      color = mix(color, vec3(0.0), 1.0 - edge(0.022 * clamp(uCrack - 1.0, 0.0, 1.0), second));
      // a primeira, uma vez aberta de verdade, volta remendada com fio
      vec2 along = q - vec2(0.2, 0.76);
      float knot = abs(fract(q.y * 9.0) - 0.5) / 9.0;
      color = mix(color, uRed, uMend * (1.0 - edge(0.013, knot)) * (1.0 - edge(0.07, crack)) * step(0.27, q.y));
      // boca costurada: na raiva os lábios se abrem e puxam os pontos
      float mouth = -0.74 + uSmile * q.x * q.x * 14.0;
      float wide = 1.0 - (q.x * q.x) / 0.07;
      float gap = uMaw * (0.24 * wide - 0.05 * abs(fract(q.x * 13.0) - 0.5));
      float lip = max(0.011, gap) - abs(q.y - mouth);
      color = mix(color, vec3(0.0), edge(0.0, lip) * step(abs(q.x), 0.255));
      float k = (q.x + 0.25) / 0.0834;
      vec2 st = vec2((fract(k) - 0.5) * 0.0834, q.y - mouth);
      float stitch = mix(0.0105, 0.014, uMaw) - abs(st.x + st.y * 0.22 * (1.0 - uMaw));
      float torn = step(0.75, uMaw) * step(mod(floor(k), 3.0), 0.5) * step(abs(st.y), gap * 0.55); // alguns arrebentam
      color = mix(color, uRed, edge(0.0, stitch) * step(abs(st.y), 0.075 + max(gap, 0.0)) * step(abs(q.x), 0.245) * (1.0 - torn));`,
  },
});

function antenna() {
  const spine = [V(0.17, 1.0, 0.36), V(0.3, 1.75, 0.5), V(0.8, 2.55, 0.34), V(1.6, 2.95, -0.1), V(2.4, 2.75, -0.55)];
  const path = new THREE.CatmullRomCurve3(spine);
  const parts = [loft(spine.map((p, i) => [p, 0.05 - i * 0.009, 0.05 - i * 0.009]), { sides: 6, steps: 7 })];
  for (let i = 0; i < 24; i++) {
    const t = 0.12 + (i / 23) * 0.86;
    const p = path.getPoint(t);
    const along = path.getTangent(t);
    const across = V().crossVectors(along, V(0, 0, 1)).normalize();
    const length = 0.62 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86) + 0.08;
    for (const side of [1, -1]) {
      const tip = p.clone().addScaledVector(across, side * length).addScaledVector(along, length * 0.55);
      parts.push(blade([p, p.clone().lerp(tip, 0.5).addScaledVector(along, -0.05), tip], [0, 0.2, 1], 0.034, { thick: 0.4, steps: 4, blunt: 0.5 }));
    }
  }
  return merge(parts);
}

function ruff() {
  const parts = [];
  for (const [count, inner, outer, drop, width, lift] of [[26, 0.42, 1.9, -0.95, 0.24, 0], [22, 0.38, 1.35, -0.5, 0.2, 0.16], [18, 0.32, 0.92, -0.12, 0.16, 0.28]]) {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + lift * 3;
      const wild = 0.9 + 0.2 * Math.sin(i * 12.9 + lift * 40);
      const d = V(Math.sin(a), 0, Math.cos(a) * 0.72);
      const root = d.clone().multiplyScalar(inner).setY(lift);
      const tip = d.clone().multiplyScalar(outer * wild).setY(drop * wild);
      parts.push(blade([root, root.clone().lerp(tip, 0.5).add(V(0, 0.3, 0)), tip], d.clone().setY(1.2), width, { thick: 0.3, steps: 6, blunt: 0.55 }));
    }
  }
  return merge(parts);
}

function mantle() {
  const parts = [loft([[[0, 0, 0], 0.5, 0.45], [[0, -0.7, -0.05], 1.6, 0.8], [[0, -1.6, -0.1], 2.15, 0.95], [[0, -4, -0.2], 2.3, 1.05], [[0, -8, -0.3], 2.6, 1.2]], { sides: 24, steps: 4, up: [0, 0, 1] })];
  for (let layer = 0; layer < 4; layer++) {
    const count = 15;
    for (let i = 0; i < count; i++) {
      const a = ((i + (layer % 2) * 0.5) / count) * Math.PI * 2;
      const rx = 2.05 + layer * 0.14;
      const d = V(Math.sin(a) * rx, 0, Math.cos(a) * 1.0);
      const y = -0.75 - layer * 1.15;
      const root = d.clone().multiplyScalar(layer === 0 ? 0.74 : 0.96).setY(y);
      const tip = d.clone().multiplyScalar(1.14).setY(y - 2.1);
      parts.push(blade([root, d.clone().multiplyScalar(1.12).setY(y - 0.9), tip], V(Math.sin(a), 0.25, Math.cos(a)), 0.42, { thick: 0.16, steps: 6, blunt: 0.68 }));
    }
  }
  return merge(parts);
}

// O que cada degrau de raiva muda nela. anger: a máscara; loom: o quanto ela
// cresce sobre a mesa; snap: segundos entre duas tesouradas no ar; shake: tremor;
// maw: a boca que não fecha mais.
const TEMPER = {
  0: { anger: 0, loom: 0, snap: Infinity, shake: 0, maw: 0 },
  1: { anger: 0.4, loom: 0.15, snap: 2.4, shake: 0, maw: 0 },
  2: { anger: 0.66, loom: 0.45, snap: 1.4, shake: 0.25, maw: 0 },
  3: { anger: 0.86, loom: 0.8, snap: 0.8, shake: 0.6, maw: 0.14 },
  4: { anger: 1, loom: 1, snap: 0.45, shake: 1, maw: 0.36 },
};
const GROWN = 0.24; // quanto maior ela fica no último degrau
const HEAD = 8.25; // altura da cabeça, em pé

// Espelha em x mantendo as faces viradas para fora, com ou sem índice.
function mirrored(g) {
  if (g.index) return mirrorX(g);
  const c = g.clone().scale(-1, 1, 1);
  const p = c.getAttribute('position');
  const v = [V(), V()];
  for (let i = 0; i < p.count; i += 3) {
    v[0].fromBufferAttribute(p, i);
    v[1].fromBufferAttribute(p, i + 1);
    p.setXYZ(i, v[1].x, v[1].y, v[1].z);
    p.setXYZ(i + 1, v[0].x, v[0].y, v[0].z);
  }
  c.computeVertexNormals();
  return c;
}

// ---- Tesoura ----
function createShears() {
  const group = new THREE.Group();
  const steel = veiled({ lit: 0xffffff, mid: 0x8d8d8d, shade: 0x1a1a1a, cut: [0.05, 0.4] });
  const cut = [[-0.05, -0.5], [0.24, -0.5], [0.3, 0.2], [0.2, 1.4], [0.03, 3.7], [-0.04, 3.7], [-0.09, 0.4]];
  const shape = new THREE.Shape(cut.map(([x, y]) => new THREE.Vector2(x, y)));
  const metal = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.03, bevelSegments: 1 });
  const shank = loft([[[0.1, -0.35, 0.05], 0.13, 0.1], [[0.2, -1.0, 0.05], 0.1, 0.09], [[0.32, -1.55, 0.05], 0.1, 0.09]], { sides: 8, up: [0, 0, 1] });
  const ring = new THREE.TorusGeometry(0.52, 0.1, 10, 28).scale(0.8, 1.12, 1).translate(0.58, -2.05, 0.05);
  const halves = [1, -1].map((side) => {
    const half = new THREE.Group();
    for (const g of [metal, shank, ring]) half.add(dress(side > 0 ? g : mirrored(g), steel, 1.8));
    if (side < 0) half.position.z = -0.12;
    group.add(half);
    return half;
  });
  const screw = dress(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 12).rotateX(Math.PI / 2), veiled({ lit: RED, mid: RED, shade: 0x4d0710 }), 1.4);
  group.add(screw);
  const set = (angle) => { halves[0].rotation.z = -angle; halves[1].rotation.z = angle; };
  set(0.16);
  return { group, set };
}

export async function createAtropos({ tweens }) {
  const hands = await loadModel('models/maos.json');
  const root = new THREE.Group();
  const body = new THREE.Group(); // cresce e avança com a raiva; as mãos ficam na mesa
  root.add(body);
  const black = veiled({ lit: 0x2b2b2b, mid: 0x000000, shade: 0x000000, cut: [0.4, 0.8], rimSize: 0.26, rim: 0xffffff });
  const fur = veiled({ lit: 0xffffff, mid: 0xa2a2a2, shade: 0x1b1b1b, cut: [-0.05, 0.3] });

  const torso = new THREE.Group();
  torso.position.y = 6.4;
  torso.add(dress(mantle(), black));
  const collar = dress(ruff(), fur, 1.4);
  collar.position.set(0, 0.28, 0.12);
  torso.add(collar);

  const head = new THREE.Group();
  head.position.set(0, 1.85, 0.42);
  const mask = dress(maskGeometry(), maskInk(), 2);
  const hood = dress(new THREE.SphereGeometry(1, 24, 18).scale(0.68, 1.2, 0.62).translate(0, 0.06, -0.24), black, 0);
  const comb = antenna();
  const antennae = [dress(comb, fur, 0), dress(mirrorX(comb), fur, 0)];
  head.add(mask, hood, ...antennae);
  torso.add(head);
  body.add(torso);

  // braços: dois segmentos por lado, com cotovelo escondido no preto
  const UPPER = 3.5;
  const FORE = 3.7;
  const upperShape = loft([[[0, 0, 0], 0.5, 0.5], [[0, 0, 1.6], 0.4, 0.42], [[0, 0, UPPER], 0.32, 0.32]], { sides: 12 });
  const foreShape = merge([loft([[[0, 0, 0], 0.32, 0.32], [[0, 0, 1.8], 0.26, 0.26], [[0, 0, FORE - 0.1], 0.17, 0.16]], { sides: 12 }), ...Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    const d = V(Math.cos(a), Math.sin(a), 0);
    return blade([d.clone().multiplyScalar(0.18).setZ(2.5), d.clone().multiplyScalar(0.34).setZ(3.1), d.clone().multiplyScalar(0.42).setZ(3.75)], d, 0.13, { thick: 0.2, steps: 5, blunt: 0.6 });
  })]);
  const arms = {};
  for (const [name, side] of [['left', 1], ['right', -1]]) {
    const upper = dress(upperShape, black);
    const fore = dress(foreShape, black);
    const palm = new THREE.Group();
    body.add(upper, fore, palm);
    arms[name] = { side, upper, fore, palm, shoulder: V(side * 1.75, 5.0, 0.35), hand: V(side * 1.9, 0.4, 3.6), aim: V(0, -0.4, 1).normalize(), up: V(0, 1, 0), pole: V(side, 0.15, -0.6) };
  }
  const poses = {};
  for (const [name, mesh] of Object.entries(hands.meshes)) {
    const g = mesh.geometry;
    poses[name] = dress(g, veiled({ lit: 0xffffff, mid: 0xb4b4b4, shade: 0x161616, cut: [-0.12, 0.2] }), 1.8);
    for (const key of ['skinIndex', 'skinWeight']) g.deleteAttribute(key);
    poses[name].scale.setScalar(1.12);
    (name === 'segura' ? arms.right : arms.left).palm.add(poses[name]);
  }
  poses.aponta.visible = false;

  // Até onde cada mão em repouso desce e avança a partir do pulso. A direção dela não
  // muda, então basta medir a malha uma vez.
  const REST = {
    left: { mesh: poses.repousa, aim: V(-0.25, 0.15, 1).normalize(), up: V(0, 1, 0.2) },
    right: { mesh: poses.segura, aim: V(0.92, -0.1, 0.3), up: V(-0.3, 0.12, 0.92) },
  };
  for (const rest of Object.values(REST)) {
    const box = new THREE.Box3().setFromBufferAttribute(rest.mesh.geometry.getAttribute('position').clone().applyMatrix4(new THREE.Matrix4().makeScale(1.12, 1.12, 1.12).premultiply(facing(rest.aim, rest.up))));
    Object.assign(rest, { low: box.min.y, front: box.max.z });
  }
  const shears = createShears();
  // o cabo atravessa o punho fechado: lâminas para cima, face para a frente
  shears.group.position.set(1.25, -0.4, 0.78);
  shears.group.setRotationFromMatrix(new THREE.Matrix4().makeBasis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)));
  arms.right.palm.add(shears.group);

  // Vértices visíveis de um objeto, no mundo (sem o contorno, que é só traço).
  function pointsOf(object) {
    const list = [];
    for (let up = object; up; up = up.parent) if (!up.visible) return list;
    object.updateWorldMatrix(true, true);
    object.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.material.side === THREE.BackSide) return;
      const at = mesh.geometry.getAttribute('position');
      for (let i = 0; i < at.count; i++) list.push(V().fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld).toArray());
    });
    return list;
  }

  // ---- movimento ----
  const home = { left: V(2.7, 0.42, 3.2), right: V(-2.9, 3.0, 2.4) };

  const face = mask.material.uniforms;
  const state = { level: 0, levelTo: 0, lean: 0, leanTo: 0, open: 0.16, openTo: 0.16, light: 1, lightTo: null, turn: 0, tilt: 0, nod: 0, blink: 3, mood: TEMPER[0], anger: 0, loom: 0, jolt: 0, maw: 0, mawTo: 0, crack: 0, crackTo: 0, snap: Infinity, idle: 0, doubt: 0, doubtFor: 0, doubtWay: 1 };
  const heard = { snap: null }; // quem quer saber quando a tesoura estala
  const focus = V(0, 0, 8);
  const goal = home.left.clone();
  let busy = null;

  // Matriz de quem aponta para "aim" com as costas voltadas para "up".
  function facing(aim, up) {
    const z = aim.clone().normalize();
    const x = V().crossVectors(up, z).normalize();
    return new THREE.Matrix4().makeBasis(x, V().crossVectors(z, x), z);
  }

  function limb(arm) {
    solve(arm);
    if (border === null || !outline) return;
    const short = TOP + CLEAR - lowest(arm.palm);
    if (short <= 0) return;
    arm.hand.y += short / body.scale.y;
    solve(arm);
  }
  // Se um ponto do mundo está em cima da mesa, dentro do contorno do tampo.
  function over({ x, z }) {
    let inside = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i];
      const [xj, zj] = outline[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  }
  // O ponto mais baixo, no mundo, do que está visível e em cima da mesa (amostra).
  // Infinity se nada dele está em cima da mesa.
  const samples = new Map();
  function lowest(object) {
    object.updateWorldMatrix(true, true);
    let low = Infinity;
    object.traverseVisible((mesh) => {
      if (!mesh.isMesh || mesh.material.side === THREE.BackSide) return;
      if (!samples.has(mesh.geometry)) {
        const at = mesh.geometry.getAttribute('position');
        const list = [];
        for (let i = 0; i < at.count; i += 5) list.push(V().fromBufferAttribute(at, i));
        samples.set(mesh.geometry, list);
      }
      for (const p of samples.get(mesh.geometry)) {
        const at = p.clone().applyMatrix4(mesh.matrixWorld);
        if (over(at)) low = Math.min(low, at.y);
      }
    });
    return low;
  }
  function solve(arm) {
    const line = arm.hand.clone().sub(arm.shoulder);
    const length = line.length();
    line.normalize();
    // se a casa está longe demais, o braço simplesmente cresce até lá
    const reach = Math.max(1, length / ((UPPER + FORE) * 0.985));
    const [near, far] = [UPPER * reach, FORE * reach];
    arm.upper.scale.z = arm.fore.scale.z = reach;
    const along = (near * near + length * length - far * far) / (2 * length);
    const side = arm.pole.clone().projectOnPlane(line).normalize();
    const elbow = arm.shoulder.clone().addScaledVector(line, along).addScaledVector(side, Math.sqrt(Math.max(0, near * near - along * along)));
    const wrist = arm.shoulder.clone().addScaledVector(line, length);
    point(arm.upper, arm.shoulder, elbow);
    point(arm.fore, elbow, wrist);
    arm.palm.position.copy(wrist);
    arm.palm.quaternion.setFromRotationMatrix(facing(arm.aim, arm.up));
  }
  const point = (mesh, from, to) => {
    mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(V(0, 0, 1), to.clone().sub(from).normalize());
  };

  function update(dt, time) {
    state.level = approach(state.level, state.levelTo, 2.4, dt);
    state.light = approach(state.light, state.lightTo ?? 1, 6, dt);
    // o escuro deixa um quinto da luz: divide por ele para dar a ela a medida certa
    glow.value = state.lightTo === null ? 1 : state.light / (1 - 0.8 * shared.uLanternOn.value);
    reveal.value = THREE.MathUtils.smoothstep(state.level, 0.02, 0.9);
    root.visible = state.level > 0.012;
    if (!root.visible) return;
    state.lean = approach(state.lean, state.leanTo, 2.2, dt);
    state.open = approach(state.open, state.openTo + state.anger * 0.12, 9, dt);
    const shiver = seethe(dt, time);
    torso.position.set(shiver * 0.5, 6.4 + Math.sin(time * 0.7) * 0.06 - state.lean * 0.5, state.lean * 1.3 - state.jolt * 0.35);
    torso.rotation.set(state.lean * 0.16 - state.jolt * 0.12, 0, shiver * 0.25);
    // a máscara vira devagar, com uma inclinação que nenhum pescoço faria
    const local = body.worldToLocal(focus.clone()).sub(V(0, 8.2, 0.5));
    state.turn = approach(state.turn, THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.8, 0.8) * 0.75, 1.8, dt);
    state.nod = approach(state.nod, THREE.MathUtils.clamp(-Math.atan2(local.y, Math.hypot(local.x, local.z)), -0.3, 0.75) * 0.7, 1.8, dt);
    state.tilt = approach(state.tilt, Math.sin(time * 0.27) * 0.16, 1, dt);
    state.doubtFor -= dt;
    state.doubt = approach(state.doubt, state.doubtFor > 0 ? state.doubtWay : 0, 9, dt);
    head.rotation.set(state.nod - state.jolt * 0.2, state.turn, (state.tilt + state.doubt * 0.42) * (1 - state.anger) + shiver, 'YXZ');
    face.uGaze.value.set(THREE.MathUtils.clamp(local.x * 0.12 - state.turn, -1, 1), Math.sin(time * 0.5) * 0.3);
    state.blink -= dt;
    face.uBlink.value = state.blink < 0.16 ? Math.sin((Math.max(0, state.blink) / 0.16) * Math.PI) : 0;
    if (state.blink < 0) state.blink = (4 + Math.random() * 6) * (1 + state.anger * 3); // com raiva ela mal pisca
    for (const arm of [arms.left, arms.right]) arm.shoulder.set(arm.side * 1.7, 5.05 - state.lean * 0.5, 0.35 + state.lean * 1.15);
    for (const arm of [arms.left, arms.right]) arm.shoulder.z -= tuck;
    if (!busy) {
      goal.copy(resting('left', V(Math.sin(time * 0.6) * 0.05, 0, state.lean * 0.9)));
      arms.left.hand.lerp(goal, 1 - Math.exp(-4 * dt));
      arms.left.aim.lerp(REST.left.aim, 1 - Math.exp(-6 * dt));
      arms.left.up.copy(REST.left.up);
    }
    arms.right.hand.copy(resting('right', V(Math.sin(time * 0.5) * 0.05 + shiver * 0.8, Math.sin(time * 0.8) * 0.06 + state.jolt * 0.5, state.lean * 1.1)));
    arms.right.aim.copy(REST.right.aim);
    arms.right.up.copy(REST.right.up);
    limb(arms.left);
    limb(arms.right);
    shears.set(state.open + Math.sin(time * 1.3) * 0.012);
  }

  // O corpo cresce em torno da cabeça; a mão em repouso continua no mesmo ponto da
  // mesa, então é ela que se desloca em relação ao corpo. Com mesa, a esquerda pousa
  // em cima do tampo: nem os dedos nem o punho de lâminas descem abaixo dele, e os
  // dedos param antes do tabuleiro. A direita também fica fora do tampo e do tabuleiro.
  const TOP = 0; // altura do tampo, no mundo
  const CLEAR = 0.04; // folga entre o tampo e o que encosta nele
  const CUFF = 0.46; // raio do punho de lâminas, em volta do pulso
  const GAP = 0.14; // folga entre os dedos e o tabuleiro
  let border = null; // z da borda do tabuleiro do lado dela; null: não há mesa
  let outline = null; // contorno do tampo, pontos [x, z] no mundo
  let tuck = 0; // quanto os ombros recuam, dentro do manto, para não encostar na borda
  function resting(name, drift) {
    const at = root.localToWorld(home[name].clone().add(drift));
    if (border !== null) {
      const { low, front } = REST[name];
      at.y = Math.max(at.y, TOP + CLEAR - low * body.scale.y);
      if (name === 'left') at.y = Math.max(at.y, TOP + CUFF * body.scale.y);
      at.z = Math.min(at.z, border - GAP - front * body.scale.z);
    }
    return body.worldToLocal(at);
  }

  // Tudo o que a raiva mexe de um quadro para o outro. Devolve o tremor da vez.
  function seethe(dt, time) {
    const { anger, loom, snap, shake, maw } = state.mood;
    state.anger = approach(state.anger, anger, 3.2, dt);
    state.loom = approach(state.loom, loom, 2.6, dt);
    state.jolt = approach(state.jolt, 0, 5, dt);
    state.maw = approach(state.maw, state.mawTo, state.maw < state.mawTo ? 16 : 3, dt);
    state.crack = approach(state.crack, state.crackTo, 10, dt);
    state.mawTo = Math.max(maw, state.maw > state.mawTo - 0.03 ? state.mawTo - dt * 0.9 : state.mawTo);
    face.uAnger.value = state.anger;
    face.uMaw.value = state.maw;
    face.uCrack.value = state.crack;
    const size = 1 + state.loom * GROWN;
    body.scale.setScalar(size);
    body.position.set(0, HEAD - state.loom * 1.5 - HEAD * size, state.loom * 0.5);
    body.updateWorldMatrix(true, false);
    collar.scale.set(1 + state.anger * 0.1 + state.jolt * 0.14, 1 - state.anger * 0.35, 1 + state.anger * 0.1 + state.jolt * 0.14);
    antennae.forEach((mesh, k) => { mesh.rotation.z = (k ? 1 : -1) * (state.anger * 0.12 + state.jolt * 0.1) + (tweens.isCalm() ? 0 : Math.sin(time * 47 + k) * 0.03 * shake); });
    // sem nada de novo a tesoura vai se aquietando
    state.idle += dt;
    state.snap = Math.min(state.snap, snap * (1 + state.idle * 0.4)) - dt;
    if (state.snap < 0) {
      state.snap = snap * (0.7 + Math.random() * 0.6) * (1 + state.idle * 0.4);
      state.open = 0.01;
      heard.snap?.(state.anger);
    }
    return tweens.isCalm() ? 0 : (Math.sin(time * 61) + Math.sin(time * 43)) * (0.012 * shake + 0.05 * state.jolt * (0.3 + state.anger));
  }

  // Troca a mão esquerda e já a acomoda: a outra malha pode descer mais que a de antes.
  const pose = (name) => {
    poses.aponta.visible = name === 'aponta';
    poses.repousa.visible = name === 'repousa';
    limb(arms.left);
  };

  // Estende o braço até um ponto da mesa, toca e volta. "touch" roda no toque.
  function reachTo(point3, { touch, done, time = 0.75 } = {}) {
    const from = arms.left.hand.clone();
    const target = body.worldToLocal(point3.clone());
    const flat = target.clone().sub(arms.left.shoulder).setY(0);
    // a mão para um pouco antes da casa, mas nunca colada no ombro, onde está a gola
    const back = THREE.MathUtils.clamp(flat.length() - 2.8, 0.6, 2.2);
    flat.normalize();
    const over = target.clone().addScaledVector(flat, -back).add(V(0, 1.35, 0));
    pose('aponta');
    const aimFrom = arms.left.aim.clone();
    const aimTo = target.clone().sub(over).normalize();
    act({
      time, curve: ease.inOut,
      step(t) {
        arms.left.hand.lerpVectors(from, over, t);
        arms.left.hand.y += Math.sin(t * Math.PI) * 0.9;
        arms.left.aim.lerpVectors(aimFrom, aimTo, t).normalize();
        arms.left.up.set(0, 1, 0.15);
      },
      done() {
        touch?.();
        act({ time: 0.3, step() {}, done() { pose('repousa'); done?.(); } });
      },
    });
  }

  // Um gesto da mão esquerda por vez. Com movimento reduzido ele acaba antes de
  // "run" devolver, e a mão fica livre na mesma hora.
  function act({ done, ...options }) {
    busy?.stop();
    let over = false;
    const gesture = tweens.run({ ...options, done() { over = true; busy = null; done?.(); } });
    if (!over) busy = gesture;
  }

  // Soco na mesa: a mão sobe devagar e desce seca. "touch" roda na batida.
  function slam(touch) {
    if (busy) return;
    const { hand } = arms.left;
    const rest = hand.clone();
    act({
      time: 0.17, curve: ease.out,
      step(t) { hand.copy(rest).add(V(0, t * 1.7, -t * 0.3)); },
      done() { act({ time: 0.07, curve: ease.in, step(t) { hand.copy(rest).add(V(0, (1 - t) * 1.7, (t - 1) * 0.3)); }, done: touch }); },
    });
  }

  // Pontos do corpo onde um fio pode se prender, no mundo.
  const TIES = {
    chest: () => torso.localToWorld(V(0, -0.2, 1.75)),
    neck: () => head.localToWorld(V(0, -1.32, 0.5)),
    brow: () => head.localToWorld(V(0, 0.74, 0.7)),
    left: () => antennae[0].localToWorld(V(1.0, 2.65, 0.2)),
    right: () => antennae[1].localToWorld(V(-1.0, 2.65, 0.2)),
    wristLeft: () => arms.left.palm.getWorldPosition(V()),
    wristRight: () => arms.right.palm.getWorldPosition(V()),
    elbowLeft: () => arms.left.fore.getWorldPosition(V()),
    elbowRight: () => arms.right.fore.getWorldPosition(V()),
    blades: () => shears.group.localToWorld(V(0, 1.9, 0)),
  };

  // Postura: "peek" espia por cima da borda da mesa; "stand" ocupa o outro lado.
  // edge: distância dela até a borda do tampo; lift: quanto o corpo desce; board: onde
  // começa o tabuleiro, no mundo; table: o contorno do tampo, no mundo.
  function stance(name, { edge = 1.3, lift = 0, board = null, table = null } = {}) {
    border = name === 'cut' ? null : board;
    outline = name === 'cut' ? null : table;
    tuck = name === 'peek' ? 0.55 : 0;
    if (name === 'peek') {
      // a mão esquerda se apoia na borda, como quem espia por cima dela: a palma
      // fica quase reta sobre o tampo, os dedos curvos encostam nele, e o punho e o
      // antebraço descem por trás da borda, dentro do manto. O ombro recua um pouco
      // para a junta não encostar na borda. Nada do braço passa pela mesa.
      home.left.set(3.15, 0.34 - lift, edge - 0.9);
      home.right.set(-3.4, 0.95 - lift, edge - 0.9);
      arms.left.pole.set(0.35, -1, -0.25);
      arms.right.pole.set(-0.35, -1, -0.25);
    } else if (name === 'cut') {
      home.left.set(2.5, 3.3, 2.9);
      home.right.set(-3.7, 4.3, 3.0);
      for (const arm of Object.values(arms)) arm.pole.set(arm.side, -0.5, -0.5);
    } else {
      home.left.set(3.3, 0.42 - lift, 1.6);
      home.right.set(-5.2, 2.5 - lift * 0.5, 2.5);
      for (const arm of Object.values(arms)) arm.pole.set(arm.side, 0.15, -0.6);
    }
    body.updateWorldMatrix(true, false);
    arms.left.hand.copy(resting('left', V()));
    arms.right.hand.copy(resting('right', V()));
    // o braço já sai certo no primeiro quadro, sem esperar o próximo update
    limb(arms.left);
    limb(arms.right);
  }

  return {
    group: root, update, reachTo, stance, slam,
    // 0 a 4: até onde a paciência dela já foi embora
    temper(degree) {
      state.mood = TEMPER[degree];
      const { snap } = state.mood;
      if (snap === Infinity || state.snap === Infinity) state.snap = snap * 0.4;
    },
    // desconfiança: a cabeça tomba de lado, para o lado contrário de onde olha
    suspect() { Object.assign(state, { doubtFor: 1.1, doubtWay: state.turn > 0 ? -1 : 1, blink: 3 }); },
    // presa, no fim: quieta se perdeu para o raciocínio, possessa se perdeu para a sorte
    bind(degree) {
      const { anger } = TEMPER[degree];
      state.mood = { anger, loom: 0, snap: Infinity, shake: 0.1 + anger * 0.25, maw: degree >= 3 ? 0.2 : 0 };
      state.snap = Infinity;
    },
    // um acerto a mais: ela leva o golpe; no fim da paciência, a boca se rasga
    provoke: (degree) => { state.idle = 0; state.jolt = 0.35 + degree * 0.2; if (degree >= 3) state.mawTo = degree >= 4 ? 1 : 0.4; },
    crack: (count) => { state.crackTo = count; },
    mend: (on) => { face.uMend.value = on ? 1 : 0; },
    calmDown() { Object.assign(state, { mood: TEMPER[0], anger: 0, loom: 0, jolt: 0, maw: 0, mawTo: 0, crack: 0, crackTo: 0, snap: Infinity, doubt: 0, doubtFor: 0 }); },
    onSnap: (listener) => { heard.snap = listener; },
    tiePoint: (name) => TIES[name](),
    headPoint: () => head.getWorldPosition(V()),
    // para os testes: os vértices dos braços e da tesoura, além do corpo e da gola
    armPoints: (name = 'left') => ({ upper: pointsOf(arms[name].upper), fore: pointsOf(arms[name].fore), hand: pointsOf(arms[name].palm), elbow: arms[name].fore.getWorldPosition(V()).toArray() }),
    bodyPoints: () => pointsOf(torso),
    // esconde os braços e a tesoura, para o rosto ocupar o quadro sozinho
    headOnly(on) { for (const arm of Object.values(arms)) arm.upper.visible = arm.fore.visible = arm.palm.visible = !on; },
    // troca a luz dela só para um quadro; devolve a que estava
    glow(value = glow.value) { const old = glow.value; glow.value = value; return old; },
    show: (level) => { state.levelTo = level; },
    appear: (level) => { state.level = state.levelTo = level; },
    lean: (amount) => { state.leanTo = amount; },
    // luz própria, de 0 a 1; null devolve ela à luz do cenário
    shine: (amount) => { state.lightTo = amount; },
    watch: (point3) => focus.copy(point3),
    openShears: (angle) => { state.openTo = angle; },
    snip(done) {
      state.openTo = 0.42;
      tweens.run({ time: 0.34, step() {}, done() { state.openTo = 0.0; tweens.run({ time: 0.12, step() {}, done }); } });
    },
    smile: (amount) => tweens.run({ from: face.uSmile.value, to: amount, time: 0.6, step: (t) => { face.uSmile.value = t; } }),
    // ponto entre as lâminas, a uma altura do parafuso
    bladePoint: (height) => { root.updateMatrixWorld(true); return shears.group.localToWorld(V(0, height, -0.02)); },
    visible: () => root.visible,
  };
}
