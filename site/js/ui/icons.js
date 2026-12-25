// Ícones do jogo, desenhados num quadro de 24.
import { html } from './html.js';

const icon = (body, box = '0 0 24 24') => ({ className = '' }) => html`<svg class=${`icon ${className}`} viewBox=${box} aria-hidden="true" focusable="false">${body}</svg>`;

const APPLE = 'M12 7.4c-1.6-1.6-4.2-2-6-.7C3.7 8.3 3.4 11.7 4.5 15c1.1 3.2 3.1 6 5.2 6 .9 0 1.4-.5 2.3-.5s1.4.5 2.3.5c2.1 0 4.1-2.8 5.2-6 1.1-3.3.8-6.7-1.5-8.3-1.8-1.3-4.4-.9-6 .7z';

export const Apple = ({ on = true }) => html`<svg class=${`icon apple ${on ? 'on' : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d=${APPLE} /><path class="leaf" d="M12.3 6.3c0-2.3 1.1-4 3.4-4.9 0 2.4-1.2 4.2-3.4 4.9z" />
  ${on && html`<path class="shine" d="M6.2 12.9c-.3-2.2.3-3.9 1.7-4.6" />`}
</svg>`;

export const CROSS = 'M4.6 2.3C9.8 6.7 15.8 12.5 21.8 19.2l-3 2.5C13.2 15.2 7.6 9.5 2 4.9zM21.2 2 5 21.6 2.3 19C7.6 13.7 13 7.4 17.9.9z';
export const Cross = icon(html`<path d=${CROSS} />`);

export const Shears = icon(html`<g><path d="M1 3.2 16.5 9.3l1.2 2.5-2.7.3zM1 18.8l15.5-6.1 1.2-2.5-2.7-.3z" /><circle class="ring" cx="23.3" cy="6" r="3.3" /><circle class="ring" cx="23.3" cy="16" r="3.3" /><path class="ring" d="m16.5 10.5 4-2.6M16.5 11.5l4 2.6" /></g>`, '0 0 28 22');

export const Crow = icon(html`<path d="M1.5 9.6 7.3 8c.8-2.3 2.9-3.5 5.2-3.1 2.3.4 3.5 2 4 4 .6 2.3 2.3 4 6 8.7l-4.9-1c-1.2 1-2.6 1.5-4.1 1.6l.3 3h2.1v1.2h-3.4l-.4-4.2-1.5-.3-1.6 3.3h1.7v1.2H7.2l2.3-5c-2.1-1.2-3-3.5-2.7-6.4z" />`);

export const Pause = icon(html`<path d="M6 4h4.2v16H6zM13.8 4H18v16h-4.2z" />`);
export const Close = icon(html`<path d="m5.6 4.2 14.2 14.2-1.4 1.4L4.2 5.6zM18.4 4.2l1.4 1.4L5.6 19.8l-1.4-1.4z" />`);
export const Lock = icon(html`<path d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5v10h-13V10zm2 0h6V7.5a3 3 0 0 0-6 0z" />`);

export const Strings = () => html`<svg class="icon strings" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 18 13 7.5M20 19l-7-11.5" /><path d="M9.5 3h7v7h-7z" /><circle cx="4" cy="18.5" r="2.3" /><circle cx="20" cy="19" r="2.3" /></svg>`;

// O gesto pedido na aula: botão do mouse, ou dedo que toca e dedo que segura.
export function Gesture({ kind, touch }) {
  if (touch) {
    return html`<svg class=${`gesture-icon finger ${kind}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <circle class="ring" cx="19" cy="15" r="11" pathLength="1" />
      <path d="M16 15a3.2 3.2 0 0 1 6.4 0v11l9.6 2.2c2.6.6 4 2.8 3.5 5.3L34 42H20.5L11.8 32c-1.7-2 .9-4.8 3.2-3.1l1 .8z" />
    </svg>`;
  }
  return html`<svg class=${`gesture-icon mouse ${kind}`} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path class="body" d="M10 20C10 10.5 16 5 24 5s14 5.5 14 15v9c0 8.5-6 14-14 14s-14-5.5-14-14z" />
    <path class="left" d="M12 19.5C12 12 16.5 7 23 7v12.5z" /><path class="right" d="M36 19.5C36 12 31.5 7 25 7v12.5z" />
  </svg>`;
}

// Silhueta de um tabuleiro: um quadradinho por casa.
export function Shape({ board, className = '' }) {
  const side = Math.max(board.cols, board.rows);
  const x0 = (side - board.cols) / 2;
  const y0 = (side - board.rows) / 2;
  const path = board.cells.map((i) => `M${x0 + (i % board.cols) + 0.09} ${y0 + Math.floor(i / board.cols) + 0.09}h.82v.82h-.82z`).join('');
  return html`<svg class=${`shape ${className}`} viewBox=${`0 0 ${side} ${side}`} aria-hidden="true" focusable="false"><path d=${path} /></svg>`;
}
