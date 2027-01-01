# DESIGN.md

How Shelf works and looks, and the limits that are there on purpose. Change this file in the same PR as the code it describes. What isn't built yet names its issue.

## What Shelf is
Shelf reads ebooks, plays audiobooks, or does both at once with the spoken sentence highlighted. A book with only text or only audio works on its own.

- It's a native app, because the PS5 browser can't play audio files and sound from a payload can't be heard.
- MuPDF lays out and draws the books and FFmpeg plays the audio. The app shows what they give it and never lays out book text itself.
- PS5 React is only the shell. #4 decides if Shelf stays on it.
- Circle goes back. On the first screen it closes Shelf.

## Books
- `native/book.c` keeps one book open. A page is a picture as big as it is on screen, so text is sharp on a 4K TV too.
- The page's colours, margins and line height win over the book's own styles. Books get Literata for every font they don't bring.
- Only EPUB is built in, with no fonts for Chinese, Japanese, Korean and other scripts Literata doesn't have.
- `patches/book.patch` builds `native/` into the app. MuPDF and the framework both bring HarfBuzz, so `native/build.sh` makes one object that hides MuPDF's.

## Audio
- The framework's `<Video>` plays the audio in an element of one pixel. Its position comes from what the sound output has played, so it's what you hear right now.
- `patches/audio-with-cover.patch`: a cover inside an audio file counted as a video, and the player waited for its next picture after every skip, so the sound never came back.
- An mp3 can be silent for a moment after a skip, up to about 0.13 seconds at 32 kbps. The position stays right.
- Until the shelf lists books (#6), the app opens `app/books/quijote.epub`, then the two files in `app/audio/`. The tone changes at 0:10 and 0:40, so the position can be checked by ear. A `test.epub` put in `books/` comes first. Its name is fixed because the console can't list the app's own folder.

## Read along
- A book with sound is an EPUB 3 with Media Overlays: a file per chapter says which element is read when.
- MuPDF already knows where each word of an element is, so the highlight needs no text search and a repeated sentence is never mixed up. It keeps that to itself, so `native/book.c` uses its private headers, which fit only the commit in `native/build.sh`.
- The timings say nothing about pages. A sentence that goes on to the next page turns it by how many of its letters come before.
- Its audio files are copied out of the book to `/download0` one at a time, because they can be compressed in there. The console gives the app 256 MB there (`downloadDataSize`), and no `/temp0`. A file is copied at once, so a big one holds the screen for a moment.
- A new sentence draws the page again. Between sentences the last one stays lit.

## Look
The book lights the room: the selected cover, blurred and darkened, is the background of every screen. A copper line is the shelf, the progress and the underline of the spoken sentence.

The book's page has its look already. Around it is still a test screen, without the dock and the cover behind.

Sizes here are for 1920x1080. Tailwind classes count on a screen 1280 wide, so divide by 1.5.

| Colour | Value |
| --- | --- |
| Text | #F2F0EB, secondary text the same at 72 percent |
| Copper | #C8793A, with #141210 for text on it |
| Room without a cover | #111315 |
| Page | #EAE4D9 with #1F1B17 for its text |

- Literata for titles and books, Atkinson Hyperlegible for the interface.
- No text under 28 px. The TV is far away.
- Movement uses springs, and backgrounds crossfade. The framework can't draw drop shadows or animate colours.

## Dock
Shelf, Listen, Read and Together, bottom centre, with a copper pill behind the active one and L2 and R2 at its ends. A mode the book can't do is dimmed and skipped. It hides while reading, and any button brings it back for about 2 seconds.

## Screens
- **Shelf (#6)**: covers stand on a copper line that runs off both sides. The selected one is in the middle at 414x620, the others are 254x380. Its title is on top at 112 px, smaller when it's long and never cut, then the author, the time left and marks for text and audio. The last opened book starts selected.
- **Listen (#7)**: the cover at 452x678 on the left and the chapter title at 74 px. The chapters are spines on a shelf, each as wide as it is long. Finished ones are copper, the current one is taller and fills up. With many chapters the gaps shrink before the spines do.
- **Read (#12, #14)**: one centred page by default, with text at 52 px, about 62 characters a line. The other sizes are 44, 60 and 72. Two pages is an option, and the choice is remembered.
- **Together (#18)**: the same page as Read, following the voice. The spoken sentence is at full strength with a 4 px copper underline, the rest at about 38 percent. One slim line shows the play state and the time.

## Controls
| Button | Does |
| --- | --- |
| L2, R2 | change mode |
| L1, R1 | change chapter in Listen, turn the page in Read |
| Left, right | skip 30 seconds in Listen, turn the page in Read |
| Down | reach speed and sleep in Listen |
| Cross | open or play, play from a sentence in Together |
| Square | one or two pages in Read |
| Circle | go back |

Every control has to be reachable with a controller.

## Not planned
- Listening during a game: starting a game closes every app.
- Books with DRM.
- Matching a book to its audio on the console: it needs speech recognition, so a PC does it (#21).
- PDF, comics and audiobook servers, unless people ask for them.
