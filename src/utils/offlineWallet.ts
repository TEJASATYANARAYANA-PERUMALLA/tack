/**
 * Browser IndexedDB offline cache for explicitly downloaded YatraSaathi AI
 * tickets, hotel vouchers, and emergency travel details.
 * Never caches raw card numbers, CVVs, passwords, or auth tokens.
 */

export interface OfflineWalletRecord {
  id: string;
  reference: string;
  type: string;
  title: string;
  subtitle: string;
  provider: string;
  travelDate: string;
  travelDateTime: string;
  seatsOrRooms: string;
  status: string;
  paymentStatus: string;
  isDemo: boolean;
  ticketCode: string | null;
  pnr: string | null;
  issuerType: string | null;
  cancellationPolicy: string;
  details: Record<string, string>;
  updatedAt: string;
  cachedAt: string;
  pdfBlob?: Blob;
  pdfFilename?: string;
}

export type OfflineSyncState = 'available-offline' | 'download-required' | 'updated';

const DB_NAME = 'yatrasaathi_offline_wallet_v1';
const DB_VERSION = 1;
const STORE_NAME = 'documents';

function openWalletDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Offline storage is not supported in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Unable to open offline wallet storage.'));
  });
}

export async function saveWalletItemOffline(record: OfflineWalletRecord): Promise<void> {
  const db = await openWalletDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put({
      ...record,
      cachedAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save item offline.'));
  });
  db.close();
}

export async function listOfflineWalletItems(): Promise<OfflineWalletRecord[]> {
  try {
    const db = await openWalletDb();
    const rows = await new Promise<OfflineWalletRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineWalletRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed to read offline wallet.'));
    });
    db.close();
    return rows;
  } catch {
    return [];
  }
}

export async function removeOfflineWalletItem(id: string): Promise<void> {
  const db = await openWalletDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to remove offline item.'));
  });
  db.close();
}

export function getOfflineSyncState(
  cached: OfflineWalletRecord | undefined,
  serverUpdatedAt?: string
): OfflineSyncState {
  if (!cached) return 'download-required';
  if (serverUpdatedAt && new Date(serverUpdatedAt).getTime() > new Date(cached.cachedAt).getTime()) {
    return 'updated';
  }
  return 'available-offline';
}

export const INDIA_EMERGENCY_INFO = [
  { label: 'All-in-One Emergency', number: '112' },
  { label: 'Police', number: '100' },
  { label: 'Ambulance / Medical', number: '108' },
  { label: 'Tourist Helpline (India)', number: '1363' },
  { label: 'Railway Enquiry / Help', number: '139' },
  { label: 'Women Helpline', number: '181' },
];
