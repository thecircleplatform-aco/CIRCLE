; Circle Admin — Windows installer (NSIS)
; Build via: npm run admin:native:installer

!include "MUI2.nsh"
!include "LogicLib.nsh"

!define PRODUCT_NAME "Circle Admin"
!define PRODUCT_PUBLISHER "The Circle Platform"
!define PRODUCT_WEB_SITE "https://thecircleplatform.org"
!define PRODUCT_UNINST_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\CircleAdmin"
!define PRODUCT_UNINST_ROOT "HKLM"

; Version and paths are passed by build-installer.ps1:
;   makensis /DAPP_VERSION=2.0.0 /DSTAGING_DIR=... /DOUT_FILE=... circle-admin.nsi

!ifndef APP_VERSION
  !define APP_VERSION "2.0.0"
!endif
!ifndef STAGING_DIR
  !error "STAGING_DIR must be defined"
!endif
!ifndef OUT_FILE
  !define OUT_FILE "CircleAdmin-Setup-${APP_VERSION}-x64.exe"
!endif

Name "${PRODUCT_NAME} ${APP_VERSION}"
OutFile "${OUT_FILE}"
InstallDir "$PROGRAMFILES64\Circle Admin"
InstallDirRegKey HKLM "${PRODUCT_UNINST_KEY}" "InstallLocation"
RequestExecutionLevel admin
ShowInstDetails show
ShowUnInstDetails show
Unicode true

; WebView2 Evergreen runtime client id
!define WEBVIEW2_CLIENT_ID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

!define MUI_ABORTWARNING
!define MUI_ICON "${STAGING_DIR}\icon.ico"
!define MUI_UNICON "${STAGING_DIR}\icon.ico"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!insertmacro MUI_LANGUAGE "English"

Function .onInit
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLIENT_ID}" "pv"
  ${If} $0 == ""
    ReadRegStr $0 HKLM "SOFTWARE\Microsoft\EdgeUpdate\Clients\${WEBVIEW2_CLIENT_ID}" "pv"
  ${EndIf}
  ${If} $0 == ""
    MessageBox MB_YESNO|MB_ICONQUESTION \
      "Microsoft WebView2 Runtime was not detected.$\r$\n$\r$\nCircle Admin requires WebView2 (usually preinstalled on Windows 10/11).$\r$\n$\r$\nOpen the Microsoft download page now?" \
      /SD IDYES IDYES download_webview2 IDNO continue_install
    download_webview2:
      ExecShell "open" "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
    continue_install:
  ${EndIf}
FunctionEnd

Section "Circle Admin" SecMain
  SectionIn RO
  SetOutPath "$INSTDIR"
  File "${STAGING_DIR}\CircleAdmin.exe"
  File /r "${STAGING_DIR}\resources"

  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "DisplayName" "${PRODUCT_NAME}"
  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "DisplayVersion" "${APP_VERSION}"
  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "Publisher" "${PRODUCT_PUBLISHER}"
  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "URLInfoAbout" "${PRODUCT_WEB_SITE}"
  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${PRODUCT_UNINST_KEY}" "UninstallString" "$INSTDIR\Uninstall.exe"
  WriteRegDWORD HKLM "${PRODUCT_UNINST_KEY}" "NoModify" 1
  WriteRegDWORD HKLM "${PRODUCT_UNINST_KEY}" "NoRepair" 1

  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateDirectory "$SMPROGRAMS\Circle Admin"
  CreateShortCut "$SMPROGRAMS\Circle Admin\Circle Admin.lnk" "$INSTDIR\CircleAdmin.exe"
  CreateShortCut "$SMPROGRAMS\Circle Admin\Uninstall Circle Admin.lnk" "$INSTDIR\Uninstall.exe"
  CreateShortCut "$DESKTOP\Circle Admin.lnk" "$INSTDIR\CircleAdmin.exe"
SectionEnd

Section "Uninstall"
  Delete "$DESKTOP\Circle Admin.lnk"
  Delete "$SMPROGRAMS\Circle Admin\Circle Admin.lnk"
  Delete "$SMPROGRAMS\Circle Admin\Uninstall Circle Admin.lnk"
  RMDir "$SMPROGRAMS\Circle Admin"

  RMDir /r "$INSTDIR\resources"
  Delete "$INSTDIR\CircleAdmin.exe"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"

  DeleteRegKey HKLM "${PRODUCT_UNINST_KEY}"
SectionEnd
