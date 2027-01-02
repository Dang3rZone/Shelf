#!/usr/bin/env bash
# ./shelf.sh dev | test | build
set -euo pipefail
cd "$(dirname "$0")"

app=$PWD/app
framework=$PWD/.ps5-react
commit=c1572f622ad97a3eadc3af045e90827a83495b8f
stamp="$commit $(cat patches/*.patch | sha256sum)"
ready=$(cat "$framework/.ready" 2>/dev/null || true)
export PATH="$framework/.venv/bin:/usr/lib/llvm-18/bin:$PATH"

setup() {
  [[ -z $ready || $ready == "$commit"* ]] || rm -rf "$framework" # another commit's dependencies don't fit
  git init -q "$framework"
  git -C "$framework" fetch -q --depth 1 https://github.com/JVK3R/ps5-react "$commit"
  git -C "$framework" checkout -q --force --detach "$commit"
  git -C "$framework" apply "$PWD"/patches/*.patch
  npm ci --prefix "$framework"
  python3 -m venv "$framework/.venv"
  pip install -q -r "$framework/requirements.txt"
  echo "$stamp" > "$framework/.ready"
}

run() { npm run --prefix "$framework" "$1" -- --app-dir "$app"; }

[ "$ready" = "$stamp" ] || setup

case "${1:-}" in
  dev) CC=clang CXX=clang++ run dev ;;
  build) run build ;;
  test)
    # First an empty shelf, where the 200 books of test/library.py turn up and the first one goes.
    # Then the synced book: skip ahead, let the page turn, skip back, and go on to its second sound. Pick the sentence
    # before that and play from it, pick another and go back to the voice, go to the start from the contents, and skip to
    # the second sound again. Its place and its bookmark come from Shelf 0.3. The sample book: a page on and back. The m4b:
    # on and back by chapter, to the last one from the list, and a bookmark there. The mp3, which has none: skip on, back
    # and on, and pause for a second. The folder: to its second file, back to the first, and on until the third. Over the
    # books by page, by row and by book. Circle has to go back to the shelf each time and then close the app before the
    # script reaches quit. Started again, it has to find the last opened book and the place in three of them, and the m4b
    # starts over once it's finished. The folder stops at the end of its first chapter. The last start ends like a console
    # without power.
    together=confirm,wait:3000,shot:start,right,wait:500,shot:ahead,wait:3500,shot:turned,left,wait:500,shot:behind
    for _ in {1..5}; do together+=,right,wait:200; done
    together+=,wait:3500,shot:next,down,wait:200,up,wait:200,up,wait:300,shot:picked,confirm,wait:800,shot:from
    together+=,down,wait:300,back,wait:300,shot:voice,triangle,wait:300,confirm,wait:500,shot:contents
    for _ in {1..7}; do together+=,right,wait:200; done
    together+=,wait:500,back
    read=confirm,wait:3000,shot:first,right,wait:500,shot:second,l1,wait:500,shot:back,right,wait:300,back
    m4b=confirm,wait:3000,shot:chapter1,r1,wait:2000,r1,wait:2000,shot:chapter3,l1,wait:2000,triangle,wait:300,down,confirm,wait:2000,triangle,wait:300,right,confirm,wait:300,shot:marked3,back
    mp3=confirm,wait:3000,right,wait:3000,left,wait:1000,right,confirm,wait:1000,confirm,wait:7000,back
    folder=confirm,wait:3000,r1,wait:2000,left,wait:2000,r1,wait:12000,back
    along=l2,wait:300,r1,down,wait:2000,shot:held,left*5,wait:2000,shot:back-a-row,down*25,right*4,wait:2000,shot:end,l1,wait:2000,shot:page-up,right
    sandbox=$framework/.build/test/sandbox
    rm -rf "$framework/test" "$sandbox" && cp -r "$app" "$framework/test"
    app=$framework/test # with a shelf apart from the one of ./shelf.sh dev
    preview() {
      local log
      log=$(CC=clang CXX=clang++ SDL_AUDIODRIVER=disk SDL_DISKAUDIOFILE="$framework/.build/$1.pcm" \
        PS5_REACT_INPUT_SCRIPT=wait:4000,$2,wait:3000,quit run preview | tee /dev/stderr)
      [[ $log == *"script: $3"* && ( $3 == quit || $log != *"script: quit"* ) ]] || { echo "FAIL: $1 didn't end with $3"; exit 1; }
    }
    mkdir -p "$sandbox/temp0"
    shown() { until [[ -s $sandbox/temp0/$1.bmp ]]; do sleep 0.5; done; }
    trap 'kill $(jobs -p) 2>/dev/null || true' EXIT # or a failed start leaves it waiting
    { shown empty; python3 test/library.py "$sandbox/data/shelf"; shown added; rm "$sandbox/data/shelf/tree.EPUB"; } &
    preview empty shot:empty,wait:9000,shot:added,wait:6000,shot:deleted,back back
    rm -r "$sandbox/data/shelf"
    python3 test/library.py "$sandbox/data/shelf"
    echo '{"books":{"synced.epub":{"progress":1,"number":1,"at":59}},
      "marks":{"synced.epub":[{"label":"From 0.3","progress":0.9,"number":1,"at":50}]}}' > "$sandbox/download0/places.json"
    preview test "shot:arbol,right*3,$together,wait:2000,shot:returned,left,$read,r2,$m4b,wait:1000,right,$mp3,wait:1000,right,$folder,wait:2000,shot:audiobooks,$along,confirm,wait:500,back,back" back
    sleep=r2,wait:300,right*2,confirm,wait:1000,options,r1,confirm,wait:12000,back
    preview again "shot:again,$sleep,left,wait:2000,shot:places,options,wait:500,shot:about,right,back,confirm,wait:3000,back,l2,wait:300,right*3,confirm,wait:3000,back,r2,wait:300,confirm,wait:3000,right,wait:1000,back,confirm,wait:1000,square,down*4,confirm,wait:7000,back,back" back
    cp "$sandbox/download0/places.json" "$framework/.build/places.json"
    preview cut right,confirm,wait:8000 quit
    python3 test/places.py "$framework/.build/places.json" "$sandbox/download0/places.json"
    # The first book: a link and back, a page read at 385 letters in some 14 seconds after four before it, three skipped, and a
    # bookmark. Bigger text on two dark pages, the last chapter, a bookmark there that goes again, and back to the first.
    echo '{"rate":30,"pages":4}' > "$sandbox/download0/speed.json"
    link=confirm,wait:2000,shot:normal,down,wait:300,shot:link,confirm,wait:1000,shot:followed,back,wait:500,shot:unfollowed
    look=options,wait:300,right*2,down*3,right*2,wait:500,back,wait:300,square,wait:800,shot:dark
    marks=triangle,wait:300,down*3,confirm,wait:800,triangle,wait:300,right,confirm,wait:300,triangle,wait:300,right,down*2,square,wait:300,confirm
    preview read "l2,wait:300,$link,wait:13000,right,wait:500,shot:known,right*3,triangle,wait:300,right,confirm,wait:300,shot:marked,$look,$marks,wait:800,back,back" back
    clang -Wall -Wextra -Werror -I "$framework"/.deps/mupdf/include -I "$framework"/.deps/mupdf/source/html test/read.c \
      "$framework"/.deps/mupdf/build/linux/libmupdf{,-third}.a -lm -o "$framework/.build/read"
    "$framework/.build/read" "$sandbox/data/shelf/tree.EPUB" app/assets > "$framework/.build/read.txt"
    python3 test/read.py "$framework/.build/read.txt" "$sandbox/temp0" "$sandbox/download0"
    # Updates, from a server of our own. The first release has no program in it, and the next one doesn't match its
    # checksum. The third gets installed. Then that version starts, and has nothing newer.
    home=$sandbox/data/homebrew/PPSA99817
    sed -i 's|https://api.github.com/repos/Dang3rZone/Shelf|http://127.0.0.1:8911|' "$app/update.js"
    echo 0.2.0 > "$app/assets/version"
    mkdir -p "$home" && cp -rp "$app/assets" "$home" && cp -p "$app/assets/version" "$home/eboot.bin"
    python3 test/update.py "$home" &
    preview broken shot:newer,triangle,wait:500,shot:update,confirm,wait:3000,back,back back
    preview wrong triangle,wait:500,confirm,wait:3000,back,back back
    preview update triangle,wait:500,confirm,wait:3000,back,back back
    cp -p "$home/assets/version" "$app/assets/version"
    preview updated shot:updated,triangle,wait:500,back back
    curl -sSf http://127.0.0.1:8911/check
    python3 test/tones.py "$framework"/.build/{test,again}.pcm
    clang -Wall -Wextra -Werror -I "$framework"/.deps/mupdf/include -I "$framework"/.deps/mupdf/source/html test/book.c \
      "$framework"/.deps/mupdf/build/linux/libmupdf{,-third}.a -lm -o "$framework/.build/book"
    "$framework/.build/book" test/quijote.epub app/assets > "$framework/.build/book.txt"
    python3 test/pages.py test/quijote.epub "$framework/.build/book.txt" "$sandbox/temp0"
    "$framework/.build/book" "$sandbox/data/shelf/synced.epub" app/assets > "$framework/.build/synced.txt"
    python3 test/together.py "$sandbox/data/shelf/synced.epub" "$framework/.build/synced.txt" "$sandbox/temp0"
    ffmpeg=$(echo "$framework"/.deps/ffmpeg-*-desktop-linux/prefix)
    clang -Wall -Wextra -Werror -I "$ffmpeg/include" test/shelf.c native/shelf_audio.c "$framework/.deps/book-linux.o" \
      "$ffmpeg"/lib/lib{avformat,avcodec,swresample,avutil}.a -lm -lz -lssl -lcrypto -lpthread -o "$framework/.build/shelf"
    "$framework/.build/shelf" "$sandbox"/data/shelf/{*,*/1.mp3} > "$framework/.build/shelf.txt"
    python3 test/shelf.py "$framework/.build/shelf.txt" "$sandbox/temp0"
    # A shelf of three that are an ebook and its sound. Árbol: read its last chapter, listen to it, go back to the page, and the same
    # with the chapter before. The sample book, whose sound has other chapters: read on, listen, skip 30 seconds and read again. The
    # synced one: ahead with the voice, read there in two pages, listen on, read a page more and go on with the voice. Then
    # separate Árbol from its audiobook and put them together from the other half, and separate the sample book.
    rm -r "$sandbox/data/shelf" && rm "$sandbox"/download0/*.json
    python3 test/library.py "$sandbox/data/shelf" pairs
    echo dev > "$app/assets/version" # the server of the updates has no more of them
    tree=confirm,wait:2000,triangle,wait:300,down*3,confirm,wait:500,l2,wait:2500,shot:listen,r2,wait:600,shot:read,wait:2500,shot:last,wait:800
    tree+=,l1,wait:300,l2,wait:2000,r2,wait:300,shot:before,wait:800,back
    sample=right,confirm,wait:1000,right*5,wait:300,l2,wait:2000,r2,wait:300,shot:share,wait:800,l2,wait:500,right,wait:300,r2,wait:300,shot:skipped,wait:800,back
    synced=right,confirm,wait:3000,right,wait:1500,l2,wait:500,square,wait:800,l2,wait:2000,r2,wait:300,shot:stayed,wait:800
    synced+=,right,wait:300,l2,wait:1000,r2,r2,wait:600,shot:together,wait:1000,back
    apart=left*2,square,wait:300,r2,wait:500,shot:apart,square,wait:300,shot:joined,l2,wait:300,right,square
    for moment in read last before share skipped stayed together; do
      shown $moment && cp "$sandbox/download0/places.json" "$framework/.build/$moment.json"
    done &
    preview pairs "$tree,$sample,$synced,$apart,wait:500,back" back
    cp app/pair.js "$framework/.build/pair.mjs" && node test/pair.mjs "$framework/.build/pair.mjs"
    python3 test/modes.py "$framework/.build" "$sandbox"
    ;;
  *) sed -n 2p "$0" >&2; exit 1 ;;
esac
