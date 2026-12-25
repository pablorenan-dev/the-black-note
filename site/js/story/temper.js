// A paciência da Átropos no duelo, de 0 a 4. Cada acerto seguido pesa; no chute,
// pesa mais. O que ela já engoliu não volta inteiro: fica a mágoa até o fim.
import { currentRun, longestRun, worstOf } from '../engine/rally.js';

const WORDS = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze'];
export const scoreWords = ({ you, her }) => ({ you: WORDS[you] ?? you, her: WORDS[her] ?? her });

const STEPS = [2, 4, 6, 8];
const COMEBACK = 3; // desvantagem que faz de uma vitória uma virada

function degree({ hits, guesses }) {
  if (hits < 2) return 0;
  return STEPS.filter((at) => hits + guesses * 0.5 >= at).length;
}

export const grudgeOf = (log) => Math.min(2, Math.floor(longestRun(log).hits / 4));
export const temperOf = (log) => Math.max(degree(currentRun(log)), grudgeOf(log));

// Quem esteve muito atrás e alcançou. "even" é a jogada que empatou.
export const turnedAround = ({ log, status }) => status === 'won' && worstOf(log).gap >= COMEBACK;
export const caughtUp = ({ log, score, last }) => last.by === 'you' && last.hit && score.you === score.her && worstOf(log).gap >= COMEBACK;
