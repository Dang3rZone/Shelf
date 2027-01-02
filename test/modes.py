"""Checks a book's modes: modes.py <folder with the places after each moment> <sandbox of ./shelf.sh test>."""
import json
from pathlib import Path
import sys

folder, sandbox = map(Path, sys.argv[1:])
moments = ("read", "last", "before", "share", "skipped", "stayed", "together")
read, last, before, share, skipped, stayed, together = (json.loads((folder / f"{moment}.json").read_text())["books"] for moment in moments)
TREE, SAMPLE, SYNCED = "Tree/text.epub", "quijote.epub", "synced.epub"

# Árbol's audiobook has its chapters at 0, 20 and 30 seconds. Copa is the third, and Tronco the second.
assert read[TREE]["chapter"] == 2 and read[TREE]["mode"] == "Read" and 31 < read["Tree"]["at"] < 34, read
assert read[TREE]["word"] == last[TREE]["word"], "the page changed by listening"
assert before[TREE]["chapter"] == 1 and 21 < before["Tree"]["at"] < 23, before
assert before[TREE]["word"] > 600, f"{before[TREE]} isn't the page before the last chapter"
# The sixth page of 18 is at 16.7 seconds of 60, and 30 seconds more at the 15th.
pages = lambda place: round(place["progress"] * 17)
assert pages(share[SAMPLE]) == 5 and 17 < share["Quijote.m4b"]["at"] < 20, share
assert 47 < skipped["Quijote.m4b"]["at"] < 51 and 14 <= pages(skipped[SAMPLE]) <= 15, skipped
# The synced book says a sentence every 4 seconds.
assert 14 < stayed[SYNCED]["at"] < 18 and stayed[SYNCED]["mode"] == "Read", stayed[SYNCED]
at = together[SYNCED]["at"]
assert at > stayed[SYNCED]["at"] + 4 and 0.5 < at % 4 < 2.5, f"{at} isn't just after the start of a sentence"
assert json.loads((sandbox / "download0/apart.json").read_text()) == [SAMPLE]

COPPER, DARK = (0xC8, 0x79, 0x3A), (0x11, 0x13, 0x15)


def screen(name):
    data = (sandbox / f"temp0/{name}.bmp").read_bytes()
    return lambda x, y: tuple(reversed(data[54 + ((1079 - y) * 1920 + x) * 3:][:3]))


def lit(name):
    """The modes lit in the dock."""
    pixel = screen(name)
    return [mode for mode in range(3) if pixel(960 + (mode - 1) * 225 - 95, 1028) == COPPER]


assert [lit(name) for name in ("listen", "read", "last", "together")] == [[0], [1], [], [2]], "the dock"
# A book without a cover is a copper one. Árbol's audiobook is there only while they're separated.
assert screen("apart")(90, 200) == COPPER != screen("joined")(90, 200), "the audiobook didn't come and go"
print("modes: kept the place in all of them")
