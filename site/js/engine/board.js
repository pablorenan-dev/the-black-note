// Tabuleiros: formato, vizinhança e total de ameaças. Cada fase registra o seu,
// e o resto do motor só conhece o identificador.
const boards = new Map();

// shape: linhas de texto em que '#' é casa e qualquer outra coisa é vazio.
// reach: 'ring' conta as oito casas em volta; 'cross' conta duas casas para
// cada lado, em linha reta.
export function defineBoard({ id, cols, rows, shape = null, threats, reach = 'ring' }) {
  const map = shape ?? Array.from({ length: rows }, () => '#'.repeat(cols));
  const height = map.length;
  const width = Math.max(...map.map((line) => line.length));
  const size = width * height;
  const solid = new Uint8Array(size);
  const cells = [];
  map.forEach((line, r) => [...line].forEach((mark, c) => {
    if (mark !== '#') return;
    solid[r * width + c] = 1;
    cells.push(r * width + c);
  }));
  const steps = REACH[reach];
  const neighbors = Array.from({ length: size }, (_, i) => (solid[i] ? touching(i, width, height, solid, steps) : []));
  const board = { id, cols: width, rows: height, size, solid, cells, neighbors, overlaps: overlapsOf(neighbors), threats, safe: cells.length - threats, reach };
  boards.set(id, board);
  return board;
}

export function getBoard(id) {
  const board = boards.get(id);
  if (!board) throw new Error(`tabuleiro desconhecido: ${id}`);
  return board;
}

const REACH = {
  ring: [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]],
  cross: [[-2, 0], [-1, 0], [1, 0], [2, 0], [0, -2], [0, -1], [0, 1], [0, 2]],
};

function touching(index, cols, rows, solid, steps) {
  const col = index % cols;
  const row = Math.floor(index / cols);
  const list = [];
  for (const [dr, dc] of steps) {
    const r = row + dr;
    const c = col + dc;
    if (r >= 0 && r < rows && c >= 0 && c < cols && solid[r * cols + c]) list.push(r * cols + c);
  }
  return list.sort((a, b) => a - b);
}

// overlaps[i]: casas cujos números falam de alguma casa em comum com i.
function overlapsOf(neighbors) {
  return neighbors.map((list, i) => {
    const found = new Set();
    for (const n of list) for (const other of neighbors[n]) if (other !== i) found.add(other);
    return [...found];
  });
}

// Partidas livres, com as medidas clássicas.
export const DIFFICULTIES = {
  iniciante: { id: 'iniciante', name: 'Iniciante', cols: 9, rows: 9, threats: 10 },
  investigador: { id: 'investigador', name: 'Investigador', cols: 16, rows: 16, threats: 40 },
  mestre: { id: 'mestre', name: 'Mestre', cols: 30, rows: 16, threats: 99 },
};
Object.values(DIFFICULTIES).forEach(defineBoard);
