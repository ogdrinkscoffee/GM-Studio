export type AndroidUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up_to_date'
  | 'downloading'
  | 'verifying'
  | 'permission_required'
  | 'installing'
  | 'ready'
  | 'unavailable'
  | 'error';

export type AndroidInstallerMode = 'package_installer' | 'file_provider' | 'web_reload' | null;
export type AndroidUpdateSource = 'in_app_manifest' | 'github_release' | null;
export type AndroidUpdateDelivery = 'web_bundle' | 'apk_delta' | 'apk_full' | null;

export interface AndroidUpdateState {
  status: AndroidUpdateStatus;
  isManual: boolean;
  currentVersion: string;
  currentVersionCode: number;
  nativeVersion?: string;
  nativeVersionCode?: number;
  latestVersion: string | null;
  latestVersionCode: number | null;
  bytesDownloaded: number;
  totalBytes: number;
  progressPercent: number;
  releaseNotes: string | null;
  expectedSha256: string | null;
  installerMode: AndroidInstallerMode;
  errorCode: string | null;
  errorMessage: string | null;
  isCancelled: boolean;
  updateSource: AndroidUpdateSource;
  releaseUrl: string | null;
  updateDelivery?: AndroidUpdateDelivery;
  downloadBytes?: number;
  fullApkBytes?: number;
  patchBaseVersionCode?: number | null;
}

export interface WebBundleUpdateEntry {
  versionCode: number;
  versionName: string;
  url: string;
  sha256: string;
  byteSize: number;
  minNativeVersionCode: number;
  nativeFingerprint: string;
}

export interface ApkDeltaPatchEntry {
  baseVersionCode: number;
  baseVersionName: string;
  baseSha256: string;
  url: string;
  sha256: string;
  byteSize: number;
}

export interface ApkUpdateManifest {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256: string;
  signerSha256?: string;
  byteSize?: number;
  apkBytes?: number;
  nativeFingerprint?: string;
  webBundle?: WebBundleUpdateEntry;
  deltas?: ApkDeltaPatchEntry[];
  notes: string;
}

export type ManifestValidationResult =
  | { ok: true; manifest: ApkUpdateManifest }
  | { ok: false; errorCode: string; message: string };

export type NativeAuthAction =
  | 'getSession'
  | 'signUp'
  | 'signIn'
  | 'signOut'
  | 'updateDisplayName'
  | 'changePassword'
  | 'deleteAccount';

export interface NativeAuthUser {
  userId: string;
  email: string;
  displayName: string;
  createdAt: number;
}

export interface NativeAuthResponse {
  ok: boolean;
  user?: NativeAuthUser | null;
  code?: string;
  error?: string;
}

export interface AndroidNativeBridge {
  setSystemBarStyle?: (bgHex: string, isLight: boolean) => void;
  openExternalUrl?: (url: string) => void;
  authDispatch?: (requestId: string, action: string, payloadJson: string) => void;
  vibrate?: (durationMs: number) => void;
  minimizeApp?: () => void;
  checkForAppUpdate?: () => void;
  checkForAppUpdateSilent?: () => void;
  startApkUpdateDownload?: () => void;
  startFullApkFallbackDownload?: () => void;
  reloadUpdatedApp?: () => void;
  cancelApkUpdateDownload?: () => void;
  dismissUpdateForSession?: (versionCode: number) => void;
  dismissUpdateVersion?: (versionCode: number, versionName: string) => void;
  installDownloadedUpdate?: () => void;
  openInstallPermissionSettings?: () => void;
  getAppUpdateState?: () => string;
  dlcDispatch?: (requestId: string, action: string, payloadJson: string) => void;
}

declare global {
  interface Window {
    Android?: AndroidNativeBridge;
    __onNativeAuthResult?: (requestId: string, result: NativeAuthResponse) => void;
    __onAndroidUpdateState?: (state: Partial<AndroidUpdateState>) => void;
    __onNativeDlcProgress?: (payload: {
      packId: string;
      bytesDownloaded: number;
      totalBytes: number;
      resumeSupported: boolean;
    }) => void;
    __onNativeDlcResult?: (requestId: string, result: Record<string, unknown>) => void;
    __handleAndroidBack?: () => boolean;
  }
}

export const DEV_AI_STUDIO_APP_URL =
  'https://ais-dev-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app';
export const SHARED_AI_STUDIO_APP_URL =
  'https://ais-pre-juhglasbie3ax5ryqh7h6s-528486795455.europe-west1.run.app';

export function getTrustedAiStudioHosts(): string[] {
  const hosts = new Set<string>();
  for (const urlStr of [DEV_AI_STUDIO_APP_URL, SHARED_AI_STUDIO_APP_URL]) {
    try {
      const host = new URL(urlStr).hostname.toLowerCase();
      if (host) hosts.add(host);
    } catch (err) {
      console.warn('[androidBridge] Invalid built-in AI Studio URL:', err);
    }
  }
  const env = (import.meta as { env?: { VITE_WEB_APP_URL?: string; VITE_APK_AUTH_URL?: string } }).env;
  for (const raw of [env?.VITE_WEB_APP_URL, env?.VITE_APK_AUTH_URL]) {
    if (!raw) continue;
    try {
      const host = new URL(raw.trim()).hostname.toLowerCase();
      if (host) hosts.add(host);
    } catch (err) {
      console.warn('[androidBridge] Ignoring invalid env origin URL:', raw, err);
    }
  }
  return Array.from(hosts);
}

export function isTrustedAiStudioOrigin(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return getTrustedAiStudioHosts().includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

const APK_SHA256_REGEX = /^[0-9a-fA-F]{64}$/;

const DEFAULT_UPDATE_STATE: AndroidUpdateState = {
  status: 'idle',
  isManual: false,
  currentVersion: '1.1.0',
  currentVersionCode: 2,
  nativeVersion: '1.1.0',
  nativeVersionCode: 2,
  latestVersion: null,
  latestVersionCode: null,
  bytesDownloaded: 0,
  totalBytes: -1,
  progressPercent: 0,
  releaseNotes: null,
  expectedSha256: null,
  installerMode: null,
  errorCode: null,
  errorMessage: null,
  isCancelled: false,
  updateSource: null,
  releaseUrl: null,
  updateDelivery: null,
  downloadBytes: -1,
  fullApkBytes: -1,
  patchBaseVersionCode: null
};

let currentUpdateState: AndroidUpdateState = { ...DEFAULT_UPDATE_STATE };
const updateListeners = new Set<(state: AndroidUpdateState) => void>();
let updaterHookInitialized = false;
const sessionSnoozedVersionCodes = new Set<number>();
const sessionSnoozedVersionNames = new Set<string>();

function normalizeVersionKey(versionName: string | null | undefined): string {
  return (versionName ?? '').trim().replace(/^v/i, '').toLowerCase();
}

function sanitizeHttpsReleaseUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function normalizeUpdateState(
  raw: Partial<AndroidUpdateState> | null | undefined,
  base: AndroidUpdateState = currentUpdateState
): AndroidUpdateState {
  if (!raw || typeof raw !== 'object') {
    return base;
  }
  const validStatuses: AndroidUpdateStatus[] = [
    'idle',
    'checking',
    'available',
    'up_to_date',
    'downloading',
    'verifying',
    'permission_required',
    'installing',
    'ready',
    'unavailable',
    'error'
  ];
  const nextStatus = validStatuses.includes(raw.status as AndroidUpdateStatus)
    ? (raw.status as AndroidUpdateStatus)
    : base.status;

  const installerMode: AndroidInstallerMode =
    raw.installerMode === 'package_installer' ||
    raw.installerMode === 'file_provider' ||
    raw.installerMode === 'web_reload'
      ? raw.installerMode
      : null;

  const updateDelivery: AndroidUpdateDelivery =
    raw.updateDelivery === 'web_bundle' ||
    raw.updateDelivery === 'apk_delta' ||
    raw.updateDelivery === 'apk_full'
      ? raw.updateDelivery
      : null;

  return {
    status: nextStatus,
    isManual: Boolean(raw.isManual),
    currentVersion:
      typeof raw.currentVersion === 'string' && raw.currentVersion.trim()
        ? raw.currentVersion.trim()
        : base.currentVersion,
    currentVersionCode:
      typeof raw.currentVersionCode === 'number' && Number.isFinite(raw.currentVersionCode)
        ? raw.currentVersionCode
        : base.currentVersionCode,
    nativeVersion:
      typeof raw.nativeVersion === 'string' && raw.nativeVersion.trim()
        ? raw.nativeVersion.trim()
        : base.nativeVersion,
    nativeVersionCode:
      typeof raw.nativeVersionCode === 'number' && Number.isFinite(raw.nativeVersionCode)
        ? raw.nativeVersionCode
        : base.nativeVersionCode,
    latestVersion: typeof raw.latestVersion === 'string' && raw.latestVersion.trim() ? raw.latestVersion.trim() : null,
    latestVersionCode:
      typeof raw.latestVersionCode === 'number' && Number.isFinite(raw.latestVersionCode)
        ? raw.latestVersionCode
        : null,
    bytesDownloaded:
      typeof raw.bytesDownloaded === 'number' && Number.isFinite(raw.bytesDownloaded)
        ? Math.max(0, Math.round(raw.bytesDownloaded))
        : 0,
    totalBytes:
      typeof raw.totalBytes === 'number' && Number.isFinite(raw.totalBytes)
        ? Math.round(raw.totalBytes)
        : -1,
    progressPercent:
      typeof raw.progressPercent === 'number' && Number.isFinite(raw.progressPercent)
        ? Math.max(0, Math.min(100, Math.round(raw.progressPercent)))
        : 0,
    releaseNotes: typeof raw.releaseNotes === 'string' && raw.releaseNotes.trim() ? raw.releaseNotes : null,
    expectedSha256:
      typeof raw.expectedSha256 === 'string' && APK_SHA256_REGEX.test(raw.expectedSha256.trim())
        ? raw.expectedSha256.trim().toLowerCase()
        : null,
    installerMode,
    errorCode: typeof raw.errorCode === 'string' && raw.errorCode.trim() ? raw.errorCode.trim() : null,
    errorMessage: typeof raw.errorMessage === 'string' && raw.errorMessage.trim() ? raw.errorMessage : null,
    isCancelled: Boolean(raw.isCancelled),
    updateSource:
      raw.updateSource === 'in_app_manifest' || raw.updateSource === 'github_release'
        ? raw.updateSource
        : null,
    releaseUrl: sanitizeHttpsReleaseUrl(raw.releaseUrl),
    updateDelivery,
    downloadBytes:
      typeof raw.downloadBytes === 'number' && Number.isFinite(raw.downloadBytes)
        ? Math.round(raw.downloadBytes)
        : -1,
    fullApkBytes:
      typeof raw.fullApkBytes === 'number' && Number.isFinite(raw.fullApkBytes)
        ? Math.round(raw.fullApkBytes)
        : -1,
    patchBaseVersionCode:
      typeof raw.patchBaseVersionCode === 'number' && Number.isFinite(raw.patchBaseVersionCode)
        ? Math.round(raw.patchBaseVersionCode)
        : null
  };
}

export function validateApkUpdateManifest(raw: unknown): ManifestValidationResult {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      errorCode: 'manifest_invalid_json',
      message: 'Update manifest payload is not a JSON object.'
    };
  }
  const obj = raw as Record<string, unknown>;
  const versionCode = Number(obj.versionCode);
  const versionName = typeof obj.versionName === 'string' ? obj.versionName.trim() : '';
  const apkUrl = typeof obj.apkUrl === 'string' ? obj.apkUrl.trim() : '';
  const sha256 = typeof obj.sha256 === 'string' ? obj.sha256.trim().toLowerCase() : '';
  const rawSignerSha256 =
    typeof obj.signerSha256 === 'string' ? obj.signerSha256.trim().replace(/:/g, '').toLowerCase() : '';
  const signerSha256 = rawSignerSha256.length > 0 ? rawSignerSha256 : undefined;
  const notes =
    typeof obj.notes === 'string' && obj.notes.trim()
      ? obj.notes.trim()
      : typeof obj.releaseNotes === 'string'
      ? obj.releaseNotes.trim()
      : '';

  if (!Number.isInteger(versionCode) || versionCode <= 0 || !versionName) {
    return {
      ok: false,
      errorCode: 'manifest_invalid_version',
      message: 'Update manifest is missing a valid positive versionCode or versionName.'
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apkUrl);
  } catch {
    return {
      ok: false,
      errorCode: 'untrusted_url',
      message: 'Update manifest apkUrl is not a valid URL.'
    };
  }
  if (parsedUrl.protocol !== 'https:') {
    return {
      ok: false,
      errorCode: 'untrusted_url',
      message: 'Update manifest apkUrl must use HTTPS.'
    };
  }

  if (!APK_SHA256_REGEX.test(sha256)) {
    return {
      ok: false,
      errorCode: 'manifest_invalid_sha256',
      message: 'Update manifest is missing a valid 64-character SHA-256 checksum.'
    };
  }

  if (signerSha256 !== undefined && !APK_SHA256_REGEX.test(signerSha256)) {
    return {
      ok: false,
      errorCode: 'manifest_invalid_signer',
      message: 'Update manifest contains a malformed signerSha256 certificate digest.'
    };
  }

  const rawByteSize = Number(obj.apkBytes ?? obj.byteSize ?? -1);
  const byteSize = Number.isFinite(rawByteSize) && rawByteSize > 0 ? Math.round(rawByteSize) : undefined;
  const rawNativeFp = typeof obj.nativeFingerprint === 'string' ? obj.nativeFingerprint.trim().toLowerCase() : '';
  const nativeFingerprint = APK_SHA256_REGEX.test(rawNativeFp) ? rawNativeFp : undefined;

  let webBundle: WebBundleUpdateEntry | undefined;
  if (obj.webBundle && typeof obj.webBundle === 'object') {
    const wb = obj.webBundle as Record<string, unknown>;
    const wbUrl = sanitizeHttpsReleaseUrl(wb.url);
    const wbSha = typeof wb.sha256 === 'string' ? wb.sha256.trim().toLowerCase() : '';
    const wbFp = typeof wb.nativeFingerprint === 'string' ? wb.nativeFingerprint.trim().toLowerCase() : rawNativeFp;
    const wbBytes = Number(wb.byteSize ?? -1);
    const wbCode = Number(wb.versionCode || versionCode);
    const wbName = typeof wb.versionName === 'string' && wb.versionName.trim() ? wb.versionName.trim() : versionName;
    if (
      wbUrl &&
      APK_SHA256_REGEX.test(wbSha) &&
      APK_SHA256_REGEX.test(wbFp) &&
      Number.isFinite(wbBytes) &&
      wbBytes > 0 &&
      wbCode > 0
    ) {
      webBundle = {
        versionCode: Math.round(wbCode),
        versionName: wbName,
        url: wbUrl,
        sha256: wbSha,
        byteSize: Math.round(wbBytes),
        minNativeVersionCode: Math.max(1, Math.round(Number(wb.minNativeVersionCode || 1))),
        nativeFingerprint: wbFp
      };
    }
  }

  let deltas: ApkDeltaPatchEntry[] | undefined;
  if (Array.isArray(obj.deltas)) {
    const validDeltas: ApkDeltaPatchEntry[] = [];
    for (const rawDelta of obj.deltas) {
      if (!rawDelta || typeof rawDelta !== 'object') continue;
      const d = rawDelta as Record<string, unknown>;
      const baseVersionCode = Number(d.baseVersionCode || 0);
      const baseVersionName = typeof d.baseVersionName === 'string' ? d.baseVersionName.trim() : '';
      const baseSha256 = typeof d.baseSha256 === 'string' ? d.baseSha256.trim().toLowerCase() : '';
      const dUrl = sanitizeHttpsReleaseUrl(d.url);
      const dSha = typeof d.sha256 === 'string' ? d.sha256.trim().toLowerCase() : '';
      const dBytes = Number(d.byteSize ?? -1);
      if (
        Number.isInteger(baseVersionCode) &&
        baseVersionCode > 0 &&
        baseVersionCode < versionCode &&
        APK_SHA256_REGEX.test(baseSha256) &&
        dUrl &&
        APK_SHA256_REGEX.test(dSha) &&
        Number.isFinite(dBytes) &&
        dBytes > 0
      ) {
        validDeltas.push({
          baseVersionCode,
          baseVersionName,
          baseSha256,
          url: dUrl,
          sha256: dSha,
          byteSize: Math.round(dBytes)
        });
      }
    }
    if (validDeltas.length > 0) {
      deltas = validDeltas.slice(0, 5);
    }
  }

  return {
    ok: true,
    manifest: {
      versionCode,
      versionName,
      apkUrl,
      sha256,
      ...(signerSha256 ? { signerSha256 } : {}),
      ...(byteSize ? { byteSize, apkBytes: byteSize } : {}),
      ...(nativeFingerprint ? { nativeFingerprint } : {}),
      ...(webBundle ? { webBundle } : {}),
      ...(deltas ? { deltas } : {}),
      notes
    }
  };
}

export function formatApkBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatUpdateSavingsSummary(
  downloadBytes?: number,
  fullApkBytes?: number
): string | null {
  if (typeof downloadBytes !== 'number' || !Number.isFinite(downloadBytes) || downloadBytes <= 0) {
    return null;
  }
  const formattedDownload = formatApkBytes(downloadBytes);
  if (
    typeof fullApkBytes === 'number' &&
    Number.isFinite(fullApkBytes) &&
    fullApkBytes > downloadBytes
  ) {
    const savedBytes = fullApkBytes - downloadBytes;
    if (savedBytes >= 1024 * 1024) {
      return `${formattedDownload} · saves ${formatApkBytes(savedBytes)}`;
    }
  }
  return formattedDownload;
}

export function isUpdateVersionSnoozedForSession(
  versionCode: number | null,
  versionName?: string | null
): boolean {
  if (versionCode && versionCode > 0 && sessionSnoozedVersionCodes.has(versionCode)) {
    return true;
  }
  const key = normalizeVersionKey(versionName);
  if (key && sessionSnoozedVersionNames.has(key)) {
    return true;
  }
  return false;
}

export function resetSessionUpdateSnoozeForTests(): void {
  sessionSnoozedVersionCodes.clear();
  sessionSnoozedVersionNames.clear();
}

function ensureUpdaterHook(): void {
  if (updaterHookInitialized || typeof window === 'undefined') return;
  updaterHookInitialized = true;

  try {
    const raw = window.Android?.getAppUpdateState?.();
    if (raw) {
      currentUpdateState = normalizeUpdateState(JSON.parse(raw) as Partial<AndroidUpdateState>);
    }
  } catch (err) {
    currentUpdateState = {
      ...DEFAULT_UPDATE_STATE,
      status: 'error',
      errorCode: 'bridge_state_parse_error',
      errorMessage: `Failed to read native update state: ${err instanceof Error ? err.message : String(err)}`
    };
  }

  window.__onAndroidUpdateState = (incoming: Partial<AndroidUpdateState>) => {
    currentUpdateState = normalizeUpdateState(incoming);
    updateListeners.forEach(listener => listener(currentUpdateState));
  };
}

export function getAndroidUpdateStateSnapshot(): AndroidUpdateState {
  ensureUpdaterHook();
  return currentUpdateState;
}

export function subscribeAndroidUpdateState(listener: (state: AndroidUpdateState) => void): () => void {
  ensureUpdaterHook();
  updateListeners.add(listener);
  return () => {
    updateListeners.delete(listener);
  };
}

export function triggerAndroidUpdateCheck(): boolean {
  if (typeof window === 'undefined' || !window.Android?.checkForAppUpdate) return false;
  ensureUpdaterHook();
  sessionSnoozedVersionCodes.clear();
  sessionSnoozedVersionNames.clear();
  window.Android.checkForAppUpdate();
  return true;
}

export function triggerSilentAndroidUpdateCheck(): boolean {
  if (typeof window === 'undefined' || !window.Android?.checkForAppUpdateSilent) return false;
  ensureUpdaterHook();
  window.Android.checkForAppUpdateSilent();
  return true;
}

export function openAndroidExternalUrl(url: string): boolean {
  const safeUrl = sanitizeHttpsReleaseUrl(url);
  if (!safeUrl || typeof window === 'undefined') return false;
  if (window.Android?.openExternalUrl) {
    window.Android.openExternalUrl(safeUrl);
    return true;
  }
  return false;
}

export function startAndroidUpdateDownload(): boolean {
  if (typeof window === 'undefined' || !window.Android?.startApkUpdateDownload) return false;
  ensureUpdaterHook();
  window.Android.startApkUpdateDownload();
  return true;
}

export function startFullApkFallbackDownload(): boolean {
  if (typeof window === 'undefined') return false;
  ensureUpdaterHook();
  if (window.Android?.startFullApkFallbackDownload) {
    window.Android.startFullApkFallbackDownload();
    return true;
  }
  if (window.Android?.startApkUpdateDownload) {
    window.Android.startApkUpdateDownload();
    return true;
  }
  return false;
}

export function reloadAndroidUpdatedApp(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.Android?.reloadUpdatedApp) {
    window.Android.reloadUpdatedApp();
    return true;
  }
  window.location.reload();
  return true;
}

export function cancelAndroidUpdateDownload(): boolean {
  if (typeof window === 'undefined' || !window.Android?.cancelApkUpdateDownload) return false;
  window.Android.cancelApkUpdateDownload();
  return true;
}

export function dismissAndroidUpdateForSession(
  versionCode: number | null,
  versionName?: string | null
): void {
  if (versionCode && versionCode > 0) {
    sessionSnoozedVersionCodes.add(versionCode);
  }
  const key = normalizeVersionKey(versionName);
  if (key) {
    sessionSnoozedVersionNames.add(key);
  }
  if (typeof window !== 'undefined') {
    if (window.Android?.dismissUpdateVersion) {
      window.Android.dismissUpdateVersion(versionCode ?? 0, versionName ?? '');
    } else if (window.Android?.dismissUpdateForSession) {
      window.Android.dismissUpdateForSession(versionCode ?? 0);
    }
  }
  currentUpdateState = {
    ...currentUpdateState,
    status: 'idle',
    isManual: false,
    errorCode: null,
    errorMessage: null,
    isCancelled: false
  };
  updateListeners.forEach(listener => listener(currentUpdateState));
}

export function triggerAndroidUpdateInstall(): boolean {
  if (typeof window === 'undefined' || !window.Android?.installDownloadedUpdate) return false;
  window.Android.installDownloadedUpdate();
  return true;
}

export function openAndroidInstallPermissions(): boolean {
  if (typeof window === 'undefined' || !window.Android?.openInstallPermissionSettings) return false;
  window.Android.openInstallPermissionSettings();
  return true;
}

export function compareApkSemver(a: string, b: string): number {
  const partsA = a
    .replace(/^v/i, '')
    .split('.')
    .map(p => parseInt(p.replace(/[^0-9].*$/, ''), 10) || 0);
  const partsB = b
    .replace(/^v/i, '')
    .split('.')
    .map(p => parseInt(p.replace(/[^0-9].*$/, ''), 10) || 0);
  const len = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < len; i++) {
    const va = partsA[i] ?? 0;
    const vb = partsB[i] ?? 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

export function isRemoteApkManifestNewer(
  current: { versionCode: number; versionName: string },
  remote: { versionCode?: number | null; versionName?: string | null }
): boolean {
  if (typeof remote.versionCode === 'number' && remote.versionCode > 0) {
    return remote.versionCode > current.versionCode;
  }
  if (remote.versionName) {
    return compareApkSemver(remote.versionName, current.versionName) > 0;
  }
  return false;
}

export function hasAndroidNativeBridge(): boolean {
  return typeof window !== 'undefined' && Boolean(window.Android);
}

export function isOfflineAndroidApkRuntime(): boolean {
  if (typeof window === 'undefined') {
    return (import.meta as { env?: { VITE_IS_APK?: string } }).env?.VITE_IS_APK === 'true';
  }
  return (
    hasAndroidNativeBridge() ||
    window.location.hostname === 'appassets.androidplatform.net' ||
    (import.meta as { env?: { VITE_IS_APK?: string } }).env?.VITE_IS_APK === 'true'
  );
}

export function syncAndroidSystemBars(bgHex: string, isLight: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.Android?.setSystemBarStyle?.(bgHex, isLight);
  } catch (err) {
    console.warn('[androidBridge] setSystemBarStyle failed:', err);
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', bgHex);
  }
}

export function triggerHapticFeedback(enabled: boolean, durationMs = 14): void {
  if (!enabled || typeof window === 'undefined') return;
  try {
    if (window.Android?.vibrate) {
      window.Android.vibrate(durationMs);
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch (err) {
    console.warn('[androidBridge] Haptic feedback call failed:', err);
  }
}

export function openUrlInAndroidCustomTab(url: string): boolean {
  if (typeof window === 'undefined' || !window.Android?.openExternalUrl) return false;
  window.Android.openExternalUrl(url);
  return true;
}

export function hasNativeAuthBridge(): boolean {
  return typeof window !== 'undefined' && typeof window.Android?.authDispatch === 'function';
}

const pendingNativeAuthRequests = new Map<
  string,
  { resolve: (res: NativeAuthResponse) => void; timer: number }
>();
let nativeAuthCounter = 0;

function ensureNativeAuthListener(): void {
  if (typeof window === 'undefined' || window.__onNativeAuthResult) return;
  window.__onNativeAuthResult = (requestId: string, result: NativeAuthResponse) => {
    const entry = pendingNativeAuthRequests.get(requestId);
    if (!entry) return;
    pendingNativeAuthRequests.delete(requestId);
    window.clearTimeout(entry.timer);
    entry.resolve(result || { ok: false, code: 'auth/empty-response', error: 'Authentication failed.' });
  };
}

export async function dispatchNativeLocalAuth(
  action: NativeAuthAction,
  payload: Record<string, unknown> = {},
  timeoutMs = 15_000
): Promise<NativeAuthResponse> {
  if (!hasNativeAuthBridge()) {
    return {
      ok: false,
      code: 'auth/bridge-unavailable',
      error: 'Native Android auth storage is unavailable.'
    };
  }

  ensureNativeAuthListener();
  const requestId = `auth_${Date.now().toString(36)}_${++nativeAuthCounter}`;

  return new Promise<NativeAuthResponse>(resolve => {
    const timer = window.setTimeout(() => {
      pendingNativeAuthRequests.delete(requestId);
      resolve({
        ok: false,
        code: 'auth/timeout',
        error: 'Local authentication request timed out. Please retry.'
      });
    }, timeoutMs);

    pendingNativeAuthRequests.set(requestId, { resolve, timer });
    try {
      window.Android!.authDispatch!(requestId, action, JSON.stringify(payload));
    } catch (err) {
      console.warn('[androidBridge] Native auth dispatch threw:', err);
      pendingNativeAuthRequests.delete(requestId);
      window.clearTimeout(timer);
      resolve({
        ok: false,
        code: 'auth/bridge-error',
        error: 'Could not reach local authentication storage.'
      });
    }
  });
}
