// Mapa das fases: silhuetas dos tabuleiros penduradas num fio vermelho. O fio
// vai até onde a pessoa chegou; ali a tesoura espera.
import { CHAPTERS, STAGES } from '../campaign/stages.js';
import { TOTAL_APPLES, countApples, isOpen, resultOf } from '../campaign/progress.js';
import { getBoard } from '../engine/board.js';
import { html, memo, useEffect, useRef } from './html.js';
import { Apple, Shape, Shears } from './icons.js';

const Node = memo(function Node({ stage, selected, open, frontier, result, onSelect }) {
  const ref = useRef(null);
  useEffect(() => {
    if (selected) ref.current.scrollIntoView({ block: 'nearest', inline: 'center', behavior: ref.current.dataset.seen ? 'smooth' : 'auto' });
    ref.current.dataset.seen = '1';
  }, [selected]);
  const got = result?.apples.filter(Boolean).length ?? 0;
  const state = !open ? 'fechada' : result ? `resolvida, ${got} de 3 maçãs` : 'aberta';
  return html`
    <button ref=${ref} type="button" class=${`node ${stage.duel ? 'duel' : ''}`} data-open=${open} data-solved=${Boolean(result)}
      aria-pressed=${selected} aria-label=${`${stage.place}, ${stage.name}, ${state}`} onClick=${() => onSelect(stage.id)}>
      <${Shape} board=${getBoard(stage.id)} />
      <span class="pips" aria-hidden="true">${[0, 1, 2].map((k) => html`<i key=${k} data-on=${Boolean(result?.apples[k])} />`)}</span>
      ${frontier && html`<${Shears} className="cut" />`}
    </button>`;
});

export function StageMap({ progress, selected, onSelect }) {
  const last = STAGES.findLastIndex((stage) => isOpen(progress, stage.id));
  const all = last === STAGES.length - 1;
  return html`
    <nav class="map" aria-label="Fases">
      <div class="chapters">
        ${CHAPTERS.map((chapter, c) => html`
          <section key=${chapter.scene} class="chapter" data-here=${STAGES.find((s) => s.id === selected).chapter === c}>
            <div class="nodes">
              ${STAGES.filter((stage) => stage.chapter === c).map((stage) => html`
                <${Node} key=${stage.id} stage=${stage} selected=${stage.id === selected} open=${isOpen(progress, stage.id)}
                  frontier=${!all && STAGES[last].id === stage.id} result=${resultOf(progress, stage.id)} onSelect=${onSelect} />`)}
            </div>
            <h3>${chapter.name}</h3>
          </section>`)}
      </div>
      <p class="total"><${Apple} /><span><b>${countApples(progress)}</b> de ${TOTAL_APPLES}</span></p>
    </nav>`;
}
