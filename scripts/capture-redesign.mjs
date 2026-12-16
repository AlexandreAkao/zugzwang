#!/usr/bin/env node
/**
 * Seeded browser round of the redesign: screenshots of Today (with data and on a first visit), the two
 * not-found pages and every board-page, games-area and openings-area scene (the review queue also empty),
 * and the automated layout, keyboard and live-region checks, in a headless Chrome driven over the
 * DevTools Protocol.
 *
 *   ZZ_CAPTURE_SEED=/tmp/zz-shots/seed.json pnpm vitest run redesignSeed
 *   pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort
 *   node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots
 *
 * Reads `seed.json` from the output directory and writes `<theme>-<scene>-<width>.png` plus
 * `report.json`. Exits 1 when a scene or an assertion fails; the report is written either way.
 * Chrome comes from CHROME_BIN or the usual local install, with a throwaway profile.
 */
/* The page functions below run in the browser through Runtime.evaluate. */
/* global document, window, location, MutationObserver, Node, NodeFilter, CSSTransition, SVGElement, HTMLSelectElement, getComputedStyle, innerHeight, innerWidth, requestAnimationFrame, scrollY */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Chess } from 'chess.js';

const TIMEOUT = 30_000;
const THEMES = ['light', 'dark'];
const SIZES = [
  [390, 844],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const MOBILE = [390, 844];
const DESKTOP = [1440, 900];
const WORKSPACES = new Set(['tactics', 'setup', 'play', 'analysis', 'review', 'drills', 'study', 'train', 'queueSession']);
/**
 * Pages that pass `actions` to the workspace (Play's match keeps its actions in the Game section).
 * Play's setup does so only from 1024px: on a phone Start follows the level, inside the section.
 */
const WITH_ACTIONS = new Set(['tactics', 'setup', 'review', 'drills', 'train', 'queueSession']);
const ACTIONS_FROM = { setup: 1024 };
/** The opening the openings scenes use, and its Advance variation (3.e5) for the trainer. */
const OPENING = 'caro-kann';
const ADVANCE = 'e4 c6 d4 d5 e5';
/** A Caro-Kann line (Two Knights, ...Bxf3) played to its end for the line-result actions; Black ends it with 6...Nf6. */
const RESULT_LINE = ['e4', 'c6', 'Nc3', 'd5', 'Nf3', 'Bg4', 'h3', 'Bxf3', 'Qxf3', 'e6', 'd3', 'Nf6'];
/** Where the line-result actions are checked: a phone, the 1024px desktop, and a tall 1024px window whose panel is at its 320px minimum. */
const RESULT_SIZES = [MOBILE, [1024, 768], [1024, 1400]];
/** Columns of the line-result grid per size: two where two 10rem columns fit, one in the 320px panel. */
const RESULT_COLUMNS = { '390x844': 2, '1024x768': 2, '1024x1400': 1 };
/** The games area's four tabs, in order. */
const GAMES_ROUTES = ['/review', '/review/import', '/review/mistakes', '/review/train'];

/** The app's own copy, per locale, for the assertions. */
const TEXT = {
  'pt-BR': {
    skip: 'Pular para o conteúdo',
    home: 'Zugzwang — início',
    nav: ['Hoje', 'Aberturas', 'Táticas', 'Jogar', 'Análise', 'Partidas'],
    sound: 'Som dos lances',
    theme: (t) => `Tema: ${{ system: 'Sistema', light: 'Claro', dark: 'Escuro' }[t]}`,
    themeGroup: 'Tema',
    languageGroup: 'Idioma',
    data: 'Seus dados',
    more: 'Mais',
    board: 'Tabuleiro de xadrez',
    evaluation: 'Avaliação',
    analysisNav: ['Início', 'Lance anterior (←)', 'Próximo lance (→)', 'Fim', 'Girar tabuleiro'],
    start: 'Começar partida',
    white: 'Brancas',
    newGame: 'Nova partida',
    resign: 'Desistir',
    resultActions: ['Revisar partida', 'Abrir na análise', 'Nova partida'],
    cancel: 'Cancelar',
    botPlayed: (san) => `Stockfish jogou ${san}.`,
    yourTurn: 'Sua vez',
    check: ' — xeque!',
    wrong: 'Não é esse o lance.',
    tacticsTurn: 'Sua vez: jogue com as brancas.',
    findNext: 'Encontre o próximo lance das brancas.',
    whiteTurn: 'Vez das brancas.',
    e5Book: 'e5 é um lance teórico',
    gamesNav: 'Partidas',
    gamesList: 'Minhas partidas',
    gamesTabs: ['Minhas partidas', 'Importar', 'Onde estou errando', 'Treinar meus erros'],
    deleteGame: 'Excluir partida',
    reviewTabs: ['Lance', 'Lances', 'Resumo'],
    navNext: 'Próximo lance',
    analysisStrip: 'Análise',
    blunder: (san) => `${san} é um blunder`,
    turn: { white: 'Vez das brancas.', black: 'Vez das pretas.' },
    checking: (san) => `Analisando ${san}…`,
    notBest: (san) => `${san} não é o melhor lance.`,
    drillBest: (san) => `Correto! ${san} é o melhor lance.`,
    drillActions: ['Dica', 'Ver solução', 'Pular'],
    forward: 'Avançar',
    studyTabs: ['Jogada', 'Lances'],
    startTraining: 'Começar treino',
    reviewLines: (n) => `Revisar ${n} linhas`,
    opponentPlayed: (move) => `Oponente jogou ${move}.`,
    lineActions: ['Próxima linha', 'Repetir esta linha', 'Estudar esta linha', 'Alterar seleção'],
    playAsBlack: 'Jogue o lance do repertório com as Pretas.',
    notRepertoire: (move) => `${move} não é o lance do repertório.`,
    byOpening: 'Por abertura',
    level: 'Nível',
    todayTraining: 'Treino do dia',
    todayStart: 'Começar treino',
    startHere: 'Comece por aqui',
    statLabels: ['Precisão média', 'Rating tático', 'Erros graves por partida'],
    recentGames: 'Últimas partidas',
    nothingDue: 'Nenhuma linha pendente para hoje.',
    notFound: 'Página não encontrada',
    openingNotFound: 'Abertura não encontrada',
  },
  en: {
    skip: 'Skip to content',
    home: 'Zugzwang — home',
    nav: ['Today', 'Openings', 'Tactics', 'Play', 'Analysis', 'Games'],
    sound: 'Move sounds',
    theme: (t) => `Theme: ${{ system: 'System', light: 'Light', dark: 'Dark' }[t]}`,
    themeGroup: 'Theme',
    languageGroup: 'Language',
    data: 'Your data',
    more: 'More',
    board: 'Chessboard',
    evaluation: 'Evaluation',
    analysisNav: ['Start', 'Previous move (←)', 'Next move (→)', 'End', 'Flip board'],
    start: 'Start game',
    white: 'White',
    newGame: 'New game',
    resign: 'Resign',
    resultActions: ['Review game', 'Open in analysis', 'New game'],
    cancel: 'Cancel',
    botPlayed: (san) => `Stockfish played ${san}.`,
    yourTurn: 'Your move',
    check: ' — check!',
    wrong: "That's not the move.",
    tacticsTurn: 'Your turn: play as White.',
    findNext: 'Find the next move for White.',
    whiteTurn: 'White to move.',
    e5Book: 'e5 is a book move',
    gamesNav: 'Games',
    gamesList: 'My games',
    gamesTabs: ['My games', 'Import', 'Where I go wrong', 'Train my mistakes'],
    deleteGame: 'Delete game',
    reviewTabs: ['Move', 'Moves', 'Summary'],
    navNext: 'Next move',
    analysisStrip: 'Analysis',
    blunder: (san) => `${san} is a blunder`,
    turn: { white: 'White to move.', black: 'Black to move.' },
    checking: (san) => `Checking ${san}…`,
    notBest: (san) => `${san} isn’t the best move.`,
    drillBest: (san) => `Correct! ${san} is the best move.`,
    drillActions: ['Hint', 'Show solution', 'Skip'],
    forward: 'Forward',
    studyTabs: ['Move', 'Moves'],
    startTraining: 'Start training',
    reviewLines: (n) => `Review ${n} lines`,
    opponentPlayed: (move) => `Opponent played ${move}.`,
    lineActions: ['Next line', 'Repeat this line', 'Study this line', 'Change selection'],
    playAsBlack: 'Play the repertoire move as Black.',
    notRepertoire: (move) => `${move} isn't the repertoire move.`,
    byOpening: 'By opening',
    level: 'Level',
    todayTraining: "Today's training",
    todayStart: 'Start training',
    startHere: 'Start here',
    statLabels: ['Average accuracy', 'Tactics rating', 'Serious errors per game'],
    recentGames: 'Recent games',
    nothingDue: 'No lines due today.',
    notFound: 'Page not found',
    openingNotFound: 'Opening not found',
  },
};

// ------------------------------------------------------------------ arguments

const [baseArg, outDir] = process.argv.slice(2);
if (!baseArg || !outDir) {
  console.error('usage: node scripts/capture-redesign.mjs <local-url> <directory>');
  process.exit(2);
}
const baseUrl = new URL(baseArg);
if (baseUrl.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(baseUrl.hostname)) {
  console.error(`refusing ${baseArg}: only the local preview (http://127.0.0.1:<port>) is allowed`);
  process.exit(2);
}
const BASE = baseUrl.origin;
const seedPath = join(outDir, 'seed.json');
if (!existsSync(seedPath)) {
  console.error(`missing ${seedPath}: run ZZ_CAPTURE_SEED=${seedPath} pnpm vitest run redesignSeed first`);
  process.exit(2);
}
const SEED = JSON.parse(readFileSync(seedPath, 'utf8'));
const ALICE = JSON.parse(SEED['zugzwang:games']).find((g) => g.white === 'Alice');
/** The seed's one personal drill (3... Nf6, best g7–g6) carries this motif. */
const DRILL_MOTIF = JSON.parse(SEED['zugzwang:review:index'])[ALICE.id].mistakes[0].motifs[0];

// ------------------------------------------------------------------ report

const report = { startedAt: new Date().toISOString(), base: BASE, chrome: null, captures: [], keyboard: [], live: [], console: [], failures: [] };

/** Records one verification on `entry.checks`; a failure is copied to `report.failures` with its context. */
function check(entry, name, expected, observed, pass) {
  const item = { name, expected, observed, pass: Boolean(pass) };
  entry.checks.push(item);
  if (!item.pass) report.failures.push({ ...entry.context, ...item });
  return item.pass;
}

function newEntry(list, context) {
  const entry = { context, checks: [], data: {} };
  list.push(entry);
  return entry;
}

// ------------------------------------------------------------------ Chrome and CDP

function chromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((c) => c && existsSync(c));
  if (!found) throw new Error('Chrome not found: set CHROME_BIN');
  return found;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForFile(path, timeout) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (existsSync(path)) {
      const text = readFileSync(path, 'utf8');
      if (text.includes('\n')) return text;
    }
    await sleep(100);
  }
  throw new Error(`Chrome did not open its debugging port (${path})`);
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = null;
    // A dead browser closes the socket: fail what is waiting and everything after, instead of
    // letting each call wait out its timeout.
    ws.addEventListener('close', () => {
      this.closed = new Error('DevTools connection closed');
      for (const waiter of this.pending.values()) waiter.reject(this.closed);
      this.pending.clear();
      for (const fn of this.listeners.get('close') ?? []) fn();
    });
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id !== undefined) {
        const waiter = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) waiter?.reject(new Error(`${waiter.method}: ${msg.error.message}`));
        else waiter?.resolve(msg.result);
      } else {
        for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params);
      }
    });
  }

  send(method, params = {}) {
    if (this.closed) return Promise.reject(new Error(`${method}: ${this.closed.message}`));
    const id = ++this.nextId;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method}: no answer in ${TIMEOUT / 1000}s`));
      }, TIMEOUT);
      const done = (fn) => (value) => {
        clearTimeout(timer);
        fn(value);
      };
      this.pending.set(id, { resolve: done(resolve), reject: done(reject), method });
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method).delete(fn);
  }

  once(method, timeout = TIMEOUT) {
    if (this.closed) return Promise.reject(new Error(`${method}: ${this.closed.message}`));
    return new Promise((resolve, reject) => {
      const finish = (fn, value) => {
        clearTimeout(timer);
        off();
        offClose();
        fn(value);
      };
      const timer = setTimeout(() => finish(reject, new Error(`timeout waiting for ${method}`)), timeout);
      const off = this.on(method, (params) => finish(resolve, params));
      const offClose = this.on('close', () => finish(reject, new Error(`${method}: ${this.closed.message}`)));
    });
  }
}

let cdp;

/** Runs `fn(...args)` in the page and returns its JSON value. */
async function call(fn, ...args) {
  // A DOM node found by a predicate comes back as `true`: nodes cannot be serialised.
  const expression = `Promise.resolve((${fn})(...${JSON.stringify(args)})).then((v) => (v instanceof Node ? true : v))`;
  const res = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.exceptionDetails) throw new Error(`page error: ${res.exceptionDetails.exception?.description ?? res.exceptionDetails.text}`);
  return res.result.value;
}

async function waitFor(label, fn, ...args) {
  const end = Date.now() + TIMEOUT;
  let last;
  while (Date.now() < end) {
    try {
      last = await call(fn, ...args);
      if (last) return last;
    } catch (error) {
      last = String(error);
    }
    await sleep(100);
  }
  throw new Error(`timeout (${TIMEOUT / 1000}s) waiting for ${label}; last: ${JSON.stringify(last)}`);
}

/** Two frames and the 180ms board animation. */
async function settle(ms = 350) {
  // Two frames, or half a second if the page stops producing frames.
  await call(() => new Promise((r) => {
    requestAnimationFrame(() => requestAnimationFrame(r));
    setTimeout(r, 500);
  }));
  await sleep(ms);
}

// The load listener goes in before the command, and both are awaited together so that neither
// can reject later without a handler (Node would end the process before `finally` runs).
async function navigate(path) {
  await Promise.all([cdp.once('Page.loadEventFired'), cdp.send('Page.navigate', { url: BASE + path })]);
}

async function reload() {
  await Promise.all([cdp.once('Page.loadEventFired'), cdp.send('Page.reload', {})]);
}

async function viewport([width, height]) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
}

async function reducedMotion(on) {
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: on ? 'reduce' : 'no-preference' }] });
}

/** Restores the seed (minus `omit`) with the theme and locale, from a same-origin static page without the app. */
async function restore(theme, locale, omit = []) {
  await navigate('/favicon.svg');
  await call(
    (seed, theme, locale) => {
      localStorage.clear();
      for (const [key, value] of Object.entries(seed)) localStorage.setItem(key, value);
      localStorage.setItem('zugzwang:settings:theme', JSON.stringify(theme));
      localStorage.setItem('zugzwang:settings:locale', JSON.stringify(locale));
    },
    Object.fromEntries(Object.entries(SEED).filter(([key]) => !omit.includes(key))),
    theme,
    locale,
  );
}

async function fontsReady() {
  await waitFor('fonts', () => document.fonts.ready.then(() => document.fonts.status === 'loaded'));
}

async function screenshot(file) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(join(outDir, file), Buffer.from(data, 'base64'));
}

// ------------------------------------------------------------------ input

async function mouseClick(x, y) {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
}

/**
 * Clicks the centre of the element `find` returns (a page function). It is scrolled into view
 * first unless `scroll` is false, in which case it must already be inside the viewport.
 */
async function clickAt(label, find, args = [], { scroll = true } = {}) {
  const point = await waitFor(
    label,
    (findSrc, args, scroll) => {
      const el = new Function(`return (${findSrc})`)()(...args);
      if (!el) return null;
      if (scroll) el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return { outside: true, x, y };
      return { x, y };
    },
    String(find),
    args,
    scroll,
  );
  if (point.outside) throw new Error(`${label} is outside the viewport at ${Math.round(point.x)},${Math.round(point.y)}`);
  await mouseClick(point.x, point.y);
  await settle(120);
}

const byText = (selector, text, root) =>
  [...(root ? document.querySelector(root) : document).querySelectorAll(selector)].find(
    (el) => el.textContent.trim() === text && el.getClientRects().length > 0,
  );
const square = (sq) => document.querySelector(`[data-square="${sq}"]`);

async function clickSquare(sq, opts) {
  await clickAt(`square ${sq}`, square, [sq], opts);
}

const KEYS = {
  Tab: [9, 'Tab'],
  Enter: [13, 'Enter', '\r'],
  Escape: [27, 'Escape'],
  ArrowRight: [39, 'ArrowRight'],
  ArrowLeft: [37, 'ArrowLeft'],
  Home: [36, 'Home'],
  End: [35, 'End'],
  ArrowUp: [38, 'ArrowUp'],
  // The fourth value is the event's `key` when it differs from the name used here.
  Space: [32, 'Space', ' ', ' '],
};

/** Presses and releases a key (with Shift held around it when asked) and returns the focus. */
async function press(key, { shift = false } = {}) {
  const [vk, code, text, value = key] = KEYS[key];
  const modifiers = shift ? 8 : 0;
  if (shift) await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers });
  await cdp.send('Input.dispatchKeyEvent', { type: text ? 'keyDown' : 'rawKeyDown', key: value, code, text, unmodifiedText: text, windowsVirtualKeyCode: vk, modifiers });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: value, code, windowsVirtualKeyCode: vk, modifiers });
  if (shift) await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: 0 });
  await settle(80);
  return { key: shift ? `Shift+${key}` : key, ...(await focusInfo()) };
}

/** One focus stop for the report: what has focus after a key and whether its focus is visible. */
function focusStop(f) {
  return { key: f.key, tag: f.tag, id: f.id ?? null, role: f.role ?? null, name: f.name ?? null, focusVisible: f.focusVisible ?? false, ring: f.ring ?? false, outline: f.outline ?? null };
}

/** `document.activeElement`: tag, id, visible focus and its accessibility role and name. */
async function focusInfo() {
  const dom = await call(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { tag: el ? 'body' : null };
    const cs = getComputedStyle(el);
    const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || cs.boxShadow !== 'none';
    const r = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
      focusVisible: el.matches(':focus-visible'),
      ring,
      outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} offset ${cs.outlineOffset}`,
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      inDialog: Boolean(el.closest('dialog[open]')),
    };
  });
  const { result } = await cdp.send('Runtime.evaluate', { expression: 'document.activeElement' });
  if (result.objectId) {
    const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
    const node = nodes.find((n) => !n.ignored) ?? nodes[0];
    dom.role = node?.role?.value ?? null;
    dom.name = node?.name?.value ?? null;
  }
  return dom;
}

/** The accessibility tree, with a lookup by role and name and the descendants of a node. */
async function axTree() {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree', {});
  const byId = new Map(nodes.map((n) => [n.nodeId, n]));
  const find = (role, name) => nodes.filter((n) => !n.ignored && n.role?.value === role && (name === undefined || n.name?.value === name));
  const descendants = (node) => {
    const out = [];
    const stack = [...(node.childIds ?? [])];
    while (stack.length) {
      const child = byId.get(stack.pop());
      if (!child) continue;
      out.push(child);
      stack.push(...(child.childIds ?? []));
    }
    return out;
  };
  return { nodes, find, descendants };
}

// ------------------------------------------------------------------ page probes

/** Installed before every document: live-region mutations from mount and the theme at the first frame. */
const INIT_SCRIPT = `(() => {
  if (window.__zzLive) return;
  const live = (window.__zzLive = { regions: [], log: [], nodes: [] });
  const ids = new WeakMap();
  let next = 0;
  const idOf = (n) => { if (!ids.has(n)) ids.set(n, ++next); return ids.get(n); };
  const regionOf = (n) => { const el = n.nodeType === 1 ? n : n.parentElement; return el ? el.closest('[aria-live]') : null; };
  const scan = (root) => {
    if (root.nodeType !== 1) return;
    const found = root.matches('[aria-live]') ? [root] : [];
    found.push(...root.querySelectorAll('[aria-live]'));
    for (const r of found) {
      if (live.nodes.includes(r)) continue;
      live.nodes.push(r);
      live.regions.push({ id: idOf(r), at: Math.round(performance.now()), live: r.getAttribute('aria-live'), atomic: r.getAttribute('aria-atomic'), inMain: Boolean(r.closest('main')), text: r.textContent });
    }
  };
  new MutationObserver((records) => {
    for (const m of records) {
      if (m.type === 'childList') for (const n of m.addedNodes) scan(n);
      const region = regionOf(m.target);
      if (!region || !live.nodes.includes(region)) continue;
      live.log.push({ t: Math.round(performance.now()), region: idOf(region), type: m.type, added: [...m.addedNodes].map((n) => ({ node: idOf(n), text: n.textContent })), removed: m.removedNodes.length, text: region.textContent });
    }
  }).observe(document, { childList: true, subtree: true, characterData: true });
  window.__zzLiveId = (el) => idOf(el);
  requestAnimationFrame(() => { window.__zzFirstPaintTheme = document.documentElement && document.documentElement.dataset.theme; });
})();`;

/** Step 8 measures of the current page (run after the fonts loaded). */
function measurePage(opts) {
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && !el.closest('[hidden], .sr-only');
  };
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1) };
  };
  const label = (el) => (el.getAttribute('aria-label') || el.textContent.trim().replace(/\s+/g, ' ')).slice(0, 50);
  const out = { theme: document.documentElement.dataset.theme, firstPaintTheme: window.__zzFirstPaintTheme ?? null, scrollY };
  const root = document.documentElement;
  out.overflowX = { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth };

  // Labels cut by a clipping ancestor (scrollers excluded: their content is reachable) or by an ellipsis.
  const cut = [];
  for (const el of document.querySelectorAll('button, a, label, [role="tab"], [role="radio"], h1, h2, h3, th, td, dt, dd, p, span')) {
    const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (!ownText || !visible(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
      cut.push({ text: label(el), why: 'ellipsis', scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
      continue;
    }
    // The element's text, less a separator marked `data-clip-separator` inside it: that is measured on its own.
    // Only elements matched by the selector list are measured on their own: a separator that is not a span/p/… goes unmeasured.
    let tr = null;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const separator = n.parentElement.closest('[data-clip-separator]');
      if (separator && separator !== el && el.contains(separator)) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width === 0) continue;
      tr = tr
        ? { left: Math.min(tr.left, r.left), top: Math.min(tr.top, r.top), right: Math.max(tr.right, r.right), bottom: Math.max(tr.bottom, r.bottom) }
        : { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    }
    if (!tr) continue;
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
      const acs = getComputedStyle(a);
      if (acs.overflowX === 'visible' && acs.overflowY === 'visible') continue;
      const scroller = ['auto', 'scroll'].includes(acs.overflowX) || ['auto', 'scroll'].includes(acs.overflowY);
      if (scroller) break;
      const ar = a.getBoundingClientRect();
      if (tr.left < ar.left - 1 || tr.right > ar.right + 1 || tr.top < ar.top - 1 || tr.bottom > ar.bottom + 1) {
        // A separator marked `data-clip-separator` (the games list's "·" at the start of a line) clipped
        // out of view entirely is hidden on purpose. Only the element itself counts, never an ancestor:
        // any other label, `aria-hidden` or not, is cut whether the clip hides part of it or all of it,
        // and so is a marked separator that is still partly visible.
        const gone = tr.right <= ar.left + 1 || tr.left >= ar.right - 1 || tr.bottom <= ar.top + 1 || tr.top >= ar.bottom - 1;
        if (!(gone && el.hasAttribute('data-clip-separator'))) {
          cut.push({ text: label(el), why: 'clipped', textRect: [tr.left, tr.top, tr.right, tr.bottom].map(Math.round), clip: [ar.left, ar.top, ar.right, ar.bottom].map(Math.round) });
        }
      }
      break;
    }
  }
  // Labels that clip themselves, and placeholders wider than their field.
  for (const el of document.querySelectorAll('button, a, label, [role="tab"], [role="radio"], th, h1, h2, h3')) {
    if (!visible(el) || !el.textContent.trim()) continue;
    const cs = getComputedStyle(el);
    if (cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1) {
      cut.push({ text: label(el), why: 'self-clipped', scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    }
  }
  const ctx = document.createElement('canvas').getContext('2d');
  for (const el of document.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    if (!visible(el) || el.value) continue;
    const cs = getComputedStyle(el);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const need = ctx.measureText(el.placeholder).width;
    const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    if (el.tagName === 'INPUT' && need > room + 1) cut.push({ text: el.placeholder, why: 'placeholder', need: Math.round(need), room: Math.round(room) });
  }
  out.cutLabels = cut;

  // Rail: the visible aside.
  const rail = [...document.querySelectorAll('aside')].find(visible);
  if (rail) {
    const controls = [...rail.querySelectorAll('a, button')].filter(visible).map((el) => ({ label: label(el), ...rect(el) }));
    const overlaps = [];
    for (let i = 0; i < controls.length; i++) {
      for (let j = i + 1; j < controls.length; j++) {
        const a = controls[i];
        const b = controls[j];
        if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) overlaps.push([a.label, b.label]);
      }
    }
    out.rail = { scrollHeight: rail.scrollHeight, clientHeight: rail.clientHeight, controls, overlaps };
  }

  // Workspace: the live region sits in the board column; the panel or the mobile actions follow it.
  const liveNodes = document.querySelectorAll('main [aria-live="polite"][aria-atomic="true"]');
  out.liveRegions = liveNodes.length;
  if (opts.workspace && liveNodes.length) {
    const column = liveNodes[0].parentElement;
    const host = column.parentElement;
    const board = document.querySelector(`main [aria-label="${opts.boardLabel}"]`);
    const ws = { desktop: getComputedStyle(host).display === 'grid', column: rect(column), board: board && rect(board) };
    const scrollAncestor = (el) => {
      for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) {
        const o = getComputedStyle(a).overflowY;
        if (o === 'auto' || o === 'scroll') return a;
      }
      return null;
    };
    if (ws.desktop) {
      const panel = column.nextElementSibling;
      ws.panel = rect(panel);
      ws.gap = +(panel.getBoundingClientRect().left - column.getBoundingClientRect().right).toFixed(1);
      const last = panel.lastElementChild;
      const actions = last && !last.matches('[role="tabpanel"]') && last.querySelector('button, a') && !last.querySelector('[role="tab"]') ? last : null;
      ws.actions = actions && { ...rect(actions), inScroller: Boolean(scrollAncestor(actions)), inTabpanel: Boolean(actions.closest('[role="tabpanel"]')), inPanel: panel.contains(actions) };
    } else {
      const row = column.nextElementSibling;
      const actions = row && row.querySelector('button, a') && !row.querySelector('h2') ? row : null;
      ws.actions = actions && { ...rect(actions), inScroller: Boolean(scrollAncestor(actions)), inTabpanel: Boolean(actions.closest('[role="tabpanel"]')) };
    }
    const meter = document.querySelector('main [role="meter"]');
    if (meter) ws.evalBar = rect(meter);
    out.workspace = ws;
  }

  // Coordinates: the colour of the opposite square.
  const boardHost = document.querySelector(`main [aria-label="${opts.boardLabel}"]`);
  if (boardHost) {
    const probe = (value) => {
      const d = document.createElement('div');
      d.style.color = value;
      boardHost.appendChild(d);
      const c = getComputedStyle(d).color;
      d.remove();
      return c;
    };
    const light = probe('var(--zz-board-light)');
    const dark = probe('var(--zz-board-dark)');
    const marks = [];
    for (const sq of boardHost.querySelectorAll('[data-square]')) {
      const name = sq.dataset.square;
      const file = name.charCodeAt(0) - 97;
      const rank = Number(name[1]) - 1;
      const isDark = (file + rank) % 2 === 0;
      for (const el of sq.querySelectorAll('*')) {
        const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join('');
        if (!/^[a-h1-8]$/.test(t)) continue;
        const color = getComputedStyle(el).color;
        marks.push({ square: name, mark: t, color, expected: isDark ? light : dark });
      }
    }
    out.coordinates = { light, dark, count: marks.length, wrong: marks.filter((m) => m.color !== m.expected) };
  }
  return out;
}

/** The live regions, their log and the current state, as recorded by INIT_SCRIPT. */
async function liveState() {
  return call(() => {
    const live = window.__zzLive;
    const current = [...document.querySelectorAll('main [aria-live="polite"][aria-atomic="true"]')];
    return {
      regions: live.regions,
      log: live.log,
      connectedIds: live.nodes.filter((n) => n.isConnected && n.closest('main')).map((n) => window.__zzLiveId(n)),
      currentIds: current.map((n) => window.__zzLiveId(n)),
      text: current[0]?.textContent ?? null,
    };
  });
}

/**
 * One persistent, polite and atomic live region in `main`: one node per workspace mounted since the
 * page loaded (Play mounts the setup workspace, then the match), the current one being the last.
 */
function checkSingleLive(entry, state, workspaces = 1) {
  const created = state.regions.filter((r) => r.inMain && r.live === 'polite' && r.atomic === 'true');
  const current = created.at(-1);
  check(entry, 'one live region in main', 1, state.currentIds.length, state.currentIds.length === 1);
  check(
    entry,
    'live region persistent since its workspace mounted',
    `${workspaces} created, the current one last`,
    { created: created.map((r) => r.id), current: state.currentIds },
    created.length === workspaces && state.currentIds[0] === current?.id,
  );
  entry.data.liveRegions = state.regions;
}

const liveTexts = (state) => state.log.map((l) => l.text);
/** Distinct nodes added to the region, in order, with their text. */
const liveNodesAdded = (state) => state.log.flatMap((l) => l.added);

// ------------------------------------------------------------------ scenes

const tacticsLiveHas = (text) => document.querySelector('main [aria-live="polite"]')?.textContent.includes(text);
const ariaButton = (label) => [...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label') === label && b.getClientRects().length > 0);
/** The trainer's live region holds `text` and the board takes moves. */
const trainTurn = (text, label) =>
  Boolean(document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent.includes(text) && document.querySelector(`main [role="group"][aria-label="${label}"]`));

/** Picks the opponent's variation in the training setup, the way a change of the select does. */
function selectVariation(key) {
  const select = document.querySelector('main select');
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(select, key);
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return select.value === key;
}

/** A card's title: `Card` renders it as the section's `h2`. */
const mainHeading = (text) => [...document.querySelectorAll('main h2')].some((h) => h.textContent.trim() === text);
/** The page's `h1` reads `text`. */
const pageTitle = (text) => document.querySelector('main h1')?.textContent.trim() === text;

/**
 * Each scene opens `path()` over the seed minus `omit` (storage keys) and is ready when `ready` resolves.
 * `welcome` drops every data key (the restore keeps theme and locale), so Today shows the first visit.
 */
const SCENES = {
  today: {
    path: () => '/',
    ready: () => waitFor('today content', () => document.querySelector('main h1') && document.body.textContent.includes('Alice')),
  },
  welcome: {
    path: () => '/',
    omit: Object.keys(SEED),
    ready: (t) => waitFor('Start here card', mainHeading, t.startHere),
  },
  openings: {
    path: () => '/openings',
    ready: () => waitFor('openings catalogue', () => document.querySelectorAll('main a[href^="/openings/"]').length > 3),
  },
  opening: {
    path: () => `/openings/${OPENING}`,
    ready: () => waitFor('opening sections', () => document.querySelector('main h1') && document.querySelectorAll('main h2').length >= 3),
  },
  study: {
    path: () => `/openings/${OPENING}/study`,
    ready: async (t) => {
      await waitFor('interactive study board', (label) => document.querySelector(`main [role="group"][aria-label="${label}"]`), t.board);
      // Two steps ahead: 1. e4 c6.
      for (let i = 0; i < 2; i++) await clickAt('Forward', ariaButton, [t.forward]);
      await waitFor('study on 1...c6', () => document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent.includes('1...c6'));
    },
  },
  trainSetup: {
    path: () => `/openings/${OPENING}/train`,
    ready: (t) => waitFor('Start training', (s) => [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === s), t.startTraining),
  },
  train: {
    path: () => `/openings/${OPENING}/train`,
    ready: async (t) => {
      await SCENES.trainSetup.ready(t);
      await call(selectVariation, ADVANCE);
      await clickAt('Start training', byText, ['button', t.startTraining, 'main']);
      await waitFor("the user's turn after 1.e4", trainTurn, t.opponentPlayed('1.e4'), t.board);
    },
  },
  queue: {
    path: () => '/openings/review',
    ready: (t) => waitFor('review two lines', (s) => [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === s), t.reviewLines(2)),
  },
  queueSession: {
    path: () => '/openings/review',
    ready: async (t) => {
      await SCENES.queue.ready(t);
      await clickAt('Review 2 lines', byText, ['button', t.reviewLines(2), 'main']);
      await waitFor('interactive queue session board', (label) => document.querySelector(`main [role="group"][aria-label="${label}"]`), t.board);
    },
  },
  queueEmpty: {
    path: () => '/openings/review',
    omit: ['zugzwang:openings:progress'],
    ready: (t) => waitFor('empty review queue', (s) => [...document.querySelectorAll('main :is(h1, h2, h3)')].some((h) => h.textContent.trim() === s), t.nothingDue),
  },
  tactics: {
    path: () => '/tactics',
    ready: async (t) => {
      await waitFor('tactics setup move (Qxg5)', tacticsLiveHas, 'Qxg5');
      await waitFor('interactive board', (label) => document.querySelector(`main [role="group"][aria-label="${label}"]`), t.board);
    },
  },
  setup: {
    path: () => '/play',
    ready: (t) => waitFor('Start game', (s) => [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === s), t.start),
  },
  play: {
    path: () => '/play',
    ready: async (t) => {
      await SCENES.setup.ready(t);
      await clickAt('colour White', byText, ['[role="radio"]', t.white, 'main']);
      await clickAt('Start game', byText, ['button', t.start, 'main']);
      await waitFor('interactive play board', (label) => document.querySelector(`main [role="group"][aria-label="${label}"]`), t.board);
    },
  },
  analysis: {
    path: () => '/analysis?pgn=1.%20e4%20e5',
    ready: () => waitFor('engine depth', () => document.querySelector('[data-testid="engine-depth"]')),
  },
  review: {
    path: () => `/review/game/${ALICE.id}?ply=6`,
    ready: () => waitFor('move class', () => document.querySelector('[data-testid="move-class"]')?.getClientRects().length > 0),
  },
  games: {
    path: () => '/review',
    ready: () => waitFor('Alice in the list', () => [...document.querySelectorAll('main td, main li, main a, main span, main p')].some((el) => el.textContent.includes('Alice') && el.getClientRects().length > 0)),
  },
  import: {
    path: () => '/review/import',
    ready: () => waitFor('import form', () => document.querySelector('main textarea')?.getClientRects().length > 0),
  },
  insights: {
    path: () => '/review/mistakes',
    ready: () => waitFor('blunder count', () => document.querySelector('[data-testid="class-count-blunder"]')?.getClientRects().length > 0),
  },
  drills: {
    path: () => '/review/train',
    ready: (t) => waitFor('interactive drill board', (label) => document.querySelector(`main [role="group"][aria-label="${label}"]`), t.board),
  },
  notFound: {
    path: () => '/nada-aqui',
    ready: (t) => waitFor('not-found heading', pageTitle, t.notFound),
  },
  openingNotFound: {
    path: () => '/openings/nao-existe',
    ready: (t) => waitFor('opening not-found heading', pageTitle, t.openingNotFound),
  },
};
/** Scenes whose PageHeader shows actions; `header actions inside header` fails there if it finds none. */
const HEADER_ACTIONS = new Set(['opening', 'queue', 'analysis', 'games', 'insights']);
/** Scenes whose page must have exactly one `h1`. */
const SINGLE_H1 = new Set(['today', 'welcome', 'notFound', 'openingNotFound']);

async function openScene(name, theme, locale, size, omit = SCENES[name].omit) {
  await viewport(size);
  await restore(theme, locale, omit);
  await navigate(SCENES[name].path());
  await fontsReady();
  await SCENES[name].ready(TEXT[locale]);
  await fontsReady();
  await settle();
}

/** The theme applied from the first frame, and again after a reload with the stored choice untouched. */
async function checkTheme(entry, theme) {
  const first = await call(() => ({ theme: document.documentElement.dataset.theme, firstPaint: window.__zzFirstPaintTheme ?? null }));
  check(entry, 'theme applied', theme, first.theme, first.theme === theme);
  check(entry, 'theme at first paint', theme, first.firstPaint, first.firstPaint === theme);
  await reload();
  await fontsReady();
  const after = await call(() => ({
    theme: document.documentElement.dataset.theme,
    firstPaint: window.__zzFirstPaintTheme ?? null,
    stored: localStorage.getItem('zugzwang:settings:theme'),
  }));
  check(entry, 'theme after reload', theme, after.theme, after.theme === theme && after.firstPaint === theme);
  check(entry, 'theme choice persisted', JSON.stringify(theme), after.stored, after.stored === JSON.stringify(theme));
}

// ------------------------------------------------------------------ contrast (decision 11)

/**
 * WCAG AA contrast of every visible text and `currentColor` icon outside the board. A text is an
 * element with a non-empty text node of its own; an icon is an `svg` painted with `currentColor`.
 * The board is the element named `board` (its accessible name: the live app has no
 * `data-testid="board"`, only the unit tests' stand-in does).
 * Skipped: disabled controls (`:disabled`, inside `[aria-disabled="true"]` or `[inert]`), the page
 * behind an open modal dialog (inert while it is open), boxes of 1px or less (`sr-only`),
 * `visibility: hidden` and an effective opacity of 0.
 * The ink is the computed colour (`fill` for SVG text) with its alpha times the opacity of the
 * element and its ancestors. The background composes each translucent `background-color` from the
 * element up to the first opaque one, an open dialog's own, or the `html` background over white;
 * a positioned element also gets the earlier absolutely positioned siblings under its centre.
 * A `background-image` on the way makes the case `unknown`: it is counted and listed with its text,
 * path and whether it sits in a `.tabs-underline` list (`checkContrast` fails on any other).
 * Required: 4.5 below 24px (below 18.66px at weight 700 or more), 3 above that and for icons.
 * `checked` counts every text and icon looked at: `texts` + `icons` (measured) + `unknown`.
 * `boardExcluded` counts those left out by the board rule; `scope` is `dialog` when a modal was open.
 * `sample` (a selector) also returns the measure of the matching elements, pass or fail.
 */
function measureContrast({ board, sample } = {}) {
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toGamma = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  const clamp = (c) => Math.min(1, Math.max(0, c));
  const num = (s, scale = 1) => (s === 'none' ? 0 : s.endsWith('%') ? (parseFloat(s) / 100) * scale : parseFloat(s));
  const fromOklab = (L, a, b) => {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ].map((c) => toGamma(clamp(c)) * 255);
  };
  /** A computed colour as [r, g, b, alpha], channels 0–255 and alpha 0–1; a canvas reads what the regex does not. */
  const parse = (value) => {
    const m = value.match(/^(rgba?|color|oklab|oklch)\((.*)\)$/);
    if (m) {
      const [head, slash] = m[2].replace(/,/g, ' ').split('/');
      const p = head.trim().split(/\s+/);
      if (m[1].startsWith('rgb')) return [num(p[0], 255), num(p[1], 255), num(p[2], 255), num(slash?.trim() ?? p[3] ?? '1')];
      const alpha = num(slash?.trim() ?? '1');
      if (m[1] === 'color' && p[0] === 'srgb') return [...p.slice(1, 4).map((c) => clamp(num(c)) * 255), alpha];
      if (m[1] === 'oklab') return [...fromOklab(num(p[0]), num(p[1], 0.4), num(p[2], 0.4)), alpha];
      if (m[1] === 'oklch') {
        const [c, h] = [num(p[1], 0.4), (num(p[2]) * Math.PI) / 180];
        return [...fromOklab(num(p[0]), c * Math.cos(h), c * Math.sin(h)), alpha];
      }
    }
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = value;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = ([r, g, b, a], back) => [r, g, b].map((c, i) => c * a + back[i] * (1 - a));
  const luminance = (rgb) => rgb.map((c) => toLinear(c / 255)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (x, y) => {
    const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p);
    return (hi + 0.05) / (lo + 0.05);
  };
  const hex = (rgb) => `#${rgb.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
  const ink = ([r, g, b, a]) => (a >= 1 ? hex([r, g, b]) : `${hex([r, g, b])} at ${Math.round(a * 100)}%`);

  const htmlBg = parse(getComputedStyle(document.documentElement).backgroundColor);
  const rootBack = over(htmlBg, [255, 255, 255]);
  const zIndex = (cs) => (cs.zIndex === 'auto' ? 0 : Number(cs.zIndex));
  /**
   * What paints under a positioned `node` at (x, y) from its own parent: the earlier absolutely
   * positioned siblings over that point, nearest first (the eval bar's fill under its label).
   */
  const fillsUnder = (node, cs, x, y) => {
    if (cs.position === 'static') return [];
    const fills = [];
    for (let s = node.previousElementSibling; s; s = s.previousElementSibling) {
      const scs = getComputedStyle(s);
      if (!['absolute', 'fixed'].includes(scs.position) || zIndex(scs) > zIndex(cs)) continue;
      const r = s.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) fills.push(scs);
    }
    return fills;
  };
  /** The opaque colour behind the point (x, y) of `el`, or null when a background image is on the way. */
  const background = (el, x, y) => {
    const layers = [];
    walk: for (let node = el; node; node = node.parentElement) {
      const cs = getComputedStyle(node);
      if (cs.display === 'contents') continue;
      for (const layer of [cs, ...fillsUnder(node, cs, x, y)]) {
        if (layer.backgroundImage !== 'none') return null;
        const c = parse(layer.backgroundColor);
        if (c[3] > 0) layers.push(c);
        if (c[3] >= 1) break walk;
      }
      if (node.matches('dialog[open]')) break;
    }
    let back = layers.at(-1)?.[3] >= 1 ? layers.pop().slice(0, 3) : rootBack;
    while (layers.length) back = over(layers.pop(), back);
    return back;
  };
  const clipping = (cs) => cs.overflow !== 'visible' || cs.clipPath !== 'none' || cs.clip !== 'auto';
  /** Effective opacity, or 0 when the element or an ancestor sits in a clipped box of 1px or less. */
  const opacityOf = (el) => {
    let opacity = 1;
    for (let node = el; node; node = node.parentElement) {
      const cs = getComputedStyle(node);
      opacity *= parseFloat(cs.opacity);
      if (cs.display === 'contents') continue;
      const r = node.getBoundingClientRect();
      if ((r.width <= 1 || r.height <= 1) && clipping(cs)) return 0;
    }
    return opacity;
  };
  const path = (el) => {
    const parts = [];
    for (let n = el; n && n !== document.body && parts.length < 5; n = n.parentElement) {
      const cls = (n.getAttribute('class') ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 3);
      parts.unshift(n.localName + (n.id ? `#${n.id}` : n.dataset?.testid ? `[data-testid="${n.dataset.testid}"]` : cls.length ? `.${cls.join('.')}` : ''));
    }
    return parts.join(' > ');
  };
  const iconName = (svg) => {
    const named = svg.closest('[aria-label], [title]');
    const label = named?.getAttribute('aria-label') ?? named?.getAttribute('title') ?? svg.closest('button, a, li, p')?.textContent;
    return `icon: ${(label ?? '').trim().replace(/\s+/g, ' ').slice(0, 50)}`;
  };
  const PAINT = '[fill="currentColor" i], [stroke="currentColor" i]';
  const SKIP = new Set(['script', 'style', 'noscript', 'template', 'title', 'desc', 'option', 'optgroup']);

  const boards = board ? [...document.querySelectorAll(`[aria-label="${board}"]`)] : [];
  const scope = document.querySelector('dialog:modal') ?? document.body;
  const result = { scope: scope === document.body ? 'page' : 'dialog', checked: 0, texts: 0, icons: 0, unknown: 0, unknowns: [], boardExcluded: 0, failures: [], samples: [] };
  for (const el of scope.querySelectorAll('*')) {
    if (SKIP.has(el.localName)) continue;
    const icon = el.localName === 'svg' && !el.parentElement.closest('svg') && (el.matches(PAINT) || Boolean(el.querySelector(PAINT)));
    const own = icon ? [] : [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && /\S/.test(n.textContent));
    if (!icon && own.length === 0) continue;
    if (boards.some((b) => b.contains(el))) {
      result.boardExcluded++;
      continue;
    }
    if (el.closest(':disabled, [aria-disabled="true"], [inert]')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible') continue;
    let box = el.getBoundingClientRect();
    if (!icon) {
      const range = document.createRange();
      const rects = own.flatMap((n) => {
        range.selectNodeContents(n);
        return [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      });
      if (rects.length === 0) continue;
      const [left, top] = [Math.min(...rects.map((r) => r.left)), Math.min(...rects.map((r) => r.top))];
      box = { left, top, width: Math.max(...rects.map((r) => r.right)) - left, height: Math.max(...rects.map((r) => r.bottom)) - top };
    }
    if (box.width <= 1 || box.height <= 1) continue;
    const opacity = opacityOf(el);
    if (opacity === 0) continue;
    result.checked++;
    const color = parse(el instanceof SVGElement && !icon ? cs.fill : cs.color);
    const back = background(el, box.left + box.width / 2, box.top + box.height / 2);
    const text = icon ? iconName(el) : own.map((n) => n.textContent).join(' ').trim().replace(/\s+/g, ' ').slice(0, 60);
    if (!back) {
      result.unknown++;
      // The tab lists' edge shadows are the one known background image under text.
      result.unknowns.push({ text, path: path(el), tabs: Boolean(el.closest('.tabs-underline')) });
      continue;
    }
    result[icon ? 'icons' : 'texts']++;
    const size = parseFloat(cs.fontSize);
    const large = size >= 24 || (size >= 18.66 && parseFloat(cs.fontWeight) >= 700);
    const required = icon || large ? 3 : 4.5;
    const fg = [...color.slice(0, 3), color[3] * opacity];
    const value = ratio(over(fg, back), back);
    // A ratio that is not a number compares false to anything: it fails, and is reported as text (JSON has no NaN).
    const measured = Number.isFinite(value);
    const measure = { text, path: path(el), ratio: measured ? Math.floor(value * 100) / 100 : String(value), required, fg: ink(fg), bg: hex(back) };
    if (!measured || value < required) result.failures.push(measure);
    if (sample && el.matches(sample)) result.samples.push(measure);
  }
  return result;
}

/** Matrix scenes that show a board (the insights page shows its drill's): only there may the board rule leave texts or icons out. */
const BOARD_SCENES = new Set(['tactics', 'setup', 'play', 'analysis', 'review', 'drills', 'study', 'train', 'queueSession', 'insights']);

/**
 * The `contrast` check of one capture, and the checks that it did not pass by measuring nothing:
 * at least one text measured, every `unknown` inside a `.tabs-underline` list, the board rule
 * excluding nothing unless the capture has a board (`board`), and the measure scoped to a modal
 * dialog only when the capture opened one (`dialog`). Counts, unknowns and the board exclusions go
 * to `entry.data.contrast`, with the measures of the elements matching `sample` (a selector).
 */
async function checkContrast(entry, { board = true, dialog = false, sample } = {}) {
  const c = await call(measureContrast, { board: TEXT[entry.context.locale ?? 'pt-BR'].board, sample });
  entry.data.contrast = { scope: c.scope, checked: c.checked, texts: c.texts, icons: c.icons, unknown: c.unknown, boardExcluded: c.boardExcluded, unknowns: c.unknowns, ...(sample && { samples: c.samples }) };
  const unexplained = c.unknowns.filter((u) => !u.tabs);
  check(entry, 'contrast: texts measured', '> 0', c.texts, c.texts > 0);
  check(entry, 'contrast: every unknown inside a tab list', [], unexplained, unexplained.length === 0);
  if (!board) check(entry, 'contrast: nothing left out as board', 0, c.boardExcluded, c.boardExcluded === 0);
  check(entry, 'contrast: measured scope', dialog ? 'dialog' : 'page', c.scope, c.scope === (dialog ? 'dialog' : 'page'));
  return check(entry, 'contrast', 'every text >= 4.5 (large >= 3), every icon >= 3', c.failures, c.failures.length === 0);
}

/**
 * Before the first scene: a grey text on a half-white layer over black (composed background
 * rgb(128, 128, 128), 1.13:1 by hand) and black on white (21:1) must measure within 0.05.
 * A miss aborts the round.
 */
async function calibrateContrast() {
  const entry = newEntry(report.captures, { step: 'phase', scene: 'contrast calibration' });
  await Promise.all([cdp.once('Page.loadEventFired'), cdp.send('Page.navigate', { url: 'about:blank' })]);
  await call(() => {
    const add = (html) => {
      const el = document.createElement('div');
      el.innerHTML = html;
      el.dataset.zzCalibration = '';
      document.body.append(el);
    };
    add('<div style="background:#000;padding:8px"><div style="background:rgba(255,255,255,0.5);padding:8px"><span data-zz-sample="grey" style="color:rgb(119,119,119);font-size:16px">grey</span></div></div>');
    add('<div style="background:#fff;padding:8px"><span data-zz-sample="black" style="color:#000;font-size:16px">black</span></div>');
  });
  const { samples } = await call(measureContrast, { sample: '[data-zz-sample]' });
  await call(() => document.querySelectorAll('[data-zz-calibration]').forEach((el) => el.remove()));
  const expected = { grey: 1.13, black: 21 };
  const observed = Object.fromEntries(samples.map((s) => [s.text, s.ratio]));
  entry.data.samples = samples;
  const pass = Object.entries(expected).every(([k, v]) => observed[k] !== undefined && Math.abs(observed[k] - v) <= 0.05);
  if (!check(entry, 'contrast calibration', expected, observed, pass)) throw new Error(`contrast calibration failed: ${JSON.stringify(observed)}`);
}

function checkLayout(entry, m, scene, [width]) {
  entry.data.measures = m;
  check(entry, 'no horizontal overflow', `scrollWidth <= ${m.overflowX.clientWidth}`, m.overflowX.scrollWidth, m.overflowX.scrollWidth <= m.overflowX.clientWidth);
  check(entry, 'labels whole', [], m.cutLabels, m.cutLabels.length === 0);
  if (width >= 1024) {
    check(entry, 'rail present', 'aside visible', Boolean(m.rail), Boolean(m.rail));
    if (m.rail) {
      check(entry, 'rail does not scroll', `scrollHeight <= ${m.rail.clientHeight}`, m.rail.scrollHeight, m.rail.scrollHeight <= m.rail.clientHeight);
      check(entry, 'rail controls do not overlap', [], m.rail.overlaps, m.rail.overlaps.length === 0);
    }
  }
  if (m.coordinates) {
    check(entry, 'coordinates in the opposite square colour', 'all', m.coordinates.wrong, m.coordinates.count > 0 && m.coordinates.wrong.length === 0);
  }
  if (WORKSPACES.has(scene)) {
    const ws = m.workspace;
    check(entry, 'workspace measured', 'workspace', Boolean(ws), Boolean(ws));
    if (!ws) return;
    if (width >= 1024) {
      check(entry, 'desktop grid', true, ws.desktop, ws.desktop);
      check(entry, 'panel 24px from the board column', 24, ws.gap, Math.abs(ws.gap - 24) <= 0.5);
    }
    if (WITH_ACTIONS.has(scene) && width >= (ACTIONS_FROM[scene] ?? 0)) check(entry, 'actions present', 'actions row', Boolean(ws.actions), Boolean(ws.actions));
    if (ws.actions) {
      check(entry, 'actions outside the scrolling body', 'not in a scroller or tab panel', ws.actions, !ws.actions.inScroller && !ws.actions.inTabpanel);
    }
    if (scene === 'analysis') {
      check(entry, 'evaluation bar left of the board', 'bar.right <= board.left', { bar: ws.evalBar, board: ws.board }, ws.evalBar && ws.board && ws.evalBar.right <= ws.board.left + 0.5);
    }
  }
}

/** Today's headings and where its Start training link ends, measured at the top of the page. */
function measureToday(t) {
  const start = [...document.querySelectorAll('main a')].find((a) => a.textContent.trim() === t.todayStart);
  return {
    trainingCard: [...document.querySelectorAll('main h2')].some((h) => h.textContent.trim() === t.todayTraining),
    startBottom: start ? start.getBoundingClientRect().bottom : null,
    innerHeight,
  };
}

/** Today on a phone: each Stat's top and label widths, and the width left for the players in the first recent game. */
function measureTodayPhone(t) {
  const stats = t.statLabels.map((label) => {
    const el = [...document.querySelectorAll('main span')].find((s) => s.textContent.trim() === label);
    const card = el?.closest('.rounded-card');
    if (!el || !card) return { label, missing: true };
    // The label is a flex item: its own box and its row both have to hold the text.
    const row = el.parentElement;
    return {
      label,
      top: +card.getBoundingClientRect().top.toFixed(1),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      rowScrollWidth: row.scrollWidth,
      rowClientWidth: row.clientWidth,
    };
  });
  const recent = [...document.querySelectorAll('main h2')].find((h) => h.textContent.trim() === t.recentGames)?.closest('section');
  const players = recent?.querySelector('li a span.truncate');
  return { stats, playersWidth: players ? +players.getBoundingClientRect().width.toFixed(1) : null };
}

function checkTodayPhone(entry, phone) {
  entry.data.todayPhone = phone;
  const found = phone.stats.every((s) => !s.missing);
  const tops = phone.stats.map((s) => s.top);
  check(entry, 'three stats on one row', 'same top', tops, found && tops.every((top) => Math.abs(top - tops[0]) <= 0.5));
  for (const s of phone.stats) {
    check(
      entry,
      `stat label ${s.label} whole`,
      'scrollWidth <= clientWidth',
      s.missing ? 'missing' : { label: [s.scrollWidth, s.clientWidth], row: [s.rowScrollWidth, s.rowClientWidth] },
      !s.missing && s.scrollWidth <= s.clientWidth && s.rowScrollWidth <= s.rowClientWidth,
    );
  }
  check(entry, 'players of the first recent game at least 150px wide', '>= 150', phone.playersWidth, phone.playersWidth !== null && phone.playersWidth >= 150);
}

/**
 * The page's headings in document order, `sr-only` ones and those in hidden tab panels included, as
 * `src/test/headings.ts` collects them (the document outline, which holds because each tab panel starts
 * with its own `h2`); and the boxes of the PageHeader and of each of its actions.
 */
function measureOutline() {
  const headings = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => ({
    level: Number(h.tagName[1]),
    text: h.textContent.trim().replace(/\s+/g, ' ').slice(0, 60),
  }));
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: +r.left.toFixed(1), top: +r.top.toFixed(1), right: +r.right.toFixed(1), bottom: +r.bottom.toFixed(1) };
  };
  // PageHeader: the h1 sits in the title block, and the block's only sibling holds the actions.
  const h1 = document.querySelector('main h1');
  const header = h1?.parentElement?.parentElement;
  let actions = null;
  if (header && header.children.length === 2 && header.firstElementChild === h1.parentElement) {
    actions = {
      header: box(header),
      items: [...header.lastElementChild.querySelectorAll('a, button')]
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => ({ label: (el.getAttribute('aria-label') || el.textContent.trim()).slice(0, 50), ...box(el) })),
    };
  }
  return { headings, actions };
}

/** The `expectHeadingOrder` rule and the PageHeader's actions inside its box, on every capture. */
function checkOutline(entry, scene, { headings, actions }) {
  const sequence = headings.map((h) => `h${h.level} ${h.text}`);
  const inOrder = headings.length > 0 && headings[0].level === 1 && headings.every((h, i) => i === 0 || h.level <= headings[i - 1].level + 1);
  check(entry, 'headings in order', 'starts at h1, never skips a level', sequence, inOrder);
  const outside = (actions?.items ?? []).filter(
    (a) => a.left < actions.header.left - 0.5 || a.right > actions.header.right + 0.5 || a.top < actions.header.top - 0.5 || a.bottom > actions.header.bottom + 0.5,
  );
  const found = actions?.items.length ?? 0;
  entry.data.headerActions = found;
  // On a page whose header shows actions, finding none means the lookup broke, not that all is well.
  const expected = HEADER_ACTIONS.has(scene);
  check(entry, 'header actions inside header', expected ? { outside: [], found: '>= 1' } : [], expected ? { outside, found } : outside, outside.length === 0 && (!expected || found > 0));
}

/** Whether any element's own text contains `text`. */
function hasText(text) {
  return [...document.querySelectorAll('body *')].some((el) =>
    [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.includes(text)),
  );
}

/** The checks of Today, the first visit and the not-found pages, with the copy of `locale`. */
async function checkPage(entry, scene, [width, height], locale) {
  const t = TEXT[locale];
  if (SINGLE_H1.has(scene)) {
    const h1s = await call(() => document.querySelectorAll('h1').length);
    check(entry, 'a single h1', 1, h1s, h1s === 1);
  }
  if (scene === 'welcome') {
    const training = await call(hasText, t.todayTraining);
    check(entry, `no ${t.todayTraining} on a first visit`, false, training, !training);
  }
  if (scene !== 'today') return;
  if (width === MOBILE[0]) checkTodayPhone(entry, await call(measureTodayPhone, t));
  const today = await call(measureToday, t);
  entry.data.today = today;
  check(entry, `card ${t.todayTraining}`, true, today.trainingCard, today.trainingCard);
  if (width === MOBILE[0] && height === MOBILE[1]) {
    check(entry, `${t.todayStart} within the first screen`, `bottom <= ${today.innerHeight}`, today.startBottom, today.startBottom !== null && today.startBottom <= today.innerHeight);
  }
}

/** Today at 390×844 in English, in both themes: the page's checks with the English copy. */
async function todayPhoneEn() {
  for (const theme of THEMES) {
    const file = `${theme}-today-en-390.png`;
    const entry = newEntry(report.captures, { step: 'phase', scene: 'today phone (en)', theme, locale: 'en', size: MOBILE.join('x'), file });
    await openScene('today', theme, 'en', MOBILE);
    await screenshot(file);
    entry.data.file = join(outDir, file);
    await checkPage(entry, 'today', MOBILE, 'en');
  }
}

async function captureMatrix() {
  for (const theme of THEMES) {
    for (const scene of Object.keys(SCENES)) {
      for (const size of SIZES) {
        const file = `${theme}-${scene}-${size[0]}.png`;
        const entry = newEntry(report.captures, { step: 8, scene, theme, locale: 'pt-BR', size: size.join('x'), file });
        try {
          await openScene(scene, theme, 'pt-BR', size);
          // A phone fits the session's board and feedback line without scrolling, as in the trainer and the drills.
          if (scene === 'queueSession' && size[0] === MOBILE[0]) {
            const geo = await call(mobileGeometry, DRILL_VERDICT, TEXT['pt-BR'].board);
            entry.data.fit = geo;
            checkMobileFit(entry, geo);
          }
          // Pressing a control may have scrolled the page; every capture starts at the top.
          entry.data.scrollYBeforeCapture = await call(() => scrollY);
          await call(() => window.scrollTo(0, 0));
          await settle(100);
          await screenshot(file);
          entry.data.file = join(outDir, file);
          const m = await call(measurePage, { workspace: WORKSPACES.has(scene), boardLabel: TEXT['pt-BR'].board });
          checkLayout(entry, m, scene, size);
          checkOutline(entry, scene, await call(measureOutline));
          await checkPage(entry, scene, size, 'pt-BR');
          await checkContrast(entry, { board: BOARD_SCENES.has(scene) });
          await checkTheme(entry, theme);
        } catch (error) {
          check(entry, 'scene captured', file, String(error.message ?? error), false);
        }
        console.log(`${file}: ${entry.checks.filter((c) => !c.pass).length} failing checks`);
      }
    }
    await captureWrong(theme);
    await captureDrillWrong(theme);
    await captureTrainWrong(theme);
  }
}

/** The last arrow drawn on the board named `label`, as squares under its two ends. */
function arrowSquares(label) {
  const host = document.querySelector(`main [aria-label="${label}"]`);
  // react-chessboard draws each arrow as `<path d="Mx,y Lx,y">` with an arrowhead marker.
  const path = [...(host?.querySelectorAll('svg path[marker-end]') ?? [])].at(-1);
  const ends = path?.getAttribute('d').match(/M\s*([\d.]+)[ ,]([\d.]+)\s*L\s*([\d.]+)[ ,]([\d.]+)/);
  if (!ends) return null;
  const owner = path.ownerSVGElement;
  const svg = owner.getBoundingClientRect();
  const vb = owner.viewBox.baseVal;
  const sx = vb && vb.width ? svg.width / vb.width : 1;
  const sy = vb && vb.height ? svg.height / vb.height : 1;
  const at = (x, y) => {
    const px = svg.left + x * sx;
    const py = svg.top + y * sy;
    return [...host.querySelectorAll('[data-square]')].find((s) => {
      const r = s.getBoundingClientRect();
      return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
    })?.dataset.square;
  };
  const [x1, y1, x2, y2] = ends.slice(1).map(Number);
  return { from: at(x1, y1), to: at(x2, y2), stroke: path.getAttribute('stroke') };
}

/** Wrong move a2–a3 at 390×844: verdict, board and turn visible together without scrolling, then f3–f7 accepted. */
async function wrongFlow(entry, theme, file) {
  const t = TEXT['pt-BR'];
  await openScene('tactics', theme, 'pt-BR', MOBILE);
  await clickSquare('a2', { scroll: false });
  await clickSquare('a3', { scroll: false });
  await waitFor('wrong verdict with a3', (wrong) => {
    const fb = document.querySelector('[data-testid="puzzle-feedback"]');
    return fb && fb.textContent.includes('a3') && fb.textContent.includes(wrong);
  }, t.wrong);
  if (file) await screenshot(file);
  const geo = await call((boardLabel) => {
    const header = document.querySelector('header');
    const nav = [...document.querySelectorAll('nav')].find((n) => getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0);
    const board = document.querySelector(`main [aria-label="${boardLabel}"]`);
    const fb = document.querySelector('[data-testid="puzzle-feedback"]');
    const title = fb.querySelector('p, h2, h3, strong') ?? fb;
    const range = document.createRange();
    range.selectNodeContents(title);
    const first = range.getClientRects()[0];
    return {
      scrollY,
      headerBottom: header.getBoundingClientRect().bottom,
      boardTop: board.getBoundingClientRect().top,
      verdictFirstLineBottom: first?.bottom ?? null,
      verdictText: fb.textContent.trim().replace(/\s+/g, ' '),
      bottomNavTop: nav?.getBoundingClientRect().top ?? null,
    };
  }, t.board);
  entry.data.wrong = geo;
  check(entry, 'no scroll before the capture', 0, geo.scrollY, geo.scrollY === 0);
  check(entry, 'board below the mobile header', `>= ${geo.headerBottom}`, geo.boardTop, geo.boardTop >= geo.headerBottom);
  check(entry, 'first verdict line above the bottom tabs', `<= ${geo.bottomNavTop}`, geo.verdictFirstLineBottom, geo.verdictFirstLineBottom !== null && geo.bottomNavTop !== null && geo.verdictFirstLineBottom <= geo.bottomNavTop);
  const arrow = await call(arrowSquares, t.board);
  check(entry, 'arrow marks a2–a3', 'a2→a3', arrow, arrow?.from === 'a2' && arrow?.to === 'a3');
  await checkContrast(entry);
  await clickSquare('f3', { scroll: false });
  await clickSquare('f7', { scroll: false });
  const accepted = await waitFor('f3–f7 accepted and Kd8', tacticsLiveHas, 'Kd8').catch((e) => String(e.message));
  check(entry, 'f3–f7 accepted without an intermediate button', 'live text with Kd8', accepted === true ? 'Kd8' : accepted, accepted === true);
}

async function captureWrong(theme) {
  const file = `${theme}-wrong-390.png`;
  const entry = newEntry(report.captures, { step: 8, scene: 'wrong', theme, locale: 'pt-BR', size: '390x844', file });
  try {
    await wrongFlow(entry, theme, file);
    entry.data.file = join(outDir, file);
  } catch (error) {
    check(entry, 'scene captured', file, String(error.message ?? error), false);
  }
  const reduced = newEntry(report.captures, { step: 8, scene: 'wrong (reduced motion)', theme, locale: 'pt-BR', size: '390x844' });
  try {
    await reducedMotion(true);
    await wrongFlow(reduced, theme, null);
  } catch (error) {
    check(reduced, 'reduced-motion run', 'completes', String(error.message ?? error), false);
  } finally {
    await reducedMotion(false);
  }
  console.log(`${file}: ${entry.checks.filter((c) => !c.pass).length + reduced.checks.filter((c) => !c.pass).length} failing checks`);
}

/** The mobile header, the fixed bottom tabs, the board and the first line of a verdict, at the current scroll. */
function mobileGeometry(verdictSelector, boardLabel) {
  const header = document.querySelector('header');
  const nav = [...document.querySelectorAll('nav')].find((n) => getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0);
  const board = document.querySelector(`main [aria-label="${boardLabel}"]`);
  const verdict = document.querySelector(verdictSelector);
  const range = document.createRange();
  if (verdict) range.selectNodeContents(verdict);
  const first = verdict ? [...range.getClientRects()].find((r) => r.height > 0) : null;
  return {
    scrollY,
    headerBottom: header?.getBoundingClientRect().bottom ?? null,
    boardTop: board?.getBoundingClientRect().top ?? null,
    boardBottom: board?.getBoundingClientRect().bottom ?? null,
    verdictFirstLineBottom: first?.bottom ?? null,
    verdictText: verdict?.textContent.trim().replace(/\s+/g, ' ') ?? null,
    bottomNavTop: nav?.getBoundingClientRect().top ?? null,
  };
}

/** The drill's verdict title: the first child of the FeedbackBox after the live region. */
const DRILL_VERDICT = 'main [aria-live="polite"][aria-atomic="true"] + * span.tabular-nums';

function checkMobileFit(entry, geo) {
  check(entry, 'no scroll before the capture', 0, geo.scrollY, geo.scrollY === 0);
  check(entry, 'board below the mobile header', `>= ${geo.headerBottom}`, geo.boardTop, geo.boardTop !== null && geo.boardTop >= geo.headerBottom);
  check(entry, 'first verdict line above the bottom tabs', `<= ${geo.bottomNavTop}`, geo.verdictFirstLineBottom, geo.verdictFirstLineBottom !== null && geo.bottomNavTop !== null && geo.verdictFirstLineBottom <= geo.bottomNavTop);
}

/** Pieces on the board as `square:piece`, for comparing positions. */
const boardPosition = () => [...document.querySelectorAll('main [data-square]')].map((sq) => `${sq.dataset.square}:${sq.querySelector('[data-piece]')?.dataset.piece ?? ''}`).join(',');

/**
 * Records, once, whether hint, solution and skip are enabled at the moment the live region first
 * shows `text`: the engine check can be over before a poll would see it.
 */
function watchDrillButtons(text, labels) {
  window.__zzChecking = null;
  const live = document.querySelector('main [aria-live="polite"]');
  const observer = new MutationObserver(() => {
    if (window.__zzChecking || !live.textContent.includes(text)) return;
    window.__zzChecking = labels.map((label) => {
      const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.trim() === label && x.getClientRects().length > 0);
      return { label, present: Boolean(b), disabled: b ? b.disabled : null };
    });
    observer.disconnect();
  });
  observer.observe(live, { childList: true, subtree: true, characterData: true });
}

/**
 * The seed's drill (3... Nf6, best g7–g6) at 390×844: a7–a6 goes to the engine and is rejected,
 * the board goes back with the attempt marked, and g7–g6 is accepted without another button.
 */
async function drillWrongFlow(entry, theme, file) {
  const t = TEXT['pt-BR'];
  await openScene('drills', theme, 'pt-BR', MOBILE);
  const start = await call(boardPosition);
  await call(watchDrillButtons, t.checking('a6'), t.drillActions);
  await clickSquare('a7', { scroll: false });
  await clickSquare('a6', { scroll: false });
  await waitFor('a6 rejected', (text) => document.querySelector('main [aria-live="polite"]')?.textContent.includes(text), t.notBest('a6'));
  await settle(250);
  if (file) await screenshot(file);
  const geo = await call(mobileGeometry, DRILL_VERDICT, TEXT['pt-BR'].board);
  entry.data.drillWrong = geo;
  checkMobileFit(entry, geo);
  const state = await liveState();
  const texts = liveTexts(state);
  const checkingAt = texts.findIndex((x) => x.includes(t.checking('a6')));
  const wrongAt = texts.findIndex((x) => x.includes(t.notBest('a6')));
  entry.data.liveTexts = texts;
  check(entry, 'live region reads the check before the rejection', `"${t.checking('a6')}" before "${t.notBest('a6')}"`, { checkingAt, wrongAt }, checkingAt >= 0 && wrongAt > checkingAt);
  const buttons = await call(() => window.__zzChecking);
  entry.data.checkingButtons = buttons;
  const [hint, reveal, skip] = buttons ?? [];
  check(entry, 'while checking: Dica and Ver solução disabled, Pular enabled', 'disabled, disabled, enabled', buttons, hint?.disabled === true && reveal?.disabled === true && skip?.disabled === false);
  const arrow = await call(arrowSquares, t.board);
  check(entry, 'arrow marks a7–a6', 'a7→a6', arrow, arrow?.from === 'a7' && arrow?.to === 'a6');
  const back = await call(boardPosition);
  check(entry, 'the board is back on the puzzle', 'starting position', back === start ? 'same' : back, back === start);
  await checkContrast(entry);
  await clickSquare('g7', { scroll: false });
  await clickSquare('g6', { scroll: false });
  const accepted = await waitFor('g7–g6 accepted', (text) => document.querySelector('main [aria-live="polite"]')?.textContent.includes(text), t.drillBest('g6')).catch((e) => String(e.message));
  check(entry, 'g7–g6 accepted without another button', t.drillBest('g6'), accepted === true ? t.drillBest('g6') : accepted, accepted === true);
}

async function captureDrillWrong(theme) {
  const file = `${theme}-drill-wrong-390.png`;
  const entry = newEntry(report.captures, { step: 8, scene: 'drill-wrong', theme, locale: 'pt-BR', size: '390x844', file });
  try {
    await drillWrongFlow(entry, theme, file);
    entry.data.file = join(outDir, file);
  } catch (error) {
    check(entry, 'scene captured', file, String(error.message ?? error), false);
  }
  const reduced = newEntry(report.captures, { step: 8, scene: 'drill-wrong (reduced motion)', theme, locale: 'pt-BR', size: '390x844' });
  try {
    await reducedMotion(true);
    await drillWrongFlow(reduced, theme, null);
  } catch (error) {
    check(reduced, 'reduced-motion run', 'completes', String(error.message ?? error), false);
  } finally {
    await reducedMotion(false);
  }
  console.log(`${file}: ${entry.checks.filter((c) => !c.pass).length + reduced.checks.filter((c) => !c.pass).length} failing checks`);
}

// ------------------------------------------------------------------ games area: phase 3A checks

/** At 390×844, with and without a filter: the drill board and its verdict line fit without scrolling. */
async function drillsPhone() {
  for (const [name, path] of [['drills', '/review/train'], ['drills with a filter', `/review/train?motif=${DRILL_MOTIF}`]]) {
    const entry = newEntry(report.captures, { step: 'phase', scene: name, theme: 'light', locale: 'pt-BR', size: MOBILE.join('x') });
    await viewport(MOBILE);
    await restore('light', 'pt-BR');
    await navigate(path);
    await fontsReady();
    await SCENES.drills.ready(TEXT['pt-BR']);
    await settle();
    const geo = await call(mobileGeometry, DRILL_VERDICT, TEXT['pt-BR'].board);
    entry.data = { path, ...geo };
    checkMobileFit(entry, geo);
  }
}

/** The review at 390×844 on ply 6: no scroll and the first line of the move class above the bottom tabs. */
async function reviewPhone() {
  const entry = newEntry(report.captures, { step: 'phase', scene: 'review', theme: 'light', locale: 'pt-BR', size: MOBILE.join('x') });
  await openScene('review', 'light', 'pt-BR', MOBILE);
  const geo = await call(mobileGeometry, '[data-testid="move-class"]', TEXT['pt-BR'].board);
  entry.data = geo;
  checkMobileFit(entry, geo);
}

/** Board, whole verdict and controls of the review, relative to the window. */
function reviewFrame(nextLabel, stripLabel) {
  const live = document.querySelector('main [aria-live="polite"][aria-atomic="true"]');
  const verdict = live?.nextElementSibling;
  const controls = verdict?.nextElementSibling;
  const board = document.querySelector('main [role="img"]');
  const next = [...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label') === nextLabel);
  const strip = document.querySelector(`main section[aria-label="${stripLabel}"]`);
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), height: +r.height.toFixed(1), inside: r.top >= 0 && r.bottom <= innerHeight + 0.5 };
  };
  return {
    scrollY,
    innerHeight,
    board: box(board),
    boardSide: board ? Math.round(board.getBoundingClientRect().width) : null,
    verdict: box(verdict),
    controls: box(controls),
    nextTop: next ? +next.getBoundingClientRect().top.toFixed(1) : null,
    nextDisabled: next?.disabled ?? null,
    strip: box(strip),
  };
}

/**
 * The review at 1024×768 and 1440×900 from the start: board, whole verdict and controls inside the
 * window, and the Next button still within 1px from move 0 to 7. Then the same frame while a
 * game without a saved review is being analysed.
 */
async function reviewFit() {
  const t = TEXT['pt-BR'];
  const analysisKey = `zugzwang:review:analysis:${ALICE.id}`;
  for (const size of [[1024, 768], DESKTOP]) {
    const entry = newEntry(report.captures, { step: 'phase', scene: 'review steps', theme: 'light', locale: 'pt-BR', size: size.join('x') });
    await viewport(size);
    await restore('light', 'pt-BR');
    await navigate(`/review/game/${ALICE.id}`);
    await fontsReady();
    await waitFor('review board', (label) => document.querySelector(`main [role="img"][aria-label="${label}"]`), t.board);
    await settle();
    const frames = [];
    for (let ply = 0; ply <= 7; ply++) {
      const frame = await call(reviewFrame, t.navNext, t.analysisStrip);
      frames.push({ ply, ...frame });
      if (ply < 7) {
        await clickAt('Next move', (label) => [...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label') === label), [t.navNext], { scroll: false });
        await settle(250);
      }
    }
    entry.data = { frames };
    const outside = frames.filter((f) => f.scrollY !== 0 || !f.board?.inside || !f.verdict?.inside || !f.controls?.inside);
    check(entry, 'board, whole verdict and controls inside the window', 'every move from 0 to 7', outside.map((f) => ({ ply: f.ply, scrollY: f.scrollY, board: f.board, verdict: f.verdict, controls: f.controls })), outside.length === 0);
    const tops = frames.map((f) => f.nextTop).filter((v) => v !== null);
    const spread = tops.length === frames.length ? Math.max(...tops) - Math.min(...tops) : null;
    check(entry, 'Next button top varies at most 1px', '<= 1', spread, spread !== null && spread <= 1);

    // A game without its saved analysis starts the engine: the strip takes its line above the board.
    const running = newEntry(report.captures, { step: 'phase', scene: 'review while analysing', theme: 'light', locale: 'pt-BR', size: size.join('x') });
    await restore('light', 'pt-BR', [analysisKey, 'zugzwang:review:index']);
    await navigate(`/review/game/${ALICE.id}?ply=6`);
    await fontsReady();
    await waitFor('engine running', () => [...document.querySelectorAll('main [role="progressbar"]')].some((p) => p.getClientRects().length > 0));
    await settle(150);
    const during = await call(reviewFrame, t.navNext, t.analysisStrip);
    await waitFor('analysis done', () => !document.querySelector('main [role="progressbar"]')).catch(() => null);
    await settle(250);
    const after = await call(reviewFrame, t.navNext, t.analysisStrip);
    running.data = { during, after };
    check(running, 'strip one 44px line while running and when done', '44, 44', [during.strip?.height, after.strip?.height], during.strip?.height === 44 && after.strip?.height === 44);
    check(running, 'board stays put when the analysis ends', during.board?.top, after.board?.top, during.board && after.board && Math.abs(during.board.top - after.board.top) <= 1);
    check(running, 'board, whole verdict and controls inside the window while analysing', 'inside', { board: during.board, verdict: during.verdict, controls: during.controls }, during.scrollY === 0 && during.board?.inside && during.verdict?.inside && during.controls?.inside);
  }
}

/** At 390×844 the games tabs scroll sideways, the active one whole, the list at the same height on all four routes. */
async function gamesTabs() {
  const t = TEXT['pt-BR'];
  const entry = newEntry(report.captures, { step: 'phase', scene: 'games tabs', theme: 'light', locale: 'pt-BR', size: MOBILE.join('x') });
  await viewport(MOBILE);
  await restore('light', 'pt-BR');
  const routes = [];
  for (const path of GAMES_ROUTES) {
    await navigate(path);
    await fontsReady();
    await waitFor('games tabs', (label) => document.querySelector(`main nav[aria-label="${label}"]`), t.gamesNav);
    await settle(250);
    routes.push({
      path,
      ...(await call((label) => {
        const nav = document.querySelector(`main nav[aria-label="${label}"]`);
        const active = nav.querySelector('[aria-current="page"]');
        const n = nav.getBoundingClientRect();
        const a = active?.getBoundingClientRect();
        return {
          active: active?.textContent.trim() ?? null,
          whole: Boolean(a) && a.left >= n.left - 0.5 && a.right <= n.right + 0.5,
          scrollWidth: nav.scrollWidth,
          clientWidth: nav.clientWidth,
          navTop: +(n.top + scrollY).toFixed(1),
        };
      }, t.gamesNav)),
    });
  }
  entry.data = { routes };
  check(entry, 'active tab whole inside the list', 'all four', routes.filter((r) => !r.whole), routes.every((r) => r.whole) && routes.map((r) => r.active).join() === t.gamesTabs.join());
  check(entry, 'the list scrolls sideways', 'scrollWidth > clientWidth', routes.map((r) => [r.scrollWidth, r.clientWidth]), routes.every((r) => r.scrollWidth > r.clientWidth));
  check(entry, 'navigation top equal on the four routes', routes[0].navTop, routes.map((r) => r.navTop), routes.every((r) => Math.abs(r.navTop - routes[0].navTop) <= 0.5));
}

/**
 * Review: ArrowRight on the Lance tab opens Lances and keeps the move; on the body it steps one
 * move. Games: Enter on a tab keeps the focus on it; deleting a game from the keyboard hands the
 * focus to the list.
 */
async function keyboardGames(locale) {
  const t = TEXT[locale];
  const review = newEntry(report.keyboard, { step: 'phase', part: 'review keys', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('review', 'light', locale, DESKTOP);
  const liveText = () => document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent ?? '';
  const live0 = await call(liveText);
  const position0 = await call(boardPosition);
  await call((label) => [...document.querySelectorAll('main [role="tab"]')].find((x) => x.textContent.trim() === label).focus(), t.reviewTabs[0]);
  const onTab = await press('ArrowRight');
  await settle(200);
  const tabState = await call(() => ({ selected: document.querySelector('main [role="tab"][aria-selected="true"]')?.textContent.trim() ?? null }));
  const position1 = await call(boardPosition);
  check(review, 'ArrowRight on the Lance tab opens Lances', t.reviewTabs[1], { focus: onTab.name, selected: tabState.selected }, onTab.role === 'tab' && onTab.name === t.reviewTabs[1] && tabState.selected === t.reviewTabs[1]);
  check(review, 'the move stays', 'same position and live text', { samePosition: position1 === position0, live: await call(liveText) }, position1 === position0 && (await call(liveText)) === live0);
  await call(() => document.activeElement?.blur());
  const onBody = await press('ArrowRight');
  await settle(250);
  const live2 = await call(liveText);
  const position2 = await call(boardPosition);
  review.data = { live0, onTab: focusStop(onTab), onBody: focusStop(onBody), live2 };
  check(review, 'ArrowRight on the body steps one move (to 4. Qxf7#)', 'Qxf7#', live2, position2 !== position0 && live2.includes('Qxf7#'));

  const games = newEntry(report.keyboard, { step: 'phase', part: 'games keys', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('games', 'light', locale, DESKTOP);
  await call((label, tab) => [...document.querySelectorAll(`main nav[aria-label="${label}"] a`)].find((a) => a.textContent.trim() === tab).focus(), t.gamesNav, t.gamesTabs[1]);
  const enter = await press('Enter');
  await waitFor('import route', () => location.pathname === '/review/import');
  await settle(250);
  const afterEnter = await focusInfo();
  games.data.tab = { enter: focusStop(enter), after: focusStop(afterEnter) };
  check(games, 'Enter on a tab keeps the focus on it', t.gamesTabs[1], afterEnter.name, afterEnter.tag === 'a' && afterEnter.name === t.gamesTabs[1]);

  await openScene('games', 'light', locale, DESKTOP);
  const before = await call(() => JSON.parse(localStorage.getItem('zugzwang:games')).length);
  await call((label) => [...document.querySelectorAll('main button')].find((b) => b.getAttribute('aria-label') === label && b.getClientRects().length > 0).focus(), t.deleteGame);
  await press('Enter');
  await waitFor('confirm dialog', () => document.querySelector('dialog[open]'));
  await settle(200);
  const initial = await focusInfo();
  const confirm = await press('Tab');
  await press('Enter');
  await waitFor('dialog closed', () => !document.querySelector('dialog[open]'));
  await settle(400);
  const after = await call((name) => ({
    games: JSON.parse(localStorage.getItem('zugzwang:games')).length,
    focus: document.activeElement?.tagName.toLowerCase(),
    label: document.activeElement?.getAttribute('aria-label'),
    isList: document.activeElement === document.querySelector(`main section[aria-label="${name}"]`),
  }), t.gamesList);
  games.data.delete = { before, initial: focusStop(initial), confirm: focusStop(confirm), after };
  check(games, 'the confirm button deletes the game', before - 1, after.games, confirm.name === t.deleteGame && after.games === before - 1);
  check(games, 'focus goes back to the list', `section ${t.gamesList}`, after, after.isList);
}

/** One live node in the review and the drills; the review reads the class with plain SAN and the turn. */
async function liveGames(locale) {
  const t = TEXT[locale];
  const review = newEntry(report.live, { step: 'phase', part: 'review', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('review', 'light', locale, DESKTOP);
  let state = await liveState();
  checkSingleLive(review, state);
  review.data.text = state.text;
  check(review, 'reads the class with plain SAN and the turn', `${t.blunder('Nf6')}. … ${t.turn.white}`, state.text, Boolean(state.text?.startsWith(`${t.blunder('Nf6')}.`)) && state.text.endsWith(t.turn.white) && !/[♔-♟]/.test(state.text));

  const drills = newEntry(report.live, { step: 'phase', part: 'drills', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('drills', 'light', locale, DESKTOP);
  state = await liveState();
  checkSingleLive(drills, state);
  drills.data.text = state.text;
}

// ------------------------------------------------------------------ openings area: phase 3B checks

/** Every arrow on the board as `from→to`, read from the squares under its two ends. */
function allArrows(label) {
  const host = document.querySelector(`main [aria-label="${label}"]`);
  const squareAt = (px, py) =>
    [...host.querySelectorAll('[data-square]')].find((s) => {
      const r = s.getBoundingClientRect();
      return px >= r.left && px <= r.right && py >= r.top && py <= r.bottom;
    })?.dataset.square;
  return [...(host?.querySelectorAll('svg path[marker-end]') ?? [])].map((path) => {
    const ends = path.getAttribute('d').match(/M\s*([\d.]+)[ ,]([\d.]+)\s*L\s*([\d.]+)[ ,]([\d.]+)/);
    if (!ends) return '?';
    const owner = path.ownerSVGElement;
    const svg = owner.getBoundingClientRect();
    const vb = owner.viewBox.baseVal;
    const sx = vb && vb.width ? svg.width / vb.width : 1;
    const sy = vb && vb.height ? svg.height / vb.height : 1;
    const [x1, y1, x2, y2] = ends.slice(1).map(Number);
    return `${squareAt(svg.left + x1 * sx, svg.top + y1 * sy)}→${squareAt(svg.left + x2 * sx, svg.top + y2 * sy)}`;
  });
}

/** Pieces with a running transform transition, the trace an animated return would leave. */
function movingPieces() {
  return [...document.querySelectorAll('main [data-square] [data-piece]')]
    .map((p) => p.closest('[style*="transform"], [style*="transition"]') ?? p)
    .filter((el) => {
      const cs = getComputedStyle(el);
      const durations = cs.transitionDuration.split(',').map((d) => parseFloat(d));
      return cs.transform !== 'none' && durations.some((d) => d > 0);
    }).length;
}

/**
 * The trainer at 390×844 on the Advance, after 1. e4: e7–e5 is rejected, read as not the repertoire
 * move, marked e7–e5 with the board back on 1. e4 and nothing pointing at c6; c7–c6 then goes
 * through without another button. With reduced motion the board must be back at the verdict.
 */
async function trainWrongFlow(entry, theme, file, reduced) {
  const t = TEXT['pt-BR'];
  await openScene('train', theme, 'pt-BR', MOBILE);
  entry.data.scrollYAfterStart = await call(() => scrollY);
  const start = await call(boardPosition);
  await clickSquare('e7', { scroll: false });
  await clickSquare('e5', { scroll: false });
  const verdict = t.notRepertoire('1...e5');
  await waitFor('e5 rejected', (text) => document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent.includes(text), verdict);
  const atVerdict = { position: await call(boardPosition), moving: await call(movingPieces) };
  if (file) await screenshot(file);
  const geo = await call(mobileGeometry, DRILL_VERDICT, t.board);
  entry.data.trainWrong = geo;
  checkMobileFit(entry, geo);
  const state = await liveState();
  entry.data.liveText = state.text;
  check(entry, 'live region reads 1...e5 is not the repertoire move', `${verdict} …`, state.text, Boolean(state.text?.startsWith(verdict)));
  const arrows = await call(allArrows, t.board);
  entry.data.arrows = arrows;
  check(entry, 'one arrow, e7–e5', ['e7→e5'], arrows, arrows.length === 1 && arrows[0] === 'e7→e5');
  if (reduced) {
    entry.data.atVerdict = atVerdict;
    check(entry, 'board back on 1. e4 at the verdict, nothing moving', 'same position, 0 moving', { same: atVerdict.position === start, moving: atVerdict.moving }, atVerdict.position === start && atVerdict.moving === 0);
  }
  await settle(250);
  const back = await call(boardPosition);
  check(entry, 'the board is back on 1. e4', 'same position', back === start ? 'same' : back, back === start);
  const text = await call(() => document.querySelector('main').innerText);
  const c6 = [...arrows.filter((a) => a.includes('c6') || a.includes('c7')), ...(text.match(/.{0,20}c6.{0,20}/g) ?? [])];
  check(entry, 'no arrow and no text with c6', [], c6, c6.length === 0);
  await checkContrast(entry);
  await clickSquare('c7', { scroll: false });
  await clickSquare('c6', { scroll: false });
  const accepted = await waitFor('c7–c6 accepted and 2.d4', trainTurn, t.opponentPlayed('2.d4'), t.board).catch((e) => String(e.message));
  check(entry, 'c7–c6 accepted without another button', t.opponentPlayed('2.d4'), accepted === true ? t.opponentPlayed('2.d4') : accepted, accepted === true);
}

async function captureTrainWrong(theme) {
  const file = `${theme}-train-wrong-390.png`;
  const entry = newEntry(report.captures, { step: 'phase', scene: 'train-wrong', theme, locale: 'pt-BR', size: MOBILE.join('x'), file });
  try {
    await trainWrongFlow(entry, theme, file, false);
    entry.data.file = join(outDir, file);
  } catch (error) {
    check(entry, 'scene captured', file, String(error.message ?? error), false);
  }
  const reduced = newEntry(report.captures, { step: 'phase', scene: 'train-wrong (reduced motion)', theme, locale: 'pt-BR', size: MOBILE.join('x') });
  try {
    await reducedMotion(true);
    await trainWrongFlow(reduced, theme, null, true);
  } catch (error) {
    check(reduced, 'reduced-motion run', 'completes', String(error.message ?? error), false);
  } finally {
    await reducedMotion(false);
  }
  console.log(`${file}: ${entry.checks.filter((c) => !c.pass).length + reduced.checks.filter((c) => !c.pass).length} failing checks`);
}

/** Board, verdict, the controls row under it (study) and the panel's actions (trainer), against the window. */
function workspaceFrame(boardLabel) {
  const live = document.querySelector('main [aria-live="polite"][aria-atomic="true"]');
  const feedback = live?.nextElementSibling;
  const controls = feedback?.nextElementSibling ?? null;
  const panel = live?.parentElement.nextElementSibling;
  const last = panel?.lastElementChild;
  const actions = last && !last.matches('[role="tabpanel"]') && last.querySelector('button, a') && !last.querySelector('[role="tab"]') ? last : null;
  const board = document.querySelector(`main [aria-label="${boardLabel}"]`);
  const box = (el) => {
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { top: +r.top.toFixed(1), bottom: +r.bottom.toFixed(1), left: +r.left.toFixed(1), right: +r.right.toFixed(1), height: +r.height.toFixed(1), inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5 };
  };
  const tallest = controls ? Math.max(...[...controls.children].map((c) => c.getBoundingClientRect().height)) : null;
  return {
    scrollY,
    innerHeight,
    pageScroll: document.scrollingElement.scrollHeight - innerHeight,
    board: box(board),
    feedback: box(feedback),
    controls: box(controls),
    controlsItems: controls?.children.length ?? 0,
    controlsOneLine: controls ? controls.getBoundingClientRect().height <= tallest + 1 : null,
    actions: box(actions),
  };
}

/** Study and trainer at 1024×768 and 1440×900: board, verdict and controls inside the window. */
async function openingsFit() {
  const t = TEXT['pt-BR'];
  for (const size of [[1024, 768], DESKTOP]) {
    const study = newEntry(report.captures, { step: 'phase', scene: 'study fit', theme: 'light', locale: 'pt-BR', size: size.join('x') });
    await openScene('study', 'light', 'pt-BR', size);
    await call(() => window.scrollTo(0, 0));
    await settle(100);
    const s = await call(workspaceFrame, t.board);
    study.data = s;
    check(study, 'board, verdict and controls inside the window', 'inside at scrollY 0', s, s.scrollY === 0 && s.board?.inside && s.feedback?.inside && s.controls?.inside);
    // Four steps and Show arrows; the analyze link lives in the Jogada section.
    check(study, 'five controls on one line', '5, one line', { items: s.controlsItems, oneLine: s.controlsOneLine, height: s.controls?.height }, s.controlsItems === 5 && s.controlsOneLine);

    for (const wrong of [false, true]) {
      const train = newEntry(report.captures, { step: 'phase', scene: wrong ? 'train fit after a wrong move' : 'train fit', theme: 'light', locale: 'pt-BR', size: size.join('x') });
      await openScene('train', 'light', 'pt-BR', size);
      await call(() => window.scrollTo(0, 0));
      await settle(100);
      if (wrong) {
        await clickSquare('e7', { scroll: false });
        await clickSquare('e5', { scroll: false });
        await waitFor('e5 rejected', (text) => document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent.includes(text), t.notRepertoire('1...e5'));
        // The engine comparison may lengthen the verdict; give it a moment.
        await settle(1500);
      }
      const f = await call(workspaceFrame, t.board);
      train.data = f;
      check(train, 'board, verdict and actions inside the window', 'inside at scrollY 0', f, f.scrollY === 0 && f.board?.inside && f.feedback?.inside && f.actions?.inside);
    }
  }
}

/**
 * Study: ArrowRight on the Jogada tab opens Lances and keeps the move; on the body it steps one.
 * Play: a focused piece plays e2–e4 by clicks, and on the bot's turn the focus is the named board.
 */
async function keyboardOpenings(locale) {
  const t = TEXT[locale];
  const study = newEntry(report.keyboard, { step: 'phase', part: 'study keys', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('study', 'light', locale, DESKTOP);
  const liveText = () => document.querySelector('main [aria-live="polite"][aria-atomic="true"]')?.textContent ?? '';
  const live0 = await call(liveText);
  const position0 = await call(boardPosition);
  await call((label) => [...document.querySelectorAll('main [role="tab"]')].find((x) => x.textContent.trim() === label).focus(), t.studyTabs[0]);
  const onTab = await press('ArrowRight');
  await settle(200);
  const selected = await call(() => document.querySelector('main [role="tab"][aria-selected="true"]')?.textContent.trim() ?? null);
  const live1 = await call(liveText);
  const position1 = await call(boardPosition);
  check(study, `ArrowRight on the ${t.studyTabs[0]} tab opens ${t.studyTabs[1]}`, t.studyTabs[1], { focus: onTab.name, selected }, onTab.role === 'tab' && onTab.name === t.studyTabs[1] && selected === t.studyTabs[1]);
  check(study, 'the move stays', 'same position and live text', { samePosition: position1 === position0, live: live1 }, position1 === position0 && live1 === live0);
  await call(() => document.activeElement?.blur());
  const onBody = await press('ArrowRight');
  await settle(250);
  const live2 = await call(liveText);
  const position2 = await call(boardPosition);
  study.data = { live0, onTab: focusStop(onTab), onBody: focusStop(onBody), live2 };
  check(study, 'ArrowRight on the body steps one move (to 2.d4)', '2.d4', live2, position2 !== position0 && live2.startsWith('2.d4'));

  const play = newEntry(report.keyboard, { step: 'phase', part: 'play board focus', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('play', 'light', locale, DESKTOP);
  // Records the focus the moment the board locks (its host turns into an image).
  await call((label) => {
    const host = document.querySelector(`main [aria-label="${label}"]`);
    window.__zzLock = null;
    const observer = new MutationObserver(() => {
      if (window.__zzLock || host.getAttribute('role') !== 'img') return;
      const el = document.activeElement;
      window.__zzLock = { activeIsBoard: el === host, tag: el?.tagName.toLowerCase() ?? null, role: el?.getAttribute('role') ?? null, label: el?.getAttribute('aria-label') ?? null };
      observer.disconnect();
    });
    observer.observe(host, { attributes: true, attributeFilter: ['role'] });
  }, t.board);
  const piece = await call(() => {
    const el = document.querySelector('main [data-square="e2"] [role="button"], main [data-square="e2"] [tabindex="0"]');
    el?.focus();
    return el ? document.activeElement === el : false;
  });
  check(play, 'the e2 pawn takes focus', true, piece, piece === true);
  await clickSquare('e2', { scroll: false });
  await clickSquare('e4', { scroll: false });
  const onLock = await waitFor('board locked', () => window.__zzLock).catch((e) => String(e.message));
  const botTurn = await call(() => JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null')?.moves.length === 1);
  const now = await focusInfo();
  play.data = { onLock, botTurnAtRead: botTurn, now: focusStop(now) };
  check(play, "on the bot's turn the focus is the named board", `image "${t.board}"`, onLock, onLock?.activeIsBoard === true && onLock.role === 'img' && onLock.label === t.board);
  if (botTurn) check(play, 'still the named board when read', `image "${t.board}"`, { role: now.role, name: now.name }, now.role === 'image' && now.name === t.board);
}

/** One live node in the study and the trainer; the trainer reads the opponent's move and the turn. */
async function liveOpenings(locale) {
  const t = TEXT[locale];
  const study = newEntry(report.live, { step: 'phase', part: 'study', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('study', 'light', locale, DESKTOP);
  let state = await liveState();
  checkSingleLive(study, state);
  study.data.text = state.text;

  const train = newEntry(report.live, { step: 'phase', part: 'train', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('train', 'light', locale, DESKTOP);
  state = await liveState();
  checkSingleLive(train, state);
  train.data.text = state.text;
  const expected = `${t.opponentPlayed('1.e4')} ${t.playAsBlack}`;
  check(train, "reads the opponent's move and the turn", expected, state.text, state.text === expected);
}

/** At 390×844: Insights' Por abertura without a table, Play's Start after the level, the catalogue's labels whole. */
async function phonesOpenings() {
  const t = TEXT['pt-BR'];
  const insights = newEntry(report.captures, { step: 'phase', scene: 'insights by opening', theme: 'light', locale: 'pt-BR', size: MOBILE.join('x') });
  await openScene('insights', 'light', 'pt-BR', MOBILE);
  const card = await call((title) => {
    const h = [...document.querySelectorAll('main h2')].find((x) => x.textContent.trim() === title);
    const section = h?.closest('section');
    return section ? { tables: section.querySelectorAll('table').length, items: section.querySelectorAll('li').length } : null;
  }, t.byOpening);
  insights.data = card;
  check(insights, `${t.byOpening} without a table, as a list`, '0 tables, items', card, card && card.tables === 0 && card.items > 0);

  const setup = newEntry(report.captures, { step: 'phase', scene: 'play setup order', theme: 'light', locale: 'pt-BR', size: MOBILE.join('x') });
  await openScene('setup', 'light', 'pt-BR', MOBILE);
  const order = await call((level, start) => {
    const group = document.querySelector(`main [role="radiogroup"][aria-label="${level}"]`);
    const button = [...document.querySelectorAll('main button')].find((b) => b.textContent.trim() === start && b.getClientRects().length > 0);
    if (!group || !button) return { group: Boolean(group), button: Boolean(button) };
    return {
      after: Boolean(group.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING),
      groupBottom: Math.round(group.getBoundingClientRect().bottom),
      buttonTop: Math.round(button.getBoundingClientRect().top),
    };
  }, t.level, t.start);
  setup.data = order;
  check(setup, `${t.start} after the level`, 'after, below', order, order.after && order.buttonTop >= order.groupBottom);

  for (const locale of ['pt-BR', 'en']) {
    const catalogue = newEntry(report.captures, { step: 'phase', scene: 'openings catalogue', theme: 'light', locale, size: MOBILE.join('x') });
    await openScene('openings', 'light', locale, MOBILE);
    const m = await call(measurePage, { workspace: false, boardLabel: TEXT[locale].board });
    catalogue.data = { cutLabels: m.cutLabels };
    check(catalogue, 'labels whole', [], m.cutLabels, m.cutLabels.length === 0);
  }
}

// ------------------------------------------------------------------ contrast on overlays and the review list

/** A visible button whose accessible name (aria-label, else its text) is `name`, under `root`. */
const namedButton = (root, name) =>
  [...document.querySelectorAll(`${root} button`)].find((b) => (b.getAttribute('aria-label') ?? b.textContent.trim()) === name && b.getClientRects().length > 0);

/**
 * A game and its stored analysis for the review list's classes, which the seed's games lack:
 * 1. a3 a6 2. Ra2 Ra7, with the engine's choice always e2–e4 or e7–e5. Out of the book, a move that
 * loses under 2 win% is excellent (1...a6 loses none, 2. Ra2 loses 1.8) and 2...Ra7, which loses
 * 7.3, is an inaccuracy. Restored on top of the seed for that check only.
 */
const CLASSES_GAME = (() => {
  const id = 'c0a57000-0000-4000-8000-000000000005';
  const pgn = '1. a3 a6 2. Ra2 Ra7 *';
  const chess = new Chess();
  const fens = [chess.fen(), ...['a3', 'a6', 'Ra2', 'Ra7'].map((san) => (chess.move(san), chess.fen()))];
  const cps = [0, 0, 0, -20, 60];
  const positions = fens.map((fen, i) => {
    const score = { type: 'cp', value: cps[i] };
    const bestMove = i % 2 === 0 ? 'e2e4' : 'e7e5';
    return { fen, depth: 14, bestMove, lines: [{ multipv: 1, depth: 14, score, pv: [bestMove] }], score };
  });
  // `hashPgn` of src/features/review/analyze.ts: a stored analysis only loads with its game's hash.
  let h = 5381;
  for (let i = 0; i < pgn.length; i++) h = ((h << 5) + h + pgn.charCodeAt(i)) | 0;
  const pgnHash = (h >>> 0).toString(36);
  return {
    id,
    game: { pgn, white: 'Alice', black: 'Carol', result: '*', playerColor: 'white', source: 'pgn', playedAt: null, id, importedAt: '2026-12-01T12:00:00.000Z' },
    analysis: { version: 1, gameId: id, pgnHash, analyzedAt: '2026-12-01T12:00:00.000Z', settings: { depth: 14, movetimeMs: null, multiPv: 2 }, positions },
  };
})();

/** The selected move of the review list, if it is visible and carries the class `cls`. */
const selectedMove = (cls) => {
  const b = document.querySelector('main [data-ply][aria-current="step"]');
  return Boolean(b && b.getClientRects().length > 0 && b.querySelector(`[data-class="${cls}"]`));
};

/**
 * Contrast where the matrix does not look, in both themes: the data dialog at 1440px, the phone's
 * More sheet at 390px, and the Game review's Moves list at 1440px with an excellent and then an
 * inaccuracy move selected (its glyph on the accent tint).
 */
async function contrastOverlays() {
  const t = TEXT['pt-BR'];
  for (const theme of THEMES) {
    const dialog = newEntry(report.captures, { step: 'phase', scene: 'contrast: data dialog', theme, locale: 'pt-BR', size: DESKTOP.join('x') });
    await openScene('today', theme, 'pt-BR', DESKTOP);
    await clickAt(t.data, namedButton, ['aside', t.data]);
    await waitFor('data dialog', () => document.querySelector('dialog[open]'));
    await settle();
    await checkContrast(dialog, { board: false, dialog: true });

    const sheet = newEntry(report.captures, { step: 'phase', scene: 'contrast: More sheet', theme, locale: 'pt-BR', size: MOBILE.join('x') });
    await openScene('today', theme, 'pt-BR', MOBILE);
    await clickAt(t.more, namedButton, ['header', t.more]);
    await waitFor('More sheet open', () => document.querySelector('dialog[open]'));
    await settle();
    await checkContrast(sheet, { board: false, dialog: true });

    for (const cls of ['excellent', 'inaccuracy']) {
      const entry = newEntry(report.captures, { step: 'phase', scene: `contrast: review list, ${cls} selected`, theme, locale: 'pt-BR', size: DESKTOP.join('x') });
      await viewport(DESKTOP);
      await restore(theme, 'pt-BR');
      await call((extra) => {
        const games = JSON.parse(localStorage.getItem('zugzwang:games'));
        localStorage.setItem('zugzwang:games', JSON.stringify([...games, extra.game]));
        localStorage.setItem(`zugzwang:review:analysis:${extra.id}`, JSON.stringify(extra.analysis));
      }, CLASSES_GAME);
      await navigate(`/review/game/${CLASSES_GAME.id}`);
      await fontsReady();
      await waitFor('review board', (label) => document.querySelector(`main [role="img"][aria-label="${label}"]`), t.board);
      await settle();
      await clickAt(t.reviewTabs[1], byText, ['[role="tab"]', t.reviewTabs[1], 'main']);
      const ply = await waitFor(`a ${cls} move`, (c) => document.querySelector(`main [data-ply]:has([data-class="${c}"])`)?.dataset.ply, cls);
      await clickAt(`move ${ply}`, (n) => document.querySelector(`main [data-ply="${n}"]`), [ply]);
      await settle(250);
      entry.data.ply = Number(ply);
      const selected = await call(selectedMove, cls);
      check(entry, `the ${cls} move selected in the list`, true, selected, selected);
      await checkContrast(entry, { sample: 'main [data-ply][aria-current="step"] *' });
    }
  }
}

// ------------------------------------------------------------------ Step 9: keyboard and names

async function keyboardShell(locale) {
  const t = TEXT[locale];
  const entry = newEntry(report.keyboard, { step: 9, part: 'shell', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('today', 'light', locale, DESKTOP);
  const skip = await press('Tab');
  entry.data.skip = [skip];
  check(entry, 'first Tab reaches the skip link', t.skip, skip.name, skip.tag === 'a' && skip.name === t.skip);
  const main = await press('Enter');
  entry.data.skip.push(main);
  check(entry, 'Enter focuses #main-content', 'main#main-content', `${main.tag}#${main.id}`, main.tag === 'main' && main.id === 'main-content');
  check(entry, '#main-content has no outline', 'none', main.outline, !main.ring);

  await reload();
  await fontsReady();
  await settle();
  const expected = [t.skip, t.home, ...t.nav, t.sound, t.theme('light'), 'Português', 'English', t.data];
  const forward = [];
  for (let i = 0; i < expected.length; i++) forward.push(await press('Tab'));
  const backward = [];
  for (let i = 0; i < expected.length - 1; i++) backward.push(await press('Tab', { shift: true }));
  entry.data.forward = forward;
  entry.data.backward = backward;
  check(entry, 'Tab order: skip, logo, six links, sound, theme, PT, EN, data', expected, forward.map((f) => f.name), JSON.stringify(forward.map((f) => f.name)) === JSON.stringify(expected));
  const reversed = expected.slice(0, -1).reverse();
  check(entry, 'Shift+Tab walks back to the skip link', reversed, backward.map((f) => f.name), JSON.stringify(backward.map((f) => f.name)) === JSON.stringify(reversed));
  const rail = forward.slice(1);
  check(entry, 'visible focus on every rail stop', 'focus-visible with a ring', rail.filter((f) => !(f.focusVisible && f.ring)).map((f) => f.name), rail.every((f) => f.focusVisible && f.ring));

  // Sound: Enter flips aria-pressed, the name stays.
  const read = () => {
    const b = [...document.querySelectorAll('aside button')].find((x) => x.getAttribute('aria-pressed') !== null && !x.lang);
    return b && { pressed: b.getAttribute('aria-pressed'), label: b.getAttribute('aria-label') };
  };
  await call(() => [...document.querySelectorAll('aside button')].find((x) => x.getAttribute('aria-pressed') !== null && !x.lang).focus());
  const before = await call(read);
  const afterKey = await press('Enter');
  const after = await call(read);
  entry.data.sound = { before, after, focus: afterKey };
  check(entry, 'Enter toggles sound aria-pressed', before && String(before.pressed !== 'true'), after?.pressed, before && after && after.pressed !== before.pressed);
  check(entry, 'sound name unchanged', t.sound, afterKey.name, afterKey.name === t.sound && after?.label === before?.label);
  await press('Enter');

  // Mobile: the More sheet keeps the order Analysis, sound, theme, language, data.
  const sheet = newEntry(report.keyboard, { step: 9, part: 'more sheet', locale, theme: 'light', size: MOBILE.join('x') });
  await openScene('today', 'light', locale, MOBILE);
  await call((more) => [...document.querySelectorAll('header button')].find((b) => b.getAttribute('aria-label') === more).focus(), t.more);
  await press('Enter');
  await waitFor('More sheet open', () => document.querySelector('dialog[open]'));
  await settle();
  const stops = [await focusInfo()];
  for (let i = 0; i < 8; i++) stops.push(await press('Tab'));
  sheet.data.stops = stops;
  const names = stops.map((s) => s.name);
  const index = (pred) => names.findIndex(pred);
  const order = [
    index((n) => n === t.nav[4]),
    index((n) => n === t.sound),
    index((n) => n === TEXT[locale].theme('light').split(': ')[1]),
    index((n) => n === 'Português'),
    index((n) => n === 'English'),
    index((n) => n === t.data),
  ];
  check(sheet, 'More sheet order: Analysis, sound, theme, PT, EN, data', 'increasing indices', { names, order }, order.every((v, i) => v >= 0 && (i === 0 || v > order[i - 1])));
  check(sheet, 'focus stays in the sheet', 'all in dialog', stops.filter((s) => !s.inDialog).map((s) => s.name), stops.every((s) => s.inDialog));
}

async function keyboardAnalysis(locale) {
  const t = TEXT[locale];
  const entry = newEntry(report.keyboard, { step: 9, part: 'analysis tabs', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('analysis', 'light', locale, DESKTOP);
  const position = () => [...document.querySelectorAll('main [data-square]')].map((s) => s.dataset.square + (s.querySelector('[data-piece]')?.dataset.piece ?? '')).join(',');
  const fen0 = await call(position);
  const narrowed = await call(() => {
    const list = document.querySelector('main [role="tablist"]');
    list.style.width = '160px';
    list.style.maxWidth = '160px';
    list.style.flex = 'none';
    return { scrollWidth: list.scrollWidth, clientWidth: list.clientWidth };
  });
  check(entry, 'narrowed tab list overflows', 'scrollWidth > clientWidth', narrowed, narrowed.scrollWidth > narrowed.clientWidth);
  await call(() => document.querySelector('main [role="tab"][aria-selected="true"]').focus());
  const tabState = () => {
    const list = document.querySelector('main [role="tablist"]');
    const tab = document.activeElement;
    const l = list.getBoundingClientRect();
    const r = tab.getBoundingClientRect();
    return { tab: tab.textContent.trim(), selected: tab.getAttribute('aria-selected'), inside: r.left >= l.left - 0.5 && r.right <= l.right + 0.5, tabRect: [r.left, r.right].map(Math.round), listRect: [l.left, l.right].map(Math.round) };
  };
  const steps = [];
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'End', 'Home']) {
    const focus = await press(key);
    await settle(250);
    steps.push({ key, focus: focus.name, stop: focusStop(focus), ...(await call(tabState)), fenSame: (await call(position)) === fen0 });
  }
  entry.data.tabs = steps;
  const tabNames = await call(() => [...document.querySelectorAll('main [role="tab"]')].map((x) => x.textContent.trim()));
  const wrap = [tabNames[1], tabNames[2], tabNames[0], tabNames[2], tabNames[2], tabNames[0]];
  check(entry, 'arrows wrap around, End and Home reach the ends', wrap, steps.map((s) => s.tab), JSON.stringify(steps.map((s) => s.tab)) === JSON.stringify(wrap));
  check(entry, 'active tab selected and whole inside the list', 'all', steps.filter((s) => s.selected !== 'true' || !s.inside), steps.every((s) => s.selected === 'true' && s.inside));
  check(entry, 'position unchanged by tab keys', fen0.length, steps.filter((s) => !s.fenSame).map((s) => s.key), steps.every((s) => s.fenSame));
  const panel = await press('Tab');
  const back = await press('Tab', { shift: true });
  entry.data.panel = { panel, back };
  check(entry, 'Tab enters the panel', 'tabpanel', panel.role, panel.role === 'tabpanel');
  check(entry, 'Shift+Tab returns to the tab', 'tab', back.role, back.role === 'tab' && back.name === steps.at(-1).focus);
  await call(() => {
    const list = document.querySelector('main [role="tablist"]');
    list.style.width = list.style.maxWidth = list.style.flex = '';
  });
  const ax = await axTree();
  const names = t.analysisNav.map((name) => ({ name, found: ax.find('button', name).length }));
  entry.data.names = names;
  check(entry, 'navigation buttons named', t.analysisNav, names.filter((n) => !n.found).map((n) => n.name), names.every((n) => n.found));
  const meter = ax.find('meter', t.evaluation);
  check(entry, `meter named ${t.evaluation}`, t.evaluation, meter.map((m) => m.name?.value), meter.length === 1);
}

async function keyboardPlay(locale, liveEntry) {
  const t = TEXT[locale];
  const entry = newEntry(report.keyboard, { step: 9, part: 'play dialog', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('play', 'light', locale, DESKTOP);
  // 1. e4 by keyboard: the e2 pawn's tab stop (dnd-kit's draggable), Space to pick it up, ArrowUp
  // until the drag has covered two squares (dnd-kit moves it 25px a press), Space to drop it.
  const start = await call(() => {
    const sq = document.querySelector('main [data-square="e2"]');
    const piece = sq?.querySelector('[tabindex="0"]');
    if (!piece) return null;
    piece.focus();
    return { size: sq.getBoundingClientRect().height, focused: document.activeElement === piece };
  });
  if (!start?.focused) throw new Error(`the e2 pawn has no tab stop: ${JSON.stringify(start)}`);
  const arrows = Math.round((2 * start.size) / 25);
  await press('Space');
  for (let i = 0; i < arrows; i++) await press('ArrowUp');
  const dropped = await press('Space');
  const game = await waitFor('bot reply', () => {
    const g = JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null');
    return g && g.moves.length >= 2 && g;
  });
  await settle(500);
  const afterReply = await focusInfo();
  entry.data.keyboardMove = { squareSize: Math.round(start.size), arrows, played: game.moves[0], afterDrop: focusStop(dropped), afterReply: focusStop(afterReply) };
  check(entry, 'the keyboard move plays e2-e4', 'e2e4', game.moves[0], game.moves[0] === 'e2e4');
  check(entry, 'focus after the bot reply is not on body', 'not body', afterReply.tag, afterReply.tag && afterReply.tag !== 'body');

  // Step 10: the live line against the real reply.
  const chess = new Chess();
  let last;
  for (const uci of game.moves) last = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
  const expected = `${t.botPlayed(last.san)} ${t.yourTurn}${chess.inCheck() ? t.check : ''}`;
  const state = await liveState();
  liveEntry.data.play = { moves: game.moves, botSan: last.san, texts: liveTexts(state) };
  checkSingleLive(liveEntry, state, 2);
  check(liveEntry, 'play announces the real bot reply and the turn', expected, state.text, state.text === expected);

  // New game dialog from the keyboard.
  await call((label) => {
    const b = [...document.querySelectorAll('main button')].find((x) => x.textContent.trim() === label && x.getClientRects().length);
    b.dataset.zzTrigger = '1';
    b.focus();
  }, t.newGame);
  await press('Enter');
  await waitFor('confirm dialog', () => document.querySelector('dialog[open]'));
  await settle(200);
  const initial = await focusInfo();
  const loop = [];
  for (let i = 0; i < 4; i++) loop.push(await press('Tab'));
  for (let i = 0; i < 4; i++) loop.push(await press('Tab', { shift: true }));
  const escape = await press('Escape');
  await settle(200);
  const restored = await call(() => ({ trigger: document.activeElement?.dataset.zzTrigger === '1', open: Boolean(document.querySelector('dialog[open]')) }));
  Object.assign(entry.data, { initial, loop, escape, restored });
  check(entry, 'dialog focuses Cancel first', t.cancel, initial.name, initial.name === t.cancel && initial.inDialog);
  check(entry, 'Tab and Shift+Tab stay in the dialog', 'all in dialog', loop.map((s) => `${s.key}:${s.name}:${s.inDialog}`), loop.every((s) => s.inDialog));
  check(entry, 'Escape closes and returns focus to the trigger', 'trigger focused, dialog closed', restored, restored.trigger && !restored.open);
}

/**
 * Play at 1024×768 after 1. e4 and the bot's reply, when the verdict takes two lines: no page
 * scroll. Then resign: at 1024×768 and 1440×900 the verdict box and the three result actions must
 * be entirely inside the viewport with the page at the top. The page scroll there is only data:
 * the last 32px of the page are padding.
 */
async function playFit(locale) {
  const t = TEXT[locale];
  const size = [1024, 768];
  const entry = newEntry(report.captures, { step: 12, scene: 'play two-line verdict', theme: 'light', locale, size: size.join('x') });
  await openScene('play', 'light', locale, size);
  await clickSquare('e2', { scroll: false });
  await clickSquare('e4', { scroll: false });
  await waitFor('bot reply', () => {
    const g = JSON.parse(localStorage.getItem('zugzwang:play:current') ?? 'null');
    return g && g.moves.length >= 2 && g;
  });
  await settle(500);
  const fit = await call(() => {
    const live = document.querySelector('main [aria-live="polite"]');
    return { scrollHeight: document.scrollingElement.scrollHeight, innerHeight, verdict: live?.textContent.trim() ?? null };
  });
  entry.data = fit;
  check(entry, 'no page scroll after the bot reply', `<= ${fit.innerHeight}`, fit.scrollHeight, fit.scrollHeight <= fit.innerHeight);

  await clickAt('Resign', byText, ['button', t.resign, 'main']);
  await waitFor('resign dialog', () => document.querySelector('dialog[open]'));
  await settle(200);
  await clickAt('confirm Resign', byText, ['button', t.resign, 'dialog[open]']);
  await waitFor('game verdict', () => document.querySelector('[data-testid="game-verdict"]'));
  for (const finishedSize of [size, [1440, 900]]) {
    const finished = newEntry(report.captures, { step: 12, scene: 'play finished', theme: 'light', locale, size: finishedSize.join('x') });
    await viewport(finishedSize);
    await call(() => window.scrollTo(0, 0));
    await settle(500);
    const state = await call((labels) => {
      const rect = (el) => {
        if (!el || el.getClientRects().length === 0) return null;
        const r = el.getBoundingClientRect();
        const inside = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), inside };
      };
      const box = document.querySelector('[data-testid="game-verdict"]')?.closest('.rounded-control');
      const buttons = labels.map((label) => {
        const b = [...document.querySelectorAll('main button')].filter((x) => x.textContent.trim() === label && x.getClientRects().length);
        return { label, count: b.length, ...rect(b[0]) };
      });
      const scroller = document.scrollingElement;
      return { scrollY, pageScroll: scroller.scrollHeight - innerHeight, box: rect(box), buttons };
    }, t.resultActions);
    finished.data = state;
    check(finished, 'page at the top', 0, state.scrollY, state.scrollY === 0);
    check(finished, 'verdict box entirely inside the viewport', 'inside', state.box, state.box?.inside);
    for (const b of state.buttons) {
      check(finished, `${b.label} once and entirely inside the viewport`, 'once, inside', b, b.count === 1 && b.inside);
    }
  }
}

async function boardTraversal(locale) {
  const t = TEXT[locale];
  const visits = [
    ['setup', []],
    ['review', []],
    ['tactics (before the level)', ['zugzwang:tactics:stats']],
  ];
  for (const [name, omit] of visits) {
    const entry = newEntry(report.keyboard, { step: 9, part: `board traversal: ${name}`, locale, theme: 'light', size: DESKTOP.join('x') });
    const scene = name.startsWith('tactics') ? 'tactics' : name;
    await viewport(DESKTOP);
    await restore('light', locale, omit);
    await navigate(SCENES[scene].path());
    await fontsReady();
    if (scene === 'tactics') await waitFor('level choice', (label) => document.querySelector(`main [role="img"][aria-label="${label}"]`), t.board);
    else await SCENES[scene].ready(t);
    await settle();
    const position = (label) => {
      const host = document.querySelector(`main [aria-label="${label}"]`);
      const el = document.activeElement;
      if (!host || !el || el === document.body) return 'none';
      if (host.contains(el)) return 'inside';
      return host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING ? 'after' : 'before';
    };
    await call(() => document.activeElement?.blur());
    const forward = [];
    for (let i = 0; i < 80; i++) {
      const f = await press('Tab');
      const where = await call(position, t.board);
      forward.push({ ...focusStop(f), where });
      if (where === 'after') break;
    }
    const backward = [];
    for (let i = 0; i < 80; i++) {
      const f = await press('Tab', { shift: true });
      const where = await call(position, t.board);
      backward.push({ ...focusStop(f), where });
      if (where === 'before') break;
    }
    entry.data = { forward, backward, forwardStops: forward.length, backwardStops: backward.length };
    check(entry, 'Tab passes the board', 'reaches an element after it', forward.at(-1)?.where, forward.at(-1)?.where === 'after');
    check(entry, 'Shift+Tab passes the board', 'reaches an element before it', backward.at(-1)?.where, backward.at(-1)?.where === 'before');
    const inside = [...forward, ...backward].filter((s) => s.where === 'inside');
    check(entry, 'zero stops inside the board', 0, inside.length, inside.length === 0);
    const ax = await axTree();
    const images = ax.find('image', t.board);
    const exposed = images.flatMap((img) => ax.descendants(img)).filter((n) => !n.ignored && (['button', 'link', 'gridcell', 'checkbox', 'textbox', 'menuitem'].includes(n.role?.value) || n.properties?.some((p) => p.name === 'focusable' && p.value.value)));
    entry.data.ax = { images: images.length, exposed: exposed.map((n) => `${n.role?.value}:${n.name?.value}`) };
    check(entry, `board is an image named ${t.board}`, 1, images.length, images.length === 1);
    check(entry, 'no interactive descendant exposed', [], entry.data.ax.exposed, exposed.length === 0);
  }
}

// ------------------------------------------------------------------ Tab sweep (phase 5, Task 6)

/** Tab presses a sweep may take before it calls the focus trapped. */
const SWEEP_LIMIT = 120;

/**
 * The four checks of the focused element, measured in the page right after a Tab.
 * - `ring`: `:focus-visible` with an outline that is not `none`, at least 2px wide, offset at
 *   least 2px and in `--zz-accent` (resolved by a probe in the same theme); `main#main-content`
 *   is exempt.
 * - `visible`: the centre is inside the viewport, and `elementFromPoint` there is the element or a
 *   descendant; `coveredBy` names the fixed or sticky box of whatever is on top instead.
 * - `clip`: the box grown by `outline-offset + outline-width` fits every ancestor that clips it
 *   (`overflow` other than `visible` on that axis, up the containing-block chain: an absolute
 *   element skips static ancestors, a fixed one has none), against the ancestor's padding box.
 * - `board`: no ancestor with `role="img"`, which is how a read-only board's host is exposed
 *   (`Board` renders `role="img"` when it cannot move, `role="group"` when it can).
 * Measured elsewhere: a visually hidden input on the `label` that wraps it, and an SVG link without
 * an outline on its accent-stroked shape. Ruling R: inside an interactive board an inset accent
 * ring (2px or more, offset 0 or less) passes the ring check, and grows the box by nothing.
 * `key` identifies the element across the sweep.
 */
function measureStop() {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { body: true };
  // A visually hidden input (1px, `sr-only`) shows its focus on the label that wraps it.
  const own = el.getBoundingClientRect();
  const box = (own.width <= 1 && own.height <= 1 && el.closest('label')) || el;
  // `transition-colors` also eases the outline colour in: measure where it ends.
  for (const node of [box, ...box.querySelectorAll('*')]) for (const a of node.getAnimations()) if (a instanceof CSSTransition) a.finish();
  const describe = (n) => {
    if (!n) return null;
    const cls = typeof n.className === 'string' ? n.className.trim().split(/\s+/).slice(0, 4).join('.') : '';
    return `${n.tagName.toLowerCase()}${n.id ? `#${n.id}` : ''}${cls ? `.${cls}` : ''}`;
  };
  const cs = getComputedStyle(box);
  const probe = document.createElement('span');
  probe.style.color = 'var(--zz-accent)';
  document.body.append(probe);
  const accent = getComputedStyle(probe).color;
  probe.remove();
  let width = cs.outlineStyle === 'none' ? 0 : parseFloat(cs.outlineWidth) || 0;
  let offset = parseFloat(cs.outlineOffset) || 0;
  const focusVisible = el.matches(':focus-visible');
  const exempt = el.matches('main#main-content');
  const interactiveBoard = Boolean(el.closest('[role="group"]')?.querySelector('[data-square]'));
  const outside = width >= 2 && offset >= 2 && cs.outlineColor === accent;
  // Ruling R: a piece or square of an interactive board may take an inset ring instead.
  const inset = interactiveBoard && width >= 2 && offset <= 0 && cs.outlineColor === accent;
  // An SVG link without an outline (the trend chart's points) draws its ring as a shape of its own:
  // an accent stroke at least 2px wide, fully opaque while focused. Its bounding box is that shape's
  // geometry, so only half the stroke reaches past it.
  let svgRing = null;
  if (box instanceof SVGElement && width === 0) {
    const shape = [...box.querySelectorAll('*')].find((n) => {
      const ncs = getComputedStyle(n);
      return ncs.stroke === accent && parseFloat(ncs.strokeWidth) >= 2 && Number(ncs.opacity) === 1;
    });
    if (shape) {
      svgRing = describe(shape);
      width = parseFloat(getComputedStyle(shape).strokeWidth) / 2;
      offset = 0;
    }
  }
  const ring = {
    pass: exempt || (focusVisible && (outside || inset || Boolean(svgRing))),
    inset: !outside && inset,
    svgRing,
    label: box === el ? null : describe(box),
    focusVisible,
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor} offset ${cs.outlineOffset}`,
    accent,
  };

  const r = box.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const inView = r.width > 0 && r.height > 0 && cx >= 0 && cy >= 0 && cx <= innerWidth && cy <= innerHeight;
  const hit = inView ? document.elementFromPoint(cx, cy) : null;
  const onTop = Boolean(hit && (hit === box || box.contains(hit)));
  let cover = hit;
  while (cover && !['fixed', 'sticky'].includes(getComputedStyle(cover).position)) cover = cover.parentElement;
  const visible = { pass: inView && onTop, centre: [Math.round(cx), Math.round(cy)], hit: onTop ? null : describe(hit), coveredBy: onTop ? null : describe(cover) };

  const grow = Math.max(0, offset + width);
  const ringBox = { left: r.left - grow, top: r.top - grow, right: r.right + grow, bottom: r.bottom + grow };
  const clips = [];
  let position = cs.position;
  for (let a = box.parentElement; a && position !== 'fixed' && a !== document.body && a !== document.documentElement; a = a.parentElement) {
    const acs = getComputedStyle(a);
    // An absolute element is clipped only from its containing block up.
    if (position === 'absolute' && acs.position === 'static' && acs.transform === 'none') continue;
    position = acs.position;
    const x = acs.overflowX !== 'visible';
    const y = acs.overflowY !== 'visible';
    if ((!x && !y) || acs.display === 'inline' || acs.display === 'contents') continue;
    const ar = a.getBoundingClientRect();
    const left = ar.left + a.clientLeft;
    const top = ar.top + a.clientTop;
    const cut = (x && (ringBox.left < left - 0.5 || ringBox.right > left + a.clientWidth + 0.5)) || (y && (ringBox.top < top - 0.5 || ringBox.bottom > top + a.clientHeight + 0.5));
    if (cut) clips.push({ by: describe(a), overflow: `${acs.overflowX} ${acs.overflowY}`, box: [ringBox.left, ringBox.top, ringBox.right, ringBox.bottom].map(Math.round), clip: [left, top, left + a.clientWidth, top + a.clientHeight].map(Math.round) });
  }
  const readOnly = el.closest('[role="img"]');
  return {
    key: window.__zzLiveId(el),
    text: (el.getAttribute('aria-label') ?? el.textContent).trim().replace(/\s+/g, ' ').slice(0, 60),
    rect: [r.left, r.top, r.width, r.height].map(Math.round),
    inDialog: Boolean(el.closest('dialog[open]')),
    interactiveBoard,
    ring,
    visible,
    clip: { pass: clips.length === 0, clips },
    board: { pass: !readOnly, readOnly: readOnly ? `${describe(readOnly)} "${readOnly.getAttribute('aria-label')}"` : null },
  };
}

/**
 * Tabs (or Shift+Tabs) from where the focus is until it comes back to the first stop, or
 * SWEEP_LIMIT presses. Past the last control Chrome sends the focus out of the page
 * (`activeElement` is `body`) before wrapping: one such step right before the first stop again is
 * the wrap, not a stop. A `body` step anywhere else is `lost`.
 */
async function sweepStops({ shift = false } = {}) {
  const stops = [];
  const lost = [];
  let first = null;
  let body = false;
  let wrap = null;
  for (let i = 0; i < SWEEP_LIMIT; i++) {
    const f = await press('Tab', { shift });
    const m = await call(measureStop);
    if (m.body) {
      if (body) lost.push({ press: i + 1, after: stops.at(-1)?.name ?? null });
      body = true;
      continue;
    }
    if (first !== null && m.key === first) {
      wrap = body ? 'body' : 'direct';
      break;
    }
    if (body && first !== null) lost.push({ press: i, after: stops.at(-1)?.name ?? null });
    body = false;
    if (first === null) first = m.key;
    stops.push({ ...focusStop(f), ...m });
  }
  return { stops, lost, wrap };
}

/** The per-stop checks of a sweep, each listing the stops that fail it. */
function checkStops(entry, stops) {
  const label = (s) => `${s.role ?? s.tag}: ${s.name || s.text}`;
  const failing = (key) => stops.filter((s) => !s[key].pass).map((s) => ({ stop: label(s), ...s[key] }));
  const ring = failing('ring');
  const visible = failing('visible');
  const clip = failing('clip');
  const board = failing('board');
  check(entry, 'ring: accent outline, 2px wide, 2px out, focus-visible', [], ring, ring.length === 0);
  check(entry, 'visible: centre in the viewport and not covered', [], visible, visible.length === 0);
  check(entry, 'not clipped by an ancestor', [], clip, clip.length === 0);
  check(entry, 'no stop inside a read-only board', [], board, board.length === 0);
}

/**
 * One scene's keyboard sweep from the start of the document: the first Tab must reach the skip
 * link, every stop must pass the four checks of `measureStop`, and Tab must come back to the skip
 * link within SWEEP_LIMIT presses.
 */
async function tabSweep(scene, theme, size) {
  const locale = 'pt-BR';
  const entry = newEntry(report.keyboard, { step: 'tab sweep', part: `tab sweep: ${scene}`, scene, theme, locale, size: size.join('x') });
  await openScene(scene, theme, locale, size);
  // The document start: body focused (and then not focusable again), so the next Tab goes to the first control.
  await call(() => {
    window.scrollTo(0, 0);
    document.activeElement?.blur();
    document.body.tabIndex = -1;
    document.body.focus({ preventScroll: true });
    document.body.removeAttribute('tabindex');
  });
  const { stops, lost, wrap } = await sweepStops();
  entry.data = { stops: stops.length, wrap, lost, focus: stops };
  check(entry, 'first Tab reaches the skip link', TEXT[locale].skip, stops[0]?.name, stops[0]?.name === TEXT[locale].skip);
  check(entry, `Tab comes back to the first stop within ${SWEEP_LIMIT}`, 'wrapped', wrap ?? `${stops.length} stops, no wrap`, wrap !== null);
  check(entry, 'focus never falls to body mid-sweep', [], lost, lost.length === 0);
  checkStops(entry, stops);
  console.log(`tab sweep ${theme} ${scene} ${size.join('x')}: ${stops.length} stops, ${entry.checks.filter((c) => !c.pass).length} failing checks`);
}

/**
 * The data dialog opened from the rail at 1440×900: a full cycle of Tab and one of Shift+Tab stay
 * inside `dialog[open]` and wrap with no `body` step, each stop passes the four checks, the
 * backward cycle meets the same stops, and Escape closes it with the focus back on the rail button.
 */
async function dialogSweep(theme) {
  const t = TEXT['pt-BR'];
  const entry = newEntry(report.keyboard, { step: 'tab sweep', part: 'tab sweep: data dialog', scene: 'data dialog', theme, locale: 'pt-BR', size: DESKTOP.join('x') });
  await openScene('today', theme, 'pt-BR', DESKTOP);
  await call((name) => {
    const b = [...document.querySelectorAll('aside button')].find((x) => (x.getAttribute('aria-label') ?? x.textContent.trim()) === name);
    b.dataset.zzTrigger = '1';
    b.focus();
  }, t.data);
  await press('Enter');
  await waitFor('data dialog', () => document.querySelector('dialog[open]'));
  await settle(200);
  const forward = await sweepStops();
  const backward = await sweepStops({ shift: true });
  const escape = await press('Escape');
  await settle(200);
  const restored = await call(() => ({ trigger: document.activeElement?.dataset.zzTrigger === '1', open: Boolean(document.querySelector('dialog[open]')) }));
  entry.data = { stops: forward.stops.length, wrap: forward.wrap, backwardWrap: backward.wrap, focus: forward.stops, backward: backward.stops.map(focusStop), escape: focusStop(escape), restored };
  const outside = [...forward.stops, ...backward.stops].filter((s) => !s.inDialog).map((s) => s.name || s.text);
  check(entry, 'Tab and Shift+Tab cycle inside the dialog', 'both wrap directly, every stop in the dialog', { forward: forward.wrap, backward: backward.wrap, lost: [...forward.lost, ...backward.lost], outside }, forward.wrap === 'direct' && backward.wrap === 'direct' && outside.length === 0 && forward.lost.length + backward.lost.length === 0);
  // The forward sweep ends back on its first stop, so Shift+Tab from there meets the others from the last.
  const reversed = forward.stops.map((s) => s.name || s.text).reverse();
  const back = backward.stops.map((s) => s.name || s.text);
  check(entry, 'Shift+Tab meets the same stops in reverse', reversed, back, JSON.stringify(backward.stops.map((s) => s.key)) === JSON.stringify(forward.stops.map((s) => s.key).reverse()));
  check(entry, 'Escape closes it and returns focus to the rail button', 'trigger focused, dialog closed', restored, restored.trigger && !restored.open);
  checkStops(entry, forward.stops);
  console.log(`tab sweep ${theme} data dialog: ${forward.stops.length} stops, ${entry.checks.filter((c) => !c.pass).length} failing checks`);
}

/** Every scene at 1440×900 in both themes and at 390×844 in the light theme, then the data dialog. */
async function tabSweeps() {
  const runs = [
    ...THEMES.map((theme) => [theme, DESKTOP]),
    ['light', MOBILE],
  ];
  for (const [theme, size] of runs) {
    for (const scene of Object.keys(SCENES)) {
      try {
        await tabSweep(scene, theme, size);
      } catch (error) {
        const entry = newEntry(report.keyboard, { step: 'tab sweep', part: `tab sweep: ${scene}`, scene, theme, locale: 'pt-BR', size: size.join('x') });
        check(entry, 'tab sweep completes', 'no error', String(error.message ?? error), false);
      }
    }
  }
  for (const theme of THEMES) {
    try {
      await dialogSweep(theme);
    } catch (error) {
      const entry = newEntry(report.keyboard, { step: 'tab sweep', part: 'tab sweep: data dialog', theme, locale: 'pt-BR', size: DESKTOP.join('x') });
      check(entry, 'data dialog sweep completes', 'no error', String(error.message ?? error), false);
    }
  }
}

/** Arrows drawn by the read-only review board, which keeps its pieces out of reach of Tab. */
function readOnlyArrows(label) {
  const host = document.querySelector(`main [role="img"][aria-label="${label}"]`);
  return host ? host.querySelectorAll('svg path[marker-end]').length : null;
}

/** The centre of a square, which must already be inside the viewport. */
function squareCentre(sq) {
  const r = document.querySelector(`[data-square="${sq}"]`)?.getBoundingClientRect();
  if (!r || r.width === 0) return null;
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  return x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight ? { x, y } : null;
}

/**
 * Right-button drag a2–a4 on the review board adds one arrow, and a left click clears it.
 * The page draws its own arrows elsewhere, never a2–a4 (the starting position's a-pawn).
 */
async function reviewArrows(locale) {
  const t = TEXT[locale];
  const entry = newEntry(report.keyboard, { step: 12, part: 'review right-click arrows', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('review', 'light', locale, DESKTOP);
  const before = await call(readOnlyArrows, t.board);
  const from = await waitFor('square a2 in view', squareCentre, 'a2');
  const to = await waitFor('square a4 in view', squareCentre, 'a4');
  const empty = await waitFor('square h5 in view', squareCentre, 'h5');
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...from });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'right', buttons: 2, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...to, button: 'right', buttons: 2 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'right', buttons: 0, clickCount: 1 });
  await settle(120);
  const drawn = await call(readOnlyArrows, t.board);
  const arrow = await call(arrowSquares, t.board);
  await mouseClick(empty.x, empty.y);
  await settle(120);
  const cleared = await call(readOnlyArrows, t.board);
  entry.data = { before, drawn, arrow, cleared };
  check(entry, 'read-only board present', 'a number of arrows', before, typeof before === 'number');
  check(entry, 'right-button drag a2–a4 adds one arrow', before + 1, drawn, drawn === before + 1);
  check(entry, 'the new arrow runs a2–a4', 'a2→a4', arrow, arrow?.from === 'a2' && arrow?.to === 'a4');
  check(entry, 'a left click clears it', before, cleared, cleared === before);
}

// ------------------------------------------------------------------ Step 10: live region

async function liveTactics(locale) {
  const t = TEXT[locale];
  const entry = newEntry(report.live, { step: 10, part: 'tactics', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('tactics', 'light', locale, DESKTOP);
  for (let round = 1; round <= 2; round++) {
    await clickSquare('a2');
    await clickSquare('a3');
    await waitFor(`wrong verdict ${round}`, (n) => window.__zzLive.log.flatMap((l) => l.added).filter((a) => a.text.includes('a3')).length >= n, round);
  }
  await clickSquare('f3');
  await clickSquare('f7');
  await waitFor('Kd8', tacticsLiveHas, 'Kd8');
  const state = await liveState();
  entry.data.texts = liveTexts(state);
  entry.data.added = liveNodesAdded(state);
  checkSingleLive(entry, state);
  const texts = [state.regions.find((r) => r.inMain && r.live === 'polite')?.text, ...liveTexts(state)];
  check(entry, 'announces the setup move Qxg5', 'Qxg5', texts.find((x) => x?.includes('Qxg5')) ?? texts, texts.some((x) => x?.includes('Qxg5')));
  const wrongText = `a3 ${t.wrong} ${t.tacticsTurn}`;
  const wrongNodes = liveNodesAdded(state).filter((a) => a.text === wrongText);
  check(entry, 'two distinct nodes for the repeated a2–a3', `2 × "${wrongText}"`, wrongNodes, wrongNodes.length === 2 && wrongNodes[0].node !== wrongNodes[1].node);
  const kd8 = texts.find((x) => x?.includes('Kd8'));
  check(entry, 'announces Kd8 after f3–f7', `…Kd8. ${t.findNext}`, kd8, Boolean(kd8) && kd8.includes(t.findNext));
}

async function liveAnalysis(locale) {
  const t = TEXT[locale];
  const entry = newEntry(report.live, { step: 10, part: 'analysis', locale, theme: 'light', size: DESKTOP.join('x') });
  await openScene('analysis', 'light', locale, DESKTOP);
  await waitFor('move class', () => document.querySelector('[data-testid="move-class"]'));
  // Wait for a class that holds for two seconds; one that keeps changing fails the check.
  let pill = await call(() => document.querySelector('[data-testid="move-class"]').textContent.trim());
  const started = Date.now();
  for (let stable = Date.now(); Date.now() - stable < 2000; ) {
    if (Date.now() - started > TIMEOUT) {
      check(entry, 'class settles for two seconds', `stable within ${TIMEOUT / 1000}s`, pill, false);
      return;
    }
    await sleep(250);
    const now = await call(() => document.querySelector('[data-testid="move-class"]').textContent.trim());
    if (now !== pill) {
      pill = now;
      stable = Date.now();
    }
  }
  let state = await liveState();
  checkSingleLive(entry, state);
  // A literal, not the observed pill: opening on another ply would make both name the same wrong move.
  const expected = `${t.e5Book}. ${t.whiteTurn}`;
  check(entry, 'announces e5, its class and White to move', expected, state.text, state.text === expected);
  const before = state.log.length;
  const depth0 = await call(() => document.querySelector('[data-testid="engine-depth"]').textContent);
  const tabs = await call(() => [...document.querySelectorAll('main [role="tab"]')].map((x) => x.textContent.trim()));
  for (const tab of [tabs[1], tabs[2], tabs[0]]) await clickAt(`tab ${tab}`, byText, ['[role="tab"]', tab, 'main']);
  const depth1 = await waitFor('deeper search', (d0) => {
    const d = document.querySelector('[data-testid="engine-depth"]').textContent;
    return d !== d0 && d;
  }, depth0).catch(() => null);
  const pillAfter = await call(() => document.querySelector('[data-testid="move-class"]').textContent.trim());
  state = await liveState();
  entry.data = { pill, pillAfter, depth0, depth1, texts: liveTexts(state), mutationsAfter: state.log.slice(before) };
  check(entry, 'depth advanced during the check', 'a deeper depth', depth1, depth1 !== null);
  if (pillAfter === pill) {
    check(entry, 'tab changes and depth add no live mutation', 0, state.log.length - before, state.log.length === before);
  } else {
    check(entry, 'class stable during the check', pill, pillAfter, false);
  }
}

// ------------------------------------------------------------------ main

/** The four line-result actions: their row, their own boxes, their icons and whether a label is cut. */
function measureLineActions(labels) {
  const actions = labels.map((label) => [...document.querySelectorAll('main button, main a')].find((el) => el.textContent.trim() === label && el.getClientRects().length > 0) ?? null);
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return { left: +r.left.toFixed(1), right: +r.right.toFixed(1), width: +r.width.toFixed(1) };
  };
  // The grid sits in the workspace's actions row: inside the panel on desktop, under the board on a phone.
  const grid = actions[0]?.parentElement ?? null;
  const row = grid?.parentElement ?? null;
  return {
    found: actions.map(Boolean),
    columns: grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').length : null,
    row: row && box(row),
    page: { scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth },
    items: actions.filter(Boolean).map((el) => ({
      label: el.textContent.trim(),
      ...box(el),
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      icons: [...el.querySelectorAll('svg')].map((svg) => +svg.getBoundingClientRect().width.toFixed(1)),
    })),
  };
}

/**
 * Plays RESULT_LINE to its end in the trainer and checks the four line-result actions at RESULT_SIZES:
 * inside their row with no horizontal overflow, every icon at least 14px wide, no label cut.
 */
async function lineResult() {
  const t = TEXT['pt-BR'];
  const lineId = `${OPENING}:${RESULT_LINE.join(' ')}`;
  for (const size of RESULT_SIZES) {
    const file = `light-line-result-${size.join('x')}.png`;
    const entry = newEntry(report.captures, { step: 'phase', scene: 'line result', theme: 'light', locale: 'pt-BR', size: size.join('x'), file });
    await viewport(size);
    await restore('light', 'pt-BR');
    await navigate(`/openings/${OPENING}/train?line=${encodeURIComponent(lineId)}`);
    await fontsReady();
    await SCENES.trainSetup.ready(t);
    await clickAt('Start training', byText, ['button', t.startTraining, 'main']);
    const chess = new Chess();
    for (const [ply, san] of RESULT_LINE.entries()) {
      const move = chess.move(san);
      // White is the app: wait for its move to be read out, then play Black's reply on the board.
      if (ply % 2 === 0) {
        await waitFor(`${san} played by the opponent`, trainTurn, t.opponentPlayed(`${ply / 2 + 1}.${san}`), t.board);
        continue;
      }
      await clickSquare(move.from, { scroll: false });
      await clickSquare(move.to, { scroll: false });
    }
    await waitFor('the line result', (s) => [...document.querySelectorAll('main button')].some((b) => b.textContent.trim() === s && b.getClientRects().length > 0), t.lineActions[0]);
    await settle();
    await call(() => window.scrollTo(0, 0));
    await settle(100);
    await screenshot(file);
    entry.data.file = join(outDir, file);
    const m = await call(measureLineActions, t.lineActions);
    entry.data.lineActions = m;
    check(entry, 'four line-result actions', [true, true, true, true], m.found, m.found.every(Boolean));
    const columns = RESULT_COLUMNS[size.join('x')];
    check(entry, 'line-result columns', columns, m.columns, m.columns === columns);
    const outside = m.items.filter((a) => !m.row || a.left < m.row.left - 0.5 || a.right > m.row.right + 0.5).map((a) => a.label);
    check(entry, 'line-result actions inside their row, no horizontal overflow', { outside: [], scrollWidth: `<= ${m.page.clientWidth}` }, { outside, scrollWidth: m.page.scrollWidth }, outside.length === 0 && m.page.scrollWidth <= m.page.clientWidth);
    const thin = m.items.filter((a) => a.icons.some((w) => w < 14)).map((a) => ({ label: a.label, icons: a.icons }));
    check(entry, 'line-result icons at least 14px wide', [], thin, m.items.some((a) => a.icons.length > 0) && thin.length === 0);
    const cut = m.items.filter((a) => a.scrollWidth > a.clientWidth).map((a) => ({ label: a.label, scrollWidth: a.scrollWidth, clientWidth: a.clientWidth }));
    check(entry, 'line-result labels whole', [], cut, cut.length === 0);
    console.log(`${file}: ${entry.checks.filter((c) => !c.pass).length} failing checks`);
  }
}

async function main() {
  // Before the profile exists, so a missing Chrome leaves nothing behind.
  const binary = chromeBinary();
  const profile = mkdtempSync(join(tmpdir(), 'zz-capture-chrome-'));
  const chrome = spawn(
    binary,
    [
      '--headless=new',
      '--remote-debugging-address=127.0.0.1',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      '--hide-scrollbars',
      '--mute-audio',
      '--force-color-profile=srgb',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--disable-background-timer-throttling',
      'about:blank',
    ],
    { stdio: 'ignore' },
  );
  // A binary that cannot start emits 'error' instead of throwing; unheard, it would crash Node.
  const failedToStart = new Promise((_, reject) => {
    chrome.once('error', (error) => reject(new Error(`Chrome did not start: ${error.message}`)));
  });
  failedToStart.catch(() => {}); // read by the race below
  let ws;
  const abort = () => {
    chrome.kill('SIGTERM');
    rmSync(profile, { recursive: true, force: true });
    process.exit(130);
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, abort);
  try {
    const [port] = (await Promise.race([waitForFile(join(profile, 'DevToolsActivePort'), TIMEOUT), failedToStart])).split('\n');
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    report.chrome = version.Browser;
    // A page of our own, rather than the start page Chrome may still be replacing.
    const page = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('DevTools WebSocket did not open')), TIMEOUT);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener('error', () => { clearTimeout(timer); reject(new Error('DevTools WebSocket failed')); }, { once: true });
    });
    cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Accessibility.enable');
    // Headless Chrome stops answering when focus leaves the page for the (absent) browser UI.
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: INIT_SCRIPT });
    cdp.on('Runtime.exceptionThrown', (p) => report.console.push({ type: 'exception', text: p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text }));
    cdp.on('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error' || p.type === 'warning') report.console.push({ type: p.type, text: p.args.map((a) => a.value ?? a.description).join(' ') });
    });
    await reducedMotion(false);

    await calibrateContrast();
    await captureMatrix();
    for (const [label, run] of [
      ['today phone (en)', todayPhoneEn],
      ['drills phone', drillsPhone],
      ['review phone', reviewPhone],
      ['review fit', reviewFit],
      ['games tabs', gamesTabs],
      ['openings fit', openingsFit],
      ['line result', lineResult],
      ['openings phones', phonesOpenings],
      ['contrast overlays', contrastOverlays],
      ['tab sweeps', tabSweeps],
    ]) {
      try {
        await run();
      } catch (error) {
        const entry = newEntry(report.captures, { step: 'phase', scene: label });
        check(entry, `${label} completes`, 'no error', String(error.message ?? error), false);
      }
      console.log(`${label}: done`);
    }
    for (const locale of ['pt-BR', 'en']) {
      const liveEntry = newEntry(report.live, { step: 10, part: 'play', locale, theme: 'light', size: DESKTOP.join('x') });
      for (const [label, run] of [
        ['shell keyboard', () => keyboardShell(locale)],
        ['analysis keyboard', () => keyboardAnalysis(locale)],
        ['play keyboard and live', () => keyboardPlay(locale, liveEntry)],
        ['board traversal', () => boardTraversal(locale)],
        ['review arrows', () => reviewArrows(locale)],
        ['play fit', () => playFit(locale)],
        ['tactics live', () => liveTactics(locale)],
        ['analysis live', () => liveAnalysis(locale)],
        ['games keyboard', () => keyboardGames(locale)],
        ['games live', () => liveGames(locale)],
        ['openings keyboard', () => keyboardOpenings(locale)],
        ['openings live', () => liveOpenings(locale)],
      ]) {
        try {
          await run();
        } catch (error) {
          const entry = newEntry(report.keyboard, { step: label.includes('live') ? 10 : 9, part: label, locale });
          check(entry, `${label} completes`, 'no error', String(error.message ?? error), false);
        }
        console.log(`${locale} ${label}: done`);
      }
    }
  } finally {
    ws?.close();
    // A Chrome that died from a signal has `signalCode` set and `exitCode` null, and its 'exit' has fired.
    // One that never started has no pid.
    const exited = () => chrome.pid === undefined || chrome.exitCode !== null || chrome.signalCode !== null;
    if (!exited()) {
      const gone = new Promise((resolve) => chrome.once('exit', resolve));
      chrome.kill('SIGTERM');
      await Promise.race([gone, sleep(5000)]);
      if (!exited()) {
        chrome.kill('SIGKILL');
        await Promise.race([gone, sleep(5000)]);
      }
    }
    rmSync(profile, { recursive: true, force: true });
  }

  const expectedFiles = THEMES.flatMap((theme) => [
    ...Object.keys(SCENES).flatMap((scene) => SIZES.map(([w]) => `${theme}-${scene}-${w}.png`)),
    `${theme}-wrong-390.png`,
    `${theme}-drill-wrong-390.png`,
    `${theme}-train-wrong-390.png`,
  ]);
  // Only images written by this run count: an old PNG left in the directory is stale, not present.
  const startedAt = Date.parse(report.startedAt);
  const stale = expectedFiles.filter((f) => existsSync(join(outDir, f)) && statSync(join(outDir, f)).mtimeMs < startedAt);
  const missing = expectedFiles.filter((f) => !existsSync(join(outDir, f)) || stale.includes(f));
  report.images = { expected: expectedFiles.length, missing, stale };
  if (missing.length) report.failures.push({ name: 'missing captures', expected: expectedFiles.length, observed: missing, pass: false });
}

let exitCode = 0;
try {
  await main();
} catch (error) {
  report.failures.push({ name: 'run', observed: String(error.stack ?? error), pass: false });
}
report.finishedAt = new Date().toISOString();
writeFileSync(join(outDir, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
if (report.failures.length) {
  exitCode = 1;
  console.error(`${report.failures.length} failing checks; see ${join(outDir, 'report.json')}`);
  for (const f of report.failures) console.error(`- ${[f.scene ?? f.part, f.theme, f.locale, f.size].filter(Boolean).join(' / ')}: ${f.name}`);
} else {
  console.log(`all checks passed; ${join(outDir, 'report.json')}`);
}
process.exit(exitCode);
