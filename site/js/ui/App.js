// Interface inteira: uma tela por vez, sempre por cima do mundo 3D.
import { html } from './html.js';
import { useStore } from './hooks.js';
import { Bar } from './Bar.js';
import { Card } from './Card.js';
import { Panel } from './Panels.js';
import { Result } from './Result.js';
import { Title } from './Title.js';

export function App({ app }) {
  const ui = useStore(app.ui);
  const { run } = ui;
  return html`
    ${ui.screen === 'title' && html`<${Title} app=${app} ui=${ui} />`}
    ${run && html`
      <${Bar} app=${app} ui=${ui} />
      ${ui.card && html`<${Card} card=${ui.card} />`}
      ${run.ended && !ui.panel && html`<${Result} app=${app} run=${run} />`}`}
    ${ui.panel && html`<${Panel} key=${ui.panel} app=${app} ui=${ui} />`}`;
}
