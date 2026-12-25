// Posicionamento das ameaças e contagem dos números.

// Sorteia as posições deixando livre a primeira casa e todas as vizinhas dela:
// o primeiro clique nunca perde e sempre abre uma região.
export function placeMines(board, threats, first, random) {
  const forbidden = new Set(first === null ? [] : [first, ...board.neighbors[first]]);
  const pool = board.cells.filter((i) => !forbidden.has(i));
  const mines = new Uint8Array(board.size);
  for (let k = 0; k < threats; k++) {
    const pick = k + Math.floor(random() * (pool.length - k));
    [pool[k], pool[pick]] = [pool[pick], pool[k]];
    mines[pool[k]] = 1;
  }
  return mines;
}

export function countAdjacent(board, mines) {
  const counts = new Uint8Array(board.size);
  for (const i of board.cells) {
    let total = 0;
    for (const n of board.neighbors[i]) total += mines[n];
    counts[i] = total;
  }
  return counts;
}
