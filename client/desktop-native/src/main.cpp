/**
 * Circle native Windows desktop shell (WebView2).
 * Bundled mode: serves client/dist via virtual host https://circle.local/
 * Dev mode: set CIRCLE_DESKTOP_DEV=1 to load http://localhost:8005
 */
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <shlwapi.h>
#include <shellapi.h>
#include <shlobj_core.h>
#include <wrl.h>
#include <wil/com.h>
#include <wil/result.h>
#include <WebView2.h>

#include <algorithm>
#include <fstream>
#include <string>
#include <filesystem>
#include <sstream>
#include <unordered_map>
#include <vector>

#include "resource.h"

#pragma comment(lib, "Shlwapi.lib")

using Microsoft::WRL::Callback;

namespace fs = std::filesystem;

static const wchar_t* kWindowClass = L"CircleDesktopWindow";
static const wchar_t* kVirtualHost = L"circle.local";
static const wchar_t* kBundledUrl = L"http://circle.local/";
static const wchar_t* kDefaultDevUrl = L"http://localhost:8005";

static HWND g_hwnd = nullptr;
static wil::com_ptr<ICoreWebView2Environment> g_environment;
static wil::com_ptr<ICoreWebView2Controller> g_controller;
static wil::com_ptr<ICoreWebView2> g_webview;
static std::unordered_map<std::wstring, fs::path> g_localMediaTokens;
static unsigned long long g_localMediaTokenCounter = 1;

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
  std::wstring v = GetEnvWide(L"CIRCLE_DESKTOP_DEV");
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
  return root.wstring();
}

static bool BundledWebExists() {
  const fs::path index = fs::path(GetBundledWebRoot()) / L"index.html";
  return fs::exists(index);
}

static std::wstring ResolveStartUrl() {
  const std::wstring custom = GetEnvWide(L"CIRCLE_DESKTOP_URL");
  if (!custom.empty()) return custom;

  if (IsDevMode()) {
    const std::wstring devUrl = GetEnvWide(L"CIRCLE_DESKTOP_DEV_URL");
    return devUrl.empty() ? kDefaultDevUrl : devUrl;
  }

  if (BundledWebExists()) return kBundledUrl;

  // Fallback when bundle missing (developer convenience)
  return L"https://white-surf-6007.fly.dev";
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

static std::wstring JsonEscape(const std::wstring& in) {
  std::wstring out;
  out.reserve(in.size() + 8);
  for (wchar_t ch : in) {
    switch (ch) {
      case L'\\': out += L"\\\\"; break;
      case L'"': out += L"\\\""; break;
      case L'\n': out += L"\\n"; break;
      case L'\r': out += L"\\r"; break;
      case L'\t': out += L"\\t"; break;
      default: out += ch; break;
    }
  }
  return out;
}

static std::wstring FileNameJson(const fs::path& path) {
  return JsonEscape(path.filename().wstring());
}

static std::wstring GetKnownFolderPath(REFKNOWNFOLDERID id) {
  PWSTR raw = nullptr;
  if (FAILED(SHGetKnownFolderPath(id, KF_FLAG_DEFAULT, nullptr, &raw)) || !raw) return L"";
  std::wstring out(raw);
  CoTaskMemFree(raw);
  return out;
}

static std::wstring LowerExt(const fs::path& p) {
  std::wstring ext = p.extension().wstring();
  std::transform(ext.begin(), ext.end(), ext.begin(), [](wchar_t c) { return static_cast<wchar_t>(towlower(c)); });
  return ext;
}

static bool IsPhotoExt(const std::wstring& ext) {
  return ext == L".jpg" || ext == L".jpeg" || ext == L".png" || ext == L".gif" || ext == L".webp" || ext == L".bmp";
}

static bool IsVideoExt(const std::wstring& ext) {
  return ext == L".mp4" || ext == L".mov" || ext == L".webm" || ext == L".mkv" || ext == L".avi" || ext == L".m4v";
}

static bool IsAudioExt(const std::wstring& ext) {
  return ext == L".mp3" || ext == L".wav" || ext == L".m4a" || ext == L".aac" || ext == L".ogg" || ext == L".flac" || ext == L".wma";
}

static std::wstring MimeForExt(const std::wstring& ext) {
  if (ext == L".jpg" || ext == L".jpeg") return L"image/jpeg";
  if (ext == L".png") return L"image/png";
  if (ext == L".gif") return L"image/gif";
  if (ext == L".webp") return L"image/webp";
  if (ext == L".bmp") return L"image/bmp";
  if (ext == L".mp4" || ext == L".m4v") return L"video/mp4";
  if (ext == L".mov") return L"video/quicktime";
  if (ext == L".webm") return L"video/webm";
  if (ext == L".mp3") return L"audio/mpeg";
  if (ext == L".wav") return L"audio/wav";
  if (ext == L".m4a") return L"audio/mp4";
  if (ext == L".ogg") return L"audio/ogg";
  return L"application/octet-stream";
}

static long long FileTimeMs(const fs::file_time_type& ft) {
  using namespace std::chrono;
  const auto sctp = time_point_cast<milliseconds>(ft - fs::file_time_type::clock::now() + system_clock::now());
  return sctp.time_since_epoch().count();
}

static std::wstring RegisterLocalMediaPath(const fs::path& path) {
  const std::wstring token = std::to_wstring(g_localMediaTokenCounter++);
  g_localMediaTokens[token] = path;
  return token;
}

struct MediaFileRow {
  fs::path path;
  long long modifiedMs;
  std::wstring kind;
  std::wstring mime;
};

static std::vector<MediaFileRow> ListRecentDeviceMedia() {
  std::vector<fs::path> roots;
  for (const auto& p : {
         GetKnownFolderPath(FOLDERID_Pictures),
         GetKnownFolderPath(FOLDERID_Videos),
         GetKnownFolderPath(FOLDERID_Music),
         GetKnownFolderPath(FOLDERID_Downloads),
         GetKnownFolderPath(FOLDERID_Desktop),
       }) {
    if (!p.empty() && fs::exists(p)) roots.push_back(p);
  }

  std::vector<MediaFileRow> out;
  for (const auto& root : roots) {
    std::error_code ec;
    fs::recursive_directory_iterator it(root, fs::directory_options::skip_permission_denied, ec);
    fs::recursive_directory_iterator end;
    int visited = 0;
    for (; it != end && visited < 5000; it.increment(ec), ++visited) {
      if (ec) {
        ec.clear();
        continue;
      }
      const auto& entry = *it;
      if (!entry.is_regular_file(ec)) continue;
      const std::wstring ext = LowerExt(entry.path());
      std::wstring kind;
      if (IsPhotoExt(ext)) kind = L"photo";
      else if (IsVideoExt(ext)) kind = L"video";
      else if (IsAudioExt(ext)) kind = L"audio";
      else continue;
      long long modified = 0;
      try {
        modified = FileTimeMs(entry.last_write_time());
      } catch (...) {
        modified = 0;
      }
      out.push_back(MediaFileRow{entry.path(), modified, kind, MimeForExt(ext)});
    }
  }

  std::sort(out.begin(), out.end(), [](const MediaFileRow& a, const MediaFileRow& b) {
    return a.modifiedMs > b.modifiedMs;
  });
  if (out.size() > 160) out.resize(160);
  return out;
}

static void PostRecentDeviceMedia() {
  if (!g_webview) return;
  const auto rows = ListRecentDeviceMedia();
  std::wstringstream json;
  json << L"{\"type\":\"circle:recentDeviceMedia\",\"items\":[";
  bool first = true;
  for (const auto& row : rows) {
    const std::wstring token = RegisterLocalMediaPath(row.path);
    const std::wstring uri = std::wstring(L"http://") + kVirtualHost + L"/__circle_local_media__/" + token;
    if (!first) json << L",";
    first = false;
    json << L"{"
         << L"\"key\":\"native-" << token << L"\","
         << L"\"uri\":\"" << JsonEscape(uri) << L"\","
         << L"\"name\":\"" << FileNameJson(row.path) << L"\","
         << L"\"kind\":\"" << row.kind << L"\","
         << L"\"mimeType\":\"" << row.mime << L"\","
         << L"\"isVideo\":" << (row.kind == L"video" ? L"true" : L"false") << L","
         << L"\"isAudio\":" << (row.kind == L"audio" ? L"true" : L"false") << L","
         << L"\"savedAt\":" << row.modifiedMs
         << L"}";
  }
  json << L"]}";
  g_webview->PostWebMessageAsJson(json.str().c_str());
}

static std::vector<unsigned char> ReadAllBytes(const fs::path& path) {
  std::ifstream in(path, std::ios::binary | std::ios::ate);
  if (!in) return {};
  const std::streamsize size = in.tellg();
  if (size <= 0) return {};
  in.seekg(0, std::ios::beg);
  std::vector<unsigned char> bytes(static_cast<size_t>(size));
  if (!in.read(reinterpret_cast<char*>(bytes.data()), size)) return {};
  return bytes;
}

static HRESULT HandleLocalMediaRequest(ICoreWebView2WebResourceRequestedEventArgs* args, const std::wstring& uri) {
  const std::wstring prefix = std::wstring(L"http://") + kVirtualHost + L"/__circle_local_media__/";
  if (uri.rfind(prefix, 0) != 0) return S_FALSE;
  const std::wstring token = uri.substr(prefix.size());
  auto found = g_localMediaTokens.find(token);
  if (found == g_localMediaTokens.end() || !fs::exists(found->second)) {
    wil::com_ptr<ICoreWebView2WebResourceResponse> response;
    RETURN_IF_FAILED(g_environment->CreateWebResourceResponse(nullptr, 404, L"Not Found", L"", &response));
    args->put_Response(response.get());
    return S_OK;
  }
  const auto bytes = ReadAllBytes(found->second);
  wil::com_ptr<IStream> stream;
  if (!bytes.empty()) {
    stream.attach(SHCreateMemStream(bytes.data(), static_cast<UINT>(bytes.size())));
  }
  const std::wstring headers = L"Content-Type: " + MimeForExt(LowerExt(found->second)) + L"\r\nCache-Control: no-store\r\n";
  wil::com_ptr<ICoreWebView2WebResourceResponse> response;
  RETURN_IF_FAILED(g_environment->CreateWebResourceResponse(stream.get(), stream ? 200 : 500, stream ? L"OK" : L"Error", headers.c_str(), &response));
  args->put_Response(response.get());
  return S_OK;
}

static HRESULT SetupBundledHostMapping(ICoreWebView2* webview) {
  if (!webview || IsDevMode()) return S_OK;
  if (!BundledWebExists()) return S_OK;

  wil::com_ptr<ICoreWebView2_3> webview3;
  RETURN_IF_FAILED(webview->QueryInterface(IID_PPV_ARGS(&webview3)));

  const std::wstring webRoot = GetBundledWebRoot();
  RETURN_IF_FAILED(webview3->SetVirtualHostNameToFolderMapping(
      kVirtualHost,
      webRoot.c_str(),
      COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_ALLOW));

  return S_OK;
}

static HRESULT InitWebView(HWND hwnd) {
  wil::com_ptr<ICoreWebView2Environment> env;
  RETURN_IF_FAILED(CreateCoreWebView2EnvironmentWithOptions(
      nullptr, nullptr, nullptr,
      Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
          [hwnd](HRESULT result, ICoreWebView2Environment* environment) -> HRESULT {
            if (FAILED(result)) return result;

            wil::com_ptr<ICoreWebView2Environment> env(environment);
            g_environment = env;
            return env->CreateCoreWebView2Controller(
                hwnd,
                Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                    [hwnd, env](HRESULT result, ICoreWebView2Controller* controller) -> HRESULT {
                      if (FAILED(result)) return result;

                      g_controller = controller;
                      RETURN_IF_FAILED(g_controller->get_CoreWebView2(&g_webview));

                      wil::com_ptr<ICoreWebView2Settings> settings;
                      RETURN_IF_FAILED(g_webview->get_Settings(&settings));
                      settings->put_AreDefaultContextMenusEnabled(TRUE);
                      settings->put_AreDevToolsEnabled(TRUE);
                      settings->put_IsStatusBarEnabled(FALSE);

                      RETURN_IF_FAILED(SetupBundledHostMapping(g_webview.get()));

                      RETURN_IF_FAILED(g_webview->AddWebResourceRequestedFilter(
                          L"http://circle.local/__circle_local_media__/*",
                          COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL));
                      g_webview->add_WebResourceRequested(
                          Callback<ICoreWebView2WebResourceRequestedEventHandler>(
                              [](ICoreWebView2* sender,
                                 ICoreWebView2WebResourceRequestedEventArgs* args) -> HRESULT {
                                wil::com_ptr<ICoreWebView2WebResourceRequest> request;
                                RETURN_IF_FAILED(args->get_Request(&request));
                                wil::unique_cotaskmem_string uri;
                                RETURN_IF_FAILED(request->get_Uri(&uri));
                                if (!uri) return S_OK;
                                HRESULT handled = HandleLocalMediaRequest(args, uri.get());
                                return handled == S_FALSE ? S_OK : handled;
                              })
                              .Get(),
                          nullptr);

                      g_webview->add_WebMessageReceived(
                          Callback<ICoreWebView2WebMessageReceivedEventHandler>(
                              [](ICoreWebView2* sender,
                                 ICoreWebView2WebMessageReceivedEventArgs* args) -> HRESULT {
                                wil::unique_cotaskmem_string json;
                                RETURN_IF_FAILED(args->get_WebMessageAsJson(&json));
                                if (json && std::wstring(json.get()).find(L"circle:listRecentDeviceMedia") != std::wstring::npos) {
                                  PostRecentDeviceMedia();
                                }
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
                                const bool isHttp =
                                    target.rfind(L"http://", 0) == 0 ||
                                    target.rfind(L"https://", 0) == 0;
                                const bool isCircleLocal =
                                    target.rfind(L"http://circle.local", 0) == 0 ||
                                    target.rfind(L"https://circle.local", 0) == 0;
                                const bool isLocalhost =
                                    target.rfind(L"http://localhost", 0) == 0 ||
                                    target.rfind(L"http://127.0.0.1", 0) == 0;

                                if (isHttp && !isCircleLocal && !isLocalhost) {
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

                      ShowWindow(hwnd, SW_SHOW);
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
      g_environment = nullptr;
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
  wc.hIcon = LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_CIRCLE));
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

  const int width = 1280;
  const int height = 840;
  const DWORD style = WS_OVERLAPPEDWINDOW;
  RECT rect{0, 0, width, height};
  AdjustWindowRect(&rect, style, FALSE);

  g_hwnd = CreateWindowExW(
      0,
      kWindowClass,
      L"Circle",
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
  SendMessageW(g_hwnd, WM_SETICON, ICON_BIG, reinterpret_cast<LPARAM>(LoadIconW(hInstance, MAKEINTRESOURCEW(IDI_CIRCLE))));

  if (FAILED(InitWebView(g_hwnd))) {
    DestroyWindow(g_hwnd);
    CoUninitialize();
    return 1;
  }

  ShowWindow(g_hwnd, nCmdShow);
  UpdateWindow(g_hwnd);

  MSG msg{};
  while (GetMessageW(&msg, nullptr, 0, 0)) {
    TranslateMessage(&msg);
    DispatchMessageW(&msg);
  }

  CoUninitialize();
  return static_cast<int>(msg.wParam);
}
