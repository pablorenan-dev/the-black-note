// O lugar dela: escuro completo, atravessado por fios vermelhos.
import * as THREE from '../../../vendor/three.module.min.js';
import { createRng } from '../../engine/rng.js';
import { RED } from '../ink.js';

export function voidSet() {
  const group = new THREE.Group();
  const random = createRng(5);
  const material = new THREE.MeshBasicMaterial({ color: RED });
  const thin = new THREE.CylinderGeometry(0.035, 0.035, 1, 5);
  const threads = [];
  for (let i = 0; i < 34; i++) {
    const a = new THREE.Vector3((random() - 0.5) * 90, 34 + random() * 10, -14 - random() * 34);
    const b = new THREE.Vector3((random() - 0.5) * 80, -10, -12 - random() * 40);
    if (random() < 0.4) b.set(random() < 0.5 ? -50 : 50, random() * 26, b.z);
    const thread = new THREE.Mesh(thin, material);
    thread.position.lerpVectors(a, b, 0.5);
    thread.scale.y = a.distanceTo(b);
    thread.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    group.add(thread);
    threads.push({ thread, x: thread.position.x, phase: random() * 9 });
  }
  return {
    group, sun: [-8, 13, 10], rim: [0.5, 0.5, -0.7], sky: 0x000000, gobo: [0, 0, 0, 0], sound: 'void',
    update(dt, time) { for (const t of threads) t.thread.position.x = t.x + Math.sin(time * 0.6 + t.phase) * 0.12; },
    // com ela furiosa os fios dela tremem e escurecem contra o fundo vermelho
    stir(heat, time) {
      material.color.set(RED).multiplyScalar(1 - heat);
      if (heat > 0.05) for (const t of threads) t.thread.position.x += Math.sin(time * 52 + t.phase * 7) * 0.05 * heat;
    },
  };
}
