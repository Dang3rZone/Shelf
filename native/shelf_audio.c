// The part of shelf.h that needs FFmpeg, which the framework builds.
#include "shelf.h"

#include <libavformat/avformat.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void copy_tag(const AVDictionary *tags, const char *key, char *out, size_t size) {
  const AVDictionaryEntry *tag = av_dict_get(tags, key, NULL, 0);
  if (tag) snprintf(out, size, "%s", tag->value);
}

static void copy_chapters(const AVFormatContext *format, shelf_book *found) {
  found->chapters = calloc(format->nb_chapters, sizeof *found->chapters);
  if (!found->chapters) return;
  found->chapter_count = format->nb_chapters;
  for (int i = 0; i < found->chapter_count; ++i) {
    const AVChapter *chapter = format->chapters[i];
    found->chapters[i].start = chapter->start * av_q2d(chapter->time_base);
    copy_tag(chapter->metadata, "title", found->chapters[i].title, sizeof found->chapters[i].title);
  }
}

void shelf_read_audio(const char *path, int want_cover, shelf_book *found) {
  AVFormatContext *format = NULL;
  found->sound = 1;
  if (avformat_open_input(&format, path, NULL, NULL) < 0) return;
  if (want_cover) {
    for (unsigned i = 0; i < format->nb_streams && !found->cover; ++i) {
      const AVPacket *picture = &format->streams[i]->attached_pic;
      if (!picture->size || !(found->cover = malloc(picture->size))) continue;
      found->cover_size = picture->size;
      memcpy(found->cover, picture->data, picture->size);
    }
  } else {
    // An audiobook's artist can be who reads it, and its album artist who wrote it.
    copy_tag(format->metadata, "title", found->title, sizeof found->title);
    copy_tag(format->metadata, "album", found->album, sizeof found->album);
    copy_tag(format->metadata, "artist", found->author, sizeof found->author);
    copy_tag(format->metadata, "album_artist", found->author, sizeof found->author);
    copy_chapters(format, found);
    // An mp3 only says how long it is after a look at its sound.
    if (format->duration <= 0) avformat_find_stream_info(format, NULL);
    if (format->duration > 0) found->seconds = (double)format->duration / AV_TIME_BASE;
  }
  avformat_close_input(&format);
}
