import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AdminRecord,
  AdminTier,
  BanRecord,
  Battle,
  DisplayRole,
  KeyRequest,
  LIMITS,
  OWNER_ADMIN_EMAIL,
  Player,
  RAINBOW_KEY_REGEX,
  RainbowKey,
  ThemeId,
  Trick,
} from '../types';
import { normalizeHttpUrl } from './avatar';

function clampString(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function toSafeInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

const KEY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomGroup(len: number): string {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < len; i++) {
    out += KEY_CHARS[arr[i] % KEY_CHARS.length];
  }
  return out;
}

export async function generateUniqueRainbowKeyCode(): Promise<string> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = `NC-${randomGroup(4)}-${randomGroup(4)}-${randomGroup(4)}`;
    const existingSnap = await getDoc(doc(db, 'rainbowKeys', code));
    if (!existingSnap.exists()) {
      return code;
    }
  }
  throw new Error('Не удалось сгенерировать уникальный ключ. Попробуйте ещё раз.');
}

export async function checkIsBanned(
  user: User,
): Promise<{ isBanned: boolean; reason: string }> {
  if (!user.emailVerified) {
    return { isBanned: false, reason: '' };
  }
  const path = `bans/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'bans', user.uid));
    if (!snap.exists()) {
      return { isBanned: false, reason: '' };
    }
    const data = snap.data() as BanRecord;
    return { isBanned: true, reason: data.reason || '' };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensurePlayerProfile(user: User): Promise<Player> {
  const uid = user.uid;
  const isOwner = Boolean(user.emailVerified && user.email === OWNER_ADMIN_EMAIL);
  const playerPath = `players/${uid}`;
  const privatePath = `userPrivate/${uid}`;

  try {
    const playerRef = doc(db, 'players', uid);
    const snap = await getDoc(playerRef);

    let player: Player;
    if (!snap.exists()) {
      const baseName = clampString(
        user.displayName || user.email?.split('@')[0] || 'Игрок',
        LIMITS.NICKNAME_MAX,
      );
      const newDoc = {
        uid,
        nickname: baseName || 'Игрок',
        tag: '',
        avatarUrl: '',
        points: 0,
        hardestTrick: '',
        hardestPoints: 0,
        approvedCount: 0,
        displayRole: isOwner ? 'owner' : 'player',
        rainbowUnlocked: isOwner,
        rainbowKeyUsed: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(playerRef, newDoc);
      const freshSnap = await getDoc(playerRef);
      player = freshSnap.data() as Player;
    } else {
      player = snap.data() as Player;
      // Ensure owner profile always carries owner displayRole & unlocked rainbow theme
      if (isOwner && (player.displayRole !== 'owner' || !player.rainbowUnlocked)) {
        try {
          await updateDoc(playerRef, {
            displayRole: 'owner',
            rainbowUnlocked: true,
            updatedAt: serverTimestamp(),
          });
          const freshSnap = await getDoc(playerRef);
          if (freshSnap.exists()) {
            player = freshSnap.data() as Player;
          }
        } catch (ownerSyncErr) {
          console.warn('Owner role backfill skipped:', ownerSyncErr);
        }
      }
    }

    if (user.email) {
      try {
        const privRef = doc(db, 'userPrivate', uid);
        const privSnap = await getDoc(privRef);
        if (!privSnap.exists()) {
          await setDoc(privRef, {
            uid,
            email: clampString(user.email, 200),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (privSnap.data().email !== user.email) {
          await updateDoc(privRef, {
            email: clampString(user.email, 200),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (privErr) {
        console.warn(`Secondary ${privatePath} sync failed:`, privErr);
      }
    }

    return player;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, playerPath);
  }
}

export async function checkIsAdmin(
  user: User,
): Promise<{ adminTier: AdminTier; isAdmin: boolean; isFullAdmin: boolean; isOwner: boolean }> {
  const isOwner = Boolean(user.emailVerified && user.email === OWNER_ADMIN_EMAIL);
  if (isOwner) {
    return { adminTier: 'owner', isAdmin: true, isFullAdmin: true, isOwner: true };
  }
  if (!user.emailVerified) {
    return { adminTier: 'none', isAdmin: false, isFullAdmin: false, isOwner: false };
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    if (!snap.exists()) {
      return { adminTier: 'none', isAdmin: false, isFullAdmin: false, isOwner: false };
    }
    const rec = snap.data() as AdminRecord;
    const role = rec.role === 'junior' ? 'junior' : 'admin';
    return {
      adminTier: role,
      isAdmin: true,
      isFullAdmin: role === 'admin',
      isOwner: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribePlayers(
  onData: (players: Player[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'players';
  const q = query(
    collection(db, path),
    where('points', '>=', 0),
    orderBy('points', 'desc'),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: Player[] = snapshot.docs.map((d) => d.data() as Player);
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export async function updateMyPlayerProfile(
  uid: string,
  payload: { nickname: string; tag: string; avatarUrl: string },
): Promise<void> {
  const path = `players/${uid}`;
  const rawAvatar = payload.avatarUrl.trim();
  const safeAvatar = rawAvatar.startsWith('data:')
    ? rawAvatar.slice(0, LIMITS.AVATAR_URL_MAX)
    : normalizeHttpUrl(rawAvatar).slice(0, LIMITS.AVATAR_URL_MAX);

  try {
    await updateDoc(doc(db, 'players', uid), {
      nickname: clampString(payload.nickname, LIMITS.NICKNAME_MAX) || 'Игрок',
      tag: clampString(payload.tag, LIMITS.TAG_MAX),
      avatarUrl: safeAvatar,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateMyTheme(uid: string, theme: ThemeId): Promise<void> {
  const path = `players/${uid}`;
  try {
    await updateDoc(doc(db, 'players', uid), {
      selectedTheme: theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitTrick(
  player: Player,
  title: string,
  videoUrl: string,
): Promise<string> {
  const newRef = doc(collection(db, 'tricks'));
  const path = `tricks/${newRef.id}`;
  try {
    await setDoc(newRef, {
      id: newRef.id,
      playerId: player.uid,
      playerName: clampString(player.nickname, LIMITS.NICKNAME_MAX) || 'Игрок',
      title: clampString(title, LIMITS.TRICK_TITLE_MAX),
      videoUrl: clampString(normalizeHttpUrl(videoUrl), LIMITS.VIDEO_URL_MAX),
      status: 'pending',
      points: 0,
      adminNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchApprovedTricksForPlayer(playerId: string): Promise<Trick[]> {
  const path = 'tricks';
  try {
    const q = query(
      collection(db, path),
      where('playerId', '==', playerId),
      where('status', '==', 'approved'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Trick)
      .sort((a, b) => (b.points || 0) - (a.points || 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyTricks(uid: string): Promise<Trick[]> {
  const path = 'tricks';
  try {
    const q = query(collection(db, path), where('playerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Trick)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deletePendingTrick(trickId: string): Promise<void> {
  const path = `tricks/${trickId}`;
  try {
    await deleteDoc(doc(db, 'tricks', trickId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllTricksAdmin(): Promise<Trick[]> {
  const path = 'tricks';
  try {
    const q = query(collection(db, path), limit(150));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as Trick)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function computePlayerStats(playerId: string, overrideTrick?: Trick, excludeTrickId?: string) {
  const q = query(
    collection(db, 'tricks'),
    where('playerId', '==', playerId),
    where('status', '==', 'approved'),
    limit(150),
  );
  const snap = await getDocs(q);
  const approvedList: Trick[] = [];
  for (const d of snap.docs) {
    const t = d.data() as Trick;
    if (excludeTrickId && t.id === excludeTrickId) continue;
    if (overrideTrick && t.id === overrideTrick.id) continue;
    approvedList.push(t);
  }
  if (overrideTrick && overrideTrick.status === 'approved') {
    approvedList.push(overrideTrick);
  }

  let totalPoints = 0;
  let hardestTrick = '';
  let hardestPoints = 0;
  for (const t of approvedList) {
    totalPoints += t.points || 0;
    if ((t.points || 0) >= hardestPoints && t.title) {
      hardestPoints = t.points || 0;
      hardestTrick = t.title;
    }
  }

  return {
    points: toSafeInt(totalPoints, 0, LIMITS.PLAYER_POINTS_MAX),
    hardestTrick: clampString(hardestTrick, LIMITS.HARDEST_MAX),
    hardestPoints: toSafeInt(hardestPoints, 0, 1000000),
    approvedCount: toSafeInt(approvedList.length, 0, 10000),
  };
}

export async function approveTrickAdmin(
  trick: Trick,
  pointsAwarded: number,
  adminUid: string,
  adminNote: string,
  forceHardest: boolean,
): Promise<void> {
  const cleanPoints = toSafeInt(pointsAwarded, 0, LIMITS.TRICK_POINTS_MAX);
  const cleanNote = clampString(adminNote, LIMITS.ADMIN_NOTE_MAX);
  const path = `tricks/${trick.id}`;

  try {
    const updatedTrick: Trick = {
      ...trick,
      status: 'approved',
      points: cleanPoints,
      adminNote: cleanNote,
      reviewedBy: adminUid,
    };

    const playerRef = doc(db, 'players', trick.playerId);
    const [playerSnap, stats] = await Promise.all([
      getDoc(playerRef),
      computePlayerStats(trick.playerId, updatedTrick),
    ]);

    if (forceHardest) {
      stats.hardestTrick = clampString(trick.title, LIMITS.HARDEST_MAX);
      stats.hardestPoints = cleanPoints;
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'tricks', trick.id), {
      status: 'approved',
      points: cleanPoints,
      adminNote: cleanNote,
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    if (playerSnap.exists()) {
      const existingData = playerSnap.data() as Player;
      const oldTrickPts = trick.status === 'approved' ? trick.points || 0 : 0;
      // Preserve any bonus points earned from battles
      const basePoints = Math.max(existingData.points + (cleanPoints - oldTrickPts), stats.points);
      batch.update(playerRef, {
        points: toSafeInt(basePoints, 0, LIMITS.PLAYER_POINTS_MAX),
        hardestTrick: stats.hardestTrick,
        hardestPoints: stats.hardestPoints,
        approvedCount: stats.approvedCount,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectTrickAdmin(
  trick: Trick,
  adminUid: string,
  adminNote: string,
): Promise<void> {
  const path = `tricks/${trick.id}`;
  try {
    const wasApproved = trick.status === 'approved';
    const batch = writeBatch(db);
    batch.update(doc(db, 'tricks', trick.id), {
      status: 'rejected',
      points: 0,
      adminNote: clampString(adminNote, LIMITS.ADMIN_NOTE_MAX),
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    if (wasApproved) {
      const playerRef = doc(db, 'players', trick.playerId);
      const [playerSnap, stats] = await Promise.all([
        getDoc(playerRef),
        computePlayerStats(trick.playerId, undefined, trick.id),
      ]);
      if (playerSnap.exists()) {
        const existingData = playerSnap.data() as Player;
        const nextPoints = Math.max(0, existingData.points - (trick.points || 0));
        batch.update(playerRef, {
          points: toSafeInt(nextPoints, 0, LIMITS.PLAYER_POINTS_MAX),
          hardestTrick: stats.hardestTrick,
          hardestPoints: stats.hardestPoints,
          approvedCount: stats.approvedCount,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTrickAdmin(trick: Trick): Promise<void> {
  const path = `tricks/${trick.id}`;
  try {
    const wasApproved = trick.status === 'approved';
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tricks', trick.id));
    if (wasApproved) {
      const playerRef = doc(db, 'players', trick.playerId);
      const [playerSnap, stats] = await Promise.all([
        getDoc(playerRef),
        computePlayerStats(trick.playerId, undefined, trick.id),
      ]);
      if (playerSnap.exists()) {
        const existingData = playerSnap.data() as Player;
        const nextPoints = Math.max(0, existingData.points - (trick.points || 0));
        batch.update(playerRef, {
          points: toSafeInt(nextPoints, 0, LIMITS.PLAYER_POINTS_MAX),
          hardestTrick: stats.hardestTrick,
          hardestPoints: stats.hardestPoints,
          approvedCount: stats.approvedCount,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updatePlayerAdmin(
  playerId: string,
  updates: {
    points: number;
    hardestTrick: string;
    hardestPoints: number;
  },
): Promise<void> {
  const path = `players/${playerId}`;
  try {
    await updateDoc(doc(db, 'players', playerId), {
      points: toSafeInt(updates.points, 0, LIMITS.PLAYER_POINTS_MAX),
      hardestTrick: clampString(updates.hardestTrick, LIMITS.HARDEST_MAX),
      hardestPoints: toSafeInt(updates.hardestPoints, 0, 1000000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAdminsList(): Promise<AdminRecord[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as AdminRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOwnerUidAdmin(): Promise<string | null> {
  const path = 'userPrivate';
  try {
    const q = query(
      collection(db, path),
      where('email', '==', OWNER_ADMIN_EMAIL),
      limit(1),
    );
    const snap = await getDocs(q);
    if (snap.empty) return null;
    return snap.docs[0].id;
  } catch {
    return null;
  }
}

export async function fetchBansList(): Promise<BanRecord[]> {
  const path = 'bans';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as BanRecord)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function kickPlayerAdmin(
  player: Player,
  adminUid: string,
  options: { ban: boolean; reason?: string },
): Promise<number> {
  const path = `players/${player.uid}`;
  try {
    const tricksQuery = query(
      collection(db, 'tricks'),
      where('playerId', '==', player.uid),
      limit(150),
    );
    const [tricksSnap, adminSnap, privSnap] = await Promise.all([
      getDocs(tricksQuery),
      getDoc(doc(db, 'admins', player.uid)),
      getDoc(doc(db, 'userPrivate', player.uid)),
    ]);

    const batch = writeBatch(db);
    for (const d of tricksSnap.docs) {
      batch.delete(d.ref);
    }
    if (adminSnap.exists()) batch.delete(adminSnap.ref);
    if (privSnap.exists()) batch.delete(privSnap.ref);
    batch.delete(doc(db, 'players', player.uid));

    if (options.ban) {
      batch.set(doc(db, 'bans', player.uid), {
        uid: player.uid,
        nickname: clampString(player.nickname, LIMITS.NICKNAME_MAX) || 'Игрок',
        reason: clampString(options.reason ?? '', LIMITS.BAN_REASON_MAX),
        bannedBy: adminUid,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    return tricksSnap.size;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function unbanPlayerAdmin(targetUid: string): Promise<void> {
  const path = `bans/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'bans', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Sets a player's role ('junior' | 'admin' | 'player') atomically in /admins and /players.displayRole
 */
export async function setPlayerAdminRole(
  targetUid: string,
  nextRole: 'player' | 'junior' | 'admin',
  currentAdminUid: string,
): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    const adminRef = doc(db, 'admins', targetUid);
    const playerRef = doc(db, 'players', targetUid);
    const existingAdmin = await getDoc(adminRef);

    const batch = writeBatch(db);
    if (nextRole === 'player') {
      if (existingAdmin.exists()) batch.delete(adminRef);
    } else if (existingAdmin.exists()) {
      batch.update(adminRef, { role: nextRole });
    } else {
      batch.set(adminRef, {
        uid: targetUid,
        role: nextRole,
        grantedBy: currentAdminUid,
        createdAt: serverTimestamp(),
      });
    }
    batch.update(playerRef, {
      displayRole: nextRole as DisplayRole,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ==========================================
// BATTLES / DUELS
// ==========================================

export function subscribeBattles(
  onData: (battles: Battle[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'battles';
  const q = query(
    collection(db, path),
    where('status', 'in', ['invited', 'accepted', 'ready', 'completed', 'declined']),
    limit(100),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => d.data() as Battle)
        .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    },
  );
}

export async function createBattle(
  player1: Player,
  player2: Player,
  title: string,
): Promise<string> {
  const newRef = doc(collection(db, 'battles'));
  const path = `battles/${newRef.id}`;
  try {
    await setDoc(newRef, {
      id: newRef.id,
      title: clampString(title, LIMITS.BATTLE_TITLE_MAX),
      player1Id: player1.uid,
      player1Name: clampString(player1.nickname, LIMITS.NICKNAME_MAX) || 'Игрок 1',
      player2Id: player2.uid,
      player2Name: clampString(player2.nickname, LIMITS.NICKNAME_MAX) || 'Игрок 2',
      player1Trick: '',
      player1VideoUrl: '',
      player2Trick: '',
      player2VideoUrl: '',
      status: 'invited',
      winnerId: '',
      awardedPoints: 0,
      adminNote: '',
      judgedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondToBattle(
  battleId: string,
  accept: boolean,
): Promise<void> {
  const path = `battles/${battleId}`;
  try {
    await updateDoc(doc(db, 'battles', battleId), {
      status: accept ? 'accepted' : 'declined',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitBattleEntry(
  battle: Battle,
  playerUid: string,
  trickTitle: string,
  videoUrl: string,
): Promise<void> {
  const path = `battles/${battle.id}`;
  const cleanUrl = clampString(normalizeHttpUrl(videoUrl), LIMITS.VIDEO_URL_MAX);
  const cleanTrick = clampString(trickTitle, LIMITS.TRICK_TITLE_MAX);
  const isP1 = battle.player1Id === playerUid;
  const otherSubmitted = isP1
    ? Boolean(battle.player2VideoUrl && battle.player2VideoUrl.length >= 8)
    : Boolean(battle.player1VideoUrl && battle.player1VideoUrl.length >= 8);

  try {
    const updates = isP1
      ? {
          player1Trick: cleanTrick,
          player1VideoUrl: cleanUrl,
          status: otherSubmitted ? 'ready' : 'accepted',
          updatedAt: serverTimestamp(),
        }
      : {
          player2Trick: cleanTrick,
          player2VideoUrl: cleanUrl,
          status: otherSubmitted ? 'ready' : 'accepted',
          updatedAt: serverTimestamp(),
        };

    await updateDoc(doc(db, 'battles', battle.id), updates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function judgeBattleAdmin(
  battle: Battle,
  winnerId: string,
  awardedPoints: number,
  adminUid: string,
  adminNote: string,
): Promise<void> {
  const path = `battles/${battle.id}`;
  const cleanPoints = toSafeInt(awardedPoints, 0, LIMITS.TRICK_POINTS_MAX);
  const cleanNote = clampString(adminNote, LIMITS.ADMIN_NOTE_MAX);

  try {
    const winnerRef = doc(db, 'players', winnerId);
    const winnerSnap = await getDoc(winnerRef);

    const batch = writeBatch(db);
    batch.update(doc(db, 'battles', battle.id), {
      status: 'completed',
      winnerId,
      awardedPoints: cleanPoints,
      adminNote: cleanNote,
      judgedBy: adminUid,
      updatedAt: serverTimestamp(),
    });

    if (winnerSnap.exists() && cleanPoints > 0) {
      const wData = winnerSnap.data() as Player;
      batch.update(winnerRef, {
        points: toSafeInt((wData.points || 0) + cleanPoints, 0, LIMITS.PLAYER_POINTS_MAX),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBattle(battleId: string): Promise<void> {
  const path = `battles/${battleId}`;
  try {
    await deleteDoc(doc(db, 'battles', battleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ==========================================
// RAINBOW THEME KEYS & REQUESTS
// ==========================================

export async function requestRainbowKey(player: Player): Promise<string> {
  const newRef = doc(collection(db, 'keyRequests'));
  const path = `keyRequests/${newRef.id}`;
  try {
    await setDoc(newRef, {
      id: newRef.id,
      playerId: player.uid,
      playerName: clampString(player.nickname, LIMITS.NICKNAME_MAX) || 'Игрок',
      status: 'pending',
      issuedKey: '',
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyKeyRequests(uid: string): Promise<KeyRequest[]> {
  const path = 'keyRequests';
  try {
    const q = query(collection(db, path), where('playerId', '==', uid), limit(20));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as KeyRequest)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllKeyRequestsOwner(): Promise<KeyRequest[]> {
  const path = 'keyRequests';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as KeyRequest)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllRainbowKeysOwner(): Promise<RainbowKey[]> {
  const path = 'rainbowKeys';
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs
      .map((d) => d.data() as RainbowKey)
      .sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveKeyRequestOwner(
  req: KeyRequest,
  ownerUid: string,
  adminNote: string,
): Promise<string> {
  const path = `keyRequests/${req.id}`;
  try {
    const code = await generateUniqueRainbowKeyCode();
    const batch = writeBatch(db);
    batch.set(doc(db, 'rainbowKeys', code), {
      code,
      targetUid: req.playerId,
      status: 'active',
      createdBy: ownerUid,
      usedBy: '',
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'keyRequests', req.id), {
      status: 'approved',
      issuedKey: code,
      adminNote: clampString(adminNote, 200),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectKeyRequestOwner(
  req: KeyRequest,
  adminNote: string,
): Promise<void> {
  const path = `keyRequests/${req.id}`;
  try {
    await updateDoc(doc(db, 'keyRequests', req.id), {
      status: 'rejected',
      adminNote: clampString(adminNote, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createManualRainbowKeyOwner(
  ownerUid: string,
  targetUid: string,
): Promise<string> {
  const code = await generateUniqueRainbowKeyCode();
  const path = `rainbowKeys/${code}`;
  try {
    await setDoc(doc(db, 'rainbowKeys', code), {
      code,
      targetUid: targetUid.trim(),
      status: 'active',
      createdBy: ownerUid,
      usedBy: '',
      createdAt: serverTimestamp(),
    });
    return code;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteRainbowKeyOwner(code: string): Promise<void> {
  const path = `rainbowKeys/${code}`;
  try {
    await deleteDoc(doc(db, 'rainbowKeys', code));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function redeemRainbowKey(uid: string, rawCode: string): Promise<void> {
  const code = rawCode.trim().toUpperCase();
  if (!RAINBOW_KEY_REGEX.test(code)) {
    throw new Error('Неверный формат ключа. Пример: NC-7K9P-M2XQ-4R8V');
  }

  const keyRef = doc(db, 'rainbowKeys', code);
  try {
    const keySnap = await getDoc(keyRef);
    if (!keySnap.exists()) {
      throw new Error('Такого ключа не существует.');
    }
    const keyData = keySnap.data() as RainbowKey;
    if (keyData.status !== 'active') {
      throw new Error('Этот ключ уже был использован (1 активация).');
    }
    if (keyData.targetUid && keyData.targetUid !== uid) {
      throw new Error('Этот ключ выдан для другого игрока.');
    }

    const batch = writeBatch(db);
    batch.update(keyRef, {
      status: 'used',
      usedBy: uid,
      usedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'players', uid), {
      rainbowUnlocked: true,
      rainbowKeyUsed: code,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('не существует') ||
        error.message.includes('уже был использован') ||
        error.message.includes('для другого игрока') ||
        error.message.includes('Неверный формат'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `rainbowKeys/${code}`);
  }
}
