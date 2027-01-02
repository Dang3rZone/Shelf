# Make a read along book

Shelf can light up each sentence while you hear it. For that it needs one EPUB with the text, the sound and the time of every sentence. You make it on your computer from an ebook and its audiobook, with [the aligner of Storyteller](https://www.npmjs.com/package/@storyteller-platform/align). It's free, and everything stays on your computer.

You need an EPUB and an audiobook of the same edition, both without DRM. An abridged audiobook won't fit.

## 1. Install what it needs

[Node.js](https://nodejs.org) 24 or later and [FFmpeg](https://ffmpeg.org/download.html). Check them in a terminal:

```sh
node --version
ffmpeg -version
```

## 2. Install the aligner

Make a folder called `booksync` with a file called `package.json` in it:

```json
{
  "private": true,
  "dependencies": {"@storyteller-platform/align": "0.2.16"},
  "overrides": {"onnxruntime-node": "1.31.1"}
}
```

The last line matters: without it this version installs two copies of a library and crashes. Then, in that folder:

```sh
npm install
```

On Linux it can start to download big files for NVIDIA cards. `ONNXRUNTIME_NODE_INSTALL=skip npm install` leaves them out.

## 3. Make the book

Put the ebook in the same folder as `book.epub`, and the audio files in a folder called `audio`, even when it's only one. For a book in Spanish:

```sh
npx align --ctc --autoupgrade --model quartznet15x5 --language es --audiobook audio --epub book.epub --output read-along.epub
```

For one in English it's `--language en`, and the same with the code of other languages. If it says it has no model for yours, leave out `--model quartznet15x5`: the default one knows any language.

The first time it downloads the model. To try it first, put only the first chapter in `audio`.

## 4. Copy it to the PS5

Rename `read-along.epub` if you like and copy it to your `shelf` folder. It's a book with the mark Audio, and it opens with the sentence you hear lit up. Down picks another sentence, and Cross plays from it.

If the light is ahead of the voice or behind it, the audiobook is probably another edition.
