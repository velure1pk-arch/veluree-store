# Velure Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner-Only PII Isolation**: User profiles (`/users/{userId}`) and orders (`/orders/{orderId}`, `/orders/{orderId}/items/{itemId}`) contain PII and are strictly readable only by their owning verified user (`request.auth.uid == ownerId`). Collection listing on `/users` is denied.
2. **Zero Raw Card Storage**: Order records only accept `cardBrand` and optional 4-digit `cardLast4` (`^([0-9]{4})?$`). Full PAN, CVV, or expiry strings are rejected as shadow fields via strict `hasOnly(...)`.
3. **Arithmetic Total Integrity**: On order creation, `totalCents == subtotalCents - discountCents + shippingCents + taxCents`, and each line item enforces `lineTotalCents == unitPriceCents * quantity`.
4. **Immutable Audit Trail**: Order records cannot be deleted by clients. Once an order reaches `delivered` or `cancelled`, no further updates are permitted. Customers may only transition `status` from `confirmed` to `cancelled`.
5. **Verified Purchase Integrity**: Reviews are public non-PII records. A review can only set `verifiedPurchase: true` if it supplies an `orderId` that exists in `/orders` and belongs to `request.auth.uid`.
6. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`. All author/owner UID fields must match `request.auth.uid` on create and remain immutable on update.
7. **Master Gate on Subcollections**: `/orders/{orderId}/items/{itemId}` validates parent ownership via `get()` on read and `getAfter()` on batched creation.

## 2. The Dirty Dozen Malicious Payloads (All Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Review**: Creating `/reviews/rev-1` with `userId: "victim-uid"` when signed in as `"attacker-uid"`.
2. **Unverified Email Write**: Creating `/reviews/rev-2` with `request.auth.token.email_verified == false`.
3. **Shadow Field Injection on Order**: Creating `/orders/ord-1` with extra key `"rawCardNumber": "4111..."` or `"isAdmin": true`.
4. **Spoofed Verified Purchase**: Creating `/reviews/rev-3` with `verifiedPurchase: true` and `orderId: ""` (or another user's `orderId`).
5. **Order Arithmetic Tampering**: Creating `/orders/ord-2` with `subtotalCents: 10000, discountCents: 0, shippingCents: 0, taxCents: 800, totalCents: 1`.
6. **Order Status Jump**: Creating `/orders/ord-3` with `status: "delivered"` directly instead of `"confirmed"`.
7. **Terminal State Unlock**: Updating an order from `status: "cancelled"` back to `status: "confirmed"`.
8. **Blanket Order List Scraping**: Calling `list` on `/orders` without filtering `where('userId', '==', request.auth.uid)`.
9. **Cross-User Order Item Read**: Reading `/orders/victim-order/items/item-1` as `"attacker-uid"`.
10. **ID Poisoning Attack**: Creating `/reviews/` with a 200-char ID or illegal characters like `"rev$bad!id"`.
11. **Value Poisoning Update**: Updating a review's `rating` to `"five"` or `6`, or setting `comment` to a 5,000-character string.
12. **Client Timestamp Forgery**: Creating a review or order with a backdated `createdAt` instead of `request.time`.
