import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Произошла непредвиденная ошибка.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed?.error) {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          readable = 'Недостаточно прав доступа для выполнения операции. Попробуйте войти через Google.';
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // Not JSON error payload
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('UI ErrorBoundary caught:', error, info);
  }

  handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#070709] px-6 py-12">
          <div className="max-w-md w-full rounded-xl bg-[#101014] border border-red-900/60 p-8 text-center glow-red-md">
            <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-lg bg-red-950/70 text-red-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-lg font-semibold text-white mb-2">
              Ошибка приложения
            </h1>
            <p className="text-sm text-zinc-400 mb-6 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Перезагрузить
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
