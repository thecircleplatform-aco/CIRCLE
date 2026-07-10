# Tech Decisions

## Core Stack
- Client: Expo React Native with web support for single codebase leverage.
- API: Express + Socket.IO for low-latency delivery and iterative backend speed.
- Database: PostgreSQL for relational consistency and flexible indexing.
- Storage: Cloudflare R2 for media uploads.

## Why This Stack
- Fast iteration cycle for growth-stage product.
- Shared JS/TS ecosystem across app and backend.
- Proven developer velocity for social feature development.

## Engineering Standards
- Use strict API contracts with typed payloads where possible.
- Add feature flags for risky launches.
- Structured logging for every critical write path.
- No anonymous writes to social graph or message resources.

## Monorepo Evolution Path
- Keep existing `client/` and `server/` as the active apps.
- If the repo is split later, add workspace packages under `apps/`, `services/`, or `packages/` as needed.
- Migrate gradually without blocking alpha shipping.
