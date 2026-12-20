export interface AccountSession {
  username: string;
  isGuest: boolean;
  isAdmin?: boolean;
}

interface StoredAccountMeta {
  displayName: string;
  passwordHash: string;
  isAdmin?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface LoginResult {
  ok: boolean;
  error?: string;
  isNew?: boolean;
  isAdmin?: boolean;
  cloudData?: Record<string, unknown> | null;
}

const ACCOUNTS_INDEX_KEY = 'webkick3d_accounts_index_v1';
const ADMIN_USERNAME = 'guest';
const ADMIN_PASSWORD = 'siwoo@1213';

let currentSession: AccountSession | null = null;
let currentPasswordHash: string | null = null;
let cloudSyncTimer: number | null = null;
let pendingCloudBundleProvider: (() => Record<string, unknown>) | null = null;

export function getAuthApiBase(): string {
  const custom = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_MP_API_URL;
  if (custom) return custom.replace(/\/$/, '');
  const host = window.location.hostname;
  if (host === 'localhost' || host === '127.0.0.1') {
    return '';
  }
  return 'https://soccer-ilq9.onrender.com';
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

export async function hashPassword(username: string, password: string): Promise<string> {
  const input = `webkick3d::${normalizeUsername(username)}::${password}`;
  try {
    if (window.crypto?.subtle) {
      const data = new TextEncoder().encode(input);
      const digest = await window.crypto.subtle.digest('SHA-256', data);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // fallback below
  }
  // Deterministic fallback hash when WebCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function loadAccountsIndex(): Record<string, StoredAccountMeta> {
  try {
    const raw = localStorage.getItem(ACCOUNTS_INDEX_KEY);
    return raw ? (JSON.parse(raw) as Record<string, StoredAccountMeta>) : {};
  } catch {
    return {};
  }
}

function saveAccountsIndex(index: Record<string, StoredAccountMeta>): void {
  try {
    localStorage.setItem(ACCOUNTS_INDEX_KEY, JSON.stringify(index));
  } catch {
    // ignore quota errors
  }
}

export function setActiveAccountSession(session: AccountSession | null, passwordHash?: string | null): void {
  currentSession = session;
  currentPasswordHash = session && !session.isGuest ? (passwordHash ?? currentPasswordHash) : null;
}

export function getActiveAccountSession(): AccountSession | null {
  return currentSession;
}

export function getScopedStorageKey(baseKey: string): string | null {
  if (!currentSession || currentSession.isGuest) return null;
  const norm = normalizeUsername(currentSession.username);
  return `webkick3d_u_${norm}__${baseKey}`;
}

export function loadScopedJSON<T>(baseKey: string): T | null {
  const key = getScopedStorageKey(baseKey);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveScopedJSON(baseKey: string, val: unknown): void {
  const key = getScopedStorageKey(baseKey);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota errors
  }
  scheduleCloudSave();
}

export function registerCloudBundleProvider(fn: () => Record<string, unknown>): void {
  pendingCloudBundleProvider = fn;
}

export function scheduleCloudSave(): void {
  if (!currentSession || currentSession.isGuest || !currentPasswordHash || !pendingCloudBundleProvider) {
    return;
  }
  const apiBase = getAuthApiBase();
  if (!apiBase) return;
  if (cloudSyncTimer !== null) {
    window.clearTimeout(cloudSyncTimer);
  }
  cloudSyncTimer = window.setTimeout(() => {
    cloudSyncTimer = null;
    void pushCloudSaveNow();
  }, 900);
}

export async function pushCloudSaveNow(): Promise<void> {
  if (!currentSession || currentSession.isGuest || !currentPasswordHash || !pendingCloudBundleProvider) {
    return;
  }
  const apiBase = getAuthApiBase();
  if (!apiBase) return;
  try {
    const saveData = pendingCloudBundleProvider();
    await fetch(`${apiBase}/api/auth/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: normalizeUsername(currentSession.username),
        displayName: currentSession.username,
        passwordHash: currentPasswordHash,
        saveData,
      }),
    });
  } catch {
    // Offline or server sleeping — localStorage copy is already safely persisted
  }
}

export async function authenticateAccount(rawUsername: string, password: string): Promise<LoginResult> {
  const displayName = rawUsername.trim();
  const norm = normalizeUsername(displayName);
  if (displayName.length < 2) {
    return { ok: false, error: '이름을 2글자 이상 입력해 주세요.' };
  }
  if (password.length < 3) {
    return { ok: false, error: '비밀번호를 3글자 이상 입력해 주세요.' };
  }

  const passwordHash = await hashPassword(norm, password);
  const index = loadAccountsIndex();
  const localAcct = index[norm];

  // Built-in Admin Account (`guest` / `siwoo@1213`)
  const isAdminLogin = norm === ADMIN_USERNAME;
  if (isAdminLogin && password !== ADMIN_PASSWORD) {
    return { ok: false, error: '관리자 계정 비밀번호가 일치하지 않습니다.' };
  }

  // Try cloud auth first (with short 3.5s timeout so UI stays snappy even if Render is sleeping)
  const apiBase = getAuthApiBase();
  if (apiBase) {
    try {
      const ctrl = new AbortController();
      const t = window.setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: norm, displayName, passwordHash }),
        signal: ctrl.signal,
      });
      window.clearTimeout(t);
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        isNew?: boolean;
        saveData?: Record<string, unknown> | null;
      };
      if (res.status === 401 || data.ok === false) {
        return { ok: false, error: data.error || '비밀번호가 일치하지 않습니다.' };
      }
      if (data.ok) {
        // Also mirror account credentials locally
        index[norm] = {
          displayName,
          passwordHash,
          isAdmin: isAdminLogin,
          createdAt: localAcct?.createdAt ?? Date.now(),
          updatedAt: Date.now(),
        };
        saveAccountsIndex(index);
        setActiveAccountSession({ username: displayName, isGuest: false, isAdmin: isAdminLogin }, passwordHash);
        return {
          ok: true,
          isNew: Boolean(data.isNew) && !localAcct,
          isAdmin: isAdminLogin,
          cloudData: data.saveData ?? null,
        };
      }
    } catch {
      // Cloud unreachable/sleeping -> seamlessly fall back to local account verification!
    }
  }

  // Local account authentication / registration
  if (localAcct) {
    if (!isAdminLogin && localAcct.passwordHash !== passwordHash) {
      return { ok: false, error: '비밀번호가 일치하지 않습니다.' };
    }
    localAcct.passwordHash = passwordHash;
    localAcct.isAdmin = isAdminLogin;
    localAcct.updatedAt = Date.now();
    saveAccountsIndex(index);
    setActiveAccountSession({ username: localAcct.displayName, isGuest: false, isAdmin: isAdminLogin }, passwordHash);
    return { ok: true, isNew: false, isAdmin: isAdminLogin, cloudData: null };
  }

  // Brand-new account (or first-time Admin login on this browser)
  index[norm] = {
    displayName,
    passwordHash,
    isAdmin: isAdminLogin,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
  saveAccountsIndex(index);
  setActiveAccountSession({ username: displayName, isGuest: false, isAdmin: isAdminLogin }, passwordHash);
  return { ok: true, isNew: !isAdminLogin, isAdmin: isAdminLogin, cloudData: null };
}

export function listLocalAccountNames(): string[] {
  const index = loadAccountsIndex();
  return Object.values(index)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((a) => a.displayName)
    .slice(0, 6);
}

