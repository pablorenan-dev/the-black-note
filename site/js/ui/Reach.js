// Como um número conta na torre, sem palavras: no meio o número, em cruz as casas
// que ele vê. Cada ameaça que cai na cruz soma um.
import { html } from './html.js';
import { CROSS } from './icons.js';

const CELLS = Array.from({ length: 25 }, (_, k) => [k % 5, Math.floor(k / 5)]);
const FOUND = [[2, 0], [4, 2], [1, 2]]; // na ordem em que caem
const kindOf = ([x, y]) => (x === 2 && y === 2 ? 'me' : x === 2 || y === 2 ? 'seen' : '');

export const Reach = () => html`
  <svg class="reach" viewBox="-1 -1 52 52" role="img" aria-label="Aqui o número conta em cruz: duas casas para cada lado." focusable="false">
    ${CELLS.map((at) => html`<rect key=${at} class=${kindOf(at)} x=${at[0] * 10 + 0.5} y=${at[1] * 10 + 0.5} width="9" height="9" />`)}
    ${FOUND.map(([x, y], k) => html`<g key=${k} transform=${`translate(${x * 10 + 1.4} ${y * 10 + 1.4}) scale(.3)`}><path class="found" style=${{ '--k': k }} d=${CROSS} /></g>`)}
    <path class="around" d="M20 0H30V20H50V30H30V50H20V30H0V20H20Z" />
    ${FOUND.map((_, k) => html`<text key=${k} style=${{ '--k': k }} x="25" y="29.2">${k + 1}</text>`)}
  </svg>`;
