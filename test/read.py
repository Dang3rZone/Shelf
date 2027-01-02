"""Checks a book laid out in every way, and what the app does with it. The book is the one library.py's tree makes:
read.py <printed by read.c> <folder with the screenshots of ./shelf.sh test> </download0>."""
import json
from pathlib import Path
import re
import sys

printed, shots, kept = map(Path, sys.argv[1:])
ways = []
for line in printed.read_text().splitlines():
    kind, *rest = line.split("\t")
    if kind == "W": ways.append({"W": rest})
    else: ways[-1].setdefault(kind, []).append(rest)

WORDS = [f"{file}{number:04}" for file, count in (("a", 2000), ("b", 1200), ("c", 1000)) for number in range(count)]
tops = []  # the first word of each page of the first way
for way in ways:
    width, height, size, sans, paper, ink, pages = way["W"]
    name = f"{size} px, {width} wide"
    texts = [""] * int(pages)
    for page, left, top, right, bottom, font, text in way["T"]:
        assert 0 <= int(left) and int(right) <= int(width) and 0 <= int(top) and int(bottom) <= int(height), f"{name}: {text} is cut"
        assert font.startswith("Atkinson" if int(sans) else "Literata"), f"{name}: {font}"
        texts[int(page)] += text.strip() + "\n"
    whole = "".join(texts)
    assert "another colour" not in whole, f"{name}: letters the book coloured"
    assert re.findall(r"[abc]\d{4}", whole) == WORDS, f"{name}: words are lost"
    assert "Un mapa de La Mancha" in whole, f"{name}: no description in the place of a picture"

    (page, left, top, right, bottom), = way["P"]
    left, top, right, bottom = map(int, (left, top, right, bottom))
    assert 0 < left and right < int(width) and 0 < top and bottom < int(height) - 1, f"{name}: the picture is cut"
    assert abs((right - left) / (bottom - top) - 0.6) < 0.01, f"{name}: the picture is stretched"

    assert [line[:2] for line in way["C"]] == [["Raíz", "0"], ["Tronco", "0"], ["Medio tronco", "1"], ["Copa", "0"]]
    for title, _, page in way["C"]: assert title.split()[0] + "\n" in texts[int(page)], f"{name}: {title} isn't on page {page}"
    for page, found, letters, *_ in way["L"]:
        assert found == page, f"{name}: page {page} is found on {found}"
        assert int(letters) == len("".join(texts[int(page)].split()).encode()), f"{name}: {letters} letters on page {page}"
    tops = tops or [text.split()[0] if text else None for text in texts]
    for (place, page), word in zip(way["F"], tops):
        assert not word or word in texts[int(page)], f"{name}: {word} isn't on page {page}"

    (note, end, gone), = way["R"]
    assert "La nota" in texts[int(note)] and "fin" in texts[int(end)] and gone == "-1", f"{name}: a link goes to the wrong page"
    first, last, back = way["K"]
    assert first[:2] == ["0", "OEBPS/c.xhtml#note"] and last[:2] == ["0", "OEBPS/a.xhtml#end"] and back[1] == "OEBPS/a.xhtml"
    assert int(first[4]) < int(last[2]), f"{name}: the links are out of order"

lines = [len(text) for *_, text in ways[0]["T"]]
assert 55 <= sorted(lines)[len(lines) // 2] <= 65, "a line has another number of letters"


def screen(name):
    """A 1920x1080 screenshot, its pixels by place."""
    data = (shots / f"{name}.bmp").read_bytes()
    return lambda x, y: data[54 + ((1079 - y) * 1920 + x) * 3:][:3][::-1].hex().upper()


normal, link, followed, unfollowed, known, marked, dark = map(screen, ("normal", "link", "followed", "unfollowed", "known", "marked", "dark"))
LEFT, TOP = 102, next(y for y in range(200) if normal(110, y) == "EAE4D9")
LIGHT, DARK, COPPER = "EAE4D9", "1B1D1F", "C8793A"
def same(one, other): return all(one(x, y) == other(x, y) for x in range(LEFT, LEFT + 1716, 7) for y in range(TOP, TOP + 960, 7))


left, top, right, bottom = map(int, ways[0]["K"][0][2:])  # the first link, on the first page
frame = [(LEFT + (left + right) // 2, TOP + top + 1), (LEFT + left + 1, TOP + (top + bottom) // 2)]
assert [link(*place) for place in frame] == [COPPER, COPPER] and COPPER not in [normal(*place) for place in frame], "the link isn't framed"
assert not same(followed, normal) and same(unfollowed, normal), "the link doesn't go there and back"
def ribbon(pixel, left, width): return pixel(LEFT + left + int(width * 0.94) + 27, TOP + 10) == COPPER
assert ribbon(marked, 0, 1716) and not ribbon(known, 0, 1716), "the ribbon isn't on the page with the bookmark"
assert ways[7]["W"][:3] == ["846", "960", "46.8"]  # the way of the two dark pages, where the marked one can be on either side
side = int(ways[7]["F"][4][1]) % 2
assert ribbon(dark, side * 870, 846) and not ribbon(dark, (1 - side) * 870, 846), "the ribbon isn't on the right one of two pages"
assert [dark(x, TOP + 5) for x in (LEFT + 5, LEFT + 840, LEFT + 875, LEFT + 1710)] == [DARK] * 4, "two dark pages aren't there"
assert dark(LEFT + 858, TOP + 5) != DARK, "nothing between the two pages"
def written(pixel): return sum(pixel(x, y) != pixel(5, 5) for x in range(LEFT, 1000) for y in range(TOP + 970, 1075))
assert written(known) > written(unfollowed) * 1.5, "no time left after five pages"

look, speed, places = (json.loads((kept / f"{name}.json").read_text()) for name in ("look", "speed", "places"))
assert look == {"size": 3, "font": 0, "margins": 1, "colours": 2, "pages": 1}, look
assert speed["pages"] == 5 and 20 < speed["rate"] < 40, speed  # four pages before, one now, and the skipped ones don't count
_, _, _, file, word = ways[0]["L"][4]
mark, = places["marks"]["tree.EPUB"]
place = places["books"]["tree.EPUB"]
assert mark["label"] == "Raíz" and (mark["chapter"], mark["word"]) == (int(file), int(word)), mark
assert (place["chapter"], place["word"]) == (int(file), int(word)), "the place moved with the size of the text"
print(f"read: {len(ways)} ways, {len(tops)} pages in the first")
