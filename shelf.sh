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
    # The book: a page on and back. Both audio files: skip 30 seconds in all, pause for one.
    # Then Circle has to close the app before the script reaches quit.
    read=wait:3000,shot:first,right,wait:500,shot:second,l1,wait:500,shot:back
    listen=wait:3000,right*2,wait:200,left,wait:200,right*2,wait:3000,confirm,wait:1000,confirm,wait:7000
    log=$(CC=clang CXX=clang++ SDL_AUDIODRIVER=disk SDL_DISKAUDIOFILE="$framework/.build/test.pcm" \
      PS5_REACT_INPUT_SCRIPT=$read,down,$listen,down,$listen,back,wait:3000,quit run preview | tee /dev/stderr)
    [[ $log == *"script: back"* && $log != *"script: quit"* ]] || { echo "FAIL: Circle didn't close Shelf"; exit 1; }
    python3 test/tones.py "$framework/.build/test.pcm"
    clang -Wall -Wextra -Werror -I "$framework"/.deps/mupdf/include test/book.c \
      "$framework"/.deps/mupdf/build/linux/libmupdf{,-third}.a -lm -o "$framework/.build/book"
    "$framework/.build/book" app/books/quijote.epub app/assets > "$framework/.build/book.txt"
    python3 test/pages.py app/books/quijote.epub "$framework/.build/book.txt" "$framework/.build/app/sandbox/temp0"
    ;;
  *) sed -n 2p "$0" >&2; exit 1 ;;
esac
