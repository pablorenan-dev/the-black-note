// Animações por tempo, guardadas numa lista só e avançadas uma vez por quadro.
export const ease = {
  linear: (t) => t,
  out: (t) => 1 - (1 - t) ** 3,
  in: (t) => t ** 3,
  inOut: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  back: (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
  slam: (t) => (t < 0.72 ? (t / 0.72) ** 3 : 1 + Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.05),
};

export function createTweens() {
  const running = new Set();
  let calm = false; // movimento reduzido: tudo chega no fim na hora

  function run({ from = 0, to = 1, time = 0.3, delay = 0, curve = ease.out, step, done }) {
    const item = { from, to, time: calm ? 0 : time, wait: calm ? 0 : delay, age: 0, curve, step, done };
    if (item.time === 0 && item.wait === 0) {
      step(to);
      done?.();
      return { stop() {} };
    }
    if (delay === 0) step(from);
    running.add(item);
    return { stop: () => running.delete(item) };
  }

  function update(dt) {
    for (const item of running) {
      if (item.wait > 0) {
        item.wait -= dt;
        continue;
      }
      item.age += dt;
      const t = item.time ? Math.min(1, item.age / item.time) : 1;
      item.step(item.from + (item.to - item.from) * item.curve(t));
      if (t === 1) {
        running.delete(item);
        item.done?.();
      }
    }
  }

  return { run, update, clear: () => running.clear(), setCalm: (value) => { calm = value; }, isCalm: () => calm };
}

// Aproximação exponencial, igual em qualquer taxa de quadros.
export const approach = (value, target, speed, dt) => target + (value - target) * Math.exp(-speed * dt);
