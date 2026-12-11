// Local uploads have a separately stored, small WebP cover. Never load the
// full-size original as a fallback in the browsing list.
export function thumbnailUrl(original?: string): string | null {
  if (!original || !/^\/uploads\/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|gif|webp)$/i.test(original)) return null;
  return original.replace('/uploads/', '/uploads/thumbnails/').replace(/\.[^.]+$/, '.webp');
}
