import { OnlinePlayerPublic, sanitizeOnlineUsername } from '../engine/onlineClassic';
import { UserProfile } from '../types/chess';
import {
  NativeAuthUser,
  dispatchNativeLocalAuth,
  hasNativeAuthBridge
} from '../utils/androidBridge';


export interface LocalAuthUser {
  uid: string;
  email: string;
  displayName: string;
  createdAt: number;
  provider?: 'firebase_google' | 'local';
}

interface StoredLocalUserRecord {
  userId: string;
  email: string;
  displayName: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
}

export class LocalAuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'LocalAuthError';
    this.code = code;
  }
}

export const MIN_LOCAL_PASSWORD_LENGTH = 8;
export const MAX_LOCAL_PASSWORD_LENGTH = 128;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IDB_NAME = 'gm_studio_local_auth';
const IDB_STORE = 'users';
const SESSION_KEY = 'gm_studio_current_user_id';
const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;

// In-memory store used only when IndexedDB is unavailable (e.g., Node test runner or strict private browsing).
const memoryUsersById = new Map<string, StoredLocalUserRecord>();
let memoryCurrentUserId: string | null = null;

export function normalizeAuthEmail(raw: string): string | null {
  const trimmed = String(raw || '').trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  if (!EMAIL_PATTERN.test(trimmed)) return null;
  return trimmed;
}

export function validateLocalPassword(password: string, label = 'Password'): string | null {
  if (!password) return `Please enter your ${label.toLowerCase()}.`;
  if (password.length < MIN_LOCAL_PASSWORD_LENGTH) {
    return `${label} must be at least ${MIN_LOCAL_PASSWORD_LENGTH} characters long.`;
  }
  if (password.length > MAX_LOCAL_PASSWORD_LENGTH) {
    return `${label} must be ${MAX_LOCAL_PASSWORD_LENGTH} characters or fewer.`;
  }
  return null;
}

export function sanitizeLocalHandle(raw: string | undefined, email: string): string {
  const cleaned = (raw || '')
    .replace(/[^a-zA-Z0-9_\-. ]/g, '')
    .trim()
    .slice(0, 32);
  if (cleaned.length >= 2) return cleaned;
  const emailPrefix = email
    .split('@')[0]
    .replace(/[^a-zA-Z0-9_\-]/g, '')
    .slice(0, 32);
  return sanitizeOnlineUsername(emailPrefix || 'GMPlayer', 'GMPlayer');
}

function fromNativeUser(user: NativeAuthUser): LocalAuthUser {
  return {
    uid: user.userId,
    email: user.email,
    displayName: user.displayName,
    createdAt: user.createdAt
  };
}

function fromStoredRecord(rec: StoredLocalUserRecord): LocalAuthUser {
  return {
    uid: rec.userId,
    email: rec.email,
    displayName: rec.displayName,
    createdAt: rec.createdAt
  };
}

export function buildLocalPublicProfile(
  user: LocalAuthUser,
  profile?: Partial<UserProfile>
): OnlinePlayerPublic {
  return {
    uid: user.uid,
    username: sanitizeOnlineUsername(user.displayName || profile?.username || 'GMPlayer', 'GMPlayer'),
    title: profile?.title || '',
    avatarSeed: profile?.avatarSeed || 'n',
    bulletElo: profile?.ratings?.bullet ?? 1200,
    blitzElo: profile?.ratings?.blitz ?? 1200,
    rapidElo: profile?.ratings?.rapid ?? 1200,
    classicalElo: profile?.ratings?.rapid ?? 1200,
    onlineGames: profile?.stats?.gamesPlayed ?? 0,
    onlineWins: profile?.stats?.wins ?? 0,
    onlineDraws: profile?.stats?.draws ?? 0,
    onlineLosses: profile?.stats?.losses ?? 0
  };
}

export function formatFriendlyAuthError(err: unknown): string {
  if (err instanceof LocalAuthError) return err.message;
  const msg = err instanceof Error ? err.message : String(err || 'Authentication failed.');
  return msg || 'Authentication failed.';
}

function toBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function constantTimeEquals(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function derivePbkdf2Bits(password: string, salt: Uint8Array): Promise<Uint8Array> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new LocalAuthError('auth/crypto-unavailable', 'Secure cryptographic hashing is unavailable.');
  }
  const encodedPassword = new TextEncoder().encode(password);
  const keyMaterial = await subtle.importKey('raw', encodedPassword, 'PBKDF2', false, ['deriveBits']);
  const saltCopy = new Uint8Array(salt.byteLength);
  saltCopy.set(salt);
  const derived = await subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );
  return new Uint8Array(derived);
}

async function hashNewPasswordWeb(password: string): Promise<{ passwordHash: string; salt: string }> {
  const salt = new Uint8Array(SALT_BYTES);
  globalThis.crypto.getRandomValues(salt);
  const derived = await derivePbkdf2Bits(password, salt);
  return {
    passwordHash: toBase64(derived),
    salt: toBase64(salt)
  };
}

async function verifyPasswordWeb(
  password: string,
  saltB64: string,
  expectedHashB64: string
): Promise<boolean> {
  try {
    const salt = fromBase64(saltB64);
    const expected = fromBase64(expectedHashB64);
    const candidate = await derivePbkdf2Bits(password, salt);
    return constantTimeEquals(candidate, expected);
  } catch {
    return false;
  }
}

function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readWebSessionUserId(): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      const id = localStorage.getItem(SESSION_KEY);
      if (id) return id;
    }
  } catch {
    // ignore storage access issues
  }
  return memoryCurrentUserId;
}

function writeWebSessionUserId(userId: string | null): void {
  memoryCurrentUserId = userId;
  try {
    if (typeof localStorage !== 'undefined') {
      if (userId) {
        localStorage.setItem(SESSION_KEY, userId);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    }
  } catch {
    // ignore storage access issues
  }
}

function openAuthDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          const store = db.createObjectStore(IDB_STORE, { keyPath: 'userId' });
          store.createIndex('email', 'email', { unique: true });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbFindByEmail(email: string): Promise<StoredLocalUserRecord | null> {
  const db = await openAuthDb();
  if (!db) {
    for (const rec of memoryUsersById.values()) {
      if (rec.email === email) return rec;
    }
    return null;
  }
  return new Promise(resolve => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const idx = tx.objectStore(IDB_STORE).index('email');
    const req = idx.get(email);
    req.onsuccess = () => resolve((req.result as StoredLocalUserRecord | undefined) || null);
    req.onerror = () => resolve(null);
  });
}

async function idbFindById(userId: string): Promise<StoredLocalUserRecord | null> {
  const db = await openAuthDb();
  if (!db) {
    return memoryUsersById.get(userId) || null;
  }
  return new Promise(resolve => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(userId);
    req.onsuccess = () => resolve((req.result as StoredLocalUserRecord | undefined) || null);
    req.onerror = () => resolve(null);
  });
}

async function idbInsertUser(user: StoredLocalUserRecord): Promise<void> {
  const db = await openAuthDb();
  if (!db) {
    for (const existing of memoryUsersById.values()) {
      if (existing.email === user.email) {
        throw new LocalAuthError(
          'auth/email-already-in-use',
          'An account with this email already exists. Try signing in instead.'
        );
      }
    }
    memoryUsersById.set(user.userId, user);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const req = tx.objectStore(IDB_STORE).add(user);
    req.onsuccess = () => resolve();
    req.onerror = () =>
      reject(
        new LocalAuthError(
          'auth/email-already-in-use',
          'An account with this email already exists. Try signing in instead.'
        )
      );
  });
}

async function idbPutUser(user: StoredLocalUserRecord): Promise<void> {
  const db = await openAuthDb();
  if (!db) {
    memoryUsersById.set(user.userId, user);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const req = tx.objectStore(IDB_STORE).put(user);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new LocalAuthError('auth/write-failed', 'Could not update local account.'));
  });
}

async function idbDeleteUser(userId: string): Promise<void> {
  const db = await openAuthDb();
  if (!db) {
    memoryUsersById.delete(userId);
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    const req = tx.objectStore(IDB_STORE).delete(userId);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(new LocalAuthError('auth/delete-failed', 'Could not delete local account.'));
  });
}

export async function getActiveLocalSession(): Promise<LocalAuthUser | null> {
  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('getSession');
    if (res.ok && res.user) return fromNativeUser(res.user);
    return null;
  }

  const userId = readWebSessionUserId();
  if (!userId) return null;
  const record = await idbFindById(userId);
  if (!record) {
    writeWebSessionUserId(null);
    return null;
  }
  return fromStoredRecord(record);
}

export async function createLocalEmailAccount(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<LocalAuthUser> {
  const normalizedEmail = normalizeAuthEmail(params.email);
  if (!normalizedEmail) {
    throw new LocalAuthError('auth/invalid-email', 'Please enter a valid email address.');
  }
  const passwordErr = validateLocalPassword(params.password, 'Password');
  if (passwordErr) {
    throw new LocalAuthError('auth/weak-password', passwordErr);
  }

  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('signUp', {
      email: normalizedEmail,
      password: params.password,
      displayName: params.displayName || ''
    });
    if (!res.ok || !res.user) {
      throw new LocalAuthError(res.code || 'auth/signup-failed', res.error || 'Could not create account.');
    }
    return fromNativeUser(res.user);
  }

  const existing = await idbFindByEmail(normalizedEmail);
  if (existing) {
    throw new LocalAuthError(
      'auth/email-already-in-use',
      'An account with this email already exists. Try signing in instead.'
    );
  }

  const { passwordHash, salt } = await hashNewPasswordWeb(params.password);
  const record: StoredLocalUserRecord = {
    userId: generateUuid(),
    email: normalizedEmail,
    displayName: sanitizeLocalHandle(params.displayName, normalizedEmail),
    passwordHash,
    salt,
    createdAt: Date.now()
  };

  await idbInsertUser(record);
  writeWebSessionUserId(record.userId);
  return fromStoredRecord(record);
}

export async function signInWithLocalEmail(params: {
  email: string;
  password: string;
}): Promise<LocalAuthUser> {
  const normalizedEmail = normalizeAuthEmail(params.email);
  if (!normalizedEmail) {
    throw new LocalAuthError('auth/invalid-email', 'Please enter a valid email address.');
  }
  if (!params.password) {
    throw new LocalAuthError('auth/invalid-credential', 'Please enter your password.');
  }

  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('signIn', {
      email: normalizedEmail,
      password: params.password
    });
    if (!res.ok || !res.user) {
      throw new LocalAuthError(res.code || 'auth/invalid-credential', res.error || 'Invalid email or password.');
    }
    return fromNativeUser(res.user);
  }

  const record = await idbFindByEmail(normalizedEmail);
  if (!record) {
    throw new LocalAuthError('auth/invalid-credential', 'Invalid email or password.');
  }

  const valid = await verifyPasswordWeb(params.password, record.salt, record.passwordHash);
  if (!valid) {
    throw new LocalAuthError('auth/invalid-credential', 'Invalid email or password.');
  }

  writeWebSessionUserId(record.userId);
  return fromStoredRecord(record);
}

export async function signOutLocalAccount(): Promise<void> {
  if (hasNativeAuthBridge()) {
    await dispatchNativeLocalAuth('signOut');
    return;
  }
  writeWebSessionUserId(null);
}

export async function updateLocalAccountDisplayName(
  userId: string,
  rawDisplayName: string
): Promise<LocalAuthUser> {
  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('updateDisplayName', {
      displayName: rawDisplayName
    });
    if (!res.ok || !res.user) {
      throw new LocalAuthError(res.code || 'auth/update-failed', res.error || 'Could not update handle.');
    }
    return fromNativeUser(res.user);
  }

  const existing = await idbFindById(userId);
  if (!existing) {
    throw new LocalAuthError('auth/not-authenticated', 'No active account session.');
  }
  const nextRecord: StoredLocalUserRecord = {
    ...existing,
    displayName: sanitizeLocalHandle(rawDisplayName, existing.email)
  };
  await idbPutUser(nextRecord);
  return fromStoredRecord(nextRecord);
}

export async function changeLocalAccountPassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): Promise<void> {
  const newPassErr = validateLocalPassword(params.newPassword, 'New password');
  if (newPassErr) {
    throw new LocalAuthError('auth/weak-password', newPassErr);
  }

  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('changePassword', {
      currentPassword: params.currentPassword,
      newPassword: params.newPassword
    });
    if (!res.ok) {
      throw new LocalAuthError(res.code || 'auth/update-failed', res.error || 'Could not update password.');
    }
    return;
  }

  const existing = await idbFindById(params.userId);
  if (!existing) {
    throw new LocalAuthError('auth/not-authenticated', 'No active account session.');
  }
  const valid = await verifyPasswordWeb(params.currentPassword, existing.salt, existing.passwordHash);
  if (!valid) {
    throw new LocalAuthError('auth/invalid-credential', 'Current password is incorrect.');
  }
  const { passwordHash, salt } = await hashNewPasswordWeb(params.newPassword);
  await idbPutUser({ ...existing, passwordHash, salt });
}

export async function deleteLocalAccount(userId: string, currentPassword: string): Promise<void> {
  if (!currentPassword) {
    throw new LocalAuthError('auth/invalid-credential', 'Enter your current password to delete your account.');
  }

  if (hasNativeAuthBridge()) {
    const res = await dispatchNativeLocalAuth('deleteAccount', { currentPassword });
    if (!res.ok) {
      throw new LocalAuthError(res.code || 'auth/delete-failed', res.error || 'Could not delete account.');
    }
    return;
  }

  const existing = await idbFindById(userId);
  if (existing) {
    const valid = await verifyPasswordWeb(currentPassword, existing.salt, existing.passwordHash);
    if (!valid) {
      throw new LocalAuthError('auth/invalid-credential', 'Current password is incorrect.');
    }
    await idbDeleteUser(userId);
  }
  writeWebSessionUserId(null);
}

// Test helper to reset in-memory fallback store during unit tests
export function __resetMemoryAuthStoreForTests(): void {
  memoryUsersById.clear();
  memoryCurrentUserId = null;
}
