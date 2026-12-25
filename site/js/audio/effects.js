// Efeitos: peça de madeira, carimbo, tinta, tesoura, corvo e afins.
const vary = (value, amount = 0.1) => value * (1 + (Math.random() - 0.5) * 2 * amount);

function envelope({ ctx, effects }, at, peak, attack, length) {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  gain.connect(effects);
  return gain;
}

// sopro de ruído filtrado: papel, respingo, ar
function hiss(kit, { delay = 0, from, to = from, q = 0.9, type = 'bandpass', peak, attack = 0.005, length }) {
  const { ctx } = kit;
  const at = ctx.currentTime + delay;
  const source = ctx.createBufferSource();
  source.buffer = kit.noise;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(vary(from), at);
  filter.frequency.exponentialRampToValueAtTime(vary(to), at + length);
  source.connect(filter).connect(envelope(kit, at, peak, attack, length));
  source.start(at, Math.random() * 1.6);
  source.stop(at + length + 0.05);
}

function tone(kit, { delay = 0, from, to = from, wave = 'sine', peak, attack = 0.004, length }) {
  const { ctx } = kit;
  const at = ctx.currentTime + delay;
  const source = ctx.createOscillator();
  source.type = wave;
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + length);
  source.connect(envelope(kit, at, peak, attack, length));
  source.start(at);
  source.stop(at + length + 0.05);
}

const bell = (kit, from, delay, peak, length) => {
  tone(kit, { from, delay, peak, length });
  tone(kit, { from: from * 2.76, delay, peak: peak * 0.24, length: length * 0.4 });
};

// estalo de madeira laqueada
const wood = (kit, pitch, peak, delay = 0) => {
  tone(kit, { from: vary(pitch, 0.06), to: pitch * 0.62, wave: 'triangle', peak, delay, attack: 0.002, length: 0.06 });
  hiss(kit, { from: 2600, to: 1500, q: 1.2, peak: peak * 0.7, delay, attack: 0.002, length: 0.035 });
};

// mi menor, subindo: a mesma harmonia da música do duelo
const STRING = [164.8, 196, 220, 246.9, 293.7, 329.6, 392, 440, 493.9, 587.3, 659.3, 784];

export const SOUNDS = {
  tile: (k) => wood(k, 520, 0.62),
  sweep: (k) => { for (let i = 0; i < 9; i++) wood(k, 470 + i * 26, 0.34 * (1 - i * 0.07), i * 0.034 + Math.random() * 0.012); },
  pick: (k) => wood(k, 760, 0.27),
  // a tampa da caneta batendo duas vezes na mesa: ele percebeu alguma coisa
  idea: (k) => { wood(k, 1180, 0.3); wood(k, 1480, 0.36, 0.13); },
  dull: (k) => tone(k, { from: 130, to: 96, wave: 'triangle', peak: 0.3, length: 0.09 }),
  mark: (k) => {
    hiss(k, { from: 2300, to: 1300, q: 1.3, peak: 0.3, length: 0.06 });
    tone(k, { from: 210, to: 96, peak: 0.4, delay: 0.05, length: 0.1 });
  },
  unmark: (k) => hiss(k, { from: 1200, to: 2100, q: 0.8, peak: 0.42, attack: 0.02, length: 0.1 }),
  stamp: (k) => {
    tone(k, { from: 170, to: 52, peak: 0.46, delay: 0.16, length: 0.2 });
    hiss(k, { from: 1100, to: 260, type: 'lowpass', peak: 0.26, delay: 0.16, length: 0.09 });
  },
  stampStrong: (k) => {
    SOUNDS.stamp(k);
    bell(k, 587.3, 0.22, 0.09, 1.5);
    bell(k, 880, 0.3, 0.06, 1.7);
  },
  refuse: (k) => {
    tone(k, { from: 208, to: 156, wave: 'triangle', peak: 0.2, length: 0.13 });
    tone(k, { from: 165, to: 110, wave: 'triangle', peak: 0.22, delay: 0.14, length: 0.2 });
  },
  murmur: (k) => {
    tone(k, { from: 233, to: 207, wave: 'triangle', peak: 0.24, attack: 0.03, length: 0.34 });
    tone(k, { from: 247, to: 220, wave: 'triangle', peak: 0.18, attack: 0.05, delay: 0.04, length: 0.36 });
  },
  page: (k) => {
    hiss(k, { from: 700, to: 2600, q: 0.5, peak: 0.32, attack: 0.07, length: 0.24 });
    hiss(k, { from: 3000, to: 1400, q: 0.8, peak: 0.2, delay: 0.15, length: 0.12 });
  },
  card: (k) => {
    hiss(k, { from: 300, to: 3800, q: 0.6, peak: 0.24, attack: 0.18, length: 0.32 });
    tone(k, { from: 98, to: 41, peak: 0.42, delay: 0.26, length: 0.7 });
  },
  gaze: (k) => {
    hiss(k, { from: 300, to: 3600, q: 0.7, peak: 0.24, attack: 0.16, length: 0.3 });
    tone(k, { from: 110, to: 55, peak: 0.5, delay: 0.18, length: 0.8 });
    bell(k, 1174.7, 0.24, 0.05, 1.2);
  },
  splash: (k) => {
    tone(k, { from: 104, to: 28, peak: 0.75, length: 0.8 });
    hiss(k, { from: 1900, to: 150, type: 'lowpass', peak: 0.5, length: 0.85 });
    for (let i = 0; i < 9; i++) tone(k, { from: vary(420, 0.3), to: vary(980, 0.3), peak: 0.05, delay: 0.35 + i * 0.1 + Math.random() * 0.08, length: 0.06 });
  },
  snip: (k) => {
    hiss(k, { from: 3200, to: 6800, q: 2, peak: 0.12, attack: 0.18, delay: 0.1, length: 0.24 });
    hiss(k, { from: 6400, to: 5200, type: 'highpass', peak: 0.26, delay: 0.42, length: 0.05 });
    tone(k, { from: 2950, to: 2300, wave: 'square', peak: 0.03, delay: 0.42, length: 0.06 });
    bell(k, 2093, 0.43, 0.035, 0.9);
  },
  // ela belisca a peça com a ponta da tesoura
  snag: (k) => {
    hiss(k, { from: 5600, to: 4200, type: 'highpass', peak: 0.17, length: 0.045 });
    tone(k, { from: 2650, to: 2100, wave: 'square', peak: 0.022, length: 0.05 });
    wood(k, 300, 0.42, 0.03);
  },
  // o xis encaixa no placar
  land: (k) => {
    wood(k, 640, 0.3);
    tone(k, { from: 320, to: 240, peak: 0.14, length: 0.09 });
  },
  // um número não aceita o arranjo dela: duas batidas na mesa, e os xis se soltam
  release: (k) => {
    wood(k, 420, 0.3);
    wood(k, 520, 0.34, 0.13);
    hiss(k, { from: 1500, to: 5600, q: 0.8, peak: 0.2, attack: 0.08, delay: 0.42, length: 0.2 });
    tone(k, { from: 392, to: 587, wave: 'triangle', peak: 0.13, delay: 0.44, length: 0.18 });
  },
  // ---- a sequência no duelo ----
  // um fio a mais esticado nela: corda dedilhada, cada vez mais aguda
  pluck: (k, hits) => {
    const pitch = STRING[Math.min(hits - 2, STRING.length - 1)];
    hiss(k, { from: 900, to: 5200, q: 0.8, peak: 0.16, attack: 0.05, length: 0.12 });
    tone(k, { from: pitch * 1.03, to: pitch, wave: 'triangle', peak: 0.3, delay: 0.07, length: 0.75 });
    tone(k, { from: pitch * 2.02, to: pitch * 2, peak: 0.12, delay: 0.07, length: 0.4 });
    tone(k, { from: pitch / 2, wave: 'sawtooth', peak: 0.03, delay: 0.07, length: 0.22 });
  },
  // a tesoura estala no ar, impaciente
  clip: (k, anger = 0) => {
    hiss(k, { from: 6200, to: 5000, type: 'highpass', peak: 0.05 + anger * 0.07, length: 0.04 });
    tone(k, { from: 2800, to: 2300, wave: 'square', peak: 0.008 + anger * 0.012, length: 0.045 });
  },
  crack: (k) => {
    for (const [delay, peak] of [[0, 0.32], [0.05, 0.2], [0.14, 0.26]]) hiss(k, { from: 5200, to: 2600, type: 'highpass', peak, delay, length: 0.03 });
    bell(k, 3140, 0.02, 0.05, 0.3);
    wood(k, 980, 0.2, 0.14);
  },
  slam: (k, force = 3) => {
    const hard = force >= 4 ? 1 : 0.75;
    tone(k, { from: 96, to: 34, peak: 0.8 * hard, length: 0.42 });
    hiss(k, { from: 1300, to: 130, type: 'lowpass', peak: 0.5 * hard, length: 0.3 });
    for (let i = 0; i < 7; i++) wood(k, 430 + i * 40, 0.16 * hard, 0.05 + i * 0.026 + Math.random() * 0.02);
  },
  // o grito que rasga a costura
  shriek: (k) => {
    hiss(k, { from: 900, to: 3400, q: 7, peak: 0.42, attack: 0.09, length: 0.4 });
    hiss(k, { from: 3300, to: 1100, q: 6, peak: 0.36, attack: 0.05, delay: 0.3, length: 0.6 });
    for (const detune of [1, 1.06, 1.41]) tone(k, { from: 340 * detune, to: 920 * detune, wave: 'sawtooth', peak: 0.05, attack: 0.08, length: 0.75 });
    tone(k, { from: 82, to: 41, peak: 0.4, delay: 0.05, length: 0.8 });
  },
  // todos os fios soltos de uma vez
  tatter: (k) => {
    SOUNDS.snag(k);
    hiss(k, { from: 5200, to: 480, q: 0.6, peak: 0.34, attack: 0.02, delay: 0.03, length: 0.5 });
    [523, 440, 349, 262].forEach((pitch, i) => tone(k, { from: pitch, to: pitch * 0.55, wave: 'triangle', peak: 0.09, delay: 0.03 + i * 0.05, length: 0.3 }));
  },
  // o ponteiro da torre anda uma casa: tique, taque
  hand: (k, beat) => {
    wood(k, beat === 1 ? 1320 : 940, 0.42);
    bell(k, beat === 1 ? 1760 : 1318.5, 0.01, 0.045, 0.5);
  },
  // interruptor da luminária: a vez mudou
  lamp: (k) => {
    hiss(k, { from: 3400, to: 1900, q: 2.2, peak: 0.24, attack: 0.002, length: 0.03 });
    tone(k, { from: 190, to: 120, wave: 'triangle', peak: 0.26, delay: 0.012, length: 0.07 });
    tone(k, { from: 98, peak: 0.05, attack: 0.05, delay: 0.05, length: 0.5 });
  },
  brake: (k) => {
    tone(k, { from: 1480, to: 820, wave: 'sawtooth', peak: 0.08, attack: 0.2, length: 1.3 });
    hiss(k, { from: 3800, to: 900, q: 3, peak: 0.28, attack: 0.25, length: 1.4 });
  },
  // grasnado: serra grave com a garganta fechando
  caw: (k) => {
    for (const [delay, pitch] of [[0, 520], [0.26, 480]]) {
      const { ctx } = k;
      const at = ctx.currentTime + delay;
      const source = ctx.createOscillator();
      source.type = 'sawtooth';
      source.frequency.setValueAtTime(vary(pitch * 0.8), at);
      source.frequency.linearRampToValueAtTime(vary(pitch), at + 0.05);
      source.frequency.linearRampToValueAtTime(pitch * 0.62, at + 0.2);
      const rasp = ctx.createOscillator();
      const depth = ctx.createGain();
      rasp.frequency.value = 74;
      depth.gain.value = 130;
      rasp.connect(depth).connect(source.frequency);
      const throat = ctx.createBiquadFilter();
      throat.type = 'bandpass';
      throat.frequency.setValueAtTime(1150, at);
      throat.frequency.linearRampToValueAtTime(1700, at + 0.07);
      throat.frequency.linearRampToValueAtTime(950, at + 0.2);
      throat.Q.value = 2.4;
      source.connect(throat).connect(envelope(k, at, 0.24, 0.02, 0.22));
      source.start(at);
      rasp.start(at);
      source.stop(at + 0.26);
      rasp.stop(at + 0.26);
    }
  },
  won: (k) => [[146.8, 0], [220, 0.14], [293.7, 0.28], [349.2, 0.44], [440, 0.62], [587.3, 0.86]].forEach(([f, d], i) => bell(k, f, d, 0.15 - i * 0.013, 2.8)),
};
