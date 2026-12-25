const DB_NAME = 'benzil_media_store_v1';
const DB_VERSION = 1;
const STORE_NAME = 'files';

interface StoredMediaRecord {
  id: string;
  blob: Blob;
  name: string;
  type: string;
  size: number;
  savedAt: string;
}

function openMediaDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open media storage.'));
  });
}

export async function saveMediaFile(
  id: string,
  file: Blob,
  meta: { name: string; type: string; size: number },
): Promise<void> {
  const db = await openMediaDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const record: StoredMediaRecord = {
      id,
      blob: file,
      name: meta.name,
      type: meta.type || 'application/octet-stream',
      size: meta.size,
      savedAt: new Date().toISOString(),
    };
    store.put(record);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error ?? new Error('Failed to save uploaded file.'));
    };
  });
}

export async function getMediaFile(id: string): Promise<StoredMediaRecord | null> {
  const db = await openMediaDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onsuccess = () => {
      db.close();
      resolve((request.result as StoredMediaRecord | undefined) ?? null);
    };
    request.onerror = () => {
      db.close();
      reject(request.error ?? new Error('Failed to read uploaded file.'));
    };
  });
}

export async function deleteMediaFile(id: string): Promise<void> {
  try {
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to delete uploaded file.'));
      };
    });
  } catch {
    // Gracefully ignore cleanup errors for missing entries
  }
}

export async function clearAllMediaFiles(): Promise<void> {
  try {
    const db = await openMediaDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error ?? new Error('Failed to clear media storage.'));
      };
    });
  } catch {
    // Ignore errors when resetting
  }
}

export function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
