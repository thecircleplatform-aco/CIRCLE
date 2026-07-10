# Circle brand media (single source of truth)

All mascots, logos, and status-page images live **here in this flat folder** — not under `client/assets/mascot/` or scattered paths.

## Files

| File | Use |
|------|-----|
| `logo.svg` | App ring mark (see `client/lib/appLogoSvg.ts`) |
| `circle-icon.svg` | Source for `icon.png` / splash (`npm --prefix client run assets:brand`) |
| `circle-logo.svg` | Legacy SVG export |
| `mascot.png` | Eddie / assistant mascot |
| `mascot-processing.gif` | Profile empty / loading |
| `status-mascot.png` | You tab → Status section |
| `mascot-demo.png` | Public status page until `mascot.png` is set |

## After you change anything here

```bash
npm run brand:sync
```

That copies into `client/assets/brand/` (Metro bundles) and `server/status-public/` (Fly Docker build context).

The live API also serves files directly from `brand/` when present.

Default face stickers stay in `client/assets/stickers/face/` (chat stickers, not brand marks).

## Composer kit (typing bar + tools)

Shared chat composer manifest: `brand/composer/README.md` → `client/assets/brand/composer/`.  
App config: `client/lib/brandComposerKit.ts` (same density + tools on web and mobile).
