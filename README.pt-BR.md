# Zugzwang

[English](README.md)

Zugzwang é um app web para estudar xadrez no seu próprio navegador. Você aprende aberturas e defesas, joga contra o Stockfish e revisa suas partidas para encontrar os erros que mais se repetem.

Não há servidor nem conta. Os dados ficam no `localStorage` do navegador, e o motor (Stockfish 19, versão WASM *lite* single-thread) roda num Web Worker.

A interface está disponível em português do Brasil e em inglês. Use a chave **PT | EN** para mudar o idioma: ela fica no pé da barra lateral no computador e na folha **Mais** no celular. Na primeira visita o app segue o idioma do navegador (qualquer idioma `pt*` abre em português, os outros em inglês) e depois lembra a sua escolha. Os lances aparecem em notação com figuras (♘f3, ♖d8#), que se lê igual nos dois idiomas.

Ao lado da chave de idioma fica a configuração de tema: **Sistema** (o padrão, segue o sistema operacional), **Claro** ou **Escuro**. O app lembra a sua escolha.

## Funcionalidades

- **Hoje** (`/`): painel com o progresso nas aberturas, o resumo das revisões e as partidas recentes.
  - **Seus dados**: exporte um backup de tudo o que o app salvou (arquivo JSON), restaure-o neste ou em outro navegador, ou exporte todas as suas partidas (Partidas e Jogar) em um único arquivo `.pgn`.
- **Aberturas** (`/openings`): 10 cursos com 77 linhas.
  - Com Brancas: Italiana, Espanhola, Gambito da Dama, Sistema Londres e um repertório 1.e4 contra todas as defesas.
  - Com Pretas: Siciliana Najdorf, Caro-Kann, Francesa, 1...e5 e Índia do Rei.
  - **Estudar**: percorre a árvore de lances com comentários; em cada ramificação do oponente você escolhe qual variante seguir.
  - **Treinar**: você joga o seu lado e o app joga o oponente. Antes de começar, você escolhe como o oponente vai responder: uma variante específica, algumas marcadas na árvore ou aleatório.
  - Lance fora do repertório: a peça volta, o app mostra o lance certo com a explicação e o Stockfish compara os dois.
  - Revisão espaçada por linha (Leitner) e fila "Para revisar hoje". Busca por nome ou código ECO.
- **Táticas** (`/tactics`): 722 problemas do banco público do Lichess (CC0), de 800 a 2200 de rating, em 23 temas.
  - Os temas aparecem no idioma escolhido: garfo, cravada, espeto, ataque descoberto, mates em 1, 2 e 3, e outros.
  - Filtros por tema e por dificuldade (automática, fácil, média ou difícil).
  - Botões de dica e de ver solução. Um rating próprio sobe e desce conforme os acertos, com sequência de acertos e aproveitamento por tema.
- **Jogar** (`/play`): partidas contra o Stockfish em 8 níveis, de iniciante ao máximo.
  - Você escolhe a cor (brancas, pretas ou aleatória).
  - Dá para voltar lance e desistir.
  - O app detecta xeque-mate, afogamento e empates.
  - Toda partida terminada é salva e pode ser revisada.
- **Análise** (`/analysis`): tabuleiro livre com o Stockfish.
  - Barra de avaliação e as 3 melhores linhas (MultiPV), com setas e notação SAN.
  - Mostra a profundidade da busca.
  - Lista de lances com navegação pelas setas ← → do teclado.
  - Dá para girar o tabuleiro e carregar FEN ou PGN.
  - Aceita os parâmetros `?fen=` e `?pgn=` na URL.
  - Cada lance que você joga recebe a mesma classificação da revisão (ícone na lista de lances e no tabuleiro) assim que o Stockfish analisa as duas posições até a profundidade 12. Lances teóricos e forçados aparecem na hora.
  - **Classificar lances** faz uma passada rápida (profundidade 12) por uma partida carregada, com progresso e cancelamento. **Revisar partida completa** salva a linha em Minhas partidas e abre a revisão.
  - Uma partida aberta pela revisão (**Abrir na análise**, `?pgn=…&game=<id>`) mostra as classes da revisão nos lances da partida, e as duas telas concordam. Os lances que você joga fora da partida são classificados no tabuleiro, e o painel do motor continua ao vivo e independente.
- **Partidas** (`/review`): importação de partidas (PGN, arquivo `.pgn`, ou usuário do Lichess ou do Chess.com) e análise lance a lance com o Stockfish.
  - A revisão usa de um a quatro workers conforme o aparelho. Em partidas longas, se houver capacidade, uma prévia permite explorar os lances enquanto o Stockfish termina a análise Normal, Profunda ou por tempo. Só a revisão concluída alimenta as estatísticas e os exercícios.
  - Use **Pausar** e **Retomar análise** para continuar no mesmo navegador com a mesma configuração. A opção **Equilibrada** (profundidade 12) fica entre **Rápida** (10) e **Normal** (14, padrão). Ao reanalisar, a revisão anterior continua disponível até a nova terminar.
  - Cada lance recebe uma classificação no estilo do chess.com: Teórico, Brilhante (sacrifício correto), Ótimo (o único lance bom), Melhor, Excelente, Bom, Imprecisão, Erro, Perdeu (não aproveitou a chance), Blunder ou Forçado. Os limites estão documentados em `src/features/review/moveClass.ts`. Quando o PGN traz o rating dos dois jogadores, a perda de chance de vitória é medida numa curva de jogadores daquele nível, com um `k` por lado: a curva vem da base aberta de partidas do lichess (CC0), e os ratings do chess.com são convertidos pela tabela da ChessGoals. Um piso por material faz com que um lance que entrega um peão ou mais seja no mínimo uma Imprecisão, e um que entrega uma peça ou mais, no mínimo um Erro, mas o piso nunca deixa um lance pior que a sua classe objetiva; lances que envolvem mate forçado são julgados na curva objetiva, porque a calibração não tem posições de mate. O Brilhante também vale para um sacrifício recuperado com um xeque ou com uma captura em outra casa, além do sacrifício correto de sempre. A precisão continua com a fórmula do lichess, na curva objetiva.
  - Ícones na lista de lances, no tabuleiro e no gráfico de avaliação, tabela-resumo por lado e legenda, além de precisão por lado, melhor linha e explicação. Revisões salvas por versões antigas ganham as novas classificações sem reanálise.
  - **Onde estou errando**: erros por fase do jogo, abertura, peça e padrão, evolução da precisão e as piores posições. Cada abertura leva ao curso correspondente, e os padrões recorrentes (peça pendurada, tática perdida, mate perdido ou permitido) levam a problemas de tática desse tema (`/tactics?theme=hangingPiece`). Também conta quantos erros sérios do adversário você puniu e que tipo mais deixa passar. Partidas contra o Stockfish ficam fora desses números.
  - **Treinar meus erros**: seus erros viram exercícios de "encontre o melhor lance", com revisão espaçada. Quando o seu erro deixou passar um erro do adversário, o exercício mostra o lance dele e pergunta o que esse lance deixou.

As páginas dos cursos ficam em `/openings/<curso>` (por exemplo `/openings/italian/study` e `/openings/italian/train`), e uma partida revisada em `/review/game/<id>`. Links de versões antigas, com caminhos em português (`/aberturas/italiana/treinar`, `/taticas`, `/revisao/partida/…`), continuam funcionando: eles redirecionam para as URLs atuais.

## Como rodar

Requisitos: Node.js 22 ou superior e [pnpm](https://pnpm.io).

```bash
pnpm install   # instala as dependências e copia o Stockfish para public/engine/
pnpm dev       # servidor de desenvolvimento em http://localhost:5173
```

Outros comandos:

```bash
pnpm build     # build de produção em dist/
pnpm preview   # serve o build de produção localmente
pnpm test      # testes (Vitest)
pnpm lint      # ESLint
```

Os problemas de táticas ficam em `src/features/tactics/puzzles.json`, que é gerado por `node scripts/build-puzzles.mjs`. O script lê o dump do Lichess por streaming e separa uma amostra equilibrada por tema e por faixa de rating, sem baixar o arquivo inteiro.

Os lances teóricos são consultados em `src/features/review/bookData.ts`, gerado por `node scripts/build-book.mjs` (passe uma pasta com `a.tsv` … `e.tsv` para não baixar). O script reproduz todas as linhas do conjunto `chess-openings` do Lichess e dos cursos do próprio app e guarda os hashes de 32 bits das posições alcançadas (cerca de 8.200 posições, 44 KB). O app carrega esse arquivo só quando precisa, num chunk separado.

A curva por rating fica em `src/features/review/ratingCurveData.ts`, a tabela que deixa a revisão julgar os lances pelo rating (uma inclinação `k` menor da chance de vitória para ratings mais baixos). Ela é gerada por `node scripts/build-rating-curve.mjs` só na máquina de quem desenvolve: o build nunca baixa nem processa dados. O script precisa de `curl` e `zstd`. Ele lê os primeiros 300 MB de cada um dos quatro últimos meses do lichess (CC0, https://database.lichess.org), fica com as partidas que têm `[%eval]` e `[%clk]` e ajusta uma curva suave por ritmo (bullet, blitz, rápida) por máxima verossimilhança; o método é a §7.2 de `docs/superpowers/specs/2026-12-16-classificacao-por-rating-design.md` e mora em `src/features/review/ratingCalibration.ts`. Só os coeficientes vão para o repositório, nunca as partidas. `node scripts/review-pgn.mjs <pgn> [--depth N] [--multipv N] [--positions arquivo.json] [--out arquivo.json] [--k fator]` é uma ferramenta de desenvolvimento que revisa um PGN com o pipeline do app e imprime o `k` de cada lado, uma tabela lance a lance, a contagem por classe e a precisão.

Argumentos: `--months AAAA-MM,…` (padrão: os quatro meses anteriores ao corrente), `--bytes 300000000` por mês, `--files a.pgn,b.pgn.zst` (arquivos locais no lugar do download), `--out` (padrão: o arquivo de dados), `--seed 20261216` e `--engine-check <n>` com `--engine-depth <d>` (desligado por padrão; a rodada oficial usa `300` e `12`), que avalia n partidas sem `[%eval]` com o Stockfish do app e compara o `k` dele com o das avaliações do lichess. Os downloads e o `calibration-log.txt` (ajuste por faixa com intervalo de bootstrap, `k` por mês, tabela de confiabilidade e a conferência do pipeline) ficam em `<tmpdir>/zugzwang-rating-curve/`, nunca no repositório.

Regerar a tabela exige subir `CLASSIFIER_VERSION` e `CLASSIFIER_VERSION_NO_BOOK` (`analyze.ts`) em 2: senão, as entradas do índice que já estão na versão atual não se refazem.

O script `scripts/capture-redesign.mjs` conduz um Chrome headless (defina `CHROME_BIN` se ele não estiver no lugar de costume) pelo build de produção. Ele salva capturas nos dois temas e confere layout, teclado e a região ao vivo. São três passos, em dois terminais:

```bash
mkdir -p /tmp/zz-shots && ZZ_CAPTURE_SEED=/tmp/zz-shots/seed.json pnpm vitest run redesignSeed  # dados de exemplo
pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort                         # deixe rodando
node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots                         # PNGs + report.json
```

Ele sai com código 1 quando alguma verificação falha e lista as falhas; os detalhes ficam em `report.json`.

Os arquivos do motor (`stockfish-19-lite-single.js` e `.wasm`, cerca de 1,9 MB) são copiados de `node_modules/stockfish` para `public/engine/` pelo script `scripts/copy-engine.mjs`, que roda sozinho no `install`, no `dev` e no `build`. A pasta fica fora do git. O build *single-thread* dispensa os cabeçalhos COOP/COEP, então funciona em qualquer hospedagem estática.

## Stack

Vite, React 19 e TypeScript (strict), react-router-dom, [chess.js](https://github.com/jhlywa/chess.js) para regras, PGN e FEN, [react-chessboard](https://github.com/Clariity/react-chessboard) v5, [stockfish](https://www.npmjs.com/package/stockfish) (WASM), Tailwind CSS v4 e Vitest.

## Estrutura

```
src/
  components/   Board, EvalBar, AppShell (com a chave PT | EN) e componentes de UI
  i18n/         i18n próprio e pequeno (pt-BR/en): idioma atual, defineMessages, formatadores
  engine/       wrapper UCI do Stockfish (Web Worker), tipos, winPercent
  lib/          storage (localStorage), partidas salvas, utilitários de xadrez
  features/     cada funcionalidade guarda seus textos no próprio messages.ts
    home/       painel inicial
    analysis/   tabuleiro de análise
    play/       jogar contra o Stockfish
    tactics/    treino de táticas (problemas do Lichess)
    openings/   treino de aberturas
    review/     importação e revisão de partidas
```

## Licença

O Zugzwang é software livre, licenciado sob a [GNU General Public License v3.0 ou posterior](LICENSE).

Os problemas de táticas vêm do [banco de problemas do Lichess](https://database.lichess.org/#puzzles), em domínio público (CC0).

O motor Stockfish é distribuído sob a GPLv3 (veja `node_modules/stockfish/Copying.txt`). O livro de aberturas usa o conjunto [Lichess chess-openings](https://github.com/lichess-org/chess-openings), em domínio público (CC0).
