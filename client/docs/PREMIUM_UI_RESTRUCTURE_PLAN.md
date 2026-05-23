# Premium UI Restructure Plan — Circle Expo Client

> Reference mockups preserved; visual upgrade only. No route or feature removals.

---

## Phase 1 — Architecture & Screen Map

### Navigation hierarchy (as-is vs target visual)

| Layer | As-is (logic) | Target visual |
|-------|---------------|---------------|
| Root tabs | `drops`, `explore`, `chats`, `rooms`, `you` (BottomNavBar) | Same IDs; floating pill bar with accent glow on active tab |
| You tab home | Long ScrollView: ProfileHeader → menu rows (Activity, Calls, Your Circle, Notes, Settings blocks, Storage strip) | **Identity top** → **My space 2×2 grid** → **Quick actions row** → **Status card** → **Collapsed utilities / Settings depth** |
| You sub-pages | `page` state + web paths (`/you`, `/you/connections`, `/you/saveddrops`, `/you/devices`) | Unchanged routes; sub-screens get premium chrome (pill tabs, glass cards) |
| Settings depth | Inline `AppPreferenceSections` on You home scroll | Grouped cards: Account / Preferences / Data & Storage / Help |

**Tab IDs that must NOT change:** `drops`, `explore`, `chats`, `rooms`, `you`.

**Web paths that must NOT change:** `/you`, `/you/connections`, `/you/devices`, `/you/saveddrops` (legacy), saved drops canonical path from `SAVED_DROPS_PATH`.

### Screen relationships

```mermaid
flowchart TB
  subgraph tabs [Bottom Nav — unchanged IDs]
    drops[Drops]
    explore[Circles / Explore]
    chats[Chats]
    rooms[Rooms]
    you[You]
  end

  you --> profileHome[Profile Home Scroll]
  profileHome --> mySpace[My Space Grid]
  profileHome --> quickActions[Quick Actions]
  profileHome --> status[Circle Status Card]
  profileHome --> prefSections[AppPreferenceSections]

  mySpace --> savedDrops[SavedDropsScreen]
  mySpace --> notesFlow[Note Composer / Friends Notes]
  mySpace --> connections[ProfileConnectionsScreen]
  mySpace --> callHistory[CallHistoryScreen]

  quickActions --> noteComposer[Add Note]
  quickActions --> creatorStudio[Creator Studio]
  quickActions --> roomsTab[Rooms Tab — Go live / Create room]

  prefSections --> storage[StorageManagementScreen]
  prefSections --> privacy[Privacy / Notifications / Devices ...]

  connections --> segments[Circling | Circled by | Blocked]
```

### Per-screen specification

#### 1. Profile (You) — `ProfileScreen.tsx` home

| | |
|---|---|
| **Purpose** | Emotional identity hub; gateway to content, people, and settings |
| **Sections (target)** | Cinematic cover + avatar + stats · My space grid · Quick actions · Status · Settings groups · Sign out |
| **What stays** | ProfileHeader, all sub-page routes, call prefs API, RevenueCat block, moderator tools, sign-out, footer scroll targets |

#### 2. My Drops — `SavedDropsScreen.tsx`

| | |
|---|---|
| **Purpose** | Browse saved and owned drop media |
| **Sections (target)** | Pill tabs (Saved / My uploads / Liked) · Filter chips (All / Images / Videos / Voice) · Grid “This month” · List older months |
| **What stays** | `fetchSavedDrops`, `toggleDropSaveApi`, DropCard rendering |

#### 3. My Notes — (composer + friends feed via props)

| | |
|---|---|
| **Purpose** | Personal notes and friends’ timeline |
| **Sections (target)** | Access via My space tile + Quick action “Add note” |
| **What stays** | `onOpenNoteComposer`, `onOpenFriendsNotesFeed` callbacks |

#### 4. People — `ProfileConnectionsScreen.tsx`

| | |
|---|---|
| **Purpose** | Circling, Circled by, Blocked lists |
| **Sections (target)** | Floating pill segment switcher · Modern user cards with avatar ring |
| **What stays** | Segment logic, unblock flow, `onOpenUserProfile` |

#### 5. Storage — `StorageManagementScreen.tsx`

| | |
|---|---|
| **Purpose** | Manage uploads, cache, bulk actions |
| **Sections (target)** | Usage header + progress bar · 2×2 category cards · Recent files · Existing bulk/manage tools |
| **What stays** | All delete/save/cache APIs, SegmentTabs by kind |

#### 6. Settings — `AppPreferenceSections.tsx`

| | |
|---|---|
| **Purpose** | Account trust, preferences, data, help |
| **Sections (target)** | Account · Preferences · Data & Storage · Help group headers |
| **What stays** | Every handler and SettingsRow |

### Layer classification

| Layer | Screens / components |
|-------|---------------------|
| **Identity** | ProfileHeader, My space grid, Circle status, Edit profile |
| **Social** | ProfileConnectionsScreen, stats (Circling / Circled by) |
| **Content** | SavedDropsScreen, Notes flows, Creator Studio entry |
| **System** | AppPreferenceSections, StorageManagementScreen, Devices, Privacy |

### Must NOT change

- Bottom nav tab IDs and tab order
- You sub-page `Page` union and web history paths
- API contracts (`fetchSavedDrops`, `fetchSentMedia`, call prefs, connections APIs)
- Reviews removal in CircleInfo (do not reintroduce)
- GPU-unsafe patterns on web/Android (see Phase 2 motion rules)

---

## Phase 2 — UX Decisions & Design System

### Overloaded screens & fixes

| Screen | Problem | Fix |
|--------|---------|-----|
| Profile home | 6+ stacked menu cards before settings | Promote My space + quick actions; collapse Call toggles behind “Call settings” row |
| Profile home | Duplicate paths (Activity row + Calls section + Your Circle rows) | Grid tiles replace redundant rows; single People entry via Circles tile |
| Profile home | Inline sent-media strip duplicates Storage screen | Link row to Storage only; drop inline gallery from home |
| SavedDropsScreen | Flat list only | Tabs + filters + time-grouped grid/list |
| ProfileConnectionsScreen | Flat bordered tabs | Floating pill `SegmentTabs` |
| StorageManagementScreen | Jumps straight to bulk grid | Usage summary header + category cards above existing manager |
| AppPreferenceSections | One long “Chats & data” block | Split into Preferences vs Data & Storage kickers |

### Expandable cards & Settings depth

| Surface | Home (inline) | Settings depth |
|---------|---------------|----------------|
| Call prefs (5 toggles + policy) | Collapsed “Call settings” row | Expand inline or future sub-page |
| Circle Pro / RevenueCat | Stays on home (dev/support) | — |
| Moderator tools | Stays on home (role-gated) | — |
| Devices, Privacy, Notifications | Link rows in grouped cards | Existing sub-screens |
| Sent media management | Removed from home | StorageManagementScreen |

### Primary vs secondary actions

| Primary (home, always visible) | Secondary (cards / settings) |
|--------------------------------|------------------------------|
| My space tiles | Account email/password |
| Quick actions (note, drop, live, room) | Secure chat, chat appearance |
| Edit profile / avatar | Power saving, translation |
| Sign out | FAQ, policy, crew |

### Floating vs inline

| Component | Placement |
|-----------|-----------|
| BottomNavBar | Floating pill (existing); enhance active glow |
| People segment switcher | Floating pill below header |
| Saved Drops source tabs | Inline under header |
| Filter chips | Inline horizontal scroll |
| ChatScrollToLatestFab pattern | N/A on profile |

### Motion (GPU-safe)

Use helpers from `lib/webVisualSafe.ts`:

- `preferGpuSafeChrome()` — no heavy shadows/blur on web + Android
- `mobileWebCompositorSafe()` — avoid sticky Reanimated linked to scroll
- `preferSimpleExploreMotion()` — skip chip enter animations on web/Android
- `mobileWebDisableGradientPill()` — solid pill fills on segment controls

Allowed: `withSpring` / `withTiming` on opacity and scale (NavTabItem), press opacity, layout fade.

Avoid: backdrop-filter on mobile web, Skia blur stacks, parallax cover on Android web.

### Design tokens

#### Spacing (4/8 grid)

| Token | Value | Use |
|-------|-------|-----|
| `space.xs` | 4 | Icon gaps |
| `space.sm` | 8 | Chip padding |
| `space.md` | 12 | Card padding |
| `space.lg` | 16 | Section gaps |
| `space.xl` | 24 | Header breathing room |

Defined in `lib/premium/profileTokens.ts`.

#### Colors

- **Background:** `theme.bg` — cinematic dark `#080e1e` family (ShellTheme dark)
- **Surface:** `theme.surface` with hairline `theme.borderSubtle`
- **Accent glow:** `theme.accent` at 18–28% alpha for wells and active nav
- **Glass:** semi-opaque surface + border; BlurChrome only on iOS/desktop web nav

#### Typography scale

| Role | Size / weight |
|------|----------------|
| Display name | 18–20 / 700 |
| Section kicker | 12 / 700 uppercase, letter-spacing 0.4 |
| Row title | 15 / 600 |
| Row subtitle | 12 / 500 |
| Stat number | 18 / 800 |

#### Component primitives

- `PremiumSurface` — glass card wrapper
- `PremiumSectionHeader` — kicker + optional action
- `ProfileMySpaceGrid` — 2×2 tiles
- `ProfileQuickActions` — horizontal action chips

#### Nav rules

- 5 tabs fixed; Chats keeps `emphasis="primary"`
- Active tab: accent label + soft well; glow via CSS box-shadow on web only when `!preferGpuSafeChrome()` or subtle border glow when GPU-safe

---

## Phase 3 — Implementation checklist

| Priority | Item | Status |
|----------|------|--------|
| A | ProfileMySpaceGrid + ProfileQuickActions + ProfileScreen layout | Implemented |
| B | ProfileConnectionsScreen pill tabs + cards | Implemented |
| C | SavedDropsScreen tabs + filters + grouping | Implemented |
| D | StorageManagementScreen usage header | Implemented |
| E | BottomNavBar + NavTabItem glow | Implemented |
| F | AppPreferenceSections grouping | Implemented |
| Shared | PremiumSurface, PremiumSectionHeader, profileTokens | Implemented |

### Deferred (no backend / out of scope)

- My uploads / Liked drops tabs → honest empty states until API exists
- Notes dedicated screen (uses existing composer/feed callbacks)
- Real-time presence on People cards (decorative avatar ring only)
- Byte-accurate storage meter (counts-based bar until size API)

### Verification

1. Open **You** tab → see cover, My space grid, quick actions, grouped settings
2. Tap **Circles** tile → People screen with pill tabs
3. Tap **Drops** tile → Saved Drops with tabs/chips
4. Settings → **Data & Storage** → Storage screen with usage header
5. Bottom nav → floating pill with active glow on tab switch
