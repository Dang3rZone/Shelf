# Shelf

Read ebooks and listen to audiobooks on a jailbroken PS5, or do both at once with each sentence lit up as you hear it.

## What it does

- **Shelf**: your books and your audiobooks with their covers, each in a grid of their own. New files show up by themselves.
- **Read**: one page or two, four text sizes, two fonts, three margins, and light, sepia or dark pages. It has the table of contents, links, pictures and the time you have left.
- **Listen**: chapters, 30 second skips, speed from 0.75x to 2x and a sleep timer.
- **Together**: the page follows the voice and each sentence lights up. Pick any sentence and play from it.
- **One book, two files**: an ebook and its audiobook become one book. Change between reading and listening and keep your place.
- **Your place and your bookmarks** are kept in every book.
- **Updates**: when a new version is out, press Triangle on the shelf.

It's made for the controller and for a TV across the room, in 4K too. It works without internet and has no account.

## Install

1. Download `shelf.zip` from the [latest release](https://github.com/Dang3rZone/Shelf/releases/latest) and unpack it.
2. Copy the `PPSA99817` folder to `/data/homebrew` on the console. The game loader adds its tile.

From then on Shelf updates itself. It's tested on an original PS5 with firmware 13.

## Your books

Put them in a folder called `shelf` in `/data`, or at the top of a USB or M.2 drive.

| What | Files |
| --- | --- |
| Ebooks | `.epub` |
| Audiobooks | `.m4b`, `.m4a` or `.mp3`, or a folder of them for one book |
| Read along books | `.epub` with its sound inside |

- To make an ebook and its audiobook one book, give them the same name, like `Heroes.epub` and `Heroes.m4b`, or put the ebook in the audiobook's folder. L2 and R2 change between reading and listening.
- To see the sentences light up, [make a read along book](docs/read-along.md) on your computer.
- Books with DRM don't open. PDF isn't supported.

## Help

Found a bug or miss something? [Open an issue](https://github.com/Dang3rZone/Shelf/issues). [DESIGN.md](DESIGN.md) says how Shelf works and [AGENTS.md](AGENTS.md) how to build it.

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
