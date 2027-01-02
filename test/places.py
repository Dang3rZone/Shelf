"""Checks the saved places: places.py <after everything> <after 11 more seconds of the mp3 and no goodbye>."""
import json
from pathlib import Path
import sys

after, cut = (json.loads(Path(path).read_text()) for path in sys.argv[1:])
books = after["books"]
assert after["last"] == "/data/shelf/Clock.m4b"
assert 40 < books["Two.MP3"]["at"] < 55 and round(books["Two.MP3"]["progress"] * 60) == round(books["Two.MP3"]["at"]), books["Two.MP3"]
assert 70 < books["synced.epub"]["at"] < 80 and 0.5 < books["synced.epub"]["progress"] < 0.7, books["synced.epub"]
old, = after["marks"]["synced.epub"]
assert old.pop("word") > 600 and old == {"label": "From 0.3", "progress": 0.9, "at": 110, "chapter": 0}, old
assert round(books["quijote.epub"]["progress"] * 17) == 1, "the sample book was left on its second page of 18"
assert books["Clock.m4b"]["speed"] == 2, "the m4b didn't keep its speed"
assert 12 < books["Clock.m4b"]["at"] < 20, "a finished book didn't start again, or not at twice the speed"
mark, = after["marks"]["Clock.m4b"]
assert mark["label"] == "Tres" and 41 < mark["at"] < 45, mark
grown = cut["books"]["Two.MP3"]["at"] - books["Two.MP3"]["at"]
assert 5 < grown < 11, f"{grown} seconds kept of the last 11"
folder = next(place for name, place in books.items() if name.startswith("Ébano"))
assert 9 < folder["at"] < 10.5, f"the sleep timer stopped the folder at {folder['at']}, not at the end of its first chapter"
print("places: kept")
