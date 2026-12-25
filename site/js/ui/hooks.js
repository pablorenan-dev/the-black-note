// Ganchos pequenos usados por várias partes da interface.
import { React, useEffect, useRef, useState } from './html.js';

export const useStore = (store) => React.useSyncExternalStore(store.subscribe, store.get);

// Segundos inteiros do cronômetro: só quem usa este gancho é redesenhado.
export const useSeconds = (clock, read = clock.elapsed) => React.useSyncExternalStore(clock.subscribe, () => Math.ceil(read() - 0.999));

export function useMedia(query) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

// Leva o foco para dentro de um painel que abre e o devolve ao fechar.
export function useFocusTrap() {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    const before = document.activeElement;
    (box.querySelector('[data-first]') ?? box).focus({ preventScroll: true });
    const keep = (event) => {
      if (event.key !== 'Tab') return;
      const items = [...box.querySelectorAll('button:not(:disabled), input, a[href]')].filter((e) => e.offsetParent !== null);
      if (!items.length) return;
      const [first, last] = [items[0], items.at(-1)];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === box)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    box.addEventListener('keydown', keep);
    return () => {
      box.removeEventListener('keydown', keep);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);
  return ref;
}
