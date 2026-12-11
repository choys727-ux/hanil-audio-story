import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { createThumbnail } from '../src/lib/createThumbnail.mjs';

const directory = path.join(process.cwd(), 'public', 'uploads');
let count = 0;
let originals = 0;
let thumbnails = 0;
for (const file of await readdir(directory, { withFileTypes: true })) {
  if (!file.isFile() || !/\.(jpg|jpeg|png|gif|webp)$/i.test(file.name)) continue;
  const input = path.join(directory, file.name);
  try {
    const url = await createThumbnail(input, file.name, directory);
    originals += (await stat(input)).size;
    thumbnails += (await stat(path.join(process.cwd(), 'public', url))).size;
    count++;
  } catch (error) {
    console.error(`Thumbnail failed: ${file.name}: ${error.message}`);
    process.exitCode = 1;
  }
}
console.log(JSON.stringify({ images: count, originalBytes: originals, thumbnailBytes: thumbnails }));
