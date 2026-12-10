import type { AccountSnapshot } from './accountSnapshot';

export type WorkspaceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'length' | 'key'>;
export interface WorkspaceOwner { projectId: string; uid: string }
export interface LocalWorkspace { prefix: string }

const selectionKey = 'mealplan:workspace-selection:v1';
const workspacePrefix = 'mealplan:workspace-data:v1:';
const prefixPattern = /^mealplan:workspace-data:v1:[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}:$/;
let appPrefix = '';

function workspaceKey({ projectId, uid }: WorkspaceOwner) {
  return `mealplan:workspace:v1:${encodeURIComponent(projectId)}:${encodeURIComponent(uid)}`;
}

export function readWorkspace(storage: Pick<Storage, 'getItem'>, owner: WorkspaceOwner): LocalWorkspace | null {
  const prefix = storage.getItem(workspaceKey(owner));
  if (prefix === null) return null;
  if (!prefixPattern.test(prefix)) throw new Error('Invalid local workspace');
  return { prefix };
}

export function createWorkspace(storage: WorkspaceStorage, owner: WorkspaceOwner, snapshot: AccountSnapshot, id: string): LocalWorkspace {
  const existing = readWorkspace(storage, owner);
  if (existing) return existing;
  const prefix = workspacePrefix + id + ':';
  if (!prefixPattern.test(prefix)) throw new Error('Invalid workspace identifier');
  const written: string[] = [];
  function discard() {
    for (const key of written) storage.removeItem(key);
  }
  try {
    for (const { key, value } of snapshot.entries) {
      storage.setItem(prefix + key, value);
      written.push(prefix + key);
    }
    const concurrent = readWorkspace(storage, owner);
    if (concurrent) {
      discard();
      return concurrent;
    }
    // The existing application never observes a partially written workspace.
    storage.setItem(workspaceKey(owner), prefix);
    return { prefix };
  } catch (error) {
    discard();
    throw error;
  }
}

export function scopedStorage(storage: WorkspaceStorage, prefix: string): WorkspaceStorage {
  let visibleKeys: string[] | undefined;
  function keys() {
    if (!visibleKeys) {
      visibleKeys = [];
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key?.startsWith(prefix)) visibleKeys.push(key.slice(prefix.length));
      }
    }
    return visibleKeys;
  }
  return {
    get length() { return keys().length; },
    key(index) { return keys()[index] ?? null; },
    getItem(key) { return storage.getItem(prefix + key); },
    setItem(key, value) { storage.setItem(prefix + key, value); visibleKeys = undefined; },
    removeItem(key) { storage.removeItem(prefix + key); visibleKeys = undefined; },
  };
}

// Set before the application mounts. Leave it fixed for the page lifetime so any
// in-flight saves complete in the workspace in which they started.
export function setWorkspaceForPage(workspace: LocalWorkspace) { appPrefix = workspace.prefix; }
export function isAccountWorkspace() { return appPrefix !== ''; }
export function browserStorage(): WorkspaceStorage {
  const storage = window.localStorage;
  return appPrefix ? scopedStorage(storage, appPrefix) : storage;
}

export function browserStorageEventKey(event: StorageEvent): string | null | undefined {
  try { if (event.storageArea !== window.localStorage) return; } catch { return; }
  const key = event.key;
  if (key === null || !appPrefix) return key;
  return key.startsWith(appPrefix) ? key.slice(appPrefix.length) : undefined;
}

export function readWorkspaceSelection(): WorkspaceOwner | null {
  try {
    const raw = window.sessionStorage.getItem(selectionKey);
    if (!raw) return null;
    const owner: unknown = JSON.parse(raw);
    if (!owner || typeof owner !== 'object' || !('projectId' in owner) || !('uid' in owner)
      || typeof owner.projectId !== 'string' || typeof owner.uid !== 'string') return null;
    return { projectId: owner.projectId, uid: owner.uid };
  } catch { return null; }
}

export function clearWorkspaceSelection() {
  try { window.sessionStorage.removeItem(selectionKey); } catch { /* The guest workspace still opens. */ }
}

export function switchWorkspace(owner: WorkspaceOwner | null) {
  if (owner) window.sessionStorage.setItem(selectionKey, JSON.stringify(owner));
  else window.sessionStorage.removeItem(selectionKey);
  window.location.assign('/');
}
