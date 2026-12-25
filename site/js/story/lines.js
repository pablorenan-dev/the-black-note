// Falas soltas, fora da conversa de cada fase. Regra da casa: ninguém descreve o
// que está na tela, dá conselho nem explica regra. Só humor, mania e mistério.
export const VOICES = { teo: 'Teo', atropos: 'Átropos' };

export const LINES = {
  free: [
    ['teo', 'Hoje não tem caso. Só a mesa.'],
    ['atropos', 'Eu também gosto de jogar por jogar.'],
    ['atropos', 'Ouvi dizer que você joga isso dormindo.'],
  ],
  resume: [
    ['atropos', 'Guardei o seu lugar.'],
    ['atropos', 'Seu café esfriou. Não fui eu.'],
  ],
  retry: [
    ['teo', 'Mais um café.'],
    ['atropos', 'Eu não me canso. É quase um defeito.'],
    ['teo', 'De novo.'],
  ],
  guess: [
    ['atropos', 'Coragem é o nome que dão depois.'],
    ['atropos', 'Você apertou a caneta com mais força agora.'],
    ['atropos', 'Eu também fecho os olhos, às vezes.'],
    ['atropos', 'Gosto quando você não me explica.'],
  ],
  forced: [
    ['atropos', 'Moeda no ar. Eu adoro esse barulho.'],
    ['teo', 'Alguém tinha que ir primeiro.'],
    ['atropos', 'Nem eu sabia.'],
  ],
  // a terceira prova: um fio extra se completa
  thread: [
    ['atropos', 'Você sorri quando acerta. Sabia?'],
    ['atropos', 'Tem gente que reza. Você conta.'],
    ['teo', 'Café nenhum faz isso.'],
  ],
  // ela aponta o furo de uma prova. A primeira fala também abre a aula
  doubt: [
    ['atropos', 'E por que não assim?'],
    ['atropos', 'E se fosse assim?'],
    ['atropos', 'E o que impede isto?'],
  ],
  // respondida, achou outro
  again: [
    ['atropos', 'Ou assim.'],
    ['atropos', 'E assim?'],
    ['atropos', 'Então eu passo por aqui.'],
  ],
  // largou a pergunta e voltou com outra prova furada
  stuck: [
    ['atropos', 'Eu já tinha perguntado.'],
    ['atropos', 'Você não me respondeu.'],
    ['atropos', 'De novo por aqui?'],
  ],
  // o fio extra foi embora no lugar do seu
  spared: [
    ['atropos', 'Eu jurava que era o seu.'],
    ['atropos', 'Você anda bem amarrado.'],
    ['teo', 'Ainda estou aqui.'],
  ],
  // casa que não vale prova
  easy: [
    ['teo', 'Essa até o corvo vê.'],
    ['teo', 'Não gasto tinta com essa.'],
    ['teo', 'Essa confessa sozinha.'],
  ],
  told: [
    ['teo', 'Essa quem viu foi ele.'],
    ['teo', 'Ele que assine, então.'],
  ],
  idle: [
    ['atropos', 'Quer uma maçã?'],
    ['atropos', 'Pode pensar. Eu espero desde antes do relógio.'],
    ['atropos', 'Contei as suas canetas. Falta uma.'],
    ['teo', 'Não estou dormindo.'],
  ],
  lost: [
    ['atropos', 'Era um fio bonito.'],
    ['atropos', 'Não doeu. Pelo menos em mim.'],
    ['atropos', 'Guardo todos numa caixa de costura.'],
    ['atropos', 'Volte quando quiser. Eu sempre volto.'],
    ['atropos', 'Você escreve bem. Pena a caneta.'],
  ],
  // ---- duelo ----
  duelHit: [
    ['atropos', 'Hm.'],
    ['atropos', 'Eu ia pegar essa.'],
    ['atropos', 'Você olhou para ela faz tempo.'],
  ],
  duelMiss: [
    ['atropos', 'Que número bonito.'],
    ['atropos', 'Eu anoto, não se preocupe.'],
    ['atropos', 'Obrigada.'],
  ],
  duelHers: [
    ['atropos', 'Com licença.'],
    ['atropos', 'Esta combina com as minhas penas.'],
    ['atropos', 'Ploc.'],
  ],
  duelSlip: [
    ['atropos', 'Acontece até comigo. Não conte.'],
    ['atropos', 'Queria só ver o que tinha aí.'],
  ],
  // a paciência dela, degrau por degrau
  rage1: [
    ['atropos', 'Fio comprido é o que eu mais gosto de cortar.'],
    ['atropos', 'Sorte de principiante.'],
    ['atropos', 'Aproveite.'],
  ],
  rage2: [
    ['atropos', 'Corvo, de que lado você está?'],
    ['atropos', 'Quem está soprando para você?'],
    ['atropos', 'Eu contei essas peças. Duas vezes.'],
  ],
  rage3: [
    ['atropos', 'Tire isso de mim.'],
    ['atropos', 'Esse fio é meu.'],
    ['atropos', 'Não se atreva.'],
  ],
  rage4: [
    ['atropos', 'Erre!'],
    ['atropos', 'Chega!'],
    ['atropos', 'Largue!'],
    ['atropos', 'Quando eu me soltar...'],
  ],
  // acertou no escuro
  luck: [
    ['atropos', 'Isso foi chute.'],
    ['teo', 'Não me pergunte como.'],
    ['teo', 'Fechei os olhos.'],
    ['atropos', 'Você nem olhou para essa.'],
  ],
  // a sequência acabou
  duelBroke: [
    ['atropos', 'Até que enfim.'],
    ['atropos', 'Ah. Aí está você.'],
    ['atropos', 'Respire. Eu também vou.'],
    ['atropos', 'Tesoura nova. Faz toda a diferença.'],
  ],
  // empatou um duelo que já era dela
  duelEven: [
    ['atropos', 'Isso não estava escrito.'],
    ['atropos', 'Eu já tinha ganhado essa.'],
  ],
  // e virou: na mesa, e depois no resultado de quem já conhecia a história
  duelLost: [
    ['atropos', 'Eu tinha {her}.'],
  ],
  duelTurned: [
    ['atropos', 'Ninguém volta de {you} a {her}.'],
    ['atropos', 'Conte isso para alguém. Ninguém vai acreditar.'],
    ['atropos', 'Guarde esse fio. Eu venho buscar.'],
  ],
};

// O que ele rabisca no caderno, conforme o que acontece.
export const NOTES = {
  opening: ['três horas', 'janela, sempre', 'quem mais tem a chave?'],
  proof: ['{sum}'],
  idea: ['espera', 'e se', 'aqui tem coisa'],
  miss: ['não fecha', 'de novo'],
  guess: ['sorte', 'não repetir'],
};
