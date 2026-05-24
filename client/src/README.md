# Circle — feature-first source (`client/src/`)

**Open the repo here.** This is the WhatsApp-style layout; legacy folders are being drained.

See [docs/WHATSAPP_STYLE_LAYOUT.md](../../docs/WHATSAPP_STYLE_LAYOUT.md) for the full target tree.

## Modules

| Module | Purpose |
|--------|---------|
| `app/` | Shell: providers, navigation boot |
| `chats/` | Messaging (list + thread) |
| `calls/` | P2P voice/video (migrate from `client/calls/`) |
| `rooms/` | Voice rooms tab |
| `drops/` | Feed / studio |
| `explore/` | Discover |
| `auth/` | Sign-in / register |
| `settings/` | Account & preferences |
| `admin/` | Staff tools (**isolated**) |
| `monetization/` | Paid features & entitlements |
| `shared/` | UI primitives, theme, composer |

Each module:

```
feature/
├── index.ts          ← import from here
├── screens/
├── components/
├── hooks/
├── services/
├── utils/
└── types/
```

## Import aliases

```ts
import { ChatThreadScreen } from '@chats';           // preferred
import { Something } from '@/components/...';       // legacy shared UI
```

Configured in `babel.config.js` and `tsconfig.json`.

## Legacy (do not add new code)

- `client/screens/` — re-exports only
- `client/components/` — migrate into features
- `client/lib/` — migrate into `services/`
