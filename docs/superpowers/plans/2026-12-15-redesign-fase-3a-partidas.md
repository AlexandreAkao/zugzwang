# Redesign Zugzwang, Fase 3A (Partidas): plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Levar toda a área de Partidas (lista, importar, revisão de partida, onde estou errando, treinar meus erros) ao visual e às regras das fases 1 e 2.

**Architecture:** `ReviewPage` vira uma rota de layout com um cabeçalho e quatro abas que não remontam ao trocar de aba; cada view entrega sua ação ao cabeçalho por um portal. A revisão de partida sai das abas e usa o `BoardWorkspace`, que ganha um slot abaixo do tabuleiro e uma reserva de altura declarada pela página. "Treinar meus erros" usa o mesmo workspace e o contrato de erro de §7.7, com a conferência assíncrona do motor.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`), react-router-dom 7, react-chessboard 5.12, chess.js, lucide-react, Vitest 5, Testing Library, jsdom 26, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md`, §§3–5, 7.3–7.7, 7.9, 7.10, 8 item 3, 9 e 10.

**Recorte (decisão do plano):** o item 3 de §8 junta duas áreas que não dependem uma da outra, Partidas (5 telas) e Aberturas (5 telas), cada uma do tamanho da fase 2. Este plano cobre Partidas e as peças comuns. Aberturas vira a fase 3B, com plano próprio escrito depois que esta entrar em `main`.

## Global Constraints

- Tudo roda no cliente, sem servidor, sem dependências novas. Fontes e ícones empacotados, nunca de CDN. Lucide só em `ui/icons.ts`.
- Manter os 11 `data-testid` da fase 1 (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`), também `tactics-rating`, `summary-${c}` e `class-count-${c}`.
- Toda string de interface passa por `defineMessages` em `messages.ts` da feature, pt-BR e en, nada hardcoded em JSX. Reutilizar as chaves atuais salvo as mudanças indicadas e apagar as que ficarem sem uso. Resolver o texto no render para acompanhar a troca de idioma.
- Só tokens semânticos no código novo. Conservar a ponte de `src/index.css`. Literais de desenho ficam em `boardTheme.ts` e `labels.ts`. Usar `../../components/ui.tsx` nas páginas.
- Interface 14px/1,5, leitura 15px, título 24px semibold, seção 15px semibold, caixa alta só nos rótulos de estatística de 11px. Mono só em FEN, PGN e linhas cruas. SAN visível com `displaySan`/`fig`/`figLine` e números tabulares. Na região viva, SAN sem figurinas.
- Raio 6px nos controles, 10px nos cards, 999px nas pílulas. Sombra só em tabuleiro e diálogo. 16px entre cards, 24px entre seções. Sem card com borda dentro de card.
- Contraste mínimo 4,5:1 até 14px, 3:1 acima e para ícones. Foco dos controles em acento de 2px com 2px de afastamento. Transições de cor 150ms, respeitar `prefers-reduced-motion`.
- `lg` começa em 64rem (1024px), lateral 72px, conteúdo até 1280px com 24px de respiro. Abaixo disso, topo de 52px e abas inferiores com área segura.
- Pontuação, agendamento, limite diário de exercícios novos, classificação, motor, armazenamento, backup e URLs não mudam.
- Antes de cada commit executar `pnpm lint && pnpm exec tsc -b && pnpm test` (daqui em diante **gates**, saída 0, sem falhas). Usar a mensagem em inglês indicada e `git add` só nos arquivos da tarefa, mais os consumidores que `tsc -b` exigir, nomeados no relatório. Encerrar a fase com `pnpm build` passando.
- Testes que hoje afirmam classes antigas ou o layout antigo mudam na tarefa que muda a tela. Nenhuma asserção de comportamento é removida sem outra equivalente.

## Review Focus

1. O usuário filtra por "Revisadas" sem ter nenhuma. Aparece uma frase, não uma tabela vazia (Task 4).
2. Na revisão, o foco está numa aba do painel ou num seletor e o usuário aperta as setas. Só o controle responde; o lance não muda (Task 8).
3. A análise termina enquanto o usuário navega pelos lances. A faixa acima do tabuleiro continua no lugar e nada pula na tela (Task 8).
4. O usuário apaga uma partida pelo teclado. O foco vai para a lista, não se perde no topo da página (Task 4).
5. O usuário sai do exercício ou limpa os filtros enquanto o motor confere o lance. A resposta atrasada não registra resultado nem altera o exercício novo (Task 9).

## File Map

Caminhos a partir de `src/` salvo `scripts/`. `live` é o único nó `[aria-live="polite"][aria-atomic="true"]` do workspace. `DESKTOP` nos testes é `DESKTOP_QUERY`.

| Arquivos | Responsabilidade |
| --- | --- |
| Novos `lib/ownsKeys.ts`, `lib/keepInView.ts` e testes ao lado | Regra de atalhos e rolagem de um item dentro da sua lista |
| `lib/useMediaQuery.ts` | Exportar `DESKTOP_QUERY` |
| Novo `components/ui/LinkButton.tsx`; `components/ui/{Tabs,PageHeader}.tsx`, `tabStyles.ts`, `index.ts`, `icons.ts`, `index.css` | Link com aparência de botão, abas que rolam, cabeçalho em linha |
| Novo `components/boardLayout.ts`; `components/BoardWorkspace.tsx` e teste | Medida do tabuleiro, slot `below` |
| `features/analysis/AnalysisPage.tsx` | Passar a usar os helpers extraídos |
| `features/review/ReviewPage.tsx`, novo `HeaderActions.tsx` e `__tests__/ReviewPage.test.tsx` | Rotas, cabeçalho único, abas, ação da aba |
| `features/review/GamesView.tsx` | Tabela e cards de partidas |
| `features/review/ImportView.tsx` | Três formas de importar e relatório |
| `features/review/InsightsView.tsx`, novo `TrendChart.tsx` | Ponto fraco, estatísticas, gráficos, piores posições |
| `features/review/EvalGraph.tsx`, `components/boardTheme.ts` | Gráfico de avaliação |
| `features/review/GameReviewView.tsx`, novos `AnalysisStrip.tsx`, `MoveDetails.tsx`, `ReviewMoveList.tsx`, `ReviewSummary.tsx` | Revisão de partida, hoje 671 linhas num arquivo |
| `features/review/DrillsView.tsx` | Treinar meus erros |
| `features/review/{ui.tsx,messages.ts,format.ts}` | Helpers e textos da área |
| `test/redesignSeed.test.ts`, `scripts/capture-redesign.mjs`, `README.md` | Dados e prova no navegador |

## Non-goals

- Fase 3B: catálogo, detalhe, estudo, treino e fila de Aberturas, o texto de busca cortado em 390px, a captura de Treino de abertura após um erro e as setas e spinners de `StudyPage` e `TrainerSession`.
- Fase 4: Home, estados vazios de Táticas e Aberturas, guardas por nulidade em `EmptyState`, emoji das outras áreas (inclusive a lâmpada de Táticas), revisão geral de textos, toast sobre diálogos.
- Fase 5: remover a ponte de cores, `@source not` para `docs/`, aceite final.
- Não mudar o registro de falha quando o motor não consegue conferir um lance em "Treinar meus erros": hoje conta como erro e §7.7 item 5 manda manter. Fica anotado para o dono decidir à parte.

---

### Task 1: Peças compartilhadas

**Files:**
- Create: `src/lib/ownsKeys.ts`, `src/lib/keepInView.ts`, `src/components/ui/LinkButton.tsx`
- Modify: `src/lib/useMediaQuery.ts`, `src/components/BoardWorkspace.tsx:23-25`, `src/components/ui/{Tabs.tsx,tabStyles.ts,PageHeader.tsx,index.ts}`, `src/index.css`, `src/features/analysis/AnalysisPage.tsx:69-76,598-617`
- Test: Create `src/lib/{ownsKeys,keepInView}.test.ts`; Modify `src/components/ui/__tests__/{Tabs,Button,Card}.test.tsx`

**Interfaces:**
- Consumes: `BUTTON_BASE` e `BUTTON_VARIANTS: Record<ButtonVariant, string>` de `buttonClasses.ts`; a lógica atual de `KEY_OWNERS`/`ownsKeys` e de `MoveList` em `AnalysisPage.tsx`; o `useLayoutEffect` de `Tabs`.
- Produces:

```ts
// lib/useMediaQuery.ts
export const DESKTOP_QUERY = '(min-width: 64rem)'
// lib/ownsKeys.ts — true quando o alvo tem as próprias setas, Home e End
export function ownsKeys(target: EventTarget | null): boolean
// lib/keepInView.ts — rola só `scroller`, o mínimo para `item` caber com `slack` px de folga
export function keepInView(scroller: HTMLElement, item: HTMLElement, axis: 'x' | 'y', slack?: number): void
// components/ui/LinkButton.tsx
export interface LinkButtonProps { to: string; variant?: ButtonVariant; size?: 'sm' | 'md'; icon?: LucideIcon; title?: string; className?: string; children: ReactNode }
export function LinkButton(props: LinkButtonProps): React.JSX.Element // padrões 'secondary' e 'md', iguais a Button
// PageHeaderProps ganha
documentTitle?: string   // título da aba do navegador; padrão `title`
inlineActions?: boolean  // ações ao lado do título em qualquer largura
```

- [ ] **Step 1: Testar os helpers.** Em `ownsKeys.test.ts`, `only composite controls own the arrows`: true para input, select, textarea, filho de `[role="tablist"]`, de `[role="radiogroup"]` e de `dialog`; false para button, `[role="slider"]`, `document.body` e null. Em `keepInView.test.ts`, com `getBoundingClientRect` simulado, scroller y 100–140 e item 130–150: `scrollTop` passa de 0 a 10; item 90–110: cai 10; item inteiro: não muda. No eixo x, scroller 0–100, item 90–130, slack 4: `scrollLeft` 34.
- [ ] **Step 2: Testar o kit.** Em `Button.test.tsx`, `LinkButton looks like the button of the same variant`:

```tsx
render(<MemoryRouter><LinkButton to="/review" variant="primary" size="sm" icon={ImportIcon}>Importar</LinkButton></MemoryRouter>)
const link = screen.getByRole('link', { name: 'Importar' })
expect(link).toHaveAttribute('href', '/review')
expect(link).toHaveClass('bg-accent', 'h-8', 'px-3')
expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
```

Em `Card.test.tsx`, `PageHeader can name the document apart from the heading`: com `title="Partidas"` e `documentTitle="Importar partidas"`, h1 `Partidas` e `document.title` `Importar partidas · Zugzwang`. `PageHeader keeps inline actions beside the title`: raiz com `flex-row` e sem `flex-col`. Em `Tabs.test.tsx`, `LinkTabs brings the current route into view`: quatro links, rota do último, retângulos simulados como no teste `shows an active last tab on mount`; `nav.scrollLeft > 0` ao montar, e volta a 0 depois de clicar no primeiro.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run ownsKeys keepInView Button Card Tabs`. Esperado FAIL por módulos e props ausentes.
- [ ] **Step 4: Extrair os helpers.** Mover a regra de `AnalysisPage` para `ownsKeys` sem alterar os seletores. `keepInView` usa `clientTop`/`clientHeight` (ou `clientLeft`/`clientWidth`) como os dois códigos atuais. `Tabs` chama `keepInView(list, tab, 'x', 4)`, `MoveList` de Análise chama com `'y'` e mantém `scrollTop = 0` no índice 0. `BoardWorkspace` importa `DESKTOP_QUERY`.
- [ ] **Step 5: Escrever `LinkButton`** como `Link` com as classes de `Button`. Não passar `<Button>` dentro de `<Link>`. `LinkTabs` observa `useLocation().pathname` e traz `[aria-current="page"]` para dentro da lista com folga 4.
- [ ] **Step 6: Sombra de continuação** nas abas sublinhadas. Declarar em `index.css` `@utility tabs-underline` com cinco fundos, da frente para trás: a linha de base de 1px atual; duas coberturas de 40px em `var(--color-page)` para transparente, à esquerda e à direita, com `background-attachment: local`; duas sombras de 12px em `var(--color-line-strong)` para transparente, com `scroll`. Usar a classe em `TAB_VARIANTS.underline.list` no lugar do gradiente atual. (decisão do plano) CSS puro: a sombra some sozinha no fim da rolagem, sem ouvir eventos.
- [ ] **Step 7: Verificar** `pnpm vitest run src/lib src/components src/features/analysis` (PASS) e os **gates**.
- [ ] **Step 8: Commit** `feat(ui): share link buttons, scrolling link tabs and key ownership`.

---

### Task 2: BoardWorkspace com altura declarada e slot abaixo do tabuleiro

**Files:**
- Create: `src/components/boardLayout.ts`, `src/components/boardLayout.test.ts`
- Modify: `src/components/BoardWorkspace.tsx`, `src/components/BoardWorkspace.test.tsx`

**Interfaces:**
- Consumes: `BoardWorkspaceProps<K>` atual e `DESKTOP_QUERY` da Task 1.
- Produces: `boardSide(players: boolean, extraHeight?: number): string` em `boardLayout.ts`. `BoardWorkspaceProps` ganha `below?: ReactNode` e `extraHeight?: number` (px além do cabeçalho das páginas da fase 2, padrão 0).

- [ ] **Step 1: Testar a medida** em `reserves the page chrome above the board`:

```ts
expect(boardSide(false)).toBe('clamp(320px, 100vh - 220px, 640px)')
expect(boardSide(true)).toBe('clamp(320px, 100vh - 272px, 640px)')
expect(boardSide(true, 72)).toBe('clamp(320px, 100vh - 344px, 640px)')
```

- [ ] **Step 2: Testar o slot** em `puts the below slot after the actions on a phone and under the controls on desktop`. Com tabuleiro, retorno, controles, ações, `below` e duas seções: no celular a ordem no documento é retorno, controles, ações, `below`, título A; no desktop `below` fica na coluna do tabuleiro, depois dos controles e fora do painel (`tabpanel.closest` não o contém). Ao cruzar a largura, `live` é o mesmo nó.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run boardLayout BoardWorkspace`.
- [ ] **Step 4: Implementar.** A grade passa a ser calculada a partir de `boardSide(...)`. O painel continua limitado por `boardSide(false)`, para não encolher junto com o tabuleiro. (decisão do plano) O piso de 320px evita um tabuleiro ilegível em janelas baixas; abaixo de 540px de altura a página rola. Documentar no componente que `below` troca de lugar na árvore entre as larguras, então o estado dele mora na página.
- [ ] **Step 5: Verificar** `pnpm vitest run boardLayout BoardWorkspace tactics play analysis` (PASS) e os **gates**.
- [ ] **Step 6: Commit** `feat(board): let pages reserve height and place content under the board`.

---

### Task 3: Um cabeçalho e quatro abas em Partidas

**Files:**
- Create: `src/features/review/HeaderActions.tsx`, `src/features/review/__tests__/ReviewPage.test.tsx`
- Modify: `src/features/review/{ReviewPage,GamesView,ImportView,InsightsView,DrillsView,ui}.tsx`, `src/features/review/messages.ts` (IMPORT.back)
- Test: `src/App.test.tsx`, `src/features/review/__tests__/{DrillsView.test.tsx,testUtils.ts}`

**Interfaces:**
- Consumes: `PageHeader` com `documentTitle` e `inlineActions`, `LinkTabs`, `LinkButton` da Task 1.
- Produces: `HeaderActions({ children }: { children: ReactNode }): ReactPortal | null`, que lê o nó do slot por `useOutletContext<HTMLElement | null>()` e devolve null fora do layout. `seedMistakes(count: number, varied?: boolean): StoredGame` em `__tests__/testUtils.ts`, que é o `seed` atual de `DrillsView.test.tsx` movido sem mudar os dados. `TabIntro({ children }: { children: ReactNode })` em `ui.tsx`: parágrafo `mb-4 text-fg-muted` no topo do corpo da aba.

- [ ] **Step 1: Escrever** `keeps one header and the clicked tab focused`. Renderizar `ReviewPage` em `/review/*` sem partidas salvas.

```tsx
expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Partidas')
const tabs = within(screen.getByRole('navigation', { name: 'Partidas' }))
expect(tabs.getAllByRole('link').map((a) => a.textContent)).toEqual(['Minhas partidas', 'Importar', 'Onde estou errando', 'Treinar meus erros'])
const drills = tabs.getByRole('link', { name: 'Treinar meus erros' })
drills.focus(); fireEvent.click(drills)
expect(drills).toHaveFocus()
expect(drills).toHaveAttribute('aria-current', 'page')
expect(document.title).toBe('Treinar meus erros · Zugzwang')
expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
```

- [ ] **Step 2: Escrever** `changes the header action with the tab`. Em `/review` o cabeçalho tem o link Importar partidas para `/review/import`; em `/review/import` e `/review/train` não tem ação; em `/review/mistakes`, depois de `seedMistakes(1)`, tem `Treinar meus erros (1)` para `/review/train`. Em `game review has no tabs`, `/review/game/unknown` não mostra a navegação Partidas. Em `App.test.tsx`, acrescentar `['/review/import', 'Importar partidas']` e `['/review/mistakes', 'Onde estou errando']`.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run ReviewPage App.test`.
- [ ] **Step 4: Montar o layout.** `game/:id` fica fora; as quatro views ficam sob uma rota de layout com `PageHeader title={PAGE.nav} documentTitle={<título da aba>} inlineActions`, `LinkTabs` sublinhada com o mesmo nome e `Outlet` com o nó do slot. Os títulos de aba do navegador continuam os de hoje (`GAMES.title`, `IMPORT.title`, `INSIGHTS.title`, `DRILLS.title`). (decisões do plano) O layout persistente mantém o foco na aba clicada. As ações ficam ao lado do título também no celular, com `size="sm"`, para as abas não pularem de altura quando a ação muda.
- [ ] **Step 5: Adaptar as views.** Tirar o `PageHeader` das quatro, passar o subtítulo para `TabIntro` e a ação para `HeaderActions`. Apagar `IMPORT.back`. O corpo de cada view muda nas tarefas seguintes.
- [ ] **Step 6: Verificar** `pnpm vitest run src/features/review src/App.test.tsx` (PASS) e os **gates**.
- [ ] **Step 7: Commit** `feat(review): put the games area under one header with link tabs`.

---

### Task 4: Minhas partidas

**Files:**
- Modify: `src/features/review/GamesView.tsx`, `src/features/review/ui.tsx` (`ResultBadge`), `src/features/review/messages.ts` (GAMES)
- Test: `src/features/review/__tests__/GamesView.test.tsx`

**Interfaces:**
- Consumes: `LinkButton`, `DESKTOP_QUERY`, `SegmentedControl<Filter>`, `Select`, `Badge`, `IconButton`, `EmptyState`, `FeedbackBox`, `requestConfirm`, `toast(message: string)`.
- Produces: `ResultBadge({ result, color })` com a mesma assinatura, agora sobre `Badge` (win success, loss danger, demais neutral). `INPUT_CLASS: string` em `ui.tsx` para campos de texto: `h-10 w-full rounded-control border border-line bg-surface px-3 text-sm text-fg placeholder:text-fg-muted focus:border-line-strong`.

- [ ] **Step 1: Reescrever o teste de exclusão** como `it.each([['cards', false], ['table', true]])('deletes from the %s and keeps focus in the list', …)`, chamando `setMediaQuery(DESKTOP_QUERY, desktop)`. A linha é `getByText('Magnus').closest(desktop ? 'tr' : 'li')`. Manter as asserções atuais de armazenamento e diálogo e acrescentar (Focus 4):

```tsx
expect(screen.getByRole('region', { name: 'Minhas partidas' })).toHaveFocus()
expect(getToast()?.message).toBe('Partida excluída.')
expect(screen.queryAllByRole('table')).toHaveLength(desktop ? 1 : 0)
```

- [ ] **Step 2: Escrever** `says when a filter has no games` (Focus 1). Com duas partidas sem revisão, clicar no radio `Revisadas (0)`: aparece `Nenhuma partida neste filtro.`, sem tabela nem lista; `Todas (2)` traz as duas de volta. Em `sets the colour from the list`, mudar o seletor `Sua cor nesta partida` para Pretas e conferir `getGame(id)?.playerColor`. Em `asks for usernames with a labelled field`, com partida sem cor, o campo `Seus nomes de usuário` existe e o resultado da detecção tem `role="status"`.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run GamesView`.
- [ ] **Step 4: Implementar a lista.** Desktop: tabela com as sete colunas atuais dentro de um card de borda única, cabeçalho `text-fg-muted` sem caixa alta, linhas com divisor, abertura quebrando linha em vez de cortar. Abaixo de 64rem: `ul` de cards `padding="sm"` com jogadores e `ResultBadge`, depois abertura, depois data, origem (`Badge size="sm"`) e estado, e por fim cor, revisar e excluir. Renderizar uma das duas. Revisar é `LinkButton size="sm"`, primary se falta revisar. Excluir é `IconButton` com `DeleteIcon`, ghost. Estado: `text-success-text` e contagem de blunders em `text-danger-text`.
- [ ] **Step 5: Implementar o resto.** Filtros em `SegmentedControl` nomeado por `GAMES.filterLabel` (Filtrar partidas / Filter games). Lista dentro de `section` com `aria-label={GAMES.title}` e `tabIndex={-1}`, que recebe foco depois de excluir. Sem partidas: `EmptyState` com `GamesIcon`, ação Importar partidas e secundária Jogar contra o Stockfish. (decisão do plano) Os estados vazios desta área entram agora porque as telas são refeitas aqui. Aviso de cor: `FeedbackBox tone="warning"` com campo rotulado. Chaves novas: `noneInFilter`, `filterLabel`, `deleted` (Partida excluída. / Game deleted.), `usernamesLabel`.
- [ ] **Step 6: Verificar** `pnpm vitest run GamesView ReviewPage` (PASS), `rg "zinc|amber|emerald|red-|🗑" src/features/review/GamesView.tsx` (vazio) e os **gates**.
- [ ] **Step 7: Commit** `feat(review): show games as a table or cards with clear filters`.

---

### Task 5: Importar

**Files:**
- Modify: `src/features/review/ImportView.tsx`, `src/features/review/messages.ts` (IMPORT)
- Test: `src/features/review/__tests__/{ImportView,quota}.test.tsx`

**Interfaces:**
- Consumes: `INPUT_CLASS`, `ResultBadge` da Task 4, `LinkButton`, `Select`, `Button` com `loading`, `FeedbackBox`.
- Produces: nada para as tarefas seguintes.

- [ ] **Step 1: Escrever** `announces each import error beside its form`. PGN `isto não é uma partida` e clique em Importar PGN: dentro do card do PGN há um `alert` com `Partida 1: PGN inválido ou mal formatado` e o texto continua no campo. Com `fetchLichessGames` rejeitando `new Error('falhou')`, o `alert` fica no card do Lichess e o botão volta a ficar ativo. Editar o campo do mesmo card limpa o erro. Em `labels the usernames field`, `getByLabelText('Seus nomes de usuário')` encontra o campo.
- [ ] **Step 2: Confirmar a falha** com `pnpm vitest run ImportView quota`.
- [ ] **Step 3: Implementar.** Card de nomes no topo, depois `grid gap-4 lg:grid-cols-3`. Textarea do PGN com `font-mono text-xs` e altura que iguala os cards no desktop. Abrir arquivo vira rótulo com aparência de botão secondary sm, `ImportIcon` e anel `focus-within`, texto sem o emoji. Número de partidas em `Select label={t.recentGames} controlSize="sm"`. Busca com `Button loading`, texto Buscando… / Fetching…. Erros em `FeedbackBox tone="danger" role="alert"`. Relatório: card com foco e rolagem como hoje, lista com divisores `border-line`, avisos em `text-warning-text`, revisar com `LinkButton size="sm" variant="primary"`.
- [ ] **Step 4: Verificar** `pnpm vitest run ImportView quota` (PASS, inclusive foco no relatório e cota cheia), `rg "zinc|amber|red-[0-9]|📄" src/features/review/{ImportView.tsx,messages.ts}` (vazio) e os **gates**.
- [ ] **Step 5: Commit** `feat(review): rebuild the import page with inline errors`.

---

### Task 6: Onde estou errando

**Files:**
- Create: `src/features/review/TrendChart.tsx`, `src/features/review/__tests__/InsightsView.test.tsx`
- Modify: `src/features/review/InsightsView.tsx`, `src/features/review/ui.tsx` (remover `Bar`, criar `ClassBadge`), `src/features/review/messages.ts` (INSIGHTS, COMMON)
- Test: `src/features/review/__tests__/DrillsView.test.tsx` (links de Insights), `src/tokens.test.ts`

**Interfaces:**
- Consumes: `Stat`, `ProgressBar`, `Card`, `EmptyState`, `LinkButton`, `BOARD_ARROW`, `CLASS_COLOR`, `CLASS_TEXT`.
- Produces: `ClassBadge({ cls, children, className }: { cls: MoveClass; children?: ReactNode; className?: string })`: pílula preenchida com `CLASS_COLOR[cls]`, tinta `var(--zz-class-fg)`, `ClassGlyph` e `children` ou `classLabel[cls]`. `TrendChart({ points }: { points: TrendPoint[] })`. `COMMON.analyzeOnBoard` e `INSIGHTS.analyze` sem a seta ↗, que vira `AnalyzeIcon`.

- [ ] **Step 1: Escrever** `draws the insights with the kit`. Com `seedMistakes(4, true)`: `progressbar` `Abertura` com `aria-valuenow` 100 e `Meio-jogo` com 0 (erros graves por 100 lances), e barras para os motivos presentes; `class-count-${c}` continua presente para as 10 classes sem `forced`; com `counts: { white: { mistake: 3, inaccuracy: 1 } }` gravado no índice, aparece o card do ponto fraco com `border-l-danger`; nenhum `section` com borda contém outro elemento com as classes `border` e `rounded-card`.
- [ ] **Step 2: Escrever** `names every game in the trend and fits the phone`. `TrendChart` com três pontos (win, loss, draw): três links com nome `data vs adversário: precisão`, `href` de `paths.reviewGame`; `viewBox` `0 0 360 180` no celular e `0 0 1000 200` no desktop; nenhum atributo `fill` ou `stroke` com `#`. Com um ponto, mostra `trendNeedTwo`.
- [ ] **Step 3: Confirmar a falha** com `pnpm vitest run InsightsView`.
- [ ] **Step 4: Implementar a página.** Ponto fraco: `Card` com `border-l-[3px] border-l-danger`, rótulo e nome, link do curso. Cinco `Stat` em `grid-cols-2 lg:grid-cols-5`, blunders por partida em danger a partir de 1. Barras com `ProgressBar size="sm"`: fases danger, motivos warning, peças info, com o rótulo do item como `aria-label`. Tabela por abertura com tokens. Evolução e classes em cards.
- [ ] **Step 5: Implementar as piores posições** como seção com h2 de 15px e uma grade de `Card padding="sm"` (1, 2 e 3 colunas), sem card externo. Tabuleiro de até 240px, só de leitura, seta jogada em `CLASS_COLOR` e melhor em `BOARD_ARROW.success`, `ClassBadge`, SAN sem mono.
- [ ] **Step 6: Implementar `TrendChart`** com classes `stroke-line`, `fill-fg-muted`, `stroke-line-strong`, `stroke-accent` (média) e `fill-success|danger|fg-muted` (pontos). (decisões do plano) A média passa de verde para a cor de destaque, para não se confundir com vitória; ajustar `trendHelp` para "Linha laranja" / "Orange line". Dois `viewBox`, porque o atual reduz os números a 4px no celular. O `svg` usa `role="group"`, já que contém links.
- [ ] **Step 7: Medir o lance selecionado.** Em `tokens.test.ts`, acrescentar a `keeps class text and filled badges legible`: `contrast(hex(b, 'class-'+c+'-text'), mix(hex(b,'accent'), hex(b,'surface'), 0.14)) >= 4.5`. Já passa (mínimo 6,3:1); protege a lista de lances da Task 8.
- [ ] **Step 8: Verificar** `pnpm vitest run InsightsView DrillsView tokens` (PASS), `rg "zinc|emerald|amber|red-[0-9]|#[0-9a-f]{6}|rgba" src/features/review/{InsightsView,TrendChart}.tsx` (vazio) e os **gates**.
- [ ] **Step 9: Commit** `feat(review): restyle the insights with kit stats, bars and charts`.

---

### Task 7: Gráfico de avaliação

**Files:**
- Modify: `src/features/review/EvalGraph.tsx`, `src/components/boardTheme.ts`
- Test: Create `src/features/review/__tests__/EvalGraph.test.tsx`

**Interfaces:**
- Consumes: `EVAL_BAR` de `boardTheme.ts`.
- Produces: `EvalGraphProps` ganha `valueText: string` (descrição do lance selecionado, para `aria-valuetext`); `height` passa a ter padrão 96. `EVAL_GRAPH = { cursor: '#c8702a', guide: '#8a857d' } as const` em `boardTheme.ts`.

- [ ] **Step 1: Escrever** `is one tab stop with mouse-only markers`. Com 11 valores, `selected={3}`, `valueText="3... Nf6"` e dois marcadores: `slider` com `tabIndex` 0, `aria-valuenow` 3 e `aria-valuetext` `3... Nf6`; os marcadores são botões com `tabIndex` -1 e não são descendentes do `slider`; clicar num marcador chama `onSelect` uma vez com o seu lance; clicar em 500 de 1000px chama com 5. Em `keeps phase labels inside`, com `endgame: 11` de 11, o rótulo Final tem `right-full`; com `middlegame: 3`, tem `left-full`.
- [ ] **Step 2: Confirmar a falha** com `pnpm vitest run EvalGraph`.
- [ ] **Step 3: Implementar.** Contêiner relativo com o `slider` preenchendo a área e os marcadores por cima. Fundo `EVAL_BAR.black`, área `EVAL_BAR.white`, guia e cursor de `EVAL_GRAPH`. (decisões do plano) Cores fixas, porque o gráfico representa brancas e pretas, como a barra de avaliação; o cursor tem 3:1 sobre as duas. Os marcadores saem do Tab porque "Erro anterior" e "Próximo erro" já levam o teclado até eles. Rótulos de fase em 11px sobre `bg-surface text-fg-muted`, virados para a esquerda quando a marca passa de 75% da largura. As setas continuam com a página.
- [ ] **Step 4: Verificar** `pnpm vitest run EvalGraph reviewProgress` (PASS) e os **gates** (passar `valueText` no consumidor atual).
- [ ] **Step 5: Commit** `feat(review): make the evaluation graph one keyboard stop`.

---

### Task 8: Revisão de partida no BoardWorkspace

**Files:**
- Create: `src/features/review/{AnalysisStrip,MoveDetails,ReviewMoveList,ReviewSummary}.tsx`, `src/features/review/__tests__/GameReviewView.test.tsx`
- Modify: `src/features/review/GameReviewView.tsx`, `src/features/review/{messages.ts,format.ts,ui.tsx}`, `src/features/analysis/AnalysisPage.tsx` (usar `asSentence`)
- Test: `src/features/review/__tests__/{reviewProgress,strictMode}.test.tsx`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `BoardWorkspace` com `below` e `extraHeight`, `ownsKeys`, `keepInView`, `EvalGraph` com `valueText`, `ClassBadge`, `LinkButton`, `useReviewRunner` e `RunStatus` sem alteração, `renderReasons(reasons, locale): string[]`, `LABELS.classSentence/classHelp`, `isMistakeMove`.
- Produces:

```ts
// format.ts — acrescenta ponto se a frase não terminar em . ! ou ?
export function asSentence(text: string): string
// format.ts — "Alice 1-0 Bob", "Alice ½-½ Bob"; "Ana × Bia" quando result é '*'
export function gameTitle(white: string, black: string, result: string): string
// AnalysisStrip.tsx
interface AnalysisStripProps { status: RunStatus; progress: { done: number; total: number }; error: string | null; storageWarning: boolean; hasReview: boolean; isPreview: boolean; canResume: boolean; onStart: () => void; onCancel: () => void }
export function AnalysisStrip(props: AnalysisStripProps): React.JSX.Element | null
// MoveDetails.tsx — seção Lance, sem card próprio
export function MoveDetails(props: { ply: number; move: MoveReview | undefined; san: string | undefined; evalText: string | null; showBefore: boolean; onToggleBefore: () => void; analyzing: boolean; playerColor: Color | null }): React.JSX.Element
// ReviewMoveList.tsx
export function ReviewMoveList(props: { parsed: ParsedGame; review: GameReview | null; ply: number; shown: boolean; onSelect: (ply: number) => void }): React.JSX.Element
// ReviewSummary.tsx
export function ReviewSummary(props: { game: StoredGame; review: GameReview | null; settings: ReviewSettings; status: RunStatus; onSettings: (s: ReviewSettings) => void; onStart: () => void }): React.JSX.Element
```

- [ ] **Step 1: Testar a composição** em `reads the verdict before the summary`, com a partida `SCHOLAR_PGN` revisada e salva, jogador de pretas, `ply=6`, nos dois idiomas. Usar o mapa do motor de `sounds mistake jumps…`.

```tsx
expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Alice 1-0 Bob')
expect(screen.getByRole('link', { name: c.myGames })).toHaveAttribute('href', '/review')
expect(screen.getByTestId('move-class')).toHaveTextContent(l.classSentence.blunder(displaySan('Nf6')))
expect(live).toHaveTextContent(l.classSentence.blunder('Nf6'))
expect(live).toHaveTextContent(t.turn.white)
```

A ordem no documento é `move-class`, botão Próximo lance, `slider`, títulos Lance, Lances, Resumo. No desktop são três abas com esses nomes, e o `slider` fica fora do painel.
- [ ] **Step 2: Testar as teclas** em `leaves the arrows to the control that owns them` (Focus 2), no desktop. Com foco na aba Lance, `ArrowRight` seleciona Lances e o lance atual não muda; com foco no combobox Análise, idem; com foco no `slider` e com foco no body, o lance avança um. `Ctrl+ArrowRight` e `End` no último lance não chamam `preventDefault`.
- [ ] **Step 3: Testar a faixa** em `keeps the strip in place when the analysis ends` (Focus 3). Partida nova: a faixa mostra o progresso e Pausar; ao terminar, o mesmo nó continua na página com Análise do Stockfish concluída. e sem botão. Desmontar e abrir de novo: sem faixa. Em todos os estados há no máximo um botão entre Analisar com Stockfish, Retomar análise e Reanalisar; com a revisão salva, Reanalisar está em Resumo. Os seletores ficam desabilitados durante a análise. `storageWarning` mostra a faixa com o aviso.
- [ ] **Step 4: Testar os erros.** `notFound` e `pgnUnreadable` têm h1 com a mensagem, link para Minhas partidas e uma frase de ajuda. As asserções atuais de `reviewProgress`, `strictMode` e `App.test` continuam valendo, com os botões renomeados abaixo.
- [ ] **Step 5: Confirmar a falha** com `pnpm vitest run GameReviewView reviewProgress strictMode`.
- [ ] **Step 6: Dividir o arquivo** nos quatro componentes e montar a página. Cabeçalho: `gameTitle`, voltar para Minhas partidas, subtítulo com `Badge` do resultado para o usuário (só se a cor é conhecida), data e cor jogada; a abertura aparece ali a partir de `lg` e sempre no topo de Resumo. (decisão do plano) Assim o cabeçalho cabe no celular sem empurrar o tabuleiro. `topPlayer`/`bottomPlayer` são as etiquetas atuais com 32px de altura, sem as classes de grade. `extraHeight={72}`: 29px do link de voltar e 43px dos controles e do retorno de duas linhas.
- [ ] **Step 7: Montar o retorno.** `FeedbackBox` com tom por classe: success para brilliant, great, best, excellent; neutral para good, book, forced; warning para inaccuracy; danger para mistake, miss, blunder. Se `isMistakeMove(move)` e o tom seria success ou neutral, warning. Título: `ClassGlyph` e `classSentence` com figurina, dentro do nó `move-class`. Texto: a primeira de `renderReasons` ou `classHelp`. Lance 0: `startPosition`. Sem análise: SAN e `waiting` ou `noAnalysis`. Altura mínima de 79px no celular e 58px no desktop, para os controles não mudarem de lugar a cada lance. `announcement`: frase da classe com SAN simples, razão e vez (`GAME.turn` {white: 'Vez das brancas.' / 'White to move.', black: 'Vez das pretas.' / 'Black to move.'}), sem a vez na posição final de partida encerrada. Nunca incluir progresso.
- [ ] **Step 8: Montar controles, ações e seções.** `controls`: cinco `IconButton` iguais aos de Análise, com os nomes e títulos atuais. `actions`: Erro anterior, Próximo erro (primary) e Abrir na análise (`LinkButton` ghost), todos `sm`, textos sem setas. `below`: `EvalGraph` e `graphHelp`. Lance: número, SAN e `ClassBadge`, fase em `Badge`, razões, tabela de avaliação, melhor linha e resposta em `FeedbackBox` success e danger, e os botões atuais, com `aria-pressed` em Ver posição antes do lance. Lances: lista com `keepInView`, seleção `bg-accent-soft text-accent-on-soft`, caixa própria `max-h-64` no celular e rolagem do painel no desktop, legenda em `details`. Resumo: abertura, tabela `summary-${c}`, os dois `Select` e Reanalisar. Seta do melhor lance em `BOARD_ARROW.success`.
- [ ] **Step 9: Montar a faixa.** Uma linha de até 44px com borda única, sem `Card`: estado à esquerda, botão à direita, e na análise a `ProgressBar size="sm"` e a nota de prévia em `text-xs`. Visível quando `status !== 'done' || progress.total > 0 || storageWarning`. (decisão do plano) Com a revisão já salva ela não aparece, e profundidade, linhas e Reanalisar passam para Resumo. `GAME.done` vira Análise do Stockfish concluída. / Stockfish analysis complete.
- [ ] **Step 10: Verificar** `pnpm vitest run src/features/review src/features/analysis src/App.test.tsx` (PASS), `rg "zinc|emerald|amber|red-[0-9]|rgba|⏮|⏭|⇅" src/features/review/{GameReviewView,AnalysisStrip,MoveDetails,ReviewMoveList,ReviewSummary}.tsx` (vazio) e os **gates**.
- [ ] **Step 11: Commit** `feat(review): move the game review into the board workspace`.

---

### Task 9: Treinar meus erros com nova tentativa imediata

**Files:**
- Modify: `src/features/review/DrillsView.tsx`, `src/features/review/messages.ts` (DRILLS), `src/features/review/ui.tsx` (remover `LinkButton` e `StatTile`)
- Test: `src/features/review/__tests__/DrillsView.test.tsx`

**Interfaces:**
- Consumes: `BoardWorkspace` com uma seção, `below` e `extraHeight`; `checkDrillMove`, `recheckDrillMove`, `recordDrillResult`, `introduceDrill` e `duePuzzles` sem alteração; `BOARD_ARROW`, `SQUARE_STYLES.hint`, `ClassBadge`.
- Produces: estado do exercício em `DrillSession`, sem remontar o workspace entre exercícios:

```ts
interface DrillRun {
  puzzle: Puzzle
  phase: 'solving' | 'checking' | 'correct' | 'revealed'
  fen: string                 // puzzle.fen, ou a posição jogada em checking e correct
  tried: { from: string; to: string; san: string } | null
  wrong: { from: string; to: string; san: string; reason: { kind: 'played' } | { kind: 'notBest'; winLoss: number } | { kind: 'unverified' } } | null
  verdict: 'best' | 'good' | 'alsoGood' | null
  hint: boolean               // anel visível
  hinted: boolean             // já pediu dica; vai para o registro
  errors: number
  recorded: boolean
}
```

- [ ] **Step 1: Preparar o teste.** O mock de `Board` guarda as últimas `props` e mantém o botão atual que joga e2–e4. `getEngine` é simulado com uma promessa controlada. Textos pelos dois idiomas com `setLocale`.
- [ ] **Step 2: Escrever** `keeps the move while checking and returns the board after a wrong one`. Um exercício (posição inicial, melhor e2e4, jogado d2d4). Jogar a2–a3:

```tsx
expect(accepted).toBe(true)
expect(props.fen).toBe(afterA3)
expect(props.interactive).toBe(false)
expect(live).toHaveTextContent(m.checkingTitle('a3'))
await act(async () => resolve(losing))  // { type: 'cp', value: -400 }
expect(props.fen).toBe(puzzleFen)
expect(props.interactive).toBe(true)
expect(props.lastMove).toBeNull()
expect(props.arrows).toEqual([{ from: 'a2', to: 'a3', color: BOARD_ARROW.danger }])
expect(live).toHaveTextContent(m.wrongTitle('a3'))
expect(live).not.toHaveTextContent('e4')
expect(Object.values(loadDrillStates())[0]).toMatchObject({ box: 0, attempts: 1, successes: 0, lastResult: 'fail' })
```

Repetir a2–a3: `live.firstChild` é outro nó e o registro não muda. Jogar d2–d4: `accepted` é false, a posição não muda, razão `played`. Jogar e2–e4 sem clicar em nada: `accepted` true, seta some, registro igual ao do primeiro erro. Repetir o caso com `REDUCED_MOTION_QUERY` ativa.
- [ ] **Step 3: Escrever** `ignores an engine answer that arrives after leaving` (Focus 5). Com filtro na URL e o motor conferindo, clicar em Limpar filtros e só então resolver: `loadDrillStates()` não tem tentativa registrada, o exercício novo está em `solving` e sem seta.
- [ ] **Step 4: Escrever** `keeps the live region from one puzzle to the next` (dois exercícios: resolver, Próximo, mesmo nó `live`, novo enunciado anunciado) e `shows hint and solution only on request`: dica destaca e2 com `SQUARE_STYLES.hint`, continua disponível depois de um erro e some ao errar; Ver solução desenha e2–e4 em `BOARD_ARROW.success`, registra falha e anuncia a solução; resolver depois da dica grava `box: 0, successes: 1`. Os testes atuais de filtros, limite diário e contagem continuam.
- [ ] **Step 5: Confirmar a falha** com `pnpm vitest run DrillsView`.
- [ ] **Step 6: Implementar o lance.** Lance ilegal devolve false e não conta, como hoje. `best` e `good` concluem na hora. `played` devolve false e mostra o erro sem trocar a posição. `unknown` mostra a posição jogada, bloqueia o tabuleiro e consulta o motor; a rejeição devolve `puzzle.fen` já interativo. Motor indisponível conta como erro, como hoje, com a razão `unverified`. Abortar a consulta ao trocar de exercício e ao desmontar, e ignorar respostas abortadas. Registrar só o primeiro resultado, com `hinted`. Apagar o botão Tentar de novo.
- [ ] **Step 7: Implementar o retorno.** `announcementKey={run.errors}`.

| Estado | Tom | Título | Texto |
| --- | --- | --- | --- |
| solving | neutral | `toMove` | `findBest`, ou `hintText` com a dica |
| checking | info | `checkingTitle(san)`: Analisando ${san}… / Checking ${san}… | `Spinner size="sm" decorative` |
| erro | danger | `wrongTitle(san)`: ${san} não é o melhor lance. / ${san} isn’t the best move. | played: Foi o lance da partida. Tente outro. / That was the move from the game. Try another one. · notBest: Perde ${loss}% de chance de vitória. Tente outro. / Loses ${loss}% winning chances. Try another one. · unverified: `fbTryAnother` |
| correct | success | `fbBest`, `fbGood` ou `fbAlsoGood` | nenhum |
| revealed | danger | `solutionShown`: Solução exibida. / Solution shown. | `solution` e o melhor lance |

`hintText`: A peça destacada é a que deve se mover. / The highlighted piece is the one to move. Apagar `fbPlayed`, `fbNotBest`, `fbNotExpected`, `fbChecking` e `retry`.
- [ ] **Step 8: Montar a página.** `panelLabel` e seção única Problema / Puzzle, com adversário, fase, abertura, avaliação antes do erro, exercícios restantes, aviso do limite diário e, ao terminar, solução, lance da partida com `ClassBadge` (corrige a cor ilegível de `DrillsView.tsx:328`) e motivos em `Badge`. Links Ver na partida e Analisar no tabuleiro ficam na seção. `actions`: Dica (`HintIcon`), Ver solução (`SolutionIcon`), Pular; ao terminar, Próximo primary. `extraHeight={76}`, a altura das abas e da descrição. `below`: os quatro `Stat` em `grid-cols-2 lg:grid-cols-4`. (decisão do plano) Abaixo do tabuleiro nos dois tamanhos, para não empurrá-lo; Para hoje usa accent, não danger, porque ter exercícios não é erro. Com filtro ativo, a linha de descrição dá lugar ao nome do filtro e ao link Limpar filtros.
- [ ] **Step 9: Estados sem exercício.** Os mesmos quatro `Stat` acima de um `EmptyState`: nenhum exercício (Minhas partidas e Importar), nada no filtro, tudo em dia com a próxima revisão. Textos sem 🎉 e sem 💡.
- [ ] **Step 10: Verificar** `pnpm vitest run src/features/review` (PASS), `rg "zinc|emerald|amber|sky-|neutral-[0-9]|red-[0-9]|accent-[0-9]|rgba|font-mono" src/features/review -g '*.tsx' -g '!__tests__'` (só o `font-mono` do PGN em `ImportView`), `rg "StatTile|retry" src/features/review -g '!__tests__'` (vazio) e os **gates**.
- [ ] **Step 11: Commit** `feat(review): retry personal drills right after a mistake`.

---

### Task 10: Verificação da fase

**Files:**
- Modify: `scripts/capture-redesign.mjs`, `src/test/redesignSeed.test.ts`, `README.md`
- Saída local: `/tmp/zz-shots-3a/`, fora do Git.

**Interfaces:**
- Consumes: `SCENES`, `TEXT`, `WORKSPACES`, `WITH_ACTIONS`, `measurePage`, `checkLayout`, `wrongFlow`, `liveState`, `checkSingleLive` e `keyboardAnalysis` do script.
- Produces: 92 imagens e `report.json`.

- [ ] **Step 1: Ampliar os dados.** Terceira partida `1. d4 d5 2. c4 e6 *` salva como Bob × Carol, `1-0`, jogador de brancas, revisada com `fakeEngine()` pelo mesmo caminho da primeira, para haver duas partidas na evolução. Atualizar a contagem para 3 e afirmar `buildPuzzles(listGames(), loadIndex())` com exatamente um exercício (3... Nf6, melhor g7g6). `pnpm vitest run redesignSeed` PASS.
- [ ] **Step 2: Ampliar as cenas.** Acrescentar `games` (`/review`, Alice visível), `import` (`/review/import`), `insights` (`/review/mistakes`, `class-count-blunder` visível) e `drills` (`/review/train`, tabuleiro interativo). Incluir `review` e `drills` em `WORKSPACES` e `WITH_ACTIONS`. São 11 cenas × 4 larguras × 2 temas, mais `wrong` e `drill-wrong` em 390px nos dois temas.
- [ ] **Step 3: Acrescentar as verificações da fase**, todas gravadas em `report.json`:
  - **Erro no exercício (390×844, com e sem movimento reduzido).** Clicar a7, a6. O registro da região viva contém Analisando a6 antes de a6 não é o melhor lance. Com `scrollY` 0, topo do tabuleiro abaixo do cabeçalho e primeira linha do veredito acima da barra inferior. Seta a7–a6, posição de volta, e g7–g6 aceito sem outro botão. Capturar logo após o veredito.
  - **Revisão (390×844, `?ply=6`).** `scrollY` 0 e a primeira linha de `move-class` acima da barra inferior.
  - **Revisão (1024×768 e 1440×900).** Tabuleiro, veredito inteiro e controles dentro da janela. Do lance 0 ao 7 por cliques em Próximo lance, o topo do botão varia no máximo 1px.
  - **Abas (390×844).** Nas quatro rotas, a aba ativa está inteira dentro da lista, `scrollWidth > clientWidth` e o topo da navegação é igual nas quatro.
  - **Teclado (1440×900, pt-BR e en).** Na revisão, `ArrowRight` na aba Lance abre Lances sem mudar o lance; no body, avança um. Em Partidas, Enter numa aba mantém o foco nela. Excluir pelo teclado devolve o foco à lista.
  - **Região viva (pt-BR e en).** Um único nó em `review` e `drills`; a revisão lê a classe do lance com SAN simples e a vez.
- [ ] **Step 4: Executar** `pnpm test && pnpm lint && pnpm exec tsc -b && pnpm build`, depois `mkdir -p /tmp/zz-shots-3a && ZZ_CAPTURE_SEED=/tmp/zz-shots-3a/seed.json pnpm vitest run redesignSeed`, `pnpm preview --host 127.0.0.1 --port 4173 --strictPort` em outro terminal e `node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots-3a`. Esperado: 92 imagens, zero erros no console e só as duas falhas já conhecidas `openings / labels whole`, que a fase 3B resolve.
- [ ] **Step 5: Olhar as imagens** das cinco telas nos dois temas e nas quatro larguras: sem texto cortado, sem card dentro de card, sem vão morto ao lado do tabuleiro, contraste legível. Corrigir o que falhar na tarefa dona e repetir o Step 4.
- [ ] **Step 6: Atualizar** a seção Browser check do `README.md` se comandos ou cenas citados mudarem.
- [ ] **Step 7: Commit** `test(ui): cover the games area in the browser round`. Relatar comandos, contagens, caminhos, tamanho do JS e do CSS com gzip antes e depois, e pendências.

## Verificação manual do dono

Fora dos critérios de conclusão do agente.

- Revisar uma partida sua de verdade, do começo ao fim, no computador e no celular.
- Errar de propósito em "Treinar meus erros" e conferir se a volta do tabuleiro é clara.
- Ouvir a revisão e um exercício com leitor de tela real.
