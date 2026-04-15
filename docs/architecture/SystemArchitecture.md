# System Architecture

## Current Runtime Topology
- `client`: Expo React Native app (web + mobile targets).
- `server`: Node.js API with Express, Socket.IO, and PostgreSQL.

## Target Service Boundaries
- API Gateway (request auth, orchestration)
- Realtime Chat Service (Socket.IO + chat events)
- Feed Service (homepage and ranking candidates)
- Social Graph Service (follow/join/member relationships)
- Notification Service (inbox events and delivery scheduling)
- Moderation Service (reports and safety workflows)

## Data Stores
- PostgreSQL: users, circles, chats, messages, feed content, notifications, reports.
- Object storage (R2): media assets.

## Realtime Flow
1. Client sends message to API.
2. Message persisted in PostgreSQL.
3. Server emits event to chat room via Socket.IO.
4. Notification record created for recipients.

## Homepage Flow
1. Client requests homepage feed.
2. Feed service composes items from candidates + ranking.
3. Response includes modules and quick actions.
4. Client tracks impressions and interactions.
