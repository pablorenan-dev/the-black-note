// A barra de baixo é a única área fixa durante o jogo: tempo e ameaças de um
// lado, a conversa ou a prova no meio, ferramentas do outro.
import { summarize } from '../engine/game.js';
import { VOICES } from '../story/lines.js';
import { formatTime } from './format.js';
import { html } from './html.js';
import { useMedia, useSeconds, useStore } from './hooks.js';
import { Close, Cross, Crow, Gesture, Pause, Strings } from './icons.js';
import { Sentence, Sign, useProven } from './Sentence.js';
import { Streak } from './Streak.js';
import { Flights, Side } from './Versus.js';
import { Yarn } from './Yarn.js';
import { PROOF_TIME } from '../campaign/stages.js';
import { isFacing } from '../store/session.js';
import { prefs } from '../store/settings.js';

export function Bar({ app, ui }) {
  const { run } = ui;
  const touch = useMedia('(pointer: coarse)');
  if (run.kind === 'lesson') return html`<${LessonBar} app=${app} run=${run} touch=${touch} />`;
  if (run.kind === 'duel') return html`<${DuelBar} app=${app} ui=${ui} />`;
  return html`<${CaseBar} app=${app} ui=${ui} touch=${touch} />`;
}

function CaseBar({ app, ui, touch }) {
  const { run } = ui;
  const { proof } = run.state;
  const proven = useProven(proof.result);
  const proving = proof.active || proven;
  return html`
    <footer class="bar" data-kind="case" data-proving=${proving} data-over=${Boolean(run.ended) || run.held}>
      <${Status} app=${app} run=${run} />
      <div class="middle">
        ${proving && html`<${Sentence} app=${app} state=${run.state} crowded=${run.crowded} />`}
        <${Speech} line=${ui.speech} />
        <${Spoken} proof=${proof} hint=${run.state.hint} held=${run.held} />
      </div>
      <div class="tools">
        <${CaseTools} app=${app} ui=${ui} touch=${touch} />
        <${PauseTool} app=${app} />
      </div>
    </footer>`;
}

const PauseTool = ({ app }) => html`<button type="button" class="tool pause" onClick=${() => app.pause()}><${Pause} /><span>Pausa</span></button>`;

const HintTool = ({ app, left, off }) => html`<button type="button" class="tool crow" disabled=${off || left < 1} onClick=${() => app.hint()} aria-label=${`Dica, restam ${left}`}><${Crow} /><span>Dica</span><b class="left">${left}</b></button>`;

// ---- duelo: um lado para cada um, acesa a metade de quem joga ----
function DuelBar({ app, ui }) {
  const { run } = ui;
  const { state, busy } = run;
  return html`
    <footer class="bar" data-kind="duel" data-over=${Boolean(run.ended)}>
      <${Side} who="you" name="Você" run=${run} />
      <div class="middle"><${Speech} line=${ui.speech} /><${Spoken} hint=${state.hint} streak=${run.streak} /></div>
      <${Side} who="her" name="Átropos" run=${run} />
      <div class="tools">
        <${HintTool} app=${app} left=${state.hints} off=${busy || state.turn !== 'you' || Boolean(state.hint)} />
        <${PauseTool} app=${app} />
      </div>
    </footer>
    <${Streak} run=${run} />
    <${Flights} list=${run.flights} />`;
}

const Speech = ({ line }) => html`<div class="speech" aria-live="polite">${line && html`<p key=${line.id ?? line.text}><span class="who">${VOICES[line.who]}</span>${line.text}</p>`}</div>`;

// Para quem usa leitor de tela: o que os fios, o carimbo e o corvo mostram.
const VERDICT = { proven: 'Prova aceita.', open: 'Não prova: a resposta contrária ainda cabe.', refuted: 'Não prova: esses números dizem o contrário.' };
const Spoken = ({ proof = null, hint, held, streak }) => html`<p class="sr" aria-live="polite">${
  held ? 'Era uma ameaça. Ela cortou um fio extra, e o caso continua.'
    : hint ? (hint.claim === 'safe' ? 'O corvo aponta uma casa segura.' : 'O corvo aponta uma ameaça.')
      : streak && !streak.cut ? `${streak.hits} seguidas.`
        : proof && isFacing(proof) ? 'Com esses números a resposta contrária ainda cabe. Falta o número que a impede.'
          : VERDICT[proof?.result?.outcome]}</p>`;

// ---- situação ----
function Status({ app, run }) {
  const { remaining } = summarize(run.state.game);
  return html`
    <div class="status">
      ${run.state.limit ? html`<${Countdown} app=${app} state=${run.state} />` : html`<${Clock} app=${app} />`}
      <p class="threats" data-over=${remaining < 0} aria-label=${`${remaining} ameaças sem marca`}><${Cross} /><b>${remaining}</b></p>
      ${run.yarn && html`<${Yarn} yarn=${run.yarn} flights=${run.flights} />`}
    </div>`;
}

const Clock = ({ app }) => html`<p class="time" aria-label="Tempo">${formatTime(useSeconds(app.clock))}</p>`;

function Countdown({ app, state }) {
  const left = useSeconds(app.clock, () => app.timeLeft() ?? 0);
  return html`<p class="time" data-low=${left <= 30} aria-label="Tempo que resta">${formatTime(left)}${state.bonus > 0 && html`<small key=${state.bonus}>+${PROOF_TIME}</small>`}</p>`;
}

// ---- ferramentas ----
function CaseTools({ app, ui, touch }) {
  const { state } = ui.run;
  const { seen } = useStore(prefs);
  const playing = state.game.status === 'playing';
  const { active } = state.proof;
  const pick = (hand) => () => app.setHand(hand);
  return html`
    ${touch && html`
      <div class="hands" role="group" aria-label="O que o toque faz">
        <button type="button" aria-pressed=${!active && ui.hand === 'open'} onClick=${pick('open')}>Virar</button>
        <button type="button" aria-pressed=${!active && ui.hand === 'mark'} onClick=${pick('mark')}>Marcar</button>
      </div>`}
    ${active && !seen.signed && html`<button type="button" class="tool ask" aria-label="Ver a aula de provas" onClick=${() => app.learn('proof')}>?</button>`}
    ${active && html`<${Sign} app=${app} proof=${state.proof} />`}
    <button type="button" class="tool prove" aria-pressed=${active} data-lit=${ui.run.lit && !active} disabled=${!active && !ui.run.lit} onClick=${() => app.proof('toggle')}><${Strings} /><span>Provar</span></button>
    ${!active && html`<${HintTool} app=${app} left=${state.hints} off=${!playing || Boolean(state.hint)} />`}`;
}

// ---- aula ----
function LessonBar({ app, run, touch }) {
  const { def, at, part, slip, ready, doubt, back } = run.lesson;
  const step = def.steps[at];
  const { proof } = run.state;
  const proven = useProven(proof.result);
  const following = def.id === 'basics';
  return html`
    <footer class="bar lesson" data-kind="lesson" data-over=${run.held}>
      <div class="lead"><div class="part"><p key=${part}>${part}</p><span aria-label=${`Passo ${at + 1} de ${def.steps.length}`}>${def.steps.map((_, k) => html`<i key=${k} data-on=${k < at} />`)}</span></div>
        ${run.yarn && html`<${Yarn} yarn=${run.yarn} flights=${run.flights} />`}</div>
      <div class="middle" key=${slip} data-slip=${slip > 0}>
        ${(proof.active || proven) && html`<${Sentence} app=${app} state=${run.state} call=${ready && step.call} crowded=${run.crowded} />`}
        ${step.gesture && ready && html`<p class="gesture" key=${at}><${Gesture} kind=${step.gesture} touch=${touch} />${step.caption}</p>`}
        <${Speech} line=${doubt} />
      </div>
      <div class="tools">
        ${proof.active && html`<${Sign} app=${app} proof=${proof} call=${ready && step.call === 'sign'} />`}
        ${step.call === 'proof' && html`<button type="button" class="tool prove" data-call=${ready} onClick=${() => app.proof('toggle')}><${Strings} /><span>Provar</span></button>`}
        ${step.end && ready && html`
          ${following && !back && html`<button type="button" class="link" onClick=${() => app.learn('proof')}>Como provar</button>`}
          <button type="button" class="play small" autofocus onClick=${() => app.leaveLesson('play')}>${back ? 'Voltar ao caso' : 'Jogar'}</button>`}
        <button type="button" class="tool pause" aria-label="Sair da aula" onClick=${() => app.leaveLesson()}><${Close} /></button>
      </div>
    </footer>`;
}
