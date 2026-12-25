// Trem noturno: vagão em perspectiva, postes passando na janela e a luz de fora
// varrendo mesa e rosto no mesmo ritmo.
import * as THREE from '../../../vendor/three.module.min.js';
import { FLOOR, boxes, floor, painted, panel } from './kit.js';
import { ink } from '../ink.js';

const SIDE = -17;

export function train() {
  const group = new THREE.Group();
  const pass = { value: 0 };
  group.add(floor({ lit: 0x2c2c2c, mid: 0x0d0d0d, shade: 0x000000 }));
  group.add(panel(160, 60, 0x101010, [0, 16, SIDE - 0.5]));
  // paisagem: morros em duas velocidades, postes e fios
  const view = (x) => painted(21, 13, `
    float X = p.x + ${x.toFixed(1)};
    color = vec3(0.56);
    color = mix(color, vec3(1.0), 1.0 - edge(2.4, length(vec2(X * 0.96 - 14.0, p.y - 2.6))));
    float far = X + uPass * 0.12;
    color = mix(color, vec3(0.3), step(p.y, -1.6 + sin(far * 0.21) * 1.3 + sin(far * 0.53) * 0.5));
    float near = X + uPass * 0.5;
    color = mix(color, vec3(0.09), step(p.y, -3.6 + sin(near * 0.33) * 0.9 + 0.35 * abs(sin(near * 2.1))));
    float post = X + uPass;
    float wire = abs(p.y - 3.4 + 1.1 * sin(fract(post / 34.0) * 3.14159));
    color = mix(color, vec3(0.0), 1.0 - edge(0.05, wire));
    float pole = abs(fract(post / 34.0) - 0.0) * 34.0;
    color = mix(color, vec3(0.0), 1.0 - edge(0.75, min(pole, 34.0 - pole)));`, { uPass: pass }, [x, 6.4, SIDE]);
  for (const x of [-34, -10.5, 13, 36.5]) group.add(view(x));
  const black = { lit: 0x353535, mid: 0x0b0b0b, shade: 0x000000, cut: [0.1, 0.5] };
  const trim = [];
  for (const x of [-34, -10.5, 13, 36.5]) trim.push([x, -0.8, SIDE + 0.3, 21.8, 0.6, 0.6], [x, 12.8, SIDE + 0.3, 21.8, 0.6, 0.6], [x - 10.8, -0.8, SIDE + 0.3, 0.6, 14, 0.6], [x + 10.8, -0.8, SIDE + 0.3, 0.6, 14, 0.6], [x, 9.6, SIDE + 0.3, 21, 0.22, 0.4]);
  group.add(boxes(trim, { lit: 0xd6d6d6, mid: 0x6a6a6a, shade: 0x1c1c1c, cut: [0.0, 0.45] }));
  group.add(boxes([[0, 15.4, SIDE + 1.4, 150, 0.2, 2.6], [0, 15.2, SIDE + 2.7, 150, 0.5, 0.2], [0, -3.2, SIDE + 0.6, 150, 0.35, 1]], black));
  // bancos em fila
  const seats = [];
  for (const x of [-44, -27, 29, 44]) seats.push([x, FLOOR, -11, 1.4, 14, 8.6, 0, x < 0 ? 0.07 : -0.07], [x + (x < 0 ? 3 : -3), FLOOR, -11, 6, 5.2, 8.6]);
  group.add(boxes(seats, { lit: 0x2f2f2f, mid: 0x050505, shade: 0x000000, cut: [0.25, 0.6], rimSize: 0.25 }));
  // alças penduradas, no balanço do trem
  const straps = [];
  const look = ink({ lit: 0xf0f0f0, mid: 0x8c8c8c, shade: 0x222222 });
  for (let i = 0; i < 9; i++) {
    const strap = new THREE.Group();
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.08), ink({ lit: 0x3a3a3a, mid: 0x111111, shade: 0x000000 }));
    band.position.y = -1.6;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.12, 8, 22), look);
    ring.position.y = -3.8;
    strap.add(band, ring);
    strap.position.set(-32 + i * 8, 17, -8.5);
    group.add(strap);
    straps.push(strap);
  }
  group.add(boxes([[0, 17, -8.5, 150, 0.35, 0.35]], black));
  let at = 0;
  const gobo = [2, 1, 0.12, 0];
  return {
    group, sun: [-6, 13, 9], rim: [0.45, 0.4, -0.8], sky: 0x000000, gobo, sound: 'train', rock: 1,
    update(dt, time) {
      at += dt * 26;
      pass.value = at;
      gobo[3] = -at * 0.9;
      straps.forEach((s, i) => { s.rotation.z = Math.sin(time * 2.3 + i * 0.5) * 0.07 + Math.sin(time * 5.1 + i) * 0.02; });
    },
  };
}
