// A prova é uma frase com lacunas: "A casa _ é _ por causa de _ _". O que falta
// pulsa; o que a pessoa escolhe no tabuleiro entra na frase como ficha. Nada é
// julgado antes da assinatura.
import { FEWEST, MOST } from '../engine/deduction.js';
import { isFacing, isReady } from '../store/session.js';
import { html, useEffect, useState } from './html.js';
import { Cross } from './icons.js';

const KEEP = 1500; // quanto a frase aceita ainda fica à vista, em ms

export function useProven(result) {
  const id = result?.outcome === 'proven' ? result.note.id : null;
  const [gone, setGone] = useState(id);
  useEffect(() => {
    if (id === null || id === gone) return undefined;
    const timer = setTimeout(() => setGone(id), KEEP);
    return () => clearTimeout(timer);
  }, [id, gone]);
  return id !== null && id !== gone;
}

export function Sentence({ app, state, call, crowded = false }) {
  const { game, proof } = state;
  const { result } = proof;
  const { target, claim, evidence } = proof.target === null && result ? result : proof;
  // com um furo apontado, o que falta é sempre um número
  const missing = result ? null : target === null ? 'cell' : !claim ? 'answer' : evidence.length < FEWEST || isFacing(proof) ? 'clue' : null;
  // a casa da frase leva os mesmos riscos que tem na mesa
  const marks = state.spent.includes(target) ? 3 : state.doubted.includes(target) ? 1 : null;
  // sempre à mostra: as três lacunas obrigatórias e, depois delas, mais uma
  const gaps = result ? 0 : Math.max(FEWEST, Math.min(MOST, evidence.length + 1)) - evidence.length;
  const answer = (value, label, icon) => html`
    <button type="button" data-call=${call === value} aria-pressed=${claim === value} disabled=${target === null || Boolean(result)} onClick=${() => app.proof('claim', { claim: value })}>${icon}${label}</button>`;
  return html`
    <div class="sentence" data-outcome=${result?.outcome ?? 'none'} data-missing=${missing}>
      <span class="word">A casa</span>
      <span class="slot" data-full=${target !== null} data-marks=${marks} aria-label=${target === null ? 'nenhuma escolhida' : marks === 1 ? 'escolhida, última chance' : 'escolhida'} />
      <span class="word">é</span>
      <span class="answers" role="group" aria-label="Sua resposta">${answer('threat', 'ameaça', html`<${Cross} />`)}${answer('safe', 'segura', html`<i aria-hidden="true" />`)}</span>
      <span class="word why">por causa de</span>
      <span class="clues" data-crowded=${crowded} data-full=${evidence.length === MOST}>
        ${evidence.map((i) => html`<button key=${i} type="button" class="clue" data-loose=${Boolean(result?.core) && !result.core.includes(i)} aria-label=${`Tirar o número ${game.counts[i]}`} disabled=${Boolean(result)} onClick=${() => app.proof('pick', { index: i })}>${game.counts[i]}</button>`)}
        ${Array.from({ length: gaps }, (_, k) => html`<span key=${`falta${k}`} class="clue empty" data-extra=${evidence.length >= FEWEST} aria-hidden="true" />`)}
      </span>
    </div>`;
}

// Fecha a frase. Riscado quando a assinatura não valeu.
export const Sign = ({ app, proof, call }) => html`<button type="button" class="sign" data-call=${call} data-miss=${Boolean(proof.result) && proof.result.outcome !== 'proven'} disabled=${!isReady(proof)} onClick=${() => app.proof('sign')}>Assinar</button>`;
