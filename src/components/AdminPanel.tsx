import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Copy,
  Crown,
  ExternalLink,
  KeyRound,
  Plus,
  Shield,
  ShieldAlert,
  ShieldOff,
  Trash2,
  UserCheck,
  UserMinus,
  X,
} from 'lucide-react';
import { getSafeHref, getVideoPlatformLabel } from '../lib/avatar';
import {
  approveKeyRequestOwner,
  approveTrickAdmin,
  createManualRainbowKeyOwner,
  deleteBattle,
  deleteRainbowKeyOwner,
  deleteTrickAdmin,
  fetchAdminsList,
  fetchAllKeyRequestsOwner,
  fetchAllRainbowKeysOwner,
  fetchAllTricksAdmin,
  fetchBansList,
  fetchOwnerUidAdmin,
  judgeBattleAdmin,
  kickPlayerAdmin,
  rejectKeyRequestOwner,
  rejectTrickAdmin,
  setPlayerAdminRole,
  subscribeBattles,
  unbanPlayerAdmin,
  updatePlayerAdmin,
} from '../lib/db';
import { getDisplayRoleLabel, getPlayerFrame } from '../lib/frames';
import {
  AdminRecord,
  AuthState,
  BanRecord,
  Battle,
  KeyRequest,
  LIMITS,
  Player,
  RainbowKey,
  Trick,
} from '../types';
import { AvatarImg } from './AvatarImg';

interface AdminPanelProps {
  authState: AuthState;
  players: Player[];
  onRefreshBadge: () => void;
}

type AdminSubTab = 'queue' | 'battles' | 'tricks' | 'players' | 'keys';

export function AdminPanel({ authState, players, onRefreshBadge }: AdminPanelProps) {
  const [subTab, setSubTab] = useState<AdminSubTab>('queue');
  const [tricks, setTricks] = useState<Trick[]>([]);
  const [battles, setBattles] = useState<Battle[]>([]);
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [bans, setBans] = useState<BanRecord[]>([]);
  const [keyRequests, setKeyRequests] = useState<KeyRequest[]>([]);
  const [rainbowKeys, setRainbowKeys] = useState<RainbowKey[]>([]);
  const [ownerUid, setOwnerUid] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Per-trick review inputs
  const [pointsMap, setPointsMap] = useState<Record<string, string>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [hardestMap, setHardestMap] = useState<Record<string, boolean>>({});

  // Per-battle judge inputs
  const [battlePtsMap, setBattlePtsMap] = useState<Record<string, string>>({});
  const [battleNoteMap, setBattleNoteMap] = useState<Record<string, string>>({});

  // Manual player score editing
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPoints, setEditPoints] = useState('');
  const [editHardest, setEditHardest] = useState('');
  const [editHardestPts, setEditHardestPts] = useState('');

  // Kick/Ban confirmation state
  const [kickingPlayerId, setKickingPlayerId] = useState<string | null>(null);
  const [kickReason, setKickReason] = useState('');

  // Manual key creation target
  const [manualKeyTarget, setManualKeyTarget] = useState('');

  const adminRoleMap = useMemo(() => {
    const map = new Map<string, 'admin' | 'junior'>();
    for (const a of admins) {
      map.set(a.uid, a.role === 'junior' ? 'junior' : 'admin');
    }
    return map;
  }, [admins]);

  useEffect(() => {
    if (!authState.isAdmin) return;
    const unsub = subscribeBattles((list) => setBattles(list));
    return unsub;
  }, [authState.isAdmin]);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [allTricks, adminRecords] = await Promise.all([
        fetchAllTricksAdmin(),
        fetchAdminsList(),
      ]);
      setTricks(allTricks);
      setAdmins(adminRecords);

      if (authState.isFullAdmin) {
        const [banRecords, resolvedOwnerUid] = await Promise.all([
          fetchBansList(),
          fetchOwnerUidAdmin(),
        ]);
        setBans(banRecords);
        setOwnerUid(resolvedOwnerUid);
      }

      if (authState.isOwner) {
        const [reqs, keys] = await Promise.all([
          fetchAllKeyRequestsOwner(),
          fetchAllRainbowKeysOwner(),
        ]);
        setKeyRequests(reqs);
        setRainbowKeys(keys);
      }

      onRefreshBadge();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки данных админки.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authState.isAdmin) {
      void loadAll();
    }
  }, [authState.isAdmin, authState.isFullAdmin, authState.isOwner]);

  const pendingTricks = useMemo(
    () => tricks.filter((t) => t.status === 'pending'),
    [tricks],
  );

  const readyBattles = useMemo(
    () => battles.filter((b) => b.status === 'ready' || b.status === 'accepted'),
    [battles],
  );

  const pendingKeyRequests = useMemo(
    () => keyRequests.filter((r) => r.status === 'pending'),
    [keyRequests],
  );

  const playerMap = useMemo(() => {
    const map = new Map<string, Player>();
    for (const p of players) map.set(p.uid, p);
    return map;
  }, [players]);

  if (!authState.isAdmin || !authState.uid) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 text-center">
        <p className="text-zinc-400">Эта страница доступна только администраторам.</p>
      </section>
    );
  }

  const handleApprove = async (trick: Trick) => {
    setError(null);
    setNotice(null);
    const rawPts = pointsMap[trick.id] ?? '100';
    const parsedPts = parseInt(rawPts, 10);
    if (!Number.isFinite(parsedPts) || parsedPts < 0 || parsedPts > LIMITS.TRICK_POINTS_MAX) {
      setError(`Укажите корректное количество баллов (0–${LIMITS.TRICK_POINTS_MAX}).`);
      return;
    }
    setActionBusyId(trick.id);
    try {
      await approveTrickAdmin(
        trick,
        parsedPts,
        authState.uid!,
        notesMap[trick.id] ?? '',
        Boolean(hardestMap[trick.id]),
      );
      setNotice(`Трюк «${trick.title}» одобрен (+${parsedPts} баллов).`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось одобрить трюк.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleReject = async (trick: Trick) => {
    setError(null);
    setNotice(null);
    setActionBusyId(trick.id);
    try {
      await rejectTrickAdmin(trick, authState.uid!, notesMap[trick.id] ?? '');
      setNotice(`Трюк «${trick.title}» отклонён.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отклонить трюк.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteTrick = async (trick: Trick) => {
    setError(null);
    setNotice(null);
    setActionBusyId(trick.id);
    try {
      await deleteTrickAdmin(trick);
      setNotice(`Трюк «${trick.title}» удалён.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить трюк.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleJudgeBattle = async (battle: Battle, winnerId: string, winnerName: string) => {
    setError(null);
    setNotice(null);
    const rawPts = battlePtsMap[battle.id] ?? '500';
    const parsedPts = parseInt(rawPts, 10);
    if (!Number.isFinite(parsedPts) || parsedPts < 0 || parsedPts > LIMITS.TRICK_POINTS_MAX) {
      setError('Укажите корректное количество баллов за победу.');
      return;
    }
    setActionBusyId(battle.id);
    try {
      await judgeBattleAdmin(
        battle,
        winnerId,
        parsedPts,
        authState.uid!,
        battleNoteMap[battle.id] ?? '',
      );
      setNotice(`Победитель батла «${battle.title}» — ${winnerName} (+${parsedPts} баллов).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось завершить батл.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteBattle = async (battleId: string) => {
    setActionBusyId(battleId);
    try {
      await deleteBattle(battleId);
      setNotice('Батл удалён.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить батл.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleSetRole = async (
    player: Player,
    nextRole: 'player' | 'junior' | 'admin',
  ) => {
    if (player.uid === authState.uid || player.uid === ownerUid) {
      setError('Нельзя изменить права главного админа или самого себя.');
      return;
    }
    setError(null);
    setNotice(null);
    setActionBusyId(player.uid);
    try {
      await setPlayerAdminRole(player.uid, nextRole, authState.uid!);
      const label =
        nextRole === 'admin'
          ? 'назначен обычным админом'
          : nextRole === 'junior'
          ? 'назначен младшим админом'
          : 'переведён в обычные игроки';
      setNotice(`${player.nickname} ${label}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить роль.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleKickPlayer = async (player: Player, ban: boolean) => {
    if (player.uid === authState.uid || player.uid === ownerUid) {
      setError('Нельзя кикнуть главного админа или самого себя.');
      return;
    }
    setError(null);
    setNotice(null);
    setActionBusyId(player.uid);
    try {
      const removedTricks = await kickPlayerAdmin(player, authState.uid!, {
        ban,
        reason: kickReason,
      });
      setKickingPlayerId(null);
      setKickReason('');
      setEditingPlayerId(null);
      setNotice(
        ban
          ? `Игрок ${player.nickname} кикнут и заблокирован (удалено трюков: ${removedTricks}).`
          : `Игрок ${player.nickname} удалён из тирлиста (удалено трюков: ${removedTricks}).`,
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось кикнуть игрока.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleUnban = async (banRecord: BanRecord) => {
    setError(null);
    setNotice(null);
    setActionBusyId(banRecord.uid);
    try {
      await unbanPlayerAdmin(banRecord.uid);
      setNotice(`Игрок ${banRecord.nickname} разблокирован.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось разблокировать игрока.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleApproveKeyReq = async (req: KeyRequest) => {
    setError(null);
    setNotice(null);
    setActionBusyId(req.id);
    try {
      const code = await approveKeyRequestOwner(req, authState.uid!, '');
      setNotice(`Выдан уникальный одноразовый ключ ${code} для игрока ${req.playerName}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось выдать ключ.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleRejectKeyReq = async (req: KeyRequest) => {
    setError(null);
    setNotice(null);
    setActionBusyId(req.id);
    try {
      await rejectKeyRequestOwner(req, 'Запрос отклонён главным админом.');
      setNotice(`Запрос от ${req.playerName} отклонён.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отклонить запрос.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCreateManualKey = async () => {
    setError(null);
    setNotice(null);
    setActionBusyId('manual-key');
    try {
      const code = await createManualRainbowKeyOwner(authState.uid!, manualKeyTarget);
      setManualKeyTarget('');
      setNotice(`Сгенерирован новый одноразовый ключ: ${code}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось создать ключ.');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDeleteKey = async (code: string) => {
    setActionBusyId(code);
    try {
      await deleteRainbowKeyOwner(code);
      setNotice(`Ключ ${code} удалён.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось удалить ключ.');
    } finally {
      setActionBusyId(null);
    }
  };

  const copyKey = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedKey(code);
      setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleSavePlayerManual = async (p: Player) => {
    setError(null);
    setNotice(null);
    setActionBusyId(p.uid);
    try {
      await updatePlayerAdmin(p.uid, {
        points: parseInt(editPoints, 10) || 0,
        hardestTrick: editHardest,
        hardestPoints: parseInt(editHardestPts, 10) || 0,
      });
      setEditingPlayerId(null);
      setNotice(`Данные игрока ${p.nickname} обновлены.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось обновить игрока.');
    } finally {
      setActionBusyId(null);
    }
  };

  const tierLabel = authState.isOwner
    ? 'Главный админ'
    : authState.isFullAdmin
    ? 'Обычный админ'
    : 'Младший админ';

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12 space-y-8">
      <div className="flex flex-col gap-5">
        <div>
          <p className="text-xs font-medium tracking-wider nc-accent-text mb-2">
            Роль: {tierLabel}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white glow-text-red">
            Панель администратора
          </h1>
          <p className="mt-2 text-sm text-zinc-400">
            {authState.isOwner
              ? 'Полный доступ: проверка трюков, батлы, назначение админов и младших админов, кик/бан и выдача ключей радужной темы.'
              : authState.isFullAdmin
              ? 'Проверка трюков, батлы, кик/бан участников и назначение младших админов.'
              : 'Оценка присланных трюков и судейство батлов.'}
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-zinc-800 nc-card p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('queue')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'queue' ? 'nc-accent-bg' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Очередь ({pendingTricks.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('battles')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'battles' ? 'nc-accent-bg' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Батлы ({readyBattles.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tricks')}
            className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === 'tricks' ? 'nc-accent-bg' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Все трюки ({tricks.length})
          </button>
          {authState.isFullAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('players')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'players' ? 'nc-accent-bg' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Игроки и админы ({players.length})
            </button>
          )}
          {authState.isOwner && (
            <button
              type="button"
              onClick={() => setSubTab('keys')}
              className={`rounded-md px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                subTab === 'keys' ? 'nc-accent-bg' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Ключи ({pendingKeyRequests.length})
            </button>
          )}
        </div>
      </div>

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

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-28 rounded-xl nc-card border border-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : subTab === 'queue' ? (
        pendingTricks.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 nc-card px-6 py-14 text-center text-sm text-zinc-400">
            Очередь пуста — все трюки проверены.
          </div>
        ) : (
          <div className="space-y-4">
            {pendingTricks.map((trick) => {
              const p = playerMap.get(trick.playerId);
              const href = getSafeHref(trick.videoUrl);
              const busy = actionBusyId === trick.id;

              return (
                <div
                  key={trick.id}
                  className="rounded-xl border nc-accent-border nc-card p-5 sm:p-6 space-y-4 glow-red-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <AvatarImg
                        src={p?.avatarUrl}
                        alt={trick.playerName}
                        className="w-12 h-12"
                        roundedClassName="rounded-lg"
                        frameClassName={getPlayerFrame(p).className}
                      />
                      <div className="min-w-0">
                        <div className="font-display text-base font-bold text-white break-words">
                          {trick.title}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                          <span className="font-medium text-zinc-200">
                            {p?.nickname || trick.playerName}
                          </span>
                          {p?.tag && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="nc-accent-text">{p.tag}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{getVideoPlatformLabel(trick.videoUrl)}</span>
                        </div>
                      </div>
                    </div>

                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-white hover:border-white/50 transition-colors whitespace-nowrap shrink-0"
                      >
                        Открыть ролик
                        <ExternalLink className="h-3.5 w-3.5 nc-accent-text" />
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-zinc-800/70">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                        Баллы за трюк
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={LIMITS.TRICK_POINTS_MAX}
                        value={pointsMap[trick.id] ?? '100'}
                        onChange={(e) =>
                          setPointsMap((prev) => ({ ...prev, [trick.id]: e.target.value }))
                        }
                        className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 font-mono text-sm text-white focus:border-white/50 focus:outline-none tabular-nums"
                      />
                    </div>

                    <div className="sm:col-span-6">
                      <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                        Комментарий (необязательно)
                      </label>
                      <input
                        type="text"
                        maxLength={LIMITS.ADMIN_NOTE_MAX}
                        value={notesMap[trick.id] ?? ''}
                        onChange={(e) =>
                          setNotesMap((prev) => ({ ...prev, [trick.id]: e.target.value }))
                        }
                        placeholder="Чистое приземление / нужна повторная запись..."
                        className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-sm text-white placeholder:text-zinc-600 focus:border-white/50 focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-3 flex items-end">
                      <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer pb-2.5 select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(hardestMap[trick.id])}
                          onChange={(e) =>
                            setHardestMap((prev) => ({
                              ...prev,
                              [trick.id]: e.target.checked,
                            }))
                          }
                          className="h-4 w-4 rounded accent-red-600"
                        />
                        <span>Сделать хардестом</span>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReject(trick)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-300 hover:border-red-700 hover:text-red-300 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      Отклонить
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleApprove(trick)}
                      className="inline-flex items-center gap-1.5 rounded-lg nc-accent-bg px-5 py-2 text-xs font-semibold disabled:opacity-50 transition-colors glow-red-sm cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Одобрить и дать баллы
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : subTab === 'battles' ? (
        battles.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 nc-card px-6 py-14 text-center text-sm text-zinc-400">
            Батлов пока нет.
          </div>
        ) : (
          <div className="space-y-4">
            {battles.map((b) => {
              const p1 = playerMap.get(b.player1Id);
              const p2 = playerMap.get(b.player2Id);
              const p1Href = getSafeHref(b.player1VideoUrl);
              const p2Href = getSafeHref(b.player2VideoUrl);
              const busy = actionBusyId === b.id;

              return (
                <div
                  key={b.id}
                  className="rounded-xl border nc-accent-border nc-card p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-display text-base font-bold text-white">{b.title}</div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        {p1?.nickname || b.player1Name} vs {p2?.nickname || b.player2Name} ·{' '}
                        <span className="text-zinc-200">{b.status}</span>
                        {b.winnerId && (
                          <span className="text-amber-300 ml-2">
                            Победитель:{' '}
                            {b.winnerId === b.player1Id
                              ? p1?.nickname || b.player1Name
                              : p2?.nickname || b.player2Name}{' '}
                            (+{b.awardedPoints})
                          </span>
                        )}
                      </div>
                    </div>
                    {authState.isFullAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeleteBattle(b.id)}
                        className="rounded-md border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-700 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-zinc-800 bg-black/25 p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {p1?.nickname || b.player1Name}
                        </div>
                        <div className="text-xs text-zinc-400 truncate">
                          {b.player1Trick || 'Нет видео'}
                        </div>
                      </div>
                      {p1Href && (
                        <a
                          href={p1Href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white shrink-0"
                        >
                          Видео <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>

                    <div className="rounded-lg border border-zinc-800 bg-black/25 p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {p2?.nickname || b.player2Name}
                        </div>
                        <div className="text-xs text-zinc-400 truncate">
                          {b.player2Trick || 'Нет видео'}
                        </div>
                      </div>
                      {p2Href && (
                        <a
                          href={p2Href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white shrink-0"
                        >
                          Видео <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {(b.status === 'ready' || b.status === 'accepted') && (
                    <div className="space-y-3 pt-2 border-t border-zinc-800/70">
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Баллы победителю
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={LIMITS.TRICK_POINTS_MAX}
                            value={battlePtsMap[b.id] ?? '500'}
                            onChange={(e) =>
                              setBattlePtsMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 font-mono text-sm text-white tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-9">
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Комментарий судьи
                          </label>
                          <input
                            type="text"
                            maxLength={LIMITS.ADMIN_NOTE_MAX}
                            value={battleNoteMap[b.id] ?? ''}
                            onChange={(e) =>
                              setBattleNoteMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                            }
                            placeholder="Почему победил этот игрок..."
                            className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-sm text-white placeholder:text-zinc-600"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap justify-end gap-2.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleJudgeBattle(b, b.player1Id, p1?.nickname || b.player1Name)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg nc-accent-bg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Crown className="h-3.5 w-3.5" />
                          Победил {p1?.nickname || b.player1Name}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleJudgeBattle(b, b.player2Id, p2?.nickname || b.player2Name)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/60 bg-amber-950/35 px-4 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/45 cursor-pointer disabled:opacity-50"
                        >
                          <Crown className="h-3.5 w-3.5" />
                          Победил {p2?.nickname || b.player2Name}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : subTab === 'tricks' ? (
        <div className="overflow-hidden rounded-xl border border-zinc-800/90 nc-card divide-y divide-zinc-800/70">
          {tricks.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-zinc-500">Трюков пока нет.</div>
          ) : (
            tricks.map((trick) => {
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
                    <div className="text-sm font-semibold text-white truncate">{trick.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                      <span className="text-zinc-300">
                        {playerMap.get(trick.playerId)?.nickname || trick.playerName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${statusClass}`}>{statusLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-zinc-200 tabular-nums">
                        {trick.points} баллов
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {href && (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:text-white transition-colors"
                      >
                        Видео
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    {authState.isFullAdmin && (
                      <button
                        type="button"
                        disabled={actionBusyId === trick.id}
                        onClick={() => handleDeleteTrick(trick)}
                        aria-label="Удалить трюк"
                        className="rounded-md border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-700 hover:text-red-400 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : subTab === 'players' && authState.isFullAdmin ? (
        <div className="space-y-8">
          <div className="overflow-hidden rounded-xl border border-zinc-800/90 nc-card divide-y divide-zinc-800/70">
            {players.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-zinc-500">
                Активных игроков пока нет.
              </div>
            ) : (
              players.map((p) => {
                const isSelf = p.uid === authState.uid;
                const isOwnerAccount =
                  p.uid === ownerUid ||
                  p.displayRole === 'owner' ||
                  (isSelf && authState.isOwner);
                const role = adminRoleMap.get(p.uid) ?? 'player';
                const frame = getPlayerFrame(p);
                const roleLabel = getDisplayRoleLabel(
                  isOwnerAccount ? 'owner' : role === 'player' ? p.displayRole : role,
                );
                const editing = editingPlayerId === p.uid;
                const kicking = kickingPlayerId === p.uid;
                const busy = actionBusyId === p.uid;
                const canKick = !isSelf && !isOwnerAccount && (authState.isOwner || role !== 'admin');

                return (
                  <div key={p.uid} className="px-5 py-4 space-y-3">
                    <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <AvatarImg
                          src={p.avatarUrl}
                          alt={p.nickname}
                          className="w-11 h-11"
                          roundedClassName="rounded-lg"
                          frameClassName={frame.className}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5">
                            <span className="text-sm font-semibold text-white truncate">
                              {p.nickname}
                            </span>
                            {p.tag && (
                              <span className="text-xs font-medium nc-accent-text truncate">
                                {p.tag}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-zinc-500 mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-zinc-300 tabular-nums">
                              {p.points} баллов
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{p.hardestTrick || 'Без хардеста'}</span>
                            {roleLabel && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className={`font-semibold ${frame.textColor}`}>
                                  {roleLabel}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setKickingPlayerId(null);
                            if (editing) {
                              setEditingPlayerId(null);
                            } else {
                              setEditingPlayerId(p.uid);
                              setEditPoints(String(p.points));
                              setEditHardest(p.hardestTrick);
                              setEditHardestPts(String(p.hardestPoints));
                            }
                          }}
                          className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-white/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {editing ? 'Отмена' : 'Баллы / хардест'}
                        </button>

                        {/* Junior admin appointment button (both Full Admins and Owner) */}
                        {!isSelf && !isOwnerAccount && role !== 'admin' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleSetRole(p, role === 'junior' ? 'player' : 'junior')
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                              role === 'junior'
                                ? 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-red-600'
                                : 'border-red-700/70 bg-red-950/35 text-red-200 hover:bg-red-900/45'
                            }`}
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {role === 'junior' ? 'Снять мл. админа' : 'Назначить мл. админом'}
                          </button>
                        )}

                        {/* Full admin appointment button (Owner ONLY) */}
                        {authState.isOwner && !isSelf && !isOwnerAccount && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleSetRole(p, role === 'admin' ? 'player' : 'admin')
                            }
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                              role === 'admin'
                                ? 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-red-700 hover:text-red-300'
                                : 'border-amber-500/60 bg-amber-950/30 text-amber-200 hover:bg-amber-900/45'
                            }`}
                          >
                            {role === 'admin' ? (
                              <>
                                <ShieldOff className="h-3.5 w-3.5" />
                                Снять админа
                              </>
                            ) : (
                              <>
                                <Shield className="h-3.5 w-3.5" />
                                Назначить админом
                              </>
                            )}
                          </button>
                        )}

                        {canKick && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingPlayerId(null);
                              setKickReason('');
                              setKickingPlayerId(kicking ? null : p.uid);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-900/70 bg-transparent px-3 py-1.5 text-xs font-semibold text-red-400 hover:bg-red-950/50 hover:border-red-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            {kicking ? 'Отмена' : 'Кикнуть'}
                          </button>
                        )}
                      </div>
                    </div>

                    {editing && (
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-3 border-t border-zinc-800/70">
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] text-zinc-400 mb-1">Баллы</label>
                          <input
                            type="number"
                            min={0}
                            value={editPoints}
                            onChange={(e) => setEditPoints(e.target.value)}
                            className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-1.5 font-mono text-sm text-white tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-5">
                          <label className="block text-[11px] text-zinc-400 mb-1">Хардест</label>
                          <input
                            type="text"
                            maxLength={LIMITS.HARDEST_MAX}
                            value={editHardest}
                            onChange={(e) => setEditHardest(e.target.value)}
                            className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-1.5 text-sm text-white"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] text-zinc-400 mb-1">
                            Баллы хардеста
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editHardestPts}
                            onChange={(e) => setEditHardestPts(e.target.value)}
                            className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-1.5 font-mono text-sm text-white tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2 flex items-end">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleSavePlayerManual(p)}
                            className="w-full rounded-lg nc-accent-bg px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                          >
                            Сохранить
                          </button>
                        </div>
                      </div>
                    )}

                    {kicking && (
                      <div className="rounded-lg border border-red-900/70 bg-red-950/25 p-4 space-y-3">
                        <div className="text-xs sm:text-sm text-zinc-200">
                          Убрать игрока <strong className="text-white">{p.nickname}</strong> из тирлиста вместе со всеми его трюками?
                        </div>
                        <input
                          type="text"
                          maxLength={LIMITS.BAN_REASON_MAX}
                          value={kickReason}
                          onChange={(e) => setKickReason(e.target.value)}
                          placeholder="Причина (необязательно, покажется при бане)"
                          className="w-full rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-xs sm:text-sm text-white placeholder:text-zinc-500"
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setKickingPlayerId(null);
                              setKickReason('');
                            }}
                            className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                          >
                            Отмена
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleKickPlayer(p, false)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/70 bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-300 hover:bg-amber-900/50 cursor-pointer disabled:opacity-50"
                          >
                            <UserMinus className="h-3.5 w-3.5" />
                            Убрать (сможет зайти)
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleKickPlayer(p, true)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-500 cursor-pointer disabled:opacity-50"
                          >
                            <Ban className="h-3.5 w-3.5" />
                            Кикнуть с баном
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {bans.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-bold text-white">
                Заблокированные ({bans.length})
              </h2>
              <div className="overflow-hidden rounded-xl border border-red-950/70 nc-card divide-y divide-zinc-800/70">
                {bans.map((b) => (
                  <div
                    key={b.uid}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-zinc-200 truncate">
                        {b.nickname}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5 truncate">
                        {b.reason ? `Причина: ${b.reason}` : 'Причина не указана'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={actionBusyId === b.uid}
                      onClick={() => handleUnban(b)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 hover:border-emerald-600 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <UserCheck className="h-3.5 w-3.5" />
                      Разблокировать
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : subTab === 'keys' && authState.isOwner ? (
        <div className="space-y-8">
          {/* Incoming key requests */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">
              Запросы на радужный ключ ({pendingKeyRequests.length})
            </h2>
            {pendingKeyRequests.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 nc-card px-6 py-10 text-center text-sm text-zinc-400">
                Новых запросов на ключ пока нет.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border nc-accent-border nc-card divide-y divide-zinc-800/70">
                {pendingKeyRequests.map((req) => (
                  <div
                    key={req.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">
                        {playerMap.get(req.playerId)?.nickname || req.playerName}
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5">
                        Просит уникальный одноразовый ключ для радужной темы
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionBusyId === req.id}
                        onClick={() => handleRejectKeyReq(req)}
                        className="rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white cursor-pointer"
                      >
                        Отклонить
                      </button>
                      <button
                        type="button"
                        disabled={actionBusyId === req.id}
                        onClick={() => handleApproveKeyReq(req)}
                        className="inline-flex items-center gap-1.5 rounded-lg rainbow-preview-bar px-4 py-2 text-xs font-bold text-black cursor-pointer disabled:opacity-60"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Разрешить и выдать ключ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Manual key generator */}
          <div className="rounded-xl border border-zinc-800/90 nc-card p-5 space-y-3">
            <div className="text-sm font-bold text-white">
              Сгенерировать одноразовый ключ вручную
            </div>
            <p className="text-xs text-zinc-400">
              Каждый ключ создаётся случайно, уникален и работает ровно на 1 активацию.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <select
                value={manualKeyTarget}
                onChange={(e) => setManualKeyTarget(e.target.value)}
                className="flex-1 rounded-lg border border-zinc-800 bg-[#07070a] px-3 py-2 text-sm text-white"
              >
                <option value="">Для любого игрока (1 активация)</option>
                {players.map((p) => (
                  <option key={p.uid} value={p.uid}>
                    Только для {p.nickname}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={actionBusyId === 'manual-key'}
                onClick={handleCreateManualKey}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg nc-accent-bg px-5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Создать уникальный ключ
              </button>
            </div>
          </div>

          {/* Issued keys list */}
          <div className="space-y-3">
            <h2 className="font-display text-lg font-bold text-white">
              Все ключи ({rainbowKeys.length})
            </h2>
            {rainbowKeys.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 nc-card px-6 py-8 text-center text-sm text-zinc-500">
                Ключей ещё не создано.
              </div>
            ) : (
              <div className="overflow-hidden rounded-xl border border-zinc-800/90 nc-card divide-y divide-zinc-800/70">
                {rainbowKeys.map((k) => (
                  <div
                    key={k.code}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-sm font-bold text-white tracking-wider">
                        {k.code}
                      </div>
                      <div className="text-xs text-zinc-500 mt-0.5">
                        <span
                          className={
                            k.status === 'active'
                              ? 'text-emerald-400 font-medium'
                              : 'text-zinc-500'
                          }
                        >
                          {k.status === 'active' ? 'Активен (1 активация)' : 'Использован'}
                        </span>
                        {k.targetUid && (
                          <span>
                            {' '}
                            · для {playerMap.get(k.targetUid)?.nickname || k.targetUid}
                          </span>
                        )}
                        {k.usedBy && (
                          <span>
                            {' '}
                            · активировал {playerMap.get(k.usedBy)?.nickname || k.usedBy}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {k.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => copyKey(k.code)}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedKey === k.code ? 'Скопировано' : 'Копировать'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={actionBusyId === k.code}
                        onClick={() => handleDeleteKey(k.code)}
                        aria-label="Удалить ключ"
                        className="rounded-md border border-zinc-800 p-1.5 text-zinc-400 hover:border-red-700 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
  );
}
