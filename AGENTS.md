# AGENTS.md

How to work on Shelf, for people and coding agents. Read this first, then DESIGN.md.

Shelf is a PS5 app for ebooks and audiobooks, written in React. The framework is [PS5 React](https://github.com/JVK3R/ps5-react): `shelf.sh` fetches it at a pinned commit into `.ps5-react/`, which git ignores. Its docs are in `.ps5-react/docs/`.

- `app/` is the app: `shelf.jsx` with the shelf, `book.jsx` with an open book and its modes, `reader.jsx` with the pages, `epub.js` that opens an EPUB and its sound, `look.jsx` with the ways they can look, `player.jsx` with the player, `library.js` that finds the books, `pair.js` that matches an ebook with its audiobook, `places.js` that keeps your place in them, `update.js` that installs a new version, the Tailwind theme, fonts, the tile's icon in `sce_sys/` and `app.json` (title ID PPSA99817). Everything in `app/notices/` ships with it, so the license of a bundled font goes there.
- `shelf.sh` holds the framework's commit. Updating it is changing that line.
- `native/` is our C and C++: `book.c` opens, lays out and draws a book with MuPDF and finds the sentence being read, `shelf.c` and `shelf_audio.c` read what the shelf shows about a book, `book_api.cpp` and `shelf_api.cpp` give it all to JavaScript, and `build.sh` holds MuPDF's commit and builds it.
- `patches/` holds our changes to the framework, applied to it in name order. DESIGN.md says why each one is there.

## Commands

The packages to install are in `.github/workflows/ci.yml`, plus Node 20 and Python 3.12 or later.

- `./shelf.sh dev` opens the app on the computer and restarts it on every save. Its books go in `.ps5-react/.build/app/sandbox/data/shelf/`. Arrows are the D-pad, Enter is Cross, Backspace is Circle.
- `./shelf.sh test` starts the app with a shelf of its own, the 200 books of `test/library.py`. It listens to a synced copy of the sample book made by `test/sync.py`, turns a page of the sample book, plays both tones files with skips and a pause, goes along the shelf, and starts the app again. `test/shelf.py` checks the shelf and the player's chapters, `test/places.py` the saved places, `test/update.py` the updates, `test/together.py` the highlight, `test/pages.py` the book's text, fonts and screenshots, `test/read.py` a book in every size, font and colour, `test/pair.mjs` and `test/modes.py` the books that are two files and the change between modes, and `test/tones.py` the recorded sound.
- `./shelf.sh build` makes the PS5 app in `.ps5-react/dist/PPSA99817/`.

The first run also builds the framework's dependencies, which takes a while.

## Install and release

A tag like `v0.2.0` makes CI publish a release with `shelf.zip`, with the tag's message as its notes. Shelf shows them before an update.

CI uploads the PS5 app as the `shelf-ps5` artifact. Copy the whole folder to `/data/homebrew/PPSA99817` on the console, and the game loader adds its tile.

## How we work

- Every change starts from an issue. For a new idea, open one first and wait for an answer before writing code.
- One branch and one PR per issue, from `main`, with `Closes #N` in the description.
- DESIGN.md says how Shelf works and looks. When a change makes it untrue, update it in the same PR.
- Every fix or feature comes with a test. Take the change out once and check that the test fails.
- `./shelf.sh test` and `./shelf.sh build` pass before the PR.
- The computer is not a console. Say what was tried on a PS5 and what wasn't.
- Smallest correct diff: reuse before writing, no dead code, no new dependency without asking first. Its license goes in `app/notices/`.
- Name other projects only when Shelf depends on them or uses their code.
- Only the maintainer changes the version and makes releases.
