# Shelf

A PS5 app for ebooks and audiobooks, written in React. The framework is [PS5 React](https://github.com/JVK3R/ps5-react): `shelf.sh` fetches it at a pinned commit into `.ps5-react/`, which git ignores. Its docs are in `.ps5-react/docs/`.

- `app/` is the app: `index.jsx`, the Tailwind theme, fonts, the tile's icon in `sce_sys/` and `app.json` (title ID PPSA99817). Everything in `app/notices/` ships with it, so the license of a bundled font goes there.
- `shelf.sh` holds the framework's commit. Updating it is changing that line.

## Commands

The packages to install are in `.github/workflows/ci.yml`, plus Node 20 and Python 3.12 or later.

- `./shelf.sh dev` opens the app on the computer and restarts it on every save. Arrows are the D-pad, Enter is Cross, Backspace is Circle.
- `./shelf.sh test` starts the app, presses Circle and fails if it doesn't close.
- `./shelf.sh build` makes the PS5 app in `.ps5-react/dist/PPSA99817/`.

The first run also builds the framework's dependencies, which takes a while.

## Install

CI uploads the PS5 app as the `shelf-ps5` artifact. Copy the whole folder to `/data/homebrew/PPSA99817` on the console, and the game loader adds its tile.
