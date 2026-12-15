# Redesign Zugzwang, Fase 2 (BoardWorkspace): plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar a Táticas, Jogar e Análise o mesmo espaço de estudo, com tabuleiro, resposta ao lance e ações ao alcance do usuário nos dois temas.

**Architecture:** `BoardWorkspace` organiza os nós React entregues pela página e mantém uma única linha de retorno fora do painel rolável. Cada página continua dona da posição, das ações, da aba ativa e das mensagens, inclusive ao mudar a largura da janela. `Board` isola a biblioteca quando a posição é só de leitura e recebe o glifo da classe como conteúdo do badge.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`), react-router-dom 7, react-chessboard 5.12, chess.js, lucide-react, Vitest 5, Testing Library, jsdom 26, pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md`, §§3–5, 7.1, 7.3–7.7, 7.9, 7.10, 8 item 2, 9 e 10, incluindo a auditoria de 2026-12-14.

## Global Constraints

- Tudo roda no cliente, sem servidor, sem dependências novas. Fontes e ícones empacotados, nunca de CDN. Lucide só em `ui/icons.ts`.
- Manter os 11 `data-testid` da fase 1 (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`), também `tactics-rating`, `summary-${c}` e `class-count-${c}`. `board` e `location` incluem os mocks de teste.
- Toda string de interface passa por `defineMessages` em `messages.ts` da feature, pt-BR e en, nada hardcoded em JSX. Reutilizar as chaves atuais salvo as mudanças indicadas. Resolver o texto no render para acompanhar a troca de idioma.
- Manter `PageHeader` em cada tela, inclusive na configuração. Ele chama `useDocumentTitle(title)` para atualizar `document.title` conforme a rota e o idioma. Preservar `SoundToggle` e `playMoveSound`.
- Só tokens semânticos no código novo. Conservar a ponte de `src/index.css`. Literais de desenho ficam em `boardTheme.ts` e `labels.ts`. Usar `../../components/ui.tsx` nas páginas.
- Manter "Chess Figurines" com `unicode-range` antes de Inter Variable. Interface 14px/1,5, leitura 15px, título 24px semibold, seção 15px semibold, caixa alta só nos rótulos de estatística de 11px. Mono só em FEN, PGN e linhas cruas. SAN visível com `displaySan` e números tabulares.
- Raio 6px nos controles, 10px nos cards, 999px nas pílulas. Sombra só em tabuleiro e diálogo. 16px entre cards, 24px entre seções. Sem card com borda dentro de card.
- Contraste mínimo 4,5:1 até 14px, 3:1 acima e para ícones. Foco dos controles em acento de 2px com 2px de afastamento. Manter o destino de Pular para o conteúdo / Skip to content no único `<main id="main-content" tabIndex={-1}>`, sem contorno em `main#main-content:focus-visible`. Transições de cor 150ms, respeitar `prefers-reduced-motion`.
- `lg` começa em 1024px, lateral 72px, conteúdo até 1280px com 24px de respiro. Abaixo disso, topo de 52px e abas inferiores com área segura.
- Antes de cada commit executar `pnpm lint && pnpm exec tsc -b && pnpm test` (daqui em diante **gates**, saída 0, sem falhas). Usar a mensagem em inglês indicada e `git add` só nos arquivos da tarefa. A única exceção são consumidores adicionais que `pnpm exec tsc -b` exigir por mudança de API da própria tarefa. Nomear cada um no relatório da tarefa. Encerrar a fase com `pnpm build` passando.
- Toda rodada de verificação visual inclui o tema claro com partidas e análises salvas e cliques reais pelo procedimento da Task 11. Não versionar as capturas.

## Review Focus

1. Errou, repetiu o lance e acertou na mesma posição de Táticas. A resposta reaparece a cada erro, o jogo aceita a próxima tentativa sem revelar a solução e só registra uma falha (Task 8).
2. O usuário navega nas abas de Análise com setas ou Home. Só muda a aba, mesmo se o foco estiver num filho do controle (Task 10).
3. O celular gira ou a janela cruza 1024px com texto ainda por carregar. A entrada e a aba voltam intactas e a região viva não se duplica (Task 7).
4. O bot responde enquanto o diálogo de desistência está aberto. A resposta antiga não toca som, não é anunciada nem encerra a partida (Task 9).
5. A posição passa a ser só de leitura com uma promoção pendente. O seletor some, nenhuma peça recebe Tab e o tabuleiro continua nomeado (Task 5).

## File Map

Nos testes de página, `m` representa as mensagens da feature no idioma em teste e `live` o nó polite do workspace, fora do host de toast. Caminhos a partir de `src/` salvo `scripts/`. Nos grupos, cada teste fica ao lado da unidade ou no `__tests__/` indicado em **Files**.

| Arquivos | Responsabilidade |
| --- | --- |
| `index.css`, `tokens.test.ts` | Paletas e contraste calculado |
| `features/review/labels.ts`, novo `ClassGlyph.tsx` e `__tests__/ClassGlyph.test.tsx` | Dados de cor e símbolos, renderização e cobertura das 11 classes |
| `features/review/{GameReviewView,InsightsView,ui}.tsx` | Consumir as cores de texto e os glifos onde já há classes |
| `components/ui/{buttonClasses.ts,Badge.tsx,Stat.tsx,FeedbackBox.tsx}` | Cores por estado e estatística sem borda |
| `components/ui/{Checkbox,Radio,IconButton,ProgressBar,Dialog,ToastHost}.tsx` | Nomes, descrições e migração dos consumidores |
| `components/ui/{Tabs.tsx,SegmentedControl.tsx,tabStyles.ts}` | Foco, teclado e rolagem local |
| `components/ui/__tests__/{Button,DataDisplay,Feedback,FormControls,Dialog,Tabs}.test.tsx` | Contratos públicos do kit |
| `components/ui/icons.ts`, `components/{Sidebar,MobileBar,ThemeSwitcher,SoundToggle,LanguageSwitcher}.tsx`, `components/AppShell.test.tsx` | Ícone de Hoje, rodapé e integração do kit |
| `components/{Board.tsx,Board.test.tsx,messages.ts}` | Interatividade, nomes e badge |
| Novos `components/{BoardWorkspace.tsx,BoardWorkspace.test.tsx}` | Layout responsivo e retorno ao lance |
| `features/tactics/{TacticsPage.tsx,TacticsPage.test.tsx,messages.ts}` | Tentativas, filtros e desempenho |
| `features/play/{PlayPage.tsx,PlayPage.test.tsx,messages.ts}` | Configuração, partida e resultado |
| `features/analysis/{AnalysisPage.tsx,AnalysisPage.test.tsx,messages.ts}` | Navegação, motor, classificação e entrada |
| Novos `test/redesignSeed.test.ts` e `scripts/capture-redesign.mjs` | Dados de teste e capturas interativas |

## Non-goals

- Fase 3 assume as telas de Revisão, "Treinar meus erros" / "Train my mistakes" e Aberturas. Nesta fase, só corrigir os consumidores de cores e glifos indicados. Deixar para a fase 3 o texto de classe adicional em `DrillsView.tsx:328`, os atalhos das demais páginas, as setas de `StudyPage`, `TrainerSession`, `InsightsView`, `DrillsView` e `GameReviewView` e a troca para `size="sm"` nos spinners de 16px de `TrainerSession`, `ImportView` e `DrillsView`.
- Fase 4 assume Home, estados vazios, guardas por nulidade em `EmptyState` (testar descrição e ações numéricas iguais a zero), remoção geral de emoji e host de toast na camada superior durante modais. A exceção de §7.4 são os dois glifos da Task 6.
- Fase 5 remove a ponte de cores e exclui `docs/` da varredura do Tailwind com `@source not`. A busca global de emoji e as quatro capturas especiais completas de §10 são aceite final do redesign.
- Sem mudanças em URLs, armazenamento, backup, motor, classificação, regras de estudo, rating, SRS ou filas. Sem trocar biblioteca ou peças, nomear peças individualmente ou traduzir as instruções internas do dnd-kit.

---

### Task 1: Contraste das classes de lance

**Files:**
- Modify: `src/index.css`, `src/features/review/labels.ts:19–33`, `src/features/review/GameReviewView.tsx:463,527,634`, `src/features/review/InsightsView.tsx:159–162,240,315–317,405`, `src/features/review/ui.tsx:79,93`, `src/features/analysis/AnalysisPage.tsx:405,530`
- Test: `src/tokens.test.ts`

**Interfaces:**
- Consumes: `MOVE_CLASSES: MoveClass[]` de `review/types.ts`, `CLASS_COLOR: Record<MoveClass, string>` de `labels.ts` e os helpers `block(source: string, selector: string): string`, `hex(source: string, name: string): string` e `contrast(a: string, b: string): number` do teste.
- Produces: `CLASS_TEXT: Record<MoveClass, string>` em `labels.ts`, valores `var(--zz-class-<classe>-text)`. `--zz-class-fg` é a tinta dos badges preenchidos.

- [ ] **Step 1: Testar as 11 classes nos dois temas** em `tokens.test.ts`. Em `keeps class text and filled badges legible`, iterar `MOVE_CLASSES` como `c` e os blocos `:root` e `[data-theme="light"]` como `b`. Usar os valores da tabela também como expectativas literais.

```ts
expect(CLASS_TEXT[c]).toBe(`var(--zz-class-${c}-text)`)
expect(contrast(hex(b, `class-${c}-text`), hex(b, 'surface'))).toBeGreaterThanOrEqual(4.5)
expect(contrast(hex(b, `class-${c}-text`), hex(b, 'surface-2'))).toBeGreaterThanOrEqual(4.5)
expect(contrast(hex(b, 'class-fg'), CLASS_COLOR[c])).toBeGreaterThanOrEqual(4.5)
```

- [ ] **Step 2: Confirmar a falha** com `pnpm vitest run src/tokens.test.ts`. Esperado FAIL por `CLASS_TEXT` ausente.
- [ ] **Step 3: Declarar a paleta** em `index.css` e o mapa tipado em `labels.ts`. (decisão do plano) Separar a tinta por tema e usar `#101010` sobre os onze preenchimentos nos dois temas preserva a identidade das setas e dá pelo menos 5:1 nos badges.

| Classe | Escuro | Claro |
| --- | --- | --- |
| book | #e3bd90 | #634122 |
| brilliant | #58dcd6 | #005957 |
| great | #9dc3ff | #214682 |
| best | #55df85 | #005828 |
| excellent | #87ecac | #185d31 |
| good | #c3d3e8 | #394b63 |
| inaccuracy | #facc15 | #674d00 |
| mistake | #fbab65 | #7c3700 |
| miss | #ff9fce | #842356 |
| blunder | #ff938f | #912523 |
| forced | #cfcfd7 | #484851 |

- [ ] **Step 4: Substituir só as tintas** nos quatro consumidores. Usar `CLASS_TEXT[c]` no texto das contagens, símbolos, legendas e lances, inclusive condicionais. Nos badges preenchidos usar `color: 'var(--zz-class-fg)'`. Conservar `CLASS_COLOR` para `backgroundColor`, setas, marcadores SVG e `SquareBadge.color`. Manter os zeros neutros e a estrutura de Revisão.
- [ ] **Step 5: Conferir** com `pnpm vitest run src/tokens.test.ts` (PASS) e `rg -n CLASS_COLOR src/features/{analysis/AnalysisPage,review/{GameReviewView,InsightsView,ui}}.tsx` (só imports, desenhos e fundos). Executar os **gates**.
- [ ] **Step 6: Commit** `fix(ui): make move classes legible in both themes`.

---

### Task 2: Cores de estado e estatísticas em painéis

**Files:**
- Modify: `src/index.css`, `src/components/ui/{buttonClasses.ts,Badge.tsx,FeedbackBox.tsx,Stat.tsx}`
- Test: `src/tokens.test.ts`, `src/components/ui/__tests__/{Button,DataDisplay,Feedback}.test.tsx`

**Interfaces:**
- Consumes: `contrast` e `hex` da Task 1, `StatProps`, `BadgeProps` e `FeedbackBoxProps` atuais.
- Produces: tokens abaixo via `--zz-` e `--color-` em `@theme inline`. `Stat(props: StatProps): React.JSX.Element` ganha `variant?: 'default' | 'inset'`, padrão `default`. No teste, `mix(front: string, back: string, alpha: number): string` devolve hex sRGB, arredondando cada canal após a composição.

- [ ] **Step 1: Escrever os testes**. Em `checks text on the actual surfaces and tints`, para cada tema `b` e fundo `base` em page, surface, surface-2, testar fg e fg-muted sobre o fundo e, para cada `tone` da tabela de tintas, verificar a declaração de 14% e compor a cor de base do estado. `ink` é o token da primeira coluna. Em `checks button hovers` verificar os dois hovers.

```ts
expect(b).toContain(`--zz-${tone}-soft: color-mix(in srgb, var(--zz-${tone}) 14%, transparent)`)
for (const name of ['fg','fg-muted']) expect(contrast(hex(b,name),hex(b,base))).toBeGreaterThanOrEqual(4.5)
const tint = mix(hex(b, tone), hex(b, base), 0.14)
for (const name of [ink, 'fg']) expect(contrast(hex(b, name), tint)).toBeGreaterThanOrEqual(4.5)
expect(contrast(hex(b, ink), hex(b, base))).toBeGreaterThanOrEqual(4.5)
expect(contrast(hex(b,'danger-fg'), hex(b,'danger'))).toBeGreaterThanOrEqual(4.5)
expect(contrast(hex(b,'accent-hover-fg'), hex(b,'accent-hover'))).toBeGreaterThanOrEqual(4.5)
```

Nos testes do kit, `uses danger ink on both button states`, `uses the tint ink for badge and feedback` e `wraps a zero hint in an inset stat`. Renderizar o botão danger, badge e título danger, Stat inset com valor 10 e `hint={0}`. `stat` é a raiz desse Stat.

```tsx
expect(screen.getByRole('button')).toHaveClass('text-danger-text', 'hover:text-danger-fg')
expect(badge).toHaveClass('text-danger-text')
expect(title).toHaveClass('text-danger-text')
expect(stat).not.toHaveClass('border')
expect(within(stat).getByText('0').tagName).toBe('SPAN')
```

- [ ] **Step 2: Confirmar a falha** com `pnpm vitest run src/tokens.test.ts src/components/ui`. Esperado FAIL por tokens ausentes e zero solto.
- [ ] **Step 3: Adicionar os tokens** sem alterar os valores de §7.1. (decisão do plano) Usar tinta própria para texto sobre cada fundo suave, pois também há pares abaixo de 4,5:1 em success, warning, info e accent sobre surface-2 tingida.

| Tinta | Escuro | Claro |
| --- | --- | --- |
| accent-on-soft | #ef9f55 | #88400d |
| success-text | #5cc48a | #1b6038 |
| danger-text | #ff8a80 | #9e2b28 |
| warning-text | #e0b04a | #724805 |
| info-text | #78b7ff | #205d8b |

(decisão do plano) `danger-fg` vale `#101010` no escuro e `#ffffff` no claro, e `accent-hover-fg` vale `#1f1206` no escuro e `#000000` no claro, pois branco no danger escuro e a tinta primária no hover claro falham.

- [ ] **Step 4: Ligar as tintas** em `buttonClasses.ts` (danger normal, danger hover e primary hover), `Badge` por tom e títulos/ícones de `FeedbackBox`. Manter `accent-text` em links, `fg` no corpo dos avisos e bordas nas cores de estado originais.
- [ ] **Step 5: Ajustar Stat** com `hint != null`, fundo surface-2 sem borda e padding 12px na variante inset, `danger-text` no valor danger. Preservar as demais cores de valor sobre fundos lisos.
- [ ] **Step 6: Verificar** com `pnpm vitest run src/tokens.test.ts src/components/ui` (PASS) e os **gates**.
- [ ] **Step 7: Commit** `fix(ui): cover tinted surfaces and button states in contrast tests`.

---

### Task 3: Nomes, descrições e teclado do kit

**Files:**
- Modify: `src/components/ui/{Checkbox,Radio,IconButton,ProgressBar,Tabs,SegmentedControl,Dialog,ToastHost}.tsx`, `src/components/ui/tabStyles.ts`, `src/components/{Sidebar,MobileBar,ThemeSwitcher}.tsx`, `src/components/SoundToggle.tsx`
- Test: `src/components/ui/__tests__/{FormControls,Button,DataDisplay,Dialog,Tabs}.test.tsx` e `src/components/AppShell.test.tsx`

**Interfaces:**
- Consumes: `nextTabIndex(event: React.KeyboardEvent, items: readonly { disabled?: boolean }[], current: number): number | null`.
- Produces: (decisão do plano) Reservar `label` para conteúdo visível e exigir `'aria-label': string` nas cinco APIs sem rótulo visível, pois a grafia nativa já funciona no `Select` e explicita o destino do texto.
- `IconButton(props: IconButtonProps)`, `ProgressBar(props: ProgressBarProps)`, `Tabs<K extends string>(props: TabsProps<K>)`, `LinkTabs(props: { 'aria-label': string, items: readonly LinkTabItem[], variant?: TabVariant, className?: string })` e `SegmentedControl<V extends string>(props: { 'aria-label': string, options: readonly SegmentedOption<V>[], value: V, onChange: (value: V) => void, size?: 'sm' | 'md', className?: string })` retornam `React.JSX.Element`. Trocar só `label` no nível das props, preservando `items[].label` e `options[].label`. `TabPanel(props: TabPanelProps): React.JSX.Element` mantém a API.

- [ ] **Step 1: Migrar os testes para a nova prop** e acrescentar `keeps descriptions separate` para Checkbox e Radio com label A, descrição B e referência externa ao texto C, `keeps a focus target without a match` para valor ausente ou desabilitado com opções habilitadas a,c e b desabilitada, e `keeps a long tablist scrollable`. Em cada teste usar o elemento do papel indicado. Dar às abas rótulos longos que excedam 320px. A medida real fica na Task 11. Testar também o título de IconButton e os nomes de LinkTabs e ProgressBar já cobertos.

```tsx
expect(input).toHaveAccessibleName('A')
expect(input).toHaveAccessibleDescription('C B')
expect(a).toHaveAttribute('tabindex','0')
expect(a).toHaveAttribute('aria-checked','false')
fireEvent.keyDown(a, {key:'ArrowDown'})
expect(c).toHaveFocus()
expect(onChange).toHaveBeenLastCalledWith('c')
// após atualizar value para c
fireEvent.keyDown(c, {key:'ArrowUp'})
expect(a).toHaveFocus()
expect(screen.getByRole('tabpanel')).toHaveAttribute('tabindex','0')
expect(screen.getByRole('tablist')).toHaveClass('max-w-full','overflow-x-auto')
expect(screen.getAllByRole('tab')[0]).toHaveClass('shrink-0','whitespace-nowrap')
```

- [ ] **Step 2: Confirmar a falha** com `pnpm vitest run src/components/ui`. Esperado FAIL nos nomes, no foco e na contenção da lista.
- [ ] **Step 3: Migrar as cinco APIs e chamadas** nos arquivos indicados. Manter `title` igual ao nome em `IconButton`. Conferir com `rg -n '<(IconButton|SegmentedControl|Tabs|LinkTabs|ProgressBar)\b' src`, ignorando o ProgressBar local de Aberturas. Em `SoundToggle` trocar `label={m.moveSounds}` por `aria-label={m.moveSounds}`. Preservar `aria-pressed={enabled}` e o nome Som dos lances / Move sounds nos dois estados.
- [ ] **Step 4: Separar as descrições** em `Checkbox` e `Radio`. Usar `id` recebido ou `useId`, `label htmlFor` envolvendo só o rótulo, descrição irmã com id próprio concatenado após `aria-describedby` recebido. Preservar indeterminate e a área clicável do rótulo.
- [ ] **Step 5: Corrigir o foco**. Acrescentar `vertical?: boolean` como quarto argumento de `nextTabIndex`, padrão false, true só no segmentado de rádios para Up/Down equivalerem a Left/Right. Usar como índice e parada de Tab a opção habilitada marcada ou a primeira habilitada, sem disparar seleção no render. Sem opções habilitadas, nenhuma parada. Manter Home, End, volta circular e modificadores.
- [ ] **Step 6: Conter a rolagem** em `tabStyles.ts` conforme o teste, reservando 4px internos para o foco. Deixar os rádios quebrarem linha em grupos estreitos. `TabPanel` ativo recebe `tabIndex={0}`, inativo continua `hidden`. Manter `text-fg-muted` nas contagens e sua asserção atual.
- [ ] **Step 7: Verificar** com `pnpm vitest run src/components` (PASS) e os **gates**.
- [ ] **Step 8: Commit** `fix(ui): distinguish accessible names and restore keyboard access to panels`.

---

### Task 4: Ícone de Hoje e rodapé da lateral

**Files:**
- Modify: `src/components/ui/icons.ts`, `src/components/{Sidebar,LanguageSwitcher}.tsx`
- Test: `src/components/AppShell.test.tsx`

**Interfaces:**
- Consumes: `IconButton(props: IconButtonProps): React.JSX.Element` da Task 3.
- Produces: `TodayIcon: LucideIcon` e `LanguageSwitcher(props: { className?: string }): React.JSX.Element`, sem prop nova.

- [ ] **Step 1: Escrever** `distinguishes Today from Light and stacks only rail languages`. Usar `renderShell()`, `rail` = `aside` e `sheet` = diálogo após abrir `shellMessages.more`.

```tsx
expect(TodayIcon).not.toBe(LightThemeIcon)
expect(within(rail).getByRole('group', {name:'Idioma'})).toHaveClass('flex-col')
expect(within(sheet).getByRole('group', {name:'Idioma'})).not.toHaveClass('flex-col')
```

- [ ] **Step 2: Confirmar** `pnpm vitest run src/components/AppShell.test.tsx`, FAIL pelo mesmo Sun.
- [ ] **Step 3: Trocar o alias**. (decisão do plano) `CalendarDays` para Hoje / Today deixa `Sun` exclusivo do tema Claro / Light.
- [ ] **Step 4: Empilhar PT e EN** passando `className="flex-col"` somente em `Sidebar`. (decisão do plano) Manter os dois alvos visíveis em coluna dá espaço ao anel de foco nos 71px úteis e preserva o acesso direto a Português e English. Manter `aria-pressed` e tirar a sombra do idioma ativo. Preservar a ordem som, tema, idioma e dados no rodapé e após Análise / Analysis na folha Mais / More. A lateral hoje precisa de 609px antes de empilhar. Aceitar rolagem vertical abaixo de 768px de altura. A Task 11 mede o resultado sem sobreposição.
- [ ] **Step 5: Verificar** `pnpm vitest run src/components/AppShell.test.tsx` (PASS) e os **gates**.
- [ ] **Step 6: Commit** `fix(shell): distinguish Today and fit the language controls in the rail`.

---

### Task 5: Tabuleiro nomeado, estático e com badge React

**Files:**
- Modify: `src/components/Board.tsx:24–31,186–262`, `src/components/messages.ts`
- Test: `src/components/Board.test.tsx` e `src/components/boardTheme.test.ts` (existente, sem alteração)

**Interfaces:**
- Consumes: `boardOptionsTheme(reducedMotion: boolean)` e `--zz-class-fg` da Task 1.
- Produces: `Board(props: BoardProps): React.JSX.Element` mantém a API, com `SquareBadge = { square: string, icon: ReactNode, color: string, label?: string, compact?: boolean }`. `boardMessages.label` = "Tabuleiro de xadrez" / "Chessboard".

- [ ] **Step 1: Estender o mock da biblioteca** para devolver um botão e manter `board: ChessboardOptions`. Testar `names the inert image without swallowing the badge` sem callback e com `interactive={false}`, em ambos os idiomas. Usar `label` localizado, `piece` para o botão do mock, `badge` para `square-badge` com SVG em h8 e rótulo `LABELS[locale].classLabel.book`. Repetir com orientação preta.

```tsx
const image = screen.getByRole('img', {name:label})
expect(image).toContainElement(piece.closest('[inert]'))
expect(image).not.toHaveAttribute('inert')
expect(board.allowDragging).toBe(false)
expect(badge.querySelector('svg')).not.toBeNull()
expect(badge.closest('[inert]')).toBeNull()
expect(badge).toHaveAccessibleName(LABELS[locale].classLabel.book)
```

Em `locks a pending promotion` (Focus 5), abrir a promoção a7–a8 da fixture existente. Antes de travar, `expect(screen.getByRole('group',{name:label})).not.toHaveAttribute('inert')`. Após rerender inativo, `expect(screen.queryByRole('dialog')).toBeNull()` e `expect(piece.closest('[inert]')).not.toBeNull()`. Reativar no mesmo FEN e repetir a asserção do diálogo.

- [ ] **Step 2: Confirmar** `pnpm vitest run src/components/Board.test.tsx`, FAIL por nome ausente ou tentativa de iterar um nó React.
- [ ] **Step 3: Aplicar a regra de leitura** à expressão `canInteract` existente. Em `Board`, envolver apenas o host da biblioteca com grupo nomeado ao jogar e imagem nomeada ao bloquear. Definir `inert={!canInteract}` no host interno. Deixar badge e promoção como irmãos da região nomeada. Invalidar seleção e promoção na transição para inativo mesmo sem mudar FEN. Conservar clique, arraste, promoção e som sob o mesmo contrato booleano.
- [ ] **Step 4: Atualizar BadgeOverlay** em `Board.tsx`. Manter 5,4cqw, limites nas bordas, orientação, title, role e nome. Usar `compact` para 2,5cqw e espaçamento −0,05em, senão 3cqw. Na transição, inferir compacto apenas de strings ASCII com dois caracteres. Aplicar `--zz-class-fg`, anel surface e remover sombra.
- [ ] **Step 5: Verificar** `pnpm vitest run src/components/Board.test.tsx src/components/boardTheme.test.ts` (PASS, 180ms ou 0ms com movimento reduzido) e os **gates**. (decisão do plano) Aceitar a exceção explícita de §7.1 para coordenadas, 2,55:1 no claro e 2,70:1 no escuro, porque trocar a cor violaria a regra da casa oposta. A Tab real entra na Task 11, jsdom não simula `inert` por completo.
- [ ] **Step 6: Commit** `fix(board): isolate read-only pieces and accept React square badges`.

---

### Task 6: ClassGlyph

**Files:**
- Create: `src/features/review/ClassGlyph.tsx`
- Modify: `src/features/review/{labels.ts,ui.tsx,GameReviewView.tsx}`, `src/features/analysis/AnalysisPage.tsx`
- Test: Create `src/features/review/__tests__/ClassGlyph.test.tsx`

**Interfaces:**
- Consumes: `CLASS_TEXT: Record<MoveClass,string>`, `SquareBadge` da Task 5, `BookIcon` e `ExcellentIcon` do kit.
- Produces: `CLASS_SYMBOL: Record<Exclude<MoveClass, 'book' | 'excellent'>, string>` em `labels.ts` e `ClassGlyph(props: { cls: MoveClass }): React.JSX.Element` em `ClassGlyph.tsx`.

- [ ] **Step 1: Testar** `renders each class without emoji`. Parametrizar por par `cls` e `expected` da lista do Step 3. `root` é o primeiro filho do container, `svg` é o SVG nele ou o próprio nó se for SVG.

```tsx
expect(root).toHaveAttribute('aria-hidden','true')
expect(root.textContent).not.toMatch(/📖|👍/u)
if (cls === 'book' || cls === 'excellent') expect(svg).toHaveClass(cls === 'book' ? 'lucide-book-open' : 'lucide-thumbs-up')
else expect(root.textContent).toBe(expected)
```

- [ ] **Step 2: Confirmar** `pnpm vitest run ClassGlyph`, FAIL por módulo ausente.
- [ ] **Step 3: Implementar** a dupla book → `BookIcon` e excellent → `ExcellentIcon` com tamanho 1em, cor herdada e `aria-hidden`. Manter brilliant !!, great !, best ★, good ✓, inaccuracy ?!, mistake ?, miss ✗, blunder ??, forced □ como texto decorativo.
- [ ] **Step 4: Migrar os usos** em `ClassIcon`, `ClassLegend`, células, vereditos e ambos os badges de casa. Nomear o pai quando o glifo aparecer sozinho com `LABELS.classLabel` no idioma ativo. Nas casas, passar `compact` para brilliant, inaccuracy e blunder. Manter fundos e tintas da Task 1.
- [ ] **Step 5: Verificar** `pnpm vitest run ClassGlyph src/features/review src/features/analysis` (PASS), `rg '📖|👍' src/features/review/labels.ts` (sem saídas) e os **gates**.
- [ ] **Step 6: Commit** `feat(review): share move glyphs between lists and square badges`.

---

### Task 7: BoardWorkspace e linha de retorno

**Files:**
- Create: `src/components/BoardWorkspace.tsx`
- Test: Create `src/components/BoardWorkspace.test.tsx`

**Interfaces:**
- Consumes: `useMediaQuery(query: string): boolean` de `src/lib/useMediaQuery.ts`, `Tabs<K>(props: TabsProps<K>)` e `TabPanel(props: TabPanelProps)` da Task 3.
- Produces: exportar do novo arquivo os tipos e o componente abaixo. `ReactNode` vem de React.

```ts
interface WorkspaceSection<K extends string> {
  key: K
  label: string
  content: ReactNode
}
interface BoardWorkspaceProps<K extends string> {
  board: ReactNode
  evalBar?: ReactNode
  topPlayer?: ReactNode
  bottomPlayer?: ReactNode
  controls?: ReactNode
  feedback?: ReactNode
  announcement: string
  announcementKey?: number
  actions?: ReactNode
  panelLabel: string
  sections: readonly WorkspaceSection<K>[]
  active: K
  onChange: (key: K) => void
}
function BoardWorkspace<K extends string>(props: BoardWorkspaceProps<K>): React.JSX.Element
```

- [ ] **Step 1: Testar** `keeps the verdict before actions and cards`. Renderizar com seções A e B, tabuleiro, retorno, controles e ações identificados por seus textos, `announcement=""`. `live` é o único `[aria-live="polite"]` dentro do workspace. Testar cada par consecutivo `before` e `after` na ordem tabuleiro, retorno, controles, ações, título A, título B.

```tsx
expect(before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
expect(screen.queryByRole('tablist')).toBeNull()
expect(live).toBeEmptyDOMElement()
expect(live).toHaveAttribute('aria-atomic','true')
```

- [ ] **Step 2: Testar** `keeps the draft and live node across breakpoints` (Focus 3). Usar um componente de teste com `active` e texto controlados, textarea em B e `announcement` atualizado para `'e5'`. Ativar desktop com `act(() => setMediaQuery('(min-width: 1024px)', true))`, clicar B, digitar `1. e4`, passar a false e voltar a true.

```tsx
expect(screen.getByRole('tab',{name:'B'})).toHaveAttribute('aria-selected','true')
expect(screen.getByRole('textbox')).toHaveValue('1. e4')
expect(container.querySelectorAll('[aria-live="polite"]')).toHaveLength(1)
expect(container.querySelector('[aria-live="polite"]')).toBe(live)
expect(live).toHaveTextContent('e5')
```

No teste `repeats the same verdict without replacing the region`, mudar só `announcementKey` de 1 para 2 e verificar `expect(live.firstChild).not.toBe(previousChild)` com o mesmo texto.

Em `single section has a heading instead of tabs`, manter desktop com uma seção A. `expect(screen.queryByRole('tablist')).toBeNull()` e `expect(screen.getByRole('heading',{name:'A'})).toBeVisible()`.

- [ ] **Step 3: Confirmar** `pnpm vitest run BoardWorkspace`, FAIL por módulo ausente.
- [ ] **Step 4: Montar a coluna** com `topPlayer`, linha flex de `evalBar` opcional à esquerda (24px + 8px de intervalo, altura esticada) e `board` quadrado flexível, depois `bottomPlayer`. Desktop em grid centralizado `minmax(0, 640px) minmax(320px, 440px)`, gap 24px. Limitar a largura do grid à soma de `min(640px, 100vh - 220px)`, 24px e 440px, ajustar a primeira faixa ao limite de altura e deixar o painel consumir o restante até 440px. (decisão do plano) O lado indicado é o teto da coluna, descontando a barra opcional e encolhendo se faltar largura, pois 640 + 24 + 320 ultrapassa os 904px úteis em 1024px. Manter alinhamento junto ao painel, sem vão interno. Em 1440×900 esperar 640px + 24px + 440px. Em 1024×768 limitar a coluna a 548px e manter painel de pelo menos 332px quando a largura útil for 904px. Abaixo de 1024px usar toda a largura disponível. Remover as grades locais e `BOARD_MAX_WIDTH` em cada migração.
- [ ] **Step 5: Montar a linha** imediatamente após a coluna de peças e jogadores, antes de `controls`. Manter um filho persistente só para leitores com `aria-live="polite"` e `aria-atomic="true"`, sem filhos quando vazio. Para texto não vazio, renderizar um span com `key={announcementKey}` e `announcement` como conteúdo. O irmão `feedback` traz o veredito visível sem outro papel vivo. Nas três páginas, montar a frase do evento com SAN original do adversário/bot, veredito do usuário e vez quando aplicáveis, no idioma ativo. Não incluir botões, relógio, profundidade ou progresso. Não anunciar turno após o fim. Em treinadores assíncronos, a página fica responsável por passar a posição jogada bloqueada e o aviso "Analisando o lance…" / "Checking the move…" durante a conferência. A resposta errada devolve o FEN original já interativo, com seta danger, SAN e motivo se houver, sem solução. Na fase 2 a validação é local (Task 8).
- [ ] **Step 6: Montar o painel**. Desktop com uma borda, altura limitada a `min(640px, 100vh - 220px)`, `Tabs` segmentadas nomeadas por `panelLabel`, id de `useId` e um `TabPanel keepMounted` por chave. Só o corpo rola, com mínimo zero e `overflow-y-auto`. Rodapé de `actions` fora da rolagem, visível em qualquer aba. Para seção única exibir h2. No celular, `controls` e `actions` ficam logo sob o retorno, juntos sobre surface com borda superior e quebra de linha, seguidos de um `Card` por seção. Renderizar uma única árvore por vez, com o estado durável na página. Nunca duplicar ações, ids ou tabuleiro.
- [ ] **Step 7: Verificar** `pnpm vitest run BoardWorkspace` (PASS) e os **gates**.
- [ ] **Step 8: Commit** `feat(board): share the responsive workspace and live feedback line`.

---

### Task 8: Táticas e nova tentativa imediata

**Files:**
- Modify: `src/features/tactics/TacticsPage.tsx:1–483`, `src/features/tactics/messages.ts:3–110`
- Test: `src/features/tactics/TacticsPage.test.tsx:1–207` e `src/features/tactics/trainer.test.ts` (existente, sem alteração)

**Interfaces:**
- Consumes: `BoardWorkspace<K>(props: BoardWorkspaceProps<K>): React.JSX.Element` com `K = 'puzzle' | 'performance' | 'filters'`, `Board(props: BoardProps)`, `Stat(props: StatProps)`, `ProgressBar(props: ProgressBarProps)` e `SegmentedControl<Difficulty>` das Tasks 2–7. De `trainer.ts`, `tryUciMove(fen: string, uci: string): Move | null` e `isCorrectMove(p: Puzzle, ply: number, fen: string, uci: string): boolean`.
- Consumes: `newRun(filters: PuzzleFilters, stats: TacticsStats, bank?: Puzzle[], excludeId?: string): Run | null` da página. De `trainer.ts`, `dueReviews(stats: TacticsStats, now?: Date): { id: string, box: number, due: string }[]` e `recordAttempt(stats: TacticsStats, p: Puzzle, outcome: PuzzleOutcome, now?: Date): { stats: TacticsStats, delta: number }`.
- Produces: default `TacticsPage(): React.JSX.Element`. Em `Run` trocar `wrong: boolean` por `wrong: { from: string, to: string, san: string | null } | null`. Adicionar `errors: number` iniciado em 0 por problema e incrementado por erro. Manter `onMove(move: BoardMove): boolean` e toda a persistência na página.

- [ ] **Step 1: Confirmar a fila existente** com `pnpm vitest run src/features/tactics/TacticsPage.test.tsx -t 'mistake reviews'`. Esperado PASS nos três casos de contagem e poda, pulo com troca de filtro e vencimento à meia-noite local.
- [ ] **Step 2: Escrever** `rejects twice and solves without exposing the answer` (Focus 1). No mock guardar `props: BoardProps` da última renderização. Usar `vi.useFakeTimers({now:new Date(2027,0,1)})`, `trainer.emptyStats()` salvo e a fixture back-rank existente com `a2a8 a1a8`. Após 700ms guardar `fen` e `live` do workspace. Em `act` chamar `props.onMove!` com h2–h3 duas vezes, salvando o retorno em `accepted`. Antes de cada tentativa guardar `previous = live.firstChild`. Após cada uma verificar nos dois idiomas (`m` = mensagens ativas).

```tsx
expect(accepted).toBe(false)
expect(live.firstChild).not.toBe(previous)
expect(props.fen).toBe(fen)
expect(props.interactive).toBe(true)
expect(props.arrows).toEqual([{from:'h2',to:'h3',color:BOARD_ARROW.danger}])
expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent('h3')
expect(live).toHaveTextContent('h3')
expect(live).toHaveTextContent(m.feedback.wrong)
expect(live).toHaveTextContent(m.feedback.yourTurn('white'))
expect(document.body.textContent).not.toContain(displaySan('Rxa8#'))
expect(screen.queryByTestId('puzzle-solution')).toBeNull()
expect(trainer.loadStats()).toMatchObject({played:1,solved:0,streak:0,reviews:[{id:'back-rank',box:1,due:'2027-01-02'}]})
expect(screen.queryByText(m.review)).toBeNull()
```

Comparar as estatísticas completas após o segundo erro com a cópia após o primeiro via `expect(trainer.loadStats()).toEqual(afterFirst)`. Em seguida jogar a1–a8 sem outro clique. `expect(accepted).toBe(true)`, `expect(props.arrows).toEqual([])`, `expect(trainer.loadStats()).toEqual(afterFirst)` e `expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent(m.feedback.solvedWithError)`. Repetir com `REDUCED_MOTION_QUERY` ativa. Em `only reveals on request` começar outra vez com a mesma fixture e conferir `expect(props.squareStyles?.a1).toBeDefined()` após dica, `expect(props.arrows?.[0].color).toBe(BOARD_ARROW.success)` após solução e `expect(screen.getByTestId('puzzle-solution')).toBeVisible()` depois de 700ms.

- [ ] **Step 3: Escrever** `announces both opponent moves and keeps progress in its tab`. Com `PUZZLES` id `007tv`, avanço inicial 700ms e resposta 450ms depois de f3–f7, esperar `expect(live).toHaveTextContent('Qxg5')` e depois `expect(live).toHaveTextContent('Kd8')`. Em outro render desktop com stats de fork 7/10, abrir Desempenho e verificar `expect(screen.getByRole('progressbar',{name:'Garfo'})).toHaveAttribute('aria-valuenow','70')`. Ao abrir Filtros, `expect(screen.getByRole('tabpanel')).toHaveTextContent(m.source)`.

Em `keeps review scheduling across tabs and retries` testar os dois idiomas no desktop. Em `mistake reviews` reusar `due` (problema `001cr`) e as duas entradas válidas de `reviews` do primeiro teste. Fixar 1/1/2027 local e abrir `/tactics?theme=mateIn1` após salvar os dados. Usar `before` com essas duas revisões sobre `trainer.emptyStats(1412)`, 7 acertos em 10, sequência 3, melhor 4 e garfo 7/10. Após 700ms conferir Problema e abrir Desempenho. Voltar a Problema, errar b2–b3 duas vezes e acertar d7–e8 em chamadas separadas de `act`. Comparar todo o estado após cada lance. Confirmar a conclusão antes de reabrir Desempenho.

```tsx
expect(screen.getByRole('tabpanel',{name:m.puzzle})).toHaveTextContent(m.review)
expect(screen.getByRole('tabpanel',{name:m.performance})).toHaveTextContent(m.stats.due(2))
expect(trainer.loadStats()).toEqual({...before,reviews:[{...due,box:1,due:'2027-01-02'},reviews[1]]})
expect(screen.getByTestId('puzzle-feedback')).toHaveTextContent(m.feedback.solvedWithError)
expect(screen.getByTestId('puzzle-feedback')).not.toHaveTextContent(m.feedback.yourRating)
expect(screen.getByRole('tabpanel',{name:m.performance})).toHaveTextContent(m.stats.due(1))
```

- [ ] **Step 4: Confirmar** `pnpm vitest run TacticsPage`, FAIL pela seta ausente e pela falta das abas.
- [ ] **Step 5: Definir a resposta em onMove**. (decisão do plano) Como `isCorrectMove` é síncrona e não fornece motivo, conservar o FEN a resolver e dar o veredito imediatamente, sem criar uma espera de motor. Obter SAN com `tryUciMove`, conservar o ramo de pontuação atual inclusive em drop ilegal sem SAN, mostrar origem e destino nesse caso. Em erro devolver false, não avançar `ply`, marcar só a tentativa com `BOARD_ARROW.danger`, limpar a dica visível e manter `hinted`. Registrar só o primeiro resultado via `record` e reutilizar `outcome` e `delta`. Preservar pontuação e agendamento da fila (§7.7, item 5). Em revisão só muda `stats.reviews`, com delta zero e sem tocar em rating, sequências, contadores, temas ou histórico. Limpar marca ao acertar, pedir ajuda ou mudar de problema. Preservar mates alternativos e cronômetros 700/450/700ms para introdução, resposta e reprodução.
- [ ] **Step 6: Mover Feedback**. Usar `FeedbackBox` com barra de 3px, danger para erro, success para acerto, info para espera, neutro para instrução. Em erro mostrar SAN (ou origem e destino) + `feedback.wrong` e `feedback.tryAgain`, sem seta de solução, motivo só se já disponível. Para que um erro idêntico seja anunciado novamente, alternar uma chave no filho de texto da região viva a cada tentativa rejeitada via `announcementKey={run.errors}`, mantendo o host estável. Anunciar `feedback.opponentPlayed(run.lastMove.san)` após introdução e a cada resposta, com `yourTurn` ou `findNext`. Na vez do adversário usar `correct` e `waitReply`. Manter `puzzle-feedback` no retorno e `puzzle-solution` na seção Problema. Mostrar a solução ao concluir a sequência. Manter a linha de rating e delta só se `!run.review && run.delta !== null && run.phase === 'done'`. Mover o detalhe longo para Problema. Usar `Spinner size="sm"` e anel interno de dica 4px em `var(--zz-accent)`. O modo de movimento reduzido continua a usar 0ms no Board. Só `revealing` desenha a seta `BOARD_ARROW.success`.
- [ ] **Step 7: Distribuir a tela** com `panelLabel=m.title` e chaves na ordem abaixo. Usar a primeira aba como inicial e `actions` para dica, solução, pular, próximo e link de análise com FEN. Sem nível manter as escolhas 900/1300/1700 e Pular / Skip 1500 em Problema com tabuleiro inicial inativo. Sem problemas mostrar `m.noPuzzles` e preservar os filtros.

| Chave | pt-BR / en | Conteúdo |
| --- | --- | --- |
| puzzle | `m.puzzle` Problema / Puzzle | Lado, `<Badge size="sm">{m.review}</Badge>` neutro se `run.review` (Revisão de erro / Mistake review), metadados e Lichess no fim |
| performance | `m.performance` Desempenho / Performance | Em `StatsCard`, `m.stats.due(n)` (`m.due(n)` no escopo local de `stats`) só para `n = dueReviews(stats).length` maior que zero, três Stat inset no lugar de MiniStat, `tactics-rating` no nó de valor, oito temas mais tentados |
| filters | `m.filters` Filtros / Filters | Select Tema / Theme, SegmentedControl Dificuldade / Difficulty, descrição e fonte CC0 |

Manter na página a poda de ids ausentes via `PUZZLE_IDS` e `saveStats` ao montar. `newRun` escolhe o problema via `pickPuzzle` e fixa `Run.review: boolean` na criação. Não recalcular ao errar. Preservar a ref `seenReviews` entre abas e filtros. Em `nextPuzzle` excluir do banco da visita as revisões puladas ou concluídas com `run?.review && run.outcome !== 'failed'`. Passar `undefined` como `excludeId` após falha para permitir retorno no dia seguinte, senão o id atual.

- [ ] **Step 8: Substituir as barras manuais** por `ProgressBar` com nome `themeLabel(t, locale)`, percentual arredondado sobre 100 e tons success ≥70, warning ≥40, danger abaixo. Manter proporções textuais, sequência, filtros pela URL e dificuldade bloqueada antes do nível. Ocultar Desempenho até haver estatísticas. Contar todas as revisões vencidas independentemente dos filtros e manter o timer de atualização à meia-noite local com limpeza ao desmontar.
- [ ] **Step 9: Verificar** `pnpm vitest run src/features/tactics src/components/Board.test.tsx` (PASS inclusive som, idioma, nível, filtros e fila) e os **gates**.
- [ ] **Step 10: Commit** `feat(tactics): keep failed attempts visible and ready for immediate retry`.

---

### Task 9: Jogar, da configuração ao resultado

**Files:**
- Modify: `src/features/play/PlayPage.tsx:29–402`, `src/features/play/messages.ts`
- Test: `src/features/play/PlayPage.test.tsx`

**Interfaces:**
- Consumes: `BoardWorkspace<K>(props: BoardWorkspaceProps<K>): React.JSX.Element` para `'setup'` ou `'game' | 'moves'`, `SegmentedControl<ColorChoice>` da Task 3, `Radio(props: RadioProps)`, `FeedbackBox(props: FeedbackBoxProps)` e `requestConfirm(options: ConfirmOptions): Promise<boolean>`.
- Produces: default `PlayPage(): React.JSX.Element`, mantendo `Setup(props: { onStart: (game: BotGame) => void })` e `Match(props: MatchProps)`. Em `playMessages` adicionar `game` = "Partida" / "Game", `botPlayed(san: string): string` = "Stockfish jogou {san}." / "Stockfish played {san}." e `played(san: string): string` = "Você jogou {san}." / "You played {san}.".

- [ ] **Step 1: Converter o arquivo de testes para relógio falso**. Usar `vi.useFakeTimers()` antes do render e `vi.useRealTimers()` após cleanup. Substituir `botDelay` e esperas reais, inclusive `waitFor` e `findBy` dependentes de timers, por `await act(async () => { await vi.advanceTimersByTimeAsync(ms) })` seguido de consultas síncronas. Usar 0 para promessas de confirmação, erro e retry. Conservar o mock de `Math.random` e os casos de som, captura, abandono e desistência.
- [ ] **Step 2: Testar** `holds even a mating reply while confirming` (Focus 4). Na fixture de mate existente responder `d8h4` com a confirmação aberta, avançar 350ms. Após cancelar resolver a segunda chamada com o mesmo lance e testar o limite 349 + 1ms. `live` é a região da Task 7. Repetir em en via mensagens.

```tsx
expect(listGames()).toHaveLength(0)
expect(live).not.toHaveTextContent('Qh4#')
expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled()
// aos 349ms da nova resposta
expect(screen.queryByTestId('game-verdict')).toBeNull()
// aos 350ms
expect(listGames()).toHaveLength(1)
expect(live).toHaveTextContent(m.botPlayed('Qh4#'))
expect(live).toHaveTextContent(m.lost)
expect(live).not.toHaveTextContent(m.yourTurn)
expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1)
```

Em `configures one panel and switches to moves` remover `play:current`, ativar desktop, iniciar com brancas e nível 3, abrir Lances. Em `shows a win even on the moves tab` restaurar jogador de pretas, `moves:['f2f3','e7e5','g2g4']`, selecionar Lances e jogar d8–h4 pelo DOM.

```tsx
expect(screen.getByRole('img',{name:boardMessages[locale].label})).toBeVisible()
expect(screen.queryByRole('tablist')).toBeNull()
expect(within(screen.getByRole('radiogroup',{name:m.level})).getAllByRole('radio')).toHaveLength(8)
// após começar e abrir Lances
expect(screen.getByRole('tabpanel',{name:m.moves})).toHaveTextContent(m.firstMove)
// vitória com o histórico restaurado
expect(screen.getByTestId('game-verdict')).toHaveTextContent(m.won)
expect(screen.getByTestId('game-verdict').closest('.bg-success-soft')).not.toBeNull()
for (const name of [m.reviewGame,m.openInAnalysis,m.newGame]) expect(screen.getByRole('button',{name})).toBeVisible()
```

- [ ] **Step 3: Confirmar** `pnpm vitest run PlayPage`, FAIL pela ausência de abas e anúncio.
- [ ] **Step 4: Migrar Setup** para seção única `setup` com `m.newGame` Nova partida / New game, `active="setup"` e callback sem efeito. Tabuleiro inicial de leitura orientado pela preferência. Cor por `SegmentedControl` white/random/black, níveis de `BOT_LEVELS` como oito rótulos selecionáveis em grid de duas colunas com `Radio name="level"`, descrição de rating e destaque accent-soft no selecionado. `actions` recebe Começar partida / Start game. Preservar preferências e sorteio.
- [ ] **Step 5: Migrar Match** preservando a chave `startedAt` e os efeitos no componente pai das abas. `panelLabel=m.title`, `game` inicial com status, retry, desfazer, desistir, nova partida e link para Partidas / Games. `moves` com `m.moves` Lances / Moves e histórico numerado. Usar `PlayerTag` do bot acima e do jogador abaixo, `Spinner size="sm"` e `turn-status` no status. Falha do motor em `FeedbackBox` danger `role="alert"` junto ao retry. Manter bloqueio do bot durante confirmação e guardas de desfazer e desistir.
- [ ] **Step 6: Ligar o retorno** ao último lance efetivado, usando `last.color` e `last.san`. Exibir lance e vez com `m.thinking` ou `m.yourTurn` e `m.check` se aplicável. Sem avaliação didática em Jogar, o veredito é a aceitação do lance ou o resultado terminal. Atualizar a frase ao responder, sem repetir o lance por mudança de aba, retry ou cancelamento. Após desistência anunciar resultado e motivo sem atribuir novo lance ao bot.
- [ ] **Step 7: Substituir o Card final** por `FeedbackBox size="lg"` em `feedback` com `game-verdict`, resultado, motivo localizado e as três ações do teste. (decisão do plano) Usar success, danger ou neutral conforme vitória, derrota ou empate elimina a disputa da borda com `border-line` sem ampliar a API de Card. Remover o botão duplicado do cabeçalho. Se `gameId` for nulo substituir só a ação de revisar pelo alerta `m.saveFailed`. Manter o PGN para Análise.
- [ ] **Step 8: Verificar** `pnpm vitest run src/features/play` (PASS sem sleeps reais) e os **gates**.
- [ ] **Step 9: Commit** `feat(play): share the board layout and announce committed moves and results`.

---

### Task 10: Análise, navegação e entrada de partidas

**Files:**
- Modify: `src/features/analysis/AnalysisPage.tsx:33–551`, `src/features/analysis/messages.ts`
- Test: `src/features/analysis/AnalysisPage.test.tsx`

**Interfaces:**
- Consumes: `BoardWorkspace<K>(props: BoardWorkspaceProps<K>): React.JSX.Element` com `K = 'engine' | 'moves' | 'load'`, `ClassGlyph(props: { cls: MoveClass }): React.JSX.Element`, `CLASS_TEXT`, `IconButton`, `Checkbox`, `ProgressBar`, `Badge`, `EvalBar(props: EvalBarProps)` e `toast(message: string, tone?: ToastTone): void`.
- Produces: default `AnalysisPage(): React.JSX.Element`. Em `analysisMessages`, `loadTab` = "Carregar" / "Load", `whiteTurn` = "Vez das brancas." / "White to move.", `blackTurn` = "Vez das pretas." / "Black to move.", `stockfish` = "Stockfish" / "Stockfish", `engineName` = "Stockfish 19 · lite" nos dois idiomas. Usar `GAME.legend` de `review/messages.ts`.

- [ ] **Step 1: Testar** `owns shortcuts only outside controls` (Focus 2). Com desktop ativo carregar `?pgn=1.%20e4%20e5` e `analyze` pendente. Guardar `fen` = `currentFen(parseInput('1. e4 e5')!)`. Pressionar ArrowRight em Motor, Home na aba Lances, e Home em descendentes de `dialog`, `[role=dialog]`, `[role=radiogroup]` e `[role=tablist]` montados junto à página sem handlers. Disparar também Home cancelável já prevenido no body e `f` no textarea. Antes de `f`, guardar `bottom = screen.getByRole("meter").firstElementChild` com motor ativo. Depois exigir `expect(bottom).toHaveStyle({bottom:"0px"})` para verificar a orientação inicial. Verificar após cada evento, depois Home e End no body.

```tsx
expect(screen.getByRole('tab',{name:m.moves})).toHaveFocus() // após ArrowRight
expect(screen.getByText(fen)).toBeInTheDocument()
expect(analyze).toHaveBeenCalledTimes(1)
// Home livre, depois End livre
expect(analyze).toHaveBeenLastCalledWith(START_FEN,expect.anything())
fireEvent.keyDown(document.body,{key:'End'})
expect(analyze).toHaveBeenLastCalledWith(fen,expect.anything())
```

- [ ] **Step 2: Testar** `connects a book move, verdict and square badge`. Mockar `useBook` com `{size:1,has:()=>true}`, abrir `1. e4` em pt-BR e en, selecionar Lances. `l` é `LABELS[locale]`.

```tsx
expect(screen.getByTestId('move-class')).toHaveTextContent(l.classSentence.book('e4'))
expect(screen.getByTestId('square-badge')).toHaveAttribute('data-square','e4')
expect(document.querySelector('[data-class="book"] svg')).not.toBeNull()
expect(screen.getByText(GAME[locale].legend).closest('details')).not.toHaveAttribute('open')
expect(live).toHaveTextContent(m.blackTurn)
expect(live).toHaveTextContent(l.classSentence.book('e4'))
```

No teste de retry em inglês atualizar as duas asserções de contraste para `expect(screen.getByText(fen)).toHaveClass('text-fg-muted')` e `expect(screen.getByRole('textbox')).toHaveClass('placeholder:text-fg-muted')`.

Em `keeps load errors inline and copies via toast` montar também `ToastHost`, abrir URL com `?fen=invalid`, submeter `abc`, depois copiar FEN com `navigator.clipboard.writeText` resolvido. Limpar toasts e mocks após cada teste.

```tsx
expect(screen.getByRole('alert')).toHaveTextContent(m.urlError)
expect(screen.getByRole('alert')).toHaveTextContent(m.invalidInput)
expect(screen.getByRole('textbox')).toHaveValue('abc')
const copied = await screen.findByText(m.copied('FEN'))
expect(copied.closest('[role="status"]')).not.toBeNull()
```

- [ ] **Step 3: Confirmar** `pnpm vitest run AnalysisPage`, FAIL por navegação indevida, ausência de abas e alerta.
- [ ] **Step 4: Corrigir onKey antes de montar Tabs**. Ignorar `defaultPrevented`, Alt/Ctrl/Meta, inputs, select, textarea, editáveis e descendentes de `dialog, [role="dialog"], [role="tablist"], [role="radiogroup"]` via `closest` em alvo `Element`. Preservar Left/Right, Home/End e `f` fora desses controles. Só prevenir atalhos atendidos.
- [ ] **Step 5: Migrar a coluna**. Manter `PageHeader` e nova análise. Trocar `NavButton` pelos quatro `IconButton` de chevrons com `m.nav` e o de virar com `FlipIcon` e `m.flip` em `controls`. Preservar desabilitados nos extremos. `evalBar` recebe `EvalBar` quando o motor estiver ligado com orientação e `score` atuais. Em `feedback` manter `move-class` com glifo, sentença e ajuda da classe do cursor, ou só SAN se ainda não classificado. Anunciar SAN sem figurinas, classe quando chegar e vez pelo FEN ou resultado final. Ignorar atualizações de profundidade sem mudança de classe.
- [ ] **Step 6: Montar Motor / Engine** (`engine` inicial salvo erro da URL, `panelLabel=m.title`). Manter profundidade 22, MultiPV 3, `engine-depth`, seleção do primeiro lance com som, checkboxes de setas e Stockfish, retry e alerta. Substituir `LINE_COLORS` pela sequência `BOARD_ARROW.success`, `.info`, `.accent` por `multipv - 1`, desenhar a melhor por último. Usar borda esquerda de 3px no botão da linha no tom correspondente e `Badge` com `formatScore`, até 12 meios-lances com quebra. `Spinner size="sm"` nos dois usos. Preservar cancelamento e histórico do motor.
- [ ] **Step 7: Montar Lances / Moves** (`moves`). Preservar `data-ply`, numeração com pretas primeiro, seleção e lote de classificação com `ProgressBar`, cancelamento, revisão completa e mensagens próprias nessa seção. Usar `ClassGlyph` discreto por classe, livro de 12px em fg-muted, demais em `CLASS_TEXT`, nome localizado. Envolver `ClassLegend` em `details` fechado com `summary` Legenda das classificações / Classification legend.
- [ ] **Step 8: Montar Carregar / Load** (`load`, inicial se `init.error`). Nomear textarea por `m.load` e aplicar fg-muted ao FEN e ao placeholder. Isolar mensagens de carga e cópia das de lote. FEN/PGN inválido, falha de cópia, de classificação ou de salvar aparecem em `FeedbackBox` danger `role="alert"` junto ao controle correspondente. Em sucesso da cópia chamar `toast(m.copied(label))` por 4s, limpar estado de erro de cópia. Preservar carregamento por URL, texto controlado, confirmações de carga e links.
- [ ] **Step 9: Verificar** `pnpm vitest run src/features/analysis` (PASS inclusive retry em inglês) e os **gates**.
- [ ] **Step 10: Commit** `feat(analysis): separate engine, moves and load with keyboard-safe tabs`.

---

### Task 11: Verificação da fase

**Files:**
- Create: `scripts/capture-redesign.mjs`
- Test: Create `src/test/redesignSeed.test.ts`
- Saída local: `/tmp/zz-shots/`, fora do Git.

**Interfaces:**
- Consumes: domínio real de jogos e revisão, `fakeEngine`, `fensOf`, `SCHOLAR_SANS` e `SCHOLAR_PGN` de `src/features/review/__tests__/testUtils.ts`, `filterPuzzles(puzzles: Puzzle[], filters: PuzzleFilters, rating: number): Puzzle[]` e `emptyStats(rating?: number): TacticsStats`.
- Produces: no teste, `seedRedesign(): Promise<Record<string,string>>` com os pares serializados de localStorage. CLI `node scripts/capture-redesign.mjs <url-local> <diretório>`, lê `seed.json` no diretório, grava `<tema>-<cena>-<largura>.png` e `report.json` com medidas e ações. Falha com saída 1 se faltar uma cena ou asserção.

- [ ] **Step 1: Escrever** `loads a classified game and deterministically picks 007tv`. Limpar storage de jsdom, usar `game` para a partida com `SCHOLAR_PGN` em `listGames()`, `seed` para o mapa retornado e `filters` para skewer/easy.

```ts
expect(listGames()).toHaveLength(2)
expect(loadReview(game)?.moves).toHaveLength(7)
expect(loadIndex()[game.id].plies).toBe(7)
expect(seed['zugzwang:review:analysis:'+game.id]).toBeDefined()
expect(pickPuzzle(PUZZLES,filters,loadStats())?.id).toBe('007tv')
```

- [ ] **Step 2: Confirmar** `pnpm vitest run redesignSeed`, FAIL por `seedRedesign` ausente.
- [ ] **Step 3: Gerar o cenário pelo teste**. Usar `saveGame` para Alice × Bob (pretas, 1-0) e outra partida `1. d4 d5 *`. Reproduzir a fixture `store (mocked storage)` de `insights.test.ts` com `analyzePositions`, `hashPgn`, `DEFAULT_SETTINGS` e `saveReview`, usando o storage real do jsdom. Salvar `tactics:filters` com `{theme:'skewer',difficulty:'easy'}` e stats com os demais candidatos de `filterPuzzles` em `recent`, sem vencidas, e garfo 7/10. Confirmar que só sobrou `007tv`. Exportar somente chaves `zugzwang:` para JSON quando `ZZ_CAPTURE_SEED` indicar o caminho. Sem essa variável o teste não grava arquivo.
- [ ] **Step 4: Validar os dados** com `mkdir -p /tmp/zz-shots && ZZ_CAPTURE_SEED=/tmp/zz-shots/seed.json pnpm vitest run redesignSeed`. Esperado PASS e JSON não vazio.
- [ ] **Step 5: Escrever a prova no navegador**. (decisão do plano) Versionar um script pequeno sem dependências novas para repetir cliques e capturas nas fases 2–5 sem depender de scripts temporários. Usar Node 22+, `fetch` e `WebSocket` nativos com Chrome DevTools Protocol, Chrome via `CHROME_BIN` ou binário local, perfil temporário exclusivo, depuração em loopback e encerramento em `finally`. Restringir a URL ao preview local. Antes de cada cena restaurar a seed e gravar tema e idioma em JSON nas chaves `zugzwang:settings:theme` e `zugzwang:settings:locale`. Capturar em pt-BR e repetir os Steps 9 e 10 em en sem novas imagens. Esperar fontes e a condição de DOM de cada cena com prazo de 30s. Acionar controles e casas por coordenadas centrais com `Input.dispatchMouseEvent`. Usar `Page.captureScreenshot` do viewport, escala 1, sem rolar antes da captura do erro. Automatizar os Steps 8–10 no mesmo comando. Gravar em `report.json` por cena, tema, idioma e dimensão as medidas, teclas, alvos de foco, papéis, nomes, textos e mutações da região viva, com esperado, observado e resultado de cada verificação. Salvar também as falhas antes de sair com código 1. Conferir a aplicação do tema via `document.documentElement.dataset.theme`, ignorando o tema do sistema.
- [ ] **Step 6: Executar a suíte e compilar**. `pnpm test && pnpm lint && pnpm exec tsc -b && pnpm build` deve sair 0 e gerar `dist/index.html`. `rg 'window\.confirm' src -g '*.tsx'` e `rg '📖|👍' src/features/review/labels.ts` não devem retornar ocorrências. `rg 'BOARD_MAX_WIDTH|rgba\(|<Spinner[^>]*h-4' src/features/{tactics/TacticsPage,play/PlayPage,analysis/AnalysisPage}.tsx` também deve ficar vazio.
- [ ] **Step 7: Capturar a matriz**. Iniciar `pnpm preview --host 127.0.0.1 --port 4173 --strictPort` em terminal separado. Executar `node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots`. Esperado 56 imagens da matriz e duas do erro, nos temas light e dark, em 390×844, 768×1024, 1024×768 e 1440×900.

| Cena | Rota e condição |
| --- | --- |
| today | `/` com as partidas salvas |
| openings | `/openings` com catálogo |
| tactics | `/tactics` após o lance inicial, tabuleiro interativo |
| setup | `/play` sem partida em andamento |
| play | `/play` após clicar Começar partida / Start game com brancas |
| analysis | `/analysis?pgn=1.%20e4%20e5` com `engine-depth` |
| review | `/review/game/<id>?ply=6` do jogo de Alice, `move-class` visível |
| wrong | Só 390×844, em Táticas clicar a2, a3 após ...Qxg5 e capturar assim que `puzzle-feedback` contiver a3 e `feedback.wrong` |

- [ ] **Step 8: Conferir as imagens e o relatório**. Nos dois temas, página sem overflow horizontal, rótulos inteiros, painel a 24px da coluna no desktop, barra de avaliação à esquerda, ações fora do corpo rolável, coordenadas na cor oposta, tema correto desde a primeira pintura e persistido ao recarregar. Em 1024×768 e 1440×900, medir `rail` (o `aside` visível) após carregar as fontes. Exigir `rail.scrollHeight <= rail.clientHeight` e, para cada par de retângulos `a`, `b` de links e botões visíveis da lateral, `a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top`. Registrar alturas e retângulos no relatório. Em `wrong` exigir `scrollY === 0`, topo do tabuleiro ≥ limite inferior do cabeçalho móvel e base da primeira linha do veredito (primeiro retângulo de um Range) ≤ topo da navegação inferior. Conferir que a seta marca a2–a3 e aceitar f3–f7 sem botão intermediário. Repetir com movimento reduzido.
- [ ] **Step 9: Validar teclado e nomes pelo script**. Nos dois idiomas usar `Input.dispatchKeyEvent` com pressionamento e soltura, incluindo Shift em Shift+Tab. Registrar `document.activeElement` e foco visível após cada tecla e obter papéis e nomes por `Accessibility.getFullAXTree`.

  - Em página recém-aberta, Tab alcança o link de salto e Enter foca `#main-content` sem contorno. Em nova visita percorrer com Tab e Shift+Tab logo, seis links, som, tema, PT, EN e dados. Ativar som com Enter e conferir inversão de `aria-pressed` sem alterar o nome. No celular abrir Mais / More e verificar a ordem da Task 4.
  - Em Análise no desktop estreitar temporariamente a tablist a 160px e exigir `scrollWidth > clientWidth`. Setas circulares, End e Home trazem a aba ativa inteira para dentro da lista, sem mudar o FEN. Tab entra no painel e Shift+Tab volta à aba. Verificar os nomes da navegação e do medidor Avaliação / Evaluation.
  - Em Jogar, mover e2–e4 de brancas e esperar a resposta do bot. Abrir Nova partida / New game com Enter. Foco inicial em Cancelar / Cancel, Tab e Shift+Tab contidos no diálogo e Escape devolve o foco ao disparador.
  - Atravessar nos dois sentidos o tabuleiro em `setup`, `review` e Táticas antes da escolha do nível (remover só `zugzwang:tactics:stats` da seed nessa visita). Exigir zero paradas internas, imagem Tabuleiro de xadrez / Chessboard e nenhum descendente interativo exposto.

- [ ] **Step 10: Validar a região viva pelo script**. Em pt-BR e en observar o DOM desde a montagem com `MutationObserver`. Exigir em cada workspace um único `main [aria-live="polite"][aria-atomic="true"]` persistente. Registrar o texto de cada atualização, inclusive trocas do filho com conteúdo idêntico. Em Táticas exigir Qxg5, duas respostas distintas no DOM com a3, veredito e vez ao repetir a2–a3, depois Kd8 após f3–f7. Em Jogar comparar a frase da Task 9 à SAN da resposta real, obtida com `chess.js` a partir dos lances em `zugzwang:play:current`, e conferir a vez. Em Análise exigir e5, a classe de `move-class` e vez das brancas. Com classe estável, troca de aba e avanço de profundidade geram zero mutações na região. Conferir `report.json` sem falhas e encerrar o preview.
- [ ] **Step 11: Commit** `test(ui): make seeded redesign captures repeatable`. Incluir apenas o script e o teste. Relatar comandos, caminhos, dimensões, 58 capturas, resultados automatizados e pendências por fase.

## Verificação manual do dono

Fora dos critérios de conclusão do agente, com leitor de tela real em pt-BR e en.

- Ouvir em Táticas a introdução, cada erro repetido e a réplica, em Jogar o lance do bot e em Análise a classe e a vez.
- Confirmar que a fala acompanha o idioma ativo, sem reler o painel nem repetir anúncios por profundidade ou troca de aba.
