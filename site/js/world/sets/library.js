// Biblioteca: corredor de estantes que não acaba, lustres e folhas caindo.
import * as THREE from '../../../vendor/three.module.min.js';
import { createRng } from '../../engine/rng.js';
import { ink } from '../ink.js';
import { FLOOR, boxes, floor, painted, shelfBooks } from './kit.js';

export function library() {
  const group = new THREE.Group();
  const random = createRng(33);
  // piso xadrez, limpo
  const tiles = floor(ink({ lit: 0x5a5a5a, mid: 0x262626, shade: 0x000000, chunks: { FRAGMENT_BODY: 'vec2 q = floor(vWorld.xz / 5.0); color *= mix(0.12, 1.0, mod(q.x + q.y, 2.0));' } }));
  group.add(tiles);
  // janela redonda no fundo do corredor
  group.add(painted(60, 70, `
    float r = length(p - vec2(0.0, 8.0));
    color = vec3(0.02);
    float glass = 1.0 - edge(9.5, r);
    color = mix(color, vec3(0.93), glass);
    float a = atan(p.y - 8.0, p.x);
    float spoke = abs(fract(a / 0.7854 + 0.5) - 0.5) * 0.7854 * r;
    color = mix(color, vec3(0.02), glass * max(1.0 - edge(0.18, spoke), max(1.0 - edge(0.2, abs(r - 5.2)), 1.0 - edge(0.2, abs(r - 2.0)))));`, {}, [2, 4, -66]));
  const wood = [];
  const tones = [[], [], []];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const z = -12 - k * 11.5;
      const x = 2 + side * 23;
      const turn = side * Math.PI * 0.5;
      for (let r = 0; r <= 8; r++) wood.push([x, FLOOR + r * 3.9, z, 3, 0.28, 10.4]);
      for (const s of [-5.2, 5.2]) wood.push([x, FLOOR, z + s, 3.2, 31.6, 0.4]);
      wood.push([x, FLOOR + 31.4, z, 3.6, 0.8, 11.2]);
      shelfBooks({ x: x - side * 0.6, z, turn, width: 10, rows: 8, gap: 3.9, y0: FLOOR + 0.28, depth: 1.5, random, fill: k > 2 ? 0.8 : 0.93 }).forEach((list, i) => tones[i].push(...list));
    }
  }
  group.add(boxes(wood, { lit: 0x343434, mid: 0x0c0c0c, shade: 0x000000, cut: [0.05, 0.45] }));
  [0x1a1a1a, 0x777777, 0xf0f0f0].forEach((lit, i) => group.add(boxes(tones[i], { lit, mid: i === 2 ? 0xa0a0a0 : i ? 0x3a3a3a : 0x0a0a0a, shade: 0x000000, cut: [-0.1, 0.3] })));
  // escada de correr
  const ladder = [];
  for (const s of [-1.1, 1.1]) ladder.push([-18.6, FLOOR, -15 + s, 0.28, 27, 0.28, 0, 0.09]);
  for (let i = 0; i < 9; i++) ladder.push([-17.4 - i * 0.27, FLOOR + 2.4 + i * 2.7, -15, 0.2, 0.2, 2.2]);
  group.add(boxes(ladder, { lit: 0xffffff, mid: 0x8a8a8a, shade: 0x2a2a2a }));
  // lustres
  const lamps = [];
  for (let k = 0; k < 4; k++) {
    const globe = new THREE.Mesh(new THREE.SphereGeometry(1.7, 20, 14), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    globe.position.set(2, 19 + k * 0.4, -10 - k * 15);
    lamps.push([2, 20.6 + k * 0.4, -10 - k * 15, 0.12, 30, 0.12]);
    group.add(globe);
  }
  group.add(boxes(lamps, new THREE.MeshBasicMaterial({ color: 0x555555 })));
  // folhas soltas descendo devagar
  const sheets = [];
  const paper = ink({ lit: 0xffffff, mid: 0xb0b0b0, shade: 0x5a5a5a, side: THREE.DoubleSide });
  for (let i = 0; i < 16; i++) {
    const page = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), paper);
    page.userData = { x: (random() - 0.5) * 34, z: -4 - random() * 24, phase: random() * 40, spin: random() * 6 };
    group.add(page);
    sheets.push(page);
  }
  return {
    group, sun: [-7, 16, 7], rim: [0.3, 0.6, -0.75], sky: 0x000000, gobo: [0, 0, 0, 0], sound: 'library',
    update(dt, time) {
      for (const page of sheets) {
        const { x, z, phase, spin } = page.userData;
        const fall = ((time * 1.1 + phase) % 34);
        page.position.set(x + Math.sin(time * 0.8 + phase) * 1.6, 25 - fall, z);
        page.rotation.set(Math.sin(time * 0.9 + phase) * 0.9 + 1.2, spin + time * 0.3, Math.cos(time * 0.7 + phase) * 0.6);
      }
    },
  };
}
