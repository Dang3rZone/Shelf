"""Makes a shelf of 200 books: library.py <shelf folder>. With `pairs` after it, the three books of pairs() instead. In
the order they stand on it:

Books: Árbol, without a cover, which has all that test/read.py looks for. Broken, which isn't an EPUB. The sample book and its synced copy. Then Ébano 4 to 196,
each with a cover in a colour of its own.

Audiobooks: Clock, an m4b that doesn't say its title. Clock two, an mp3 that does. And a folder with three sounds and a
picture, with a name as long as Shelf shows."""
from pathlib import Path
import shutil
import struct
import subprocess
import sys
from zipfile import ZipFile
import zlib

HERE = Path(__file__).parent
BOOKS = 197  # without the audiobooks
SYNCED, FIRST_COLOURED = 3, 4  # places among them, from 0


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


def tree(path):
    """Three chapters of words that are all different, with links, a picture bigger than any page and some that can't be shown."""
    def words(chapter, count): return [f"{chapter}{number:04}" for number in range(count)]
    def paragraphs(words): return "".join(f"<p>{' '.join(words[place:place + 40])}</p>" for place in range(0, len(words), 40))
    def page(body): return f'<html><head><style>h1{{color:red;background-color:white}}</style></head><body>{body}</body></html>'
    with ZipFile(path, "w") as book:
        book.writestr("META-INF/container.xml", '<container><rootfiles><rootfile full-path="OEBPS/book.opf"/></rootfiles></container>')
        book.writestr("OEBPS/book.opf", """<package version="3.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata>
<dc:title>Árbol</dc:title><dc:creator>José Núñez</dc:creator></metadata><manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="big" href="big.png" media-type="image/png"/>
<item id="a" href="a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="b.xhtml" media-type="application/xhtml+xml"/>
<item id="c" href="c.xhtml" media-type="application/xhtml+xml"/></manifest>
<spine><itemref idref="a"/><itemref idref="b"/><itemref idref="c"/></spine></package>""")
        book.writestr("OEBPS/nav.xhtml", """<html xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>
<li><a href="a.xhtml">Raíz</a></li><li><a href="b.xhtml">Tronco</a><ol><li><a href="b.xhtml#half">Medio tronco</a></li></ol></li>
<li><a href="c.xhtml">Copa</a></li></ol></nav></body></html>""")
        half = words("b", 1200)
        book.writestr("OEBPS/a.xhtml", page(
            '<h1>Raíz</h1><p><a href="c.xhtml#note">nota</a> <a href="https://example.com">fuera</a> <span style="color:#000">negro</span> '
            '<a href="#end">final</a></p>' + paragraphs(words("a", 2000)) + '<p id="end">fin</p>'))
        book.writestr("OEBPS/b.xhtml", page(
            '<h1>Tronco</h1><p><img src="big.png" alt="grande"/></p><p><img src="gone.png" alt="Un mapa de La Mancha"/></p>'
            + paragraphs(half[:600]) + '<h2 id="half">Medio</h2>' + paragraphs(half[600:])))
        book.writestr("OEBPS/c.xhtml", page(f'<h1>Copa</h1>{paragraphs(words("c", 1000))}<p id="note">La <a href="a.xhtml">nota</a></p>'))
        book.writestr("OEBPS/big.png", png((0, 255, 0), 3000, 5000))


def tagged(mp3, **tags):
    """The mp3 with more tags at the start of its ID3v2.4."""
    frames = b"".join(name.encode() + struct.pack(">IH", len(text) + 1, 0) + b"\3" + text.encode() for name, text in tags.items())
    size = sum(byte << 7 * (3 - place) for place, byte in enumerate(mp3[6:10])) + len(frames)
    return mp3[:6] + bytes(size >> 7 * (3 - place) & 127 for place in range(4)) + frames + mp3[10:]


def cut(mp3, start, end):
    """A part of tones.mp3, without its tags. A frame is 1152 samples, and the first one has no sound."""
    place = 10 + sum(byte << 7 * (3 - place) for place, byte in enumerate(mp3[6:10]))
    frames = []
    while mp3[place:place + 2] == b"\xff\xfb":
        size = 144 * (24 + 8 * (mp3[place + 2] >> 4)) * 1000 // 44100 + (mp3[place + 2] >> 1 & 1)
        frames.append(mp3[place:place + size])
        place += size
    return b"".join(frames[round(1 + start * 44100 / 1152):round(1 + end * 44100 / 1152)])


def pairs(shelf):
    """Árbol, in a folder with its audiobook, a file for each chapter: 660 Hz for 20 seconds, 440 Hz and 880 Hz for 10. The
    sample book with an audiobook of the same name, whose chapters are others. And its synced copy."""
    folder = shelf / "Tree"
    folder.mkdir()
    tree(folder / "text.epub")
    for name, title, start, end in (("1", "Chapter 1: Raiz", 15, 35), ("2", "Tronco", 0, 10), ("10", "COPA", 45, 55)):
        (folder / f"{name}.mp3").write_bytes(tagged(
            b"ID3\4" + bytes(6) + cut((HERE / "tones.mp3").read_bytes(), start, end), TIT2=title, TALB="Tree aloud"))
    shutil.copy(HERE / "quijote.epub", shelf)
    shutil.copy(HERE / "tones.m4b", shelf / "Quijote.m4b")
    subprocess.run([sys.executable, HERE / "sync.py", shelf / "quijote.epub", shelf / "synced.epub"], check=True)


if __name__ == "__main__":
    shelf = Path(sys.argv[1])
    shelf.mkdir(parents=True)
    if "pairs" in sys.argv: sys.exit(pairs(shelf))
    tree(shelf / "tree.EPUB")
    (shelf / "Broken.epub").write_text("not a book")
    (shelf / "._tree.epub").write_text("what macOS leaves next to a file on a USB drive")
    (shelf / "notes.txt").write_text("not a book either")
    shutil.copy(HERE / "tones.m4b", shelf / "Clock.m4b")
    (shelf / "Two.MP3").write_bytes(tagged((HERE / "tones.mp3").read_bytes(), TIT2="Clock two", TPE1="Reader", TPE2="Writer"))
    shutil.copy(HERE / "quijote.epub", shelf)
    subprocess.run([sys.executable, HERE / "sync.py", shelf / "quijote.epub", shelf / "synced.epub"], check=True)
    for number in range(FIRST_COLOURED, BOOKS): epub(shelf / f"{BOOKS - number}.epub", f"Ébano {number:03}", number)
    folder = shelf / (f"Ébano {BOOKS}" + " y más" * 34)
    folder.mkdir()
    # 10 seconds of each tone, out of order for anything that reads 10 before 2.
    for name, start in (("1", 0), ("2", 10), ("10", 40)):
        (folder / f"{name}.mp3").write_bytes(tagged(
            b"ID3\4" + bytes(6) + cut((HERE / "tones.mp3").read_bytes(), start, start + 10), TPE1="Writer", TPE2="Narrated by Reader"))
    (folder / "front.png").write_bytes(png(colour(BOOKS)))
