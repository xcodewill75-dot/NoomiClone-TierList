# Security Specification — NoomiClone Tierlist

## Data Invariants
1. Public player profiles (`/players/{playerId}`) never store email addresses or PII.
2. Users can create only their own `/players/{uid}` document with `points == 0`, `hardestTrick == ''`, `hardestPoints == 0`, `approvedCount == 0`.
3. Only verified admins (`xcodewill75@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) can modify scoring fields (`points`, `hardestTrick`, `hardestPoints`, `approvedCount`) or approve/reject tricks.
4. Regular players can only update `nickname`, `tag`, `avatarUrl`, and `updatedAt` on their own `/players/{uid}` doc.
5. Submitted tricks start as `status == 'pending'`, `points == 0`, `adminNote == ''`, `reviewedBy == ''`, and require an existing `/players/{uid}` profile.
6. Only `approved` tricks are publicly readable; `pending`/`rejected` tricks are readable strictly by their owner or an admin.
7. `/userPrivate/{uid}` isolates emails and is readable only by the owner or an admin.
8. `/admins/{adminUid}` prevents self-promotion and requires the target player to exist.

## Dirty Dozen Payloads (All Must Return PERMISSION_DENIED)
1. Self-grant points on player create: `{ uid: "u1", points: 9999, ... }`
2. Self-grant points on player update: `{ points: 5000, updatedAt: serverTimestamp() }`
3. Shadow field injection on player create: `{ uid: "u1", isAdmin: true, ... }`
4. Unverified email trying to impersonate admin email: `token: { email: "xcodewill75@gmail.com", email_verified: false }`
5. Regular user creating `/admins/u1` to promote themselves.
6. Regular user reading another user's `/userPrivate/otherUid`.
7. Trick create with pre-approved status: `{ status: "approved", points: 500, ... }`
8. Trick create with `javascript:alert(1)` as `videoUrl`.
9. Trick create spoofing another player's `playerId`.
10. Regular user approving their own pending trick.
11. Regular user reading another user's `pending` trick via `list`.
12. Oversized 1.5KB junk string document ID (`playerId` or `trickId`).
