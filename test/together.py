"""Checks the highlight: together.py <synced.epub> <printed by book.c> <folder with the screenshots of ./shelf.sh test>."""
from itertools import groupby
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
import zipfile

epub, printed, shots = map(Path, sys.argv[1:])
chapter = ET.fromstring(zipfile.ZipFile(epub).read("chapter1.xhtml"))
written = ["".join("".join(element.itertext()).split()) for element in chapter.iter() if element.get("id")]

moments = []  # (sentence, page, seconds into the sentence, copper line, lit text) every half second
for line in printed.read_text().splitlines():
    sound, time, sentence, page, copper, lit = line.split("\t")
    place = int(sound) * 15 + int(float(time) // 4)
    assert int(sentence) == place, f"sentence {sentence} at {time} s of sound {sound}, not {place}"
    moments.append((place, int(page), float(time) % 4, copper, "".join(lit.split())))
assert len(moments) == 240

turns = 0
for sentence, group in groupby(moments, lambda moment: moment[0]):
    parts = [list(part) for _, part in groupby(group, lambda moment: moment[1])]
    lit = [part[0][4] for part in parts]
    assert "".join(lit) == written[sentence], f"sentence {sentence} lit {lit}"
    for before, part in enumerate(parts[1:], 1):
        late = part[0][2] - 4 * len("".join(lit[:before])) / len(written[sentence])
        assert -0.1 < late < 0.6, f"the page turned {late:+.2f} s off in sentence {sentence}"
        turns += 1
assert turns, "no sentence goes on to the next page"


def copper(name):
    """Where the copper line is on the page of a 1920x1080 screenshot: left, top, right and bottom."""
    data = (shots / f"{name}.bmp").read_bytes()
    rows = [data[54 + (y * 1920 + 102) * 3:][:1716 * 3] for y in reversed(range(1080))]
    top = next(y for y, row in enumerate(rows) if row[:3] == bytes.fromhex("D9E4EA"))  # BGR
    found = [(x // 3, y) for y, row in enumerate(rows[top:top + 960]) for x in range(0, len(row), 3)
             if row[x:x + 3] == bytes.fromhex("3A79C8")]
    xs, ys = zip(*found)
    return f"{min(xs)} {min(ys)} {max(xs)} {max(ys)}"


assert not (shots / "voice").exists(), "the sound is in /temp0, which the console doesn't have"
shown = {moment[3]: moment[:2] for moment in moments}
for name, sentences, pages in (
        ("start", {0}, {0}), ("ahead", {3}, {0}), ("turned", {4}, {1}), ("behind", {1, 2}, {0}), ("next", {15}, {3, 4})):
    place, page = shown[copper(name)]
    assert place in sentences and page in pages, f"{name} shows sentence {place} on page {page}"
print(f"together: {len(written)} sentences, {turns} over two pages")
