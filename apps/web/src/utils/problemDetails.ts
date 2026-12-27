export interface ProblemDetails {
  schemaVersion?: number;
  traceId?: string;
  type?: string;
  title?: string;
  status?: number;
  category?: string;
  retryable?: boolean;
  detail?: string;
  instance?: string;
  code?: string;
  error?: string;
  message?: string;
  currentVersion?: number;
  expectedVersion?: number;
  remoteUpdatedAt?: number;
  retryAfterSec?: number;
}

export interface ParsedApiError {
  message: string;
  status: number;
  code: string | null;
  category: string;
  retryable: boolean;
  traceId: string | null;
  retryAfterSec: number | null;
  etag: string | null;
  remoteUpdatedAt: number | null;
  currentVersion: number | null;
}

const STACK_TRACE_PATTERNS = [
  /\bat\s+[^\n]+\([^)]+:\d+:\d+\)/gi,
  /\bat\s+[^\n]+:\d+:\d+/gi,
  /file:\/\/\/[^\s)]+/gi,
  /\/app\/[^\s)]+/gi
];

/**
 * Removes stack frames and internal filesystem paths from user-facing messages
 * so raw technical traces never appear in UI banners or toasts.
 */
export function scrubStackTrace(input: string, maxLength = 260): string {
  let clean = String(input || '').trim();
  for (const pattern of STACK_TRACE_PATTERNS) {
    clean = clean.replace(pattern, '');
  }
  clean = clean
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line.length > 0 && !line.startsWith('at '))
    .join(' ')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!clean) return '';
  if (clean.length > maxLength) {
    return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
  }
  return clean;
}

function inferCategoryFromStatus(status: number): { category: string; retryable: boolean } {
  if (status === 401 || status === 403) return { category: 'auth', retryable: false };
  if (status === 404) return { category: 'not_found', retryable: false };
  if (status === 409) return { category: 'conflict', retryable: false };
  if (status === 429) return { category: 'rate_limit', retryable: true };
  if (status === 504) return { category: 'timeout', retryable: true };
  if (status >= 502 && status <= 503) return { category: 'external', retryable: true };
  if (status >= 400 && status < 500) return { category: 'validation', retryable: false };
  return { category: 'internal', retryable: false };
}

/**
 * Extracts a safe, user-readable error message from RFC 9457
 * `application/problem+json` payloads or legacy `{ error }` responses.
 */
export function extractProblemMessage(payload: unknown, fallback: string): string {
  if (!payload || typeof payload !== 'object') {
    return fallback;
  }
  const p = payload as ProblemDetails;
  const candidate = p.detail || p.error || p.message || p.title;
  if (typeof candidate !== 'string' || !candidate.trim()) {
    return fallback;
  }
  const safe = scrubStackTrace(candidate);
  return safe || fallback;
}

/**
 * Reads structured RFC 9457 error metadata (including X-Trace-Id, retryable, category, ETag)
 * from an HTTP error response without throwing on malformed bodies.
 */
export async function parseProblemResponse(
  res: Response,
  fallback: string
): Promise<ParsedApiError> {
  const headerTrace = res.headers.get('x-trace-id')?.trim() || null;
  const headerEtag = res.headers.get('etag')?.trim() || null;
  const headerRetryAfterRaw = res.headers.get('retry-after');
  const headerRetryAfter =
    headerRetryAfterRaw && /^\d+$/.test(headerRetryAfterRaw.trim())
      ? Number.parseInt(headerRetryAfterRaw.trim(), 10)
      : null;

  const fallbackMeta = inferCategoryFromStatus(res.status);
  let payload: ProblemDetails | null = null;
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('json')) {
      payload = (await res.json()) as ProblemDetails;
    } else {
      const text = await res.text();
      if (text.trim().startsWith('{')) {
        payload = JSON.parse(text) as ProblemDetails;
      }
    }
  } catch {
    payload = null;
  }

  return {
    message: payload ? extractProblemMessage(payload, fallback) : fallback,
    status: res.status,
    code: typeof payload?.code === 'string' ? payload.code : null,
    category: typeof payload?.category === 'string' ? payload.category : fallbackMeta.category,
    retryable:
      typeof payload?.retryable === 'boolean' ? payload.retryable : fallbackMeta.retryable,
    traceId:
      (typeof payload?.traceId === 'string' && payload.traceId.trim()) || headerTrace || null,
    retryAfterSec:
      typeof payload?.retryAfterSec === 'number' ? payload.retryAfterSec : headerRetryAfter,
    etag: headerEtag,
    remoteUpdatedAt:
      typeof payload?.remoteUpdatedAt === 'number' ? payload.remoteUpdatedAt : null,
    currentVersion:
      typeof payload?.currentVersion === 'number' ? payload.currentVersion : null
  };
}

/**
 * Typed error carrying RFC 9457 metadata for UI recovery & conflict handling.
 */
export class ApiProblemError extends Error {
  readonly problem: ParsedApiError;

  constructor(problem: ParsedApiError) {
    super(problem.traceId ? `${problem.message} (Trace ID: ${problem.traceId})` : problem.message);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

/**
 * Reads an HTTP error response (supporting RFC 9457 problem+json and JSON fallback)
 * without throwing on empty/non-JSON bodies.
 */
export async function readErrorFromResponse(res: Response, fallback: string): Promise<string> {
  const parsed = await parseProblemResponse(res, fallback);
  return parsed.message;
}

