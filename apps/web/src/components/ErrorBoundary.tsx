import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering error occurred.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Grandmaster Studio boundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{
            backgroundColor: 'var(--gm-bg, #161512)',
            color: 'var(--gm-text, #E6E4DF)'
          }}
        >
          <div
            className="max-w-md w-full rounded-2xl border p-6 space-y-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--gm-card, #201F1C)',
              borderColor: 'var(--gm-border, rgba(255, 255, 255, 0.1))'
            }}
          >
            <div className="flex items-center gap-3">
              <div
                className="p-2.5 rounded-xl border"
                style={{
                  backgroundColor: 'var(--gm-card-2, #262522)',
                  borderColor: 'var(--gm-border, rgba(255, 255, 255, 0.1))',
                  color: 'var(--gm-accent, #4E78C9)'
                }}
              >
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-base font-bold">Studio View Interrupted</h1>
                <p className="text-xs" style={{ color: 'var(--gm-text-2, #9E9B93)' }}>
                  A component failed to render cleanly. Your saved matches and settings remain intact.
                </p>
              </div>
            </div>
            <div
              className="p-3 rounded-lg border text-xs font-mono break-words"
              style={{
                backgroundColor: 'var(--gm-card-2, #262522)',
                borderColor: 'var(--gm-border, rgba(255, 255, 255, 0.1))',
                color: '#fda4af'
              }}
            >
              {this.state.message}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold hover:opacity-90 transition cursor-pointer"
                style={{
                  backgroundColor: 'var(--gm-accent, #4E78C9)',
                  color: 'var(--gm-accent-text, #FFFFFF)'
                }}
              >
                <RefreshCw className="w-4 h-4" />
                <span>Reload Studio</span>
              </button>
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2.5 rounded-xl text-xs font-semibold border hover:opacity-85 transition cursor-pointer"
                style={{
                  backgroundColor: 'var(--gm-card-2, #262522)',
                  borderColor: 'var(--gm-border, rgba(255, 255, 255, 0.1))',
                  color: 'var(--gm-text, #E6E4DF)'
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
