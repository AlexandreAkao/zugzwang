# Redesign Zugzwang, Fase 5 (Qualidade): plano de implementação
> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fechar o redesign: consertar o que as fases 2 a 4 deixaram visível no celular e no desktop, acertar títulos, foco e peças repetidas do kit, provar contraste e teclado em todas as telas com checagens automáticas no navegador e limpar o código e os testes que ficaram para trás.

**Architecture:** As tarefas 1 a 4 mudam telas e o kit em `src/components/ui/`, cada uma com testes no Vitest e uma checagem nova no script de capturas quando o problema só aparece com layout real. As tarefas 5 e 6 acrescentam ao `scripts/capture-redesign.mjs` duas varreduras genéricas (contraste de todo texto e ícone; parada de Tab por Tab), rodam em todas as cenas e corrigem o que elas acharem. A tarefa 7 limpa código e testes e termina com a rodada completa de capturas sem falhas.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`), react-router-dom 7, lucide-react, Vitest, Testing Library, jsdom, Chrome headless via CDP (`scripts/capture-redesign.mjs`), pnpm.

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md`, §§4, 7.4, 7.5, 7.6, 7.8, 7.10, 8 item 5 e 10. Pendências herdadas: memórias `redesign-phase-5-inputs` e `redesign-phase-4-inputs` (copiadas para dentro das tarefas abaixo).

## Decisões do plano

O dono revisa estas escolhas antes da execução.

1. **Barra do topo no celular** mostra sempre "Zugzwang" ao lado do logo. §7.6 pede o título da página, mas o `h1` está logo abaixo e a aba inferior ativa já marca a seção, então o título aparecia duas vezes em quase toda página. Se estiver errado, volta numa linha em `MobileBar.tsx`.
2. **Ícone de Hoje** vira `Sunrise` (sol nascendo). `Sun` já é o ícone do tema claro, logo abaixo na mesma barra lateral.
3. **Aviso de backup** volta no diálogo "Seus dados", no lugar da frase curta "Seus dados ficam apenas neste navegador.", com o texto que estava na Home até a fase 4. A frase curta continua no menu "Mais".
4. **Primeira visita no desktop**: os três atalhos de "Comece por aqui" viram blocos `inset` maiores, com o ícone num círculo de acento, título, texto e um "Começar" com seta no rodapé de cada bloco. A página não ganha conteúdo novo.
5. **Stats da Home no celular** ficam numa linha de três, mais compactos (`Stat dense`), em vez de três cartões empilhados.
6. **Painel "Problema" de Táticas** mostra, abaixo de "Você joga de brancas", o rating do usuário, o tema e a dificuldade do filtro ativo.
7. **Títulos** seguem h1 → h2 → h3 sem pular nível. Um `EmptyState` que é o conteúdo principal sob o `h1` usa `h2`; dentro de um card ou de uma seção do painel continua `h3`. No desktop, cada aba do painel do `BoardWorkspace` ganha um `h2` só para leitores de tela com o nome da aba.
8. **Fim da sessão de treino de abertura**: o foco vai para o título "Sessão concluída" (`h2`), que o leitor de tela lê ao receber o foco. As quatro ações do resultado de uma linha ficam numa grade 2×2 de botões de mesma largura, em vez de quebrar a linha ao acaso.
9. **Toast com diálogo aberto** aparece dentro do diálogo, acima do fundo escurecido, e continua sendo anunciado.
10. **"Erros graves/part." em Onde estou errando**: a explicação sai do `title` (que não abre no toque) e vira uma nota visível abaixo da tabela e dos cartões "Por abertura".
11. **Contraste** segue o WCAG AA: 4,5:1 para texto abaixo de 24px (abaixo de 18,66px em negrito), 3:1 acima disso e para ícones. É mais rígido que §7.10 entre 15 e 23px; hoje todo texto usa tokens que já passam de 4,5:1 (`tokens.test.ts`). Ficam fora: o tabuleiro (é uma imagem com nome acessível), controles desabilitados, texto só para leitores de tela e imagens.
12. **`Stat`** ganha `role="group"` com o rótulo como nome. Leitores de tela agrupam valor e rótulo, e os testes acham o Stat por papel em vez de subir `parentElement`.
13. **Fica fora desta fase:** erros de importação continuam no idioma em que apareceram depois de trocar o idioma (precisa de códigos de erro nos importadores); o abort da checagem do motor em Treinar meus erros continua no cleanup do efeito; `playedBest` continua em `review/format.ts`; as conferências manuais do dono (treino com erros no computador e no celular, estudo só pelo teclado, leitor de tela real, Home com dados reais no celular).

## Global Constraints

- Tudo roda no cliente, sem servidor e sem dependências novas. Lucide só em `ui/icons.ts`.
- Manter os 11 `data-testid` da fase 1 (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`), também `tactics-rating`, `summary-${c}` e `class-count-${c}`.
- Toda string de interface passa por `defineMessages` no `messages.ts` da feature, pt-BR e en, sem texto fixo em JSX. Os textos novos são os deste plano, palavra por palavra. Apagar as chaves que ficarem sem uso.
- §5: "Textos mudam só onde o emoji sai e nas mensagens e ações previstas na auditoria." Esta fase só acrescenta os textos listados aqui.
- Só tokens semânticos (`text-fg`, `bg-surface-2`, `text-danger-text`…). Nenhuma classe de paleta (`zinc-`, `emerald-`, `red-`, `amber-`, `sky-`, `yellow-`, `accent-300/400/500/600`) em `src/`.
- Interface 14px/1,5, leitura 15px, título 24px semibold, seção 15px semibold, caixa alta só nos rótulos de estatística de 11px. Números em `tabular-nums`.
- Raio 6px nos controles, 10px nos cards, 999px nas pílulas. 16px entre cards, 24px entre seções. Sem card com borda dentro de card.
- §7.10: "Anel de foco visível em todo controle, no acento, 2px fora." O anel global é `outline: 2px solid var(--zz-accent); outline-offset: 2px` em `:focus-visible` (`src/index.css`).
- §10: "Tab nunca para dentro de um tabuleiro só de leitura." e "Navegação completa por teclado na barra lateral, nas abas e nos diálogos."
- URLs, chaves do localStorage, backup, SRS, rating e classificação de lances não mudam (§3).
- Antes de cada commit executar `pnpm lint && pnpm exec tsc -b && pnpm test` (daqui em diante **gates**, saída 0, sem falhas). Usar a mensagem em inglês indicada e `git add` só nos arquivos da tarefa, mais os consumidores que `tsc -b` exigir, nomeados no relatório.
- **Rodada no navegador** (tarefas que mexem no script): `ZZ_CAPTURE_SEED=<dir>/seed.json pnpm vitest run redesignSeed`, depois `pnpm build && pnpm preview --port 4174` num terminal à parte, depois `node scripts/capture-redesign.mjs http://127.0.0.1:4174 <dir>`. O relatório lista as checagens que falharam; a tarefa só termina com 0 falhas. O README (seção do script de capturas) explica cada checagem nova.
- Testes que afirmam textos ou classes antigas mudam na tarefa que muda a tela. Nenhuma asserção de comportamento sai sem outra equivalente.

## Review Focus

1. Texto sobre fundo translúcido (barra do topo `bg-surface/90`, caixas `-soft` a 14%): a checagem de contraste compõe as camadas até um fundo opaco, sem tratar a primeira cor encontrada como opaca (Task 5, calibração).
2. Inglês é mais longo: na Home a 390px os três Stats continuam numa linha e nenhum rótulo é cortado também em `en` (Task 1).
3. Controle focado atrás da barra inferior fixa do celular: a varredura de Tab acusa o controle coberto (Task 6).
4. Um toast disparado com um diálogo aberto fica dentro do diálogo e numa região `aria-live` que já existia antes da mensagem (Task 4).
5. Estatísticas de táticas salvas com `rating: null`: Home, Treino do dia e Táticas mostram o rating padrão, nunca "null" nem vazio (Task 7).

## File Map

Caminhos a partir de `src/` salvo `scripts/` e `README.md`.

| Arquivos | Responsabilidade |
| --- | --- |
| `features/home/{HomePage,RecentGames,TrainingCard}.tsx`, `home/messages.ts`, `components/ui/Stat.tsx` | Home no celular e primeira visita |
| `components/{MobileBar,DataDialog}.tsx`, `components/messages.ts`, `ui/icons.ts`, `features/tactics/{TacticsPage.tsx,messages.ts}` | Barra do topo, ícone de Hoje, aviso de backup, painel Problema |
| `test/headings.ts`, `ui/{EmptyState,PageHeader,buttonClasses}.ts(x)`, `components/BoardWorkspace.tsx`, telas com `EmptyState`, `openings/ui/TrainerSession.tsx` | Títulos, foco no fim do treino, ações que quebram linha |
| `ui/{SectionTitle,RadioTile}.tsx`, `features/review/PhaseBar.tsx`, `ui/{ToastHost,Dialog}.tsx`, `ui/dialogStack.ts` | Peças compartilhadas, toast sobre diálogo |
| `scripts/capture-redesign.mjs`, `index.css`, `tokens.test.ts`, telas que falharem | Checagens de contraste e teclado e as correções |
| Vários (lista na Task 7) | Limpeza de código e testes |

---

### Task 1: Home no celular e primeira visita

**Files:**
- Modify: `src/features/home/{HomePage,RecentGames,TrainingCard}.tsx`, `src/features/home/messages.ts`, `src/components/ui/Stat.tsx`, `scripts/capture-redesign.mjs`, `README.md`
- Test: `src/features/home/HomePage.test.tsx`, `src/components/ui/__tests__/DataDisplay.test.tsx`

**Interfaces:**
- Produces: `StatProps.dense?: boolean` (padrão `false`): `p-3 sm:p-4` em vez de `p-4` e valor `text-xl sm:text-2xl`. Só vale para a variante `default`.
- Produces: `homeMessages.startHere.go`: pt-BR `'Começar'`, en `'Start'`.

- [ ] **Step 1: Testes que falham**
  - `DataDisplay.test.tsx` › `a dense Stat uses the compact padding and value size`: `expect(root).toHaveClass('p-3', 'sm:p-4')` e o valor com `text-xl`.
  - `HomePage.test.tsx` › `shows the three stats in one row on every width`: o contêiner dos três Stats tem `grid-cols-3` sem prefixo de largura.
  - `HomePage.test.tsx` › `recent games keep their fixed widths only from sm up`: a célula do resultado tem `sm:min-w-[7rem]` e não `min-w-[7rem]`; a data tem `sm:w-24` e não `w-24`.
  - `HomePage.test.tsx` › `first visit shows each shortcut as a block with a start cue`: cada um dos três links continua com o nome do título (`getByRole('link', { name: 'Importar partidas' })`) e contém o texto "Começar".
- [ ] **Step 2:** Rodar `pnpm vitest run src/features/home src/components/ui/__tests__/DataDisplay.test.tsx`. Esperado: os quatro testes novos falham.
- [ ] **Step 3: Implementar**
  - `Stat`: a prop `dense`.
  - `HomePage`: os Stats em `grid grid-cols-3 gap-2 sm:gap-4`, cada um com `dense`.
  - `RecentGames`: os prefixos `sm:`.
  - `StartHere` (decisão 4): cada link vira `rounded-card bg-surface-2 p-5 flex flex-col` com hover em `bg-line`. O ícone fica num círculo `rounded-full bg-accent-soft p-2.5 text-accent-text`. O título vai em `text-[15px] font-semibold text-fg`, seguido do texto em muted. No rodapé do bloco (`mt-auto pt-3`) vem "Começar" em `text-accent-text` com `NextIcon` de 16px. A grade fica `sm:grid-cols-3 gap-4`. O nome do link continua vindo de `aria-labelledby`/`aria-describedby`.
- [ ] **Step 4: Checagens no script.** Na cena `today` a 390px, em pt-BR e também em `en` (Review Focus 2):
  - os três Stats têm o mesmo `top`;
  - nenhum rótulo de Stat é cortado (`scrollWidth <= clientWidth`);
  - o nome dos jogadores na primeira linha de "Últimas partidas" tem pelo menos 150px de largura.

  Na cena `welcome`, nenhum elemento tem o texto "Treino do dia".
- [ ] **Step 5:** Gates e rodada no navegador com 0 falhas. Comparar `light-welcome-1440.png` e `dark-today-390.png` com as da fase 4 e registrar no relatório.
- [ ] **Step 6: Commit** `feat(home): fit today on phones and give the first visit weight`

### Task 2: Barra do topo, ícone de Hoje, aviso de backup e painel Problema

**Files:**
- Modify: `src/components/{MobileBar,DataDialog}.tsx`, `src/components/messages.ts`, `src/components/ui/icons.ts`, `src/features/tactics/{TacticsPage.tsx,messages.ts}`
- Test: `src/components/AppShell.test.tsx`, `src/components/DataDialog.test.tsx`, `src/features/tactics/TacticsPage.test.tsx`

**Interfaces:**
- Produces: `TodayIcon` passa a ser `Sunrise` em `ui/icons.ts`.
- Produces: `shellMessages.data.warning`:
  - pt-BR: `'Seu progresso fica só neste navegador: limpar os dados do navegador apaga tudo. Exporte um backup para guardar ou levar para outro computador.'`
  - en: `'Your progress lives only in this browser: clearing the browser data erases it. Export a backup to keep it safe or move it to another computer.'`
- Produces: `tacticsMessages.yourRating`: pt-BR `'Seu rating'`, en `'Your rating'`.
- Produces: `tacticsMessages.anyTheme`: pt-BR `'Todos'`, en `'All'`.

- [ ] **Step 1: Testes que falham**
  - `AppShell.test.tsx` › `the phone top bar shows the app name, not the page title`: em `/` e em `/tactics` o `header` do celular tem o texto "Zugzwang" e não "Hoje" nem "Táticas".
  - `AppShell.test.tsx` › `Today uses the sunrise icon`: o ícone renderizado no item Hoje é o `Sunrise`, comparado pelo nome do componente ou pela classe `lucide-sunrise`.
  - `DataDialog.test.tsx` › `warns that clearing browser data erases progress`: o diálogo aberto mostra o texto de `data.warning` e não mostra mais `data.local`.
  - `TacticsPage.test.tsx` › `the problem tab shows the rating and the active filter`: com `rating: 1620` salvo e filtro padrão, a aba Problema mostra "Seu rating" com "1620", "Tema" com "Todos" e "Dificuldade" com o rótulo da dificuldade automática.
- [ ] **Step 2:** Rodar esses arquivos. Esperado: os quatro falham.
- [ ] **Step 3: Implementar**
  - `MobileBar`: o `span` mostra `'Zugzwang'` sempre (decisão 1). Apagar `activeNavItem` do import se ficar sem uso.
  - `icons.ts`: `Sunrise as TodayIcon`.
  - `DataDialog`: `<p>{m.data.warning}</p>` no lugar de `m.data.local`.
  - `PuzzleDetails` recebe `stats.rating` e os `filters` e mostra um `dl` de três linhas abaixo de "Você joga de…". Cada linha é `dt` em muted e `dd` em `text-fg tabular-nums`, como `OpeningFigure` em Insights. O valor do tema é `anyTheme` quando o tema é `'all'` e `themeLabel(tema)` nos demais. A dificuldade usa o rótulo de `DIFFICULTIES`.
- [ ] **Step 4:** Gates. Rodada no navegador com 0 falhas.
- [ ] **Step 5: Commit** `fix(ui): settle the phone bar, the today icon, the backup warning and the problem tab`

### Task 3: Títulos e foco

**Files:**
- Create: `src/test/headings.ts`
- Modify:
  - kit: `src/components/ui/{EmptyState,PageHeader}.tsx`, `src/components/ui/buttonClasses.ts`, `src/components/BoardWorkspace.tsx`
  - página e fim de treino: `src/components/ErrorBoundary.tsx`, `src/features/openings/ui/{TrainerSession,ReviewQueuePage}.tsx`
  - telas de Partidas: `src/features/review/{GamesView,InsightsView,DrillsView}.tsx`
  - outras telas com `EmptyState` que a regra pegar
  - script: `scripts/capture-redesign.mjs`, `README.md`
- Test:
  - kit: `src/components/ui/__tests__/Feedback.test.tsx` (EmptyState), `src/components/BoardWorkspace.test.tsx`
  - Aberturas: `src/features/openings/__tests__/{trainer,pages}.test.tsx`
  - testes de página que recebem `expectHeadingOrder`

**Interfaces:**
- Produces: `expectHeadingOrder(root: HTMLElement = document.body): void` em `src/test/headings.ts`. Coleta `h1`–`h6` em ordem de documento, inclusive os `sr-only`. Falha se o primeiro não for `h1` ou se algum nível passar do anterior mais 1. A mensagem de falha lista a sequência de níveis e textos.
- Produces: `EmptyStateProps.focusOnMount?: boolean`. O título ganha `tabIndex={-1}` e recebe foco no primeiro render.
- Consumes: nada das tarefas anteriores.

- [ ] **Step 1: Testes que falham**
  - `headings` em cada tela abaixo, com `expectHeadingOrder()` depois do render:
    - Táticas: desktop com tabuleiro, e sem problemas no filtro, desktop e celular;
    - Minhas partidas vazia;
    - Onde estou errando vazia;
    - Treinar meus erros vazia;
    - fila de revisão de aberturas vazia;
    - estudo de abertura no desktop;
    - treino de abertura no desktop;
    - sessão de treino concluída;
    - tela de erro do `ErrorBoundary`.
  - `BoardWorkspace.test.tsx` › `each desktop tab panel starts with a screen-reader h2 named like its tab`.
  - `trainer.test.tsx` › `finishing the session moves focus to its heading`: depois da última "Próxima linha", `document.activeElement` é o `h2` "Sessão concluída". O mesmo vale para o caminho "Pular linha".
  - `trainer.test.tsx` › `the line result actions sit in a two-column grid`: o pai dos quatro botões tem `grid-cols-2`.
  - `Feedback.test.tsx` › `EmptyState focusOnMount focuses its title`.
- [ ] **Step 2:** Rodar `pnpm test`. Esperado: os testes novos falham, os demais passam.
- [ ] **Step 3: Implementar**
  - **Regra da decisão 7.** O `EmptyState` que é o conteúdo principal sob o `h1` recebe `titleAs="h2"`: Minhas partidas (os dois), Onde estou errando, Treinar meus erros (os três, se não estiverem dentro de uma seção com título), fila de revisão, sessão concluída. A tela do `ErrorBoundary` substitui a página inteira e recebe `titleAs="h1"`. Dentro de `Card` ou de seção do painel continua `h3`.
  - **`BoardWorkspace`.** No desktop com abas, cada `TabPanel` começa com `<h2 className="sr-only">{label}</h2>`.
  - **`TrainerSession`.** A tela de conclusão passa `titleAs="h2"` e `focusOnMount`. As quatro ações do resultado de linha ficam em `grid w-full grid-cols-2 gap-2`, com cada botão `w-full`.
  - **`PageHeader`.** O contêiner das ações perde `shrink-0` e fica `flex min-w-0 flex-wrap gap-2 sm:justify-end`. `BUTTON_BASE` ganha `whitespace-nowrap`, para que quebrem as ações e nunca o rótulo de um botão.
  - **Script.** A cena `queueEmpty` espera o título pelo texto `nothingDue` em qualquer `h1`–`h3`, e não mais por `main h3`.
- [ ] **Step 4: Checagens no script, em toda captura da matriz.**
  - `headings in order`: a mesma regra de `expectHeadingOrder`, avaliada na página.
  - `header actions inside header`: o retângulo de cada ação do `PageHeader` fica dentro do retângulo do cabeçalho.
- [ ] **Step 5:** Gates e rodada no navegador com 0 falhas.
- [ ] **Step 6: Commit** `fix(a11y): keep heading levels in order and focus the finished session`

### Task 4: Peças compartilhadas e acabamento

**Files:**
- Create: `src/components/ui/{SectionTitle,RadioTile}.tsx`, `src/components/ui/dialogStack.ts`, `src/features/review/PhaseBar.tsx`
- Modify:
  - kit: `src/components/ui/{Card,ToastHost,Dialog,index}.ts(x)`, `src/components/BoardWorkspace.tsx`
  - Aberturas: `src/features/openings/ui/{OpeningDetailPage,TrainerSession,StudyPage,TrainPage}.tsx`
  - Jogar: `src/features/play/PlayPage.tsx`
  - Home e Partidas: `src/features/home/WeaknessCard.tsx`, `src/features/review/{InsightsView.tsx,messages.ts}`
- Test:
  - kit: `src/components/ui/__tests__/{Card,FormControls,toast}.test.tsx`
  - telas: `src/features/review/__tests__/InsightsView.test.tsx`, `src/features/home/HomePage.test.tsx`

**Interfaces:**
- Produces: `SectionTitle({ as = 'h2', id, className, children }: { as?: 'h2' | 'h3'; id?: string; className?: string; children: ReactNode })`. Classes base `text-[15px] font-semibold text-fg`, unidas a `className` por `cn`. Substitui as quatro cópias de `SECTION_TITLE` e o título do `Card`.
- Produces: `RadioTile({ name, value, checked, onSelect, label, description, children }: { name: string; value: string; checked: boolean; onSelect: () => void; label: ReactNode; description?: ReactNode; children?: ReactNode })`.
  - Classes: `cursor-pointer rounded-control border px-3 py-2 transition-colors duration-150 motion-reduce:transition-none`.
  - Selecionado: `border-accent bg-accent-soft`. Não selecionado: `border-line hover:border-line-strong`.
  - `children` ficam em `mt-2 pl-6`.
  - Um clique em qualquer ponto do bloco seleciona; o `Radio` é a única parada de teclado.
  - Substitui o `ModeTile` de `TrainPage` e o bloco de nível de `PlayPage`.
- Produces: `PhaseBar({ phase, seriousPer100, max, children }: { phase: Phase; seriousPer100: number | null; max: number; children?: ReactNode })` e `BarLabel`, que sai de `InsightsView`. Ficam em `features/review/PhaseBar.tsx`, usados por `WeaknessCard` e `InsightsView`.
- Produces: `INSIGHTS.seriousNote` (`features/review/messages.ts`): pt-BR `'Erros graves por partida: erros, chances perdidas e blunders somados, divididos pelo número de partidas.'`, en `'Serious errors per game: mistakes, misses and blunders added up, divided by the number of games.'`. A chave `colSeriousTitle` some.
- Produces: `dialogStack` com `pushDialog(el: HTMLDialogElement): void`, `popDialog(el: HTMLDialogElement): void`, `topDialog(): HTMLDialogElement | null` e `subscribeDialogs(fn: () => void): () => void`.

- [ ] **Step 1: Testes que falham**
  - `Card.test.tsx` › `the card title is a SectionTitle h2`: o título tem as classes base.
  - `FormControls.test.tsx` › `a RadioTile selects on a click anywhere in the tile and keeps one tab stop`.
  - `toast.test.tsx` › `a toast fired while a dialog is open renders inside the dialog in a live region` (Review Focus 4). Abrir um `Dialog`, chamar `showToast`, conferir que o texto está dentro de `dialog[open]` e dentro de um `[aria-live="polite"]` que já existia antes da chamada. Depois de fechar o diálogo, o próximo toast volta para o host do `AppShell`.
  - `InsightsView.test.tsx` › `explains serious errors in a visible note instead of a tooltip`: o texto de `seriousNote` aparece e nenhum elemento do card "Por abertura" tem `title`.
  - `HomePage.test.tsx`: as barras por fase da Home continuam com os mesmos rótulos e valores (teste existente, sem mudança de asserção).
- [ ] **Step 2:** Rodar `pnpm test`. Esperado: os testes novos falham.
- [ ] **Step 3: Implementar**
  - **Peças compartilhadas.** Criar as três peças e trocar os usos. `WeaknessCard` chama `useMessages(homeMessages)` uma vez por componente.
  - **Toast com diálogo aberto (decisão 9).**
    - O `Dialog` registra-se em `dialogStack` ao abrir e sai ao fechar.
    - Cada diálogo renderiza uma região `aria-live="polite"` vazia e persistente. `ToastHost` lê `topDialog()` com `useSyncExternalStore` e, quando há diálogo, envia a mensagem por portal para essa região.
    - Conferir no navegador que o toast fica no rodapé da tela também dentro do diálogo. Se o `dialog` tiver `transform`, o `fixed` passa a ser relativo a ele.
  - **Armadilhas em Aberturas.** O `summary` de cada armadilha ganha `-mx-2 px-2 transition-colors duration-150 hover:bg-surface-2`.
  - **Insights.** A nota `seriousNote` aparece em `mt-3 text-xs text-fg-muted` abaixo da tabela (desktop) e dos cartões (celular). O `th` e o `dt` perdem o `title`.
- [ ] **Step 4:** Gates. Rodada no navegador com 0 falhas, sem diferença visual fora do resumo das armadilhas e da nota de Insights.
- [ ] **Step 5: Commit** `refactor(ui): share the section title, radio tile and phase bar, and show toasts over dialogs`

### Task 5: Checagem de contraste

**Files:**
- Modify: `scripts/capture-redesign.mjs`, `README.md`, `src/index.css` e `src/tokens.test.ts` se um token mudar, e as telas que falharem
- Test: a própria rodada no navegador; `src/tokens.test.ts` para tokens novos ou alterados

**Interfaces:**
- Produces: no script, `measureContrast()`, uma função avaliada na página. Retorna `{ checked: number, failures: { text: string, path: string, ratio: number, required: number, fg: string, bg: string }[], unknown: number }`.
- Produces: `checkContrast(entry)`, que grava uma checagem `contrast` por captura e lista as falhas no relatório.

- [ ] **Step 1: Escrever `measureContrast` (decisão 11).**
  - **O que mede.** Todo elemento visível com nó de texto próprio não vazio, mais todo `svg` de ícone com `currentColor`, nos dois casos fora do tabuleiro (`[data-testid="board"]`).
  - **O que ignora.**
    - Controles desabilitados: `:disabled`, ou dentro de `[aria-disabled="true"]` ou de `[inert]`.
    - Elementos de 1px ou menos (`sr-only`).
    - Elementos com `visibility: hidden` ou opacidade efetiva 0.
  - **Cor do texto.** O `color` computado, com o alfa multiplicado pela opacidade dos ancestrais.
  - **Fundo.**
    - Sobe pelos ancestrais compondo cada `background-color` com alfa até achar um opaco. O último recurso é o fundo do `html`.
    - Um ancestral com `background-image` torna o caso `unknown`: conta no total e não falha.
    - Um `dialog[open]` usa o próprio fundo e para a subida ali.
  - **Limiar.** 4,5 para texto abaixo de 24px, ou abaixo de 18,66px com peso 700 ou mais. 3 nos demais e nos ícones.
- [ ] **Step 2: Calibração (Review Focus 1).** Antes da primeira cena, injetar na página:
  - um texto `rgb(119,119,119)` sobre `rgba(255,255,255,0.5)` posto sobre `#000`;
  - um texto `#000` sobre `#fff`.

  Conferir que a medição dá a razão calculada à mão com diferença de até 0,05: 21 para o segundo; para o primeiro, o fundo composto é `rgb(128,128,128)`. Remover os dois elementos depois. Falha aqui aborta a rodada.
- [ ] **Step 3: Onde rodar `checkContrast`.**
  - Em toda captura de `captureMatrix`.
  - No fim de `wrongFlow`, `drillWrongFlow` e `trainWrongFlow`, com o veredito de erro na tela.
  - Com o diálogo "Seus dados" aberto, a 1440px, nos dois temas.
  - Com o menu "Mais" aberto, a 390px, nos dois temas.
  - Na Revisão de partida a 1440px, nos dois temas, com um lance classificado como "excelente" e outro como "imprecisão" selecionados, um de cada vez. A fase 2 mediu 4,44:1 e 4,46:1 ali.
- [ ] **Step 4:** Rodar a rodada no navegador e anotar no relatório todas as falhas, agrupadas por token ou classe.
- [ ] **Step 5: Corrigir cada falha.**
  - Primeiro com o token de texto que já existe (`text-*-text`, `text-fg-muted`).
  - Senão, com um token novo ou um valor ajustado em `index.css` nos dois temas, mais a asserção correspondente em `tokens.test.ts`.
  - Nenhuma exceção além das do Step 1.
- [ ] **Step 6:** Gates e rodada no navegador com 0 falhas. O relatório mostra quantos textos e ícones foram medidos por captura e quantos ficaram `unknown`.
- [ ] **Step 7: Commit** `test(ui): check text and icon contrast on every capture` e, separado, `fix(ui): raise the contrast the check found` com as correções. Se não houver correção, só o primeiro.

### Task 6: Checagem de teclado

**Files:**
- Modify: `scripts/capture-redesign.mjs`, `README.md` e os componentes que falharem
- Test: a rodada no navegador; testes unitários para cada componente corrigido

**Interfaces:**
- Produces: no script, `tabSweep(scene, theme, size)`.
  - Abre a cena, põe o foco no início do documento e aperta Tab até voltar à primeira parada ou até 120 paradas.
  - Para cada parada guarda `focusInfo()` e o resultado das checagens abaixo.

- [ ] **Step 1: Escrever `tabSweep`.** Cada parada precisa passar em quatro checagens:
  - **Anel:** `:focus-visible`, com `outline-style` diferente de `none`, `outline-width` ≥ 2px, `outline-offset` ≥ 2px e a cor de `--zz-accent`. A única exceção é `main#main-content`.
  - **Visível (Review Focus 3):**
    - o centro do elemento está dentro da janela depois do foco;
    - `document.elementFromPoint` no centro é o próprio elemento ou um descendente, e não a barra do topo ou a barra inferior fixas.
  - **Sem corte:** o retângulo do elemento, aumentado por `outline-offset + outline-width`, cabe no retângulo de cada ancestral com `overflow` diferente de `visible`.
  - **Fora do tabuleiro:** nenhuma parada dentro de um tabuleiro só de leitura (§10).

  A varredura falha se não voltar à primeira parada em 120 Tabs, o que indica foco preso.
- [ ] **Step 2: Onde rodar.**
  - Todas as cenas a 1440×900 nos dois temas, e a 390×844 no tema claro.
  - Também com o diálogo "Seus dados" aberto. Ali, Tab circula só dentro do diálogo e Esc devolve o foco ao botão que o abriu.
- [ ] **Step 3: Lance pelo teclado.** `keyboardPlay` passa a fazer o lance por teclado (Espaço, Seta para cima ×6, Espaço, como anotado na fase 3B), e não por cliques. Assim exercita o caminho em que o tabuleiro trava e o foco precisa ir para um controle e não para o `body`. Esperado: depois da resposta do bot, `focusInfo().tag` não é `body`.
- [ ] **Step 4:** Rodar a rodada e anotar as falhas por componente.
- [ ] **Step 5:** Corrigir no kit primeiro e na tela só quando o problema for dela. Cada correção vem com um teste unitário: foco, ordem ou `tabIndex`, conforme o caso. Caso conhecido para conferir: anel cortado na última aba de Partidas (fase 2).
- [ ] **Step 6:** Gates e rodada no navegador com 0 falhas. O relatório lista as paradas por cena.
- [ ] **Step 7: Commit** `test(ui): sweep every page by keyboard` e, separado, `fix(a11y): fix the focus problems the sweep found`, se houver.

### Task 7: Limpeza de código e testes

**Files:** os nomeados em cada item.
**Test:** os nomeados em cada item, mais a rodada completa no navegador.

**Interfaces:**
- Produces: `buttonClass(variant: ButtonVariant, size: 'sm' | 'md'): string` em `ui/buttonClasses.ts`, usado por `Button`, `LinkButton` e pelo botão de arquivo de `ImportView`.

- [ ] **Step 1: Testes que falham, um por item com comportamento.**
  - `trainer.test.ts` › `loadSavedStats falls back to defaults for non-numeric fields` (Review Focus 5). `{ rating: null, streak: 'x' }` salvo dá o rating padrão e sequência 0. `HomePage.test.tsx` confirma que o Treino do dia mostra `Rating ${INITIAL_RATING}`, e não "Rating null".
  - `games.test.ts` › `array rows are dropped like other non-object rows`.
  - `Feedback.test.tsx` › `EmptyState hides true and empty-string slots`.
  - `PlayPage.test.tsx` › `turn-status stays on screen when the engine fails`: com o motor falhando antes do primeiro lance, `getByTestId('turn-status')` existe e mostra a mensagem de falha do motor.
  - `GamesView.test.tsx` › `the actions column header has a name`: o `th` tem um texto `sr-only` "Ações" / "Actions" (nova chave `colActions`).
  - `GamesView.test.tsx` › `status separators are hidden from screen readers`: o "·" fica num `span aria-hidden="true"` em vez de `content` de CSS.
  - `GameReviewView.test.tsx` › `the header shows the opening as soon as the analysis finds it`: uma partida salva sem abertura mostra o nome detectado sem recarregar.
  - `Button.test.tsx` › `buttonClass matches the classes Button renders` para cada variante e tamanho.
- [ ] **Step 2:** Rodar `pnpm test`. Esperado: os testes novos falham.
- [ ] **Step 3: Implementar**
  - `loadSavedStats` (`tactics/trainer.ts`): cada campo cujo padrão é número e cujo valor salvo não é número finito volta ao padrão.
  - `readAll` (`lib/games.ts`): exige `!Array.isArray(g)`.
  - `EmptyState.isShown`: `node != null && typeof node !== 'boolean' && node !== ''`.
  - `PlayPage`: o elemento `turn-status` existe durante toda a partida; com o motor em falha, ele carrega o título da falha.
  - `GamesView`: o nome da coluna de ações e os separadores.
  - `GameReviewView`: guardar a partida em estado e atualizá-la quando `useReviewRunner` grava a abertura detectada. Por exemplo, um callback `onOpening(opening)` que chama `setGame`.
  - `buttonClass`: criar o helper e trocar `FILE_BUTTON_CLASS` e a lógica de tamanho repetida em `LinkButton`.
  - `TrainerState.lastWrong` sai de `openings/model/training.ts`. As linhas de `srs-training.test.ts` que o liam passam a afirmar o comportamento equivalente.
  - O bloco `/* bridge: remove in phase 5 */` sai de `index.css`. `tokens.test.ts` passa a afirmar que ele não existe.
- [ ] **Step 4: Testes que dependiam de detalhes.**
  - `seedMistakes` (`review/__tests__/testUtils.ts`) preenche `counts` a partir dos lances semeados. Saem os ajustes à mão em `HomePage.test.tsx` e `today.test.ts`.
  - Seleções por classe de estilo viram consulta por papel, texto, `data-testid` ou `getByRole('group', { name })` (decisão 12):
    - `App.test.tsx:37`
    - `openings/__tests__/pages.test.tsx:125`
    - `HomePage.test.tsx:196`
    - `InsightsView.test.tsx:90-91`
    - `detail.test.tsx:66-67`
    - `PlayPage.test.tsx:327`
    - `BoardWorkspace.test.tsx:103`
    - `Feedback.test.tsx:103-119`

    Asserções `toHaveClass` que verificam o tom de um estado continuam.
  - `parentElement!.parentElement!` vira `getByRole('group', { name })`:
    - `TacticsPage.test.tsx:309`
    - `ReviewPage.test.tsx:26`
    - `catalog.test.tsx:28`
  - O teste de "Limpar filtros" compara só o segundo argumento: `expect(pick.mock.lastCall?.[1]).toEqual(trainer.DEFAULT_FILTERS)`.
- [ ] **Step 5: Script de capturas.**
  - As cenas `notFound` e `openingNotFound` esperam o `h1` pelo texto do título.
  - `checkPage` recebe o idioma e usa `TEXT[locale]`.
  - Cena nova `queueSession`: abre a fila com linhas vencidas, clica "Revisar 2 linhas" e espera o tabuleiro. Roda nas quatro larguras. A 390px aplica a mesma checagem de encaixe das outras sessões: tabuleiro e linha de retorno juntos, sem rolar.
- [ ] **Step 6:** Gates, `pnpm build` e a rodada completa no navegador com 0 falhas. Atualizar no README a contagem de cenas e imagens.
- [ ] **Step 7: Commits**
  - `fix: tidy the leftovers of the redesign`, com o código.
  - `test: query by role and seed complete mistakes`, com os testes.
  - `test(ui): capture the queue session and pin scene readiness`, com o script.
