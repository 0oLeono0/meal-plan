import { getApp } from '@firebase/app';
import { connectDatabaseEmulator, get, getDatabase, ref, runTransaction, type Database } from '@firebase/database';
import type { AccountConfig } from './accountConfig';
import { decodeAccountSnapshot, encodeAccountSnapshot, type AccountSnapshot } from './accountSnapshot';

const connectedEmulators = new WeakSet<Database>();

async function waitForConnection<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('backup-timeout')), 15_000);
  });
  try {
    return await Promise.race([request, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

export function connectAccountBackup(config: AccountConfig, databaseUrl: string, uid: string) {
  if (!/^[\w-]{1,128}$/.test(uid)) throw new Error('Unsupported account identifier');
  const app = getApp(`mealplan-${config.mode}`);
  const database = getDatabase(app, databaseUrl);
  if (config.mode === 'emulator' && !connectedEmulators.has(database)) {
    connectDatabaseEmulator(database, '127.0.0.1', 9000);
    connectedEmulators.add(database);
  }
  const location = ref(database, `mealplanSnapshots/${uid}`);
  const readCurrent = () => waitForConnection(get(location));
  return {
    async read() {
      const current = await readCurrent();
      return current.exists() ? decodeAccountSnapshot(current.val()) : null;
    },
    async create(snapshot: AccountSnapshot) {
      if (!navigator.onLine) throw new Error('backup-offline');
      const payload = encodeAccountSnapshot(snapshot);
      try {
        const result = await waitForConnection(runTransaction(location, current => current === null ? payload : undefined, { applyLocally: false }));
        return result.committed ? 'created' : 'exists';
      } catch (failure) {
        if (failure instanceof Error && failure.message === 'backup-timeout') throw failure;
        // Rules can reject the write if another device already created the copy.
        if ((await readCurrent()).exists()) return 'exists';
        throw failure;
      }
    },
  };
}
