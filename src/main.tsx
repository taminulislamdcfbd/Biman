import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorState> {
  public state: ErrorState = { hasError: false, message: '' };

  public static getDerivedStateFromError(error: Error): ErrorState {
    return { hasError: true, message: error?.message || 'Unexpected error' };
  }

  public componentDidCatch(error: Error): void {
    console.error('BFS ErrorBoundary caught:', error);
  }

  public render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div
          className="fixed inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-100"
          style={{ background: 'linear-gradient(180deg, #0d1d2e 0%, #14322d 100%)' }}
        >
          <h1 className="font-display text-3xl font-bold text-white">Bangladesh Flight Simulator</h1>
          <p className="mt-2 max-w-sm text-sm text-slate-300">
            অ্যাপটি রিলোড করতে নিচের বাটনে চাপ দিন।
          </p>
          <p className="mt-1 max-w-sm text-[11px] text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 rounded-lg bg-[#0a7a58] px-6 py-2.5 text-sm font-semibold text-white active:scale-95"
          >
            আবার চালু করুন
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
