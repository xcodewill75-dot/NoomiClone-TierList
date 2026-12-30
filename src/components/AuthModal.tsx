import { useState } from 'react';
import { Eye, LogIn, X } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onGoogleLogin: () => Promise<void>;
  onContinueGuest: () => void;
}

export function AuthModal({
  open,
  onClose,
  onGoogleLogin,
  onContinueGuest,
}: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGoogle = async () => {
    setError(null);
    setLoading(true);
    try {
      await onGoogleLogin();
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось войти через Google.';
      if (msg.includes('popup-closed-by-user')) {
        setError('Окно входа было закрыто.');
      } else if (msg.includes('popup-blocked')) {
        setError('Браузер заблокировал всплывающее окно входа. Разрешите всплывающие окна для сайта.');
      } else if (msg.includes('unauthorized-domain')) {
        setError('Этот домен не добавлен в авторизованные домены Firebase Auth.');
      } else {
        setError('Ошибка входа через Google. Попробуйте ещё раз.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-red-900/60 bg-[#0d0d12] p-7 glow-red-md relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <h2 className="font-display text-xl font-bold text-white mb-2">
          Вход в NoomiClone
        </h2>
        <p className="text-sm text-zinc-400 leading-relaxed mb-6">
          Войдите через Google, чтобы сохранять аватарку, тег, никнейм и отправлять трюки на проверку админу. В режиме гостя изменения не сохраняются.
        </p>

        {error && (
          <div className="mb-4 rounded-lg border border-red-800/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="space-y-3">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogle}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-all hover:bg-red-500 disabled:opacity-60 glow-red-sm cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            {loading ? 'Выполняется вход...' : 'Войти через Google'}
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => {
              onContinueGuest();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-zinc-800 bg-zinc-900/70 px-5 py-3 text-sm font-medium text-zinc-200 transition-colors hover:border-zinc-600 hover:text-white cursor-pointer"
          >
            <Eye className="h-4 w-4 text-zinc-400" />
            Продолжить как гость (без сохранения)
          </button>
        </div>
      </div>
    </div>
  );
}
