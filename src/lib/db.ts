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
  BanRecord,
  LIMITS,
  OWNER_ADMIN_EMAIL,
  Player,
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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(playerRef, newDoc);
      const freshSnap = await getDoc(playerRef);
      player = freshSnap.data() as Player;
    } else {
      player = snap.data() as Player;
    }

    // Store private email in isolated collection
    if (user.email) {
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
    }

    return player;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${playerPath} / ${privatePath}`);
  }
}

export async function checkIsAdmin(user: User): Promise<{ isAdmin: boolean; isOwner: boolean }> {
  const isOwner = Boolean(user.emailVerified && user.email === OWNER_ADMIN_EMAIL);
  if (isOwner) {
    return { isAdmin: true, isOwner: true };
  }
  if (!user.emailVerified) {
    return { isAdmin: false, isOwner: false };
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return { isAdmin: snap.exists(), isOwner: false };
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
      .sort((a, b) => {
        const at = a.createdAt?.toMillis() ?? 0;
        const bt = b.createdAt?.toMillis() ?? 0;
        return bt - at;
      });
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
      .sort((a, b) => {
        const at = a.createdAt?.toMillis() ?? 0;
        const bt = b.createdAt?.toMillis() ?? 0;
        return bt - at;
      });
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
      batch.update(playerRef, {
        points: stats.points,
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
        batch.update(playerRef, {
          points: stats.points,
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
        batch.update(playerRef, {
          points: stats.points,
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
    if (adminSnap.exists()) {
      batch.delete(adminSnap.ref);
    }
    if (privSnap.exists()) {
      batch.delete(privSnap.ref);
    }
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

export async function grantAdminRole(targetUid: string, currentAdminUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await setDoc(doc(db, 'admins', targetUid), {
      uid: targetUid,
      grantedBy: currentAdminUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminRole(targetUid: string): Promise<void> {
  const path = `admins/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
