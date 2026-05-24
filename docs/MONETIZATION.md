# Monetization stack map (v2.1.0 baseline)

Single reference for **Circle Pro (subscriptions)** vs **feature licenses (LKR one-time)** vs **future PayHere shop**. New code lives under `client/src/monetization/` and `server/billing/` without removing RevenueCat yet.

---

## 1. Current payment stack

| Layer | Location | Role |
|-------|----------|------|
| **RevenueCat SDK** | `client/lib/revenueCat.ts`, `client/lib/revenueCatConfig.ts` | iOS/Android IAP; entitlement id `Circle Pro`; products `yearly` / `monthly` / `weekly` |
| **RC hook** | `client/hooks/useRevenueCat.ts` | Configure, paywall, restore, customer center; used on Profile tab |
| **Premium shell** | `client/providers/PremiumExperienceProvider.tsx` | Native screen tuning at app root (`App.js`); not billing logic |
| **Premium UI** | `client/components/premium/*`, `client/lib/premium/*` | Glass/motion; no purchase APIs |
| **Product status copy** | `client/lib/circleProductStatus.ts` | UX strings when RC unsupported/loading |
| **Feature licenses** | `server/licenseService.js` | Catalog `FEATURE_CATALOG` / `PACKAGE_CATALOG`; DB `feature_licenses` |
| **License HTTP** | `server/server.js` | `POST /api/licenses/purchase`, `GET /api/licenses/mine` (auth required) |
| **Admin licenses** | `server/adminRoutes.js` | `GET /admin/licenses` via `licenseService.listAllLicensesAdmin` |
| **PayHere config** | `server/envConfig.js` (`payhere`), `server/.env.example`, `commerce.payment` seed in `db.js` | Merchant URLs documented; **no PayHere routes in `server.js` at v2.1.0** |
| **New module** | `client/src/monetization/*`, `server/billing/entitlements.js` | Wrappers + server guard skeleton |

### Data flow (today)

```mermaid
flowchart LR
  subgraph client
    RC[useRevenueCat / lib/revenueCat]
    PROF[ProfileScreen]
    MON[src/monetization/entitlements.ts]
  end
  subgraph server
    LS[licenseService]
    API["/api/licenses/*"]
    BILL[billing/entitlements.js]
  end
  PROF --> RC
  MON --> API
  API --> LS
  BILL -.->|reads same table| LS
  RC -.->|SDK only; no server sync yet| BILL
```

---

## 2. Audit notes (read-only, v2.1.0)

### PremiumExperienceProvider

- Mounts once in `App.js`; runs `configurePremiumNativeApp()` on native only.
- No subscription or license awareness — safe to keep during monetization refactor.

### useRevenueCat

- Depends on `lib/revenueCat.ts` (dynamic import of `react-native-purchases`).
- Gated by `revenueCatEnabled()` (`EXPO_PUBLIC_REVENUECAT_DISABLED`, test vs prod keys).
- **Do not remove** until server validates RC webhooks; wrap via `src/monetization` hooks in a later PR.

### licenseService

- `purchaseFeatureLicense` inserts hashed key; returns plaintext once.
- Comment: *"Payment is your own flow — this endpoint finalizes entitlement issuance."*
- No payment verification inside service (by design today).

### PayHere in server.js

- **Not present** on v2.1.0 @ `c0f7de6`; env and DB commerce JSON only.
- Planned paths (from `.env.example`): `/api/shop/payhere/notify`, `return`, `cancel`.

---

## 3. Target model

See `docs/PRODUCT_ARCHITECTURE.md` §5.2. Client types: `client/src/monetization/types.ts`. Server checks: `server/billing/entitlements.js` → `userHasFeature`.

**Rule:** UI may use RC SDK; **API routes that gate AI/voice/HD** must call `userHasFeature` (or future unified list), not client flags alone.

---

## 4. Module usage

```ts
import {
  fetchMyFeatureLicenses,
  purchaseFeatureLicense,
  entitlementsFromLicenses,
} from '../src/monetization';

// Subscriptions: still use useRevenueCat in screens until useEntitlements ships.
```

---

## 5. Phase 7 checklist (monetization agent)

Aligned with PRODUCT_ARCHITECTURE Phase 4 (weeks 7–10) and server agent week 7+ entitlement APIs.

- [ ] **Client:** `useEntitlements` hook — compose `useRevenueCat` + `fetchMyFeatureLicenses` + `fetchServerEntitlements`
- [ ] **Client:** Migrate Profile / paywall entry points to `src/monetization` imports (keep `lib/revenueCat` implementation)
- [ ] **Server:** `GET /api/billing/entitlements` returning normalized `Entitlement[]`
- [ ] **Server:** Guard high-value routes (voice HD, Eddie AI, translation) with `userHasFeature`
- [ ] **Server:** RevenueCat webhook handler + map `Circle Pro` → server grant
- [ ] **Server:** PayHere notify/return routes + signature verify + order → user linkage
- [ ] **Server:** Admin grant table + super-admin audit
- [ ] **Tests:** license seed matrix; PayHere sandbox notify; RC webhook fixture
- [ ] **Docs:** Update ENV_REFERENCE when new public endpoints ship
- [ ] **CI:** Paid-feature smoke matrix in release checklist

---

## 6. References

- [PRODUCT_ARCHITECTURE.md](./PRODUCT_ARCHITECTURE.md) — §5 Paid / monetization, Phase 4 roadmap
- [ENV_REFERENCE.md](./ENV_REFERENCE.md) — RevenueCat public keys, PayHere server secrets
- [server/billing/README.md](../server/billing/README.md) — server validation pattern
