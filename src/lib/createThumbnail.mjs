import sharp from 'sharp';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export async function createThumbnail(input, filename, uploadDir = path.join(process.cwd(), 'public', 'uploads')) {
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|gif|webp)$/i.test(filename)) {
    throw new Error('Invalid image filename');
  }
  const directory = path.join(uploadDir, 'thumbnails');
  await mkdir(directory, { recursive: true });
  const name = filename.replace(/\.[^.]+$/, '.webp');
  const temporary = path.join(directory, `${randomUUID()}.tmp`);
  try {
    await sharp(input, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize(160, 160, { fit: 'cover', withoutEnlargement: true })
      .webp({ quality: 65 })
      .toFile(temporary);
    await rename(temporary, path.join(directory, name));
  } finally {
    await rm(temporary, { force: true });
  }
  return `/uploads/thumbnails/${name}`;
}
