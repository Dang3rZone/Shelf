"""Makes a book to test the highlight with: sync.py <book.epub> <synced.epub>.

The same book with an id for every sentence and a Media Overlay. Its sound lasts 60 seconds and is in it twice, as
chapter1.mp3 and then chapter2.mp3, which is compressed. They read a sentence every 4 seconds."""
import re
import sys
from zipfile import ZIP_DEFLATED, ZIP_STORED, ZipFile

book = ZipFile(sys.argv[1])
files = {name: book.read(name) for name in book.namelist()}
count = 0


def sentence(tag, text):
    global count
    count += 1
    return f'<{tag} id="s{count}">{text}</{tag}>'


def block(match):
    tag, text = match.groups()
    if tag == "h1" or "<strong>" in text: return sentence(tag, text)
    return "<p>" + " ".join(sentence("span", part) for part in re.split(r"(?<=[.;]) (?![^<]*</em>)", text)) + "</p>"


def clock(number, seconds): return (f"0:00:{seconds}.0", f"{seconds}s", f"{seconds * 1000}ms")[number % 3]


files["chapter1.xhtml"] = re.sub(r"<(h1|p)>(.*?)</\1>", block, files["chapter1.xhtml"].decode(), flags=re.S).encode()
files["chapter1.smil"] = "\n".join([
    '<smil xmlns="http://www.w3.org/ns/SMIL" version="3.0"><body>',
    *(f'<par><text src="chapter1.xhtml#s{number + 1}"/><audio src="chapter{number // 15 + 1}.mp3" '
      f'clipBegin="{clock(number, number % 15 * 4)}" clipEnd="{clock(number, number % 15 * 4 + 4)}"/></par>'
      for number in range(30)),
    "</body></smil>"]).encode()
files["chapter2.mp3"] = files["chapter1.mp3"]
files["content.opf"] = files["content.opf"].replace(
    b'href="chapter1.xhtml"', b'href="chapter1.xhtml" media-overlay="overlay1"').replace(
    b"</manifest>", b'<item id="overlay1" href="chapter1.smil" media-type="application/smil+xml"/>\n</manifest>').replace(
    b"</dc:title>", b', read aloud</dc:title>\n<meta property="media:duration" refines="#overlay1">0:01:00</meta>\n'
                    b'<meta property="media:duration">0:02:00</meta>')
with ZipFile(sys.argv[2], "w") as synced:
    for name, data in files.items(): synced.writestr(name, data, ZIP_DEFLATED if name == "chapter2.mp3" else ZIP_STORED)
