interface WebOptions {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export type AccountConfig =
  | { mode: 'cloud'; options: WebOptions }
  | { mode: 'emulator'; options: Pick<WebOptions, 'apiKey' | 'authDomain' | 'projectId'> };

const domainName = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

export function readAccountConfig(values: Partial<WebOptions & { emulator: string }>, development: boolean, hostname: string): AccountConfig | null {
  if (values.emulator === 'true') {
    if (!development || !['localhost', '127.0.0.1', '[::1]'].includes(hostname)) return null;
    return { mode: 'emulator', options: { apiKey: 'demo-mealplan-key', authDomain: '127.0.0.1', projectId: 'demo-mealplan' } };
  }
  const apiKey = values.apiKey?.trim();
  const authDomain = values.authDomain?.trim();
  const projectId = values.projectId?.trim();
  const appId = values.appId?.trim();
  if (!apiKey || !authDomain || !domainName.test(authDomain) || !projectId || !appId) return null;
  return { mode: 'cloud', options: { apiKey, authDomain, projectId, appId } };
}

export const accountConfig = readAccountConfig({
  emulator: import.meta.env.VITE_MEALPLAN_AUTH_EMULATOR,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}, import.meta.env.DEV, typeof window === 'undefined' ? '' : window.location.hostname);

function readDatabaseUrl(value: string | undefined) {
  try {
    const url = new URL(value ?? '');
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.search || url.hash
      || url.pathname !== '/' || !/\.(?:firebaseio\.com|firebasedatabase\.app)$/.test(url.hostname)) return null;
    return url.origin;
  } catch { return null; }
}

export const accountDatabaseUrl = accountConfig?.mode === 'emulator'
  ? import.meta.env.VITE_MEALPLAN_BACKUP_EMULATOR === 'true' ? 'https://demo-mealplan-default-rtdb.firebaseio.com' : null
  : accountConfig?.mode === 'cloud' ? readDatabaseUrl(import.meta.env.VITE_FIREBASE_DATABASE_URL) : null;
