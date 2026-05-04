# Voice & Video Call System — Analysis

## Verdict: It's **actually well-built**, but has real issues preventing it from working end-to-end

The architecture is solid — proper WebRTC + Socket.IO signaling, P2P with ICE servers, call state machine, etc. But there are several **concrete issues** that will prevent calls from working properly in practice.

---

## Architecture Overview

```mermaid
graph TD
    A[ChatScreen] -->|queueDmP2pOutgoing| B[dmP2pCallStore]
    B --> C[DmP2pCallShell]
    C -->|POST /api/dm-calls/start| D[Server: dmP2pCallService]
    D -->|Socket.IO: dm_p2p_call_invite| E[Callee: useDmVoiceSocket]
    E --> B
    C -->|voice:join_room| F[Server: voiceSignalingService]
    F -->|voice:signal offer/answer/ice| C
    C -->|RTCPeerConnection| G[WebRTC P2P Media]
```

| Layer | File(s) | Status |
|-------|---------|--------|
| **Call state machine** | `server/dmP2pCallService.js` | ✅ Complete — ringing→active→ended lifecycle, busy detection, ring timeout |
| **Voice signaling (Socket.IO `/voice`)** | `server/voiceSignalingService.js` | ✅ Complete — join/leave/signal/mute/presence |
| **Call preferences** | `server/userCallPrefsService.js` | ✅ Complete — incoming policy, camera defaults, call history |
| **Client API layer** | `client/lib/dmP2pCallApi.ts` | ✅ Complete — start/accept/decline/cancel/end + retry logic |
| **WebRTC runtime** | `client/calls/webrtcRuntime.ts` | ✅ Complete — web globals + native `@cloudflare/react-native-webrtc` |
| **Call store (Zustand)** | `client/calls/dmP2pCallStore.ts` | ✅ Complete — outgoing/incoming/event flow |
| **Call UI shell** | `client/calls/DmP2pCallShell.tsx` | ✅ Complete — full caller/callee pipeline, video, reconnect |
| **Socket listener hook** | `client/hooks/useDmVoiceSocket.ts` | ⚠️ Has issues (see below) |
| **App mount** | `client/App.js:979` | ✅ Mounted — `{phase !== 'auth' ? <DmP2pCallShell /> : null}` |

---

## Issues Found

### 🔴 Issue 1: `useDmVoiceSocket` creates a **duplicate Socket.IO connection**

[useDmVoiceSocket.ts](file:///c:/Users/Dell/CIRCLE-EXPO/client/hooks/useDmVoiceSocket.ts#L67-143)

The hook creates its **own** `io()` connection to the server on the default `/` namespace. But the app likely already has a main socket connection elsewhere (in the chat system). This means:

- **Two separate Socket.IO connections** compete for `identify_app`
- The `user:${userId}` room join may only happen on one socket, so `dm_p2p_call_invite` events may be sent to the other socket that doesn't have this listener
- The server emits call events via `io.to('user:${userId}')` but the hook's socket may not be in that room

### 🔴 Issue 2: Missing `Content-Type` header on call API requests

[dmP2pCallApi.ts:103-108](file:///c:/Users/Dell/CIRCLE-EXPO/client/lib/dmP2pCallApi.ts#L103-108) — `startDmP2pCallApi` sends a JSON body but doesn't include `'Content-Type': 'application/json'` in headers. The `sessionHeaders()` helper likely doesn't add it. This means the server may not parse the request body at all.

Same issue at [endDmP2pCallApi:239-244](file:///c:/Users/Dell/CIRCLE-EXPO/client/lib/dmP2pCallApi.ts#L239-244) — sends `{durationMs}` without Content-Type.

### 🟡 Issue 3: ICE servers endpoint may 404

[dmP2pCallApi.ts:60-71](file:///c:/Users/Dell/CIRCLE-EXPO/client/lib/dmP2pCallApi.ts#L60-71) — Calls `GET /api/webrtc/ice` but this endpoint may not exist on the server (need to verify). If it 404s, the call will fail with a confusing error. With **STUN-only** (no TURN), calls between users on different networks behind symmetric NATs will simply fail silently.

### 🟡 Issue 4: Audio-only calls render a hidden `<video>` element on web

[DmP2pCallShell.tsx:971](file:///c:/Users/Dell/CIRCLE-EXPO/client/calls/DmP2pCallShell.tsx#L971) — In the audio stage, the code still renders `<WebRtcVideo stream={remoteStreamRef.current} />`. This works but is wasteful and could cause browser permission prompts or UI glitches.

### 🟡 Issue 5: `callerDisplayName` logic is inverted 

[ChatScreen.tsx:3575](file:///c:/Users/Dell/CIRCLE-EXPO/client/screens/ChatScreen.tsx#L3575) — When starting a call, `peerDisplayName` is set to `roomTitle` (which is the **peer's** name). But in `startDmP2pCallApi`, this is sent as `callerDisplayName`. The server then forwards it to the callee as `callerDisplayName` — so the callee sees **their own chat title** instead of the caller's actual name.

### 🟡 Issue 6: No `Content-Type` on `accept`/`decline`/`cancel` (cosmetic)

These are `POST` with no body, so the missing Content-Type isn't actually a problem. But `end` does have a body and IS missing it (see Issue 2).

### 🟢 Issue 7: Race conditions handled well

The code actually handles multiple race conditions correctly:
- Callee joining before presence listener is bound → uses `joinedParticipants` ack
- Caller offer retry via `setInterval` every 5s
- Buffered signaling events until `dispatchVoiceSig` is ready
- Ghost busy cleanup with `pruneStaleBusyCalls` and `releaseGhostBusyForUser`

---

## Summary

| Severity | Issue | Impact |
|----------|-------|--------|
| 🔴 Critical | Duplicate socket connection — call events may not reach the listener | Calls won't ring / won't connect |
| 🔴 Critical | Missing `Content-Type: application/json` on `start` and `end` requests | Server can't parse call body → 400 error |
| 🟡 Medium | ICE servers endpoint may not exist | Call setup fails with bad error |
| 🟡 Medium | CallerDisplayName is actually peer's name | Confusing UX on incoming call screen |
| 🟡 Low | Hidden video element in audio-only calls | Minor perf/UX issue |

> [!IMPORTANT]
> The two **red** issues are likely the reason calls don't work. Fix those first, then the rest become relevant.

Want me to fix these issues?
