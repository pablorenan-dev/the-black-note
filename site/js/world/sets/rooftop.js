// Telhado na chuva: lua enorme, prédios em camadas, antenas e poças.
import * as THREE from '../../../vendor/three.module.min.js';
import { createRng } from '../../engine/rng.js';
import { FLOOR, boxes, disc, floor, painted, panel, streaks } from './kit.js';

export function rooftop() {
  const group = new THREE.Group();
  const random = createRng(21);
  group.add(panel(300, 160, 0x2e2e2e, [0, 20, -90]));
  group.add(disc(23, 0xf2f2f2, [16, 15, -88], 96));
  // prédios em três distâncias, cada uma mais escura
  [[-80, 0x232323, 26, 10], [-60, 0x141414, 20, 4], [-42, 0x000000, 15, -4]].forEach(([z, color, tall, low], layer) => {
    const list = [];
    const windows = [];
    for (let x = -95 + layer * 3; x < 95; ) {
      const w = 6 + random() * 9;
      const h = low + random() * tall * (Math.abs(x - 16) < 26 ? 0.45 : 1) + 18;
      list.push([x + w / 2, -34, z, w * 0.96, h, 6]);
      if (random() < 0.4) list.push([x + w * 0.5, -34 + h, z, 0.25, 3 + random() * 5, 0.25]);
      for (let k = 0; k < w * 1.6; k++) windows.push([x + 0.8 + random() * (w - 1.6), -34 + h - 1.5 - random() * h * 0.6, z + 3.1, 0.55, 0.9, 0.05]);
      x += w;
    }
    group.add(boxes(list, new THREE.MeshBasicMaterial({ color })));
    group.add(boxes(windows, new THREE.MeshBasicMaterial({ color: layer === 2 ? 0xffffff : 0x8f8f8f })));
  });
  // o terraço
  const time = { value: 0 };
  const wet = painted(150, 70, `
    color = vec3(0.045);
    vec2 cell = floor(p / 5.0);
    vec2 q = fract(p / 5.0) - 0.5;
    float seed = hash(cell.x * 7.3 + cell.y * 31.7);
    float t = fract(uTime * 0.55 + seed);
    q -= (vec2(hash(seed * 9.0 + floor(uTime * 0.55 + seed)), hash(seed * 5.0 + floor(uTime * 0.55 + seed))) - 0.5) * 0.5;
    float ring = abs(length(q) - t * 0.3);
    color = mix(color, vec3(0.42), (1.0 - edge(0.009, ring)) * step(t, 0.86));`, { uTime: time }, [0, FLOOR, 0]);
  wet.rotation.x = -Math.PI / 2;
  group.add(wet);
  group.add(floor({ lit: 0x000000, mid: 0x000000, shade: 0x000000 }, 400, FLOOR - 30));
  const black = { lit: 0x202020, mid: 0x000000, shade: 0x000000, rimSize: 0.2 };
  group.add(boxes([[0, FLOOR, -27, 150, 6.4, 1.6], [0, FLOOR + 6.4, -27, 150, 0.7, 2.6]], { lit: 0x4c4c4c, mid: 0x131313, shade: 0x000000, cut: [0.1, 0.5] }));
  // antenas e caixa d'água
  const mast = [[-22, FLOOR, -24, 0.35, 34, 0.35]];
  for (let i = 0; i < 6; i++) mast.push([-22, FLOOR + 17 + i * 2.6, -24, 9 - i * 1.1, 0.2, 0.2]);
  group.add(boxes(mast, black));
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(5.4, 5.4, 9, 26), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  tank.position.set(-39, 11, -30);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 4, 26), new THREE.MeshBasicMaterial({ color: 0x050505 }));
  roof.position.set(-39, 17.4, -30);
  group.add(tank, roof, boxes([[-42, FLOOR, -28, 0.6, 15, 0.6], [-36, FLOOR, -28, 0.6, 15, 0.6], [-42, FLOOR, -33, 0.6, 15, 0.6], [-36, FLOOR, -33, 0.6, 15, 0.6]], { lit: 0x000000, mid: 0x000000, shade: 0x000000 }));
  const rain = [streaks({ count: 420, area: [70, 60, 46], length: 2.6, width: 0.045, speed: 58, slant: 0.16, opacity: 0.42 }), streaks({ count: 90, area: [34, 34, 14], length: 1.8, width: 0.035, speed: 46, slant: 0.16, opacity: 0.3 })];
  rain[0].position.set(0, 14, -26);
  rain[1].position.set(0, 9, 4);
  group.add(...rain);
  return { group, sun: [-8, 14, 9], rim: [0.35, 0.55, -0.8], sky: 0x2e2e2e, gobo: [0, 0, 0, 0], sound: 'rain', update(dt, t) { time.value = t; rain.forEach((r) => r.userData.tick(t)); } };
}
