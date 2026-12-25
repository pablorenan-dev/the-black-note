// Aulas opcionais, quase sem palavras: a mesa mostra, a pessoa faz. Cada passo
// espera uma ação só.
//   part     nome do trecho que começa aqui
//   at       casa com a moldura vermelha
//   gesture  'tap' ou 'mark': o desenho do mouse ou do dedo
//   reach    número cuja vizinhança fica piscando, com uma legenda curta
//   call     botão que pulsa: 'proof', 'threat', 'safe' ou 'sign'
//   solve    sem ajuda: vale qualquer escolha, até a prova desta casa ser aceita
//   wait     pausa antes de mostrar o passo (ms)
import { defineBoard } from '../engine/board.js';

const table = (id, rows, start, opened = []) => {
  const mines = Uint8Array.from(rows.join(''), (c) => (c === 'x' ? 1 : 0));
  defineBoard({ id, cols: rows[0].length, rows: rows.length, threats: mines.reduce((a, b) => a + b, 0) });
  return { id, mines, start, opened };
};

const open = (index) => ({ at: index, gesture: 'tap', do: { type: 'open', index } });
const mark = (index) => ({ at: index, gesture: 'mark', do: { type: 'mark', index } });
const pick = (index, extra) => ({ at: index, do: { type: 'proof', step: 'pick', index }, ...extra });
const claim = (value) => ({ call: value, do: { type: 'proof', step: 'claim', claim: value } });
const prove = { call: 'proof', do: { type: 'proof', step: 'toggle' } };
const sign = { call: 'sign', do: { type: 'proof', step: 'sign' } };

export const LESSONS = {
  basics: {
    id: 'basics', name: 'Como se joga', scene: 'office',
    board: table('aula-1', ['....x', '.....', '.....', 'x....', '.....'], 12),
    waits: true, // a primeira peça quem vira é a pessoa
    steps: [
      { part: 'Como se joga', ...open(12) },
      { at: 9, reach: 9, caption: '1 ameaça em volta', gesture: 'tap', do: { type: 'look', index: 9 } },
      mark(4),
      mark(15),
      open(20),
      { end: true },
    ],
  },
  proof: {
    id: 'proof', flag: 'signed', name: 'Como provar', scene: 'office',
    // na parede de cima, 1 2 1: a casa do meio só cai com os três números. A
    // primeira assinatura vai sem o último, ela mostra o furo, e é ele que o fecha.
    // Na parede de baixo, o mesmo desenho espelhado, para fazer sem ajuda. Entre as
    // duas, uma ameaça à vista de todos, para gastar o fio extra que a prova completa
    board: table('aula-2', ['x.x..x', '......', '......', '..x...', '......', '......', 'x..x.x'], 17, [12, 8, 14, 26, 32]),
    yarn: { strands: 2, threads: 0 },
    steps: [
      { part: 'Juntando números', ...prove },
      pick(1),
      claim('safe'),
      pick(6),
      pick(7),
      pick(9),
      sign,
      pick(8, { wait: 1900 }),
      sign,
      { part: 'O fio extra', wait: 2300, ...open(20) },
      { part: 'Sem ajuda', wait: 700, ...prove },
      { at: 40, solve: 40 },
      { end: true, wait: 1500 },
    ],
  },
};
