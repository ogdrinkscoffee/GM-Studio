import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

function resolveServerPort(): number {
  const portFlagIdx = process.argv.findIndex(arg => arg === '--port' || arg.startsWith('--port='));
  if (portFlagIdx !== -1) {
    const raw = process.argv[portFlagIdx];
    const value = raw.includes('=') ? raw.split('=')[1] : process.argv[portFlagIdx + 1];
    const parsed = parseInt(value ?? '', 10);
    if (!Number.isNaN(parsed) && parsed > 0) return parsed;
  }

  const envPort = process.env.PORT ? parseInt(process.env.PORT, 10) : NaN;
  const nginxPort = process.env.NGINX_PORT ? parseInt(process.env.NGINX_PORT, 10) : NaN;
  const defaultAppPort = process.env.DEFAULT_APP_PORT ? parseInt(process.env.DEFAULT_APP_PORT, 10) : 3000;

  if (!Number.isNaN(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return !Number.isNaN(defaultAppPort) && defaultAppPort > 0 ? defaultAppPort : 3000;
}

const PORT = resolveServerPort();

app.use(express.json({ limit: '4mb' }));

// Security headers & opt-in COOP/COEP isolation (iframe-safe by default; honors DISABLE_COOP_COEP, ?no_coep=1, ?coep=0, ENABLE_COOP_COEP, ?coep=1)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');

  const envDisabled =
    process.env.DISABLE_COOP_COEP === '1' ||
    String(process.env.DISABLE_COOP_COEP || '').toLowerCase() === 'true';
  const envEnabled =
    process.env.ENABLE_COOP_COEP === '1' ||
    String(process.env.ENABLE_COOP_COEP || '').toLowerCase() === 'true';
  const queryNoCoep = req.query.no_coep === '1' || req.query.coep === '0';
  const queryForceCoep = req.query.coep === '1';

  if (!envDisabled && !queryNoCoep && (envEnabled || queryForceCoep)) {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  }

  next();
});

// RFC 9457 Problem Details helper
function sendProblemJson(
  res: Response,
  req: Request,
  options: {
    status: number;
    type: string;
    title: string;
    detail: string;
    code?: string;
    extra?: Record<string, unknown>;
  }
): void {
  res.status(options.status);
  res.setHeader('Content-Type', 'application/problem+json; charset=utf-8');
  res.json({
    type: options.type,
    title: options.title,
    status: options.status,
    detail: options.detail,
    instance: req.originalUrl,
    ...(options.code ? { code: options.code } : {}),
    ...(options.extra || {})
  });
}

// Simple fixed-window rate limiter per IP for API endpoints
const rateCounters = new Map<string, { count: number; resetAt: number }>();
function apiRateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${ip}:${req.baseUrl || req.path}`;
    const now = Date.now();
    const current = rateCounters.get(key);
    if (!current || now >= current.resetAt) {
      rateCounters.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (current.count >= maxPerMinute) {
      sendProblemJson(res, req, {
        status: 429,
        type: 'https://grandmasterstudio.app/problems/rate-limited',
        title: 'Rate Limit Exceeded',
        detail: 'Too many requests in a short window. Please wait a moment and try again.',
        code: 'RATE_LIMITED'
      });
      return;
    }
    current.count += 1;
    next();
  };
}

// Persistent E2EE Vault Store
const DATA_DIR = path.resolve(__dirname, '.data');
const VAULT_FILE = path.join(DATA_DIR, 'sync-vaults.json');
const VAULT_ID_REGEX = /^[a-zA-Z0-9_-]{3,64}$/;
const MAX_VAULTS = 500;
const MAX_CIPHERTEXT_CHARS = 2 * 1024 * 1024;

interface StoredVault {
  ciphertext: string;
  updatedAt: number;
  ownerHash?: string;
}

const encryptedSyncVaults = new Map<string, StoredVault>();

function loadVaultsFromDisk() {
  try {
    if (!fs.existsSync(VAULT_FILE)) return;
    const raw = fs.readFileSync(VAULT_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Record<string, StoredVault>;
    if (parsed && typeof parsed === 'object') {
      for (const [id, entry] of Object.entries(parsed)) {
        if (VAULT_ID_REGEX.test(id) && entry && typeof entry.ciphertext === 'string') {
          encryptedSyncVaults.set(id, entry);
        }
      }
    }
  } catch (err) {
    console.warn('Could not load sync vaults from disk:', err);
  }
}

function saveVaultsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const obj: Record<string, StoredVault> = {};
    for (const [k, v] of encryptedSyncVaults.entries()) {
      obj[k] = v;
    }
    const tmp = `${VAULT_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmp, VAULT_FILE);
  } catch (err) {
    console.warn('Could not persist sync vaults to disk:', err);
  }
}

loadVaultsFromDisk();

function hashVaultToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function verifyVaultToken(token: string | undefined, ownerHash: string): boolean {
  if (!token) return false;
  const candidate = Buffer.from(hashVaultToken(token), 'utf8');
  const expected = Buffer.from(ownerHash, 'utf8');
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function getHeaderToken(req: Request): string | undefined {
  const raw = req.headers['x-vault-token'];
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  return undefined;
}

interface CoachReport {
  coachSummary: string;
  keyStrengths: string[];
  areasForImprovement: string[];
  tacticalTakeaway: string;
  suggestedPuzzlesCategory: string;
  openingTip: string;
}

const SERVER_COACH_PERSONAS: Record<
  string,
  { name: string; title: string; systemInstruction: string; focusTagline: string }
> = {
  coach_mateo: {
    name: 'Mateo',
    title: 'Grandmaster Tactician',
    systemInstruction:
      'You are Coach Mateo, a sharp Grandmaster tactician. Emphasize forcing calculation, motifs (forks, pins, skewers, deflections), and concrete threats. Always output valid JSON matching the requested schema.',
    focusTagline: 'forcing calculation and tactical alertness'
  },
  coach_helena: {
    name: 'Helena',
    title: 'Positional Strategist',
    systemInstruction:
      'You are Coach Helena, a classical positional Grandmaster strategist. Emphasize prophylaxis, pawn structures, outposts, and minor-piece coordination. Always output valid JSON matching the requested schema.',
    focusTagline: 'prophylaxis, pawn structure, and central outposts'
  },
  coach_kenji: {
    name: 'Kenji',
    title: 'Opening Specialist',
    systemInstruction:
      'You are Coach Kenji, an opening repertoire specialist. Emphasize move orders, development tempo, gambit traps, and opening-to-middlegame plans. Always output valid JSON matching the requested schema.',
    focusTagline: 'repertoire move orders and opening tempo'
  },
  coach_soraya: {
    name: 'Soraya',
    title: 'Endgame Master',
    systemInstruction:
      'You are Coach Soraya, a clinical Grandmaster endgame instructor. Emphasize king activity, opposition, rook behind passed pawns, and conversion technique. Always output valid JSON matching the requested schema.',
    focusTagline: 'king activation, opposition, and endgame conversion'
  },
  coach_clara: {
    name: 'Clara',
    title: 'Practical Mentor',
    systemInstruction:
      'You are Coach Clara, an encouraging practical Grandmaster mentor. Emphasize clear blunder-check habits, clock discipline, and practical resilience. Always output valid JSON matching the requested schema.',
    focusTagline: 'blunder-check habits and practical decision making'
  }
};

const COACH_DEFAULT_GUIDANCE: Record<
  string,
  {
    suggestedCategory: string;
    takeaway: string;
    openingTip: string;
    strengthNote: string;
    improveNote: string;
  }
> = {
  coach_mateo: {
    suggestedCategory: 'Pin & Skewer',
    takeaway: 'List every forcing check, capture, and direct threat one ply deeper before choosing a variation.',
    openingTip: 'Aim piece activity early at f7/f2 and open central lines when the opponent delays castling.',
    strengthNote: 'Alertness to tactical targets around exposed kings',
    improveNote: 'Verify intermediate zwischenzug replies inside forcing exchanges'
  },
  coach_helena: {
    suggestedCategory: 'Positional Outposts',
    takeaway: 'When no immediate tactic exists, improve your worst minor piece toward a permanent central outpost.',
    openingTip: 'Keep central pawn tension flexible until you know which file belongs to your rooks.',
    strengthNote: 'Disciplined early piece coordination and structural patience',
    improveNote: 'Anticipate opponent pawn breaks (...c5 or ...f5) before expanding on the wings'
  },
  coach_kenji: {
    suggestedCategory: 'Development & Tempo',
    takeaway: 'Connect every opening pawn advance directly to piece activation and timely castling.',
    openingTip: 'Anchor two clear move-order setups against 1.e4 and 1.d4 to enter middlegames ahead on the clock.',
    strengthNote: 'Willingness to contest central territory from move one',
    improveNote: 'Avoid moving the same minor piece twice before finishing development'
  },
  coach_soraya: {
    suggestedCategory: 'Rook Endgames',
    takeaway: 'Keep your rook active behind passed pawns and march your king to the center as soon as queens come off.',
    openingTip: 'Favor clean exchanges that leave your opponent with fragmented pawn islands for the endgame.',
    strengthNote: 'Composure when simplifying into technical endgames',
    improveNote: 'Create a second weakness on the opposite flank instead of pushing prematurely'
  },
  coach_clara: {
    suggestedCategory: 'Hanging Pieces & Forks',
    takeaway: 'Take a 3-second blunder check before every release: verify undefended pieces and back-rank checks.',
    openingTip: 'Choose cohesive classical setups where every minor piece protects a neighbor.',
    strengthNote: 'Resilience and fighting spirit in practical positions',
    improveNote: 'Scan destination squares twice before releasing pieces in sharp positions'
  }
};

function resolveServerCoach(coachId?: unknown) {
  if (typeof coachId === 'string' && Object.hasOwn(SERVER_COACH_PERSONAS, coachId)) {
    return { id: coachId, ...SERVER_COACH_PERSONAS[coachId] };
  }
  return { id: 'coach_mateo', ...SERVER_COACH_PERSONAS.coach_mateo };
}

function buildOfflineCoachReport(params: {
  userRating?: number;
  blundersCount?: number;
  userGoal?: string;
  variant?: string;
  playerColor?: string;
  coachId?: string;
}): CoachReport {
  const coach = resolveServerCoach(params.coachId);
  const guidance = COACH_DEFAULT_GUIDANCE[coach.id] || COACH_DEFAULT_GUIDANCE.coach_mateo;
  const rating = Number(params.userRating) || 1200;
  const blunders = Number(params.blundersCount) || 0;
  const goal = (params.userGoal || '').toLowerCase();
  const variant = params.variant || 'Standard Chess';

  let suggestedPuzzlesCategory = guidance.suggestedCategory;
  let tacticalTakeaway = guidance.takeaway;
  let openingTip = variant === 'Standard Chess' ? guidance.openingTip : `In ${variant}, ${guidance.openingTip.charAt(0).toLowerCase()}${guidance.openingTip.slice(1)}`;
  let summaryFocus = coach.focusTagline;

  if (goal.includes('endgame') || goal.includes('rook') || goal.includes('pawn')) {
    suggestedPuzzlesCategory = 'Rook Endgames';
    tacticalTakeaway = 'In rook endgames, place your rook behind passed pawns and activate your King toward the center immediately.';
    openingTip = 'Aim for clean pawn structures with minimal isolated islands so your endgame remains resilient.';
    summaryFocus = 'king activation and pawn-race calculation in simplified positions';
  } else if (goal.includes('opening') || goal.includes('trap') || goal.includes('development')) {
    suggestedPuzzlesCategory = 'Development & Tempo';
    tacticalTakeaway = 'Avoid moving the same minor piece twice in the opening unless winning material or forcing a structural concession.';
    openingTip = `In ${variant}, fight directly for central squares (d4/e4/d5/e5) and castle early before opening central files.`;
    summaryFocus = 'opening development tempo and early king safety';
  } else if (goal.includes('chaturanga') || goal.includes('variant') || goal.includes('custom')) {
    suggestedPuzzlesCategory = 'Tactical Motif';
    tacticalTakeaway = 'Map out leaping piece ranges (like Knights and Gajas) two moves ahead—they bypass pawn chains.';
    openingTip = 'In historical and fairy variants, coordinate non-linear jumpers with central pawns before trading major pieces.';
    summaryFocus = 'piece coordination and asymmetric threat calculation';
  } else if (goal.includes('blunder') || goal.includes('mistake') || blunders > 0) {
    suggestedPuzzlesCategory = 'Hanging Pieces & Forks';
    tacticalTakeaway = 'Run a 3-second blunder check before clicking: verify that your destination square and back rank stay defended.';
    openingTip = 'Choose solid, well-protected piece posts over sharp gambits until your tactical scan becomes automatic.';
    summaryFocus = `eliminating unforced tactical oversights (${blunders} flagged recently)`;
  }

  return {
    coachSummary: `Coach ${coach.name} (${coach.title}) assessment for ${rating} Elo (${variant}): prioritize ${summaryFocus}. Consistent repetition in ${suggestedPuzzlesCategory.toLowerCase()} yields the fastest rating climb.`,
    keyStrengths: [
      rating >= 1400 ? guidance.strengthNote : 'Willingness to contest central territory early',
      blunders === 0 ? 'Clean tactical discipline across recent turns' : 'Resourcefulness in dynamic middlegame positions'
    ],
    areasForImprovement: [
      guidance.improveNote,
      `Deepen pattern recognition around ${suggestedPuzzlesCategory.toLowerCase()}`
    ],
    tacticalTakeaway,
    suggestedPuzzlesCategory,
    openingTip
  };
}

interface MoveCoachExplanation {
  headline: string;
  whyMoveWorkedOrFailed: string;
  bestMoveIdea: string;
  coachTip: string;
  source: 'gemini' | 'local';
}

function buildLocalMoveCoachExplanation(params: {
  coachId?: string;
  playedSan?: string;
  bestSan?: string;
  classification?: string;
  evalBeforeCp?: number;
  evalAfterCp?: number;
  moveAccuracy?: number;
  pvSan?: string[];
  threats?: string[];
}): MoveCoachExplanation {
  const coach = resolveServerCoach(params.coachId);
  const guidance = COACH_DEFAULT_GUIDANCE[coach.id] || COACH_DEFAULT_GUIDANCE.coach_mateo;
  const played = params.playedSan || 'Your move';
  const best = params.bestSan || played;
  const cls = (params.classification || 'good').toLowerCase();
  const hasAcc = typeof params.moveAccuracy === 'number';
  const acc = hasAcc ? `${params.moveAccuracy!.toFixed(1)}%` : null;
  const beforePawns = ((params.evalBeforeCp || 0) / 100).toFixed(1);
  const afterPawns = ((params.evalAfterCp || 0) / 100).toFixed(1);
  const pvText = Array.isArray(params.pvSan) && params.pvSan.length > 0 ? params.pvSan.join(' ') : best;
  const threatText =
    Array.isArray(params.threats) && params.threats.length > 0
      ? `Watch targets on ${params.threats.join(', ')}.`
      : 'Keep pieces mutually defended and control central squares.';

  if (cls === 'brilliant') {
    return {
      headline: acc ? `${coach.name}: ${played} is Brilliant (${acc})` : `${coach.name}: ${played} is Brilliant!`,
      whyMoveWorkedOrFailed: `${played} sacrifices material or steps into tension to seize lasting initiative (${beforePawns} → ${afterPawns}).`,
      bestMoveIdea: `The critical follow-up line is ${pvText}, maintaining active piece pressure.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }
  if (cls === 'great' || cls === 'best' || cls === 'book') {
    return {
      headline: acc ? `${coach.name}: ${played} hits ${acc}` : `${coach.name}: ${played} is top choice`,
      whyMoveWorkedOrFailed: `${played} keeps optimal evaluation (${beforePawns} → ${afterPawns}) aligned with ${coach.focusTagline}.`,
      bestMoveIdea: `Continuation idea: ${pvText}.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }
  if (cls === 'excellent' || cls === 'good') {
    return {
      headline: acc ? `${coach.name}: ${played} is solid (${acc})` : `${coach.name}: ${played} is solid`,
      whyMoveWorkedOrFailed: `${played} preserves structural balance (${beforePawns} → ${afterPawns}), though ${best} put slightly more pressure on the position.`,
      bestMoveIdea: `Comparing ${played} vs ${best}: ${pvText} gains an extra tempo on active squares.`,
      coachTip: `${guidance.takeaway} ${threatText}`,
      source: 'local'
    };
  }

  return {
    headline: acc
      ? `${coach.name}: ${played} dropped to ${acc}`
      : best !== played
      ? `${coach.name}: ${played} overlooks ${best}`
      : `${coach.name}: ${played} weakens the position`,
    whyMoveWorkedOrFailed: `${played} shifted the evaluation from ${beforePawns} to ${afterPawns}, allowing the opponent cleaner counterplay or tactical targets.`,
    bestMoveIdea: `${best} was best here — continuing with ${pvText} neutralizes threats and preserves coordination.`,
    coachTip: `${guidance.takeaway} ${threatText}`,
    source: 'local'
  };
}

function mapGeminiError(err: unknown): {
  status: number;
  type: string;
  title: string;
  code: string;
  detail: string;
} {
  const errObj = err as { status?: number; message?: string } | null;
  const rawMsg = errObj?.message || String(err || '');
  const status = errObj?.status;

  if (
    status === 403 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('free tier is not available') ||
    rawMsg.includes('billing')
  ) {
    return {
      status: 403,
      type: 'https://grandmasterstudio.app/problems/gemini-permission-denied',
      title: 'Cloud Coach Billing or Permission Required',
      code: 'PERMISSION_DENIED',
      detail: 'Cloud Gemini coaching requires a billing-enabled GEMINI_API_KEY in server configuration.'
    };
  }
  if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('quota')) {
    return {
      status: 429,
      type: 'https://grandmasterstudio.app/problems/gemini-quota-exceeded',
      title: 'Cloud Coach Quota Reached',
      code: 'RATE_LIMITED',
      detail: 'Gemini API quota or rate limit reached. Try again shortly or switch to Local Breakdown.'
    };
  }
  if (status === 404 || rawMsg.includes('NOT_FOUND')) {
    return {
      status: 502,
      type: 'https://grandmasterstudio.app/problems/gemini-model-unavailable',
      title: 'Coach Model Unavailable',
      code: 'MODEL_UNAVAILABLE',
      detail: 'Configured Gemini coach model is currently unavailable.'
    };
  }
  return {
    status: 502,
    type: 'https://grandmasterstudio.app/problems/gemini-upstream-error',
    title: 'Cloud Coach Temporarily Unavailable',
    code: 'UPSTREAM_ERROR',
    detail: 'Cloud Gemini coaching is temporarily unavailable. Please retry or use Local Breakdown.'
  };
}

function setApkCorsHeaders(res: express.Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

app.options(['/api/health', '/api/apk/status', '/api/apk/version', '/api/apk/download'], (_req, res) => {
  setApkCorsHeaders(res);
  res.status(204).end();
});

// Health check
app.get('/api/health', (_req, res) => {
  setApkCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    status: 'ok',
    timestamp: Date.now(),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    vaultCount: encryptedSyncVaults.size
  });
});

const DEFAULT_GITHUB_APK_URL =
  'https://github.com/ogdrinkscoffee/GM-Studio/releases/latest/download/Grandmaster-Studio-latest.apk';

const APK_SHA256_REGEX = /^[0-9a-fA-F]{64}$/;

interface WebBundleManifestEntry {
  versionCode: number;
  versionName: string;
  url: string;
  sha256: string;
  byteSize: number;
  minNativeVersionCode: number;
  nativeFingerprint: string;
}

interface DeltaPatchManifestEntry {
  baseVersionCode: number;
  baseVersionName: string;
  baseSha256: string;
  url: string;
  sha256: string;
  byteSize: number;
}

interface ResolvedApkManifest {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  sha256?: string;
  signerSha256?: string;
  byteSize?: number;
  apkBytes?: number;
  nativeFingerprint?: string;
  webBundle?: WebBundleManifestEntry;
  deltas?: DeltaPatchManifestEntry[];
  notes?: string;
  releaseNotes: string;
  filename?: string;
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    return new URL(raw.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeApkManifestPayload(
  m: Record<string, unknown>,
  fallbackBody = ''
): ResolvedApkManifest | null {
  const versionName = typeof m.versionName === 'string' ? m.versionName.trim() : '';
  const apkUrl = typeof m.apkUrl === 'string' ? m.apkUrl.trim() : '';
  if (!versionName || !apkUrl) return null;

  const versionCode = Number(m.versionCode || 0);
  const normalizedSha =
    typeof m.sha256 === 'string' && APK_SHA256_REGEX.test(m.sha256.trim())
      ? m.sha256.trim().toLowerCase()
      : undefined;
  const cleanedSigner = typeof m.signerSha256 === 'string' ? m.signerSha256.trim().replace(/:/g, '') : '';
  const normalizedSigner = APK_SHA256_REGEX.test(cleanedSigner) ? cleanedSigner.toLowerCase() : undefined;
  const rawNativeFp = typeof m.nativeFingerprint === 'string' ? m.nativeFingerprint.trim().toLowerCase() : '';
  const nativeFingerprint = APK_SHA256_REGEX.test(rawNativeFp) ? rawNativeFp : undefined;
  const rawByteSize = Number(m.apkBytes ?? m.byteSize ?? -1);
  const byteSize = Number.isFinite(rawByteSize) && rawByteSize > 0 ? Math.round(rawByteSize) : undefined;
  const resolvedNotes = String(m.notes || m.releaseNotes || fallbackBody || '');

  let webBundle: WebBundleManifestEntry | undefined;
  if (m.webBundle && typeof m.webBundle === 'object') {
    const wb = m.webBundle as Record<string, unknown>;
    const wbSha = typeof wb.sha256 === 'string' ? wb.sha256.trim().toLowerCase() : '';
    const wbFp = typeof wb.nativeFingerprint === 'string' ? wb.nativeFingerprint.trim().toLowerCase() : rawNativeFp;
    const wbBytes = Number(wb.byteSize ?? -1);
    const wbCode = Number(wb.versionCode || versionCode);
    const wbName = typeof wb.versionName === 'string' && wb.versionName.trim() ? wb.versionName.trim() : versionName;
    if (
      isSafeHttpsUrl(wb.url) &&
      APK_SHA256_REGEX.test(wbSha) &&
      APK_SHA256_REGEX.test(wbFp) &&
      Number.isFinite(wbBytes) &&
      wbBytes > 0 &&
      wbCode > 0
    ) {
      webBundle = {
        versionCode: Math.round(wbCode),
        versionName: wbName,
        url: wb.url.trim(),
        sha256: wbSha,
        byteSize: Math.round(wbBytes),
        minNativeVersionCode: Math.max(1, Math.round(Number(wb.minNativeVersionCode || 1))),
        nativeFingerprint: wbFp
      };
    }
  }

  let deltas: DeltaPatchManifestEntry[] | undefined;
  if (Array.isArray(m.deltas)) {
    const validDeltas: DeltaPatchManifestEntry[] = [];
    for (const rawDelta of m.deltas) {
      if (!rawDelta || typeof rawDelta !== 'object') continue;
      const d = rawDelta as Record<string, unknown>;
      const baseVersionCode = Number(d.baseVersionCode || 0);
      const baseVersionName = typeof d.baseVersionName === 'string' ? d.baseVersionName.trim() : '';
      const baseSha256 = typeof d.baseSha256 === 'string' ? d.baseSha256.trim().toLowerCase() : '';
      const sha256 = typeof d.sha256 === 'string' ? d.sha256.trim().toLowerCase() : '';
      const dBytes = Number(d.byteSize ?? -1);
      if (
        Number.isInteger(baseVersionCode) &&
        baseVersionCode > 0 &&
        baseVersionCode < versionCode &&
        APK_SHA256_REGEX.test(baseSha256) &&
        isSafeHttpsUrl(d.url) &&
        APK_SHA256_REGEX.test(sha256) &&
        Number.isFinite(dBytes) &&
        dBytes > 0
      ) {
        validDeltas.push({
          baseVersionCode,
          baseVersionName,
          baseSha256,
          url: d.url.trim(),
          sha256,
          byteSize: Math.round(dBytes)
        });
      }
    }
    if (validDeltas.length > 0) {
      deltas = validDeltas.slice(0, 5);
    }
  }

  return {
    versionCode,
    versionName,
    apkUrl,
    ...(normalizedSha ? { sha256: normalizedSha } : {}),
    ...(normalizedSigner ? { signerSha256: normalizedSigner } : {}),
    ...(byteSize ? { byteSize, apkBytes: byteSize } : {}),
    ...(nativeFingerprint ? { nativeFingerprint } : {}),
    ...(webBundle ? { webBundle } : {}),
    ...(deltas ? { deltas } : {}),
    notes: resolvedNotes,
    releaseNotes: resolvedNotes,
    filename: apkUrl.split('/').pop() || 'Grandmaster-Studio-latest.apk'
  };
}

let cachedPublicGithubManifest: { fetchedAt: number; manifest: ResolvedApkManifest | null } | null = null;

// Android APK status & download endpoints (serve local APK binary, APK_DOWNLOAD_URL, or GitHub Releases APK)
function resolveExternalApkUrl(): string | null {
  const raw = (process.env.APK_DOWNLOAD_URL || '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch (err) {
    console.warn('[apk-url] Ignoring invalid APK_DOWNLOAD_URL:', err instanceof Error ? err.message : String(err));
    return null;
  }
  return null;
}

function resolveLocalApkArtifact(): { filePath: string; filename: string; sizeBytes: number } | null {
  const candidates = [
    path.resolve(__dirname, 'apps/web/public/downloads/Grandmaster-Studio-latest.apk'),
    path.resolve(__dirname, 'apps/web/public/downloads/grandmaster-studio.apk'),
    path.resolve(__dirname, 'apps/android/app/build/outputs/apk/release/app-release.apk')
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        const stat = fs.statSync(candidate);
        if (stat.isFile() && stat.size > 10_000) {
          return {
            filePath: candidate,
            filename: path.basename(candidate),
            sizeBytes: stat.size
          };
        }
      }
    } catch (err) {
      console.warn('[apk-artifact] Failed to inspect local APK candidate:', candidate, err instanceof Error ? err.message : String(err));
    }
  }
  return null;
}

async function resolvePublicGithubManifest(): Promise<ResolvedApkManifest | null> {
  if (cachedPublicGithubManifest && Date.now() - cachedPublicGithubManifest.fetchedAt < 60_000) {
    return cachedPublicGithubManifest.manifest;
  }

  const ghToken = (process.env.GITHUB_TOKEN || '').trim();
  const ghRepo = (process.env.GITHUB_REPOSITORY || 'ogdrinkscoffee/GM-Studio').trim();
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(ghRepo)) {
    cachedPublicGithubManifest = { fetchedAt: Date.now(), manifest: null };
    return null;
  }

  const baseHeaders: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'GrandmasterStudio-Server'
  };
  if (ghToken) {
    baseHeaders.Authorization = `Bearer ${ghToken}`;
  }

  const parseReleaseObj = async (rel: {
    draft?: boolean;
    tag_name?: string;
    body?: string;
    assets?: Array<{ name?: string; browser_download_url?: string }>;
  }): Promise<ResolvedApkManifest | null> => {
    if (rel.draft) return null;
    const manifestAsset = rel.assets?.find(a => a.name === 'apk-version.json');
    if (manifestAsset?.browser_download_url) {
      try {
        const mRes = await fetchWithTimeout(
          manifestAsset.browser_download_url,
          { headers: ghToken ? { Authorization: `Bearer ${ghToken}`, 'User-Agent': 'GrandmasterStudio-Server' } : { 'User-Agent': 'GrandmasterStudio-Server' } },
          5000
        );
        if (mRes.ok) {
          const m = (await mRes.json()) as Record<string, unknown>;
          const normalized = normalizeApkManifestPayload(m, rel.body || '');
          if (normalized) return normalized;
        }
      } catch (err) {
        console.warn('[apk-manifest] Failed to fetch or parse apk-version.json asset:', err instanceof Error ? err.message : String(err));
      }
    }
    const apkAsset = rel.assets?.find(a => a.name?.toLowerCase().endsWith('.apk'));
    if (apkAsset?.browser_download_url) {
      return {
        versionCode: 0,
        versionName: (rel.tag_name || '').replace(/^v/i, '') || '1.0.0',
        apkUrl: apkAsset.browser_download_url,
        releaseNotes: rel.body || '',
        filename: apkAsset.name || 'Grandmaster-Studio-latest.apk'
      };
    }
    return null;
  };

  let resolved: ResolvedApkManifest | null = null;

  try {
    // 1. Direct static asset download (avoids GitHub API rate limits on public repos)
    const directRes = await fetchWithTimeout(
      `https://github.com/${ghRepo}/releases/latest/download/apk-version.json`,
      { headers: { 'User-Agent': 'GrandmasterStudio-Server' } },
      5000
    );
    if (directRes.ok) {
      const parsed = (await directRes.json()) as Record<string, unknown>;
      resolved = normalizeApkManifestPayload(parsed);
    }
  } catch (err) {
    console.warn('[apk-manifest] Direct apk-version.json fetch failed:', err instanceof Error ? err.message : String(err));
  }

  if (!resolved) {
    try {
      const ghRes = await fetchWithTimeout(
        `https://api.github.com/repos/${ghRepo}/releases/latest`,
        { headers: baseHeaders },
        5000
      );
      if (ghRes.ok) {
        const rel = (await ghRes.json()) as {
          draft?: boolean;
          tag_name?: string;
          body?: string;
          assets?: Array<{ name?: string; browser_download_url?: string }>;
        };
        resolved = await parseReleaseObj(rel);
      }
    } catch (err) {
      console.warn('[apk-manifest] GitHub latest release lookup failed:', err instanceof Error ? err.message : String(err));
    }
  }

  if (!resolved) {
    try {
      const listRes = await fetchWithTimeout(
        `https://api.github.com/repos/${ghRepo}/releases?per_page=3`,
        { headers: baseHeaders },
        5000
      );
      if (listRes.ok) {
        const arr = (await listRes.json()) as Array<{
          draft?: boolean;
          tag_name?: string;
          body?: string;
          assets?: Array<{ name?: string; browser_download_url?: string }>;
        }>;
        for (const rel of arr) {
          resolved = await parseReleaseObj(rel);
          if (resolved) break;
        }
      }
    } catch (err) {
      console.warn('[apk-manifest] GitHub releases list lookup failed:', err instanceof Error ? err.message : String(err));
    }
  }

  cachedPublicGithubManifest = { fetchedAt: Date.now(), manifest: resolved };
  return resolved;
}

app.get('/api/apk/status', async (_req, res) => {
  setApkCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  const externalUrl = resolveExternalApkUrl();
  if (externalUrl) {
    res.json({
      nativeApkAvailable: true,
      filename: 'Grandmaster-Studio-latest.apk',
      downloadUrl: externalUrl
    });
    return;
  }
  const localApk = resolveLocalApkArtifact();
  if (localApk) {
    res.json({
      nativeApkAvailable: true,
      filename: localApk.filename,
      sizeBytes: localApk.sizeBytes,
      downloadUrl: '/api/apk/download'
    });
    return;
  }
  const ghManifest = await resolvePublicGithubManifest();
  if (ghManifest?.apkUrl) {
    res.json({
      nativeApkAvailable: true,
      filename: ghManifest.filename || 'Grandmaster-Studio-latest.apk',
      versionName: ghManifest.versionName,
      versionCode: ghManifest.versionCode,
      downloadUrl: ghManifest.apkUrl
    });
    return;
  }
  res.json({
    nativeApkAvailable: false,
    filename: 'Grandmaster-Studio-latest.apk',
    downloadUrl: null,
    reason: 'no_published_release',
    message: 'No public APK release is published yet. Use the Install App option or build from GitHub Actions.'
  });
});

app.get('/api/apk/version', async (req, res) => {
  setApkCorsHeaders(res);
  res.setHeader('Cache-Control', 'no-store');
  const staticManifestPath = path.resolve(__dirname, 'apps/web/public/downloads/apk-version.json');
  try {
    if (fs.existsSync(staticManifestPath)) {
      const parsed = JSON.parse(fs.readFileSync(staticManifestPath, 'utf8')) as {
        versionCode?: number;
        versionName?: string;
        apkUrl?: string;
        sha256?: string;
        signerSha256?: string;
        notes?: string;
        releaseNotes?: string;
      };
      const normalizedSha =
        typeof parsed.sha256 === 'string' && APK_SHA256_REGEX.test(parsed.sha256.trim())
          ? parsed.sha256.trim().toLowerCase()
          : undefined;
      const cleanedSigner =
        typeof parsed.signerSha256 === 'string' ? parsed.signerSha256.trim().replace(/:/g, '') : '';
      const normalizedSigner = APK_SHA256_REGEX.test(cleanedSigner)
        ? cleanedSigner.toLowerCase()
        : undefined;
      if (parsed.versionCode && parsed.versionName && parsed.apkUrl) {
        const notes = String(parsed.notes || parsed.releaseNotes || '').trim();
        res.json({
          available: true,
          ...parsed,
          ...(normalizedSha ? { sha256: normalizedSha } : {}),
          ...(normalizedSigner ? { signerSha256: normalizedSigner } : {}),
          notes,
          releaseNotes: notes
        });
        return;
      }
    }
  } catch (err) {
    console.warn('[apk-manifest] Malformed static apk-version.json:', err instanceof Error ? err.message : String(err));
  }

  const envCode = Number(process.env.APK_VERSION_CODE || 0);
  const envName = (process.env.APK_VERSION_NAME || '').trim();
  if (envCode > 0 && envName) {
    const externalUrl = resolveExternalApkUrl();
    const localApk = resolveLocalApkArtifact();
    const host = req.get('host');
    const apkUrl =
      externalUrl ||
      (localApk && host ? `https://${host}/api/apk/download` : DEFAULT_GITHUB_APK_URL);
    const rawEnvSha = (process.env.APK_SHA256 || '').trim();
    const envSha = APK_SHA256_REGEX.test(rawEnvSha) ? rawEnvSha.toLowerCase() : undefined;
    const rawEnvSigner = (process.env.APK_SIGNER_SHA256 || '').trim().replace(/:/g, '');
    const envSigner = APK_SHA256_REGEX.test(rawEnvSigner) ? rawEnvSigner.toLowerCase() : undefined;
    const notes = (process.env.APK_RELEASE_NOTES || `Grandmaster Studio v${envName}`).trim();
    res.json({
      available: true,
      versionCode: envCode,
      versionName: envName,
      apkUrl,
      ...(envSha ? { sha256: envSha } : {}),
      ...(envSigner ? { signerSha256: envSigner } : {}),
      notes,
      releaseNotes: notes
    });
    return;
  }

  const ghManifest = await resolvePublicGithubManifest();
  if (ghManifest) {
    res.json({
      available: true,
      versionCode: ghManifest.versionCode,
      versionName: ghManifest.versionName,
      apkUrl: ghManifest.apkUrl,
      ...(ghManifest.sha256 ? { sha256: ghManifest.sha256 } : {}),
      ...(ghManifest.signerSha256 ? { signerSha256: ghManifest.signerSha256 } : {}),
      ...(ghManifest.byteSize ? { byteSize: ghManifest.byteSize, apkBytes: ghManifest.byteSize } : {}),
      ...(ghManifest.nativeFingerprint ? { nativeFingerprint: ghManifest.nativeFingerprint } : {}),
      ...(ghManifest.webBundle ? { webBundle: ghManifest.webBundle } : {}),
      ...(ghManifest.deltas ? { deltas: ghManifest.deltas } : {}),
      notes: ghManifest.notes || ghManifest.releaseNotes,
      releaseNotes: ghManifest.releaseNotes
    });
    return;
  }

  res.status(200).json({
    available: false,
    reason: 'no_published_release',
    message: 'No public APK release is published yet.'
  });
});

app.get('/api/apk/download', async (req, res) => {
  setApkCorsHeaders(res);
  const externalUrl = resolveExternalApkUrl();
  if (externalUrl) {
    res.redirect(302, externalUrl);
    return;
  }
  const localApk = resolveLocalApkArtifact();
  if (localApk) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Grandmaster-Studio-latest.apk"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(localApk.filePath);
    return;
  }
  const ghManifest = await resolvePublicGithubManifest();
  if (ghManifest?.apkUrl) {
    res.redirect(302, ghManifest.apkUrl);
    return;
  }
  sendProblemJson(res, req, {
    status: 404,
    type: 'https://grandmasterstudio.app/problems/apk-not-found',
    title: 'APK Release Not Found',
    detail: 'No public Android APK binary is published yet.',
    code: 'NO_PUBLISHED_RELEASE',
    extra: {
      available: false,
      reason: 'no_published_release'
    }
  });
});

// ---------------------------------------------------------------------------
// Online game import (Chess.com / Lichess proxy — keeps platform CORS out of the browser)
// ---------------------------------------------------------------------------
const ONLINE_USERNAME_REGEX = /^[a-zA-Z0-9_-]{2,40}$/;

function splitPgnGames(text: string): string[] {
  const starts: number[] = [];
  const re = /\[Event\s/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) starts.push(match.index);
  if (starts.length === 0) return text.trim() ? [text.trim()] : [];
  const games: string[] = [];
  for (let i = 0; i < starts.length; i++) {
    const end = i + 1 < starts.length ? starts[i + 1] : text.length;
    const chunk = text.slice(starts[i], end).trim();
    if (chunk) games.push(chunk);
  }
  return games;
}

type FetchResponse = Awaited<ReturnType<typeof fetch>>;

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 12_000): Promise<FetchResponse> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const DLC_DOWNLOAD_SOURCES: Record<
  string,
  { releaseAsset: string; fallbackUrl: string | null; fallbackFilename: string }
> = {
  book_full: {
    releaseAsset: 'book.bin',
    fallbackUrl: 'https://github.com/ChrisWhittington/polyglot-books/releases/download/v1.0/book.zip',
    fallbackFilename: 'book.zip'
  },
  maia3_79m: {
    releaseAsset: 'maia3-79m.onnx',
    fallbackUrl: 'https://huggingface.co/bqrio/maia3-onnx/resolve/main/maia3-79m.fp32.onnx',
    fallbackFilename: 'maia3-79m.onnx'
  },
  puzzles_full: {
    releaseAsset: 'lichess_puzzles.sqlite.zst',
    fallbackUrl: 'https://database.lichess.org/lichess_db_puzzle.csv.zst',
    fallbackFilename: 'lichess_db_puzzle.csv.zst'
  },
  tablebases_opt: {
    releaseAsset: 'syzygy-345.tar.zst',
    fallbackUrl: null,
    fallbackFilename: 'syzygy-345.tar.zst'
  }
};

function resolveDlcGithubRepo(): string {
  const rawRepo = (process.env.GITHUB_REPOSITORY || 'ogdrinkscoffee/GM-Studio').trim();
  return /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(rawRepo) ? rawRepo : 'ogdrinkscoffee/GM-Studio';
}

function registerHeadBinaryProbe(routePrefix: 'books' | 'models' | 'puzzles', contentType: string) {
  app.head(`/${routePrefix}/:filename`, (req: Request, res: Response) => {
    const filename = path.basename(String(req.params.filename || ''));
    if (filename && filename === req.params.filename && !filename.includes('..')) {
      const publicDir = path.resolve(__dirname, 'apps/web/public', routePrefix);
      const distDir = path.resolve(__dirname, 'apps/web/dist', routePrefix);
      for (const dir of [publicDir, distDir]) {
        const candidate = path.resolve(dir, filename);
        if (!candidate.startsWith(dir + path.sep)) continue;
        try {
          if (fs.existsSync(candidate)) {
            const stat = fs.statSync(candidate);
            if (stat.isFile() && stat.size > 0) {
              res.status(200);
              res.setHeader('Content-Type', contentType);
              res.setHeader('Content-Length', String(stat.size));
              res.setHeader('Cache-Control', 'no-store');
              res.end();
              return;
            }
          }
        } catch {
          // Ignore stat errors and fall through to Base empty probe response.
        }
      }
    }
    res.status(200);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Length', '0');
    res.setHeader('Cache-Control', 'no-store');
    res.end();
  });
}

registerHeadBinaryProbe('books', 'application/octet-stream');
registerHeadBinaryProbe('models', 'application/octet-stream');
registerHeadBinaryProbe('puzzles', 'application/vnd.sqlite3');

app.get('/api/dlc/manifest', async (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  const ghRepo = resolveDlcGithubRepo();
  try {
    const apiRes = await fetchWithTimeout(
      `https://api.github.com/repos/${ghRepo}/releases/tags/dlc-latest`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Grandmaster-Studio'
        }
      },
      3500
    );
    if (apiRes.ok) {
      const releaseJson = (await apiRes.json()) as { body?: unknown };
      if (typeof releaseJson?.body === 'string') {
        const match = releaseJson.body.match(
          /<!--\s*DLC_MANIFEST_START\s*-->\s*(?:```json\s*)?([\s\S]*?)(?:\s*```)?\s*<!--\s*DLC_MANIFEST_END\s*-->/
        );
        if (match?.[1]) {
          res.json({ available: true, manifest: JSON.parse(match[1].trim()) });
          return;
        }
      }
      const assetRes = await fetchWithTimeout(
        `https://github.com/${ghRepo}/releases/download/dlc-latest/dlc-manifest.json`,
        { redirect: 'follow', headers: { 'User-Agent': 'Grandmaster-Studio' } },
        3500
      );
      if (assetRes.ok) {
        res.json({ available: true, manifest: await assetRes.json() });
        return;
      }
    }
  } catch {
    // Release not yet published or network unreachable; fall back cleanly without 404.
  }
  res.json({ available: false, manifest: null });
});

app.get('/api/dlc/download/:packId', async (req: Request, res: Response) => {
  const packId = String(req.params.packId || '').trim();
  const entry = Object.hasOwn(DLC_DOWNLOAD_SOURCES, packId) ? DLC_DOWNLOAD_SOURCES[packId] : undefined;
  if (!entry) {
    sendProblemJson(res, req, {
      status: 404,
      type: 'https://grandmasterstudio.app/problems/unknown-dlc-pack',
      title: 'Unknown DLC Pack',
      detail: `Unknown DLC pack "${packId}".`,
      code: 'UNKNOWN_DLC_PACK'
    });
    return;
  }

  const ghRepo = resolveDlcGithubRepo();
  const releaseUrl = `https://github.com/${ghRepo}/releases/download/dlc-latest/${entry.releaseAsset}`;
  let targetUrl: string | null = null;
  let filename = entry.releaseAsset;
  let source: 'release' | 'upstream' | 'pending' = 'pending';

  try {
    const headRes = await fetchWithTimeout(
      releaseUrl,
      {
        method: 'HEAD',
        redirect: 'follow',
        headers: { 'User-Agent': 'Grandmaster-Studio' }
      },
      3500
    );
    if (headRes.ok) {
      targetUrl = releaseUrl;
      filename = entry.releaseAsset;
      source = 'release';
    }
  } catch {
    // Release artifact not yet published or transient check timeout; fall through.
  }

  if (!targetUrl && entry.fallbackUrl) {
    targetUrl = entry.fallbackUrl;
    filename = entry.fallbackFilename;
    source = 'upstream';
  }

  if (req.query.check === '1') {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      available: Boolean(targetUrl),
      url: targetUrl ? `/api/dlc/download/${encodeURIComponent(packId)}` : null,
      filename,
      source
    });
    return;
  }

  if (!targetUrl) {
    sendProblemJson(res, req, {
      status: 404,
      type: 'https://grandmasterstudio.app/problems/dlc-pack-pending',
      title: 'DLC Pack Not Published Yet',
      detail: 'Run the DLC publish workflow on GitHub to publish this pack.',
      code: 'DLC_RELEASE_PENDING'
    });
    return;
  }

  const controller = new AbortController();
  const handleClose = () => {
    if (!res.writableEnded) {
      controller.abort();
    }
  };
  res.on('close', handleClose);

  try {
    const upstream = await fetch(targetUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Grandmaster-Studio' },
      signal: controller.signal
    });
    if (!upstream.ok || !upstream.body) {
      res.removeListener('close', handleClose);
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/dlc-upstream-error',
        title: 'DLC Upstream Error',
        detail: `Upstream download returned HTTP ${upstream.status}.`,
        code: 'DLC_UPSTREAM_HTTP'
      });
      return;
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }

    const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else {
        res.end();
      }
    });
    nodeStream.pipe(res);
  } catch (err) {
    res.removeListener('close', handleClose);
    if (err instanceof Error && err.name === 'AbortError') return;
    if (!res.headersSent) {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/dlc-upstream-error',
        title: 'DLC Upstream Error',
        detail: err instanceof Error ? err.message : 'Failed to fetch DLC pack.',
        code: 'DLC_UPSTREAM_FAILED'
      });
    }
  }
});

app.get('/api/online-games/:platform', apiRateLimit(20), async (req: Request, res: Response) => {
  const platform = String(req.params.platform || '').toLowerCase();
  const user = String(req.query.user || '').trim();
  const rawMax = parseInt(String(req.query.max || '10'), 10);
  const max = Math.min(20, Math.max(1, Number.isNaN(rawMax) ? 10 : rawMax));

  if (!ONLINE_USERNAME_REGEX.test(user)) {
    sendProblemJson(res, req, {
      status: 400,
      type: 'https://grandmasterstudio.app/problems/invalid-username',
      title: 'Invalid Username',
      detail: 'Enter a valid username (2–40 letters, numbers, _ or -).',
      code: 'INVALID_USERNAME'
    });
    return;
  }
  if (platform !== 'lichess' && platform !== 'chesscom') {
    sendProblemJson(res, req, {
      status: 404,
      type: 'https://grandmasterstudio.app/problems/unknown-platform',
      title: 'Unsupported Chess Platform',
      detail: 'Choose either lichess or chesscom to import games.',
      code: 'UNKNOWN_PLATFORM'
    });
    return;
  }

  try {
    if (platform === 'lichess') {
      const upstream = await fetchWithTimeout(
        `https://lichess.org/api/games/user/${encodeURIComponent(user)}?max=${max}&pgnInJson=false&clocks=false&evals=false&opening=false&ongoing=false`,
        { headers: { Accept: 'application/x-chess-pgn' } }
      );
      if (upstream.status === 404) {
        sendProblemJson(res, req, {
          status: 404,
          type: 'https://grandmasterstudio.app/problems/account-not-found',
          title: 'Account Not Found',
          detail: `No Lichess account named “${user}” was found.`,
          code: 'ACCOUNT_NOT_FOUND'
        });
        return;
      }
      if (!upstream.ok) {
        sendProblemJson(res, req, {
          status: 502,
          type: 'https://grandmasterstudio.app/problems/upstream-error',
          title: 'Lichess Service Error',
          detail: `Lichess returned HTTP ${upstream.status}.`,
          code: 'UPSTREAM_ERROR'
        });
        return;
      }
      const text = await upstream.text();
      const games = splitPgnGames(text)
        .slice(0, max)
        .map(pgn => ({ pgn }));
      res.json({ platform, games });
      return;
    }

    const headers = {
      'User-Agent': 'GrandmasterStudio/1.0 (chess analysis app)',
      Accept: 'application/json'
    };
    const archivesRes = await fetchWithTimeout(
      `https://api.chess.com/pub/player/${encodeURIComponent(user)}/games/archives`,
      { headers }
    );
    if (archivesRes.status === 404) {
      sendProblemJson(res, req, {
        status: 404,
        type: 'https://grandmasterstudio.app/problems/account-not-found',
        title: 'Account Not Found',
        detail: `No Chess.com account named “${user}” was found.`,
        code: 'ACCOUNT_NOT_FOUND'
      });
      return;
    }
    if (!archivesRes.ok) {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/upstream-error',
        title: 'Chess.com Service Error',
        detail: `Chess.com returned HTTP ${archivesRes.status}.`,
        code: 'UPSTREAM_ERROR'
      });
      return;
    }

    const archives = ((await archivesRes.json()) as { archives?: string[] }).archives ?? [];
    const collected: { pgn: string; url?: string }[] = [];
    for (let i = archives.length - 1; i >= 0 && collected.length < max; i--) {
      const archiveUrl = archives[i];
      let isTrustedArchiveUrl = false;
      if (typeof archiveUrl === 'string') {
        try {
          const parsedUrl = new URL(archiveUrl);
          isTrustedArchiveUrl = parsedUrl.protocol === 'https:' && parsedUrl.hostname === 'api.chess.com';
        } catch {
          isTrustedArchiveUrl = false;
        }
      }
      if (!isTrustedArchiveUrl) continue;
      const monthRes = await fetchWithTimeout(archiveUrl, { headers });
      if (!monthRes.ok) continue;
      const month = (await monthRes.json()) as { games?: { pgn?: string; url?: string }[] };
      const monthGames = (month.games ?? []).filter(g => typeof g.pgn === 'string' && g.pgn.trim().length > 0);
      for (let j = monthGames.length - 1; j >= 0 && collected.length < max; j--) {
        collected.push({ pgn: monthGames[j].pgn as string, url: monthGames[j].url });
      }
    }
    res.json({ platform, games: collected });
  } catch {
    sendProblemJson(res, req, {
      status: 502,
      type: 'https://grandmasterstudio.app/problems/upstream-unreachable',
      title: 'Platform Unreachable',
      detail: 'Could not reach the chess platform. Check your connection and try again.',
      code: 'UPSTREAM_UNREACHABLE'
    });
  }
});

// E2EE Cloud Sync Endpoints
app.post('/api/sync/push', apiRateLimit(40), (req, res) => {
  const { vaultId, encryptedPayload } = req.body || {};
  if (typeof vaultId !== 'string' || !VAULT_ID_REGEX.test(vaultId)) {
    sendProblemJson(res, req, {
      status: 400,
      type: 'https://grandmasterstudio.app/problems/invalid-vault-id',
      title: 'Invalid Vault ID',
      detail: 'Use 3–64 alphanumeric, hyphen, or underscore characters for your Sync Vault ID.',
      code: 'INVALID_VAULT_ID'
    });
    return;
  }
  if (typeof encryptedPayload !== 'string' || encryptedPayload.length === 0 || encryptedPayload.length > MAX_CIPHERTEXT_CHARS) {
    sendProblemJson(res, req, {
      status: 400,
      type: 'https://grandmasterstudio.app/problems/invalid-payload',
      title: 'Invalid Sync Payload',
      detail: 'The encrypted backup payload is empty or exceeds the maximum size.',
      code: 'INVALID_PAYLOAD'
    });
    return;
  }

  const token = getHeaderToken(req);
  const existing = encryptedSyncVaults.get(vaultId);
  if (existing?.ownerHash) {
    if (!verifyVaultToken(token, existing.ownerHash)) {
      sendProblemJson(res, req, {
        status: 401,
        type: 'https://grandmasterstudio.app/problems/vault-unauthorized',
        title: 'Vault Authorization Failed',
        detail: 'Matching vault passphrase is required to overwrite this E2EE vault.',
        code: 'VAULT_UNAUTHORIZED'
      });
      return;
    }
  }

  // LRU eviction if store exceeds MAX_VAULTS
  if (!existing && encryptedSyncVaults.size >= MAX_VAULTS) {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;
    for (const [k, v] of encryptedSyncVaults.entries()) {
      if (v.updatedAt < oldestTime) {
        oldestTime = v.updatedAt;
        oldestKey = k;
      }
    }
    if (oldestKey) encryptedSyncVaults.delete(oldestKey);
  }

  const updatedAt = Date.now();
  encryptedSyncVaults.set(vaultId, {
    ciphertext: encryptedPayload,
    updatedAt,
    ownerHash: existing?.ownerHash ?? (token ? hashVaultToken(token) : undefined)
  });
  saveVaultsToDisk();
  res.json({ success: true, updatedAt, protected: Boolean(existing?.ownerHash || token) });
});

app.get('/api/sync/pull/:vaultId', apiRateLimit(60), (req, res) => {
  const { vaultId } = req.params;
  if (!VAULT_ID_REGEX.test(vaultId)) {
    sendProblemJson(res, req, {
      status: 400,
      type: 'https://grandmasterstudio.app/problems/invalid-vault-id',
      title: 'Invalid Vault ID',
      detail: 'Use 3–64 alphanumeric, hyphen, or underscore characters for your Sync Vault ID.',
      code: 'INVALID_VAULT_ID'
    });
    return;
  }
  const entry = encryptedSyncVaults.get(vaultId);
  if (!entry) {
    sendProblemJson(res, req, {
      status: 404,
      type: 'https://grandmasterstudio.app/problems/vault-not-found',
      title: 'Vault Not Found',
      detail: 'No encrypted backup was found for that Sync Vault ID.',
      code: 'VAULT_NOT_FOUND'
    });
    return;
  }
  if (entry.ownerHash) {
    const token = getHeaderToken(req);
    if (!verifyVaultToken(token, entry.ownerHash)) {
      sendProblemJson(res, req, {
        status: 401,
        type: 'https://grandmasterstudio.app/problems/vault-unauthorized',
        title: 'Vault Passphrase Required',
        detail: 'Vault is token-protected. Enter the matching E2EE passphrase to restore.',
        code: 'VAULT_UNAUTHORIZED'
      });
      return;
    }
  }
  res.json({ ciphertext: entry.ciphertext, updatedAt: entry.updatedAt });
});

// Explicit Offline Local Coach endpoint (called only when user opts into Local Coach)
app.post('/api/coach/offline', apiRateLimit(60), (req, res) => {
  const { pgn: _pgn, userRating, blunders, userGoal, variant, playerColor, coachId, playedSan, bestSan, bestMoveSan, classification, evalBeforeCp, evalAfterCp, moveAccuracy, pvSan, threats, type } = req.body || {};
  if (type === 'move') {
    res.json(
      buildLocalMoveCoachExplanation({
        coachId,
        playedSan,
        bestSan: bestSan || bestMoveSan,
        classification,
        evalBeforeCp,
        evalAfterCp,
        moveAccuracy,
        pvSan,
        threats
      })
    );
    return;
  }
  res.json({
    ...buildOfflineCoachReport({
      userRating,
      blundersCount: Array.isArray(blunders) ? blunders.length : 0,
      userGoal,
      variant,
      playerColor,
      coachId
    }),
    mode: 'offline'
  });
});

// Gemini AI Chess Coach endpoint (surfaces real error status if unconfigured or failing)
app.post('/api/coach/analyze', apiRateLimit(20), async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendProblemJson(res, req, {
      status: 503,
      type: 'https://grandmasterstudio.app/problems/missing-api-key',
      title: 'Cloud Coach Not Configured',
      detail: 'Gemini API key is not configured on this server. Switch to Local Grandmaster Heuristics below.',
      code: 'MISSING_API_KEY'
    });
    return;
  }

  const { pgn, fen, playerColor, userRating, blunders, userGoal, variant, coachId } = req.body || {};
  const coach = resolveServerCoach(coachId);

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });

    const prompt = `You are ${coach.name} (${coach.title}), a Chess Grandmaster Coach and mentor.
A player with an Elo rating of ~${userRating || 1200} just played a game of ${variant || 'Standard Chess'} as ${playerColor || 'White'}.
Current board position (FEN): ${fen || 'standard'}
PGN moves summary: ${pgn ? String(pgn).slice(0, 1000) : 'N/A'}
Number of blunders/mistakes flagged: ${Array.isArray(blunders) ? blunders.length : 0}
Player's stated learning goal: ${userGoal || 'Improve tactical vision and endgame technique'}

Provide a high-impact, encouraging coaching report grounded in concrete chess principles.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: coach.systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            coachSummary: { type: Type.STRING, description: '2-3 sentences of direct grandmaster feedback.' },
            keyStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
            areasForImprovement: { type: Type.ARRAY, items: { type: Type.STRING } },
            tacticalTakeaway: { type: Type.STRING },
            suggestedPuzzlesCategory: { type: Type.STRING },
            openingTip: { type: Type.STRING }
          }
        }
      }
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/empty-model-response',
        title: 'Empty Coach Response',
        detail: 'Cloud Gemini coach returned an empty response. Please retry or use Local Breakdown.',
        code: 'EMPTY_RESPONSE'
      });
      return;
    }

    let data: Partial<CoachReport>;
    try {
      data = JSON.parse(text) as Partial<CoachReport>;
    } catch {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/invalid-model-response',
        title: 'Malformed Coach Response',
        detail: 'Malformed JSON received from Gemini coach model. Please retry or use Local Breakdown.',
        code: 'INVALID_RESPONSE_FORMAT'
      });
      return;
    }

    res.json({
      coachSummary: data.coachSummary || 'Focus on piece coordination and tactical foresight.',
      keyStrengths: Array.isArray(data.keyStrengths) ? data.keyStrengths : [],
      areasForImprovement: Array.isArray(data.areasForImprovement) ? data.areasForImprovement : [],
      tacticalTakeaway: data.tacticalTakeaway || 'Check checks, captures, and threats before every move.',
      suggestedPuzzlesCategory: data.suggestedPuzzlesCategory || 'Pin & Skewer',
      openingTip: data.openingTip || 'Develop minor pieces toward the center and safeguard the King early.',
      mode: 'gemini'
    });
  } catch (err: unknown) {
    const mapped = mapGeminiError(err);
    sendProblemJson(res, req, {
      status: mapped.status,
      type: mapped.type,
      title: mapped.title,
      detail: mapped.detail,
      code: mapped.code
    });
  }
});

// Per-move interactive Coach explanation endpoint (surfaces real error status if failing)
app.post('/api/coach/explain-move', apiRateLimit(30), async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    sendProblemJson(res, req, {
      status: 503,
      type: 'https://grandmasterstudio.app/problems/missing-api-key',
      title: 'Cloud Coach Not Configured',
      detail: 'Gemini API key is not configured on this server. Use the Local Move Breakdown instead.',
      code: 'MISSING_API_KEY'
    });
    return;
  }

  const {
    fenBefore,
    fenAfter,
    playedSan,
    bestSan,
    bestMoveSan,
    classification,
    evalBeforeCp,
    evalAfterCp,
    moveAccuracy,
    pvSan,
    threats,
    mode,
    coachId,
    userQuestion,
    question
  } = req.body || {};
  const coach = resolveServerCoach(coachId);

  const resolvedBestSan = bestSan || bestMoveSan;
  const resolvedQuestion = userQuestion || question;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    });

    const prompt = `Analyze this chess move clearly for an improving club player (${mode === 'live_coach' ? 'mid-game live coaching' : 'post-game review'}):
- FEN before move: ${fenBefore || 'unknown'}
- FEN after move: ${fenAfter || 'unknown'}
- Move played: ${playedSan || 'unknown'} (classification: ${classification || 'good'}, move accuracy: ${typeof moveAccuracy === 'number' ? `${moveAccuracy}%` : 'unknown'})
- Engine best move: ${resolvedBestSan || playedSan || 'unknown'}
- Engine continuation PV: ${Array.isArray(pvSan) ? pvSan.join(' ') : 'N/A'}
- Evaluation swing (White perspective, centipawns): ${evalBeforeCp ?? 0} -> ${evalAfterCp ?? 0}
- Threatened squares after move: ${Array.isArray(threats) && threats.length > 0 ? threats.join(', ') : 'none'}
${resolvedQuestion ? `- Player's specific question: ${resolvedQuestion}` : ''}

Give concise, practical chess coaching without fluff.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction:
          `${coach.systemInstruction} Return crisp chess explanations keeping each field 1-2 sentences.`,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING, description: 'Short headline summarizing the move quality and key idea.' },
            whyMoveWorkedOrFailed: { type: Type.STRING, description: 'Concrete tactical or positional reason why the played move succeeded or faltered.' },
            bestMoveIdea: { type: Type.STRING, description: 'Why the engine best move and continuation work better.' },
            coachTip: { type: Type.STRING, description: 'One actionable chess habit or rule of thumb for next time.' }
          }
        }
      }
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/empty-model-response',
        title: 'Empty Move Coach Response',
        detail: 'Cloud Gemini move coach returned an empty response. Please retry or use Local Breakdown.',
        code: 'EMPTY_RESPONSE'
      });
      return;
    }
    let parsed: Partial<MoveCoachExplanation>;
    try {
      parsed = JSON.parse(rawText) as Partial<MoveCoachExplanation>;
    } catch {
      sendProblemJson(res, req, {
        status: 502,
        type: 'https://grandmasterstudio.app/problems/invalid-model-response',
        title: 'Malformed Move Coach Response',
        detail: 'Malformed JSON received from Gemini move coach. Please retry or use Local Breakdown.',
        code: 'INVALID_RESPONSE_FORMAT'
      });
      return;
    }
    res.json({
      headline: parsed.headline || `${playedSan || 'Move'} breakdown`,
      whyMoveWorkedOrFailed: parsed.whyMoveWorkedOrFailed || 'Evaluation changed noticeably on this move.',
      bestMoveIdea: parsed.bestMoveIdea || `Top alternative: ${resolvedBestSan || playedSan || 'best continuation'}.`,
      coachTip: parsed.coachTip || 'Scan checks, captures, and threats before committing.',
      source: 'gemini'
    });
  } catch (err: unknown) {
    const mapped = mapGeminiError(err);
    sendProblemJson(res, req, {
      status: mapped.status,
      type: mapped.type,
      title: mapped.title,
      detail: mapped.detail,
      code: mapped.code
    });
  }
});

// Unknown /api/* 404 handler in RFC 9457 format
app.use('/api', (req, res) => {
  sendProblemJson(res, req, {
    status: 404,
    type: 'https://grandmasterstudio.app/problems/not-found',
    title: 'API Endpoint Not Found',
    detail: 'The requested API route does not exist.',
    code: 'ENDPOINT_NOT_FOUND'
  });
});

// Safe RFC 9457 error handler for malformed JSON bodies or unexpected server errors
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  const syntaxErr = err as { type?: string; status?: number };
  if (syntaxErr?.type === 'entity.parse.failed' || syntaxErr?.status === 400) {
    sendProblemJson(res, req, {
      status: 400,
      type: 'https://grandmasterstudio.app/problems/invalid-json',
      title: 'Malformed Request Body',
      detail: 'Request body must be valid JSON.',
      code: 'INVALID_JSON'
    });
    return;
  }
  sendProblemJson(res, req, {
    status: 500,
    type: 'https://grandmasterstudio.app/problems/internal-error',
    title: 'Internal Server Error',
    detail: 'An unexpected server error occurred. Please retry.',
    code: 'INTERNAL_ERROR'
  });
});

// Vite middleware in dev or static files in production
async function startServer() {
  const webRoot = path.resolve(__dirname, 'apps/web');
  const webDist = path.resolve(webRoot, 'dist');
  const isProduction = process.env.NODE_ENV === 'production' || process.argv.includes('--production');

  if (isProduction) {
    app.use(
      express.static(webDist, {
        maxAge: '7d',
        setHeaders(res, filePath) {
          if (
            filePath.endsWith('.html') ||
            filePath.endsWith('sw.js') ||
            filePath.endsWith('.webmanifest') ||
            filePath.endsWith('manifest.json')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
          }
        }
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.sendFile(path.resolve(webDist, 'index.html'));
    });
  } else {
    // Ensure stale localhost Service Workers from prior builds immediately unregister in dev mode
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(`self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((k) => caches.delete(k)));
    await self.registration.unregister();
    const clients = await self.clients.matchAll({ type: 'window' });
    for (const client of clients) {
      client.navigate(client.url);
    }
  })());
});
`);
    });

    // Serve valid Web App Manifest in dev mode so PWA / WebAPK metadata is always reachable
    app.get(['/manifest.webmanifest', '/manifest.json'], (_req, res) => {
      const manifestPath = path.resolve(webRoot, 'public/manifest.json');
      res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(manifestPath);
    });

    // Serve large staged offline binary assets directly with Range support and true MIME types
    // so Vite's SPA fallback never returns index.html for .bin / .onnx / .sqlite requests.
    const staticBinaryOpts = {
      acceptRanges: true,
      setHeaders(res: express.Response, filePath: string) {
        if (filePath.endsWith('.sqlite')) {
          res.setHeader('Content-Type', 'application/vnd.sqlite3');
        } else if (filePath.endsWith('.onnx') || filePath.endsWith('.bin')) {
          res.setHeader('Content-Type', 'application/octet-stream');
        }
      }
    };
    const missingBinaryHandler: express.RequestHandler = (_req, res) => {
      res.status(404).json({ error: 'Maxed offline asset is not staged in this runtime environment.' });
    };
    app.use('/books', express.static(path.resolve(webRoot, 'public/books'), staticBinaryOpts), missingBinaryHandler);
    app.use('/models', express.static(path.resolve(webRoot, 'public/models'), staticBinaryOpts), missingBinaryHandler);
    app.use('/puzzles', express.static(path.resolve(webRoot, 'public/puzzles'), staticBinaryOpts), missingBinaryHandler);

    const { createServer } = await import('vite');
    const vite = await createServer({
      configFile: path.resolve(webRoot, 'vite.config.ts'),
      root: webRoot,
      server: {
        middlewareMode: true,
        hmr: false,
        watch: null
      },
      appType: 'spa',
    });
    // Vite still injects <script type="module" src="/@vite/client"> in dev even when hmr: false;
    // serving a no-WebSocket client shim avoids failed ws://...:24678 connections in proxy/iFrame dev.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`export class ErrorOverlay {
  constructor() {}
  close() {}
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {}
  };
}
export function injectQuery(url) {
  return url;
}
const sheetsMap = new Map();
export function updateStyle(id, content) {
  if (typeof document === 'undefined') return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style && style.parentNode) {
    style.parentNode.removeChild(style);
    sheetsMap.delete(id);
  }
}
`);
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
}

startServer();
