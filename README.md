# Zugzwang

Zugzwang é um app web para estudar xadrez no seu próprio navegador. Você aprende aberturas e defesas, joga contra o Stockfish e revisa suas partidas para encontrar os erros que mais se repetem.

Não há servidor nem conta. Os dados ficam no `localStorage` do navegador, e o motor (Stockfish 19, versão WASM *lite* single-thread) roda num Web Worker.

## Funcionalidades

- **Início**: painel com o progresso nas aberturas, o resumo das revisões e as partidas recentes.
- **Aberturas** (`/aberturas`): estudo de linhas de abertura e defesa, com revisão espaçada.
- **Táticas** (`/taticas`): 722 problemas do banco público do Lichess (CC0), de 800 a 2200 de rating, em 23 temas.
  - Os temas aparecem em português: garfo, cravada, espeto, ataque descoberto, mates em 1, 2 e 3, e outros.
  - Filtros por tema e por dificuldade (automática, fácil, média ou difícil).
  - Botões de dica e de ver solução. Um rating próprio sobe e desce conforme os acertos, com sequência de acertos e aproveitamento por tema.
- **Jogar** (`/jogar`): partidas contra o Stockfish em 8 níveis, de iniciante ao máximo.
  - Você escolhe a cor (brancas, pretas ou aleatória).
  - Dá para voltar lance e desistir.
  - O app detecta xeque-mate, afogamento e empates.
  - Toda partida terminada é salva e pode ser revisada.
- **Análise** (`/analise`): tabuleiro livre com o Stockfish.
  - Barra de avaliação e as 3 melhores linhas (MultiPV), com setas e notação SAN.
  - Mostra a profundidade da busca.
  - Lista de lances com navegação pelas setas ← → do teclado.
  - Dá para girar o tabuleiro e carregar FEN ou PGN.
  - Aceita os parâmetros `?fen=` e `?pgn=` na URL.
- **Revisão** (`/revisao`): importação de partidas (Lichess, Chess.com ou PGN) e análise lance a lance com o Stockfish, incluindo precisão e erros.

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

Os arquivos do motor (`stockfish-19-lite-single.js` e `.wasm`, cerca de 1,9 MB) são copiados de `node_modules/stockfish` para `public/engine/` pelo script `scripts/copy-engine.mjs`, que roda sozinho no `install`, no `dev` e no `build`. A pasta fica fora do git. O build *single-thread* dispensa os cabeçalhos COOP/COEP, então funciona em qualquer hospedagem estática.

## Stack

Vite, React 19 e TypeScript (strict), react-router-dom, [chess.js](https://github.com/jhlywa/chess.js) para regras, PGN e FEN, [react-chessboard](https://github.com/Clariity/react-chessboard) v5, [stockfish](https://www.npmjs.com/package/stockfish) (WASM), Tailwind CSS v4 e Vitest.

## Estrutura

```
src/
  components/   Board, EvalBar, AppShell e componentes de UI
  engine/       wrapper UCI do Stockfish (Web Worker), tipos, winPercent
  lib/          storage (localStorage), partidas salvas, utilitários de xadrez
  features/
    home/       painel inicial
    analysis/   tabuleiro de análise
    play/       jogar contra o Stockfish
    tactics/    treino de táticas (problemas do Lichess)
    openings/   treino de aberturas
    review/     importação e revisão de partidas
```

## Licença

O motor Stockfish é distribuído sob a GPLv3 (veja `node_modules/stockfish/Copying.txt`).
