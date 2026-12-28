// Diretor de cena: compara dois momentos da partida e decide o que merece
// reação. Só lê o que de fato aconteceu; nunca interfere no tabuleiro.
import { FEWEST } from '../engine/deduction.js';
import { summarize } from '../engine/game.js';
import { caughtUp, temperOf, tiesOf, wasLucky } from './temper.js';

// Quanto cada cena insiste em ser comentada: 3 sempre, 2 se houver um respiro,
// 1 só quando todos estão quietos há algum tempo.
const URGENCY = { talk: 3, free: 3, resume: 3, retry: 3, doubt: 3, again: 3, stuck: 3, thread: 3, spared: 3, easy: 2, told: 2, guess: 2, forced: 2, idle: 1, duelHit: 1, duelMiss: 1, duelHers: 1, duelSlip: 2, rage1: 1, rage2: 2, rage3: 2, rage4: 3, luck: 2, duelBroke: 3, duelEven: 3 };
export const urgencyOf = (scene) => URGENCY[scene] ?? 1;

// Devolve { scene, sounds } ou null se nada mudou.
export function readScene(prev, next) {
  if (prev.proof.result !== next.proof.result && next.proof.result) return proofScene(next);
  if (prev.game.turn === next.game.turn) return debateScene(prev.proof.objection, next.proof.objection) ?? pickedScene(prev.proof, next.proof);
  const { status, last, cause } = next.game;
  if (status === 'won') return { sounds: ['tile'] };
  if (status === 'lost') return { sounds: [cause === 'time' ? 'brake' : 'splash'] };
  if (last.type === 'mark' || last.type === 'unmark') return { sounds: [last.type] };
  if (last.hit.length) return { sounds: ['splash'] };
  return openingScene(prev, next);
}

// Ela aponta o furo; a pessoa responde com o número que o fecha.
function debateScene(before, now) {
  if (!now) return null;
  if (now.mines !== before?.mines) return { scene: before?.answered ? 'again' : 'doubt', sounds: ['murmur', 'snag'] };
  if (now.answered === before.answered) return null;
  return { sounds: now.answered ? ['pick', 'release'] : ['murmur'] };
}

// Mexer na frase da prova faz um clique; a frase se apagar sozinha, não.
const pickedScene = (before, now) => (now === before || (before.result && now.target === null) ? null : { sounds: ['pick'] });

function proofScene({ proof, game }) {
  const { outcome, core, ghost } = proof.result;
  if (outcome === 'proven') return { sounds: [core.length > FEWEST ? 'stampStrong' : 'stamp', ...(game.last.cells.length ? ['tile'] : [])] };
  return ghost ? { scene: 'stuck', sounds: ['refuse', 'murmur'] } : { sounds: ['refuse'] };
}

function openingScene(prev, next) {
  const { last, veil } = next.game;
  const sounds = [last.cells.length > 5 ? 'sweep' : 'tile'];
  if (veil && last.cells.some(([i]) => veil[i])) sounds.push('caw');
  const { verdict, chance } = next.judgement ?? {};
  const risky = last.type !== 'start' && (verdict === 'guess' || verdict === 'forced') && chance > 0;
  return risky ? { scene: verdict, sounds } : { sounds };
}

// No duelo, o que ela comenta depende do acerto, da sorte e da paciência dela.
const BLIND = 0.5; // daqui para baixo, o chute dá na vista

export function readDuel(state, random = Math.random) {
  const { last, log } = state;
  if (last.by === 'her') return last.hit ? 'duelHers' : 'duelSlip';
  if (!last.hit) return tiesOf(log.slice(0, -1)) ? 'duelBroke' : 'duelMiss';
  if (caughtUp(state)) return 'duelEven';
  if (!wasLucky(log)) return 'duelHit';
  const temper = temperOf(log);
  const blind = log.at(-1).odds < BLIND;
  if (!temper) return blind ? 'luck' : 'duelHit';
  return temper < 4 && blind && random() < 0.4 ? 'luck' : `rage${temper}`;
}

// Tensão de 0 a 4: guia a música e a presença dela.
export function tensionOf(game) {
  if (game.status === 'idle') return 0;
  if (game.status !== 'playing') return 4;
  const { progress } = summarize(game);
  return progress >= 0.93 ? 4 : progress >= 0.78 ? 3 : progress >= 0.5 ? 2 : 1;
}

// Sorteia falas sem repetir até a lista daquela cena acabar.
export function createLinePicker(lines, random = Math.random) {
  const bags = new Map();
  return (scene, vars = {}) => {
    const options = (lines[scene] ?? []).filter(([, text]) => [...text.matchAll(/\{(\w+)\}/g)].every(([, key]) => key in vars));
    if (!options.length) return null;
    let bag = (bags.get(scene) ?? []).filter((line) => options.includes(line));
    if (!bag.length) bag = [...options];
    const [line] = bag.splice(Math.floor(random() * bag.length), 1);
    bags.set(scene, bag);
    const [who, text] = line;
    return { who, text: text.replace(/\{(\w+)\}/g, (_, key) => vars[key]) };
  };
}
