cmake_minimum_required(VERSION 3.20)
project(CircleAdminDesktop LANGUAGES CXX RC)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

set(WEBVIEW2_VERSION "1.0.2592.51")
set(WIL_VERSION "1.0.240122.1")

if(NOT EXISTS "${CMAKE_BINARY_DIR}/packages/Microsoft.Web.WebView2")
  find_program(NUGET_EXE nuget)
  if(NOT NUGET_EXE)
    message(FATAL_ERROR "nuget not found on PATH. Install NuGet CLI or use Visual Studio 2022.")
  endif()
  execute_process(
    COMMAND ${NUGET_EXE} install Microsoft.Web.WebView2 -Version ${WEBVIEW2_VERSION}
            -ExcludeVersion -OutputDirectory ${CMAKE_BINARY_DIR}/packages
    RESULT_VARIABLE NUGET_WV2_RESULT
  )
  if(NOT NUGET_WV2_RESULT EQUAL 0)
    message(FATAL_ERROR "Failed to install Microsoft.Web.WebView2 NuGet package")
  endif()
  execute_process(
    COMMAND ${NUGET_EXE} install Microsoft.Windows.ImplementationLibrary -Version ${WIL_VERSION}
            -ExcludeVersion -OutputDirectory ${CMAKE_BINARY_DIR}/packages
    RESULT_VARIABLE NUGET_WIL_RESULT
  )
  if(NOT NUGET_WIL_RESULT EQUAL 0)
    message(FATAL_ERROR "Failed to install Microsoft.Windows.ImplementationLibrary NuGet package")
  endif()
endif()

set(WEBVIEW2_ROOT "${CMAKE_BINARY_DIR}/packages/Microsoft.Web.WebView2")
set(WIL_ROOT "${CMAKE_BINARY_DIR}/packages/Microsoft.Windows.ImplementationLibrary")

add_executable(CircleAdmin WIN32
  src/main.cpp
  src/systemDiagnostics.cpp
  src/app.rc
)

target_include_directories(CircleAdmin PRIVATE
  "${WEBVIEW2_ROOT}/build/native/include"
  "${WIL_ROOT}/include"
)

if(CMAKE_SIZEOF_VOID_P EQUAL 8)
  set(WEBVIEW2_ARCH x64)
else()
  set(WEBVIEW2_ARCH x86)
endif()

target_link_libraries(CircleAdmin PRIVATE
  "${WEBVIEW2_ROOT}/build/native/${WEBVIEW2_ARCH}/WebView2LoaderStatic.lib"
  Shlwapi
  Shell32
  Ole32
  User32
  Gdi32
  Winhttp
)

target_compile_definitions(CircleAdmin PRIVATE UNICODE _UNICODE)

set_target_properties(CircleAdmin PROPERTIES
  OUTPUT_NAME "CircleAdmin"
  RUNTIME_OUTPUT_DIRECTORY "${CMAKE_SOURCE_DIR}/out"
  RUNTIME_OUTPUT_DIRECTORY_DEBUG "${CMAKE_SOURCE_DIR}/out"
  RUNTIME_OUTPUT_DIRECTORY_RELEASE "${CMAKE_SOURCE_DIR}/out"
  RUNTIME_OUTPUT_DIRECTORY_RELWITHDEBINFO "${CMAKE_SOURCE_DIR}/out"
  RUNTIME_OUTPUT_DIRECTORY_MINSIZEREL "${CMAKE_SOURCE_DIR}/out"
)
