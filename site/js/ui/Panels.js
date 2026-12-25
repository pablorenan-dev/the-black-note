// Painéis que abrem por cima: pausa, jogo livre, aprender, opções e a pergunta
// da primeira vez. Todos usam a mesma faixa preta.
import { EMPTY } from '../campaign/progress.js';
import { DIFFICULTIES } from '../engine/board.js';
import { prefs, progress, recordKey, records } from '../store/settings.js';
import { formatTime } from './format.js';
import { html, useState } from './html.js';
import { useFocusTrap, useStore } from './hooks.js';
import { Close } from './icons.js';
import { Goals } from './Result.js';

const PANELS = { pause: PausePanel, free: FreePanel, learn: LearnPanel, options: OptionsPanel, first: FirstPanel };

export function Panel({ app, ui }) {
  const box = useFocusTrap();
  const Body = PANELS[ui.panel];
  const close = () => app.closePanel();
  return html`
    <div class="over" onClick=${(event) => event.target === event.currentTarget && close()}>
      <section ref=${box} class="slab panel" role="dialog" aria-modal="true" tabIndex="-1" data-panel=${ui.panel}>
        <div class="body"><${Body} app=${app} ui=${ui} close=${close} /></div>
        <button type="button" class="close" onClick=${close} aria-label="Fechar"><${Close} /></button>
      </section>
    </div>`;
}

function PausePanel({ app, ui, close }) {
  const { run } = ui;
  const { stage, state, kind } = run;
  const goals = !run.free && kind === 'case' && [false, state.tally.guess === 0, state.notes.length >= stage.proofs];
  return html`
    <h2>Pausa</h2>
    <p class="line">${stage.place}, ${stage.name}</p>
    ${goals && html`<${Goals} stage=${stage} apples=${goals} made=${state.notes.length} />`}
    ${kind === 'duel' && !stage.practice && html`<${Goals} stage=${stage} />`}
    <div class="stack">
      <button data-first type="button" class="play" onClick=${close}>Continuar</button>
      <button type="button" class="link" onClick=${app.restart}>Recomeçar</button>
      <button type="button" class="link" onClick=${() => app.setPanel('options')}>Opções</button>
      <button type="button" class="link" onClick=${app.quit}>${kind === 'case' ? 'Salvar e sair' : 'Sair'}</button>
    </div>`;
}

const Keys = () => html`
  <div class="controls"><h3>Controles</h3>
  <dl class="keys">
    ${[['Clique', 'virar a peça'], ['Botão direito ou F', 'marcar'], ['Clique num número', 'virar os vizinhos, se as marcas batem'], ['D', 'provar'], ['A e S', 'ameaça ou segura, na prova'], ['W', 'assinar a prova'], ['H', 'pedir dica'], ['Roda do mouse', 'aproximar'], ['Setas e Enter', 'jogar pelo teclado']]
      .map(([key, text]) => html`<div key=${key}><dt>${key}</dt><dd>${text}</dd></div>`)}
  </dl></div>`;

function FreePanel({ app }) {
  const { logic } = useStore(prefs);
  const best = useStore(records);
  return html`
    <h2>Jogo livre</h2>
    <div class="choices">
      ${Object.values(DIFFICULTIES).map((d, k) => {
        const record = best[recordKey(d.id, logic)];
        return html`
          <button key=${d.id} data-first=${k === 0 ? '' : undefined} type="button" class="choice" onClick=${() => app.playFree(d.id)}>
            <b>${d.name}</b><span>${d.cols} por ${d.rows}, ${d.threats} ameaças</span><em>${record ? formatTime(record.seconds) : ''}</em>
          </button>`;
      })}
    </div>
    <${Switch} label="Sem chute obrigatório" note="Só casos que dá para resolver inteiros por lógica." on=${logic} onChange=${(value) => prefs.set({ logic: value })} />`;
}

function LearnPanel({ app }) {
  const { seen } = useStore(prefs);
  return html`
    <h2>Aprender</h2>
    <div class="choices">
      <button data-first type="button" class="choice" onClick=${() => app.learn('basics')}><b>Como se joga</b><em>${seen.basics ? 'feita' : ''}</em></button>
      <button type="button" class="choice" onClick=${() => app.learn('proof')}><b>Como provar</b><em>${seen.signed ? 'feita' : ''}</em></button>
      <button type="button" class="choice" onClick=${() => app.learn('duel')}><b>Como duelar</b><em>${seen.duel ? 'feita' : ''}</em></button>
    </div>`;
}

function OptionsPanel({ ui }) {
  const all = useStore(progress);
  const { comments, motion } = useStore(prefs);
  const [sure, setSure] = useState(false);
  const wipe = () => {
    if (!sure) return setSure(true);
    progress.set({ ...EMPTY });
    return setSure(false);
  };
  return html`
    <h2>Opções</h2>
    <${Sounds} />
    <${Switch} label="Falas dos personagens" on=${comments} onChange=${(value) => prefs.set({ comments: value })} />
    <${Switch} label="Menos movimento" note="Câmera parada e sem animações longas." on=${motion === 'calm'} onChange=${(value) => prefs.set({ motion: value ? 'calm' : 'auto' })} />
    <${Switch} label="Todas as fases abertas" on=${all.all} onChange=${(value) => progress.set({ all: value })} />
    ${!ui.run && html`<button type="button" class="link wipe" onClick=${wipe}>${sure ? 'Apagar mesmo? Clique de novo para confirmar' : 'Apagar o progresso das fases'}</button>`}
    <${Keys} />`;
}

function FirstPanel({ app }) {
  const skip = () => {
    prefs.set((p) => ({ ...p, seen: { ...p.seen, asked: true } }));
    app.play();
  };
  return html`
    <h2>Já jogou campo minado?</h2>
    <div class="stack">
      <button data-first type="button" class="play" onClick=${skip}>Já</button>
      <button type="button" class="link" onClick=${() => app.learn('basics')}>Ainda não</button>
    </div>`;
}

// ---- controles ----
function Sounds() {
  const { sound, music, volume } = useStore(prefs);
  return html`
    <div class="sounds">
      <${Switch} label="Efeitos" on=${sound} onChange=${(value) => prefs.set({ sound: value })} />
      <${Switch} label="Música e ambiente" on=${music} onChange=${(value) => prefs.set({ music: value })} />
      <label class="range"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value=${volume} disabled=${!sound && !music} style=${{ '--fill': `${volume * 100}%` }} onInput=${(e) => prefs.set({ volume: Number(e.target.value) })} /></label>
    </div>`;
}

function Switch({ label, note, on, onChange }) {
  return html`
    <button type="button" class="switch" role="switch" aria-checked=${on} onClick=${() => onChange(!on)}>
      <span>${label}${note && html`<small>${note}</small>`}</span><i aria-hidden="true" />
    </button>`;
}
