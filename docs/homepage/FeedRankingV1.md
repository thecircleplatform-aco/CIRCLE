# Feed Ranking V1

## Ranking Objective
Maximize probability of meaningful action:
- watch >= 3 seconds
- join circle
- message/reply
- follow

## Candidate Sources
- Followed circles content
- Trending global content
- Similar-interest circles
- Social graph adjacency suggestions

## Scoring Formula (Initial)
`score = 0.35 * relevance + 0.25 * socialProof + 0.20 * freshness + 0.20 * engagementLikelihood`

## Signals
- Relevance:
  - explicit interests
  - past joins
  - watch/messaging behavior
- Social proof:
  - likes/comments/replies normalized by age
- Freshness:
  - decay over content age
- Engagement likelihood:
  - historical interactions by user cohort

## Cold Start Strategy
- Blend:
  - 40% trending
  - 30% regional language affinity
  - 20% onboarding-selected interests
  - 10% exploration diversity

## Guardrails
- Max 2 consecutive items from same creator.
- Max 1 ad/sponsored item every 8 cards (future-ready).
- Diversity floor for content type and topics.

## Metrics to Track
- CTR by rank position
- watch time per impression
- join rate from feed cards
- hide/report rate by content type
