// Ritmo: escolhe a resolução do desenho para o jogo ficar fluido no aparelho.
// Só faz conta com a duração dos quadros; quem desenha é o mundo.
const SLOW = 1 / 38;
const FAST = 1 / 57;
// O último degrau mantém a resolução e refaz as sombras com menos frequência.
const LADDER = [
  { ratio: 1 }, { ratio: 0.82 }, { ratio: 0.67 }, { ratio: 0.55 }, { ratio: 0.55, lazy: true },
];

export function createPace() {
  let level = 0;
  let limit = SLOW; // acima disto vale a pena descer
  let first = null; // onde estava quando começou a descer
  let hold = 0; // medidas até poder subir de novo
  let patience = 4;
  let times = [];
  let spent = 0;

  // Mediana de uns 45 quadros: um engasgo ou uma troca de aba não contam.
  function tick(seconds) {
    times.push(seconds);
    spent += Math.min(seconds, 1);
    if (times.length < 45 && (spent < 2.5 || times.length < 7)) return false;
    const middle = times.sort((a, b) => a - b)[times.length >> 1];
    times = [];
    spent = 0;
    const before = LADDER[level].ratio;
    decide(middle);
    return LADDER[level].ratio !== before;
  }

  function decide(time) {
    if (hold > 0) hold--;
    if (time > limit) {
      first ??= { level, time };
      if (level < LADDER.length - 1) {
        level++;
        hold = patience;
        patience = Math.min(patience * 2, 256);
        return;
      }
      // Fim da escada. Se não ajudou, o limite é outro (a economia de energia
      // do navegador trava em 30 quadros): volta à imagem nítida e fica nela.
      if (time > first.time * 0.9) level = first.level;
      limit = time * 1.4;
    } else if (time < FAST) {
      limit = SLOW;
      if (level > 0 && hold === 0) level--;
    }
    first = null;
  }

  return { tick, ratio: () => LADDER[level].ratio, lazy: () => Boolean(LADDER[level].lazy) };
}
