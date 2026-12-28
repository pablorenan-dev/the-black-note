# The Black Note

*A Game of Deduction*

Campo minado em 3D com clima de anime de suspense, todo em preto, branco e vermelho. De um lado da mesa está Teo, um investigador que anota tudo no caderno. Do outro, Átropos, uma entidade de máscara e tesoura que corta o fio de quem erra.

![Menu do jogo, com Teo escrevendo no caderno e o corvo ao lado](docs/menu.png)

| Duelo contra Átropos | Uma virada |
| --- | --- |
| ![Seis acertos seguidos no chute, e Átropos perdendo a paciência](docs/duelo.png) | ![Resultado de um duelo virado de 2 a 9 para 10 a 9](docs/virada.png) |
| **Provar uma casa por lógica** | **Torre do relógio** |
| ![Três números sustentando que uma casa é segura](docs/prova.png) | ![Um número da torre contando as casas em cruz](docs/torre.png) |

## Como funciona

- **20 fases em 5 lugares, cada um com a sua regra.** No Escritório vale o campo minado de sempre. No Telhado só dá para ler os números perto do cursor. No Trem noturno o tempo é contado. Na Biblioteca o corvo leva alguns números embora. Na Torre do relógio o número conta em cruz, duas casas para cada lado.
- **Provar.** Escolha uma casa fechada, diga se ela é ameaça ou segura e aponte os números que sustentam isso. Se o raciocínio tem um furo, Átropos mostra qual é. Três provas viram um fio extra, que salva de um erro.
- **Duelos.** A quarta fase de cada lugar é contra Átropos. Quem acha uma ameaça joga de novo, e vence quem pegar a maioria. Acertos seguidos formam uma sequência. O que dava para saber ela aceita; o que foi no chute tira a paciência dela.
- **Sorteio conferido.** O jogo procura tabuleiros que dá para resolver inteiros por lógica, e as ameaças nunca mudam de lugar durante a partida.
- **Jogo livre** em 9×9, 16×16 e 30×16, com recordes, e três aulas opcionais.
- Funciona no computador e no celular, com mouse, toque ou só pelo teclado. Dá para desligar o som e reduzir o movimento.

## Controles

| Tecla | Ação |
| --- | --- |
| Clique | Virar a peça |
| Botão direito ou F | Marcar |
| Clique num número | Virar os vizinhos, se as marcas batem |
| D | Provar |
| A / S | Dizer "ameaça" ou "segura", na prova |
| W | Assinar a prova |
| H | Pedir dica |
| Roda do mouse | Aproximar |
| Setas e Enter | Jogar pelo teclado |
| P ou Esc | Pausar |

No celular, toque para virar e segure para marcar.

## Rodar localmente

Com [Node](https://nodejs.org) 20 ou mais novo, na raiz do repositório:

```bash
npm start
```

Depois abra [http://127.0.0.1:4174/site/](http://127.0.0.1:4174/site/) no navegador. Não precisa instalar nada antes: o jogo é estático e qualquer servidor serve, desde que aponte para `site/`. Abrir o `index.html` com dois cliques não funciona, porque o navegador bloqueia os módulos.

## Organização do código

Sem build: o que está em `site/` é o que roda.

| Pasta | O que tem |
| --- | --- |
| `site/js/engine/` | Regras puras: tabuleiro, sorteio, dedução por lógica e duelo |
| `site/js/campaign/` | As fases, as aulas e o progresso |
| `site/js/store/` | Estado da partida, preferências e o que fica salvo |
| `site/js/world/` | A cena em three.js: tabuleiro, personagens, cenários e câmera |
| `site/js/ui/` | Menus, barra e resultado, em React |
| `site/js/story/` | Falas e reações dos personagens |
| `site/js/audio/` | Músicas e sons, gerados na hora pelo navegador |
| `forge/` | Scripts em Python que geram os modelos 3D ([como usar](forge/README.md)) |
| `tests/` | Testes das regras e do jogo no navegador |
| `tools/` | Servidor local e o controle do navegador usado nos testes |

## Testes

```bash
npm install
npx playwright install chromium

npm test              # regras do jogo
npm run test:e2e      # o jogo aberto num navegador de verdade
npm run test:monkey   # mexe em tudo ao acaso e confere se nada fica incoerente
```

## Créditos

Feito com [three.js](https://threejs.org), [React](https://react.dev) e [htm](https://github.com/developit/htm), com as fontes Archivo, Grenze Gotisch e La Belle Aurore. A anatomia de partida dos personagens vem do [MakeHuman](https://github.com/makehumancommunity/makehuman). As licenças de tudo isso estão em [site/licenses.txt](site/licenses.txt). Os scripts de `forge/` usam a API do Blender e por isso estão sob a [GPL 3 ou posterior](forge/LICENSE).

A atmosfera é inspirada em Death Note. Personagens, cenários, textos, músicas e sons são originais.
