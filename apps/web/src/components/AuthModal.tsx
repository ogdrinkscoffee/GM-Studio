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
  LogIn
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { Skeleton } from './ui/Skeleton';
import { OnlinePlayerPublic } from '../engine/onlineClassic';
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
import { hasNativeAuthBridge } from '../utils/androidBridge';
import { AccountAvatar } from './GoogleAvatar';
import { LegalTab } from './LegalModal';
import { scrubStackTrace } from '../utils/problemDetails';

type EmailAuthMode = 'signin' | 'signup';

export interface AuthFlowResult {
  user: LocalAuthUser;
  publicProfile: OnlinePlayerPublic;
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
  initialFocusDelete?: boolean;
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

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.username || publicProfile?.username || '');

  const [changingPassword, setChangingPassword] = useState(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const deleteSectionRef = React.useRef<HTMLDivElement | null>(null);

  const isNativeEncrypted = hasNativeAuthBridge();

  useEffect(() => {
    setNameInput(profile.username || publicProfile?.username || authUser?.displayName || '');
  }, [profile.username, publicProfile?.username, authUser?.displayName]);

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
      const updatedUser = await updateLocalAccountDisplayName(authUser.uid, nameInput);
      const nextPublic = buildLocalPublicProfile(updatedUser, {
        ...profile,
        username: updatedUser.displayName
      });
      onPublicProfileUpdated(nextPublic);
      onUpdateProfile({ username: updatedUser.displayName });
      setEditingName(false);
      setStatusMsg(`Updated studio handle to ${updatedUser.displayName}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? scrubStackTrace(err.message) : '';
      setErrorMsg(msg || 'Could not update handle.');
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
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
      setErrorMsg('Type DELETE in the confirmation box to permanently delete your account.');
      return;
    }
    if (!deletePassword) {
      setErrorMsg('Enter your current password to confirm account deletion.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      await deleteLocalAccount(authUser.uid, deletePassword);
      setConfirmDelete(false);
      setDeleteConfirmText('');
      setDeletePassword('');
      onAccountDeleted();
      onClose();
    } catch (err: unknown) {
      const msg = err instanceof Error ? scrubStackTrace(err.message) : '';
      setErrorMsg(msg || 'Could not delete account right now.');
    } finally {
      setLoading(false);
    }
  };

  const effectiveError = errorMsg;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
        className="gm-panel rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border flex flex-col gap-5 animate-modal-reveal"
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
                {authUser ? 'Local Account' : emailMode === 'signup' ? 'Create Account' : 'Sign In'}
              </h2>
              <p className="text-xs leading-snug" style={{ color: theme.textSecondary }}>
                {isNativeEncrypted
                  ? 'Offline encrypted Room & Keystore account on this device.'
                  : 'Offline-first account stored securely on this device.'}
              </p>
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

        {loading && (
          <div aria-busy="true" aria-label="Updating local session">
            <Skeleton className="h-1 w-full rounded-sm" />
          </div>
        )}

        {!authUser ? (
          <div className="flex flex-col gap-4">
            {initialFocusDelete && (
              <div className="p-3 rounded-xl border border-rose-500/45 bg-rose-500/10 text-xs text-rose-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <span>
                  <strong>Account Deletion Requested:</strong> Sign in to the local account you want to erase.
                </span>
              </div>
            )}

            {/* Segmented Mode Toggle */}
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 gap-1 p-1 rounded-xl border text-xs font-bold"
              style={{
                backgroundColor: theme.cardSecondaryHex,
                borderColor: theme.cardBorderHex
              }}
            >
              {([
                { id: 'signin', label: 'Sign In' },
                { id: 'signup', label: 'Create Account' }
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
                    className="min-h-[40px] py-2 px-3 rounded-lg transition whitespace-nowrap cursor-pointer"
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

            <form onSubmit={handleEmailSubmit} noValidate className="flex flex-col gap-3.5 text-xs">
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
                    <span>Create Account</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4 shrink-0" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>

            <p className="text-[11px] leading-relaxed text-center px-1" style={{ color: theme.textMutedHex }}>
              Credentials are salted and hashed locally on this device. By continuing, you agree to our{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('terms')}
                className="font-semibold underline cursor-pointer"
                style={{ color: theme.accentHex }}
              >
                Terms
              </button>{' '}
              and{' '}
              <button
                type="button"
                onClick={() => onOpenLegal('privacy')}
                className="font-semibold underline cursor-pointer"
                style={{ color: theme.accentHex }}
              >
                Privacy Policy
              </button>
              .
            </p>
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
                    {isNativeEncrypted ? 'Encrypted Local Session' : 'Offline Email Account'}
                  </div>
                  <div className="font-mono text-xs mt-0.5 truncate" style={{ color: theme.textPrimary }}>
                    {authUser.email}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Active Offline</span>
                </span>
              </div>

              <div className="pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                <div className="text-[10px] font-bold uppercase tracking-wider mb-1" style={{ color: theme.textMutedHex }}>
                  Studio &amp; Player Handle
                </div>
                {editingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={nameInput}
                      maxLength={32}
                      onChange={e => setNameInput(e.target.value)}
                      className="flex-1 min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                      style={{
                        backgroundColor: theme.cardHex,
                        border: `1px solid ${theme.cardBorderHex}`,
                        color: theme.textPrimary
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSaveUsername}
                      disabled={loading}
                      className="gm-3d-btn-surface gm-3d-compact min-h-[38px] px-3 py-1.5 rounded-lg font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Save</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm truncate" style={{ color: theme.textPrimary }}>
                      {profile.username || publicProfile?.username || authUser.displayName || 'GMPlayer'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer shrink-0"
                      style={{ color: theme.accentHex }}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Handle</span>
                    </button>
                  </div>
                )}
              </div>

              <div
                className="grid grid-cols-5 gap-2 pt-2 border-t text-center font-mono tabular-nums"
                style={{ borderColor: theme.cardBorderHex }}
              >
                <div>
                  <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Bullet</div>
                  <div className="font-bold">{profile.ratings.bullet}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Blitz</div>
                  <div className="font-bold">{profile.ratings.blitz}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Rapid</div>
                  <div className="font-bold" style={{ color: theme.accentHex }}>{profile.ratings.rapid}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Puzzles</div>
                  <div className="font-bold">{profile.ratings.puzzles}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase" style={{ color: theme.textMutedHex }}>Games</div>
                  <div className="font-bold">{matches.length}</div>
                </div>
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

            {/* Update Password */}
            <div
              className="p-3 rounded-xl border space-y-2.5"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold" style={{ color: theme.textPrimary }}>Password Security</div>
                  <div className="text-[11px]" style={{ color: theme.textMutedHex }}>
                    Salted PBKDF2-SHA256 local verification
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setChangingPassword(v => !v);
                    setErrorMsg(null);
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap"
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
                    className="w-full min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs"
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
                    className="w-full min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs"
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
                    className="w-full min-h-[38px] rounded-lg font-bold text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
                  >
                    Save New Password
                  </button>
                </form>
              )}
            </div>

            {/* Session Sign Out */}
            <div
              className="p-3 rounded-xl border flex items-center justify-between gap-2"
              style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
            >
              <div>
                <div className="font-bold" style={{ color: theme.textPrimary }}>Offline Session</div>
                <div className="text-[11px]" style={{ color: theme.textMutedHex }}>
                  Stays signed in across restarts until you sign out.
                </div>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await signOutLocalAccount();
                  onSignedOut();
                  onClose();
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border font-bold inline-flex items-center gap-1.5 hover:opacity-85 cursor-pointer shrink-0 whitespace-nowrap"
                style={{
                  backgroundColor: theme.cardHex,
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
                    <span>Delete Local Account</span>
                  </div>
                  <p className="text-[11px] mt-0.5" style={{ color: theme.textMutedHex }}>
                    Permanently removes your credentials from this device and clears your active session.
                  </p>
                </div>
                {!confirmDelete && (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg border border-rose-500/50 text-rose-400 font-bold hover:bg-rose-500/15 transition shrink-0 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    Delete Account
                  </button>
                )}
              </div>

              {confirmDelete && (
                <div className="pt-2 border-t border-rose-500/25 space-y-2">
                  <label className="block text-[11px]" style={{ color: theme.textSecondary }}>
                    Enter your password and type <strong className="font-mono text-rose-400">DELETE</strong> to confirm:
                  </label>
                  <input
                    type="password"
                    value={deletePassword}
                    onChange={e => setDeletePassword(e.target.value)}
                    placeholder="Current password"
                    autoComplete="current-password"
                    className="w-full min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs border border-rose-500/40 bg-black/25 text-rose-200"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={deleteConfirmText}
                      onChange={e => setDeleteConfirmText(e.target.value)}
                      placeholder="DELETE"
                      className="flex-1 min-w-[120px] min-h-[38px] rounded-lg px-2.5 py-1.5 text-xs font-mono border border-rose-500/40 bg-black/25 text-rose-200"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      aria-busy={loading}
                      onClick={handleDeleteAccount}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1.5 hover:bg-rose-500 disabled:opacity-50 cursor-pointer whitespace-nowrap"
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
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border font-semibold cursor-pointer whitespace-nowrap"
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
