# Circle TURN (coturn on Fly.io)

Optional relay for DM WebRTC when peer-to-peer UDP cannot connect. Deploy separately from `server/` (Circle API).

```bash
cd server/turn
fly apps create circle-turn-YOURNAME
fly secrets set TURN_SECRET="$(openssl rand -hex 24)"
fly deploy
```

Set matching secrets on the API app (`WEBRTC_TURN_*`). See `../DEPLOY_FLY.md`.
