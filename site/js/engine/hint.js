// Ajuda do corvo: a dedução mais simples que o tabuleiro já permite.
import { getBoard } from './board.js';
import { shortProof, simplestProof } from './deduction.js';
import { SAFE, THREAT, UNKNOWN, analyze } from './solver.js';

// Devolve { target, claim, evidence } ou null se só restar arriscar.
// "ignore" diz quais ameaças a pessoa já marcou: não vale repetir o que ela sabe.
// "only" limita a resposta: no duelo só interessa onde há ameaça.
export function findHint(view, ignore = () => false, only = null) {
  const { known } = analyze(view);
  const options = [];
  for (const i of getBoard(view.board).cells) {
    if (known[i] === UNKNOWN || view.numbers[i] >= 0 || view.proven[i]) continue;
    if (only !== null && known[i] !== only) continue;
    if (known[i] === THREAT && ignore(i)) continue;
    const claim = known[i] === SAFE ? 'safe' : 'threat';
    const evidence = simplestProof(view, i, known[i]) ?? shortProof(view, i, known[i]);
    const effort = (evidence ? evidence.length : 5) * 2 + (claim === 'safe' ? 0 : 1);
    options.push({ target: i, claim, evidence: evidence ?? [], effort });
    if (effort === 2 || (only !== null && evidence?.length === 1)) break;
  }
  if (!options.length) return null;
  options.sort((a, b) => a.effort - b.effort);
  return options[0];
}
