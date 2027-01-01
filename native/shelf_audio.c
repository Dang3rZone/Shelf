// The part of shelf.h that needs FFmpeg, which the framework builds.
#include "shelf.h"

#include <libavformat/avformat.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

static void copy_tag(const AVFormatContext *format, const char *key, char *out, size_t size) {
  const AVDictionaryEntry *tag = av_dict_get(format->metadata, key, NULL, 0);
  if (tag) snprintf(out, size, "%s", tag->value);
}

void shelf_read_audio(const char *path, int want_cover, shelf_book *found) {
  AVFormatContext *format = NULL;
  found->sound = 1;
  if (avformat_open_input(&format, path, NULL, NULL) < 0) return;
  // An audiobook's artist can be who reads it, and its album artist who wrote it.
  copy_tag(format, "title", found->title, sizeof found->title);
  copy_tag(format, "artist", found->author, sizeof found->author);
  copy_tag(format, "album_artist", found->author, sizeof found->author);
  // An mp3 only says how long it is after a look at its sound.
  if (!want_cover && format->duration <= 0) avformat_find_stream_info(format, NULL);
  if (format->duration > 0) found->seconds = (double)format->duration / AV_TIME_BASE;
  for (unsigned i = 0; want_cover && i < format->nb_streams && !found->cover; ++i) {
    const AVPacket *picture = &format->streams[i]->attached_pic;
    if (!picture->size || !(found->cover = malloc(picture->size))) continue;
    found->cover_size = picture->size;
    memcpy(found->cover, picture->data, picture->size);
  }
  avformat_close_input(&format);
}
