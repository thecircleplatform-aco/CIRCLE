# Circle chat kit assets

Source-of-truth audio for message send/receive feedback (WhatsApp-like UX, Circle-unique tones).

| File | Role |
|------|------|
| `message-send.wav` | Outgoing message — soft filtered pop (not a voice chirp) |
| `message-receive.wav` | Incoming message — soft two-note chime |

## Regenerate sounds

```bash
node ./scripts/generate-chat-sounds.mjs
npm run chat:sync
```

Synced copies live under `client/assets/chat/`. App code imports via `client/lib/chatKit.ts`.
