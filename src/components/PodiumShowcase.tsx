import { Award, Crown, Flame, Plus } from 'lucide-react';
import { getDisplayRoleLabel, getPlayerFrame } from '../lib/frames';
import { HERO_BG_URL, Player, ThemeId } from '../types';
import { AvatarImg } from './AvatarImg';

interface PodiumShowcaseProps {
  topThree: Player[];
  totalPlayers: number;
  totalPointsPool: number;
  theme: ThemeId;
  onSelectPlayer: (player: Player, rank: number) => void;
  onGoSubmit: () => void;
}

interface RankVisual {
  rank: 1 | 2 | 3;
  metalName: string;
  cardGlow: string;
  borderClass: string;
  bgTint: string;
  accentText: string;
  iconColor: string;
  minHeight: string;
  avatarSize: string;
  titleGlow: string;
}

const RANK_VISUALS: Record<1 | 2 | 3, RankVisual> = {
  3: {
    rank: 3,
    metalName: 'Бронза',
    cardGlow: 'glow-bronze',
    borderClass: 'border-amber-700/60 hover:border-amber-500/80',
    bgTint: 'from-amber-950/45 via-[#100e11] to-[#0b0b0f]',
    accentText: 'text-amber-400',
    iconColor: 'text-amber-500',
    minHeight: 'lg:min-h-[370px]',
    avatarSize: 'w-28 h-28 sm:w-32 sm:h-32',
    titleGlow: '',
  },
  2: {
    rank: 2,
    metalName: 'Серебро',
    cardGlow: 'glow-silver',
    borderClass: 'border-slate-300/45 hover:border-slate-200/75',
    bgTint: 'from-slate-800/40 via-[#101116] to-[#0b0b0f]',
    accentText: 'text-slate-200',
    iconColor: 'text-slate-300',
    minHeight: 'lg:min-h-[410px]',
    avatarSize: 'w-32 h-32 sm:w-36 sm:h-36',
    titleGlow: '',
  },
  1: {
    rank: 1,
    metalName: 'Золото',
    cardGlow: 'glow-gold',
    borderClass: 'border-amber-300/65 hover:border-yellow-200/90',
    bgTint: 'from-amber-700/35 via-[#16100a] to-[#0b0b0f]',
    accentText: 'text-amber-300',
    iconColor: 'text-amber-300',
    minHeight: 'lg:min-h-[460px]',
    avatarSize: 'w-36 h-36 sm:w-40 sm:h-40',
    titleGlow: 'glow-text-gold',
  },
};

export function PodiumShowcase({
  topThree,
  totalPlayers,
  totalPointsPool,
  theme,
  onSelectPlayer,
  onGoSubmit,
}: PodiumShowcaseProps) {
  // Ordered strictly starting from 3rd place: 3rd (Bronze) -> 2nd (Silver) -> 1st (Gold)
  const slots: { rank: 3 | 2 | 1; player: Player | null }[] = [
    { rank: 3, player: topThree[2] ?? null },
    { rank: 2, player: topThree[1] ?? null },
    { rank: 1, player: topThree[0] ?? null },
  ];

  return (
    <section className="relative overflow-hidden border-b nc-accent-border">
      {/* Arena backdrop with measured scrim */}
      <div className="pointer-events-none absolute inset-0">
        <img
          src={HERO_BG_URL}
          alt=""
          referrerPolicy="no-referrer"
          className={`h-full w-full object-cover ${
            theme === 'noomifroz' ? 'opacity-18 hue-rotate-180 saturate-150' : 'opacity-28'
          }`}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              theme === 'noomifroz'
                ? 'linear-gradient(180deg, rgba(8,26,44,0.8) 0%, rgba(6,18,30,0.68) 60%, var(--nc-bg) 100%)'
                : 'linear-gradient(180deg, rgba(7,7,9,0.82) 0%, rgba(7,7,9,0.7) 60%, var(--nc-bg) 100%)',
          }}
        />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-10 pb-14 sm:pt-12 sm:pb-16">
        {/* Hero title row */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between mb-10 sm:mb-12">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wider nc-accent-text mb-3">
              Рейтинг лучших игроков
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white glow-text-red text-balance">
              {theme === 'rainbow' ? (
                <span className="nc-rainbow-text">Тирлист NoomiClone</span>
              ) : (
                <>
                  Тирлист NoomiClone{theme === 'noomifroz' ? ' 🧊' : ''}
                </>
              )}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-zinc-300/85 leading-relaxed max-w-xl">
              Отправляйте ссылки на трюки, участвуйте в батлах и поднимайтесь с бронзы к золоту.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-6 text-sm text-zinc-400">
              <div>
                <div className="font-mono text-xl font-semibold text-white tabular-nums">
                  {totalPlayers}
                </div>
                <div className="text-xs text-zinc-500">игроков</div>
              </div>
              <span className="h-8 w-px bg-white/15" aria-hidden="true" />
              <div>
                <div className="font-mono text-xl font-semibold nc-accent-text tabular-nums">
                  {totalPointsPool.toLocaleString('ru-RU')}
                </div>
                <div className="text-xs text-zinc-500">баллов всего</div>
              </div>
            </div>

            <button
              type="button"
              onClick={onGoSubmit}
              className="inline-flex items-center gap-2 rounded-lg nc-accent-bg px-5 py-2.5 text-sm font-semibold transition-all glow-red-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Добавить трюк
            </button>
          </div>
        </div>

        {/* Big Top 3 Podium — Starting from 3rd place (#3 Bronze -> #2 Silver -> #1 Gold) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6 items-end">
          {slots.map(({ rank, player }) => {
            const visual = RANK_VISUALS[rank];
            const RankIcon = rank === 1 ? Crown : Award;

            if (!player) {
              return (
                <div
                  key={rank}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed ${visual.borderClass} bg-gradient-to-b ${visual.bgTint} p-8 text-center ${visual.minHeight} opacity-75`}
                >
                  <div className="mb-4 flex items-center gap-2">
                    <RankIcon className={`h-5 w-5 ${visual.iconColor}`} />
                    <span className={`font-display text-lg font-bold ${visual.accentText}`}>
                      {rank} место · {visual.metalName}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-500 max-w-[220px]">
                    Свободное место на пьедестале. Отправьте трюк и займите его.
                  </p>
                </div>
              );
            }

            const frame = getPlayerFrame(player);
            const roleLabel = getDisplayRoleLabel(player.displayRole);

            return (
              <button
                key={player.uid}
                type="button"
                onClick={() => onSelectPlayer(player, rank)}
                className={`group relative flex flex-col justify-between rounded-xl border bg-gradient-to-b ${visual.bgTint} ${visual.borderClass} ${visual.cardGlow} ${visual.minHeight} p-6 sm:p-7 text-left transition-transform duration-200 hover:-translate-y-1 cursor-pointer w-full`}
              >
                {/* Top metadata row: rank + metal */}
                <div className="flex items-center justify-between gap-3 w-full">
                  <div className="flex items-center gap-2">
                    <RankIcon className={`h-5 w-5 ${visual.iconColor}`} />
                    <span
                      className={`font-display text-sm sm:text-base font-bold ${visual.accentText} ${visual.titleGlow}`}
                    >
                      {rank} место
                    </span>
                  </div>
                  <span className={`text-xs font-semibold ${visual.accentText} opacity-85`}>
                    {visual.metalName}
                  </span>
                </div>

                {/* Big 1:1 stretched Avatar with role/score frame */}
                <div className="my-6 flex flex-col items-center text-center w-full">
                  <div className="mb-5">
                    <AvatarImg
                      src={player.avatarUrl}
                      alt={player.nickname}
                      className={visual.avatarSize}
                      roundedClassName="rounded-xl"
                      frameClassName={frame.className}
                    />
                  </div>

                  {/* Nickname + wide-spaced unboxed tag ("имя       тег") */}
                  <div className="flex flex-wrap items-baseline justify-center gap-x-5 gap-y-1 max-w-full">
                    <span className="font-display text-lg sm:text-xl font-bold text-white transition-colors truncate max-w-full">
                      {player.nickname}
                    </span>
                    {player.tag && (
                      <span className="text-xs sm:text-sm font-medium nc-accent-text tracking-wide truncate max-w-[160px]">
                        {player.tag}
                      </span>
                    )}
                  </div>
                  {roleLabel && (
                    <span className={`mt-1.5 text-[11px] font-medium ${frame.textColor}`}>
                      {roleLabel}
                    </span>
                  )}
                </div>

                {/* Bottom row: Hardest & Points */}
                <div className="w-full border-t border-white/10 pt-4 flex items-end justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 mb-1">
                      <Flame className="h-3.5 w-3.5 nc-accent-text shrink-0" />
                      <span>Хардест</span>
                    </div>
                    <div className="text-sm font-semibold text-zinc-100 truncate">
                      {player.hardestTrick || 'Пока нет трюков'}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-medium text-zinc-500 mb-0.5">Баллы</div>
                    <div
                      className={`font-mono text-2xl font-bold tabular-nums leading-none ${visual.accentText} ${visual.titleGlow}`}
                    >
                      {player.points.toLocaleString('ru-RU')}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
