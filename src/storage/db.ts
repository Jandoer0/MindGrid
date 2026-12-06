const DB_NAME = 'mindgrid';
const DB_VERSION = 2;

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  const opening = new Promise<IDBDatabase>((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB недоступна в этом окружении'));
      return;
    }
    let settled = false;
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const oldVersion = event.oldVersion;
      if (oldVersion < 1) {
        const sessions = db.createObjectStore('sessions', { keyPath: 'id' });
        sessions.createIndex('puzzleType', 'puzzleType');
        sessions.createIndex('updatedAt', 'updatedAt');
        db.createObjectStore('stats', { keyPath: 'id' });
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      if (oldVersion < 2) {
        db.createObjectStore('profiles', { keyPath: 'token' });
      }
      // Не удаляем неизвестные хранилища: сохранения чужих версий должны выжить.
    };
    request.onsuccess = () => {
      if (settled) {
        request.result.close();
        return;
      }
      settled = true;
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      settled = true;
      reject(request.error ?? new Error('Не удалось открыть IndexedDB'));
    };
    request.onblocked = () => {
      settled = true;
      reject(new Error('IndexedDB заблокирована другой вкладкой'));
    };
  });
  dbPromise = opening.catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Ошибка IndexedDB'));
  });
}

export function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Транзакция не удалась'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Транзакция отменена'));
  });
}

export function resetDatabaseConnection(): void {
  dbPromise = null;
}

export function resetDatabaseForTests(): void {
  resetDatabaseConnection();
}
