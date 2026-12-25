// Regras do campo minado. Tudo aqui é função pura: recebe um estado, devolve
// outro. As ameaças são definidas uma única vez, em startGame, e nunca mudam.
import { getBoard } from './board.js';
import { countAdjacent } from './mines.js';

export const CLOSED = 0;
export const OPEN = 1;
export const MARKED = 2;
export const VOID = 3; // fora do formato do tabuleiro

export function newGame(boardId) {
  const board = getBoard(boardId);
  return {
    board: boardId,
    status: 'idle', // idle | playing | won | lost
    cause: null, // quando perde: 'threat' | 'time'
    mines: null,
    counts: null,
    veil: null, // casas cujo número o corvo levou
    cells: Uint8Array.from(board.solid, (s) => (s ? CLOSED : VOID)),
    proofs: {}, // casa -> 'threat' | 'safe', só o que foi demonstrado
    exploded: [],
    last: null, // o que mudou na última jogada (guia animações e falas)
    turn: 0,
  };
}

const boardOf = (state) => getBoard(state.board);
export const isOver = (state) => state.status === 'won' || state.status === 'lost';

function commit(state, changes, last) {
  return { ...state, ...changes, last, turn: state.turn + 1 };
}

// Primeiro clique: fixa as ameaças e abre a região inicial.
export function startGame(state, first, mines, veil = null) {
  if (state.status !== 'idle') return state;
  const counts = countAdjacent(boardOf(state), mines);
  const ready = { ...state, mines, counts, veil, status: 'playing' };
  return openMany(ready, [first], first, 'start');
}

// "spare": há um fio extra para gastar se houver ameaça aqui (ver openMany).
export function openCell(state, index, spare = false) {
  if (state.status !== 'playing' || state.cells[index] !== CLOSED) return state;
  return openMany(state, [index], index, 'open', { spare });
}

// Número que o jogador pode ler: aberto, diferente de zero e não roubado.
export const isClue = (state, index) => state.cells[index] === OPEN && state.counts[index] > 0 && !state.veil?.[index];

// Abre todos os vizinhos fechados quando as marcações ao redor batem com o
// número. Uma marcação errada aqui custa a partida, como na regra clássica.
export function openAround(state, index, spare = false) {
  if (!canOpenAround(state, index)) return state;
  const targets = boardOf(state).neighbors[index].filter((n) => state.cells[n] === CLOSED);
  return openMany(state, targets, index, 'around', { spare });
}

export function canOpenAround(state, index) {
  if (state.status !== 'playing' || !isClue(state, index)) return false;
  const around = boardOf(state).neighbors[index];
  const marks = around.filter((n) => state.cells[n] === MARKED).length;
  return marks === state.counts[index] && around.some((n) => state.cells[n] === CLOSED);
}

export function toggleMark(state, index) {
  const cell = state.cells[index];
  if (isOver(state) || cell === OPEN || cell === VOID) return state;
  if (state.proofs[index] === 'threat') return state; // marca comprovada não sai
  const cells = state.cells.slice();
  const marking = cell === CLOSED;
  cells[index] = marking ? MARKED : CLOSED;
  return commit(state, { cells }, { type: marking ? 'mark' : 'unmark', origin: index, cells: [] });
}

// Aplica tudo o que uma prova demonstrou, de uma vez: ameaças viram marcas
// definitivas, casas seguras se abrem. facts: [[casa, 'threat' | 'safe'], ...]
export function applyProof(state, origin, facts) {
  if (state.status !== 'playing') return state;
  const cells = state.cells.slice();
  const proofs = { ...state.proofs };
  const marked = [];
  const safe = [];
  for (const [i, claim] of facts) {
    if (cells[i] === OPEN) continue;
    proofs[i] = claim;
    cells[i] = claim === 'threat' ? MARKED : CLOSED;
    (claim === 'threat' ? marked : safe).push(i);
  }
  return openMany({ ...state, cells, proofs }, safe, origin, 'prove', { marked });
}

// Fases com hora marcada: o tempo acabou.
export function expire(state) {
  if (state.status !== 'playing') return state;
  return commit(state, { status: 'lost', cause: 'time' }, { type: 'time', origin: null, cells: [] });
}

// "hit" são as ameaças tocadas. Sem fio extra, a partida acaba; com ele, elas
// ficam à mostra, como marcas definitivas, e o jogo segue.
function openMany(state, targets, origin, type, { spare = false, marked = [] } = {}) {
  const board = boardOf(state);
  const hit = targets.filter((i) => state.mines[i]);
  const { cells, opened } = flood(board, state.counts, state.cells, targets.filter((i) => !state.mines[i]));
  const last = { type, origin, cells: opened, marked, hit };
  if (hit.length && !spare) return commit(state, { cells, exploded: hit, status: 'lost', cause: 'threat' }, last);
  const proofs = hit.length ? { ...state.proofs } : state.proofs;
  for (const i of hit) {
    cells[i] = MARKED;
    proofs[i] = 'threat';
  }
  if (countOpen(cells) === board.safe) {
    for (const i of board.cells) if (state.mines[i]) cells[i] = MARKED;
    return commit(state, { cells, proofs, status: 'won' }, last);
  }
  return commit(state, { cells, proofs }, last);
}

// Busca em largura: casas sem ameaças por perto (0) abrem as vizinhas. Cada
// item de "opened" guarda a distância até o clique, usada na onda da animação.
export function flood(board, counts, before, starts) {
  const cells = before.slice();
  const opened = [];
  let wave = starts.filter((i) => cells[i] === CLOSED);
  for (const i of wave) cells[i] = OPEN;
  for (let step = 0; wave.length; step++) {
    const next = [];
    for (const i of wave) {
      opened.push([i, step]);
      if (counts[i] !== 0) continue;
      for (const n of board.neighbors[i]) {
        if (cells[n] === CLOSED) {
          cells[n] = OPEN;
          next.push(n);
        }
      }
    }
    wave = next;
  }
  return { cells, opened };
}

function countOpen(cells) {
  let total = 0;
  for (const c of cells) if (c === OPEN) total++;
  return total;
}

// ---- Leituras derivadas: nada disso fica guardado no estado ----

export function summarize(state) {
  const { threats, safe } = boardOf(state);
  let open = 0;
  let marks = 0;
  for (const c of state.cells) {
    if (c === OPEN) open++;
    else if (c === MARKED) marks++;
  }
  return { open, marks, safe, threats, remaining: threats - marks, progress: open / safe };
}

// Tudo o que o jogador consegue ver, e nada além disso. O analisador de
// deduções só recebe este objeto, então não tem como consultar as ameaças.
//   numbers[i]  -1 fechada; 0 aberta sem informação (vazia, roubada ou fora do
//               formato); 1 a 8 pista
export function visibleView(state) {
  const numbers = new Int8Array(state.cells.length).fill(-1);
  const proven = new Uint8Array(state.cells.length);
  for (let i = 0; i < state.cells.length; i++) {
    const cell = state.cells[i];
    if (cell === VOID) numbers[i] = 0;
    else if (cell === OPEN) numbers[i] = isClue(state, i) ? state.counts[i] : 0;
    else if (state.proofs[i] === 'threat') proven[i] = 1;
  }
  return { board: state.board, threats: boardOf(state).threats, numbers, proven };
}
