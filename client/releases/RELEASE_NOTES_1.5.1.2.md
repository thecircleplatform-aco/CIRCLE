# Circle v1.5.1.2 Release Notes

Release date: 2026-04-24

## Highlights

- Rebuilt Drops creation into two clear modes:
  - Quick Drop (single tap on `+`)
  - Advanced Drop (double tap on `+`, opens `/drops/new`)
- Added optimistic composer close on post tap for faster UX.
- Connected client runtime to local backend flow and improved local API resiliency.

## Drops Creation Improvements

- Added a mobile-first Quick Drop bottom composer with:
  - inline formatting support (`*bold*`, `_italic_`, `~strike~`, `` `mono` ``)
  - image and multi-image attachments
  - faster posting flow
- Added Advanced Drop fullscreen editor with:
  - optional title
  - rich formatting toolbar
  - media block controls
  - preview mode
- Improved post rendering:
  - advanced title support on cards
  - richer inline text formatting rendering

## Image Editing (Advanced Drop)

- Added `ImageCanvasEditor` editing flow with:
  - crop mode presets (`free`, `square`, `portrait`)
  - rotate controls
  - draw layer with color/brush size
  - draggable text and emoji overlays
  - undo/redo stroke controls

## Voice & Video Media Reliability

- Kept voice and video upload pipelines enabled with local-backend fallback logic.
- Added upload-presign fallback handling across API bases for:
  - Drops create
  - Voice upload
  - Video upload
- Video send flow now enforces 60s behavior in client path (with user notice when source exceeds 60s).

## Architecture & Cleanup

- Introduced feature-first `src/` module structure:
  - `auth`, `chats`, `drops`, `explore`, `rooms`, `settings`, `shared`
- Added shared systems:
  - `src/shared/composer/richText.ts`
  - `src/shared/theme/tokens.ts`
  - `src/shared/ui/*`
  - `src/shared/navigation/*`
- Removed unused legacy Drops creation modal (`CreateDropModal`) and started migration to feature entrypoints.

## Notes

- This release focuses on Drops UX quality, media path stability, and structural refactor foundations for faster future iteration.
