# Cauliflower House Firestore Security Specification

## 1. Data Invariants
1. Customer profiles (`/customers/{userId}`) contain PII (`phoneNumber`, `savedAddress`, `savedLat`, `savedLng`) and are strictly readable and writable only by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Every `CustomerProfile` document must bind `uid == request.auth.uid` and enforce a valid E.164-formatted `phoneNumber` (`^\+?[0-9]{10,15}$`).
3. Orders (`/customers/{userId}/orders/{orderId}`) cannot exist without a verified parent `/customers/{userId}` document (`exists()` Master Gate) and must bind `customerUid == request.auth.uid`.
4. Temporal fields `createdAt` and `updatedAt` must equal `request.time`, and `createdAt`, `uid`, `customerUid`, and `orderId` are immutable after creation.
5. `itemSummaries` is bounded to `<= 20` items and `excludedIngredients` to `<= 12` strings.
6. Orders with terminal status (`delivered`) cannot be mutated by clients; standard updates are restricted to toggling `isFavorite`.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read of `/customers/user123`.
2. Authenticated user `attacker` reading `/customers/victim` (`get` or `list`).
3. Unverified email token (`email_verified: false`) writing `/customers/user123`.
4. Identity spoofing: `userA` creating `/customers/userA` with `uid: "userB"`.
5. Shadow field injection: `userA` creating `/customers/userA` with an extra `isAdmin: true` ghost key.
6. Resource poisoning: `userA` creating `/customers/userA` with a 500-char `phoneNumber` or invalid phone pattern.
7. Array overflow: `userA` setting 15 `excludedIngredients` (> 12 limit).
8. Timestamp spoofing: `userA` writing a past `createdAt` instead of `request.time`.
9. Immutable field tampering: `userA` updating `/customers/userA` to change `createdAt` or `uid`.
10. Orphaned order creation: `userA` creating `/customers/userA/orders/ord1` before `/customers/userA` exists.
11. Order status shortcutting / price tampering: `userA` updating `total` or `status` on an existing order.
12. Terminal state mutation: `userA` toggling `isFavorite` on a `delivered` order.
