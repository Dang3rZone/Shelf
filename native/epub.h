// What book.c and shelf.c both read in an EPUB. Defined in book.c.
#pragma once

#include <mupdf/fitz.h>

// Parses the package, the file that lists what's in the book, and gives its name. NULL if there is none.
fz_xml *epub_package(fz_context *ctx, fz_archive *zip, char *name, size_t size);

// The name inside the EPUB of what `href` in the file `from` points to.
void epub_resolve(fz_context *ctx, const char *from, const char *href, char *name, size_t size);

// "0:01:02.5", "62.5s", "1.5min" or "500ms" in seconds.
double epub_seconds(const char *clock, double missing);
