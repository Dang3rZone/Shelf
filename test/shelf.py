"""Checks the shelf: shelf.py <printed by shelf.c> <folder with the screenshots of ./shelf.sh test>."""
from pathlib import Path
import sys

from library import BOOKS, FIRST_COLOURED, SYNCED, colour

printed, shots = map(Path, sys.argv[1:])
known = {name: rest for name, *rest in (line.split("\t") for line in printed.read_text().splitlines())}
assert known["tree.EPUB"] == ["Árbol", "José Núñez", "0", "0", ""]
assert known["Broken.epub"] == ["", "", "0", "0", ""]
assert known["Clock.m4b"][:7] == ["", "", "60", "1", "0 Uno/10 Dos/40 Tres/", "414", "414"]
assert known["2.MP3"][:7] == ["Clock two", "Writer", "60", "1", "", "414", "414"]
assert known["quijote.epub"] == ["Don Quijote de la Mancha", "Miguel de Cervantes", "0", "0", ""]
assert known["synced.epub"] == ["Don Quijote de la Mancha, read aloud", "Miguel de Cervantes", "120", "1", ""]
for name, number in (("194.epub", 6), ("193.epub", 7)):  # the two ways to name a cover
    red, green, blue = colour(number)
    assert known[name] == [f"Ébano {number:03}", "José Núñez", "0", "0", "", "413", "620", f"FF{red:02X}{green:02X}{blue:02X}",
                           f"FF{red // 3:02X}{green // 3:02X}{blue // 3:02X}"], known[name]


def screen(name):
    data = (shots / f"{name}.bmp").read_bytes()
    def pixel(x, y): return tuple(reversed(data[54 + ((1079 - y) * 1920 + x) * 3:][:3]))
    return pixel


COPPER, LIGHT, DARK = (0xC8, 0x79, 0x3A), (0xF2, 0xF0, 0xEB), (0x11, 0x13, 0x15)


def check(name, selected, top, gone=0):
    """The 24 covers on screen from row `top` by their colour, the frame of the selected one, and the room in its colour.
    The first `gone` books aren't on the shelf."""
    pixel = screen(name)
    room = tuple(part // 3 for part in colour(selected)) if selected >= FIRST_COLOURED else DARK
    above = {pixel(x, y) for x in range(77, 1843) for y in range(169, 178)}
    assert pixel(5, 5) == room and above == {room}, f"{name}: the room isn't {room}, or the title reaches the covers"
    for place in range(24):
        number, left, foot = top * 8 + place + gone, 82 + place % 8 * 225, 455 + place // 8 * 300
        if number >= BOOKS: continue
        if number >= FIRST_COLOURED:
            for x, y in ((left + 2, foot - 8), (left + 177, foot - 266)):
                assert pixel(x, y) == colour(number), f"{name}: {pixel(x, y)} at {x}, {y}, not book {number}"
        framed = pixel(left - 4, foot - 20) == LIGHT
        assert framed == (number == selected), f"{name}: the frame is {'' if framed else 'not '}on book {number}"


def copper(name):
    """The parts of the player's chapters that are copper, in hundredths of their shelf from left to right."""
    pixel = screen(name)
    line = max(y for y in range(600, 900) if pixel(601, y) == pixel(1820, y) == COPPER)
    return [part for part in range(100) if pixel(600 + part * 1224 // 100 + 6, line - 20) == COPPER]


# Chapters of 10, 30 and 20 seconds with gaps at 16 and 66, 3 seconds into the first and 2 into the third.
assert copper("chapter1")[:4] == [0, 1, 2, 3] and len(copper("chapter1")) < 9, copper("chapter1")
assert copper("chapter3")[:65] == [part for part in range(66) if part != 16] and 66 < len(copper("chapter3")) < 75, copper("chapter3")
empty = screen("empty")
assert any(empty(x, y) == LIGHT for x in range(600, 1320) for y in range(400, 680)), "an empty shelf says nothing"
assert screen("arbol")(90, 200) == COPPER, "a book without a cover isn't a copper box"
check("added", 0, 0)
check("deleted", 1, 0, gone=1)
check("arbol", 0, 0)
check("returned", SYNCED, 0)
check("held", 35, 3)
check("back-a-row", 30, 3)
check("end", BOOKS - 1, 22)
check("page-up", BOOKS - 25, 19)
check("again", BOOKS - 24, 21)
places = screen("places")  # Clock two, with three quarters of it heard, and Broken, never opened
assert (places(770, 452), places(930, 452)) == (COPPER, DARK), "the progress isn't on the cover"
assert places(320, 452) == COPPER and places(480, 452) == COPPER, "a book that wasn't opened has progress"
about = screen("about")
assert about(1910, 540) == DARK and any(about(x, y) == LIGHT for x in range(1130, 1860) for y in range(40, 110)), "no About"
print(f"shelf: {BOOKS} books")
