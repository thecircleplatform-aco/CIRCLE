#pragma once

#include <functional>
#include <string>

void HandleAdminNativeMessage(
    const std::wstring& messageJson,
    const std::function<void(const std::wstring&)>& postReply);
