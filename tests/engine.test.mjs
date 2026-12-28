import test from 'node:test';
import assert from 'node:assert/strict';
import { customGame, bruteForce, plain, DIFFICULTIES, defineBoard, getBoard, newGame, startGame, createRng, OPEN, CLOSED, MARKED, VOID } from './helpers.mjs';
import { placeMines, countAdjacent } from '../site/js/engine/mines.js';
import { openCell, openAround, canOpenAround, toggleMark, applyProof, summarize, visibleView } from '../site/js/engine/game.js';
import { analyze, countAlone, pairFacts, SAFE, THREAT, UNKNOWN } from '../site/js/engine/solver.js';
import { FEWEST, MOST, findProof, holdObjection, judgeProof, objectionTo, readEvidence, settledBy } from '../site/js/engine/deduction.js';
import { generateCase, offeredProofs, studyCase } from '../site/js/engine/generator.js';
import { judgeOpening } from '../site/js/engine/judge.js';
import { isClue } from '../site/js/engine/game.js';
import { findHint } from '../site/js/engine/hint.js';
import { certainThreats, chooseStrike, duelView, findOpening, newDuel, oddsOf, strike } from '../site/js/engine/duel.js';
import { currentRun, leapOf, longestRun, pathOf, worstOf } from '../site/js/engine/rally.js';
import { caughtUp, grudgeOf, scoreWords, temperOf, tiesOf, turnedAround, wasLucky } from '../site/js/story/temper.js';
import { createLinePicker, readDuel } from '../site/js/story/director.js';
import { LINES } from '../site/js/story/lines.js';
import { chanceOf } from '../site/js/ui/format.js';
import { STAGES, leadsOf, nextStage, stageById } from '../site/js/campaign/stages.js';
import { EMPTY, SPOOL, STRANDS, countApples, cutThread, earnStrand, hasTurned, isOpen, loseStrand, record, resultOf, upNext } from '../site/js/campaign/progress.js';
import { LESSONS } from '../site/js/campaign/lessons.js';
import { applesOf, createCase, isFacing, isReady, packCase, provable, reduceCase, refusalOf, unpackCase } from '../site/js/store/session.js';
import { createPace } from '../site/js/world/pace.js';

const all = Object.values(DIFFICULTIES);

test('dificuldades têm as medidas pedidas', () => {
  assert.deepEqual(all.map((d) => [d.cols, d.rows, d.threats]), [[9, 9, 10], [16, 16, 40], [30, 16, 99]]);
});

test('vizinhança: 8 no centro, 5 na borda, 3 no canto', () => {
  for (const d of all) {
    const g = getBoard(d.id);
    for (let i = 0; i < g.size; i++) {
      const c = i % d.cols; const r = Math.floor(i / d.cols);
      const edges = (c === 0 || c === d.cols - 1) + (r === 0 || r === d.rows - 1);
      assert.equal(g.neighbors[i].length, [8, 5, 3][edges]);
      for (const n of g.neighbors[i]) {
        assert.ok(Math.abs((n % d.cols) - c) <= 1 && Math.abs(Math.floor(n / d.cols) - r) <= 1);
        assert.ok(g.neighbors[n].includes(i));
      }
    }
  }
});

test('contagem confere com a conta ingênua em centro, bordas e cantos', () => {
  const rng = createRng(1);
  for (const d of all) {
    const g = getBoard(d.id);
    for (let k = 0; k < 30; k++) {
      const mines = placeMines(g, d.threats, Math.floor(rng() * g.size), rng);
      const counts = countAdjacent(g, mines);
      for (let r = 0; r < d.rows; r++) for (let c = 0; c < d.cols; c++) {
        let n = 0;
        for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
          if (!x && !y) continue;
          const yy = r + y; const xx = c + x;
          if (yy >= 0 && yy < d.rows && xx >= 0 && xx < d.cols) n += mines[yy * d.cols + xx];
        }
        assert.equal(counts[r * d.cols + c], n);
      }
    }
  }
});

test('primeiro clique é seguro e abre região, em qualquer casa', () => {
  const rng = createRng(2);
  for (const d of all) {
    const g = getBoard(d.id);
    for (let first = 0; first < g.size; first++) {
      const mines = placeMines(g, d.threats, first, rng);
      assert.equal(mines.reduce((a, b) => a + b, 0), d.threats);
      const s = startGame(newGame(d.id), first, mines);
      assert.notEqual(s.status, 'lost');
      assert.equal(s.counts[first], 0);
      assert.ok(summarize(s).open >= g.neighbors[first].length + 1);
    }
  }
});

test('expansão das casas vazias abre exatamente a região certa', () => {
  const s = customGame([
    '.....',
    '.....',
    'xxxxx',
    '.....',
  ], 0);
  assert.deepEqual([...s.cells], [1,1,1,1,1, 1,1,1,1,1, 0,0,0,0,0, 0,0,0,0,0]);
  const rng = createRng(3);
  for (let k = 0; k < 200; k++) {
    const d = all[k % 3]; const g = getBoard(d.id);
    const first = Math.floor(rng() * g.size);
    const st = startGame(newGame(d.id), first, placeMines(g, d.threats, first, rng));
    const expected = new Set();
    const go = (i) => { if (expected.has(i)) return; expected.add(i); if (st.counts[i] === 0) g.neighbors[i].forEach(go); };
    go(first);
    assert.deepEqual([...st.cells.keys()].filter((i) => st.cells[i] === OPEN), [...expected].sort((a, b) => a - b));
    assert.equal(st.last.cells.length, expected.size);
  }
});

test('marcação alterna, protege a casa e bloqueia a expansão', () => {
  const { base, mines } = customGame(['.....', '.....', 'xxxxx', '.....']);
  let s = toggleMark(base, 4);
  assert.equal(s.cells[4], MARKED);
  s = startGame(s, 0, mines);
  assert.equal(s.cells[4], MARKED, 'a expansão não abre casa marcada');
  assert.equal(openCell(s, 4), s, 'clicar numa casa marcada não faz nada');
  s = toggleMark(s, 4);
  assert.equal(s.cells[4], CLOSED);
  assert.equal(toggleMark(s, 0), s, 'casa aberta não recebe marca');
  s = toggleMark(s, 10);
  assert.equal(summarize(s).remaining, 4);
});

test('abrir vizinhos exige marcações iguais ao número', () => {
  const { base, mines } = customGame(['x..x', '....', '....', 'x..x']);
  const s = startGame(base, 5, mines);
  assert.equal(s.counts[5], 1);
  assert.equal(canOpenAround(s, 5), false, 'nenhuma marca para um número 1');
  assert.equal(openAround(s, 5), s);
  const one = toggleMark(s, 0);
  assert.equal(canOpenAround(one, 5), true);
  const two = toggleMark(one, 1);
  assert.equal(canOpenAround(two, 5), false, 'marcas demais também não abrem');
  assert.equal(canOpenAround(one, 0), false, 'só vale a partir de um número aberto');
});

test('abrir vizinhos com marca certa abre; com marca errada perde', () => {
  const base = customGame([
    'x..x',
    '....',
    '....',
    'x..x',
  ]);
  // abre só o centro, sem expansão: todos os números são 1 ou mais
  let s = startGame({ ...base.base }, 5, base.mines);
  assert.equal(summarize(s).open, 1);
  assert.equal(s.counts[5], 1);
  const right = openAround(toggleMark(s, 0), 5);
  assert.equal(right.status, 'playing');
  assert.equal(summarize(right).open, 8);
  const wrong = openAround(toggleMark(s, 1), 5);
  assert.equal(wrong.status, 'lost');
  assert.deepEqual(wrong.exploded, [0]);
});

test('vitória abre tudo que é seguro e marca o que sobrou; derrota aponta a ameaça', () => {
  const rng = createRng(4);
  for (const d of all) {
    const g = getBoard(d.id);
    const first = Math.floor(rng() * g.size);
    const mines = placeMines(g, d.threats, first, rng);
    let s = startGame(newGame(d.id), first, mines);
    const frozen = s.mines.slice();
    for (let i = 0; i < g.size && s.status === 'playing'; i++) if (!mines[i]) s = openCell(s, i);
    assert.equal(s.status, 'won');
    assert.equal(summarize(s).progress, 1);
    assert.deepEqual([...s.mines], [...frozen], 'as ameaças não mudaram de lugar');
    for (let i = 0; i < g.size; i++) assert.equal(s.cells[i], mines[i] ? MARKED : OPEN);
    assert.equal(openCell(s, 0), s);
    assert.equal(toggleMark(s, 0), s);

    let l = startGame(newGame(d.id), first, mines);
    const boom = mines.indexOf(1);
    l = openCell(l, boom);
    assert.equal(l.status, 'lost');
    assert.deepEqual(l.exploded, [boom]);
    assert.equal(openCell(l, mines.indexOf(0)), l);
    assert.equal(toggleMark(l, boom), l);
  }
});

test('nova partida e troca de dificuldade começam limpas', () => {
  for (const d of all) {
    const s = newGame(d.id);
    assert.equal(s.status, 'idle');
    assert.equal(s.cells.length, d.cols * d.rows);
    assert.equal(s.mines, null);
    assert.deepEqual(summarize(s), { open: 0, marks: 0, safe: d.cols * d.rows - d.threats, threats: d.threats, remaining: d.threats, progress: 0 });
  }
});

test('analisador bate com a força bruta (certezas e chances)', () => {
  const rng = createRng(5);
  let checked = 0;
  for (let k = 0; k < 400; k++) {
    const threats = 3 + Math.floor(rng() * 4);
    const first = Math.floor(rng() * 20);
    const mines = new Uint8Array(20);
    const pool = [...Array(20).keys()].filter((i) => i !== first);
    for (let t = 0; t < threats; t++) mines[pool.splice(Math.floor(rng() * pool.length), 1)[0]] = 1;
    let s = startGame(newGame(plain(5, 4, threats).id), first, mines);
    for (let extra = 0; extra < 3 && s.status === 'playing'; extra++) {
      const safe = [...Array(20).keys()].filter((i) => !mines[i] && s.cells[i] === CLOSED);
      if (safe.length > 1) s = openCell(s, safe[Math.floor(rng() * safe.length)]);
    }
    if (s.status !== 'playing') continue;
    const view = visibleView(s);
    const { closed, solutions } = bruteForce(view);
    if (closed.length > 17) continue;
    assert.ok(solutions.length > 0);
    const result = analyze(view);
    assert.ok(result.complete);
    for (const i of closed) {
      const p = solutions.reduce((a, m) => a + m[i], 0) / solutions.length;
      const expected = p === 0 ? SAFE : p === 1 ? THREAT : UNKNOWN;
      assert.equal(result.known[i], expected);
      assert.ok(Math.abs(result.chance(i) - p) < 1e-9, `chance ${result.chance(i)} x ${p}`);
      checked++;
    }
  }
  assert.ok(checked > 1500);
});

test('dedução equivale a: vale em TODAS as distribuições coerentes com as evidências', () => {
  const rng = createRng(6);
  const tally = { proven: 0, refuted: 0, open: 0 };
  for (let k = 0; k < 4000; k++) {
    const threats = 3 + Math.floor(rng() * 4);
    const first = Math.floor(rng() * 20);
    const mines = new Uint8Array(20);
    const pool = [...Array(20).keys()].filter((i) => i !== first);
    for (let t = 0; t < threats; t++) mines[pool.splice(Math.floor(rng() * pool.length), 1)[0]] = 1;
    let s = startGame(newGame(plain(5, 4, threats).id), first, mines);
    for (let extra = 0; extra < 4 && s.status === 'playing'; extra++) {
      const safe = [...Array(20).keys()].filter((i) => !mines[i] && s.cells[i] === CLOSED);
      if (safe.length > 1) s = openCell(s, safe[Math.floor(rng() * safe.length)]);
    }
    if (s.status !== 'playing') continue;
    const view = visibleView(s);
    const known = countAlone(view); // o que é fato dado antes da prova
    const easy = pairFacts(getBoard(view.board), view.numbers, known);
    for (const [i, value] of easy) assert.equal(value, mines[i] ? THREAT : SAFE, 'o que um par decide também');
    const numbers = [...Array(20).keys()].filter((i) => view.numbers[i] > 0);
    const closed = [...Array(20).keys()].filter((i) => view.numbers[i] < 0);
    const doubts = closed.filter((i) => known[i] === UNKNOWN);
    if (!doubts.length || closed.length > 15) continue;
    for (const i of closed) if (known[i] !== UNKNOWN) assert.equal(known[i], mines[i] ? THREAT : SAFE, 'fato dado é sempre verdade');
    const evidence = numbers.filter(() => rng() < 0.4).slice(0, MOST);
    const target = doubts[Math.floor(rng() * doubts.length)];
    const solutions = bruteForce(view, { total: null, sources: evidence }).solutions.filter((m) => closed.every((i) => known[i] === UNKNOWN || Boolean(m[i]) === (known[i] === THREAT)));
    const asThreat = solutions.filter((m) => m[target]).length;
    const truth = asThreat === 0 ? 'safe' : asThreat === solutions.length ? 'threat' : null;
    for (const claim of ['safe', 'threat']) {
      const r = judgeProof(view, { target, claim, evidence }, known);
      assert.equal(r.outcome, truth === null ? 'open' : truth === claim ? 'proven' : 'refuted');
      tally[r.outcome]++;
      if (r.outcome !== 'proven') continue;
      const value = claim === 'threat' ? THREAT : SAFE;
      assert.equal(mines[target], claim === 'threat' ? 1 : 0, 'prova verdadeira');
      assert.ok(r.core.length > 1, 'um número só nunca basta');
      if (!easy.has(target)) assert.ok(r.core.length >= FEWEST, 'nem dois, se a casa vale prova');
      assert.equal(readEvidence(view, target, r.core, known), value, 'a prova mínima ainda prova');
      for (const i of r.core) assert.notEqual(readEvidence(view, target, r.core.filter((x) => x !== i), known), value, 'e nada nela sobra');
      for (const [cell, v] of settledBy(view, r.core, known)) assert.equal(v, mines[cell] ? THREAT : SAFE, 'o que vem junto também é verdade');
    }
  }
  assert.ok(tally.proven > 40 && tally.refuted > 40 && tally.open > 60, JSON.stringify(tally));
});

test('um ou dois números que já resolvem a casa não valem prova', () => {
  const one = customGame(['x....', '.....', '.....'], 4);
  assert.equal(visibleView(one).numbers[6], 1);
  assert.equal(countAlone(visibleView(one))[0], THREAT);
  const single = { ...createCase({ stage: one.board }), game: one };
  assert.equal(refusalOf(single, 0), 'easy');
  assert.equal(reduceCase(single, { type: 'proof', step: 'pick', index: 0 }), single, 'a casa nem entra na frase');
  // 1 e 2 encostados na parede: dois números entregam a terceira casa
  const two = customGame(['.xx.', '....', '....', '....'], 12);
  assert.equal(refusalOf({ ...createCase({ stage: two.board }), game: two }, 2), 'easy');
});

test('palpite que coincide com a ameaça oculta não é recompensado', () => {
  // o 1 toca duas casas fechadas: não dá para saber qual delas
  const s = customGame(['x.x', '...', '...'], undefined);
  const g = startGame(s.base, 6, s.mines);
  const view = visibleView(g);
  assert.equal(view.numbers[3], 1);
  const lucky = judgeProof(view, { target: 0, claim: 'threat', evidence: [3] });
  assert.equal(lucky.outcome, 'open');
  assert.equal(g.mines[0], 1, 'coincidia com a verdade, e mesmo assim não prova');
  assert.deepEqual([lucky.objection.ghost, lucky.objection.clear], [[1], [0]], 'ela mostra a outra casa em que a ameaça caberia');
});

test('a avaliação não muda quando a verdade oculta muda', () => {
  // mesmas casas abertas e mesmos números, ameaças diferentes por baixo
  const mk = (mineAt) => {
    const mines = new Uint8Array(12); mines[mineAt] = 1; mines[11] = 1;
    return mines;
  };
  const base = newGame(plain(4, 3, 2).id);
  const one = startGame(base, 5, mk(0));
  const two = startGame(base, 5, mk(2));
  assert.equal(one.counts[5], two.counts[5]);
  const v1 = visibleView(one); const v2 = visibleView(two);
  assert.deepEqual(v1, v2);
  assert.ok(!('mines' in v1) && !('counts' in v1));
  for (const target of [0, 1, 2]) for (const claim of ['safe', 'threat']) {
    assert.deepEqual(
      judgeProof(v1, { target, claim, evidence: [5] }),
      judgeProof(v2, { target, claim, evidence: [5] }),
    );
  }
});

test('1 2 1 na parede: a casa do meio só cai com os três', () => {
  const s = customGame(['x.x..x', '......', '......'], 12);
  const view = visibleView(s);
  assert.deepEqual([...view.numbers.slice(6, 9)], [1, 2, 1]);
  for (const some of [[6], [7], [8], [6, 7], [7, 8], [6, 8]]) assert.equal(judgeProof(view, { target: 1, claim: 'safe', evidence: some }).outcome, 'open');
  assert.deepEqual(judgeProof(view, { target: 1, claim: 'safe', evidence: [6, 7, 8] }), { outcome: 'proven', core: [6, 7, 8] });
  assert.equal(judgeProof(view, { target: 1, claim: 'threat', evidence: [6, 7, 8] }).outcome, 'refuted');
  assert.deepEqual(judgeProof(view, { target: 1, claim: 'safe', evidence: [11, 6, 7, 8] }).core, [6, 7, 8], 'pista a mais não atrapalha, mas não entra');
  assert.deepEqual(new Map(settledBy(view, [6, 7, 8], countAlone(view))), new Map([[0, THREAT], [1, SAFE], [2, THREAT], [3, SAFE]]));
});

test('prova aceita: tudo o que ela resolve acontece junto', () => {
  let s = customGame(['x....', '.....', '.....', 'x...x'], 2);
  const safe = [...s.cells.keys()].filter((i) => s.cells[i] === CLOSED && !s.mines[i]);
  s = applyProof(toggleMark(s, safe[0]), 0, [[0, 'threat'], ...safe.map((i) => [i, 'safe'])]);
  assert.equal(s.cells[0], MARKED);
  assert.equal(toggleMark(s, 0), s, 'marca comprovada não sai');
  assert.ok(safe.every((i) => s.cells[i] === OPEN), 'casa segura abre, mesmo marcada por engano');
  assert.deepEqual([s.last.type, s.last.origin, s.last.marked], ['prove', 0, [0]]);
});

test('fio extra: a ameaça tocada vira marca definitiva e a partida continua', () => {
  const s = customGame(['x....', '.....', '.....', 'x...x'], 2);
  const lost = openCell(s, 0);
  assert.deepEqual([lost.status, lost.cause, lost.exploded], ['lost', 'threat', [0]]);
  const saved = openCell(s, 0, true);
  assert.deepEqual([saved.status, saved.last.hit, saved.exploded, saved.cells[0], saved.proofs[0]], ['playing', [0], [], MARKED, 'threat']);
  assert.deepEqual([...saved.mines], [...s.mines], 'nada muda de lugar');
  const calm = openCell(s, 5, true);
  assert.deepEqual(calm.last.hit ?? [], [], 'sem ameaça não gasta nada');
});

test('fio extra: abrir vizinhos com marca errada revela a ameaça e pode até vencer', () => {
  // o 1 do meio tem a marca na casa errada: abrir em volta acerta a ameaça da ponta
  const base = customGame(['x..', '...', '...'], 8);
  let s = toggleMark(base, 1);
  if (s.cells[1] !== MARKED) { s = { ...base, cells: base.cells.slice() }; s.cells[1] = MARKED; s.cells[0] = CLOSED; }
  s = { ...s, status: 'playing' };
  assert.equal(canOpenAround(s, 4), true);
  assert.equal(openAround(s, 4).status, 'lost');
  const saved = openAround(s, 4, true);
  assert.deepEqual([saved.last.hit, saved.cells[0]], [[0], MARKED]);
  const done = openCell(toggleMark(saved, 1), 1, true);
  assert.equal(done.status, 'won');
});

test('juiz de palpites separa jogada segura, palpite e palpite forçado', () => {
  const s = customGame(['.xx.', '....', '....', '....'], 12);
  const view = visibleView(s);
  assert.equal(judgeOpening(view, [0]).verdict, 'sound');
  const g = judgeOpening(view, [1]);
  assert.equal(g.verdict, 'guess');
  assert.equal(g.chance, 1);
  const f = customGame(['x.', '..', '..'], undefined);
  const fg = startGame(f.base, 4, f.mines);
  const forced = judgeOpening(visibleView(fg), [0]);
  assert.equal(forced.verdict, 'forced');
  assert.ok(Math.abs(forced.chance - 0.5) < 1e-9);
});

test('casos verificados se resolvem do começo ao fim sem palpite', () => {
  const rng = createRng(7);
  for (const d of all) {
    const g = getBoard(d.id);
    for (let k = 0; k < 25; k++) {
      const first = Math.floor(rng() * g.size);
      const c = generateCase({ board: g, first, random: rng, gentle: d.id === 'iniciante' });
      assert.equal(c.verified, true);
      assert.ok(c.opening <= 0.45, 'o primeiro clique não entrega o caso');
      if (d.id === 'iniciante') assert.equal(c.chain, false);
      let s = startGame(newGame(d.id), first, c.mines);
      while (s.status === 'playing') {
        const { known } = analyze(visibleView(s));
        const next = [...known.keys()].find((i) => known[i] === SAFE && s.cells[i] === CLOSED);
        assert.notEqual(next, undefined, 'sempre existe jogada segura');
        s = openCell(s, next);
      }
      assert.equal(s.status, 'won');
    }
  }
});

test('sem tempo para verificar, o gerador não promete nada', () => {
  const d = DIFFICULTIES.mestre;
  const g = getBoard(d.id);
  let honest = 0;
  for (let k = 0; k < 40; k++) {
    let t = 0;
    const c = generateCase({ board: g, first: 200, random: createRng(k), budget: 1, now: () => (t += 1000) });
    assert.equal(c.verified, studyCase(g, c.mines, 200, d.threats) !== null);
    if (!c.verified) honest++;
  }
  assert.ok(honest > 0);
});

// ---- Formatos, regras especiais, contraexemplo e duelo ----

test('formatos livres: casa fora do desenho não conta, não abre e não é vizinha', () => {
  const s = customGame(['. x', '...', ' x.'], 0);
  const board = getBoard(s.board);
  assert.equal(board.cells.length, 7);
  assert.equal(board.safe, 5);
  assert.equal(s.cells[1], VOID);
  assert.ok(board.cells.every((i) => !board.neighbors[i].includes(1)));
  let g = s;
  for (const i of board.cells) if (!g.mines[i]) g = openCell(g, i);
  assert.equal(g.status, 'won');
  assert.equal(g.cells[1], VOID, 'vazio continua vazio na vitória');
  assert.equal(toggleMark(s, 1), s);
  assert.equal(openCell(s, 1), s);
});

test('regra dos ponteiros: conta duas casas em cruz e ignora diagonais', () => {
  const s = customGame(['x.x..', '.....', 'x...x', '.....', '..x..'], 12, { reach: 'cross' });
  assert.equal(s.counts[12], 4, 'cima, esquerda, direita e baixo a duas casas');
  const d = customGame(['.....', '.x.x.', '.....', '.x.x.', '.....'], undefined, { reach: 'cross' });
  assert.equal(startGame(d.base, 12, d.mines).counts[12], 0, 'as diagonais não contam');
});

test('corvo: número roubado some da visão, não vira pista e o caso continua com solução', () => {
  for (const id of ['4-1', '4-2', '4-3', '5-3']) {
    const board = getBoard(id);
    const rng = createRng(11);
    const stage = stageById(id);
    for (let k = 0; k < 8; k++) {
      const first = board.cells[Math.floor(rng() * board.cells.length)];
      const c = generateCase({ board, first, random: rng, stolen: stage.stolen });
      assert.equal(c.verified, true);
      assert.equal(c.veil.reduce((a, b) => a + b, 0), stage.stolen);
      let s = startGame(newGame(id), first, c.mines, c.veil);
      for (const i of board.cells) if (c.veil[i]) assert.ok(s.counts[i] > 0 && !s.mines[i]);
      while (s.status === 'playing') {
        const view = visibleView(s);
        for (const i of board.cells) if (c.veil[i] && s.cells[i] === OPEN) { assert.equal(view.numbers[i], 0); assert.equal(isClue(s, i), false); assert.equal(canOpenAround(s, i), false); }
        const { known } = analyze(view);
        const next = board.cells.find((i) => known[i] === SAFE && s.cells[i] === CLOSED);
        assert.notEqual(next, undefined, 'sempre existe jogada segura');
        s = openCell(s, next);
      }
      assert.equal(s.status, 'won');
    }
  }
});

test('todas as fases sorteiam casos com solução, e a meta de provas cabe em qualquer caminho', () => {
  const rng = createRng(12);
  assert.equal(STAGES.length, 20);
  let short = 0;
  let walks = 0;
  for (const stage of STAGES.filter((s) => !s.duel)) {
    const board = getBoard(stage.id);
    for (let k = 0; k < 12; k++) {
      const first = board.cells[Math.floor(rng() * board.cells.length)];
      const c = generateCase({ board, first, random: rng, gentle: stage.chapter === 0, stolen: stage.stolen ?? 0, proofs: stage.proofs, budget: 4000 });
      assert.equal(c.verified, true, stage.id);
      assert.ok(c.offered >= stage.proofs, `${stage.id}: oferece ${c.offered}`);
      if (stage.chapter === 0) assert.equal(c.chain, false, 'no primeiro capítulo, dois números bastam para passar');
      assert.notEqual(studyCase(board, c.mines, first, stage.threats, c.veil), null);
      for (let p = 0; p < 4; p++, walks++) if (offeredProofs(board, c.mines, first, c.veil, rng) < stage.proofs) short++;
    }
  }
  assert.ok(short / walks < 0.04, `${short} de ${walks} caminhos ficam abaixo da meta`);
});

test('procurar prova: o que acha vale, nunca sai de dois números, e não é farto', () => {
  const rng = createRng(21);
  let found = 0;
  let tables = 0;
  for (let k = 0; k < 600; k++) {
    const board = getBoard(['iniciante', '1-2', '3-1', '5-2'][k % 4]);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    const s = startGame(newGame(board.id), first, placeMines(board, board.threats, first, rng));
    if (s.status !== 'playing') continue;
    tables++;
    const view = visibleView(s);
    const known = countAlone(view);
    // a conta por pares não esquece nenhum par, nem inventa
    const numbers = board.cells.filter((i) => view.numbers[i] > 0);
    const pairs = new Map(numbers.flatMap((a) => board.overlaps[a].filter((b) => b > a && view.numbers[b] > 0).flatMap((b) => settledBy(view, [a, b], known))));
    assert.deepEqual(new Map([...pairs].sort()), new Map([...pairFacts(board, view.numbers, known)].sort()));
    const proof = findProof(view, known);
    if (!proof) continue;
    found++;
    assert.ok(proof.evidence.length >= FEWEST && proof.evidence.length <= MOST);
    assert.ok(known[proof.target] === UNKNOWN && !pairs.has(proof.target));
    assert.equal(judgeProof(view, proof, known).outcome, 'proven');
    assert.equal(s.mines[proof.target], proof.claim === 'threat' ? 1 : 0);
  }
  assert.ok(found > 40 && found / tables < 0.5, `${found} de ${tables} aberturas têm prova`);
});

test('objeção: respeita os números, desmente a resposta e só cai com um número que a impede', () => {
  const rng = createRng(13);
  const tally = { seen: 0, held: 0, fallen: 0 };
  for (let k = 0; k < 400; k++) {
    const board = getBoard(['iniciante', '2-2', '5-1', '4-2'][k % 4]);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    const s = startGame(newGame(board.id), first, placeMines(board, board.threats, first, rng));
    if (s.status !== 'playing') continue;
    const view = visibleView(s);
    const numbers = board.cells.filter((i) => view.numbers[i] > 0);
    const evidence = numbers.filter(() => rng() < 0.15).slice(0, 4);
    if (!evidence.length) continue;
    const known = countAlone(view);
    const touched = [...new Set(evidence.flatMap((e) => board.neighbors[e].filter((n) => known[n] === UNKNOWN)))];
    if (!touched.length) continue;
    const target = touched[Math.floor(rng() * touched.length)];
    const around = (e, ghost) => board.neighbors[e].filter((n) => ghost.includes(n)).length;
    for (const claim of ['safe', 'threat']) {
      const r = judgeProof(view, { target, claim, evidence }, known);
      const objection = objectionTo(view, { target, claim, evidence }, known);
      if (r.outcome === 'proven') { assert.equal(objection, null, 'quem provou não deixa saída'); continue; }
      if (r.outcome !== 'open') continue;
      tally.seen++;
      assert.deepEqual(r.objection, objection);
      const { ghost, mines, clear } = objection;
      assert.equal(mines.includes(target), claim === 'safe', 'o arranjo contradiz a alegação');
      assert.equal(clear.includes(target), claim === 'threat');
      for (const e of evidence) assert.equal(around(e, ghost), view.numbers[e], 'cada número continua certo');
      for (const g of ghost) assert.equal(view.numbers[g], -1);
      assert.deepEqual(new Set(holdObjection(view, objection, { target, evidence }, known)), new Set(ghost), 'com os mesmos números ela fica como estava');
      // e com qualquer número a mais: ou ele a impede, ou ela o contenta também
      for (const extra of numbers.filter((n) => !evidence.includes(n))) {
        const more = [...evidence, extra];
        const held = holdObjection(view, objection, { target, evidence: more }, known);
        if (judgeProof(view, { target, claim, evidence: more }, known).outcome === 'proven') assert.equal(held, null, 'prova completa sempre derruba');
        if (!held) { tally.fallen++; continue; }
        tally.held++;
        for (const e of more) assert.equal(around(e, held), view.numbers[e]);
        for (const g of ghost) assert.ok(held.includes(g), 'ela não troca o que já mostrou');
        for (const c of clear) assert.ok(!held.includes(c));
        for (const h of held) assert.ok(h === target || more.some((e) => board.neighbors[e].includes(h)), 'só mostra o que fala dos números escolhidos');
      }
    }
  }
  assert.ok(tally.seen > 150 && tally.held > 100 && tally.fallen > 50, JSON.stringify(tally));
});

test('dica do corvo é sempre uma dedução verdadeira', () => {
  const rng = createRng(14);
  let hints = 0;
  let bare = 0;
  for (let k = 0; k < 120; k++) {
    const board = getBoard(['iniciante', '1-3', '3-2', '4-1'][k % 4]);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    const s = startGame(newGame(board.id), first, placeMines(board, board.threats, first, rng));
    if (s.status !== 'playing') continue;
    const view = visibleView(s);
    const hint = findHint(view);
    if (!hint) { const { known } = analyze(view); assert.ok(board.cells.every((i) => view.numbers[i] >= 0 || known[i] === UNKNOWN)); continue; }
    hints++;
    assert.equal(s.mines[hint.target], hint.claim === 'threat' ? 1 : 0);
    // até dois números explicam do zero; de três em diante, contando com o que é óbvio
    if (hint.evidence.length) assert.equal(readEvidence(view, hint.target, hint.evidence, hint.evidence.length > 2 ? countAlone(view) : undefined), hint.claim === 'threat' ? THREAT : SAFE);
    else bare++;
  }
  assert.ok(hints > 60);
  assert.ok(bare / hints < 0.06, `${bare} de ${hints} dicas sem mostrar os números`);
});

test('duelo: acertar mantém a vez, errar passa, maioria encerra e ela só lê o que está à vista', () => {
  const rng = createRng(15);
  for (const stage of STAGES.filter((s) => s.duel)) {
    const board = getBoard(stage.id);
    assert.equal(board.threats % 2, 1, 'total ímpar: não existe empate');
    for (let k = 0; k < 12; k++) {
      const first = board.cells[Math.floor(rng() * board.cells.length)];
      let d = newDuel(stage.id, placeMines(board, board.threats, first, rng), first);
      const frozen = d.mines.slice();
      let guard = 0;
      while (d.status === 'playing') {
        const view = duelView(d);
        assert.ok(!('mines' in view));
        const { index } = chooseStrike(view, stage.duel, rng);
        assert.equal(d.cells[index], CLOSED);
        const next = strike(d, index);
        assert.equal(next.turn === d.turn, Boolean(d.mines[index]));
        assert.equal(next.score[d.turn], d.score[d.turn] + (d.mines[index] ? 1 : 0));
        d = next;
        assert.ok(++guard < 300);
      }
      assert.equal(d.score[d.status === 'won' ? 'you' : 'her'], d.goal);
      assert.deepEqual([...d.mines], [...frozen]);
      assert.equal(strike(d, board.cells.find((i) => d.cells[i] === CLOSED) ?? 0), d);
    }
  }
});

// ---- a sequência, a virada e a paciência dela ----
// "v" você acertou o que dava para saber; "h" e "V", no chute (1 em 2 e 1 em 4); "x" você errou
// "a" ela acertou; "o" ela errou
const logOf = (text) => [...text].map((c) => ({ by: 'vhVx'.includes(c) ? 'you' : 'her', hit: 'vhVa'.includes(c), odds: { v: 1, h: 0.5, V: 0.25, x: 0.4 }[c] ?? null }));
const COMEBACK = 'vxaaoxaavxaaaoxaao' + 'VVvVVvVV'; // de 2 a 9 para 10 a 9

test('duelo: o registro conta a mesma história que o placar', () => {
  const rng = createRng(12);
  for (const stage of STAGES.filter((s) => s.duel)) for (let k = 0; k < 8; k++) {
    const board = getBoard(stage.id);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    let d = newDuel(stage.id, placeMines(board, board.threats, first, rng), first);
    let worst = 0;
    while (d.status === 'playing') {
      const { index } = chooseStrike(duelView(d), stage.duel, rng, d.turn === 'her' ? d.chain : 0);
      const odds = oddsOf(d, index);
      assert.ok(odds >= 0 && odds <= 1);
      if (odds === 1 || odds === 0) assert.equal(Boolean(d.mines[index]), odds === 1, 'certeza é certeza');
      const yours = d.turn === 'you';
      d = strike(d, index, yours ? odds : null);
      worst = Math.max(worst, d.score.her - d.score.you);
      const run = currentRun(d.log);
      assert.equal(run.hits, yours ? d.chain : 0, 'a sequência é só de quem joga');
      assert.ok(longestRun(d.log).hits >= run.hits);
    }
    assert.equal(d.log.length, d.move);
    assert.deepEqual(pathOf(d.log).at(-1), d.score);
    assert.equal(worstOf(d.log).gap, worst);
  }
});

test('sequência: conta os acertos, a sorte deles e a maior de todas', () => {
  assert.deepEqual(currentRun([]), { hits: 0, guesses: 0, odds: 1 });
  assert.deepEqual(currentRun(logOf('vVv')), { hits: 3, guesses: 1, odds: 0.25 });
  assert.equal(currentRun(logOf('vVvx')).hits, 0);
  assert.deepEqual(longestRun(logOf('vVvxovVx')), { hits: 3, guesses: 1, odds: 0.25 });
  assert.equal(longestRun(logOf('vvxoVV')).odds, 0.0625, 'no empate fica a mais improvável');
  assert.deepEqual([chanceOf(1), chanceOf(0.5), chanceOf(1 / 3204), chanceOf(1 / 3.8e6)], [null, null, '1 em 3.204', '1 em 3,8 milhões']);
});

test('virada: de 2 a 9 para 10 a 9 vale tanto quanto ganhar de longe', () => {
  const log = logOf(COMEBACK);
  const score = pathOf(log).at(-1);
  assert.deepEqual(score, { you: 10, her: 9 });
  const { you, her, gap, at } = worstOf(log);
  assert.deepEqual([you, her, gap, at], [2, 9, 7, 18]);
  const state = { log, score, status: 'won', last: { by: 'you', hit: true } };
  assert.equal(turnedAround(state), true);
  assert.equal(turnedAround({ ...state, status: 'lost' }), false);
  assert.deepEqual(leadsOf(stageById('3-4')).map((lead) => leapOf(state) >= lead), [true, true], 'as três maçãs');
  assert.equal(leapOf({ log: logOf('vvvvvvvvvv'), score: { you: 10, her: 0 } }), 10, 'quem nunca esteve atrás conta a vantagem');
  assert.equal(caughtUp({ log: log.slice(0, -1), score: { you: 9, her: 9 }, last: { by: 'you', hit: true } }), true);
  assert.equal(caughtUp({ log: logOf('av'), score: { you: 1, her: 1 }, last: { by: 'you', hit: true } }), false, 'empate comum não é virada');
  assert.deepEqual(scoreWords({ you: 2, her: 9 }), { you: 'dois', her: 'nove' });
});

test('paciência dela: só a sorte a tira do sério, e quanto mais improvável, pior', () => {
  const along = (text, read) => [...text].map((_, k) => read(logOf(text.slice(0, k + 1))));
  assert.deepEqual(along('vvvvvvvvvv', temperOf), Array(10).fill(0), 'dez acertos que dava para saber: nada');
  assert.deepEqual(along('hhhhhhhh', temperOf), [0, 1, 1, 2, 3, 3, 4, 4]);
  assert.deepEqual(along('VVVVV', temperOf), [0, 1, 2, 3, 4], 'no escuro, um degrau por acerto');
  assert.deepEqual(along('hvhvvhvvvh', temperOf), [0, 0, 1, 1, 1, 1, 1, 1, 1, 2], 'o que dava para saber não soma nem zera');
  assert.equal(temperOf([{ by: 'you', hit: true, odds: 0.02 }]), 0, 'um chute só acontece com qualquer um');
  assert.equal(temperOf(Array.from({ length: 3 }, () => ({ by: 'you', hit: true, odds: 0.75 }))), 0, 'quase certo não é sorte');
  assert.deepEqual([temperOf(logOf('hhhhx')), temperOf(logOf('VVVVVx')), temperOf(logOf('vvvvvvvvx'))], [1, 2, 0], 'no erro ela respira, mas não esquece a sorte');
  assert.equal(grudgeOf(logOf('VVVVVxaaovvx')), 2);
  assert.equal(temperOf(logOf('aaaaox')), 0, 'ganhando, ela não se irrita');
});

test('fios que a prendem: um a cada vez que a sorte dobra, nenhum por mérito', () => {
  const ties = (text) => tiesOf(logOf(text));
  assert.deepEqual(['v', 'vvvvvv', 'h', 'hh', 'hhh', 'hvvhvh', 'VV', 'VVVV'].map(ties), [0, 0, 0, 2, 3, 3, 4, 8]);
  assert.deepEqual(['VVVVx', 'VVVVxv', 'VVVVxaao'].map(ties), [0, 0, 0], 'no erro ela corta todos');
  assert.deepEqual(['v', 'h', 'x', 'a', 'hv'].map((text) => wasLucky(logOf(text))), [false, true, false, false, false]);
});

test('ela sabe separar chute de dedução: o que a mesa entrega nunca conta como sorte', () => {
  const rng = createRng(31);
  let sure = 0;
  let blind = 0;
  for (const stage of STAGES.filter((s) => s.duel)) for (let k = 0; k < 6; k++) {
    const board = getBoard(stage.id);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    let d = newDuel(stage.id, placeMines(board, board.threats, first, rng), first);
    while (d.status === 'playing') {
      // o raciocínio mais simples que existe já basta para não ser chute
      for (const i of certainThreats(duelView(d), 1)) { assert.equal(oddsOf(d, i), 1); sure++; }
      const closed = board.cells.filter((i) => d.cells[i] === CLOSED);
      const far = closed.find((i) => board.neighbors[i].every((n) => d.cells[n] !== OPEN));
      if (far !== undefined && certainThreats(duelView(d), 3).length < board.threats - d.score.you - d.score.her) { if (oddsOf(d, far) < 1) blind++; }
      d = strike(d, chooseStrike(duelView(d), stage.duel, rng, d.chain).index);
    }
  }
  assert.ok(sure > 200 && blind > 200, `${sure} certas, ${blind} no escuro`);
});

test('falas do duelo: toda cena tem fala, e nenhuma fica com lacuna', () => {
  const pick = createLinePicker(LINES);
  const seen = new Set();
  const read = (text, extra) => { const log = logOf(text); const { by, hit } = log.at(-1); const scene = readDuel({ log, score: pathOf(log).at(-1), last: { by, hit }, ...extra }, () => 0.9); seen.add(scene); return scene; };
  assert.deepEqual([read('v'), read('vvvvvvvv'), read('hhhv')], ['duelHit', 'duelHit', 'duelHit'], 'o que dava para saber ela comenta calma');
  assert.deepEqual([read('V'), read('hhh'), read('hhhh'), read('VVVV'), read('VVVVV')], ['luck', 'rage1', 'rage2', 'rage3', 'rage4']);
  assert.deepEqual([read('x'), read('vvvvx'), read('hhhx'), read('a'), read('o')], ['duelMiss', 'duelMiss', 'duelBroke', 'duelHers', 'duelSlip']);
  assert.equal(read('aaavvv'), 'duelEven');
  assert.equal(readDuel({ log: logOf('VVV'), score: { you: 3, her: 0 }, last: { by: 'you', hit: true } }, () => 0), 'luck');
  for (const scene of [...seen, 'luck', 'duelLost', 'duelTurned']) for (let k = 0; k < 12; k++) {
    const line = pick(scene, scoreWords({ you: 2, her: 9 }));
    assert.ok(line && !/[{}]/.test(line.text), scene);
  }
  assert.equal(pick('duelLost', scoreWords({ you: 2, her: 9 })).text, 'Eu tinha nove.');
});

test('campanha: guarda a maior sequência e a maior virada de cada duelo', () => {
  const win = { apples: [true, false, false], seconds: 90 };
  let p = record(EMPTY, '1-4', { ...win, hits: 3, turn: null });
  assert.deepEqual([resultOf(p, '1-4').hits, resultOf(p, '1-4').turn, hasTurned(p)], [3, undefined, false]);
  p = record(p, '1-4', { ...win, hits: 6, turn: { you: 1, her: 5 } });
  p = record(p, '1-4', { ...win, hits: 2, turn: { you: 0, her: 3 } });
  assert.deepEqual([resultOf(p, '1-4').hits, resultOf(p, '1-4').turn, hasTurned(p)], [6, { you: 1, her: 5 }, true]);
  p = record(p, '1-4', { ...win, hits: 2, turn: { you: 0, her: 6 } });
  assert.deepEqual(resultOf(p, '1-4').turn, { you: 0, her: 6 });
  assert.ok(!('hits' in resultOf(record(EMPTY, '1-1', win), '1-1')), 'caso comum não ganha campo a mais');
});

test('primeiro duelo: ela pega uma à vista, erra a seguinte e deixa duas para quem joga', () => {
  for (const id of ['1-4', 'treino']) {
    const board = getBoard(id);
    for (let seed = 1; seed <= 60; seed++) {
      const rng = createRng(seed);
      const deal = () => { const first = board.cells[Math.floor(rng() * board.cells.length)]; return newDuel(id, placeMines(board, board.threats, first, rng), first, 'her'); };
      const { state, script } = findOpening(deal, rng);
      assert.equal(script.length, 2);
      assert.ok(certainThreats(duelView(state), 1).includes(script[0]), 'a primeira já estava nos números');
      const one = strike(state, script[0]);
      assert.deepEqual([one.last.hit, one.turn, one.chain], [true, 'her', 1]);
      const two = strike(one, script[1]);
      assert.deepEqual([two.last.hit, two.turn, two.score], [false, 'you', { you: 0, her: 1 }]);
      assert.ok(certainThreats(duelView(two), 1).length >= 2);
      const hint = findHint(duelView(two), () => false, THREAT);
      assert.equal(two.mines[hint.target], 1);
      assert.equal(hint.claim, 'threat');
    }
  }
});

test('duelo: depois de algumas seguidas ela espia uma casa improvável em vez de emendar', () => {
  const stage = stageById('2-4');
  const board = getBoard(stage.id);
  const rng = createRng(5);
  let hits = 0;
  let tries = 0;
  for (let k = 0; k < 200; k++) {
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    const d = newDuel(stage.id, placeMines(board, board.threats, first, rng), first, 'her');
    const { index, sure } = chooseStrike(duelView(d), stage.duel, rng, stage.duel.most);
    assert.equal(sure, false);
    tries++;
    hits += d.mines[index];
  }
  assert.ok(hits / tries < 0.2, `acertou ${hits} de ${tries} mesmo satisfeita`);
});

test('campanha: fase desconhecida não tem próxima', () => {
  assert.equal(nextStage('treino'), null);
  assert.equal(nextStage('5-4'), null);
  assert.equal(nextStage('1-4').id, '2-1');
});

// uma partida pronta e um atalho para mexer na prova
function table(rows, start, options = {}) {
  const base = customGame(rows);
  let s = reduceCase(createCase({ stage: base.base.board, ...options }), { type: 'start', index: start, mines: base.mines, verified: true });
  return {
    get state() { return s; },
    act(action) { s = reduceCase(s, action); return s; },
    proof(step, extra) { s = reduceCase(s, { type: 'proof', step, ...extra }); return s.proof; },
    sign(target, claim, evidence, extra) {
      this.proof('toggle', { active: true });
      this.proof('pick', { index: target });
      this.proof('claim', { claim });
      evidence.forEach((index) => this.proof('pick', { index }));
      return this.proof('sign', extra).result?.outcome ?? null;
    },
  };
}

const WALL = ['x.x..x', '......', '......']; // 1 2 1 encostado na esquerda

test('sessão: nada é julgado antes da assinatura, e ela pede três números', () => {
  const t = table(WALL, 12, { limit: 200 });
  t.proof('toggle');
  t.proof('pick', { index: 6 });
  assert.equal(t.state.proof.evidence.length, 0, 'número antes da casa não entra');
  t.proof('pick', { index: 1 }); t.proof('claim', { claim: 'safe' }); t.proof('pick', { index: 6 }); t.proof('pick', { index: 7 });
  assert.equal(isReady(t.state.proof), false);
  assert.equal(t.proof('sign').result, null, 'com dois números não dá para assinar');
  t.proof('pick', { index: 8 });
  assert.equal(isReady(t.state.proof), true);
  assert.equal(t.state.proof.result, null, 'as pistas bastam, mas ninguém assinou');
  assert.equal(t.proof('sign').result.outcome, 'proven');
  assert.deepEqual([[...t.state.game.cells.slice(0, 4)], t.state.notes.length, t.state.bonus, t.state.proof.active], [[MARKED, OPEN, MARKED, OPEN], 1, 30, false]);
  assert.deepEqual(t.state.notes[0].numbers, [1, 2, 1]);
});

test('sessão: assinar o contrário do que os números dizem gasta a casa', () => {
  const t = table(WALL, 12);
  assert.equal(t.sign(1, 'threat', [6, 7, 8]), 'refuted');
  assert.deepEqual([t.state.spent, t.state.doubted, t.state.notes.length, t.state.game.cells[1]], [[1], [], 0, CLOSED]);
  assert.equal(t.proof('claim', { claim: 'safe' }).claim, 'threat', 'não dá para trocar a resposta depois');
  assert.equal(t.proof('sign').result.outcome, 'refuted');
  assert.equal(refusalOf(t.state, 1), 'spent');
  t.proof('clear');
  assert.equal(t.sign(1, 'safe', [6, 7, 8]), null, 'a mesma casa não vale de novo');
  const lesson = table(WALL, 12);
  assert.equal(lesson.sign(1, 'threat', [6, 7, 8], { lenient: true }), 'refuted');
  lesson.proof('clear');
  assert.equal(lesson.sign(1, 'safe', [6, 7, 8]), 'proven', 'na aula dá para tentar outra vez');
});

test('sessão: prova com brecha vira objeção, que cai com o número que faltava', () => {
  const t = table(WALL, 12);
  assert.equal(t.sign(1, 'safe', [6, 7, 9]), null, 'nada é recusado ainda');
  let { proof } = t.state;
  assert.deepEqual([proof.target, proof.claim, proof.evidence, proof.active], [1, 'safe', [6, 7, 9], true], 'a frase fica como estava');
  assert.deepEqual([[...proof.objection.ghost].sort(), proof.objection.answered, isFacing(proof)], [[1, 2], false, true]);
  assert.deepEqual([t.state.doubted, t.state.spent, t.state.streak], [[1], [], 0]);
  assert.equal(isReady(proof), false);
  const before = t.state;
  assert.equal(t.proof('sign') && t.state, before, 'assinar de novo do mesmo jeito não faz nada');
  // tirar números não responde; pôr o que ela não consegue contentar, sim
  t.proof('pick', { index: 9 });
  assert.equal(isFacing(t.state.proof), true);
  t.proof('pick', { index: 8 });
  proof = t.state.proof;
  assert.deepEqual([proof.objection.ghost, proof.objection.answered, isReady(proof), t.state.doubted], [[], true, true, []]);
  t.proof('pick', { index: 8 });
  assert.deepEqual([[...t.state.proof.objection.ghost].sort(), isFacing(t.state.proof), t.state.doubted], [[1, 2], true, [1]], 'tirou a resposta, o furo volta');
  t.proof('pick', { index: 8 });
  assert.equal(t.proof('sign').result.outcome, 'proven');
  assert.deepEqual([t.state.notes.length, t.state.spent], [1, []]);
});

test('sessão: quem responde segue no debate; quem larga a pergunta e volta com outro furo perde a casa', () => {
  const t = table(WALL, 12);
  assert.equal(t.sign(4, 'threat', [6, 10, 11]), null);
  assert.ok(isFacing(t.state.proof) && !t.state.proof.objection.ghost.includes(4), 'ela mostra um arranjo em que a casa é segura');
  // desistir não custa nada, mas a pergunta fica
  t.proof('clear');
  assert.deepEqual([t.state.proof.objection, t.state.doubted, t.state.spent], [null, [4], []]);
  assert.equal(refusalOf(t.state, 4), null);
  const again = unpackCase(JSON.parse(JSON.stringify(packCase(t.state))));
  assert.deepEqual([again.doubted, again.spent, again.told], [[4], [], {}]);
  assert.equal(t.sign(4, 'safe', [6, 10, 11]), 'open');
  assert.deepEqual([t.state.spent, t.state.proof.objection, refusalOf(t.state, 4)], [[4], null, 'spent']);
  assert.ok(t.state.proof.result.ghost.includes(4), 'e mostra por onde ainda passava');
  // trocar a resposta desfaz a objeção: ela era contra a outra. Mas não a pergunta
  const other = table(WALL, 12);
  other.sign(1, 'safe', [6, 7, 9]);
  assert.equal(other.proof('claim', { claim: 'safe' }).objection.answered, false, 'a mesma resposta não muda nada');
  assert.equal(other.proof('claim', { claim: 'threat' }).objection, null);
  assert.equal(other.proof('sign').result.outcome, 'open');
  assert.deepEqual(other.state.spent, [1]);
  // na aula nunca encerra
  const lesson = table(WALL, 12);
  for (let k = 0; k < 3; k++) {
    assert.equal(lesson.sign(1, 'safe', [6, 7, 9], { lenient: true }), null);
    assert.equal(isFacing(lesson.state.proof), true);
    lesson.proof('clear');
  }
  assert.deepEqual([lesson.state.doubted, lesson.state.spent], [[1], []]);
});

// Joga centenas de debates: assina com números ao acaso e responde a cada furo com
// um número que o derruba, trocando os que sobram, até ela não ter o que dizer.
test('sessão: respondendo a cada pergunta, a prova certa sempre é aceita e nada se perde', () => {
  const rng = createRng(77);
  const any = (list) => list[Math.floor(rng() * list.length)];
  const rounds = [];
  for (let k = 0; k < 1400 && rounds.length < 150; k++) {
    const stage = STAGES.filter((s) => !s.duel)[k % 15];
    const board = getBoard(stage.id);
    const first = any(board.cells);
    let s = reduceCase(createCase({ stage: stage.id }), { type: 'start', index: first, mines: placeMines(board, stage.threats, first, rng), verified: true });
    if (s.game.status !== 'playing') continue;
    const view = visibleView(s.game);
    const found = findProof(view, countAlone(view));
    if (!found) continue;
    const { target, claim, evidence: core } = found;
    const act = (step, extra) => { s = reduceCase(s, { type: 'proof', step, ...extra }); };
    act('toggle'); act('pick', { index: target }); act('claim', { claim });
    // um número certo e o resto ao acaso: faltam dois ou três
    const clues = board.cells.filter((i) => view.numbers[i] > 0 && !core.includes(i));
    if (clues.length < 2) continue;
    act('pick', { index: any(core) });
    while (s.proof.evidence.length < FEWEST) act('pick', { index: any(clues.filter((i) => !s.proof.evidence.includes(i))) });
    let signed = 0;
    for (; signed < 12 && s.proof.result === null; signed++) {
      act('sign');
      if (!isFacing(s.proof)) continue;
      assert.deepEqual([s.spent, s.doubted], [[], [target]]);
      const answer = core.find((i) => {
        if (s.proof.evidence.includes(i)) return false;
        return holdObjection(view, s.proof.objection, { target, evidence: [...s.proof.evidence.slice(0, FEWEST), i] }, countAlone(view)) === null;
      });
      assert.notEqual(answer, undefined, 'sempre há na mesa um número que responde');
      if (s.proof.evidence.length === MOST) act('pick', { index: s.proof.evidence.find((i) => !core.includes(i)) });
      act('pick', { index: answer });
      assert.deepEqual([isFacing(s.proof), s.doubted], [false, []], 'respondida, a pergunta some da casa');
    }
    assert.equal(s.proof.result.outcome, 'proven');
    assert.deepEqual([s.spent, s.notes.length], [[], 1]);
    rounds.push(signed);
  }
  assert.ok(rounds.length >= 100 && rounds.some((n) => n > 2), `${rounds.length} debates, até ${Math.max(...rounds)} assinaturas`);
});

// A mesa que o Lobo mandou: 2 1 1 na linha, 1 embaixo do 2. A casa acima do
// primeiro 1 é segura, e o número que fecha a prova é o 1 de baixo.
test('sessão: a mesa da captura, do jeito que foi jogada', () => {
  const rows = ['  #####', '  #####', '##2111#', '##1001#', '##2111#', '####2##', '#######', '#######'];
  const cols = 7;
  const id = 'captura';
  const [target, two, one, next, below] = [11, 16, 17, 18, 23];
  const numbers = rows.flatMap((r) => [...r].map((c) => (/\d/.test(c) ? Number(c) : -1)));
  defineBoard({ id, cols, rows: rows.length, threats: 1, shape: rows.map((r) => r.replace(/[^ ]/g, '#').replace(/ /g, '.')) });
  const board = getBoard(id);
  // uma distribuição qualquer que dê esses mesmos números
  const closed = board.cells.filter((i) => numbers[i] < 0);
  const fits = (mines, i) => board.neighbors[i].filter((n) => mines.has(n)).length;
  const clues = board.cells.filter((i) => numbers[i] >= 0);
  const edge = closed.filter((i) => board.neighbors[i].some((n) => numbers[n] >= 0));
  const search = (k, mines) => {
    if (clues.some((i) => fits(mines, i) > numbers[i])) return null;
    if (k === edge.length) return clues.every((i) => fits(mines, i) === numbers[i]) ? mines : null;
    return search(k + 1, new Set([...mines, edge[k]])) ?? search(k + 1, mines);
  };
  const mines = Uint8Array.from(numbers, () => 0);
  for (const i of search(0, new Set())) mines[i] = 1;
  defineBoard({ id, cols, rows: rows.length, threats: mines.reduce((a, b) => a + b, 0), shape: rows.map((r) => r.replace(/[^ ]/g, '#').replace(/ /g, '.')) });
  let s = reduceCase(createCase({ stage: id }), { type: 'start', index: 24, mines, verified: true });
  s = reduceCase(s, { type: 'open', index: 39, judgement: { verdict: 'sound' } }); // o 2 solto lá embaixo
  const act = (step, extra) => { s = reduceCase(s, { type: 'proof', step, ...extra }); return s.proof; };
  const visible = visibleView(s.game).numbers;
  assert.deepEqual(board.cells.map((i) => visible[i]), board.cells.map((i) => numbers[i]), 'é a mesma mesa');
  assert.equal(mines[target], 0);
  act('toggle'); act('pick', { index: target }); act('claim', { claim: 'safe' });
  for (const index of [two, one, next]) act('pick', { index });
  assert.equal(isFacing(act('sign')), true, 'com os três da linha ainda há uma brecha');
  assert.deepEqual([...s.proof.objection.ghost].sort((a, b) => a - b), [11, 15, 22], 'as duas à esquerda do 2 e a casa');
  assert.deepEqual([s.spent, s.game.status], [[], 'playing'], 'e ninguém perde nada por isso');
  assert.equal(isFacing(act('pick', { index: below })), false, 'o 1 de baixo não aceita as duas');
  assert.equal(act('sign').result.outcome, 'proven');
  assert.equal(s.game.cells[target], OPEN);
});

test('sessão: caso guardado por versão antiga volta sem os campos novos, ou é descartado', () => {
  const t = table(WALL, 12);
  const saved = JSON.parse(JSON.stringify(packCase(t.state)));
  delete saved.spent;
  delete saved.doubted;
  delete saved.proof.objection;
  delete saved.told;
  const again = unpackCase(saved);
  assert.deepEqual([again.spent, again.doubted, again.told], [[], [], {}]);
  assert.deepEqual([isFacing(again.proof), isReady(again.proof), again.proof], [false, false, createCase({ stage: again.stage }).proof]);
  assert.equal(refusalOf(again, 1), null);
  const other = { ...saved, game: { ...saved.game, mines: saved.game.mines.replace('1', '0') } };
  assert.throws(() => unpackCase(other), /outra versão/);
});

test('sessão: a frase aceita no máximo quatro números', () => {
  const t = table(WALL, 12);
  t.proof('toggle'); t.proof('pick', { index: 1 }); t.proof('claim', { claim: 'safe' });
  for (const index of [6, 7, 8, 9, 10]) t.proof('pick', { index });
  assert.deepEqual(t.state.proof.evidence, [6, 7, 8, 9]);
  t.proof('pick', { index: 7 });
  assert.deepEqual(t.state.proof.evidence, [6, 8, 9], 'clicar de novo tira');
});

test('sessão: um raciocínio só nunca rende duas provas', () => {
  const rng = createRng(31);
  let made = 0;
  for (let k = 0; k < 450; k++) {
    const stage = STAGES.filter((s) => !s.duel)[k % 15];
    const board = getBoard(stage.id);
    const first = board.cells[Math.floor(rng() * board.cells.length)];
    let s = reduceCase(createCase({ stage: stage.id }), { type: 'start', index: first, mines: placeMines(board, stage.threats, first, rng), verified: true });
    if (s.game.status !== 'playing') continue;
    const view = visibleView(s.game);
    const found = findProof(view, countAlone(view));
    assert.equal(provable(s), found !== null);
    if (!found) continue;
    for (const action of [{ step: 'toggle' }, { step: 'pick', index: found.target }, { step: 'claim', claim: found.claim }, ...found.evidence.map((index) => ({ step: 'pick', index })), { step: 'sign' }]) s = reduceCase(s, { type: 'proof', ...action });
    assert.equal(s.proof.result.outcome, 'proven');
    if (s.game.status !== 'playing') continue;
    made++;
    const after = visibleView(s.game);
    assert.deepEqual(settledBy(after, s.proof.result.core, countAlone(after)), [], 'os mesmos números não provam mais nada');
  }
  assert.ok(made > 12, `${made} provas`);
});

test('sessão: o que o corvo mostrou não vale prova, nem o que sai dos mesmos números', () => {
  const t = table(WALL, 12);
  const view = visibleView(t.state.game);
  const hint = { target: 1, claim: 'safe', evidence: [6, 7, 8] };
  assert.equal(refusalOf(t.state, 1), null);
  t.act({ type: 'hint', hint });
  assert.equal(t.state.hints, 2);
  const given = settledBy(view, hint.evidence, countAlone(view)).map(([i]) => i);
  assert.deepEqual(given.sort(), [0, 1, 2, 3]);
  for (const i of given) assert.equal(refusalOf(t.state, i), 'told');
  assert.equal(t.sign(hint.target, hint.claim, hint.evidence), null);
});

test('maçãs: resolver, sem chutar e provar o bastante', () => {
  const won = { game: { status: 'won' }, tally: { guess: 0 }, notes: [1, 2] };
  assert.deepEqual(applesOf(won, 2), [true, true, true]);
  assert.deepEqual(applesOf({ ...won, tally: { guess: 1 } }, 3), [true, false, false]);
  assert.deepEqual(applesOf({ ...won, game: { status: 'lost' } }, 1), [false, false, false]);
});

test('fios: três provas torcem um extra, e nenhuma prova se perde com o carretel cheio', () => {
  let p = EMPTY;
  for (let k = 1; k < STRANDS; k++) { p = earnStrand(p); assert.deepEqual([p.strands, p.threads], [k, 0]); }
  p = earnStrand(p);
  assert.deepEqual([p.strands, p.threads], [0, 1]);
  assert.equal(loseStrand(p).strands, 0, 'errar nunca tira um fio extra');
  assert.equal(loseStrand(earnStrand(p)).strands, 0);
  p = { ...EMPTY, threads: SPOOL };
  for (let k = 0; k < 5; k++) p = earnStrand(p);
  assert.deepEqual([p.strands, p.threads], [STRANDS, SPOOL], 'os três ficam esperando vaga');
  p = cutThread(p);
  assert.deepEqual([p.strands, p.threads], [0, SPOOL], 'e viram fio assim que ela aparece');
  p = cutThread({ ...EMPTY, strands: 2, threads: 1 });
  assert.deepEqual([p.strands, p.threads, p.last], [2, 0, EMPTY.last]);
});

test('aula de provas: cada passo pedido funciona, e a última casa só sai juntando números', () => {
  const { board, steps, yarn } = LESSONS.proof;
  let s = reduceCase(createCase({ stage: board.id }), { type: 'start', index: board.start, mines: board.mines, veil: null, verified: true });
  for (const index of board.opened) s = reduceCase(s, { type: 'open', index, judgement: { verdict: 'sound' } });
  let threads = yarn;
  let signed = 0;
  for (const step of steps) {
    if (step.do) {
      const before = s;
      s = reduceCase(s, step.do.type === 'open' ? { ...step.do, spare: threads.threads > 0, judgement: { verdict: 'sound' } } : step.do);
      assert.notEqual(s, before, JSON.stringify(step.do));
      if (step.do.step === 'sign') {
        signed++;
        if (signed === 1) assert.deepEqual([isFacing(s.proof), [...s.proof.objection.ghost].sort()], [true, [1, 2]], 'a primeira tem um furo');
        else { assert.equal(s.proof.result.outcome, 'proven'); threads = earnStrand(threads); }
      }
      if (step.do.type === 'open') { assert.deepEqual(s.game.last.hit, [step.do.index], 'o fio extra é gasto aqui'); threads = cutThread(threads); }
    }
    if (step.solve !== undefined) {
      assert.equal(refusalOf(s, step.solve), null);
      const view = visibleView(s.game);
      const value = readEvidence(view, step.solve, [33, 34, 35], countAlone(view));
      assert.equal(value, SAFE);
    }
    assert.equal(s.game.status, 'playing');
  }
  assert.deepEqual([threads, signed], [{ strands: 0, threads: 0 }, 2]);
});

test('campanha: fases abrem em sequência e guardam o melhor resultado', () => {
  let p = EMPTY;
  assert.equal(isOpen(p, '1-1'), true);
  assert.equal(isOpen(p, '1-2'), false);
  p = record(p, '1-1', { apples: [true, false, true], seconds: 80 });
  assert.equal(isOpen(p, '1-2'), true);
  assert.equal(isOpen(p, '1-3'), false);
  assert.equal(upNext(p), '1-2');
  p = record(p, '1-1', { apples: [true, true, false], seconds: 95 });
  assert.deepEqual(resultOf(p, '1-1'), { apples: [true, true, true], seconds: 80, wins: 2 });
  assert.equal(countApples(p), 3);
  assert.equal(isOpen({ ...p, all: true }, '5-4'), true);
});

// roda o ritmo por alguns segundos com um aparelho de mentira
function runPace(pace, seconds, frameTime) {
  const seen = [];
  for (let t = 0, n = 0; t < seconds; n++) {
    const dt = Math.max(1 / 60, frameTime(pace.ratio(), t, n));
    if (pace.tick(dt)) seen.push([Math.round(t), pace.ratio()]);
    t += dt;
  }
  return seen;
}

test('ritmo: engasgos soltos e troca de aba não mexem na imagem', () => {
  const pace = createPace();
  const seen = runPace(pace, 120, (_, t, n) => (n % 30 === 0 ? 0.2 : n === 700 ? 40 : 0.016));
  assert.deepEqual(seen, []);
});

test('ritmo: placa lenta desce até ficar fluida e para de oscilar', () => {
  const pace = createPace();
  const cost = (ratio) => 0.004 + 0.034 * ratio * ratio;
  const seen = runPace(pace, 1200, cost);
  assert.ok(cost(pace.ratio()) <= 1 / 38, `parou em ${pace.ratio()}`);
  assert.ok(seen.length <= 24, `mudou ${seen.length} vezes em vinte minutos`);
});

test('ritmo: preso em 30 quadros pelo navegador, volta à imagem nítida e fica', () => {
  const pace = createPace();
  const seen = runPace(pace, 600, () => 1 / 30);
  assert.equal(pace.ratio(), 1);
  assert.ok(seen.at(-1)[0] < 12, `ainda mexia aos ${seen.at(-1)[0]} s`);
});

test('ritmo: lentidão passageira não deixa a imagem borrada para sempre', () => {
  const pace = createPace();
  const seen = runPace(pace, 300, (_, t) => (t < 6 ? 0.045 : 0.0167));
  assert.equal(pace.ratio(), 1);
  assert.ok(seen.at(-1)[0] < 120, `voltou só aos ${seen.at(-1)[0]} s`);
});
