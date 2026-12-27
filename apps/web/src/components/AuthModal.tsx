import React, { useEffect, useState } from 'react';
import {
  Shield,
  X,
  LogOut,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  Check,
  Mail,
  Lock,
  Eye,
  EyeOff,
  UserPlus,
  KeyRound,
  LogIn,
  Cloud,
  RefreshCw,
  GitMerge,
  HardDrive,
  DownloadCloud
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { InlineRefreshHairline } from './ui/Skeleton';
import { OnlinePlayerPublic, sanitizeOnlineUsername } from '../engine/onlineClassic';
import { GameHistoryItem, UserProfile } from '../types/chess';
import {
  LocalAuthUser,
  MIN_LOCAL_PASSWORD_LENGTH,
  buildLocalPublicProfile,
  changeLocalAccountPassword,
  createLocalEmailAccount,
  deleteLocalAccount,
  formatFriendlyAuthError,
  normalizeAuthEmail,
  signInWithLocalEmail,
  signOutLocalAccount,
  updateLocalAccountDisplayName,
  validateLocalPassword
} from '../services/localAuthService';
import {
  formatFirebaseSyncError,
  signInWithFirebaseGoogle,
  signOutFirebase
} from '../services/firebaseClient';
import {
  inspectCloudMergeConflict,
  syncAllStudioDataWithCloud,
  wipeUserCloudData
} from '../services/firebaseSyncService';
import { CLOUD_MERGED_UID_KEY, MergeResolutionStrategy } from '../engine/cloudSyncMerge';
import { hasNativeAuthBridge } from '../utils/androidBridge';
import { AccountAvatar } from './GoogleAvatar';
import { LegalTab } from './LegalModal';
import { scrubStackTrace } from '../utils/problemDetails';
import type { AppViewProps } from './AppViewProps';

type EmailAuthMode = 'signin' | 'signup';

export interface AuthFlowResult {
  user: LocalAuthUser;
  publicProfile: OnlinePlayerPublic;
}

interface PendingCloudMerge {
  user: LocalAuthUser;
  localReasons: string[];
  cloudGamesCount: number;
  cloudUsername: string | null;
}

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  authUser: LocalAuthUser | null;
  publicProfile: OnlinePlayerPublic | null;
  profile: UserProfile;
  matches: GameHistoryItem[];
  onOpenLegal: (tab: LegalTab) => void;
  onAccountDeleted: () => void;
  onSignedOut: () => void;
  onPublicProfileUpdated: (profile: OnlinePlayerPublic) => void;
  onAuthFlowCompleted: (result: AuthFlowResult) => Promise<void>;
  onUpdateProfile: (patch: { username?: string; title?: string }) => void;
  onRestoreDataPayload?: (payload: unknown) => void;
  cloudSyncStatus?: AppViewProps['cloudSyncStatus'];
  onTriggerCloudSyncNow?: () => Promise<void>;
  initialFocusDelete?: boolean;
}

function formatSyncTimestamp(ms: number): string {
  if (!ms) return 'Not synced yet';
  try {
    const diffSec = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'Synced';
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  authUser,
  publicProfile,
  profile,
  matches,
  onOpenLegal,
  onAccountDeleted,
  onSignedOut,
  onPublicProfileUpdated,
  onAuthFlowCompleted,
  onUpdateProfile,
  onRestoreDataPayload,
  cloudSyncStatus,
  onTriggerCloudSyncNow,
  initialFocusDelete = false
}) => {
  const { theme } = useAppTheme();
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [emailMode, setEmailMode] = useState<EmailAuthMode>('signin');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [handleInput, setHandleInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [pendingMerge, setPendingMerge] = useState<PendingCloudMerge | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.username || publicProfile?.username || '');
  const [titleInput, setTitleInput] = useState(profile.title || '');

  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const deleteSectionRef = React.useRef<HTMLDivElement | null>(null);

  const isNativeEncrypted = hasNativeAuthBridge();
  const isGoogleCloudAccount = authUser?.provider === 'firebase_google';

  useEffect(() => {
    setNameInput(profile.username || publicProfile?.username || authUser?.displayName || '');
    setTitleInput(profile.title || '');
  }, [profile.username, profile.title, publicProfile?.username, authUser?.displayName]);

  useEffect(() => {
    if (!isOpen) {
      setErrorMsg(null);
      setStatusMsg(null);
      setConfirmDelete(false);
      setDeleteConfirmText('');
      setDeletePassword('');
      setEditingName(false);
      setChangingPassword(false);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setPasswordInput('');
      setShowPassword(false);
      setPendingMerge(null);
      return;
    }
    if (initialFocusDelete && authUser) {
      setConfirmDelete(true);
      requestAnimationFrame(() => {
        deleteSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  }, [isOpen, initialFocusDelete, authUser]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const applyCloudMergeStrategy = async (
    fbLocalUser: LocalAuthUser,
    strategy: MergeResolutionStrategy
  ) => {
    const baselineDefaultSettings = {
      ...profile.settings,
      appTheme: 'studio_charcoal' as const,
      colorMode: 'dark' as const,
      boardTheme: 'basic' as const,
      pieceSet: 'basic_cburnett' as const
    };
    const res = await syncAllStudioDataWithCloud({
      uid: fbLocalUser.uid,
      googleDisplayName: fbLocalUser.displayName,
      googleEmail: fbLocalUser.email,
      localProfile: profile,
      localMatches: matches,
      defaultSettings: baselineDefaultSettings,
      strategy
    });

    onRestoreDataPayload?.({
      profile: res.mergedProfile,
      matches: res.mergedMatches
    });
    const syncedUser: LocalAuthUser = {
      ...fbLocalUser,
      displayName: res.mergedProfile.username || fbLocalUser.displayName
    };
    const nextPublic = buildLocalPublicProfile(syncedUser, res.mergedProfile);
    try {
      localStorage.setItem(CLOUD_MERGED_UID_KEY, fbLocalUser.uid);
    } catch {
      // ignore storage quota errors
    }
    await onAuthFlowCompleted({ user: syncedUser, publicProfile: nextPublic });
    setPendingMerge(null);
    setStatusMsg(
      strategy === 'use_cloud'
        ? 'Restored cloud save to this device.'
        : strategy === 'keep_local'
        ? 'Saved this device’s data to your Google Cloud profile.'
        : `Cloud sync complete (${res.mergedMatches.length} games, ${res.mergedSrsCards.length} drills).`
    );
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const fbUser = await signInWithFirebaseGoogle();
      const localRepresentation: LocalAuthUser = {
        uid: fbUser.uid,
        email: fbUser.email || '',
        displayName: fbUser.displayName || profile.username || 'GMPlayer',
        createdAt: fbUser.metadata.creationTime
          ? Date.parse(fbUser.metadata.creationTime) || Date.now()
          : Date.now(),
        provider: 'firebase_google'
      };

      const baselineDefaultSettings = {
        ...profile.settings,
        appTheme: 'studio_charcoal' as const,
        colorMode: 'dark' as const,
        boardTheme: 'basic' as const,
        pieceSet: 'basic_cburnett' as const
      };
      const seedBaseline: UserProfile = {
        ...profile,
        username: 'GrandmasterPilot',
        ratings: {
          ...profile.ratings,
          bullet: 1220,
          blitz: 1340,
          rapid: 1450,
          puzzles: 1520,
          variants: 1380
        },
        stats: {
          ...profile.stats,
          gamesPlayed: 24,
          puzzlesSolved: 48
        },
        settings: baselineDefaultSettings
      };

      const conflict = await inspectCloudMergeConflict({
        uid: fbUser.uid,
        localProfile: profile,
        localMatches: matches,
        defaultSettings: baselineDefaultSettings,
        seedProfile: seedBaseline
      });

      if (conflict.needsConflictChoice) {
        setPendingMerge({
          user: localRepresentation,
          localReasons: conflict.localReasons,
          cloudGamesCount: conflict.cloudGamesCount,
          cloudUsername: conflict.cloudUsername
        });
        return;
      }

      await applyCloudMergeStrategy(localRepresentation, 'merge');
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseSyncError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResolveConflict = async (strategy: MergeResolutionStrategy) => {
    if (!pendingMerge) return;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await applyCloudMergeStrategy(pendingMerge.user, strategy);
    } catch (err: unknown) {
      setErrorMsg(formatFirebaseSyncError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedEmail = normalizeAuthEmail(emailInput);
    if (!normalizedEmail) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }

    if (emailMode === 'signup') {
      const passwordErr = validateLocalPassword(passwordInput, 'Password');
      if (passwordErr) {
        setErrorMsg(passwordErr);
        return;
      }
    } else if (!passwordInput) {
      setErrorMsg('Please enter your password.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      if (emailMode === 'signup') {
        const user = await createLocalEmailAccount({
          email: normalizedEmail,
          password: passwordInput,
          displayName: handleInput.trim() || profile.username
        });
        const nextPublic = buildLocalPublicProfile(user, {
          ...profile,
          username: user.displayName
        });
        onUpdateProfile({ username: user.displayName });
        await onAuthFlowCompleted({ user, publicProfile: nextPublic });
        setPasswordInput('');
        setStatusMsg(`Account created and saved locally for ${user.email}.`);
      } else {
        const user = await signInWithLocalEmail({
          email: normalizedEmail,
          password: passwordInput
        });
        const nextPublic = buildLocalPublicProfile(user, {
          ...profile,
          username: user.displayName || profile.username
        });
        if (user.displayName) {
          onUpdateProfile({ username: user.displayName });
        }
        await onAuthFlowCompleted({ user, publicProfile: nextPublic });
        setPasswordInput('');
        setStatusMsg(`Signed in offline as ${user.email}.`);
      }
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveUsername = async () => {
    if (!authUser) return;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      if (isGoogleCloudAccount) {
        const cleaned = sanitizeOnlineUsername(nameInput || authUser.displayName || 'GMPlayer');
        const updatedUser: LocalAuthUser = { ...authUser, displayName: cleaned };
        const nextPublic = buildLocalPublicProfile(updatedUser, {
          ...profile,
          username: cleaned,
          title: titleInput
        });
        onPublicProfileUpdated(nextPublic);
        onUpdateProfile({ username: cleaned, title: titleInput });
        setEditingName(false);
        setStatusMsg('Profile updated.');
        await onTriggerCloudSyncNow?.();
      } else {
        const updatedUser = await updateLocalAccountDisplayName(authUser.uid, nameInput);
        const nextPublic = buildLocalPublicProfile(updatedUser, {
          ...profile,
          username: updatedUser.displayName,
          title: titleInput
        });
        onPublicProfileUpdated(nextPublic);
        onUpdateProfile({ username: updatedUser.displayName, title: titleInput });
        setEditingName(false);
        setStatusMsg('Profile updated.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? scrubStackTrace(err.message) : '';
      setErrorMsg(msg || 'Could not update profile.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || isGoogleCloudAccount) return;
    if (!currentPasswordInput) {
      setErrorMsg('Enter your current password.');
      return;
    }
    const newPassErr = validateLocalPassword(newPasswordInput, 'New password');
    if (newPassErr) {
      setErrorMsg(newPassErr);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await changeLocalAccountPassword({
        userId: authUser.uid,
        currentPassword: currentPasswordInput,
        newPassword: newPasswordInput
      });
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setChangingPassword(false);
      setStatusMsg('Password updated securely.');
    } catch (err: unknown) {
      setErrorMsg(formatFriendlyAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!authUser) return;
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setErrorMsg('Type DELETE in the confirmation box to confirm removal.');
      return;
    }
    if (!isGoogleCloudAccount && !deletePassword) {
      setErrorMsg('Enter your current password to confirm account deletion.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      if (isGoogleCloudAccount) {
        await wipeUserCloudData(authUser.uid);
        await signOutFirebase();
        try {
          localStorage.removeItem(CLOUD_MERGED_UID_KEY);
        } catch {
          // ignore
        }
      } else {
        await deleteLocalAccount(authUser.uid, deletePassword);
      }
      setConfirmDelete(false);
      setDeleteConfirmText('');
      setDeletePassword('');
      onAccountDeleted();
      onClose();
    } catch (err: unknown) {
      const msg = isGoogleCloudAccount
        ? formatFirebaseSyncError(err)
        : err instanceof Error
        ? scrubStackTrace(err.message)
        : '';
      setErrorMsg(msg || 'Could not remove account data right now.');
    } finally {
      setLoading(false);
    }
  };

  const effectiveError = errorMsg;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="gm-panel rounded-2xl max-w-md w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 shadow-2xl border flex flex-col gap-4 animate-modal-reveal"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: theme.cardBorderHex,
          color: theme.textPrimary
        }}
      >
        <div
          className="flex items-start justify-between gap-3 pb-3.5 border-b"
          style={{ borderColor: theme.cardBorderHex }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {authUser ? (
              <div className="flex items-center gap-2 shrink-0">
                <AccountAvatar
                  name={profile.username || publicProfile?.username || authUser.displayName}
                  email={authUser.email}
                  size={42}
                />
              </div>
            ) : (
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{
                  backgroundColor: `${theme.accentHex}1f`,
                  border: `1px solid ${theme.accentHex}55`
                }}
              >
                <Shield className="w-5 h-5" style={{ color: theme.accentHex }} />
              </div>
            )}
            <div className="min-w-0">
              <h2 id="auth-modal-title" className="font-display text-lg font-extrabold tracking-tight truncate">
                {pendingMerge
                  ? 'Resolve Cloud Merge'
                  : authUser
                  ? 'Account & Profile'
                  : emailMode === 'signup'
                  ? 'Create Account'
                  : 'Sign In'}
              </h2>
              {pendingMerge && (
                <p className="text-xs leading-snug" style={{ color: theme.textSecondary }}>
                  Both this device and your cloud save have progress.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close account modal"
            className="min-w-[44px] min-h-[44px] p-2.5 rounded-xl border transition hover:opacity-80 cursor-pointer shrink-0 flex items-center justify-center"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textSecondary
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <InlineRefreshHairline active={loading} reserveSpace label="Syncing studio session" />

        {pendingMerge ? (
          <div className="flex flex-col gap-3.5 text-xs">
            <div
              className="p-3.5 rounded-xl border space-y-2"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: `${theme.accentHex}55`
              }}
            >
              <div className="font-bold flex items-center gap-2" style={{ color: theme.textPrimary }}>
                <GitMerge className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                <span>Choose how to combine your data</span>
              </div>
              <p className="text-[11px] leading-relaxed" style={{ color: theme.textSecondary }}>
                On this device: {pendingMerge.localReasons.join(', ')}. In Google Cloud
                {pendingMerge.cloudUsername ? ` (${pendingMerge.cloudUsername})` : ''}:{' '}
                {pendingMerge.cloudGamesCount} synced games.
              </p>
            </div>

            {effectiveError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 leading-relaxed"
              >
                {effectiveError}
              </div>
            )}

            <div className="flex flex-col gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => handleResolveConflict('merge')}
                className="gm-3d-btn w-full min-h-[48px] px-4 py-2.5 rounded-xl font-bold text-left flex items-center gap-3 transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
              >
                <GitMerge className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold">Merge Both (Recommended)</div>
                  <div className="text-[11px] opacity-85">Combines games, mistake cards, and best progress from both.</div>
                </div>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleResolveConflict('keep_local')}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border font-bold text-left flex items-center gap-3 transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <HardDrive className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                <div className="min-w-0">
                  <div className="text-xs font-bold">Keep Device Data</div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>
                    Uploads this device’s data to overwrite your cloud save.
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => handleResolveConflict('use_cloud')}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border font-bold text-left flex items-center gap-3 transition hover:opacity-90 disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <DownloadCloud className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                <div className="min-w-0">
                  <div className="text-xs font-bold">Use Cloud Data</div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>
                    Replaces local stats &amp; games on this device with cloud state.
                  </div>
                </div>
              </button>
            </div>
          </div>
        ) : !authUser ? (
          <div className="flex flex-col gap-4">
            {initialFocusDelete && (
              <div className="p-3 rounded-xl border border-rose-500/45 bg-rose-500/10 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Account Deletion Requested:</strong> Sign in to the account you want to erase.
                </span>
              </div>
            )}

            {/* Primary Google Cloud Sync CTA */}
            <button
              type="button"
              disabled={loading}
              onClick={handleGoogleSignIn}
              className="gm-3d-btn w-full min-h-[46px] px-4 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2.5 border transition hover:opacity-95 disabled:opacity-50 cursor-pointer"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: `${theme.accentHex}75`,
                color: theme.textPrimary
              }}
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Continue with Google · Cloud Sync</span>
            </button>

            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
              <span className="flex-1 h-px" style={{ backgroundColor: theme.cardBorderHex }} />
              <span>Or device-only offline account</span>
              <span className="flex-1 h-px" style={{ backgroundColor: theme.cardBorderHex }} />
            </div>

            {/* Segmented Mode Toggle */}
            <div
              role="tablist"
              aria-label="Offline account mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border text-xs font-bold"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex
              }}
            >
              {([
                { id: 'signin', label: 'Offline Sign In' },
                { id: 'signup', label: 'Create Offline' }
              ] as const).map(tab => {
                const active = emailMode === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setEmailMode(tab.id);
                      setErrorMsg(null);
                      setStatusMsg(null);
                    }}
                    className="min-h-[44px] py-2 px-3 rounded-lg transition whitespace-nowrap cursor-pointer"
                    style={
                      active
                        ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                        : { color: theme.textSecondary }
                    }
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {effectiveError && (
              <div
                role="alert"
                className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300 leading-relaxed"
              >
                {effectiveError}
              </div>
            )}

            {statusMsg && (
              <div
                className="p-3 rounded-xl border text-xs leading-relaxed"
                style={{
                  borderColor: `${theme.accentHex}55`,
                  backgroundColor: `${theme.accentHex}15`,
                  color: theme.accentHex
                }}
              >
                {statusMsg}
              </div>
            )}

            <form onSubmit={handleEmailSubmit} noValidate className="flex flex-col gap-3 text-xs">
              {emailMode === 'signup' && (
                <div>
                  <label
                    htmlFor="auth-handle-input"
                    className="block text-[11px] font-bold mb-1.5"
                    style={{ color: theme.textSecondary }}
                  >
                    Player Handle (optional)
                  </label>
                  <input
                    id="auth-handle-input"
                    type="text"
                    maxLength={32}
                    value={handleInput}
                    onChange={e => setHandleInput(e.target.value)}
                    placeholder={profile.username || 'GMPlayer'}
                    className="w-full min-h-[44px] rounded-xl px-3.5 py-2.5 text-xs font-medium"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      border: `1px solid ${theme.cardBorderHex}`,
                      color: theme.textPrimary
                    }}
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email-input"
                  className="block text-[11px] font-bold mb-1.5"
                  style={{ color: theme.textSecondary }}
                >
                  Email Address
                </label>
                <div className="relative">
                  <Mail
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: theme.textMutedHex }}
                  />
                  <input
                    id="auth-email-input"
                    type="email"
                    required
                    autoComplete="email"
                    value={emailInput}
                    onChange={e => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-xl pl-10 pr-3.5 py-2.5 text-xs font-medium"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      border: `1px solid ${theme.cardBorderHex}`,
                      color: theme.textPrimary
                    }}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="auth-password-input"
                  className="block text-[11px] font-bold mb-1.5"
                  style={{ color: theme.textSecondary }}
                >
                  Password {emailMode === 'signup' ? `(${MIN_LOCAL_PASSWORD_LENGTH}+ characters)` : ''}
                </label>
                <div className="relative">
                  <Lock
                    className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: theme.textMutedHex }}
                  />
                  <input
                    id="auth-password-input"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={emailMode === 'signup' ? MIN_LOCAL_PASSWORD_LENGTH : 1}
                    autoComplete={emailMode === 'signup' ? 'new-password' : 'current-password'}
                    value={passwordInput}
                    onChange={e => setPasswordInput(e.target.value)}
                    placeholder="Enter password"
                    className="w-full min-h-[44px] rounded-xl pl-10 pr-11 py-2.5 text-xs font-medium"
                    style={{
                      backgroundColor: theme.cardSecondaryHex,
                      border: `1px solid ${theme.cardBorderHex}`,
                      color: theme.textPrimary
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(v => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer hover:opacity-80"
                    style={{ color: theme.textMutedHex }}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-busy={loading}
                className="gm-3d-btn w-full min-h-[46px] mt-1 py-2.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition hover:opacity-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: theme.accentHex,
                  color: theme.accentTextHex
                }}
              >
                {emailMode === 'signup' ? (
                  <>
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Create Offline Account</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Sign In Locally</span>
                  </>
                )}
              </button>
            </form>

            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.accentHex
                }}
              >
                Privacy, Cookies &amp; Legal
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div
              className="p-4 rounded-xl border flex flex-col gap-3"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.accentHex }}>
                    {isGoogleCloudAccount
                      ? 'Google Cloud Sync'
                      : isNativeEncrypted
                      ? 'Encrypted Local Account'
                      : 'Offline Account'}
                  </div>
                  <div className="font-mono text-xs mt-0.5 truncate" style={{ color: theme.textPrimary }}>
                    {authUser.email || authUser.displayName}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-400 shrink-0">
                  {isGoogleCloudAccount ? <Cloud className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>{isGoogleCloudAccount ? 'Synced' : 'Active'}</span>
                </span>
              </div>

              {isGoogleCloudAccount && (
                <div
                  className="pt-2 border-t flex items-center justify-between gap-2 flex-wrap"
                  style={{ borderColor: theme.cardBorderHex }}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                      Last Sync
                    </div>
                    <div className="font-mono text-[11px] mt-0.5" style={{ color: theme.textSecondary }}>
                      {cloudSyncStatus?.syncing
                        ? 'Syncing...'
                        : formatSyncTimestamp(cloudSyncStatus?.lastSyncedAtMs ?? 0)}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={loading || cloudSyncStatus?.syncing}
                    onClick={async () => {
                      setErrorMsg(null);
                      setStatusMsg(null);
                      try {
                        await onTriggerCloudSyncNow?.();
                        setStatusMsg('Synced to cloud.');
                      } catch (err) {
                        setErrorMsg(formatFirebaseSyncError(err));
                      }
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 hover:opacity-85 disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: `${theme.accentHex}55`,
                      color: theme.accentHex
                    }}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${cloudSyncStatus?.syncing ? 'animate-spin' : ''}`} />
                    <span>{cloudSyncStatus?.syncing ? 'Syncing' : 'Sync Now'}</span>
                  </button>
                </div>
              )}

              {isGoogleCloudAccount && cloudSyncStatus?.error && (
                <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200 leading-snug">
                  {cloudSyncStatus.error}
                </div>
              )}

              {/* Profile Settings (moved from Studio Settings) */}
              <div className="pt-2.5 border-t space-y-2.5" style={{ borderColor: theme.cardBorderHex }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: theme.textMutedHex }}>
                    Profile Settings
                  </div>
                  {!editingName && (
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      className="min-h-[36px] px-2 inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer shrink-0"
                      style={{ color: theme.accentHex }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label htmlFor="account-profile-username" className="text-[10px] uppercase font-bold block mb-1" style={{ color: theme.textMutedHex }}>
                      Username
                    </label>
                    {editingName ? (
                      <input
                        id="account-profile-username"
                        type="text"
                        value={nameInput}
                        maxLength={32}
                        onChange={e => setNameInput(e.target.value)}
                        className="w-full min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                        style={{
                          backgroundColor: theme.cardHex,
                          border: `1px solid ${theme.cardBorderHex}`,
                          color: theme.textPrimary
                        }}
                      />
                    ) : (
                      <div
                        className="min-h-[44px] rounded-lg px-2.5 py-2 text-xs font-bold flex items-center truncate border"
                        style={{
                          backgroundColor: theme.cardHex,
                          borderColor: theme.cardBorderHex,
                          color: theme.textPrimary
                        }}
                      >
                        <span className="truncate">{profile.username || publicProfile?.username || authUser.displayName || 'GMPlayer'}</span>
                      </div>
                    )}
                  </div>
                  <div>
                    <label htmlFor="account-profile-title" className="text-[10px] uppercase font-bold block mb-1" style={{ color: theme.textMutedHex }}>
                      Title
                    </label>
                    <select
                      id="account-profile-title"
                      value={editingName ? titleInput : profile.title}
                      onChange={e => {
                        const nextTitle = e.target.value;
                        setTitleInput(nextTitle);
                        onUpdateProfile({ title: nextTitle });
                      }}
                      className="w-full min-h-[44px] rounded-lg px-2 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: theme.cardHex,
                        border: `1px solid ${theme.cardBorderHex}`,
                        color: theme.textPrimary
                      }}
                    >
                      <option value="">None</option>
                      <option value="Club">Club</option>
                      <option value="CM">CM</option>
                      <option value="NM">NM</option>
                      <option value="FM">FM</option>
                      <option value="IM">IM</option>
                      <option value="GM">GM</option>
                      <option value="WGM">WGM</option>
                    </select>
                  </div>
                </div>

                {editingName && (
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingName(false);
                        setNameInput(profile.username || publicProfile?.username || authUser.displayName || '');
                        setTitleInput(profile.title || '');
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer"
                      style={{
                        backgroundColor: theme.cardHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textSecondary
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveUsername}
                      disabled={loading}
                      className="gm-3d-btn-surface gm-3d-compact min-h-[40px] px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {effectiveError && (
              <div role="alert" className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-xs text-rose-300">
                {effectiveError}
              </div>
            )}

            {statusMsg && (
              <div
                className="p-3 rounded-xl border text-xs"
                style={{
                  borderColor: `${theme.accentHex}55`,
                  backgroundColor: `${theme.accentHex}15`,
                  color: theme.accentHex
                }}
              >
                {statusMsg}
              </div>
            )}

            {/* Update Password (Offline local accounts only) */}
            {!isGoogleCloudAccount && (
              <div
                className="p-3 rounded-xl border space-y-2.5"
                style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold" style={{ color: theme.textPrimary }}>Password Security</div>
                  <button
                    type="button"
                    onClick={() => {
                      setChangingPassword(v => !v);
                      setErrorMsg(null);
                    }}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: theme.cardHex,
                      borderColor: theme.cardBorderHex,
                      color: theme.accentHex
                    }}
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>{changingPassword ? 'Cancel' : 'Change Password'}</span>
                  </button>
                </div>

                {changingPassword && (
                  <form onSubmit={handleChangePassword} className="pt-2 border-t space-y-2" style={{ borderColor: theme.cardBorderHex }}>
                    <input
                      type="password"
                      required
                      value={currentPasswordInput}
                      onChange={e => setCurrentPasswordInput(e.target.value)}
                      placeholder="Current password"
                      autoComplete="current-password"
                      className="w-full min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs"
                      style={{
                        backgroundColor: theme.cardHex,
                        border: `1px solid ${theme.cardBorderHex}`,
                        color: theme.textPrimary
                      }}
                    />
                    <input
                      type="password"
                      required
                      minLength={MIN_LOCAL_PASSWORD_LENGTH}
                      value={newPasswordInput}
                      onChange={e => setNewPasswordInput(e.target.value)}
                      placeholder={`New password (${MIN_LOCAL_PASSWORD_LENGTH}+ characters)`}
                      autoComplete="new-password"
                      className="w-full min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs"
                      style={{
                        backgroundColor: theme.cardHex,
                        border: `1px solid ${theme.cardBorderHex}`,
                        color: theme.textPrimary
                      }}
                    />
                    <button
                      type="submit"
                      disabled={loading}
                      aria-busy={loading}
                      className="w-full min-h-[44px] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      Save New Password
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Session Sign Out & Legal */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="min-h-[44px] px-3 py-1.5 rounded-lg border font-semibold hover:opacity-85 cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.accentHex
                }}
              >
                Privacy, Cookies &amp; Legal
              </button>

              <button
                type="button"
                onClick={async () => {
                  if (isGoogleCloudAccount) {
                    await signOutFirebase();
                  } else {
                    await signOutLocalAccount();
                  }
                  onSignedOut();
                  onClose();
                }}
                className="min-h-[44px] px-3.5 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: theme.cardSecondaryHex,
                  borderColor: theme.cardBorderHex,
                  color: theme.textPrimary
                }}
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>

            {/* Delete Account Button */}
            <div ref={deleteSectionRef} className="p-3.5 rounded-xl border border-rose-500/35 bg-rose-500/5 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-bold text-rose-400 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{isGoogleCloudAccount ? 'Delete Cloud Data' : 'Delete Local Account'}</span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: theme.textMutedHex }}>
                    {isGoogleCloudAccount
                      ? 'Erases your synced games, profile, and mistake drills from Firestore cloud storage and signs out.'
                      : 'Permanently removes your credentials from this device and clears your active session.'}
                  </p>
                </div>
                {!confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="min-h-[44px] px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-400 font-bold hover:bg-rose-500/15 transition shrink-0 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    {isGoogleCloudAccount ? 'Erase Cloud Data' : 'Delete Account'}
                  </button>
                )}
              </div>

              {confirmDelete && (
                <div className="pt-2 border-t border-rose-500/25 space-y-2">
                  <label className="block text-[11px]" style={{ color: theme.textSecondary }}>
                    {isGoogleCloudAccount
                      ? 'Type DELETE to permanently remove your cloud data and sign out:'
                      : 'Enter your password and type DELETE to confirm:'}
                  </label>
                  {!isGoogleCloudAccount && (
                    <input
                      type="password"
                      value={deletePassword}
                      onChange={e => setDeletePassword(e.target.value)}
                      placeholder="Current password"
                      autoComplete="current-password"
                      className="w-full min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs border border-rose-500/40 bg-black/25 text-rose-200"
                    />
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={e => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      className="flex-1 min-w-[120px] min-h-[44px] rounded-lg px-2.5 py-1.5 text-xs font-mono border border-rose-500/40 bg-black/25 text-rose-200"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      aria-busy={loading}
                      onClick={handleDeleteAccount}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1.5 hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Confirm Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmDelete(false);
                        setDeleteConfirmText('');
                        setDeletePassword('');
                      }}
                      className="min-h-[44px] px-3 py-1.5 rounded-lg border font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: theme.cardHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.textSecondary
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
