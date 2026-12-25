// A campanha: cinco lugares, cada um com uma regra própria, e um duelo no fim.
import { defineBoard } from '../engine/board.js';

const rect = (cols, rows) => ({ cols, rows });

// Desenha um formato a partir de uma função (coluna, linha centradas em zero).
const draw = (cols, rows, inside) => ({
  shape: Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (inside(c - (cols - 1) / 2, r - (rows - 1) / 2) ? '#' : '.')).join('')),
});

const SHAPES = {
  cups: { shape: ['.####.####', '##########', '##########', '##########', '##########', '##########', '.####.####', '..##...##.'] },
  keyhole: { shape: ['...#####...', '..#######..', '.#########.', '.#########.', '..#######..', '...#####...', '...#####...', '..#######..', '..#######..', '.#########.'] },
  antenna: draw(11, 11, (x, y) => Math.abs(x) <= 2 || Math.abs(y) <= 2),
  slash: draw(15, 9, (x, y) => Math.abs(x - y * 0.8) <= 5.2),
  coupling: { shape: ['######..######', '######..######', '##############', '##############', '######..######', '######..######'] },
  lastTrain: { shape: ['#####..#####..#####', '#####..#####..#####', '###################', '###################', '###################', '#####..#####..#####', '#####..#####..#####'] },
  frame: draw(12, 10, (x, y) => !(Math.abs(x) < 2 && Math.abs(y) < 2)),
  hollow: draw(11, 11, (x, y) => Math.hypot(x, y) > 1.8 && Math.abs(x) + Math.abs(y) < 9),
  clock: draw(11, 11, (x, y) => Math.hypot(x, y) < 5.4),
  gear: draw(13, 13, (x, y) => {
    const r = Math.hypot(x, y);
    const tooth = Math.cos(Math.atan2(y, x) * 8) > 0.2;
    return r > 1.9 && (r < 5.3 || (r < 6.7 && tooth));
  }),
  hourglass: draw(11, 13, (x, y) => Math.abs(x) <= Math.abs(y) * 0.78 + 1.2),
};

export const PROOF_TIME = 30; // segundos ganhos por prova no trem

const teo = (text) => ['teo', text];
const atropos = (text) => ['atropos', text];
const cases = (scene, name, rule, list) => ({ scene, name, rule, stages: list });

// rule: 'none', 'lantern' (só se lê perto do cursor), 'clock' (tempo contado),
// 'crow' (números levados), 'hands' (contagem em cruz). A quarta é um duelo.
// proofs: provas da terceira maçã. O sorteio garante que elas cabem no caso.
// talk: a conversa que corre durante a fase. Nos casos, começo, meio e fim; nos
// duelos, a abertura dela e o que ela diz se perder ou se ganhar.
export const CHAPTERS = [
  cases('office', 'Escritório', 'none', [
    { name: 'Luz acesa', ...rect(7, 7), threats: 6, proofs: 1,
      line: 'A luz do escritório passou a noite acesa. O dono não voltou para apagar.',
      talk: [teo('O vizinho ouviu alguém escrevendo até as três.'), atropos('E depois das três?'), teo('Depois ele dormiu.')] },
    { name: 'Duas xícaras', ...SHAPES.cups, threats: 11, proofs: 1,
      line: 'Duas xícaras na mesa, ainda mornas. Só uma pessoa morava ali.',
      talk: [teo('Sem açúcar, com casca de maçã. É como eu tomo.'), atropos('Muita gente toma assim.'), teo('Você é a primeira que eu ouço dizer isso.')] },
    { name: 'A chave errada', ...SHAPES.keyhole, threats: 13, proofs: 1,
      line: 'A porta foi trancada por dentro, com a chave de outra casa.',
      talk: [teo('A chave serviu no meu apartamento.'), atropos('Você empresta a sua para alguém?'), teo('Moro sozinho.')] },
    { name: 'Ela puxa a cadeira', ...rect(8, 8), threats: 13, duel: { depth: 1, attention: 0.3, whim: 2, most: 2, first: true, help: 1 },
      line: 'Átropos cansou de assistir.',
      talk: [atropos('Se eu ganhar, você me diz onde estava ontem às três.'), atropos('Tudo bem. Eu já sabia.'), atropos('Então. Onde você estava?')] },
  ]),
  cases('rooftop', 'Telhado', 'lantern', [
    { name: 'Sete guarda-chuvas', ...rect(9, 9), threats: 11, proofs: 1,
      line: 'Sete guarda-chuvas abertos na chuva. Ninguém embaixo deles.',
      talk: [teo('Seis são da mesma loja. O sétimo tem as minhas iniciais.'), atropos('T. B. pode ser tanta coisa.'), teo('Perdi esse guarda-chuva no ano passado.')] },
    { name: 'Antena', ...SHAPES.antenna, threats: 14, proofs: 1,
      line: 'O rádio transmitiu a noite toda numa língua que ninguém conhece.',
      talk: [teo('De trás para a frente, dá para entender.'), atropos('E o que ele diz?'), teo('Endereços. O meu é o último.')] },
    { name: 'Linha cortada', ...SHAPES.slash, threats: 17, proofs: 2,
      line: 'O telefone tocou depois que cortaram o fio.',
      talk: [teo('A moça atendeu. Uma voz educada, com pressa.'), atropos('Gente educada não liga às três.'), teo('Perguntou se eu já tinha chegado.')] },
    { name: 'Para-raios', ...rect(9, 9), threats: 17, duel: { depth: 1, attention: 0.85, most: 3 },
      line: 'Ela escolheu a noite. Trouxe guarda-chuva para uma pessoa.',
      talk: [atropos('Fique embaixo dele. Eu não encolho.'), atropos('Leve o guarda-chuva. É seu mesmo.'), atropos('O guarda-chuva fica comigo. De novo.')] },
  ]),
  cases('train', 'Trem noturno', 'clock', [
    { name: 'Vagão 3', ...rect(14, 6), threats: 13, proofs: 1, limit: 200,
      line: 'O bilhete era para o vagão 3. O trem só tem dois.',
      talk: [teo('Está picotado. Alguém fez a viagem.'), atropos('Janela ou corredor?'), teo('Janela. Eu sempre peço janela.')] },
    { name: 'Engate', ...SHAPES.coupling, threats: 12, proofs: 1, limit: 200,
      line: 'Alguém soltou o último vagão sem parar o trem.',
      talk: [teo('Acharam o vagão vazio, com a luz acesa.'), atropos('Que desperdício.'), teo('No banco, um caderno em branco. A capa tem a minha letra.')] },
    { name: 'Última estação', ...SHAPES.lastTrain, threats: 19, proofs: 2, limit: 330,
      line: 'A última estação não está no mapa. O maquinista também não.',
      talk: [teo('A placa está quebrada. Só sobrou “BRE”.'), atropos('Quer comprar uma vogal?'), teo('Já tenho. É o meu sobrenome.')] },
    { name: 'Sem parada', ...rect(11, 8), threats: 19, duel: { depth: 2, attention: 0.75, most: 4 },
      line: 'Não há onde descer. Ela trouxe lanche.',
      talk: [atropos('Desta vez eu fico com a janela.'), atropos('Próxima parada, a sua.'), atropos('Durma. Eu aviso quando chegar.')] },
  ]),
  cases('library', 'Biblioteca', 'crow', [
    { name: 'A estante vazia', ...rect(10, 9), threats: 13, proofs: 1, stolen: 4,
      line: 'Falta um livro. O catálogo jura que ele nunca existiu.',
      talk: [teo('O vão na estante tem a largura do meu caderno.'), atropos('Cadernos são todos iguais.'), teo('Este entra sem folga.')] },
    { name: 'Ex-líbris', ...SHAPES.frame, threats: 16, proofs: 2, stolen: 6,
      line: 'O mesmo nome na primeira página de todos os livros. A letra muda.',
      talk: [teo('Uma letra de criança, uma de velho. Todas parecidas.'), atropos('Uma família?'), teo('Uma pessoa.')] },
    { name: 'Colecionador de silêncios', ...rect(14, 10), threats: 23, proofs: 2, stolen: 9,
      line: 'Ele gravava salas vazias. Numa das fitas, alguém responde.',
      talk: [teo('No fundo da fita dá para ouvir uma tesoura.'), atropos('Eu estava costurando.'), teo('Então você estava lá.')] },
    { name: 'Multa por atraso', ...SHAPES.hollow, threats: 21, duel: { depth: 2, attention: 0.9, most: 4 },
      line: 'Ela veio cobrar o que você leu.',
      talk: [atropos('Fale baixo. Tem gente dormindo nestes livros.'), atropos('Perdoo a multa. O livro você devolve.'), atropos('São três noites de multa. Eu aceito em horas.')] },
  ]),
  cases('tower', 'Torre do relógio', 'hands', [
    { name: 'Meia-noite', ...SHAPES.clock, threats: 17, proofs: 1,
      line: 'O relógio bateu treze vezes. A cidade inteira contou doze.',
      talk: [teo('Por que só eu ouvi a última?'), atropos('Porque foi você que pagou por ela.'), teo('Com o quê?')] },
    { name: 'Engrenagem', ...SHAPES.gear, threats: 20, proofs: 2,
      line: 'Uma peça sobrou depois do conserto. É a única que gira.',
      talk: [teo('O relojoeiro disse que fui eu que trouxe a peça.'), atropos('Embrulhada em papel de caderno.'), teo('Eu não me lembro disso.')] },
    { name: 'A hora que falta', ...SHAPES.hourglass, threats: 18, proofs: 2, stolen: 3,
      line: 'Entre as três e as quatro, ninguém na torre se lembra de nada.',
      talk: [atropos('Você me pediu para guardar essa hora.'), teo('E eu disse por quê?'), atropos('Disse. Depois pediu para esquecer isso também.')] },
    { name: 'O último fio', ...SHAPES.clock, threats: 25, duel: { depth: 3, attention: 0.95, most: 5 },
      line: 'Ela trouxe a tesoura e o seu fio. Um dos dois volta para casa.',
      talk: [atropos('Se você ganhar, eu conto. Se perder, também.'), [null, 'A luz do escritório ficou acesa.'], atropos('Sente. Ainda são três e dez.')] },
  ]),
];

export const STAGES = CHAPTERS.flatMap((chapter, c) => chapter.stages.map((stage, s) => {
  const id = `${c + 1}-${s + 1}`;
  const rule = stage.duel ? 'duel' : chapter.rule;
  const board = defineBoard({ id, ...stage, reach: rule === 'hands' ? 'cross' : 'ring' });
  return { ...stage, id, chapter: c, order: s, scene: chapter.scene, place: chapter.name, rule, cells: board.cells.length };
}));

export const stageById = (id) => STAGES.find((stage) => stage.id === id);
export const nextStage = (id) => {
  const at = STAGES.findIndex((stage) => stage.id === id);
  return at < 0 ? null : STAGES[at + 1] ?? null;
};

// Duelo de treino, em "Aprender": curto, com o corvo por perto e fora da campanha.
defineBoard({ id: 'treino', ...rect(6, 6), threats: 7 });
export const PRACTICE = {
  id: 'treino', name: 'Como duelar', place: 'Aula', scene: 'void', rule: 'duel', practice: true, threats: 7, cells: 36,
  duel: { depth: 1, attention: 0.2, whim: 2, most: 1, first: true, help: 2 },
};

// Duelo: quantas ameaças vencem, e por quanto de vantagem vêm as outras maçãs.
export const majorityOf = ({ threats }) => Math.floor(threats / 2) + 1;
export const leadsOf = (stage) => [3, Math.ceil(majorityOf(stage) * 0.6)];
