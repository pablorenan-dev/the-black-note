// O duelo inteiro em dois fios: as capturas dela em branco, as suas em vermelho, na
// ordem em que aconteceram. Numa virada, o ponto mais fundo fica marcado.
import { pathOf, worstOf } from '../engine/rally.js';
import { html } from './html.js';

// De que lado do ponto mais fundo os dois fios deixam mais espaço para o rótulo.
function roomier(path, { at, you, her }) {
  const span = Math.ceil(path.length * 0.2);
  const middle = (you + her) / 2;
  const left = (path[at - span]?.her ?? -Infinity) - middle;
  const right = middle - (path[at + span]?.you ?? Infinity);
  return left >= right ? 'left' : 'right';
}

export function Trace({ state, turned }) {
  const { log, goal, score } = state;
  const path = pathOf(log);
  const worst = worstOf(log);
  const x = (k) => (k / (path.length - 1)) * 100;
  const y = (captures) => 100 - (captures / goal) * 100;
  const thread = (who) => path.map((now, k) => `${x(k).toFixed(2)},${y(now[who]).toFixed(2)}`).join(' ');
  const label = turned ? `De ${worst.you} a ${worst.her} para ${score.you} a ${score.her}` : `${score.you} a ${score.her}`;
  return html`
    <figure class="trace" role="img" aria-label=${label}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <polyline class="her" points=${thread('her')} /><polyline class="you" points=${thread('you')} />
      </svg>
      ${turned && html`<span class="deep" data-side=${roomier(path, worst)} style=${{ left: `${x(worst.at)}%`, top: `${y(worst.her)}%`, height: `${y(worst.you) - y(worst.her)}%` }}><b>${worst.you} a ${worst.her}</b></span>`}
    </figure>`;
}
