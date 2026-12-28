// A teia: cada vez que a sorte de quem joga dobra, mais um fio prende a Átropos. Eles
// descem do alto da tela até o corpo dela e acompanham cada puxão. Quando a
// sequência quebra, ela corta todos de uma vez.
import * as THREE from '../../vendor/three.module.min.js';
import { createThread } from './thread.js';

// Onde cada fio pega e de que altura vem, em graus, à esquerda e à direita. Os dois
// lados sobem: nenhum fio passa por cima do tabuleiro.
const TIES = [
  ['elbowLeft', 58, 21], ['wristRight', 26, 63], ['chest', 9, 14], ['elbowRight', 19, 52], ['neck', 33, 38], ['blades', 11, 70],
  ['wristLeft', 66, 12], ['brow', 24, 17], ['chest', 41, 7], ['left', 48, 29], ['right', 14, 44], ['neck', 6, 56],
];
const REACH = 34; // meia largura: passa da borda até em tela muito larga
const FAR = 0.05; // grossura do fio com a câmera na mesa
const NEAR = 0.03; // e de perto, onde o mesmo fio pareceria uma corda

export function createWeb({ tweens, tiePoint, camera }) {
  const group = new THREE.Group();
  let ties = [];
  let loose = [];
  let radius = FAR;

  // Direção de cada ponta no plano da tela, para a teia ser a mesma de qualquer ângulo.
  function ends(at, left, right) {
    const across = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const over = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const reach = (degrees, side) => at.clone().addScaledVector(across, side * Math.cos(THREE.MathUtils.degToRad(degrees)) * REACH).addScaledVector(over, Math.sin(THREE.MathUtils.degToRad(degrees)) * REACH);
    return [reach(left, -1), reach(right, 1)];
  }

  function tie(k, instant) {
    const [name, left, right] = TIES[k];
    const at = tiePoint(name);
    const [a, b] = ends(at, left, right);
    // vem ora de um lado, ora do outro
    const thread = createThread(tweens, k % 2 ? b : a, k % 2 ? a : b, { slack: 0, radius, time: instant ? 0 : 0.26 });
    thread.pinTo(at);
    group.add(thread.mesh);
    ties.push({ name, thread, a, b });
  }

  // Deixa a teia com esta quantidade de fios. Um fio novo faz os outros vibrarem.
  function hold(count, { instant = false, close = false } = {}) {
    radius = close ? NEAR : FAR;
    const wanted = Math.min(count, TIES.length);
    if (wanted <= ties.length) return;
    if (!instant) ties.forEach(({ thread }) => thread.pluck(0.16));
    while (ties.length < wanted) tie(ties.length, instant);
  }

  // Cada fio vira duas pontas soltas, que despencam da borda da tela.
  function cut() {
    const falling = ties.flatMap(({ thread, name, a, b }) => {
      thread.dispose();
      const at = tiePoint(name);
      return [[a, -1], [b, 1]].map(([end, way]) => {
        const half = createThread(tweens, end, at, { slack: 0, radius, time: 0 });
        half.swing(at, way);
        group.add(half.mesh);
        return half;
      });
    });
    ties = [];
    loose.push(...falling);
    const gone = (half) => { half.dispose(); loose = loose.filter((other) => other !== half); };
    tweens.run({ time: 0.95, step() {}, done: () => falling.forEach((half) => half.drop(() => gone(half))) });
  }

  function clear() {
    [...ties.map((t) => t.thread), ...loose].forEach((thread) => thread.dispose());
    ties = [];
    loose = [];
  }

  // Refaz as pontas quando a câmera muda de lugar (outra janela, outra cena).
  function refit() {
    const count = ties.length;
    ties.forEach(({ thread }) => thread.dispose());
    ties = [];
    hold(count, { instant: true, close: radius === NEAR });
  }

  return {
    group, hold, cut, clear, refit,
    update: () => ties.forEach(({ thread, name }) => thread.pinTo(tiePoint(name))),
    strain: (amount) => ties.forEach(({ thread }) => thread.pluck(amount)),
    size: () => ties.length,
  };
}
