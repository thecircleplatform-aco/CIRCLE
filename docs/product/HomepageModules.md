# Homepage Modules (v1)

## Objectives
- Personalize quickly for new and returning users.
- Convert discovery into social action.
- Keep navigation simple for web and mobile parity.

## Core Modules

### 1) For You Feed
- Ranked stream of mixed content:
  - Short videos
  - Circle highlights
  - Suggested conversations
- Ranking goals:
  - Maximize quality watch time
  - Increase joins and message starts

### 2) Following Feed
- Chronological + lightweight relevance blend from followed circles/profiles.
- Fallback to For You items when sparse.

### 3) Discover Rail
- Trending tags, sounds, and communities.
- "People you may know" cards.

### 4) Quick Actions
- Sticky create CTA.
- Invite contacts CTA.
- Start chat CTA from recommended users.

### 5) Notification Preview
- Top 3 high-priority notifications in home context:
  - New message
  - Reply to your content
  - New follower/join request

## UI/UX Rules
- First content paint within one viewport.
- Minimum tap target 44px.
- Keep first screen scannable in under 3 seconds.
- One primary CTA per module.

## Empty State Strategy
- New user: show onboarding cards and starter circles.
- Low-content state: blend editorial and trending content.
- Connectivity issues: cached feed snapshot with retry CTA.

## Event Instrumentation
- `home_opened`
- `feed_item_impression`
- `feed_item_opened`
- `circle_join_clicked`
- `quick_action_create_clicked`
- `quick_action_invite_clicked`
