# DESIGN.md

How Shelf works and looks, and the limits that are there on purpose. Change this file in the same PR as the code it describes. What isn't built yet names its issue.

## What Shelf is
Shelf reads ebooks, plays audiobooks, or does both at once with the spoken sentence highlighted. A book with only text or only audio works on its own.

- It's a native app, because the PS5 browser can't play audio files and sound from a payload can't be heard.
- MuPDF lays out and draws the books and FFmpeg plays the audio. The app shows what they give it and never lays out book text itself.
- PS5 React is only the shell.
- Circle goes back. On the shelf it closes Shelf.

## Finding books
- Every drive can have one folder called `shelf`: in `/data`, and at the top of extended storage, the M.2 and USB drives. A drive that's missing is skipped. Shelf looks again every 3 seconds while the shelf is on screen, so books and drives come and go by themselves. A file whose size changed is read again, because it can still be on its way.
- The files right in it are the books, told apart by their name: `.epub`, `.m4b`, `.m4a` and `.mp3`.
- The sounds in a folder are one book, in the order of their names with 2 before 10. It gets the title of their album, or the folder's name, and a picture in there is its cover, one called cover, folder or front first. Folders inside a folder aren't read.
- An ebook and an audiobook with the same name on the same drive are one book, and so are an audiobook's folder and the only ebook in it (`app/pair.js`). An EPUB with its own sound needs no other. Square separates them, when they aren't the same book, and puts them together again from either one. `/download0/apart.json` has the separated ones.
- Titles, authors and covers come from the files. A book that doesn't say its title gets its file's name.
- They're read on a thread of their own, next to the open book, because a cover takes too long for one frame. Only the covers around the selected one are kept, so 200 books take no more memory than 40.

## Your place
- `/download0/places.json` has the last opened book and the place in each one. An update of Shelf leaves it alone.
- It's saved every 5 seconds while a book is open and when you leave it, in a new file that then takes the old one's name, so a console without power loses 5 seconds and never the file.
- A book is known by its name in the `shelf` folder, without the drive. It keeps its place on another USB port, and copies on several drives share it.
- Sound keeps its second, counted from the start of the first file when there are several. Text keeps the first word of the page, by its number in its file of the book, because the pages change with the size of the text. Changing the look and back leaves you on the same page.
- Bookmarks are in the same file and keep the same things. In a book with its sound they have both, so they work in every mode.
- An ebook and its audiobook apart keep a place and bookmarks each, so separating them loses nothing.
- How the pages look and how fast you read are in files of their own, for all the books.
- A book is finished on its last page or with less than 10 seconds of sound left, and then starts again when you open it.

## Updates
- `app/update.js` asks GitHub for the latest release when Shelf opens. The version it has is in `app/assets/version`, which CI writes for a release. Any other build says `dev` and never asks.
- Without internet, or with no newer release, the shelf says nothing about it.
- The release is downloaded into `.update` in Shelf's own folder, checked against the checksum GitHub gives, and unpacked there. Only then do its files take the place of the old ones, `eboot.bin` last, and Shelf starts again. If one can't be moved, they all go back. The next start deletes `.update`.
- A new version that can't start, or a power cut during that last step, needs Shelf copied by hand again.
- `patches/console-https.patch`: the framework's downloads need more access than an app gets, and curl can't look up names in an app. Sony's own HTTP library, which the framework uses on the PS4, works, and so do the console's certificates. An app isn't allowed to call `lstat` either, so `stat` takes its place.

## Books
- `native/book.c` keeps one book open. A page is a picture as big as it is on screen, so text is sharp on a 4K TV too.
- The page's colours, margins and line height win over the book's own styles, or a book with black text would have nothing to read on a dark page. Books get Literata for every font they don't bring. With Atkinson Hyperlegible, all of a book but its code gets it.
- A change of look lays out the whole book again. That's 0.4 seconds on a computer for one of 3,000 pages.
- MuPDF never makes a picture bigger than the page. `native/mupdf.patch` leaves the description of one it can't show, and lets the page's colours win over the ones written inside the text.
- Only EPUB is built in, with no fonts for Chinese, Japanese, Korean and other scripts Literata doesn't have.
- `patches/book.patch` builds `native/` into the app. MuPDF and the framework both bring HarfBuzz, so `native/build.sh` makes one object that hides MuPDF's.

## Audio
- The framework's `<Video>` plays the audio in an element of one pixel. Its position comes from what the sound output has played, so it's what you hear right now.
- `patches/audio-with-cover.patch`: a cover inside an audio file counted as a video, and the player waited for its next picture after every skip, so the sound never came back.
- `patches/playback-speed.patch`: a `rate` from 0.5 to 2 for the framework's `<Video>`, through FFmpeg's `atempo`, which keeps the pitch of the voice. Its clock counts in seconds of the file, so the position and the highlight stay right. Shelf offers 0.75 to 2, and each book remembers its own.
- An mp3 can be silent for a moment after a skip, up to about 0.13 seconds at 32 kbps. The position stays right.

- A book of several files plays them one after another. Each is a chapter, unless it has chapters of its own. Its length is the sum of what each file says, so an mp3 that gets its own length wrong moves the ones after it.

## Read along
- A book with sound is an EPUB 3 with Media Overlays: a file per chapter says which element is read when.
- MuPDF already knows where each word of an element is, so the highlight needs no text search and a repeated sentence is never mixed up. It keeps that to itself, so `native/book.c` uses its private headers, which fit only the commit in `native/build.sh`.
- The timings say nothing about pages. A sentence that goes on to the next page turns it by how many of its letters come before.
- Its audio files play one after another as one sound. They play from their place inside the book: `patches/sound-in-book.patch` lets the player open a part of a file, with FFmpeg's `subfile`, and `native/mupdf.patch` says where the part is.
- One that's compressed in there can't be played that way, so it's copied to `/download0`, one at a time. The console gives the app 256 MB there (`downloadDataSize`), and no `/temp0`. A file is copied at once, so a big one holds the screen for a moment.
- The voice goes on while you pick a sentence, and the page stays with the one you picked until you play it or go back.
- A new sentence draws the page again. Between sentences the last one stays lit.

## Changing modes
- A book with timings goes to the exact sentence. From a page to its sound that's the first sentence that starts on it, unless the voice was on that page already.
- Without timings, when the sound is another file, it goes to the start of the same chapter. Chapters match by their title or their number, in digits, Roman or words in English and Spanish, and in order. A match has to be at about the same part of both, within 10 percent, and half of the chapters of the shorter list have to match, because forty tracks with numbers aren't the chapters of a book.
- When the chapters don't match, it goes to the same part of the book, as far as its pages go.
- Changing back without moving returns to where you were: the same chapter or 1 percent of the book is as near as this can tell.

## Look
The book lights the room: the selected cover, blurred and darkened, is the background of every screen. Copper is the progress and the underline of the spoken sentence.

Sizes here are for 1920x1080. Tailwind classes count on a screen 1280 wide, so divide by 1.5.

| Colour | Value |
| --- | --- |
| Text | #F2F0EB, secondary text the same at 72 percent |
| Copper | #C8793A, with #141210 for text on it |
| Room without a cover | #111315 |
| Page | #EAE4D9 with #1F1B17 for its text, sepia #DFC9A0 with #33220F, dark #1B1D1F with #D9D4CA |

- Literata for titles and books, Atkinson Hyperlegible for the interface.
- No text under 28 px. The TV is far away. And none over 100 px: the framework can't make bigger letters for a 4K TV.
- Movement uses springs, and backgrounds crossfade. The framework can't draw drop shadows or animate colours, and only scales things up to 512 px.

## Dock
On the shelf: Books and Audiobooks, apart, top right, with L2 and R2 at their ends. A book with its sound is a book.

In a book that has text and sound: Listen, Read and Together, bottom centre, with a copper pill that slides behind the active one and L2 and R2 at its ends. Together is dimmed and skipped when the sound is another file, and a line over the dock says why. It's always there in Listen. Over a page it shows for 2 seconds when the book opens and after L2 or R2, and not after other buttons, because it would cover the text at every turn of a page. Circle goes to the shelf, so the shelf isn't in it. A book opens in the mode you left it in.

## Screens
- **Shelf**: a grid of 8 covers by 3 rows, by title, as many as a TV across the room can show. The selected one has a light frame, and its title is on top, always there: 63 px, 36 px in two lines when it's long. Then the author, the time left (or how far you are, without sound) and a mark for a book with sound. A copper line on the cover shows the progress. The last opened book starts selected, among the books or the audiobooks.
  - It was one row of big covers at first. Finding a book in it took too long.
  - Covers fit in 180x270 and none is cropped, so an audiobook's square cover is lower. They're drawn at the size they have on screen, because anything else is slow to move.
  - The row above and the one below are ready before they slide in.
  - The room is the cover made tiny, a third as bright and big again. It waits until you stop on a book. The GPU draws it (`<Image layer>`).
  - A book without a cover is a copper one with its title.
- **Listen**: the cover fits in 450x678 on the left. On the right the book, the chapter at 63 px, and the time left in both. The chapters are spines on a copper shelf, each as wide as it is long. Finished ones are copper, the current one is taller and fills up. With many chapters the gaps shrink before the spines do. Play is much larger than the rest. The chapters, the speed and the sleep timer show their button of the controller, and each opens a list over the right side. Nothing takes the D-pad from skipping: at first Down went to them, and skipping stopped. A book without chapters has one spine and no list of them. The times are those of the book, whatever its speed.
  - The sleep timer counts while the sound plays, so a pause doesn't use it up. The sound gets quieter over the last 10 seconds.
- **Read**: one centred page of 1716x960 by default, with text at 52 px, about 62 characters a line. The other sizes are 44, 60 and 72. Two pages is an option, with text at 65 percent of that size. Serif or sans, three margins, and three colours. What you choose is for every book.
  - Under the page one line says the chapter, the page, the time left and what the buttons do.
  - The time left needs five pages to know how fast you read. A page that took longer than 5 letters a second was left open, and one faster than 60 was skipped, so they don't count. It goes by the size of the text around the page, not of every chapter.
  - Triangle opens the contents, and Right from there the bookmarks. Listen has its chapters and bookmarks the same way. A copper ribbon hangs on a page with a bookmark, and over its place on the chapters in Listen.
  - Down goes along the links of the page, each in a copper frame, and Cross follows one. Circle then goes back to it before it goes back to the shelf.
- **Together**: the same page as Read, always one, following the voice. The spoken sentence is at full strength with a 4 px copper underline, the rest at about 38 percent. One slim line shows the play state and the time. Up and Down pick another sentence, on other pages too, which then is the lit one. Cross plays from it, and Circle goes back to the voice.

- **About**: Options on the shelf opens it, over the right side: who made Shelf, where to leave a star, ask for something or report a bug, and a coffee. The PS5 can't open links, so each address has its QR code. The credits are in the README and the app's `notices` folder. Nothing about it shows while you read or listen.

## Controls
| Button | Does |
| --- | --- |
| L2, R2 | books or audiobooks on the shelf, change mode |
| L1, R1 | a screen of books on the shelf, change chapter in Listen (L1 goes to the start of this one first, after 3 seconds), turn the page in Read |
| D-pad | move over the shelf, skip 30 seconds in Listen, turn the page in Read, up and down for its links, skip 10 seconds in Together, up and down for its sentences |
| Triangle | chapters and bookmarks in a book, a newer release on the shelf |
| Options | about Shelf on the shelf, the sleep timer in Listen, how the pages look in Read |
| Cross | open or play, follow a link in Read, play from the sentence you picked in Together |
| Square | the speed in Listen and Together, one or two pages in Read, separate an ebook from its audiobook on the shelf |
| Circle | go back |

Every control has to be reachable with a controller.

## Not planned
- Listening during a game: starting a game closes every app.
- Books with DRM.
- Making the timings of a book and its audio on the console: it needs speech recognition, so a PC does it ([docs/read-along.md](docs/read-along.md)).
- PDF, comics and audiobook servers, unless people ask for them.
