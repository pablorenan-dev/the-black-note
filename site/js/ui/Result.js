// Fim de fase, seco: um título, uma frase que ficou no ar, os números e a porta.
import { leadsOf, majorityOf, nextStage } from '../campaign/stages.js';
import { longestRun } from '../engine/rally.js';
import { records, recordKey } from '../store/settings.js';
import { VOICES } from '../story/lines.js';
import { chanceOf, count, formatTime } from './format.js';
import { html } from './html.js';
import { useFocusTrap } from './hooks.js';
import { Apple } from './icons.js';
import { Trace } from './Trace.js';

const goalsOf = (stage) => (stage.duel ? [`Pegar ${majorityOf(stage)} ameaças`, ...leadsOf(stage).map((n) => `Vencer por ${n} ou virar ${n} de diferença`)] : ['Resolver', 'Sem chutar', count(stage.proofs, 'prova', 'provas')]);

export function Goals({ stage, apples, made }) {
  return html`
    <ul class="goals">
      ${goalsOf(stage).map((text, k) => html`
        <li key=${k} data-on=${Boolean(apples?.[k])}><${Apple} on=${Boolean(apples?.[k])} /><span>${k === 2 && made !== undefined && !apples?.[k] ? `${made} de ${text}` : text}</span></li>`)}
    </ul>`;
}

function titleOf({ kind, ended, stage, state }) {
  if (kind === 'duel') return ended.won && !stage.practice && !nextStage(stage.id) ? 'Fim' : `${state.score.you} a ${state.score.her}`;
  return ended.won ? 'Caso encerrado' : 'Fim da linha';
}

export function Result({ app, run: game }) {
  const box = useFocusTrap();
  const { ended, stage, free, state, kind } = game;
  const title = titleOf(game);
  const [who, text] = Array.isArray(ended.line) ? ended.line : [ended.line?.who, ended.line?.text];
  const best = free && records.get()[recordKey(free, state.mode === 'logic')]?.seconds;
  const proofs = state.notes?.length ?? 0;
  const following = !free && ended.won && nextStage(stage.id);
  const run = kind === 'duel' ? longestRun(state.log) : null;
  const chance = run && chanceOf(run.odds);
  return html`
    <section ref=${box} class="slab result" data-kind=${kind} data-won=${ended.won} role="dialog" aria-label=${title} tabIndex="-1"><div class="body">
      <h2>${title}${ended.turned && html`<span class="turned">Virada</span>`}</h2>
      ${text && html`<p class="line">${who && html`<span class="who">${VOICES[who]}</span>`}${text}</p>`}
      ${ended.won && !free && !stage.practice && html`<${Goals} stage=${stage} apples=${ended.apples} made=${kind === 'case' ? proofs : undefined} />`}
      ${kind === 'duel' && html`<${Trace} state=${state} turned=${ended.turned} />`}
      <dl class="numbers">
        ${kind === 'duel' && title === 'Fim' && html`<div><dt>Placar</dt><dd>${state.score.you} a ${state.score.her}</dd></div>`}
        <div><dt>Tempo</dt><dd>${formatTime(ended.seconds)}</dd></div>
        ${ended.won && free && !ended.fresh && best !== undefined && html`<div><dt>Recorde</dt><dd>${formatTime(best)}</dd></div>`}
        ${run?.hits > 2 && html`<div><dt>Seguidas</dt><dd>${run.hits}</dd></div>`}
        ${run?.hits > 2 && chance && html`<div><dt>Chance</dt><dd>${chance}</dd></div>`}
        ${free && html`<div><dt>Provas</dt><dd>${proofs}</dd></div>`}
        ${ended.fresh && html`<div class="new"><dt>Recorde</dt><dd>Novo</dd></div>`}
      </dl>
      <div class="go">
        ${following
          ? html`<button data-first type="button" class="play" onClick=${app.next}>Próxima</button><button type="button" class="link" onClick=${app.restart}>De novo</button>`
          : html`<button data-first type="button" class="play" onClick=${app.restart}>De novo</button>`}
        <button type="button" class="link" onClick=${() => app.goTitle()}>${free ? 'Menu' : 'Fases'}</button>
      </div>
    </div></section>`;
}
