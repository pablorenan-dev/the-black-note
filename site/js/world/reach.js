// Contorno das casas que um número conta. Na torre a conta é em cruz, e é isto que
// mostra a cruz na mesa: sai do número e se abre até a última casa.
import * as THREE from '../../vendor/three.module.min.js';
import { RED } from './ink.js';
import { ease } from './tween.js';

const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const MOST = 40; // nove casas soltas têm 36 lados
const WIDTH = 0.085; // grossura do traço, em casas

// Os lados de fora de um grupo de casas, medidos a partir da primeira delas.
export function bordersOf(spots) {
  const [[col, row]] = spots;
  const inside = new Set(spots.map(String));
  return spots.flatMap(([c, r]) => SIDES
    .filter(([x, y]) => !inside.has(String([c + x, r + y])))
    .map(([x, y]) => ({ x: c - col + x / 2, y: r - row + y / 2, flat: y !== 0 })));
}

export function createReach({ tweens }) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: RED, depthTest: false }), MOST);
  mesh.frustumCulled = mesh.visible = false;
  mesh.renderOrder = 4;
  const bar = new THREE.Object3D();
  let turn = 0; // só o último contorno pedido continua crescendo

  function draw(borders, at, cell, t) {
    const [long, thin] = [cell * (1 + WIDTH) * t, cell * WIDTH];
    borders.forEach(({ x, y, flat }, k) => {
      bar.position.set(at.x + x * cell * t, at.y, at.z + y * cell * t);
      bar.scale.set(flat ? long : thin, 0.02, flat ? thin : long);
      bar.updateMatrix();
      mesh.setMatrixAt(k, bar.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }

  return {
    mesh,
    show(spots, { at, cell, from = 0, time = 0.16 }) {
      const mine = ++turn;
      const borders = bordersOf(spots);
      mesh.count = borders.length;
      mesh.visible = true;
      tweens.run({ from, to: 1, time, curve: ease.out, step: (t) => { if (turn === mine) draw(borders, at, cell, Math.max(t, 0.02)); } });
    },
    hide() {
      turn++;
      mesh.visible = false;
    },
  };
}
