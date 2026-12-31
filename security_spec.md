# NoteOrbit Security Specification (Phase 2)

## Data Invariants
1. **Default-Deny Safety Net**: Every unspecified path fails closed (`allow read, write: if false;`).
2. **Verified Admin Bootstrap**: Admin privileges require either an authoritative `/admin_users/{uid}` document OR verified Google email `noteorbit.official@gmail.com` (`email_verified == true`). Client claims or unverified emails are rejected.
3. **No Client-Spoofed Payments**: Customers creating an `/orders/{orderId}` or `/payment_transactions/{txnId}` document must submit `paymentStatus == 'pending_verification'` and `deliveryStatus == 'awaiting_payment'` with `signatureVerified == false`. Only admins can reconcile to `verified`, `failed`, or `refunded`.
4. **PII Isolation**: `/users/{userId}`, `/orders/{orderId}`, `/payment_transactions/{txnId}`, and `/downloads/{downloadId}` restrict reads and list queries to the document owner (`uid`) or verified admin. `/email_logs`, `/email_settings`, `/email_templates`, and `/ai_generations` are admin-only.
5. **Bounded Types & Strict Keys**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)` and bounded string/list sizes. Every update wraps `isValid*()` and allowlists changed fields via `affectedKeys().hasOnly(...)`.
6. **Zero Plaintext Secrets**: No gateway API secrets, webhook HMAC secrets, or SMTP passwords are stored in Firestore documents; secrets stay exclusively in server-side environment variables.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `/users/cust-01`.
2. Authenticated non-owner read/list of another customer's `/orders` without `userId == request.auth.uid`.
3. Order creation with spoofed `paymentStatus: "verified"` and `deliveryStatus: "delivered"`.
4. Order creation with `userId` set to another user's UID (identity spoofing).
5. Order creation with an extra shadow field `isPaidByClient: true`.
6. User profile update attempting to mutate `purchasedEbookIds`, `totalSpentInr`, or `ordersCount`.
7. User self-registering a document inside `/admin_users/{uid}`.
8. Unverified token (`email_verified: false`) presenting `email: "noteorbit.official@gmail.com"`.
9. Non-admin write to `/payment_gateways/gw-razorpay` or `/qr_settings/default`.
10. Non-admin read of `/email_settings/default` or `/email_logs`.
11. Document ID poisoning (`150+` character invalid ID with slashes/spaces) on `/ebooks/{ebookId}`.
12. Creating `/payment_transactions/{txnId}` with `signatureVerified: true`.
