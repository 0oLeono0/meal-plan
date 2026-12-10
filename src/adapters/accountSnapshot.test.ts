import { describe, expect, it } from 'vitest';
import { assertReadableSnapshot, captureGuestSnapshot, decodeAccountSnapshot, encodeAccountSnapshot } from './accountSnapshot';
import { createWorkspace, readWorkspace, scopedStorage, type WorkspaceStorage } from './browserWorkspace';
import { DRAFT_KEY } from './guestDraft';
import { PANTRY_INVENTORY_KEY } from './pantryInventory';

const guest = { [DRAFT_KEY]: '{"schemaVersion":1}', [PANTRY_INVENTORY_KEY]: '{"version":1,"rows":[]}' };
const owner = { projectId: 'demo-mealplan', uid: 'user-A' };
const id = '7db94050-6128-4636-8d81-02205632cb7d';

function memory(entries: Record<string, string>, fail?: string) {
  const map = new Map(Object.entries(entries));
  const storage: WorkspaceStorage = {
    get length() { return map.size; },
    key(index) { return [...map.keys()][index] ?? null; },
    getItem(key) { return map.get(key) ?? null; },
    setItem(key, value) { if (fail && key.endsWith(fail)) throw new Error('Storage full'); map.set(key, value); },
    removeItem(key) { map.delete(key); },
  };
  return { map, storage };
}

describe('account snapshot', () => {
  it('captures arbitrary-size supported records while leaving unrelated data and credentials behind', () => {
    const active = JSON.stringify({ fixture: 'я'.repeat(1_600_000) });
    const { storage } = memory({ ...guest, 'mealplan:guest:active-plan:v1': active, 'firebase:authUser:test': 'private' });
    const snapshot = captureGuestSnapshot(storage, 1000);
    expect(snapshot.entries.map(({ key }) => key).sort())
      .toEqual([DRAFT_KEY, PANTRY_INVENTORY_KEY, 'mealplan:guest:active-plan:v1'].sort());
    expect(decodeAccountSnapshot(encodeAccountSnapshot(snapshot))).toEqual(snapshot);
  });

  it('rejects unknown keys, duplicate records and malformed payloads', () => {
    const snapshot = captureGuestSnapshot(memory(guest).storage, 1000);
    const first = snapshot.entries[0];
    for (const entries of [[first, first], [{ ...first, key: 'firebase:authUser:test' }], [{ ...first, value: 'garbled' }]]) {
      expect(() => decodeAccountSnapshot(JSON.stringify({ ...snapshot, entries }))).toThrow('invalid-snapshot');
    }
    expect(() => decodeAccountSnapshot('null')).toThrow();
  });

  it('leaves incompatible records out of the transfer by failing validation', async () => {
    const snapshot = captureGuestSnapshot(memory(guest).storage, 1000);
    await expect(assertReadableSnapshot(snapshot)).rejects.toThrow('invalid-snapshot');
  });
});

describe('local account workspace', () => {
  it('installs an isolated copy and reopens it without replacing local edits', () => {
    const { storage } = memory(guest);
    const snapshot = captureGuestSnapshot(storage, 1000);
    const workspace = createWorkspace(storage, owner, snapshot, id);
    const account = scopedStorage(storage, workspace.prefix);
    expect(account.getItem(DRAFT_KEY)).toBe(guest[DRAFT_KEY]);
    account.setItem(DRAFT_KEY, '{"modified":true}');
    expect(createWorkspace(storage, owner, snapshot, '7ad94050-6128-4636-8d81-02205632cb7d')).toEqual(workspace);
    expect(storage.getItem(DRAFT_KEY)).toBe(guest[DRAFT_KEY]);
    expect(account.getItem(DRAFT_KEY)).toBe('{"modified":true}');
    expect(readWorkspace(storage, { ...owner, uid: 'user-B' })).toBeNull();
  });

  it('discards staged records on storage failure and leaves guest data available', () => {
    const snapshot = captureGuestSnapshot(memory(guest).storage, 1000);
    const local = memory(guest, PANTRY_INVENTORY_KEY);
    expect(() => createWorkspace(local.storage, owner, snapshot, id)).toThrow('Storage full');
    expect([...local.map]).toEqual(Object.entries(guest));
    expect(readWorkspace(local.storage, owner)).toBeNull();
  });
});
