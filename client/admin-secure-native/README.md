# Circle Admin Secure

Separate hardened admin desktop app:

- **C++** `CircleAdminSecure.exe` — WebView2 shell
- **Python** `serve.py` — localhost-only static server with security headers (127.0.0.1:7841)
- **RN** `AdminSecureApp` — same `AdminWebDashboardScreen` UI, no login in v1 preview

## Build & run

```powershell
npm run admin-secure:native:build
npm run admin-secure:native:dev
```

Requires **Python 3** on PATH.

## Layout

```
out/CircleAdminSecure/
  CircleAdminSecure.exe
  resources/web/          # bundled AdminSecureApp export
  resources/server/serve.py
```

Future: captcha, auth walls, rate limits in Python layer.
