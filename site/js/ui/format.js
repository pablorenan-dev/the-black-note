// Números escritos como gente lê.
export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = String(whole % 60).padStart(2, '0');
  if (minutes < 60) return `${minutes}:${rest}`;
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${rest}`;
}

export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// "1 em 3.204", "1 em 1,4 milhão". Só conta a sorte que já é difícil de acreditar.
export function chanceOf(odds) {
  const one = Math.round(1 / odds);
  if (one < 10) return null;
  return `1 em ${one.toLocaleString('pt-BR', one < 1e6 ? undefined : { notation: 'compact', compactDisplay: 'long', maximumFractionDigits: 1 })}`;
}
