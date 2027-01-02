// globalThis.__ps5ReactNative.shelf, installed by patches/book.patch. Books are read on a thread of their own:
//   list(folder)                            asks for {files}, [name, bytes] of each file in it and in its folders.
//                                           Names that start with a dot are left out, a missing folder has no files
//   read(path)                              asks for {title, album, author, seconds, sound, chapters}, sound being if it can be heard
//                                           and chapters [title, second] of each one in an audio file
//   cover(path, width, height, backdrop)    asks for {image, width, height}, the imageName and size of its cover,
//                                           path being the book or a picture.
//                                           image is "" for a book without one, which has a dark backdrop
//   poll()                                  returns what's ready since the last call, each with its id
//   drop(id)                                forgets a question, or frees its cover
// list, read and cover return the id.
#include "host_api.hpp"
#include "shelf.h"
#include "worker_thread.hpp"

#include <climits>
#include <condition_variable>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <map>
#include <mutex>
#include <strings.h>
#include <sys/stat.h>
#include <vector>

extern "C" {
#include "er_scene.h"
}

namespace {
struct File {
  std::string name;
  double size;
};

struct Question {
  enum { list, read, cover } kind = list;
  enum { waiting, reading, ready, told } state = waiting;
  std::string path;
  int width = 0, height = 0, backdrop = 0;
  std::vector<File> files;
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

struct Folder {
  const std::string path, name; // the name ends in a slash, or is empty for the one that was asked for
  std::vector<File>& files;
};

void add_file(const char* name, void* user) {
  const Folder& folder = *static_cast<Folder*>(user);
  const std::string path = folder.path + "/" + name;
  struct stat info;
  if (*name == '.' || stat(path.c_str(), &info)) return;
  if (S_ISREG(info.st_mode)) {
    folder.files.push_back({folder.name + name, static_cast<double>(info.st_size)});
  } else if (S_ISDIR(info.st_mode) && folder.name.empty()) {
    Folder inside{path, std::string(name) + "/", folder.files};
    host::read_dir(path.c_str(), add_file, &inside);
  }
}

void read_picture(const char* path, int, shelf_book* found) {
  struct stat info;
  std::FILE* file = std::fopen(path, "rb");
  if (!file) return;
  if (!fstat(fileno(file), &info) && (found->cover = static_cast<unsigned char*>(std::malloc(info.st_size))))
    found->cover_size = std::fread(found->cover, 1, info.st_size, file);
  std::fclose(file);
}

void answer(Question& question) {
  if (question.kind == Question::list) {
    Folder folder{question.path, "", question.files};
    host::read_dir(question.path.c_str(), add_file, &folder);
    return;
  }
  const bool cover = question.kind == Question::cover;
  const char* kind = std::strrchr(question.path.c_str(), '.');
  const auto is = [&](const char* name) { return kind && !strcasecmp(kind, name); };
  const auto read = is(".epub") ? shelf_read_epub : is(".jpg") || is(".jpeg") || is(".png") ? read_picture : shelf_read_audio;
  read(question.path.c_str(), cover, &question.found);
  if (!cover) return;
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

JSValue list_files(JSContext* ctx, JSValueConst, int, JSValueConst* argv) { return ask(ctx, argv[0], {}); }

JSValue read_book(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  Question question;
  question.kind = Question::read;
  return ask(ctx, argv[0], std::move(question));
}

JSValue read_cover(JSContext* ctx, JSValueConst, int, JSValueConst* argv) {
  Question question;
  question.kind = Question::cover;
  if (JS_ToInt32(ctx, &question.width, argv[1]) || JS_ToInt32(ctx, &question.height, argv[2])) return JS_EXCEPTION;
  question.backdrop = JS_ToBool(ctx, argv[3]);
  return ask(ctx, argv[0], std::move(question));
}

JSValue pair(JSContext* ctx, const char* name, double number) {
  const JSValue both = JS_NewArray(ctx);
  JS_SetPropertyUint32(ctx, both, 0, JS_NewString(ctx, name));
  JS_SetPropertyUint32(ctx, both, 1, JS_NewFloat64(ctx, number));
  return both;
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
    if (question.kind == Question::cover) {
      const bool drawn = !question.pixels.empty() && er_image_load_argb(picture_name(id).c_str(), question.pixels.data(),
                                                                        question.width, question.height, true);
      JS_SetPropertyStr(ctx, result, "image", JS_NewString(ctx, drawn ? picture_name(id).c_str() : ""));
      JS_SetPropertyStr(ctx, result, "width", JS_NewInt32(ctx, question.width));
      JS_SetPropertyStr(ctx, result, "height", JS_NewInt32(ctx, question.height));
      question.state = Question::told;
    } else if (question.kind == Question::list) {
      const JSValue files = JS_NewArray(ctx);
      for (std::uint32_t i = 0; i < question.files.size(); ++i)
        JS_SetPropertyUint32(ctx, files, i, pair(ctx, question.files[i].name.c_str(), question.files[i].size));
      JS_SetPropertyStr(ctx, result, "files", files);
    } else {
      JS_SetPropertyStr(ctx, result, "title", JS_NewString(ctx, question.found.title));
      JS_SetPropertyStr(ctx, result, "album", JS_NewString(ctx, question.found.album));
      JS_SetPropertyStr(ctx, result, "author", JS_NewString(ctx, question.found.author));
      JS_SetPropertyStr(ctx, result, "seconds", JS_NewFloat64(ctx, question.found.seconds));
      JS_SetPropertyStr(ctx, result, "sound", JS_NewBool(ctx, question.found.sound));
      const JSValue chapters = JS_NewArray(ctx);
      for (int i = 0; i < question.found.chapter_count; ++i)
        JS_SetPropertyUint32(ctx, chapters, i, pair(ctx, question.found.chapters[i].title, question.found.chapters[i].start));
      JS_SetPropertyStr(ctx, result, "chapters", chapters);
      std::free(question.found.chapters);
    }
    next = question.kind == Question::cover ? std::next(next) : reader.questions.erase(next);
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
#ifdef PROSPERO
extern "C" int sceSystemServiceLoadExec(const char* path, const char* const* arguments);
#else
int sceSystemServiceLoadExec(const char*, const char* const*) { return -1; }
#endif

JSValue load_exec(JSContext* ctx, JSValueConst, int, JSValueConst*) {
  return JS_NewInt32(ctx, sceSystemServiceLoadExec("/app0/eboot.bin", nullptr));
}
} // namespace

JSValue shelf_api(JSContext* ctx) {
  const JSValue api = JS_NewObject(ctx);
  JS_SetPropertyStr(ctx, api, "list", JS_NewCFunction(ctx, list_files, "list", 1));
  JS_SetPropertyStr(ctx, api, "read", JS_NewCFunction(ctx, read_book, "read", 1));
  JS_SetPropertyStr(ctx, api, "cover", JS_NewCFunction(ctx, read_cover, "cover", 4));
  JS_SetPropertyStr(ctx, api, "poll", JS_NewCFunction(ctx, take_answers, "poll", 0));
  JS_SetPropertyStr(ctx, api, "drop", JS_NewCFunction(ctx, drop_question, "drop", 1));
  JS_SetPropertyStr(ctx, api, "loadExec", JS_NewCFunction(ctx, load_exec, "loadExec", 0));
  return api;
}
