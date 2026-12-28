// Quem conduz o jogo: telas, partida, duelo, aulas, relógio e gravação. A
// interface lê "ui"; o mundo 3D recebe cada mudança já decidida pelo motor.
import { CHAPTERS, PRACTICE, STAGES, leadsOf, stageById, nextStage } from './campaign/stages.js';
import { LESSONS } from './campaign/lessons.js';
import { STRANDS, cutThread, earnStrand, hasTurned, isOpen, loseStrand, record, upNext } from './campaign/progress.js';
import { DIFFICULTIES, getBoard } from './engine/board.js';
import { chooseStrike, duelView, findOpening, newDuel, oddsOf, strike } from './engine/duel.js';
import { currentRun, leapOf, longestRun, worstOf } from './engine/rally.js';
import { CLOSED, MARKED, OPEN, canOpenAround, isClue, isOver, summarize, visibleView } from './engine/game.js';
import { generateCase } from './engine/generator.js';
import { simplestProof } from './engine/deduction.js';
import { findHint } from './engine/hint.js';
import { THREAT } from './engine/solver.js';
import { judgeOpening } from './engine/judge.js';
import { placeMines } from './engine/mines.js';
import { createRng, randomSeed } from './engine/rng.js';
import { applesOf, createCase, isFacing, packCase, provable, reduceCase, refusalOf, unpackCase } from './store/session.js';
import { MOST } from './engine/deduction.js';
import { addRecord, prefs, progress, recordKey, records, savedRun } from './store/settings.js';
import { createStopwatch } from './store/stopwatch.js';
import { createStore } from './store/store.js';
import { LINES, NOTES } from './story/lines.js';
import { createLinePicker, readDuel, readScene, tensionOf, urgencyOf } from './story/director.js';
import { caughtUp, scoreWords, temperOf, tiesOf, turnedAround, wasLucky } from './story/temper.js';
import { audio } from './audio/audio.js';
import { FLIGHT } from './ui/frame.js';

const PAUSE = { 3: 0, 2: 6000, 1: 14000 }; // silêncio mínimo antes de cada urgência
const HOLD = 5600;
const REGRET = 2800; // quanto uma prova recusada fica na mesa, em ms
const IDLE_AFTER = 45000;
const FREE_PLACES = CHAPTERS.map((chapter) => chapter.scene);

export function createApp(world) {
  const ui = createStore({
    screen: 'title', selected: upNext(progress.get()), run: null, panel: null, card: null, speech: null,
    hand: 'open', cursor: null, resumable: null,
  });
  const clock = createStopwatch();
  const pickLine = createLinePicker(LINES);
  const pickNote = createLinePicker(Object.fromEntries(Object.entries(NOTES).map(([k, list]) => [k, list.map((t) => ['teo', t])])));
  let spokeAt = -Infinity;
  let idle = null;
  let token = 0; // muda a cada partida: temporizadores antigos perdem a validade
  let warned = false;
  let hurry = null; // atalho para pular a cena do fim

  const run = () => ui.get().run;
  const setRun = (changes) => ui.set((s) => ({ ...s, run: { ...s.run, ...changes } }));
  const later = (ms, fn) => { const mine = token; setTimeout(() => { if (mine === token) fn(); }, ms); };

  // ---- falas e rabiscos ----
  function speak(line, hold = HOLD) {
    if (!line || !prefs.get().comments || run()?.kind === 'lesson') return;
    spokeAt = performance.now();
    const speech = { who: line.who, text: line.text, id: spokeAt };
    ui.set({ speech });
    setTimeout(() => ui.set((s) => (s.speech === speech ? { ...s, speech: null } : s)), hold);
  }

  function say(scene) {
    if (performance.now() - spokeAt >= PAUSE[urgencyOf(scene)]) speak(pickLine(scene));
  }

  // A conversa da fase corre em pedaços, conforme a investigação anda. Cada
  // fala espera a anterior: quem joga rápido não perde o começo.
  function talk(upTo) {
    const { stage, told = 0, ended } = run() ?? {};
    if (!stage?.talk || upTo < told || ended) return;
    const [who, text] = stage.talk[told];
    setRun({ told: told + 1 });
    later(Math.max(0, spokeAt + 3400 - performance.now()), () => {
      if (run().ended) return;
      speak({ who, text });
      talk(upTo);
    });
  }

  function scribble(kind, vars, options) {
    const line = pickNote(kind, vars);
    if (line) world.write(line.text, options);
  }

  // ---- telas ----
  function goTitle(stageId = ui.get().selected) {
    // quem acabou de vencer volta com a fase seguinte já escolhida
    const { kind, ended, stage: done } = run() ?? {};
    if (ended?.won && (kind === 'duel' || !run().free)) stageId = nextStage(done.id)?.id ?? stageId;
    token++;
    hurry = null;
    clock.pause();
    clearTimeout(idle);
    const stage = stageById(stageId) ?? stageById('1-1');
    ui.set((s) => ({ ...s, screen: 'title', selected: stage.id, run: null, panel: null, card: null, speech: null, resumable: readSaved() }));
    world.title(stage.scene);
    audio.scene(stage.scene, 0);
  }

  function select(id) {
    if (id === ui.get().selected) return;
    const before = stageById(ui.get().selected);
    const stage = stageById(id);
    ui.set({ selected: id });
    audio.play('pick');
    if (before.scene === stage.scene) return;
    world.title(stage.scene);
    audio.scene(stage.scene, 0);
  }

  // Abre uma partida já montada: anuncia, arruma a mesa e liga o relógio.
  function open(next, { fresh = true, seconds = 0, card = true, greet = null } = {}) {
    token++;
    hurry = null;
    warned = false;
    spokeAt = -Infinity;
    clock.pause();
    clock.reset(seconds);
    const yarn = next.kind === 'case' && !next.free ? yarnNow() : null;
    const cardTime = next.stage.rule === 'hands' && !prefs.get().seen.hands ? 3900 : 2400; // o desenho da torre pede mais tempo
    ui.set((s) => ({ ...s, screen: 'game', run: { ended: null, busy: false, held: false, free: null, flights: [], yarn, lit: false, ...next }, panel: null, speech: null, cursor: null, hand: 'open', card: card ? { ...next.stage, id: token, time: cardTime } : null }));
    world.begin(next.state, next.stage, { fresh, scarred: hasTurned(progress.get()) });
    audio.scene(next.kind === 'duel' ? 'void' : next.stage.scene, 1);
    audio.play(card ? 'card' : 'page');
    if (card) later(cardTime - 60, () => ui.set({ card: null }));
    if (greet) later(700, () => say(greet));
    sync();
    glance();
  }

  function play(id = ui.get().selected) {
    const stage = stageById(id);
    if (!isOpen(progress.get(), id)) return;
    progress.set({ last: id });
    ui.set({ selected: id });
    if (stage.duel) return startDuel(stage);
    return open({ kind: 'case', stage, state: createCase({ stage: id, rule: stage.rule, limit: stage.limit ?? null }) });
  }

  function playFree(difficulty) {
    const logic = prefs.get().logic;
    const place = FREE_PLACES[Math.floor(Math.random() * FREE_PLACES.length)];
    const stage = { ...DIFFICULTIES[difficulty], id: difficulty, place: 'Jogo livre', rule: 'none', scene: place };
    open({ kind: 'case', free: difficulty, stage, state: createCase({ stage: difficulty, mode: logic ? 'logic' : 'classic' }) });
    later(3000, () => say('free'));
  }

  // Mesmo caso, do zero. No duelo, uma mesa nova.
  function restart() {
    const { kind, stage, free, lesson } = run();
    if (kind === 'lesson') return learn(lesson.def.id);
    if (free) return playFree(free);
    if (kind === 'duel') return startDuel(stage, true);
    return open({ kind, stage, state: createCase({ stage: stage.id, rule: stage.rule, limit: stage.limit ?? null, attempt: run().state.attempt + 1 }) }, { card: false, greet: 'retry' });
  }

  function next() {
    const following = nextStage(run().stage.id);
    if (following) play(following.id);
    else goTitle();
  }

  // ---- jogadas de um caso ----
  function dispatch(action) {
    const { state } = run();
    const after = reduceCase(state, action);
    if (after === state) return false;
    setRun({ state: after });
    world.change(after, state);
    react(state, after);
    store();
    glance();
    return true;
  }

  // "Provar" só acende quando há o que provar na mesa, e ele para para olhar. A
  // conta espera um respiro, para não pesar na jogada.
  function glance() {
    const { kind, state } = run();
    if (kind !== 'case') return;
    later(140, () => {
      if (run().state !== state) return;
      const lit = provable(state);
      if (lit === run().lit) return;
      setRun({ lit });
      if (!lit || state.proof.active) return;
      later(260, () => { if (run().lit && !run().held) { audio.play('idea'); scribble('idea'); } });
    });
  }

  function deal(index) {
    const { state, stage } = run();
    const board = getBoard(stage.id);
    const random = createRng(randomSeed());
    if (state.mode === 'classic') return { mines: placeMines(board, board.threats, index, random), veil: null, verified: null };
    const gentle = stage.chapter === 0 || stage.id === 'iniciante';
    return generateCase({ board, first: index, random, gentle, stolen: stage.stolen ?? 0, proofs: stage.proofs ?? 0 });
  }

  // Só a campanha guarda fios: jogo livre é campo minado puro.
  const spare = () => { const { kind, free } = run(); return kind === 'case' && !free && progress.get().threads > 0; };

  function flip(index) {
    const { kind, state, ended, held } = run() ?? {};
    if (ended || held || ui.get().panel) return;
    if (kind === 'lesson') {
      const seen = state.game.cells[index] === OPEN;
      return void attempt(state.proof.active ? { type: 'proof', step: 'pick', index } : { type: seen ? 'look' : 'open', index });
    }
    if (kind === 'duel') return void strikeAt(index);
    if (kind !== 'case') return;
    if (state.proof.active) return void proof('pick', { index });
    const { game } = state;
    if (game.cells[index] === OPEN) return void chord(index);
    if (game.cells[index] !== CLOSED) return void audio.play('dull');
    if (game.status === 'idle') {
      const { mines, veil, verified } = deal(index);
      dispatch({ type: 'start', index, mines, veil, verified });
      scribble('opening');
      const shown = run().stage.rule === 'hands' ? showHands(900) : 0;
      later(shown + 1100, () => talk(0));
      return;
    }
    dispatch({ type: 'open', index, spare: spare(), judgement: judgeOpening(visibleView(game), [index]) });
  }

  // Na torre o número conta em cruz, e é a mesa que mostra: assim que os primeiros
  // aparecem, um ponteiro anda duas casas para cada lado de um deles e, para quem
  // está chegando, de outro. Devolve quanto isso demora, em ms.
  function showHands(wait) {
    const { game } = run().state;
    const { cells, neighbors } = getBoard(game.board);
    const closed = (i) => neighbors[i].filter((n) => game.cells[n] === CLOSED).length;
    const best = (list, value) => list.reduce((a, b) => (a === undefined || value(b) > value(a) ? b : a), undefined);
    const clues = cells.filter((i) => isClue(game, i));
    const first = best(clues, (i) => neighbors[i].length * 10 + closed(i));
    const second = best(clues.filter((i) => i !== first && !neighbors[i].includes(first)), (i) => game.counts[i] * 10 + closed(i));
    const shown = [first, prefs.get().seen.hands ? undefined : second].filter((i) => i !== undefined);
    shown.forEach((i, k) => later(wait + k * 2700, () => {
      if (run().ended || ui.get().panel) return;
      world.sweepReach(i, (beat) => audio.play('hand', beat));
      if (k === 1) prefs.set((p) => ({ ...p, seen: { ...p.seen, hands: true } }));
    }));
    return shown.length * 2700;
  }

  function chord(index) {
    const { game } = run().state;
    if (!canOpenAround(game, index)) {
      if (isClue(game, index)) world.flashReach(index);
      return;
    }
    const targets = getBoard(game.board).neighbors[index].filter((n) => game.cells[n] === CLOSED);
    dispatch({ type: 'around', index, spare: spare(), judgement: judgeOpening(visibleView(game), targets) });
  }

  function mark(index) {
    const { kind, state, ended, held } = run() ?? {};
    if (ended || held || ui.get().panel) return;
    if (kind === 'lesson') return void attempt({ type: 'mark', index });
    if (kind === 'duel') return void strikeAt(index); // marcar também é apontar
    if (kind === 'case' && !state.proof.active) dispatch({ type: 'mark', index });
  }

  // O gesto principal, conforme a mão escolhida no celular.
  const touch = (index) => (ui.get().hand === 'mark' && run()?.kind !== 'duel' && !run()?.state.proof?.active ? mark(index) : flip(index));

  function proof(step, extra = {}) {
    const { kind, state, ended, held } = run() ?? {};
    if (ended || held) return;
    if (kind === 'lesson') return void attempt({ type: 'proof', step, ...extra });
    if (kind !== 'case') return;
    if (state.game.status !== 'playing') return void audio.play('dull');
    const { active } = state.proof;
    if (step === 'toggle' && !active && extra.active !== false && !provable(state)) return void audio.play('dull');
    if (step === 'pick' && refuse(state, extra.index)) return;
    if (dispatch({ type: 'proof', step, ...extra })) return;
    audio.play('dull');
    if (step === 'pick') crowd(state, extra.index);
  }

  // Quinto número: não cabe. As fichas sacodem.
  function crowd({ proof: { target, evidence }, game }, index) {
    if (target === null || evidence.length < MOST || !isClue(game, index)) return;
    setRun({ crowded: true });
    later(320, () => setRun({ crowded: false }));
  }

  // Casa que não vale prova: ela sacode e, de vez em quando, ele resmunga.
  function refuse(state, index) {
    if (isClue(state.game, index) || index === state.proof.target) return false;
    const reason = refusalOf(state, index);
    if (reason === null) return false;
    audio.play('dull');
    if (reason !== 'known') world.nudge(index);
    if (reason === 'easy' || reason === 'told') say(reason);
    return true;
  }

  function hint() {
    const { kind, state, ended, held } = run() ?? {};
    if (kind === 'duel') return pointOut();
    if (kind !== 'case' || ended || held || state.game.status !== 'playing' || state.hints < 1 || state.hint) return;
    const found = findHint(visibleView(state.game), (i) => state.game.cells[i] === MARKED);
    if (!found) return void speak({ who: 'teo', text: 'Nem ele sabe.' });
    if (state.proof.active) dispatch({ type: 'proof', step: 'toggle', active: false });
    dispatch({ type: 'hint', hint: found });
    audio.play('caw');
  }

  // Tudo o que a cena devolve depois de uma jogada.
  function react(before, after) {
    const cue = readScene(before, after);
    armIdle();
    sync();
    if (!cue) return void debate(before.proof, after.proof);
    cue.sounds.forEach(audio.play);
    if (touchedThreat(after, before)) return spend(after, before);
    const result = after.proof.result !== before.proof.result ? after.proof.result : null;
    if (cue.scene === 'guess') scribble('guess');
    const level = tensionOf(after.game);
    audio.tension(level);
    world.tension(after.game.status === 'playing' ? level : 0);
    // depois da tensão: é a prova que decide se ela aparece agora
    if (result) reactProof(result, after);
    else debate(before.proof, after.proof);
    if (isOver(after.game)) return finishCase(after, before);
    if (cue.scene) say(cue.scene);
    if (summarize(after.game).progress >= 0.5) talk(1);
    return undefined;
  }

  // Enquanto o furo estiver aberto ela fica debruçada na mesa. Fechado, a pergunta
  // dela perde o sentido.
  function debate(before, now) {
    world.accuse(isFacing(now) || now.result?.outcome === 'open');
    if (isFacing(before) && !isFacing(now)) ui.set((s) => ([...LINES.doubt, ...LINES.again].some(([, text]) => text === s.speech?.text) ? { ...s, speech: null } : s));
    if (!now.objection?.answered || before.objection?.answered) return;
    world.mood('smile', 0.4);
    later(1100, () => world.mood(null));
  }

  function reactProof(result, after) {
    world.accuse(result.outcome === 'open');
    if (result.outcome !== 'proven') {
      scribble('miss');
      fray();
      later(REGRET, () => { if (run().state.proof === after.proof) wipe(); });
      return;
    }
    scribble('proof', { sum: result.note.numbers.join(' + ') }, { mark: result.claim === 'threat' ? 'red' : null, pace: 1.3 });
    world.mood('smile', 0.5);
    later(1600, () => world.mood(null));
    earn(result);
  }

  // ---- fios ----
  // "yarn" é o que a barra mostra: muda quando o fio pousa ou cai. O que vale fica
  // no progresso, gravado na hora.
  const yarnNow = () => { const { strands, threads } = progress.get(); return { strands, threads }; };

  function bank(change) {
    if (run().kind === 'lesson') return change(run().yarn);
    progress.set(change);
    return yarnNow();
  }

  // O fio da prova voa da mesa até a barra; o terceiro torce os três num extra.
  function earn({ target, note }) {
    const { yarn } = run();
    if (!yarn) return note.id % STRANDS === 0 ? later(300, triumph) : undefined;
    const after = bank(earnStrand);
    const slot = Math.min(yarn.strands, STRANDS - 1);
    const flight = { id: note.id, slot, from: world.project(target) };
    setRun({ flights: [flight] });
    return later(world.isCalm() ? 0 : FLIGHT, () => {
      audio.play('land');
      setRun({ flights: [], yarn: { ...yarn, strands: slot + 1 } });
      if (after.threads > yarn.threads) later(380, () => { setRun({ yarn: after }); triumph(); });
    });
  }

  function triumph() {
    world.cutIn();
    audio.play('gaze');
    say('thread');
  }

  // Assinou sem provar: um dos finos arrebenta.
  function fray() {
    const { yarn } = run();
    if (!yarn?.strands) return;
    const after = bank(loseStrand);
    later(260, () => { audio.play('snip'); setRun({ yarn: after }); });
  }

  // Esta jogada, e não uma anterior, acertou uma ameaça e o fio extra segurou.
  const touchedThreat = ({ game }, before) => game.turn !== before.game.turn && game.status !== 'lost' && game.last.hit?.length > 0;

  // Tocou numa ameaça com um fio de sobra: a mesa para, ela corta o extra e o
  // jogo volta de onde estava. Um clique encurta a cena.
  function spend(after, before) {
    const { yarn } = run();
    const rest = bank(cutThread);
    setRun({ held: true });
    sync();
    let over = false;
    const back = () => {
      if (over) return;
      over = true;
      hurry = null;
      world.backToTable();
      setRun({ held: false });
      sync();
      if (isOver(after.game)) return finishCase(after, before);
      later(420, () => setRun({ yarn: rest }));
      later(900, () => say('spared'));
      if (run().kind === 'lesson') later(1300, advance);
    };
    later(700, () => {
      world.cutSpare({ left: yarn.threads, onSnip: () => audio.play('snip') });
      later(500, () => { if (!over) hurry = back; });
      later(world.isCalm() ? 1900 : 2500, back);
    });
  }

  // O que os números já diziam sobre a casa errada, para a mesa mostrar.
  function whatWasThere(before, after) {
    if (after.game.cause !== 'threat' || after.judgement?.verdict !== 'guess') return null;
    const view = visibleView(before.game);
    const [hit] = after.game.exploded;
    const told = simplestProof(view, hit, THREAT);
    return told ? { target: hit, evidence: told } : findHint(view, () => true);
  }

  function finishCase(state, before) {
    clock.pause();
    const { stage, free } = run();
    const seconds = clock.elapsed();
    const won = state.game.status === 'won';
    const apples = applesOf(state, stage.proofs ?? Infinity);
    const key = free && recordKey(free, state.mode === 'logic');
    const best = free ? records.get()[key]?.seconds : progress.get().stages[stage.id]?.seconds;
    if (won && free) addRecord(key, seconds);
    if (won && !free) progress.set((p) => record(p, stage.id, { apples, seconds }));
    savedRun.write(null);
    const missed = won ? null : whatWasThere(before, state);
    if (missed) later(620, () => world.regret(missed));
    const line = won ? stage.talk?.[2] : pickLine('lost');
    endWith({ won, seconds, apples, fresh: won && best !== undefined && seconds < best, line }, won ? 700 : missed ? 2100 : 1000);
  }

  // A cena do fim: primeiro a imagem, depois a faixa com o resultado. Um clique
  // no meio do caminho pula direto para ela.
  function endWith(result, wait) {
    let begun = false;
    const show = () => { if (run() && !run().ended) setRun({ ended: result }); };
    const begin = () => {
      if (begun) return;
      begun = true;
      if (result.won) world.finishWon({ bound: result.bound, temper: result.temper });
      else world.finishLost({ onSnip: () => audio.play('snip') });
      if (result.won) audio.play('won');
      audio.scene(result.won && !result.duel ? run().stage.scene : 'void', 0);
      hurry = null;
      later(450, () => { hurry = show; });
      later(1500, show);
    };
    later(450, () => { if (!begun) hurry = begin; });
    later(wait, begin);
  }

  // ---- duelo ----
  // "turn" e "tally" são o que o placar mostra: só mudam quando a jogada
  // termina de acontecer na mesa. "flights" são os xis a caminho dele.
  function startDuel(stage, again = false) {
    const { first: opens = false } = stage.duel;
    const random = createRng(randomSeed());
    const deal = () => setTable(stage, opens ? 'her' : 'you', random);
    // no primeiro duelo ela começa, e a abertura dela mostra como se joga
    const { state, script } = opens ? findOpening(deal, random) : { state: deal(), script: [] };
    open({ kind: 'duel', stage, state, script, busy: opens, turn: state.turn, tally: state.score, flights: [] }, { card: !again });
    if (!again) later(2600, () => talk(0));
    if (opens) later(again ? 1900 : 4300, herTurn);
  }

  function setTable(stage, starter, random) {
    const board = getBoard(stage.id);
    const middle = board.cells.filter((i) => Math.hypot((i % board.cols) - (board.cols - 1) / 2, Math.floor(i / board.cols) - (board.rows - 1) / 2) < Math.min(board.cols, board.rows) * 0.42);
    const first = middle[Math.floor(random() * middle.length)];
    return newDuel(stage.id, placeMines(board, board.threats, first, random), first, starter);
  }

  function strikeAt(index) {
    const { state, busy } = run();
    if (state.cells[index] !== CLOSED) return;
    if (busy || state.turn !== 'you') return void audio.play('dull');
    act(index);
  }

  function herTurn() {
    const { state, script, stage, ended } = run();
    if (ended || state.turn !== 'her' || state.status !== 'playing') return;
    if (ui.get().panel) return later(300, herTurn); // na pausa ela também espera
    if (script.length) {
      setRun({ script: script.slice(1) });
      return act(script[0]);
    }
    return act(chooseStrike(duelView(state), stage.duel, Math.random, state.chain).index);
  }

  function act(index) {
    const { state } = run();
    const after = strike(state, index, state.turn === 'you' ? oddsOf(state, index) : null);
    if (after === state) return;
    const { by, hit, cells } = after.last;
    // quem acerta pode seguir na hora, sem esperar o xis pousar
    setRun({ state: after, busy: by === 'her' || !hit || after.status !== 'playing' });
    if (by === 'you') later(hit && !world.isCalm() ? 240 : 0, () => rally(state, after));
    world.strike(after, state, () => {
      audio.play(hit ? (by === 'her' ? 'snag' : 'stamp') : cells.length > 5 ? 'sweep' : 'tile');
      if (hit) fly(index, after);
      else later(650, () => settle(after));
    });
  }

  // A sequência de quem joga: do segundo acerto em diante ela aparece contada. O que
  // dava para saber para por aí. O que foi sorte prende fios na Átropos, e ela vai
  // perdendo a paciência. No erro, a tesoura corta tudo de uma vez.
  function rally(before, after) {
    const temper = temperOf(after.log);
    if (!after.last.hit) {
      if (currentRun(before.log).hits < 2) return;
      const { streak } = run();
      world.release({
        temper,
        onSnip() {
          audio.play('tatter');
          if (!streak || run().streak !== streak) return;
          setRun({ streak: { ...streak, cut: true } });
          later(900, () => { if (run().streak?.cut) setRun({ streak: null }); });
        },
      });
      return;
    }
    const lucky = wasLucky(after.log);
    if (lucky && !temper) world.suspect(after.last.origin);
    const { hits, odds } = currentRun(after.log);
    // quem joga rápido pode já ter errado: a sequência que ia crescer acabou
    if (hits < 2 || currentRun(run().state.log).hits < hits) return;
    const old = temperOf(before.log);
    const turned = turnedAround(after);
    setRun({ streak: { hits, odds, cut: false } });
    audio.play('pluck', hits);
    world.rally({ hits, ties: tiesOf(after.log), temper, lucky, turned, onSlam: () => audio.play('slam', temper) });
    if (temper > old && temper >= 3) later(180, () => audio.play(temper === 4 ? 'shriek' : 'crack'));
    else if (turned) later(180, () => audio.play('crack'));
    // o rosto dela em faixa, uma vez por duelo: no limite da paciência ou no empate.
    // Onde ela não cabe no quadro, a cada degrau
    const limit = !run().stared && (temper === 4 || caughtUp(after));
    if (limit || (temper > old && temper >= 2 && world.herHidden())) {
      if (limit) setRun({ stared: true });
      later(420, () => world.cutIn('her'));
    }
    if (turned) later(300, () => speak(pickLine('duelLost', scoreWords(worstOf(after.log)))));
  }

  // O xis sai da casa e pousa no placar de quem acertou. Só aí o ponto aparece.
  function fly(index, after) {
    const { by } = after.last;
    const flight = { id: after.move, by, slot: after.score[by] - 1, from: world.project(index) };
    setRun({ flights: [...run().flights, flight] });
    later(world.isCalm() ? 0 : FLIGHT, () => {
      const { tally, flights } = run();
      audio.play('land');
      setRun({ tally: { ...tally, [by]: flight.slot + 1 }, flights: flights.filter((f) => f !== flight) });
      later(120, () => settle(after));
    });
  }

  // A jogada assentou: comentário, tensão e a vez de quem vem agora.
  function settle(after) {
    const { state, turn } = run();
    if (state !== after) return; // já veio outra jogada por cima
    audio.tension(Math.max(temperOf(after.log), Math.min(4, 1 + Math.floor((Math.max(after.score.you, after.score.her) / after.goal) * 3.4))));
    if (after.status !== 'playing') return finishDuel(after);
    // ao subir um degrau ela fala na hora; fora disso, espera a sua vez
    const scene = readDuel(after);
    if (after.last.by === 'you' && temperOf(after.log) > temperOf(after.log.slice(0, -1))) speak(pickLine(scene));
    else say(scene);
    if (turn !== after.turn) {
      setRun({ turn: after.turn });
      world.turn(after.turn);
      audio.play('lamp');
    }
    if (after.turn === 'her') return later(after.last.by === 'her' ? 380 : 900, herTurn);
    setRun({ busy: false });
    // nas primeiras capturas de quem está aprendendo, o corvo ajuda de graça
    if (after.score.you < (run().stage.duel.help ?? 0)) later(700, () => { if (run().state === after) pointOut({ free: true }); });
    return undefined;
  }

  // Dica no duelo: o corvo mostra uma ameaça que os números já entregam.
  function pointOut({ free = false } = {}) {
    const { state, busy, ended } = run();
    if (ended || busy || state.turn !== 'you' || state.hint || (!free && state.hints < 1)) return;
    const found = findHint(duelView(state), () => false, THREAT);
    if (!found) return free ? undefined : void speak({ who: 'teo', text: 'Nem ele sabe.' });
    const after = { ...state, hint: found, hints: state.hints - (free ? 0 : 1) };
    setRun({ state: after });
    world.hint(after, state);
    audio.play('caw');
  }

  function finishDuel(state) {
    clock.pause();
    const { stage } = run();
    const won = state.status === 'won';
    // virar de longe vale tanto quanto ganhar de longe
    const apples = [won, ...leadsOf(stage).map((lead) => won && leapOf(state) >= lead)];
    const seconds = clock.elapsed();
    const { hits } = longestRun(state.log);
    const worst = worstOf(state.log);
    const turned = turnedAround(state);
    const again = Boolean(progress.get().stages[stage.id]); // a história da fase só na primeira vitória
    if (stage.practice) prefs.set((p) => ({ ...p, seen: { ...p.seen, duel: true } }));
    else if (won) progress.set((p) => record(p, stage.id, { apples, seconds, hits, turn: turned ? { you: worst.you, her: worst.her } : null }));
    const line = turned && again ? pickLine('duelTurned', scoreWords(worst)) : stage.talk?.[won ? 1 : 2];
    const ties = tiesOf(state.log);
    endWith({ won, seconds, apples, duel: true, turned, line, bound: won ? Math.max(ties >= 4 ? ties : 0, turned ? 5 : 0) : 0, temper: temperOf(state.log) }, 900);
  }

  // ---- aulas ----
  function learn(id) {
    if (id === 'duel') return startDuel(PRACTICE);
    store();
    const back = run()?.kind === 'case' && !run().ended && packRun() !== null;
    const def = LESSONS[id];
    const { board } = def;
    let state = createCase({ stage: board.id });
    const step = (action) => { state = reduceCase(state, action); };
    if (!def.waits) {
      step({ type: 'start', index: board.start, mines: board.mines, veil: null, verified: true });
      for (const index of board.opened) step({ type: 'open', index, judgement: { verdict: 'sound' } });
    }
    const stage = { id: board.id, name: def.name, place: 'Aula', scene: def.scene, rule: 'none' };
    open({ kind: 'lesson', stage, state, yarn: def.yarn ?? null, lesson: { def, back, at: 0, part: def.steps[0].part, ready: false, slip: 0 } }, { card: false });
    later(1300, showStep);
  }

  function showStep() {
    const { lesson } = run();
    const step = lesson.def.steps[lesson.at];
    setRun({ lesson: { ...lesson, ready: true, part: step.part ?? lesson.part } });
    world.focus(step);
    if (step.reach !== undefined) beatReach(step.reach, lesson.at);
  }

  // Enquanto o passo do número está na tela, a vizinhança dele pisca.
  function beatReach(index, at) {
    if (run()?.lesson?.at !== at) return;
    world.flashReach(index);
    later(1900, () => beatReach(index, at));
  }

  function advance() {
    const { lesson } = run();
    const at = lesson.at + 1;
    setRun({ lesson: { ...lesson, at, ready: false } });
    world.focus({});
    later(lesson.def.steps[at].wait ?? 250, showStep);
  }

  // where: 'play' vai direto para a fase escolhida; vazio volta de onde veio
  function leaveLesson(where) {
    const { lesson } = run();
    const { id, flag = id, steps } = lesson.def;
    const done = lesson.at === steps.length - 1;
    prefs.set((p) => ({ ...p, seen: { ...p.seen, asked: true, [flag]: done || Boolean(p.seen[flag]) } }));
    const saved = lesson.back && readSaved();
    if (saved) return resume(saved);
    return where === 'play' ? play() : goTitle();
  }

  // Só a ação pedida avança a aula; qualquer outra sacode a barra. Num passo sem
  // ajuda ("solve") vale qualquer escolha sobre aquela casa.
  function attempt(action) {
    const { lesson, state, yarn, held } = run();
    const { do: wanted, solve } = lesson.def.steps[lesson.at];
    if (!lesson.ready || held || (!wanted && solve === undefined)) return;
    const fits = wanted
      ? Object.entries(wanted).every(([key, value]) => action[key] === value)
      : action.type === 'proof' && action.step !== 'toggle' && (action.step !== 'pick' || action.index === solve || isClue(state.game, action.index));
    if (!fits) {
      audio.play('dull');
      setRun({ lesson: { ...lesson, slip: lesson.slip + 1 } });
      return;
    }
    if (action.type === 'look') {
      audio.play('pick');
      return void advance();
    }
    let full = { ...action, lenient: true }; // errar aqui não gasta a casa
    if (action.type === 'open') full = state.game.status === 'idle' ? { type: 'start', index: action.index, mines: lesson.def.board.mines, veil: null, verified: true } : { ...action, spare: yarn?.threads > 0, judgement: { verdict: 'sound' } };
    const after = reduceCase(state, full);
    if (after === state) {
      if (action.step === 'pick') crowd(state, action.index);
      return void audio.play('dull');
    }
    const result = after.proof.result !== state.proof.result ? after.proof.result : null;
    const done = wanted || result?.outcome === 'proven';
    const cue = readScene(state, after);
    setRun({ state: after, lesson: { ...lesson, ready: !done, doubt: isFacing(after.proof) ? lesson.doubt ?? { who: 'atropos', text: LINES[cue?.scene ?? 'doubt'][0][1] } : null } });
    world.change(after, state);
    cue?.sounds.forEach(audio.play);
    if (touchedThreat(after, state)) return void spend(after, state);
    if (result) reactProof(result, after);
    else debate(state.proof, after.proof);
    if (done) later(result ? 700 : 300, advance);
  }

  // A prova recusada se apaga sozinha, no jogo ou na aula. Se era a última que
  // havia na mesa, ele larga a caneta.
  function wipe() {
    if (run().kind !== 'lesson') return void dispatch({ type: 'proof', ...(provable(run().state) ? { step: 'clear' } : { step: 'toggle', active: false }) });
    const { state, lesson } = run();
    const after = reduceCase(state, { type: 'proof', step: 'clear' });
    setRun({ state: after, lesson: { ...lesson, doubt: null } });
    world.change(after, state);
    debate(state.proof, after.proof);
  }

  // ---- relógio, pausa, gravação ----
  function sync() {
    const { run: now, panel } = ui.get();
    const live = now && !now.ended && !now.held && !panel && !document.hidden && (now.kind === 'duel' ? now.state.status === 'playing' : now.kind === 'case' && now.state.game.status === 'playing');
    if (live) clock.start();
    else clock.pause();
  }

  const timeLeft = () => {
    const { state } = run();
    return state.limit === null || state.limit === undefined ? null : Math.max(0, state.limit + state.bonus - clock.elapsed());
  };

  clock.subscribe(() => {
    const now = run();
    if (now?.kind !== 'case' || !now.state.limit || now.state.game.status !== 'playing') return;
    const left = timeLeft();
    if (left < 30 && !warned) {
      warned = true;
      audio.tension(4);
    }
    if (left <= 0) dispatch({ type: 'expire' });
  });

  function armIdle() {
    clearTimeout(idle);
    const mine = token;
    idle = setTimeout(() => { if (mine === token && run()?.kind === 'case' && !run().ended) say('idle'); }, IDLE_AFTER);
  }

  function setPanel(panel) {
    ui.set({ panel });
    audio.play('page');
    audio.duck(Boolean(panel) && ui.get().screen === 'game');
    sync();
  }

  // Só há pausa com a partida em curso: no meio da cena do fim, ela pula para o
  // resultado.
  function pause() {
    const now = run();
    if (!now || now.ended || now.kind === 'lesson') return;
    if (isOver(now.state.game ?? now.state)) hurry?.();
    else setPanel('pause');
  }

  // Opções abertas de dentro da pausa voltam para a pausa.
  const closePanel = () => setPanel(ui.get().panel === 'options' && run() ? 'pause' : null);

  const packRun = () => {
    const now = run();
    if (now?.kind !== 'case' || now.ended || now.state.game.status !== 'playing') return null;
    return { state: packCase(now.state), stage: now.stage.id, free: now.free, told: now.told, scene: now.stage.scene, seconds: clock.elapsed() };
  };
  const store = () => {
    const packed = packRun();
    if (packed) savedRun.write(packed);
  };

  function readSaved() {
    const saved = savedRun.read();
    if (!saved) return null;
    try {
      const state = unpackCase(saved.state);
      const stage = saved.free ? { ...DIFFICULTIES[saved.free], id: saved.free, place: 'Jogo livre', rule: 'none', scene: saved.scene } : stageById(saved.stage);
      if (state.game.status !== 'playing' || !stage) return null;
      return { kind: 'case', stage, free: saved.free ?? null, told: saved.told ?? 0, state, seconds: saved.seconds };
    } catch {
      savedRun.write(null);
      return null;
    }
  }

  function resume(saved = ui.get().resumable) {
    if (!saved) return;
    const { seconds, ...rest } = saved;
    if (!saved.free) ui.set({ selected: saved.stage.id });
    open(rest, { fresh: false, seconds, card: false, greet: 'resume' });
    world.tension(tensionOf(rest.state.game));
    if (rest.stage.rule === 'hands') showHands(1500);
  }

  document.addEventListener('visibilitychange', () => { sync(); if (document.hidden) store(); audio.sleep(document.hidden); });
  addEventListener('pagehide', store);
  world.onSnap((anger) => { if (!ui.get().panel) audio.play('clip', anger); });
  prefs.subscribe((p) => audio.configure(p));
  audio.configure(prefs.get());

  return {
    ui, clock, timeLeft,
    goTitle, select, play, playFree, restart, next, learn, resume, leaveLesson,
    flip, mark, touch, proof, hint, pause, setPanel, closePanel, packRun,
    setHand: (hand) => { ui.set({ hand }); if (run()?.state.proof?.active) proof('toggle', { active: false }); audio.play('pick'); },
    setCursor(cursor) {
      if (cursor === ui.get().cursor) return;
      ui.set({ cursor });
      world.frameOn(cursor);
    },
    // um toque em qualquer lugar dispensa o letreiro ou a cena do fim
    skip() {
      if (ui.get().card) ui.set({ card: null });
      hurry?.();
    },
    touchNothing: () => { if (run()?.kind === 'case' && run().state.proof.target !== null) proof('clear'); },
    answer: (claim) => { if (run()?.state.proof?.active) proof('claim', { claim }); },
    sign: () => { if (run()?.state.proof?.active) proof('sign'); },
    selectNext(by) {
      const at = STAGES.findIndex((stage) => stage.id === ui.get().selected) + by;
      if (STAGES[at]) select(STAGES[at].id);
    },
    // Esc: sempre desfaz a última camada aberta
    back() {
      const { panel, run: now } = ui.get();
      if (panel) return closePanel();
      if (!now || now.ended) return undefined;
      if (now.kind === 'lesson') return leaveLesson();
      if (now.state.proof?.active) return proof('toggle', { active: false });
      return pause();
    },
    quit() { store(); goTitle(); },
    restored(data) { if (data?.stage) { savedRun.write(data); ui.set({ resumable: readSaved() }); } },
    remaining: () => summarize(run().state.game).remaining,
  };
}
