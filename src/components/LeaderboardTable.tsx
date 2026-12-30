import { useMemo, useState } from 'react';
import { ChevronRight, Search } from 'lucide-react';
import { getDisplayRoleLabel, getPlayerFrame } from '../lib/frames';
import { Player } from '../types';
import { AvatarImg } from './AvatarImg';

interface LeaderboardTableProps {
  players: Player[];
  loading: boolean;
  onSelectPlayer: (player: Player, rank: number) => void;
}

export function LeaderboardTable({
  players,
  loading,
  onSelectPlayer,
}: LeaderboardTableProps) {
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);

  const ranked = useMemo(() => {
    return players.map((player, index) => ({
      player,
      rank: index + 1,
    }));
  }, [players]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = showAll || q.length > 0 ? ranked : ranked.slice(3);
    if (!q) return base;
    return base.filter(({ player }) => {
      return (
        player.nickname.toLowerCase().includes(q) ||
        player.tag.toLowerCase().includes(q) ||
        player.hardestTrick.toLowerCase().includes(q)
      );
    });
  }, [ranked, search, showAll]);

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12">
      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            Общий рейтинг
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Нажмите на игрока, чтобы открыть его одобренные трюки и ссылки на видео
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center rounded-lg border border-zinc-800 nc-card p-1">
            <button
              type="button"
              onClick={() => setShowAll(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                !showAll
                  ? 'nc-accent-bg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              С 4 места
            </button>
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showAll
                  ? 'nc-accent-bg'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Все игроки
            </button>
          </div>

          <div className="relative flex-1 sm:flex-none sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Поиск ника, тега, трюка..."
              className="w-full rounded-lg border border-zinc-800 nc-card py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-white/40 focus:outline-none transition-colors"
            />
          </div>
        </div>
      </div>

      {/* Table container */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 nc-card">
        {loading ? (
          <div className="divide-y divide-zinc-800/60">
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="h-5 w-8 rounded bg-zinc-800/80" />
                <div className="h-11 w-11 rounded-lg bg-zinc-800/80" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-40 rounded bg-zinc-800/80" />
                  <div className="h-3 w-56 rounded bg-zinc-800/50" />
                </div>
                <div className="h-5 w-16 rounded bg-zinc-800/80" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm text-zinc-400">
              {search.trim()
                ? 'По этому запросу игроки не найдены.'
                : players.length <= 3
                ? 'Пока в рейтинге только призёры топ-3. Остальные игроки появятся здесь с 4 места.'
                : 'Список игроков пока пуст.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left">
              <thead>
                <tr className="border-b border-zinc-800/80 text-xs font-medium text-zinc-500">
                  <th className="py-3 pl-5 pr-3 w-16">Место</th>
                  <th className="py-3 px-3">Игрок</th>
                  <th className="py-3 px-3">Хардест</th>
                  <th className="py-3 px-3 text-right w-28">Трюков</th>
                  <th className="py-3 pl-3 pr-5 text-right w-32">Баллы</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {filtered.map(({ player, rank }) => {
                  const frame = getPlayerFrame(player);
                  const roleLabel = getDisplayRoleLabel(player.displayRole);
                  const rankColor =
                    rank === 1
                      ? 'text-amber-300'
                      : rank === 2
                      ? 'text-slate-200'
                      : rank === 3
                      ? 'text-amber-500'
                      : 'text-zinc-400';

                  return (
                    <tr
                      key={player.uid}
                      onClick={() => onSelectPlayer(player, rank)}
                      className="group cursor-pointer transition-colors hover:bg-white/[0.04]"
                    >
                      <td className="py-3.5 pl-5 pr-3">
                        <span className={`font-mono text-sm font-bold tabular-nums ${rankColor}`}>
                          #{rank}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-3.5 min-w-0">
                          <AvatarImg
                            src={player.avatarUrl}
                            alt={player.nickname}
                            className="w-11 h-11"
                            roundedClassName="rounded-lg"
                            frameClassName={frame.className}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-baseline gap-x-5 gap-y-0.5 min-w-0">
                              <span className="text-sm font-semibold text-white group-hover:opacity-90 transition-opacity truncate max-w-[200px]">
                                {player.nickname}
                              </span>
                              {player.tag && (
                                <span className="text-xs font-medium nc-accent-text truncate max-w-[140px]">
                                  {player.tag}
                                </span>
                              )}
                            </div>
                            {roleLabel && (
                              <div className={`text-[11px] font-medium mt-0.5 ${frame.textColor}`}>
                                {roleLabel}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-sm text-zinc-300 max-w-[260px] truncate">
                        {player.hardestTrick || <span className="text-zinc-600">—</span>}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono text-sm text-zinc-400 tabular-nums">
                        {player.approvedCount}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <span className="font-mono text-sm font-bold text-white tabular-nums">
                            {player.points.toLocaleString('ru-RU')}
                          </span>
                          <ChevronRight className="h-4 w-4 text-zinc-600 group-hover:text-white transition-colors" />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
