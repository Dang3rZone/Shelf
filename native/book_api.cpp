// globalThis.__ps5ReactNative.book, installed by patches/book.patch:
//   open(path, width, height, em)  lays out an EPUB and returns its number of pages
//   draw(page)                     draws a page, counted from 0, and returns the imageName that shows it
// Both throw when they can't.
#include "book.h"
#include "host_api.hpp"

#include <climits>
#include <cstdint>
#include <vector>

extern "C" {
#include "er_scene.h"
}

namespace {
int page_width = 0, page_height = 0;

JSValue open_book(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  double em = 0;
  if (JS_ToInt32(ctx, &page_width, argv[1]) || JS_ToInt32(ctx, &page_height, argv[2]) || JS_ToFloat64(ctx, &em, argv[3]))
    return JS_EXCEPTION;
  const char* name = JS_ToCString(ctx, argv[0]);
  if (!name) return JS_EXCEPTION;
  char path[PATH_MAX], fonts[PATH_MAX], error[256] = "path is not allowed";
  int pages = 0;
  if (host::resolve_path(name, path, sizeof path) && host::resolve_path("/app0/assets", fonts, sizeof fonts))
    pages = book_open(path, fonts, page_width, page_height, static_cast<float>(em), error, sizeof error);
  const JSValue result = pages ? JS_NewInt32(ctx, pages) : JS_ThrowPlainError(ctx, "%s: %s", name, error);
  JS_FreeCString(ctx, name);
  return result;
}

JSValue draw_page(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  // Two pictures take turns, so the one on screen never changes.
  static std::vector<std::uint32_t> pictures[2];
  static int turn = 0;
  int page = 0;
  if (JS_ToInt32(ctx, &page, argv[0])) return JS_EXCEPTION;
  turn = !turn;
  auto& picture = pictures[turn];
  picture.resize(static_cast<std::size_t>(page_width) * page_height);
  char error[256];
  if (!book_draw(page, picture.data(), error, sizeof error)) return JS_ThrowPlainError(ctx, "page %d: %s", page + 1, error);
  const char* name = turn ? "@book:1" : "@book:0";
  if (!er_image_load_argb(name, picture.data(), page_width, page_height, true))
    return JS_ThrowPlainError(ctx, "page %d: no room for its picture", page + 1);
  return JS_NewString(ctx, name);
}
} // namespace

JSValue shelf_book_api(JSContext* ctx) {
  JSValue api = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, api, "open", JS_NewCFunction(ctx, open_book, "open", 4));
  JS_SetPropertyStr(ctx, api, "draw", JS_NewCFunction(ctx, draw_page, "draw", 1));
  return api;
}
