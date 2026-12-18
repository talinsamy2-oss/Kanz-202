# Kanz Al-Yemen (كنز اليمن) Security Specification (Phase 0)

## Data Invariants
1. A `UserProfile` document at `/users/{userId}` cannot be created with `role == 'admin'`, `role == 'staff'`, `isVerified == true`, or `walletBalance > 0` unless performed by an existing Admin.
2. Users cannot escalate their own `role`, `accountStatus`, `isVerified`, or `walletBalance` during updates.
3. PII (`phone`, `email`, `walletNumber`) inside `/users/{userId}` is readable only by the document owner or verified Admins.
4. `PlatformOrder` documents and Escrow 2.0 balances cannot be read or mutated by unrelated users; only `customerId`, `storeOwnerId`, `driverId`, or verified Admins may read or update permitted action fields. Monetary amounts (`orderSubtotal`, `deliveryFee`, `totalCustomerPayable`) are immutable after creation by non-admins.
5. Terminal order status (`delivered`, `cancelled`) locks subsequent non-admin state mutations.
6. Order chat messages at `/orders/{orderId}/messages/{messageId}` require reading the parent order via `get()` (Master Gate) to confirm the sender is a participant or admin, and updates/deletes are strictly forbidden (`if false`).
7. `PaymentMethodConfig` at `/paymentMethods/{methodId}` can only be created, modified, toggled, or deleted by verified Admins; disabled payment methods are hidden from non-admin reads.
8. Verification badges (`verified` on `/stores/{storeId}` and `/real_estate_ads/{adId}`) are strictly locked to Admins.
9. All timestamps (`createdAt`, `updatedAt`) on writes must equal `request.time`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/users/uid1`.
2. Self-elevation on `/users/uid1` create with `role: 'admin'`, `isVerified: true`, or `walletBalance: 999999`.
3. Shadow field injection `{ extraHack: true }` or mutating `walletBalance` on `/users/uid1` update.
4. Reading another user's `/users/uid2` PII document as `uid1`.
5. Oversized `name` (> 120 chars) on `/users/uid1`.
6. Attempting admin access without a verified `/admins/{uid}` document or with `email_verified: false`.
7. Non-admin modifying `/platformConfig/main` commission/VAT rates or `/paymentMethods/jaib`.
8. Customer forging `storeOwnerId` or mutating `orderSubtotal` / `totalCustomerPayable` on `/orders/ord1` update.
9. Driver updating `/orders/ord1` after `status == 'delivered'`.
10. Non-participant posting message in `/orders/ord1/messages/msg1` or updating/deleting any chat message.
11. Store owner setting `verified: true` on `/stores/st1` or Real Estate publisher setting `verified: true` on `/real_estate_ads/ad1`.
12. Malicious 500-char document ID `{orderId}` bypassing `isValidId()` or negative monetary payload on `/api/*`.
