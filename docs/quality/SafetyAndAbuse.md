# Safety And Abuse Controls

## Baseline Controls
- Content report endpoint for posts, users, and messages.
- Moderation queue with pending status.
- Input limits on report reason/details to reduce abuse vectors.
- Auth required for report creation.

## Abuse Prevention Roadmap
- Rate limit report spam by account and IP.
- Add user block/mute controls.
- Add automated spam and repeated-offender heuristics.
- Add moderator review UI and audit history.

## Operational Policy
- High severity reports triaged first.
- Repeat harmful behavior escalates to account suspension.
- Appeals workflow required before permanent bans.

## Metrics
- Reports per 1k users
- Median moderation response time
- Re-offense rate after warning
