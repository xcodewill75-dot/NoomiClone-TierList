import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, getCountFromServer, query, where } from 'firebase/firestore';
import { AlertCircle, X } from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { BattlesView } from './components/BattlesView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { LeaderboardTable } from './components/LeaderboardTable';
import { PlayerDetailModal } from './components/PlayerDetailModal';
import { PodiumShowcase } from './components/PodiumShowcase';
import { ProfileView } from './components/ProfileView';
import { SettingsView } from './components/SettingsView';
import { SnowfallOverlay } from './components/SnowfallOverlay';
import { SubmitTrickView } from './components/SubmitTrickView';
import { auth, db, googleProvider } from './firebase';
import {
  checkIsAdmin,
  checkIsBanned,
  ensurePlayerProfile,
  subscribePlayers,
  updateMyTheme,
} from './lib/db';
import {
  ActiveTab,
  AuthState,
  GuestSession,
  OWNER_ADMIN_EMAIL,
  Player,
  ThemeId,
} from './types';

const THEME_STORAGE_KEY = 'noomiclone_theme_v1';
const TAB_STORAGE_KEY = 'noomiclone_tab_v1';
const VALID_THEMES: ThemeId[] = [
  'crimson',
  'emerald',
  'violet',
  'amber',
  'ocean',
  'rainbow',
  'noomifroz',
];
const VALID_TABS: ActiveTab[] = [
  'tierlist',
  'battles',
  'submit',
  'profile',
  'settings',
  'admin',
];

function readInitialTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemeId | null;
    if (saved && VALID_THEMES.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'crimson';
}

function readInitialTab(): ActiveTab {
  try {
    const saved = sessionStorage.getItem(TAB_STORAGE_KEY) as ActiveTab | null;
    if (saved && VALID_TABS.includes(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'tierlist';
}

function AppShell() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(readInitialTab);
  const [theme, setTheme] = useState<ThemeId>(readInitialTheme);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [authState, setAuthState] = useState<AuthState>({
    ready: false,
    mode: 'loading',
    uid: null,
    email: null,
    emailVerified: false,
    adminTier: 'none',
    isAdmin: false,
    isFullAdmin: false,
    isOwner: false,
    isBanned: false,
    banReason: '',
  });

  const [guestSession, setGuestSession] = useState<GuestSession>({
    nickname: 'Гость',
    tag: '',
    avatarUrl: '',
  });

  const [players, setPlayers] = useState<Player[]>([]);
  const [playersLoading, setPlayersLoading] = useState(true);
  const [selectedPlayer, setSelectedPlayer] = useState<{
    player: Player;
    rank: number;
  } | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const hydratedThemeUidRef = useRef<string | null>(null);

  // Sync theme attribute to <html> and localStorage
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Persist active tab across reloads within the same tab session
  useEffect(() => {
    try {
      sessionStorage.setItem(TAB_STORAGE_KEY, activeTab);
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);

  // Live public leaderboard subscription
  useEffect(() => {
    const unsubscribe = subscribePlayers(
      (list) => {
        setPlayers(list);
        setPlayersLoading(false);
      },
      () => {
        setPlayersLoading(false);
        setBannerError('Не удалось загрузить рейтинг. Обновите страницу.');
      },
    );
    return unsubscribe;
  }, []);

  // Close player modal if kicked live; update rank/frame live
  useEffect(() => {
    if (!selectedPlayer) return;
    const updatedIndex = players.findIndex((p) => p.uid === selectedPlayer.player.uid);
    if (updatedIndex === -1) {
      setSelectedPlayer(null);
    } else if (
      players[updatedIndex].updatedAt?.toMillis() !==
        selectedPlayer.player.updatedAt?.toMillis() ||
      updatedIndex + 1 !== selectedPlayer.rank
    ) {
      setSelectedPlayer({ player: players[updatedIndex], rank: updatedIndex + 1 });
    }
  }, [players, selectedPlayer?.player.uid]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setBannerError(null);
      if (user) {
        try {
          const ban = await checkIsBanned(user);
          if (ban.isBanned) {
            setAuthState({
              ready: true,
              mode: 'guest',
              uid: null,
              email: user.email,
              emailVerified: user.emailVerified,
              adminTier: 'none',
              isAdmin: false,
              isFullAdmin: false,
              isOwner: false,
              isBanned: true,
              banReason: ban.reason,
            });
            setBannerError(
              ban.reason
                ? `Ваш аккаунт заблокирован администратором. Причина: ${ban.reason}`
                : 'Ваш аккаунт заблокирован администратором и удалён из тирлиста.',
            );
            setActiveTab('tierlist');
            return;
          }

          await ensurePlayerProfile(user);
          const role = await checkIsAdmin(user);
          setAuthState({
            ready: true,
            mode: 'google',
            uid: user.uid,
            email: user.email,
            emailVerified: user.emailVerified,
            adminTier: role.adminTier,
            isAdmin: role.isAdmin,
            isFullAdmin: role.isFullAdmin,
            isOwner: role.isOwner,
            isBanned: false,
            banReason: '',
          });
        } catch (err) {
          console.error('Auth initialization error:', err);
          const isOwnerFallback = Boolean(
            user.emailVerified && user.email === OWNER_ADMIN_EMAIL,
          );
          setBannerError(
            'Не удалось синхронизировать часть данных профиля. Вы остались в аккаунте — попробуйте обновить страницу.',
          );
          setAuthState({
            ready: true,
            mode: 'google',
            uid: user.uid,
            email: user.email,
            emailVerified: user.emailVerified,
            adminTier: isOwnerFallback ? 'owner' : 'none',
            isAdmin: isOwnerFallback,
            isFullAdmin: isOwnerFallback,
            isOwner: isOwnerFallback,
            isBanned: false,
            banReason: '',
          });
        }
      } else {
        setAuthState((prev) => ({
          ready: true,
          mode: prev.mode === 'guest' ? 'guest' : 'none',
          uid: null,
          email: null,
          emailVerified: false,
          adminTier: 'none',
          isAdmin: false,
          isFullAdmin: false,
          isOwner: false,
          isBanned: false,
          banReason: '',
        }));
      }
    });
    return unsubscribe;
  }, []);

  const currentPlayer = useMemo(() => {
    if (authState.mode !== 'google' || !authState.uid) return null;
    return players.find((p) => p.uid === authState.uid) ?? null;
  }, [authState.mode, authState.uid, players]);

  // Hydrate saved theme from Firestore once per signed-in user session
  useEffect(() => {
    if (!authState.ready) return;
    if (authState.mode !== 'google' || !authState.uid) {
      hydratedThemeUidRef.current = null;
      return;
    }
    if (!currentPlayer) return;
    if (hydratedThemeUidRef.current === currentPlayer.uid) return;
    hydratedThemeUidRef.current = currentPlayer.uid;

    const remoteTheme = currentPlayer.selectedTheme;
    if (remoteTheme && VALID_THEMES.includes(remoteTheme)) {
      if (remoteTheme === 'rainbow' && !authState.isOwner && !currentPlayer.rainbowUnlocked) {
        return;
      }
      setTheme(remoteTheme);
    }
  }, [authState.ready, authState.mode, authState.uid, authState.isOwner, currentPlayer]);

  // If saved theme is rainbow but current user doesn't have it unlocked, fall back to crimson
  // Wait until auth AND players have loaded so reload never wipes an unlocked rainbow theme
  useEffect(() => {
    if (!authState.ready || playersLoading) return;
    if (authState.mode === 'google' && !currentPlayer) return;
    if (theme === 'rainbow') {
      const allowed = Boolean(authState.isOwner || currentPlayer?.rainbowUnlocked);
      if (!allowed) {
        setTheme('crimson');
      }
    }
  }, [
    authState.ready,
    authState.mode,
    authState.isOwner,
    playersLoading,
    currentPlayer,
    theme,
  ]);

  // Leave admin tab only after auth finishes if the user is not an admin
  useEffect(() => {
    if (authState.ready && activeTab === 'admin' && !authState.isAdmin) {
      setActiveTab('tierlist');
    }
  }, [authState.ready, authState.isAdmin, activeTab]);

  const handleSelectTheme = useCallback(
    (nextTheme: ThemeId) => {
      setTheme(nextTheme);
      if (authState.mode === 'google' && authState.uid && !authState.isBanned) {
        void updateMyTheme(authState.uid, nextTheme).catch((err) => {
          console.warn('Could not save theme to cloud:', err);
        });
      }
    },
    [authState.mode, authState.uid, authState.isBanned],
  );

  const refreshPendingCount = async () => {
    if (!authState.isAdmin) {
      setPendingCount(0);
      return;
    }
    try {
      const q = query(collection(db, 'tricks'), where('status', '==', 'pending'));
      const snap = await getCountFromServer(q);
      setPendingCount(snap.data().count);
    } catch {
      setPendingCount(0);
    }
  };

  useEffect(() => {
    void refreshPendingCount();
  }, [authState.isAdmin, players.length]);

  const totalPointsPool = useMemo(
    () => players.reduce((sum, p) => sum + (p.points || 0), 0),
    [players],
  );

  const handleGoogleLogin = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleContinueGuest = () => {
    setAuthState({
      ready: true,
      mode: 'guest',
      uid: null,
      email: null,
      emailVerified: false,
      adminTier: 'none',
      isAdmin: false,
      isFullAdmin: false,
      isOwner: false,
      isBanned: false,
      banReason: '',
    });
  };

  const handleSignOut = async () => {
    setBannerError(null);
    if (authState.mode === 'guest' && !auth.currentUser) {
      setGuestSession({ nickname: 'Гость', tag: '', avatarUrl: '' });
      setAuthState({
        ready: true,
        mode: 'none',
        uid: null,
        email: null,
        emailVerified: false,
        adminTier: 'none',
        isAdmin: false,
        isFullAdmin: false,
        isOwner: false,
        isBanned: false,
        banReason: '',
      });
      if (activeTab === 'admin') setActiveTab('tierlist');
      return;
    }
    await signOut(auth);
    setGuestSession({ nickname: 'Гость', tag: '', avatarUrl: '' });
    setAuthState({
      ready: true,
      mode: 'none',
      uid: null,
      email: null,
      emailVerified: false,
      adminTier: 'none',
      isAdmin: false,
      isFullAdmin: false,
      isOwner: false,
      isBanned: false,
      banReason: '',
    });
    setActiveTab('tierlist');
  };

  return (
    <div className="min-h-screen flex flex-col">
      <SnowfallOverlay active={theme === 'noomifroz'} />

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        authState={authState}
        theme={theme}
        pendingCount={pendingCount}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      {bannerError && (
        <div className="border-b border-red-900/70 bg-red-950/60">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 py-2.5 text-xs sm:text-sm text-red-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="h-4 w-4 text-red-400 shrink-0" />
              <span className="truncate sm:whitespace-normal">{bannerError}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              aria-label="Скрыть"
              className="rounded p-1 text-red-300 hover:bg-red-900/50 hover:text-white cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {authState.mode === 'loading' &&
        (activeTab === 'profile' ||
          activeTab === 'submit' ||
          activeTab === 'admin' ||
          activeTab === 'settings') ? (
          <div className="mx-auto max-w-4xl px-4 sm:px-6 py-20 text-center">
            <div className="mx-auto h-8 w-8 rounded-full border-2 border-zinc-700 border-t-red-500 animate-spin" />
            <p className="mt-4 text-sm text-zinc-400">Восстанавливаем ваш профиль...</p>
          </div>
        ) : (
          <>
            {activeTab === 'tierlist' && (
              <>
                <PodiumShowcase
                  topThree={players.slice(0, 3)}
                  totalPlayers={players.length}
                  totalPointsPool={totalPointsPool}
                  theme={theme}
                  onSelectPlayer={(player, rank) => setSelectedPlayer({ player, rank })}
                  onGoSubmit={() => setActiveTab('submit')}
                />
                <LeaderboardTable
                  players={players}
                  loading={playersLoading}
                  onSelectPlayer={(player, rank) => setSelectedPlayer({ player, rank })}
                />
              </>
            )}

            {activeTab === 'battles' && (
              <BattlesView
                authState={authState}
                currentPlayer={currentPlayer}
                players={players}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'submit' && (
              <SubmitTrickView
                authState={authState}
                currentPlayer={currentPlayer}
                onOpenAuth={() => setAuthModalOpen(true)}
                onSubmitted={() => {
                  void refreshPendingCount();
                }}
              />
            )}

            {activeTab === 'profile' && (
              <ProfileView
                authState={authState}
                currentPlayer={currentPlayer}
                guestSession={guestSession}
                onUpdateGuest={setGuestSession}
                onOpenAuth={() => setAuthModalOpen(true)}
                onProfileSaved={() => {}}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                theme={theme}
                onSelectTheme={handleSelectTheme}
                authState={authState}
                currentPlayer={currentPlayer}
                onOpenAuth={() => setAuthModalOpen(true)}
              />
            )}

            {activeTab === 'admin' && (
              <AdminPanel
                authState={authState}
                players={players}
                onRefreshBadge={refreshPendingCount}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t nc-accent-border bg-[#060608]/85 py-6">
        <div className="mx-auto flex max-w-6xl flex-col sm:flex-row items-center justify-between gap-3 px-4 sm:px-6 text-xs text-zinc-500">
          <span className="font-display font-semibold text-zinc-300">
            Noomi<span className="nc-accent-text">Clone</span> Tierlist
          </span>
          <span>
            {authState.mode === 'google'
              ? `Вход выполнен: ${authState.email ?? 'Google'}`
              : authState.isBanned
              ? 'Аккаунт заблокирован'
              : authState.mode === 'guest'
              ? 'Гостевой режим · изменения не сохраняются'
              : 'Войдите через Google, чтобы участвовать в рейтинге'}
          </span>
        </div>
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onGoogleLogin={handleGoogleLogin}
        onContinueGuest={handleContinueGuest}
      />

      <PlayerDetailModal
        player={selectedPlayer?.player ?? null}
        rank={selectedPlayer?.rank ?? null}
        onClose={() => setSelectedPlayer(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
