// A história de um duelo, contada pelas jogadas: quantas seguidas, quanta sorte
// elas pediam e de quão longe alguém voltou. Só lê o registro, não decide nada.

const NOTHING = { hits: 0, guesses: 0, odds: 1 };
const longer = (run, { odds }) => ({ hits: run.hits + 1, guesses: run.guesses + (odds < 1 ? 1 : 0), odds: run.odds * (odds ?? 1) });

// Todas as suas sequências, na ordem. A última pode ainda estar aberta. "guesses" são
// os acertos em casas que não dava para saber; "odds", a chance de todos eles juntos.
export function runsOf(log) {
  const runs = [NOTHING];
  for (const move of log) {
    if (move.by === 'you' && move.hit) runs.push(longer(runs.pop(), move));
    else if (runs.at(-1).hits) runs.push(NOTHING);
  }
  return runs;
}

export const currentRun = (log) => runsOf(log).at(-1);
export const longestRun = (log) => runsOf(log).reduce((a, b) => (b.hits > a.hits || (b.hits === a.hits && b.odds < a.odds) ? b : a));

// O placar depois de cada jogada, começando do zero a zero.
export function pathOf(log) {
  const path = [{ you: 0, her: 0 }];
  for (const { by, hit } of log) {
    const now = path.at(-1);
    path.push(hit ? { ...now, [by]: now[by] + 1 } : now);
  }
  return path;
}

// O pior momento: { at, you, her, gap }. gap é quanto faltava para alcançá-la.
export const worstOf = (log) => pathOf(log).reduce((worst, { you, her }, at) => (her - you >= worst.gap ? { at, you, her, gap: her - you } : worst), { at: 0, you: 0, her: 0, gap: 0 });

// Vantagem que conta para as maçãs: a do placar final ou a que foi desfeita.
export const leapOf = ({ log, score }) => Math.max(score.you - score.her, worstOf(log).gap);
