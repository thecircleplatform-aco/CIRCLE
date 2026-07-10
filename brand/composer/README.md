# Circle composer kit (brand)

Shared typing bar + tools for **web and mobile** chat threads.

| Piece | App module |
|-------|------------|
| Typing bar / send | `client/components/ChatComposer.tsx` |
| Thread wrapper | `client/components/chat/ComposerBar.tsx` → `ChatComposerKit` |
| Formatting (B/I/S/mono) | `client/src/chat-kit/composer/FormattingToolbar.tsx` |
| Emoji / stickers / Eddie | `client/components/ChatComposerAccessoryPanel.tsx` |
| Attach strip (+) | `client/components/chat/ChatAttachSheet.tsx` |
| Keyboard slot | `client/src/chat-kit/keyboard/KeyboardAccessorySlot.tsx` |
| Config | `client/lib/brandComposerKit.ts` |

## Sync

```bash
npm run brand:sync
```

Copies this README to `client/assets/brand/composer/` so Metro and mobile builds share the same kit manifest.

## Density

`BRAND_CHAT_COMPOSER_COMPACT_DENSITY` in `brandComposerKit.ts` keeps web + native on the same compact typing bar (attach, emoji panel, voice, slash commands).
