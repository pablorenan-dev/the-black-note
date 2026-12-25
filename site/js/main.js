// Entrada do jogo: carrega o mundo, liga a interface e os controles. Se a
// página for atualizada no meio de um caso, ele volta de onde estava.
import { createApp } from './app.js';
import { audio } from './audio/audio.js';
import { bindInput } from './input.js';
import { prefs } from './store/settings.js';
import { App } from './ui/App.js';
import { Safety } from './ui/Safety.js';
import { marginsFor } from './ui/frame.js';
import { ReactDOM, html } from './ui/html.js';
import { onDownload } from './world/download.js';

const WEIGHT = 3.4e6; // bytes dos modelos, para a barra de carregamento
const canvas = document.getElementById('palco');
const cover = document.getElementById('capa');

function fail(title, text) {
  cover.dataset.state = 'erro';
  cover.querySelector('.aviso').hidden = false;
  cover.querySelector('.aviso b').textContent = title;
  cover.querySelector('.aviso span').textContent = text;
}

function hasWebGL() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

async function start(restored) {
  if (!hasWebGL()) return fail('Este navegador está sem WebGL 2.', 'O jogo é em 3D e precisa dele. Ligue a aceleração de hardware nas configurações ou abra em outro navegador.');
  let got = 0;
  onDownload((bytes) => {
    got += bytes;
    cover.style.setProperty('--feito', Math.min(1, got / WEIGHT));
  });
  let world;
  try {
    const { createWorld } = await import('./world/world.js');
    await Promise.allSettled([document.fonts.load('900 40px Archivo'), document.fonts.load('30px "La Belle Aurore"'), document.fonts.load('900 40px "Grenze Gotisch"')]);
    world = await createWorld(canvas);
  } catch (error) {
    console.error(error);
    return fail('Não deu para montar a cena.', 'Pode ter sido a conexão. Recarregue a página para tentar de novo.');
  }

  const app = createApp(world);
  if (restored?.stage) app.restored(restored);
  globalThis.claude?.hot?.snapshot?.(() => app.packRun() ?? {});

  fitToScreen(world);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const settle = () => {
    const quiet = calm.matches || prefs.get().motion === 'calm';
    world.setCalm(quiet);
    document.documentElement.dataset.motion = quiet ? 'calm' : 'full';
  };
  calm.addEventListener('change', settle);
  prefs.subscribe(settle);
  settle();

  bindInput(canvas, world, app);
  const wake = () => audio.unlock();
  // no celular só o fim do toque conta como gesto para liberar o som
  for (const gesture of ['pointerdown', 'pointerup', 'keydown']) addEventListener(gesture, wake, { capture: true });

  app.goTitle();
  ReactDOM.createRoot(document.getElementById('jogo')).render(html`<${Safety}><${App} app=${app} /><//>`);
  world.advance(0.016);
  world.draw();
  world.start();
  cover.dataset.state = 'pronto';
  setTimeout(() => cover.remove(), 900);
  return undefined;
}

// A barra de baixo e a câmera precisam concordar sobre o espaço livre.
function fitToScreen(world) {
  let last = '';
  const fit = () => {
    const width = Math.max(1, document.documentElement.clientWidth);
    const height = Math.max(1, innerHeight);
    if (last === `${width}x${height}`) return;
    last = `${width}x${height}`;
    const margins = marginsFor(width, height);
    document.documentElement.style.setProperty('--bar', `${margins.bottom}px`);
    world.resize(width, height, margins);
  };
  fit();
  let waiting = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(waiting);
    waiting = requestAnimationFrame(fit);
  }).observe(document.documentElement);
}

const hot = globalThis.claude?.hot;
if (hot?.ready) hot.ready(start);
else start(hot?.data);
