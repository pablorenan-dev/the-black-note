// Baixa um arquivo de texto avisando, aos poucos, quantos bytes chegaram.
const listeners = new Set();
export const onDownload = (fn) => listeners.add(fn);

export async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} não veio (${response.status})`);
  if (!response.body) return response.text();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    listeners.forEach((fn) => fn(value.length));
    text += decoder.decode(value, { stream: true });
  }
}
