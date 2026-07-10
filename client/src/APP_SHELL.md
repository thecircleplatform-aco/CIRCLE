# App shell (bootstrap)

Root providers, navigation container, deep links, and global error boundaries live in `App.js`, `components/AppShell.tsx`, and related modules — **not** under a `src/app/` folder (that path triggers Expo Router and can yield a blank screen with no routes).

Feature screens live in `src/<feature>/screens/`.
