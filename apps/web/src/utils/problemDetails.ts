export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
  code?: string;
  error?: string;
  message?: string;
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
 * Reads an HTTP error response (supporting RFC 9457 problem+json and JSON fallback)
 * without throwing on empty/non-JSON bodies.
 */
export async function readErrorFromResponse(res: Response, fallback: string): Promise<string> {
  try {
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('json')) {
      const payload = (await res.json()) as unknown;
      return extractProblemMessage(payload, fallback);
    }
    const text = await res.text();
    if (text.trim().startsWith('{')) {
      const parsed = JSON.parse(text) as unknown;
      return extractProblemMessage(parsed, fallback);
    }
  } catch {
    // ignore malformed error body and use fallback
  }
  return fallback;
}
