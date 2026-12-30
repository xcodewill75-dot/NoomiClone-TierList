import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  ExternalLink,
  LogIn,
  Swords,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { getSafeHref, getVideoPlatformLabel, validateVideoUrl } from '../lib/avatar';
import {
  createBattle,
  deleteBattle,
  respondToBattle,
  submitBattleEntry,
  subscribeBattles,
} from '../lib/db';
import { getPlayerFrame } from '../lib/frames';
import { AuthState, Battle, LIMITS, Player } from '../types';
import { AvatarImg } from './AvatarImg';

interface BattlesViewProps {
  authState: AuthState;
  currentPlayer: Player | null;
  players: Player[];
  onOpenAuth: () => void;
}

const STATUS_META: Record<Battle['status'], { label: string; color: string }> = {
  invited: { label: 'Ожидает принятия', color: 'text-amber-300' },
  accepted: { label: 'Идёт приём видео', color: 'text-sky-300' },
  ready: { label: 'Ждёт решения админа', color: 'text-pink-300' },
  completed: { label: 'Завершён', color: 'text-emerald-400' },
  declined: { label: 'Отклонён', color: 'text-zinc-500' },
};

export function BattlesView({
  authState,
  currentPlayer,
  players,
  onOpenAuth,
}: BattlesViewProps) {
  const [battles, setBattles] = useState<Battle[]>([]);
  const [loading, setLoading] = useState(true);
  const [opponentUid, setOpponentUid] = useState('');
  const [battleTitle, setBattleTitle] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-battle video submission drafts
  const [trickDrafts, setTrickDrafts] = useState<Record<string, string>>({});
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});

  const isGoogle = authState.mode === 'google' && currentPlayer !== null;

  useEffect(() => {
    const unsub = subscribeBattles(
      (list) => {
        setBattles(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      },
    );
    return unsub;
  }, []);

  const playerMap = useMemo(() => {
    const m = new Map<string, Player>();
    for (const p of players) m.set(p.uid, p);
    return m;
  }, [players]);

  const opponents = useMemo(
    () => players.filter((p) => p.uid !== currentPlayer?.uid),
    [players, currentPlayer?.uid],
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!isGoogle || !currentPlayer) {
      onOpenAuth();
      return;
    }
    const opponent = opponents.find((p) => p.uid === opponentUid);
    if (!opponent) {
      setError('Выберите соперника из списка.');
      return;
    }
    const cleanTitle = battleTitle.trim();
    if (cleanTitle.length < LIMITS.BATTLE_TITLE_MIN) {
      setError('Введите название или условие батла (минимум 2 символа).');
      return;
    }

    setCreating(true);
    try {
      await createBattle(currentPlayer, opponent, cleanTitle);
      setBattleTitle('');
      setOpponentUid('');
      setNotice(`Вызов на батл отправлен игроку ${opponent.nickname}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать батл.');
    } finally {
      setCreating(false);
    }
  };

  const handleRespond = async (battle: Battle, accept: boolean) => {
    setError(null);
    setNotice(null);
    setBusyId(battle.id);
    try {
      await respondToBattle(battle.id, accept);
      setNotice(accept ? 'Батл принят! Загрузите свой ролик ниже.' : 'Вызов отклонён.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка ответа на батл.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSubmitVideo = async (battle: Battle) => {
    if (!currentPlayer) return;
    setError(null);
    setNotice(null);
    const trickTitle = (trickDrafts[battle.id] ?? '').trim();
    const videoUrl = (urlDrafts[battle.id] ?? '').trim();
    if (trickTitle.length < 2) {
      setError('Укажите название вашего трюка для батла.');
      return;
    }
    const urlErr = validateVideoUrl(videoUrl);
    if (urlErr) {
      setError(urlErr);
      return;
    }

    setBusyId(battle.id);
    try {
      await submitBattleEntry(battle, currentPlayer.uid, trickTitle, videoUrl);
      setNotice('Ваше видео отправлено в батл!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить видео.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelInvite = async (battleId: string) => {
    setBusyId(battleId);
    try {
      await deleteBattle(battleId);
      setNotice('Вызов отменён.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отменить вызов.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12 space-y-10">
      <div>
        <p className="text-xs font-medium tracking-wider nc-accent-text mb-2">
          Дуэли 1 на 1
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white glow-text-red">
          Батлы игроков
        </h1>
        <p className="mt-2 text-sm text-zinc-400 max-w-2xl">
          Вызовите другого игрока на батл. После принятия оба скидывают свои видео трюков, а админ выбирает победителя и назначает ему баллы.
        </p>
      </div>

      {/* Create battle form */}
      {isGoogle ? (
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-zinc-800/90 nc-card p-6 space-y-4 glow-red-sm"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Swords className="h-4 w-4 nc-accent-text" />
            <span>Бросить вызов на батл</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-4">
              <label className="block text-xs text-zinc-400 mb-1.5">Соперник</label>
              <select
                value={opponentUid}
                onChange={(e) => setOpponentUid(e.target.value)}
                className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2.5 text-sm text-white focus:border-red-500 focus:outline-none"
              >
                <option value="">Выберите игрока...</option>
                {opponents.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    {p.nickname} {p.tag ? `(${p.tag})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs text-zinc-400 mb-1.5">
                Название / условие батла
              </label>
              <input
                type="text"
                maxLength={LIMITS.BATTLE_TITLE_MAX}
                value={battleTitle}
                onChange={(e) => setBattleTitle(e.target.value)}
                placeholder="Например: Лучший двойной бэкфлип"
                className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
              />
            </div>

            <div className="sm:col-span-3 flex items-end">
              <button
                type="submit"
                disabled={creating || opponents.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg nc-accent-bg px-4 py-2.5 text-sm font-semibold transition-all disabled:opacity-50 glow-red-sm cursor-pointer whitespace-nowrap"
              >
                <Swords className="h-4 w-4" />
                {creating ? 'Отправка...' : 'Кинуть батл'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="rounded-xl border nc-accent-border nc-card p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="text-sm text-zinc-300">
            Войдите через Google, чтобы бросать вызовы на батл и отправлять свои видео.
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 rounded-lg nc-accent-bg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogIn className="h-3.5 w-3.5" />
            Войти через Google
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-4 py-3 text-xs text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-lg border border-emerald-800/70 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-300">
          {notice}
        </div>
      )}

      {/* Battles list */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-32 rounded-xl border border-zinc-800 nc-card animate-pulse" />
          ))}
        </div>
      ) : battles.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 nc-card px-6 py-14 text-center text-sm text-zinc-400">
          Батлов пока нет — бросьте первый вызов игроку выше!
        </div>
      ) : (
        <div className="space-y-4">
          {battles.map((battle) => {
            const p1 = playerMap.get(battle.player1Id);
            const p2 = playerMap.get(battle.player2Id);
            const meta = STATUS_META[battle.status];
            const isP1 = currentPlayer?.uid === battle.player1Id;
            const isP2 = currentPlayer?.uid === battle.player2Id;
            const canSubmit =
              (battle.status === 'accepted' || battle.status === 'ready') && (isP1 || isP2);
            const mySubmitted = isP1
              ? Boolean(battle.player1VideoUrl)
              : isP2
              ? Boolean(battle.player2VideoUrl)
              : false;
            const p1Href = getSafeHref(battle.player1VideoUrl);
            const p2Href = getSafeHref(battle.player2VideoUrl);
            const busy = busyId === battle.id;

            return (
              <div
                key={battle.id}
                className="rounded-xl border border-zinc-800/90 nc-card p-5 sm:p-6 space-y-5"
              >
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/70 pb-3.5">
                  <div className="min-w-0">
                    <div className="font-display text-base sm:text-lg font-bold text-white break-words">
                      {battle.title}
                    </div>
                    <div className={`text-xs font-medium mt-0.5 ${meta.color}`}>
                      {meta.label}
                      {battle.status === 'completed' && battle.awardedPoints > 0 && (
                        <span className="text-zinc-300 ml-2 font-mono tabular-nums">
                          · +{battle.awardedPoints} баллов победителю
                        </span>
                      )}
                    </div>
                  </div>

                  {battle.status === 'invited' && isP1 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleCancelInvite(battle.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400 hover:border-red-700 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Отменить
                    </button>
                  )}
                </div>

                {/* Versus row */}
                <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
                  {/* Player 1 */}
                  <div
                    className={`md:col-span-5 rounded-xl border p-4 flex items-center justify-between gap-3 ${
                      battle.winnerId === battle.player1Id
                        ? 'border-amber-400/65 bg-amber-950/20'
                        : 'border-zinc-800/80 bg-black/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarImg
                        src={p1?.avatarUrl}
                        alt={battle.player1Name}
                        className="w-12 h-12"
                        roundedClassName="rounded-lg"
                        frameClassName={getPlayerFrame(p1).className}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white truncate">
                            {p1?.nickname || battle.player1Name}
                          </span>
                          {battle.winnerId === battle.player1Id && (
                            <Crown className="h-4 w-4 text-amber-300 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-zinc-400 truncate mt-0.5">
                          {battle.player1Trick || (p1Href ? 'Видео загружено' : 'Видео ещё не отправлено')}
                        </div>
                      </div>
                    </div>

                    {p1Href && (
                      <a
                        href={p1Href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:text-white whitespace-nowrap shrink-0"
                      >
                        {getVideoPlatformLabel(battle.player1VideoUrl)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div className="md:col-span-1 text-center font-display text-xs font-bold nc-accent-text">
                    VS
                  </div>

                  {/* Player 2 */}
                  <div
                    className={`md:col-span-5 rounded-xl border p-4 flex items-center justify-between gap-3 ${
                      battle.winnerId === battle.player2Id
                        ? 'border-amber-400/65 bg-amber-950/20'
                        : 'border-zinc-800/80 bg-black/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarImg
                        src={p2?.avatarUrl}
                        alt={battle.player2Name}
                        className="w-12 h-12"
                        roundedClassName="rounded-lg"
                        frameClassName={getPlayerFrame(p2).className}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-bold text-white truncate">
                            {p2?.nickname || battle.player2Name}
                          </span>
                          {battle.winnerId === battle.player2Id && (
                            <Crown className="h-4 w-4 text-amber-300 shrink-0" />
                          )}
                        </div>
                        <div className="text-xs text-zinc-400 truncate mt-0.5">
                          {battle.player2Trick || (p2Href ? 'Видео загружено' : 'Видео ещё не отправлено')}
                        </div>
                      </div>
                    </div>

                    {p2Href && (
                      <a
                        href={p2Href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 hover:text-white whitespace-nowrap shrink-0"
                      >
                        {getVideoPlatformLabel(battle.player2VideoUrl)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Invite response controls for Player 2 */}
                {battle.status === 'invited' && isP2 && (
                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRespond(battle, false)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Отклонить
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRespond(battle, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg nc-accent-bg px-5 py-2 text-xs font-semibold glow-red-sm cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Принять батл
                    </button>
                  </div>
                )}

                {/* Video submission controls for participants */}
                {canSubmit && (
                  <div className="rounded-lg border border-zinc-800/80 bg-black/30 p-4 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                      <Video className="h-4 w-4 nc-accent-text" />
                      <span>
                        {mySubmitted
                          ? 'Вы уже отправили видео (можно обновить ссылку)'
                          : 'Отправьте ваш трюк для батла'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        maxLength={LIMITS.TRICK_TITLE_MAX}
                        value={trickDrafts[battle.id] ?? ''}
                        onChange={(e) =>
                          setTrickDrafts((prev) => ({ ...prev, [battle.id]: e.target.value }))
                        }
                        placeholder="Название трюка"
                        className="sm:col-span-4 rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                      />
                      <input
                        type="url"
                        maxLength={LIMITS.VIDEO_URL_MAX}
                        value={urlDrafts[battle.id] ?? ''}
                        onChange={(e) =>
                          setUrlDrafts((prev) => ({ ...prev, [battle.id]: e.target.value }))
                        }
                        placeholder="Ссылка на видео https://..."
                        className="sm:col-span-5 rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-red-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSubmitVideo(battle)}
                        className="sm:col-span-3 rounded-lg nc-accent-bg px-4 py-2 text-xs font-semibold disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        {mySubmitted ? 'Обновить видео' : 'Отправить видео'}
                      </button>
                    </div>
                  </div>
                )}

                {battle.adminNote && (
                  <p className="text-xs text-zinc-400">
                    Комментарий админа: {battle.adminNote}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
