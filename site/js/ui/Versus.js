// Placar do duelo: um xis por ameaça que falta para vencer. Cada captura sai do
// tabuleiro voando e ocupa a próxima vaga de quem acertou.
import { Flight } from './Flight.js';
import { html } from './html.js';
import { Cross } from './icons.js';

export function Side({ who, name, run }) {
  const got = run.tally[who];
  const { goal, status } = run.state;
  return html`
    <div class=${`side ${who}`} style=${{ '--goal': goal }} data-turn=${status === 'playing' && run.turn === who} role="img" aria-label=${`${name}: ${got} de ${goal}`}>
      <span class="name">${name}</span>
      <b key=${got}>${got}</b>
      <span class="slots">${Array.from({ length: goal }, (_, k) => html`<i key=${k} data-on=${k < got}><${Cross} /></i>`)}</span>
    </div>`;
}

export const Flights = ({ list }) => list.map(({ id, by, slot, from }) => html`<${Flight} key=${id} from=${from} to=${`.side.${by} .slots i:nth-child(${slot + 1})`} className=${by}><${Cross} /><//>`);
