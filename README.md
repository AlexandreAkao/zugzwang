# Zugzwang

[Português](README.pt-BR.md)

Zugzwang is a web app for studying chess in your own browser. You learn openings and defenses, choose how your opponent will respond so you can prepare for it, solve tactics puzzles, play against Stockfish, and review your games to find the mistakes you keep making.

There is no server and no account. Your data stays in the browser's `localStorage`, and the engine (Stockfish 19, the single-threaded *lite* WASM build) runs in a Web Worker.

The interface is available in English and Brazilian Portuguese. Use the **PT | EN** switch to change languages: it sits at the bottom of the sidebar on desktop and in the **More** sheet on mobile. On your first visit the app follows your browser's language (any `pt*` language gives Portuguese, anything else gives English), and after that it remembers your choice. Moves are shown in figurine notation (♘f3, ♖d8#), so they read the same in both languages.

Next to the language switch is the theme setting: **System** (the default, follows your operating system), **Light** or **Dark**. The app remembers your choice.

## Features

- **Today** (`/`): your progress in openings, tactics and game reviews, plus your recent games.
  - **Your data**: export a backup of everything the app saved (a JSON file), restore it in this or another browser, or export all your games (Games and Play) as one `.pgn` file.
- **Openings** (`/openings`): 10 courses with 77 lines, each 8 to 16 plies deep.
  - As White: Italian, Ruy Lopez, Queen's Gambit, London System and a 1.e4 repertoire against every defense.
  - As Black: Sicilian Najdorf, Caro-Kann, French, 1...e5 and King's Indian.
  - **Study** walks through the move tree with comments on plans, ideas and traps. At each opponent branch you pick which named variation to follow.
  - **Train** has you play your side while the app plays the opponent. Before you start, you choose how the opponent responds: one specific variation, a subset you check on the tree, or weighted random.
  - When you leave the repertoire, the app says so, puts the piece back and shows the correct move with its explanation. Stockfish compares your move with the book move.
  - Each completed line goes into a spaced-repetition schedule (Leitner, reviews after 1, 3, 7, 14 and 30 days), and a "due today" queue collects the lines to review.
  - Search by name or ECO code.
- **Tactics** (`/tactics`): 722 puzzles from the public Lichess database (CC0), rated 800 to 2200, across 23 themes such as fork, pin, skewer, discovered attack, and mate in 1, 2 and 3.
  - Filter by theme and by difficulty (automatic, easy, medium or hard).
  - Hint and show-solution buttons.
  - Your own puzzle rating goes up and down with your results, and the app tracks your streak and your accuracy per theme.
- **Play** (`/play`): games against Stockfish at 8 levels, from beginner to full strength.
  - Choose your color (white, black or random).
  - Take back moves or resign.
  - Detects checkmate, stalemate and draws.
  - Finished games are saved, and one click opens the review.
- **Analysis** (`/analysis`): a free board with live Stockfish analysis.
  - Eval bar and the top 3 lines (MultiPV), with arrows and the lines in SAN.
  - Shows the search depth.
  - Move list you can step through with the ← → keys. Press F to flip the board.
  - Load a FEN or PGN, or pass `?fen=` or `?pgn=` in the URL.
  - Each move you play gets the same classification as the game review (icon in the move list and on the board) once Stockfish has searched both positions to depth 12. Book and forced moves show up right away.
  - **Classify moves** runs a quick depth-12 pass over a loaded game, with progress and cancel. **Full game review** saves the line to My games and opens its review.
  - A game opened from its review (**Open in analysis**, `?pgn=…&game=<id>`) shows the review's classes for the game's moves, so both screens agree; moves you play off the game are classified on the board, and the engine panel stays live and independent.
- **Games** (`/review`): find out what you get wrong, and in which positions.
  - The review uses one to four workers depending on the device. For long games with spare capacity, a preview lets you explore moves while Stockfish finishes a Normal, Deep or timed analysis. Only completed reviews feed statistics and drills.
  - Use **Pause** and **Resume analysis** to continue in the same browser with the same settings. **Balanced** (depth 12) sits between **Quick** (10) and **Normal** (14, the default). When you reanalyze, the previous review stays available until the new one finishes.
  - Import games by pasting PGN, opening a `.pgn` file, or entering a Lichess or Chess.com username. The app detects which color you played.
  - Stockfish analyzes every move and classifies it chess.com style: Book, Brilliant (a sound sacrifice), Great (the only good move), Best, Excellent, Good, Inaccuracy, Mistake, Miss (failed to punish), Blunder or Forced. Best through Blunder use Lichess-style thresholds on the drop in winning chances; the thresholds of the other classes are documented in `src/features/review/moveClass.ts`. When the PGN carries both players' ratings, the drop in winning chances is measured on a curve for players of that level, with one slope `k` per side: the curve comes from lichess's open game database (CC0), and chess.com ratings are converted with the ChessGoals table. A material floor means a move that gives away a pawn or more is at least an Inaccuracy and one that gives away a piece or more is at least a Mistake, but the floor never makes a move worse than its objective class; moves involving a forced mate are judged on the objective curve, since the calibration has no mate positions. Brilliant also counts a sacrifice won back by a check or by a capture on another square, besides the usual sound sacrifice. Accuracy per side keeps the Lichess formula on the objective curve.
  - Each class has an icon in the move list, on the board and on the eval graph, plus a per-side summary table and a legend. Classes are derived from the cached evaluations, so older reviews get them without re-analysis.
  - The game view shows arrows for the move you played and the best move, an eval bar, a clickable eval graph, the best line for each mistake and a short explanation (hung a piece, missed a mate, allowed a mate, threw away the advantage, and so on).
  - **Where am I going wrong** breaks your mistakes down by game phase, opening, piece moved and recurring pattern. It also shows your accuracy trend and your worst positions, with links to the move in the game and to the analysis board. Each opening links to the matching course, and recurring patterns (hanging pieces, missed tactics, missed or allowed mates) link to tactics puzzles on that theme (`/tactics?theme=hangingPiece`). It counts how many of your opponents' serious mistakes you punished and which kinds you let go. Games against Stockfish are left out of these numbers.
  - **Train my mistakes** turns your own mistakes and blunders into "find the best move" puzzles, with spaced repetition. When your mistake let an opponent's mistake go unpunished, the puzzle shows their move and asks what it left you.
  - Reviews are cached, so reopening a game is instant.

Course pages live at `/openings/<course>` (for example `/openings/italian/study` and `/openings/italian/train`), and a reviewed game at `/review/game/<id>`. Links from older versions with Portuguese paths (`/aberturas/italiana/treinar`, `/taticas`, `/revisao/partida/…`) still work: they redirect to the current URLs.

## Getting started

Requirements: Node.js 22 or later and [pnpm](https://pnpm.io).

```bash
pnpm install   # installs dependencies and copies Stockfish into public/engine/
pnpm dev       # dev server at http://localhost:5173
```

Other commands:

```bash
pnpm build     # production build in dist/
pnpm preview   # serves the production build locally
pnpm test      # tests (Vitest)
pnpm lint      # ESLint
```

### Browser check

`scripts/capture-redesign.mjs` drives a headless Chrome (set `CHROME_BIN` if it is not in the usual place) through the production build. It saves screenshots of Today (with the seed and on a first visit, with no data), the two not-found pages (an unknown address and an unknown opening), the board pages, the games area (list, import, insights, drills and a game review) and the openings area (catalogue, an opening, study, training setup, trainer, and the review queue with lines due, its session after "Revisar 2 linhas", and with nothing due) in both themes and four widths, plus the wrong-move flows of tactics, drills and the trainer on a phone, and checks layout, keyboard and the live region. That is 21 scenes and 174 images: 21 × 4 widths × 2 themes, and the three wrong-move flows in each theme (the English Today, the line results and other extra captures come on top). Each scene waits for something of its own before the capture: the not-found pages wait for their `h1` to read the page's title, and the queue session for the interactive board. On a 390×844 phone the queue session gets the same fit check as the trainer and the drills: no scroll, the board below the top bar and the first line of the feedback above the bottom tabs. A label counts as cut when a clipping ancestor hides part or all of its text. The one exception is the separator "·" that the games list hides at the start of a line: it is marked `data-clip-separator`, its text is measured on its own (not as part of the status it opens), and a marked separator the clip hides entirely is not cut, while a partly hidden one is. The mark must be on the element itself; text under an `aria-hidden` ancestor gets no exception. On Today it also checks a single `h1`, the "Treino do dia" card and, on a 390×844 phone, that "Começar treino" fits on the first screen, that the three stats share one row with their labels whole, and that the players of the first recent game get at least 150px; it repeats Today's checks in English on that phone, in both themes. The first visit must not show "Treino do dia", and it and both not-found pages must have a single `h1` too. On every capture of that matrix it checks that the headings start at `h1` and never skip a level (the rule `expectHeadingOrder` in `src/test/headings.ts` applies in the unit tests, screen-reader-only headings included), and that every action of the page header stays inside the header's box (on the scenes whose header shows actions, `opening`, `queue`, `analysis`, `games` and `insights`, it also fails when it finds none, so a broken lookup cannot pass). It also plays one Caro-Kann line to its end in the trainer and, at 390×844, 1024×768 and 1024×1400 (where the side panel is at its 320px minimum), checks in pt-BR that the four line-result actions are laid out in two columns (one at 1024×1400), stay inside their row with no horizontal overflow, that every icon in them is at least 14px wide and that no label is cut (`scrollWidth <= clientWidth`); it saves `light-line-result-<size>.png`. The seed also puts three Caro-Kann lines in progress, two of them due on the day it is written, so seed and capture on the same day. Three steps, in two terminals:

```bash
mkdir -p /tmp/zz-shots && ZZ_CAPTURE_SEED=/tmp/zz-shots/seed.json pnpm vitest run redesignSeed  # seed data
pnpm build && pnpm preview --host 127.0.0.1 --port 4173 --strictPort                         # keep it running
node scripts/capture-redesign.mjs http://127.0.0.1:4173 /tmp/zz-shots                         # PNGs + report.json
```

It exits 1 when a check fails and lists the failures; `report.json` has the details.

It also checks contrast to WCAG AA. Every visible element with a non-empty text node of its own, and every `svg` icon painted with `currentColor`, must reach 4.5:1 against its background when the text is below 24px (below 18.66px at weight 700 or more), and 3:1 for larger text and for icons. The ink is the computed `color` (`fill` for SVG text), its alpha multiplied by the opacity of the element and its ancestors. The background is composed from the element upwards: each translucent `background-color` over the next, up to the first opaque one, an open dialog's own background, or, last, the `html` background over white; a positioned element also takes the earlier absolutely positioned siblings under its centre (the evaluation bar's fill under its score). A `background-image` on the way makes the case `unknown`: it is counted and listed with its text and path. The only accepted source is the edge shadows of the underlined tab lists (`.tabs-underline`); any other `unknown` fails the capture. Left out: the board (the element named "Tabuleiro de xadrez", an image with an accessible name), disabled controls (`:disabled`, or inside `[aria-disabled="true"]` or `[inert]`), the page behind an open modal dialog (inert while it is open), boxes of 1px or less (`sr-only` text), and anything with `visibility: hidden` or an effective opacity of 0. Before the first scene the script calibrates the measure on two injected samples, `rgb(119,119,119)` on half-white over black (1.13:1) and black on white (21:1), and aborts the round if either is off by more than 0.05. The `contrast` check runs on every capture of the matrix, at the wrong-move verdict of tactics, drills and the trainer, with the data dialog open at 1440px, with the More sheet open at 390px, and in the Game review's Moves list at 1440px with an excellent and then an inaccuracy move selected, all in both themes. The seed's games have neither class, so for that check the script adds one game, 1. a3 a6 2. Ra2 Ra7, with an analysis it writes itself. So that the check cannot pass by measuring nothing, a capture also fails when it measured no text, when the board rule left anything out on a page without a board, or when the measure was scoped to a modal dialog the step did not open (or not scoped to one it did). Each capture's `data.contrast` in `report.json` gives the scope, how many texts and icons were measured, how many were `unknown` (with the list) and how many were left out as board; a failure lists each text with its path, ratio, required ratio, ink and background.

It also sweeps every page by keyboard. Each of the 21 scenes is opened at 1440×900 in both themes and at 390×844 in the light theme; the script puts the focus at the start of the document (the `body`, focused and made unfocusable again), and presses Tab until the focus comes back to the first stop, the skip link, which the first Tab must reach. Past the last control Chrome sends the focus out of the page (`document.activeElement` is `body`) before it wraps: one such step right before the skip link again is the wrap, not a stop; a `body` step anywhere else fails the sweep, and so does not coming back within 120 presses (focus trapped). Every stop must pass four checks. **Ring:** the element matches `:focus-visible` and its outline is not `none`, at least 2px wide, offset at least 2px and in `--zz-accent` (resolved in the current theme), measured once the element's own colour transitions end; `main#main-content` is exempt. **Visible:** after the focus moved, the element's centre is inside the viewport and `document.elementFromPoint` there returns the element or a descendant, not the phone's top bar or bottom tabs (the report names the fixed or sticky box on top). **Not clipped:** the element's box, grown by `outline-offset + outline-width`, fits the padding box of every ancestor that clips it (`overflow` other than `visible` on that axis), following the containing-block chain. **Off the board:** no stop inside an element with `role="img"`, which is how `Board` exposes a read-only board (`role="group"` when it takes moves); stops inside an interactive board are allowed and pass the other three checks. Two kinds of control show their focus elsewhere and are measured there: a visually hidden input (1px, `sr-only`, the PGN file input) on the `label` that wraps it, and an SVG link with no outline (the points of the accuracy trend) on its own shape with an accent stroke at least 2px wide and fully opaque, of which only half the stroke counts past its box. Inside an interactive board only, a focused piece whose outside ring the board's clipped edge would cut takes an inset ring instead (accent, at least 2px wide, `outline-offset` 0 or less), and that passes the ring and clip checks there. The data dialog, opened from the rail at 1440×900 in both themes, gets the same four checks on a full Tab cycle and a full Shift+Tab cycle, both of which must stay inside `dialog[open]` and wrap without a `body` step and meet the same stops in reverse; Escape must close it and give the focus back to the rail button. Each sweep's `data` in `report.json` lists every stop with its role, name, rectangle and the result of each check, and its count of stops. In Play the first move, 1. e4, is made by keyboard: the e2 pawn's tab stop, Space, ArrowUp as many times as it takes dnd-kit (25px a press) to cover two squares (6 on the 79px squares at 1440×900), and Space; the check reads the stored game and requires e2e4, and after the bot's reply the focus must not be on `body`.

### Stockfish

`scripts/copy-engine.mjs` copies the engine files (`stockfish-19-lite-single.js` and `.wasm`, about 1.9 MB) from `node_modules/stockfish` into `public/engine/`. It runs automatically on `install`, `dev` and `build`, and the folder is not tracked by git. Because the build is single-threaded, it doesn't need COOP/COEP headers and works on any static host.

### Tactics puzzles

The puzzles live in `src/features/tactics/puzzles.json`, generated by `node scripts/build-puzzles.mjs`. The script streams the Lichess puzzle dump without downloading the whole file, keeps well-rated, popular puzzles, and picks a balanced sample per theme and rating band. Every puzzle is checked for legal moves.

### Opening book

Book moves are looked up in `src/features/review/bookData.ts`, generated by `node scripts/build-book.mjs` (pass a folder with `a.tsv` … `e.tsv` to skip the download). The script replays every line of the Lichess `chess-openings` dataset and of the app's own courses, and stores the 32-bit hashes of the positions reached (about 8,200 positions, 44 KB). The app loads it on demand, in its own chunk.

### Rating curve

`src/features/review/ratingCurveData.ts` holds the table that lets the review judge moves by rating (a smaller win% slope `k` for lower ratings). It is generated by `node scripts/build-rating-curve.mjs` on the developer's machine only: the build never downloads or processes data. The script needs `curl` and `zstd`. It reads the first 300 MB of each of the four latest monthly lichess dumps (CC0, https://database.lichess.org), keeps games with `[%eval]` and `[%clk]` and fits one smooth curve per speed (bullet, blitz, rapid) by maximum likelihood; the method is §7.2 of `docs/superpowers/specs/2026-12-16-classificacao-por-rating-design.md` and lives in `src/features/review/ratingCalibration.ts`. Only the coefficients are committed, never the games. `node scripts/review-pgn.mjs <pgn> [--depth N] [--multipv N] [--positions file.json] [--out file.json] [--k factor]` is a dev tool that reviews a PGN with the app's pipeline and prints `k` per side, a per-move table, class counts and accuracy.

Arguments: `--months YYYY-MM,…` (default: the four months before this one), `--bytes 300000000` per month, `--files a.pgn,b.pgn.zst` (local files instead of the download), `--out` (default: the data file), `--seed 20261216`, and `--engine-check <n>` with `--engine-depth <d>` (off by default; the official run uses `300` and `12`), which evaluates n games without `[%eval]` with the app's Stockfish and compares its `k` with the one from lichess' evals. Downloads and `calibration-log.txt` (per-band fits with a bootstrap interval, `k` per month, a reliability table and the pipeline check) are cached in `<tmpdir>/zugzwang-rating-curve/`, never in the repository.

Regenerating the table needs `CLASSIFIER_VERSION` and `CLASSIFIER_VERSION_NO_BOOK` (`analyze.ts`) bumped by 2: otherwise the index entries already at the current version are not redone.

### Tests

The test suite replays every opening line and trap with chess.js to make sure every move is legal and every opponent branch is named. It also replays every bundled puzzle. Other tests cover move classification and accuracy math, PGN parsing, the Lichess and Chess.com importers (with fixtures, no network), and the spaced-repetition and rating logic.

## Stack

Vite, React 19 and TypeScript (strict), react-router-dom, [chess.js](https://github.com/jhlywa/chess.js) for rules, PGN and FEN, [react-chessboard](https://github.com/Clariity/react-chessboard) v5, [stockfish](https://www.npmjs.com/package/stockfish) (WASM), Tailwind CSS v4 and Vitest.

## Project structure

```
src/
  components/   Board, EvalBar, AppShell (with the PT | EN switch) and UI components
  i18n/         small in-house i18n (pt-BR/en): locale store, defineMessages, formatters
  engine/       Stockfish UCI wrapper (Web Worker), types, winPercent
  lib/          storage (localStorage), saved games, chess helpers
  features/     each feature keeps its strings in its own messages.ts
    home/       home dashboard
    analysis/   analysis board
    play/       play against Stockfish
    tactics/    tactics trainer (Lichess puzzles)
    openings/   opening and defense trainer
    review/     game import, review, insights and mistake drills
scripts/
  copy-engine.mjs     copies the Stockfish build into public/engine/
  build-puzzles.mjs   builds the tactics puzzle set from the Lichess dump
  build-book.mjs      builds the opening book (hashed positions) for Book moves
  build-rating-curve.mjs  fits the rating curve table (ratingCurveData.ts) from the lichess database
  review-pgn.mjs      dev tool: reviews a PGN with the app's pipeline and prints k per side, a per-move table, counts and accuracy
  lib/node-stockfish.mjs  runs Stockfish under Node for the scripts above
  capture-redesign.mjs  screenshots and browser checks of the redesign (see Browser check above)
```

## License

Zugzwang is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE).

The Stockfish engine is distributed under the GPLv3 (see `node_modules/stockfish/Copying.txt`). The tactics puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles), released under CC0. The opening book uses the [Lichess chess-openings](https://github.com/lichess-org/chess-openings) dataset, also CC0.
