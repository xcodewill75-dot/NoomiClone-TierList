import { FormEvent, useState } from 'react';
import { CheckCircle2, Link2, LogIn, Send } from 'lucide-react';
import { validateVideoUrl } from '../lib/avatar';
import { submitTrick } from '../lib/db';
import { AuthState, LIMITS, Player } from '../types';

interface SubmitTrickViewProps {
  authState: AuthState;
  currentPlayer: Player | null;
  onOpenAuth: () => void;
  onSubmitted: () => void;
}

export function SubmitTrickView({
  authState,
  currentPlayer,
  onOpenAuth,
  onSubmitted,
}: SubmitTrickViewProps) {
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const isGoogle = authState.mode === 'google' && currentPlayer !== null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);

    if (!isGoogle || !currentPlayer) {
      onOpenAuth();
      return;
    }

    const cleanTitle = title.trim();
    if (cleanTitle.length < LIMITS.TRICK_TITLE_MIN) {
      setError('Введите название трюка (минимум 2 символа).');
      return;
    }
    if (cleanTitle.length > LIMITS.TRICK_TITLE_MAX) {
      setError(`Название слишком длинное (максимум ${LIMITS.TRICK_TITLE_MAX} символов).`);
      return;
    }

    const urlErr = validateVideoUrl(videoUrl);
    if (urlErr) {
      setError(urlErr);
      return;
    }

    setSubmitting(true);
    try {
      await submitTrick(currentPlayer, cleanTitle, videoUrl.trim());
      setTitle('');
      setVideoUrl('');
      setSuccess(true);
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить трюк.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mx-auto max-w-2xl px-4 sm:px-6 py-12 sm:py-16">
      <div className="mb-8">
        <p className="text-xs font-medium tracking-wider text-red-400 mb-2">
          Заявка на проверку
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white glow-text-red">
          Добавить свой трюк
        </h1>
        <p className="mt-2.5 text-sm text-zinc-400 leading-relaxed">
          Укажите название трюка и ссылку на ролик (YouTube, TikTok, Medal, Streamable, VK Видео или Google Диск). После отправки заявка попадёт к админу — он проверит видео и начислит баллы.
        </p>
      </div>

      {!isGoogle ? (
        <div className="rounded-xl border border-red-900/60 bg-[#0e0e13] p-8 text-center glow-red-md">
          <h2 className="font-display text-lg font-semibold text-white mb-2">
            Нужен вход через Google
          </h2>
          <p className="text-sm text-zinc-400 max-w-md mx-auto mb-6 leading-relaxed">
            {authState.mode === 'guest'
              ? 'В гостевом режиме нельзя отправлять трюки, потому что данные не сохраняются. Войдите через Google, чтобы ваши трюки и баллы сохранялись в рейтинге.'
              : 'Войдите через Google, чтобы отправлять трюки на проверку админу и копить баллы в тирлисте.'}
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors glow-red-sm cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            Войти через Google
          </button>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-zinc-800/90 bg-[#0d0d12] p-6 sm:p-8 space-y-5 glow-red-sm"
        >
          <div>
            <label
              htmlFor="trick-title"
              className="block text-sm font-medium text-zinc-200 mb-2"
            >
              Название трюка
            </label>
            <input
              id="trick-title"
              type="text"
              maxLength={LIMITS.TRICK_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: Triple Cork 1440 Backflip"
              className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none transition-colors"
            />
            <div className="mt-1.5 text-right font-mono text-[11px] text-zinc-500 tabular-nums">
              {title.length}/{LIMITS.TRICK_TITLE_MAX}
            </div>
          </div>

          <div>
            <label
              htmlFor="trick-url"
              className="block text-sm font-medium text-zinc-200 mb-2"
            >
              Ссылка на ролик
            </label>
            <div className="relative">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
              <input
                id="trick-url"
                type="url"
                maxLength={LIMITS.VIDEO_URL_MAX}
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="https://youtube.com/watch?v=..."
                className="w-full rounded-lg border border-zinc-800 bg-[#07070a] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none transition-colors"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-4 py-3 text-xs text-red-300">
              {error}
            </div>
          )}

          {success && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-800/70 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Трюк успешно отправлен админу на проверку! Отслеживать статус можно во вкладке «Профиль».
              </span>
            </div>
          )}

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <span className="text-xs text-zinc-500">
              Отправляется от игрока{' '}
              <span className="text-zinc-200 font-medium">{currentPlayer.nickname}</span>
            </span>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60 transition-colors glow-red-sm cursor-pointer"
            >
              <Send className="h-4 w-4" />
              {submitting ? 'Отправка...' : 'Отправить на проверку'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
