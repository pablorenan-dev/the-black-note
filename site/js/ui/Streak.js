// A sequência no duelo: o número cresce a cada acerto e, quando foi no chute,
// mostra o tamanho da sorte. No erro, a tesoura parte o número ao meio.
import { chanceOf } from './format.js';
import { html } from './html.js';

export function Streak({ run }) {
  const { streak, ended } = run;
  if (!streak || ended) return null;
  const { hits, odds, cut } = streak;
  const chance = chanceOf(odds);
  const face = html`<b>${hits}</b>`;
  return html`
    <div class="streak" data-cut=${cut} style=${{ '--force': Math.min(hits, 10) }}>
      <span class="count" key=${hits} aria-hidden="true">${face}${cut && face}</span>
      <p><span>seguidas</span>${chance && html`<small key=${chance}>${chance}</small>`}</p>
    </div>`;
}
