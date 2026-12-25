// Os fios pendurados na barra: três finos, um por prova aceita, e os extras que
// eles já torceram. Quem é cortado despenca.
import { SPOOL, STRANDS } from '../campaign/progress.js';
import { count } from './format.js';
import { Flight } from './Flight.js';
import { html, useRef } from './html.js';

const each = (n, draw) => Array.from({ length: n }, (_, k) => draw(k));

// Conta quantas vezes três finos viraram um extra. Serve de chave: assim eles
// somem de uma vez, em vez de despencar como se tivessem sido cortados.
function useTwists(strands) {
  const seen = useRef({ strands, twists: 0 }).current;
  if (seen.strands === STRANDS && strands === 0) seen.twists++;
  seen.strands = strands;
  return seen.twists;
}

export function Yarn({ yarn, flights = [] }) {
  const { strands, threads } = yarn;
  const twists = useTwists(strands);
  return html`
    <div class="yarn" role="img" aria-label=${`${count(threads, 'fio extra', 'fios extras')}, ${strands} de ${STRANDS} provas para o próximo`}>
      <span key=${`finos${twists}`} class="strands" data-full=${strands >= STRANDS}>${each(STRANDS, (k) => html`<${Strand} key=${k} on=${k < strands} />`)}</span>
      ${each(SPOOL, (k) => html`<${Spare} key=${k} on=${k < threads} />`)}
    </div>
    ${flights.map(({ id, slot, from }) => html`<${Flight} key=${id} from=${from} to=${`.strand:nth-child(${slot + 1})`} className="string"><svg viewBox="0 0 8 24"><path d="M4 0c1.4 6-1.6 11 .2 24" /></svg><//>`)}`;
}

const Strand = ({ on }) => html`<svg class="strand" data-on=${on} viewBox="0 0 10 32"><path class="wait" d="M5 0v24" /><path class="red" d="M5 0c1.2 7-1.6 13 .2 21 .5 3-.6 6-2.4 9M5.3 21c.2 3 .9 6 2.3 8.4" /></svg>`;

const Spare = ({ on }) => html`<svg class="spare" data-on=${on} viewBox="0 0 14 40">
  <g class="stub"><path class="rope" d="M7 0v16" /><path class="ply" d="m4.6 5 4.8-3M4.6 10l4.8-3M4.6 15l4.8-3" /></g>
  <g class="tail"><path class="rope" d="M7 15v12" /><path class="ply" d="m4.6 20 4.8-3M4.6 25l4.8-3" /><circle cx="7" cy="28.6" r="3.9" /><path class="end" d="M5.4 31.4 3.4 39M8.6 31.4l2.2 7" /></g>
</svg>`;
