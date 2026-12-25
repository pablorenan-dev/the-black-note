// Se algo quebrar na interface, a pessoa vê um aviso e um jeito de seguir.
import { React, html } from './html.js';

export class Safety extends React.Component {
  constructor(props) {
    super(props);
    this.state = { broken: false };
  }

  static getDerivedStateFromError() {
    return { broken: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.broken) return this.props.children;
    return html`<section class="slab panel"><h2>A cena travou</h2><p class="line">O caso em andamento foi guardado.</p><button type="button" class="play" onClick=${() => location.reload()}>Recarregar</button></section>`;
  }
}
