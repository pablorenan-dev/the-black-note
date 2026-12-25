// Analisador do tabuleiro visível: o que é certamente seguro, o que é
// certamente ameaça e qual a chance de cada casa. Só recebe a "visão" do
// jogador (ver visibleView em game.js).
import { getBoard } from './board.js';
import { solveComponent, splitComponents } from './frontier.js';

export const UNKNOWN = 0;
export const THREAT = 1;
export const SAFE = -1;

export function createKnowledge(view) {
  const known = new Int8Array(view.numbers.length);
  for (let i = 0; i < known.length; i++) {
    if (view.numbers[i] >= 0) known[i] = SAFE;
    else if (view.proven[i]) known[i] = THREAT;
  }
  return known;
}

// Restrição que um número aberto impõe às casas ainda desconhecidas.
export function constraintOf(board, numbers, known, index) {
  let need = numbers[index];
  const cells = [];
  for (const n of board.neighbors[index]) {
    if (known[n] === THREAT) need--;
    else if (known[n] === UNKNOWN) cells.push(n);
  }
  return { source: index, cells, need };
}

export function activeConstraints(board, numbers, known) {
  const list = [];
  for (let i = 0; i < numbers.length; i++) {
    if (numbers[i] <= 0) continue;
    const constraint = constraintOf(board, numbers, known, i);
    if (constraint.cells.length) list.push(constraint);
  }
  return list;
}

// Regra 1: um número já satisfeito libera o resto; um número com tantas casas
// quanto ameaças faltando condena todas.
function applySingles(constraints, known) {
  let changed = false;
  for (const { cells, need } of constraints) {
    if (need !== 0 && need !== cells.length) continue;
    const value = need === 0 ? SAFE : THREAT;
    for (const cell of cells) {
      if (known[cell] === UNKNOWN) {
        known[cell] = value;
        changed = true;
      }
    }
  }
  return changed;
}

// O que sai contando um número de cada vez, quantas vezes for preciso, sem
// nunca juntar dois. Altera "known" e diz se achou algo.
export function settleSingles(board, numbers, known) {
  let changed = false;
  while (applySingles(activeConstraints(board, numbers, known), known)) changed = true;
  return changed;
}

// O mesmo, a partir da visão do jogador: tudo o que é óbvio na mesa. "told" são
// respostas que o corvo já entregou: { casa: THREAT | SAFE }.
export function countAlone(view, told = {}) {
  const known = createKnowledge(view);
  for (const [cell, value] of Object.entries(told)) if (known[cell] === UNKNOWN) known[cell] = value;
  settleSingles(getBoard(view.board), view.numbers, known);
  return known;
}

// Regra 2: compara dois números que dividem casas. Se a diferença entre eles
// só cabe na parte exclusiva do primeiro, essa parte é toda ameaça e a parte
// exclusiva do segundo é toda segura.
function applyPairs(board, constraints, known) {
  const bySource = new Map(constraints.map((c) => [c.source, c]));
  const stamp = new Int32Array(known.length).fill(-1);
  let changed = false;
  for (const a of constraints) {
    for (const cell of a.cells) stamp[cell] = a.source;
    for (const source of board.overlaps[a.source]) {
      const b = bySource.get(source);
      if (!b) continue;
      const onlyB = b.cells.filter((cell) => stamp[cell] !== a.source);
      const shared = b.cells.length - onlyB.length;
      if (shared === 0 || a.need - b.need !== a.cells.length - shared) continue;
      const inB = new Set(b.cells);
      for (const cell of a.cells) changed = settle(known, cell, inB.has(cell) ? UNKNOWN : THREAT) || changed;
      for (const cell of onlyB) changed = settle(known, cell, SAFE) || changed;
    }
    if (changed) return true; // as restrições mudaram: refaz a conta
  }
  return changed;
}

function settle(known, cell, value) {
  if (value === UNKNOWN || known[cell] !== UNKNOWN) return false;
  known[cell] = value;
  return true;
}

// Tudo o que algum par de números decide sozinho, sem encadear um par no outro:
// Map(casa -> THREAT | SAFE). É a regra 2 aplicada uma vez só, sem alterar nada.
export function pairFacts(board, numbers, known) {
  const constraints = activeConstraints(board, numbers, known);
  const bySource = new Map(constraints.map((c) => [c.source, c]));
  const found = new Map();
  for (const a of constraints) {
    for (const source of board.overlaps[a.source]) {
      const b = bySource.get(source);
      if (!b) continue;
      const onlyA = a.cells.filter((cell) => !b.cells.includes(cell));
      if (onlyA.length === a.cells.length || a.need - b.need !== onlyA.length) continue;
      for (const cell of onlyA) found.set(cell, THREAT);
      for (const cell of b.cells) if (!a.cells.includes(cell)) found.set(cell, SAFE);
    }
  }
  return found;
}

// Aplica as duas regras até não sobrar conclusão nova. Altera "known".
export function propagate(board, numbers, known) {
  let progress = false;
  for (;;) {
    const constraints = activeConstraints(board, numbers, known);
    if (applySingles(constraints, known) || applyPairs(board, constraints, known)) {
      progress = true;
      continue;
    }
    return { constraints, progress };
  }
}

// ---- Contagem global: junta os componentes com o "mar" de casas que nenhum
// número toca, respeitando o total de ameaças do caso ----

function binomialRow(size, max) {
  // proporcional a C(size, t); a escala não importa para as chances
  const logs = [0];
  for (let t = 1; t <= max; t++) logs.push(t > size ? -Infinity : logs[t - 1] + Math.log((size - t + 1) / t));
  const top = Math.max(...logs);
  return Float64Array.from(logs, (v) => Math.exp(v - top));
}

function convolve(a, b, max) {
  const out = new Float64Array(max + 1);
  for (let i = 0; i <= max; i++) {
    if (!a[i]) continue;
    for (let j = 0; j < b.length && i + j <= max; j++) if (b[j]) out[i + j] += a[i] * b[j];
  }
  return out;
}

const sameSupport = (row) => Float64Array.from(row, (v) => (v > 0 ? 1 : 0));

// Resultado por casa: { certain: Map(casa -> THREAT|SAFE), chance: Map(casa -> 0..1) }
export function combine(solved, seaCells, remaining) {
  const weights = solved.map((s) => s.ways);
  const support = weights.map(sameSupport);
  const sea = binomialRow(seaCells.length, remaining);
  const seaSupport = Float64Array.from({ length: remaining + 1 }, (_, t) => (t <= seaCells.length ? 1 : 0));

  const certain = new Map();
  const chance = new Map();
  solved.forEach((component, c) => {
    const rest = othersOf(weights, c, sea, remaining);
    const restSupport = othersOf(support, c, seaSupport, remaining);
    readComponent(component, rest, restSupport, remaining, certain, chance);
  });
  readSea(seaCells, weights, support, sea, seaSupport, remaining, certain, chance);
  return { certain, chance };
}

function othersOf(rows, skip, sea, max) {
  let total = sea;
  rows.forEach((row, i) => {
    if (i !== skip) total = convolve(total, row, max);
  });
  return total;
}

function readComponent(component, rest, restSupport, remaining, certain, chance) {
  const { groups, ways, sum, low, high } = component;
  let all = 0;
  for (let m = 0; m < ways.length && m <= remaining; m++) all += ways[m] * rest[remaining - m];
  groups.forEach((group, g) => {
    let min = group.size;
    let max = 0;
    let expected = 0;
    for (let m = 0; m < ways.length && m <= remaining; m++) {
      if (!ways[m] || !restSupport[remaining - m]) continue;
      min = Math.min(min, low[g][m]);
      max = Math.max(max, high[g][m]);
      expected += sum[g][m] * rest[remaining - m];
    }
    for (const cell of group.cells) {
      if (max === 0) certain.set(cell, SAFE);
      else if (min === group.size) certain.set(cell, THREAT);
      chance.set(cell, max === 0 ? 0 : min === group.size ? 1 : expected / all / group.size);
    }
  });
}

function readSea(seaCells, weights, support, sea, seaSupport, remaining, certain, chance) {
  if (!seaCells.length) return;
  const one = new Float64Array(remaining + 1);
  one[0] = 1;
  const frontier = othersOf(weights, -1, one, remaining);
  const reachable = othersOf(support, -1, one, remaining);
  let all = 0;
  let expected = 0;
  let min = seaCells.length;
  let max = 0;
  for (let t = 0; t <= Math.min(remaining, seaCells.length); t++) {
    if (!reachable[remaining - t] || !seaSupport[t]) continue;
    min = Math.min(min, t);
    max = Math.max(max, t);
    const weight = sea[t] * frontier[remaining - t];
    all += weight;
    expected += weight * t;
  }
  for (const cell of seaCells) {
    if (max === 0) certain.set(cell, SAFE);
    else if (min === seaCells.length) certain.set(cell, THREAT);
    chance.set(cell, max === 0 ? 0 : min === seaCells.length ? 1 : expected / all / seaCells.length);
  }
}

// Conclusões que só a enumeração alcança. Se a busca estourar o limite, usa
// apenas os componentes que terminaram e não informa chances.
export function reason(known, constraints, threats, limit = undefined) {
  const solved = splitComponents(constraints).map((c) => solveComponent(c, limit));
  const touched = new Set(constraints.flatMap((c) => c.cells));
  const seaCells = [];
  let remaining = threats;
  for (let i = 0; i < known.length; i++) {
    if (known[i] === THREAT) remaining--;
    else if (known[i] === UNKNOWN && !touched.has(i)) seaCells.push(i);
  }
  if (solved.every((s) => s.complete)) return { ...combine(solved, seaCells, remaining), complete: true };
  const certain = new Map();
  for (const component of solved) if (component.complete) readLocal(component, certain);
  return { certain, chance: null, complete: false };
}

function readLocal({ groups, ways, low, high }, certain) {
  groups.forEach((group, g) => {
    let min = group.size;
    let max = 0;
    for (let m = 0; m < ways.length; m++) {
      if (!ways[m]) continue;
      min = Math.min(min, low[g][m]);
      max = Math.max(max, high[g][m]);
    }
    for (const cell of group.cells) {
      if (max === 0) certain.set(cell, SAFE);
      else if (min === group.size) certain.set(cell, THREAT);
    }
  });
}

// Análise completa da visão do jogador.
//   known[i]   THREAT, SAFE ou UNKNOWN (certezas lógicas)
//   chance(i)  probabilidade de ameaça, ou null se a conta ficou grande demais
export function analyze(view) {
  const board = getBoard(view.board);
  const known = createKnowledge(view);
  let result;
  let changed;
  do {
    const { constraints } = propagate(board, view.numbers, known);
    result = reason(known, constraints, view.threats);
    changed = false;
    for (const [cell, value] of result.certain) changed = settle(known, cell, value) || changed;
  } while (changed && !result.complete); // enumeração completa já acha tudo de uma vez
  const { chance } = result;
  return {
    known,
    complete: result.complete,
    hasSafeMove: known.some((v, i) => v === SAFE && view.numbers[i] < 0),
    chance: (i) => (known[i] === THREAT ? 1 : known[i] === SAFE ? 0 : chance ? chance.get(i) ?? null : null),
  };
}
