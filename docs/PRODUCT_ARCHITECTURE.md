# Circle — Product architecture & migration roadmap

**Version:** v2.1.0 planning doc  
**Audience:** engineering, agents, release owners  
**Status:** Phase 0 started (hygiene + first `ChatScreen` extraction)

This document defines the **target** WhatsApp-grade structure: clear feature modules, admin isolated, monetization explicit, and a realistic 12–16 week migration from the current monolith layout.

---

## 1. Principles

| Principle | Meaning |
|-----------|---------|
| Thin screens | Route params, layout, wiring; no 500+ line business logic |
| Services own I/O | REST, Socket.IO, storage; typed request/response |
| Feature boundaries | `chats` does not import `admin`; `admin` does not leak into consumer tabs |
| Shared is small | `shared/` = UI primitives, theme, navigation helpers, composer only |
| Server is source of truth | Entitlements, admin roles, paid features — never trust client alone |
| Incremental migration | Re-export and move; one cohesive slice per PR |

**Import rules (client):**

```
allowed:
  feature → shared
  feature → feature/types (shared DTOs only, if extracted)
  screen → feature/components|services|hooks

forbidden:
  shared → feature (except via injection/callbacks)
  consumer feature → admin/*
  admin → consumer screens (use admin/* mirrors or shared DTOs)
  monetization → admin
```

**File size targets (enforced in Phase 6 CI):**

| Artifact | Soft max | Hard fail |
|----------|----------|-----------|
| Screen | 400 lines | 600 |
| Component | 250 lines | 400 |
| Service module | 500 lines | 800 |
| `server.js` | 200 lines bootstrap | 400 |

---

## 2. A. Target architecture — client

### 2.1 Module tree (`client/src/`)

```
client/src/
├── auth/           screens, components, services, hooks
├── chats/          DM + circle chat UI (migrate from screens/ChatScreen.tsx)
├── rooms/          voice rooms tab
├── drops/          feed / studio surfaces
├── explore/        discover, search, orbit
├── settings/       profile prefs, devices, calls settings
├── calls/          P2P shell, signaling hooks (bridge from client/calls/)
├── admin/          SEPARATE — see §4
├── monetization/   subscriptions, paywalls, RC hooks (or premium/ alias)
└── shared/
    ├── ui/
    ├── theme/
    ├── navigation/
    ├── composer/   rich text / mentions only
    └── utils/
```

Each feature module:

```
feature/
├── screens/
├── components/
├── hooks/
├── services/     API + socket adapters
├── types/
└── utils/
```

### 2.2 Current vs target (client)

| Area | Today | Target |
|------|-------|--------|
| Chat thread | `client/screens/ChatScreen.tsx` (~6k lines) | `src/chats/screens/ChatThreadScreen.tsx` + decomposed components |
| Tab chats list | `screens/tabs/ChatsScreen.tsx` + `src/chats/screens/ChatsScreen.tsx` re-export | Single `src/chats/screens/ChatsListScreen.tsx` |
| Auth | `screens/auth/*` + `src/auth/*` partial | `src/auth/*` only |
| Admin | `screens/admin/*`, `components/admin/*` | `src/admin/*` only |
| Premium UI | `components/premium/*`, `lib/premium/*`, `providers/PremiumExperienceProvider.tsx` | `src/monetization/*` wrapping existing libs |
| Calls | `client/calls/*` | `src/calls/*` |
| Shared tokens | `src/shared/theme/tokens.ts` | Expand; drain `lib/shellTheme` gradually |

### 2.3 Realtime layer (chats)

- **Socket.IO** connection lifecycle: `src/chats/services/chatSocket.ts` (extract from `ChatScreen`).
- **REST** messages: `src/chats/services/messagesApi.ts` (exists; extend).
- Screens subscribe via hooks: `useChatMessages`, `useChatTyping`, `useReadSummary`.

### 2.4 Phase 0 extraction (done)

- `ReadSummarySheetHeader` → `client/src/chats/components/ReadSummarySheetHeader.tsx` (first slice from `ChatScreen`).

### 2.5 Recommended `ChatScreen` decomposition order

1. Sheet/modal headers & footers (`ReadSummarySheetHeader` ✓)
2. Read-summary modal body → `ReadSummarySheet.tsx`
3. Header chrome → reuse `screens/chat/ChatScreenChrome.tsx` under `src/chats/`
4. Message row renderer → delegate to `components/chat/*` only via props
5. Socket + send pipeline → `services/chatSocket.ts` + `hooks/useChatSend.ts`
6. Screen shell only → `src/chats/screens/ChatThreadScreen.tsx`; `ChatScreen.tsx` becomes thin re-export

---

## 3. B. Target architecture — server

### 3.1 Target tree

```
server/
├── server.js              # bootstrap only: listen, CORS, mount routers, Socket.IO init
├── envConfig.js
├── db.js
├── routes/
│   ├── index.js           # mount /api/*
│   ├── auth.routes.js
│   ├── chats.routes.js
│   ├── explore.routes.js
│   ├── users.routes.js
│   ├── drops.routes.js
│   ├── voice.routes.js
│   ├── shop.routes.js     # PayHere + license purchase
│   └── public.routes.js
├── admin/
│   ├── admin.routes.js    # from adminRoutes.js
│   ├── admin.middleware.js
│   ├── admin.service.js
│   └── rbac.js
├── billing/
│   ├── payhere.webhooks.js
│   ├── license.service.js # from licenseService.js
│   └── entitlements.js
├── services/              # existing *Service.js modules (unchanged names initially)
└── middleware/
    ├── authMiddleware.js
    └── rateLimit.js
```

### 3.2 Current vs target (server)

| Concern | Today | Target |
|---------|-------|--------|
| HTTP routes | ~4.5k lines inline in `server.js` | Domain `routes/*.routes.js` |
| Admin API | `adminRoutes.js` + `requireAdmin` in `authMiddleware.js` | `admin/` module, mounted at `/api/admin` |
| Billing | `licenseService.js`, PayHere env in `envConfig.js`, shop routes in `server.js` | `billing/` + webhook tests |
| Auth | `authRoutes.js` | `routes/auth.routes.js` |

### 3.3 Thin bootstrap (`server.js`)

Responsibilities only:

1. Load env (`envConfig.assertServerEnv`)
2. Create Express app + global middleware (rate limit, CORS, HTTPS)
3. `initDb()`
4. Mount `routes` + `admin` router
5. Attach Socket.IO; register signaling from `voiceSignalingService`
6. `httpServer.listen(PORT)`

---

## 4. C. Admin vs consumer separation

### 4.1 Current admin surfaces

| Path | Role |
|------|------|
| `client/screens/admin/AdminWebDashboardScreen.tsx` | Web admin shell (tabs: users, circles, web CMS, pricing) |
| `client/screens/admin/web/AdminWeb*Screen.tsx` | CMS posts, FAQ, team, agents, release, pricing |
| `client/screens/admin/CircleAdminRegistryPanel.tsx` | In-app circle registry (privileged) |
| `client/screens/admin/AdminPrivateCircleUpgradesPanel.tsx` | Private circle upgrades |
| `client/components/admin/WebSquareImageCropModal.tsx` | Admin-only UI |
| `client/App.js` | `phase === 'admin'`, `/admin/*` routing, `isAdminWebPath` |

Server: `server/adminRoutes.js`, `adminService.js`, `adminAuditService.js`, `requireAdmin` / `requireSuperAdmin`.

### 4.2 Target `client/src/admin/`

```
client/src/admin/
├── screens/
│   ├── AdminDashboardScreen.tsx      # from AdminWebDashboardScreen
│   ├── web/
│   │   ├── AdminPostsListScreen.tsx
│   │   ├── AdminPostEditorScreen.tsx
│   │   └── ...
│   └── mobile/                       # optional: in-app panels only
│       └── CircleRegistryPanel.tsx
├── components/
│   └── WebSquareImageCropModal.tsx
├── services/
│   ├── adminApi.ts
│   └── cmsApi.ts
├── hooks/
│   └── useAdminSession.ts
└── navigation/
    └── adminPaths.ts                 # from chatRoute admin helpers
```

**Boundaries:**

| Surface | Users | Auth |
|---------|-------|------|
| Web admin (`/admin/*`) | Operators, super-admin | JWT + `GET /api/admin/me`; web-only phase in `App.js` |
| In-app admin panels | Circle owners / staff | Same JWT; gated by server `isAdminUser` / circle role |
| Consumer app | Everyone else | Must not import `src/admin` |

### 4.3 Server admin auth pattern

Keep and document:

1. `requireAuth` → `req.circleUserId`
2. `requireAdmin` → `adminService.isAdminUser` (DB roles + `ADMIN_EMAIL_ALLOWLIST`)
3. `requireSuperAdmin` → destructive CMS, license issuance
4. `logAdminAction` on mutating routes
5. Stricter rate limit bucket `admin:*` (already in `adminRoutes.js`)

Future: separate `admin` JWT claim or short-lived admin session cookie for web-only (optional hardening).

---

## 5. D. Paid / monetization

### 5.1 Inventory (existing)

| Layer | Location | Notes |
|-------|----------|-------|
| RevenueCat SDK | `client/lib/revenueCat.ts`, `hooks/useRevenueCat.ts`, `lib/revenueCatConfig.ts` | `EXPO_PUBLIC_REVENUECAT_*` |
| Premium shell | `providers/PremiumExperienceProvider.tsx` | Native screen tuning; mount at root |
| Premium UI | `components/premium/*`, `lib/premium/*` | Skia glass, motion presets |
| Product status | `lib/circleProductStatus.ts` | Feature flags / SKU mapping |
| Server licenses | `server/licenseService.js` | Feature catalog, `purchaseFeatureLicense`, admin list |
| PayHere | `envConfig.payhere`, `server.js` shop routes | Sri Lanka checkout; webhooks |
| Admin pricing UI | `AdminWebPricingScreen.tsx` | CMS-side catalog alignment |

### 5.2 Target entitlement model

```
Entitlement {
  userId: string
  featureIds: string[]      // e.g. feat-voice-hd, feat-ai-eddie
  source: 'revenuecat' | 'license_key' | 'payhere' | 'admin_grant'
  expiresAt?: ISO8601
  revokedAt?: ISO8601
}
```

**Server:** `billing/entitlements.js` — `userHasFeature(userId, featureId)` used by route guards.  
**Client:** `src/monetization/hooks/useEntitlements.ts` — cache + refresh; UI gates only.

### 5.3 Paywall surfaces (priority)

1. Voice HD / extended rooms (`rooms/`)
2. Eddie AI / translation (`chats/`, settings)
3. Creator studio / drops boosts (`drops/`)
4. Explore premium filters (`explore/`)

### 5.4 Validation rules

- RevenueCat webhooks → server (future) or periodic sync job; do not trust SDK alone for server-gated APIs.
- License keys: hash-at-rest (already in `licenseService`); plaintext shown once at purchase.
- PayHere notify: verify signature with `PAYHERE_MERCHANT_SECRET`.
- Admin grants: audit log + super-admin only.

---

## 6. E. Phased roadmap (14 weeks)

### Phase 0 — Hygiene (week 1) ✓ started

- [x] `docs/PRODUCT_ARCHITECTURE.md`, `ARCHITECTURE.md`, `docs/ENV_REFERENCE.md`
- [x] `.gitignore` for bundle temp, `client/nul`, env backups
- [x] First `ChatScreen` extraction (`ReadSummarySheetHeader`)
- [ ] ESLint `import/no-restricted-paths` when ESLint is added to repo
- **Metrics:** docs exist; `ChatScreen` −~45 lines; no secrets in commit

### Phase 1 — Chats god-file split (weeks 2–5)

- Extract modals, hooks, socket service from `ChatScreen.tsx`
- Wire `src/chats/screens/ChatThreadScreen.tsx`; keep re-export from `screens/ChatScreen.tsx`
- **Metrics:** `ChatScreen.tsx` &lt; 2000 lines by week 4, &lt; 400 by week 5

### Phase 2 — Server routes (weeks 3–6, overlaps Phase 1)

- Extract `routes/auth`, `routes/chats`, `routes/public` from `server.js`
- Leave services as-is; thin handlers call `messageService`, etc.
- **Metrics:** `server.js` &lt; 400 lines; smoke test `GET /health`, `POST /api/auth/login`

### Phase 3 — Admin module (weeks 5–8)

- Move `client/screens/admin/*` → `src/admin/*`
- Server: `admin/admin.routes.js`; document RBAC in `docs/admin/`
- **Metrics:** zero consumer imports of `screens/admin`; admin e2e: login → CMS GET

### Phase 4 — Monetization hardening (weeks 7–10)

- `src/monetization/` wraps RC + paywall components
- Server `billing/entitlements.js`; guard AI/voice routes
- **Metrics:** paid feature test matrix; webhook integration test (PayHere sandbox)

### Phase 5 — Feature module completion (weeks 9–12)

- `auth`, `explore`, `drops`, `rooms`, `settings`, `calls` aligned under `src/`
- Remove duplicate tab screens under `screens/tabs/` where re-exports exist

### Phase 6 — Tests & CI gates (weeks 13–14)

- `max-lines` per path glob
- `import/no-restricted-paths` for admin boundary
- Smoke: client typecheck + server `npm test` + web build
- **Metrics:** CI red on boundary violations; ChatScreen &lt; 400 lines

---

## 7. F. Multi-agent execution map

After **Phase 0** completes, parallel workstreams:

```mermaid
flowchart TD
  P0[Phase 0 hygiene]
  CH[chats agent]
  SV[server agent]
  AD[admin agent]
  MO[monetization agent]
  CI[CI agent]

  P0 --> CH
  P0 --> SV
  P0 --> AD
  P0 --> MO
  CH --> CI
  SV --> CI
  AD --> CI
  MO --> CI
  SV -.->|entitlement APIs| MO
  AD -.->|CMS pricing| MO
```

| Agent | Owns | Depends on | Deliverables |
|-------|------|------------|--------------|
| **chats** | `src/chats/**`, `ChatScreen` decomposition | Phase 0 | Smaller thread screen, socket service |
| **server** | `routes/**`, `server.js` slim | Phase 0 | Domain routers, health smoke |
| **admin** | `src/admin/**`, admin route move | Phase 0; server auth stable | No consumer→admin imports |
| **monetization** | `src/monetization/**`, `billing/**` | Server entitlement API (week 7+) | Paywalls + server guards |
| **CI** | eslint, line limits, workflows | Phases 1–4 stable | Green pipeline on `v2.1.0` |

**Conflict avoidance:** one agent per top-level directory; shared `shared/` changes serialized or via PR queue.

---

## 8. Success metrics (summary)

| Metric | Target |
|--------|--------|
| `ChatScreen.tsx` lines | &lt; 400 (from ~6084) |
| `server.js` lines | &lt; 400 bootstrap |
| Admin import violations | 0 (eslint) |
| Consumer feature → admin imports | 0 |
| Server tests | `admin-permissions`, drops, + billing webhook |
| Smoke | login, open chat, send message, admin `/api/admin/me` 403 for non-admin |

---

## 9. References

- [ARCHITECTURE.md](../ARCHITECTURE.md) — short overview
- [ENV_REFERENCE.md](./ENV_REFERENCE.md) — variable names
- [client/src/README.md](../client/src/README.md) — module layout
- [client/docs/PREMIUM_UI_RESTRUCTURE_PLAN.md](../client/docs/PREMIUM_UI_RESTRUCTURE_PLAN.md) — premium UI detail
- [docs/admin/RolloutChecklist.md](./admin/RolloutChecklist.md) — admin rollout
