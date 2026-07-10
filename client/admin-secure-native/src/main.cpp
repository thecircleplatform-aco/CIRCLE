/**
 * Circle Admin Secure — C++ WebView2 shell (fast bundled virtual host).
 * Static UI loads instantly from resources/web via https://circle-admin-secure.local/
 * Python serve.py remains for future auth/captcha API layer (not used for static files).
 */
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <shlwapi.h>
#include <shellapi.h>
#include <wrl.h>
#include <wil/com.h>
#include <wil/result.h>
#include <WebView2.h>

#include <filesystem>
#include <string>
#include <thread>

#include "resource.h"
#include "systemDiagnostics.h"

#pragma comment(lib, "Shlwapi.lib")

using Microsoft::WRL::Callback;

namespace fs = std::filesystem;

static const wchar_t* kWindowClass = L"CircleAdminSecureDesktopWindow";
static const wchar_t* kVirtualHost = L"circle-admin-secure.local";
static const wchar_t* kBundledUrl = L"https://circle-admin-secure.local/index.html";
static const wchar_t* kDefaultDevUrl = L"http://localhost:5176/admin";

static HWND g_hwnd = nullptr;
static wil::com_ptr<ICoreWebView2Controller> g_controller;
static wil::com_ptr<ICoreWebView2> g_webview;

static std::wstring GetEnvWide(const wchar_t* name) {
  DWORD len = GetEnvironmentVariableW(name, nullptr, 0);
  if (len == 0) return L"";
  std::wstring value(len, L'\0');
  DWORD written = GetEnvironmentVariableW(name, value.data(), len);
  if (written == 0 || written >= len) return L"";
  value.resize(written);
  return value;
}

static bool IsDevMode() {
  std::wstring v = GetEnvWide(L"CIRCLE_ADMIN_SECURE_DEV");
  return v == L"1" || v == L"true" || v == L"TRUE";
}

static std::wstring GetExeDirectory() {
  wchar_t path[MAX_PATH]{};
  GetModuleFileNameW(nullptr, path, MAX_PATH);
  std::wstring exe(path);
  const size_t slash = exe.find_last_of(L"\\/");
  if (slash != std::wstring::npos) exe.resize(slash);
  return exe;
}

static std::wstring GetBundledWebRoot() {
  const fs::path root = fs::path(GetExeDirectory()) / L"resources" / L"web";
  std::error_code ec;
  const fs::path canonical = fs::weakly_canonical(root, ec);
  std::wstring out = (ec ? root : canonical).wstring();
  if (!out.empty() && out.back() != L'\\' && out.back() != L'/') out += L'\\';
  return out;
}

static bool BundledWebExists() {
  const fs::path index = fs::path(GetBundledWebRoot()) / L"index.html";
  return fs::exists(index);
}

static std::wstring ResolveStartUrl() {
  const std::wstring custom = GetEnvWide(L"CIRCLE_ADMIN_SECURE_URL");
  if (!custom.empty()) return custom;

  if (IsDevMode()) {
    const std::wstring devUrl = GetEnvWide(L"CIRCLE_ADMIN_SECURE_DEV_URL");
    return devUrl.empty() ? kDefaultDevUrl : devUrl;
  }

  if (BundledWebExists()) return kBundledUrl;

  return kDefaultDevUrl;
}

static bool IsInternalNavigationTarget(const std::wstring& target) {
  const bool isHttp =
      target.rfind(L"http://", 0) == 0 || target.rfind(L"https://", 0) == 0;
  if (!isHttp) return true;

  const bool isSecureLocal =
      target.rfind(L"http://circle-admin-secure.local", 0) == 0 ||
      target.rfind(L"https://circle-admin-secure.local", 0) == 0;
  const bool isLocalhost =
      target.rfind(L"http://localhost", 0) == 0 ||
      target.rfind(L"http://127.0.0.1", 0) == 0;

  return isSecureLocal || isLocalhost;
}

static void ResizeWebView() {
  if (!g_controller) return;
  RECT bounds{};
  GetClientRect(g_hwnd, &bounds);
  g_controller->put_Bounds(bounds);
}

static void OpenExternalUrl(const std::wstring& url) {
  ShellExecuteW(nullptr, L"open", url.c_str(), nullptr, nullptr, SW_SHOWNORMAL);
}

static HRESULT SetupBundledHostMapping(ICoreWebView2* webview) {
  if (!webview || IsDevMode() || !BundledWebExists()) return S_OK;

  wil::com_ptr<ICoreWebView2_3> webview3;
  RETURN_IF_FAILED(webview->QueryInterface(IID_PPV_ARGS(&webview3)));

  const std::wstring webRoot = GetBundledWebRoot();
  RETURN_IF_FAILED(webview3->SetVirtualHostNameToFolderMapping(
      kVirtualHost,
      webRoot.c_str(),
      COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY_CORS));

  return S_OK;
}

static BOOL DevToolsEnabledForBuild() {
#ifdef NDEBUG
  return FALSE;
#else
  return TRUE;
#endif
}

static void PostAdminNativeJson(const std::wstring& json) {
  if (!g_webview) return;
  g_webview->PostWebMessageAsJson(json.c_str());
}

static void HandleIncomingAdminNativeMessage(const std::wstring& json) {
  std::thread([json]() {
    HandleAdminNativeMessage(json, [](const std::wstring& reply) { PostAdminNativeJson(reply); });
  }).detach();
}

static HRESULT InitWebView(HWND hwnd) {
  RETURN_IF_FAILED(CreateCoreWebView2EnvironmentWithOptions(
      nullptr, nullptr, nullptr,
      Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
          [hwnd](HRESULT result, ICoreWebView2Environment* environment) -> HRESULT {
            if (FAILED(result)) return result;

            wil::com_ptr<ICoreWebView2Environment> env(environment);
            return env->CreateCoreWebView2Controller(
                hwnd,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                    [hwnd](HRESULT result, ICoreWebView2Controller* controller) -> HRESULT {
                      if (FAILED(result)) return result;

                      g_controller = controller;
                      RETURN_IF_FAILED(g_controller->get_CoreWebView2(&g_webview));

                      wil::com_ptr<ICoreWebView2Settings> settings;
                      RETURN_IF_FAILED(g_webview->get_Settings(&settings));
                      settings->put_AreDefaultContextMenusEnabled(TRUE);
                      settings->put_AreDevToolsEnabled(DevToolsEnabledForBuild());
                      settings->put_IsStatusBarEnabled(FALSE);
                      settings->put_IsWebMessageEnabled(TRUE);

                      RETURN_IF_FAILED(SetupBundledHostMapping(g_webview.get()));

                      g_webview->add_WebMessageReceived(
                          Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                              [](ICoreWebView2* sender,
                                 ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                                wil::unique_cotaskmem_string json;
                                RETURN_IF_FAILED(args->get_WebMessageAsJson(&json));
                                if (json) HandleIncomingAdminNativeMessage(json.get());
                                return S_OK;
                              })
                              .Get(),
                          nullptr);

                      g_webview->add_NewWindowRequested(
                          Callback<ICoreWebView2NewWindowRequestedEventHandler>(
                              [](ICoreWebView2* sender,
                                 ICoreWebView2NewWindowRequestedEventArgs* args) -> HRESULT {
                                wil::unique_cotaskmem_string uri;
                                args->get_Uri(&uri);
                                if (uri) OpenExternalUrl(uri.get());
                                args->put_Handled(TRUE);
                                return S_OK;
                              })
                              .Get(),
                          nullptr);

                      g_webview->add_NavigationStarting(
                          Callback<ICoreWebView2NavigationStartingEventHandler>(
                              [](ICoreWebView2* sender,
                                 ICoreWebView2NavigationStartingEventArgs* args) -> HRESULT {
                                wil::unique_cotaskmem_string uri;
                                args->get_Uri(&uri);
                                if (!uri) return S_OK;

                                const std::wstring target(uri.get());
                                if (!IsInternalNavigationTarget(target)) {
                                  args->put_Cancel(TRUE);
                                  OpenExternalUrl(target);
                                }
                                return S_OK;
                              })
                              .Get(),
                          nullptr);

                      ResizeWebView();
                      const std::wstring startUrl = ResolveStartUrl();
                      RETURN_IF_FAILED(g_webview->Navigate(startUrl.c_str()));

                      return S_OK;
                    })
                    .Get());
          })
          .Get()));

  return S_OK;
}

static LRESULT CALLBACK WndProc(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
  switch (msg) {
    case WM_SIZE:
      ResizeWebView();
      return 0;
    case WM_DESTROY:
      g_controller = nullptr;
      g_webview = nullptr;
      PostQuitMessage(0);
      return 0;
    default:
      return DefWindowProcW(hwnd, msg, wParam, lParam);
  }
}

static ATOM RegisterWindowClass(HINSTANCE hInstance) {
  WNDCLASSEXW wc{};
  wc.cbSize = sizeof(wc);
  wc.style = CS_HREDRAW | CS_VREDRAW;
  wc.lpfnWndProc = WndProc;
  wc.hInstance = hInstance;
  wc.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_CIRCLE_ADMIN_SECURE));
  wc.hCursor = LoadCursorW(nullptr, IDC_ARROW);
  wc.hbrBackground = reinterpret_cast<HBRUSH>(COLOR_WINDOW + 1);
  wc.lpszClassName = kWindowClass;
  wc.hIconSm = wc.hIcon;
  return RegisterClassExW(&wc);
}

int APIENTRY wWinMain(HINSTANCE hInstance, HINSTANCE, LPWSTR, int nCmdShow) {
  if (FAILED(CoInitializeEx(nullptr, COINIT_APARTMENTTHREADED))) return 1;

  if (!RegisterWindowClass(hInstance)) {
    CoUninitialize();
    return 1;
  }

  const int width = 1360;
  const int height = 900;
  const DWORD style = WS_OVERLAPPEDWINDOW;
  RECT rect{0, 0, width, height};
  AdjustWindowRect(&rect, style, FALSE);

  g_hwnd = CreateWindowExW(
      0,
      kWindowClass,
      L"Circle Admin Secure",
      style,
      CW_USEDEFAULT,
      CW_USEDEFAULT,
      rect.right - rect.left,
      rect.bottom - rect.top,
      nullptr,
      nullptr,
      hInstance,
      nullptr);

  if (!g_hwnd) {
    CoUninitialize();
    return 1;
  }

  SetWindowLongPtrW(g_hwnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(hInstance));
  SendMessageW(
      g_hwnd,
      WM_SETICON,
      ICON_BIG,
      reinterpret_cast<LPARAM>(LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_CIRCLE_ADMIN_SECURE))));

  ShowWindow(g_hwnd, nCmdShow);
  UpdateWindow(g_hwnd);

  if (FAILED(InitWebView(g_hwnd))) {
    DestroyWindow(g_hwnd);
    CoUninitialize();
    return 1;
  }

  MSG msg{};
  while (GetMessageW(&msg, nullptr, 0, 0)) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }

  CoUninitialize();
  return static_cast<int>(msg.wParam);
}
