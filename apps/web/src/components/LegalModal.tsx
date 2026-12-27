import React, { useEffect, useState } from 'react';
import {
  Shield,
  FileText,
  Scale,
  X,
  Lock,
  Cpu,
  BookOpen,
  Receipt,
  PackageCheck,
  Cookie,
  Check,
  ShieldCheck
} from 'lucide-react';
import { useAppTheme } from '../context/ThemeContext';
import { HorizontalScrollRow } from './HorizontalScrollRow';
import type { CookieConsentRecord } from './CookieConsentBanner';

export type LegalTab = 'privacy' | 'cookies' | 'terms' | 'refund' | 'sdks' | 'copyright';

interface LegalModalProps {
  isOpen: boolean;
  initialTab?: LegalTab;
  onClose: () => void;
  onOpenAccountModal?: (focusDelete?: boolean) => void;
  cookieConsent?: CookieConsentRecord | null;
  onSelectCookieConsent?: (choice: 'all' | 'essential') => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({
  isOpen,
  initialTab = 'privacy',
  onClose,
  onOpenAccountModal,
  cookieConsent = null,
  onSelectCookieConsent
}) => {
  const { theme } = useAppTheme();
  const [activeTab, setActiveTab] = useState<LegalTab>(initialTab);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const currentCookieChoice = cookieConsent?.choice ?? 'all';

  const tabs: { id: LegalTab; label: string; icon: React.ReactNode }[] = [
    { id: 'privacy', label: 'Privacy', icon: <Shield className="w-3.5 h-3.5" /> },
    { id: 'cookies', label: 'Cookies', icon: <Cookie className="w-3.5 h-3.5" /> },
    { id: 'terms', label: 'Terms', icon: <FileText className="w-3.5 h-3.5" /> },
    { id: 'refund', label: 'Refunds', icon: <Receipt className="w-3.5 h-3.5" /> },
    { id: 'sdks', label: 'SDKs', icon: <PackageCheck className="w-3.5 h-3.5" /> },
    { id: 'copyright', label: 'Licenses', icon: <Scale className="w-3.5 h-3.5" /> }
  ];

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
        aria-labelledby="legal-modal-title"
        className="gm-panel rounded-2xl max-w-3xl w-full p-5 sm:p-6 shadow-2xl border max-h-[88vh] flex flex-col gap-4 animate-modal-reveal"
        style={{
          backgroundColor: theme.cardHex,
          borderColor: theme.cardBorderHex,
          color: theme.textPrimary
        }}
      >
        <div className="flex items-start justify-between gap-3 pb-3 border-b" style={{ borderColor: theme.cardBorderHex }}>
          <div>
            <h2 id="legal-modal-title" className="font-display text-lg font-extrabold tracking-tight">
              Privacy, Cookies &amp; Legal
            </h2>
            <p className="text-xs mt-0.5" style={{ color: theme.textSecondary }}>
              Privacy Policy, Cookie Preferences, Terms, Refunds &amp; Open-Source Licenses.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal dialog"
            className="min-w-[44px] min-h-[44px] p-2 rounded-lg border transition hover:opacity-80 cursor-pointer flex items-center justify-center"
            style={{
              backgroundColor: theme.cardSecondaryHex,
              borderColor: theme.cardBorderHex,
              color: theme.textSecondary
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <HorizontalScrollRow
          role="tablist"
          ariaLabel="Legal sections"
          activeKey={activeTab}
          fadeColor={theme.cardSecondaryHex}
          className="p-1 rounded-xl border"
          style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}
        >
          {tabs.map(t => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className="gm-3d-btn-surface gm-3d-compact flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
                style={
                  active
                    ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                    : { color: theme.textSecondary }
                }
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </HorizontalScrollRow>

        <div className="overflow-y-auto pr-1 text-xs leading-relaxed flex flex-col gap-3" style={{ color: theme.textSecondary }}>
          {activeTab === 'cookies' && (
            <>
              <div className="p-3.5 rounded-xl border space-y-3" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Cookie className="w-4 h-4 shrink-0" style={{ color: theme.accentHex }} />
                    <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                      Cookie &amp; Storage Preferences
                    </div>
                  </div>
                  <span className="font-mono text-[11px] font-bold" style={{ color: theme.accentHex }}>
                    {currentCookieChoice === 'all' ? 'Accept All' : 'Essential Only'}
                  </span>
                </div>
                <p>
                  Grandmaster Studio uses essential local storage for offline boards, clocks, and account sessions. No advertising trackers or data brokers are used.
                </p>
                {onSelectCookieConsent && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectCookieConsent('all')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                      style={
                        currentCookieChoice === 'all'
                          ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                          : {
                              backgroundColor: theme.cardHex,
                              border: `1px solid ${theme.cardBorderHex}`,
                              color: theme.textPrimary
                            }
                      }
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Accept All</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectCookieConsent('essential')}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer"
                      style={
                        currentCookieChoice === 'essential'
                          ? { backgroundColor: theme.accentHex, color: theme.accentTextHex }
                          : {
                              backgroundColor: theme.cardHex,
                              border: `1px solid ${theme.cardBorderHex}`,
                              color: theme.textPrimary
                            }
                      }
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Essential Only</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3.5 rounded-xl border space-y-2" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold" style={{ color: theme.textPrimary }}>Essential Storage &amp; Local Session</div>
                  <span className="font-mono text-[10px] font-bold" style={{ color: theme.accentHex }}>Always Active</span>
                </div>
                <p>Required for board state, offline engine cache, sound settings, and encrypted local account sessions.</p>
                <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: theme.cardBorderHex }}>
                  <div className="font-bold" style={{ color: theme.textPrimary }}>Optional Cloud Preferences</div>
                  <span className="font-mono text-[10px]" style={{ color: theme.textMutedHex }}>Optional</span>
                </div>
                <p>Remembers cross-device theme and cloud sync preferences when signed in online.</p>
              </div>
            </>
          )}

          {activeTab === 'privacy' && (
            <>
              <div className="p-3.5 rounded-xl border flex items-start gap-2.5" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <Lock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                <div>
                  <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                    1. Strict Local Isolation &amp; Optional Sign-In (Offline-First Architecture)
                  </div>
                  <p className="mt-1">
                    Creating an account is <strong>100% optional</strong>. All games, settings, puzzles, and custom variants remain on your device. When you create an offline-first Email &amp; Password account, your email, handle, and salted PBKDF2-HMAC-SHA256 password hash are stored exclusively on your device (Room database &amp; Android Keystore-backed <code className="font-mono">EncryptedSharedPreferences</code> on Android, or local IndexedDB in web browsers)—never transmitted to third-party identity providers.
                  </p>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  2. Local Studio Profile &amp; Security
                </h3>
                <p>
                  Passwords are never stored in plain text. Each account receives a unique random cryptographic salt and 120,000-iteration PBKDF2-HMAC-SHA256 derivation, while your active session ID is held in encrypted local storage across restarts.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  3. Retention &amp; Zero Data Selling
                </h3>
                <p>
                  We <strong>never sell personal data</strong>, embed advertising trackers, or share personal information with data brokers. Local accounts and preferences remain strictly on your device until you sign out, delete your account, or reset studio data.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  4. Data Portability Export &amp; Account Deletion
                </h3>
                <p>
                  You can inspect, export, modify, or erase your local data at any time:
                </p>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li>
                    <strong>Download Studio Data (JSON Export):</strong> Export a machine-readable JSON copy of your profile, settings, and match history inside Studio Settings.
                  </li>
                  <li>
                    <strong>Account Deletion:</strong> Permanently delete your account record and clear your active session anytime inside Account Settings or via <code className="font-mono">?view=delete-account</code>.
                  </li>
                  <li>
                    <strong>Privacy Contact:</strong> Data Controller — Grandmaster Studio Governance (<code className="font-mono">privacy@grandmasterstudio.app</code>).
                  </li>
                </ul>
                {onOpenAccountModal && (
                  <div className="flex flex-wrap gap-2 mt-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAccountModal(false);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border font-bold cursor-pointer"
                      style={{
                        backgroundColor: theme.cardSecondaryHex,
                        borderColor: theme.cardBorderHex,
                        color: theme.accentHex
                      }}
                    >
                      Open Account &amp; Data Export
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenAccountModal(true);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg border border-rose-500/45 text-rose-400 font-bold cursor-pointer hover:bg-rose-500/10"
                    >
                      Go to Account Deletion
                    </button>
                  </div>
                )}
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  5. Cookie &amp; Storage Choices
                </h3>
                <p>
                  Switch between &ldquo;Accept All&rdquo; and &ldquo;Essential Only&rdquo; anytime in the{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('cookies')}
                    className="font-semibold underline cursor-pointer"
                    style={{ color: theme.accentHex }}
                  >
                    Cookies tab
                  </button>
                  . Essential storage preserves your board state, offline cache, and account session.
                </p>
              </div>
            </>
          )}

          {activeTab === 'terms' && (
            <>
              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  1. Acceptance &amp; Age Eligibility (13+)
                </h3>
                <p>
                  By using Grandmaster Studio (web app or installable Android WebAPK), you confirm you are at least 13 years old (or meet the minimum digital consent age in your country with verified parental/guardian permission) and accept these Terms of Service.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  2. Fair Training &amp; Honest Representations
                </h3>
                <p>
                  Grandmaster Studio provides AI sparring bots, interactive coaching, custom variants, puzzle training, and local Pass &amp; Play. All computer opponents are transparently marked as AI Bots and never misrepresented as human players.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  3. Service Availability &amp; Disclaimer
                </h3>
                <p>
                  Grandmaster Studio is provided &ldquo;as is&rdquo; without warranty of uninterrupted network uptime. Core local analysis, bots, variants, and puzzle training work offline on your device.
                </p>
              </div>
            </>
          )}

          {activeTab === 'refund' && (
            <>
              <div className="p-3.5 rounded-xl border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                  Current Pricing Status: 100% Free Forever ($0.00)
                </div>
                <p className="mt-1">
                  Grandmaster Studio currently requires no credit card, paid subscription, or in-app purchases on Web or Android. You cannot be billed unexpectedly, and every core feature (Stockfish 19 offline analysis, 76 variants, puzzles, courses, and cloud sync) is available at zero cost.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  1. Easy Cancellation &amp; Zero Dark Patterns
                </h3>
                <p>
                  You can sign out of authentication immediately or permanently delete your account via the <strong>Delete Account</strong> button without contacting support or navigating hidden menus.
                </p>
              </div>

              <div>
                <h3 className="font-bold text-xs mb-1" style={{ color: theme.textPrimary }}>
                  2. Future Paid Tiers &amp; Google Play Billing Refund Policy
                </h3>
                <p>
                  If optional premium features or Google Play Billing subscriptions are ever introduced in future versions:
                </p>
                <ul className="list-disc pl-5 mt-1 space-y-1">
                  <li>Subscriptions may be canceled at any time in Google Play → Payments &amp; Subscriptions or directly inside Studio Settings with immediate effect at the end of the billing period.</li>
                  <li>Refunds on Google Play purchases within 48 hours can be requested directly through Google Play&apos;s automated refund portal, and all mandatory consumer statutory refund rights (EU/UK 14-day withdrawal where applicable, US/global billing error protections) are fully honored.</li>
                </ul>
              </div>
            </>
          )}

          {activeTab === 'sdks' && (
            <>
              <div className="p-3.5 rounded-xl border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                  Third-Party SDK &amp; API Key Security Audit
                </div>
                <p className="mt-1">
                  Grandmaster Studio embeds <strong>zero advertising SDKs</strong>, <strong>zero third-party behavioral analytics/telemetry brokers</strong>, and keeps all private server credentials (such as <code className="font-mono">GEMINI_API_KEY</code>) strictly inside server environment variables—never bundled into client JavaScript or Android packages.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b" style={{ borderColor: theme.cardBorderHex, color: theme.textPrimary }}>
                      <th className="py-2 pr-3 font-bold">SDK / Dependency</th>
                      <th className="py-2 pr-3 font-bold">Purpose</th>
                      <th className="py-2 font-bold">Data Sharing Scope</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: `${theme.cardBorderHex}66` }}>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Room &amp; Security Crypto</td>
                      <td className="py-2 pr-3">Offline-first local Email &amp; Password storage</td>
                      <td className="py-2">100% on-device encrypted database &amp; Keystore</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Stockfish 19 WASM</td>
                      <td className="py-2 pr-3">100% local chess analysis &amp; offline AI</td>
                      <td className="py-2">On-device only (zero network calls)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>chess.js</td>
                      <td className="py-2 pr-3">Local move legality &amp; PGN parsing</td>
                      <td className="py-2">On-device only (zero network calls)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Google Gemini API (Proxy)</td>
                      <td className="py-2 pr-3">Optional on-demand Adaptive Coach explanations</td>
                      <td className="py-2">Server-side proxy only; no API keys on client</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Self-Hosted Fonts</td>
                      <td className="py-2 pr-3">Outfit, Plus Jakarta Sans &amp; JetBrains Mono</td>
                      <td className="py-2">Bundled locally (zero CDN network calls)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Maia-3 79M ONNX (Optional Slot)</td>
                      <td className="py-2 pr-3">On-device human move prediction (WDL)</td>
                      <td className="py-2">On-device only when staged (zero network calls)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Polyglot book.bin (Optional Slot)</td>
                      <td className="py-2 pr-3">Binary opening book seeks</td>
                      <td className="py-2">On-device only when staged (zero network calls)</td>
                    </tr>
                    <tr>
                      <td className="py-2 pr-3 font-mono font-semibold" style={{ color: theme.textPrimary }}>Lichess Puzzle DB (Optional Slot)</td>
                      <td className="py-2 pr-3">Pre-indexed offline tactical puzzles (CC0-1.0)</td>
                      <td className="py-2">On-device SQLite only when staged</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'copyright' && (
            <>
              <div className="p-3.5 rounded-xl border" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                  © 2026 Grandmaster Studio. All rights reserved.
                </div>
                <p className="mt-1">
                  All original interface designs, board frames, typography pairings, adaptive puzzle progressions, Chaturanga and custom fairy variant mechanics, and studio graphics are protected under copyright law.
                </p>
              </div>

              <div className="p-3.5 rounded-xl border flex items-start gap-2.5" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <Cpu className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                <div>
                  <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                    Stockfish &amp; Fairy-Stockfish Engine Notice (GNU GPL v3)
                  </div>
                  <p className="mt-1">
                    Includes Stockfish 19 and Fairy-Stockfish WebAssembly compiled engine binaries distributed under the GNU General Public License v3. Full license texts and attributions are bundled in the distribution (<code className="font-mono">/stockfish/COPYING.txt</code>, <code className="font-mono">/fairy-stockfish/Copying.txt</code>, <code className="font-mono">/fairy-stockfish/AUTHORS</code>, and <code className="font-mono">/fairy-stockfish-mv/Copying.txt</code>). Corresponding source code is available at <code className="font-mono">https://github.com/ogdrinkscoffee/GM-Studio</code>.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border flex items-start gap-2.5" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <BookOpen className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                <div>
                  <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                    Open-Source Libraries &amp; Attribution
                  </div>
                  <p className="mt-1">
                    Move validation leverages <code className="font-mono">chess.js</code> (BSD-2-Clause License). Curated opening classifications follow standard Encyclopedia of Chess Openings (ECO) nomenclature. &ldquo;Chess.com&rdquo; and &ldquo;Lichess&rdquo; are trademarks of their respective owners referenced solely for layout familiarity.
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border flex items-start gap-2.5" style={{ backgroundColor: theme.cardSecondaryHex, borderColor: theme.cardBorderHex }}>
                <BookOpen className="w-4 h-4 shrink-0 mt-0.5" style={{ color: theme.accentHex }} />
                <div>
                  <div className="font-bold text-xs" style={{ color: theme.textPrimary }}>
                    Maia-3 79M (AGPL-3.0), Lichess Puzzles (CC0-1.0) &amp; Polyglot Book
                  </div>
                  <p className="mt-1">
                    When staged for full offline builds, Maia-3 79M ONNX weights are governed by GNU AGPL-3.0 (source-offer obligations apply if modified/served over a network), Lichess puzzle data is dedicated to the public domain under CC0-1.0, and the Polyglot <code className="font-mono">book.bin</code> binary format follows standard Polyglot 16-byte entry conventions. See <code className="font-mono">THIRD_PARTY_LICENSES.md</code> in the repository root for complete attribution and source-offer details.
                  </p>
                </div>
              </div>
            </>
          )}
        </div>

        <div
          className="pt-3 pb-[max(0.25rem,env(safe-area-inset-bottom))] border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: theme.cardBorderHex, color: theme.textMutedHex }}
        >
          <span className="min-w-0 truncate">© 2026 Grandmaster Studio · All rights reserved</span>
          <button
            type="button"
            onClick={onClose}
            className="gm-3d-btn gm-3d-compact px-4 py-1.5 rounded-lg font-bold text-xs transition hover:opacity-90 cursor-pointer shrink-0 min-w-0"
            style={{ backgroundColor: theme.accentHex, color: theme.accentTextHex }}
          >
            <span className="truncate">Close</span>
          </button>
        </div>
      </div>
    </div>
  );
};
