# Service Level Objectives

## Product SLOs
- App open p95: <= 2.0s
- Home feed API p95: <= 500ms
- Message API p95: <= 250ms
- Message delivery success: >= 99.9%
- Crash-free sessions: >= 99.5%

## Error Budgets
- Monthly API availability target: 99.9%
- Error budget spend alert at 50%, 75%, and 90%

## Dashboard Requirements
- Endpoint latency (p50/p95/p99)
- Error rate by endpoint and release
- Socket connection stability
- Feed request volume and success

## Incident Rules
- P0 user-facing outage: acknowledge in <= 10 minutes.
- P1 partial degradation: acknowledge in <= 30 minutes.
- All incidents produce postmortem with action items in 48 hours.
