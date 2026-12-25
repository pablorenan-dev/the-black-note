// Torre do relógio: o mostrador visto por dentro, engrenagens e pêndulo.
import * as THREE from '../../../vendor/three.module.min.js';
import { ink, outline } from '../ink.js';
import { FLOOR, boxes, floor, painted, panel } from './kit.js';

function gear(radius, teeth, look, thick = 1.6) {
  const shape = new THREE.Shape();
  const steps = teeth * 4;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r = i % 4 < 2 ? radius : radius * 0.87;
    const p = [Math.cos(a) * r, Math.sin(a) * r];
    if (i) shape.lineTo(...p);
    else shape.moveTo(...p);
  }
  const spokes = Math.max(4, Math.round(radius / 1.8));
  for (let i = 0; i < spokes; i++) {
    const from = ((i + 0.13) / spokes) * Math.PI * 2;
    const to = ((i + 0.87) / spokes) * Math.PI * 2;
    const hole = new THREE.Path();
    hole.absarc(0, 0, radius * 0.7, from, to, false);
    hole.absarc(0, 0, radius * 0.3, to, from, true);
    hole.closePath();
    shape.holes.push(hole);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  const mesh = new THREE.Mesh(geometry, look);
  mesh.add(new THREE.Mesh(geometry, outline({ width: 1.2 })));
  return mesh;
}

export function tower() {
  const group = new THREE.Group();
  const clock = { value: 0 };
  group.add(floor({ lit: 0x343434, mid: 0x101010, shade: 0x000000 }));
  group.add(panel(220, 140, 0x070707, [0, 20, -46]));
  group.add(painted(64, 64, `
    float r = length(p);
    float a = atan(p.x, p.y);
    float glass = 1.0 - edge(28.0, r);
    color = mix(vec3(0.027), vec3(0.92), glass);
    float hour = abs(fract(a / 0.5236 + 0.5) - 0.5) * 0.5236 * r;
    float minute = abs(fract(a / 0.10472 + 0.5) - 0.5) * 0.10472 * r;
    float ink = (1.0 - edge(0.75, hour)) * edge(19.5, r) * (1.0 - edge(25.0, r));
    ink = max(ink, (1.0 - edge(0.14, minute)) * edge(25.8, r) * (1.0 - edge(27.2, r)));
    ink = max(ink, 1.0 - edge(0.22, abs(r - 18.4)));
    ink = max(ink, 1.0 - edge(0.16, abs(r - 25.6)));
    float frame = abs(fract(a / 1.5708 + 0.5) - 0.5) * 1.5708 * r;
    ink = max(ink, (1.0 - edge(0.12, frame)) * 0.55);
    float m = a + uClock * 0.10472;
    float h = a + uClock * 0.0087 + 1.2;
    float minuteHand = abs(sin(m)) * r;
    float hourHand = abs(sin(h)) * r;
    ink = max(ink, (1.0 - edge(0.55 - r * 0.012, minuteHand)) * step(0.0, cos(m)) * (1.0 - edge(23.5, r)));
    ink = max(ink, (1.0 - edge(0.95 - r * 0.02, hourHand)) * step(0.0, cos(h)) * (1.0 - edge(15.0, r)));
    ink = max(ink, 1.0 - edge(1.5, r));
    color = mix(color, vec3(0.0), clamp(ink, 0.0, 1.0) * glass);`, { uClock: clock }, [5, 13, -44]));
  const black = ink({ lit: 0x3c3c3c, mid: 0x0a0a0a, shade: 0x000000, cut: [0.2, 0.55], rimSize: 0.16 });
  const pale = ink({ lit: 0xdadada, mid: 0x7a7a7a, shade: 0x1a1a1a, cut: [0.1, 0.45] });
  const gears = [[9, 22, black, [-31, 14, -34], 1], [5.2, 13, pale, [-19.6, 6.6, -33], -22 / 13], [12, 30, black, [-37, -6, -31], -0.6], [6.4, 16, black, [36, 20, -34], 1.4], [9.6, 24, pale, [44, 6.5, -36], -0.93], [4, 10, black, [28, 10.6, -30], -2.2]].map(([radius, teeth, look, at, speed]) => {
    const g = gear(radius, teeth, look);
    g.position.set(...at);
    g.userData.speed = speed;
    group.add(g);
    return g;
  });
  group.add(boxes([[-24, FLOOR, -28, 2.2, 60, 2.2], [31, FLOOR, -28, 2.2, 60, 2.2], [3, 30, -28, 60, 2.2, 2.2], [-9, 23, -26, 34, 1.4, 1.4, 0, 0.62]], black));
  // pêndulo
  const pendulum = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.BoxGeometry(0.4, 34, 0.3), black);
  rod.position.y = -17;
  const bob = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.4, 0.8, 40).rotateX(Math.PI / 2), pale);
  bob.position.y = -34;
  pendulum.add(rod, bob);
  pendulum.position.set(-12, 34, -24);
  group.add(pendulum);
  const gobo = [3, 1, 0, 0];
  let shown = 0;
  return {
    group, sun: [-7, 15, 8], rim: [0.25, 0.5, -0.85], sky: 0x070707, gobo, sound: 'tower',
    update(dt, time) {
      // o ponteiro anda aos trancos, uma vez por segundo
      const whole = Math.floor(time);
      const step = Math.min(1, (time - whole) * 5);
      shown = whole + step * step * (3 - 2 * step);
      clock.value = shown;
      gobo[3] = -shown * 0.10472;
      for (const g of gears) g.rotation.z = shown * 0.09 * g.userData.speed;
      pendulum.rotation.z = Math.sin(time * Math.PI * 0.5) * 0.2;
    },
  };
}
