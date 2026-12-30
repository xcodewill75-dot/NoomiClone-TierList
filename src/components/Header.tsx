import { LogIn, LogOut, Menu, X } from 'lucide-react';
import { useState } from 'react';
import { ActiveTab, AuthState } from '../types';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  authState: AuthState;
  pendingCount: number;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function Header({
  activeTab,
  onSelectTab,
  authState,
  pendingCount,
  onOpenAuth,
  onSignOut,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'tierlist', label: 'Тирлист' },
    { id: 'submit', label: 'Добавить трюк' },
    { id: 'profile', label: 'Профиль' },
    ...(authState.isAdmin
      ? [
          {
            id: 'admin' as ActiveTab,
            label: pendingCount > 0 ? `Админка (${pendingCount})` : 'Админка',
          },
        ]
      : []),
  ];

  const handleNav = (tab: ActiveTab) => {
    onSelectTab(tab);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-red-950/60 bg-[#070709]/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => handleNav('tierlist')}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-white glow-text-red whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
        >
          Noomi<span className="text-red-500">Clone</span>
        </button>

        {/* Zone 2: Clean single-line typography nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.9)]" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-2 shrink-0">
          {authState.mode === 'google' || authState.mode === 'guest' ? (
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/80 px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:border-red-700/70 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-red-400" />
              {authState.mode === 'guest' ? 'Выйти из гостя' : 'Выйти'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-red-500 glow-red-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              Войти
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Открыть меню"
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900/70 text-zinc-200 hover:border-red-700/60 cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-red-950/60 bg-[#0b0b0f] px-4 py-3 space-y-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`block w-full text-left rounded-lg px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-red-950/50 text-white'
                    : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          {(authState.mode === 'google' || authState.mode === 'guest') && (
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onSignOut();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium text-red-400 hover:bg-red-950/30 cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              {authState.mode === 'guest' ? 'Выйти из гостя' : 'Выйти из аккаунта'}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
