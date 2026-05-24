# Server billing / entitlements

Skeleton for **server-side** paid-feature checks. Existing purchase flow stays in `licenseService.js` and `/api/licenses/*`.

## Layout

| File | Role |
|------|------|
| `entitlements.js` | `userHasFeature(userId, featureId)`, `listEntitlementsForUser(userId)` |
| `../licenseService.js` | Feature catalog, purchase issuance, admin license list (unchanged) |

## Entitlement shape (target)

```js
// EntitlementRow — JSDoc for editors; not exported as TS yet
{
  userId: string,
  featureIds: string[],
  source: 'revenuecat' | 'license_key' | 'payhere' | 'admin_grant',
  expiresAt?: string,  // ISO8601
  revokedAt?: string,
}
```

## Validation order (planned)

1. **License keys** — `feature_licenses.features_json` (hash-at-rest in DB; plaintext key once at purchase).
2. **RevenueCat** — webhook or periodic sync; map `Circle Pro` entitlement to server grants.
3. **PayHere** — verify notify signature (`envConfig.payhere`); tie order to `buyer_user_id`.
4. **Admin grant** — super-admin only + `logAdminAction`.

## Integration (do not break)

- Keep `POST /api/licenses/purchase` and `GET /api/licenses/mine` as-is.
- Add new routes under `/api/billing/*` when ready; call `entitlements.js` from AI/voice guards.
- Client wrapper: `client/src/monetization/services/entitlements.ts`.

## Tests (Phase 7)

- Unit: `userHasFeature` with seeded `feature_licenses`.
- Integration: PayHere sandbox notify (when shop routes land).
- Negative: unauthenticated / wrong user cannot imply entitlements.
