"""Checks the shelf: shelf.py <printed by shelf.c> <folder with the screenshots of ./shelf.sh test>."""
from pathlib import Path
import sys

from library import BOOKS, FIRST_COLOURED, SYNCED, colour

printed, shots = map(Path, sys.argv[1:])
known = {name: rest for name, *rest in (line.split("\t") for line in printed.read_text().splitlines())}
assert known["tree.EPUB"] == ["Árbol", "José Núñez", "0", "0"]
assert known["Broken.epub"] == ["", "", "0", "0"]
assert known["Clock.m4b"][:6] == ["", "", "60", "1", "414", "414"]
assert known["2.MP3"][:6] == ["Clock two", "Writer", "60", "1", "414", "414"]
assert known["quijote.epub"] == ["Don Quijote de la Mancha", "Miguel de Cervantes", "0", "0"]
assert known["synced.epub"] == ["Don Quijote de la Mancha, read aloud", "Miguel de Cervantes", "120", "1"]
for name, number in (("194.epub", 6), ("193.epub", 7)):  # the two ways to name a cover
    red, green, blue = colour(number)
    assert known[name] == [f"Ébano {number:03}", "José Núñez", "0", "0", "413", "620", f"FF{red:02X}{green:02X}{blue:02X}",
                           f"FF{red // 3:02X}{green // 3:02X}{blue // 3:02X}"], known[name]


def screen(name):
    data = (shots / f"{name}.bmp").read_bytes()
    def pixel(x, y): return tuple(reversed(data[54 + ((1079 - y) * 1920 + x) * 3:][:3]))
    return pixel


COPPER, FOOT = (0xC8, 0x79, 0x3A), 974  # the last row above the copper line


def check(name, selected):
    """The covers around the selected one, by their colour, and the room in its colour."""
    pixel = screen(name)
    assert pixel(5, FOOT + 3) == pixel(1915, FOOT + 3) == COPPER, f"{name}: no shelf"
    for place in range(-3, 4):
        x = 960 + round(1.5 * (place * 193 + (place > 0) * 54 - (place < 0) * 54))
        x += {-3: 100, 3: -100}.get(place, 0)  # the outer ones are cut by the edge
        number = selected + place
        if not FIRST_COLOURED <= number < BOOKS: continue
        for y in (FOOT - 2, FOOT - (370 if place else 610)):
            assert pixel(x, y) == colour(number), f"{name}: {pixel(x, y)} at {x}, {y}, not book {number}"
        if place: assert pixel(x, FOOT - 390) != colour(number), f"{name}: book {number} is as big as the selected one"
    if selected >= FIRST_COLOURED:
        room = tuple(part // 3 for part in colour(selected))
        above = {pixel(x, y) for x in range(760, 1160) for y in range(FOOT - 630, FOOT - 622)}
        assert pixel(5, 5) == room and above == {room}, f"{name}: the room isn't {room}, or the title reaches the cover"


empty = screen("empty")
assert empty(5, FOOT + 3) == (0x11, 0x13, 0x15), "an empty shelf has a copper line"
assert any(empty(x, y) == (0xF2, 0xF0, 0xEB) for x in range(600, 1320) for y in range(400, 680)), "an empty shelf says nothing"
first = screen("arbol")
assert first(790, FOOT - 5) == first(1130, FOOT - 610) == COPPER, "a book without a cover isn't a copper box"
assert first(5, 5) == (0x11, 0x13, 0x15), "a book without a cover changed the room"
check("arbol", 0)
check("returned", SYNCED)
check("held", SYNCED + 30)
check("turned-back", SYNCED + 25)
check("end", BOOKS - 1)
check("again", BOOKS - 1)
print(f"shelf: {BOOKS} books")
