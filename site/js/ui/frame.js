// Quanto da tela a barra de baixo ocupa. O mundo 3D e o CSS usam a mesma conta.
export function marginsFor(width, height) {
  if (width / height < 1.05) return { top: 52, bottom: Math.round(Math.min(168, Math.max(154, height * 0.19))) };
  if (height < 520) return { top: 0, bottom: 66 };
  return { top: 0, bottom: 90 };
}

// Tempo, em milissegundos, do xis entre a casa e o placar do duelo.
export const FLIGHT = 560;
