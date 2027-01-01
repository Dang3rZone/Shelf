// globalThis.__ps5ReactNative.shelf, installed by patches/book.patch. Books are read on a thread of their own:
//   read(path)                              asks for {title, author, seconds, sound}, sound being if it can be heard
//   cover(path, width, height, backdrop)    asks for {image, width, height}, the imageName and size of its cover.
//                                           image is "" for a book without one, which has a dark backdrop
//   poll()                                  returns what's ready since the last call, each with its id
//   drop(id)                                forgets a question, or frees its cover
// read and cover return the id.
#include "host_api.hpp"
#include "shelf.h"
#include "worker_thread.hpp"

#include <climits>
#include <condition_variable>
#include <cstdlib>
#include <cstring>
#include <map>
#include <mutex>
#include <strings.h>
#include <vector>

extern "C" {
#include "er_scene.h"
}

namespace {
struct Question {
  enum { waiting, reading, ready, told } state = waiting;
  std::string path;
  int width = 0, height = 0; // 0 without a cover
  int backdrop = 0;
  shelf_book found{};
  std::vector<std::uint32_t> pixels;
};

struct Reader {
  std::mutex mutex;
  std::condition_variable asked;
  std::map<std::uint32_t, Question> questions;
  std::uint32_t last = 0;
  WorkerThread thread;
};

constexpr std::uint32_t ROOM = 0xFF111315; // the backdrop of a book without a cover

// Never freed, since the thread still waits on it when the app closes.
Reader& reader = *new Reader;

std::string picture_name(std::uint32_t id) { return "@cover:" + std::to_string(id); }

void answer(Question& question) {
  const char* kind = std::strrchr(question.path.c_str(), '.');
  (kind && !strcasecmp(kind, ".epub") ? shelf_read_epub : shelf_read_audio)(question.path.c_str(), question.width, &question.found);
  question.pixels.assign(static_cast<std::size_t>(question.width) * question.height, ROOM);
  const bool drawn = question.found.cover && shelf_draw(question.found.cover, question.found.cover_size, question.backdrop,
                                                        &question.width, &question.height, question.pixels.data());
  if (!drawn && !question.backdrop) question.pixels.clear();
  std::free(question.found.cover);
}

void answer_all() {
  std::unique_lock lock(reader.mutex);
  for (;;) {
    auto next = reader.questions.begin();
    while (next != reader.questions.end() && next->second.state != Question::waiting) ++next;
    if (next == reader.questions.end()) {
      reader.asked.wait(lock);
      continue;
    }
    const std::uint32_t id = next->first;
    next->second.state = Question::reading;
    Question question = next->second;
    lock.unlock();
    answer(question);
    lock.lock();
    question.state = Question::ready;
    if (const auto asked = reader.questions.find(id); asked != reader.questions.end()) asked->second = std::move(question);
  }
}

JSValue ask(JSContext* ctx, JSValueConst path, Question question) {
  const char* name = JS_ToCString(ctx, path);
  if (!name) return JS_EXCEPTION;
  char real[PATH_MAX];
  const bool allowed = host::resolve_path(name, real, sizeof real);
  JS_FreeCString(ctx, name);
  if (!allowed) return JS_ThrowPlainError(ctx, "path is not allowed");
  question.path = real;
  if (!reader.last && !reader.thread.start(answer_all)) return JS_ThrowPlainError(ctx, "no thread to read books");
  std::lock_guard lock(reader.mutex);
  reader.questions[++reader.last] = std::move(question);
  reader.asked.notify_one();
  return JS_NewUint32(ctx, reader.last);
}

JSValue read_book(JSContext* ctx, JSValueConst, int, JSValueConst* argv) { return ask(ctx, argv[0], {}); }

JSValue read_cover(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  Question question;
  if (JS_ToInt32(ctx, &question.width, argv[1]) || JS_ToInt32(ctx, &question.height, argv[2])) return JS_EXCEPTION;
  question.backdrop = JS_ToBool(ctx, argv[3]);
  return ask(ctx, argv[0], std::move(question));
}

JSValue take_answers(JSContext* ctx, JSValueConst, int, JSValueConst*) {
  const JSValue answers = JS_NewArray(ctx);
  std::uint32_t count = 0;
  std::lock_guard lock(reader.mutex);
  for (auto next = reader.questions.begin(); next != reader.questions.end();) {
    auto& [id, question] = *next;
    if (question.state != Question::ready) {
      ++next;
      continue;
    }
    const JSValue result = JS_NewObject(ctx);
    JS_SetPropertyStr(ctx, result, "id", JS_NewUint32(ctx, id));
    if (question.width) {
      const bool drawn = !question.pixels.empty() && er_image_load_argb(picture_name(id).c_str(), question.pixels.data(),
                                                                        question.width, question.height, true);
      JS_SetPropertyStr(ctx, result, "image", JS_NewString(ctx, drawn ? picture_name(id).c_str() : ""));
      JS_SetPropertyStr(ctx, result, "width", JS_NewInt32(ctx, question.width));
      JS_SetPropertyStr(ctx, result, "height", JS_NewInt32(ctx, question.height));
      question.state = Question::told;
      ++next;
    } else {
      JS_SetPropertyStr(ctx, result, "title", JS_NewString(ctx, question.found.title));
      JS_SetPropertyStr(ctx, result, "author", JS_NewString(ctx, question.found.author));
      JS_SetPropertyStr(ctx, result, "seconds", JS_NewFloat64(ctx, question.found.seconds));
      JS_SetPropertyStr(ctx, result, "sound", JS_NewBool(ctx, question.found.sound));
      next = reader.questions.erase(next);
    }
    JS_SetPropertyUint32(ctx, answers, count++, result);
  }
  return answers;
}

JSValue drop_question(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  std::uint32_t id = 0;
  if (JS_ToUint32(ctx, &id, argv[0])) return JS_EXCEPTION;
  er_image_unload(picture_name(id).c_str());
  std::lock_guard lock(reader.mutex);
  reader.questions.erase(id);
  return JS_UNDEFINED;
}
} // namespace

JSValue shelf_api(JSContext* ctx) {
  const JSValue api = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, api, "read", JS_NewCFunction(ctx, read_book, "read", 1));
  JS_SetPropertyStr(ctx, api, "cover", JS_NewCFunction(ctx, read_cover, "cover", 4));
  JS_SetPropertyStr(ctx, api, "poll", JS_NewCFunction(ctx, take_answers, "poll", 0));
  JS_SetPropertyStr(ctx, api, "drop", JS_NewCFunction(ctx, drop_question, "drop", 1));
  return api;
}
