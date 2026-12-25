// Cronômetro da partida. Vive fora do React para o tabuleiro não ser
// redesenhado a cada segundo: só quem mostra o tempo se inscreve nele.
export function createStopwatch(now = () => performance.now()) {
  let banked = 0;
  let since = null;
  let timer = null;
  const listeners = new Set();

  const elapsed = () => banked + (since === null ? 0 : (now() - since) / 1000);
  const notify = () => listeners.forEach((fn) => fn());

  return {
    elapsed,
    isRunning: () => since !== null,
    start() {
      if (since !== null) return;
      since = now();
      timer = setInterval(notify, 250);
      notify();
    },
    pause() {
      if (since === null) return;
      banked = elapsed();
      since = null;
      clearInterval(timer);
      notify();
    },
    reset(seconds = 0) {
      banked = seconds;
      if (since !== null) since = now();
      notify();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}
