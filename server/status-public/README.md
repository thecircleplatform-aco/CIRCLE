# Status page assets

## Your mascot (production)

Drop your image here as **`mascot.png`** (square, ~512×512 or larger).  
It replaces the demo and is served at `/status-assets/mascot.png`.

Also supported: `mascot.webp`, `mascot.svg`, `mascot.gif`, `mascot.jpg`

Or set a CDN URL in server `.env`:

```
CIRCLE_STATUS_MASCOT_URL=https://your-cdn.example/mascot.png
```

## Demo image (bundled)

**`mascot-demo.png`** is the default Circle icon preview shown until you add `mascot.png`.  
Do not delete it unless you always ship a custom `mascot.*` file.
