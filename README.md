# Shelf

A PS5 app to read ebooks, listen to audiobooks, or do both at once with the spoken sentence highlighted.

Put your books in a folder called `shelf` in `/data`, or at the top of a USB or M.2 drive: `.epub`, `.m4b`, `.m4a` and `.mp3` files. A folder of audio files is one book.

An ebook and its audiobook become one book when they have the same name, like `Heroes.epub` and `Heroes.m4b`, or when you put them in a folder together. L2 and R2 change between reading and listening and keep your place. To see every sentence light up as you hear it, [make a read along book](docs/read-along.md) on your computer.

## Install

Unpack `shelf.zip` from the [latest release](https://github.com/Dang3rZone/Shelf/releases/latest) and copy the `PPSA99817` folder to `/data/homebrew` on the console. The game loader adds its tile. From then on Shelf updates itself: when a new version is out, press Triangle on the shelf.

It's at an early stage. [DESIGN.md](DESIGN.md) says where it's going, and [AGENTS.md](AGENTS.md) how to build it.

## Made by Dang3rZone

If you like the app, give it a star here on GitHub.

## Credits

- [MuPDF](https://mupdf.com), by Artifex Software, lays out and draws the books. AGPL-3.0.
- [FFmpeg](https://ffmpeg.org) plays the audio. LGPL-3.0.
- [PS5 React](https://github.com/JVK3R/ps5-react), created by half144 and PS5 React contributors, is the app's shell. GPL-3.0.
- [Literata](https://github.com/googlefonts/literata), by The Literata Project Authors, is the font of the books. OFL-1.1.
- [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont), by the Braille Institute of America, is the font of everything else. OFL-1.1.
- The sample chapter in `test/` is from Don Quijote de la Mancha by Miguel de Cervantes, in the public domain.

Shelf is under the [AGPL-3.0](LICENSE). The licenses of everything inside it ship in the app's `notices` folder.
