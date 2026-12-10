import { useEffect, useRef, useState } from 'react';
import { accountDatabaseUrl, type AccountConfig } from '../../adapters/accountConfig';
import { assertReadableSnapshot, captureGuestSnapshot, type AccountSnapshot } from '../../adapters/accountSnapshot';
import { createWorkspace, isAccountWorkspace, readWorkspace, switchWorkspace } from '../../adapters/browserWorkspace';
import type { connectAccountBackup } from '../../adapters/firebaseAccountBackup';
import { Button } from '../../shared/ui';

type BackupClient = ReturnType<typeof connectAccountBackup>;
type Connection = 'loading' | 'error' | { client: BackupClient; snapshot: AccountSnapshot | null };

export function AccountBackup({ config, uid, isCurrent }: {
  config: AccountConfig;
  uid: string;
  isCurrent(uid: string): boolean;
}) {
  const [connection, setConnection] = useState<Connection>('loading');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const lock = useRef(false);
  const owner = { projectId: config.options.projectId, uid };
  const [localCopy] = useState(() => {
    try { return !!readWorkspace(window.localStorage, owner); } catch { return false; }
  });

  useEffect(() => {
    const url = accountDatabaseUrl;
    if (!url) return;
    let active = true;
    void import('../../adapters/firebaseAccountBackup').then(async ({ connectAccountBackup: connect }) => {
      if (!active) return;
      const client = connect(config, url, uid);
      const snapshot = await client.read();
      if (active) setConnection({ client, snapshot });
    }).catch(() => { if (active) setConnection('error'); });
    return () => { active = false; };
  }, [config, uid, attempt]);

  async function copyGuest() {
    if (typeof connection === 'string' || connection.snapshot || lock.current || !isCurrent(uid)) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try {
      const snapshot = captureGuestSnapshot(window.localStorage, Date.now());
      if (snapshot.entries.length === 0) { setNotice('На этом устройстве пока нет гостевых данных.'); return; }
      await assertReadableSnapshot(snapshot);
      if (!isCurrent(uid)) { setNotice('Войдите в аккаунт снова.'); return; }
      const result = await connection.client.create(snapshot);
      const saved = result === 'created' ? snapshot : await connection.client.read();
      if (!saved) throw new Error('Missing account copy');
      setConnection({ client: connection.client, snapshot: saved });
      setNotice(result === 'created' ? 'Копия сохранена в аккаунте.' : 'В аккаунте уже есть копия. Она сохранена без изменений.');
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      setNotice(reason === 'snapshot-too-large' ? 'Копия превышает 8 МБ. Гостевые данные остались на устройстве.'
        : reason === 'invalid-snapshot' ? 'В гостевых данных есть повреждённая запись. Данные на устройстве можно проверить перед повторной попыткой.'
        : reason === 'backup-timeout' ? 'MealPlan не получил подтверждение записи. Проверьте подключение и повторите. Уже сохранённая копия останется в аккаунте.'
        : 'Не удалось сохранить копию. Проверьте подключение и повторите.');
    } finally { lock.current = false; setBusy(false); }
  }

  async function open(snapshot: AccountSnapshot | null) {
    if (lock.current || !isCurrent(uid)) return;
    lock.current = true;
    setBusy(true);
    setNotice('');
    try {
      const storage = window.localStorage;
      if (!readWorkspace(storage, owner)) {
        if (!snapshot) { setNotice('Копия в аккаунте недоступна.'); return; }
        await assertReadableSnapshot(snapshot);
        const install = () => {
          if (!isCurrent(uid)) throw new Error('account-changed');
          createWorkspace(storage, owner, snapshot, crypto.randomUUID());
        };
        if (navigator.locks) await navigator.locks.request(`mealplan-copy-${owner.projectId}-${uid}`, install);
        else install();
      }
      if (!isCurrent(uid)) { setNotice('Войдите в аккаунт снова.'); return; }
      switchWorkspace(owner);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      setNotice(reason === 'invalid-snapshot' ? 'Копия содержит повреждённую запись. Гостевые данные по-прежнему доступны.'
        : reason === 'account-changed' ? 'Войдите в аккаунт снова.'
        : 'Не удалось открыть рабочую копию. Проверьте, достаточно ли места в браузере.');
    } finally { lock.current = false; setBusy(false); }
  }

  const snapshot = typeof connection === 'string' ? null : connection.snapshot;
  return <section className="card account-card grid gap-3" aria-labelledby="account-backup-title">
    <h2 id="account-backup-title">Копия данных в аккаунте</h2>
    <p>Скопируйте гостевые меню, запасы, настройки и историю в аккаунт. Рабочая копия открывается отдельно, а последующие правки сохраняются на этом устройстве.</p>
    {!accountDatabaseUrl ? <p>Для переноса данных требуется подключить хранилище Firebase.</p>
      : connection === 'loading' ? <p role="status">Проверяем копию…</p>
      : connection === 'error' ? <>
        <p role="alert">Не удалось прочитать копию в аккаунте.</p>
        <Button onClick={() => { setConnection('loading'); setAttempt(current => current + 1); }}>Повторить</Button>
      </> : snapshot ? <p>В аккаунте есть сохранённая копия.</p>
      : <Button disabled={busy} onClick={() => void copyGuest()}>{busy ? 'Сохраняем копию…' : 'Скопировать гостевые данные'}</Button>}
    {(snapshot || localCopy) && !isAccountWorkspace() && <Button disabled={busy} onClick={() => void open(snapshot)}>
      {localCopy ? 'Открыть рабочую копию' : 'Открыть копию на этом устройстве'}
    </Button>}
    {notice && <p role="status">{notice}</p>}
  </section>;
}
