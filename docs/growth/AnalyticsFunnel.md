# Analytics Funnel Events

## Funnel Stages
- Acquisition
- Activation
- Retention
- Referral

## Event Taxonomy (v1)
- `home_feed_requested`
- `feed_post_created`
- `chat_message_sent`
- `moderation_report_created`
- `circle_join_clicked` (client event, planned)
- `first_session_completed` (client event, planned)
- `public_homepage_signin_clicked` (client event)
- `public_homepage_signup_clicked` (client event)
- `public_homepage_download_clicked` (client event)

## Minimum Payload Keys
- `userId` (or anonymous temp id)
- `sessionId`
- `platform`
- `eventTime`
- `eventProps`

## Data Quality Rules
- Events should be immutable and append-only.
- No raw secrets or credentials in payloads.
- Unknown event names are dropped at ingestion.
