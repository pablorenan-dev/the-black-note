// Gerador de casos "sem palpite": sorteia tabuleiros e só aceita os que o
// próprio analisador resolve a partir do primeiro clique, usando apenas
// lógica. Se o tempo acabar, devolve o último sorteio com verified = false,
// para a interface não prometer o que não conferiu.
import { findProof, settledBy } from './deduction.js';
import { countAdjacent, placeMines } from './mines.js';
import { SAFE, UNKNOWN, analyze, countAlone, pairFacts, propagate, reason } from './solver.js';

const HEAVY = 6000; // conta maior que isto: melhor sortear outro tabuleiro

// Abre uma casa e, se for vazia, a região em volta. Devolve quantas abriram.
function reveal(board, counts, veil, numbers, start) {
  const stack = [start];
  let opened = 0;
  while (stack.length) {
    const i = stack.pop();
    if (numbers[i] >= 0) continue;
    numbers[i] = veil?.[i] ? 0 : counts[i];
    opened++;
    if (counts[i] === 0) stack.push(...board.neighbors[i]);
  }
  return opened;
}

const covered = (board) => Int8Array.from(board.solid, (s) => (s ? -1 : 0));

// Resolve o caso como um jogador perfeito faria. "veil" marca os números que o
// corvo levou: a casa abre, mas não diz nada. Devolve null se em algum momento
// só restaria adivinhar; senão:
//   chain    houve algum passo que contar e comparar vizinhos não resolve
//   opening  fração das casas seguras que o primeiro clique já entrega
export function studyCase(board, mines, first, threats, veil = null) {
  const counts = countAdjacent(board, mines);
  const numbers = covered(board);
  const known = Int8Array.from(board.solid, (s) => (s ? UNKNOWN : SAFE));
  const safe = board.cells.length - threats;
  let open = reveal(board, counts, veil, numbers, first);
  let chain = false;
  const opening = open / safe;
  while (open < safe) {
    for (const i of board.cells) if (numbers[i] >= 0) known[i] = SAFE;
    const { constraints } = propagate(board, numbers, known);
    let ready = board.cells.filter((i) => known[i] === SAFE && numbers[i] < 0);
    if (!ready.length) {
      chain = true;
      let fresh = false;
      for (const [cell, value] of reason(known, constraints, threats, HEAVY).certain) {
        if (known[cell] !== UNKNOWN) continue;
        known[cell] = value;
        fresh = true;
      }
      if (!fresh) return null;
      ready = board.cells.filter((i) => known[i] === SAFE && numbers[i] < 0);
    }
    for (const i of ready) open += reveal(board, counts, veil, numbers, i);
  }
  return { chain, opening };
}

// Quantas provas o caso oferece a quem joga com calma: abre o óbvio, olha se há
// o que provar e só então segue por onde dois números bastam. O caminho é
// sorteado, porque a ordem das jogadas muda o que fica à vista.
export function offeredProofs(board, mines, first, veil, random) {
  const counts = countAdjacent(board, mines);
  const view = { board: board.id, threats: board.threats, numbers: covered(board), proven: new Uint8Array(board.size) };
  const { numbers, proven } = view;
  let open = 0;
  const flip = (i) => { open += reveal(board, counts, veil, numbers, i); };
  let offered = 0;
  flip(first);
  while (open < board.safe) {
    const known = countAlone(view);
    const free = board.cells.filter((i) => known[i] === SAFE && numbers[i] < 0);
    if (free.length) {
      free.forEach(flip);
      continue;
    }
    const proof = findProof(view, known);
    if (proof) {
      offered++;
      for (const [cell, value] of settledBy(view, proof.evidence, known)) value === SAFE ? flip(cell) : (proven[cell] = 1);
      continue;
    }
    const isSafe = ([, value]) => value === SAFE;
    let next = [...pairFacts(board, numbers, known)].filter(isSafe);
    if (!next.length) next = [...analyze(view).known.entries()].filter(([i, value]) => value === SAFE && numbers[i] < 0);
    if (!next.length) return offered;
    flip(next[Math.floor(random() * next.length)][0]);
  }
  return offered;
}

// Na prática leva algumas dezenas de milissegundos; "budget" é a rede de proteção
// para aparelhos lentos. Entre os casos que servem, prefere os que não se
// entregam no primeiro clique, os que têm o que provar e, com "gentle", os que
// dispensam cadeias longas.
const WIDE_OPENING = 0.45;
const PATIENCE = 80; // sorteios sem achar nada melhor
const PATHS = 4; // caminhos conferidos antes de prometer as provas

// proofs: a meta de provas da fase.
export function generateCase({ board, first, random, gentle = false, stolen = 0, proofs = 0, budget = 400, now = () => performance.now() }) {
  const start = now();
  const late = () => now() - start > budget;
  let attempts = 0;
  let spare = null; // o melhor até agora, se nenhum servir em tudo
  let mines;
  do {
    attempts++;
    mines = placeMines(board, board.threats, first, random);
    const study = studyCase(board, mines, first, board.threats);
    if (!study) continue;
    const found = { mines, verified: true, ...study, offered: 0, veil: null };
    const tidy = study.opening <= WIDE_OPENING && !(gentle && study.chain);
    if (!tidy) {
      if (!spare || (!spare.tidy && study.opening < spare.opening)) spare = { ...found, tidy };
      continue;
    }
    found.veil = steal(board, mines, first, stolen, random);
    // a meta tem que caber em qualquer caminho, não só no melhor deles
    found.offered = proofs;
    for (let k = 0; k < PATHS && proofs && found.offered && !late(); k++) found.offered = Math.min(found.offered, offeredProofs(board, mines, first, found.veil, random));
    if (found.offered >= proofs) return { ...found, attempts };
    if (!spare?.tidy || found.offered > spare.offered) spare = { ...found, tidy };
  } while (!late() && !(!proofs && spare && attempts >= PATIENCE));
  if (!spare) return { mines, verified: false, chain: null, opening: null, offered: 0, attempts, veil: null };
  return { ...spare, attempts, veil: spare.veil ?? steal(board, spare.mines, first, stolen, random) };
}

// Escolhe números para o corvo levar, um por vez, sempre conferindo que o caso
// continua tendo solução sem eles.
export function steal(board, mines, first, amount, random) {
  if (!amount) return null;
  const counts = countAdjacent(board, mines);
  const pool = board.cells.filter((i) => !mines[i] && counts[i] > 0);
  const veil = new Uint8Array(board.size);
  let taken = 0;
  while (pool.length && taken < amount) {
    const [i] = pool.splice(Math.floor(random() * pool.length), 1);
    if (board.neighbors[i].some((n) => veil[n])) continue; // espalha os furtos
    veil[i] = 1;
    if (studyCase(board, mines, first, board.threats, veil)) taken++;
    else veil[i] = 0;
  }
  return veil;
}
