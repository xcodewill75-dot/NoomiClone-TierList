import { FormEvent, useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Lock, LogIn, Send, Snowflake } from 'lucide-react';
import {
  fetchMyKeyRequests,
  redeemRainbowKey,
  requestRainbowKey,
} from '../lib/db';
import { FRAME_LEGEND } from '../lib/frames';
import {
  AuthState,
  DEFAULT_AVATAR_URL,
  KeyRequest,
  Player,
  ThemeId,
} from '../types';
import { AvatarImg } from './AvatarImg';

interface SettingsViewProps {
  theme: ThemeId;
  onSelectTheme: (theme: ThemeId) => void;
  authState: AuthState;
  currentPlayer: Player | null;
  onOpenAuth: () => void;
}

interface ColorThemeOption {
  id: ThemeId;
  name: string;
  description: string;
  swatch: string;
}

const COLOR_THEMES: ColorThemeOption[] = [
  {
    id: 'crimson',
    name: 'Красно-чёрная',
    description: 'Классическое алое сияние на обсидиане',
    swatch: 'from-red-600 via-rose-600 to-zinc-950',
  },
  {
    id: 'emerald',
    name: 'Изумруд',
    description: 'Холодный неоново-зелёный акцент',
    swatch: 'from-emerald-500 via-teal-600 to-zinc-950',
  },
  {
    id: 'violet',
    name: 'Аметист',
    description: 'Глубокий фиолетовый неон',
    swatch: 'from-violet-500 via-purple-700 to-zinc-950',
  },
  {
    id: 'amber',
    name: 'Золотой уголь',
    description: 'Тёплое янтарно-золотое сияние',
    swatch: 'from-amber-400 via-orange-600 to-zinc-950',
  },
  {
    id: 'ocean',
    name: 'Неон-сапфир',
    description: 'Яркий синий свет и тёмная сталь',
    swatch: 'from-sky-400 via-blue-600 to-zinc-950',
  },
];

export function SettingsView({
  theme,
  onSelectTheme,
  authState,
  currentPlayer,
  onOpenAuth,
}: SettingsViewProps) {
  const isGoogle = authState.mode === 'google' && currentPlayer !== null;
  const rainbowUnlocked = Boolean(authState.isOwner || currentPlayer?.rainbowUnlocked);

  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [requests, setRequests] = useState<KeyRequest[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadRequests = async () => {
    if (!isGoogle || !currentPlayer) {
      setRequests([]);
      return;
    }
    try {
      const list = await fetchMyKeyRequests(currentPlayer.uid);
      setRequests(list);
    } catch {
      setRequests([]);
    }
  };

  useEffect(() => {
    void loadRequests();
  }, [isGoogle, currentPlayer?.uid]);

  const pendingReq = requests.find((r) => r.status === 'pending');
  const approvedReqWithKey = requests.find((r) => r.status === 'approved' && r.issuedKey);

  const handleRequestKey = async () => {
    if (!isGoogle || !currentPlayer) {
      onOpenAuth();
      return;
    }
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await requestRainbowKey(currentPlayer);
      setNotice('Запрос отправлен главному админу! Когда он одобрит, здесь появится ваш уникальный ключ.');
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось отправить запрос.');
    } finally {
      setBusy(false);
    }
  };

  const handleActivateKey = async (e: FormEvent, explicitCode?: string) => {
    e.preventDefault();
    if (!isGoogle || !currentPlayer) {
      onOpenAuth();
      return;
    }
    const targetCode = (explicitCode ?? keyInput).trim().toUpperCase();
    if (!targetCode) {
      setError('Введите ключ активации.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await redeemRainbowKey(currentPlayer.uid, targetCode);
      setKeyInput('');
      onSelectTheme('rainbow');
      setNotice('Радужная тема активирована навсегда! Ключ больше нельзя использовать повторно.');
      await loadRequests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось активировать ключ.');
    } finally {
      setBusy(false);
    }
  };

  const copyKey = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      setKeyInput(code);
    }
  };

  return (
    <section className="mx-auto max-w-6xl px-4 sm:px-6 py-10 sm:py-12 space-y-12">
      <div>
        <p className="text-xs font-medium tracking-wider nc-accent-text mb-2">
          Оформление
        </p>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-white glow-text-red">
          Настройки и темы
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Выберите цветовую тему, активируйте радужную тему по одноразовому ключу или включите особую снежную тему «NoomiFroz🧊».
        </p>
      </div>

      {/* Main layout: Themes panel + Standalone special NoomiFroz🧊 card right beside it */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Themes Tab/Panel */}
        <div className="lg:col-span-8 rounded-xl border border-zinc-800/90 nc-card p-6 space-y-6">
          <div className="flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
            <h2 className="font-display text-lg font-bold text-white">
              Цветовые темы
            </h2>
            <span className="text-xs text-zinc-500">Сохраняется автоматически</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {COLOR_THEMES.map((opt) => {
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectTheme(opt.id)}
                  className={`flex items-center gap-4 rounded-xl border p-4 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-white/50 bg-white/[0.06] glow-red-sm'
                      : 'border-zinc-800/90 bg-black/30 hover:border-zinc-600'
                  }`}
                >
                  <div
                    className={`h-11 w-11 shrink-0 rounded-lg bg-gradient-to-br ${opt.swatch} ring-1 ring-white/15`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {opt.name}
                      </span>
                      {active && <Check className="h-4 w-4 text-emerald-400 shrink-0" />}
                    </div>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">{opt.description}</p>
                  </div>
                </button>
              );
            })}

            {/* Rainbow Theme Card (Key-gated) */}
            <div
              className={`sm:col-span-2 rounded-xl border p-5 space-y-4 ${
                theme === 'rainbow'
                  ? 'border-pink-400/70 bg-white/[0.06]'
                  : 'border-zinc-800/90 bg-black/35'
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-12 w-12 shrink-0 rounded-lg rainbow-preview-bar ring-1 ring-white/25" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">Радужная тема</span>
                      {!rainbowUnlocked && <Lock className="h-3.5 w-3.5 text-zinc-400" />}
                    </div>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Переливающиеся цвета радуги. Открывается по уникальному одноразовому ключу.
                    </p>
                  </div>
                </div>

                {rainbowUnlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelectTheme('rainbow')}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      theme === 'rainbow'
                        ? 'rainbow-preview-bar text-black'
                        : 'border border-pink-400/60 bg-pink-950/30 text-pink-200 hover:bg-pink-900/40'
                    }`}
                  >
                    {theme === 'rainbow' ? 'Активна' : 'Включить'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busy || Boolean(pendingReq)}
                    onClick={handleRequestKey}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-pink-500/60 bg-pink-950/35 px-4 py-2 text-xs font-semibold text-pink-200 hover:bg-pink-900/45 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    {pendingReq ? 'Запрос отправлен' : 'Попросить ключ у главного админа'}
                  </button>
                )}
              </div>

              {!rainbowUnlocked && (
                <div className="space-y-3 pt-3 border-t border-zinc-800/80">
                  {approvedReqWithKey && (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-lg border border-emerald-700/60 bg-emerald-950/30 px-4 py-3">
                      <div className="min-w-0">
                        <div className="text-[11px] text-emerald-300 font-medium">
                          Главный админ выдал вам одноразовый ключ:
                        </div>
                        <div className="font-mono text-sm font-bold text-white tracking-wider mt-0.5">
                          {approvedReqWithKey.issuedKey}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyKey(approvedReqWithKey.issuedKey)}
                          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-200 hover:text-white cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          {copiedCode === approvedReqWithKey.issuedKey ? 'Скопировано' : 'Копировать'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => handleActivateKey(e, approvedReqWithKey.issuedKey)}
                          className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 cursor-pointer"
                        >
                          Активировать
                        </button>
                      </div>
                    </div>
                  )}

                  {!isGoogle ? (
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-zinc-400">
                      <span>Чтобы попросить и активировать ключ, войдите через Google.</span>
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="inline-flex items-center gap-1.5 rounded-lg nc-accent-bg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <LogIn className="h-3.5 w-3.5" />
                        Войти через Google
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => handleActivateKey(e)} className="flex flex-col sm:flex-row gap-2.5">
                      <div className="relative flex-1">
                        <KeyRound className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" />
                        <input
                          type="text"
                          value={keyInput}
                          onChange={(e) => setKeyInput(e.target.value.toUpperCase())}
                          placeholder="Введите ключ (NC-XXXX-XXXX-XXXX)"
                          className="w-full rounded-lg border border-zinc-800 bg-[#07070a] py-2 pl-9 pr-3 font-mono text-xs sm:text-sm text-white placeholder:text-zinc-500 focus:border-pink-500 focus:outline-none tracking-wide"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={busy}
                        className="rounded-lg nc-accent-bg px-5 py-2 text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Активировать ключ
                      </button>
                    </form>
                  )}

                  {error && (
                    <div className="rounded-lg border border-red-800/70 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300">
                      {error}
                    </div>
                  )}
                  {notice && (
                    <div className="rounded-lg border border-emerald-800/70 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-300">
                      {notice}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Standalone Special Theme Card RIGHT BESIDE the main themes list: NoomiFroz🧊 */}
        <div
          className={`lg:col-span-4 rounded-xl border p-6 flex flex-col justify-between relative overflow-hidden transition-all ${
            theme === 'noomifroz'
              ? 'border-sky-200/80 bg-gradient-to-b from-sky-900/55 via-[#0b1f33] to-[#06121f] shadow-[0_0_40px_-8px_rgba(125,211,252,0.6)]'
              : 'border-sky-500/40 bg-gradient-to-b from-sky-950/45 via-[#0a1826] to-[#070f18] hover:border-sky-300/70'
          }`}
        >
          <div className="relative space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-200 tracking-wide">
                Особая тема
              </span>
              <Snowflake className="h-5 w-5 text-sky-200" />
            </div>

            <h2 className="font-display text-2xl font-bold text-white drop-shadow-[0_0_16px_rgba(186,230,253,0.6)]">
              NoomiFroz🧊
            </h2>

            <p className="text-sm text-sky-100/80 leading-relaxed">
              Превращает весь сайт в ледяную зимнюю арену: морозные карточки, холодное сияние льда и настоящий снегопад с неба по всему экрану.
            </p>

            {/* Icy mini preview bar */}
            <div className="rounded-lg border border-sky-200/30 bg-sky-200/10 p-3.5 text-xs text-sky-100 flex items-center justify-between">
              <span>Эффект снежинок</span>
              <span className="font-mono text-sky-200">
                {theme === 'noomifroz' ? 'Включено' : 'Готово'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTheme(theme === 'noomifroz' ? 'crimson' : 'noomifroz')}
            className={`mt-6 w-full inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-bold transition-all cursor-pointer ${
              theme === 'noomifroz'
                ? 'bg-sky-200 text-sky-950 hover:bg-white shadow-[0_0_24px_rgba(186,230,253,0.55)]'
                : 'bg-sky-500 text-white hover:bg-sky-400 shadow-[0_0_24px_-4px_rgba(56,189,248,0.6)]'
            }`}
          >
            <Snowflake className="h-4 w-4" />
            {theme === 'noomifroz' ? 'Выключить NoomiFroz' : 'Включить NoomiFroz🧊'}
          </button>
        </div>
      </div>

      {/* Frames Legend */}
      <div className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-bold text-white">Рамки за баллы и роли</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Рамки автоматически появляются вокруг вашей аватарки на подиуме, в таблице, батлах и профиле.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {FRAME_LEGEND.map((item) => (
            <div
              key={item.title}
              className="flex items-center gap-3.5 rounded-xl border border-zinc-800/80 nc-card p-4"
            >
              <AvatarImg
                src={currentPlayer?.avatarUrl || DEFAULT_AVATAR_URL}
                alt={item.title}
                className="w-11 h-11"
                roundedClassName="rounded-lg"
                frameClassName={item.frameClass}
              />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-white truncate">
                  {item.title}
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">{item.requirement}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
