"""Makes a shelf of 200 books: library.py <shelf folder>. In the order they stand on it:

Árbol, without a cover. Broken, which isn't an EPUB. Clock, an m4b that doesn't say its title. Clock two, an mp3 that
does. The sample book and its synced copy. Then Ébano 6 to 199, each with a cover in a colour of its own. The title
of the last one is as long as Shelf shows."""
from pathlib import Path
import shutil
import struct
import subprocess
import sys
from zipfile import ZipFile
import zlib

HERE = Path(__file__).parent
BOOKS = 200
SYNCED, FIRST_COLOURED = 5, 6  # places on the shelf, from 0


def colour(number): return number, 255 - number, 128  # red, green and blue


def png(rgb, width=40, height=60):
    def chunk(kind, data): return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    rows = (b"\0" + bytes(rgb) * width) * height
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(rows)) + chunk(b"IEND", b""))


def epub(path, title, number=None):
    """Odd numbers say which picture is the cover the way EPUB 2 does."""
    cover = "" if number is None else '<item id="front" href="art/front%20cover.png" media-type="image/png"{}/>'.format(
        "" if number % 2 else ' properties="cover-image"')
    with ZipFile(path, "w") as book:
        book.writestr("META-INF/container.xml", '<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>')
        book.writestr("OEBPS/book.opf", f"""<package xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>
<dc:title>{title}</dc:title><dc:creator>José Núñez</dc:creator>{'<meta name="cover" content="front"/>' if cover else ''}
</metadata><manifest><item id="text" href="text.xhtml" media-type="application/xhtml+xml"/>{cover}</manifest>
<spine><itemref idref="text"/></spine></package>""")
        book.writestr("OEBPS/text.xhtml", f"<html><body><p>{title}</p></body></html>")
        if cover: book.writestr("OEBPS/art/front cover.png", png(colour(number)))


def tagged(mp3, **tags):
    """The mp3 with more tags at the start of its ID3v2.4."""
    frames = b"".join(name.encode() + struct.pack(">IH", len(text) + 1, 0) + b"\3" + text.encode() for name, text in tags.items())
    size = sum(byte << 7 * (3 - place) for place, byte in enumerate(mp3[6:10])) + len(frames)
    return mp3[:6] + bytes(size >> 7 * (3 - place) & 127 for place in range(4)) + frames + mp3[10:]


if __name__ == "__main__":
    shelf = Path(sys.argv[1])
    shelf.mkdir(parents=True)
    epub(shelf / "tree.EPUB", "Árbol")
    (shelf / "Broken.epub").write_text("not a book")
    (shelf / "._tree.epub").write_text("what macOS leaves next to a file on a USB drive")
    (shelf / "notes.txt").write_text("not a book either")
    shutil.copy(HERE / "tones.m4b", shelf / "Clock.m4b")
    (shelf / "2.MP3").write_bytes(tagged((HERE / "tones.mp3").read_bytes(), TIT2="Clock two", TPE1="Reader", TPE2="Writer"))
    shutil.copy(HERE / "quijote.epub", shelf)
    subprocess.run([sys.executable, HERE / "sync.py", shelf / "quijote.epub", shelf / "synced.epub"], check=True)
    for number in range(FIRST_COLOURED, BOOKS): epub(
        shelf / f"{BOOKS - number}.epub", f"Ébano {number:03}" + " y más" * 35 * (number == BOOKS - 1), number)
