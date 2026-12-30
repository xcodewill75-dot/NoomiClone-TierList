import { useEffect, useState } from 'react';
import { Award, Crown, ExternalLink, Flame, X } from 'lucide-react';
import { getSafeHref, getVideoPlatformLabel } from '../lib/avatar';
import { fetchApprovedTricksForPlayer } from '../lib/db';
import { getDisplayRoleLabel, getPlayerFrame } from '../lib/frames';
import { Player, Trick } from '../types';
import { AvatarImg } from './AvatarImg';

interface PlayerDetailModalProps {
  player: Player | null;
  rank: number | null;
  onClose: () => void;
}

export function PlayerDetailModal({ player, rank, onClose }: PlayerDetailModalProps) {
  const [tricks, setTricks] = useState<Trick[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!player) {
      setTricks([]);
      return;
    }
    let active = true;
    setLoading(true);
    fetchApprovedTricksForPlayer(player.uid)
      .then((list) => {
        if (active) setTricks(list);
      })
      .catch(() => {
        if (active) setTricks([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [player?.uid]);

  if (!player) return null;

  const isGold = rank === 1;
  const isSilver = rank === 2;
  const isBronze = rank === 3;
  const frame = getPlayerFrame(player);
  const roleLabel = getDisplayRoleLabel(player.displayRole);

  const borderClass = isGold
    ? 'border-amber-300/60 glow-gold'
    : isSilver
    ? 'border-slate-300/50 glow-silver'
    : isBronze
    ? 'border-amber-600/60 glow-bronze'
    : 'nc-accent-border glow-red-md';

  const rankLabelClass = isGold
    ? 'text-amber-300'
    : isSilver
    ? 'text-slate-200'
    : isBronze
    ? 'text-amber-400'
    : 'nc-accent-text';

  const metalText = isGold ? 'Золото' : isSilver ? 'Серебро' : isBronze ? 'Бронза' : null;
  const RankIcon = isGold ? Crown : Award;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className={`relative w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-xl border nc-card ${borderClass}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Закрыть"
          className="absolute right-4 top-4 z-10 rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        {/* Header */}
        <div className="p-6 sm:p-8 border-b border-zinc-800/80">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
            <AvatarImg
              src={player.avatarUrl}
              alt={player.nickname}
              className="w-28 h-28 sm:w-32 sm:h-32"
              roundedClassName="rounded-xl"
              frameClassName={frame.className}
            />

            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className={`inline-flex items-center gap-2 text-xs font-semibold mb-2 ${rankLabelClass}`}>
                <RankIcon className="h-4 w-4" />
                <span>
                  {rank ? `${rank} место` : 'Участник'}
                  {metalText ? ` · ${metalText}` : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline justify-center sm:justify-start gap-x-5 gap-y-1">
                <h2 className="font-display text-2xl font-bold text-white break-words">
                  {player.nickname}
                </h2>
                {player.tag && (
                  <span className="text-sm font-medium nc-accent-text">{player.tag}</span>
                )}
              </div>

              <div className="mt-1.5 text-xs text-zinc-400 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                {roleLabel && (
                  <>
                    <span className={`font-semibold ${frame.textColor}`}>{roleLabel}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span>{frame.label}</span>
              </div>

              <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-4 text-left">
                <div className="rounded-lg bg-zinc-900/70 px-4 py-3 border border-zinc-800/70">
                  <div className="text-[11px] text-zinc-500">Баллы</div>
                  <div className={`font-mono text-xl font-bold tabular-nums mt-0.5 ${rankLabelClass}`}>
                    {player.points.toLocaleString('ru-RU')}
                  </div>
                </div>
                <div className="rounded-lg bg-zinc-900/70 px-4 py-3 border border-zinc-800/70">
                  <div className="text-[11px] text-zinc-500">Одобрено</div>
                  <div className="font-mono text-xl font-bold text-white tabular-nums mt-0.5">
                    {player.approvedCount}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-lg bg-zinc-900/70 px-4 py-3 border border-zinc-800/70">
                  <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <Flame className="h-3 w-3 text-red-500" />
                    <span>Хардест</span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-100 truncate mt-1">
                    {player.hardestTrick || '—'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Approved Tricks list */}
        <div className="p-6 sm:p-8">
          <h3 className="font-display text-base font-semibold text-white mb-4">
            Одобренные трюки
          </h3>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => (
                <div key={i} className="h-14 rounded-lg bg-zinc-900/70 animate-pulse" />
              ))}
            </div>
          ) : tricks.length === 0 ? (
            <p className="text-sm text-zinc-500 py-6 text-center rounded-lg border border-dashed border-zinc-800">
              У этого игрока пока нет одобренных трюков.
            </p>
          ) : (
            <div className="divide-y divide-zinc-800/70 rounded-lg border border-zinc-800/80 bg-[#09090d]">
              {tricks.map((trick) => {
                const href = getSafeHref(trick.videoUrl);
                return (
                  <div
                    key={trick.id}
                    className="flex items-center justify-between gap-4 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">
                        {trick.title}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-zinc-500 mt-0.5">
                        <span>{getVideoPlatformLabel(trick.videoUrl)}</span>
                        {trick.title === player.hardestTrick && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-red-400 font-medium">Хардест</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <span className="font-mono text-sm font-bold text-red-400 tabular-nums">
                        +{trick.points}
                      </span>
                      {href && (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-red-600 hover:text-white transition-colors"
                        >
                          Смотреть
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
