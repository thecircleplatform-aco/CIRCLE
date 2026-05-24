# WhatsApp-style codebase layout (target)

Large messaging apps organize by **feature**, not by file type at the repo root. Circle’s target matches that pattern.

## What you should see in the IDE

```
client/
├── src/                          ← ALL product code lives here (goal)
│   ├── app/                      shell: navigation, providers, boot
│   ├── chats/                    messaging (threads, list, composer)
│   ├── calls/                    voice/video P2P
│   ├── rooms/                    voice rooms tab
│   ├── explore/                  discover
│   ├── drops/                    feed / studio
│   ├── auth/                     sign-in, register
│   ├── settings/                 account & prefs
│   ├── admin/                    staff tools ONLY (isolated)
│   ├── monetization/             paid / entitlements
│   └── shared/                   ui, theme, composer primitives
│
├── screens/          ⚠ LEGACY — thin re-exports only; do not add files
├── components/       ⚠ LEGACY — migrate into src/<feature>/components
├── lib/              ⚠ LEGACY — migrate into src/<feature>/services
└── calls/            ⚠ LEGACY — bridge until src/calls/ owns it
```

## One feature module (example: `chats/`)

```
chats/
├── index.ts              public API (what other features may import)
├── screens/
│   ├── ChatsListScreen.tsx
│   └── ChatThreadScreen.tsx    ← was ChatScreen.tsx
├── components/           bubbles, header, sheets
├── hooks/                useChatMessages, useChatSocket
├── services/             REST + socket adapters
├── utils/                pure helpers (merge, receipts)
└── types/
```

**Rule:** Other features import from `@/src/chats` (or `@chats`), never from `chats/components/*` directly.

## Layering (like WhatsApp / Meta messaging stacks)

| Layer | Responsibility | Example |
|-------|----------------|---------|
| **Screen** | Route params, layout, wire hooks | `ChatThreadScreen.tsx` &lt; 400 lines |
| **Components** | UI, no fetch | `MessageList`, `ComposerBar` |
| **Hooks** | State + side effects | `useChatMessages` |
| **Services** | I/O only | `messagesApi`, `chatSocket` |
| **Utils** | Pure functions | `chatMessageMerge.ts` |

## Admin & paid (separate products inside the app)

- **`src/admin/`** — dashboard, moderation, CMS. Must not import `chats/screens`.
- **`src/monetization/`** — RevenueCat, licenses, paywalls. Server validates entitlements.

## Server mirror

```
server/
├── index.js              thin bootstrap
├── routes/               auth, chats, admin, billing
├── services/             business logic
├── admin/                admin-only middleware
└── billing/              entitlements, webhooks
```

## Migration status

| Milestone | Status |
|-----------|--------|
| Path aliases `@/` | In progress |
| `ChatScreen` → `src/chats/screens/ChatThreadScreen` | In progress |
| Legacy `screens/` README + no new files | Done |
| Drain `components/` into features | Not started |
| `server.js` &lt; 400 lines | Partial (~4k remain) |

See [PRODUCT_ARCHITECTURE.md](./PRODUCT_ARCHITECTURE.md) for the week-by-week plan.
