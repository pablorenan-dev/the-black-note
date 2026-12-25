// Traduz mouse, toque e teclado em jogadas. Nenhuma regra mora aqui.
import { OPEN } from './engine/game.js';
import { getBoard } from './engine/board.js';

const HOLD = 360; // ms de dedo parado para marcar
const SLIP = 9; // px que ainda contam como toque

export function bindInput(canvas, world, app) {
  const fingers = new Map();
  let press = null;
  let pinch = null;

  const spot = (event) => {
    const box = canvas.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  const inGame = () => app.ui.get().screen === 'game' && !app.ui.get().panel;
  const cellsOf = () => { const { state } = app.ui.get().run ?? {}; return state?.game?.cells ?? state?.cells; };

  function hover(x, y) {
    if (!inGame()) return void (canvas.style.cursor = '');
    const i = world.setHover(world.pick(x, y));
    canvas.style.cursor = i !== null && cellsOf()?.[i] !== OPEN ? 'pointer' : 'default';
    return i;
  }

  function release() {
    clearTimeout(press?.timer);
    press = null;
  }

  canvas.addEventListener('pointerdown', (event) => {
    app.skip();
    const [x, y] = spot(event);
    fingers.set(event.pointerId, [x, y]);
    if (event.pointerType !== 'mouse') canvas.setPointerCapture(event.pointerId);
    if (fingers.size === 2) {
      release();
      pinch = measure();
      return;
    }
    if (!inGame()) return;
    app.setCursor(null);
    if (event.pointerType === 'mouse' && event.button === 2) {
      const i = world.pick(x, y);
      if (i !== null) app.mark(i);
      return;
    }
    press = { id: event.pointerId, x, y, lastX: x, lastY: y, moved: false, button: event.button, timer: null };
    if (event.pointerType !== 'mouse') {
      hover(x, y);
      const mine = press;
      press.timer = setTimeout(() => {
        const i = world.pick(x, y);
        if (press !== mine || i === null) return;
        app.mark(i);
        navigator.vibrate?.(12);
        press = null;
      }, HOLD);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const [x, y] = spot(event);
    world.point(x, y, event.pointerType === 'mouse');
    if (fingers.has(event.pointerId)) fingers.set(event.pointerId, [x, y]);
    if (pinch && fingers.size === 2) return void spread();
    if (press?.id === event.pointerId) {
      if (!press.moved && Math.hypot(x - press.x, y - press.y) > SLIP) {
        press.moved = true;
        clearTimeout(press.timer);
      }
      if (press.moved && world.zoomed()) world.drag(((x - press.lastX) / canvas.clientWidth) * 2, (-(y - press.lastY) / canvas.clientHeight) * 2);
      press.lastX = x;
      press.lastY = y;
    }
    if (event.pointerType === 'mouse' && !press?.moved) hover(x, y);
  });

  canvas.addEventListener('pointerup', (event) => {
    fingers.delete(event.pointerId);
    if (fingers.size < 2) pinch = null;
    if (press?.id !== event.pointerId) return;
    const { x, y, moved } = press;
    release();
    if (moved || !inGame()) return;
    const i = world.pick(x, y);
    // o dedo já saiu: apaga o realce dele antes de a jogada acender o seu
    if (event.pointerType !== 'mouse') world.setHover(null);
    if (i === null) app.touchNothing();
    else if (event.pointerType === 'mouse') app.flip(i);
    else app.touch(i);
  });

  const cancel = (event) => { fingers.delete(event.pointerId); pinch = null; release(); };
  canvas.addEventListener('pointercancel', cancel);
  canvas.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse') { cancel(event); world.setHover(null); } });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());
  canvas.addEventListener('wheel', (event) => {
    if (!inGame()) return;
    event.preventDefault();
    const [x, y] = spot(event);
    world.magnify(Math.exp(-event.deltaY * 0.0016), ndc(x, y));
  }, { passive: false });

  const ndc = (x, y) => ({ x: (x / canvas.clientWidth) * 2 - 1, y: 1 - (y / canvas.clientHeight) * 2 });

  function measure() {
    const [a, b] = [...fingers.values()];
    return { span: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  }

  function spread() {
    const now = measure();
    world.magnify(now.span / Math.max(1, pinch.span), ndc(now.x, now.y));
    world.drag(((now.x - pinch.x) / canvas.clientWidth) * 2, (-(now.y - pinch.y) / canvas.clientHeight) * 2);
    pinch = now;
  }

  // ---- teclado ----
  const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

  addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { screen, panel, run, cursor } = app.ui.get();
    if (event.key === 'Escape') {
      event.preventDefault();
      return void app.back();
    }
    if (panel || /^(INPUT|TEXTAREA)$/.test(event.target.tagName)) return;
    const onButton = event.target.tagName === 'BUTTON';
    if (screen === 'title') {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); app.selectNext(event.key === 'ArrowLeft' ? -1 : 1); }
      return;
    }
    if (!run || run.ended) return;
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      const board = getBoard(run.stage.id);
      const start = board.cells[Math.floor(board.cells.length / 2)];
      return void moveTo(cursor === null ? start : world.step(cursor, ...arrow));
    }
    const at = cursor ?? world.hovered();
    const key = event.key.toLowerCase();
    if ((key === 'enter' || key === ' ') && !onButton && cursor !== null) { event.preventDefault(); return void app.flip(cursor); }
    if (key === 'f' && at !== null) app.mark(at);
    else if (key === 'd') app.proof('toggle');
    else if (key === 'h') app.hint();
    else if (key === 'a') app.answer('threat');
    else if (key === 's') app.answer('safe');
    else if (key === 'w') app.sign();
    else if (key === 'p') app.pause();
  });

  // Chegou no tabuleiro pelo Tab: mostra logo onde está o cursor.
  canvas.addEventListener('focus', () => {
    const { run, cursor } = app.ui.get();
    if (!run || run.ended || cursor !== null || !canvas.matches(':focus-visible')) return;
    const { cells } = getBoard(run.stage.id);
    moveTo(cells[Math.floor(cells.length / 2)]);
  });

  function moveTo(i) {
    app.skip();
    app.setCursor(i);
    world.setHover(i);
  }
}
