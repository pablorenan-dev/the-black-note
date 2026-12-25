// Nome de fase sem quebrar palavras com hífen no meio.
import { html } from './html.js';

export const Name = ({ text }) => text.split(' ').map((word, k) => html`${k ? ' ' : ''}<span key=${k} style=${{ whiteSpace: 'nowrap' }}>${word}</span>`);
