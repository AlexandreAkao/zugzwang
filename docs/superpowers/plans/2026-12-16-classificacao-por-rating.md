# Classificação por rating: plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** As classes de Excelente a Blunder passam a ser medidas na chance de vitória de jogadores do rating e do ritmo da partida. A curva é calibrada fora do deploy, na base aberta do lichess. Entram também o piso por material, o Brilhante tático e treinos para Erros objetivos que entregam material.

**Architecture:** `ratingCurve.ts` lê `Site`, `TimeControl`, `WhiteElo` e `BlackElo` e dá um `k` por lado. Os coeficientes vêm de `ratingCurveData.ts`, gerado por `scripts/build-rating-curve.mjs` só na máquina do desenvolvedor. `judgeMove` devolve o julgamento objetivo de hoje e mais um julgamento na curva de quem jogou. `classifyMove` aplica três etapas: classes especiais na curva objetiva, faixa de perda na curva por rating e piso por material. A tabela começa vazia, e com ela o app se comporta como hoje. A tabela calibrada só entra depois da conferência com o usuário (Task 8).

**Tech Stack:** TypeScript estrito (`erasableSyntaxOnly`), React 19, Vite 8, Vitest, chess.js, pnpm. Só nos scripts: Node ≥ 22.18 (importa `.ts` direto, como `build-book.mjs`), Stockfish 19 `lite-single` do pacote `stockfish`, `curl` e `zstd` do sistema.

**Spec:** `docs/superpowers/specs/2026-12-16-classificacao-por-rating-design.md`. Os arquivos do diagnóstico ficam em `docs/superpowers/specs/2026-12-16-classificacao-por-rating/`.

## Decisões do plano

O dono revisa estas escolhas antes da execução. A spec deixou cada uma para quem constrói (§10) ou não falou dela.

1. **Escala do modelo.** `ln k = a + b·x + c·x²`, com `x = (r − 1500) / 1000`. É o modelo da §7.2 reparametrizado: com `r` cru, `r²` chega a 10⁷ e o ajuste fica mal condicionado.
2. **Tabela vazia até a Task 8.** `ratingCurveData.ts` nasce com os três ritmos em `null`, e `gameCurve` devolve a curva objetiva. Assim todo commit intermediário mantém as classes de hoje, e a linha "Classes ajustadas…" não aparece.
3. **Biblioteca da calibração em TypeScript** (`src/features/review/ratingCalibration.ts`), testada pelo Vitest e importada direto pelo script em Node. Por isso `ratingCurve.ts`, `ratingCurveData.ts`, `ratingConversion.ts` e `ratingCalibration.ts` importam valores só de arquivos com extensão `.ts` explícita. `K0` mora em `ratingCurve.ts`, e `classify.ts` passa a importá-lo de lá. Nenhum desses quatro arquivos importa valores de `classify.ts` nem de `types.ts`; `import type` pode, porque é apagado.
4. **Conversão da ChessGoals fora da tabela:** extrapolação linear nas duas pontas, pelas duas primeiras e pelas duas últimas linhas. A §7.3 só fala de abaixo de 500. Acima de 3000 o `k` já fica preso na borda da faixa válida.
5. **Xeque-mate na curva por rating vale 100/0** para o julgamento por rating e para o gráfico, e o empate terminal vale 50. Sem isso, com `k` = 0,5·`k₀`, o gráfico de uma partida que termina em mate pararia em 86%. Sem rating (`k === K0`), os números por rating são cópia exata dos objetivos, então nada muda.
6. **Gráfico:** a nova série `GameReview.graphWins` usa a curva da média. `whiteWins` continua objetivo e é o que a precisão usa. Antes de a revisão ficar pronta, o gráfico já usa a curva calculada dos cabeçalhos.
7. **Explicações:** `explainReasons` recebe a classe final, salvo nas especiais. Book continua `'book'`. Brilhante, Ótimo, Perdeu e Forçado continuam recebendo a classe objetiva, como hoje.
8. **Treinos mostram a perda por rating ao lado da classe.** `MistakeRecord` e `Puzzle` ganham `ratedWinLoss`, e o "−N% de chance" do treino resolvido usa esse número. A correção da tentativa continua objetiva (§3). Sem isso, o treino mostraria "Imprecisão" ao lado de "−12%", o que é o anti-objetivo da §4.
9. **Quadro de análise:** a curva segue `line.headers`. Lances jogados em cima de uma partida aberta da revisão mantêm a curva dela, porque os jogadores são os mesmos. Linha sem cabeçalhos (FEN ou tabuleiro novo) usa a curva objetiva.
10. **Validação do motor:** profundidade 12, 300 partidas.
11. **Recalibrar no futuro exige subir `CLASSIFIER_VERSION` e `CLASSIFIER_VERSION_NO_BOOK` em 2.** Senão, as entradas do índice já na versão atual não se refazem. Isso fica escrito no cabeçalho do arquivo gerado e no README.
12. **Cache dos downloads** fica em `os.tmpdir()/zugzwang-rating-curve/`, nunca dentro do repositório.
13. **Testes que mudarem com a tabela calibrada (Task 8).** Se o teste trata da classe por rating, a expectativa é atualizada. Se trata de outra coisa e só mudou porque o PGN dele tem rating, o arquivo de teste faz `vi.mock` de `ratingCurveData.ts` com a tabela vazia. A lista vai para o relatório e para o PR.

## Global Constraints

- Site estático na Vercel free: "O build da Vercel baixar ou processar dados" é anti-objetivo. `pnpm build` não muda. A calibração roda só no computador do desenvolvedor.
- "Dados brutos do lichess no git" é anti-objetivo. Só `ratingCurveData.ts` (coeficientes) vai para o repositório.
- Fixture sem nomes: "só ratings, site, ritmo e lances". Nenhum nome de jogador nem link em arquivo novo.
- Limites da faixa fixados: "menos de 2, menos de 5, a partir de 5, a partir de 10 e a partir de 15". `THRESHOLDS` não muda.
- Parâmetros da calibração fixados (§7.2). Mudar qualquer um exige o usuário:
  - partidas com `[%eval]` e `[%clk]`, `WhiteElo` e `BlackElo` numéricos com no máximo 150 de diferença, `Termination` diferente de `Abandoned` e `Rules infraction`;
  - posições do 10º meio-lance em diante, só em centipawns, limitadas a ±1000;
  - só posições em que os dois relógios têm pelo menos 25% do tempo-base;
  - alvo é o resultado das Brancas (1, ½, 0);
  - ritmo pela regra base + 40 × incremento: abaixo de 179 s bullet, abaixo de 479 s blitz, senão rápida; correspondência fora;
  - modelo suave por ritmo ajustado por máxima verossimilhança com alvo fracionário, com reta se a parábola não for crescente na faixa válida;
  - faixa válida: faixas de 100 pontos com pelo menos 1.000 partidas; fora dela, `k` preso na borda;
  - bullet com curva própria só se a faixa válida cobrir de 1000 a 2000, senão usa a de blitz;
  - os quatro meses mais recentes, ~300 MB compactados de cada;
  - bootstrap por partida com B = 200.
- "Não se ajusta nada à mão para bater a partida." Se uma expectativa do fixture falhar, a tarefa para e relata. Não se mexe em constante.
- Continuam objetivos: a precisão (fórmula, pesos e série), a barra de avaliação, a escolha do melhor lance, `winBefore`/`winAfter`/`winLoss` dos registros, as piores posições dos Insights e a correção dos treinos ("aceita se perder até 5 de chance na curva objetiva").
- Ritmo e rating não são configuráveis pelo usuário.
- Sem dependências novas no `package.json`.
- Toda string de interface passa por `defineMessages`/`labels.ts`, em pt-BR e en. Chaves que ficarem sem uso são apagadas.
- **Gates** antes de cada commit: `pnpm lint && pnpm exec tsc -b && pnpm test`, com saída 0 e sem falhas.
- Mensagem de commit em inglês, terminando com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. `git add` só dos arquivos da tarefa, mais os consumidores que `tsc -b` exigir, nomeados no relatório. Nunca adicionar `public/sounds/walnut/`.

## Review Focus

1. **Treino com classe e perda de escalas diferentes:** o cartão do treino mostra a classe final, e o "−N%" ao lado precisa ser o da mesma curva. Testes nas Tasks 5 e 7.
2. **Partida que termina em mate, com a curva por rating:** a posição de mate vale 100/0 no gráfico e no lance que dá mate, e não 86%. Testes nas Tasks 3 e 5.
3. **Rating fora da tabela ou malformado:**
   - chess.com 100 ou 3300 dá `k` finito e dentro da faixa válida;
   - `"?"`, `""`, `"0"`, `"1500?"` ou um lado só dão a curva objetiva;
   - nunca chega `NaN` à interface.

   Teste na Task 1.
4. **Último lance da partida e lance que dá mate no piso por material:** com `replyPv` vazio, `materialLost` não lança erro e não aplica piso a lance quieto. O lance que dá mate continua Melhor. Teste na Task 4.
5. **Índice antigo nos treinos:** uma entrada com `classifier: 4`, sem `judged`, `materialLost` nem `ratedWinLoss`, monta os treinos pela regra antiga, sem erro, até ser refeita. Teste na Task 5.

## File Map

Caminhos a partir de `src/features/review/`, salvo onde indicado.

| Arquivos | Responsabilidade |
| --- | --- |
| `ratingCurve.ts`, `ratingCurveData.ts`, `ratingConversion.ts` (novos) | `K0`, ritmo, site, pool do chess.com, conversão da ChessGoals, `k` por lado |
| `ratingCalibration.ts` (novo), `scripts/build-rating-curve.mjs`, `scripts/lib/node-stockfish.mjs` (novos) | Leitura do PGN do lichess, filtros, ajuste, log, validação do motor, geração da tabela |
| `classify.ts` | Curva com `k`, julgamento por rating, mate 100/0 |
| `moveClass.ts` | Três etapas, piso por material, Perdeu pela classe final, Brilhante tático |
| `analyze.ts`, `types.ts`, `drills.ts` | Revisão com a curva da partida, campos novos, versões 6/5, seleção dos treinos |
| `src/features/analysis/classify.ts` | Quadro de análise com `k` por lado e classe anterior |
| `MoveDetails.tsx`, `GameReviewView.tsx`, `ReviewSummary.tsx`, `ui.tsx`, `DrillsView.tsx`, `labels.ts`, `messages.ts` | Interface |
| `__tests__/fixtures/rated-game.pgn`, `__tests__/fixtures/rated-game-d18.json` (cópias), `__tests__/ratedGame.test.ts` (novo) | Fixture da partida de referência |
| `scripts/review-pgn.mjs` (novo), `README.md`, `README.pt-BR.md` | Ferramenta de comparação e documentação |

---

### Task 1: Curva por rating de uma partida

**Files:**
- Create: `src/features/review/ratingCurve.ts`, `src/features/review/ratingCurveData.ts`, `src/features/review/ratingConversion.ts`
- Test: `src/features/review/__tests__/ratingCurve.test.ts`

**Interfaces:**
- Produces, em `ratingCurve.ts` (importa valores só com extensão `.ts`; decisão 3):
  ```ts
  export const K0 = 0.00368208;
  export type Speed = 'bullet' | 'blitz' | 'rapid';
  export type RatingSite = 'chesscom' | 'lichess';
  export interface SpeedCurve { a: number; b: number; c: number; rmin: number; rmax: number }
  export interface RatingCurveData {
    source: string;
    blitz: SpeedCurve | null;
    rapid: SpeedCurve | null;
    /** 'blitz' = bullet uses the blitz curve. */
    bullet: SpeedCurve | 'blitz' | null;
  }
  export interface GameCurve {
    white: number; black: number; average: number;   // slopes; average = k at the mean converted rating
    rated: boolean;
    site: RatingSite | null;
    ratings: { white: number; black: number } | null; // PGN ratings, for the summary line
  }
  export const OBJECTIVE_CURVE: GameCurve; // K0 everywhere, rated false, nulls
  export const EMPTY_CURVE_DATA: RatingCurveData; // the three speeds null
  export function lichessSpeed(timeControl: string | undefined): Speed | 'correspondence';
  export function chesscomPool(timeControl: string | undefined): Speed | 'correspondence';
  export function ratingSite(site: string | undefined): RatingSite | null;
  export function kForRating(rating: number, speed: Speed, data?: RatingCurveData): number | null;
  export function gameCurve(headers: Readonly<Record<string, string>>, data?: RatingCurveData): GameCurve;
  ```
- Produces, em `ratingConversion.ts`: `export function chesscomToLichess(rating: number, pool: Speed, speed: Speed): number`.
- Produces, em `ratingCurveData.ts`: `export const RATING_CURVE: RatingCurveData`, com `source: 'placeholder: run scripts/build-rating-curve.mjs'` e os três ritmos `null`. O tipo vem por `import type` de `./ratingCurve.ts`.

Regras:
- **`lichessSpeed`:** `base + 40 × inc` (`"180"` = 180 + 0). Abaixo de 179 é bullet, abaixo de 479 é blitz, senão rápida. `TimeControl` ausente vale blitz. `"-"` ou começando com `"1/"` é correspondência.
- **`chesscomPool`:** a mesma duração estimada, com os limites do chess.com: abaixo de 180 s bullet, abaixo de 600 s blitz, senão rápida. Antes de codificar, confirmar os limites na central de ajuda do chess.com. Se forem outros, usar os do chess.com e registrar a fonte no comentário e no relatório.
- **`ratingSite`:** contém `chess.com` (sem diferenciar maiúsculas) dá `'chesscom'`; contém `lichess.org` dá `'lichess'`; o resto dá `null`.
- **`kForRating`:** `exp(a + b·x + c·x²)`, com `x = (clamp(r, rmin, rmax) − 1500) / 1000` (decisão 1). Bullet com `'blitz'` usa a curva de blitz. Ritmo `null` dá `null`.
- **`gameCurve`:** dá `OBJECTIVE_CURVE` quando acontece qualquer um destes:
  - site desconhecido;
  - correspondência;
  - um dos ratings não casa `/^\d+$/` ou é 0;
  - `kForRating` devolve `null`.

  No lichess, o rating é usado como está. No chess.com, o pool é `chesscomPool(tc)` e o rating é convertido com `chesscomToLichess(r, pool, lichessSpeed(tc))`. `average` é `kForRating` da média dos dois ratings convertidos.
- **Conversão (`ratingConversion.ts`):** a tabela da ChessGoals (https://chessgoals.com/rating-comparison/, atualizada em julho de 2026).
  - Cada linha é `{ blitz, lichessBullet, lichessBlitz, lichessRapid, chesscomBullet, chesscomRapid }`, com o blitz do chess.com de 500 a 3000, copiada da página com fonte e data no comentário.
  - O rating no pool da partida passa para o blitz do chess.com pela coluna inversa (`chesscomBullet` ou `chesscomRapid`), e daí para a coluna do lichess do ritmo.
  - Entre linhas, interpolação linear; fora da tabela, extrapolação linear nas duas pontas (decisão 4).
  - Se a linha 700 da página não for 1180 / 1225 / 1425, parar e relatar.

- [ ] **Step 1: Testes que falham**, em `ratingCurve.test.ts`, com `const DATA: RatingCurveData = { source: 'test', blitz: { a: Math.log(0.5 * K0), b: 0.3, c: 0, rmin: 800, rmax: 2400 }, rapid: { a: Math.log(0.6 * K0), b: 0.3, c: 0, rmin: 800, rmax: 2400 }, bullet: 'blitz' }`:
  - `lichessSpeed follows the lichess rule`: `'180'`, `'180+2'`, `'15+10'` → `'blitz'`; `'300+5'`, `'480'`, `'600'` → `'rapid'`; `'60'`, `'120+1'` → `'bullet'`; `'1/259200'`, `'-'` → `'correspondence'`; `undefined` → `'blitz'`.
  - `chesscomPool follows the chess.com rule`: `'300+5'`, `'480'`, `'180'` → `'blitz'`; `'600'` → `'rapid'`; `'60'` → `'bullet'`; `'1/86400'` → `'correspondence'`.
  - `ratingSite`: `'Chess.com'` e `'https://www.chess.com/game/live/1'` → `'chesscom'`; `'https://lichess.org/abcd1234'` → `'lichess'`; `'FIDE'`, `''`, `undefined` → `null`.
  - `converts chess.com blitz 700 to lichess`: `chesscomToLichess(700, 'blitz', 'blitz')` ≈ 1225, `'bullet'` ≈ 1180, `'rapid'` ≈ 1425 (`toBeCloseTo(x, 0)`).
  - `converts another chess.com pool through blitz`: para a linha com `blitz === 1000`, `chesscomToLichess(row.chesscomRapid, 'rapid', 'blitz')` ≈ `row.lichessBlitz`.
  - `kForRating`: `kForRating(1500, 'blitz', DATA)` ≈ `0.5 * K0`; `kForRating(500, 'blitz', DATA) === kForRating(800, 'blitz', DATA)`; `kForRating(1500, 'bullet', DATA) === kForRating(1500, 'blitz', DATA)`; `kForRating(1500, 'rapid', EMPTY_CURVE_DATA)` é `null`.
  - `one k per side`: com `{ Site: 'Chess.com', TimeControl: '180', WhiteElo: '676', BlackElo: '707' }` e `DATA`:
    - `rated` é verdadeiro;
    - `white < average < black`;
    - `white === kForRating(chesscomToLichess(676, 'blitz', 'blitz'), 'blitz', DATA)`;
    - `ratings` é `{ white: 676, black: 707 }` e `site` é `'chesscom'`.
  - `an 8+0 chess.com game reads the blitz pool and uses the rapid curve`: `TimeControl '480'` dá `white === kForRating(chesscomToLichess(r, 'blitz', 'rapid'), 'rapid', DATA)`.
  - `falls back to the objective curve`, com `toEqual(OBJECTIVE_CURVE)` para cada um destes:
    - sem `Site`, ou `Site 'FIDE'`;
    - `TimeControl '1/86400'`;
    - `WhiteElo` igual a `'?'`, `''`, `'0'` ou `'1500?'`;
    - sem `BlackElo`;
    - qualquer cabeçalho com `EMPTY_CURVE_DATA`.
  - `extreme ratings stay finite and clamped` (Review Focus 3):
    - `Site 'Chess.com'`, `TimeControl '180'`, `WhiteElo '100'`, `BlackElo '3300'`: `chesscomToLichess(100, 'blitz', 'blitz')` e `chesscomToLichess(3300, 'blitz', 'blitz')` são finitos;
    - `white === kForRating(chesscomToLichess(100, 'blitz', 'blitz'), 'blitz', DATA)`, finito e > 0;
    - `black === kForRating(2400, 'blitz', DATA)`;
    - `Site 'https://lichess.org/x'`, `TimeControl '180'`, `WhiteElo '400'`, `BlackElo '450'`: `white === kForRating(800, 'blitz', DATA)`.
- [ ] **Step 2:** `pnpm vitest run src/features/review/__tests__/ratingCurve.test.ts`. Esperado: falha, porque os módulos não existem.
- [ ] **Step 3: Implementar** os três arquivos com as assinaturas e regras acima.
- [ ] **Step 4:** Rodar o arquivo de teste, depois os gates. Conferir que `node -e "import('./src/features/review/ratingCurve.ts').then(m => console.log(m.K0))"` imprime `0.00368208` (decisão 3).
- [ ] **Step 5: Commit** `feat(review): add the per-game rating curve and the chess.com rating conversion`

### Task 2: Script de calibração

**Files:**
- Create: `src/features/review/ratingCalibration.ts`, `scripts/build-rating-curve.mjs`, `scripts/lib/node-stockfish.mjs`
- Modify: `README.md`, `README.pt-BR.md` (seção de scripts)
- Test: `src/features/review/__tests__/ratingCalibration.test.ts`

**Interfaces:**
- Consumes: `K0`, `Speed`, `lichessSpeed`, `RatingCurveData`, `SpeedCurve` (Task 1).
- Produces, em `ratingCalibration.ts` (importável pelo Node, decisão 3):
  ```ts
  export interface CalibrationGame {
    speed: Speed; rating: number /* pair average */; result: 0 | 0.5 | 1; month?: string;
    positions: { ply: number; cp: number }[]; // already filtered
  }
  /** Game + position filters of §7.2; null when the game is rejected. */
  export function parseLichessGame(headers: Readonly<Record<string, string>>, movetext: string): CalibrationGame | null;
  export interface Bin { x: number; cp: number; n: number; s: number } // n positions, s = sum of White results
  export function fitK(bins: readonly Pick<Bin, 'cp' | 'n' | 's'>[]): number;
  export function fitSmooth(bins: readonly Bin[], quadratic: boolean): { a: number; b: number; c: number };
  export function increasingOn(fit: { b: number; c: number }, rmin: number, rmax: number): boolean;
  export function validRange(games: readonly CalibrationGame[], minGames: number): { rmin: number; rmax: number } | null;
  export function bootstrapK(games: readonly CalibrationGame[], B: number, seed: number): { lo: number; hi: number };
  ```
- Produces, em `scripts/lib/node-stockfish.mjs`: `export async function createNodeEngine(root: string): Promise<ChessEngine>`, que carrega o `lite-single` do pacote `stockfish` no Node. É o carregamento que `docs/superpowers/specs/2026-12-16-classificacao-por-rating/run.mjs` já faz.

Regras de `parseLichessGame`:
- `x = (rating − 1500) / 1000` nos `Bin`.
- `[%eval 0.35]` vale 35 cp, do ponto de vista das Brancas; `[%eval #-3]` fica de fora.
- O relógio de cada lado é a última leitura de `[%clk]` dele até a posição. Antes da primeira leitura, vale o tempo-base.
- A posição depois do meio-lance `p` (contado a partir de 1) entra se `p ≥ 10` e os dois relógios estão em pelo menos 25% do tempo-base, que é o número antes do `+` em `TimeControl`.
- `Termination: Time forfeit` entra.

Comportamento do script (cabeçalho no estilo de `build-book.mjs`):
- **Argumentos:**
  - `--months AAAA-MM,…`: padrão, os quatro meses anteriores ao mês corrente;
  - `--bytes 300000000`;
  - `--files a.pgn,b.pgn.zst`: arquivos locais no lugar do download;
  - `--out` (padrão `src/features/review/ratingCurveData.ts`);
  - `--seed 20261216`;
  - `--engine-check <n>` e `--engine-depth <d>`: padrão desligado; na rodada oficial, `300` e `12` (decisão 10).
- **Download:** `curl -sfr 0-<bytes−1> <url>` gravado no cache (decisão 12) e lido com `zstd -dc`. O fim truncado é tolerado: o erro do `zstd` no fim é ignorado e a última partida incompleta é descartada. Mês que não existe (404) faz o script parar com a mensagem "passe --months".
- **Ajuste por ritmo:**
  - calcular `validRange(games, 1000)`;
  - ajustar `fitSmooth(…, true)` com as posições dentro da faixa;
  - se `!increasingOn`, ajustar `fitSmooth(…, false)`;
  - o bullet só tem curva própria se `rmin ≤ 1000` e `rmax ≥ 2000`; senão, `'blitz'`;
  - ritmo sem faixa válida fica `null`.
- **Log** em stdout e em `<cache>/calibration-log.txt`. Nada disso faz o script falhar.
  - Por faixa de 100: partidas, posições, `k` da faixa com IC de `bootstrapK(…, 200, seed)` e `k` do modelo.
  - O `k` de cada mês na faixa 1200–1299 do blitz.
  - A tabela de confiabilidade por ritmo: chance observada contra prevista, por intervalos de 100 cp.
  - A conferência do pipeline: as faixas ≥ 2200 de blitz e de rápida dentro de `K0` ±20%; imprime `OK` ou `SUSPEITO`.
- **`--engine-check`:** junta `n` partidas de blitz 1100–1400 *sem* `[%eval]`, mas com `[%clk]` e os demais filtros, da mesma amostra. Avalia cada posição que passa os filtros com `createNodeEngine`, na profundidade pedida. Ajusta `fitK` com os mesmos filtros e imprime o `k` do motor contra o `k` das avaliações do lichess na mesma faixa. Destaca diferença acima de 15%.
- **Saída:** o arquivo com o cabeçalho "Gerado por scripts/build-rating-curve.mjs — não editar à mão. Regerar exige subir CLASSIFIER_VERSION e CLASSIFIER_VERSION_NO_BOOK em 2 (analyze.ts)." O cabeçalho traz os meses, os bytes lidos, as partidas e posições por ritmo e a data. O corpo é `export const RATING_CURVE: RatingCurveData = {…}`.

- [ ] **Step 1: Testes que falham**, em `ratingCalibration.test.ts`:
  - `fitSmooth recovers known coefficients from synthetic data`:
    - bins sem ruído, com `x` de −0,6 a 0,6 (passo 0,2), `cp` de −800 a 800 (passo 50), `n = 100` e `s = n / (1 + exp(−k(x)·cp))`;
    - com `ln k = ln(0.5·K0) + 0.35·x`, `fitSmooth(bins, false)` dá `a` e `b` com erro < 1e-3 e `c === 0`;
    - com `c₀ = −0.1`, `fitSmooth(bins, true)` recupera os três com erro < 1e-3.
  - `fitK recovers a single slope`: com `0.6·K0`, erro relativo < 1e-3.
  - `increasingOn`: `{ b: 0.3, c: 0 }` é verdadeiro; `{ b: 0.1, c: −0.5 }` em 800–2400 é falso.
  - `parseLichessGame reads [%eval] and [%clk]`:
    - um trecho de partida de 14 meios-lances escrito no teste, com `TimeControl "180+2"`, `WhiteElo "1210"`, `BlackElo "1290"` e `Result "0-1"`, `[%eval]` e `[%clk]` em todo lance;
    - dá `speed: 'blitz'`, `rating: 1250` e `result: 0`;
    - as posições começam no `ply` 10; `cp` vem de `[%eval]` × 100.
  - `rejects games the method excludes`: `null` para cada caso:
    - sem `[%eval]`;
    - Elo 1200 contra 1351;
    - `Termination "Abandoned"` e `"Rules infraction"`;
    - `TimeControl "-"`;
    - `Result "*"`.
  - `keeps time forfeits`: `Termination "Time forfeit"` não é `null`.
  - `drops mates and clamps cp`: `#-3` sai; `[%eval 14.2]` vira 1000.
  - `clock filter at 25% of base, with increment`. Com `"180+2"`, o limite é 45 s:
    - a posição sai quando a última leitura de quem jogou é `0:00:44`;
    - entra com `0:00:45`;
    - leituras acima de `0:03:00` (incremento) entram;
    - o relógio do lado que não jogou é a última leitura dele, e não o tempo-base.
  - `validRange counts games per 100-point band`: com 1.000 partidas em 1200–1299 e em 1300–1399, e 999 em 1400–1499, dá `{ rmin: 1200, rmax: 1399 }`.
- [ ] **Step 2:** `pnpm vitest run src/features/review/__tests__/ratingCalibration.test.ts`. Esperado: falha, porque o módulo não existe.
- [ ] **Step 3: Implementar** `ratingCalibration.ts`. O ajuste é Newton (ou IRLS) sobre os bins, com a log-verossimilhança da entropia cruzada com alvo fracionário. Ponto de partida: `piloto/calibrate.mjs`.
- [ ] **Step 4:** Rodar o teste até passar. Implementar `node-stockfish.mjs` e `build-rating-curve.mjs`.
- [ ] **Step 5: Rodada de fumaça, fora do repositório:** `node scripts/build-rating-curve.mjs --months <último mês> --bytes 20000000 --out /tmp/rc-smoke.ts --engine-check 3 --engine-depth 8`. Esperado:
  - o log tem as quatro seções;
  - `/tmp/rc-smoke.ts` existe com o cabeçalho e a forma de `RatingCurveData`;
  - `git status` não mostra arquivo novo fora dos da tarefa.

  Não rodar a calibração oficial nem olhar a partida de referência nesta tarefa (§4).
- [ ] **Step 6: README** (en e pt-BR), na seção de scripts: o que o script faz, que precisa de `curl` e `zstd`, os argumentos, onde fica o cache, que os dados são CC0 do lichess, e a regra da decisão 11.
- [ ] **Step 7:** Gates. **Commit** `feat(review): add the rating curve calibration script`

### Task 3: Julgamento na curva de quem jogou

**Files:**
- Create: `src/features/review/__tests__/fixtures/rated-game.pgn`, `src/features/review/__tests__/fixtures/rated-game-d18.json` (cópias de `game.pgn` e `positions-d18-mpv2.json` do diretório do diagnóstico), `src/features/review/__tests__/ratedGame.test.ts`
- Modify: `src/features/review/classify.ts`
- Test: `src/features/review/__tests__/classify.test.ts`, `ratedGame.test.ts`

**Interfaces:**
- Consumes: `K0` (Task 1).
- Produces, em `classify.ts`:
  ```ts
  export function winPercentFromCp(cp: number, k?: number): number; // 100 / (1 + exp(−k·cp)), cp capped ±1000; default K0 (same values as today)
  export function ratedWinFor(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, color: Color, k: number): number;
  export function ratedWhiteWin(pos: Pick<PositionEval, 'score' | 'terminal' | 'fen'>, k: number): number;
  export interface RatedJudgement { winBefore: number; winAfter: number; winLoss: number; classification: MoveClass }
  // MoveJudgement gains: rated: RatedJudgement
  export function judgeMove(before, after, mover: Color, playedUci?: string, bestUci?: string | null, k?: number): MoveJudgement;
  ```
- `ratedWinFor`: com `k === K0`, devolve `positionWinFor(pos, color)`. Senão, xeque-mate vale 0 para quem levou o mate e 100 para o outro, empate terminal vale 50, e o resto vale `winPercentFromCp(cpFor(pos, color), k)` (decisão 5).
- `rated.classification` sai de `classFromLoss(rated.winLoss)`, com as mesmas transições de mate (`worse`) e a mesma regra de Melhor da classe objetiva. Com `k` omitido ou igual a `K0`, `rated` tem exatamente os valores dos campos objetivos.

- [ ] **Step 1: Retrato de hoje.** Copiar os dois arquivos do fixture. Em `ratedGame.test.ts`:
  - ler os arquivos com `readFileSync(join(process.cwd(), 'src/features/review/__tests__/fixtures/…'), 'utf8')`;
  - criar `TODAY_CLASSES`: `buildGameReview('fixture', pgn, positions, { depth: 18, movetimeMs: null, multiPv: 2 }, '2026-12-16T00:00:00Z', { book: null }).moves.map(m => m.classification)`, gerado com o código atual e colado como literal (50 itens);
  - criar o teste `today's classes (baseline)`, que compara com esse literal.

  Rodar: passa. Commit junto com o Step 6.
- [ ] **Step 2: Testes que falham**, em `classify.test.ts`:
  - `the default slope keeps today's numbers`: para pares de antes/depois (cp 0 → −120, cp 300 → 250, mate 3 → cp 100), `judgeMove(...)` e `judgeMove(..., K0)` têm `rated` igual a `{ winBefore, winAfter, winLoss, classification }` do próprio julgamento.
  - `a flatter slope lowers the rated class only`: Brancas, cp 0 → −120, com `k = 0.5 * K0`:
    - `classification === 'mistake'`;
    - `rated.classification === 'inaccuracy'`;
    - `rated.winLoss` ≈ 5,50;
    - `accuracy` igual à de `judgeMove` sem `k`.
  - `the rated class keeps mate transitions`: de cp 0 para mate −2 (Brancas), com `k = 0.5 * K0`, `rated.classification === 'blunder'`.
  - `checkmate is 100/0 on the rated curve` (Review Focus 2):
    - o lance que dá mate, com `k = 0.5 * K0`, tem `rated.winAfter === 100` e é `'best'`;
    - `ratedWhiteWin` de uma posição `terminal: 'checkmate'` com as Brancas mateadas é 0;
    - com `k = K0`, o mesmo lance tem `rated.winAfter === winAfter`.
- [ ] **Step 3:** Rodar `pnpm vitest run src/features/review/__tests__/classify.test.ts`. Esperado: os quatro testes novos falham.
- [ ] **Step 4: Implementar.** `classify.ts` importa `K0` de `./ratingCurve.ts`, e a constante literal sai de `winPercentFromCp`. Atualizar o comentário do topo: a curva objetiva usa os limites do lichess, e as classes por rating usam a mesma faixa na curva de `ratingCurve.ts` (§7.9).
- [ ] **Step 5:** Gates. O retrato do Step 1 continua passando.
- [ ] **Step 6: Commit** `feat(review): judge moves on the mover's rating curve too`

### Task 4: Três etapas, piso por material, Perdeu e Brilhante tático

**Files:**
- Modify: `src/features/review/moveClass.ts`. Nos chamadores (`analyze.ts`, `src/features/analysis/classify.ts`), só a troca mínima de `prevOpponentLoss` pela classe anterior, para `tsc -b` passar.
- Test: `src/features/review/__tests__/moveClass.test.ts`, `ratedGame.test.ts`

**Interfaces:**
- Consumes: `MoveJudgement.rated`, `judgeMove(..., k)` (Task 3); `K0` (Task 1).
- Produces, em `moveClass.ts`:
  - `ClassifyContext`: sai `prevOpponentLoss`; entra `prevOpponentClass: MoveClass | null`, a classe final do lance anterior do adversário (`null` no primeiro lance).
  - `CLASS_THRESHOLDS`: sai `missOpponentLoss`; entram `floorInaccuracy: 1`, `floorMistake: 3` e `floorPlies: 3`.
  - `export function materialLost(fenBefore: string, uci: string, replyPv: readonly string[], mover: Color): number`, igual a `materialGivenUp(fenBefore, [uci, ...replyPv.slice(0, 2)], mover, 3)`.
  - `export function explainClass(final: MoveClass, objective: MoveClass): MoveClass`: `'book'` dá `'book'`; `brilliant`, `great`, `miss` e `forced` dão `objective`; o resto dá `final` (decisão 7).
  - `classifyPly(args)`: `prevOpponentLoss` vira `prevOpponentClass: MoveClass | null`, e entra `k?: number`, o `k` de quem jogou, passado a `judgeMove`.
  - `classifyMove(ctx): MoveClass`, nesta ordem:
    1. Teórico, Forçado, Brilhante, Ótimo e Perdeu, como hoje, sobre a classe objetiva (`j.classification`). Perdeu dispara se `prevOpponentClass` está em `SERIOUS_CLASSES` ou se quem jogou tinha mate forçado.
    2. `cls = j.rated.classification`.
    3. Se `severity(j.classification) >= severity('inaccuracy')`, aplicar o piso. Com `lost = materialLost(...)`, o piso é `'mistake'` se `lost ≥ 3`, `'inaccuracy'` se `lost ≥ 1`, e não existe abaixo disso. Havendo piso, `cls = worse(cls, menosGrave(piso, j.classification))` (§7.4).
  - `isSacrifice` ganha a terceira forma, "recuperado por tática" (§7.6). Ela não depende de `alternative`, e valem as quatro condições:
    1. `replyPv[0]` é uma captura em `fenAfter`;
    2. depois dela, `materialBalance(…, mover) ≤ materialBalance(fenBefore, mover) − 2`;
    3. `replyPv[1]` dá xeque, ou captura numa casa diferente de `replyPv[0].to`;
    4. a casa de origem da peça capturada tem `staticExchange` 0 em `passTurn(fenBefore)`. A casa de origem é `uci.from` se a peça capturada é a que acabou de se mover (`replyPv[0].to === uci.to`); senão, é a própria `replyPv[0].to`.

    As guardas de `isBrilliant` não mudam.

- [ ] **Step 1: Ajustar os testes existentes.**
  - O helper `ctx` passa `prevOpponentClass` e aceita `k?: number`, repassado a `judgeMove`.
  - Em Perdeu: `42` vira `'blunder'`, `0` vira `'inaccuracy'` e `null` continua `null`.
  - As asserções não mudam.
- [ ] **Step 2: Testes que falham**, em `moveClass.test.ts`:
  - `Miss does not fire after an opponent move shown as an Inaccuracy`: `missCtx(50, 'inaccuracy')` dá `'blunder'`; `missCtx(50, 'mistake')` dá `'miss'`.
  - `the rated band decides the plain classes`: Brancas, posição depois de 1.e4 e5, lance quieto `g1f3`, cp 0 → −120, `k = 0.5 * K0`, `replyPv: ['b8c6']`. Dá `'inaccuracy'`, enquanto `judgement.classification` é `'mistake'`.
  - `a hanging pawn in an equal position is an Inaccuracy, not Good`:
    - posição depois de 1.e4 e5 2.Nf3 Nc6 3.Bc4; as Pretas jogam 3...d5 (`d7d5`);
    - cp 0 antes, +60 depois (ponto de vista das Brancas), `replyPv: ['e4d5', 'c6a5']`, `k = 0.5 * K0`;
    - `judgement.rated.classification === 'good'` e `classifyMove === 'inaccuracy'`.
  - `a hanging piece is at least a Mistake`:
    - 1.e4 e5 e as Brancas jogam 2.Ba6 (`f1a6`);
    - cp +30 antes, −300 depois, `replyPv: ['b7a6', 'g1f3']`, `k = 0.3 * K0`;
    - `rated.classification === 'inaccuracy'` e `classifyMove === 'mistake'`.
  - `a sound gambit is untouched`: 1.e4 e5 e as Brancas jogam 2.f4 (`f2f4`), cp +30 → −10, `replyPv: ['e5f4', 'g1f3']`, `k = 0.5 * K0`. `classifyMove` é igual a `rated.classification`, e não é `'inaccuracy'`.
  - `the floor never goes past the objective class`: o mesmo 2.Ba6 com cp +30 → −50 e `k = 0.3 * K0`. A classe objetiva é `'inaccuracy'`, a por rating é `'good'` e `classifyMove === 'inaccuracy'`, não `'mistake'`.
  - `end of game and mating moves` (Review Focus 4):
    - `materialLost(fen, quietUci, [], mover) <= 0` e não lança erro;
    - um lance quieto com perda objetiva de Imprecisão e `replyPv: []` fica com a classe por rating;
    - o lance que dá mate (`OPERA`, depois de 16.Qb8+ Nxb8, 17.Rd8#) continua `'best'`.
  - `explainClass`: `('book','best') → 'book'`, `('miss','blunder') → 'blunder'`, `('good','inaccuracy') → 'good'`, `('brilliant','best') → 'best'`.
  - `a sacrifice regained by a tactic is Brilliant`. Fixture `positions[40]` → `positions[41]`, `uci 'c6a6'`, Brancas:
    - `classifyPly({ before, after, uci: 'c6a6', mover: 'white', inBook: false, prevOpponentClass: null })` dá `'brilliant'`;
    - pré-condições afirmadas no teste: `staticExchange` em c6 é 0 e em a4 é maior que 0 (Pretas a jogar, vez passada).
  - `a sacrifice regained by a quiet move is not Brilliant`: o mesmo contexto, com `replyPv: ['a8a6', 'a4b3']`, não dá `'brilliant'`.
  - `a desperado with an already attacked piece is not Brilliant`:
    - montar com chess.js uma posição em que uma peça de quem joga está atacada por peão (`staticExchange` > 0 com a vez passada);
    - ela captura um peão, o adversário retoma, e o lance seguinte da linha é um xeque;
    - o teste afirma as pré-condições 1 a 3 e espera algo diferente de `'brilliant'`.
- [ ] **Step 3:** Rodar `moveClass.test.ts`. Esperado: os testes novos falham.
- [ ] **Step 4: Implementar.** Chamadores:
  - `analyze.ts` guarda a classe final do lance anterior e a passa como `prevOpponentClass`;
  - `analysis/classify.ts` passa `result?.classification ?? null` no lugar de `prevLoss` e troca `prevLoss` por essa classe na chave do memo.

  Atualizar o comentário do topo de `moveClass.ts`: três etapas, Perdeu pela classe final, terceira forma de sacrifício.
- [ ] **Step 5:** Gates. Em `ratedGame.test.ts`, o retrato muda só no índice 40 (21.Rxa6, para `'brilliant'`). Atualizar só esse item. Se outro item mudar, parar e relatar (§9: "única diferença esperada").
- [ ] **Step 6: Commit** `feat(review): classify in three stages with a material floor and tactical brilliants`

### Task 5: Revisão com a curva da partida, registros e treinos

**Files:**
- Modify: `src/features/review/analyze.ts`, `types.ts`, `drills.ts`
- Test: `src/features/review/__tests__/ratedGame.test.ts`, `analyze.test.ts`, `insights.test.ts` (onde `buildPuzzles` já é testado)

**Interfaces:**
- Consumes: `gameCurve`, `GameCurve`, `OBJECTIVE_CURVE`, `K0` (Task 1); `judgeMove(..., k)`, `ratedWhiteWin` (Task 3); `classifyMove`, `materialLost`, `explainClass` (Task 4).
- Produces:
  - `BuildOptions.curve?: GameCurve`. Se ausente, vale `gameCurve(game.headers)`.
  - `MoveReview` ganha:
    - `ratedWinBefore`, `ratedWinAfter` e `ratedWinLoss`, de `j.rated`;
    - `materialLost: number`.
  - `GameReview` ganha:
    - `graphWins: number[]`: `curve.rated ? recon.values.map(p => ratedWhiteWin(p, curve.average)) : whiteWins` (decisão 6);
    - `curve: GameCurve`.
  - `MistakeRecord` ganha `judged?: MoveClass`, `materialLost?: number` e `ratedWinLoss?: number`. São opcionais porque as entradas antigas não os têm. `toMistakeRecord` preenche os três.
  - `Puzzle` ganha `ratedWinLoss: number`, igual a `m.ratedWinLoss ?? m.winLoss` (decisão 8).
  - `CLASSIFIER_VERSION = 6` e `CLASSIFIER_VERSION_NO_BOOK = 5`. O comentário da constante diz que 5 e 6 são as classes por rating, e repete a regra da decisão 11.
  - `export function isDrillMove(m: Pick<MistakeRecord, 'classification' | 'missedMate' | 'judged' | 'materialLost'>): boolean`, em `drills.ts`. Vale `SERIOUS_CLASSES.includes(classification) || missedMate !== null || ((judged === 'mistake' || judged === 'blunder') && (materialLost ?? 0) >= 1)`. `buildPuzzles` passa a usá-lo.
- Em `buildGameReview`:
  - o `k` de cada lance é `curve[p.color]`;
  - `explainReasons` recebe `classification: explainClass(classification, j.classification)`;
  - a precisão continua sobre `whiteWins` e `j.accuracy`.

- [ ] **Step 1: Testes que falham**, em `ratedGame.test.ts`, com `HALF: GameCurve = { white: 0.5 * K0, black: 0.5 * K0, average: 0.5 * K0, rated: true, site: 'chesscom', ratings: { white: 676, black: 707 } }`, `book: null`, e o lance escrito como `${moveNumber}${color === 'white' ? '.' : '...'}${san}`:
  - `with k = 0.5·k₀ the classes match the reference`:
    - Blunders exatamente `['15...b6', '18...Qe7', '25.Qxa5']`;
    - Perdeu exatamente `['14.Rc1', '16.Ne5', '18.Re1']`;
    - `21.Rxa6` é `'brilliant'`;
    - `accuracy.white` `toBeCloseTo(45.4, 1)` e `accuracy.black` `toBeCloseTo(70.5, 1)`.
  - `with k = 0.5·k₀ the drills keep 10.Bc4 and drop 15.Bf4`: `buildPuzzles([{ …jogo com playerColor 'white' }], { fixture: toIndexEntry(review) })` tem o `ply` 19 e não tem o 29.
  - `accuracy does not depend on the curve`: `accuracy` com `HALF` é igual à com `OBJECTIVE_CURVE`.
  - `without ratings the classes are today's`: com `curve: OBJECTIVE_CURVE`, o resultado é igual a `TODAY_CLASSES` (com o índice 40 já atualizado na Task 4). Este teste substitui o `today's classes (baseline)` da Task 3: o PGN do fixture tem rating, e o retrato sem `curve` explícita mudaria quando a tabela calibrada entrar na Task 8.
  - `the graph uses the average curve` (Review Focus 2):
    - com `OBJECTIVE_CURVE`, `graphWins` é igual a `whiteWins`;
    - com `HALF`, difere e fica entre 0 e 100.

  Em `analyze.ts`:
  - `explains a move by its final class`. Partida "1. e4 e5" com posições escritas no teste:
    - início com cp 0 e melhor `d2d4`;
    - depois de 1.e4, cp −60 e pv `['e7e5']`;
    - depois de 1...e5, cp −60.

    Com `HALF`, o primeiro lance tem `judged === 'inaccuracy'`, `classification === 'good'` e `reasons` vazio. Com `OBJECTIVE_CURVE`, tem `'inaccuracy'` e uma razão `best_was`.
  - `index entries carry the new fields and generation`: `toIndexEntry(review)` tem `classifier` 6 com livro e 5 sem; cada `mistakes[i]` tem `judged`, `materialLost` e `ratedWinLoss`.

  Em `insights.test.ts`:
  - `an objective mistake that gives up material stays a drill`: registro com `classification: 'inaccuracy'`, `judged: 'mistake'` e `materialLost: 1` entra; com `materialLost: 0`, não entra.
  - `old index entries build drills by the old rule` (Review Focus 5): entrada com `classifier: 4` e registros sem os três campos novos. `buildPuzzles` não lança erro; entra o `'blunder'` e não entra o `'inaccuracy'`.
  - `puzzles carry the rated loss` (Review Focus 1): `ratedWinLoss` vem do registro e, quando ele não tem, vem de `winLoss`.
- [ ] **Step 2:** Rodar os três arquivos. Esperado: os testes novos falham.
- [ ] **Step 3: Implementar.** Se uma expectativa do fixture com `HALF` falhar depois de implementado, parar e relatar com a tabela por lance (Global Constraints). Não mexer em constante.
- [ ] **Step 4:** Gates.
- [ ] **Step 5: Commit** `feat(review): build reviews on each side's rating curve and keep material-losing mistakes as drills`

### Task 6: Quadro de análise

**Files:**
- Modify: `src/features/analysis/classify.ts`
- Test: `src/features/analysis/classify.test.ts`

**Interfaces:**
- Consumes: `gameCurve`, `GameCurve` (Task 1); `classifyPly({ …, prevOpponentClass, k })` (Task 4).
- Produces: `classifyLine(line: MoveLine, cache: EvalCache, book: OpeningBook | null, curve?: GameCurve): (LineMoveClass | null)[]`.
  - O padrão é `gameCurve(line.headers ?? {})` (decisão 9).
  - O `k` de cada lance é `curve[mover]`.
  - A chave do memo inclui esse `k` e a classe anterior.
  - `LineMoveClass.winLoss` passa a ser `judgement.rated.winLoss`.

- [ ] **Step 1: Testes que falham**, em `classify.test.ts`:
  - `uses each side's slope from the curve`:
    - uma linha com cabeçalhos;
    - um lance quieto das Brancas e um das Pretas, cada um com perda de cp 0 → −120 para quem jogou, em cache com profundidade ≥ 12;
    - `curve = { white: 0.5 * K0, black: K0, average: …, rated: true, site: 'chesscom', ratings: … }`;
    - o lance das Brancas dá `'inaccuracy'` e o das Pretas `'mistake'`.
  - `Miss follows the previous final class`:
    - as Pretas jogam de cp 0 para +320 (ponto de vista das Brancas), com `k` das Pretas = `0.2 * K0`: a classe final é `'inaccuracy'`, embora a objetiva seja Blunder;
    - em seguida, as Brancas jogam de +320 para +40, um Erro objetivo que entrega a vantagem;
    - o lance das Brancas não é `'miss'`;
    - com o `k` das Pretas igual a `K0`, o lance anterior é `'blunder'` e o das Brancas é `'miss'`.
  - `a line without headers uses the objective curve`: a linha do primeiro teste sem `headers` e sem `curve` dá `'mistake'` nos dois lances.
- [ ] **Step 2:** Rodar o arquivo. Esperado: os dois primeiros falham.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** Gates. O mock de `AnalysisPage.test.tsx` continua compilando.
- [ ] **Step 5: Commit** `feat(analysis): classify lines on the players' rating curve`

### Task 7: Interface e documentação

**Files:**
- Modify: `src/features/review/{MoveDetails,GameReviewView,ReviewSummary,DrillsView}.tsx`, `ui.tsx` (`ClassLegend`), `labels.ts`, `messages.ts`, `README.md`, `README.pt-BR.md`
- Test: `src/features/review/__tests__/GameReviewView.test.tsx`, `DrillsView.test.tsx`

**Interfaces:**
- Consumes: `MoveReview.ratedWin*`, `GameReview.graphWins`, `GameReview.curve` (Task 5); `Puzzle.ratedWinLoss` (Task 5); `gameCurve`, `ratedWhiteWin`, `positionWhiteWin`.
- Produces (textos novos, palavra por palavra):
  - `GAME.accuracy`: pt `'Precisão (fórmula do lichess)'`, en `'Accuracy (lichess formula)'`.
  - `GAME.ratedClasses(white: string, black: string, site: string)`: pt `` `Classes ajustadas ao rating dos jogadores (${white} e ${black}, ${site})` ``, en `` `Classes adjusted to the players' ratings (${white} and ${black}, ${site})` ``. `site` é `'chess.com'` ou `'lichess'`.
  - `GAME.graphRated`: pt `'Chance de vitória para jogadores deste nível.'`, en `'Winning chances for players of this level.'`
  - `LABELS.classHelp.inaccuracy`: pt `'Perde de 5% a 10% de chance de vitória, ou entrega material.'`, en `'Loses 5% to 10% winning chances, or gives away material.'`
  - `LABELS.classHelp.mistake`: pt `'Perde de 10% a 15% de chance de vitória, ou entrega uma peça.'`, en `'Loses 10% to 15% winning chances, or gives away a piece.'`
  - `LABELS.classNote`: pt `'Quando a partida traz o rating dos jogadores, a chance de vitória é a de jogadores daquele nível. Um lance que entrega material é no mínimo Imprecisão.'`, en `'When the game has the players' ratings, winning chances are those of players at that level. A move that gives away material is at least an Inaccuracy.'`
  - Sai `GAME.moveAccuracy`.

Mudanças:
- `MoveDetails`: a linha de chance usa `ratedWinBefore` → `ratedWinAfter` (−`ratedWinLoss`, com o mesmo limiar de 0,5). A linha de precisão por lance sai.
- `GameReviewView`:
  - `values` vem de `review.graphWins`;
  - antes da revisão, usa `gameCurve(parsed.headers)`: com `rated`, `ratedWhiteWin(pos, curve.average)`; sem, `positionWhiteWin(pos)`;
  - com a curva por rating, `t.graphRated` aparece num `<p className="text-xs text-fg-muted">` antes de `t.graphHelp`.
- `ReviewSummary`: com `review.curve.rated`, um `<p className="text-xs text-fg-muted">` abaixo da tabela com `t.ratedClasses(...)` e os ratings do PGN. Sem rating, não aparece.
- `ClassLegend`: `l.classNote` num `<p>` abaixo dos itens.
- `DrillsView`: `t.playedDetail(fixed(puzzle.ratedWinLoss, 0, locale))`.
- README (en e pt-BR), no parágrafo das classes (linhas 45 e 44):
  - as classes consideram o rating dos jogadores, com um `k` por lado;
  - piso por material e Brilhante tático;
  - curva da base do lichess (CC0) e conversão da ChessGoals;
  - a precisão continua com a fórmula do lichess.

- [ ] **Step 1: Testes que falham.** Em `GameReviewView.test.tsx`, com `vi.mock` de `../ratingCurveData.ts` devolvendo uma tabela de teste com blitz definido, e uma partida salva com `Site "Chess.com"`, `TimeControl "180"`, `WhiteElo "676"` e `BlackElo "707"`:
  - `move details show the mover's rated chances and no move accuracy`: o painel do lance mostra `percent(ratedWinBefore)` → `percent(ratedWinAfter)` e não mostra o texto "Precisão do lance".
  - `the summary names the accuracy formula and the rated players`: mostra "Precisão (fórmula do lichess)" e "Classes ajustadas ao rating dos jogadores (676 e 707, chess.com)". Numa partida sem `WhiteElo`, a segunda frase não aparece.
  - `the graph says the chances are for players of this level`: o texto de `graphRated` aparece com rating e não aparece sem.

  Em `DrillsView.test.tsx`:
  - `the solved puzzle shows the rated loss next to the class` (Review Focus 1): com `ratedWinLoss: 6` e `winLoss: 12`, o texto é "−6% de chance de vitória".
- [ ] **Step 2:** Rodar os dois arquivos. Esperado: os testes novos falham.
- [ ] **Step 3: Implementar.** Atualizar os testes que afirmam o rótulo antigo "Precisão" ou a precisão por lance, sem tirar asserção de comportamento.
- [ ] **Step 4:** Gates e `pnpm build`.
- [ ] **Step 5: Commit** `feat(review): show rating-aware chances and label the accuracy formula`

### Task 8: Calibração oficial e conferência com o usuário

**Files:**
- Create: `scripts/review-pgn.mjs`
- Modify (só depois do aceite do usuário): `src/features/review/ratingCurveData.ts` (gerado), mais os testes da decisão 13

**Interfaces:**
- Consumes:
  - `build-rating-curve.mjs` e `createNodeEngine` (Task 2);
  - `buildGameReview` com `BuildOptions.curve` (Task 5);
  - `gameCurve` e `K0` (Task 1).
- Produces: `node scripts/review-pgn.mjs <pgn> [--depth 18] [--multipv 2] [--positions <json>] [--out <json>] [--k <fator de K0>]`.
  - Carrega os módulos do app via Vite `ssrLoadModule`, como `run.mjs`.
  - Com `--positions`, não chama o motor.
  - Sem `--k`, usa `gameCurve(headers)`; com `--k`, usa o mesmo fator nos dois lados.
  - Imprime:
    - os `k` dos dois lados como fração de `K0`;
    - por lance: classe final, classe objetiva, perda objetiva, perda por rating e material perdido;
    - as contagens por lado;
    - a precisão.
  - Não entra no build nem nos testes.

- [ ] **Step 1:** Implementar `review-pgn.mjs`. Conferir com `--positions src/features/review/__tests__/fixtures/rated-game-d18.json --k 0.5`: a saída bate com o teste `HALF` da Task 5.
- [ ] **Step 2: Calibração oficial**, em segundo plano e com `caffeinate -i`, porque o Mac dorme no meio:

  ```bash
  caffeinate -i node scripts/build-rating-curve.mjs --engine-check 300 --engine-depth 12
  ```

  Esperar com um monitor, não com laço de `sleep`. O log fica em `<cache>/calibration-log.txt`. Se a conferência do pipeline imprimir `SUSPEITO`, investigar o pipeline. Os parâmetros não mudam.
- [ ] **Step 3:** Rodar `node scripts/review-pgn.mjs docs/superpowers/specs/2026-12-16-classificacao-por-rating/game.pgn --positions src/features/review/__tests__/fixtures/rated-game-d18.json` com a tabela nova.
- [ ] **Step 4: Parar e conferir com o usuário** (§9). Mostrar:
  - os `k` dos dois lados contra `K0`;
  - o resumo do log: faixas, ICs, `k` por mês, confiabilidade, conferência do pipeline e validação do motor, com diferença acima de 15% destacada;
  - a perda por rating de cada lance;
  - a tabela de classes ao lado da do chess.com (§11: Brancas 3 / 1 / 3 / 1, Pretas 1 / 3 / 2).

  O usuário aceita ou recusa. Se recusar, a tabela não entra e volta-se ao desenho da calibração com ele.
- [ ] **Step 5 (só com o aceite):** rodar os gates com a tabela nova e tratar os testes que mudarem pela decisão 13. Listar cada um no relatório.
- [ ] **Step 6: Commit** `feat(review): calibrate the rating curve on the lichess database`, com `ratingCurveData.ts`, `review-pgn.mjs` e os testes ajustados.
