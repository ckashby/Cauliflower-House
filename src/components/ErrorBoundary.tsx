import React from 'react';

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
    let displayMsg = error.message || 'An unexpected error occurred.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string; path?: string };
      if (parsed && parsed.error) {
        displayMsg = `Database permission or sync issue (${parsed.operationType || 'read'}): ${parsed.error}`;
      }
    } catch {
      // keep original message
    }
    return { hasError: true, message: displayMsg };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F5F1] text-[#1B211D] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-[#DDD9CE] rounded-xl p-8">
            <p className="text-xs font-mono text-[#556059] mb-2">Cauliflower House</p>
            <h1 className="font-display text-2xl font-semibold mb-3">
              Something interrupted your order session
            </h1>
            <p className="text-sm text-[#556059] leading-relaxed mb-6">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-medium bg-[#245C3B] text-white rounded-lg hover:bg-[#1B462D] transition-colors cursor-pointer"
            >
              Reload storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
