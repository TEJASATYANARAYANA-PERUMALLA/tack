export interface OfflineTravelPack {
  packKey: string;
  title: string;
  packType: 'destination' | 'route' | 'itinerary' | 'region';
  regionCode?: string;
  centerLat: number;
  centerLng: number;
  zoomLevel: number;
  stops: Array<{ name: string; lat: number; lng: number; category?: string }>;
  notes: string;
  distanceMeters?: number;
  durationSeconds?: number;
  isRoadRouted?: boolean;
  includesBaseTiles: false;
  sourceAttribution: string;
  savedAt: string;
  sizeBytes: number;
}

const DB_NAME = 'tripmate_offline_travel_v1';
const STORE_NAME = 'packs';
const DB_VERSION = 1;
const MAX_PACK_BYTES = 10 * 1024 * 1024; // 10 MB per saved travel pack

export function estimatePackBytes(pack: Omit<OfflineTravelPack, 'sizeBytes'>): number {
  return new TextEncoder().encode(JSON.stringify(pack)).byteLength;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('Offline storage (IndexedDB) is unavailable in this browser.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'packKey' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open offline storage.'));
  });
}

export async function saveOfflineTravelPack(
  input: Omit<OfflineTravelPack, 'savedAt' | 'sizeBytes' | 'includesBaseTiles'>
): Promise<OfflineTravelPack> {
  const draft = {
    ...input,
    includesBaseTiles: false as const,
    savedAt: new Date().toISOString(),
  };
  const sizeBytes = estimatePackBytes(draft);
  if (sizeBytes > MAX_PACK_BYTES) {
    throw new Error('Travel pack exceeds the 10 MB offline storage limit.');
  }
  const full: OfflineTravelPack = { ...draft, sizeBytes };
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(full);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save offline pack.'));
  });
  db.close();
  return full;
}

export async function listOfflineTravelPacks(): Promise<OfflineTravelPack[]> {
  try {
    const db = await openOfflineDb();
    const items = await new Promise<OfflineTravelPack[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineTravelPack[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read offline packs.'));
    });
    db.close();
    return items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  } catch {
    return [];
  }
}

export async function deleteOfflineTravelPack(packKey: string): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(packKey);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to remove offline pack.'));
  });
  db.close();
}

export async function getOfflineStorageQuota(): Promise<{ usageBytes: number; quotaBytes: number }> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: est.usage ?? 0,
        quotaBytes: est.quota ?? 0,
      };
    }
  } catch {
    // Ignore unsupported quota API
  }
  return { usageBytes: 0, quotaBytes: 0 };
}
