# Redesign Zugzwang, Fase 3B (Aberturas): plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar a área de Aberturas (catálogo, detalhe, estudo, treino e fila de revisão) ao visual e às regras das fases 1 a 3A, e fechar o que a fase 2 e a 3A deixaram pendente.

**Architecture:** As páginas trocam a marcação antiga pelo kit de `components/ui`. Estudo e Treino passam a usar o `BoardWorkspace`. O treinador de linhas segue o contrato de erro de §7.7: depois de um erro o tabuleiro volta sozinho, e Dica e Ver solução são ações explícitas. As reservas de altura das páginas viram constantes nomeadas em `boardLayout.ts`.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`), react-router-dom 7, react-chessboard 5.12, chess.js, lucide-react, Vitest 5, Testing Library, jsdom 26, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md`, §§3–5, 7.4–7.7, 7.9, 7.10, 8 item 3, 9 e 10.

## Decisões do dono e do plano

- **Tabela "Por abertura" de Onde estou errando** vira cartões abaixo de 64rem e continua tabela no desktop, como Minhas partidas. (dono, 2026-12-15)
- O dono delegou ao plano as cinco pendências da fase 2 (2026-12-15):
  1. **Ordem da configuração de Jogar no celular.** "Começar partida" vai para o fim do cartão "Nova partida", depois da cor e do nível. No desktop continua no rodapé do painel.
  2. **Tabuleiro de prévia.** Continua sem esmaecer, porque esmaecer baixa o contraste das peças e a prévia mostra a cor escolhida.
  3. **"Sua vez" duas vezes.** A vez aparece só na linha de retorno. O painel Partida fica com as ações e o erro do motor.
  4. **Foco quando o tabuleiro trava.** O foco passa para o próprio tabuleiro, que tem nome, em vez de cair no corpo da página.
  5. **Leitor de tela real.** Continua na verificação manual do dono.
- **Estados vazios de Aberturas** (fila de revisão vazia, abertura não encontrada) entram agora, porque as telas são refeitas aqui, como na 3A.
- **Emoji de Aberturas** sai das chaves que cada tarefa toca. Os botões ganham ícones do kit.
- **No treinador, Dica e Ver solução contam erro no lance**, como a dica conta hoje (§7.7 item 5). A Dica passa a destacar só a peça, como em Táticas. Ver solução mostra o lance.

## Global Constraints

- Tudo roda no cliente, sem servidor, sem dependências novas. Fontes e ícones empacotados, nunca de CDN. Lucide só em `ui/icons.ts`.
- Manter os 11 `data-testid` da fase 1 (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`), também `tactics-rating`, `summary-${c}` e `class-count-${c}`.
- Toda string de interface passa por `defineMessages` em `messages.ts` da feature, pt-BR e en, nada hardcoded em JSX. Reutilizar as chaves atuais salvo as mudanças indicadas e apagar as que ficarem sem uso. Resolver o texto no render para acompanhar a troca de idioma.
- Só tokens semânticos no código novo. Conservar a ponte de `src/index.css`. Literais de desenho ficam em `boardTheme.ts` e `labels.ts`. Usar `../../components/ui.tsx` (ou o caminho relativo equivalente) nas páginas.
- Interface 14px/1,5, leitura 15px, título 24px semibold, seção 15px semibold, caixa alta só nos rótulos de estatística de 11px. Mono só em FEN, PGN e linhas cruas.
- Lances visíveis em Aberturas usam `dSan`, `dLabel`, `dMoves` e `dText` de `openings/ui/notation.ts`, sem mono e com números tabulares. Na região viva, SAN simples: `moveLabel(opening, ply, san)` de `model/lines.ts`, sem formatador.
- Setas: usuário em `BOARD_ARROW.accent`, oponente em `BOARD_ARROW.info`, lance correto em `BOARD_ARROW.success`, errado em `BOARD_ARROW.danger`. Comentários em `FeedbackBox`.
- Raio 6px nos controles, 10px nos cards, 999px nas pílulas. Sombra só em tabuleiro e diálogo. 16px entre cards, 24px entre seções. Sem card com borda dentro de card.
- Contraste mínimo 4,5:1 até 14px, 3:1 acima e para ícones. Foco dos controles em acento de 2px com 2px de afastamento. Transições de cor 150ms, respeitar `prefers-reduced-motion`.
- `lg` começa em 64rem (1024px), lateral 72px, conteúdo até 1280px com 24px de respiro. Abaixo disso, topo de 52px e abas inferiores com área segura.
- Pontuação, repetição espaçada (`srs.ts`), escolha da próxima linha, armazenamento, backup e URLs não mudam. O erro do usuário nunca revela o lance do repertório, nem no texto nem nas setas.
- Antes de cada commit executar `pnpm lint && pnpm exec tsc -b && pnpm test` (daqui em diante **gates**, saída 0, sem falhas). Usar a mensagem em inglês indicada e `git add` só nos arquivos da tarefa, mais os consumidores que `tsc -b` exigir, nomeados no relatório. Encerrar a fase com `pnpm build` passando.
- Testes que hoje afirmam classes antigas ou o layout antigo mudam na tarefa que muda a tela. Nenhuma asserção de comportamento é removida sem outra equivalente.

## Review Focus

1. O usuário joga o mesmo lance errado duas vezes no treino. O veredito é lido de novo, e a linha conta um erro só naquele lance (Task 6).
2. O usuário pula ou reinicia a linha enquanto o Stockfish compara os lances. A resposta atrasada não aparece na linha nova (Task 6).
3. O usuário reinicia ou pula a linha durante a pausa antes do lance do oponente. Nenhum lance da linha anterior entra na nova (Task 6).
4. A linha termina num lance do oponente. O resultado é gravado uma vez e a tela mostra a conclusão, sem "Sua vez" (Task 6).
5. No estudo, com o foco numa aba do painel ou na caixa "Mostrar setas", o usuário aperta as setas. Só o controle responde; o lance não muda (Task 5).

## File Map

Caminhos a partir de `src/` salvo `scripts/`. `live` é o único nó `[aria-live="polite"][aria-atomic="true"]` do workspace. `DESKTOP` nos testes é `DESKTOP_QUERY`.

| Arquivos | Responsabilidade |
| --- | --- |
| `components/boardLayout.ts` e teste, `lib/useMediaQuery.ts` | Reservas de altura nomeadas, `TABLET_QUERY` |
| `features/review/{GameReviewView,DrillsView,AnalysisStrip,TrendChart,InsightsView}.tsx`, `review/messages.ts` | Consumir as constantes; "Por abertura" em cartões no celular |
| `features/play/PlayPage.tsx` e teste, `components/Board.tsx` e teste | Pendências da fase 2 |
| `features/openings/ui/common.tsx` | `SideBadge`, `StatusBadge` e `AnalyzeLink` sobre o kit |
| `features/openings/ui/CatalogPage.tsx` | Catálogo |
| `features/openings/ui/OpeningDetailPage.tsx` | Detalhe, árvore de variações, armadilhas |
| `features/openings/ui/StudyPage.tsx` | Estudo no workspace |
| `features/openings/model/training.ts`, `ui/TrainerSession.tsx` | Treinador com o contrato de erro |
| `features/openings/ui/{TrainPage,ReviewQueuePage,NotFound}.tsx` | Configuração do treino, fila, página não encontrada |
| `features/openings/messages.ts`, `features/openings/__tests__/*` | Textos e testes da área |
| `test/redesignSeed.test.ts`, `scripts/capture-redesign.mjs`, `README.md` | Dados e prova no navegador |

## Non-goals

- Fase 4: Home, estados vazios de Táticas, emoji das outras áreas (inclusive a lâmpada de Táticas), revisão geral de textos, toast sobre diálogos.
- Fase 5: remover a ponte de cores, `@source not` para `docs/`, aceite final e os detalhes menores da revisão da 3A (um `buttonClass` comum, nome da coluna de ações, erros de importação no idioma antigo, separadores "·" lidos pelo leitor de tela, `playedBest` em `analyze.ts`, "Abertura desconhecida" até recarregar).
- "Jogar esta abertura" contra o bot e o aviso de saída do repertório na revisão (PRD-6), e o app instalável e offline. São sobras da auditoria, com desenho próprio.
- Não unificar as filas de repetição nem mudar o conteúdo dos cursos (§3).

---

### Task 1: Sobras da fase 3A

**Files:**
- Modify: `src/components/boardLayout.ts`, `src/lib/useMediaQuery.ts`, `src/features/review/{GameReviewView,DrillsView,AnalysisStrip,TrendChart,InsightsView}.tsx`
- Test: `src/components/boardLayout.test.ts`, `src/features/review/__tests__/InsightsView.test.tsx`

**Interfaces:**
- Consumes: `boardSide`, `ANALYSIS_STRIP_HEIGHT` de `AnalysisStrip.tsx` (sai), `DESKTOP_QUERY`.
- Produces:

```ts
// components/boardLayout.ts — px que cada faixa da página soma ao `extraHeight`
export const PAGE_ROWS = {
  backLink: 29,        // link de voltar do PageHeader, com a margem
  twoLineFeedback: 43, // controles e retorno de duas linhas
  tabsAndIntro: 76,    // abas de Partidas e a linha de descrição da aba
  analysisStrip: 60,   // faixa de análise: h-11 e mb-4
} as const
// lib/useMediaQuery.ts
export const TABLET_QUERY = '(min-width: 40rem)'
```

- [ ] **Step 1: Testar as reservas** em `names the rows pages add above the board`: `PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback` é 72, `tabsAndIntro` é 76, `analysisStrip` é 60. Assim os valores atuais não mudam.
- [ ] **Step 2: Testar os cartões** em `InsightsView.test.tsx`, `lists the openings as cards on a phone`. Com `seedMistakes(4, true)` e `setMediaQuery(DESKTOP_QUERY, false)`: nenhuma `table` dentro da seção Por abertura; uma `li` por abertura com o nome; `getAllByText('Erros graves/part.')` tem um item por abertura. Com `DESKTOP_QUERY` verdadeiro: uma `table` com os cinco cabeçalhos atuais.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run boardLayout InsightsView`.
- [ ] **Step 4: Implementar.** `GameReviewView` passa `PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback + (faixa ? PAGE_ROWS.analysisStrip : 0)`. `DrillsView` passa `PAGE_ROWS.tabsAndIntro`. Apagar `ANALYSIS_STRIP_HEIGHT`. `TrendChart` importa `TABLET_QUERY`.
- [ ] **Step 5: Cartões de abertura.** Abaixo de 64rem, `ul` com divisores dentro do mesmo card. Cada item mostra o nome, o link do curso e um `dl` de duas colunas com Partidas, V/E/D, Precisão e Erros graves/part.: rótulo em `text-xs text-fg-muted`, valor tabular. Erros graves a partir de 1 em `text-danger-text`, como na tabela. O desktop não muda.
- [ ] **Step 6: Verificar** `pnpm vitest run src/components src/features/review` (PASS), `rg "extraHeight=\{[0-9]" src` (vazio) e os **gates**.
- [ ] **Step 7: Commit** `refactor(ui): name the page rows above the board and list openings as cards on phones`.

---

### Task 2: Jogar e tabuleiro, pendências da fase 2

**Files:**
- Modify: `src/features/play/PlayPage.tsx`, `src/components/Board.tsx`
- Test: `src/features/play/PlayPage.test.tsx`, `src/components/Board.test.tsx` (criar se não existir)

**Interfaces:**
- Consumes: `DESKTOP_QUERY`, `useMediaQuery`, `setMediaQuery`.
- Produces: o nó nomeado do `Board` (`role="group"` ou `role="img"` com `aria-label`) passa a ter `tabIndex={-1}` e o anel de foco do kit.

- [ ] **Step 1: Testar a configuração** em `puts Start after the choices on a phone`. Com `DESKTOP_QUERY` falso, o `radiogroup` Nível vem antes do botão Começar partida no documento (`compareDocumentPosition`), e os dois estão no mesmo cartão. Com `DESKTOP_QUERY` verdadeiro, Começar partida fica fora do `tabpanel`, como hoje.
- [ ] **Step 2: Testar a vez** em `says whose turn it is once`. No desktop, partida de brancas, depois de um lance do bot: um único texto `Sua vez`, e `turn-status` fica dentro da linha de retorno, não do `tabpanel`. A asserção atual de `turn-status` continua passando.
- [ ] **Step 3: Testar o foco** em `keeps focus on the board when it locks`. Renderizar `Board` interativo, focar uma peça (`[role="button"]` dentro do grupo), renderizar de novo com `interactive={false}`: `document.activeElement` é o `img` com o nome do tabuleiro. Sem foco no tabuleiro, travar não move o foco.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run PlayPage Board`.
- [ ] **Step 5: Implementar Jogar.** No celular, `actions` fica vazio e Começar partida vai para o fim da seção. A linha de vez some do painel; o botão Tentar de novo e o alerta do motor continuam lá. `turn-status` vai para o texto da vez na linha de retorno: o título quando ainda não há lance, o parágrafo quando há.
- [ ] **Step 6: Implementar o foco.** Num `useLayoutEffect` sobre `canInteract`: se o tabuleiro travou e `document.activeElement` está dentro do nó nomeado, focar esse nó com `preventScroll`. (decisão do plano) O efeito de layout roda antes de o navegador tirar o foco do quadrado inerte. `tabIndex={-1}` não cria parada de Tab, então o tabuleiro só de leitura continua fora do Tab (§7.10).
- [ ] **Step 7: Verificar** `pnpm vitest run src/features/play src/components src/features/tactics src/features/analysis` (PASS) e os **gates**.
- [ ] **Step 8: Commit** `fix(play): settle the setup order, the turn line and board focus`.

---

### Task 3: Peças de Aberturas e catálogo

**Files:**
- Modify: `src/features/openings/ui/{common.tsx,CatalogPage.tsx,OpeningDetailPage.tsx}`, `src/features/openings/messages.ts` (common, catalog)
- Test: `src/features/openings/__tests__/{ui.test.tsx,catalog.test.tsx}` (criar o segundo)

**Interfaces:**
- Consumes: `Badge`, `ProgressBar`, `Stat`, `SegmentedControl`, `LinkButton`, `AnalyzeIcon`, `statsForLines`, `statsForOpening`.
- Produces: `SideBadge({ side })` e `StatusBadge({ status })` sobre `Badge size="sm"`. Tons do status: `nova` neutral, `aprendendo` warning, `revisar` info, `em-dia` success. `SideBadge` mantém ♔ e ♚ como conteúdo, com `aria-hidden`. `AnalyzeLink({ fen, className })` vira `LinkButton variant="link" size="sm" icon={AnalyzeIcon}`, com `common.analyze` sem ↗. O `ProgressBar` local sai; os usos passam ao do kit.

- [ ] **Step 1: Escrever** `catalog.test.tsx`, `shows progress and due lines as two stats`. Sem progresso: `progressbar` Linhas aprendidas com `aria-valuenow` 0 e o texto Nada pendente. Treine uma linha nova!. Com uma linha gravada com `due` de ontem: o valor de Para revisar hoje é 1 e há um link Revisar agora para `/openings/review`.
- [ ] **Step 2: Escrever** `filters by colour with a segmented control`. Clicar no radio Pretas deixa só Defesas com Pretas; Todas traz as duas seções. Em `ui.test.tsx`, a consulta `getByRole('button', { name: 'White' })` vira radio.
- [ ] **Step 3: Escrever** `keeps the search hint short`. O placeholder é `Abertura, variação ou ECO` e, em en, `Opening, variation or ECO`. O rótulo do campo continua Buscar aberturas / Search openings. A busca por `Caro-Kann Advance` e o texto sem resultados continuam.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run src/features/openings`.
- [ ] **Step 5: Implementar o catálogo.** `PageHeader` com título e subtítulo atuais. Dois `Stat` em `grid grid-cols-2 gap-4`. Linhas aprendidas: valor `learned`, dica `ofTotal(total)` (de N linhas / of N lines) e `ProgressBar size="sm"`. Para revisar hoje: valor `due`, tom accent quando houver, dica com `LinkButton size="sm" variant="primary"` Revisar agora, ou `nothingDue`. Busca em largura total no celular, com o filtro abaixo; na mesma linha a partir de `sm`. O campo usa as classes do `INPUT_CLASS` de `review/ui.tsx`, copiadas para `common.tsx` como `SEARCH_CLASS`. (decisão do plano) Assim a área de Aberturas não importa de Partidas. Seções com h2 de 15px e descrição em `text-fg-muted`.
- [ ] **Step 6: Implementar o cartão.** `Link` com uma borda (`rounded-card border-line bg-surface`), `hover:border-line-strong` e foco visível. Nome em h3 de 15px, nome em inglês e ECO em `text-xs text-fg-muted`, `SideBadge`, descrição em duas linhas, contagem de variações e linhas, vencidas em `Badge tone="info"` e `ProgressBar size="sm"` com `progressIn(name)`. Apagar `learnedOf`, `pending`, `yourProgress` se ficarem sem uso.
- [ ] **Step 7: Verificar** `pnpm vitest run src/features/openings` (PASS), `rg "zinc|amber|sky-|neutral-[0-9]|accent-[0-9]|red-[0-9]" src/features/openings/ui/{common,CatalogPage}.tsx` (vazio, salvo `CommentBox` e `BackLink`, que saem na Task 7) e os **gates**.
- [ ] **Step 8: Commit** `feat(openings): restyle the catalogue with kit stats, cards and filter`.

---

### Task 4: Detalhe da abertura

**Files:**
- Modify: `src/features/openings/ui/OpeningDetailPage.tsx`, `src/features/openings/messages.ts` (common, detail)
- Test: Create `src/features/openings/__tests__/detail.test.tsx`; Modify `ui.test.tsx`

**Interfaces:**
- Consumes: `PageHeader` com `backTo` e `backLabel`, `LinkButton`, `IconButton`, `FirstIcon`, `PrevIcon`, `NextIcon`, `LastIcon`, `BookIcon`, `TacticsIcon`, `ChevronDownIcon`, `StatusBadge`, `SideBadge`, `AnalyzeLink`.
- Produces: `common.study` Estudar / Study e `common.train` Treinar / Train, sem emoji; `detail.trainLine` e `detail.trainVariation` sem emoji.

- [ ] **Step 1: Escrever** `reads as one column beside the variation tree` (en, `/openings/caro-kann`). h1 Caro-Kann Defense; link de voltar All openings para `/openings`; links Study e Train no cabeçalho. Um único card contém os h2 About, Key ideas e Traps and pitfalls. Outro card tem o h2 How White can attack. Nenhum elemento com `border` e `rounded-card` contém outro com as mesmas classes.
- [ ] **Step 2: Escrever** `opens a trap and its board on request`. A armadilha The ♘d6 mate (watch out!) começa recolhida (`details` sem `open`). Ao abrir, aparecem a descrição e o botão Show on the board. Ao clicar, aparecem o tabuleiro e os botões Start, Back, Forward e End. Back e Forward mudam o contador `n/N`.
- [ ] **Step 3: Escrever** `shows each line's status and actions`. Com uma linha da Advance gravada com `due` de ontem: o item da linha tem o badge Due today, um link Study para `paths.openingStudy('caro-kann', id)` e um link Train this line para `paths.openingTrain('caro-kann', { variation: key })`. O teste de Zerar progresso continua passando.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run detail ui.test`.
- [ ] **Step 5: Implementar a página.** `PageHeader` com voltar para Todas as aberturas, subtítulo com `SideBadge` e `subtitle(en, eco)`, e ações: `LinkButton` Estudar (secondary, `BookIcon`) e Treinar (primary, `TacticsIcon`). Grade `lg:grid-cols-[1fr_1.2fr]`. À esquerda, um card com três partes separadas por `divide-y divide-line`: Sobre (texto de leitura de 15px, aprendidas e `ProgressBar size="sm"`), Ideias-chave (lista) e Armadilhas.
- [ ] **Step 6: Implementar as armadilhas.** Cada uma é `details` com `summary` (nome e `ChevronDownIcon` que gira ao abrir), descrição, lances com figurinas e o botão Ver no tabuleiro / Show on the board (secondary sm). O tabuleiro só monta depois do clique. Tabuleiro só de leitura de até 320px. Quatro `IconButton` com os nomes atuais, contador tabular e `AnalyzeLink`.
- [ ] **Step 7: Implementar a árvore.** Card com título por lado e Zerar progresso (`Button size="sm" variant="ghost"`) nas ações. Lista aninhada sem caixas: itens com divisor e filhos com linha-guia `border-l border-line pl-4`. Cada item mostra o rótulo do lance com figurinas, o nome, `StatusBadge` e a próxima revisão (folha), ou `learned(n, total)` (variação). Na folha, os lances em `text-fg-muted`. Ações como links de ícone: `LinkButton variant="link" size="sm"` Estudar (`BookIcon`) e Treinar esta linha / variação (`TacticsIcon`).
- [ ] **Step 8: Verificar** `pnpm vitest run src/features/openings` (PASS), `rg "zinc|amber|sky-|accent-[0-9]|red-[0-9]|font-mono|⏮|⏭|◀|▶|🎯|📖" src/features/openings/ui/OpeningDetailPage.tsx` (vazio) e os **gates**.
- [ ] **Step 9: Commit** `feat(openings): lay out the opening page in one column with a variation tree`.

---

### Task 5: Estudo no BoardWorkspace

**Files:**
- Modify: `src/features/openings/ui/StudyPage.tsx`, `src/features/openings/messages.ts` (study)
- Test: Create `src/features/openings/__tests__/study.test.tsx`; Modify `ui.test.tsx` (estudo em inglês)

**Interfaces:**
- Consumes: `BoardWorkspace` com `extraHeight`, `PAGE_ROWS`, `ownsKeys`, `keepInView`, `Checkbox`, `IconButton`, `FeedbackBox`, `BOARD_ARROW`, `moveLabel`.
- Produces: seções `'move' | 'moves'`, Jogada / Move e Lances / Moves. Chaves novas: `notInRepertoire(move)` ${move} não faz parte deste repertório. / ${move} isn't part of this repertoire.; `chooseSuggested` Escolha um dos lances indicados. / Choose one of the suggested moves.

- [ ] **Step 1: Preparar o teste.** O mock de `Board` guarda as últimas `props` (`fen`, `arrows`, `onMove`). Testes nos dois idiomas com `setLocale`.
- [ ] **Step 2: Escrever** `reads the move and whose turn after each step` (en, `/openings/caro-kann/study`). No início, o retorno diz Starting position. Step forward to begin. Depois de dois Forward, o retorno tem o título `1...c6` e o texto Opponent's reply, `live` contém `1...c6` e Opponent's reply, e o comentário The Caro-Kann: prepares ...d5 with support from the c-pawn. fica na seção Move. As setas desse ponto são do oponente, em `BOARD_ARROW.info`; um passo antes, do usuário, em `BOARD_ARROW.accent`.
- [ ] **Step 3: Escrever** `marks a move outside the repertoire`. Depois de 1.e4, jogar e7–e5: `onMove` devolve false, o retorno é danger com 1...e5 isn't part of this repertoire. e Choose one of the suggested moves., e há uma seta `e7`–`e5` em `BOARD_ARROW.danger`. Forward apaga o aviso e a seta.
- [ ] **Step 4: Escrever** `leaves the arrows to the control that owns them` (Focus 5), no desktop. Com foco na aba Move, `ArrowRight` seleciona Moves e o lance não muda; com foco em Show arrows, idem; no body, `ArrowRight` avança e `ArrowLeft` volta. Em `ui.test.tsx`, `toHaveClass('text-zinc-500')` vira a classe dos lances adiante do cursor, `text-fg-muted`.
- [ ] **Step 5: Confirmar a falha** com `pnpm vitest run study ui.test`.
- [ ] **Step 6: Montar a página.** `PageHeader` com título `title(name)`, subtítulo `SideBadge`, voltar para a abertura. `extraHeight={PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback}`. `controls`: quatro `IconButton` (Início, Voltar, Avançar, Fim), `Checkbox` Mostrar setas e `AnalyzeLink`. Sem `actions`. Retorno neutral: título com o rótulo do lance atual ou `startPosition`; texto `yourMove`, `opponentReply` ou `endOfLine`. Fora do repertório: danger, com as duas chaves novas. `announcement`: as mesmas frases com SAN simples. (decisão do plano) O comentário fica na seção Jogada e não é lido a cada passo, porque comentários longos tornariam a navegação lenta.
- [ ] **Step 7: Montar as seções.** Jogada: título do estado (h3 de 15px), comentário em `FeedbackBox tone="neutral"` (`comment(label)` e o texto, ou `naturalMove`), e então o lance do repertório com botão primary `play(label)`, as respostas do oponente como botões de largura total (rótulo, nome ou `mainMove`, porcentagem; a escolhida com `border-info bg-info-soft`) ou, no fim da linha, `reachedEnd`, `LinkButton` primary Treinar esta linha e Voltar ao início. Lances: lista de botões com figurinas, atual em `bg-accent-soft text-accent-on-soft`, adiante em `text-fg-muted`, `keepInView` no eixo y, nomes da variação e `tip`. As teclas usam `ownsKeys` e chamam as funções direto, sem `getElementById`.
- [ ] **Step 8: Verificar** `pnpm vitest run src/features/openings` (PASS), `rg "rgba|zinc|sky-|accent-[0-9]|font-mono|⏮|⏭|◀|▶|getElementById" src/features/openings/ui/StudyPage.tsx` (vazio) e os **gates**.
- [ ] **Step 9: Commit** `feat(openings): move the study page into the board workspace`.

---

### Task 6: Treinador de linhas com o contrato de erro

**Files:**
- Modify: `src/features/openings/model/training.ts`, `src/features/openings/ui/TrainerSession.tsx`, `src/features/openings/messages.ts` (trainer, `train.intro`)
- Test: `src/features/openings/__tests__/srs-training.test.ts`; Create `src/features/openings/__tests__/trainer.test.tsx`; Modify `ui.test.tsx` (treino em inglês)

**Interfaces:**
- Consumes: `BoardWorkspace`, `PAGE_ROWS`, `FeedbackBox`, `Spinner`, `EmptyState`, `LinkButton`, `BOARD_ARROW`, `SQUARE_STYLES.hint`, `HintIcon`, `SolutionIcon`, `SkipIcon`, `getEngine`, `moveLabel`.
- Produces: `TrainerSessionProps` sem mudança. `TrainerState` ganha `solutionShown: boolean`, que `advance` zera.

```ts
// model/training.ts — conta erro no lance uma vez, como revealHint
export function revealSolution(state: TrainerState): TrainerState
```

- [ ] **Step 1: Testar o modelo** em `counts hint, solution and wrong moves once per ply`: errar, pedir dica e pedir solução no mesmo lance deixa `mistakesOf` em 1. `revealSolution` liga `solutionShown`, e o próximo lance certo desliga as duas ajudas. Numa linha concluída, nenhuma das duas muda o estado.
- [ ] **Step 2: Preparar o teste de tela.** O mock de `Board` guarda as últimas `props`. `getEngine().analyze` devolve uma promessa controlada. Rota `/openings/caro-kann/train?variation=e4 c6 d4 d5 e5`, em en, clicando em Start training. `afterE4` é `computePositions(STANDARD_START_FEN, ['e4'])[1].fen`.
- [ ] **Step 3: Escrever** `returns to the position after a wrong move without the answer`. Depois de Opponent played 1.e4., jogar e7–e5:

```tsx
expect(accepted).toBe(false)
expect(props.fen).toBe(afterE4)
expect(props.interactive).toBe(true)
expect(props.arrows).toEqual([{ from: 'e7', to: 'e5', color: BOARD_ARROW.danger }])
expect(live).toHaveTextContent("1...e5 isn't the repertoire move.")
expect(live).toHaveTextContent('Try another move.')
expect(verdict).not.toHaveTextContent('c6') // o FeedbackBox do retorno
await act(async () => resolve({ lines: [{ score: { type: 'cp', value: -80 } }] }))
expect(verdict).toHaveTextContent('Stockfish:')
expect(verdict).not.toHaveTextContent('c6')
```

Repetir e7–e5: `live.firstChild` é outro nó, e Mistakes in this line: 1 continua (Focus 1). Jogar c7–c6: aceito, setas vazias. No celular, o veredito vem antes do título Training no documento (§7.9).
- [ ] **Step 4: Escrever** `shows hint and solution only on request`. Dica: `squareStyles` tem `c7` com `SQUARE_STYLES.hint` e o texto The highlighted piece is the one to move. Ver solução: seta `c7`–`c6` em `BOARD_ARROW.success` e `live` com The repertoire move is 1...c6. As duas continuam disponíveis depois de um erro e somam um erro no lance.
- [ ] **Step 5: Escrever** `drops late answers when the line changes` (Focus 2 e 3). Com o motor pendente após um erro, clicar em Skip line e só então resolver: o retorno da linha nova não tem Stockfish:. Com relógio simulado, clicar em Restart line antes de o oponente jogar 1.e4 e avançar 1 s: `props.fen` é `afterE4` e Opponent played 1.e4. aparece uma vez, sem lance a mais. Ao trocar de linha, `live` é o mesmo nó.
- [ ] **Step 6: Escrever** `records a line that ends on the opponent's move once` (Focus 4). Renderizar `TrainerSession` direto com `{ ...getLines(getOpening('italian')!)[0], id: 'test-line', sans: ['e4', 'e5'] }` e `pickNext={() => null}`. Jogar e2–e4 e esperar o 1...e5 do oponente: `loadProgress()[line.id].reps` é 1, o retorno é success Perfect! Line completed without mistakes. e não há Your turn.
- [ ] **Step 7: Confirmar a falha** com `pnpm vitest run srs-training trainer ui.test`.
- [ ] **Step 8: Implementar o lance.** Errado: devolve false, conta o erro como hoje e guarda a tentativa para a seta danger. Some quando o usuário joga de novo. Dica e Ver solução ficam ativas na vez do usuário até serem usadas, inclusive depois de um erro. A comparação do Stockfish continua, abortada ao errar de novo, ao acertar, ao trocar de linha e ao desmontar. A pausa do oponente é cancelada ao trocar de linha. O workspace não remonta entre linhas; o estado da linha reinicia por linha e tentativa.
- [ ] **Step 9: Implementar o retorno.** `announcementKey` conta as tentativas erradas da linha.

| Estado | Tom | Título | Texto |
| --- | --- | --- | --- |
| vez do oponente | neutral | `opponentMoving` | `Spinner size="sm" decorative` |
| sua vez | neutral | `opponentPlayed(label)`: Oponente jogou ${label}. / Opponent played ${label}.; `yourTurn` no lance 0 | `playAs(side)`, ou `hintText` com a dica |
| erro | danger | `wrongTitle(label)`: ${label} não é o lance do repertório. / ${label} isn't the repertoire move. | `tryAnother`: Tente outro lance. / Try another move.; com o motor, `engineReason(mine, book)`: Stockfish: seu lance ${mine}, o do repertório ${book}. Tente outro lance. / Stockfish: your move ${mine}, the repertoire move ${book}. Try another move. |
| solução | info | `solutionTitle(label)`: O lance do repertório é ${label}. / The repertoire move is ${label}. | `playIt`: Jogue-o no tabuleiro. / Play it on the board. |
| concluída | success sem erros, warning com erros | `perfect` ou `withMistakes(n)` | `nextReview(box, due)` |

`hintText`: A peça destacada é a que deve se mover. / The highlighted piece is the one to move. Na região viva, os mesmos textos com SAN simples e sem a avaliação do motor, que só aparece na tela. Apagar `wrongBefore`, `wrongAfter`, `tryAgain`, `engineLoading`, `engineError`, `engineHeader`, `yourMoveEval` e `bookEval`. Tirar ✅, 💡, ↺ e → de `perfect`, `hint`, `restart` e `nextLine`. `train.intro`: a frase final passa a ser Se errar, o tabuleiro volta e você tenta de novo; Dica e Ver solução ajudam quando você pedir. / If you miss, the board goes back and you try again; Hint and Show solution help when you ask.
- [ ] **Step 10: Montar o workspace.** `extraHeight={PAGE_ROWS.backLink + PAGE_ROWS.twoLineFeedback}`. `actions`: na linha, Dica (`HintIcon`), Ver solução (`SolutionIcon`), Reiniciar linha e Pular linha (`SkipIcon`); ao concluir, Próxima linha (primary), Repetir esta linha, Estudar esta linha (`LinkButton` ghost) e o rótulo de saída (ghost). Seção Treino / Training: abertura com `SideBadge`, variação do oponente revelada, erros nesta linha e da sessão, `AnalyzeLink`. Seção Linha / Line: lances até agora com figurinas e o comentário do último lance (`about(label)`) em `FeedbackBox`; ao concluir, nome e lances da linha. Sessão encerrada: `EmptyState` com `CheckIcon`, `sessionDone`, a mensagem final, `linesCompleted` e o botão de saída.
- [ ] **Step 11: Verificar** `pnpm vitest run src/features/openings` (PASS), `rg "rgba|zinc|amber|red-[0-9]|accent-[0-9]|font-mono|❌|✅|💡|↺|→" src/features/openings/ui/TrainerSession.tsx src/features/openings/messages.ts` (só os que restam em `train` e `review`, que saem na Task 7) e os **gates**.
- [ ] **Step 12: Commit** `feat(openings): retry repertoire moves right after a mistake`.

---

### Task 7: Configuração do treino, fila de revisão e página não encontrada

**Files:**
- Modify: `src/features/openings/ui/{TrainPage,ReviewQueuePage,NotFound,common}.tsx`, `src/features/openings/messages.ts` (train, review, notFound)
- Test: Create `src/features/openings/__tests__/pages.test.tsx`; Modify `ui.test.tsx`

**Interfaces:**
- Consumes: `PageHeader`, `Radio`, `Select`, `Checkbox` com `indeterminate`, `Button`, `LinkButton`, `EmptyState`, `Card`, `TacticsIcon`, `CheckIcon`, `OpeningsIcon`, `TrainerSession` da Task 6.
- Produces: `BackLink` e `CommentBox` saem de `common.tsx`.

- [ ] **Step 1: Escrever** `chooses how the opponent plays with kit controls`. Os três modos são radios Uma variação específica, Escolher várias variações e Aleatório (ponderado), em tiles clicáveis por inteiro. Desmarcar uma folha deixa a variação pai com `indeterminate` verdadeiro. Limpar desabilita Começar treino e mostra Selecione pelo menos uma variação. O combobox Variação do oponente continua.
- [ ] **Step 2: Escrever** `shows today's queue or an empty state`. Sem linhas vencidas: h1 Para revisar hoje, um `EmptyState` com Nenhuma linha pendente para hoje. e o link Escolher uma abertura para treinar. Com duas linhas vencidas da Caro-Kann: o botão Revisar 2 linhas, um card com o nome e o `SideBadge`, e cada linha com nome, lances e `atrasada desde` ou `hoje`. Clicar no botão mostra o h1 Revisão do dia e o tabuleiro.
- [ ] **Step 3: Escrever** `explains a missing opening`. `/openings/xyz` e `/openings/xyz/study` mostram h1 Abertura não encontrada, o texto e o link Ver todas as aberturas.
- [ ] **Step 4: Confirmar a falha** com `pnpm vitest run pages ui.test`.
- [ ] **Step 5: Implementar a configuração.** `PageHeader` com `title(name)`, `SideBadge` e voltar para a abertura. Card `howWillPlay(side)` com `intro`. Modos como tiles de `Radio` com descrição, iguais aos níveis de Jogar: o tile inteiro aceita clique e o radio é o único controle de teclado. `Select` com o rótulo `variationLabel`. Marcar todas e Limpar em `Button size="sm" variant="ghost"`. A árvore usa `Checkbox` com `indeterminate` e linha-guia. Rodapé com Começar treino (primary, `TacticsIcon`) e a contagem. Prévia das linhas, até quatro, com figurinas. Na sessão, o mesmo cabeçalho e o `TrainerSession`.
- [ ] **Step 6: Implementar a fila e o resto.** `PageHeader` com voltar para Todas as aberturas e a ação Revisar N linhas (primary, `TacticsIcon`). Um card por abertura, com as linhas separadas por divisores. Vazia: `EmptyState` com `CheckIcon` e `LinkButton` para o catálogo. Na sessão, `PageHeader` com `sessionTitle` e `inQueue(n)`. `NotFound`: `PageHeader` com `title`, subtítulo `body` e voltar para o catálogo com o rótulo `link`. Apagar `BackLink` e `CommentBox`. Tirar 🎯 e 🎉 de `start`, `reviewN` e `nothingDue`.
- [ ] **Step 7: Verificar** `pnpm vitest run src/features/openings` (PASS), `rg "zinc|amber|sky-|neutral-[0-9]|accent-[0-9]|red-[0-9]|rgba|font-mono" src/features/openings -g '*.tsx' -g '!__tests__'` (vazio), `rg "📖|🎯|💡|✅|❌|🎉|↗|↺|⏮|⏭|◀|▶|→" src/features/openings/ui src/features/openings/messages.ts` (vazio) e os **gates**.
- [ ] **Step 8: Commit** `feat(openings): rebuild the training setup, review queue and not-found page`.

---

### Task 8: Verificação da fase

**Files:**
- Modify: `scripts/capture-redesign.mjs`, `src/test/redesignSeed.test.ts`, `README.md`
- Saída local: `/tmp/zz-shots-3b/`, fora do Git.

**Interfaces:**
- Consumes: `SCENES`, `TEXT`, `WORKSPACES`, `WITH_ACTIONS`, `measurePage`, `checkLayout`, `mobileGeometry`, `checkMobileFit`, `liveState`, `checkSingleLive` e os fluxos de erro do script.
- Produces: 134 imagens e `report.json`.

- [ ] **Step 1: Ampliar os dados.** Gravar progresso em três linhas da Caro-Kann: duas na caixa 1 com `due` de ontem e uma na caixa 2 com `due` daqui a três dias, sempre relativas ao dia em que a semente é gerada. Afirmar que `dueLines(OPENINGS, progress, today)` tem exatamente duas. `pnpm vitest run redesignSeed` PASS.
- [ ] **Step 2: Ampliar as cenas.** Acrescentar `opening` (`/openings/caro-kann`), `study` (`/openings/caro-kann/study`, dois passos à frente), `trainSetup` (`/openings/caro-kann/train`), `train` (Advance, Começar treino, esperar a vez do usuário) e `queue` (`/openings/review`). `study` e `train` entram em `WORKSPACES`, e `train` em `WITH_ACTIONS`. `setup` só exige ações a partir de 1024px, por causa da Task 2. São 16 cenas × 4 larguras × 2 temas, mais `wrong`, `drill-wrong` e `train-wrong` em 390px nos dois temas.
- [ ] **Step 3: Acrescentar as verificações da fase**, todas gravadas em `report.json`:
  - **Erro no treino (390×844, com e sem movimento reduzido).** Depois de 1.e4, clicar e7 e e5. A região viva lê 1...e5 não é o lance do repertório. Com `scrollY` 0, o tabuleiro e a primeira linha do veredito ficam visíveis juntos. Seta e7–e5, posição igual, nenhuma seta nem texto com c6, e c7–c6 aceito sem outro botão. Capturar logo após o veredito.
  - **Estudo e treino (1024×768 e 1440×900).** Tabuleiro, retorno e controles dentro da janela.
  - **Teclado (1440×900, pt-BR e en).** No estudo, `ArrowRight` na aba Jogada abre Lances sem mudar o lance; no body, avança um. Em Jogar, focar uma peça, jogar e2–e4 por cliques e, na vez do bot, `document.activeElement` é o tabuleiro com nome.
  - **Região viva (pt-BR e en).** Um único nó em `study` e `train`; o treino lê o lance do oponente e a vez.
  - **Celular (390×844).** Em Onde estou errando, a seção Por abertura não tem `table`. Em Jogar, Começar partida vem depois do nível. No catálogo, `labels whole` passa.
- [ ] **Step 4: Executar** `pnpm test && pnpm lint && pnpm exec tsc -b && pnpm build`, depois `mkdir -p /tmp/zz-shots-3b && ZZ_CAPTURE_SEED=/tmp/zz-shots-3b/seed.json pnpm vitest run redesignSeed`, `pnpm preview --host 127.0.0.1 --port 4173 --strictPort` em outro terminal e `node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots-3b`. Esperado: 134 imagens, zero erros no console e zero falhas, inclusive as duas `openings / labels whole` que vinham da fase 2.
- [ ] **Step 5: Olhar as imagens** das cinco telas de Aberturas, de Jogar e de Onde estou errando nos dois temas e nas quatro larguras: sem texto cortado, sem card dentro de card, sem vão morto ao lado do tabuleiro, contraste legível. Corrigir o que falhar na tarefa dona e repetir o Step 4.
- [ ] **Step 6: Atualizar** a seção Browser check do `README.md` se comandos ou cenas citados mudarem.
- [ ] **Step 7: Commit** `test(ui): cover the openings area in the browser round`. Relatar comandos, contagens, caminhos, tamanho do JS e do CSS com gzip antes e depois, e pendências.

## Verificação manual do dono

Fora dos critérios de conclusão do agente.

- Treinar uma linha de verdade, errando de propósito, no computador e no celular.
- Estudar uma abertura inteira pelo teclado.
- Ouvir o estudo, o treino e uma partida em Jogar com leitor de tela real.
