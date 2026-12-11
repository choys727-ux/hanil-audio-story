import fs from 'fs';
import path from 'path';

const LIKES_FILE = path.join(process.cwd(), 'data', 'episode-likes.json');

function ensureLikesFile(): Record<string, number> {
  try {
    const dir = path.dirname(LIKES_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(LIKES_FILE)) {
      fs.writeFileSync(LIKES_FILE, '{}', 'utf8');
      return {};
    }
    const raw = fs.readFileSync(LIKES_FILE, 'utf8');
    return JSON.parse(raw || '{}');
  } catch {
    return {};
  }
}

export function getAllLikeCounts(): Record<string, number> {
  return ensureLikesFile();
}

export function updateEpisodeLike(episodeId: string, delta: 1 | -1): number {
  const map = ensureLikesFile();
  const next = Math.max(0, (map[episodeId] || 0) + delta);
  map[episodeId] = next;
  try {
    fs.writeFileSync(LIKES_FILE, JSON.stringify(map, null, 2), 'utf8');
  } catch {
    // ignore write error
  }
  return next;
}