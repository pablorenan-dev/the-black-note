// Fio vermelho entre dois pontos, com barriga. Cresce da pista até a casa e
// pode esticar (prova aceita) ou cair (sem prova).
import * as THREE from '../../vendor/three.module.min.js';
import { RED } from './ink.js';
import { ease } from './tween.js';

const STEPS = 22;
const SIDES = 5;
const FORWARD = new THREE.Vector3(0, 0, 1);
const material = new THREE.MeshBasicMaterial({ color: RED });

export function createThread(tweens, from, to, { slack = 0.5, radius = 0.035, time = 0.3 } = {}) {
  const position = new Float32Array((STEPS + 1) * SIDES * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage));
  const index = [];
  for (let s = 0; s < STEPS; s++) for (let k = 0; k < SIDES; k++) {
    const a = s * SIDES + k;
    const b = s * SIDES + ((k + 1) % SIDES);
    index.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
  }
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const state = { grow: 0, slack, thick: 1, fall: 0 };
  const a = from.clone();
  const b = to.clone();
  const point = new THREE.Vector3();
  const next = new THREE.Vector3();
  const side = new THREE.Vector3();
  const over = new THREE.Vector3();
  const tangent = new THREE.Vector3();

  let pin = null;

  // arco para cima: o fio passa por cima das peças
  const curve = (t, out) => {
    if (pin) {
      const half = (t * 2) % 1; // cada lado do apoio vibra por conta própria
      if (t < 0.5) out.lerpVectors(a, pin, t * 2);
      else out.lerpVectors(pin, b, t * 2 - 1);
      out.y += Math.sin(half * Math.PI) * state.slack;
      return out;
    }
    out.lerpVectors(a, b, t);
    const length = a.distanceTo(b);
    out.y += Math.sin(t * Math.PI) * state.slack * Math.min(1.6, 0.35 + length * 0.22) - state.fall * Math.sin(t * Math.PI) * 0.6;
    return out;
  };

  function redraw() {
    const last = Math.max(0.001, state.grow);
    for (let s = 0; s <= STEPS; s++) {
      const t = (s / STEPS) * last;
      curve(t, point);
      curve(Math.min(1, t + 0.01), next);
      tangent.subVectors(next, point);
      if (tangent.lengthSq() < 1e-9) tangent.subVectors(b, a);
      tangent.normalize();
      side.set(-tangent.z, 0, tangent.x);
      if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
      side.normalize();
      over.crossVectors(tangent, side);
      for (let k = 0; k < SIDES; k++) {
        const angle = (k / SIDES) * Math.PI * 2;
        const r = radius * state.thick;
        const at = (s * SIDES + k) * 3;
        position[at] = point.x + (side.x * Math.cos(angle) + over.x * Math.sin(angle)) * r;
        position[at + 1] = point.y + (side.y * Math.cos(angle) + over.y * Math.sin(angle)) * r;
        position[at + 2] = point.z + (side.z * Math.cos(angle) + over.z * Math.sin(angle)) * r;
      }
    }
    geometry.getAttribute('position').needsUpdate = true;
  }

  const animate = (key, to, options, done) => tweens.run({ from: state[key], to, ...options, step: (v) => { state[key] = v; redraw(); }, done });
  animate('grow', 1, { time, curve: ease.out });

  return {
    mesh,
    tighten: () => { animate('slack', 0.12, { time: 0.22, curve: ease.back }); animate('thick', 1.8, { time: 0.1 }, () => animate('thick', 1, { time: 0.3 })); },
    drop: (done) => { animate('slack', 0, { time: 0.3 }); animate('thick', 0, { time: 0.34, curve: ease.in }, done); },
    dispose: () => { mesh.removeFromParent(); geometry.dispose(); },
    // o vizinho foi cortado: este treme e fica
    pluck: (amount = 0.32) => tweens.run({ time: 1.1, curve: ease.linear, step: (t) => { state.slack = slack + Math.sin(t * 46) * amount * (1 - t) ** 2; redraw(); } }),
    // passa por um ponto, com um leve cotovelo: o fio apoiado na lâmina
    pinTo(p) { pin = p.clone(); redraw(); },
    // solta uma ponta: ela despenca girando em torno da outra
    swing(end, way) {
      const start = end.clone().sub(a);
      tweens.run({
        time: 1.5, curve: ease.in,
        step(t) {
          b.copy(start).applyAxisAngle(FORWARD, way * t * 1.15).multiplyScalar(1 + t * 0.05).add(a);
          state.slack = Math.sin(t * Math.PI) * -0.9;
          redraw();
        },
      });
    },
  };
}
