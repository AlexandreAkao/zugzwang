# Erros do adversário — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** mostrar quantos erros sérios do adversário o usuário puniu, dar esse contexto aos exercícios e parar de guardar os registros completos do adversário.

**Architecture:** um módulo puro (`chances.ts`) deriva as chances de uma revisão ou de uma entrada antiga do índice. A entrada passa a guardar as chances das duas cores e só os erros do usuário. Uma migração converte o que já está salvo, sem motor. As telas leem só o índice.

**Tech Stack:** React 19, TypeScript, Vitest, chess.js (já no projeto). Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-26-chances-do-adversario-design.md`

**Execução:** nativa, nesta sessão, na branch `revisao/chances-do-adversario`, com um revisor independente no fim.

## Global Constraints

- Chance: lance do adversário Erro, Perdeu ou Blunder; chance de vitória do usuário depois dele ≥ 60% na curva objetiva; resposta existente e não `forced`.
- Punida: a resposta não é Erro, Perdeu nem Blunder.
- Tipos: `mate` (`allowed_mate`), `material` (`hanging_piece`, `material_loss`, `bad_trade`), `other`. Nessa ordem de prioridade.
- Porcentagem só a partir de 5 chances.
- Partidas com `source: 'bot'` ficam fora de `computeInsights`; continuam nos exercícios.
- Formato do backup, classes, precisão, fila diária e intervalos não mudam.
- Textos em pt-BR e en, no tom das telas atuais.

## Review Focus

1. Cor trocada numa partida cuja análise foi despejada: a partida volta a "não revisada", nunca mostra erros da outra cor (Tarefa 2).
2. Cor voltando para "—": nada se perde, e escolher a mesma cor de novo não exige análise (Tarefa 2).
3. Índice com entrada malformada (`mistakes` ausente): a migração a deixa como está e converte as outras (Tarefa 3).
4. Só partidas contra o bot: estado vazio com o motivo, sem divisão por zero, também em Hoje (Tarefa 4).
5. PGN ilegível ou apagado ao abrir o exercício: o exercício funciona sem o contexto (Tarefa 5).

---

### Task 1: Derivar as chances

**Files:** Create `src/features/review/chances.ts`; Modify `types.ts` (`ReviewIndexEntry`), `analyze.ts` (`toIndexEntry`); Test `__tests__/chances.test.ts`

**Interfaces — Produces:**
- `type ChanceKind = 'mate' | 'material' | 'other'`; `const CHANCE_KINDS: ChanceKind[]`; `interface ChanceRecord { ply: number; kind: ChanceKind; taken: boolean }` em `types.ts`, com `ply` = lance do adversário.
- `ReviewIndexEntry.chances?: ByColor<ChanceRecord[]>` (chave = quem recebeu a chance) e `ReviewIndexEntry.mistakesOf?: Color`.
- `chancesOfReview(moves: MoveReview[]): ByColor<ChanceRecord[]>`
- `chancesOfEntry(entry: ReviewIndexEntry): ByColor<ChanceRecord[]>`
- `keepMistakesOf(entry: ReviewIndexEntry, color: Color | null): ReviewIndexEntry`
- `toIndexEntry(review: GameReview, color?: Color | null): ReviewIndexEntry`

- [ ] Testes: três erros do adversário (punido, devolvido, com menos de 60%) dão `[{taken: true}, {taken: false}]`; último lance da partida não conta; resposta `forced` não conta; prioridade dos tipos; `chancesOfEntry(entrada antiga)` igual a `chancesOfReview` na partida de referência (`fixtures/`); `toIndexEntry(review, 'white')` só tem erros das brancas, `mistakesOf: 'white'` e chances das duas cores; sem cor, guarda os dois lados sem `mistakesOf`.
- [ ] Ver falhar; implementar; ver passar; commit `feat(review): record the chances the opponent's mistakes gave`.

### Task 2: Entrada por cor e troca de cor

**Files:** Modify `store.ts`, `GamesView.tsx` (`ColorSelect`), `importGames.ts` (`importGames`, `detectColors`); Test `__tests__/chances.test.ts`

**Interfaces — Produces:** `setPlayerColor(gameId: string, color: Color | null): StoredGame | undefined` em `store.ts`: grava a cor e alinha a entrada.

- [ ] Testes: `saveReview` de partida com cor guarda só esse lado; cor definida depois reduz a entrada sem análise guardada; trocar a cor com análise refaz a entrada; trocar sem análise remove a entrada; `null` não muda a entrada.
- [ ] `loadReview` e `syncIndexEntry` refazem a entrada quando `mistakesOf` existe e difere da cor salva.
- [ ] Ver falhar; implementar; ver passar; commit `feat(review): keep only the player's mistakes in the index`.

### Task 3: Migração 3

**Files:** Create `src/features/review/compactIndex.ts`; Modify `src/migrations.ts` (`DATA_VERSION = 3`); Test `__tests__/chances.test.ts`, `openings/__tests__/legacy.test.ts`

**Interfaces — Produces:** `compactIndex(storage: BackupStorage): void`; lança erro se a gravação falhar, para o passo ser repetido na próxima abertura.

- [x] Testes: índice antigo migrado dá o mesmo placar e os mesmos `buildPuzzles`; estados dos exercícios intactos; entrada malformada e partida sem cor mantêm os erros; falha de gravação não registra a versão 3.
- [x] Ver falhar; implementar; ver passar; commit `feat(review): convert saved reviews to the smaller index`.

### Task 4: Cartão e bot fora das estatísticas

**Files:** Modify `insights.ts`, `InsightsView.tsx`, `messages.ts`, `labels.ts`; Test `insights.test.ts`, `InsightsView.test.tsx`, `src/features/home` (se houver número afetado)

**Interfaces — Produces:** `Insights.chances: { total: number; taken: number; missed: Record<ChanceKind, number> }`; `Insights.gamesAgainstBot: number`; `LABELS.chanceKind: Record<ChanceKind, string>`.

- [x] Testes: placar somado de duas partidas; 4 chances sem porcentagem, 5 com; sem chance, sem cartão; botão "Treinar n" leva a `/review/train?chance=material`; bot fora das contas e com a linha própria; só bot mostra o vazio com o motivo.
- [x] Ver falhar; implementar; ver passar; commit `feat(insights): show how many of the opponent's mistakes were punished`.

### Task 5: Contexto no exercício

**Files:** Modify `drills.ts`, `DrillsView.tsx`, `lib/paths.ts`, `messages.ts`; Test `DrillsView.test.tsx`

**Interfaces — Produces:** `Puzzle.chance: ChanceKind | null`; `DrillFilter.chance?: ChanceKind`; `QUERY.chance`; `opponentMoveBefore(pgn: string, ply: number): { san: string; from: string; to: string; moveNumber: number; color: Color } | null` em `pgn.ts`.

- [x] Testes: o exercício de chance mostra "O adversário jogou 18...♛e7" e a região viva lê "Qe7"; o tabuleiro marca o lance; erro sem chance continua como hoje; `?chance=mate` filtra e "Limpar filtros" volta; PGN ilegível mostra o exercício sem contexto.
- [x] Ver falhar; implementar; ver passar; commit `feat(drills): show the opponent's mistake a drill comes from`.

### Task 6: Conferência

**Files:** Modify `README.md`, `README.pt-BR.md`

- [x] Medir o índice nas 11 partidas: abaixo de 5.700 caracteres por partida. Resultado: 5.282 (antes, 9.600); a migração dá as mesmas chances e os mesmos 67 exercícios que refazer as revisões.
- [x] Olhar no navegador as duas telas em 1440×900 e 390×844, claro e escuro, pt-BR e en.
- [x] READMEs; suíte inteira, lint, tipos e build; revisor independente; corrigir o que ele achar. Ele achou dois problemas importantes e cinco menores, todos corrigidos e com teste.
