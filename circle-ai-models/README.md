# Circle AI Models (local sidecar)

Python FastAPI service for **local-first** AI utilities:

| Endpoint | Model | Purpose |
|----------|-------|---------|
| `POST /translate` | NLLB-600M | Chat translation (200 langs) |
| `POST /tag-drop` | Qwen2.5-0.5B | Drops topic tags |
| `POST /suggest-audience` | Qwen2.5-0.5B | Audience JSON |
| `POST /scan-image` | Falconsai NSFW | Ghost image safety |

DeepSeek remains for **Rivenn**, **Ghost chat**, and optional Drops advice (via Node `aiRouter`).

## Testing phase (now)

Leave `CIRCLE_AI_MODELS_URL` **unset** in `server/.env`. Translation uses **DeepSeek only** (fast on dev PC). This sidecar stays in the repo for later — no need to run it while testing.

## Setup (Windows / local — when you enable models)

```powershell
cd circle-ai-models
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
python main.py
```

First request per endpoint downloads models into `models/cache/` (~3–4GB total over time).

## Node server

In `server/.env`:

```env
CIRCLE_AI_MODELS_URL=http://127.0.0.1:8000
```

Restart the API server. Translation, Drops tagging, audience suggest, and Ghost image scan use the sidecar when it is running. If the sidecar is offline, Node falls back (DeepSeek for translate, heuristics for Drops, allow for images).

## Health

- Sidecar: `GET http://127.0.0.1:8000/health`
- API (auth): `GET /api/ai/health`

## Env (sidecar)

| Variable | Default |
|----------|---------|
| `CIRCLE_AI_HOST` | `127.0.0.1` |
| `CIRCLE_AI_PORT` | `8000` |
| `CIRCLE_AI_MODELS_DIR` | `./models/cache` |
| `CIRCLE_AI_NSFW_BLOCK` | `0.85` |
| `CIRCLE_AI_NSFW_REVIEW` | `0.6` |

## Repo scripts

```powershell
npm run ai:models:install   # create venv + pip install
npm run ai:models           # start sidecar
```

Run API in another terminal: `cd server; npm run start`
