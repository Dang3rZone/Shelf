"""Checks the sample book: pages.py <book.epub> <text printed by book.c> <folder with the screenshots of ./shelf.sh test>."""
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zipfile

epub, printed, shots = map(Path, sys.argv[1:])


def written(element, bold=False, italic=False):
    """Every letter of the chapter, with the font it has to have."""
    tag = element.tag.split("}")[1]
    bold, italic = bold or tag in ("h1", "strong"), italic or tag == "em"
    font = "Literata " + (" ".join(["Bold"] * bold + ["Italic"] * italic) or "Regular")
    yield from ((letter, font) for letter in element.text or "")
    for child in element:
        yield from written(child, bold, italic)
        yield from ((letter, font) for letter in child.tail or "")


def without_spaces(letters): return [(letter, font) for letter, font in letters if not letter.isspace()]


chapter = ET.fromstring(zipfile.ZipFile(epub).read("chapter1.xhtml"))
expected = without_spaces(written(chapter.find("{*}body")))
runs = [line.split("\t") for line in printed.read_text().splitlines() if line]
laid_out = without_spaces((letter, font) for _, font, text in runs for letter in text)
assert {*"áéíóúüñ¿¡“”—…"} <= {letter for letter, _ in expected}, "the chapter lost some of its letters"
assert {font for _, font in expected} == {f"Literata {style}" for style in ("Regular", "Italic", "Bold", "Bold Italic")}
for place, (want, got) in enumerate(zip(expected, laid_out)): assert want == got, f"letter {place}: {got}, not {want}"
assert len(laid_out) == len(expected), f"{len(laid_out)} letters, not {len(expected)}"
pages = int(runs[-1][0])
assert pages == 18, f"{pages} pages"


def page(name):
    """The page's pixels in a 1920x1080 screenshot, without the line of text below it."""
    data = (shots / f"{name}.bmp").read_bytes()
    rows = (data[54 + (y * 1920 + 150) * 3:][:1600 * 3] for y in range(150, 1000))
    return [row[x:x + 3] for row in rows for x in range(0, len(row), 3)]


first, second, back = map(page, ("first", "second", "back"))
paper, ink = bytes.fromhex("D9E4EA"), bytes.fromhex("171B1F")  # BGR
for name, pixels in (("first", first), ("second", second)):
    assert pixels.count(paper) > len(pixels) / 2 and ink in pixels, f"the {name} page isn't drawn in its colours"
assert first != second, "Right didn't turn the page"
assert first == back, "L1 didn't turn back"
print(f"read: {pages} pages, {len(laid_out)} letters")
