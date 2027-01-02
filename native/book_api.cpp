// globalThis.__ps5ReactNative.book, installed by patches/book.patch:
//   open(path, {width, height, em, margin, sans, paper, ink, link})
//                                  lays out an EPUB and returns {pages, sentences, sounds, chapters}, sentences being how
//                                  many are read aloud, sounds the seconds of each audio file and chapters
//                                  [title, level, page] of each line of its contents
//   place(page)                    returns [chapter, word, letters, usual] of a page: its place, which stays right when
//                                  the book is laid out again, how much text it has and what its neighbours have
//   find(chapter, word)            returns the page with that place
//   links(page)                    returns [uri, left, top, width, height] of each part of a page that leads elsewhere
//   resolve(uri)                   returns the page a link leads to, or -1
//   sound(number)                  returns what plays an audio file, counted from 0: its place in the book, or the path of
//                                  a copy when it's compressed
//   sentence(page)                 returns the first sentence that starts on a page or after it
//   clip(sentence)                 returns [sound, time], the second of an audio file it starts at
//   follow(sound, time)            returns [sentence, page] for what the voice says at that second
//   draw(page, sentence, side)     draws a page, counted from 0, and returns the imageName that shows it, a name of its
//                                  own for each side, 0 or 1. The sentence is lit up, -1 for none
// All throw when they can't.
#include "book.h"
#include "host_api.hpp"

#include <climits>
#include <cstdint>
#include <initializer_list>
#include <string>
#include <vector>

extern "C" {
#include "er_scene.h"
}

namespace {
book_look look;
std::string file; // the open book
std::vector<std::uint32_t> pictures[2][2]; // for each side, two that take turns, so the one on screen never changes

std::string picture_name(int side, int turn) { return "@book:" + std::to_string(side * 2 + turn); }

double number(JSContext* ctx, JSValueConst object, const char* name) {
  double value = 0;
  const JSValue property = JS_GetPropertyStr(ctx, object, name);
  JS_ToFloat64(ctx, &value, property);
  JS_FreeValue(ctx, property);
  return value;
}

JSValue list(JSContext* ctx, std::initializer_list<JSValue> values) {
  const JSValue array = JS_NewArray(ctx);
  std::uint32_t place = 0;
  for (const JSValue value : values) JS_SetPropertyUint32(ctx, array, place++, value);
  return array;
}

JSValue open_book(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  const auto get = [&](const char* name) { return number(ctx, argv[1], name); };
  look = {static_cast<int>(get("width")), static_cast<int>(get("height")), static_cast<float>(get("em")),
          static_cast<float>(get("margin")), get("sans") != 0, static_cast<unsigned>(get("paper")),
          static_cast<unsigned>(get("ink")), static_cast<unsigned>(get("link"))};
  for (int side = 0; side < 2; ++side)
    for (int turn = 0; turn < 2; ++turn) {
      er_image_unload(picture_name(side, turn).c_str());
      pictures[side][turn] = {};
    }
  const char* name = JS_ToCString(ctx, argv[0]);
  if (!name) return JS_EXCEPTION;
  char path[PATH_MAX], fonts[PATH_MAX], error[256] = "path is not allowed";
  int pages = 0, sounds = 0, sentences = 0;
  if (host::resolve_path(name, path, sizeof path) && host::resolve_path("/app0/assets", fonts, sizeof fonts))
    pages = book_open(path, fonts, &look, &sounds, &sentences, error, sizeof error);
  JSValue result;
  if (pages) {
    file = path;
    result = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx, result, "pages", JS_NewInt32(ctx, pages));
    JS_SetPropertyStr(ctx, result, "sentences", JS_NewInt32(ctx, sentences));
    const JSValue lengths = JS_NewArray(ctx);
    for (int i = 0; i < sounds; ++i) JS_SetPropertyUint32(ctx, lengths, i, JS_NewFloat64(ctx, book_sound_length(i)));
    JS_SetPropertyStr(ctx, result, "sounds", lengths);
    const JSValue chapters = JS_NewArray(ctx);
    const book_chapter* chapter;
    for (int i = 0, count = book_chapters(&chapter); i < count; ++i, ++chapter)
      JS_SetPropertyUint32(ctx, chapters, i, list(ctx, {JS_NewString(ctx, chapter->title), JS_NewInt32(ctx, chapter->level),
                                                        JS_NewInt32(ctx, chapter->page)}));
    JS_SetPropertyStr(ctx, result, "chapters", chapters);
  } else {
    result = JS_ThrowPlainError(ctx, "%s: %s", name, error);
  }
  JS_FreeCString(ctx, name);
  return result;
}

JSValue place_page(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int page = 0, chapter = 0, word = 0, letters = 0, usual = 0;
  if (JS_ToInt32(ctx, &page, argv[0])) return JS_EXCEPTION;
  char error[256];
  if (!book_place(page, &chapter, &word, &letters, &usual, error, sizeof error)) return JS_ThrowPlainError(ctx, "%s", error);
  return list(ctx, {JS_NewInt32(ctx, chapter), JS_NewInt32(ctx, word), JS_NewInt32(ctx, letters), JS_NewInt32(ctx, usual)});
}

JSValue find_place(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int chapter = 0, word = 0;
  if (JS_ToInt32(ctx, &chapter, argv[0]) || JS_ToInt32(ctx, &word, argv[1])) return JS_EXCEPTION;
  return JS_NewInt32(ctx, book_find(chapter, word));
}

JSValue list_links(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int page = 0;
  if (JS_ToInt32(ctx, &page, argv[0])) return JS_EXCEPTION;
  struct Links { JSContext* ctx; JSValue array; std::uint32_t count; } links{ctx, JS_NewArray(ctx), 0};
  book_links(page, [](const book_link* link, void* user) {
    auto& [ctx, array, count] = *static_cast<Links*>(user);
    JS_SetPropertyUint32(ctx, array, count++, list(ctx, {JS_NewString(ctx, link->uri), JS_NewFloat64(ctx, link->left),
      JS_NewFloat64(ctx, link->top), JS_NewFloat64(ctx, link->right - link->left), JS_NewFloat64(ctx, link->bottom - link->top)}));
  }, &links);
  return links.array;
}

JSValue resolve_link(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  const char* uri = JS_ToCString(ctx, argv[0]);
  if (!uri) return JS_EXCEPTION;
  const JSValue page = JS_NewInt32(ctx, book_resolve(uri));
  JS_FreeCString(ctx, uri);
  return page;
}

JSValue find_sound(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  static constexpr char NAME[] = "/download0/voice";
  int sound = 0;
  long long start = 0, end = 0;
  if (JS_ToInt32(ctx, &sound, argv[0])) return JS_EXCEPTION;
  if (book_stored_sound(sound, &start, &end))
    return JS_NewString(ctx, ("subfile,,start," + std::to_string(start) + ",end," + std::to_string(end) + ",,:" + file).c_str());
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
  return list(ctx, {JS_NewInt32(ctx, sentence), JS_NewInt32(ctx, page)});
}

JSValue find_sentence(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int page = 0;
  if (JS_ToInt32(ctx, &page, argv[0])) return JS_EXCEPTION;
  return JS_NewInt32(ctx, book_sentence(page));
}

JSValue find_clip(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  int sentence = 0, sound = 0;
  double start = 0;
  if (JS_ToInt32(ctx, &sentence, argv[0])) return JS_EXCEPTION;
  book_clip(sentence, &sound, &start);
  return list(ctx, {JS_NewInt32(ctx, sound), JS_NewFloat64(ctx, start)});
}

JSValue draw_page(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  static int turns[2];
  int page = 0, sentence = 0;
  if (JS_ToInt32(ctx, &page, argv[0]) || JS_ToInt32(ctx, &sentence, argv[1])) return JS_EXCEPTION;
  const int side = JS_ToBool(ctx, argv[2]), turn = turns[side] = !turns[side];
  auto& picture = pictures[side][turn];
  picture.resize(static_cast<std::size_t>(look.width) * look.height);
  char error[256];
  if (!book_draw(page, sentence, picture.data(), error, sizeof error))
    return JS_ThrowPlainError(ctx, "page %d: %s", page + 1, error);
  const std::string name = picture_name(side, turn);
  if (!er_image_load_argb(name.c_str(), picture.data(), look.width, look.height, true))
    return JS_ThrowPlainError(ctx, "page %d: no room for its picture", page + 1);
  return JS_NewString(ctx, name.c_str());
}
} // namespace

JSValue shelf_book_api(JSContext* ctx) {
  JSValue api = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, api, "open", JS_NewCFunction(ctx, open_book, "open", 2));
  JS_SetPropertyStr(ctx, api, "place", JS_NewCFunction(ctx, place_page, "place", 1));
  JS_SetPropertyStr(ctx, api, "find", JS_NewCFunction(ctx, find_place, "find", 2));
  JS_SetPropertyStr(ctx, api, "links", JS_NewCFunction(ctx, list_links, "links", 1));
  JS_SetPropertyStr(ctx, api, "resolve", JS_NewCFunction(ctx, resolve_link, "resolve", 1));
  JS_SetPropertyStr(ctx, api, "sound", JS_NewCFunction(ctx, find_sound, "sound", 1));
  JS_SetPropertyStr(ctx, api, "sentence", JS_NewCFunction(ctx, find_sentence, "sentence", 1));
  JS_SetPropertyStr(ctx, api, "clip", JS_NewCFunction(ctx, find_clip, "clip", 1));
  JS_SetPropertyStr(ctx, api, "follow", JS_NewCFunction(ctx, follow_voice, "follow", 2));
  JS_SetPropertyStr(ctx, api, "draw", JS_NewCFunction(ctx, draw_page, "draw", 3));
  return api;
}
