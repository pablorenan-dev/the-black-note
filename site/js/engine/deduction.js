// A prova: decide se os números que a pessoa apontou DEMONSTRAM que uma casa é
// segura ou ameaça.
//
// Só entra o que está à vista. Marcas feitas com X são suspeitas, não fatos. O
// que se conclui contando um número de cada vez já entra como fato dado ("known",
// ver countAlone). E casa que um par de números resolve não vale prova: ela tem
// que juntar três ou quatro, com os passos do meio (ver findProof).
import { getBoard } from './board.js';
import { findArrangement, solveComponent, splitComponents } from './frontier.js';
import { SAFE, THREAT, UNKNOWN, activeConstraints, constraintOf, countAlone, createKnowledge, pairFacts } from './solver.js';

export const FEWEST = 3; // números que uma prova pede
export const MOST = 4; // e quantos ela aceita

const VALUE = { safe: SAFE, threat: THREAT };

const constraintsOf = (view, evidence, known) => evidence
  .filter((i) => view.numbers[i] > 0)
  .map((i) => constraintOf(getBoard(view.board), view.numbers, known, i))
  .filter((c) => c.cells.length);

// Tudo o que um grupo de restrições decide, olhando só para elas: Map(casa -> valor).
function certainties(constraints) {
  const found = new Map();
  for (const component of splitComponents(constraints)) {
    const solved = solveComponent(component);
    if (!solved.complete) continue;
    const all = solved.ways.reduce((a, b) => a + b, 0);
    component.groups.forEach(({ cells, size }, g) => {
      const threats = solved.sum[g].reduce((a, b) => a + b, 0);
      if (all > 0 && (threats === 0 || threats === all * size)) cells.forEach((cell) => found.set(cell, threats === 0 ? SAFE : THREAT));
    });
  }
  return found;
}

// O que estes números garantem sobre a casa: THREAT, SAFE ou UNKNOWN.
export const readEvidence = (view, target, evidence, known = createKnowledge(view)) => certainties(constraintsOf(view, evidence, known)).get(target) ?? UNKNOWN;

// E o que garantem sobre todas as outras, de uma vez só.
export const settledBy = (view, evidence, known = createKnowledge(view)) => [...certainties(constraintsOf(view, evidence, known))];

// ---- a objeção ----
// Um arranjo que respeita os números escolhidos e mesmo assim desmente a
// resposta: é o furo da prova. Entre todos os que existem, ela defende o mais
// difícil de derrubar: junta, do mais perto para o mais longe, cada número da mesa
// que ainda consegue contentar. Assim, o que a impede é mesmo o que faltava.
// "mines" e "clear" são o que ela afirma sobre cada casa em dúvida; "ghost", o que
// se vê na mesa. null: não há furo.
const REACH = 4; // de quantos números em quantos ela vai atrás

export function objectionTo(view, { target, claim, evidence }, known = countAlone(view)) {
  const kept = [...constraintsOf(view, evidence, known), { cells: [target], need: claim === 'threat' ? 0 : 1 }];
  let mines = findArrangement(kept);
  if (!mines) return null;
  const others = witnesses(view, target, known, REACH).filter((i) => !evidence.includes(i));
  for (const constraint of constraintsOf(view, others, known)) {
    const found = findArrangement([...kept, constraint]);
    if (!found) continue;
    kept.push(constraint);
    mines = found;
  }
  const clear = [...new Set(kept.flatMap((c) => c.cells))].filter((i) => !mines.includes(i));
  return { mines, clear, ghost: threatsShown(view, target, evidence, known, mines) };
}

// O que sobra dela quando os números mudam. Enquanto o arranjo contentar todos,
// continua de pé, às vezes com mais ameaças à mostra; quando um número o impede, null.
export function holdObjection(view, { mines, clear }, { target, evidence }, known = countAlone(view)) {
  const fixed = [{ cells: mines, need: mines.length }, { cells: clear, need: 0 }].filter((c) => c.cells.length);
  const found = findArrangement([...constraintsOf(view, evidence, known), ...fixed]);
  return found && threatsShown(view, target, evidence, known, found);
}

// Só o que fala dos números escolhidos: as ameaças do arranjo em volta deles, as
// que já são fato ali, e a própria casa.
function threatsShown(view, target, evidence, known, mines) {
  const { neighbors } = getBoard(view.board);
  const around = new Set(evidence.flatMap((i) => neighbors[i]));
  return [...[...around].filter((n) => known[n] === THREAT), ...mines.filter((n) => n === target || around.has(n))];
}

// ---- a prova assinada ----
//   proven   os números garantem a resposta: "core" são os que fizeram falta
//   refuted  garantem o contrário
//   open     não decidem: "objection" é um arranjo em que a resposta falha
export function judgeProof(view, { target, claim, evidence }, known = countAlone(view)) {
  const certain = readEvidence(view, target, evidence, known);
  if (certain === UNKNOWN) return { outcome: 'open', objection: objectionTo(view, { target, claim, evidence }, known) };
  if (certain !== VALUE[claim]) return { outcome: 'refuted' };
  return { outcome: 'proven', core: trim(view, target, certain, evidence, known) };
}

// Tira, um por um, os números que não fazem falta.
function trim(view, target, value, evidence, known) {
  let core = evidence;
  for (const item of evidence) {
    const without = core.filter((i) => i !== item);
    if (readEvidence(view, target, without, known) === value) core = without;
  }
  return core;
}

// Uma explicação de até MOST números para esta casa, ou null. Começa pelos
// números que tocam a casa e só chama os mais distantes se ainda faltar algo.
export function shortProof(view, target, value, known = countAlone(view)) {
  const proves = (set) => readEvidence(view, target, set, known) === value;
  let size = 0;
  for (let steps = 0; steps <= 3; steps++) {
    const list = witnesses(view, target, known, steps);
    if (list.length === size) return null; // não há mais quem chamar
    size = list.length;
    if (!proves(list)) continue;
    const core = trim(view, target, value, list.reverse(), known); // os de longe saem primeiro
    return core.length <= MOST ? core : null;
  }
  return null;
}

// Existe algo a provar na mesa agora? Devolve { target, claim, evidence } ou null.
export function findProof(view, known = countAlone(view), skip = () => false) {
  const board = getBoard(view.board);
  const easy = pairFacts(board, view.numbers, known);
  for (const [target, value] of certainties(activeConstraints(board, view.numbers, known))) {
    if (easy.has(target) || skip(target)) continue;
    const evidence = shortProof(view, target, value, known);
    if (evidence) return { target, claim: value === SAFE ? 'safe' : 'threat', evidence };
  }
  return null;
}

// ---- a dica ----
// A explicação mais curta à disposição (1 ou 2 números), sem supor nada pronto.
export function simplestProof(view, target, value) {
  const known = createKnowledge(view);
  const proves = (set) => readEvidence(view, target, set, known) === value;
  const direct = witnesses(view, target, known, 0);
  const single = direct.find((i) => proves([i]));
  if (single !== undefined) return [single];
  const near = witnesses(view, target, known, 1);
  for (const a of direct) for (const b of near) if (a !== b && proves([a, b])) return [a, b];
  return null;
}

// Números que tocam a casa e, a cada passo, os que dividem com eles alguma casa
// ainda em dúvida.
function witnesses(view, target, known, steps) {
  const { neighbors } = getBoard(view.board);
  const isNumber = (i) => view.numbers[i] > 0;
  const found = new Set(neighbors[target].filter(isNumber));
  let edge = [...found];
  for (let step = 0; step < steps; step++) {
    const next = [];
    for (const number of edge) for (const cell of neighbors[number]) {
      if (known[cell] !== UNKNOWN) continue;
      for (const other of neighbors[cell]) if (isNumber(other) && !found.has(other)) { found.add(other); next.push(other); }
    }
    edge = next;
  }
  return [...found];
}
