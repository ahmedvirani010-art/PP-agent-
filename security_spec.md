# Phonics Planet OS — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document under `/users/{userId}/...` can only be read or written by the verified authenticated user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **Master Gate Relational Sync**: Subcollections (`reviews`, `metricSnapshots`, `versionHistory`) cannot be created unless the parent `/users/{userId}/products/{productId}` document exists and belongs to `request.auth.uid`.
3. **Referential Integrity on Create**: `approvals` and `experiments` must reference an existing `productId` under `/users/{userId}/products/{productId}`.
4. **Immutable Audit Trails**: `reviews`, `metricSnapshots`, and `versionHistory` are append-only (updates forbidden) to preserve historical integrity.
5. **Terminal State Locking**: Once an `ApprovalItem` reaches `APPROVED` or `REJECTED`, or an `ExperimentRecord` reaches `COMPLETED` or `CANCELLED`, subsequent updates are rejected.
6. **Temporal & Ownership Immutability**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on every write; `ownerId` must equal `request.auth.uid` and remain immutable.
7. **Volumetric & Key Hardening**: Every document creation enforces `hasAll` + `hasOnly`, every update enforces `affectedKeys().hasOnly(...)` + `isValid[Entity](incoming())`, every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), and every string/list has strict `.size()` caps.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-Tenant Read/Write**: User B attempts `get`/`list`/`create` under `/users/userA/products/prod-1`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create a `ProductMaster`.
3. **Identity Spoofing**: User A creates a `ProductMaster` under `/users/userA/products/p1` with `ownerId: "userB"`.
4. **Shadow Field Injection (Create)**: Creating a `ProductMaster` with an extra ghost field `isAdmin: true`.
5. **Shadow Update Injection**: Updating a `ProductMaster` with an unlisted field `secretFlag: true`.
6. **Orphaned Subcollection Write**: Creating `/users/userA/products/nonexistent/reviews/rev-1`.
7. **Orphaned Approval Write**: Creating `/users/userA/approvals/app-1` referencing a nonexistent `productId`.
8. **Audit Log Tampering**: Updating an existing `reviews`, `metricSnapshots`, or `versionHistory` document.
9. **Terminal State Bypass**: Updating an `ApprovalItem` whose existing `status` is `APPROVED` back to `PENDING`.
10. **Client Timestamp Forgery**: Creating a `ProductMaster` with a backdated `createdAt` not equal to `request.time`.
11. **Path ID Poisoning**: Creating a document with ID `"../../evil"` or a 200-char string.
12. **Resource Exhaustion / Value Poisoning**: Updating `name` with a 10,000-character string or passing 50 items in `etsyTags` (max 13).
