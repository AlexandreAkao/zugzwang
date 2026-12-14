# Redesign Zugzwang, Fase 1 (Fundamentos): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar a base do redesign "Ardósia e cobre": tokens semânticos com tema claro e escuro, fonte e ícones empacotados, o conjunto de componentes em `src/components/ui/`, diálogo e toast, tabuleiro com cores e coordenadas corretas, e o novo AppShell (barra lateral no desktop, barra superior + abas inferiores no celular), com as páginas atuais continuando a funcionar sobre os tokens novos.

**Architecture:** Variáveis CSS por tema (`:root` escuro, `[data-theme="light"]` claro) expostas ao Tailwind v4 via `@theme inline`; o tema é um store de módulo igual ao i18n (`src/lib/theme.ts`) aplicado como `data-theme` no `<html>`, com um script inline no `index.html` para não piscar. Componentes novos vivem em `src/components/ui/` e só usam tokens semânticos; `src/components/ui.tsx` vira reexportação para não quebrar imports. Um bloco de aliases "ponte" remapeia as classes antigas (`zinc-*`, `accent-*`, `emerald-*`, `red-*`, `amber-*`, `sky-*`) para os tokens, para as páginas não migradas; ele sai na fase 5. Diálogo de confirmação e toast são stores de módulo com um "host" montado no AppShell, para qualquer componente chamar `requestConfirm()` / `toast()` sem contexto React.

**Tech Stack:** React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 (`@theme inline`, `@custom-variant`), react-router-dom 7, react-chessboard 5.12, Vitest 5 + Testing Library + jsdom 26, `lucide-react` (ícones), `@fontsource-variable/inter` (fonte, licença OFL 1.1).

**Spec:** `docs/superpowers/specs/2026-12-12-redesign-design.md` (seções 7.1 a 7.7 e 8, fase 1). Fases 2 a 5 ganham planos próprios depois que esta fase estiver integrada.

## Global Constraints

- Stack atual: React 19, Vite 8, TypeScript estrito, Tailwind CSS v4 com `@theme`, react-router 7, react-chessboard v5, chess.js, Vitest com Testing Library, i18n próprio pt-BR/en com `messages.ts` por feature.
- Tudo roda no cliente, sem servidor. Fontes e ícones precisam ser empacotados, nunca carregados de CDN.
- O `@font-face "Chess Figurines"` com `unicode-range` se mantém no topo da pilha de fontes.
- Os 11 `data-testid` existentes se mantêm (`backup-file`, `board`, `engine-depth`, `game-verdict`, `location`, `move-class`, `next-puzzle`, `puzzle-feedback`, `puzzle-solution`, `square-badge`, `turn-status`).
- Não mudar URLs, chaves do localStorage existentes, formato de backup, motor, classificação de lances, SRS ou rating. Única chave nova: `settings:theme` (valores `"system" | "light" | "dark"`, JSON, prefixo `zugzwang:`).
- O bundle cresce pouco: Inter Variable via fontsource, `lucide-react` com imports nomeados, nenhum outro pacote de UI. Diálogo usa o elemento nativo `<dialog>`.
- Componentes novos usam só tokens semânticos (`bg-page`, `bg-surface`, `bg-surface-2`, `border-line`, `text-fg`, `text-fg-muted`, `text-accent-text`, `bg-accent`, …). Nenhum código novo usa `zinc-*`, `accent-300..600`, `emerald-*`, `red-*`, `amber-*`, `sky-*`.
- Toda string de interface passa por `defineMessages` com pt-BR e en; nada hardcoded em JSX.
- Breakpoint entre layouts: `lg` (1024px). Abaixo: barra superior 52px + abas inferiores; a partir dele: barra lateral 72px.
- Cada tarefa termina com `pnpm lint`, `pnpm exec tsc -b` e `pnpm test` passando e um commit. A fase termina com `pnpm build` passando.
- Mensagens de commit em inglês, no padrão do repositório (`feat(ui): …`, `refactor(shell): …`, `test: …`), terminando com `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>`.

## Review Focus

1. Armazenamento bloqueado ou cheio (Safari privado, cota): o script inline e `setThemeSetting` não podem lançar; o tema ainda é aplicado ao documento mesmo quando gravar falha. Teste na Tarefa 2.
2. Valor salvo de tema malformado (`"blue"`, `42`, texto que não é JSON) é tratado como `system`. Teste na Tarefa 2.
3. `prefers-color-scheme` muda com o ajuste em `system`: o `data-theme` acompanha ao vivo; depois de escolher claro ou escuro, deixa de acompanhar. Teste na Tarefa 2.
4. Diálogo de confirmação fechado por Esc, pelo fundo ou substituído por um segundo pedido sempre resolve a promessa (`false`); nada fica pendurado e o import de backup cancelado não grava nada. Testes nas Tarefas 9 e 11.
5. Toast substituído antes dos 4s ou host desmontado: o timer é limpo e não há atualização de estado após desmontar; a região `aria-live` existe mesmo vazia para o leitor de tela anunciar. Teste na Tarefa 10.

---

### Task 1: Tokens, tipografia e fonte

**Files:**
- Modify: `src/index.css`
- Modify: `package.json` (dependência `@fontsource-variable/inter`)
- Create: `src/tokens.test.ts`

**Interfaces:**
- Produces: variáveis CSS `--zz-<token>` em `:root` (escuro) e `[data-theme="light"]`; tokens Tailwind `--color-page`, `--color-surface`, `--color-surface-2`, `--color-line`, `--color-line-strong`, `--color-fg`, `--color-fg-muted`, `--color-fg-subtle`, `--color-accent`, `--color-accent-hover`, `--color-accent-fg`, `--color-accent-text`, `--color-accent-soft`, `--color-success`, `--color-success-soft`, `--color-danger`, `--color-danger-soft`, `--color-warning`, `--color-warning-soft`, `--color-info`, `--color-info-soft`; `--text-reading` (15px), `--text-label` (11px); `--radius-control` (6px), `--radius-card` (10px); variáveis de tabuleiro `--zz-board-light`, `--zz-board-dark` (sem utilitário Tailwind).

- [ ] **Step 1: Commit the design doc and this plan**

```bash
git add docs/superpowers
git commit -m "docs: add the redesign design doc and the phase 1 plan"
```

- [ ] **Step 2: Add the font package**

Run: `pnpm add @fontsource-variable/inter`
Expected: `package.json` lists `@fontsource-variable/inter` under `dependencies`; `node_modules/@fontsource-variable/inter/index.css` exists and declares `font-family: 'Inter Variable'`.

- [ ] **Step 3: Write the failing test `src/tokens.test.ts`**

The test reads `src/index.css` with `node:fs` and checks the token contract. Helpers to write inside the test file: `block(css: string, selector: string): string` (the text between `selector {` and its closing brace), `hex(block: string, name: string): string` (the `#rrggbb` value of `--zz-<name>`), `contrast(a: string, b: string): number` (WCAG 2.1: relative luminance from sRGB with the 0.04045 / 12.92 / 1.055 ^ 2.4 formula, ratio `(L1 + 0.05) / (L2 + 0.05)`).

```ts
const TOKENS = ['page','surface','surface-2','line','line-strong','fg','fg-muted','fg-subtle','accent','accent-hover','accent-fg','accent-text','success','danger','warning','info','board-light','board-dark'];

it('defines every token for both themes', () => {
  for (const name of TOKENS) {
    expect(block(css, ':root')).toMatch(new RegExp(`--zz-${name}:\\s*#[0-9a-f]{6}`));
    expect(block(css, '[data-theme="light"]')).toMatch(new RegExp(`--zz-${name}:\\s*#[0-9a-f]{6}`));
  }
});
it('exposes the tokens to Tailwind through @theme inline', () => {
  const theme = block(css, '@theme inline');
  for (const name of TOKENS.filter((n) => !n.startsWith('board-'))) expect(theme).toContain(`--color-${name}: var(--zz-${name})`);
  for (const name of ['accent','success','danger','warning','info']) expect(theme).toContain(`--color-${name}-soft: var(--zz-${name}-soft)`);
});
it.each([':root', '[data-theme="light"]'])('keeps 4.5:1 for small text in %s', (selector) => {
  const b = block(css, selector);
  expect(contrast(hex(b,'fg'), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(hex(b,'fg'), hex(b,'surface'))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(hex(b,'fg-muted'), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(hex(b,'fg-muted'), hex(b,'surface'))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(hex(b,'accent-fg'), hex(b,'accent'))).toBeGreaterThanOrEqual(4.5);
  for (const name of ['accent-text','success','danger','warning','info']) expect(contrast(hex(b,name), hex(b,'page'))).toBeGreaterThanOrEqual(4.5);
});
it('keeps the bridge aliases for the old classes, marked for removal', () => {
  expect(css).toContain('/* bridge: remove in phase 5 */');
  expect(block(css, '@theme inline')).toContain('--color-zinc-900: var(--zz-surface)');
});
```

- [ ] **Step 4: Run the test to verify it fails**

Run: `pnpm vitest run src/tokens.test.ts`
Expected: FAIL (no `--zz-page` in `:root`).

- [ ] **Step 5: Rewrite `src/index.css`**

Order of the file: `@import "tailwindcss";` then `@import "@fontsource-variable/inter";`, the existing `@font-face "Chess Figurines"` unchanged, then the blocks below.

Token values (spec 7.1, with the light-theme corrections of 2026-12-13):

| `--zz-` | `:root` (escuro) | `[data-theme="light"]` |
| --- | --- | --- |
| page | #141517 | #f3efe8 |
| surface | #1b1d21 | #ffffff |
| surface-2 | #25282d | #ece7df |
| line | #2e3238 | #ddd6cb |
| line-strong | #3b4047 | #c9c1b4 |
| fg | #ece8e1 | #1b1a18 |
| fg-muted | #9a948b | #6b655d |
| fg-subtle | #6f6a62 | #8a847b |
| accent | #e08a3c | #c8702a |
| accent-hover | #eb9a52 | #b4621f |
| accent-fg | #1f1206 | #1f1206 |
| accent-text | #e08a3c | #9c4f12 |
| success | #5cc48a | #257446 |
| danger | #e5564f | #c23b34 |
| warning | #e0b04a | #8a5a0b |
| info | #6aa6e8 | #2f6fa8 |
| board-light | #dcd3c4 | #e9e1d2 |
| board-dark | #8a7d70 | #9a8b79 |

Each of `accent`, `success`, `danger`, `warning`, `info` also gets `--zz-<name>-soft: color-mix(in srgb, var(--zz-<name>) 14%, transparent);` in both blocks. `:root` sets `color-scheme: dark;`, the light block sets `color-scheme: light;`.

`@theme inline` block: `--color-<name>: var(--zz-<name>)` for every token except the two board ones, plus the five `-soft`; `--font-sans: "Chess Figurines", "Inter Variable", ui-sans-serif, system-ui, sans-serif;`, `--font-mono` unchanged; `--text-reading: 0.9375rem; --text-reading--line-height: 1.6; --text-label: 0.6875rem; --text-label--line-height: 1rem; --radius-control: 6px; --radius-card: 10px;`.

Bridge aliases, inside the same `@theme inline`, preceded by the comment `/* bridge: remove in phase 5 */`: zinc-950 → page; zinc-900 → surface; zinc-800 → surface-2; zinc-700 → line-strong; zinc-600 and zinc-500 → fg-subtle; zinc-400 and zinc-300 → fg-muted; zinc-200, zinc-100, zinc-50 → fg; accent-300 and accent-600 → accent-hover; accent-400 and accent-500 → accent; emerald-200, 300, 500 → success; emerald-800, 900, 950 → success-soft; red-200, 300, 400, 500, 600 → danger; red-900, 950 → danger-soft; amber-200, 300, 500 and yellow-500 → warning; amber-900, 950 → warning-soft; sky-300, 400, 500 → info. Each alias is `--color-<old>: var(--zz-<token>);`.

After the theme: `@custom-variant dark (&:where([data-theme=dark], [data-theme=dark] *));`.

Base styles: `html, body, #root { min-height: 100% }`; `body { @apply bg-page text-fg antialiased; font-size: 0.875rem; line-height: 1.5; }`; `::selection { background: var(--zz-accent-soft) }`; `:focus-visible { outline: 2px solid var(--zz-accent); outline-offset: 2px }`; `@media (prefers-reduced-motion: reduce) { *, ::before, ::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important } }`.

- [ ] **Step 6: Run the tests, lint, types and build**

Run: `pnpm vitest run src/tokens.test.ts && pnpm lint && pnpm exec tsc -b && pnpm test && pnpm build`
Expected: all PASS; the build output contains `Inter` woff2 files under `dist/assets`.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml src/index.css src/tokens.test.ts
git commit -m "feat(ui): semantic color tokens with light and dark themes, Inter Variable"
```

---

### Task 2: Theme store e script inline

**Files:**
- Create: `src/lib/theme.ts`, `src/lib/theme.test.ts`, `src/test/matchMedia.ts`
- Modify: `index.html`, `src/main.tsx`, `src/test/setup.ts`

**Interfaces:**
- Produces (`src/test/matchMedia.ts`, só para testes): `installMatchMedia(): void` (define `window.matchMedia` com um registro por query: `matches`, `addEventListener('change', fn)`, `removeEventListener`, mais os aliases `addListener`/`removeListener`), `setMediaQuery(query: string, matches: boolean): void` (atualiza e notifica os listeners daquela query com `{ matches, media: query }`), `resetMediaQueries(): void` (todas as queries voltam a `false`, sem notificar). `const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)'` é exportada de `src/lib/theme.ts`. Em testes, a preferência do sistema começa em claro.
- Produces (`src/lib/theme.ts`):
  - `type ThemeSetting = 'system' | 'light' | 'dark'`; `type ResolvedTheme = 'light' | 'dark'`
  - `const THEME_STORAGE_KEY = 'settings:theme'`; `const THEME_SETTINGS: readonly ThemeSetting[] = ['system', 'light', 'dark']`; `const PREFERS_DARK_QUERY = '(prefers-color-scheme: dark)'`
  - `const THEME_COLORS: Record<ResolvedTheme, string> = { dark: '#141517', light: '#f3efe8' }` (valor do `meta[name=theme-color]`)
  - `isThemeSetting(v: unknown): v is ThemeSetting`
  - `detectThemeSetting(): ThemeSetting` (lê o storage; qualquer valor que não seja um `ThemeSetting` vira `'system'`)
  - `systemTheme(): ResolvedTheme` (via `matchMedia(PREFERS_DARK_QUERY)`; `'dark'` quando `matchMedia` não existe)
  - `resolveTheme(setting: ThemeSetting, system: ResolvedTheme = systemTheme()): ResolvedTheme`
  - `getThemeSetting(): ThemeSetting`; `getResolvedTheme(): ResolvedTheme`
  - `setThemeSetting(s: ThemeSetting): void` (grava, aplica, notifica; valor inválido é ignorado)
  - `applyTheme(resolved: ResolvedTheme): void` (`document.documentElement.dataset.theme` e `meta[name="theme-color"]`)
  - `subscribeTheme(fn: () => void): () => void`; `useThemeSetting(): ThemeSetting`; `useResolvedTheme(): ResolvedTheme` (via `useSyncExternalStore`)
- Consumes: `loadJSON`, `saveJSON`, `STORAGE_PREFIX` de `src/lib/storage.ts`.

- [ ] **Step 1: Create `src/test/matchMedia.ts` and wire it into `src/test/setup.ts`**

jsdom 26 has no `window.matchMedia`. `setup.ts` imports `installMatchMedia` and calls it at module top level (before any app module loads, so listeners registered at import time land on the fake). Inside the `beforeEach`, after the locale reset: `resetMediaQueries()`, then `setThemeSetting('system')` and `localStorage.removeItem(STORAGE_PREFIX + THEME_STORAGE_KEY)` (same try/catch pattern as the locale).

- [ ] **Step 2: Write the failing tests `src/lib/theme.test.ts`**

Drive the OS preference with `setMediaQuery(PREFERS_DARK_QUERY, …)` from `src/test/matchMedia.ts`.

```ts
it('defaults to system and resolves against the OS preference', () => {
  expect(getThemeSetting()).toBe('system');
  expect(resolveTheme('system', 'dark')).toBe('dark');
  expect(resolveTheme('system', 'light')).toBe('light');
  expect(resolveTheme('light', 'dark')).toBe('light');
  expect(resolveTheme('dark', 'light')).toBe('dark');
});
it('setThemeSetting persists, applies data-theme and theme-color, notifies once', () => {
  document.head.innerHTML = '<meta name="theme-color" content="#000">';
  const fn = vi.fn(); const off = subscribeTheme(fn);
  setThemeSetting('light');
  expect(localStorage.getItem('zugzwang:settings:theme')).toBe('"light"');
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(document.querySelector('meta[name="theme-color"]')).toHaveAttribute('content', '#f3efe8');
  expect(fn).toHaveBeenCalledTimes(1);
  setThemeSetting('light');
  expect(fn).toHaveBeenCalledTimes(1);
  off();
});
it.each(['"blue"', '42', 'not json', '""'])('treats the saved value %s as system', (raw) => {
  localStorage.setItem('zugzwang:settings:theme', raw);
  expect(detectThemeSetting()).toBe('system');
});
it('reads a valid saved value', () => {
  localStorage.setItem('zugzwang:settings:theme', '"light"');
  expect(detectThemeSetting()).toBe('light');
});
it('follows the OS while on system and stops after an explicit choice', () => {
  setMediaQuery(PREFERS_DARK_QUERY, true);
  setThemeSetting('system');
  expect(document.documentElement.dataset.theme).toBe('dark');
  setMediaQuery(PREFERS_DARK_QUERY, false);
  expect(document.documentElement.dataset.theme).toBe('light');
  setThemeSetting('dark');
  setMediaQuery(PREFERS_DARK_QUERY, true);
  setMediaQuery(PREFERS_DARK_QUERY, false);
  expect(document.documentElement.dataset.theme).toBe('dark');
});
it('still applies the theme when storage refuses to write', () => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
  expect(() => setThemeSetting('dark')).not.toThrow();
  expect(document.documentElement.dataset.theme).toBe('dark');
});
it('useThemeSetting and useResolvedTheme re-render on change', () => {
  function Probe() { return <p>{useThemeSetting()} · {useResolvedTheme()}</p>; }
  render(<Probe />);
  act(() => setThemeSetting('light'));
  expect(screen.getByText('light · light')).toBeInTheDocument();
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm vitest run src/lib/theme.test.ts`
Expected: FAIL with "Cannot find module './theme.ts'" or equivalent.

- [ ] **Step 4: Implement `src/lib/theme.ts`**

Mirror `src/i18n/index.ts`: module variable `current = detectThemeSetting()`, `listeners: Set<() => void>`, `emit()`, `storage` event sync across tabs (same pattern as `src/i18n/index.ts:57-71`), `useSyncExternalStore` hooks. On import: `applyTheme(getResolvedTheme())` and register one `matchMedia(PREFERS_DARK_QUERY).addEventListener('change', …)` listener that re-applies and emits only when `current === 'system'`. `setThemeSetting` calls `saveJSON` (which already swallows quota errors), then `applyTheme`, then emits if the setting or the resolved theme changed. `applyTheme` guards `typeof document === 'undefined'`.

- [ ] **Step 5: Update `index.html` and `src/main.tsx`**

`index.html`: replace `<html lang="pt-BR" class="dark">` with `<html lang="pt-BR" data-theme="dark">`; put `<meta name="theme-color" content="#141517" />` right after `<meta charset>` and add the script below right after it. The `try/catch` wraps only the storage read; a missing, malformed or unreadable value resolves to the OS preference; the script also sets the `theme-color` meta:

```html
<script>
  (function () {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem('zugzwang:settings:theme')); } catch (e) {}
    var dark = saved === 'dark' || (saved !== 'light' &&
      (!window.matchMedia || window.matchMedia('(prefers-color-scheme: dark)').matches));
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#141517' : '#f3efe8');
  })();
</script>
```

`src/main.tsx`: add `import './lib/theme.ts';` right after `import './index.css';` so the OS listener is registered at startup.

- [ ] **Step 6: Run tests, lint, types**

Run: `pnpm vitest run src/lib/theme.test.ts && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS. Also run `pnpm build` and confirm `dist/index.html` still contains `data-theme` and the inline script (Vite leaves classic inline scripts in place).

- [ ] **Step 7: Commit**

```bash
git add index.html src/main.tsx src/lib/theme.ts src/lib/theme.test.ts src/test/setup.ts src/test/matchMedia.ts
git commit -m "feat(theme): system/light/dark setting persisted as settings:theme, applied before first paint"
```

---

### Task 3: Ícones, Button, IconButton, Spinner e barril

**Files:**
- Modify: `package.json` (dependência `lucide-react`)
- Create: `src/components/ui/icons.ts`, `src/components/ui/messages.ts`, `src/components/ui/Button.tsx`, `src/components/ui/IconButton.tsx`, `src/components/ui/Spinner.tsx`, `src/components/ui/index.ts`
- Create: `src/components/ui/__tests__/Button.test.tsx`
- Modify: `src/components/ui.tsx` (remove `Button` e `Spinner`, reexporta de `./ui/index.ts`; `Card` e `PageHeader` ficam até a Tarefa 4), `src/components/messages.ts` (remove `loading`)

**Interfaces:**
- Produces (`icons.ts`): reexports nomeados de `lucide-react` com alias semântico e `type LucideIcon`: `TodayIcon` (Sun), `OpeningsIcon` (BookOpen), `TacticsIcon` (Target), `PlayIcon` (Swords), `AnalysisIcon` (Microscope), `GamesIcon` (History), `HintIcon` (Lightbulb), `SolutionIcon` (Eye), `SkipIcon` (SkipForward), `FlipIcon` (ArrowUpDown), `PrevIcon` (ChevronLeft), `NextIcon` (ChevronRight), `FirstIcon` (ChevronsLeft), `LastIcon` (ChevronsRight), `DeleteIcon` (Trash2), `ImportIcon` (Download), `ExportIcon` (Upload), `AnalyzeIcon` (ExternalLink), `SystemThemeIcon` (Monitor), `LightThemeIcon` (Sun), `DarkThemeIcon` (Moon), `MoreIcon` (MoreHorizontal), `CloseIcon` (X), `InfoIcon` (Info), `CheckIcon` (Check), `MinusIcon` (Minus), `ChevronDownIcon` (ChevronDown), `AlertIcon` (AlertCircle), `DataIcon` (Database), `ExcellentIcon` (ThumbsUp), `BookIcon` (BookOpen).
- Produces (`messages.ts`): `uiMessages = defineMessages({ 'pt-BR': { loading: 'Carregando', close: 'Fechar', confirm: 'Confirmar', cancel: 'Cancelar', dismiss: 'Dispensar' }, en: { loading: 'Loading', close: 'Close', confirm: 'Confirm', cancel: 'Cancel', dismiss: 'Dismiss' } })`.
- Produces (`Button.tsx`): `type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'`; `interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> { variant?: ButtonVariant; size?: 'sm' | 'md'; icon?: LucideIcon; loading?: boolean }`; `function Button(props: ButtonProps)`. Defaults: `variant 'secondary'`, `size 'md'`, `type 'button'`. `loading` desabilita, põe `aria-busy`, troca o ícone por `<Spinner size="sm" />`.
- Produces (`IconButton.tsx`): `interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> { icon: LucideIcon; label: string; variant?: 'ghost' | 'secondary' | 'primary' | 'danger'; size?: 'sm' | 'md' }`; `label` vira `aria-label` e `title`. Quadrado: sm 32px, md 40px.
- Produces (`Spinner.tsx`): `function Spinner({ size = 'md', className }: { size?: 'sm' | 'md'; className?: string })`, `role="status"`, `aria-label={uiMessages.loading}`; sm 16px, md 24px.
- Produces (`index.ts`): reexporta tudo de `ui/`.

- [ ] **Step 1: Add the icon package**

Run: `pnpm add lucide-react`
Expected: `package.json` lists `lucide-react`; `node -e "require('lucide-react/package.json')"` prints nothing.

- [ ] **Step 2: Write the failing tests `src/components/ui/__tests__/Button.test.tsx`**

```tsx
it('defaults to type=button and the secondary variant', () => {
  render(<Button>Ok</Button>);
  expect(screen.getByRole('button', { name: 'Ok' })).toHaveAttribute('type', 'button');
});
it('renders the icon before the label and hides it from assistive tech', () => {
  render(<Button icon={DeleteIcon}>Apagar</Button>);
  const svg = screen.getByRole('button', { name: 'Apagar' }).querySelector('svg');
  expect(svg).toHaveAttribute('aria-hidden', 'true');
  expect(svg).toHaveAttribute('width', '16');
});
it('loading disables the button and shows a spinner', () => {
  render(<Button loading>Salvar</Button>);
  const btn = screen.getByRole('button', { name: /Salvar/ });
  expect(btn).toBeDisabled();
  expect(btn).toHaveAttribute('aria-busy', 'true');
  expect(within(btn).getByRole('status', { name: 'Carregando' })).toBeInTheDocument();
});
it('IconButton exposes the label as name and title', () => {
  render(<IconButton icon={CloseIcon} label="Fechar" />);
  expect(screen.getByRole('button', { name: 'Fechar' })).toHaveAttribute('title', 'Fechar');
});
it('the legacy barrel still exports Button, Spinner, Card and PageHeader', async () => {
  const legacy = await import('../../ui.tsx');
  expect(typeof legacy.Button).toBe('function');
  expect(typeof legacy.Spinner).toBe('function');
  expect(typeof legacy.Card).toBe('function');
  expect(typeof legacy.PageHeader).toBe('function');
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/Button.test.tsx`
Expected: FAIL (modules not found).

- [ ] **Step 4: Implement `icons.ts`, `messages.ts`, `Spinner.tsx`, `Button.tsx`, `IconButton.tsx`, `index.ts`**

Variant classes (one line each, tokens only): primary `bg-accent text-accent-fg hover:bg-accent-hover disabled:opacity-50`; secondary `border border-line bg-surface-2 text-fg hover:border-line-strong disabled:opacity-50`; ghost `text-fg-muted hover:bg-surface-2 hover:text-fg disabled:opacity-50`; danger `border border-danger/30 bg-danger-soft text-danger hover:bg-danger hover:text-white disabled:opacity-50`; link `h-auto px-0 text-accent-text underline-offset-4 hover:underline`. Shared: `inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors duration-150 disabled:cursor-not-allowed`; sizes `h-8 px-3 text-sm` and `h-10 px-4 text-sm`. Icons render as `<Icon size={16} aria-hidden="true" />`. `IconButton` reuses the same variant classes with `h-8 w-8` / `h-10 w-10` and `px-0`.

`src/components/ui.tsx` keeps only `Card` and `PageHeader` (unchanged for now), drops the imports they no longer need (`useMessages`, `shellMessages`, `ButtonHTMLAttributes`), and adds `export { Button, IconButton, Spinner, type ButtonProps, type ButtonVariant, type IconButtonProps } from './ui/index.ts';`. `Spinner` reads `uiMessages.loading`; delete `loading` from `shellMessages` in `src/components/messages.ts`.

- [ ] **Step 5: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add package.json pnpm-lock.yaml src/components/ui src/components/ui.tsx src/components/messages.ts
git commit -m "feat(ui): Button, IconButton and Spinner on the new tokens, Lucide icon set"
```

---

### Task 4: Card e PageHeader

**Files:**
- Create: `src/components/ui/Card.tsx`, `src/components/ui/PageHeader.tsx`, `src/components/ui/__tests__/Card.test.tsx`
- Modify: `src/components/ui/index.ts`, `src/components/ui.tsx` (vira só `export * from './ui/index.ts';`)

**Interfaces:**
- Produces (`Card.tsx`): `interface CardProps { title?: ReactNode; description?: ReactNode; actions?: ReactNode; variant?: 'default' | 'inset'; padding?: 'sm' | 'md'; as?: 'section' | 'div'; className?: string; children: ReactNode }`; `function Card(props: CardProps)`. default: `rounded-card border border-line bg-surface`; inset: `rounded-card bg-surface-2` (sem borda); padding sm `p-3`, md `p-4`. Título `<h2 className="text-[15px] font-semibold text-fg">`, descrição `<p className="text-fg-muted">`, linha do cabeçalho `mb-3 flex items-start justify-between gap-3`.
- Produces (`PageHeader.tsx`): `interface PageHeaderProps { title: string; subtitle?: ReactNode; actions?: ReactNode; backTo?: string; backLabel?: string }`; quando `backTo` existe renderiza `<Link to={backTo} className="mb-2 inline-flex items-center gap-1 text-fg-muted hover:text-fg">` com `PrevIcon` 16 e `backLabel`. Título `<h1 className="text-2xl font-semibold tracking-tight">`, subtítulo `mt-1 text-fg-muted`, raiz `mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between`.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/Card.test.tsx`**

```tsx
it('renders title, description, actions and children', () => {
  render(<Card title="Treino" description="Hoje" actions={<button>Ação</button>}>corpo</Card>);
  expect(screen.getByRole('heading', { level: 2, name: 'Treino' })).toBeInTheDocument();
  expect(screen.getByText('Hoje')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ação' })).toBeInTheDocument();
  expect(screen.getByText('corpo')).toBeInTheDocument();
});
it('inset variant has no border', () => {
  const { container } = render(<Card variant="inset">x</Card>);
  expect(container.firstElementChild!.className).not.toMatch(/\bborder\b/);
  expect(container.firstElementChild!.className).toContain('bg-surface-2');
});
it('PageHeader renders the back link when backTo is given', () => {
  render(<MemoryRouter><PageHeader title="Caro-Kann" backTo="/openings" backLabel="Todas as aberturas" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Todas as aberturas' })).toHaveAttribute('href', '/openings');
  expect(screen.getByRole('heading', { level: 1, name: 'Caro-Kann' })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/Card.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `Card.tsx` and `PageHeader.tsx`, move them out of `ui.tsx`**

`src/components/ui.tsx` becomes exactly `export * from './ui/index.ts';`. Existing callers pass `title` as uppercase strings today; the new `Card` renders them in normal case (the strings themselves are unchanged in this phase).

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui src/components/ui.tsx
git commit -m "feat(ui): Card with inset variant and PageHeader with back link"
```

---

### Task 5: Tabs, LinkTabs, TabPanel e SegmentedControl

**Files:**
- Create: `src/components/ui/Tabs.tsx`, `src/components/ui/SegmentedControl.tsx`, `src/components/ui/__tests__/Tabs.test.tsx`
- Modify: `src/components/ui/index.ts`

**Interfaces:**
- Produces (`Tabs.tsx`):
  - `interface TabItem<K extends string> { key: K; label: ReactNode; icon?: LucideIcon; count?: number; disabled?: boolean }`
  - `interface TabsProps<K extends string> { id: string; label: string; items: readonly TabItem<K>[]; value: K; onChange: (key: K) => void; variant?: 'underline' | 'segmented'; className?: string }`; `function Tabs<K extends string>(props)`: `<div role="tablist" aria-label={label}>` com botões `role="tab"`, `id={`${id}-tab-${key}`}`, `aria-controls={`${id}-panel-${key}`}`, `aria-selected`, `tabIndex` 0 só no ativo; teclado ArrowRight/ArrowLeft (circular, pula `disabled`), Home, End: move o foco e chama `onChange`.
  - `interface TabPanelProps { id: string; tabKey: string; activeKey: string; keepMounted?: boolean; className?: string; children: ReactNode }`; `function TabPanel(props)`: `<div role="tabpanel" id={`${id}-panel-${tabKey}`} aria-labelledby={`${id}-tab-${tabKey}`}>`; não renderiza filhos quando inativo, salvo `keepMounted` (então usa o atributo `hidden`).
  - `interface LinkTabItem { to: string; label: ReactNode; end?: boolean; icon?: LucideIcon }`; `function LinkTabs({ label, items, variant = 'underline', className }: { label: string; items: readonly LinkTabItem[]; variant?: 'underline' | 'segmented'; className?: string })`: `<nav aria-label={label}>` com `NavLink`s usando as mesmas classes das abas (ativo via `isActive`).
  - Classes: underline ativo `border-b-2 border-accent text-fg`, inativo `border-b-2 border-transparent text-fg-muted hover:text-fg`; segmented: contêiner `inline-flex rounded-control bg-surface-2 p-0.5`, ativo `rounded-[4px] bg-surface text-fg shadow-sm`, inativo `text-fg-muted hover:text-fg`.
- Produces (`SegmentedControl.tsx`): `interface SegmentedOption<V extends string> { value: V; label: ReactNode; icon?: LucideIcon; disabled?: boolean }`; `function SegmentedControl<V extends string>({ label, options, value, onChange, size = 'sm', className }: { label: string; options: readonly SegmentedOption<V>[]; value: V; onChange: (v: V) => void; size?: 'sm' | 'md'; className?: string })`: `role="radiogroup" aria-label`, botões `role="radio" aria-checked`, roving `tabIndex`, ArrowRight/ArrowLeft/Home/End mudam o valor. Mesmo visual do Tabs segmented.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/Tabs.test.tsx`**

```tsx
const ITEMS = [{ key: 'a', label: 'Problema' }, { key: 'b', label: 'Desempenho' }, { key: 'c', label: 'Filtros' }] as const;
function Harness({ keepMounted = false }) {
  const [value, setValue] = useState<'a' | 'b' | 'c'>('a');
  return (<>
    <Tabs id="t" label="Painel" items={ITEMS} value={value} onChange={setValue} />
    <TabPanel id="t" tabKey="a" activeKey={value}>painel A</TabPanel>
    <TabPanel id="t" tabKey="b" activeKey={value} keepMounted={keepMounted}>painel B</TabPanel>
  </>);
}
it('selects on click and wires aria-controls', () => {
  render(<Harness />);
  const tabB = screen.getByRole('tab', { name: 'Desempenho' });
  expect(screen.getByRole('tab', { name: 'Problema' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(tabB);
  expect(tabB).toHaveAttribute('aria-selected', 'true');
  expect(tabB).toHaveAttribute('aria-controls', 't-panel-b');
  expect(screen.getByRole('tabpanel')).toHaveTextContent('painel B');
  expect(screen.queryByText('painel A')).toBeNull();
});
it('moves with ArrowRight, End and Home and wraps around', () => {
  render(<Harness />);
  const first = screen.getByRole('tab', { name: 'Problema' });
  first.focus();
  fireEvent.keyDown(first, { key: 'ArrowRight' });
  expect(screen.getByRole('tab', { name: 'Desempenho' })).toHaveFocus();
  fireEvent.keyDown(document.activeElement!, { key: 'End' });
  expect(screen.getByRole('tab', { name: 'Filtros' })).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
  expect(first).toHaveFocus();
  fireEvent.keyDown(first, { key: 'End' });
  fireEvent.keyDown(document.activeElement!, { key: 'Home' });
  expect(first).toHaveAttribute('aria-selected', 'true');
});
it('keepMounted keeps the inactive panel in the DOM, hidden', () => {
  render(<Harness keepMounted />);
  expect(screen.getByText('painel B')).not.toBeVisible();
});
it('SegmentedControl is a radiogroup driven by arrows', () => {
  const onChange = vi.fn();
  render(<SegmentedControl label="Lado" value="white" onChange={onChange} options={[{ value: 'white', label: 'Brancas' }, { value: 'black', label: 'Pretas' }]} />);
  expect(screen.getByRole('radiogroup', { name: 'Lado' })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.keyDown(screen.getByRole('radio', { name: 'Brancas' }), { key: 'ArrowRight' });
  expect(onChange).toHaveBeenCalledWith('black');
});
it('LinkTabs marks the current route', () => {
  render(<MemoryRouter initialEntries={['/review/import']}><LinkTabs label="Seções" items={[{ to: '/review', label: 'Partidas', end: true }, { to: '/review/import', label: 'Importar' }]} /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Importar' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: 'Partidas' })).not.toHaveAttribute('aria-current');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/Tabs.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `Tabs.tsx` and `SegmentedControl.tsx`**

Share one `tabClass(variant, active): string` helper inside `Tabs.tsx` and export it for `SegmentedControl`. Keyboard handling lives in one `onKeyDown` on the container, computing the next index from `items` and the event key, then `document.getElementById(`${id}-tab-${key}`)?.focus()` and `onChange(key)`.

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui
git commit -m "feat(ui): accessible Tabs, TabPanel, LinkTabs and SegmentedControl"
```

---

### Task 6: Select, Checkbox e Radio

**Files:**
- Create: `src/components/ui/Select.tsx`, `src/components/ui/Checkbox.tsx`, `src/components/ui/Radio.tsx`, `src/components/ui/__tests__/FormControls.test.tsx`
- Modify: `src/components/ui/index.ts`

**Interfaces:**
- Produces (`Select.tsx`): `interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size'> { label?: string; controlSize?: 'sm' | 'md'; className?: string }`; `function Select({ label, controlSize = 'md', className, id, children, ...rest })`: gera `id` com `useId` quando ausente; renderiza `<label htmlFor>` (classe `text-fg-muted`) quando `label` existe; `<select className="w-full appearance-none rounded-control border border-line bg-surface pr-8 text-fg focus:border-line-strong">` (sm `h-8 px-2 text-sm`, md `h-10 px-3 text-sm`) e `<ChevronDownIcon size={16} aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-fg-muted" />` dentro de um `relative`.
- Produces (`Checkbox.tsx`): `interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> { label: ReactNode; description?: ReactNode; indeterminate?: boolean }`; input nativo `type="checkbox"` com `className="h-4 w-4 accent-accent"`, `ref` interno que seta `el.indeterminate = Boolean(indeterminate)` em `useEffect`; rótulo via `<label>` envolvendo input e texto.
- Produces (`Radio.tsx`): `interface RadioProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> { label: ReactNode; description?: ReactNode }`; input nativo `type="radio"` com `accent-accent`.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/FormControls.test.tsx`**

```tsx
it('Select links its label and forwards value changes', () => {
  const onChange = vi.fn();
  render(<Select label="Tema" value="fork" onChange={onChange}><option value="fork">Garfo</option><option value="pin">Cravada</option></Select>);
  const select = screen.getByRole('combobox', { name: 'Tema' }) as HTMLSelectElement;
  fireEvent.change(select, { target: { value: 'pin' } });
  expect(onChange).toHaveBeenCalled();
  expect(select.className).toContain('appearance-none');
});
it('Checkbox reflects indeterminate on the element', () => {
  render(<Checkbox label="Todas" indeterminate readOnly checked={false} />);
  expect((screen.getByRole('checkbox', { name: 'Todas' }) as HTMLInputElement).indeterminate).toBe(true);
});
it('Radio renders a native radio with its label', () => {
  render(<Radio name="side" value="white" label="Brancas" />);
  expect(screen.getByRole('radio', { name: 'Brancas' })).toHaveAttribute('value', 'white');
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/FormControls.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement the three controls**

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui
git commit -m "feat(ui): themed native Select, Checkbox and Radio"
```

---

### Task 7: Badge, Stat e ProgressBar

**Files:**
- Create: `src/components/ui/Badge.tsx`, `src/components/ui/Stat.tsx`, `src/components/ui/ProgressBar.tsx`, `src/components/ui/__tests__/DataDisplay.test.tsx`
- Modify: `src/components/ui/index.ts`

**Interfaces:**
- Produces (`Badge.tsx`): `type Tone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning' | 'info'` (exportado como `type BadgeTone`); `interface BadgeProps { tone?: BadgeTone; size?: 'sm' | 'md'; icon?: LucideIcon; color?: string; className?: string; children: ReactNode }`; pílula `inline-flex items-center gap-1 rounded-full font-medium` (sm `h-5 px-2 text-[11px]`, md `h-6 px-2.5 text-xs`); tons: neutral `bg-surface-2 text-fg-muted`, accent `bg-accent-soft text-accent-text`, success `bg-success-soft text-success`, danger `bg-danger-soft text-danger`, warning `bg-warning-soft text-warning`, info `bg-info-soft text-info`. `color` (CSS color arbitrária, usada pelas classes de lance) aplica `style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}` e ignora `tone`.
- Produces (`Stat.tsx`): `interface StatProps { label: string; value: ReactNode; tone?: 'neutral' | 'success' | 'danger' | 'accent'; hint?: ReactNode; icon?: LucideIcon; className?: string }`; rótulo `<span className="text-label font-semibold uppercase tracking-wide text-fg-muted">`, valor `<span className="text-2xl font-semibold tabular-nums">` colorido pelo tom (`text-fg`, `text-success`, `text-danger`, `text-accent-text`), hint `text-xs text-fg-muted`. Raiz `<div className="rounded-card border border-line bg-surface p-4">`.
- Produces (`ProgressBar.tsx`): `interface ProgressBarProps { value: number; max?: number; tone?: 'accent' | 'success' | 'danger' | 'warning' | 'info'; label: string; showValue?: boolean; size?: 'sm' | 'md'; className?: string }`; `role="progressbar"`, `aria-label`, `aria-valuemin={0}`, `aria-valuemax={max}`, `aria-valuenow` (valor limitado a `[0, max]`); trilha `rounded-full bg-surface-2` (sm `h-1.5`, md `h-2.5`), preenchimento `style={{ width: `${pct}%` }}` com `bg-<tone>`; `showValue` renderiza `<span className="tabular-nums text-xs text-fg-muted">{Math.round(pct)}%</span>` à direita.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/DataDisplay.test.tsx`**

```tsx
it('ProgressBar clamps the value and exposes it to assistive tech', () => {
  render(<ProgressBar label="Progresso" value={150} max={100} showValue />);
  const bar = screen.getByRole('progressbar', { name: 'Progresso' });
  expect(bar).toHaveAttribute('aria-valuenow', '100');
  expect(bar).toHaveAttribute('aria-valuemax', '100');
  expect(screen.getByText('100%')).toBeInTheDocument();
});
it('ProgressBar handles max 0 without NaN', () => {
  render(<ProgressBar label="Vazio" value={0} max={0} />);
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
});
it('Stat renders label, value and hint', () => {
  render(<Stat label="Rating tático" value={1620} hint="sequência 4" tone="success" />);
  expect(screen.getByText('Rating tático')).toBeInTheDocument();
  expect(screen.getByText('1620').className).toContain('text-success');
  expect(screen.getByText('sequência 4')).toBeInTheDocument();
});
it('Badge with an arbitrary color sets inline styles', () => {
  render(<Badge color="#ef4444">??</Badge>);
  expect(screen.getByText('??')).toHaveStyle({ color: '#ef4444' });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/DataDisplay.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement the three components**

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui
git commit -m "feat(ui): Badge, Stat and ProgressBar"
```

---

### Task 8: FeedbackBox e EmptyState

**Files:**
- Create: `src/components/ui/FeedbackBox.tsx`, `src/components/ui/EmptyState.tsx`, `src/components/ui/__tests__/Feedback.test.tsx`
- Modify: `src/components/ui/index.ts`

**Interfaces:**
- Produces (`FeedbackBox.tsx`): `interface FeedbackBoxProps { tone: 'success' | 'danger' | 'warning' | 'info' | 'neutral'; title?: ReactNode; icon?: LucideIcon; role?: 'alert' | 'status'; actions?: ReactNode; size?: 'md' | 'lg'; className?: string; children?: ReactNode }`; raiz `rounded-control border-l-[3px] bg-<tone>-soft` (neutral: `bg-surface-2 border-line-strong`), borda esquerda `border-<tone>`; md `px-3 py-2`, lg `p-4 text-reading`; título `font-semibold text-<tone>` (neutral `text-fg`); ícone 16 (md) ou 20 (lg) `aria-hidden`; `role` repassado ao elemento raiz.
- Produces (`EmptyState.tsx`): `interface EmptyStateProps { icon?: LucideIcon; title: string; description?: ReactNode; action?: ReactNode; secondaryAction?: ReactNode; className?: string }`; raiz `flex flex-col items-center gap-3 rounded-card border border-dashed border-line px-6 py-10 text-center`; ícone 24 dentro de `rounded-full bg-surface-2 p-3 text-fg-muted`; título `<h3 className="text-[15px] font-semibold">`; descrição `max-w-md text-fg-muted`; ações em `flex flex-wrap justify-center gap-2`.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/Feedback.test.tsx`**

```tsx
it('FeedbackBox forwards role and renders the title', () => {
  render(<FeedbackBox tone="danger" role="alert" title="Fora do repertório">1...e5 não é o lance.</FeedbackBox>);
  expect(screen.getByRole('alert')).toHaveTextContent('Fora do repertório');
  expect(screen.getByRole('alert').className).toContain('bg-danger-soft');
});
it('EmptyState renders title, description and actions', () => {
  render(<EmptyState title="Nenhuma partida" description="Importe do Lichess." action={<button>Importar</button>} />);
  expect(screen.getByRole('heading', { level: 3, name: 'Nenhuma partida' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Importar' })).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/Feedback.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement both components**

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui
git commit -m "feat(ui): FeedbackBox and EmptyState"
```

---

### Task 9: Dialog, store de confirmação e ConfirmHost

**Files:**
- Create: `src/components/ui/Dialog.tsx`, `src/components/ui/confirm.ts`, `src/components/ui/ConfirmHost.tsx`, `src/components/ui/__tests__/Dialog.test.tsx`, `src/components/ui/__tests__/confirm.test.tsx`
- Modify: `src/components/ui/index.ts`, `src/test/setup.ts` (polyfill de `<dialog>`)

**Interfaces:**
- Produces (`Dialog.tsx`): `interface DialogProps { open: boolean; onClose: () => void; title: string; description?: ReactNode; size?: 'sm' | 'md' | 'lg'; variant?: 'center' | 'sheet'; footer?: ReactNode; className?: string; children?: ReactNode }`; `function Dialog(props)`. Elemento nativo `<dialog>`: `useEffect` chama `showModal()` quando `open` e o elemento não está aberto, `close()` no caso contrário; evento `onClose` nativo → `props.onClose()`; evento `onCancel` → `preventDefault()` e `props.onClose()`; clique no fundo (`e.target === e.currentTarget`) → `props.onClose()`. Filhos, título e rodapé só renderizam quando `open`. `aria-labelledby` aponta para o `<h2>` do título (id via `useId`), `aria-describedby` para a descrição quando existe. Botão de fechar `IconButton icon={CloseIcon} label={uiMessages.close}` no canto. Larguras: sm 400px, md 520px, lg 720px, via `style={{ '--dialog-w': … }}` e classe `w-[min(92vw,var(--dialog-w))]`. Classes base `m-auto rounded-card border border-line bg-surface p-0 text-fg shadow-2xl backdrop:bg-black/60`; sheet: `mb-0 mt-auto w-full max-w-none rounded-b-none rounded-t-card pb-[env(safe-area-inset-bottom)]`. Corpo `px-5 py-4`, rodapé `flex justify-end gap-2 border-t border-line px-5 py-3`.
- Produces (`confirm.ts`): `interface ConfirmOptions { title: string; description?: ReactNode; confirmLabel?: string; cancelLabel?: string; tone?: 'default' | 'danger' }`; `interface ConfirmRequest extends ConfirmOptions { id: number; resolve: (ok: boolean) => void }`; `requestConfirm(options: ConfirmOptions): Promise<boolean>` (se já há um pedido pendente, resolve-o com `false` antes de substituir); `settleConfirm(ok: boolean): void` (resolve e limpa; sem pedido é no-op); `getConfirmRequest(): ConfirmRequest | null`; `subscribeConfirm(fn: () => void): () => void`; `useConfirmRequest(): ConfirmRequest | null`.
- Produces (`ConfirmHost.tsx`): `function ConfirmHost()`: lê `useConfirmRequest()` e renderiza `<Dialog open={req !== null} size="sm" title={req?.title ?? ''} description={req?.description} onClose={() => settleConfirm(false)} footer={…}>` com `Button variant="secondary"` (`cancelLabel ?? uiMessages.cancel`) e `Button variant={tone === 'danger' ? 'danger' : 'primary'} autoFocus` (`confirmLabel ?? uiMessages.confirm`).

- [ ] **Step 1: Add the `<dialog>` polyfill to `src/test/setup.ts`**

jsdom 26 has `HTMLDialogElement` without `showModal`/`close`. Add, before the `beforeEach`:

```ts
if (typeof HTMLDialogElement !== 'undefined' && !HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')); };
}
```

- [ ] **Step 2: Write the failing tests**

`src/components/ui/__tests__/Dialog.test.tsx`:

```tsx
it('renders the title as the dialog name and closes on the close button, Esc and backdrop', () => {
  const onClose = vi.fn();
  render(<Dialog open onClose={onClose} title="Seus dados">corpo</Dialog>);
  const dialog = screen.getByRole('dialog', { name: 'Seus dados' });
  expect(dialog).toHaveAttribute('open');
  fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  fireEvent.click(dialog);
  expect(onClose).toHaveBeenCalledTimes(3);
});
it('does not render its content while closed', () => {
  render(<Dialog open={false} onClose={() => {}} title="Oculto">segredo</Dialog>);
  expect(screen.queryByText('segredo')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
});
```

`src/components/ui/__tests__/confirm.test.tsx`:

```tsx
afterEach(() => settleConfirm(false));
it('resolves true on confirm and false on cancel, with the given labels', async () => {
  render(<ConfirmHost />);
  const p = requestConfirm({ title: 'Excluir partida', description: 'Excluir esta partida e sua análise?', confirmLabel: 'Excluir', tone: 'danger' });
  expect(await screen.findByRole('dialog', { name: 'Excluir partida' })).toHaveTextContent('Excluir esta partida e sua análise?');
  fireEvent.click(screen.getByRole('button', { name: 'Excluir' }));
  await expect(p).resolves.toBe(true);
  const q = requestConfirm({ title: 'Desistir' });
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
  await expect(q).resolves.toBe(false);
  expect(screen.queryByRole('dialog')).toBeNull();
});
it('a second request settles the first one with false', async () => {
  render(<ConfirmHost />);
  const first = requestConfirm({ title: 'Um' });
  const second = requestConfirm({ title: 'Dois' });
  await expect(first).resolves.toBe(false);
  expect(await screen.findByRole('dialog', { name: 'Dois' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
  await expect(second).resolves.toBe(true);
});
it('closing the dialog resolves false', async () => {
  render(<ConfirmHost />);
  const p = requestConfirm({ title: 'Sair' });
  fireEvent(await screen.findByRole('dialog', { name: 'Sair' }), new Event('cancel', { cancelable: true }));
  await expect(p).resolves.toBe(false);
});
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/Dialog.test.tsx src/components/ui/__tests__/confirm.test.tsx`
Expected: FAIL.

- [ ] **Step 4: Implement `Dialog.tsx`, `confirm.ts`, `ConfirmHost.tsx`**

`confirm.ts` is a module store like `src/lib/theme.ts` (no React context): `let current: ConfirmRequest | null`, `listeners`, `emit()`, `useSyncExternalStore`.

In `Dialog.tsx`, forward the native `close` event to `props.onClose` only while `props.open` is still `true` (the browser closed it); when the effect itself calls `el.close()` because `open` became `false`, the parent already knows, so nothing is forwarded.

- [ ] **Step 5: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/components/ui src/test/setup.ts
git commit -m "feat(ui): native Dialog and a requestConfirm store with ConfirmHost"
```

---

### Task 10: Toast

**Files:**
- Create: `src/components/ui/toast.ts`, `src/components/ui/ToastHost.tsx`, `src/components/ui/__tests__/toast.test.tsx`
- Modify: `src/components/ui/index.ts`

**Interfaces:**
- Produces (`toast.ts`): `type ToastTone = 'success' | 'info' | 'danger'`; `interface ToastItem { id: number; message: string; tone: ToastTone }`; `const TOAST_DURATION_MS = 4000`; `toast(message: string, tone: ToastTone = 'success'): void` (substitui o toast atual); `dismissToast(): void`; `getToast(): ToastItem | null`; `subscribeToast(fn: () => void): () => void`; `useToast(): ToastItem | null`.
- Produces (`ToastHost.tsx`): `function ToastHost()`: sempre renderiza `<div role="status" aria-live="polite" aria-atomic="true" className="pointer-events-none fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-50 flex justify-center px-4 lg:bottom-6">`; com item: `<div className="pointer-events-auto flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2 text-fg shadow-lg motion-safe:animate-[fade-in_150ms_ease-out]">` com ícone por tom (`CheckIcon` success em `text-success`, `InfoIcon` em `text-info`, `AlertIcon` em `text-danger`), a mensagem e `IconButton icon={CloseIcon} label={uiMessages.dismiss} size="sm"` que chama `dismissToast()`. `useEffect([item?.id])`: `setTimeout(dismissToast, TOAST_DURATION_MS)` com `clearTimeout` na limpeza.

- [ ] **Step 1: Write the failing tests `src/components/ui/__tests__/toast.test.tsx`**

```tsx
beforeEach(() => vi.useFakeTimers());
afterEach(() => { dismissToast(); vi.useRealTimers(); });
it('shows one toast at a time and dismisses it after 4 seconds', () => {
  render(<ToastHost />);
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  act(() => toast('FEN copiado'));
  expect(screen.getByRole('status')).toHaveTextContent('FEN copiado');
  act(() => toast('PGN copiado', 'info'));
  expect(screen.getByRole('status')).toHaveTextContent('PGN copiado');
  expect(screen.queryByText('FEN copiado')).toBeNull();
  act(() => vi.advanceTimersByTime(3999));
  expect(screen.getByRole('status')).toHaveTextContent('PGN copiado');
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});
it('the close button dismisses immediately', () => {
  render(<ToastHost />);
  act(() => toast('Exportado'));
  fireEvent.click(screen.getByRole('button', { name: 'Dispensar' }));
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});
it('unmounting clears the timer', () => {
  const { unmount } = render(<ToastHost />);
  act(() => toast('x'));
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ui/__tests__/toast.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `toast.ts` and `ToastHost.tsx`**

Add the `fade-in` keyframes to `src/index.css` (`@keyframes fade-in { from { opacity: 0; transform: translateY(4px) } to { opacity: 1; transform: none } }`).

Call sites are not migrated in this phase: the "copiado" notices of Análise move to `toast()` in phase 2 and the status messages of "Seus dados" in phase 4, as the spec describes. Error messages stay inline (`FeedbackBox` with `role="alert"`).

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components/ui && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/ui src/index.css
git commit -m "feat(ui): toast store and ToastHost with a polite live region"
```

---

### Task 11: `importBackup` assíncrono e fim dos `window.confirm`

**Files:**
- Modify: `src/lib/backup.ts:168-193`, `src/lib/backup.test.ts:75-110,149-150,185`
- Modify: `src/features/home/DataSection.tsx:61-66`, `src/features/home/DataSection.test.tsx:55-87`, `src/features/home/messages.ts` (nova chave `data.confirmReplace`)
- Modify: `src/features/review/GamesView.tsx:181-191`
- Modify: `src/features/play/PlayPage.tsx:263-271`
- Modify: `src/features/openings/ui/OpeningDetailPage.tsx:37-39`

**Interfaces:**
- Produces (`backup.ts`): `importBackup(text: string, confirm: (summary: BackupSummary) => boolean | Promise<boolean>, storage?: BackupStorage): Promise<ImportOutcome>`. Mesmos resultados de antes; `confirm` é aguardado.
- Consumes: `requestConfirm` da Tarefa 9; `ConfirmHost` nos testes.
- Produces (`home/messages.ts`): `data.confirmReplace: 'Substituir'` / `'Replace'`.

- [ ] **Step 1: Update `src/lib/backup.test.ts` to await the import**

Every `importBackup(...)` call becomes `await importBackup(...)` inside `async` tests; the `expect(importBackup(...)).toEqual(...)` forms become `await expect(importBackup(...)).resolves.toEqual(...)` (lines 94, 106, 149, 150, 185). Add one test:

```ts
it('accepts an asynchronous confirm', async () => {
  seed();
  const file = serializeBackup(createBackup(localStorage, NOW));
  await expect(importBackup(file, async () => false, localStorage)).resolves.toEqual({ status: 'cancelled' });
});
```

- [ ] **Step 2: Run the backup tests to verify they fail**

Run: `pnpm vitest run src/lib/backup.test.ts`
Expected: FAIL (`resolves` on a non-promise).

- [ ] **Step 3: Make `importBackup` async in `src/lib/backup.ts`**

Signature above; body: `if (!(await confirm(summary))) return { status: 'cancelled' };`. Update the JSDoc.

- [ ] **Step 4: Run the backup tests**

Run: `pnpm vitest run src/lib/backup.test.ts`
Expected: PASS.

- [ ] **Step 5: Rewrite the three `DataSection` tests that spy on `window.confirm`**

Render helper for this file: `renderSection(props)` returns `render(<><DataSection {...props} /><ConfirmHost /></>)`. Tests:

```tsx
it('imports a backup after confirmation, then reloads', async () => {
  const onImported = vi.fn();
  renderSection({ gameCount: 1, onImported });
  choose(JSON.stringify({ app: 'zugzwang', version: 1, exportedAt: '2026-12-12T15:30:00.000Z', data: { 'zugzwang:games': '[]' } }));
  const dialog = await screen.findByRole('dialog', { name: 'Importar backup' });
  expect(dialog).toHaveTextContent(/Substituir todos os dados do Zugzwang .*\(0 partidas\)\?/);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Substituir' }));
  await waitFor(() => expect(onImported).toHaveBeenCalledTimes(1));
  expect(localStorage.getItem('zugzwang:games')).toBe('[]');
});
it('keeps the data when the user cancels', async () => {
  const onImported = vi.fn();
  renderSection({ gameCount: 1, onImported });
  const before = localStorage.getItem('zugzwang:games');
  choose(JSON.stringify({ app: 'zugzwang', version: 1, exportedAt: '', data: {} }));
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(onImported).not.toHaveBeenCalled();
  expect(localStorage.getItem('zugzwang:games')).toBe(before);
});
it('explains why a file is rejected, in the current language, without asking', async () => {
  renderSection({ gameCount: 1, onImported: () => {} });
  choose('{"app":"something-else","version":1,"data":{}}');
  expect(await screen.findByRole('alert')).toHaveTextContent('Este arquivo não é um backup do Zugzwang.');
  act(() => setLocale('en'));
  choose('definitely not json');
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This file is not a valid backup: its content is not JSON.'));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('button', { name: 'Import backup' })).toBeInTheDocument();
});
```

- [ ] **Step 6: Run the DataSection tests to verify the new ones fail**

Run: `pnpm vitest run src/features/home/DataSection.test.tsx`
Expected: the three rewritten tests FAIL (no dialog appears).

- [ ] **Step 7: Replace the confirm in `DataSection.tsx`**

`const outcome = await importBackup(text, (summary) => requestConfirm({ title: m.importBackup, description: m.confirmImport(summary.games, date), confirmLabel: m.confirmReplace, tone: 'danger' }));` where `date` keeps today's computation from `summary.exportedAt` (lines 62-64). Add `confirmReplace` to both locales in `src/features/home/messages.ts` under `data`.

- [ ] **Step 8: Replace the other four `window.confirm` calls**

- `GamesView.tsx:187`: the delete `onClick` becomes `async () => { if (!(await requestConfirm({ title: t.deleteGame, description: t.confirmDelete, confirmLabel: t.deleteGame, tone: 'danger' }))) return; deleteReview(game.id); deleteGame(game.id); onChange(); }`.
- `PlayPage.tsx:263-271`: `async function resign()` with `requestConfirm({ title: m.resign, description: m.confirmResign, confirmLabel: m.resign, tone: 'danger' })`; `async function newGame()` with `requestConfirm({ title: m.newGame, description: m.confirmAbandon, confirmLabel: m.newGame, tone: 'danger' })`; keep the `finished` / `moves.length` guards before asking.
- `OpeningDetailPage.tsx:37-39`: `async function reset()` with `requestConfirm({ title: m.resetProgress, description: m.confirmReset(name), confirmLabel: m.resetProgress, tone: 'danger' })`.

Import `requestConfirm` from `'../../components/ui/index.ts'` (adjust the relative path per file).

- [ ] **Step 9: Verify there is no `window.confirm` left, run everything**

Run: `grep -rn "window.confirm" src; pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: the grep prints nothing; the rest PASS.

- [ ] **Step 10: Commit**

```bash
git add src/lib/backup.ts src/lib/backup.test.ts src/features/home src/features/review/GamesView.tsx src/features/play/PlayPage.tsx src/features/openings/ui/OpeningDetailPage.tsx
git commit -m "refactor: replace window.confirm with the in-app confirm dialog; importBackup awaits the confirmation"
```

---

### Task 12: Tabuleiro e barra de avaliação nos tokens

**Files:**
- Create: `src/components/boardTheme.ts`, `src/components/boardTheme.test.ts`, `src/lib/useMediaQuery.ts`, `src/lib/useMediaQuery.test.tsx`
- Modify: `src/components/Board.tsx:46-61,184-233`, `src/components/EvalBar.tsx:25-52`

**Interfaces:**
- Produces (`boardTheme.ts`):
  - `const BOARD_SQUARE = { light: 'var(--zz-board-light)', dark: 'var(--zz-board-dark)' } as const`
  - `const BOARD_ARROW = { accent: 'rgba(224, 138, 60, 0.85)', info: 'rgba(106, 166, 232, 0.85)', success: 'rgba(92, 196, 138, 0.85)', danger: 'rgba(229, 86, 79, 0.85)' } as const` (literais: `var()` não é confiável em atributos SVG; as casas mudam pouco entre temas, então um conjunto serve aos dois)
  - `const SQUARE_STYLES: { lastMove: CSSProperties; selected: CSSProperties; check: CSSProperties; targetEmpty: CSSProperties; targetCapture: CSSProperties }` com `lastMove` `rgba(224, 138, 60, 0.42)`, `selected` `rgba(224, 138, 60, 0.30)`, `check` igual ao atual (radial vermelho), `targetEmpty` ponto radial `rgba(224, 138, 60, 0.55)` 22%, `targetCapture` anel `rgba(224, 138, 60, 0.5)` a partir de 58%
  - `const EVAL_BAR = { white: '#f1ede6', black: '#2b2e33' } as const` (literais: a barra representa as cores das peças, não o tema)
  - `notationStyles(): Pick<ChessboardOptions, 'lightSquareNotationStyle' | 'darkSquareNotationStyle'>` → `{ lightSquareNotationStyle: { color: BOARD_SQUARE.dark }, darkSquareNotationStyle: { color: BOARD_SQUARE.light } }`
  - `boardOptionsTheme(reducedMotion: boolean): Pick<ChessboardOptions, 'lightSquareStyle' | 'darkSquareStyle' | 'lightSquareNotationStyle' | 'darkSquareNotationStyle' | 'boardStyle' | 'animationDurationInMs'>` → casas com `BOARD_SQUARE`, notação de `notationStyles()`, `boardStyle: { borderRadius: '6px', overflow: 'hidden', boxShadow: '0 10px 30px rgba(0,0,0,0.35)' }`, `animationDurationInMs: reducedMotion ? 0 : 180`. `ChessboardOptions` vem de `import type { ChessboardOptions } from 'react-chessboard'` (confirmar que `index.d.ts` reexporta; senão importar de `'react-chessboard/dist/ChessboardProvider'`).
- Produces (`useMediaQuery.ts`): `const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)'`; `useMediaQuery(query: string): boolean` com `useSyncExternalStore`; retorna `false` quando `window.matchMedia` não é função.
- `Board.tsx` mantém `export const DEFAULT_ARROW_COLOR` com o valor `BOARD_ARROW.accent`.

- [ ] **Step 1: Write the failing tests**

`src/components/boardTheme.test.ts`:

```ts
it('coordinates use the opposite square color, never the library browns', () => {
  const n = notationStyles();
  expect(n.lightSquareNotationStyle).toEqual({ color: BOARD_SQUARE.dark });
  expect(n.darkSquareNotationStyle).toEqual({ color: BOARD_SQUARE.light });
  expect(JSON.stringify(n)).not.toMatch(/#B58863|#F0D9B5/i);
});
it('reduced motion turns the piece animation off', () => {
  expect(boardOptionsTheme(true).animationDurationInMs).toBe(0);
  expect(boardOptionsTheme(false).animationDurationInMs).toBe(180);
  expect(boardOptionsTheme(false).lightSquareStyle).toEqual({ backgroundColor: BOARD_SQUARE.light });
});
```

`src/lib/useMediaQuery.test.tsx` (drive the fake from `src/test/matchMedia.ts`):

```tsx
it('reflects the query and updates on change', () => {
  function Probe() { return <p>{String(useMediaQuery(REDUCED_MOTION_QUERY))}</p>; }
  render(<Probe />);
  expect(screen.getByText('false')).toBeInTheDocument();
  act(() => setMediaQuery(REDUCED_MOTION_QUERY, true));
  expect(screen.getByText('true')).toBeInTheDocument();
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/boardTheme.test.ts src/lib/useMediaQuery.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `boardTheme.ts` and `useMediaQuery.ts`; rewire `Board.tsx` and `EvalBar.tsx`**

`Board.tsx`: delete the local color constants (lines 46-61) in favour of `SQUARE_STYLES` and `BOARD_ARROW`; spread `...boardOptionsTheme(useMediaQuery(REDUCED_MOTION_QUERY))` into `options` replacing `lightSquareStyle`, `darkSquareStyle`, `boardStyle`, `animationDurationInMs`; promotion overlay classes become `bg-page/70`, panel `rounded-card border border-line bg-surface p-3 shadow-xl`, text `text-fg-muted`, piece buttons `rounded-control bg-surface-2 hover:bg-line-strong`. `BadgeOverlay` unchanged.

`EvalBar.tsx`: container `style={{ backgroundColor: EVAL_BAR.black }}` with `ring-1 ring-line`; white share `style={{ height, backgroundColor: EVAL_BAR.white, … }}`; midline `bg-danger/40`; label `style={{ color: whiteAhead ? EVAL_BAR.black : EVAL_BAR.white }}`.

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm vitest run src/components src/lib && pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/boardTheme.ts src/components/boardTheme.test.ts src/components/Board.tsx src/components/EvalBar.tsx src/lib/useMediaQuery.ts src/lib/useMediaQuery.test.tsx
git commit -m "feat(board): token-based square colors, coordinates in the opposite square color, reduced-motion aware"
```

---

### Task 13: AppShell: barra lateral, barra superior, abas inferiores, tema e "Seus dados"

**Files:**
- Create: `src/components/nav.ts`, `src/components/Sidebar.tsx`, `src/components/MobileBar.tsx`, `src/components/ThemeSwitcher.tsx`, `src/components/DataDialog.tsx`
- Modify: `src/components/AppShell.tsx`, `src/components/AppShell.test.tsx`, `src/components/messages.ts`, `src/components/LanguageSwitcher.tsx:16,30-31`, `public/favicon.svg`, `index.html` (favicon `?v=3`)

**Interfaces:**
- Produces (`nav.ts`): `type NavKey = 'home' | 'openings' | 'tactics' | 'play' | 'analysis' | 'review'`; `interface NavItem { key: NavKey; to: string; end: boolean; icon: LucideIcon; mobile: boolean }`; `const NAV_ITEMS: readonly NavItem[]` na ordem home (`/`, `TodayIcon`), openings (`OpeningsIcon`), tactics (`TacticsIcon`), play (`PlayIcon`), analysis (`AnalysisIcon`, `mobile: false`), review (`GamesIcon`); `activeNavItem(pathname: string): NavItem | null` (`/` → home; senão o primeiro item cujo `to` é prefixo do caminho com fronteira `/`).
- Produces (`messages.ts`, `shellMessages`): `nav.home: 'Hoje' | 'Today'`, `nav.review: 'Partidas' | 'Games'` (os outros quatro inalterados); `tabsLabel: 'Seções' | 'Sections'`; `more: 'Mais' | 'More'`; `moreTitle: 'Mais opções' | 'More options'`; `theme: { label: 'Tema' | 'Theme', system: 'Sistema' | 'System', light: 'Claro' | 'Light', dark: 'Escuro' | 'Dark' }`; `data: { title: 'Seus dados' | 'Your data', local: 'Seus dados ficam apenas neste navegador.' | 'Your data stays in this browser only.', engine: 'Motor Stockfish, licença GPLv3.' | 'Stockfish engine, GPLv3 license.' }`. Remover `footer`.
- Produces (`ThemeSwitcher.tsx`): `function ThemeSwitcher({ variant, className }: { variant: 'cycle' | 'segmented'; className?: string })`. `cycle`: um `IconButton` com ícone por ajuste (`SystemThemeIcon`, `LightThemeIcon`, `DarkThemeIcon`), `label` = `${m.theme.label}: ${m.theme[setting]}`, clique avança na ordem `THEME_SETTINGS`. `segmented`: `SegmentedControl` com as três opções (ícone + rótulo), `label={m.theme.label}`.
- Produces (`DataDialog.tsx`): `function DataDialog({ open, onClose }: { open: boolean; onClose: () => void })`: `Dialog` `size="md"` `title={m.data.title}` com dois `<p>` (`m.data.local`, `m.data.engine`). A fase 4 troca o corpo por `DataSection`.
- Produces (`Sidebar.tsx`): `function Sidebar({ onOpenData }: { onOpenData: () => void })`: `<aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col items-center border-r border-line bg-surface py-3 lg:flex">`; logo `NavLink to="/" aria-label={m.homeLink}` com `<img src="/favicon.svg?v=3" width="36" height="36" alt="" />`; `<nav aria-label={m.navLabel} className="mt-4 flex w-full flex-1 flex-col gap-1 px-2">` com um `NavLink` por item de `NAV_ITEMS` (`flex flex-col items-center gap-1 rounded-control py-2 text-[11px] font-medium`, ativo `bg-accent-soft text-accent-text`, inativo `text-fg-muted hover:bg-surface-2 hover:text-fg`, ícone `size={20} aria-hidden`); rodapé `mt-auto flex flex-col items-center gap-2`: `ThemeSwitcher variant="cycle"`, `LanguageSwitcher`, `IconButton icon={DataIcon} label={m.data.title} onClick={onOpenData}`.
- Produces (`MobileBar.tsx`): `function MobileBar({ onOpenData }: { onOpenData: () => void })`: barra superior `<header className="sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-line bg-surface/90 px-3 backdrop-blur lg:hidden">` com logo 28px + `<span className="font-semibold">` (rótulo de `activeNavItem(location.pathname)` ou "Zugzwang") e `IconButton icon={MoreIcon} label={m.more}` que abre a folha; folha = `Dialog variant="sheet" title={m.moreTitle}` com: `NavLink` para `paths.analysis()` (ícone + `m.nav.analysis`), `ThemeSwitcher variant="segmented"`, `LanguageSwitcher`, `Button variant="secondary" icon={DataIcon} onClick={onOpenData}` (`m.data.title`), e `<p className="text-xs text-fg-muted">{m.data.local} {m.data.engine}</p>`; abas inferiores `<nav aria-label={m.tabsLabel} className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">` com os itens `mobile`, cada `NavLink` `flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium` (ativo `text-accent-text`, inativo `text-fg-muted`), ícone `size={20}`.
- `AppShell.tsx`: `const [dataOpen, setDataOpen] = useState(false)`; estrutura `<div className="min-h-screen lg:pl-[72px]"><Sidebar onOpenData /><MobileBar onOpenData /><main className="mx-auto w-full max-w-[1280px] px-4 pb-24 pt-6 lg:px-6 lg:pb-8"><Outlet /></main><DataDialog open onClose /><ConfirmHost /><ToastHost /></div>`; mantém o `useEffect` da meta description; remove o `<footer>`.
- `LanguageSwitcher.tsx`: trocar as classes para tokens (`border-line bg-surface-2`, ativo `bg-surface text-fg shadow-sm`, inativo `text-fg-muted hover:text-fg`); API e `aria-pressed` inalterados.
- `public/favicon.svg`: `rect` fill `#e08a3c`; grupo do cavalo fill `#1f1206`; grupo de realce fill `#e08a3c`. Referências passam a `/favicon.svg?v=3` (`index.html`, `Sidebar`, `MobileBar`).

- [ ] **Step 1: Rewrite `src/components/AppShell.test.tsx` (failing first)**

Keep `renderShell()`. Replace the single test with:

```tsx
it('shows the six sections in pt-BR, five of them in the bottom tabs, and switches to English and back', () => {
  renderShell();
  const nav = screen.getByRole('navigation', { name: 'Navegação principal' });
  for (const label of ['Hoje', 'Aberturas', 'Táticas', 'Jogar', 'Análise', 'Partidas']) expect(within(nav).getByRole('link', { name: label })).toBeInTheDocument();
  const tabs = screen.getByRole('navigation', { name: 'Seções' });
  expect(within(tabs).getAllByRole('link')).toHaveLength(5);
  expect(within(tabs).queryByRole('link', { name: 'Análise' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Português' })).toHaveAttribute('aria-pressed', 'true');

  fireEvent.click(screen.getByRole('button', { name: 'English' }));
  expect(getLocale()).toBe('en');
  expect(localStorage.getItem('zugzwang:settings:locale')).toBe('"en"');
  expect(document.documentElement.lang).toBe('en');
  const navEn = screen.getByRole('navigation', { name: 'Main navigation' });
  for (const label of ['Today', 'Openings', 'Tactics', 'Play', 'Analysis', 'Games']) expect(within(navEn).getByRole('link', { name: label })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Português' }));
  expect(within(screen.getByRole('navigation', { name: 'Navegação principal' })).getByRole('link', { name: 'Táticas' })).toBeInTheDocument();
});
it('cycles the theme from the sidebar and persists it', () => {
  renderShell();
  fireEvent.click(screen.getByRole('button', { name: 'Tema: Sistema' }));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(localStorage.getItem('zugzwang:settings:theme')).toBe('"light"');
  fireEvent.click(screen.getByRole('button', { name: 'Tema: Claro' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.click(screen.getByRole('button', { name: 'Tema: Escuro' }));
  expect(screen.getByRole('button', { name: 'Tema: Sistema' })).toBeInTheDocument();
});
it('opens "Seus dados" with the local-data and engine notices', () => {
  renderShell();
  fireEvent.click(screen.getByRole('button', { name: 'Seus dados' }));
  const dialog = screen.getByRole('dialog', { name: 'Seus dados' });
  expect(within(dialog).getByText('Seus dados ficam apenas neste navegador.')).toBeInTheDocument();
  expect(within(dialog).getByText(/Stockfish/)).toBeInTheDocument();
  expect(document.querySelector('footer')).toBeNull();
});
it('the "Mais" sheet offers Análise, theme and language', () => {
  renderShell();
  fireEvent.click(screen.getByRole('button', { name: 'Mais' }));
  const sheet = screen.getByRole('dialog', { name: 'Mais opções' });
  expect(within(sheet).getByRole('link', { name: 'Análise' })).toHaveAttribute('href', '/analysis');
  expect(within(sheet).getByRole('radiogroup', { name: 'Tema' })).toBeInTheDocument();
  expect(within(sheet).getByRole('group', { name: 'Idioma' })).toBeInTheDocument();
  expect(within(sheet).getByRole('button', { name: 'Seus dados' })).toBeInTheDocument();
});
```

Also add a unit test for `activeNavItem` in the same file: `'/'` → `home`; `'/openings/italian/train'` → `openings`; `'/review/game/abc'` → `review`; `'/nope'` → `null`.

- [ ] **Step 2: Run the shell test to verify it fails**

Run: `pnpm vitest run src/components/AppShell.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `nav.ts`, `ThemeSwitcher.tsx`, `DataDialog.tsx`, `Sidebar.tsx`, `MobileBar.tsx`; rewrite `AppShell.tsx`; update messages, `LanguageSwitcher`, favicon, `index.html`**

The `Sidebar` and the bottom tabs are both in the DOM (CSS hides one per breakpoint), so their `<nav>` labels differ (`navLabel` vs `tabsLabel`) and the duplicated links are expected.

- [ ] **Step 4: Run tests, lint, types**

Run: `pnpm lint && pnpm exec tsc -b && pnpm test`
Expected: PASS (`HomePage.test.tsx` still passes: the Home page itself is untouched until phase 4).

- [ ] **Step 5: Commit**

```bash
git add src/components public/favicon.svg index.html
git commit -m "feat(shell): sidebar on desktop, top bar with bottom tabs on mobile, theme switcher and Your data dialog"
```

---

### Task 14: Verificação da fase

**Files:**
- Nenhum arquivo de produto novo. Capturas em `/tmp/zz-shots/` (fora do repositório).

- [ ] **Step 1: Full gates**

Run: `pnpm lint && pnpm exec tsc -b && pnpm test && pnpm build`
Expected: all PASS; `dist/index.html` contains `data-theme="dark"` and the inline theme script; `grep -rn "window.confirm" src` prints nothing; `grep -c 'class="dark"' index.html` prints `0`.

- [ ] **Step 2: Serve the build and capture both themes at four widths**

Run `pnpm preview --port 4173` in the background. For the dark theme (default) capture `/`, `/tactics`, `/play`, `/analysis`, `/review`, `/openings` at `390x844`, `768x1024`, `1024x768`, `1440x900` with:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
  --window-size=W,H --virtual-time-budget=4000 --screenshot=/tmp/zz-shots/dark-ROUTE-W.png http://localhost:4173ROUTE
```

For the light theme, write a temporary `dist/seed.html` whose script runs `localStorage.setItem('zugzwang:settings:theme', '"light"')`, open it once with `--user-data-dir=/tmp/zz-light`, then capture the same set with that profile dir; delete `dist/seed.html` and `/tmp/zz-light` afterwards. Stop the preview server.

- [ ] **Step 3: Review the captures against the acceptance list**

Check, in both themes: sidebar visible at 1024 and 1440 with all six labels readable; top bar and five bottom tabs at 390 and 768; no page content hidden behind the bottom tabs (the last card's bottom edge is visible above them); board coordinates in the opposite square color on `/tactics`; no text clipped in cards; light theme has cream page, white cards and dark text (not an inverted dark theme). Note anything off in the final report rather than fixing silently; small class fixes are allowed with a commit `fix(shell): …`.

- [ ] **Step 4: Report**

List what was verified, the screenshot paths, and any deviation left for the next phase.
