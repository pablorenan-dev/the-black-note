// Uma peça que sai do tabuleiro, faz um arco e pousa na barra, do tamanho de
// quem a espera lá ("to" é o seletor da vaga).
import { html, useLayoutEffect, useRef } from './html.js';
import { FLIGHT } from './frame.js';

export function Flight({ from, to, className, children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const slot = document.querySelector(to)?.getBoundingClientRect();
    if (!slot || !ref.current.animate) return;
    const { x, y } = from;
    const [tx, ty] = [slot.x + slot.width / 2, slot.y + slot.height / 2];
    const at = (px, py, scale, angle) => ({ transform: `translate(${px}px, ${py}px) scale(${scale * (slot.height / 24)}) rotate(${angle}deg)` });
    ref.current.animate([
      { ...at(x, y, 1.6, 0), easing: 'cubic-bezier(.2, .8, .4, 1)' },
      { ...at(x + (tx - x) * 0.12, y - 46, 2.6, -14), offset: 0.34, easing: 'cubic-bezier(.6, 0, .9, .5)' },
      at(tx, ty, 1, 0),
    ], { duration: FLIGHT, fill: 'both' });
  }, []);
  return html`<span ref=${ref} class=${`flight ${className}`} aria-hidden="true">${children}</span>`;
}
