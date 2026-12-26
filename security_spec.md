# Graine Security Specification

## Data Invariants
1. User PII (`email`) lives strictly inside `/users/{userId}/private/info` and is readable/writable only by `request.auth.uid == userId`.
2. Public artist display names live in `/users/{userId}/public/profile` with zero PII and owner-only writes.
3. Saved textures belong to `ownerId == request.auth.uid`; private textures cannot be read or listed by other users.
4. Art class topics and messages require `visibility == 'class'` and verified authentication (`request.auth.token.email_verified == true`) for writes.
5. Every message in `/classTopics/{topicId}/messages/{messageId}` must satisfy `topicId` path-to-field equality and parent existence via `exists(...)`.
6. All `createdAt`/`updatedAt` timestamps must equal `request.time` on write and `createdAt`/`ownerId`/`authorId`/`topicId` are immutable on update.

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. **Unverified email write**: `POST /classTopics/t1` with `email_verified: false` -> DENIED.
2. **PII cross-user read**: `GET /users/victim/private/info` as `attacker` -> DENIED.
3. **Owner spoofing on texture**: `CREATE /savedTextures/s1` with `ownerId: "victim"` -> DENIED.
4. **Shadow field injection**: `CREATE /users/u1/public/profile` with extra `isAdmin: true` -> DENIED.
5. **ID poisoning**: `CREATE /classTopics/<150-char string with spaces>` -> DENIED.
6. **Oversized message text**: `CREATE /classTopics/t1/messages/m1` with `text.length === 2500` -> DENIED.
7. **Orphaned message**: `CREATE /classTopics/nonexistent/messages/m1` -> DENIED.
8. **Mismatched topicId**: `CREATE /classTopics/t1/messages/m1` with `data.topicId: "t2"` -> DENIED.
9. **Client timestamp forgery**: `CREATE /classTopics/t1` with `createdAt: "2020-01-01"` -> DENIED.
10. **Immutable author reassignment**: `UPDATE /classTopics/t1` changing `authorId` -> DENIED.
11. **Private texture listing leak**: `LIST /savedTextures` without scoping to `ownerId == uid` or `visibility == 'class'` -> DENIED.
12. **Out-of-range shader parameter**: `CREATE /savedTextures/s1` with `octaves: 99` or `influence: 500` -> DENIED.
