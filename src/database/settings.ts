import { getDatabase } from './database';

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM settings WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)',
    [key, value]
  );
}

export async function getApiUrl(): Promise<string> {
  return (await getSetting('api_url')) ?? '';
}

export async function getSid(): Promise<string | null> {
  return getSetting('sid');
}

export async function setSid(sid: string): Promise<void> {
  await setSetting('sid', sid);
}

export async function getCsrfToken(): Promise<string | null> {
  return getSetting('csrf_token');
}

export async function setCsrfToken(token: string): Promise<void> {
  await setSetting('csrf_token', token);
}

export async function clearAuth(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    "DELETE FROM settings WHERE key IN ('sid', 'csrf_token', 'full_name', 'user_email', 'user_roles')"
  );
}

export async function getFullName(): Promise<string> {
  return (await getSetting('full_name')) ?? '';
}

export async function setFullName(name: string): Promise<void> {
  await setSetting('full_name', name);
}

export async function getUserEmail(): Promise<string> {
  return (await getSetting('user_email')) ?? '';
}

export async function setUserEmail(email: string): Promise<void> {
  await setSetting('user_email', email);
}

export async function getUserRoles(): Promise<string[]> {
  const raw = await getSetting('user_roles');
  if (!raw) return [];
  try { return JSON.parse(raw); } catch { return []; }
}

export async function setUserRoles(roles: string[]): Promise<void> {
  await setSetting('user_roles', JSON.stringify(roles));
}

// ── Cached reference data ────────────────────────────────────────────────────
// Lookup data (harvesters, blocks, tables) is cached so list fields and
// dropdowns render instantly and work offline. Refreshed in the background
// after each successful fetch.

interface Cache<T> {
  data: T;
  cachedAt: string;
}

async function getCache<T>(key: string): Promise<Cache<T> | null> {
  const [raw, at] = await Promise.all([
    getSetting(`cached_${key}`),
    getSetting(`cached_${key}_at`),
  ]);
  if (!raw || !at) return null;
  try {
    return { data: JSON.parse(raw) as T, cachedAt: at };
  } catch {
    return null;
  }
}

async function setCache<T>(key: string, value: T): Promise<void> {
  await Promise.all([
    setSetting(`cached_${key}`, JSON.stringify(value)),
    setSetting(`cached_${key}_at`, new Date().toISOString()),
  ]);
}

export const getCachedHarvesters = () => getCache<any[]>('harvesters');
export const setCachedHarvesters = (rows: any[]) => setCache('harvesters', rows);

export const getCachedBlocks = () => getCache<any[]>('blocks');
export const setCachedBlocks = (rows: any[]) => setCache('blocks', rows);

export const getCachedDryingTables = () => getCache<any[]>('drying_tables');
export const setCachedDryingTables = (rows: any[]) => setCache('drying_tables', rows);

export const getCachedBatches = () => getCache<any[]>('batches');
export const setCachedBatches = (rows: any[]) => setCache('batches', rows);

// ── Biometric ────────────────────────────────────────────────────────────────

export async function getBiometricEnabled(): Promise<boolean> {
  return (await getSetting('biometric_enabled')) === '1';
}

export async function setBiometricEnabled(on: boolean): Promise<void> {
  await setSetting('biometric_enabled', on ? '1' : '0');
}
