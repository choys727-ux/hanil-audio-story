export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_UPLOAD_BODY_BYTES = MAX_AUDIO_BYTES + 1024 * 1024;

export class UploadTooLargeError extends Error {}

// Enforce the limit while reading, including requests without Content-Length.
export async function readUploadForm(req: Request): Promise<FormData> {
  if (Number(req.headers.get('content-length')) > MAX_UPLOAD_BODY_BYTES) {
    throw new UploadTooLargeError();
  }
  const reader = req.body?.getReader();
  if (!reader) throw new Error('Missing request body');
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_UPLOAD_BODY_BYTES) {
        await reader.cancel();
        throw new UploadTooLargeError();
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(Buffer.concat(chunks), {
    headers: { 'Content-Type': req.headers.get('content-type') || '' },
  }).formData();
}

// Use a canonical extension derived from content, never the supplied filename.
export function detectUploadType(bytes: Buffer): { ext: string; kind: 'audio' | 'image' } | null {
  const starts = (hex: string) => bytes.subarray(0, hex.length / 2).equals(Buffer.from(hex, 'hex'));
  const text = (start: number, end: number) => bytes.toString('ascii', start, end);
  if (starts('89504e470d0a1a0a')) return { ext: '.png', kind: 'image' };
  if (starts('ffd8ff')) return { ext: '.jpg', kind: 'image' };
  if (text(0, 6) === 'GIF87a' || text(0, 6) === 'GIF89a') return { ext: '.gif', kind: 'image' };
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP') return { ext: '.webp', kind: 'image' };
  if (text(0, 4) === 'RIFF' && text(8, 12) === 'WAVE') return { ext: '.wav', kind: 'audio' };
  if (text(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 6) !== 0)) {
    return { ext: '.mp3', kind: 'audio' };
  }
  if (text(0, 4) === 'OggS') return { ext: '.ogg', kind: 'audio' };
  if (text(0, 4) === 'fLaC') return { ext: '.flac', kind: 'audio' };
  if (starts('1a45dfa3')) return { ext: '.webm', kind: 'audio' };
  if (bytes[0] === 0xff && (bytes[1] & 0xf6) === 0xf0) return { ext: '.aac', kind: 'audio' };
  if (text(4, 8) === 'ftyp' && ['M4A ', 'M4B ', 'isom', 'iso2', 'mp41', 'mp42'].includes(text(8, 12))) {
    return { ext: '.m4a', kind: 'audio' };
  }
  return null;
}
