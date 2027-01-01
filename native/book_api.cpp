// globalThis.__ps5ReactNative.book, installed by patches/book.patch:
//   open(path, width, height, em)  lays out an EPUB and returns {pages, sounds}, sounds being its audio files
//   sound(number)                  copies an audio file, counted from 0, out of the book and returns its path
//   follow(sound, time)            returns [sentence, page] for what the voice says at that second
//   draw(page, sentence)           draws a page, counted from 0, and returns the imageName that shows it.
//                                  The sentence is lit up, -1 for none
// All throw when they can't.
#include "book.h"
#include "host_api.hpp"

#include <climits>
#include <cstdint>
#include <vector>

extern "C" {
#include "er_scene.h"
#ifdef __PROSPERO__
int sceKernelUnlink(const char* path);
#else
#include <unistd.h>
#define sceKernelUnlink unlink
#endif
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
  int pages = 0, sounds = 0;
  if (host::resolve_path(name, path, sizeof path) && host::resolve_path("/app0/assets", fonts, sizeof fonts))
    pages = book_open(path, fonts, page_width, page_height, static_cast<float>(em), &sounds, error, sizeof error);
  JSValue result;
  if (pages) {
    result = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx, result, "pages", JS_NewInt32(ctx, pages));
    JS_SetPropertyStr(ctx, result, "sounds", JS_NewInt32(ctx, sounds));
  } else {
    result = JS_ThrowPlainError(ctx, "%s: %s", name, error);
  }
  JS_FreeCString(ctx, name);
  return result;
}

JSValue copy_sound(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  static constexpr char NAME[] = "/download0/voice";
  int sound = 0;
  if (JS_ToInt32(ctx, &sound, argv[0])) return JS_EXCEPTION;
  char path[PATH_MAX], error[256] = "path is not allowed";
  if (!host::resolve_path(NAME, path, sizeof path) || !book_copy_sound(sound, path, error, sizeof error))
    return JS_ThrowPlainError(ctx, "the book's audio: %s", error);
  return JS_NewString(ctx, NAME);
}

JSValue follow_voice(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int sound = 0, sentence = 0, page = 0;
  double time = 0;
  if (JS_ToInt32(ctx, &sound, argv[0]) || JS_ToFloat64(ctx, &time, argv[1])) return JS_EXCEPTION;
  char error[256];
  if (!book_follow(sound, time, &sentence, &page, error, sizeof error)) return JS_ThrowPlainError(ctx, "%s", error);
  const JSValue result = JS_NewArray(ctx);
  JS_SetPropertyUint32(ctx, result, 0, JS_NewInt32(ctx, sentence));
  JS_SetPropertyUint32(ctx, result, 1, JS_NewInt32(ctx, page));
  return result;
}

JSValue draw_page(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  // Two pictures take turns, so the one on screen never changes.
  static std::vector<std::uint32_t> pictures[2];
  static int turn = 0;
  int page = 0, sentence = 0;
  if (JS_ToInt32(ctx, &page, argv[0]) || JS_ToInt32(ctx, &sentence, argv[1])) return JS_EXCEPTION;
  turn = !turn;
  auto& picture = pictures[turn];
  picture.resize(static_cast<std::size_t>(page_width) * page_height);
  char error[256];
  if (!book_draw(page, sentence, picture.data(), error, sizeof error))
    return JS_ThrowPlainError(ctx, "page %d: %s", page + 1, error);
  const char* name = turn ? "@book:1" : "@book:0";
  if (!er_image_load_argb(name, picture.data(), page_width, page_height, true))
    return JS_ThrowPlainError(ctx, "page %d: no room for its picture", page + 1);
  return JS_NewString(ctx, name);
}

JSValue unlink_file(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  const char* name = JS_ToCString(ctx, argv[0]);
  if (!name) return JS_EXCEPTION;
  char path[PATH_MAX];
  const int result = host::resolve_path(name, path, sizeof path) ? sceKernelUnlink(path) : -1;
  JS_FreeCString(ctx, name);
  return result ? JS_ThrowPlainError(ctx, "sceKernelUnlink 0x%08x", static_cast<unsigned>(result)) : JS_UNDEFINED;
}
} // namespace

JSValue shelf_book_api(JSContext* ctx) {
  JSValue api = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, api, "open", JS_NewCFunction(ctx, open_book, "open", 4));
  JS_SetPropertyStr(ctx, api, "sound", JS_NewCFunction(ctx, copy_sound, "sound", 1));
  JS_SetPropertyStr(ctx, api, "follow", JS_NewCFunction(ctx, follow_voice, "follow", 2));
  JS_SetPropertyStr(ctx, api, "draw", JS_NewCFunction(ctx, draw_page, "draw", 2));
  JS_SetPropertyStr(ctx, api, "unlink", JS_NewCFunction(ctx, unlink_file, "unlink", 1));
  return api;
}
