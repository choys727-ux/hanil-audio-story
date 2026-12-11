import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { createThumbnail } from '../src/lib/createThumbnail.mjs';

test('thumbnail is persisted as a small WebP without modifying source', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'hanil-thumbnail-'));
  try {
    const original = await sharp({ create: { width: 1200, height: 800, channels: 3, background: '#e0a050' } }).png().toBuffer();
    const snapshot = Buffer.from(original);
    const url = await createThumbnail(original, 'sample.png', directory);
    assert.equal(url, '/uploads/thumbnails/sample.webp');
    const saved = await readFile(path.join(directory, 'thumbnails', 'sample.webp'));
    const meta = await sharp(saved).metadata();
    assert.equal(meta.width, 160);
    assert.equal(meta.height, 160);
    assert.equal(meta.format, 'webp');
    assert.ok(saved.length < original.length);
    assert.deepEqual(original, snapshot);
    await assert.rejects(createThumbnail(original, '../escape.png', directory));
    await assert.rejects(createThumbnail(Buffer.from('not an image'), 'bad.png', directory));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
