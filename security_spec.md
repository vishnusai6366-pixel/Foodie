# Security Specification — Firestore Rules TDD

## 1. Data Invariants
1. **User Profiles (`/users/{userId}`)**: Only the verified owner (`request.auth.uid == userId`) can create, read, or update their profile. Directory listing is strictly denied (`allow list: if false`) to prevent PII harvesting.
2. **Restaurants (`/restaurants/{restaurantId}`)**: Document IDs must match `^[a-zA-Z0-9_-]+$` (`<= 128` chars). Only verified signed-in users can read (`isActive == true`). Initial creation requires `ownerId == request.auth.uid`. Updates are restricted to explicit action branches (`dailyMenu` sync or `rating`/`reviewCount` aggregate update) or verified Admin (`isAdmin()`).
3. **Reviews (`/reviews/{reviewId}`)**: Every review must reference an existing restaurant (`exists(/databases/$(database)/documents/restaurants/$(incoming().restaurantId))`) and set `authorUid == request.auth.uid` with server timestamp `createdAt == request.time`.
4. **Review Batches (`/reviewBatches/{batchId}`)**: Immutable historical migration batches (`reviewCount <= 2000`, `isArchived == true`) requiring `migratedByUid == request.auth.uid` on creation.
5. **System Migration (`/system/{docId}`)**: Only specific document `migration_v1` can be read/created once by a verified signed-in user (`!exists(...)`), preventing overwrites.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read on `/users/u1` -> `PERMISSION_DENIED`.
2. Authenticated user `u2` attempting `get` on `/users/u1` -> `PERMISSION_DENIED`.
3. Authenticated user attempting `list` on `/users` -> `PERMISSION_DENIED`.
4. User `u1` creating `/users/u1` with shadow field `isAdmin: true` -> `PERMISSION_DENIED` (`hasOnly` check fails).
5. User `u1` creating `/users/u1` with spoofed `uid: "u2"` -> `PERMISSION_DENIED`.
6. Unverified email (`email_verified == false`) attempting to write `/reviews/r1` -> `PERMISSION_DENIED`.
7. Creating `/reviews/r1` referencing a non-existent `restaurantId: "fake_id"` -> `PERMISSION_DENIED` (`exists()` fails).
8. Creating `/reviews/r1` with client-forged past `createdAt` timestamp -> `PERMISSION_DENIED` (`request.time` check fails).
9. Creating `/restaurants/bad..id` with path-traversal or 200-char ID -> `PERMISSION_DENIED` (`isValidId` fails).
10. Updating `/restaurants/rest-001` with arbitrary `ownerId` reassignment -> `PERMISSION_DENIED` (`affectedKeys().hasOnly(...)` fails).
11. Updating `/restaurants/rest-001` `dailyMenu` with an oversized array (`> 12` items) or invalid type -> `PERMISSION_DENIED` (`isValidRestaurant` fails).
12. Deleting `/reviewBatches/batch-01` as a non-admin user -> `PERMISSION_DENIED`.
