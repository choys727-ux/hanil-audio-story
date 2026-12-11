const DB_NAME = 'hanil_audio_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'episodes';

export interface OfflineEpisodeRecord {
  id: string;
  epNum: number;
  origLang: 'KO' | 'JA';
  titleKo: string;
  titleJa: string;
  audioUrl: string;
  imageUrls: string[];
  durationSec: number;
  playCount: number;
  creator: {
    id: string;
    avatarEmoji: string;
    nameKo: string;
    nameJa: string;
    regionKo: string;
    regionJa: string;
    seriesKo: string;
    seriesJa: string;
    bioKo: string;
    bioJa: string;
    isVerified: boolean;
  };
  scripts: {
    id: string;
    lineOrder: number;
    origText: string;
    transText: string;
    startSec: number | null;
  }[];
  audioBlob: Blob | null;
  savedAt: number;
}

function openOfflineDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveEpisodeOffline(
  ep: Omit<OfflineEpisodeRecord, 'audioBlob' | 'savedAt'>
): Promise<void> {
  let audioBlob: Blob | null = null;

  if (ep.audioUrl) {
    try {
      const res = await fetch(ep.audioUrl);
      if (res.ok) {
        audioBlob = await res.blob();
      }
    } catch {
      // 샘플 데이터 등 실제 오디오 파일이 없는 경우에도 대본·메타데이터는 정상 저장
      audioBlob = null;
    }
  }

  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: OfflineEpisodeRecord = {
      ...ep,
      audioBlob,
      savedAt: Date.now(),
    };
    store.put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getAllOfflineEpisodes(): Promise<OfflineEpisodeRecord[]> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const list = (req.result || []) as OfflineEpisodeRecord[];
      list.sort((a, b) => b.savedAt - a.savedAt);
      resolve(list);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getOfflineEpisodeById(
  id: string
): Promise<OfflineEpisodeRecord | undefined> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(id);
    req.onsuccess = () => resolve(req.result as OfflineEpisodeRecord | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function removeOfflineEpisode(id: string): Promise<void> {
  const db = await openOfflineDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}