// Estado de um caso em andamento: a partida, a prova em construção e o balanço.
// O redutor é puro; tudo o que envolve sorteio ou relógio chega pronto na ação.
import { OPEN, VOID, applyProof, expire, isClue, newGame, openAround, openCell, startGame, toggleMark, visibleView } from '../engine/game.js';
import { getBoard } from '../engine/board.js';
import { FEWEST, MOST, findProof, holdObjection, judgeProof, settledBy } from '../engine/deduction.js';
import { SAFE, THREAT, UNKNOWN, countAlone, pairFacts } from '../engine/solver.js';
import { PROOF_TIME } from '../campaign/stages.js';

const NO_HYPOTHESIS = { target: null, claim: null, evidence: [], objection: null, result: null };
const HINTS = 3;

export function createCase({ stage, rule = 'none', limit = null, mode = 'logic', attempt = 1 }) {
  return {
    kind: 'case',
    stage, // identificador da fase ou da dificuldade livre
    rule,
    limit, // segundos, nas fases contra o relógio
    bonus: 0,
    mode, // 'logic' prefere casos sem palpite; 'classic' é sorteio puro
    attempt,
    verified: null, // true só quando o gerador conferiu o caso
    game: newGame(stage),
    proof: { active: false, ...NO_HYPOTHESIS },
    notes: [], // provas aceitas, da mais recente para a mais antiga
    doubted: [], // casas com uma pergunta dela sem resposta: falhar ali de novo encerra
    spent: [], // casas em que a prova falhou de vez: não valem de novo
    told: {}, // o que o corvo já entregou: casa -> THREAT ou SAFE
    tally: { sound: 0, guess: 0, forced: 0 },
    judgement: null, // como foi a última abertura
    streak: 0,
    hints: HINTS,
    hint: null,
  };
}

export function reduceCase(state, action) {
  switch (action.type) {
    case 'start':
      return { ...state, verified: action.verified, game: startGame(state.game, action.index, action.mines, action.veil) };
    case 'open':
      return judged(state, openCell(state.game, action.index, action.spare), action.judgement);
    case 'around':
      return judged(state, openAround(state.game, action.index, action.spare), action.judgement);
    case 'mark':
      return { ...state, hint: null, game: toggleMark(state.game, action.index) };
    case 'expire':
      return { ...state, proof: { active: false, ...NO_HYPOTHESIS }, game: expire(state.game) };
    case 'hint':
      return { ...state, hints: state.hints - 1, hint: action.hint, told: { ...state.told, ...toldBy(state, action.hint) } };
    case 'proof':
      return reduceProof(state, action);
    default:
      return state;
  }
}

function judged(state, game, judgement) {
  if (game === state.game) return state;
  const { verdict } = judgement;
  const tally = verdict in state.tally ? { ...state.tally, [verdict]: state.tally[verdict] + 1 } : state.tally;
  // a casa suspeita pode ter sido aberta por outro caminho: a hipótese caduca
  const { target, active } = state.proof;
  const stale = target !== null && game.cells[target] === OPEN;
  return { ...state, hint: null, game, tally, judgement, proof: stale ? { active, ...NO_HYPOTHESIS } : state.proof };
}

// ---- Prova: casa suspeita, resposta (ameaça ou segura) e três ou quatro números.
// Nada é julgado antes da assinatura. Se os números ainda deixam brecha, ela
// mostra qual, e a pessoa responde com o número que a fecha. Respondendo, segue o
// debate, quantas vezes for. Gasta a casa quem larga uma pergunta e volta com outra
// prova furada, e quem assina o contrário do que os números dizem.

// O que já é fato na mesa: o que sai contando um número só e o que o corvo disse.
const givenOf = (state, view = visibleView(state.game)) => countAlone(view, state.told);

// A dica entrega a casa apontada e tudo o que os mesmos números resolvem.
function toldBy(state, { target, claim, evidence }) {
  const facts = settledBy(visibleView(state.game), evidence, givenOf(state));
  return { ...Object.fromEntries(facts), [target]: claim === 'safe' ? SAFE : THREAT };
}

// Por que esta casa não vale uma prova: 'spent' (já falhou ali), 'told' (foi o
// corvo), 'easy' (um ou dois números já resolvem), 'known' (aberta ou resolvida).
// null: vale.
export function refusalOf(state, index) {
  const { game } = state;
  if (game.cells[index] === OPEN || game.cells[index] === VOID || game.proofs[index]) return 'known';
  if (state.spent.includes(index)) return 'spent';
  if (index in state.told) return 'told';
  const view = visibleView(game);
  const known = givenOf(state, view);
  return known[index] !== UNKNOWN || pairFacts(getBoard(view.board), view.numbers, known).has(index) ? 'easy' : null;
}

// Há alguma prova possível na mesa agora?
export const provable = (state) => state.game.status === 'playing' && findProof(visibleView(state.game), givenOf(state), (i) => state.spent.includes(i)) !== null;

// Ela apontou um furo e ninguém respondeu ainda.
export const isFacing = ({ objection }) => Boolean(objection) && !objection.answered;

export const isReady = (proof) => proof.target !== null && proof.claim !== null && proof.evidence.length >= FEWEST && !proof.result && !isFacing(proof);

function reduceProof(state, action) {
  const current = state.proof;
  const update = (changes) => ({ ...state, hint: null, proof: { ...current, ...changes } });
  if (state.game.status !== 'playing' && action.step !== 'toggle') return state;
  switch (action.step) {
    case 'toggle':
      return update({ ...NO_HYPOTHESIS, active: action.active ?? !current.active });
    case 'clear':
      return update(NO_HYPOTHESIS);
    case 'pick':
      return pick(state, action.index, update);
    case 'claim':
      if (current.target === null || current.result) return state;
      return update({ claim: action.claim, objection: action.claim === current.claim ? current.objection : null });
    case 'sign':
      return isReady(current) ? sign(state, action.lenient) : state;
    default:
      return state;
  }
}

// Casa fechada vira a suspeita; número aberto entra ou sai das pistas.
function pick(state, index, update) {
  const { target, evidence, result } = state.proof;
  if (isClue(state.game, index)) {
    if (target === null || result) return state;
    const next = evidence.includes(index) ? evidence.filter((i) => i !== index) : [...evidence, index];
    if (next.length > MOST) return state;
    const objection = standing(state, next);
    return { ...update({ evidence: next, objection }), doubted: objection ? questioned(state, objection.answered) : state.doubted };
  }
  if (target === index) return update(NO_HYPOTHESIS);
  return refusalOf(state, index) ? state : update({ ...NO_HYPOTHESIS, target: index });
}

// A casa em jogo entra ou sai da lista das que ficaram sem resposta.
function questioned({ doubted, proof: { target } }, answered = false) {
  const others = doubted.filter((i) => i !== target);
  return answered ? others : [...others, target];
}

// O furo continua aberto depois desta troca de números?
function standing(state, evidence) {
  const { objection, target } = state.proof;
  if (!objection) return null;
  const view = visibleView(state.game);
  const ghost = holdObjection(view, objection, { target, evidence }, givenOf(state, view));
  return { ...objection, ghost: ghost ?? [], answered: ghost === null };
}

// lenient: na aula, errar não gasta a casa.
function sign(state, lenient = false) {
  const { target, claim, evidence } = state.proof;
  const view = visibleView(state.game);
  const known = givenOf(state, view);
  const { outcome, core, objection = null } = judgeProof(view, { target, claim, evidence }, known);
  if (objection && (lenient || !state.doubted.includes(target))) {
    return { ...state, doubted: questioned(state), proof: { ...state.proof, objection: { ...objection, answered: false } } };
  }
  if (outcome !== 'proven') {
    return { ...state, streak: 0, spent: lenient ? state.spent : [...state.spent, target], proof: { ...state.proof, objection: null, result: { outcome, target, claim, evidence, ghost: objection?.ghost ?? null } } };
  }
  // os mesmos números costumam resolver mais casas: vão todas juntas, e assim
  // um raciocínio só nunca rende duas provas
  const facts = settledBy(view, core, known).map(([cell, value]) => [cell, value === SAFE ? 'safe' : 'threat']);
  const note = { id: state.notes.length + 1, target, claim, numbers: core.map((i) => view.numbers[i]) };
  return {
    ...state,
    proof: { active: false, ...NO_HYPOTHESIS, result: { outcome, target, claim, evidence, core, note } }, // provou, volta a jogar
    game: applyProof(state.game, target, facts),
    notes: [note, ...state.notes],
    streak: state.streak + 1,
    bonus: state.limit ? state.bonus + PROOF_TIME : 0,
  };
}

// As três maçãs de um caso: resolver, não arriscar à toa e provar o bastante.
export const applesOf = (state, goal) => [state.game.status === 'won', state.game.status === 'won' && state.tally.guess === 0, state.game.status === 'won' && state.notes.length >= goal];

// ---- Conversão para texto simples (retomar a partida depois) ----

const digits = (array) => array && [...array].join('');
const array = (text) => text && Uint8Array.from(text, Number);

export function packCase(state) {
  const { game } = state;
  return {
    ...state, hint: null, proof: { active: false, ...NO_HYPOTHESIS },
    game: { ...game, last: null, mines: digits(game.mines), counts: digits(game.counts), veil: digits(game.veil), cells: digits(game.cells) },
  };
}

export function unpackCase(data) {
  const base = createCase(data);
  const game = { ...base.game, ...data.game };
  const size = base.game.cells.length;
  if (game.cells.length !== size || game.mines?.length !== size || game.counts?.length !== size) throw new Error('caso salvo inválido');
  // guardado por uma versão em que a fase tinha outro número de ameaças
  if ([...game.mines].filter((m) => m === '1').length !== getBoard(game.board).threats) throw new Error('caso salvo de outra versão');
  return { ...base, ...data, proof: base.proof, game: { ...game, mines: array(game.mines), counts: array(game.counts), veil: array(game.veil), cells: array(game.cells) } };
}
