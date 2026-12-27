import React from 'react';
import { AlertTriangle, Check, Copy, RefreshCw } from 'lucide-react';
import { scrubStackTrace } from '../utils/problemDetails';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  traceId: string;
  copied: boolean;
}

function createLocalTraceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `trc_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `trc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  private copyTimer: number | null = null;

  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', traceId: '', copied: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const safeMsg =
      scrubStackTrace(error?.message || '') || 'An unexpected rendering error occurred.';
    return {
      hasError: true,
      message: safeMsg,
      traceId: createLocalTraceId(),
      copied: false
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Grandmaster Studio boundary caught error:', error, info);
  }

  componentWillUnmount() {
    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
  }

  private handleCopyTraceId = async () => {
    try {
      if (!navigator.clipboard?.writeText) return;
      await navigator.clipboard.writeText(this.state.traceId);
      this.setState({ copied: true });
      if (this.copyTimer !== null) window.clearTimeout(this.copyTimer);
      this.copyTimer = window.setTimeout(() => {
        this.setState({ copied: false });
      }, 2000);
    } catch (err) {
      console.warn('Could not copy trace ID:', err);
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          aria-live="assertive"
          className="min-h-screen flex items-center justify-center p-6"
          style={{
            backgroundColor: 'var(--bg-canvas, #161512)',
            color: 'var(--fg-primary, #E6E4DF)'
          }}
        >
          <div
            className="max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface, #201F1C)',
              borderColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))'
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="p-2.5 rounded-xl border shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface-raised, #262522)',
                  borderColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))',
                  color: 'var(--accent-primary, #4E78C9)'
                }}
              >
                <AlertTriangle className="w-6 h-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="text-base font-bold">Studio View Interrupted</h1>
                <p className="text-xs" style={{ color: 'var(--fg-secondary, #9E9B93)' }}>
                  A component failed to render cleanly. Your saved matches and settings remain intact.
                </p>
              </div>
            </div>
            <div
              className="p-3 rounded-lg border text-xs break-words"
              style={{
                backgroundColor: 'var(--bg-surface-raised, #262522)',
                borderColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))',
                color: 'var(--status-danger-fg, #fda4af)'
              }}
            >
              {this.state.message}
            </div>
            <div
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[11px]"
              style={{
                backgroundColor: 'var(--bg-surface-raised, #262522)',
                borderColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))',
                color: 'var(--fg-secondary, #9E9B93)'
              }}
            >
              <span className="truncate font-mono tabular-nums">
                Trace ID: {this.state.traceId}
              </span>
              <button
                type="button"
                onClick={() => void this.handleCopyTraceId()}
                aria-label="Copy Trace ID"
                className="inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium shrink-0 cursor-pointer hover:opacity-90 transition whitespace-nowrap"
                style={{
                  borderColor: 'var(--border-control, rgba(255,255,255,0.22))',
                  color: 'var(--fg-primary, #E6E4DF)'
                }}
              >
                {this.state.copied ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" aria-hidden="true" />
                    <span>Copy ID</span>
                  </>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--accent-primary, #4E78C9)',
                  color: 'var(--fg-on-accent, #FFFFFF)'
                }}
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>Reload Studio</span>
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '', traceId: '', copied: false })}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border hover:opacity-85 transition cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--bg-surface-raised, #262522)',
                  borderColor: 'var(--border-subtle, rgba(255, 255, 255, 0.1))',
                  color: 'var(--fg-primary, #E6E4DF)'
                }}
              >
                Retry Render
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

