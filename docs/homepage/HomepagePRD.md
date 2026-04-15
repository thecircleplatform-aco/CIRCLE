# Homepage PRD (v1)

## Goal
Homepage must convert first-time users into active social users by driving at least one join/follow/message action in the first session.

## Primary Jobs
- Help users find relevant content and circles.
- Reduce friction to start chat or create content.
- Encourage return sessions through social feedback.

## User Stories
- As a new user, I want relevant communities quickly so I know where to start.
- As a returning user, I want fresh content and unread updates first.
- As a creator, I want a visible path to publish content.

## Functional Requirements
- Tabs: For You and Following.
- Feed cards with:
  - title
  - media preview
  - social proof counts
  - primary action (join/open/respond)
- Discover modules:
  - trending circles
  - recommended users
- Sticky create button.
- Inline notification summary.

## Prioritization Rules
- For You is default for cold-start users.
- Following is default for users with >= 3 followed entities and >= 2 sessions.
- Promote unread social interactions above passive content.

## Performance Requirements
- Home API payload <= 200KB at first load target.
- Time to interactive <= 2.5s on mid-tier devices.
- Scroll should maintain 55+ FPS on target devices.

## Experiment Hooks
- Test feed tab default.
- Test CTA copy variants.
- Test recommendation card ordering.

## Acceptance Criteria
- User can open homepage and perform first social action in under 2 minutes.
- No blocking UI errors on normal network.
- All core homepage events emitted successfully.
