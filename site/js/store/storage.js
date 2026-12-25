// Gravação local. Em alguns navegadores o localStorage não existe ou dispara
// erro: nesse caso tudo continua funcionando, só não sobrevive ao fechar.
const memory = new Map();

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
  } catch {
    // sem acesso: usa a cópia em memória
  }
  return memory.has(key) ? memory.get(key) : fallback;
}

export function save(key, value) {
  memory.set(key, value);
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // cheio ou bloqueado: fica só em memória
  }
}
