/**
 * The whole database of the app as JSON, without any code of the app: that
 * would already convert what an older version has left. Both functions also run
 * inside of a page, so they must not use anything from around them.
 */
export interface StoreDump {
  name: string;
  keyPath: string | string[] | null;
  autoIncrement: boolean;
  indexes: { name: string; keyPath: string | string[]; unique: boolean; multiEntry: boolean }[];
  /** An ArrayBuffer in a value is `{ $bytes: "<Base64>" }`. */
  records: { key: string | number | (string | number)[]; value: unknown }[];
}

export interface DatabaseDump {
  name: string;
  version: number;
  stores: StoreDump[];
}

/** Rejects if there is no database, or something in it that JSON could not keep. */
export async function dumpDatabase(): Promise<DatabaseDump> {
  const NAME = 'alphabino';
  const done = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  function encoded(value: unknown): unknown {
    if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return value;
    if (Array.isArray(value)) return value.map(encoded);
    const type = Object.prototype.toString.call(value);
    if (type === '[object ArrayBuffer]') {
      const bytes = new Uint8Array(value as ArrayBuffer);
      return { $bytes: btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')) };
    }
    if (type !== '[object Object]') throw new Error(`Cannot be kept as JSON: ${type}`);
    return Object.fromEntries(Object.entries(value as object).map(([key, item]) => [key, encoded(item)]));
  }

  const opening = indexedDB.open(NAME);
  opening.onupgradeneeded = () => opening.transaction!.abort();
  const db = await done(opening);
  try {
    const names = [...db.objectStoreNames];
    const tx = db.transaction(names);
    const stores = await Promise.all(names.map(async (name): Promise<StoreDump> => {
      const store = tx.objectStore(name);
      const [keys, values] = await Promise.all([done(store.getAllKeys()), done(store.getAll())]);
      return {
        name,
        keyPath: store.keyPath,
        autoIncrement: store.autoIncrement,
        indexes: [...store.indexNames].map((index) => {
          const { keyPath, unique, multiEntry } = store.index(index);
          return { name: index, keyPath, unique, multiEntry };
        }),
        records: keys.map((key, i) => ({ key: key as string, value: encoded(values[i]) })),
      };
    }));
    return { name: NAME, version: db.version, stores };
  } finally {
    db.close();
  }
}

/** Replaces the database by the one in `dump`, with its version, its stores and their keys. */
export async function putDatabase(dump: DatabaseDump): Promise<void> {
  function decoded(value: unknown): unknown {
    if (typeof value !== 'object' || value === null) return value;
    if (Array.isArray(value)) return value.map(decoded);
    if ('$bytes' in value) return Uint8Array.from(atob(value.$bytes as string), (char) => char.charCodeAt(0)).buffer;
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, decoded(item)]));
  }

  await new Promise<void>((resolve, reject) => {
    const deleting = indexedDB.deleteDatabase(dump.name);
    deleting.onsuccess = () => resolve();
    deleting.onerror = () => reject(deleting.error);
  });
  await new Promise<void>((resolve, reject) => {
    const opening = indexedDB.open(dump.name, dump.version);
    opening.onerror = () => reject(opening.error);
    opening.onupgradeneeded = () => {
      for (const { name, keyPath, autoIncrement, indexes, records } of dump.stores) {
        const store = opening.result.createObjectStore(name, { keyPath, autoIncrement });
        for (const index of indexes) store.createIndex(index.name, index.keyPath, { unique: index.unique, multiEntry: index.multiEntry });
        for (const { key, value } of records) store.put(decoded(value), keyPath === null ? key : undefined);
      }
    };
    opening.onsuccess = () => {
      opening.result.close();
      resolve();
    };
  });
}
