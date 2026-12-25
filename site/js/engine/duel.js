// Duelo: a regra vira do avesso. Os dois lados caçam ameaças no mesmo
// tabuleiro. Quem acerta fica com ela e joga de novo; quem erra abre a casa,
// revela o número para os dois e passa a vez. Vence quem ficar com a maioria.
import { getBoard } from './board.js';
import { CLOSED, OPEN, VOID, flood } from './game.js';
import { countAdjacent } from './mines.js';
import { SAFE, THREAT, UNKNOWN, analyze, constraintOf, createKnowledge, propagate } from './solver.js';

export const TAKEN = 4;
const HINTS = 3;

export function newDuel(boardId, mines, first, starter = 'you') {
  const board = getBoard(boardId);
  const counts = countAdjacent(board, mines);
  const blank = Uint8Array.from(board.solid, (s) => (s ? CLOSED : VOID));
  const { cells, opened } = flood(board, counts, blank, [first]);
  return {
    kind: 'duel', board: boardId, mines, counts, cells,
    owner: new Uint8Array(board.size), // 1 você, 2 ela
    turn: starter, status: 'playing', score: { you: 0, her: 0 }, misses: { you: 0, her: 0 },
    goal: Math.floor(board.threats / 2) + 1,
    last: { by: null, origin: first, hit: false, cells: opened }, move: 0,
    chain: 0, // acertos seguidos de quem está com a vez
    log: [], // cada jogada: { by, hit, odds }. Ver rally.js
    hints: HINTS, hint: null,
  };
}

// odds: a chance que a casa tinha, para quem quiser contar a sorte depois.
export function strike(state, index, odds = null) {
  if (state.status !== 'playing' || state.cells[index] !== CLOSED) return state;
  const by = state.turn;
  const hit = Boolean(state.mines[index]);
  const base = { ...state, move: state.move + 1, chain: 0, hint: null, log: [...state.log, { by, hit, odds }] };
  if (hit) {
    const cells = state.cells.slice();
    const owner = state.owner.slice();
    cells[index] = TAKEN;
    owner[index] = by === 'you' ? 1 : 2;
    const score = { ...state.score, [by]: state.score[by] + 1 };
    const over = score[by] >= state.goal;
    return { ...base, cells, owner, score, chain: state.chain + 1, status: over ? (by === 'you' ? 'won' : 'lost') : 'playing', last: { by, origin: index, hit: true, cells: [] } };
  }
  const { cells, opened } = flood(getBoard(state.board), state.counts, state.cells, [index]);
  return { ...base, cells, misses: { ...state.misses, [by]: state.misses[by] + 1 }, turn: by === 'you' ? 'her' : 'you', last: { by, origin: index, hit: false, cells: opened } };
}

// O que os dois lados enxergam: números abertos e ameaças já capturadas.
export function duelView(state) {
  const numbers = new Int8Array(state.cells.length).fill(-1);
  const proven = new Uint8Array(state.cells.length);
  state.cells.forEach((cell, i) => {
    if (cell === VOID) numbers[i] = 0;
    else if (cell === OPEN) numbers[i] = state.counts[i];
    else if (cell === TAKEN) proven[i] = 1;
  });
  return { board: state.board, threats: getBoard(state.board).threats, numbers, proven };
}

// Quanto a casa prometia ser ameaça pelo que estava à vista: 1 dava para saber.
export function oddsOf(state, index) {
  const { known, chance } = analyze(duelView(state));
  if (known[index] === THREAT) return 1;
  if (known[index] === SAFE) return 0;
  const { threats, cells } = getBoard(state.board);
  const left = threats - state.score.you - state.score.her;
  return chance(index) ?? left / cells.filter((i) => state.cells[i] === CLOSED).length;
}

// Ameaças que ela consegue demonstrar com a profundidade que tem.
//   1 um número por vez; 2 compara números vizinhos; 3 raciocínio completo
export function certainThreats(view, depth) {
  const board = getBoard(view.board);
  const known = createKnowledge(view);
  if (depth >= 3) return pick(analyze(view).known, view);
  if (depth === 2) {
    propagate(board, view.numbers, known);
    return pick(known, view);
  }
  const found = new Set();
  view.numbers.forEach((n, i) => {
    if (n <= 0) return;
    const { cells, need } = constraintOf(board, view.numbers, known, i);
    if (need > 0 && need === cells.length) cells.forEach((c) => found.add(c));
  });
  return [...found];
}

const pick = (known, view) => [...known.keys()].filter((i) => known[i] === THREAT && !view.proven[i]);

// Jogada dela. Só recebe a visão pública, então não tem como trapacear.
// "attention" é a chance de reparar em cada ameaça que saberia demonstrar;
// "whim", o quanto ela palpita por capricho em vez de pela chance; "most",
// quantas pega de uma vez antes de espiar uma casa qualquer e devolver a vez.
export function chooseStrike(view, { depth, attention, whim = 0.5 - depth * 0.12, most = Infinity }, random, chain = 0) {
  const sated = chain >= most;
  const certain = sated ? [] : certainThreats(view, depth).filter(() => random() < attention);
  if (certain.length) return { index: certain[Math.floor(random() * certain.length)], sure: true };
  const { known, chance } = analyze(view);
  const options = getBoard(view.board).cells.filter((i) => view.numbers[i] < 0 && !view.proven[i] && known[i] !== SAFE);
  const rated = options.map((i) => {
    const p = chance(i) ?? 0.2;
    if (sated) return { index: i, score: (known[i] === THREAT ? -2 : -p) + random() * 0.05 };
    // o que ela saberia e não viu conta como um palpite comum
    return { index: i, score: (known[i] === THREAT ? 0.45 : p) + random() * whim };
  }).sort((a, b) => b.score - a.score);
  return { index: rated[0].index, sure: false };
}

// Abertura do primeiro duelo. Sorteia mesas até achar uma em que ela pega uma
// ameaça à vista, erra a seguinte e passa a vez com outras duas já entregues
// pelos números. Tudo decidido antes da primeira jogada; depois nada muda.
export function findOpening(deal, random) {
  let state = null;
  for (let k = 0; k < 900; k++) {
    state = deal();
    const sure = certainThreats(duelView(state), 1);
    if (sure.length < 3 || sure.length > 5) continue;
    const slip = findSlip(strike(state, sure[0]), random);
    if (slip !== null) return { state, script: [sure[0], slip] };
  }
  return { state, script: [] };
}

// Um palpite errado que parece honesto: encostado nos números, sem prova contra.
function findSlip(state, random) {
  const { neighbors, cells } = getBoard(state.board);
  const view = duelView(state);
  const { known } = analyze(view);
  const near = cells.filter((i) => state.cells[i] === CLOSED && !state.mines[i] && state.counts[i] > 0 && known[i] === UNKNOWN && neighbors[i].some((n) => state.cells[n] === OPEN));
  const good = near.filter((i) => certainThreats(duelView(strike(state, i)), 1).length >= 2);
  return good.length ? good[Math.floor(random() * good.length)] : null;
}
