// Trilha que se compõe enquanto toca: acordes longos, piano esparso, o ruído de
// cada lugar e um pulso que entra conforme a tensão sobe.
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

// Cada lugar tem sua harmonia (notas MIDI), andamento e textura.
const PLACES = {
  office: { beat: 0.92, chords: [[50, 57, 60, 65], [46, 53, 57, 62], [43, 50, 58, 65], [45, 52, 55, 61]], air: { type: 'lowpass', at: 900, gain: 0.02 }, tick: 0.012 },
  rooftop: { beat: 1.04, chords: [[52, 59, 62, 67], [48, 55, 59, 64], [45, 52, 60, 67], [47, 54, 57, 63]], air: { type: 'bandpass', at: 2300, gain: 0.05 } },
  train: { beat: 0.5, chords: [[45, 52, 55, 60], [41, 48, 52, 57], [38, 45, 53, 60], [40, 47, 50, 56]], air: { type: 'lowpass', at: 260, gain: 0.12 }, rails: true },
  library: { beat: 1.1, chords: [[48, 55, 58, 63], [44, 51, 55, 60], [41, 48, 56, 63], [43, 50, 53, 59]], air: { type: 'lowpass', at: 420, gain: 0.022 } },
  tower: { beat: 1, chords: [[47, 54, 57, 62], [43, 50, 54, 59], [40, 47, 55, 62], [42, 49, 52, 58]], air: { type: 'lowpass', at: 340, gain: 0.03 }, tick: 0.045 },
  void: { beat: 0.86, chords: [[40, 47, 52, 55], [40, 46, 52, 55], [41, 48, 53, 56], [40, 47, 51, 55]], air: { type: 'lowpass', at: 180, gain: 0.09 } },
};
const AHEAD = 0.6;
const BAR = 8; // tempos por acorde

export function createMusic(kit) {
  const { ctx, score, reverb, noise } = kit;
  let timer = null;
  let place = PLACES.office;
  let level = 0;
  let step = 0;
  let next = 0;
  let air = null;
  const dry = ctx.createGain();
  dry.gain.value = 0.8;
  dry.connect(score);
  const echo = ctx.createGain();
  echo.gain.value = 0.55;
  echo.connect(reverb);
  score.connect(echo);

  function voice({ at, note, peak, attack, hold, release, wave = 'triangle', cut = 1200, detune = 0 }) {
    const source = ctx.createOscillator();
    source.type = wave;
    source.frequency.value = hz(note);
    source.detune.value = detune;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cut;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + attack);
    gain.gain.setValueAtTime(peak, at + attack + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + release);
    source.connect(filter).connect(gain).connect(dry);
    source.start(at);
    source.stop(at + attack + hold + release + 0.1);
  }

  // piano abafado: fundamental, oitava e um sopro de quinta que somem rápido
  function key(at, note, force) {
    for (const [ratio, amount, length] of [[1, 1, 2.6], [2.002, 0.32, 1.5], [3.01, 0.1, 0.7]]) {
      const source = ctx.createOscillator();
      source.frequency.value = hz(note) * ratio;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(force * amount, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
      source.connect(gain).connect(dry);
      source.start(at);
      source.stop(at + length + 0.05);
    }
  }

  function knock(at, frequency, peak, length = 0.03) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = 3;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(dry);
    source.start(at, Math.random());
    source.stop(at + length + 0.02);
  }

  function beat(at) {
    const { chords, beat: tempo } = place;
    const chord = chords[Math.floor(step / BAR) % chords.length];
    const inBar = step % BAR;
    if (inBar === 0) {
      const length = tempo * BAR;
      chord.forEach((note, i) => voice({ at, note, peak: [0.05, 0.034, 0.028, 0.02][i], attack: length * 0.32, hold: length * 0.28, release: length * 0.62, cut: 620 + level * 180, detune: (i % 2 ? 1 : -1) * 4 }));
      voice({ at, note: chord[0] - 12, peak: 0.07, attack: 0.9, hold: length * 0.4, release: length * 0.5, wave: 'sine', cut: 300 });
    }
    // melodia esparsa, sempre com notas do acorde ou vizinhas
    const chance = (inBar % 2 === 0 ? 0.4 : 0.16) + level * 0.035;
    if (Math.random() < chance) {
      const pool = [...chord.slice(1), chord[1] + 12, chord[2] + 12, chord[3] + 12];
      const note = pool[Math.floor(Math.random() * pool.length)] + 12;
      key(at + Math.random() * 0.03, note, 0.028 + Math.random() * 0.03);
      if (Math.random() < 0.22) key(at + tempo * 0.5, note + (Math.random() < 0.5 ? -2 : 3), 0.02);
    }
    // pulso: entra na metade do caso e aperta no fim
    if (level >= 2) {
      const each = level >= 4 ? 4 : 2;
      for (let k = 0; k < each; k++) voice({ at: at + (tempo * k) / each, note: chord[0] - (k % 2 ? 0 : 12), peak: 0.05 + level * 0.008, attack: 0.008, hold: 0.02, release: 0.16, wave: 'sawtooth', cut: 240 + level * 90 });
    }
    if (level >= 3 && inBar % 2 === 0) for (const [d, p] of [[0, 0.2], [0.24, 0.13]]) voice({ at: at + d, note: 28, peak: p, attack: 0.012, hold: 0.02, release: 0.18, wave: 'sine', cut: 160 });
    if (place.tick) knock(at, step % 2 ? 2600 : 3200, place.tick);
    if (place.rails) {
      const run = step % 4;
      if (run < 2) { knock(at, 340, 0.11, 0.06); knock(at + 0.11, 300, 0.09, 0.06); }
    }
    step++;
  }

  function schedule() {
    if (ctx.state !== 'running') return;
    if (next < ctx.currentTime) next = ctx.currentTime + 0.05;
    while (next < ctx.currentTime + AHEAD) {
      beat(next);
      next += place.beat;
    }
  }

  // o ar do lugar: chuva, trilho, salão vazio
  function breathe() {
    const old = air;
    if (old) {
      old.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.5);
      setTimeout(() => old.source.stop(), 3000);
    }
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = place.air.type;
    filter.frequency.value = place.air.at;
    filter.Q.value = 0.5;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(place.air.gain, ctx.currentTime, 0.9);
    source.connect(filter).connect(gain).connect(score);
    source.start();
    air = { source, gain };
  }

  return {
    beat, // usado nos testes para ouvir sem relógio
    start(wanted) {
      if (timer) return;
      this.scene(wanted);
      next = ctx.currentTime + 0.2;
      timer = setInterval(schedule, 180);
      schedule();
    },
    stop() {
      clearInterval(timer);
      timer = null;
      if (air) { air.source.stop(); air = null; }
    },
    scene({ scene, level: to }) {
      const other = PLACES[scene] ?? PLACES.office;
      level = to;
      if (other === place && air) return;
      place = other;
      step = 0;
      breathe();
    },
    tension(to) { level = to; },
  };
}
