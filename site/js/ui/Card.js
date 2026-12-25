// Letreiro que anuncia a fase, como abertura de episódio. Não segura o jogo.
import { html } from './html.js';
import { Name } from './Name.js';
import { Reach } from './Reach.js';

export function Card({ card }) {
  return html`
    <div class="card" key=${card.id} style=${{ '--length': `${card.time}ms` }} aria-hidden="true">
      <div class="band">
        <div>
          <p class="where">${card.place}</p>
          <p class="name"><${Name} text=${card.name} /></p>
        </div>
        ${card.rule === 'hands' && html`<${Reach} />`}
      </div>
    </div>`;
}
