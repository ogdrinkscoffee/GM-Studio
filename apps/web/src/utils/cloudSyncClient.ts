import { GameHistoryItem, UserProfile, UserSettings } from '../types/chess';
import {
  StudioProgressSnapshot,
  applyProgressSnapshotToLocalStorage,
  collectLocalProgressSnapshot,
  emptyProgressSnapshot,
  mergeStudioData
} from '../engine/cloudSyncMerge';
import { ApiProblemError, parseProblemResponse } from './problemDetails';
import { createIdempotencyKey, offlineOutbox } from '../core/storage/offlineOutbox';

export const VAULT_ID_PATTERN = /^[a-zA-Z0-9_-]{3,64}$/;
export const E2EE_VAULT_ID_STORAGE_KEY = 'gm_e2ee_vault_id_v1';
export const E2EE_VAULT_ETAG_PREFIX = 'gm_e2ee_vault_etag_v1:';
const PBKDF2_ITERATIONS = 120_000;

export interface StudioBackupEnvelope {
  version: 1;
  exportedAt: string;
  profile: UserProfile;
  matches: GameHistoryItem[];
  progress: StudioProgressSnapshot;
}

export interface EncryptedVaultEnvelope {
  v: 1;
  alg: 'AES-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  ctB64: string;
}

function getWebCrypto(): Crypto {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is unavailable in this environment.');
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations = PBKDF2_ITERATIONS): Promise<CryptoKey> {
  const cryptoApi = getWebCrypto();
  const enc = new TextEncoder();
  const baseKey = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const saltCopy = new Uint8Array(salt);
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltCopy,
      iterations,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function deriveVaultAuthToken(vaultId: string, passphrase: string): Promise<string> {
  const cryptoApi = getWebCrypto();
  const data = new TextEncoder().encode(`gm-vault-auth-v1:${vaultId.trim()}:${passphrase}`);
  const digest = await cryptoApi.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export async function encryptVaultPayload(plaintext: string, passphrase: string): Promise<string> {
  if (passphrase.trim().length < 6) {
    throw new Error('Enter an encryption passphrase of at least 6 characters.');
  }
  const cryptoApi = getWebCrypto();
  const salt = cryptoApi.getRandomValues(new Uint8Array(16));
  const iv = cryptoApi.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await cryptoApi.subtle.encrypt(
    { name: 'AES-GCM', iv: new Uint8Array(iv) },
    key,
    encoded
  );
  const envelope: EncryptedVaultEnvelope = {
    v: 1,
    alg: 'AES-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ctB64: bytesToBase64(new Uint8Array(cipherBuffer))
  };
  return JSON.stringify(envelope);
}

export async function decryptVaultPayload(ciphertext: string, passphrase: string): Promise<string> {
  if (!passphrase.trim()) {
    throw new Error('Enter your vault passphrase to decrypt this backup.');
  }
  let parsed: Partial<EncryptedVaultEnvelope>;
  try {
    parsed = JSON.parse(ciphertext) as Partial<EncryptedVaultEnvelope>;
  } catch {
    throw new Error('Encrypted backup format is invalid.');
  }
  if (
    parsed.v !== 1 ||
    parsed.alg !== 'AES-GCM' ||
    typeof parsed.saltB64 !== 'string' ||
    typeof parsed.ivB64 !== 'string' ||
    typeof parsed.ctB64 !== 'string'
  ) {
    throw new Error('Unsupported encrypted vault envelope version.');
  }
  const salt = base64ToBytes(parsed.saltB64);
  const iv = base64ToBytes(parsed.ivB64);
  const ct = base64ToBytes(parsed.ctB64);
  const iterations =
    typeof parsed.iterations === 'number' && parsed.iterations >= 10_000 && parsed.iterations <= 1_000_000
      ? parsed.iterations
      : PBKDF2_ITERATIONS;
  const key = await deriveAesKey(passphrase, salt, iterations);
  try {
    const plainBuffer = await getWebCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv: new Uint8Array(iv) },
      key,
      new Uint8Array(ct)
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    throw new Error('Incorrect passphrase or corrupted encrypted backup.');
  }
}

export function buildStudioBackupEnvelope(payload: {
  profile?: UserProfile;
  matches?: GameHistoryItem[];
}): StudioBackupEnvelope {
  if (!payload.profile) {
    throw new Error('Studio profile state is unavailable to export.');
  }
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: payload.profile,
    matches: Array.isArray(payload.matches) ? payload.matches : [],
    progress: collectLocalProgressSnapshot()
  };
}

export function buildStudioBackupJson(payload: {
  profile?: UserProfile;
  matches?: GameHistoryItem[];
}): string {
  return JSON.stringify(buildStudioBackupEnvelope(payload), null, 2);
}

export function parseStudioBackupJson(rawText: string): StudioBackupEnvelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Selected file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup JSON must be an object.');
  }
  const candidate = parsed as Partial<StudioBackupEnvelope>;
  if (!candidate.profile || typeof candidate.profile !== 'object') {
    throw new Error('Backup JSON is missing a valid studio profile.');
  }
  const matches = Array.isArray(candidate.matches) ? candidate.matches : [];
  const progress =
    candidate.progress && typeof candidate.progress === 'object'
      ? { ...emptyProgressSnapshot(), ...candidate.progress }
      : emptyProgressSnapshot();
  return {
    version: 1,
    exportedAt: typeof candidate.exportedAt === 'string' ? candidate.exportedAt : new Date().toISOString(),
    profile: candidate.profile,
    matches,
    progress
  };
}

export function validateVaultId(vaultId: string): string {
  const clean = vaultId.trim();
  if (!VAULT_ID_PATTERN.test(clean)) {
    throw new Error('Vault ID must be 3–64 characters using letters, numbers, "-" or "_".');
  }
  return clean;
}

export function rememberVaultId(vaultId: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(E2EE_VAULT_ID_STORAGE_KEY, vaultId.trim());
  } catch {
    // ignore storage quota errors on device preference hint
  }
}

export function loadRememberedVaultId(): string {
  if (typeof localStorage === 'undefined') return '';
  try {
    return localStorage.getItem(E2EE_VAULT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveVaultEtag(vaultId: string, etag: string): void {
  if (typeof localStorage === 'undefined' || !etag) return;
  try {
    localStorage.setItem(`${E2EE_VAULT_ETAG_PREFIX}${vaultId.trim()}`, etag);
  } catch (err) {
    console.warn('Could not persist vault ETag:', err);
  }
}

export function loadVaultEtag(vaultId: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(`${E2EE_VAULT_ETAG_PREFIX}${vaultId.trim()}`) || null;
  } catch {
    return null;
  }
}

export async function pushEncryptedVault(params: {
  vaultId: string;
  passphrase: string;
  studioPayload: { profile?: UserProfile; matches?: GameHistoryItem[] };
  forceOverwrite?: boolean;
  idempotencyKey?: string;
}): Promise<{ updatedAt: number; version: number; etag: string; protected: boolean }> {
  const cleanId = validateVaultId(params.vaultId);
  const backupJson = buildStudioBackupJson(params.studioPayload);
  const encryptedPayload = await encryptVaultPayload(backupJson, params.passphrase);
  const token = await deriveVaultAuthToken(cleanId, params.passphrase);
  const idemKey = params.idempotencyKey || createIdempotencyKey('vaultpush');
  const knownEtag = params.forceOverwrite ? null : loadVaultEtag(cleanId);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-vault-token': token,
    'Idempotency-Key': idemKey
  };
  if (knownEtag) {
    headers['If-Match'] = knownEtag;
  }

  let res: Response;
  try {
    res = await fetch('/api/v1/sync/push', {
      method: 'POST',
      headers,
      body: JSON.stringify({ vaultId: cleanId, encryptedPayload })
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Network error reaching sync server.';
    offlineOutbox.enqueue({
      kind: 'e2ee_vault_push',
      idempotencyKey: idemKey,
      lastErrorCode: 'NETWORK_OFFLINE',
      lastErrorMessage: message
    });
    throw err;
  }

  if (!res.ok) {
    const problem = await parseProblemResponse(res, 'Failed to push encrypted backup to server vault.');
    if (problem.status === 409) {
      const queued = offlineOutbox.enqueue({
        kind: 'e2ee_vault_push',
        idempotencyKey: idemKey,
        lastErrorCode: problem.code ?? 'CONFLICT_STALE_VERSION',
        lastErrorMessage: problem.message,
        traceId: problem.traceId
      });
      if (queued.ok) {
        offlineOutbox.markConflict(queued.item.id, {
          code: problem.code,
          message: problem.message,
          traceId: problem.traceId
        });
      }
    }
    throw new ApiProblemError(problem);
  }

  const result = (await res.json()) as {
    updatedAt: number;
    version?: number;
    etag?: string;
    protected: boolean;
  };
  const resolvedVersion = typeof result.version === 'number' && result.version >= 1 ? result.version : 1;
  const resolvedEtag = result.etag || res.headers.get('etag') || `"v${resolvedVersion}"`;

  saveVaultEtag(cleanId, resolvedEtag);
  rememberVaultId(cleanId);
  offlineOutbox.removeByKind('e2ee_vault_push');

  return {
    updatedAt: result.updatedAt,
    version: resolvedVersion,
    etag: resolvedEtag,
    protected: result.protected
  };
}

export async function pullAndMergeVault(params: {
  vaultId: string;
  passphrase: string;
  localPayload: { profile?: UserProfile; matches?: GameHistoryItem[] };
  fallbackSettings: UserSettings;
  strategy?: 'merge' | 'keep_local' | 'use_cloud';
}): Promise<{
  mergedProfile: UserProfile;
  mergedMatches: GameHistoryItem[];
  mergedProgress: StudioProgressSnapshot;
  updatedAt: number;
  version: number;
  etag: string;
}> {
  const cleanId = validateVaultId(params.vaultId);
  if (!params.passphrase.trim()) {
    throw new Error('Enter your vault passphrase to pull & decrypt.');
  }
  const token = await deriveVaultAuthToken(cleanId, params.passphrase);

  const res = await fetch(`/api/v1/sync/pull/${encodeURIComponent(cleanId)}`, {
    method: 'GET',
    headers: {
      'x-vault-token': token
    }
  });

  if (!res.ok) {
    const problem = await parseProblemResponse(res, 'Failed to pull encrypted backup from server vault.');
    throw new ApiProblemError(problem);
  }

  const remote = (await res.json()) as {
    ciphertext?: string;
    updatedAt?: number;
    version?: number;
    etag?: string;
  };
  if (!remote.ciphertext) {
    throw new Error('Server vault returned an empty ciphertext payload.');
  }

  const decryptedJson = await decryptVaultPayload(remote.ciphertext, params.passphrase);
  const remoteBackup = parseStudioBackupJson(decryptedJson);
  const localProfile = params.localPayload.profile ?? remoteBackup.profile;
  const localMatches = Array.isArray(params.localPayload.matches) ? params.localPayload.matches : [];
  const localProgress = collectLocalProgressSnapshot();

  const merged = mergeStudioData({
    uid: cleanId,
    localProfile,
    localMatches,
    localProgress,
    defaultSettings: params.fallbackSettings,
    cloudState: {
      uid: cleanId,
      username: remoteBackup.profile.username,
      title: remoteBackup.profile.title,
      avatarSeed: remoteBackup.profile.avatarSeed,
      ratings: remoteBackup.profile.ratings,
      ratingHistory: remoteBackup.profile.ratingHistory,
      stats: remoteBackup.profile.stats,
      settings: remoteBackup.profile.settings,
      progress: remoteBackup.progress
    },
    cloudGames: remoteBackup.matches,
    strategy: params.strategy ?? 'merge'
  });

  const resolvedVersion = typeof remote.version === 'number' && remote.version >= 1 ? remote.version : 1;
  const resolvedEtag = remote.etag || res.headers.get('etag') || `"v${resolvedVersion}"`;

  applyProgressSnapshotToLocalStorage(merged.mergedProgress);
  saveVaultEtag(cleanId, resolvedEtag);
  rememberVaultId(cleanId);
  offlineOutbox.removeByKind('e2ee_vault_push');

  return {
    mergedProfile: merged.mergedProfile,
    mergedMatches: merged.mergedMatches,
    mergedProgress: merged.mergedProgress,
    updatedAt: Number(remote.updatedAt || Date.now()),
    version: resolvedVersion,
    etag: resolvedEtag
  };
}
