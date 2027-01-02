// O mundo: junta cenário, mesa, tabuleiro, personagens e câmera, e traduz o que
// aconteceu na partida em movimento. Não decide regra nenhuma.
import * as THREE from '../../vendor/three.module.min.js';
import { CLOSED, MARKED, OPEN, isClue, summarize } from '../engine/game.js';
import { TAKEN } from '../engine/duel.js';
import { getBoard } from '../engine/board.js';
import { createAtropos } from './actors/atropos.js';
import { createCrow } from './actors/crow.js';
import { createTeo } from './actors/teo.js';
import { FEATHER, createBoardView } from './board.js';
import { createCamera } from './camera.js';
import { shared } from './ink.js';
import { besideSlab, closeUp, composeDuel, composePlay, composeTitle } from './layout.js';
import { createPace } from './pace.js';
import { createApple, createTable } from './props.js';
import { SETS } from './sets/index.js';
import { createSplash } from './splash.js';
import { createThread } from './thread.js';
import { createWeb } from './web.js';
import { approach, createTweens, ease } from './tween.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const LEVEL = [0, 0, 0.42, 0.72, 0.95]; // quanto ela aparece em cada tensão
const NEAR = 0.24; // rosa dos números que falam da casa escolhida
const CHOSEN = 0.55; // e dos que já entraram na prova
const HOT = new THREE.Color(0x4a0812); // o vazio, quando ela perde a paciência de vez
const KEPT = [1.5, -1.7, 3]; // altura dos fios que ela não corta: o seu e os outros extras

export async function createWorld(canvas, { onReady } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const tweens = createTweens();
  const lens = createCamera(tweens);
  const sun = createSun(scene);
  const board = createBoardView({ tweens });
  const table = createTable();
  const splash = createSplash({ tweens });
  const apple = createApple();
  const crow = createCrow({ tweens });
  const [teo, her] = await Promise.all([createTeo({ tweens }), createAtropos({ tweens })]);
  const strings = new THREE.Group();
  const desk = new THREE.Group(); // tudo o que some quando ela corta o fio
  desk.add(board.group, table.group, splash.group, apple, crow.group, teo.group, strings);
  const web = createWeb({ tweens, tiePoint: her.tiePoint, camera: lens.camera });
  scene.add(desk, her.group, web.group);

  const size = { width: 1, height: 1, ratio: 1 };
  const hud = { top: 64, bottom: 84 };
  let set = null;
  let mode = null; // { name, plan, ... }
  let hover = null;
  let session = null;
  let threads = [];
  let presence = 0; // quanto ela aparece quando ninguém a chama
  let mine = true; // no duelo, de quem é a vez
  let finale = null; // enquadramento do fim de fase, refeito se a janela mudar
  let degree = 0; // no duelo, até onde ela perdeu a paciência: 0 a 4
  let heat = 0; // o quanto o fundo já avermelhou
  let heatTo = 0;
  let scars = 0; // e as rachaduras que ficaram na máscara
  let scenes = 0; // conta as trocas de cena
  // devolve uma pergunta: ainda estamos na cena em que isto começou?
  const sameScene = () => { const mine = scenes; return () => scenes === mine; };

  // ---- cenário ----
  const made = {};
  function useSet(name) {
    if (set?.name === name) return;
    if (set) scene.remove(set.group);
    made[name] ??= Object.assign(SETS[name](), { name });
    set = made[name];
    scene.add(set.group);
    scene.background = new THREE.Color(set.sky);
    sun.aim(set.sun);
    shared.uRimDir.value.set(...set.rim).normalize();
  }

  function place(plan) {
    table.fit(plan.table);
    teo.group.visible = Boolean(plan.seat);
    if (plan.seat) {
      teo.group.position.set(plan.seat.x, 0, plan.seat.z);
      teo.group.rotation.y = plan.seat.turn;
      teo.group.updateMatrixWorld(true);
    }
    apple.position.copy(plan.apple);
  }

  const compose = () => {
    const { width, height } = size;
    if (mode.name === 'title') return composeTitle(width, height);
    return (mode.name === 'duel' ? composeDuel : composePlay)(getBoard(mode.board), width, height, hud);
  };

  // ---- telas ----
  function title(where) {
    clearPlay();
    const same = mode?.name === 'title';
    const first = !mode;
    useSet(where);
    mode = { name: 'title' };
    mode.plan = compose();
    board.dispose();
    place(mode.plan);
    her.appear(0);
    if (!same) crow.stand(mode.plan.crow, 0.7);
    // Na primeira vez a cena já começa andando (senão ele aparece na pose em que
    // foi esculpido) e a câmera chega devagar, vindo um pouco de trás.
    if (first) {
      for (let k = 0; k < 40; k++) advance(0.05);
      lens.go(stepBack(mode.plan.shot, 1.14), { time: 0 });
    }
    lens.go(mode.plan.shot, { time: same ? 0 : first ? 3 : 1.6, parallax: 0.5, curve: first ? ease.out : ease.inOut });
    teo.face.express(null);
    if (!first) nextChat = chatter();
  }

  const stepBack = (shot, k) => ({ ...shot, eye: shot.at.clone().lerp(shot.eye, k) });

  // Na abertura ele escreve sem parar, levanta os olhos de vez em quando.
  let chat = 0;
  function chatter() {
    const lines = ['a luz ficou acesa', 'duas xícaras', 'ninguém ouviu', 'o fio ainda segura', 'contar de novo', 'ela estava aqui', 'treze badaladas', 'não foi sorte', 'olhar os vizinhos', 'falta uma casa', 'a chave não serve', 'nada muda de lugar'];
    chat = (chat + 1) % lines.length;
    if (chat % 3 === 0) {
      teo.faceCamera();
      return 3.6;
    }
    teo.lookAt(V(-6, 0, 6));
    teo.write(lines[chat]);
    return 3.2;
  }
  let nextChat = 0;

  // O lugar dela à mesa: de pé no duelo, espiando pela borda no resto.
  function seatHer(duel) {
    const { her: at } = mode.plan;
    her.group.position.set(at.x, at.y, at.z);
    her.stance(duel ? 'stand' : 'peek', { lift: at.y, edge: 1.1, board: -board.size.y / 2, table: mode.plan.table });
  }

  // Prepara a mesa para uma fase. "fresh" faz as peças caírem do alto.
  // scarred: a máscara dela já rachou uma vez, e a marca ficou.
  function begin(state, stage, { fresh = true, scarred = false } = {}) {
    clearPlay();
    const duel = state.kind === 'duel';
    useSet(duel ? 'void' : stage.scene);
    mode = { name: duel ? 'duel' : 'play', board: state.board ?? state.game.board, stage };
    session = state;
    mode.plan = compose();
    const { plan } = mode;
    place(plan);
    board.build(getBoard(mode.board), plan.cell, plan.turned);
    seatHer(duel);
    her.appear(0);
    her.show(duel ? 1 : 0);
    her.lean(duel ? 0.3 : 0);
    her.mend(scarred);
    her.smile(0.05);
    her.openShears(0.16);
    shared.uLanternOn.value = 0;
    if (stage.rule === 'lantern') tweens.run({ time: 0.8, delay: 0.5, step: (t) => { shared.uLanternOn.value = t; } });
    shared.uLantern.value.set(0, 0, 0, plan.cell * 2.75);
    lampSize = plan.cell * 2.75;
    lampTo.set(0, 0, 0);
    shared.uHide.value = duel ? 0.12 : 1;
    if (duel) {
      lightDuel(state.turn);
      shared.uLantern.value.set(lampTo.x, 1, lampTo.z, 30);
      tweens.run({ time: 0.9, delay: 1.1, step: (t) => { shared.uLanternOn.value = t; } });
    }
    crow.stand(plan.crow.clone().add(V(-6, 9, -4)), 0.8);
    crow.flyTo(plan.crow, { time: 1.5, turn: 0.9 });
    teo.notebook.clear();
    teo.lookAt(V(0, 0, 0));
    teo.face.express(null);
    lens.go(plan.shot, { time: 1.7, parallax: 0.22 });
    restore(state);
    if (fresh) board.deal();
  }

  // Desenha um estado inteiro de uma vez (retomar partida, voltar de lição).
  function restore(state) {
    session = state;
    if (state.kind === 'duel') {
      board.show((i, draw) => {
        if (state.cells[i] === OPEN) draw.open(state.counts[i]);
        if (state.cells[i] === TAKEN) board.capture(i, state.owner[i] === 1, { still: true });
      });
      return;
    }
    const { game } = state;
    board.show((i, draw) => {
      if (game.cells[i] === OPEN) draw.open(glyphOf(game, i));
      if (game.cells[i] === MARKED) draw.mark(game.proofs[i] === 'threat');
      if (state.spent.includes(i)) draw.scratch();
      else if (state.doubted.includes(i)) draw.nick();
    });
  }

  const glyphOf = (game, i) => (game.counts[i] === 0 ? 0 : isClue(game, i) ? game.counts[i] : FEATHER);

  function clearPlay() {
    scenes++;
    threads.forEach((t) => t.dispose());
    threads = [];
    splash.clear();
    hover = null;
    session = null;
    lit = null;
    flashing = null;
    finale = null;
    cutting = null; // a faixa não sobrevive à troca de cena
    desk.visible = true;
    desk.add(strings);
    presence = 0;
    shared.uLanternOn.value = 0;
    web.clear();
    her.calmDown();
    degree = heat = heatTo = scars = 0;
    her.shine(null);
    lens.resetZoom();
  }

  // ---- caso: compara dois momentos e anima a diferença ----
  function change(next, before) {
    session = next;
    const a = before.game;
    const b = next.game;
    if (b.turn !== a.turn) playMove(next, a, b);
    if (next.proof !== before.proof) drawProof(next.proof, before.proof, b);
    const added = (key) => next[key].filter((i) => !before[key].includes(i));
    added('spent').forEach((i) => board.scratch(i));
    added('doubted').forEach((i) => board.nick(i));
    before.doubted.filter((i) => !next.doubted.includes(i)).forEach((i) => board.nick(i, false));
    if (next.hint !== before.hint) drawHint(next.hint, before.hint);
    if (inCross() && b.turn !== a.turn && hover !== null) followPointer(a, b);
  }

  // Na torre, o número que acabou de aparecer sob o ponteiro já mostra o que conta.
  function followPointer(a, b) {
    const i = hover;
    const here = sameScene();
    if (a.cells[i] !== OPEN && b.cells[i] === OPEN) tweens.run({ time: 0.3, step() {}, done: () => { if (here() && hover === i && session?.game === b) relight(i, true); } });
  }

  function playMove(next, a, b) {
    const { last } = b;
    const many = last.cells.length;
    const pace = Math.min(0.045, 0.9 / Math.max(6, last.cells.at(-1)?.[1] ?? 1));
    const stolen = [];
    for (const [i, wave] of last.cells) {
      const from = a.cells[last.origin] === undefined ? i : last.origin;
      board.open(i, { delay: wave * pace, glyph: glyphOf(b, i), from });
      if (b.veil?.[i]) stolen.push(i);
    }
    if (last.type === 'mark') board.mark(last.origin, true);
    if (last.type === 'unmark') board.mark(last.origin, false);
    last.marked?.forEach((i, k) => board.mark(i, true, { proven: true, delay: 0.18 + k * 0.08 }));
    if (last.hit?.length && b.status !== 'lost') spill(last.hit);
    if (b.status === 'lost' && b.cause === 'threat') explode(b);
    if (b.status === 'won') b.cells.forEach((cell, i) => { if (cell === MARKED && a.cells[i] !== MARKED) board.mark(i, true, { delay: 0.3 + Math.random() * 0.5 }); });
    if (stolen.length && b.status === 'playing') steal(stolen[stolen.length - 1]);
    if (many > 10) lens.kick(0.12);
    const { progress } = summarize(b);
    if (b.status === 'playing' && !next.proof.result) her.lean(progress > 0.78 ? 0.35 : 0);
  }

  // O corvo passa rasante sobre a casa que ele depenou e volta ao poleiro.
  function steal(i) {
    if (crow.flying()) return;
    const back = mode.plan.crow;
    crow.flyTo(board.pointAbove(i, 0.04), { time: 0.7, arc: 1.8, done: () => crow.flyTo(back, { time: 1.0, arc: 2.6, turn: 0.9 }) });
  }

  // Ameaça tocada com um fio de sobra: a tinta estoura e a casa fica marcada.
  function spill(hits) {
    teo.face.express('wide', 1, 0.2);
    splash.burst(board.pointAbove(hits[0], 0.01), 0.7 + board.cell * 0.5);
    lens.kick(0.9);
    hits.forEach((i) => board.mark(i, true, { proven: true, delay: 0.1 }));
  }

  function explode(game) {
    const [hit] = game.exploded;
    const { cell } = board;
    const at = board.pointAbove(hit, 0.01);
    board.open(hit, { glyph: 0 });
    teo.face.express('wide', 1, 0.2);
    splash.burst(at, 0.7 + cell * 0.5);
    splash.puddle(at, cell * 3.4, { time: 1.1 });
    lens.kick(0.9);
    const center = board.pointAbove(hit);
    game.mines.forEach((mine, i) => {
      if (!mine || game.exploded.includes(i)) return;
      const p = board.pointAbove(i, 0.03);
      const delay = 0.45 + p.distanceTo(center) * 0.07 + Math.random() * 0.12;
      if (game.cells[i] !== MARKED) splash.puddle(p, cell * 0.78, { delay, time: 0.4 });
    });
    game.cells.forEach((cellState, i) => { if (cellState === MARKED && !game.mines[i]) board.highlight([i], { glow: 1 }); });
  }

  // ---- prova: fios das pistas até a casa, e a resposta dela em fantasma ----
  function drawProof(now, old, game) {
    const kept = now.target !== null && now.target === old.target;
    const proven = now.result?.outcome === 'proven' && now.result !== old.result;
    if (old.target !== null && (!kept || proven)) {
      board.highlight([old.target], {});
      nearby(old.target, game, 0);
      old.evidence.forEach((i) => board.tint(i, 0));
      if (!proven) dropThreads();
    }
    if (proven) {
      // os fios que fizeram falta esticam; os que sobraram caem na hora
      const { core } = now.result;
      threads.filter((t) => !core.includes(t.from)).forEach((t) => t.drop(() => t.dispose()));
      const done = threads.filter((t) => core.includes(t.from));
      done.forEach((t) => t.tighten());
      threads = [];
      tweens.run({ time: 0.9, step() {}, done: () => done.forEach((t) => t.drop(() => t.dispose())) });
      showVersion();
      return;
    }
    if (now.target !== null) {
      board.highlight([now.target], { glow: 1, lift: 0.3 });
      if (!kept) nearby(now.target, game, NEAR);
      threads.filter((t) => !now.evidence.includes(t.from)).forEach((t) => { t.drop(() => t.dispose()); board.tint(t.from, board.board.neighbors[now.target].includes(t.from) ? NEAR : 0); });
      threads = threads.filter((t) => now.evidence.includes(t.from));
      now.evidence.filter((i) => !threads.some((t) => t.from === i)).forEach((i) => { string(i, now.target); board.tint(i, CHOSEN); });
    }
    if (now.result !== old.result || now.objection !== old.objection) drawObjection(now, old, game);
  }

  function dropThreads() {
    threads.forEach((t) => t.drop(() => t.dispose()));
    threads = [];
    showVersion();
  }

  function string(from, to, height = 0) {
    const thread = createThread(tweens, board.pointOn(from, 0.08 + height), board.pointAbove(to, 0.31), { radius: Math.max(0.025, board.cell * 0.045) });
    thread.from = from;
    strings.add(thread.mesh);
    threads.push(thread);
  }

  // Ela aponta um furo: a versão dela pousa na mesa e os fios tremem. O número que
  // não aceita essa versão acende, e os xis se soltam.
  function drawObjection(now, old, game) {
    const answer = now.objection?.answered && old.objection && !old.objection.answered ? now.evidence.find((i) => !old.evidence.includes(i)) ?? null : null;
    if (answer !== null) board.tint(answer, CHOSEN, { from: 1, time: 0.9 });
    const hers = now.objection?.ghost ?? now.result?.ghost ?? [];
    const around = hers.length ? [now.target, ...now.evidence.flatMap((i) => board.board.neighbors[i])] : [];
    const free = hers.length && now.claim === 'threat' ? now.target : null;
    showVersion({ hers, free, clash: answer, dropped: around.filter((i) => game.cells[i] === MARKED && !game.proofs[i] && !hers.includes(i)) });
    if (now.objection && now.objection.mines !== old.objection?.mines) threads.forEach((t) => t.pluck());
  }

  // hers: os xis que ela põe; free: a casa que, para ela, está livre; clash: o
  // número que derruba tudo; dropped: marcas de caneta que ela não conta.
  function showVersion({ hers = [], free = null, clash = null, dropped = [] } = {}) {
    board.ghost(hers, { free, clash });
    board.fade(dropped);
  }

  // Números que falam da casa escolhida ficam levemente avermelhados.
  function nearby(target, game, amount) {
    for (const n of board.board.neighbors[target]) if (isClue(game, n)) board.tint(n, amount);
  }

  // ---- dica do corvo ----
  function drawHint(hint, old) {
    if (old) {
      if (session.cells?.[old.target] !== TAKEN) board.highlight([old.target], {});
      old.evidence.forEach((i) => board.tint(i, 0));
      board.hintOn(null);
    }
    if (!hint) return;
    // ele mergulha, deixa a moldura na casa e volta: assim nada fica tampado
    crow.flyTo(board.pointAbove(hint.target, 0.3), { time: 0.7, arc: 2, done: () => { crow.caw(); crow.flyTo(mode.plan.crow, { time: 1.1, arc: 2.6, turn: 0.9 }); } });
    if (hint.claim === 'threat') board.highlight([hint.target], { glow: 1 });
    board.hintOn(hint.target, hint.claim);
    hint.evidence.forEach((i) => board.tint(i, CHOSEN));
  }

  // ---- duelo ----
  // A luminária fica com quem joga: na vez da pessoa ela cobre o tabuleiro
  // inteiro; na vez dela, só a casa que o dedo procura.
  const lampTo = V();
  let lampSize = 3;

  function lightDuel(who) {
    mine = who === 'you';
    const { size: span, cell } = board;
    if (mine) {
      lampTo.set(0, 0, 0);
      lampSize = Math.hypot(span.x, span.y) / 2 + cell * 0.6;
    } else {
      lampTo.set(0, 0, -span.y / 2);
      lampSize = cell * 1.9;
    }
    // com raiva ela sai da penumbra, mesmo na vez da pessoa
    her.shine(mine ? 0.35 + degree * 0.1625 : 1);
    her.lean(mine ? 0.1 + degree * 0.12 : 0.55);
  }

  function turn(who) {
    lightDuel(who);
    setHover(mine && pointer.live ? pick(pointer.x, pointer.y) : null);
    if (mine) her.watch(lens.shot.eye);
  }

  function strike(next, before, onTouch) {
    const { last } = next;
    session = next;
    if (before.hint) drawHint(null, before.hint);
    const here = sameScene();
    const show = () => {
      if (!here()) return;
      if (last.hit) board.capture(last.origin, last.by === 'you');
      const pace = Math.min(0.045, 0.9 / Math.max(6, last.cells.at(-1)?.[1] ?? 1));
      for (const [i, wave] of last.cells) board.open(i, { delay: wave * pace, glyph: next.counts[i], from: last.origin });
      onTouch();
    };
    if (last.by === 'you') {
      board.aim(null);
      show();
      return;
    }
    const at = board.pointOn(last.origin);
    lampTo.copy(at);
    her.watch(at);
    her.reachTo(board.pointAbove(last.origin, 0.02), { touch: show });
  }

  // ---- a sequência de quem joga, e o que ela faz com a Átropos ----
  function temper(to) {
    degree = to;
    heatTo = Math.max(0, to - 1) / 3;
    her.temper(to);
    lightDuel(mine ? 'you' : 'her');
  }

  // Um acerto que não dava para saber: ela larga o que fazia e olha a peça.
  function suspect(i) {
    her.watch(board.pointOn(i));
    her.suspect();
  }

  // Mais um acerto seguido. O que dava para saber ela aceita. Na sorte, os fios de quem
  // joga prendem o corpo dela, que leva o golpe; do terceiro degrau em diante ela
  // responde com um soco na mesa.
  function rally({ hits, ties, temper: to, lucky, turned, onSlam }) {
    lens.kick(0.05 + Math.min(8, hits) * 0.022);
    web.hold(ties);
    temper(to);
    scars = Math.max(scars, to - 2, turned ? 1 : 0);
    her.crack(scars);
    if (!lucky || !to) return;
    her.smile(-0.02 - to * 0.014);
    her.provoke(to);
    if (to < 3) return;
    const here = sameScene();
    her.slam(() => {
      if (!here()) return;
      board.quake(to === 4 ? 0.34 : 0.2);
      lens.kick(to === 4 ? 0.5 : 0.32);
      web.strain(0.3);
      if (!crow.flying() && !mode.plan.low) crow.flyTo(mode.plan.crow, { time: 0.55, arc: 1.4, turn: 0.9 });
      onSlam?.();
    });
  }

  // A sequência acabou: a tesoura fecha e todos os fios caem de uma vez.
  function release({ temper: to, onSnip }) {
    const here = sameScene();
    her.snip(() => {
      if (!here()) return;
      web.cut();
      her.openShears(0.16);
      lens.kick(0.22);
      onSnip?.();
    });
    temper(to);
    her.smile(0.11);
  }

  function hint(next, before) {
    session = next;
    drawHint(next.hint, before.hint);
  }

  // ---- finais ----
  function finishWon({ bound, temper: to } = {}) {
    const { seat } = mode.plan;
    if (!seat) return finishWithHer({ won: true, bound, to });
    her.show(0);
    teo.faceCamera();
    teo.face.express('smile', 1, 0.8);
    crow.flyTo(crow.group.position.clone().add(V(-9, 10, -6)), { time: 1.5, arc: 4 });
    finale = () => {
      const { tall, seat: at } = mode.plan;
      return closeUp(teo.headPoint(), at.turn, { side: tall ? 0.35 : 0.5, far: tall ? 15 : 12, up: 1.0, shift: besideSlab(tall) });
    };
    lens.go(finale(), { time: 1.9, parallax: 0.3 });
    return undefined;
  }

  const finishLost = (options) => finishWithHer({ won: false, ...options });

  // Quem virou o duelo, ou ganhou numa sequência longa: a teia não solta mais. Ela
  // puxa, a tesoura não fecha, e os fios seguram.
  function finishBound(count, to) {
    toDark({ smile: -0.05, shears: 0 });
    her.bind(to);
    heatTo = to * 0.1;
    her.update(0, time);
    lens.update(0, time);
    web.hold(count, { instant: true, close: true });
    const here = sameScene();
    const pull = () => {
      if (!here()) return;
      her.provoke(Math.min(3, to));
      web.strain(0.24);
      lens.kick(0.1);
      tweens.run({ time: 2.1, step() {}, done: pull });
    };
    if (!tweens.isCalm()) tweens.run({ time: 0.7, step() {}, done: pull });
  }

  // Corte seco para o escuro: só ela, a tesoura e os fios. "alone": sem a faixa do
  // resultado ao lado, ela fica no meio do quadro.
  function toDark({ smile, shears, alone = false }) {
    useSet('void');
    web.clear();
    her.temper(0);
    degree = heatTo = 0;
    cutting = null;
    splash.clear();
    desk.visible = false;
    shared.uLanternOn.value = 0;
    her.group.position.set(0, 0, 0);
    her.stance('cut');
    her.shine(null);
    her.appear(0.12);
    her.show(1);
    her.lean(0);
    her.smile(smile);
    her.openShears(shears);
    finale = () => {
      const { tall } = mode.plan;
      const middle = V(tall || alone ? -0.7 : 0.1, 7.35, 1.4);
      return closeUp(middle, 0, { side: -0.16, far: tall ? 29 : 19, up: -0.9, ...(alone ? {} : { shift: besideSlab(tall) }) });
    };
    lens.go(finale(), { time: 0, parallax: 0.3 });
    her.watch(lens.shot.eye);
    her.update(0, time);
    strings.parent.remove(strings);
    scene.add(strings);
  }

  // Um fio de lado a lado da cena; o de altura zero passa pela lâmina.
  function stretch(height = 0) {
    const [a, b] = [V(-26, 9.2 + height, 2), V(26, 8.6 + height, 2)];
    const thread = createThread(tweens, a, b, { slack: -0.12, radius: 0.045, time: 0 });
    if (height === 0) thread.pinTo(her.bladePoint(2.1));
    strings.add(thread.mesh);
    threads.push(thread);
    return Object.assign(thread, { a, b });
  }

  function snip(thread, { onSnip, after }) {
    const here = sameScene();
    const at = her.bladePoint(2.1);
    tweens.run({
      time: 0.5, step() {},
      done() {
        if (!here()) return;
        onSnip?.();
        her.snip(() => {
          if (!here()) return;
          thread.mesh.visible = false;
          for (const [end, way] of [[thread.a, -1], [thread.b, 1]]) {
            const half = createThread(tweens, end, at, { slack: 0, radius: 0.045, time: 0 });
            strings.add(half.mesh);
            threads.push(half);
            half.swing(at, way);
          }
          lens.kick(0.25);
          after();
        });
      },
    });
  }

  function finishWithHer({ won, onSnip, bound = 0, to = 0 }) {
    if (bound) return finishBound(bound, to);
    toDark(won ? { smile: -0.07, shears: 0.02 } : { smile: 0.05, shears: 0.4 });
    const whole = stretch();
    if (!won) snip(whole, { onSnip, after: () => her.smile(0.11) });
    return undefined;
  }

  // ---- fio extra: ela corta um, os outros ficam, e a cena volta para a mesa ----
  function cutSpare({ left, onSnip }) {
    toDark({ smile: 0.05, shears: 0.4, alone: true });
    const spare = stretch();
    const others = Array.from({ length: left }, (_, k) => stretch(KEPT[k]));
    snip(spare, { onSnip, after: () => { her.smile(-0.05); others.forEach((t) => t.pluck()); } });
  }

  function backToTable() {
    if (desk.visible) return;
    scenes++;
    threads.forEach((t) => t.dispose());
    threads = [];
    scene.remove(strings);
    desk.add(strings);
    desk.visible = true;
    finale = null;
    useSet(mode.stage.scene);
    const { plan, stage } = mode;
    seatHer(false);
    her.appear(0);
    her.show(presence);
    her.smile(0.05);
    her.openShears(0.16);
    if (stage.rule === 'lantern') shared.uLanternOn.value = 1;
    teo.face.express(null);
    lens.go(plan.shot, { time: 0, parallax: 0.22 });
    lens.kick(0.3);
  }

  // ---- aula: moldura e destaques do passo atual ----
  let lit = null;
  function focus(step) {
    if (lit && board.board) {
      lit.look?.forEach((i) => board.tint(i, 0));
      if (lit.at !== undefined && lit.at !== session?.proof?.target) board.highlight([lit.at], {});
    }
    lit = step;
    step.look?.forEach((i) => board.tint(i, 0.3));
    board.hintOn(step.at ?? null);
    if (step.at === undefined) return;
    if ((session.game?.cells[step.at] ?? OPEN) !== OPEN) board.highlight([step.at], { glow: 1, lift: 0.14 });
    lampTo.copy(board.pointOn(step.at));
  }

  // ---- corte: faixa diagonal com um rosto, ao vivo, sobre o jogo. O dele atravessa
  // a mesa; o dela, no duelo, fica acima do tabuleiro, que continua jogável ----
  const cut = createCut();
  let cutting = null;
  function cutIn(who = 'teo') {
    const his = who === 'teo';
    if (tweens.isCalm() || cutting || (his && !mode.plan.seat)) return;
    if (his) {
      teo.faceCamera();
      teo.face.express('narrow', 1, 0.2);
    }
    const mine = { t: 0, his, band: his ? undefined : mode.plan.low ? bandBeside() : bandAbove() };
    cutting = mine;
    tweens.run({ time: his ? 1.5 : 1.25, curve: ease.linear, step: (t) => { mine.t = t; }, done: () => { if (cutting !== mine) return; cutting = null; if (his) teo.face.express(null); } });
  }

  // Onde cabe uma faixa entre o alto da tela e a primeira fileira.
  function bandAbove() {
    const top = V(0, board.top, -board.size.y / 2).project(lens.camera).y;
    return { at: (1 + top) / 2 + 0.03, half: ((1 - top) / 2) * 0.74, lean: 0.05, hot: true };
  }

  // No celular deitado não sobra nada em cima: a faixa fica em pé, à direita da mesa.
  function bandBeside() {
    const edge = V(board.size.x / 2, board.top, 0).project(lens.camera).x;
    return { at: (1 + edge) / 2 + 0.02, half: ((1 - edge) / 2) * 0.86, lean: 0.07, hot: true, upright: true };
  }

  function frameFace({ his, t, band }) {
    if (his) return closeUp(teo.headPoint().add(V(0, 0.12, 0)), mode.plan.seat.turn, { side: 0.42 - t * 0.1, far: 9.5 - t * 0.7, up: -0.4, fov: 13 });
    // a faixa é estreita: enquadra os olhos, com a lente deslocada até ela
    const far = band.upright ? 26 : 13;
    return { ...closeUp(her.headPoint().add(V(0, band.upright ? -0.15 : 0.1, 0)), 0, { side: 0.16 - t * 0.05, far: far - t * far * 0.12, up: 0.5, fov: 13 }), aim: band.upright ? [band.at, 0] : [0, band.at] };
  }

  function drawCut() {
    const { his, band } = cutting;
    const star = his ? teo : her;
    const shot = frameFace(cutting);
    cut.camera.position.copy(shot.eye);
    cut.camera.lookAt(shot.at);
    cut.camera.aspect = size.width / size.height;
    cut.camera.updateProjectionMatrix();
    const [aimX, aimY] = shot.aim ?? [0, 0];
    cut.camera.projectionMatrix.elements[8] -= aimX;
    cut.camera.projectionMatrix.elements[9] -= aimY;
    cut.camera.projectionMatrixInverse.copy(cut.camera.projectionMatrix).invert();
    cut.shape(cutting.t, size.width / size.height, time, band);
    const glow = her.glow(his ? undefined : 1);
    her.headOnly(!his);
    const hidden = [...scene.children, ...desk.children].filter((c) => c.visible && c !== desk && c !== star.group && !c.isLight);
    hidden.forEach((c) => { c.visible = false; });
    teo.notebook.group.visible = false;
    const back = scene.background;
    const lantern = shared.uLanternOn.value;
    shared.uLanternOn.value = 0;
    scene.background = null;
    renderer.autoClear = false;
    renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
    renderer.clearDepth();
    renderer.render(cut.mask, cut.flat);
    renderer.render(scene, cut.camera);
    renderer.render(cut.edges, cut.flat);
    renderer.autoClear = true;
    scene.background = back;
    shared.uLanternOn.value = lantern;
    teo.notebook.group.visible = true;
    her.glow(glow);
    her.headOnly(false);
    hidden.forEach((c) => { c.visible = true; });
  }

  // ---- ponteiro ----
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  function pick(x, y) {
    if (!session || !board.board) return null;
    ndc.set((x / size.width) * 2 - 1, 1 - (y / size.height) * 2);
    ray.setFromCamera(ndc, lens.camera);
    const cells = session.game?.cells ?? session.cells;
    return board.cellAt(ray.ray, (i) => cells[i] !== OPEN);
  }

  const pointer = { x: 0, y: 0, live: false }; // live: há um mouse sobre a mesa
  function point(x, y, live = false) {
    Object.assign(pointer, { x, y, live });
    lens.point((x / size.width) * 2 - 1, 1 - (y / size.height) * 2);
  }

  // Realce da casa sob o ponteiro e, em cima de um número, das vizinhas dele.
  function setHover(i) {
    const duel = mode.name === 'duel';
    if (duel && !mine) i = null; // na vez dela a mesa não responde
    if (i === hover) return hover;
    if (hover !== null && board.board) relight(hover, false);
    hover = i;
    if (duel) board.aim(i !== null && session.cells[i] === CLOSED && i !== session.hint?.target ? i : null);
    if (i !== null && board.board) {
      relight(i, true);
      const p = board.pointOn(i);
      if (!teo.busy()) teo.lookAt(p);
      her.watch(p);
      crow.watch(p);
      if (!duel) lampTo.copy(p);
    }
    return hover;
  }

  function relight(i, on) {
    const cells = session?.game?.cells ?? session?.cells;
    if (!cells) return;
    const target = session.proof?.target;
    const steady = (n) => n === target || n === session.hint?.target;
    if (cells[i] !== OPEN) {
      if (!steady(i)) board.highlight([i], on ? { glow: 0.75, lift: 0.1 } : {});
      return;
    }
    const clue = session.game ? isClue(session.game, i) : session.counts[i] > 0;
    if (!clue) return;
    if (on && flashing !== null) dim();
    // na torre a conta é em cruz: aí o realce é mais forte e o contorno fecha a forma
    board.highlight(board.board.neighbors[i].filter((n) => cells[n] !== OPEN && !steady(n)), on ? (inCross() ? { glow: 1, lift: 0.12 } : { glow: 0.55, lift: 0.06 }) : {});
    if (inCross()) board.outline(on ? i : null);
  }

  const inCross = () => board.board?.reach === 'cross';

  // Acende por um instante todas as casas que um número conta.
  let flashing = null;
  function flashReach(i) {
    if (!session?.game || session.proof.target !== null) return;
    if (flashing !== null) dim();
    flashing = i;
    shine(i, true);
    if (inCross()) board.outline(i);
    hold(i, inCross() ? 1.7 : 1);
  }

  // Na torre, a cruz anda como um ponteiro: uma casa para cada lado, e depois a outra.
  function sweepReach(i, onBeat) {
    if (!session?.game || session.proof.target !== null || (hover !== null && isClue(session.game, hover))) return;
    if (flashing !== null) dim();
    flashing = i;
    const here = sameScene();
    const beat = (n) => {
      if (!here() || flashing !== i) return;
      shine(i, true, n);
      board.outline(i, { within: n, from: n === 1 ? 0 : 0.62, time: 0.1 });
      onBeat(n);
    };
    beat(1);
    tweens.run({ time: 0.42, step() {}, done: () => beat(2) });
    hold(i, 2.3);
  }

  function hold(i, time) {
    const here = sameScene();
    tweens.run({ time, step() {}, done: () => { if (here() && flashing === i) dim(); } });
  }

  function dim() {
    shine(flashing, false);
    flashing = null;
    if (inCross()) board.outline(null);
  }

  function shine(i, on, within = Infinity) {
    if (!board.board || !session?.game) return;
    const { cells } = session.game;
    const { cols, neighbors } = board.board;
    const far = (n) => Math.max(Math.abs((n % cols) - (i % cols)), Math.abs(Math.floor(n / cols) - Math.floor(i / cols)));
    board.tint(i, on ? CHOSEN : 0);
    for (const n of neighbors[i].filter((n) => far(n) <= within)) {
      if (cells[n] === OPEN) board.tint(n, on ? NEAR : 0);
      else board.highlight([n], on ? { glow: 1, lift: 0.16 } : {});
    }
  }

  // Depois do erro: os fios saem dos números que já entregavam a casa.
  function regret({ target, claim, evidence }) {
    evidence.forEach((i) => { board.raise(i); board.tint(i, CHOSEN); string(i, target, board.top); });
    if (claim === 'safe') board.highlight([target], { glow: 1, lift: 0.3 });
  }

  // Posição de uma casa na tela, em pixels.
  function project(i, height = 0.7) {
    const p = board.pointOn(i, height).project(lens.camera);
    return { x: (p.x + 1) * 0.5 * size.width, y: (1 - p.y) * 0.5 * size.height };
  }

  // ---- quadro a quadro ----
  let time = 0;
  let last = 0;
  let running = false;
  const pace = createPace();
  let drawn = 0;

  function advance(dt) {
    time += dt;
    shared.uTime.value = time;
    tweens.update(dt);
    if (mode?.name === 'title' && (nextChat -= dt) < 0) nextChat = chatter();
    set?.update(dt, time);
    // recorte de luz marcado na abertura, discreto durante o jogo
    if (set) shared.uGobo.value.set(set.gobo[0], mode?.name === 'title' ? -0.6 : 0.08, set.gobo[2], set.gobo[3]);
    const l = shared.uLantern.value;
    const swing = mode?.name === 'duel' ? 6 : 9;
    l.x = approach(l.x, lampTo.x, swing, dt);
    l.z = approach(l.z, lampTo.z, swing, dt);
    l.w = approach(l.w, lampSize, swing, dt);
    if (set?.name === 'void') {
      heat = approach(heat, heatTo, 1.6, dt);
      scene.background.set(set.sky).lerp(HOT, heat);
      set.stir(heat, time);
    }
    board.update(dt);
    crow.update(dt, time);
    if (teo.group.visible) teo.update(dt, time, { eye: lens.camera.position });
    her.update(dt, time);
    web.update();
    lens.update(dt, time);
    if (set?.rock && !tweens.isCalm()) lens.camera.position.y += Math.sin(time * 7.3) * 0.012 + Math.sin(time * 2.1) * 0.02;
  }

  function render() {
    renderer.shadowMap.autoUpdate = !pace.lazy();
    renderer.shadowMap.needsUpdate = drawn++ % 3 === 0;
    renderer.render(scene, lens.camera);
    if (cutting) drawCut();
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    // Se a placa de vídeo segurou a página, o primeiro quadro chega com hora
    // anterior ao início. Tempo negativo faria cabeça, corvo e câmera dispararem.
    const real = Math.max(0, now - last) / 1000;
    last = Math.max(last, now);
    advance(Math.min(0.05, real));
    if (pace.tick(real)) applySize();
    render();
  }

  // Mudar o tamanho apaga a tela, então quem chama desenha logo em seguida.
  function applySize() {
    const ratio = Math.min(devicePixelRatio || 1, 2) * pace.ratio();
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
    shared.uPixel.value.set(size.width, size.height);
  }

  function resize(width, height, margins) {
    if (margins) Object.assign(hud, margins);
    Object.assign(size, { width, height });
    lens.camera.aspect = width / height;
    applySize();
    if (!mode) return;
    const before = mode.plan;
    mode.plan = compose();
    const { plan } = mode;
    place(plan);
    if (mode.name !== 'title') {
      if (before.cell !== plan.cell || before.turned !== plan.turned) {
        board.build(getBoard(mode.board), plan.cell, plan.turned);
        if (session) restore(session);
      }
      if (desk.visible) seatHer(mode.name === 'duel');
      lampSize = plan.cell * 2.75;
      if (mode.name === 'duel') lightDuel(mine ? 'you' : 'her');
    }
    if (!crow.flying()) crow.stand(plan.crow, 0.8);
    lens.go(finale?.() ?? plan.shot, { time: 0, parallax: mode.name === 'title' ? 0.5 : 0.22 });
    if (web.size()) {
      lens.update(0, time);
      web.refit();
    }
    if (!running) return;
    advance(0);
    render();
  }

  const api = {
    title, begin, change, strike, turn, suspect, rally, release, hint, finishWon, finishLost, cutSpare, backToTable, cutIn, focus, flashReach, sweepReach, regret,
    pick, point, setHover, project, resize, step: board.step, frameOn: (i) => board.frameOn('cursor', i),
    nudge: board.nudge, write: teo.write, mood: teo.face.express,
    tension(level) { presence = LEVEL[level]; if (mode?.name === 'play') her.show(presence); },
    onSnap: her.onSnap,
    herHidden: () => Boolean(mode?.plan.low),
    // para os testes: o braço esquerdo dela, o corpo e o contorno do tampo (no mundo)
    herArm: (name) => her.armPoints(name),
    herBody: () => her.bodyPoints(),
    tableOutline: () => (desk.visible ? mode?.plan.table ?? null : null),
    accuse(on) { if (mode?.name !== 'play') return; her.show(on ? 1 : presence); her.lean(on ? 0.5 : 0); },
    hovered: () => hover,
    lamp: () => shared.uLantern.value.clone(),
    magnify: lens.magnify, drag: lens.drag, zoomed: lens.zoomed,
    setCalm(value) { tweens.setCalm(value); lens.setCalm(value); },
    isCalm: tweens.isCalm,
    start() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); },
    stop() { running = false; },
    advance, draw: render,
    renderer, scene, lens, actors: { teo, her, crow }, board, web,
  };
  onReady?.(api);
  return api;
}

// Máscara do corte: fora da faixa grava profundidade mínima, então a segunda
// câmera só pinta dentro dela; o fundo ganha linhas de velocidade.
function createCut() {
  const flatCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const camera = new THREE.PerspectiveCamera(20, 1, 0.5, 200);
  const mask = new THREE.Scene();
  const edges = new THREE.Scene();
  const uniforms = { uBand: { value: new THREE.Vector4(0, 0, 0, 0) }, uAspect: { value: 1 }, uTime: { value: 0 }, uWipe: { value: 0 }, uUpright: { value: 0 }, uBase: { value: new THREE.Color(0x000000) }, uDash: { value: new THREE.Color().setScalar(0.24) } };
  const vertex = 'varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, DEPTH, 1.0); }';
  // distância (em alturas de tela) até a borda da faixa inclinada
  // em pé, a faixa troca os eixos: "along" corre por ela, "across" a atravessa
  const band = `uniform vec4 uBand; uniform float uAspect; uniform float uTime; uniform float uWipe; uniform float uUpright; varying vec2 vP;
    float across() { vec2 p = mix(vP.yx, vP.xy, uUpright); return p.x - uBand.x - p.y * uBand.z; }
    float along() { return mix(vP.x, vP.y, uUpright); }
    float inside() { return uBand.y - abs(across()); }
    bool shut() { return along() * 0.5 + 0.5 > uWipe; }`;
  const plane = new THREE.PlaneGeometry(2, 2);
  const block = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms, colorWrite: false, depthFunc: THREE.AlwaysDepth, vertexShader: vertex.replace('DEPTH', '-1.0'), fragmentShader: `${band} void main() { if (inside() > 0.0 && !shut()) discard; gl_FragColor = vec4(0.0); }` }));
  const back = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms, depthWrite: false, depthTest: false, vertexShader: vertex.replace('DEPTH', '0.999'), fragmentShader: `${band} uniform vec3 uBase; uniform vec3 uDash;
    float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
    void main() {
      if (inside() < 0.0 || shut()) discard;
      float lane = floor(across() * mix(70.0, 70.0 * uAspect, uUpright));
      float on = step(0.62, hash(lane)) * step(fract(along() * 0.35 + hash(lane + 3.0) - uTime * (2.0 + hash(lane + 7.0) * 3.0)), 0.55);
      gl_FragColor = vec4(mix(uBase, uDash, on), 1.0);
      #include <colorspace_fragment>
    }` }));
  back.renderOrder = -1;
  mask.add(back, block);
  const rim = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, transparent: true, vertexShader: vertex.replace('DEPTH', '0.0'), fragmentShader: `${band} void main() { float d = abs(inside()) * mix(1.0, uAspect, uUpright); if (d > 0.012 || shut()) discard; gl_FragColor = vec4(1.0); }` }));
  edges.add(rim);
  for (const mesh of [block, back, rim]) mesh.frustumCulled = false;
  return {
    camera, flat: flatCamera, mask, edges,
    // band: { at, half, lean } em alturas de tela; hot: fundo vermelho, riscos pretos
    shape(t, aspect, now, { at = 0.12, half = 0.34, lean = 0.16, hot = false, upright = false } = {}) {
      const enter = Math.min(1, t / 0.12);
      const leave = Math.max(0, (t - 0.86) / 0.14);
      uniforms.uBand.value.set(at, half * (1 - leave ** 2) + 0.0001, lean, 0);
      uniforms.uUpright.value = upright ? 1 : 0;
      uniforms.uBase.value.set(hot ? 0x8f0c1c : 0x000000);
      uniforms.uDash.value.setScalar(hot ? 0 : 0.24);
      uniforms.uWipe.value = 1 - (1 - enter) ** 3;
      uniforms.uAspect.value = aspect;
      uniforms.uTime.value = now;
    },
  };
}

// Luz principal com sombra bem enquadrada na mesa.
function createSun(scene) {
  const light = new THREE.DirectionalLight(0xffffff, 1);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  Object.assign(light.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 80 });
  light.shadow.bias = -0.0015;
  light.shadow.normalBias = 0.04;
  scene.add(light, light.target);
  return {
    aim(direction) {
      const d = new THREE.Vector3(...direction).normalize();
      light.position.copy(d).multiplyScalar(34);
      light.target.position.set(0, 0, 0);
      shared.uSunDir.value.copy(d);
    },
  };
}

export { CLOSED, ease };
