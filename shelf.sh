#!/usr/bin/env bash
# ./shelf.sh dev | test | build
set -euo pipefail
cd "$(dirname "$0")"

app=$PWD/app
framework=$PWD/.ps5-react
commit=c1572f622ad97a3eadc3af045e90827a83495b8f
export PATH="$framework/.venv/bin:/usr/lib/llvm-18/bin:$PATH"

setup() {
  [ ! -f "$framework/.ready" ] || rm -rf "$framework" # another commit's dependencies don't fit
  git init -q "$framework"
  git -C "$framework" fetch -q --depth 1 https://github.com/JVK3R/ps5-react "$commit"
  git -C "$framework" checkout -q --detach "$commit"
  npm ci --prefix "$framework"
  python3 -m venv "$framework/.venv"
  pip install -q -r "$framework/requirements.txt"
  echo "$commit" > "$framework/.ready"
}

run() { npm run --prefix "$framework" "$1" -- --app-dir "$app"; }

[ "$(cat "$framework/.ready" 2>/dev/null)" = "$commit" ] || setup

case "${1:-}" in
  dev) CC=clang CXX=clang++ run dev ;;
  build) run build ;;
  test)
    # Circle has to close the app before the script reaches quit.
    log=$(CC=clang CXX=clang++ PS5_REACT_INPUT_SCRIPT=wait:2000,back,wait:3000,quit run preview | tee /dev/stderr)
    [[ $log == *"script: back"* && $log != *"script: quit"* ]] || { echo "FAIL: Circle didn't close Shelf"; exit 1; }
    ;;
  *) sed -n 2p "$0" >&2; exit 1 ;;
esac
