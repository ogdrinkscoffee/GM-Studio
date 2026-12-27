import crypto from 'crypto';

export type ErrorCategory =
  | 'validation'
  | 'auth'
  | 'not_found'
  | 'conflict'
  | 'timeout'
  | 'rate_limit'
  | 'storage'
  | 'external'
  | 'internal';

export const PROMPT_BOUNDARY_TAGS = [
  'untrusted_user_input',
  'untrusted_game_data',
  'untrusted_context_data'
] as const;

export function generateTraceId(): string {
  return `trc_${crypto.randomUUID().replace(/-/g, '')}`;
}

export function sanitizeTraceIdHeader(raw: unknown): string {
  if (typeof raw !== 'string') return generateTraceId();
  const trimmed = raw.trim();
  if (/^[a-zA-Z0-9._-]{8,64}$/.test(trimmed)) return trimmed;
  return generateTraceId();
}

export function classifyProblemCategory(status: number, code?: string): {
  category: ErrorCategory;
  retryable: boolean;
} {
  if (code === 'MISSING_API_KEY') return { category: 'external', retryable: false };
  if (code === 'REQUEST_TIMEOUT' || status === 504) return { category: 'timeout', retryable: true };
  if (status === 429) return { category: 'rate_limit', retryable: true };
  if (status === 401 || status === 403) return { category: 'auth', retryable: false };
  if (status === 404) return { category: 'not_found', retryable: false };
  if (status === 409) return { category: 'conflict', retryable: false };
  if (status === 400 || status === 413 || status === 415 || status === 422) {
    return { category: 'validation', retryable: false };
  }
  if (status === 502 || status === 503) return { category: 'external', retryable: true };
  return { category: 'internal', retryable: false };
}

/**
 * Redacts common secret tokens and email addresses before transmitting user text
 * to external LLM endpoints (docs/SPEC.md §7.6).
 */
export function redactSensitiveText(input: string): string {
  return input
    .replace(/\u0000/g, '')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bsk-[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_API_KEY]')
    .replace(/\bgh[pousr]_[0-9A-Za-z]{20,}\b/g, '[REDACTED_TOKEN]')
    .replace(/\bBearer\s+[0-9A-Za-z._-]{16,}\b/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
}

/**
 * Escapes delimiter tags inside untrusted input so prompt-injection attempts
 * cannot break out of `<untrusted_*>` passive data blocks (docs/SPEC.md §7.4).
 */
export function neutralizeDelimiterTags(
  input: string,
  tags: readonly string[] = PROMPT_BOUNDARY_TAGS
): string {
  let out = input;
  for (const tag of tags) {
    const pattern = new RegExp(`</?\\s*${tag}\\s*>`, 'gi');
    out = out.replace(pattern, match => `[escaped:${match.replace(/[<>]/g, '')}]`);
  }
  return out;
}

export function wrapUntrustedField(
  tagName: (typeof PROMPT_BOUNDARY_TAGS)[number],
  rawValue: unknown,
  maxChars: number
): string {
  const str = typeof rawValue === 'string' || typeof rawValue === 'number'
    ? String(rawValue)
    : '';
  const redacted = redactSensitiveText(str).slice(0, maxChars).trim();
  const safe = neutralizeDelimiterTags(redacted);
  return `<${tagName}>\n${safe || 'N/A'}\n</${tagName}>`;
}

export function clampString(val: unknown, fallback: string, maxLen: number): string {
  if (typeof val !== 'string') return fallback;
  const cleaned = val.trim();
  return cleaned.length > 0 ? cleaned.slice(0, maxLen) : fallback;
}

export function clampStringArray(val: unknown, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(val)) return [];
  const out: string[] = [];
  for (const entry of val) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry.trim();
    if (!cleaned) continue;
    out.push(cleaned.slice(0, maxItemLen));
    if (out.length >= maxItems) break;
  }
  return out;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'operation'
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          const err = new Error(`${label} timed out after ${timeoutMs}ms`);
          err.name = 'TimeoutError';
          reject(err);
        }, timeoutMs);
      })
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
