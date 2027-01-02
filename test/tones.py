"""Checks what `./shelf.sh test` recorded: 48 kHz stereo, 16 bit, the synced book and then both tones files.

Each file plays 440 Hz until 0:10, 660 Hz until 0:40 and 880 Hz until 1:00. The book has it twice. The test skips ahead,
back, and to the second one. There it picks the last sentence of the first, goes to the start from the contents, and skips
to the second one again. In the m4b it goes by chapter, which start where the tone changes. In the mp3 it
skips 30 seconds on, back and on, and pauses for a second, so 880 Hz has to start 10 seconds after the file does."""
from array import array
from itertools import groupby
import sys

WINDOW = 960  # 20 ms


def tone(samples):
    if max(map(abs, samples), default=0) < 500: return 0
    crossings = sum((a < 0) != (b < 0) for a, b in zip(samples, samples[1:]))
    return round(crossings / 2 / 0.02 / 220) * 220


def samples_of(path): return array("h", open(path, "rb").read())[::2]


def tones(left):
    """(Hz, seconds) for each tone or silence."""
    return [(hz, len(list(run)) * 0.02) for hz, run in groupby(tone(left[i:i + WINDOW]) for i in range(0, len(left), WINDOW))]


clock = 0  # seconds, stopped by a pause. The mp3 is silent for a moment after a skip, which does count.
silences = 0  # the pause, and the shelf before, between and after the two files and the folder
heard = []  # (Hz, when it started)
for hz, seconds in tones(samples_of(sys.argv[1])):
    if heard and hz == 0 and seconds > 0.8:
        silences += 1
        continue
    if hz in (440, 660, 880) and seconds >= 0.06 and (not heard or heard[-1][0] != hz): heard.append((hz, clock))
    clock += seconds
print("heard:", ", ".join(f"{hz} Hz at {start:.2f} s" for hz, start in heard))

BOOK = [440, 660, 440, 660, 880, 440, 880, 440, 660, 880, 440, 660]
M4B = [440, 660, 880, 660, 880]  # chapter 1, 2, 3, back to 2, and 3 from the list
MP3 = [440, 660, 440, 660, 880]
FOLDER = [440, 660, 440, 660, 880]  # file 1, 2, 1, and then 2 until 10 follows by itself
assert [hz for hz, _ in heard] == BOOK + M4B + MP3 + FOLDER, "the book or a file didn't play through its tones"
late = heard[-1 - len(FOLDER)][1] - heard[-len(MP3) - len(FOLDER)][1] - 10
# Each of the three skips takes a moment to load.
assert abs(late) < 1, f"880 Hz started {late:+.2f} s off"
assert silences == 5, "pause didn't stop the sound"

again = samples_of(sys.argv[2])
played = [(hz, seconds) for hz, seconds in tones(again) if hz and seconds >= 0.1]
resumed = [(hz, sum(seconds for _, seconds in run)) for hz, run in groupby(played, lambda tone: tone[0])]
# The folder until the sleep timer stops it, the mp3 from 0:44, the book from its second sound, the m4b from 0:42 and,
# once it was finished, from its start, soon at twice the speed. That changes how long its first tone is, not how high.
assert [hz for hz, _ in resumed] == [440, 880, 660, 880, 440, 660], f"started again: {resumed}"
assert 8 < resumed[0][1] < 10.2, f"the sleep timer stopped the first 10 seconds after {resumed[0][1]:.1f}"
assert 4.5 < resumed[4][1] < 7, f"10 seconds at twice the speed took {resumed[4][1]:.1f}, with two before the change"
start = next(place for place, sample in enumerate(again) if abs(sample) > 500)
loud, quiet = (max(map(abs, again[start + second * 48000:][:24000])) for second in (0, 9))
assert quiet < loud / 4, "the sound didn't fade out"
