// A paciência da Átropos no duelo, de 0 a 4. Acertar o que a mesa já entregava ela
// aceita. O que a tira do sério é a sorte: casa que não dava para saber, uma atrás da
// outra. Quanto mais improvável a sequência, pior.
import { currentRun, runsOf, worstOf } from '../engine/rally.js';

const WORDS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze'];
export const scoreWords = ({ you, her }) => ({ you: WORDS[you] ?? you, her: WORDS[her] ?? her });

const STEPS = [4, 10, 28, 80]; // uma chance em quantas leva a cada degrau
const COMEBACK = 3; // desvantagem que faz de uma vitória uma virada

// Um chute certo acontece com qualquer um. Do segundo em diante, cada um a mais sobe
// no máximo um degrau.
const furyOf = ({ guesses, odds }) => (guesses < 2 ? 0 : Math.min(guesses - 1, STEPS.filter((n) => 1 / odds >= n).length));

// O que ela já engoliu não volta inteiro: fica a mágoa até o fim.
export const grudgeOf = (log) => Math.floor(Math.max(...runsOf(log).map(furyOf)) / 2);
export const temperOf = (log) => Math.max(furyOf(currentRun(log)), grudgeOf(log));

// Quantos fios a prendem agora: um para cada vez que a sorte dobrou.
export function tiesOf(log) {
  const run = currentRun(log);
  return furyOf(run) ? Math.floor(Math.log2(1 / run.odds)) : 0;
}

// A última jogada foi sua e pegou uma casa que não dava para saber.
export function wasLucky(log) {
  const { by, hit, odds } = log.at(-1);
  return by === 'you' && hit && odds < 1;
}

// Quem esteve muito atrás e alcançou. "even" é a jogada que empatou.
export const turnedAround = ({ log, status }) => status === 'won' && worstOf(log).gap >= COMEBACK;
export const caughtUp = ({ log, score, last }) => last.by === 'you' && last.hit && score.you === score.her && worstOf(log).gap >= COMEBACK;
