// Tela de abertura: a cena ao fundo é o lugar da fase escolhida.
import { majorityOf, stageById } from '../campaign/stages.js';
import { isOpen, resultOf } from '../campaign/progress.js';
import { prefs, progress as progressStore } from '../store/settings.js';
import { formatTime, count } from './format.js';
import { html } from './html.js';
import { useStore } from './hooks.js';
import { Apple, Lock } from './icons.js';
import { Name } from './Name.js';
import { Reach } from './Reach.js';
import { StageMap } from './StageMap.js';

export function Title({ app, ui }) {
  const progress = useStore(progressStore);
  const stage = stageById(ui.selected);
  return html`
    <main class="title">
      <div class="slab">
        <header>
          <h1>The Black Note</h1>
          <p>A Game of Deduction</p>
        </header>
        <${StageInfo} key=${stage.id} app=${app} stage=${stage} progress=${progress} resumable=${ui.resumable} />
      </div>
      <nav class="corner" aria-label="Menu">
        <button type="button" class="link" onClick=${() => app.setPanel('free')}>Jogo livre</button>
        <button type="button" class="link" onClick=${() => app.setPanel('learn')}>Aprender</button>
        <button type="button" class="link" onClick=${() => app.setPanel('options')}>Opções</button>
      </nav>
      <${StageMap} progress=${progress} selected=${stage.id} onSelect=${app.select} />
    </main>`;
}

function StageInfo({ app, stage, progress, resumable }) {
  const open = isOpen(progress, stage.id);
  const result = resultOf(progress, stage.id);
  const here = resumable && !resumable.free && resumable.stage.id === stage.id;
  return html`
    <section class="info">
      <h2><${Name} text=${stage.name} /></h2>
      <p class="line">${stage.line}</p>
      <p class="facts">
        ${stage.rule === 'hands' && html`<${Reach} />`}
        <span>${stage.duel ? `${stage.threats} ameaças, vence quem pegar ${majorityOf(stage)}` : `${count(stage.cells, 'casa', 'casas')}, ${count(stage.threats, 'ameaça', 'ameaças')}`}</span>
        ${result && html`<span class="score" aria-label=${`${result.apples.filter(Boolean).length} de 3 maçãs, melhor tempo ${formatTime(result.seconds)}`}>${result.apples.map((on, k) => html`<${Apple} key=${k} on=${on} />`)} ${formatTime(result.seconds)}</span>`}
        ${result?.turn && html`<span class="feat">Virada de ${result.turn.you} a ${result.turn.her}</span>`}
        ${result?.hits > 3 && html`<span class="feat">${result.hits} seguidas</span>`}
      </p>
      ${open
        ? html`<div class="go">
            <button type="button" class="play" onClick=${() => (here ? app.resume() : ask(app))}>${here ? 'Continuar' : 'Jogar'}</button>
            ${here && html`<button type="button" class="link" onClick=${() => app.play()}>Recomeçar</button>`}
            ${resumable && !here && html`<button type="button" class="link" onClick=${() => app.resume()}>Voltar a ${resumable.stage.name}</button>`}
          </div>`
        : html`<div class="go locked">
            <p><${Lock} />Fechada</p>
            <button type="button" class="link" onClick=${() => progressStore.set({ all: true })}>Abrir todas as fases</button>
          </div>`}
    </section>`;
}

// Só na primeira vez: oferece a aula antes da primeira partida.
function ask(app) {
  const { seen } = prefs.get();
  const fresh = !seen.basics && !seen.asked && !Object.keys(progressStore.get().stages).length;
  if (fresh) app.setPanel('first');
  else app.play();
}
