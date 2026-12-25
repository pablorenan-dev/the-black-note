// Juiz de palpites: olha a jogada com os olhos do jogador e diz se ela tinha
// sustentação. Alimenta a precisão da página final e as falas da entidade.
import { SAFE, analyze } from './solver.js';

//   sound   toda casa aberta era comprovadamente segura
//   guess   havia jogada segura à vista e a pessoa arriscou outra
//   forced  não existia nenhuma jogada segura: arriscar era o único caminho
export function judgeOpening(view, targets) {
  const analysis = analyze(view);
  const risky = targets.filter((i) => analysis.known[i] !== SAFE);
  if (!risky.length) return { verdict: 'sound', chance: 0 };
  const chances = risky.map(analysis.chance);
  const chance = chances.some((c) => c === null) ? null : 1 - chances.reduce((ok, c) => ok * (1 - c), 1);
  if (!analysis.complete) return { verdict: 'unknown', chance: null };
  return { verdict: analysis.hasSafeMove ? 'guess' : 'forced', chance };
}
