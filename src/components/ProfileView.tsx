import { ChangeEvent, FormEvent, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  LogIn,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getSafeHref,
  getVideoPlatformLabel,
  stretchImageFileToSquareDataUrl,
  validateAvatarInput,
} from '../lib/avatar';
import { deletePendingTrick, fetchMyTricks, updateMyPlayerProfile } from '../lib/db';
import { getDisplayRoleLabel, getPlayerFrame } from '../lib/frames';
import { AuthState, GuestSession, LIMITS, Player, Trick } from '../types';
import { AvatarImg } from './AvatarImg';

interface ProfileViewProps {
  authState: AuthState;
  currentPlayer: Player | null;
  guestSession: GuestSession;
  onUpdateGuest: (next: GuestSession) => void;
  onOpenAuth: () => void;
  onProfileSaved: () => void;
}

export function ProfileView({
  authState,
  currentPlayer,
  guestSession,
  onUpdateGuest,
  onOpenAuth,
  onProfileSaved,
}: ProfileViewProps) {
  const isGoogle = authState.mode === 'google' && currentPlayer !== null;

  const [nickname, setNickname] = useState(
    isGoogle ? currentPlayer.nickname : guestSession.nickname,
  );
  const [tag, setTag] = useState(isGoogle ? currentPlayer.tag : guestSession.tag);
  const [avatarUrl, setAvatarUrl] = useState(
    isGoogle ? currentPlayer.avatarUrl : guestSession.avatarUrl,
  );
  const [avatarLinkDraft, setAvatarLinkDraft] = useState(
    (isGoogle ? currentPlayer.avatarUrl : guestSession.avatarUrl).startsWith('http')
      ? isGoogle
        ? currentPlayer.avatarUrl
        : guestSession.avatarUrl
      : '',
  );

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [myTricks, setMyTricks] = useState<Trick[]>([]);
  const [tricksLoading, setTricksLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastSyncedIdentityRef = useRef<string>('');

  useEffect(() => {
    const identityKey = isGoogle && currentPlayer ? `google:${currentPlayer.uid}` : 'guest';
    if (lastSyncedIdentityRef.current === identityKey) {
      return;
    }
    lastSyncedIdentityRef.current = identityKey;
    setError(null);
    setMessage(null);
    if (isGoogle && currentPlayer) {
      setNickname(currentPlayer.nickname);
      setTag(currentPlayer.tag);
      setAvatarUrl(currentPlayer.avatarUrl);
      setAvatarLinkDraft(
        currentPlayer.avatarUrl.startsWith('http') ? currentPlayer.avatarUrl : '',
      );
    } else {
      setNickname(guestSession.nickname);
      setTag(guestSession.tag);
      setAvatarUrl(guestSession.avatarUrl);
      setAvatarLinkDraft(
        guestSession.avatarUrl.startsWith('http') ? guestSession.avatarUrl : '',
      );
    }
  }, [isGoogle, currentPlayer, guestSession]);

  const loadMyTricks = async () => {
    if (!isGoogle || !currentPlayer) {
      setMyTricks([]);
      return;
    }
    setTricksLoading(true);
    try {
      const list = await fetchMyTricks(currentPlayer.uid);
      setMyTricks(list);
    } catch {
      setMyTricks([]);
    } finally {
      setTricksLoading(false);
    }
  };

  useEffect(() => {
    void loadMyTricks();
  }, [isGoogle, currentPlayer?.uid]);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setMessage(null);
    setUploading(true);
    try {
      const stretched = await stretchImageFileToSquareDataUrl(file);
      setAvatarUrl(stretched);
      setAvatarLinkDraft('');
      setMessage('Изображение растянуто до 1×1. Нажмите «Сохранить», чтобы применить.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки изображения.');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyAvatarLink = () => {
    setError(null);
    setMessage(null);
    const trimmed = avatarLinkDraft.trim();
    const err = validateAvatarInput(trimmed);
    if (err) {
      setError(err);
      return;
    }
    setAvatarUrl(trimmed);
    setMessage('Ссылка на аватарку применена к предпросмотру. Она растянется до 1×1.');
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    const cleanNick = nickname.trim();
    if (cleanNick.length < LIMITS.NICKNAME_MIN) {
      setError('Никнейм не может быть пустым.');
      return;
    }

    const avatarErr = validateAvatarInput(avatarUrl);
    if (avatarErr) {
      setError(avatarErr);
      return;
    }

    if (!isGoogle || !currentPlayer) {
      onUpdateGuest({
        nickname: cleanNick.slice(0, LIMITS.NICKNAME_MAX),
        tag: tag.trim().slice(0, LIMITS.TAG_MAX),
        avatarUrl,
      });
      setMessage('Предпросмотр обновлён (в гостевом режиме данные не сохраняются после выхода).');
      return;
    }

    setSaving(true);
    try {
      await updateMyPlayerProfile(currentPlayer.uid, {
        nickname: cleanNick,
        tag: tag.trim(),
        avatarUrl,
      });
      setMessage('Профиль сохранён!');
      onProfileSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить профиль.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePending = async (trickId: string) => {
    try {
      await deletePendingTrick(trickId);
      await loadMyTricks();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить заявку.');
    }
  };

  return (
    <section className="mx-auto max-w-4xl px-4 sm:px-6 py-10 sm:py-12 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-xs font-medium tracking-wider text-red-400 mb-2">
            {isGoogle ? 'Профиль Google' : 'Гостевой предпросмотр'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white glow-text-red">
            Настройка профиля
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            Настройте никнейм, свой тег и аватарку (она всегда растягивается до квадрата 1×1).
          </p>
        </div>

        {!isGoogle && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-500 transition-colors glow-red-sm whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" />
            Войти через Google
          </button>
        )}
      </div>

      {!isGoogle && (
        <div className="rounded-lg border border-amber-700/50 bg-amber-950/25 px-4 py-3 text-xs sm:text-sm text-amber-200/90">
          Вы сейчас в режиме гостя. Можете примерить ник, тег и аватарку 1×1, но без входа через Google изменения не сохранятся.
        </div>
      )}

      {/* Live Preview + Form */}
      <form
        onSubmit={handleSave}
        className="rounded-xl border border-zinc-800/90 bg-[#0d0d12] p-6 sm:p-8 space-y-6"
      >
        {/* Preview header */}
        <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-zinc-800/80">
          <AvatarImg
            src={avatarUrl}
            alt={nickname || 'Аватар'}
            className="w-28 h-28"
            roundedClassName="rounded-xl"
            frameClassName={getPlayerFrame(currentPlayer).className}
          />

          <div className="flex-1 text-center sm:text-left min-w-0">
            <div className="text-[11px] font-medium text-zinc-500 mb-1.5">
              Как вы выглядите в тирлисте
            </div>
            <div className="flex flex-wrap items-baseline justify-center sm:justify-start gap-x-6 gap-y-1">
              <span className="font-display text-xl sm:text-2xl font-bold text-white truncate max-w-full">
                {nickname.trim() || 'Игрок'}
              </span>
              {tag.trim() && (
                <span className="text-sm font-medium nc-accent-text truncate max-w-[180px]">
                  {tag.trim()}
                </span>
              )}
            </div>
            {isGoogle && currentPlayer && (
              <div className="mt-2.5 flex flex-wrap items-center justify-center sm:justify-start gap-3 text-xs text-zinc-400">
                <span>
                  Баллы:{' '}
                  <strong className="font-mono text-white tabular-nums">
                    {currentPlayer.points}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Трюков:{' '}
                  <strong className="font-mono text-white tabular-nums">
                    {currentPlayer.approvedCount}
                  </strong>
                </span>
                {getDisplayRoleLabel(currentPlayer.displayRole) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className={`font-semibold ${getPlayerFrame(currentPlayer).textColor}`}>
                      {getDisplayRoleLabel(currentPlayer.displayRole)}
                    </span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{getPlayerFrame(currentPlayer).label}</span>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div>
            <label
              htmlFor="profile-nick"
              className="block text-sm font-medium text-zinc-200 mb-2"
            >
              Никнейм
            </label>
            <input
              id="profile-nick"
              type="text"
              maxLength={LIMITS.NICKNAME_MAX}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Ваш ник"
              className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none transition-colors"
            />
          </div>

          <div>
            <label
              htmlFor="profile-tag"
              className="block text-sm font-medium text-zinc-200 mb-2"
            >
              Свой тег (необязательно)
            </label>
            <input
              id="profile-tag"
              type="text"
              maxLength={LIMITS.TAG_MAX}
              value={tag}
              onChange={(e) => setTag(e.target.value)}
              placeholder="Например: Freestyle"
              className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Avatar Controls */}
        <div className="space-y-3 pt-1">
          <div className="text-sm font-medium text-zinc-200">
            Аватарка (растягивается до 1×1)
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-100 hover:border-red-600 transition-colors cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-red-400" />
              {uploading ? 'Обработка...' : 'Загрузить с устройства'}
            </button>

            <button
              type="button"
              onClick={() => {
                setAvatarUrl('');
                setAvatarLinkDraft('');
                setMessage('Сброшено на стандартную аватарку. Нажмите «Сохранить».');
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-transparent px-4 py-2 text-xs font-medium text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Сбросить
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <input
              type="url"
              value={avatarLinkDraft}
              onChange={(e) => setAvatarLinkDraft(e.target.value)}
              placeholder="Или вставьте ссылку на картинку https://..."
              className="flex-1 rounded-lg border border-zinc-800 bg-[#07070a] px-4 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-red-600 focus:outline-none transition-colors"
            />
            <button
              type="button"
              onClick={handleApplyAvatarLink}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-red-600 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Применить ссылку
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {message && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-800/70 bg-emerald-950/35 px-4 py-2.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{message}</span>
          </div>
        )}

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60 transition-colors glow-red-sm cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving
              ? 'Сохранение...'
              : isGoogle
              ? 'Сохранить профиль'
              : 'Обновить предпросмотр'}
          </button>
        </div>
      </form>

      {/* My submitted tricks */}
      {isGoogle && (
        <div>
          <h2 className="font-display text-xl font-bold text-white mb-4">
            Мои отправленные трюки
          </h2>

          {tricksLoading ? (
            <div className="h-24 rounded-xl bg-[#0d0d12] border border-zinc-800 animate-pulse" />
          ) : myTricks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-[#0d0d12] px-6 py-10 text-center text-sm text-zinc-500">
              Вы ещё не отправляли трюки на проверку.
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#0d0d12] divide-y divide-zinc-800/70">
              {myTricks.map((trick) => {
                const href = getSafeHref(trick.videoUrl);
                const statusLabel =
                  trick.status === 'approved'
                    ? 'Одобрено'
                    : trick.status === 'rejected'
                    ? 'Отклонено'
                    : 'На проверке';
                const statusClass =
                  trick.status === 'approved'
                    ? 'text-emerald-400'
                    : trick.status === 'rejected'
                    ? 'text-red-400'
                    : 'text-amber-300';

                return (
                  <div
                    key={trick.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">
                        {trick.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className={`font-medium ${statusClass}`}>{statusLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getVideoPlatformLabel(trick.videoUrl)}</span>
                        {trick.status === 'approved' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-zinc-200 tabular-nums">
                              +{trick.points} баллов
                            </span>
                          </>
                        )}
                      </div>
                      {trick.adminNote && (
                        <p className="mt-1.5 text-xs text-zinc-400">
                          Комментарий админа: {trick.adminNote}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-red-600 hover:text-white transition-colors"
                        >
                          Видео
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                      {trick.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => handleDeletePending(trick.id)}
                          aria-label="Удалить заявку"
                          className="rounded-md border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-700 hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
