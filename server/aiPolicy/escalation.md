# Escalation policy

- Rivenn and Ghost conversational replies: always DeepSeek.
- Translation: local NLLB first; DeepSeek on failure or forceQuality.
- Image scan: local NSFW first; block >= 0.85; review band 0.6–0.85 may escalate later.
- Drops audience: local Qwen first; DeepSeek tip when caption length >= 120 or complex hashtags.
- Never block user flows when local sidecar is offline — fall back gracefully.
