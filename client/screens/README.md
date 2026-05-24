# Legacy screens (do not add new files here)

New screens belong under **`client/src/<feature>/screens/`**.

| Legacy path | Target |
|-------------|--------|
| `screens/ChatScreen.tsx` | Re-export → `src/chats/screens/ChatThreadScreen.tsx` |
| `screens/tabs/ChatsScreen.tsx` | `src/chats/screens/ChatsListScreen.tsx` |
| `screens/admin/*` | `src/admin/screens/*` |

See [docs/WHATSAPP_STYLE_LAYOUT.md](../../docs/WHATSAPP_STYLE_LAYOUT.md).
