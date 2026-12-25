// Composição das cenas: onde ficam tabuleiro, investigador, entidade, mesa e
// câmera para cada formato de tela. Só faz conta; quem move é o mundo.
import * as THREE from '../../vendor/three.module.min.js';
import { fitShot } from './camera.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TABLE_AT = 2.25; // distância do peito dele até a borda do tampo

export const isTall = (width, height) => width / height < 1.05;

// Tamanho da casa: tabuleiros pequenos ganham peças maiores.
export const cellSize = (cols, rows, deep = 8.6) => Math.min(1.2, 12.8 / cols, deep / rows);

// Contorno do tampo com o canto cortado na frente de quem está sentado.
function tableOutline({ left, right, back, front }, seat) {
  if (!seat) return [[left, back], [right, back], [right, front], [left, front]];
  const facing = [Math.sin(seat.turn), Math.cos(seat.turn)];
  const point = [seat.x + facing[0] * TABLE_AT, seat.z + facing[1] * TABLE_AT];
  if (Math.abs(seat.turn) < 0.05) return [[left, point[1]], [right, point[1]], [right, front], [left, front]];
  // onde a borda dele cruza o fundo e a lateral da mesa
  const along = [facing[1], -facing[0]];
  const toBack = point[0] + along[0] * ((back - point[1]) / along[1]);
  const toSide = point[1] + along[1] * ((right - point[0]) / along[0]);
  return [[left, back], [toBack, back], [right, toSide], [right, front], [left, front]];
}

const cornersOf = (w, d) => [V(-w / 2, 0.3, -d / 2), V(w / 2, 0.3, -d / 2), V(w / 2, 0, d / 2), V(-w / 2, 0, d / 2)];

// No celular em pé, tabuleiros largos deitam para a peça caber no dedo.
const turnedFor = (board, tall) => tall && board.cols > 9 && board.cols > board.rows * 1.15;

export function composePlay(board, width, height, hud) {
  const tall = isTall(width, height);
  const turned = turnedFor(board, tall);
  const cols = turned ? board.rows : board.cols;
  const rows = turned ? board.cols : board.rows;
  const cell = cellSize(cols, rows, tall ? 20 : 8.6);
  const w = cols * cell;
  const d = rows * cell;
  if (tall) {
    const beside = Math.max(w / 2 - 1.1, 4.3);
    const seat = { x: 0.2, z: -d / 2 - 6.1, turn: 0 };
    const table = tableOutline({ left: -w / 2 - 9, right: w / 2 + 9, front: d / 2 + 12 }, seat);
    const box = { left: 10, right: width - 10, top: height * (rows > 16 ? 0.11 : 0.27), bottom: height - hud.bottom - 8 };
    // tabuleiro estreito não puxa a câmera: a cabeça dos dois tem que caber em cima
    const shot = fitShot({ points: cornersOf(Math.max(w, 9.4), d), box, width, height, fov: 22, dir: V(0, 1.75, 1), stick: 'bottom' });
    return { cell, turned, seat, table, shot, tall, crow: V(-beside, 0, -d / 2 - 1.9), apple: V(beside, 0, -d / 2 - 1.9), her: { x: 2.4, z: seat.z - 1.6, y: -1.6 } }; // à direita da etiqueta do tempo
  }
  const seat = { x: w / 2 + 4.75, z: -d * 0.1 - 3.5, turn: -0.62 };
  const area = { left: -w / 2 - 7.5, right: w / 2 + 10.5, back: -d / 2 - 2.6, front: d / 2 + 9 };
  const box = { left: width * 0.04, right: width * 0.985, top: height * 0.025, bottom: height - hud.bottom };
  // quanto maior o tabuleiro, menos dele cabe na tela e mais alta fica a câmera
  const room = Math.min(1, Math.max(0, (30 - cols) / 20));
  const him = [V(seat.x - 1, 2.4 + 3.3 * room, seat.z + 0.8), V(seat.x - 1.2 + 1.7 * room, 2.6 + 1.6 * room, seat.z + 1)];
  const shot = fitShot({ points: [...cornersOf(w, d), ...him], box, width, height, fov: 19, dir: V(-0.1, 1.04 + Math.max(0, rows - 9) * 0.05, 1) });
  return {
    cell, turned, seat, table: tableOutline(area, seat), shot, tall,
    // em mesa larga o corvo sobe para o fundo, senão sai do quadro
    crow: cols >= 14 ? V(-w / 2 + 0.9, 0, -d / 2 - 1.35) : V(-w / 2 - 1.8, 0, -d / 2 + 0.4),
    apple: V(w / 2 + 2.6, 0, d / 2 - 1.1),
    her: { x: -w * 0.16, z: area.back - 1.1, y: -5.6 },
  };
}

// Duelo: ela se debruça do outro lado da mesa, quase em cima do tabuleiro.
const MASK = 9.6; // altura da testa dela, a partir dos pés
export function composeDuel(board, width, height, hud) {
  const tall = isTall(width, height);
  const turned = turnedFor(board, tall);
  const cols = turned ? board.rows : board.cols;
  const rows = turned ? board.cols : board.rows;
  const cell = cellSize(cols, rows, tall ? 14 : 9.4);
  const w = cols * cell;
  const d = rows * cell;
  // no celular deitado sobra pouca altura: ela se abaixa e o tabuleiro cresce
  const low = !tall && height < 520;
  const her = { x: 0, z: -d / 2 - (tall ? 4.2 : 3.5), y: tall ? -2.6 : low ? -6.1 : -4 };
  const area = { left: -w / 2 - 30, right: w / 2 + 30, back: her.z + 1.7, front: d / 2 + 9 };
  const forehead = V(0, MASK + her.y, her.z + 1);
  const box = tall
    ? { left: 10, right: width - 10, top: height * 0.03, bottom: height - hud.bottom - 8 }
    : { left: width * 0.1, right: width * 0.9, top: height * (low ? -0.17 : 0.02), bottom: height - hud.bottom - 6 };
  const shot = fitShot({ points: [...cornersOf(w, d), forehead], box, width, height, fov: 24, dir: V(0, tall ? 1.35 : low ? 1.6 : 1 + Math.max(0, rows - 8) * 0.13, 1), stick: tall ? 'bottom' : null });
  return { cell, turned, seat: null, table: tableOutline(area, null), shot, tall, low, crow: V(-w / 2 - 2, 0, -d / 2 + 0.6), apple: V(w / 2 + 1.9, 0, -d / 2 + 0.9), her };
}

// Abertura: ele escreve, o lugar aparece inteiro atrás dele.
export function composeTitle(width, height) {
  const tall = isTall(width, height);
  const seat = { x: 4.6, z: -4.4, turn: -0.86 };
  const table = tableOutline({ left: -14, right: 19, back: -6.4, front: 12 }, seat);
  // no celular, da cabeça ao caderno entre o título e a faixa de baixo
  const him = [V(4.2, 7.5, -4), V(1.2, 0, -1.2), V(5.6, 1, -2)];
  const shot = tall
    ? fitShot({ points: him, box: { left: width * 0.06, right: width * 0.98, top: height * 0.1, bottom: height * 0.46 }, width, height, fov: 26, dir: V(-0.3, 0.16, 1) })
    : { eye: V(-3.4, 3.7, 17.5), at: V(2.4, 2.9, -4), fov: 29, shift: new THREE.Vector2(0.2, 0.1) };
  return { seat, table, shot, tall, crow: V(-1.7, 0, -2.9), apple: V(0.4, 0, 0.4) };
}

// Close num ponto, visto de um ângulo. "turn" é para onde a pessoa está virada.
export function closeUp(point, turn, { far = 7.5, side = -0.75, up = 0.35, fov = 24, shift = new THREE.Vector2() } = {}) {
  const from = V(Math.sin(turn + side), 0, Math.cos(turn + side)).multiplyScalar(far).setY(up);
  return { eye: point.clone().add(from), at: point.clone(), fov, shift };
}

// Fim de fase: o rosto fica no pedaço de tela que a faixa preta não cobre.
export const besideSlab = (tall) => (tall ? new THREE.Vector2(0, 0.46) : new THREE.Vector2(0.36, 0));
