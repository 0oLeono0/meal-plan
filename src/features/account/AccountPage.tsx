import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { AccountConfig } from '../../adapters/accountConfig';
import type { connectAccount, MealPlanAccount } from '../../adapters/firebaseAccount';
import { Button, Field } from '../../shared/ui';
import { AccountBackup } from './AccountBackup';

type Client = ReturnType<typeof connectAccount>;
type Mode = 'signIn' | 'register' | 'reset';
type Session = 'loading' | 'error' | MealPlanAccount | null;
const modeLabels = { signIn: 'Войти', register: 'Создать аккаунт', reset: 'Отправить ссылку' } as const;

function message(error: unknown, fallback: string) {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : '';
  switch (code) {
    case 'auth/invalid-email': return 'Проверьте адрес электронной почты.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password': return 'Проверьте почту и пароль.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements': return 'Выберите более надёжный пароль.';
    case 'auth/email-already-in-use':
    case 'auth/account-exists-with-different-credential': return 'Попробуйте войти способом, который использовали при регистрации.';
    case 'auth/popup-blocked': return 'Разрешите всплывающие окна для этой страницы и попробуйте ещё раз.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request': return 'Окно входа было закрыто.';
    case 'auth/network-request-failed': return 'Проверьте подключение к интернету и попробуйте ещё раз.';
    case 'auth/too-many-requests': return 'Слишком много попыток. Попробуйте позже.';
    default: return fallback;
  }
}

export function AccountPage({ config }: { config: AccountConfig | null }) {
  return <section className="account-page mx-auto grid max-w-[500px] gap-3" aria-labelledby="account-title">
    <h1 id="account-title" tabIndex={-1}>Учётная запись</h1>
    {config ? <AccountConnection config={config} /> : <p>Вход на этой установке MealPlan пока недоступен. Меню можно составлять в гостевом режиме.</p>}
    <Link className="action-link justify-self-start" to="/profile">К настройкам питания</Link>
  </section>;
}

function AccountConnection({ config }: { config: AccountConfig }) {
  const [client, setClient] = useState<Client | null>(null);
  const [session, setSession] = useState<Session>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import('../../adapters/firebaseAccount').then(({ connectAccount: connect }) => {
      if (!active) return;
      const connected = connect(config);
      setClient(connected);
      unsubscribe = connected.observe(account => { if (active) setSession(account); });
    }).catch(() => { if (active) setSession('error'); });
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [config, attempt]);

  if (session === 'loading') return <p role="status">Проверяем вход…</p>;
  if (session === 'error' || !client) return <div className="notice">
    <p role="alert">Не удалось подключить вход.</p>
    <Button onClick={() => { setSession('loading'); setAttempt(current => current + 1); }}>Повторить подключение</Button>
  </div>;
  return <>
    {config.mode === 'emulator' && <p className="notice">Тестовый вход. Используйте вымышленные данные.</p>}
    {session ? <Fragment key={session.uid}>
      <SignedIn client={client} account={session} />
      <AccountBackup config={config} uid={session.uid} isCurrent={client.isCurrent} />
    </Fragment> : <SignInForm client={client} />}
  </>;
}

function SignedIn({ client, account }: { client: Client; account: MealPlanAccount }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function leave() {
    setBusy(true);
    setError('');
    try { await client.signOut(); }
    catch (failure) { setError(message(failure, 'Не удалось выйти. Попробуйте ещё раз.')); }
    finally { setBusy(false); }
  }
  return <div className="card account-card grid gap-3">
    <p role="status">Вы вошли{account.email ? ` как ${account.email}` : ''}.</p>
    <p>Меню, настройки и запасы хранятся в этом браузере.</p>
    {error && <p role="alert" className="field-error">{error}</p>}
    <Button disabled={busy} onClick={() => void leave()}>{busy ? 'Выходим…' : 'Выйти'}</Button>
  </div>;
}

function SignInForm({ client }: { client: Client }) {
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const modeHeading = useRef<HTMLHeadingElement>(null);
  const focusModeHeading = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!focusModeHeading.current) return;
    focusModeHeading.current = false;
    modeHeading.current?.focus();
  }, [mode]);

  function choose(next: Mode) {
    focusModeHeading.current = true;
    setMode(next);
    setPassword('');
    setError('');
    setNotice('');
  }

  async function execute(action: () => Promise<void>, fallback: string) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try { await action(); }
    catch (failure) { setError(message(failure, fallback)); }
    finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = email.trim();
    if (mode === 'reset') {
      void execute(async () => {
        await client.reset(address);
        setNotice('Если эта почта зарегистрирована, на неё придёт ссылка для сброса пароля.');
      }, 'Не удалось запросить ссылку. Попробуйте ещё раз.');
    } else {
      void execute(() => client[mode](address, password),
        mode === 'register' ? 'Не удалось создать аккаунт. Проверьте данные и попробуйте ещё раз.' : 'Не удалось войти. Попробуйте ещё раз.');
    }
  }

  return <div className="card account-card grid gap-3">
    <h2 ref={modeHeading} tabIndex={-1}>{mode === 'register' ? 'Регистрация' : mode === 'reset' ? 'Восстановление пароля' : 'Вход по почте'}</h2>
    <form className="grid gap-3" method="post" onSubmit={submit}>
      <Field id="account-email" label="Электронная почта">
        <input id="account-email" name="email" type="email" autoComplete={mode === 'register' ? 'email' : 'username'} autoCapitalize="none" spellCheck={false}
          required disabled={busy} value={email} onChange={event => setEmail(event.target.value)} />
      </Field>
      {mode !== 'reset' && <Field id="account-password" label="Пароль">
        <input id="account-password" name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          required disabled={busy} value={password} onChange={event => setPassword(event.target.value)} />
      </Field>}
      {error && <p role="alert" className="field-error">{error}</p>}
      <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Подождите…' : modeLabels[mode]}</Button>
    </form>
    {notice && <p role="status">{notice}</p>}
    {mode === 'signIn' ? <>
      <div className="account-signin-divider" aria-hidden="true">или</div>
      <Button disabled={busy} onClick={() => void execute(client.google, 'Не удалось войти через Google. Попробуйте ещё раз.')}>Войти через Google</Button>
      <div className="account-secondary-actions">
        <Button disabled={busy} onClick={() => choose('register')}>Зарегистрироваться</Button>
        <Button disabled={busy} onClick={() => choose('reset')}>Забыли пароль?</Button>
      </div>
    </> : <Button disabled={busy} onClick={() => choose('signIn')}>Ко входу</Button>}
  </div>;
}
