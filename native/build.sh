#!/usr/bin/env bash
# build.sh linux | ps5: builds MuPDF, book.c and shelf.c into one object, .ps5-react/.deps/book-<target>.o.
# The framework runs this. It has a HarfBuzz of its own, so only the functions of book.h and shelf.h stay visible.
set -euo pipefail
cd "$(dirname "$0")"

commit=7f219ad862f17bb33eb1f4f716a8c03c1b588d9e # 1.28.7
patch=$PWD/mupdf.patch # missing pictures leave their description, the page's colours win over inline ones, and sounds say where they are
stamp="$commit $(sha256sum < "$patch")"
deps=$PWD/../.ps5-react/.deps
mupdf=$deps/mupdf
out=$mupdf/build/$1

# EPUB only, with no fonts for other scripts.
flags="-fPIC -DTOFU -DTOFU_CJK $(printf ' -DFZ_ENABLE_%s=0' \
  PDF CBZ IMG FB2 MOBI OFFICE TXT MD OCR_OUTPUT ODT_OUTPUT JPX ICC BARCODE HYPHEN)"
case $1 in
  linux) cc=clang cxx=clang++ ;;
  ps5)
    cc=$PS5_PAYLOAD_SDK/bin/prospero-clang cxx=$PS5_PAYLOAD_SDK/bin/prospero-clang++
    # The SDK has no getentropy. Nothing here calls it, so the code is dropped.
    flags+=" -Dgetentropy=missing_getentropy -Wno-implicit-function-declaration"
    ;;
esac

if [[ $(cat "$mupdf/.ready" 2>/dev/null) != "$stamp" ]]; then
  rm -rf "$mupdf"
  git init -q "$mupdf"
  git -C "$mupdf" remote add origin https://github.com/ArtifexSoftware/mupdf.git
  git -C "$mupdf" fetch -q --depth 1 origin "$commit"
  git -C "$mupdf" checkout -q FETCH_HEAD
  git -C "$mupdf" apply "$patch"
  git -C "$mupdf" submodule --quiet update --init --depth 1 \
    thirdparty/{freetype,gumbo-parser,harfbuzz,jbig2dec,lcms2,libjpeg,openjpeg,zlib}
  echo "$stamp" > "$mupdf/.ready"
fi
make -C "$mupdf" -j"$(nproc)" build=release OUT="$out" CC="$cc" CXX="$cxx" XCFLAGS="$flags" \
  brotli=no extract=no mujs=no xps=no USE_CMARK_GFM=no \
  HAVE_CURL=no HAVE_GLUT=no HAVE_LIBCRYPTO=no HAVE_OBJCOPY=no HAVE_X11=no \
  "$out/libmupdf.a" "$out/libmupdf-third.a"

for file in book shelf; do
  "$cc" -std=c11 -O2 -Wall -Wextra -Werror -fPIC -I "$mupdf/include" -I "$mupdf/source/html" -c $file.c -o "$out/$file.o"
done
api=(book_{open,chapters,place,find,links,resolve,sound_length,stored_sound,copy_sound,follow,sentence,clip,draw,close} shelf_{read_epub,draw})
# C++ templates of both HarfBuzz have the same names. Without --force-group-allocation the app's link would mix them.
ld -r --gc-sections --force-group-allocation "${api[@]/#/--undefined=}" -o "$deps/book-$1.o" \
  "$out"/{book.o,shelf.o,libmupdf.a,libmupdf-third.a}
objcopy --strip-unneeded "${api[@]/#/--keep-global-symbol=}" "$deps/book-$1.o"
