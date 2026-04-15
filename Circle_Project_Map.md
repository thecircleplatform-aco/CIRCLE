## Circle Project Map

This document describes the **new Circle architecture** across **Expo (React Native)**, **Cloudflare Workers**, **Neon (Postgres)**, and **Cloudflare R2**.

---

## File Structure

```text
CIRCLE-EXPO/
  client/                          # Expo app (React Native)
    App.js                         # Expo entrypoint
    assets/
    components/                    # Legacy location (still used by current code)
    contexts/                      # Legacy location (still used by current code)
    hooks/                         # Legacy location (still used by current code)
    lib/                           # Legacy location (still used by current code)
    screens/                       # Legacy location (still used by current code)
    src/                           # New app architecture root
      api/                         # Cloudflare Worker calls (new home for API)
      assets/                      # Icons, Fonts (move/centralize here as you migrate)
      components/                  # Common UI, FAB, ChatBubbles (new home)
      navigation/                  # Tabs, Stacks (new home)
      screens/                     # Drops, Explore, Chats, Rooms, You (new home)
      store/                       # Zustand auth + notification state (new home)

  server/                          # Legacy Node backend (currently still present)
    migrations/
      001_private_chats.sql
      002_circle_core.sql          # NEW: core Neon schema + admin seed

  workers/
    realtime-voice/                # Cloudflare Worker (backend engine starting point)
      wrangler.toml
      src/
        index.ts                   # Routes: voice rooms + admin + R2 + chat creation
        auth.ts                    # Verifies legacy Circle access tokens (HS256 "access")
        adminJwt.ts                # Admin session tokens (HS256 "admin")
        neon.ts                    # Neon SQL helpers (serverless driver)
        cfRealtime.ts              # Cloudflare RealtimeKit REST calls
        http.ts                    # JSON + CORS helpers
```

---

## Database Schema (Neon / Postgres)

All “core rebuild” tables are created in:
- `server/migrations/002_circle_core.sql`

### `users`
- **Columns**
  - `id` UUID PK
  - `custom_id` TEXT UNIQUE NOT NULL (BG format enforced)
  - `avatar_url` TEXT
  - `name` TEXT NOT NULL
  - `email` TEXT UNIQUE NOT NULL
  - `is_admin` BOOLEAN NOT NULL DEFAULT false
  - `password_hash` TEXT (bcrypt via `pgcrypto.crypt()`; used for admin login)
  - `created_at` TIMESTAMPTZ DEFAULT now()
- **Constraints**
  - `custom_id` must match `^BG[0-9]{6}$`
- **Relationships**
  - Referenced by `circles.created_by_admin_id`
  - Referenced by `private_chats.user1_id`, `private_chats.user2_id`
  - Referenced by `voice_rooms.host_id`

### `circles`
- **Columns**
  - `id` UUID PK
  - `name` TEXT NOT NULL
  - `description` TEXT
  - `avatar_url` TEXT
  - `banner_url` TEXT
  - `created_by_admin_id` UUID FK → `users(id)` (admin user)
  - `created_at` TIMESTAMPTZ DEFAULT now()
- **Relationships**
  - One circle can have many `voice_rooms`

### `private_chats`
- **Goal**: Ensure exactly one DM row per unordered pair of users.
- **Columns**
  - `id` UUID PK
  - `user1_id` UUID FK → `users(id)`
  - `user2_id` UUID FK → `users(id)`
  - `created_at` TIMESTAMPTZ DEFAULT now()
  - `last_message_at` TIMESTAMPTZ NULL
- **Constraints**
  - Ordered-pair check: `user1_id < user2_id`
  - Unique pair index: `(user1_id, user2_id)` unique

### `voice_rooms`
- **Columns**
  - `id` UUID PK
  - `circle_id` UUID FK → `circles(id)`
  - `host_id` UUID FK → `users(id)`
  - `status` TEXT CHECK in `('active','ended')`
  - `created_at` TIMESTAMPTZ DEFAULT now()
  - `ended_at` TIMESTAMPTZ NULL
- **Constraints**
  - Only one active room per circle: unique `(circle_id)` where `status='active'`

---

## Connection Map

### Frontend → Cloudflare Worker

Worker package: `workers/realtime-voice`

- **Admin login**
  - `POST /admin/login`
  - Body: `{ "email": "admin@thecircleplatform.org", "password": "…" }`
  - Returns: `{ token, adminId, email }`

- **User lookup by custom ID (BG format)**
  - `POST /admin/users/lookup`
  - Header: `Authorization: Bearer <admin-token>`
  - Body: `{ "customId": "BG000001" }`

- **Get or create a private chat by two custom IDs**
  - `POST /admin/chats/getOrCreate`
  - Header: `Authorization: Bearer <admin-token>`
  - Body: `{ "user1CustomId": "BG000001", "user2CustomId": "BG123456" }`
  - Creates or returns one `private_chats` row for the pair.

- **Public R2 avatar uploads**
  - `POST /admin/r2/upload` (multipart/form-data)
  - Header: `Authorization: Bearer <admin-token>`
  - Fields:
    - `kind`: `user` | `circle`
    - `id`: `<uuid>`
    - `file`: `<binary>`
  - Returns: `{ key, publicUrl }`

- **Voice rooms (RealtimeKit token broker)**
  - `POST /createRoom` (requires legacy user Bearer token today)
  - `POST /joinRoom`  (requires legacy user Bearer token today)
  - `POST /leaveRoom` (requires legacy user Bearer token today)
  - Purpose: the app calls the Worker to mint **RealtimeKit participant tokens**, then the client joins the call via `@cloudflare/realtimekit-react-native`.

### Worker → Neon (Postgres)

The Worker uses:
- `@neondatabase/serverless` (`workers/realtime-voice/src/neon.ts`)

It queries Neon for:
- Admin credential verification (`users.password_hash`)
- User lookup (`users.custom_id`)
- Chat creation (`private_chats`)
- Voice session bookkeeping (existing `voice_realtime_sessions` if present in your DB; separate from the new `voice_rooms`)

### Worker → Cloudflare R2

The Worker stores public objects in:
- `PUBLIC_R2` (R2 bucket binding in `wrangler.toml`)

And returns public URLs built from:
- `PUBLIC_R2_BASE_URL` + object key

---

## Admin Guide

### 1) Bootstrap admin access

- Run the migration:
  - `server/migrations/002_circle_core.sql`
- This seeds:
  - **Email**: `admin@thecircleplatform.org`
  - **Password**: `fRMEiN7L` (stored hashed using bcrypt via `pgcrypto`)

### 2) Admin login

Call `POST /admin/login` on the Worker to receive an **admin JWT**. Use it as:
- `Authorization: Bearer <token>`

### 3) Manage users

- **Lookup by Circle custom ID** (BG format)
  - Use `POST /admin/users/lookup`

### 4) Manage private chats

- **Create or reuse a DM**
  - Use `POST /admin/chats/getOrCreate`
  - The Worker enforces a stable “one chat per pair” rule (ordered-pair + unique index).

### 5) Manage avatars (R2)

- Upload user/circle avatars to R2 using `POST /admin/r2/upload`.
- Store the returned `publicUrl` into:
  - `users.avatar_url` or `circles.avatar_url` / `circles.banner_url`

---

## Environment / Secrets (Worker)

In `workers/realtime-voice/wrangler.toml`:
- **Secrets**
  - `NEON_DATABASE_URL`
  - `CF_API_TOKEN`
  - `JWT_SECRET` (legacy access token verification)
  - `ADMIN_JWT_SECRET` (admin session tokens)
- **Vars**
  - `CF_ACCOUNT_ID`
  - `REALTIMEKIT_APP_ID`
  - `REALTIMEKIT_PRESET_NAME`
  - `PUBLIC_R2_BASE_URL`
- **Bindings**
  - `PUBLIC_R2` (R2 bucket)

---

## Latest Frontend Changes

- Chat deleted-message text styling was updated in `client/screens/ChatScreen.tsx`:
  - `deletedBubbleBodyOutgoing` changed from white-tinted text to gray (`#64748B`)
  - `deletedTombstoneMetaOutgoing` changed from white-tinted text to gray (`#94A3B8`)
- Reply preview UX in chat bubbles was compacted in `client/components/quickReply/MessageInlineReply.tsx`:
  - reply snippet is now single-line, truncated text to prevent bubble/time overlap
  - inline reply duration/time chips were removed from the quote strip for cleaner layout
  - voice/video quote previews now use compact labels (`Voice: ...`, `Video: ...`)
- Voice-message reliability fixes were applied in frontend chat flow:
  - pending voice messages use local `fileUri` directly (no `URL.createObjectURL` path on mobile)
  - early blob/object URL revocation was removed from send path to avoid playback race conditions
- R2 voice upload path was hardened in `client/lib/voiceSend.ts` for native uploads using Expo FileSystem upload APIs.

