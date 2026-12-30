import { Timestamp } from 'firebase/firestore';
import defaultAvatarImg from './assets/images/default_avatar_crest_1798657252132.jpg';
import heroBgImg from './assets/images/noomiclone_hero_bg_1798657252119.jpg';

export const OWNER_ADMIN_EMAIL = 'xcodewill75@gmail.com';
export const DEFAULT_AVATAR_URL = defaultAvatarImg;
export const HERO_BG_URL = heroBgImg;

export const LIMITS = {
  NICKNAME_MIN: 1,
  NICKNAME_MAX: 32,
  TAG_MAX: 24,
  AVATAR_URL_MAX: 65000,
  TRICK_TITLE_MIN: 2,
  TRICK_TITLE_MAX: 100,
  BATTLE_TITLE_MIN: 2,
  BATTLE_TITLE_MAX: 100,
  VIDEO_URL_MIN: 8,
  VIDEO_URL_MAX: 500,
  ADMIN_NOTE_MAX: 300,
  HARDEST_MAX: 120,
  BAN_REASON_MAX: 200,
  KEY_CODE_LEN: 17,
  TRICK_POINTS_MAX: 100000,
  PLAYER_POINTS_MAX: 10000000,
} as const;

export const URL_REGEX = /^https?:\/\/.+/i;
export const RAINBOW_KEY_REGEX = /^NC-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export type TrickStatus = 'pending' | 'approved' | 'rejected';
export type AdminTier = 'none' | 'junior' | 'admin' | 'owner';
export type DisplayRole = 'player' | 'junior' | 'admin' | 'owner';
export type BattleStatus = 'invited' | 'accepted' | 'ready' | 'completed' | 'declined';
export type KeyRequestStatus = 'pending' | 'approved' | 'rejected';

export type ActiveTab = 'tierlist' | 'battles' | 'submit' | 'profile' | 'settings' | 'admin';

export type ThemeId =
  | 'crimson'
  | 'emerald'
  | 'violet'
  | 'amber'
  | 'ocean'
  | 'rainbow'
  | 'noomifroz';

export interface Player {
  uid: string;
  nickname: string;
  tag: string;
  avatarUrl: string;
  points: number;
  hardestTrick: string;
  hardestPoints: number;
  approvedCount: number;
  displayRole?: DisplayRole;
  rainbowUnlocked?: boolean;
  rainbowKeyUsed?: string;
  selectedTheme?: ThemeId;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Trick {
  id: string;
  playerId: string;
  playerName: string;
  title: string;
  videoUrl: string;
  status: TrickStatus;
  points: number;
  adminNote: string;
  reviewedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Battle {
  id: string;
  title: string;
  player1Id: string;
  player1Name: string;
  player2Id: string;
  player2Name: string;
  player1Trick: string;
  player1VideoUrl: string;
  player2Trick: string;
  player2VideoUrl: string;
  status: BattleStatus;
  winnerId: string;
  awardedPoints: number;
  adminNote: string;
  judgedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminRecord {
  uid: string;
  role?: 'admin' | 'junior';
  grantedBy: string;
  createdAt: Timestamp | null;
}

export interface BanRecord {
  uid: string;
  nickname: string;
  reason: string;
  bannedBy: string;
  createdAt: Timestamp | null;
}

export interface KeyRequest {
  id: string;
  playerId: string;
  playerName: string;
  status: KeyRequestStatus;
  issuedKey: string;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RainbowKey {
  code: string;
  targetUid: string;
  status: 'active' | 'used';
  createdBy: string;
  usedBy: string;
  createdAt: Timestamp | null;
  usedAt?: Timestamp | null;
}

export interface GuestSession {
  nickname: string;
  tag: string;
  avatarUrl: string;
}

export interface AuthState {
  ready: boolean;
  mode: 'loading' | 'google' | 'guest' | 'none';
  uid: string | null;
  email: string | null;
  emailVerified: boolean;
  adminTier: AdminTier;
  isAdmin: boolean; // true for owner, admin, AND junior (sees Admin tab)
  isFullAdmin: boolean; // true for owner & admin
  isOwner: boolean; // true for xcodewill75@gmail.com only
  isBanned: boolean;
  banReason: string;
}
