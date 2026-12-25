// Progresso da campanha: maçãs, tempos, fases abertas e os fios guardados.
import { STAGES } from './stages.js';

export const EMPTY = { stages: {}, last: STAGES[0].id, all: false, strands: 0, threads: 0 };

// ---- fios ----
// Cada prova aceita é um fio fino. Três se torcem num fio extra, que a Átropos
// corta no lugar do seu. Os finos esperam se já houver extras demais guardados.
export const STRANDS = 3;
export const SPOOL = 3;

const twist = (p) => (p.strands >= STRANDS && p.threads < SPOOL ? { ...p, strands: 0, threads: p.threads + 1 } : p);
export const earnStrand = (p) => twist({ ...p, strands: Math.min(STRANDS, p.strands + 1) });
export const loseStrand = (p) => ({ ...p, strands: Math.max(0, p.strands - 1) });
export const cutThread = (p) => twist({ ...p, threads: Math.max(0, p.threads - 1) });

export const resultOf = (progress, id) => progress.stages[id] ?? null;

// Cada fase abre a seguinte. "all" libera tudo de uma vez, nas opções.
export function isOpen(progress, id) {
  const at = STAGES.findIndex((stage) => stage.id === id);
  return at <= 0 || progress.all || Boolean(progress.stages[STAGES[at - 1].id]) || Boolean(progress.stages[id]);
}

// Nos duelos guarda também a maior sequência e a maior virada ({ you, her }).
const steeper = (a, b) => (!a || (b && b.her - b.you > a.her - a.you) ? b : a);

export function record(progress, id, { apples, seconds, hits, turn }) {
  const old = progress.stages[id];
  const merged = {
    apples: apples.map((got, k) => got || Boolean(old?.apples[k])),
    seconds: old ? Math.min(old.seconds, seconds) : seconds,
    wins: (old?.wins ?? 0) + 1,
    ...(hits && { hits: Math.max(hits, old?.hits ?? 0) }),
    ...((turn || old?.turn) && { turn: steeper(old?.turn, turn) }),
  };
  return { ...progress, last: id, stages: { ...progress.stages, [id]: merged } };
}

// Ela já perdeu um duelo ganho? A máscara guarda a marca.
export const hasTurned = (progress) => Object.values(progress.stages).some(({ turn }) => turn);

export const countApples = (progress) => Object.values(progress.stages).reduce((sum, { apples }) => sum + apples.filter(Boolean).length, 0);
export const TOTAL_APPLES = STAGES.length * 3;

// A fase que o botão principal oferece: a primeira ainda não resolvida.
export const upNext = (progress) => STAGES.find((stage) => isOpen(progress, stage.id) && !progress.stages[stage.id])?.id ?? progress.last;
