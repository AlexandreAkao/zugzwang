# Redesign Zugzwang, Fase 4 (Hoje, estados vazios e textos): plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trocar a Home pela página "Hoje", dar `EmptyState` às duas páginas 404 e a Táticas sem problemas, tirar os emoji e as setas decorativas que sobraram e corrigir os textos que a fase 3B deixou, nos dois idiomas.

**Architecture:** A Home passa a ler os três resumos (`getOpeningsSummary`, `getReviewSummary`, `getTacticsSummary`) por um módulo novo, `home/today.ts`, que também decide a primeira fila do treino e o primeiro acesso. A página monta só peças do kit. `EmptyState` ganha o nível do título, para servir de página inteira nas 404. Um teste varre os arquivos de mensagens e os componentes atrás de emoji, e as tarefas de texto mudam só as chaves indicadas.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`), react-router-dom 7, lucide-react, Vitest 5, Testing Library, jsdom 26, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md`, §§3, 5, 7.4, 7.5, 7.8, 7.9 (Página 404), 8 item 4 e 10.

## Decisões do plano

O dono revisa estas escolhas antes da execução.

1. **Pontuação do motor** continua com ponto nos dois idiomas ("-0.28"). É notação de xadrez, como o SAN, e a barra, a faixa e as linhas do motor já concordam. Se estiver errado, muda um formatador (`engine/format.ts`).
2. **Primeiro acesso** mostra só o cabeçalho e "Comece por aqui". Sem dados, os três Stats dariam "—" e as duas colunas repetiriam o convite para importar.
3. **"Erros graves por partida"** usa a definição de Onde estou errando: erros, chances perdidas e blunders das jogadas do usuário, divididos pelas partidas revisadas. Fica em danger só acima de 1 (§7.8).
4. **Onde estou errando vazio.** Sem partidas, aponta para importar (§7.8). Com partidas salvas e nenhuma revisada, aponta para a lista de partidas, porque importar de novo não resolve.
5. **"Treinar este tema"** abre `/review/train?phase=<fase do ponto fraco>` e só aparece quando há erros para refazer nessa fase, como o "Refazer" de Onde estou errando.
6. **"Aprender a primeira linha"** abre o catálogo, porque a linha depende da abertura que o usuário escolher.
7. **Linha de Táticas no Treino do dia** nunca fica "em dia": Táticas não tem fila. "Começar treino" cai nela quando as outras duas estão vazias.
8. **Data do título** em pt-BR começa com maiúscula ("Terça-feira, 15 de dezembro"). A aba do navegador fica "Hoje · Zugzwang", como nas outras páginas.
9. **As duas 404** usam o mesmo `EmptyState` com título `h1` e um botão primário. `EmptyState` passa a mostrar descrição e ações iguais a 0 (pendência da fase 2).
10. **"Próximo" em Táticas** fica como em Treinar meus erros: texto e chevron à direita. A sequência de 3 ou mais vira tom success no Stat, no lugar do 🔥.
11. **`DataSection`** só existe no diálogo "Seus dados" depois que sai da Home, então perde a variante em card.

## Global Constraints

- Tudo roda no cliente, sem servidor e sem dependências novas. Lucide só em `ui/icons.ts`.
- Manter os 11 `data-testid` da fase 1 (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`), também `tactics-rating`, `summary-${c}` e `class-count-${c}`.
- Toda string de interface passa por `defineMessages` no `messages.ts` da feature, pt-BR e en, sem texto fixo em JSX. Os textos novos são os deste plano, palavra por palavra. Apagar as chaves que ficarem sem uso.
- "Todo emoji sai das strings de `messages.ts` (alvo, lâmpada, livro, festa, documento, cérebro, lupa, fogo, lixeira). Figurinas e os símbolos ♔ ♚ do `SideBadge` ficam, porque são conteúdo." Os símbolos de classe em `labels.ts` (★ ✓ ✗ …) também ficam. Setas que nomeiam teclas (← →) e as de "antes → depois" são conteúdo e ficam.
- §5: "Textos mudam só onde o emoji sai e nas mensagens e ações previstas na auditoria." Não mudar conteúdo de cursos nem textos explicativos (§3).
- §7.8, Home: título "Hoje" com a data por extenso no idioma ativo; card "Treino do dia" com barra lateral cobre e três linhas (`/openings/review`, `/review/train`, `/tactics`); "Começar treino" abre a primeira fila não vazia nessa ordem; contagem zero em muted com "em dia"; sem sequência de dias, meta diária ou estimativa de tempo; três Stats; duas colunas "Últimas partidas" e "Onde estou errando"; "Comece por aqui" no primeiro acesso; `DataSection` sai da Home.
- Só tokens semânticos. Ao fim da fase, nenhuma classe antiga (`zinc-`, `emerald-`, `red-`, `accent-300/400/500`) em `src/**/*.tsx`.
- Interface 14px/1,5, leitura 15px, título 24px semibold, seção 15px semibold, caixa alta só nos rótulos de estatística de 11px. Números em `tabular-nums`.
- Raio 6px nos controles, 10px nos cards, 999px nas pílulas. 16px entre cards, 24px entre seções. Sem card com borda dentro de card.
- Contraste mínimo 4,5:1 até 14px e 3:1 acima e para ícones. Foco em acento de 2px com 2px de afastamento.
- URLs, chaves do localStorage, backup, SRS, rating e classificação de lances não mudam (§3).
- Antes de cada commit executar `pnpm lint && pnpm exec tsc -b && pnpm test` (daqui em diante **gates**, saída 0, sem falhas). Usar a mensagem em inglês indicada e `git add` só nos arquivos da tarefa, mais os consumidores que `tsc -b` exigir, nomeados no relatório. Encerrar a fase com `pnpm build` passando.
- Testes que afirmam textos ou classes antigas mudam na tarefa que muda a tela. Nenhuma asserção de comportamento sai sem outra equivalente.

## Review Focus

1. O localStorage tem dados corrompidos ou de um formato antigo. A Home abre com zeros e "—", sem cair na tela de erro (Task 1).
2. O usuário só jogou táticas. Não é primeiro acesso: o Treino do dia aparece, as duas filas dizem "em dia" e "Começar treino" vai para Táticas (Task 1).
3. Há partidas salvas e nenhuma revisada. Onde estou errando aponta para a lista de partidas, e Últimas partidas lista as partidas (Task 2).
4. O usuário troca o idioma com a Home aberta. A data, o ponto fraco e os nomes das fases mudam sem recarregar (Tasks 1 e 2).
5. Uma linha concluída ou um erro só no treino de abertura. O texto usa o singular, e com 2 usa o plural, nos dois idiomas (Task 5).

## File Map

Caminhos a partir de `src/` salvo `scripts/` e `README.md`.

| Arquivos | Responsabilidade |
| --- | --- |
| `features/home/today.ts` e teste | Leitura segura dos resumos, primeira fila, primeiro acesso |
| `features/{review,openings}/summary.ts` | Campos novos para a Home |
| `features/home/{HomePage,TrainingCard,RecentGames,WeaknessCard}.tsx`, `home/messages.ts`, `home/HomePage.test.tsx` | Página Hoje |
| `features/review/{ui.tsx,GamesView.tsx}` | `SourceBadge` compartilhado |
| `components/ui/{EmptyState.tsx,icons.ts}`, `features/home/NotFoundPage.tsx`, `features/openings/ui/NotFound.tsx` | 404 e nível do título |
| `features/tactics/{TacticsPage.tsx,messages.ts}`, `features/play/{PlayPage.tsx,messages.ts}`, `features/review/messages.ts`, `test/noEmoji.test.ts` | Emoji, setas e estado vazio de Táticas |
| `features/openings/{messages.ts,ui/OpeningDetailPage.tsx}`, `components/DataSection.tsx` | Textos de Aberturas e "Seus dados" |
| `scripts/capture-redesign.mjs`, `README.md` | Prova no navegador |

## Non-goals

- Fase 5: um `SECTION_TITLE` comum, um `RadioTile` no kit, a hierarquia de títulos h1→h3, o anúncio e o foco da sessão concluída no treino, `shrink-0` nas ações do `PageHeader`, os detalhes de hover e toque, `TrainerState.lastWrong`, o `turn-status` com o motor falho, o foco por teclado na captura de Jogar e os detalhes menores da 3A (inclusive erros de importação no idioma antigo).
- Toast acima de diálogos modais. Hoje nenhum toast dispara com um diálogo aberto.
- "Jogar esta abertura" contra o bot, o aviso de saída do repertório (PRD-6) e o app instalável e offline.
- Registro de atividade, sequência de dias e meta diária (§3).

---

### Task 1: Hoje, dados e Treino do dia

**Files:**
- Create: `src/features/home/today.ts`, `src/features/home/today.test.ts`, `src/features/home/TrainingCard.tsx`
- Modify: `src/features/review/summary.ts`, `src/features/openings/summary.ts`, `src/features/home/HomePage.tsx`, `src/features/home/messages.ts`
- Test: `src/features/home/HomePage.test.tsx`

**Interfaces:**
- Consumes: `computeInsights`, `PhaseStat`, `Weakness`, `buildPuzzles`, `matchingDrills`, `drillStats`, `loadProgress`, `listGames`, `formatDate`, kit `PageHeader`, `Card`, `Stat`, `LinkButton`.
- Produces:

```ts
// features/review/summary.ts — ReviewSummary ganha
seriousPerGame: number | null; // (mistake + miss + blunder) / insights.games; null sem partidas
byPhase: PhaseStat[];
weakness: Weakness | null;
weaknessDrills: number;        // matchingDrills(puzzles, { phase: weakness.phase }).length; 0 sem weakness
// features/openings/summary.ts — OpeningsSummary ganha
linesStarted: number;          // linhas de allLines(OPENINGS) com registro em loadProgress()
// features/home/today.ts
export type TrainingQueue = 'openings' | 'drills' | 'tactics';
export interface TodayData { openings: OpeningsSummary; review: ReviewSummary; tactics: TacticsSummary; games: StoredGame[] }
export function loadToday(): TodayData;              // cada parte com o valor vazio se a leitura lançar
export function firstQueue(d: TodayData): TrainingQueue;
export function queuePath(q: TrainingQueue): string; // paths.openingsReview(), paths.reviewTrain(), paths.tactics()
export function isFirstVisit(d: TodayData): boolean; // sem partidas, linesStarted 0 e tactics.played 0
export function todayLabel(date: Date, locale: Locale): string;
```

- [ ] **Step 1: Testar `today.ts`** em `today.test.ts`:
  - `picks the first queue with work`: aberturas vencidas 2 dá `'openings'`; aberturas 0 e erros 3 dá `'drills'`; as duas 0 dá `'tactics'`.
  - `knows a first visit`: armazenamento vazio dá `true`; `saveStats` com `played: 1` dá `false`; uma linha com progresso dá `false`; uma partida salva dá `false`.
  - `survives broken storage`: a chave de partidas de `lib/games.ts` com `'{"broken"'`, e em outro caso com `'[{"id":1}]'`. `loadToday()` não lança e devolve `games: []`, `review.gamesReviewed: 0` e `tactics.rating: 1500`.
  - `writes the date in the active language`: `todayLabel(new Date(2026, 11, 15, 12), 'pt-BR')` é `'Terça-feira, 15 de dezembro'` e em `'en'` é `'Tuesday, December 15'`.
- [ ] **Step 2: Testar os resumos.** Em `today.test.ts`, `counts serious errors per game`: com `seedMistakes(4, true)` de `features/review/__tests__/testUtils.ts`, `seriousPerGame` é a soma de `counts.mistake + counts.miss + counts.blunder` de `computeInsights` dividida por `games`, e `byPhase` tem as três fases. `linesStarted` conta 1 depois de gravar uma linha.
- [ ] **Step 3: Testar a página** em `HomePage.test.tsx` (trocar as asserções de 'Bem-vindo ao Zugzwang' e 'Welcome to Zugzwang'):
  - `titles the page with today's date`: com `vi.useFakeTimers({ toFake: ['Date'] })` e `vi.setSystemTime(new Date(2026, 11, 15, 12))`, um único `h1` 'Hoje' e o texto 'Terça-feira, 15 de dezembro'. Depois de `setLocale('en')`, 'Today' e 'Tuesday, December 15', sem novo render da rota.
  - `lists today's queues`: uma linha de abertura com `due` de ontem e nenhum erro. O card 'Treino do dia' mostra 1 na linha de aberturas, 'em dia' na de erros e 'Rating 1500 · sequência 0' na de táticas. 'Começar treino' aponta para `/openings/review`.
  - `starts with tactics when only tactics were played`: só `saveStats` com `played: 1, streak: 2`. Não há 'Comece por aqui', as duas filas dizem 'em dia' e 'Começar treino' aponta para `/tactics`.
  - `welcomes a first visit`: armazenamento vazio. 'Comece por aqui' com três links, para `/review/import`, `/play` e `/openings`. Não há 'Treino do dia' nem os três Stats.
  - `flags more than one serious error per game`: com `vi.spyOn` sobre `getReviewSummary` (como `TacticsPage.test.tsx` faz com `pickPuzzle`) devolvendo `seriousPerGame: 1.5`, o Stat 'Erros graves por partida' mostra '1,5' em `text-danger-text`. Com `1` mostra '1,0' no tom neutro.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run src/features/home`.
- [ ] **Step 5: Implementar `today.ts` e os resumos.** `loadToday` envolve cada leitura como o `safe` atual da Home. Os valores vazios são os de hoje, com os campos novos em `null`, `[]` e `0`. `todayLabel` usa `formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' }, locale)` e põe a primeira letra em maiúscula.
- [ ] **Step 6: Implementar o topo da página.** `HomePage` lê `loadToday()` uma vez, com `useState`. `PageHeader` tem título `m.title` e subtítulo `todayLabel(new Date(), locale)`. Sair `useDocumentTitle()`, o bloco de boas-vindas, `QUICK_LINKS`, os três cards antigos e o `Stat` local.
  - Primeiro acesso: `TrainingCard` mostra `StartHere`, um `Card` com três blocos lado a lado a partir de `sm`. Cada bloco tem ícone, título como link e texto: `ImportIcon` para `paths.reviewImport()`, `PlayIcon` para `paths.play()` e `OpeningsIcon` para `paths.openings()`.
  - Fora do primeiro acesso: `Card` 'Treino do dia' com `className="border-l-[3px] border-l-accent"`. Tem uma `ul` de três linhas, cada uma um link para `queuePath`. A contagem é tabular; com contagem 0 o texto é `m.training.upToDate` em `text-fg-muted`. No fim, `LinkButton variant="primary"` com `m.training.start` para `queuePath(firstQueue(data))`.
  - Fora do primeiro acesso, três `Stat` numa linha (`grid gap-4 sm:grid-cols-3`). Precisão: `percent(review.avgAccuracy, 1, locale)`, dica `m.stats.accuracyHint`. Rating: `tactics.rating`, dica `m.stats.streak(tactics.streak)`. Erros graves: `fixed(v, 1, locale)` ou '—', dica `m.stats.seriousHint`, `tone="danger"` quando `v > 1`.
  - O que fica abaixo (partidas recentes e `DataSection`) continua até a Task 2.
- [ ] **Step 7: Textos.** Em `home/messages.ts`, apagar `intro`, `quick`, `openings`, `tactics` e `review` e criar:

| Chave | pt-BR | en |
| --- | --- | --- |
| `title` | Hoje | Today |
| `training.title` | Treino do dia | Today's training |
| `training.openings` | Linhas de abertura para revisar | Opening lines to review |
| `training.drills` | Erros das partidas para refazer | Game mistakes to redo |
| `training.tactics` | Táticas | Tactics |
| `training.tacticsValue(r, s)` | `Rating ${r} · sequência ${s}` | `Rating ${r} · streak ${s}` |
| `training.upToDate` | em dia | up to date |
| `training.start` | Começar treino | Start training |
| `startHere.title` | Comece por aqui | Start here |
| `startHere.import` | Importar partidas / Traga suas partidas do Lichess, do Chess.com ou de um PGN. | Import games / Bring your games from Lichess, Chess.com or a PGN file. |
| `startHere.play` | Jogar contra o Stockfish / Enfrente o motor em 8 níveis. | Play against Stockfish / Face the engine at 8 levels. |
| `startHere.learn` | Aprender a primeira linha / Escolha uma abertura e treine com repetição espaçada. | Learn your first line / Pick an opening and train it with spaced repetition. |
| `stats.accuracy` / `accuracyHint` | Precisão média / Nas partidas revisadas | Average accuracy / In reviewed games |
| `stats.rating` / `streak(n)` | Rating tático / `Sequência atual: ${n}` | Tactics rating / `Current streak: ${n}` |
| `stats.serious` / `seriousHint` | Erros graves por partida / Erros, chances perdidas e blunders | Serious errors per game / Mistakes, misses and blunders |

  Os três `startHere.*` são `{ title, text }`.
- [ ] **Step 8: Verificar** `pnpm vitest run src/features/home src/features/review src/features/openings` (PASS) e os **gates**.
- [ ] **Step 9: Commit** `feat(home): open on today's training`.

---

### Task 2: Hoje, colunas de partidas e ponto fraco

**Files:**
- Create: `src/features/home/RecentGames.tsx`, `src/features/home/WeaknessCard.tsx`
- Modify: `src/features/home/HomePage.tsx`, `src/features/home/messages.ts`, `src/features/review/ui.tsx`, `src/features/review/GamesView.tsx`
- Test: `src/features/home/HomePage.test.tsx`

**Interfaces:**
- Consumes: `TodayData` e `isFirstVisit` (Task 1), `ResultBadge`, `weaknessText`, `LABELS.phase`, `INSIGHTS.seriousPer100` e `INSIGHTS.noMoves`, `fixed`, kit `Card`, `EmptyState`, `ProgressBar`, `LinkButton`, `Badge`.
- Produces: `SourceBadge({ game }: { game: StoredGame })` exportado de `review/ui.tsx`, com `SOURCE_LABEL` junto. `GamesView` passa a importá-lo.

- [ ] **Step 1: Testar Últimas partidas.** Ajustar o teste atual da partida contra o bot: nomes, abertura e '31/01/2026' continuam; o resultado vem do `ResultBadge` (`getByText(/Derrota/)`, e `/Loss/` em inglês); a origem é 'vs Stockfish'. Novo `invites to play or import with no games`: com progresso de abertura e nenhuma partida, `EmptyState` 'Nenhuma partida salva ainda' com links 'Jogar contra o Stockfish' (`/play`) e 'Importar partidas' (`/review/import`).
- [ ] **Step 2: Testar o ponto fraco.**
  - `shows the main weakness by phase`: com `seedMistakes(4, true)`, o card 'Onde estou errando' mostra `weaknessText(weakness, 'pt-BR')` e três `progressbar` nomeados 'Abertura', 'Meio-jogo' e 'Final'. O link 'Treinar este tema' aponta para `paths.reviewTrain({ phase: weakness.phase })`. Depois de `setLocale('en')`, o texto é `weaknessText(weakness, 'en')` e as barras se chamam 'Opening', 'Middlegame' e 'Endgame'.
  - `points to the games when none is reviewed`: uma partida salva sem revisão. `EmptyState` 'Nenhuma partida revisada' com 'Revise uma partida para ver onde você mais erra.' e link 'Ver minhas partidas' para `/review`.
  - `points to import with no games`: só progresso de abertura. O mesmo título, 'Importe suas partidas para ver onde você mais erra.' e link 'Importar partidas' para `/review/import`.
  - `leaves the data section to its dialog`: não há botão 'Exportar backup' na Home.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run src/features/home`.
- [ ] **Step 4: Implementar.** Abaixo dos Stats, `grid gap-4 lg:grid-cols-2` com as duas colunas. Nenhuma das duas aparece no primeiro acesso.
  - `RecentGames`: `Card` 'Últimas partidas' com as seis mais recentes. A ação é 'Ver todas (n)' para `paths.review()` quando há mais de seis. Cada linha é um link para `paths.reviewGame(id)` com `ResultBadge`, jogadores com 'vs', abertura em `text-fg-muted`, `SourceBadge` a partir de `sm` e data. Manter `displayPlayerName`, `displayOpening` e o formato de data atuais.
  - `WeaknessCard`: `Card` 'Onde estou errando' com a ação 'Ver detalhes' para `paths.reviewMistakes()`. Com `weakness`, o texto de `weaknessText` em `text-reading font-semibold`, as barras por fase como em `InsightsView` (`ProgressBar size="sm" tone="danger"`, máximo pela maior taxa) e 'Treinar este tema' (`LinkButton size="sm"`) quando `weaknessDrills > 0`. Com partidas revisadas e sem `weakness`, o texto `none` e as barras.
  - Sair `<DataSection>`, `SOURCE_LABELS`, `resultBadge`, `GameRow` e `EmptyGames` da Home. O texto do ponto fraco sai de `weaknessText(weakness, locale)` no render, então `topWeakness` sai de `ReviewSummary` se ficar sem uso.
- [ ] **Step 5: Textos.** Em `recent`, apagar `win` e `loss`, trocar o `title` e acrescentar `emptyText`:

| Chave | pt-BR | en |
| --- | --- | --- |
| `recent.title` | Últimas partidas | Recent games |
| `recent.empty` | Nenhuma partida salva ainda | No saved games yet |
| `recent.emptyText` | Jogue contra o Stockfish ou importe suas partidas para revisá-las aqui. | Play Stockfish or import your games to review them here. |
| `weakness.title` | Onde estou errando | Where I go wrong |
| `weakness.train` | Treinar este tema | Train this theme |
| `weakness.details` | Ver detalhes | See details |
| `weakness.none` | Nenhum ponto fraco recorrente encontrado ainda. | No recurring weakness found yet. |
| `weakness.emptyTitle` | Nenhuma partida revisada | No reviewed games |
| `weakness.emptyImport` | Importe suas partidas para ver onde você mais erra. | Import your games to see where you go wrong most. |
| `weakness.emptyReview` | Revise uma partida para ver onde você mais erra. | Review a game to see where you go wrong most. |
| `weakness.games` | Ver minhas partidas | See my games |

  'Importar partidas' e 'Jogar contra o Stockfish' reutilizam `recent.import` e `recent.playBot`.
- [ ] **Step 6: Verificar** `pnpm vitest run src/features/home src/features/review` (PASS), `rg -n "zinc-|emerald-|accent-[345]00|red-[0-9]" src/features/home/HomePage.tsx` (vazio) e os **gates**.
- [ ] **Step 7: Commit** `feat(home): show recent games and the main weakness`.

---

### Task 3: Páginas 404 com EmptyState

**Files:**
- Modify: `src/components/ui/EmptyState.tsx`, `src/components/ui/icons.ts`, `src/features/home/NotFoundPage.tsx`, `src/features/home/messages.ts`, `src/features/openings/ui/NotFound.tsx`
- Test: `src/components/ui/__tests__/Feedback.test.tsx`, `src/App.test.tsx`, `src/features/openings/__tests__/pages.test.tsx` (ou o arquivo que já testa a abertura não encontrada)

**Interfaces:**
- Produces: `EmptyStateProps.titleAs?: 'h1' | 'h2' | 'h3'` (padrão `'h3'`). Com `'h1'`, o título usa `text-2xl font-semibold tracking-tight`, como o `h1` do `PageHeader`. `NotFoundIcon` em `icons.ts` (`SearchX`).

- [ ] **Step 1: Testar o kit** em `Feedback.test.tsx`:
  - `titles the empty state at the requested level`: sem `titleAs` o título é `h3`; com `titleAs="h1"` é `h1`.
  - `keeps a zero description and action`: `description={0}` mostra '0' dentro do bloco de descrição; `action={0}` mostra '0' dentro da linha de ações.
- [ ] **Step 2: Testar as páginas.**
  - Em `App.test.tsx`, `/nada-aqui`: um único `h1` 'Página não encontrada', o texto 'O endereço pode estar errado ou a página foi removida.', o link 'Voltar ao início' para `/` e `document.title` 'Página não encontrada · Zugzwang'.
  - `/openings/nao-existe`: um único `h1` 'Abertura não encontrada', o texto atual de `notFound.body` e o link 'Ver todas as aberturas' para `/openings`.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run Feedback App pages`.
- [ ] **Step 4: Implementar.** `EmptyState` mostra descrição e ações quando o valor não é `null`, `undefined` nem `false`. As duas páginas viram `EmptyState titleAs="h1" icon={NotFoundIcon}` com `className="mt-8"` e uma ação `LinkButton variant="primary"`. Cada página chama `useDocumentTitle` com o seu título. Sair o ♟ e a classe `text-accent-400`.
- [ ] **Step 5: Textos.** Em `home/messages.ts`, `notFound.body`: 'O endereço pode estar errado ou a página foi removida.' / 'The address may be wrong, or the page was removed.' As outras chaves de `notFound` ficam.
- [ ] **Step 6: Verificar** `pnpm vitest run src/components src/App.test.tsx src/features/openings` (PASS) e os **gates**.
- [ ] **Step 7: Commit** `feat(ui): give both not-found pages an empty state`.

---

### Task 4: Emoji, setas e Táticas sem problemas

**Files:**
- Create: `src/test/noEmoji.test.ts`
- Modify: `src/components/ui/icons.ts`, `src/features/tactics/{TacticsPage.tsx,messages.ts}`, `src/features/play/{PlayPage.tsx,messages.ts}`, `src/features/review/messages.ts`
- Test: `src/features/tactics/TacticsPage.test.tsx`, `src/features/play/PlayPage.test.tsx` e os testes de Revisão e de rotas que citam os textos com seta

**Interfaces:**
- Consumes: `HintIcon`, `SolutionIcon`, `SkipIcon`, `NextIcon`, `AnalyzeIcon`, `TacticsIcon`, `DEFAULT_FILTERS`, kit `EmptyState`, `LinkButton`, `Stat`.
- Produces: `UndoIcon` em `icons.ts` (`Undo2`).

- [ ] **Step 1: Escrever a varredura** em `noEmoji.test.ts`. Ler os arquivos com `import.meta.glob(..., { query: '?raw', import: 'default', eager: true })`. Um caractere conta como emoji quando casa com `/\p{Extended_Pictographic}/u` e não está entre U+2654 e U+265F (peças de xadrez) nem é ★.
  - `keeps emoji out of the messages`: nenhum emoji em `/src/**/messages.ts` nem em `/src/features/review/labels.ts`.
  - `keeps emoji out of the components`: nenhum emoji em `/src/**/*.tsx` fora de testes.
  - `ends no message with an arrow`: nenhum `messages.ts` casa com `/ [→↗][`'"]/u` nem contém `↶`.
- [ ] **Step 2: Testar Táticas** em `TacticsPage.test.tsx`:
  - `labels the puzzle actions without emoji`: os botões 'Dica', 'Ver solução' e 'Pular' têm nome exato e um `svg`. Depois de resolver, o botão `next-puzzle` se chama 'Próximo' e o título do retorno é 'Resolvido!'.
  - `marks a streak of three`: com `streak: 3`, o Stat 'Sequência' mostra '3' em `text-success-text` e não há '🔥' na página.
  - Trocar `keeps the filters when no puzzle matches`: aparece o `EmptyState` 'Nenhum problema com esses filtros', com o texto 'Escolha outro tema ou outra dificuldade.'. O seletor de tema continua na tela e o tabuleiro não é interativo. Clicar 'Limpar filtros' grava `DEFAULT_FILTERS` e chama `pickPuzzle` com eles.
- [ ] **Step 3: Testar Jogar.** O botão de voltar lance se chama exatamente 'Voltar lance' ('Take back' em inglês) e tem um `svg`.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run noEmoji TacticsPage PlayPage`.
- [ ] **Step 5: Implementar.**
  - Táticas: Dica, Ver solução e Pular ganham `icon` (`HintIcon`, `SolutionIcon`, `SkipIcon`). Próximo vira texto e `NextIcon` à direita, como em `DrillsView`. Analisar vira `LinkButton variant="link" size="sm" icon={AnalyzeIcon}`. A sequência usa `tone="success"` a partir de 3, sem o 🔥. Sem problemas, `EmptyState icon={TacticsIcon}` com a ação `Button size="sm"` 'Limpar filtros', que chama `changeFilters(DEFAULT_FILTERS)`.
  - Jogar: `icon={UndoIcon}` no botão de voltar lance.
  - Revisão: `course`, `studyCourse` e `trainTheme` perdem o " →" final.
- [ ] **Step 6: Textos.**

| Chave | pt-BR | en |
| --- | --- | --- |
| `tactics.next` | Próximo | Next |
| `tactics.hint` | Dica | Hint |
| `tactics.feedback.solved` (a chave de 'Resolvido! 🎉') | Resolvido! | Solved! |
| `tactics.noPuzzles` | Nenhum problema com esses filtros | No puzzles match these filters |
| `tactics.noPuzzlesText` | Escolha outro tema ou outra dificuldade. | Pick another theme or difficulty. |
| `tactics.clearFilters` | Limpar filtros | Clear filters |
| `play.takeback` | Voltar lance | Take back |
| `review.course(name)` | `Curso: ${name}` | `Course: ${name}` |
| `review.studyCourse(name)` | `Estudar ${name}` | `Study ${name}` |
| `review.trainTheme(theme)` | `Treinar: ${theme}` | `Train: ${theme}` |

- [ ] **Step 7: Verificar** `pnpm vitest run src/test/noEmoji.test.ts src/features` (PASS) e os **gates**.
- [ ] **Step 8: Commit** `refactor(ui): replace the last emoji and arrows with icons`.

---

### Task 5: Textos de Aberturas e "Seus dados"

**Files:**
- Modify: `src/features/openings/messages.ts`, `src/features/openings/ui/OpeningDetailPage.tsx`, `src/components/DataSection.tsx`, `src/components/messages.ts` (se `data.title` ou `data.intro` ficarem sem uso)
- Test: `src/features/openings/__tests__/messages.test.ts` (criar), `src/components/DataSection.test.tsx`, `src/components/DataDialog.test.tsx`

**Interfaces:**
- Consumes: `FeedbackBox` (`tone`, `role`).
- Produces: `DataSection({ gameCount, onImported })`, sem `inDialog`.

- [ ] **Step 1: Testar os plurais** em `messages.test.ts`, com o objeto `pt-BR` e o `en`:
  - `trainer.stats(0, 1, 0)` contém '1 linha concluída' e `trainer.stats(0, 2, 0)` contém '2 linhas concluídas'.
  - `trainer.withMistakes(1)` começa com 'Linha concluída com 1 erro.' e `withMistakes(2)` com 'Linha concluída com 2 erros.'. Em inglês, '1 mistake.' e '2 mistakes.'.
  - `catalog.due(3)` é '3 para revisar'.
  - `train.intro('white')` contém 'seguindo as variações que você escolher' e em inglês 'following the variations you choose'.
  - Nenhum texto de `openingsMessages` contém '(s)' nem '(ões)'.
- [ ] **Step 2: Testar "Seus dados"** em `DataSection.test.tsx`: um backup inválido mostra um `alert` com o fundo `bg-danger-soft` da `FeedbackBox` danger (conferir a classe em `FeedbackBox.tsx`); exportar mostra um `status` com o texto atual de `exported`. Os testes que renderizam sem `inDialog` passam a renderizar como o diálogo.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run messages DataSection`.
- [ ] **Step 4: Implementar.**
  - `train.intro` pt-BR: trocar "seguindo a(s) variação(ões) escolhida(s)" por "seguindo as variações que você escolher". Em inglês, trocar "following the variation(s) you choose" por "following the variations you choose". O resto da frase fica.
  - `trainer.stats` pt-BR: `${completed} ${completed === 1 ? 'linha concluída' : 'linhas concluídas'}`.
  - `trainer.withMistakes` pt-BR: `${n} ${n === 1 ? 'erro' : 'erros'}`.
  - `catalog.due` pt-BR: `${n} para revisar`.
  - Apagar `detail.trainLine` nos dois idiomas. `OpeningDetailPage` usa `common.trainThisLine`.
  - `DataSection`: sair a variante em `Card` e a prop `inDialog`, com a grade de três colunas a partir de `md`. As dicas ficam em `text-xs text-fg-muted`. O status vira `FeedbackBox tone="danger" role="alert"` no erro e `FeedbackBox tone="success" role="status"` no acerto.
- [ ] **Step 5: Verificar** `pnpm vitest run src/features/openings src/components` (PASS), `rg -n "\((s|es|ões)\)" src --glob messages.ts` (vazio), `rg -n "zinc-|emerald-|accent-[345]00|red-[0-9]" src --glob '*.tsx'` (vazio) e os **gates**.
- [ ] **Step 6: Commit** `fix(copy): spell out plurals and restyle the data section`.

---

### Task 6: Prova no navegador

**Files:**
- Modify: `scripts/capture-redesign.mjs`, `README.md`
- Test: o próprio script

**Interfaces:**
- Consumes: a função que restaura o seed com `omit`, `SCENES`, a checagem genérica de cada captura.

- [ ] **Step 1: Cenas novas** em `SCENES`, cada uma com `path` e `ready`:
  - `welcome`: `/` com o seed sem nenhuma chave de dados (só tema e idioma). Pronta quando o `main` tem o título 'Comece por aqui'.
  - `notFound`: `/nada-aqui`. Pronta quando há um `main h1`.
  - `openingNotFound`: `/openings/nao-existe`. Pronta quando há um `main h1`.
  - `queueEmpty`: `/openings/review` com o seed sem o progresso de aberturas. Pronta quando o `EmptyState` da fila aparece.
- [ ] **Step 2: Checagens de Hoje.** Em todas as larguras, a cena `today` tem um único `h1` e o card 'Treino do dia'. Em 390×844, o botão 'Começar treino' termina dentro da primeira tela, sem rolar. Nas cenas `welcome`, `notFound` e `openingNotFound`, há um único `h1`.
- [ ] **Step 3: Rodar** os três passos do README (seed, `pnpm build && pnpm preview`, captura) num diretório novo em `/tmp`. Esperado: 20 cenas × 8 + 6 = 166 imagens e 0 falhas. Abrir as capturas de `today`, `welcome` e `tactics` em 390 e 1440, nos dois temas, e anotar no relatório o que for estranho.
- [ ] **Step 4: README.** Na seção "Browser check", citar a Home no primeiro acesso, as duas páginas não encontradas e a fila vazia.
- [ ] **Step 5: Verificar** os **gates** e `pnpm build`.
- [ ] **Step 6: Commit** `test(ui): capture today, first visit and the empty pages`.
