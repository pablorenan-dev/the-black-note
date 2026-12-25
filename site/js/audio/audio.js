// Som do jogo, todo sintetizado na hora: efeitos curtos, ambiente e música.
import { SOUNDS } from './effects.js';
import { createMusic } from './music.js';

let context = null;
let kit = null;
let music = null;
let wanted = { scene: 'office', heat: 0, level: 0 };
let options = { sound: true, music: true, volume: 0.6 };
let ducked = false;

function impulse(seconds, decay) {
  const length = Math.round(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** decay;
  }
  return buffer;
}

// Monta a mesa de som num contexto qualquer (o real ou um de teste).
export function buildKit(ctx) {
  context = ctx;
  const master = ctx.createGain();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -9;
  limiter.ratio.value = 6;
  master.connect(limiter).connect(ctx.destination);
  const reverb = ctx.createConvolver();
  reverb.buffer = impulse(3.2, 3.2);
  const wet = ctx.createGain();
  wet.gain.value = 0.5;
  reverb.connect(wet).connect(master);
  const effects = ctx.createGain();
  effects.connect(master);
  const score = ctx.createGain();
  score.connect(master);
  const send = ctx.createGain();
  send.gain.value = 0.28;
  effects.connect(send).connect(reverb);
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return { ctx, master, effects, score, reverb, noise };
}

function ready() {
  if (!options.sound && !options.music) return false;
  if (!context) {
    const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
    if (!Audio) return false;
    try {
      kit = buildKit(new Audio());
    } catch {
      context = null;
      return false;
    }
    music = createMusic(kit);
    apply();
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
  return true;
}

function apply() {
  if (!kit) return;
  const now = context.currentTime;
  kit.master.gain.setTargetAtTime(options.volume * 1.5, now, 0.05);
  kit.effects.gain.setTargetAtTime(options.sound ? 1 : 0, now, 0.05);
  kit.score.gain.setTargetAtTime(options.music ? (ducked ? 0.35 : 1) : 0, now, 0.4);
  if (options.music) music.start(wanted);
  else music.stop();
}

export const audio = {
  // Navegadores só liberam som depois de um gesto da pessoa.
  unlock: () => ready(),
  configure({ sound, music: withMusic, volume }) {
    options = { sound, music: withMusic, volume };
    if (kit) apply();
  },
  // value: o que o efeito precisa saber (a altura da nota, a força da batida)
  play(name, value) {
    if (!options.sound || !context || !ready()) return;
    SOUNDS[name]?.(kit, value);
  },
  scene(scene, heat) {
    wanted = { scene, heat, level: heat };
    music?.scene(wanted);
  },
  tension(level) {
    wanted = { ...wanted, level };
    music?.tension(level);
  },
  duck(on) {
    ducked = on;
    apply();
  },
  sleep(on) {
    if (!context) return;
    if (on) context.suspend().catch(() => {});
    else context.resume().catch(() => {});
  },
};
