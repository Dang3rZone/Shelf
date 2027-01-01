"""Checks what `./shelf.sh test` recorded: 48 kHz stereo, 16 bit, both files of app/audio one after the other.

Each file plays 440 Hz until 0:10, 660 Hz until 0:40 and 880 Hz until 1:00. The test skips 30 seconds ahead in
all, so 880 Hz has to start 10 seconds after the file does. It also pauses for a second."""
from array import array
from itertools import groupby
import sys

WINDOW = 960  # 20 ms


def tone(samples):
    if max(map(abs, samples), default=0) < 500: return 0
    crossings = sum((a < 0) != (b < 0) for a, b in zip(samples, samples[1:]))
    return round(crossings / 2 / 0.02 / 220) * 220


left = array("h", open(sys.argv[1], "rb").read())[::2]
runs = [(hz, len(list(run)) * 0.02) for hz, run in groupby(tone(left[i:i + WINDOW]) for i in range(0, len(left), WINDOW))]

clock = 0  # seconds, stopped by a pause. The mp3 is silent for a moment after a skip, which does count.
pauses = 0
heard = []  # (Hz, when it started)
for hz, seconds in runs:
    if heard and hz == 0 and seconds > 0.8:
        pauses += 1
        continue
    if hz in (440, 660, 880) and seconds >= 0.06 and (not heard or heard[-1][0] != hz): heard.append((hz, clock))
    clock += seconds
print("heard:", ", ".join(f"{hz} Hz at {start:.2f} s" for hz, start in heard))

assert [hz for hz, _ in heard] == [440, 660, 880] * 2, "a file didn't play through its three tones"
for first in (0, 3):
    late = heard[first + 2][1] - heard[first][1] - 10
    # Each of the five skips takes a moment to load.
    assert abs(late) < 1, f"880 Hz started {late:+.2f} s off"
assert pauses == 2, "pause didn't stop the sound"
