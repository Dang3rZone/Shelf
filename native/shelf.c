#include "shelf.h"

#include "epub.h"

#include <stdlib.h>
#include <string.h>

static const float ROOM[] = {0x11 / 255.0f, 0x13 / 255.0f, 0x15 / 255.0f};

static void copy_text(fz_xml *package, const char *tag, char *out, size_t size) {
  const char *text = fz_xml_text(fz_xml_down(fz_xml_find_dfs(package, tag, NULL, NULL)));
  if (text) fz_strlcpy(out, text, size);
}

void shelf_read_epub(const char *path, int want_cover, shelf_book *found) {
  fz_context *ctx = fz_new_context(NULL, NULL, FZ_STORE_DEFAULT);
  fz_archive *zip = NULL;
  fz_xml *package = NULL, *length, *cover;
  fz_buffer *file = NULL;
  char from[2048], name[2048];
  if (!ctx) return;
  fz_var(zip);
  fz_var(package);
  fz_var(file);
  fz_try(ctx) {
    zip = fz_open_zip_archive(ctx, path);
    package = epub_package(ctx, zip, from, sizeof from);
    copy_text(package, "title", found->title, sizeof found->title);
    copy_text(package, "creator", found->author, sizeof found->author);
    found->sound = !!fz_xml_find_dfs(package, "item", "media-overlay", NULL);
    // Every chapter has its own length too, with its name in `refines`.
    length = fz_xml_find_dfs(package, "meta", "property", "media:duration");
    while (length && fz_xml_att(length, "refines"))
      length = fz_xml_find_next_dfs(length, "meta", "property", "media:duration");
    found->seconds = epub_seconds(fz_xml_text(fz_xml_down(length)), 0);
    // EPUB 3 marks the picture, EPUB 2 names its id.
    cover = fz_xml_find_dfs(package, "item", "properties", "cover-image");
    if (!cover && (cover = fz_xml_find_dfs(package, "meta", "name", "cover")))
      cover = fz_xml_find_dfs(package, "item", "id", fz_xml_att(cover, "content"));
    if (want_cover && cover) {
      epub_resolve(ctx, from, fz_xml_att(cover, "href"), name, sizeof name);
      file = fz_read_archive_entry(ctx, zip, name);
      found->cover = malloc(file->len);
      found->cover_size = found->cover ? file->len : 0;
      if (found->cover) memcpy(found->cover, file->data, file->len);
    }
  }
  fz_always(ctx) {
    fz_drop_buffer(ctx, file);
    fz_drop_xml(ctx, package);
    fz_drop_archive(ctx, zip);
  }
  fz_catch(ctx) fz_ignore_error(ctx);
  fz_drop_context(ctx);
}

// Paints an image over the whole of a new pixmap. Its pixels are BGR with alpha, which is ARGB in a little endian integer.
static fz_pixmap *paint(fz_context *ctx, fz_image *image, int width, int height, uint32_t *pixels) {
  fz_pixmap *pixmap = fz_new_pixmap_with_data(ctx, fz_device_bgr(ctx), width, height, NULL, 1, width * 4, (void *)pixels);
  fz_device *device = NULL;
  fz_var(device);
  fz_try(ctx) {
    fz_fill_pixmap_with_color(ctx, pixmap, fz_device_rgb(ctx), (float *)ROOM, fz_default_color_params);
    device = fz_new_draw_device(ctx, fz_identity, pixmap);
    fz_fill_image(ctx, device, image, fz_scale(width, height), 1, fz_default_color_params);
    fz_close_device(ctx, device);
  }
  fz_always(ctx) fz_drop_device(ctx, device);
  fz_catch(ctx) {
    fz_drop_pixmap(ctx, pixmap);
    fz_rethrow(ctx);
  }
  return pixmap;
}

int shelf_draw(const unsigned char *file, size_t size, int backdrop, int *width, int *height, uint32_t *pixels) {
  fz_context *ctx = fz_new_context(NULL, NULL, FZ_STORE_DEFAULT);
  fz_buffer *buffer = NULL;
  fz_image *image = NULL;
  fz_pixmap *drawn = NULL, *blurred = NULL;
  int done = 1;
  if (!ctx) return 0;
  fz_var(buffer);
  fz_var(image);
  fz_var(drawn);
  fz_var(blurred);
  fz_try(ctx) {
    buffer = fz_new_buffer_from_shared_data(ctx, file, size);
    image = fz_new_image_from_buffer(ctx, buffer);
    if (backdrop) {
      // Made tiny and big again, with a third of its light so the text on it stays readable.
      uint32_t tiny[9 * 16];
      drawn = paint(ctx, image, 16, 9, tiny);
      blurred = fz_scale_pixmap(ctx, drawn, 0, 0, *width, *height, NULL);
      for (int i = 0; i < *width * *height; ++i) {
        const unsigned char *from = blurred->samples + i * 4;
        pixels[i] = 0xFF000000u | from[2] / 3 << 16 | from[1] / 3 << 8 | from[0] / 3;
      }
    } else {
      const float scale = fz_min((float)*width / image->w, (float)*height / image->h);
      *width = fz_maxi(1, image->w * scale + 0.5f);
      *height = fz_maxi(1, image->h * scale + 0.5f);
      drawn = paint(ctx, image, *width, *height, pixels);
    }
  }
  fz_always(ctx) {
    fz_drop_pixmap(ctx, blurred);
    fz_drop_pixmap(ctx, drawn);
    fz_drop_image(ctx, image);
    fz_drop_buffer(ctx, buffer);
  }
  fz_catch(ctx) {
    fz_ignore_error(ctx);
    done = 0;
  }
  fz_drop_context(ctx);
  return done;
}
