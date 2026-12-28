// Mexe em tudo ao acaso e confere se o estado continua coerente.
// node tests/monkey.mjs [sementes] [passos] [duelo: quase só duelos, até o fim]
import assert from 'node:assert/strict';
import { openGame } from '../tools/driver.mjs';

const [seeds = 3, steps = 260] = process.argv.slice(2, 4).map(Number);
const only = process.argv[4];
const SCREENS = [{ width: 1280, height: 720 }, { width: 390, height: 844, touch: true }, { width: 844, height: 390, touch: true }];

for (let seed = 1; seed <= seeds; seed++) {
  const g = await openGame({ ...SCREENS[seed % SCREENS.length], seed, clock: true, storage: { 'black-note:preferencias': { seen: { asked: true } }, 'black-note:campanha': { stages: {}, last: '1-1', all: true, strands: 1, threads: 3 } } });
  const { page } = g;
  await page.evaluate(() => jogo.world.stop());
  const seen = {};
  let best = 0;
  let worst = 0;
  for (let k = 0; k < steps; k++) {
    const done = await page.evaluate(async ([n, duels]) => {
      const { app, world } = jogo;
      const { STAGES } = await import('/site/js/campaign/stages.js');
      const { findProof } = await import('/site/js/engine/deduction.js');
      const { countAlone } = await import('/site/js/engine/solver.js');
      const { visibleView } = await import('/site/js/engine/game.js');
      const { getBoard } = await import('/site/js/engine/board.js');
      const { refusalOf } = await import('/site/js/store/session.js');
      const any = (list) => list[Math.floor(Math.random() * list.length)];
      const { screen, panel, run } = app.ui.get();
      const cells = run?.state.game?.cells ?? run?.state.cells;
      const cell = () => { const list = [...(cells ?? []).keys()].filter((i) => cells[i] !== 3); return any(list); };
      const lucky = () => { if (Math.random() < 0.08) return cell(); const mines = run.state.game?.mines ?? run.state.mines; const list = [...cells.keys()].filter((i) => cells[i] === 0 && (!mines || !mines[i])); return list.length ? any(list) : cell(); };
      const clickButton = () => { const list = [...document.querySelectorAll('#jogo button:not(:disabled)')].filter((b) => b.offsetParent && !/Apagar/.test(b.textContent)); if (list.length) any(list).click(); };
      const key = (name) => dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      const moves = {
        tecla: () => key(any(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter', 'f', 'd', 'h', 'a', 's', 'w', 'p', 'Escape'])),
        botao: clickButton,
        fase: () => screen === 'title' && !panel && app.play(any(STAGES).id),
        duelo: () => screen === 'title' && !panel && app.play(any(STAGES.filter((s) => s.duel)).id),
        // quem joga bem: quase sempre acerta, às vezes três de uma vez, sem esperar nada
        cacar: () => {
          if (run?.kind !== 'duel') return;
          for (let k = 0; k < any([1, 1, 1, 3]); k++) {
            const { state } = app.ui.get().run;
            const wanted = Math.random() < 0.88 ? 1 : 0;
            const list = [...state.cells.keys()].filter((i) => state.cells[i] === 0 && state.mines[i] === wanted);
            if (list.length) app.flip(any(list));
          }
        },
        virar: () => cells && app.flip(lucky()),
        prova: () => cells && run.kind === 'case' && [() => app.proof('toggle'), () => app.proof('pick', { index: cell() }), () => app.answer(any(['threat', 'safe'])), () => app.proof('pick', { index: cell() }), () => app.sign()].forEach((f) => Math.random() < 0.7 && f()),
        // uma prova de verdade, do começo ao fim, às vezes com a resposta trocada
        assinar: () => {
          const state = run?.kind === 'case' && !run.held && run.state;
          if (!state || state.game.status !== 'playing') return;
          const found = findProof(visibleView(state.game), countAlone(visibleView(state.game), state.told), (i) => state.spent.includes(i));
          if (!found) return;
          app.proof('toggle', { active: true });
          app.proof('pick', { index: found.target });
          app.answer(Math.random() < 0.25 ? 'safe' : found.claim);
          found.evidence.forEach((index) => app.proof('pick', { index }));
          app.sign();
        },
        // uma prova com números ao acaso perto da casa: quase sempre tem furo. Às vezes
        // responde com outro número, troca a resposta ou desiste
        furo: () => {
          const state = run?.kind === 'case' && !run.held && run.state;
          if (!state || state.game.status !== 'playing') return;
          const board = getBoard(state.game.board);
          const clues = board.cells.filter((i) => state.game.cells[i] === 1 && state.game.counts[i] > 0);
          const target = any(board.cells.filter((i) => refusalOf(state, i) === null));
          if (target === undefined || clues.length < 4) return;
          const near = (i) => Math.hypot((i % board.cols) - (target % board.cols), Math.floor(i / board.cols) - Math.floor(target / board.cols)) + Math.random();
          const close = [...clues].sort((a, b) => near(a) - near(b)).slice(0, 7);
          if (!state.proof.active) app.proof('toggle');
          app.proof('pick', { index: target });
          app.answer(any(['threat', 'safe']));
          close.slice(0, 3).forEach((index) => app.proof('pick', { index }));
          app.sign();
          for (let k = 0; k < 4; k++) if (Math.random() < 0.7) any([() => app.proof('pick', { index: any(close) }), () => app.sign(), () => app.answer(any(['threat', 'safe'])), () => app.proof('clear')])();
        },
        marcar: () => cells && app.mark(cell()),
        cursor: () => { const i = world.pick(Math.random() * innerWidth, Math.random() * innerHeight); world.setHover(i); },
        zoom: () => world.magnify(0.6 + Math.random(), { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1 }),
        janela: () => world.resize(...any([[1280, 720], [390, 844], [844, 390], [700, 700]]), { top: 0, bottom: 90 }),
        sair: () => n % 9 === 0 && app.goTitle(),
      };
      const name = any(duels ? ['duelo', 'duelo', ...Array(24).fill('cacar'), 'virar', 'cursor', 'cursor', 'cursor', 'zoom', 'janela', 'tecla', n % 7 ? 'cacar' : 'botao'] : ['tecla', 'botao', 'fase', 'fase', 'duelo', 'duelo', 'cacar', 'cacar', 'cacar', 'cacar', 'cacar', 'cacar', 'virar', 'virar', 'virar', 'virar', 'virar', 'prova', 'assinar', 'assinar', 'furo', 'furo', 'marcar', 'cursor', 'cursor', 'zoom', 'janela', 'sair']);
      moves[name]();
      return name;
    }, [k, only === 'duelo']);
    seen[done] = (seen[done] ?? 0) + 1;
    await page.clock.runFor(Math.random() < 0.15 ? 2600 : 180);
    await page.evaluate((s) => { for (let k = 0; k < s; k++) jogo.world.advance(1 / 20); if (Math.random() < 0.05) jogo.world.draw(); }, Math.random() < 0.15 ? 40 : 4);
    const state = await page.evaluate(() => {
      const { app: { ui }, world } = jogo;
      const { run, screen, panel, selected } = ui.get();
      const game = run?.state.game;
      return { screen, panel, selected, kind: run?.kind, ended: Boolean(run?.ended), over: ['won', 'lost'].includes((game ?? run?.state)?.status), held: Boolean(run?.held), yarn: run?.kind === 'case' ? run.yarn : null, flying: run?.flights?.length > 0, table: world.board.group.parent.visible, game: game && { status: game.status, cells: [...game.cells], mines: game.mines && [...game.mines], counts: game.counts && [...game.counts] }, dom: { title: document.querySelectorAll('.title').length, bar: document.querySelectorAll('.bar').length, panel: document.querySelectorAll('.panel').length }, clock: jogo.app.clock.isRunning() };
    });
    assert.equal(state.dom.title, state.screen === 'title' ? 1 : 0);
    assert.equal(state.dom.bar, state.screen === 'game' ? 1 : 0);
    assert.equal(state.dom.panel, state.panel ? 1 : 0);
    if (state.panel || state.ended || state.held || state.screen === 'title') assert.equal(state.clock, false, 'relógio parado fora da partida');
    if (state.game?.mines && state.game.status === 'playing') state.game.cells.forEach((c, i) => { if (c === 1) assert.equal(state.game.mines[i], 0, 'ameaça aberta com partida em curso'); });
    if (state.game?.status === 'won') state.game.cells.forEach((c, i) => { if (c !== 3 && !state.game.mines[i]) assert.equal(c, 1, 'venceu com casa segura fechada'); });
    if (state.yarn) assert.ok(state.yarn.strands >= 0 && state.yarn.strands <= 3 && state.yarn.threads >= 0 && state.yarn.threads <= 3, 'fios dentro do carretel');
    // nas cenas do fim a mesa sai de cena
    if (state.screen === 'game' && !state.over && !state.held) assert.equal(state.table, true, 'a mesa sempre volta');
    if (state.over && !state.ended) assert.notEqual(state.panel, 'pause', 'não se pausa a cena do fim');
    // de vez em quando, espera tudo assentar e compara a mesa com o estado
    if (done === 'furo' || k % 25 === 0) {
      const table = await page.evaluate(() => {
        for (let t = 0; t < 40; t++) jogo.world.advance(1 / 20);
        const { run, panel } = jogo.app.ui.get();
        if (run?.kind !== 'case' || run.held || run.ended || panel) return null;
        const { proof, doubted, spent, game } = run.state;
        const mesh = jogo.world.board.group.children.find((m) => m.renderOrder === 6);
        let shown = 0;
        for (let i = 0; i < mesh.count; i++) if (mesh.instanceMatrix.array[i * 16 + 5] > 0.5) shown++;
        const hers = (proof.objection?.ghost ?? proof.result?.ghost ?? []).filter((i) => !game.proofs[i]);
        const sign = document.querySelector('.sign');
        return { shown, hers: hers.length, facing: Boolean(proof.objection && !proof.objection.answered), sign: sign ? !sign.disabled : null, status: game.status, twice: new Set(spent).size !== spent.length || new Set(doubted).size !== doubted.length };
      });
      if (table && table.status === 'playing') {
        assert.equal(table.shown, table.hers, 'os xis da mesa são os da versão dela');
        if (table.facing) assert.equal(table.sign, false, 'com o furo aberto não se assina');
        assert.equal(table.twice, false);
      }
    }
    // no duelo: placar, registro, sequência na tela e fios presos nela contam a mesma coisa
    if (state.kind === 'duel') {
      const duel = await page.evaluate(async (rest) => {
        const { currentRun, pathOf } = await import('/site/js/engine/rally.js');
        const { temperOf, tiesOf } = await import('/site/js/story/temper.js');
        const { app, world } = jogo;
        if (rest) for (let t = 0; t < 40; t++) world.advance(1 / 20);
        const { run } = app.ui.get();
        if (run?.kind !== 'duel') return null;
        const { log, score, cells, owner, goal, status } = run.state;
        const path = pathOf(log).at(-1);
        return { path, score, owned: { you: owner.filter((o) => o === 1).length, her: owner.filter((o) => o === 2).length }, caught: cells.filter((c) => c === 4).length, hits: currentRun(log).hits, streak: run.streak ?? null, web: world.web.size(), ties: tiesOf(log), temper: temperOf(log), goal, status, moves: log.length, ended: Boolean(run.ended), dom: document.querySelectorAll('.streak').length };
      }, k % 6 === 0);
      if (duel) {
        assert.deepEqual(duel.path, duel.score);
        assert.deepEqual(duel.owned, duel.score);
        assert.equal(duel.caught, duel.score.you + duel.score.her);
        assert.ok(duel.score.you <= duel.goal && duel.score.her <= duel.goal);
        assert.ok(duel.web <= 12);
        if (duel.streak && !duel.streak.cut) assert.ok(duel.streak.hits >= 2 && duel.streak.hits <= Math.max(duel.hits, duel.streak.hits));
        if (duel.status === 'playing' && duel.hits >= 2 && duel.streak && !duel.streak.cut) assert.ok(duel.streak.hits <= duel.hits, 'a tela não conta a mais');
        if (duel.status === 'playing' && duel.hits >= 2 && !duel.streak?.cut) assert.ok(duel.web <= Math.max(duel.ties, 0), 'só a sorte prende fio');
        best = Math.max(best, duel.hits);
        worst = Math.max(worst, duel.temper);
      }
    }
    assert.deepEqual(g.problems, []);
  }
  // no fim de tudo, um duelo novo começa sem sobra do anterior
  await page.evaluate(() => { jogo.app.closePanel(); jogo.app.goTitle(); jogo.app.learn('duel'); });
  await page.clock.runFor(3000);
  assert.deepEqual(await page.evaluate(() => [jogo.world.web.size(), jogo.app.ui.get().run.streak ?? null]), [0, null]);
  console.log('semente', seed, JSON.stringify(SCREENS[seed % SCREENS.length]), 'maior sequência', best, 'raiva', worst, JSON.stringify(seen));
  await g.close();
}
console.log('coerente até o fim');
