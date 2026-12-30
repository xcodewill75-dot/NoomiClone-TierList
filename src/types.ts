import { Timestamp } from 'firebase/firestore';
import defaultAvatarImg from './assets/images/default_avatar_crest_1798657252132.jpg';
import heroBgImg from './assets/images/noomiclone_hero_bg_1798657252119.jpg';

export const OWNER_ADMIN_EMAIL = 'xcodewill75@gmail.com';
export const DEFAULT_AVATAR_URL = defaultAvatarImg;
export const HERO_BG_URL = heroBgImg;

// Limits synced verbatim with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  NICKNAME_MIN: 1,
  NICKNAME_MAX: 32,
  TAG_MAX: 24,
  AVATAR_URL_MAX: 65000,
  TRICK_TITLE_MIN: 2,
  TRICK_TITLE_MAX: 100,
  VIDEO_URL_MIN: 8,
  VIDEO_URL_MAX: 500,
  ADMIN_NOTE_MAX: 300,
  HARDEST_MAX: 120,
  BAN_REASON_MAX: 200,
  TRICK_POINTS_MAX: 100000,
  PLAYER_POINTS_MAX: 10000000,
} as const;

export const URL_REGEX = /^https?:\/\/.+/i;

export type TrickStatus = 'pending' | 'approved' | 'rejected';

export type ActiveTab = 'tierlist' | 'submit' | 'profile' | 'admin';

export interface Player {
  uid: string;
  nickname: string;
  tag: string;
  avatarUrl: string;
  points: number;
  hardestTrick: string;
  hardestPoints: number;
  approvedCount: number;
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

export interface AdminRecord {
  uid: string;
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
  isAdmin: boolean;
  isOwner: boolean;
  isBanned: boolean;
  banReason: string;
}
