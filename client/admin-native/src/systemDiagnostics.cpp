#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include "systemDiagnostics.h"

#include <windows.h>
#include <winhttp.h>

#include <chrono>
#include <sstream>
#include <string>
#include <vector>

#pragma comment(lib, "winhttp.lib")

namespace {

std::wstring JsonEscape(const std::wstring& in) {
  std::wstring out;
  out.reserve(in.size() + 8);
  for (wchar_t c : in) {
    switch (c) {
      case L'\\': out += L"\\\\"; break;
      case L'"': out += L"\\\""; break;
      case L'\n': out += L"\\n"; break;
      case L'\r': out += L"\\r"; break;
      case L'\t': out += L"\\t"; break;
      default: out += c; break;
    }
  }
  return out;
}

std::wstring ExtractJsonField(const std::wstring& json, const std::wstring& key) {
  const std::wstring needle = L"\"" + key + L"\"";
  size_t pos = json.find(needle);
  if (pos == std::wstring::npos) return L"";
  pos = json.find(L':', pos + needle.size());
  if (pos == std::wstring::npos) return L"";
  pos = json.find_first_not_of(L" \t\r\n", pos + 1);
  if (pos == std::wstring::npos) return L"";
  if (json[pos] == L'"') {
    ++pos;
    std::wstring out;
    while (pos < json.size() && json[pos] != L'"') {
      if (json[pos] == L'\\' && pos + 1 < json.size()) {
        out += json[pos + 1];
        pos += 2;
      } else {
        out += json[pos++];
      }
    }
    return out;
  }
  size_t end = json.find_first_of(L",}\r\n", pos);
  if (end == std::wstring::npos) end = json.size();
  std::wstring raw = json.substr(pos, end - pos);
  while (!raw.empty() && (raw.front() == L' ' || raw.front() == L'\t')) raw.erase(raw.begin());
  while (!raw.empty() && (raw.back() == L' ' || raw.back() == L'\t')) raw.pop_back();
  return raw;
}

std::wstring RunPowerShell(const std::wstring& script) {
  SECURITY_ATTRIBUTES sa{};
  sa.nLength = sizeof(sa);
  sa.bInheritHandle = TRUE;

  HANDLE readPipe = nullptr;
  HANDLE writePipe = nullptr;
  if (!CreatePipe(&readPipe, &writePipe, &sa, 0)) return L"";

  SetHandleInformation(readPipe, HANDLE_FLAG_INHERIT, 0);

  std::wstring cmd =
      L"powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command \"" +
      script + L"\"";

  STARTUPINFOW si{};
  si.cb = sizeof(si);
  si.dwFlags = STARTF_USESTDHANDLES;
  si.hStdOutput = writePipe;
  si.hStdError = writePipe;

  PROCESS_INFORMATION pi{};
  std::vector<wchar_t> cmdBuf(cmd.begin(), cmd.end());
  cmdBuf.push_back(L'\0');

  if (!CreateProcessW(nullptr, cmdBuf.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW, nullptr,
                      nullptr, &si, &pi)) {
    CloseHandle(readPipe);
    CloseHandle(writePipe);
    return L"";
  }

  CloseHandle(writePipe);

  std::string bytes;
  char buffer[4096];
  DWORD read = 0;
  while (ReadFile(readPipe, buffer, sizeof(buffer), &read, nullptr) && read > 0) {
    bytes.append(buffer, buffer + read);
  }

  CloseHandle(readPipe);
  WaitForSingleObject(pi.hProcess, 120000);
  CloseHandle(pi.hProcess);
  CloseHandle(pi.hThread);

  if (bytes.empty()) return L"";
  int wideLen = MultiByteToWideChar(CP_UTF8, 0, bytes.c_str(), static_cast<int>(bytes.size()), nullptr, 0);
  if (wideLen <= 0) {
    wideLen = MultiByteToWideChar(CP_ACP, 0, bytes.c_str(), static_cast<int>(bytes.size()), nullptr, 0);
    if (wideLen <= 0) return L"";
    std::wstring out(wideLen, L'\0');
    MultiByteToWideChar(CP_ACP, 0, bytes.c_str(), static_cast<int>(bytes.size()), out.data(), wideLen);
    return out;
  }
  std::wstring out(wideLen, L'\0');
  MultiByteToWideChar(CP_UTF8, 0, bytes.c_str(), static_cast<int>(bytes.size()), out.data(), wideLen);
  return out;
}

std::wstring GetEnvWide(const wchar_t* name) {
  DWORD len = GetEnvironmentVariableW(name, nullptr, 0);
  if (len == 0) return L"";
  std::wstring value(len, L'\0');
  DWORD written = GetEnvironmentVariableW(name, value.data(), len);
  if (written == 0 || written >= len) return L"";
  value.resize(written);
  return value;
}

std::wstring DefaultSpeedHost() {
  const std::wstring custom = GetEnvWide(L"CIRCLE_ADMIN_API_HOST");
  if (!custom.empty()) return custom;
  return L"cool-cherry-4806.fly.dev";
}

void ParseHostPort(const std::wstring& hostPort, std::wstring& host, INTERNET_PORT& port, bool& secure) {
  host = hostPort;
  port = INTERNET_DEFAULT_HTTPS_PORT;
  secure = true;
  if (host.rfind(L"https://", 0) == 0) {
    host = host.substr(8);
    secure = true;
    port = INTERNET_DEFAULT_HTTPS_PORT;
  } else if (host.rfind(L"http://", 0) == 0) {
    host = host.substr(7);
    secure = false;
    port = INTERNET_DEFAULT_HTTP_PORT;
  }
  const size_t slash = host.find(L'/');
  if (slash != std::wstring::npos) host = host.substr(0, slash);
  const size_t colon = host.find(L':');
  if (colon != std::wstring::npos) {
    port = static_cast<INTERNET_PORT>(_wtoi(host.substr(colon + 1).c_str()));
    host = host.substr(0, colon);
  }
}

struct AdapterInfo {
  std::wstring name;
  std::wstring status;
};

AdapterInfo GetPrimaryAdapter() {
  AdapterInfo info{L"unknown", L"unknown"};
  const std::wstring json = RunPowerShell(
      L"try { Get-NetAdapter | Where-Object Status -eq 'Up' | Select-Object -First 1 Name,Status | ConvertTo-Json -Compress } catch { '{}' }");
  if (json.empty()) return info;
  const std::wstring name = ExtractJsonField(json, L"Name");
  const std::wstring status = ExtractJsonField(json, L"Status");
  if (!name.empty()) info.name = name;
  if (!status.empty()) info.status = status;
  return info;
}

int MeasureLatencyMs(const std::wstring& hostPort) {
  std::wstring host;
  INTERNET_PORT port = 0;
  bool secure = true;
  ParseHostPort(hostPort, host, port, secure);

  HINTERNET session = WinHttpOpen(L"CircleAdminNative/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                                  WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
  if (!session) return -1;

  const auto start = std::chrono::steady_clock::now();
  HINTERNET connect = WinHttpConnect(session, host.c_str(), port, 0);
  if (!connect) {
    WinHttpCloseHandle(session);
    return -1;
  }

  HINTERNET request = WinHttpOpenRequest(
      connect, L"HEAD", L"/", nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
      secure ? WINHTTP_FLAG_SECURE : 0);
  if (!request) {
    WinHttpCloseHandle(connect);
    WinHttpCloseHandle(session);
    return -1;
  }

  BOOL ok = WinHttpSendRequest(request, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0, 0, 0);
  if (ok) ok = WinHttpReceiveResponse(request, nullptr);
  const auto end = std::chrono::steady_clock::now();

  WinHttpCloseHandle(request);
  WinHttpCloseHandle(connect);
  WinHttpCloseHandle(session);

  if (!ok) return -1;
  return static_cast<int>(std::chrono::duration_cast<std::chrono::milliseconds>(end - start).count());
}

double MeasureDownloadMbps(const std::wstring& hostPort) {
  std::wstring host;
  INTERNET_PORT port = 0;
  bool secure = true;
  ParseHostPort(hostPort, host, port, secure);

  HINTERNET session = WinHttpOpen(L"CircleAdminNative/1.0", WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                                  WINHTTP_NO_PROXY_NAME, WINHTTP_NO_PROXY_BYPASS, 0);
  if (!session) return -1.0;

  HINTERNET connect = WinHttpConnect(session, host.c_str(), port, 0);
  if (!connect) {
    WinHttpCloseHandle(session);
    return -1.0;
  }

  HINTERNET request = WinHttpOpenRequest(
      connect, L"GET", L"/health", nullptr, WINHTTP_NO_REFERER, WINHTTP_DEFAULT_ACCEPT_TYPES,
      secure ? WINHTTP_FLAG_SECURE : 0);
  if (!request) {
    WinHttpCloseHandle(connect);
    WinHttpCloseHandle(session);
    return -1.0;
  }

  const auto start = std::chrono::steady_clock::now();
  if (!WinHttpSendRequest(request, WINHTTP_NO_ADDITIONAL_HEADERS, 0, WINHTTP_NO_REQUEST_DATA, 0, 0, 0) ||
      !WinHttpReceiveResponse(request, nullptr)) {
    WinHttpCloseHandle(request);
    WinHttpCloseHandle(connect);
    WinHttpCloseHandle(session);
    return -1.0;
  }

  DWORD totalBytes = 0;
  for (;;) {
    DWORD available = 0;
    if (!WinHttpQueryDataAvailable(request, &available) || available == 0) break;
    std::vector<char> chunk(available);
    DWORD read = 0;
    if (!WinHttpReadData(request, chunk.data(), available, &read) || read == 0) break;
    totalBytes += read;
    if (totalBytes > 512 * 1024) break;
  }

  const auto end = std::chrono::steady_clock::now();
  WinHttpCloseHandle(request);
  WinHttpCloseHandle(connect);
  WinHttpCloseHandle(session);

  const double seconds = std::chrono::duration<double>(end - start).count();
  if (seconds <= 0.0 || totalBytes == 0) return -1.0;
  return (static_cast<double>(totalBytes) * 8.0) / (seconds * 1000000.0);
}

struct DefenderStatus {
  bool available = false;
  bool realTimeProtection = false;
  bool antivirusEnabled = false;
  int signatureAgeDays = -1;
  int quickScanAgeHours = -1;
  std::wstring computerState = L"unknown";
};

DefenderStatus ReadDefenderStatus() {
  DefenderStatus d;
  const std::wstring json = RunPowerShell(
      L"try { Get-MpComputerStatus | Select-Object RealTimeProtectionEnabled,AntivirusEnabled,AntivirusSignatureAge,QuickScanAge,ComputerState | ConvertTo-Json -Compress } catch { '{}' }");
  if (json.empty() || json.find(L"{") == std::wstring::npos) return d;
  d.available = true;
  d.realTimeProtection = ExtractJsonField(json, L"RealTimeProtectionEnabled") == L"True";
  d.antivirusEnabled = ExtractJsonField(json, L"AntivirusEnabled") == L"True";
  const std::wstring sigAge = ExtractJsonField(json, L"AntivirusSignatureAge");
  const std::wstring quickAge = ExtractJsonField(json, L"QuickScanAge");
  if (!sigAge.empty()) d.signatureAgeDays = _wtoi(sigAge.c_str());
  if (!quickAge.empty()) d.quickScanAgeHours = _wtoi(quickAge.c_str());
  d.computerState = ExtractJsonField(json, L"ComputerState");
  if (d.computerState.empty()) d.computerState = L"unknown";
  return d;
}

struct ThreatItem {
  std::wstring name;
  int severity = 0;
  std::wstring detectedAt;
};

std::vector<ThreatItem> ReadThreats() {
  std::vector<ThreatItem> items;
  const std::wstring json = RunPowerShell(
      L"try { Get-MpThreatDetection | Select-Object -First 8 ThreatName,SeverityID,InitialDetectionTime | ConvertTo-Json -Compress } catch { '[]' }");
  if (json.empty()) return items;

  if (json.find(L"[") == std::wstring::npos) {
    ThreatItem t;
    t.name = ExtractJsonField(json, L"ThreatName");
    if (!t.name.empty()) {
      t.severity = _wtoi(ExtractJsonField(json, L"SeverityID").c_str());
      t.detectedAt = ExtractJsonField(json, L"InitialDetectionTime");
      items.push_back(t);
    }
    return items;
  }

  size_t pos = 0;
  while ((pos = json.find(L"ThreatName", pos)) != std::wstring::npos) {
    ThreatItem t;
    t.name = ExtractJsonField(json.substr(pos), L"ThreatName");
    t.severity = _wtoi(ExtractJsonField(json.substr(pos), L"SeverityID").c_str());
    t.detectedAt = ExtractJsonField(json.substr(pos), L"InitialDetectionTime");
    if (!t.name.empty()) items.push_back(t);
    pos += 10;
    if (items.size() >= 8) break;
  }
  return items;
}

std::wstring FirewallProfileState(const std::wstring& profile) {
  const std::wstring out = RunPowerShell(
      L"(Get-NetFirewallProfile -Name " + profile + L").Enabled");
  if (out.find(L"True") != std::wstring::npos) return L"ON";
  if (out.find(L"False") != std::wstring::npos) return L"OFF";
  return L"unknown";
}

bool ReadUacEnabled() {
  HKEY key = nullptr;
  if (RegOpenKeyExW(HKEY_LOCAL_MACHINE,
                    L"SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System", 0,
                    KEY_READ | KEY_WOW64_64KEY, &key) != ERROR_SUCCESS) {
    return false;
  }
  DWORD value = 0;
  DWORD size = sizeof(value);
  const LSTATUS st = RegQueryValueExW(key, L"EnableLUA", nullptr, nullptr, reinterpret_cast<LPBYTE>(&value), &size);
  RegCloseKey(key);
  return st == ERROR_SUCCESS && value != 0;
}

std::wstring BuildSnapshotJson(const std::wstring& testHost, bool includeNetworkTest) {
  const AdapterInfo adapter = GetPrimaryAdapter();
  int latencyMs = -1;
  double downloadMbps = -1.0;
  if (includeNetworkTest) {
    latencyMs = MeasureLatencyMs(testHost);
    downloadMbps = MeasureDownloadMbps(testHost);
  }

  const DefenderStatus defender = ReadDefenderStatus();
  const auto threats = ReadThreats();
  const bool uac = ReadUacEnabled();
  const std::wstring fwDomain = FirewallProfileState(L"Domain");
  const std::wstring fwPrivate = FirewallProfileState(L"Private");
  const std::wstring fwPublic = FirewallProfileState(L"Public");

  const auto nowMs = std::chrono::duration_cast<std::chrono::milliseconds>(
                         std::chrono::system_clock::now().time_since_epoch())
                         .count();

  std::wstringstream ss;
  ss << L"{"
     << L"\"timestamp\":" << nowMs << L","
     << L"\"network\":{"
     << L"\"adapterName\":\"" << JsonEscape(adapter.name) << L"\","
     << L"\"adapterStatus\":\"" << JsonEscape(adapter.status) << L"\","
     << L"\"latencyMs\":" << (latencyMs >= 0 ? std::to_wstring(latencyMs) : L"null") << L","
     << L"\"downloadMbps\":" << (downloadMbps >= 0 ? std::to_wstring(downloadMbps) : L"null") << L","
     << L"\"testHost\":\"" << JsonEscape(testHost) << L"\""
     << L"},"
     << L"\"defender\":{"
     << L"\"available\":" << (defender.available ? L"true" : L"false") << L","
     << L"\"realTimeProtection\":" << (defender.realTimeProtection ? L"true" : L"false") << L","
     << L"\"antivirusEnabled\":" << (defender.antivirusEnabled ? L"true" : L"false") << L","
     << L"\"signatureAgeDays\":"
     << (defender.signatureAgeDays >= 0 ? std::to_wstring(defender.signatureAgeDays) : L"null") << L","
     << L"\"quickScanAgeHours\":"
     << (defender.quickScanAgeHours >= 0 ? std::to_wstring(defender.quickScanAgeHours) : L"null") << L","
     << L"\"computerState\":\"" << JsonEscape(defender.computerState) << L"\""
     << L"},"
     << L"\"firewall\":{"
     << L"\"domain\":\"" << JsonEscape(fwDomain) << L"\","
     << L"\"private\":\"" << JsonEscape(fwPrivate) << L"\","
     << L"\"public\":\"" << JsonEscape(fwPublic) << L"\""
     << L"},"
     << L"\"threats\":{\"count\":" << threats.size() << L",\"items\":[";
  for (size_t i = 0; i < threats.size(); ++i) {
    if (i) ss << L",";
    ss << L"{\"name\":\"" << JsonEscape(threats[i].name) << L"\",\"severity\":" << threats[i].severity
       << L",\"detectedAt\":\"" << JsonEscape(threats[i].detectedAt) << L"\"}";
  }
  ss << L"]},"
     << L"\"uac\":{\"enabled\":" << (uac ? L"true" : L"false") << L"}"
     << L"}";
  return ss.str();
}

void PostResult(const std::function<void(const std::wstring&)>& postReply, const std::wstring& requestId,
                bool ok, const std::wstring& dataJson, const std::wstring& error = L"") {
  std::wstringstream ss;
  ss << L"{\"type\":\"circleAdminNativeResult\",\"requestId\":\"" << JsonEscape(requestId) << L"\",\"ok\":"
     << (ok ? L"true" : L"false");
  if (ok) {
    ss << L",\"data\":" << dataJson;
  } else {
    ss << L",\"error\":\"" << JsonEscape(error.empty() ? L"native_action_failed" : error) << L"\"";
  }
  ss << L"}";
  postReply(ss.str());
}

}  // namespace

void HandleAdminNativeMessage(const std::wstring& messageJson,
                              const std::function<void(const std::wstring&)>& postReply) {
  if (messageJson.find(L"circleAdminNative") == std::wstring::npos) return;

  const std::wstring requestId = ExtractJsonField(messageJson, L"requestId");
  const std::wstring action = ExtractJsonField(messageJson, L"action");
  if (requestId.empty() || action.empty()) return;

  const std::wstring testHost = DefaultSpeedHost();

  if (action == L"workstationSnapshot") {
    const std::wstring data = BuildSnapshotJson(testHost, true);
    PostResult(postReply, requestId, true, data);
    return;
  }

  if (action == L"networkSpeedTest") {
    const int latencyMs = MeasureLatencyMs(testHost);
    const double downloadMbps = MeasureDownloadMbps(testHost);
    const AdapterInfo adapter = GetPrimaryAdapter();
    std::wstringstream data;
    data << L"{\"network\":{"
         << L"\"adapterName\":\"" << JsonEscape(adapter.name) << L"\","
         << L"\"adapterStatus\":\"" << JsonEscape(adapter.status) << L"\","
         << L"\"latencyMs\":" << (latencyMs >= 0 ? std::to_wstring(latencyMs) : L"null") << L","
         << L"\"downloadMbps\":" << (downloadMbps >= 0 ? std::to_wstring(downloadMbps) : L"null") << L","
         << L"\"testHost\":\"" << JsonEscape(testHost) << L"\""
         << L"}}";
    PostResult(postReply, requestId, true, data.str());
    return;
  }

  if (action == L"defenderQuickScan") {
    const std::wstring out = RunPowerShell(L"try { Start-MpScan -ScanType QuickScan; 'started' } catch { $_.Exception.Message }");
    const bool started = out.find(L"started") != std::wstring::npos;
    std::wstringstream data;
    data << L"{\"started\":" << (started ? L"true" : L"false") << L",\"message\":\""
         << JsonEscape(started ? L"Windows Defender quick scan started." : out) << L"\"}";
    PostResult(postReply, requestId, true, data.str());
    return;
  }

  PostResult(postReply, requestId, false, L"{}", L"unknown_action");
}
