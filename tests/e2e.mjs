// Testes no navegador real: node tests/e2e.mjs [parte do nome de um teste]
// O desenho fica parado; o relógio da página e o mundo avançam sob controle.
import assert from 'node:assert/strict';
import { openGame } from '../tools/driver.mjs';

const KNOWN = { 'black-note:preferencias': { seen: { asked: true } } };
const ALL = { ...KNOWN, 'black-note:campanha': { stages: {}, last: '1-1', all: true } };
const tests = [];
const test = (name, options, run) => tests.push({ name, options, run });

async function start(options) {
  const g = await openGame({ width: 1280, height: 720, clock: true, storage: KNOWN, ...options });
  const { page } = g;
  await page.evaluate(() => jogo.world.stop());
  const api = {
    ...g,
    async tick(seconds) {
      for (let t = 0; t < seconds; t += 0.25) {
        await page.clock.runFor(250);
        await page.evaluate(() => { for (let k = 0; k < 8; k++) jogo.world.advance(1 / 32); });
      }
    },
    run: () => page.evaluate(() => { const { run } = jogo.app.ui.get(); return run && JSON.parse(JSON.stringify(run, (k, v) => (v instanceof Uint8Array ? [...v] : v))); }),
    app: (name, ...args) => page.evaluate(([n, a]) => { jogo.app[n](...a); }, [name, args]),
    known: (what) => page.evaluate(async (what) => {
      const solver = await import('/site/js/engine/solver.js');
      const { visibleView } = await import('/site/js/engine/game.js');
      const { game } = jogo.app.ui.get().run.state;
      const { known } = solver.analyze(visibleView(game));
      return [...known.keys()].filter((i) => known[i] === solver[what] && game.cells[i] === 0);
    }, what),
    // abre o que é óbvio até sobrar algo a provar; devolve a prova e uma casa óbvia
    toProof: () => page.evaluate(async () => {
      const { SAFE, UNKNOWN, analyze, countAlone, pairFacts } = await import('/site/js/engine/solver.js');
      const { visibleView } = await import('/site/js/engine/game.js');
      const { findProof } = await import('/site/js/engine/deduction.js');
      const { getBoard } = await import('/site/js/engine/board.js');
      const { app } = jogo;
      for (let k = 0; k < 300; k++) {
        const { state } = app.ui.get().run;
        const board = getBoard(state.game.board);
        const { cells } = board;
        const view = visibleView(state.game);
        const known = countAlone(view, state.told);
        const easy = cells.filter((i) => known[i] !== UNKNOWN && view.numbers[i] < 0 && !state.game.proofs[i]);
        const found = findProof(view, known, (i) => state.spent.includes(i));
        const threat = cells.find((i) => state.game.mines[i] && state.game.cells[i] === 0);
        if (found) return { ...found, easy: easy[0] ?? [...pairFacts(board, view.numbers, known).keys()][0] ?? null, threat };
        const sure = analyze(view).known;
        const free = easy.find((i) => known[i] === SAFE) ?? cells.find((i) => sure[i] === SAFE && view.numbers[i] < 0);
        if (free === undefined) return null;
        app.flip(free);
      }
      return null;
    }),
    campaign: () => page.evaluate(() => JSON.parse(localStorage.getItem('black-note:campanha') ?? '{}')),
    async clickCell(i, options) {
      const p = await page.evaluate((k) => { jogo.world.advance(0); const q = jogo.world.project(k, 0.2); return { ...q, back: jogo.world.pick(q.x, q.y) }; }, i);
      assert.equal(p.back, i, `a casa ${i} deveria estar visível e clicável`);
      await page.mouse.click(p.x, p.y, options);
    },
  };
  return api;
}

test('menu: fases à vista, trancadas não jogam, cenário acompanha a escolha', {}, async (g) => {
  const { page } = g;
  assert.equal(await page.locator('.node').count(), 20);
  assert.equal(await page.locator('.node[data-open="true"]').count(), 1);
  await page.click('.node >> nth=9');
  await g.tick(0.5);
  assert.equal(await page.locator('.info .play').count(), 0);
  assert.match(await page.locator('.go.locked').innerText(), /Fechada/);
  await page.keyboard.press('ArrowRight');
  assert.equal((await g.ui()).selected, '3-3');
  await page.click('text=Abrir todas as fases');
  assert.equal(await page.locator('.node[data-open="true"]').count(), 20);
  assert.equal(await page.locator('.info .play').count(), 1);
});

test('primeira vez: pergunta uma vez e respeita a resposta', { storage: null }, async (g) => {
  await g.page.click('.info .play');
  assert.equal((await g.ui()).panel, 'first');
  await g.page.click('.panel .play');
  assert.equal((await g.ui()).screen, 'game');
  await g.app('goTitle');
  await g.page.click('.info .play');
  assert.equal((await g.ui()).screen, 'game');
});

test('caso: primeiro clique seguro, marcar, abrir vizinhos, vencer, próxima fase', {}, async (g) => {
  const { page } = g;
  await page.click('.info .play');
  await g.tick(4);
  assert.equal(await page.locator('.tool.prove').isDisabled(), true, 'nada a provar, nada a apertar');
  await page.keyboard.press('d');
  assert.equal((await g.run()).state.proof.active, false);
  await g.clickCell(24);
  let { state } = await g.run();
  assert.equal(state.game.status, 'playing');
  assert.ok(state.game.last.cells.length > 1, 'abre uma região');
  assert.equal(state.verified, true);
  await g.tick(1);
  const [mine] = await g.known('THREAT');
  await g.clickCell(mine, { button: 'right' });
  assert.equal((await g.run()).state.game.cells[mine], 2);
  await g.clickCell(mine);
  assert.equal((await g.run()).state.game.cells[mine], 2, 'casa marcada não abre');
  await g.clickCell(mine, { button: 'right' });
  assert.equal((await g.run()).state.game.cells[mine], 0);
  await g.clickCell(mine, { button: 'right' });
  // abrir em volta de um número cujas ameaças já estão todas marcadas
  const around = await page.evaluate(async () => {
    const { canOpenAround } = await import('/site/js/engine/game.js');
    const { game } = jogo.app.ui.get().run.state;
    return [...game.cells.keys()].find((i) => game.cells[i] === 1 && canOpenAround(game, i)) ?? null;
  });
  if (around !== null) {
    const before = (await g.run()).state.game.turn;
    await g.clickCell(around);
    assert.ok((await g.run()).state.game.turn > before);
  }
  for (let k = 0; k < 60; k++) {
    if ((await g.run()).state.game.status !== 'playing') break;
    const [safe] = await g.known('SAFE');
    assert.notEqual(safe, undefined, 'fase sempre tem saída por lógica');
    await g.clickCell(safe);
    await g.tick(0.25);
  }
  ({ state } = await g.run());
  assert.equal(state.game.status, 'won');
  await g.tick(4);
  const { ended } = await g.run();
  assert.deepEqual(ended.apples, [true, true, false]);
  assert.match(await page.locator('.result h2').innerText(), /Caso encerrado/);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:campanha')).stages['1-1'].wins), 1);
  await page.click('.result .play');
  assert.equal((await g.ui()).selected, '1-2');
});

test('derrota mostra a cena dela, recomeça limpo e não salva partida perdida', {}, async (g) => {
  const { page } = g;
  await g.app('play');
  await g.tick(4);
  await g.clickCell(24);
  await g.tick(1);
  const [mine] = await g.known('THREAT');
  await g.clickCell(mine);
  assert.equal((await g.run()).state.game.status, 'lost');
  assert.equal(await page.evaluate(() => localStorage.getItem('black-note:partida')), null);
  await g.tick(5);
  assert.match(await page.locator('.result h2').innerText(), /Fim da linha/);
  await page.click('.result .play');
  await g.tick(2);
  const { state, ended } = await g.run();
  assert.equal(state.game.status, 'idle');
  assert.equal(state.attempt, 2);
  assert.equal(ended, null);
  assert.equal(await page.evaluate(() => jogo.app.clock.elapsed()), 0);
});

test('prova: recusa o óbvio, pede três números, só vale assinada e vira um fio', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '1-2');
  await g.tick(4);
  await g.app('flip', 34);
  const { target, claim, evidence, easy } = await g.toProof();
  await g.tick(1);
  assert.equal(await page.locator('.tool.prove').getAttribute('data-lit'), 'true', 'o botão acende quando há o que provar');
  await page.keyboard.press('d');
  assert.equal(await page.locator('.sentence').getAttribute('data-missing'), 'cell');
  if (easy !== null) {
    await g.clickCell(easy);
    assert.equal((await g.run()).state.proof.target, null, 'casa óbvia não entra');
    await g.tick(0.5);
  }
  await g.clickCell(target);
  assert.equal(await page.locator('.sentence').getAttribute('data-missing'), 'answer');
  assert.equal(await page.locator('.clue.empty').count(), 3, 'três lacunas à vista');
  await page.keyboard.press(claim === 'threat' ? 'a' : 's');
  for (const index of evidence.slice(0, 2)) await g.app('proof', 'pick', { index });
  assert.equal(await page.locator('.sign').isDisabled(), true);
  for (const index of evidence.slice(2)) await g.app('proof', 'pick', { index });
  assert.equal((await g.run()).state.proof.result, null, 'nada acontece antes de assinar');
  await page.click('.sign');
  let now = await g.run();
  assert.equal(now.state.proof.result.outcome, 'proven');
  assert.deepEqual([now.state.notes.length, now.state.proof.active, now.flights.length, now.yarn.strands], [1, false, 1, 0], 'o fio ainda voa');
  assert.equal((await g.campaign()).strands, 1, 'mas já está guardado');
  assert.equal(await page.locator('.sentence').getAttribute('data-outcome'), 'proven');
  await g.tick(1);
  now = await g.run();
  assert.deepEqual([now.flights.length, now.yarn.strands], [0, 1]);
  assert.equal(await page.locator('.strand[data-on="true"]').count(), 1);
  await g.tick(1.5);
  assert.equal(await page.locator('.sentence').count(), 0, 'provou, volta a jogar');
  await page.keyboard.press('Escape');
  assert.equal((await g.ui()).panel, 'pause');
  assert.match(await page.locator('.goals').innerText(), /1 prova/);
  assert.equal(await page.locator('.goals li >> nth=2').getAttribute('data-on'), 'true');
});

test('prova errada: risca a casa, arrebenta um fio fino e ela aparece', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 2, threads: 1 } } }, async (g) => {
  const { page } = g;
  await g.app('play', '1-3');
  await g.tick(4);
  await g.app('flip', 60);
  const { target, claim, evidence } = await g.toProof();
  await g.tick(1);
  await g.app('proof', 'toggle');
  await g.app('proof', 'pick', { index: target });
  await g.app('answer', claim === 'threat' ? 'safe' : 'threat');
  for (const index of evidence) await g.app('proof', 'pick', { index });
  await page.keyboard.press('w');
  let now = await g.run();
  assert.equal(now.state.proof.result.outcome, 'refuted');
  assert.deepEqual([now.state.spent, now.state.notes.length], [[target], 0]);
  await g.tick(0.5);
  assert.deepEqual((await g.run()).yarn, { strands: 1, threads: 1 }, 'os extras não se perdem');
  assert.deepEqual([(await g.campaign()).strands, (await g.campaign()).threads], [1, 1]);
  await g.tick(3);
  now = await g.run();
  assert.deepEqual([now.state.proof.target, now.state.proof.active], [null, true], 'a frase se apaga e ele continua procurando');
  await g.clickCell(target);
  assert.equal((await g.run()).state.proof.target, null, 'a mesma casa não vale de novo');
});

// Uma casa, três números que não a decidem, a resposta certa e o número que falta.
const incomplete = (page) => page.evaluate(async () => {
  const { visibleView } = await import('/site/js/engine/game.js');
  const { UNKNOWN, SAFE, analyze, countAlone, pairFacts } = await import('/site/js/engine/solver.js');
  const { judgeProof, holdObjection } = await import('/site/js/engine/deduction.js');
  const { getBoard } = await import('/site/js/engine/board.js');
  const { app } = jogo;
  for (let k = 0; k < 200; k++) {
    const { state } = app.ui.get().run;
    if (state.game.status !== 'playing') return null;
    const view = visibleView(state.game);
    const board = getBoard(state.game.board);
    const known = countAlone(view, state.told);
    const sure = analyze(view).known;
    const easy = pairFacts(board, view.numbers, known);
    const clues = board.cells.filter((n) => view.numbers[n] > 0);
    for (const target of board.cells) {
      if (view.numbers[target] >= 0 || known[target] !== UNKNOWN || sure[target] === UNKNOWN || easy.has(target)) continue;
      const claim = sure[target] === SAFE ? 'safe' : 'threat';
      const close = clues.filter((n) => Math.abs((n % board.cols) - (target % board.cols)) < 4 && Math.abs(Math.floor(n / board.cols) - Math.floor(target / board.cols)) < 4);
      for (const a of close) for (const b of close) for (const c of close) if (a < b && b < c) {
        const evidence = [a, b, c];
        const { outcome, objection } = judgeProof(view, { target, claim, evidence }, known);
        if (outcome !== 'open') continue;
        const last = close.find((n) => !evidence.includes(n) && judgeProof(view, { target, claim, evidence: [...evidence, n] }, known).outcome === 'proven');
        const useless = clues.find((n) => !evidence.includes(n) && holdObjection(view, objection, { target, evidence: [...evidence, n] }, known));
        if (last !== undefined && useless !== undefined) return { target, claim, evidence, last, useless };
      }
    }
    const free = board.cells.find((i) => sure[i] === SAFE && view.numbers[i] < 0);
    if (free === undefined) return null;
    app.flip(free);
  }
  return null;
});

// Ela está debruçada na mesa? (de longe, na penumbra, ela pode estar sempre)
const watchLean = (page) => page.evaluate(() => { const { her } = jogo.world.actors; const { lean } = her; globalThis.debrucada = false; her.lean = (amount) => { globalThis.debrucada = amount > 0; lean(amount); }; });
const leaning = (page) => page.evaluate(() => globalThis.debrucada && jogo.world.actors.her.visible());

// Nem todo sorteio serve: recomeça o caso até a mesa ter a prova pedida.
async function dealUntil(g, wanted) {
  await g.app('play', '1-3');
  await watchLean(g.page);
  for (let k = 0; k < 14; k++) {
    await g.tick(k ? 1.5 : 4);
    await g.app('flip', 60);
    const found = await wanted(g.page);
    if (found) return found;
    await g.app('restart');
  }
  return null;
}

test('prova com brecha: ela mostra o furo, nada se perde, e o número que faltava a derruba', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 1, threads: 0 } } }, async (g) => {
  const { page } = g;
  const found = await dealUntil(g, incomplete);
  assert.ok(found, 'a mesa tem uma prova de quatro números, ou de três com um trocado');
  const { target, claim, evidence, last, useless } = found;
  await g.tick(1);
  await g.app('proof', 'toggle');
  await g.clickCell(target);
  await g.app('answer', claim);
  for (const index of evidence) await g.clickCell(index);
  await page.click('.sign');
  let { state, yarn } = await g.run();
  assert.deepEqual([state.proof.result, state.proof.target, state.proof.evidence], [null, target, evidence], 'a frase fica como estava');
  assert.deepEqual([state.doubted, state.spent, yarn.strands], [[target], [], 1]);
  assert.equal(await page.locator('.sign').isDisabled(), true);
  assert.equal(await page.locator('.sentence').getAttribute('data-missing'), 'clue');
  assert.equal(await page.locator('.slot').getAttribute('data-marks'), '1', 'a casa da frase leva o risco dela');
  assert.match(await page.locator('.sr').innerText(), /resposta contrária/);
  await g.tick(1);
  assert.equal(await leaning(page), true, 'ela se debruça na mesa');
  await g.tick(6);
  assert.deepEqual((await g.run()).state.proof.objection.answered, false, 'e espera a resposta o tempo que for');
  assert.equal(await leaning(page), true);
  // um número que não diz nada sobre aquilo não resolve
  await g.clickCell(useless);
  assert.equal(await page.locator('.sign').isDisabled(), true);
  await page.click('.clue >> nth=3');
  await g.clickCell(last);
  ({ state } = await g.run());
  assert.deepEqual([state.proof.objection.answered, state.proof.objection.ghost, state.doubted], [true, [], []], 'respondida, a pergunta some da casa');
  assert.equal(await page.locator('.slot').getAttribute('data-marks'), null);
  assert.equal(await page.locator('.sign').isDisabled(), false);
  // quinto número não cabe: as fichas sacodem e a frase continua a mesma
  await g.app('proof', 'pick', { index: useless });
  assert.equal(await page.locator('.clues').getAttribute('data-crowded'), 'true');
  await g.tick(1.5);
  assert.equal(await page.locator('.clues').getAttribute('data-crowded'), 'false');
  assert.equal(await leaning(page), false, 'respondida, ela se recolhe');
  await page.keyboard.press('w');
  await g.tick(1);
  const now = await g.run();
  assert.deepEqual([now.state.proof.result.outcome, now.state.notes.length, now.state.spent, now.yarn.strands], ['proven', 1, [], 2]);
});

test('prova com brecha: insistir na mesma casa gasta a casa e um fio', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 2, threads: 0 } } }, async (g) => {
  const { page } = g;
  const { target, claim, evidence } = await dealUntil(g, incomplete);
  await g.app('proof', 'toggle');
  const again = async () => {
    await g.app('proof', 'pick', { index: target });
    await g.app('answer', claim);
    for (const index of evidence) await g.app('proof', 'pick', { index });
    await g.app('sign');
    await g.tick(1);
  };
  await again();
  await g.app('proof', 'clear');
  await g.tick(1);
  assert.deepEqual([(await g.run()).yarn.strands, (await g.run()).state.spent], [2, []], 'desistir não custa nada');
  assert.equal(await leaning(page), false);
  await again();
  const { state, yarn } = await g.run();
  assert.deepEqual([state.proof.result.outcome, state.spent, yarn.strands], ['open', [target], 1]);
  assert.ok(state.proof.result.ghost.length > 0);
  assert.equal(await leaning(page), true, 'ela mostra por onde ainda passava');
  await g.tick(4);
  assert.equal((await g.run()).state.proof.target, null);
  assert.equal(await leaning(page), false, 'e se recolhe quando a frase se apaga');
});

test('três provas viram um fio extra, e ele fica para a próxima fase', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 2, threads: 0 } } }, async (g) => {
  const { page } = g;
  await g.app('play', '1-2');
  await g.tick(4);
  await g.app('flip', 34);
  const { target, claim, evidence } = await g.toProof();
  await g.app('proof', 'toggle');
  await g.app('proof', 'pick', { index: target });
  await g.app('answer', claim);
  for (const index of evidence) await g.app('proof', 'pick', { index });
  await g.app('sign');
  assert.deepEqual([(await g.campaign()).strands, (await g.campaign()).threads], [0, 1], 'gravado na hora, mesmo que feche a página');
  await g.tick(0.75);
  assert.deepEqual((await g.run()).yarn, { strands: 3, threads: 0 }, 'os três juntos por um instante');
  await g.tick(0.75);
  assert.deepEqual((await g.run()).yarn, { strands: 0, threads: 1 });
  await g.app('play', '2-1');
  assert.deepEqual((await g.run()).yarn, { strands: 0, threads: 1 });
  assert.equal(await page.locator('.spare[data-on="true"]').count(), 1);
});

test('fio extra: segura uma ameaça, o jogo continua, e sem ele a próxima encerra', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 1, threads: 1 } } }, async (g) => {
  const { page } = g;
  await g.app('play', '2-1');
  await g.tick(4);
  await g.app('flip', 40);
  await g.tick(1);
  const { mines, cells } = (await g.run()).state.game;
  const [first, second] = [...mines.keys()].filter((i) => mines[i] && cells[i] === 0);
  await g.app('flip', first);
  let now = await g.run();
  assert.deepEqual([now.state.game.status, now.held, (await g.campaign()).threads], ['playing', true, 0]);
  const at = await page.evaluate(() => jogo.app.clock.elapsed());
  await g.tick(1.5);
  assert.equal(await page.evaluate(() => jogo.world.board.group.parent.visible), false, 'a mesa some: é a cena dela');
  await g.app('flip', second);
  assert.equal((await g.run()).state.game.status, 'playing', 'durante a cena a mesa não responde');
  assert.equal(await page.evaluate(() => jogo.app.clock.elapsed()), at, 'nem o tempo corre');
  await g.tick(2.5);
  now = await g.run();
  assert.deepEqual([now.held, now.state.game.cells[first], now.state.game.proofs[first], now.ended], [false, 2, 'threat', null]);
  assert.deepEqual(now.state.game.mines, mines);
  assert.equal(await page.evaluate(() => jogo.world.board.group.parent.visible), true);
  await g.tick(1);
  assert.deepEqual((await g.run()).yarn, { strands: 1, threads: 0 });
  await g.app('flip', second);
  assert.equal((await g.run()).state.game.status, 'lost');
  await g.tick(5);
  assert.equal((await g.run()).ended.won, false);
});

test('fio extra: um clique encurta a cena, e sair no meio não estraga a volta', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 0, threads: 3 } } }, async (g) => {
  const { page } = g;
  await g.app('play', '1-2');
  await g.tick(4);
  await g.app('flip', 34);
  await g.tick(1);
  const { mines, cells } = (await g.run()).state.game;
  const threats = [...mines.keys()].filter((i) => mines[i] && cells[i] === 0);
  await g.app('flip', threats[0]);
  await g.tick(1.5);
  assert.equal((await g.run()).held, true);
  await page.mouse.click(640, 200);
  assert.equal((await g.run()).held, false, 'pulou');
  await g.tick(4);
  assert.deepEqual([(await g.run()).held, (await g.run()).yarn.threads], [false, 2]);
  await g.app('flip', threats[1]);
  await g.tick(1);
  await g.app('goTitle');
  await g.tick(3);
  assert.equal((await g.ui()).screen, 'title');
  await g.app('resume');
  await g.tick(2);
  const now = await g.run();
  assert.deepEqual([now.held, now.state.game.status, now.state.game.cells[threats[1]], now.yarn.threads], [false, 'playing', 2, 1]);
  assert.equal(await page.evaluate(() => jogo.world.board.group.parent.visible), true);
});

test('faixa dos olhos: some se a cena mudar no meio dela', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 0, threads: 1 } } }, async (g) => {
  const { page } = g;
  const draw = () => page.evaluate(() => { jogo.world.advance(1 / 30); jogo.world.draw(); });
  await g.app('play', '1-2');
  await g.tick(4);
  await g.app('flip', 34);
  await g.tick(0.5);
  // no meio da faixa ela corta um fio: a tesoura não pode ficar tapada
  await page.evaluate(() => jogo.world.cutIn());
  await draw();
  const passes = () => page.evaluate(() => { const { renderer } = jogo.world; const real = renderer.render; let n = 0; renderer.render = (...a) => { n++; return real.apply(renderer, a); }; jogo.world.draw(); renderer.render = real; return n; });
  assert.ok((await passes()) > 1, 'a faixa está na tela');
  await page.evaluate(() => jogo.world.cutSpare({ left: 1 }));
  assert.equal(await passes(), 1, 'e sai quando a cena muda');
  await page.evaluate(() => jogo.world.backToTable());
  // no meio da faixa a pessoa abre um duelo, onde ele nem aparece
  await page.evaluate(() => jogo.world.cutIn());
  await draw();
  await g.app('play', '1-4');
  await draw();
  await g.tick(2);
  await draw();
});

test('jogo livre: sem fios na barra e sem segunda chance', { storage: { ...ALL, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 2, threads: 3 } } }, async (g) => {
  await g.app('playFree', 'iniciante');
  await g.tick(3);
  await g.app('flip', 40);
  assert.equal(await g.page.locator('.yarn').count(), 0);
  const { mines, cells } = (await g.run()).state.game;
  await g.app('flip', [...mines.keys()].find((i) => mines[i] && cells[i] === 0));
  assert.equal((await g.run()).state.game.status, 'lost');
  assert.equal((await g.campaign()).threads, 3);
});

test('aula de provas: do primeiro clique ao fim, errando na parte sem ajuda', {}, async (g) => {
  const { page } = g;
  const at = async () => (await g.run()).lesson.at;
  await g.app('learn', 'proof');
  await g.tick(2);
  await page.click('.tool.prove');
  await g.tick(1);
  await g.clickCell(5);
  assert.equal(await at(), 1, 'casa errada não avança');
  await g.clickCell(1);
  await g.tick(1);
  await page.click('.answers button >> nth=1');
  await g.tick(1);
  for (const i of [6, 7, 9]) { await g.clickCell(i); await g.tick(1); }
  assert.equal(await page.locator('.sign').getAttribute('data-call'), 'true');
  await page.click('.sign');
  await g.tick(1);
  assert.equal((await g.run()).state.proof.objection.answered, false, 'a primeira assinatura tem um furo');
  assert.match(await page.locator('.speech').innerText(), /E por que não assim/);
  await page.click('.sign', { force: true });
  assert.equal(await at(), 7, 'sem o número que falta não anda');
  await g.tick(1.5);
  await g.clickCell(8);
  await g.tick(1);
  assert.equal(await page.locator('.sign').getAttribute('data-call'), 'true');
  await page.click('.sign');
  await g.tick(1.5);
  assert.deepEqual((await g.run()).yarn, { strands: 0, threads: 1 }, 'a prova completa um fio');
  await g.tick(3);
  await g.clickCell(20);
  await g.tick(6);
  assert.deepEqual([(await g.run()).yarn, await at()], [{ strands: 0, threads: 0 }, 10], 'ela corta o extra e a aula segue');
  await page.click('.tool.prove');
  await g.tick(1);
  assert.equal(await at(), 11);
  const solo = async (answer) => {
    await g.clickCell(40);
    await page.click(`.answers button >> nth=${answer}`);
    for (const i of [33, 34, 35]) await g.clickCell(i);
    await page.click('.sign');
  };
  await solo(0);
  assert.equal((await g.run()).state.proof.result.outcome, 'refuted');
  await g.tick(3.5);
  assert.equal(await at(), 11, 'errar não avança nem trava');
  await solo(1);
  await g.tick(3.5);
  assert.equal(await at(), 12);
  await page.click('.tools .play');
  assert.equal((await g.run()).kind, 'case');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:preferencias')).seen.signed), true);
  assert.equal((await g.campaign()).strands ?? 0, 0, 'os fios da aula não contam');
});

test('dica: três por caso, aponta uma dedução que existe', {}, async (g) => {
  await g.app('play');
  await g.tick(4);
  await g.clickCell(24);
  await g.tick(1);
  await g.page.keyboard.press('h');
  const { state } = await g.run();
  assert.equal(state.hints, 2);
  assert.ok(state.hint.evidence.length > 0);
  assert.equal(await g.page.locator('.tool.crow').isDisabled(), true);
  await g.tick(2);
  if (state.hint.claim === 'safe') await g.clickCell(state.hint.target);
  else await g.clickCell(state.hint.target, { button: 'right' });
  assert.equal((await g.run()).state.hint, null);
});

test('marcar antes do primeiro clique não encerra o caso', {}, async (g) => {
  await g.app('play', '1-1');
  await g.tick(3);
  await g.clickCell(0, { button: 'right' });
  await g.tick(5);
  let now = await g.run();
  assert.deepEqual([now.ended, now.state.game.status, now.state.game.cells[0]], [null, 'idle', 2]);
  await g.clickCell(24);
  await g.tick(1);
  now = await g.run();
  assert.deepEqual([now.ended, now.state.game.status, now.state.game.cells[0]], [null, 'playing', 2]);
});

test('dica: o corvo diz se a casa é segura ou ameaça', {}, async (g) => {
  const { page } = g;
  await g.app('play', '1-1');
  await g.tick(3);
  await g.clickCell(24);
  await g.tick(1);
  await g.app('hint');
  await g.tick(1);
  const { hint, game } = (await g.run()).state;
  assert.equal(hint.claim === 'threat', game.mines[hint.target] === 1);
  assert.equal(await page.locator('.middle .sr').innerText(), hint.claim === 'safe' ? 'O corvo aponta uma casa segura.' : 'O corvo aponta uma ameaça.');
});

test('pausa para o relógio; sair guarda o caso e continuar devolve igual', {}, async (g) => {
  const { page } = g;
  await g.app('play');
  await g.tick(4);
  await g.clickCell(24);
  await g.tick(3);
  await page.keyboard.press('Escape');
  const at = await page.evaluate(() => jogo.app.clock.elapsed());
  await g.tick(5);
  assert.equal(await page.evaluate(() => jogo.app.clock.elapsed()), at);
  const before = (await g.run()).state.game;
  await page.click('text=Salvar e sair');
  await g.tick(1);
  assert.match(await page.locator('.info .play').innerText(), /Continuar/);
  await page.reload();
  await page.waitForSelector('.title', { timeout: 60000 });
  await page.evaluate(() => jogo.world.stop());
  await page.click('.info .play');
  const after = (await g.run()).state.game;
  assert.deepEqual(after.cells, before.cells);
  assert.deepEqual(after.mines, before.mines);
  assert.ok(await page.evaluate(() => jogo.app.clock.elapsed()) >= at - 0.01);
});

test('trem: tempo acaba, e prova aceita dá trinta segundos', { storage: ALL }, async (g) => {
  const left = () => g.page.evaluate(() => jogo.app.timeLeft());
  let found = null;
  for (let k = 0; k < 4 && !found; k++) { // nem todo caminho passa por uma prova
    await g.app('play', '3-1');
    await g.tick(4);
    await g.clickCell(40);
    await g.tick(1);
    found = await g.toProof();
  }
  const { target, claim, evidence } = found;
  const before = await left();
  await g.app('proof', 'toggle');
  await g.app('proof', 'pick', { index: target });
  await g.app('answer', claim);
  for (const index of evidence) await g.app('proof', 'pick', { index });
  await g.app('sign');
  assert.ok((await left()) - before > 29, 'ganhou tempo');
  assert.equal(await g.page.locator('.time small').innerText(), '+30');
  await g.page.clock.runFor(230000);
  const { state } = await g.run();
  assert.equal(state.game.status, 'lost');
  assert.equal(state.game.cause, 'time');
});

test('primeiro duelo: ela mostra, erra, o corvo aponta e o ponto vai para quem acertou', { storage: ALL }, async (g) => {
  const { page } = g;
  const light = () => page.evaluate(() => { jogo.world.advance(3); const m = jogo.world.board; const reach = Math.hypot(m.size.x, m.size.y) / 2; const at = jogo.world.lamp(); return { covers: at.w > reach, x: at.x, z: at.z }; });
  await g.app('play', '1-4');
  let now = await g.run();
  assert.deepEqual([now.turn, now.busy, now.script.length], ['her', true, 2]);
  const { mines, cells } = now.state;
  const [taken, slip] = now.script;
  assert.deepEqual([mines[taken], mines[slip], cells[taken], cells[slip]], [1, 0, 0, 0]);
  // fora da vez, nada acontece
  await g.app('flip', cells.findIndex((c) => c === 0));
  assert.equal((await g.run()).state.move, 0);
  assert.equal((await light()).covers, false, 'na vez dela a luz é pequena');
  for (let k = 0; k < 60 && (await g.run()).turn === 'her'; k++) await g.tick(0.25);
  now = await g.run();
  assert.deepEqual([now.tally, now.state.owner[taken], now.state.cells[slip], now.busy], [{ you: 0, her: 1 }, 2, 1, false]);
  assert.equal(await page.locator('.side.her .slots i[data-on="true"]').count(), 1);
  assert.equal((await light()).covers, true, 'na minha vez a luz cobre a mesa');
  // o corvo aponta uma ameaça de verdade, de graça
  for (let k = 0; k < 12 && !(await g.run()).state.hint; k++) await g.tick(0.25);
  const { hint, hints } = (await g.run()).state;
  assert.deepEqual([mines[hint.target], hints], [1, 3]);
  await g.tick(2.5);
  await g.clickCell(hint.target);
  now = await g.run();
  assert.deepEqual([now.state.owner[hint.target], now.state.turn, now.busy, now.flights.length, now.tally.you], [1, 'you', false, 1, 0], 'acertou: continua jogando, e o xis ainda voa');
  await g.tick(1);
  now = await g.run();
  assert.deepEqual([now.tally.you, now.flights.length, now.state.hint], [1, 0, null]);
  await g.tick(2);
  assert.equal((await g.run()).state.hint, null, 'depois da primeira captura ele não aponta mais sozinho');
  // botão direito também aponta; casa segura abre e devolve a vez
  const next = now.state.cells.findIndex((c, i) => c === 0 && mines[i]);
  await g.clickCell(next, { button: 'right' });
  assert.equal((await g.run()).state.owner[next], 1);
  await g.tick(1.2);
  await g.clickCell((await g.run()).state.cells.findIndex((c, i) => c === 0 && !mines[i]));
  assert.equal((await g.run()).busy, true);
  await g.tick(1);
  assert.equal((await g.run()).turn, 'her');
  assert.deepEqual((await g.run()).state.mines, mines, 'as ameaças não mudam de lugar');
});

test('duelo: turnos se alternam até o fim, o placar fecha e a vitória abre a próxima fase', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '1-4');
  for (let k = 0; k < 260; k++) {
    const { state, busy } = await g.run();
    if (state.status !== 'playing') break;
    if (busy || state.turn !== 'you') { await g.tick(0.5); continue; }
    await g.clickCell(state.mines.findIndex((m, i) => m && state.cells[i] === 0));
  }
  await g.tick(1);
  const { state, tally } = await g.run();
  assert.equal(state.status, 'won');
  assert.deepEqual(tally, state.score);
  assert.equal(state.score.you, state.goal);
  await g.tick(4);
  assert.match(await page.locator('.result h2').innerText(), new RegExp(`${state.score.you} a ${state.score.her}`));
  assert.match(await page.locator('.result .goals').innerText(), /Pegar 7 ameaças/);
  await page.click('.result .link >> text=Fases');
  await g.tick(0.5);
  assert.equal((await g.ui()).selected, '2-1');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:campanha')).stages['1-4']);
  assert.equal(saved.apples[0], true);
});

// Põe o duelo em "dois seus, nove dela", com o registro das jogadas que deram nisso.
const LOSING = () => {
  const { app, world } = jogo;
  const { state, stage } = app.ui.get().run;
  const mines = [...state.mines.keys()].filter((i) => state.mines[i]);
  const owner = state.owner.slice();
  const cells = state.cells.slice();
  mines.slice(0, 11).forEach((i, k) => { owner[i] = k < 9 ? 2 : 1; cells[i] = 4; });
  const you = (hit) => ({ by: 'you', hit, odds: hit ? 1 : 0.4 });
  const her = (hit) => ({ by: 'her', hit, odds: null });
  const log = [you(true), you(true), you(false), ...Array.from({ length: 9 }, () => her(true)), her(false)];
  const next = { ...state, owner, cells, log, score: { you: 2, her: 9 } };
  app.ui.set((s) => ({ ...s, run: { ...s.run, state: next, tally: next.score } }));
  world.begin(next, stage, { fresh: false });
};
const threatOf = ({ mines, cells }, hit = true) => mines.findIndex((m, i) => Boolean(m) === hit && cells[i] === 0);

// As ameaças que ainda restam, com a chance que cada uma tem à vista de quem joga.
const CHANCES = async () => {
  const { oddsOf } = await import('/site/js/engine/duel.js');
  const { state } = jogo.app.ui.get().run;
  return [...state.mines.keys()].filter((i) => state.mines[i] && state.cells[i] === 0).map((i) => ({ i, odds: oddsOf(state, i) }));
};
// O que a mesa mostra da raiva dela, e o que a regra pede.
const MOOD = async () => {
  const { temperOf, tiesOf } = await import('/site/js/story/temper.js');
  const { log } = jogo.app.ui.get().run.state;
  return { ties: jogo.world.web.size(), wanted: tiesOf(log), temper: temperOf(log) };
};

test('sequência: o contador conta do segundo acerto em diante, e o erro parte o número', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '3-4');
  await g.tick(4);
  const { mines } = (await g.run()).state;
  for (let k = 1; k <= 5; k++) {
    await g.app('flip', threatOf((await g.run()).state));
    await g.tick(1.5);
    const { streak = null } = await g.run();
    assert.equal(streak?.hits ?? 0, k < 2 ? 0 : k);
    assert.equal(await page.locator('.streak').count(), k < 2 ? 0 : 1);
    if (k > 1) assert.equal(await page.locator('.streak .count b').innerText(), String(k));
  }
  assert.equal(await page.locator('.streak p').innerText().then((t) => t.split('\n')[0]), 'seguidas');
  await g.app('flip', threatOf((await g.run()).state, false));
  let cut = false;
  for (let k = 0; k < 8 && !cut; k++) { await g.tick(0.25); cut = (await g.run()).streak?.cut === true; }
  assert.equal(cut, true, 'o número se parte');
  assert.equal(await page.evaluate(() => jogo.world.web.size()), 0);
  assert.equal(await page.locator('.streak .count b').count(), 2);
  await g.tick(1.5);
  assert.equal(await page.locator('.streak').count(), 0);
  const { state } = await g.run();
  assert.deepEqual(state.mines, mines, 'as ameaças não mudam de lugar');
  assert.equal(state.log.filter(({ by }) => by === 'you').length, 6);
});

// Folga entre as mãos dela e as peças, e a altura do ponto mais baixo sobre a mesa.
const HANDS = () => {
  const { board } = jogo.world;
  const spot = board.pointOn(board.board.cells[0]);
  const back = -board.size.y / 2;
  let [front, low] = [-Infinity, Infinity];
  let scene = board.group;
  while (scene.parent) scene = scene.parent;
  scene.updateMatrixWorld(true);
  scene.traverseVisible((mesh) => {
    if (!mesh.isMesh || mesh.scale.x !== 1.12) return; // só as mãos têm esta escala
    const points = mesh.geometry.getAttribute('position');
    for (let i = 0; i < points.count; i += 5) {
      spot.fromBufferAttribute(points, i).applyMatrix4(mesh.matrixWorld);
      front = Math.max(front, spot.z);
      low = Math.min(low, spot.y);
    }
  });
  return { gap: back - front, low };
};

test('Átropos: as mãos ficam em cima da mesa e fora do tabuleiro, inclinada ou possessa', { storage: ALL }, async (g) => {
  const { page } = g;
  const check = async (what) => {
    const { gap, low } = await page.evaluate(HANDS);
    assert.ok(gap > 0.05 && low > -0.01, `${what}: folga ${gap}, altura ${low}`);
  };
  await g.app('play', '1-1');
  await g.tick(3);
  await page.evaluate(() => jogo.world.accuse(true));
  await g.tick(3);
  await check('acusando');
  await g.app('play', '1-4');
  await g.tick(4);
  // na vez dela a mão vai mesmo até a casa: espera a de quem joga
  for (let k = 0; k < 20 && (await g.run()).state.turn !== 'you'; k++) await g.tick(1);
  await g.tick(2);
  await check('duelo');
  await page.evaluate(() => jogo.world.rally({ hits: 6, ties: 8, temper: 4, lucky: true, turned: false, onSlam() {} }));
  await g.tick(4);
  await check('possessa');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => jogo.world.resize(390, 844));
  await g.tick(3);
  await check('tela virada');
});

test('Átropos: acertar o que dava para saber não prende nem irrita; no chute, prende e irrita', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '3-4');
  await g.tick(4);
  // uma mesa que já entrega três ou quatro ameaças: ainda sobra duelo para chutar
  let sure = [];
  const fits = () => sure.length === 3 || sure.length === 4;
  for (let k = 0; k < 30 && !fits(); k++) {
    if (k) { await g.app('restart'); await g.tick(2); }
    sure = (await page.evaluate(CHANCES)).filter(({ odds }) => odds === 1);
  }
  assert.ok(fits(), 'mesa com três ou quatro ameaças à vista');
  for (const { i } of sure) { await g.app('flip', i); await g.tick(1.5); }
  assert.deepEqual(await page.evaluate(MOOD), { ties: 0, wanted: 0, temper: 0 });
  assert.equal((await g.run()).streak.hits, sure.length, 'mas a sequência conta');
  // e agora só o que não dava para saber, da menos provável em diante
  let last = 0;
  while (last < 3 && (await g.run()).state.status === 'playing') {
    const [guess] = (await page.evaluate(CHANCES)).filter(({ odds }) => odds < 1).sort((a, b) => a.odds - b.odds);
    if (!guess) break;
    await g.app('flip', guess.i);
    await g.tick(1.5);
    const { ties, wanted, temper } = await page.evaluate(MOOD);
    assert.equal(ties, wanted);
    assert.ok(temper >= last);
    last = temper;
  }
  assert.ok(last >= 3, `ela perde a pose (${last})`);
  // outra janela no meio de tudo: a teia continua inteira
  const { ties } = await page.evaluate(MOOD);
  await page.setViewportSize({ width: 1000, height: 700 });
  await page.evaluate(() => jogo.world.resize(1000, 700));
  assert.equal(await page.evaluate(() => jogo.world.web.size()), ties);
});

test('virada: de 2 a 9 para a vitória vale as três maçãs e fica marcada na fase', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '3-4');
  await g.tick(4);
  await page.evaluate(LOSING);
  await g.tick(0.5);
  for (let k = 0; k < 8; k++) {
    await g.app('flip', threatOf((await g.run()).state));
    await g.tick(1.5);
  }
  await g.tick(4);
  const { ended, state } = await g.run();
  assert.deepEqual([state.score, ended.won, ended.turned, ended.apples], [{ you: 10, her: 9 }, true, true, [true, true, true]]);
  assert.ok(ended.bound >= 5, 'ela termina presa');
  assert.equal(await page.locator('.result .turned').innerText(), 'Virada');
  assert.equal(await page.locator('.result .deep').innerText(), '2 a 9');
  assert.match(await page.locator('.result .numbers').innerText(), /Seguidas\s+8/);
  assert.equal(await page.locator('.streak').count(), 0);
  await page.click('.result .link >> text=Fases');
  await g.tick(0.5);
  await g.app('select', '3-4');
  assert.match(await page.locator('.title').innerText(), /Virada de 2 a 9\s+8 seguidas/);
  const { hits, turn } = (await g.campaign()).stages['3-4'];
  assert.deepEqual([hits, turn], [8, { you: 2, her: 9 }]);
  // a próxima mesa começa sem fio nenhum
  await g.app('play', '1-4');
  await g.tick(5);
  assert.equal(await page.evaluate(() => jogo.world.web.size()), 0);
});

test('perder o duelo de longe: sem carimbo, sem maçã e sem marca', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '3-4');
  await g.tick(4);
  await page.evaluate(LOSING);
  for (let k = 0; k < 60 && (await g.run()).state.status === 'playing'; k++) {
    const { state, busy } = await g.run();
    if (!busy && state.turn === 'you') await g.app('flip', threatOf(state, false));
    await g.tick(0.5);
  }
  await g.tick(5);
  const { ended } = await g.run();
  assert.deepEqual([ended.won, ended.turned, ended.apples], [false, false, [false, false, false]]);
  assert.equal(await page.locator('.result .turned, .result .deep, .result .goals').count(), 0);
  assert.equal((await g.campaign()).stages?.['3-4'], undefined);
});

test('duelo de treino: curto, fora da campanha e com volta ao menu', {}, async (g) => {
  const { page } = g;
  await page.click('.corner .link >> text=Aprender');
  await g.tick(0.3);
  await page.click('.choice >> text=Como duelar');
  for (let k = 0; k < 200; k++) {
    const { state, busy } = await g.run();
    if (state.status !== 'playing') break;
    if (busy || state.turn !== 'you') { await g.tick(0.5); continue; }
    await g.clickCell(state.mines.findIndex((m, i) => m && state.cells[i] === 0));
  }
  await g.tick(5);
  assert.equal((await g.run()).ended.won, true);
  assert.equal(await page.locator('.result .goals').count(), 0);
  assert.equal(await page.locator('.result .play').innerText(), 'De novo');
  await page.click('.result .link >> text=Fases');
  await g.tick(0.5);
  const after = await g.ui();
  assert.deepEqual([after.screen, after.selected], ['title', '1-1']);
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:campanha') ?? '{"stages":{}}').stages), {});
});

test('pausa no duelo: na vez dela, ela espera', { storage: ALL }, async (g) => {
  await g.app('play', '2-4');
  await g.tick(4);
  const { state } = await g.run();
  await g.app('flip', threatOf(state, false));
  await g.tick(0.75);
  await g.app('pause');
  const { move } = (await g.run()).state;
  await g.tick(5);
  assert.equal((await g.run()).state.move, move);
  await g.app('closePanel');
  await g.tick(3);
  assert.ok((await g.run()).state.move > move);
});

test('cena do fim: Esc pula para o resultado em vez de abrir a pausa', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '1-1');
  await g.tick(4);
  await g.app('flip', 24);
  const { mines, cells } = (await g.run()).state.game;
  await g.app('flip', [...mines.keys()].find((i) => mines[i] && cells[i] === 0));
  assert.deepEqual([(await g.run()).state.game.status, (await g.run()).ended], ['lost', null]);
  await page.keyboard.press('Escape');
  assert.equal((await g.ui()).panel, null);
  for (let k = 0; k < 12 && !(await g.run()).ended; k++) { await g.tick(0.25); await page.keyboard.press('Escape'); assert.equal((await g.ui()).panel, null); }
  assert.equal((await g.run()).ended.won, false);
  await g.tick(1);
  assert.equal(await page.locator('.result').count(), 1);
});

test('sair no meio da jogada dela não quebra nada', { storage: ALL }, async (g) => {
  await g.app('play', '1-4');
  await g.tick(4.4);
  await g.app('goTitle');
  await g.tick(3);
  assert.equal((await g.ui()).screen, 'title');
});

test('jogo livre: três dificuldades, recorde separado por modo', {}, async (g) => {
  const { page } = g;
  for (const [id, cells, threats] of [['iniciante', 81, 10], ['investigador', 256, 40], ['mestre', 480, 99]]) {
    await g.app('playFree', id);
    await g.tick(3);
    const at = Math.floor(cells / 2) + 3;
    await g.app('flip', at);
    const { state } = await g.run();
    assert.equal(state.game.mines.length, cells);
    assert.equal(state.game.mines.reduce((a, b) => a + b, 0), threats);
    assert.equal(state.game.mines[at], 0);
    assert.equal(state.verified, true);
  }
  await g.app('playFree', 'iniciante');
  await g.tick(3);
  await g.app('flip', 40);
  await g.tick(2);
  await page.evaluate(() => { const { game } = jogo.app.ui.get().run.state; [...game.mines.keys()].filter((i) => !game.mines[i]).forEach((i) => { if (jogo.app.ui.get().run.state.game.cells[i] === 0) jogo.app.flip(i); }); });
  assert.equal((await g.run()).state.game.status, 'won');
  const records = await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:recordes')));
  assert.equal(records['iniciante:logic'].wins, 1);
});

test('aula no meio de um caso devolve a pessoa ao mesmo ponto', {}, async (g) => {
  const { page } = g;
  await g.app('play');
  await g.tick(4);
  await g.clickCell(24);
  const before = (await g.run()).state.game.cells;
  await page.keyboard.press('d');
  await page.click('.tool.ask');
  await g.tick(2);
  assert.equal((await g.run()).kind, 'lesson');
  await page.keyboard.press('Escape');
  await g.tick(1);
  const { kind, state } = await g.run();
  assert.equal(kind, 'case');
  assert.deepEqual(state.game.cells, before);
});

test('teclado: anda, vira, marca', {}, async (g) => {
  const { page } = g;
  await g.app('play');
  await g.tick(4);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  const { cursor } = await g.ui();
  assert.equal(cursor, 24 - 7);
  await page.keyboard.press('Enter');
  assert.equal((await g.run()).state.game.status, 'playing');
  const [mine] = await g.known('THREAT');
  await page.evaluate((i) => jogo.app.setCursor(i), mine);
  await page.keyboard.press('f');
  assert.equal((await g.run()).state.game.cells[mine], 2);
});

test('movimento reduzido: tudo acontece na hora', { motion: 'reduce' }, async (g) => {
  await g.app('play');
  await g.tick(3);
  await g.clickCell(24);
  await g.tick(0.5);
  const [mine] = await g.known('THREAT');
  await g.clickCell(mine);
  await g.tick(4);
  assert.match(await g.page.locator('.result h2').innerText(), /Fim da linha/);
});

// O contorno que a mesa mostra agora: quantos lados tem, ou zero.
const OUTLINE = () => { const mesh = jogo.world.board.group.children.find((m) => m.renderOrder === 4); return mesh.visible ? mesh.count : 0; };
// Um número da torre que ainda tem casa fechada na cruz, longe do outro pedido.
const TOWER_CLUE = async (not) => {
  const { getBoard } = await import('/site/js/engine/board.js');
  const { game } = jogo.app.ui.get().run.state;
  const { cells, neighbors, cols } = getBoard(game.board);
  const i = cells.find((n) => n !== not && game.cells[n] === 1 && game.counts[n] > 0 && neighbors[n].some((m) => game.cells[m] === 0));
  const spots = new Set([i, ...neighbors[i]]);
  const edge = (n, by) => { const m = n + by; const wraps = Math.abs(by) === 1 && Math.floor(m / cols) !== Math.floor(n / cols); return wraps || !spots.has(m); };
  return { i, sides: [...spots].flatMap((n) => [1, -1, cols, -cols].filter((by) => edge(n, by))).length, reach: neighbors[i].length };
};

test('torre: o número conta em cruz, e a mesa mostra isso sozinha e no ponteiro', { storage: ALL }, async (g) => {
  const { page } = g;
  await g.app('play', '5-1');
  assert.equal(await page.locator('.card .reach').count(), 1, 'o letreiro desenha a cruz');
  await g.tick(4.5);
  assert.equal(await page.locator('.card').count(), 0);
  await g.app('flip', 60);
  const seen = [];
  for (let k = 0; k < 32; k++) { await g.tick(0.25); seen.push(await page.evaluate(OUTLINE)); }
  const shows = seen.filter((n, k) => n > 0 && !(seen[k - 1] > 0)).length;
  assert.equal(shows, 2, `duas demonstrações (${seen})`);
  assert.equal(seen.at(-1), 0, 'e depois a mesa fica limpa');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('black-note:preferencias')).seen.hands), true);
  // o ponteiro em cima de um número contorna exatamente o que ele conta
  const { i, sides } = await page.evaluate(TOWER_CLUE);
  const p = await page.evaluate((n) => jogo.world.project(n, 0.05), i);
  await page.mouse.move(p.x, p.y);
  await g.tick(0.5);
  assert.equal(await page.evaluate(OUTLINE), sides);
  await page.mouse.move(4, 4);
  await g.tick(0.5);
  assert.equal(await page.evaluate(OUTLINE), 0);
  // da segunda vez em diante, uma demonstração basta
  await g.app('restart');
  await g.tick(1);
  await g.app('flip', 60);
  const again = [];
  for (let k = 0; k < 32; k++) { await g.tick(0.25); again.push(await page.evaluate(OUTLINE)); }
  assert.equal(again.filter((n, k) => n > 0 && !(again[k - 1] > 0)).length, 1);
  // fora da torre não há contorno nenhum
  await g.app('goTitle');
  await g.app('play', '1-1');
  await g.tick(4);
  await g.app('flip', 24);
  await g.tick(3);
  assert.equal(await page.evaluate(OUTLINE), 0);
});

test('torre no celular: tocar num número mostra a cruz por um instante', { storage: ALL, width: 390, height: 844, touch: true }, async (g) => {
  const { page } = g;
  await g.app('play', '5-1');
  await g.tick(4.5);
  await g.app('flip', 60);
  await g.tick(8);
  const { i, sides } = await page.evaluate(TOWER_CLUE);
  const p = await page.evaluate((n) => jogo.world.project(n, 0.05), i);
  await page.touchscreen.tap(p.x, p.y);
  await g.tick(0.75);
  assert.equal(await page.evaluate(OUTLINE), sides);
  await g.tick(2);
  assert.equal(await page.evaluate(OUTLINE), 0);
});

test('dedo: toque vira, segurar marca, modo Marcar marca', { width: 390, height: 844, touch: true }, async (g) => {
  const { page, context } = g;
  const cdp = await context.newCDPSession(page);
  const press = async (i, ms) => {
    const p = await page.evaluate((k) => { jogo.world.advance(0); return jogo.world.project(k, 0.2); }, i);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 0 }] });
    await page.clock.runFor(ms);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(30);
  };
  await g.app('play');
  await g.tick(4);
  await press(24, 60);
  assert.equal((await g.run()).state.game.status, 'playing');
  await g.tick(1);
  const [a, b] = await g.known('THREAT');
  await press(a, 500);
  assert.equal((await g.run()).state.game.cells[a], 2);
  await page.tap('.hands button >> nth=1');
  await press(b ?? a, 60);
  assert.equal((await g.run()).state.game.cells[b ?? a], b === undefined ? 0 : 2);
});

// soma quanto a cabeça dele gira, quadro a quadro, desde a abertura
const HEAD = `{ const { neck, head } = world.actors.teo.model.bones; const pose = () => neck.quaternion.clone().multiply(head.quaternion);
  let old = pose(); globalThis.giro = { total: 0, quadros: 0 }; const draw = world.renderer.render.bind(world.renderer);
  world.renderer.render = (...a) => { const now = pose(); giro.total += 2 * Math.acos(Math.min(1, Math.abs(now.dot(old)))) * (giro.quadros++ ? 1 : 0); old = now; return draw(...a); }; }`;
test('abertura: placa de vídeo lenta não faz a cabeça dele girar', { real: true, late: 2500, probe: HEAD }, async (g) => {
  await g.page.waitForFunction(() => giro.quadros > 45, null, { timeout: 60000 });
  const turn = await g.page.evaluate(() => (giro.total * 180) / Math.PI);
  assert.ok(turn < 160, `girou ${Math.round(turn)}°`);
});

// Os dois braços dela (braço, antebraço com o punho de lâminas, mão e, na direita, a
// tesoura), vértice por vértice: quantos ficam dentro da mesa (abaixo do tampo e dentro
// do contorno) e quão perto o antebraço e a mão chegam do corpo e da gola.
const ARMS = () => {
  const { world } = jogo;
  const outline = world.tableOutline();
  if (!outline) return null;
  const inside = ([x, y, z]) => {
    if (y > -0.005 || y < -7.36) return false;
    let c = false;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
      const [xi, zi] = outline[i];
      const [xj, zj] = outline[j];
      if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
    }
    return c;
  };
  // no duelo a barra do manto encosta no tampo, e a mão pousa ao lado dela: a
  // distância conta só o corpo acima da mesa
  const body = world.herBody().filter((p, k) => k % 3 === 0 && p[1] > 0.3);
  const near = (pts) => {
    let best = Infinity;
    for (let i = 0; i < pts.length; i += 3) for (const q of body) best = Math.min(best, (pts[i][0] - q[0]) ** 2 + (pts[i][1] - q[1]) ** 2 + (pts[i][2] - q[2]) ** 2);
    return Math.sqrt(best);
  };
  const out = {};
  for (const side of ['left', 'right']) {
    const arm = world.herArm(side);
    if (!arm.hand.length) return null;
    out[side] = {
      sunk: { upper: arm.upper.filter(inside).length, fore: arm.fore.filter(inside).length, hand: arm.hand.filter(inside).length },
      // o começo do antebraço é a junta do cotovelo, que sai de dentro do manto: conta
      // só o resto dele, do meio até o punho de lâminas
      body: { fore: near(arm.fore.filter((p) => Math.hypot(p[0] - arm.elbow[0], p[1] - arm.elbow[1], p[2] - arm.elbow[2]) > 1.2)), hand: near(arm.hand) },
    };
  }
  return out;
};

test('Átropos: nenhum dos braços entra na mesa nem no corpo, em nenhuma fase', { storage: ALL }, async (g) => {
  const { page } = g;
  const seen = [];
  const look = async (phase) => {
    const arms = await page.evaluate(ARMS);
    if (arms) for (const side of ['left', 'right']) seen.push({ phase: `${phase}, ${side === 'left' ? 'esquerda' : 'tesoura'}`, ...arms[side] });
  };
  // espiando: chegando, mostrando a cara e com a tensão no máximo
  for (const stage of ['1-1', '3-3', '5-1']) {
    await g.app('play', stage);
    for (let t = 0; t < 6; t += 0.5) { await g.tick(0.5); await look(`${stage} chegando`); }
    await page.evaluate(() => jogo.world.accuse(true));
    for (let t = 0; t < 3; t += 0.5) { await g.tick(0.5); await look(`${stage} mostrando`); }
    await page.evaluate(() => { jogo.world.accuse(false); jogo.world.tension(4); });
    for (let t = 0; t < 3; t += 0.5) { await g.tick(0.5); await look(`${stage} tensão`); }
  }
  // duelo: de pé, apontando a casa e batendo na mesa, a cada quarto de segundo
  for (const stage of ['1-4', '4-4']) {
    await g.app('play', stage);
    for (let k = 0; k < 200; k++) {
      const { state, busy } = await g.run();
      if (state.status !== 'playing') break;
      if (busy || state.turn !== 'you') { await g.tick(0.25); await look(`${stage} duelo`); continue; }
      await g.clickCell(threatOf(state, k % 3 !== 0));
    }
  }
  assert.ok(seen.length > 200, `poucas medidas: ${seen.length}`);
  // o pior de cada fase, para a mensagem dizer onde e quanto
  const worst = {};
  for (const m of seen) {
    const w = (worst[m.phase] ??= { upper: 0, fore: 0, hand: 0, foreBody: Infinity, handBody: Infinity });
    for (const k of ['upper', 'fore', 'hand']) w[k] = Math.max(w[k], m.sunk[k]);
    w.foreBody = Math.min(w.foreBody, +m.body.fore.toFixed(2));
    w.handBody = Math.min(w.handBody, +m.body.hand.toFixed(2));
  }
  const sunk = Object.entries(worst).filter(([, w]) => w.upper + w.fore + w.hand > 0);
  assert.deepEqual(sunk, [], `vértices dos braços dentro da mesa: ${JSON.stringify(sunk)}`);
  const close = Object.entries(worst).filter(([, w]) => w.foreBody < 0.03 || w.handBody < 0.03);
  assert.deepEqual(close, [], `antebraço, mão ou tesoura colados no corpo: ${JSON.stringify(close)}`);
});

test('sem WebGL aparece um aviso, não uma tela vazia', { noWebGL: true }, async (g) => {
  assert.match(await g.page.locator('#capa .aviso').innerText(), /WebGL/);
});

const only = process.argv[2];
let failed = 0;
for (const { name, options, run } of tests.filter((t) => !only || t.name.includes(only))) {
  let g;
  try {
    g = options.noWebGL || options.real ? await openGame({ storage: KNOWN, ...options }) : await start(options);
    await run(g);
    assert.deepEqual(g.problems, [], 'sem erros no console');
    console.log('ok  ', name);
  } catch (error) {
    failed++;
    console.log('FALHA', name, '\n     ', String(error.stack ?? error).split('\n').slice(0, 6).join('\n      '));
    if (g?.problems.length) console.log('      console:', g.problems.slice(0, 3).join(' | '));
  } finally {
    await g?.close();
  }
}
console.log(failed ? `${failed} falharam` : `todos passaram (${tests.length})`);
process.exit(failed ? 1 : 0);
