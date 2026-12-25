// Escritório à noite: janela alta com chuva fina, estante e relógio de parede.
import * as THREE from '../../../vendor/three.module.min.js';
import { createRng } from '../../engine/rng.js';
import { FLOOR, boxes, disc, floor, painted, panel, shelfBooks, streaks } from './kit.js';

const BACK = -24;

export function office() {
  const group = new THREE.Group();
  const random = createRng(4);
  const black = { lit: 0x141414, mid: 0x000000, shade: 0x000000 };
  group.add(floor({ lit: 0x3a3a3a, mid: 0x161616, shade: 0x000000 }));
  // parede e janelão
  group.add(panel(150, 60, 0x0b0b0b, [0, 20, BACK - 0.6]));
  const sky = painted(46, 30, `
    color = vec3(0.62);
    float moon = 1.0 - edge(5.2, length(p - vec2(9.0, 5.0)));
    color = mix(color, vec3(1.0), moon);
    float col = floor(p.x / 2.6);
    float roof = -9.5 + hash(col) * 6.5 + step(0.8, hash(col + 9.0)) * 3.0;
    color = mix(color, vec3(0.16), step(p.y, roof));
    vec2 w = fract(p / vec2(0.65, 0.9));
    float lit = step(0.8, hash(floor(p.x / 0.65) * 3.1 + floor(p.y / 0.9) * 17.7)) * step(0.3, w.x) * step(0.35, w.y);
    color = mix(color, vec3(0.9), lit * step(p.y, roof - 0.8));`, {}, [4, 7.6, BACK]);
  group.add(sky);
  const frame = [];
  for (let i = 0; i <= 6; i++) frame.push([4 - 23 + i * (46 / 6), -7.4, BACK + 0.4, i % 2 ? 0.28 : 0.7, 30, 0.7]);
  for (const y of [-7.4, -1, 5.4, 11.8, 22]) frame.push([4, y, BACK + 0.4, 46.6, 0.42, 0.7]);
  group.add(boxes(frame, black));
  // cortinas
  const curtain = [];
  for (let i = 0; i < 7; i++) curtain.push([4 - 25.4 + i * 0.62, -7.4, BACK + 1 + (i % 2) * 0.35, 0.6, 32, 0.6], [4 + 21.6 + i * 0.62, -7.4, BACK + 1 + (i % 2) * 0.35, 0.6, 32, 0.6]);
  group.add(boxes(curtain, { lit: 0x4a4a4a, mid: 0x1b1b1b, shade: 0x000000, cut: [0.1, 0.5] }));
  // luz da janela no chão
  for (let i = 0; i < 3; i++) {
    const patch = panel(12, 15, 0x6f6f6f, [-8 + i * 14, FLOOR + 0.03, -12]);
    patch.rotation.set(-Math.PI / 2, 0, 0.32);
    group.add(patch);
  }
  // estante à esquerda
  const case1 = { x: -30, z: -14, turn: 0.9 };
  const shelf = [];
  for (let r = 0; r <= 6; r++) shelf.push([case1.x, FLOOR + r * 4, case1.z, 15, 0.3, 2.4, case1.turn]);
  for (const s of [-7.4, 7.4]) shelf.push([case1.x + Math.cos(case1.turn) * s, FLOOR, case1.z - Math.sin(case1.turn) * s, 0.35, 24.3, 2.4, case1.turn]);
  group.add(boxes(shelf, { lit: 0x2a2a2a, mid: 0x0a0a0a, shade: 0x000000 }));
  const tones = shelfBooks({ ...case1, width: 14.4, rows: 6, gap: 4, y0: FLOOR + 0.3, random, fill: 0.86 });
  [0x1d1d1d, 0x6b6b6b, 0xe4e4e4].forEach((lit, i) => group.add(boxes(tones[i], { lit, mid: lit === 0xe4e4e4 ? 0x9a9a9a : 0x111111, shade: 0x000000, cut: [0.0, 0.35] })));
  // relógio de parede, parado de propósito às três e cinquenta
  const clock = new THREE.Group();
  clock.add(disc(2.3, 0x000000, [0, 0, 0]), disc(2.0, 0xe9e9e9, [0, 0, 0.02]), panel(0.16, 1.5, 0x000000, [-0.62, 0.36, 0.04]), panel(0.24, 1.0, 0x000000, [0.42, 0.16, 0.04]));
  clock.children[2].rotation.z = 1.05;
  clock.children[3].rotation.z = -1.95;
  clock.position.set(-25.5, 9, BACK + 0.2);
  group.add(clock);
  const rain = streaks({ count: 160, area: [46, 30, 2], length: 1.5, width: 0.05, speed: 26, slant: 0.12, opacity: 0.5 });
  rain.position.set(4, 7.6, BACK + 0.2);
  group.add(rain);
  return { group, sun: [-9, 15, 7], rim: [0.55, 0.45, -0.7], sky: 0x000000, gobo: [1, 1, 0.5, 0], sound: 'office', update: (dt, time) => rain.userData.tick(time) };
}
