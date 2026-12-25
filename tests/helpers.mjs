import { DIFFICULTIES, defineBoard, getBoard } from '../site/js/engine/board.js';
import { newGame, startGame, OPEN, CLOSED, MARKED, VOID } from '../site/js/engine/game.js';
import { createRng } from '../site/js/engine/rng.js';

export { OPEN, CLOSED, MARKED, VOID, DIFFICULTIES, defineBoard, getBoard, newGame, startGame, createRng };

// Tabuleiro retangular de teste, com quantas ameaças for preciso.
export const plain = (cols, rows, threats) => defineBoard({ id: `teste:${cols}x${rows}:${threats}`, cols, rows, threats });

// Tabuleiro sob medida: 'x' é ameaça, '.' é segura, espaço fica fora do formato.
export function customGame(rows, first, options = {}) {
  const cols = rows[0].length;
  const mines = Uint8Array.from(rows.join(''), (ch) => (ch === 'x' ? 1 : 0));
  const id = `molde:${rows.join('/')}:${options.reach ?? 'ring'}`;
  defineBoard({ id, shape: rows.map((line) => line.replace(/[x.]/g, '#')), threats: mines.reduce((a, b) => a + b, 0), reach: options.reach });
  const base = newGame(id);
  return first === undefined ? { base, mines, cols } : startGame(base, first, mines, options.veil ?? null);
}

// Todas as distribuições de ameaças coerentes com o que está visível (força bruta).
export function bruteForce(view, { total = view.threats, sources = null } = {}) {
  const board = getBoard(view.board);
  const closed = board.cells.filter((i) => view.numbers[i] < 0);
  const checks = (sources ?? board.cells.filter((i) => view.numbers[i] > 0)).map((i) => ({ n: view.numbers[i], around: board.neighbors[i] }));
  const solutions = [];
  for (let bits = 0; bits < 2 ** closed.length; bits++) {
    const mine = new Uint8Array(board.size);
    let k = 0;
    for (let b = 0; b < closed.length; b++) if (bits & (1 << b)) { mine[closed[b]] = 1; k++; }
    if (total !== null && k !== total) continue;
    if (closed.some((i) => view.proven[i] && !mine[i])) continue;
    if (checks.every(({ n, around }) => around.reduce((s, c) => s + mine[c], 0) === n)) solutions.push(mine);
  }
  return { closed, solutions };
}
