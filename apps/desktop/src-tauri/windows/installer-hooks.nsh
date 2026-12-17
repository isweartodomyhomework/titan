; Tauri NSIS installer hooks for Titan Launcher (bundle.windows.nsis.installerHooks
; in tauri.conf.json).
;
; Installer art: scripts/installer-art/render.mjs draws it from SVG, and the .svg
; next to each bitmap is the source. bundle.windows.nsis.sidebarImage is the
; 164x314 sidebar on the welcome and finish pages, headerImage the 150x57 banner
; on every other page, the uninstaller's included. Modern UI stretches each
; bitmap to its control, so at 125%, 150% and 200% display scale the 1x art would
; come out blocky: the functions below swap in the copy drawn at the window's
; scale. ${__FILEDIR__} is this file's folder (src-tauri\windows), so the paths
; do not depend on where makensis runs. On Windows before 10 1607 there is no
; GetDpiForWindow, the call yields no number and the 1x art stays.
!define TITAN_ART_DIR "${__FILEDIR__}"

; The launcher was called Titan Desktop until 0.2.5 (#723), and Tauri names the
; install folder, the uninstall entry and the shortcuts after the product. An
; update keeps the folder the app is in, and takes over the rest, so there is
; never a second app, entry or shortcut. Names spelled out: this file is
; included before the template defines PRODUCTNAME.
!define TITAN_OLD_NAME "Titan Desktop"
!define TITAN_OLD_EXE "titan-desktop.exe"
!define TITAN_UNINSTALL "Software\Microsoft\Windows\CurrentVersion\Uninstall"
; Where the old name kept its folder: under the publisher titan.tf since 0.1.5
; (#579), before that under "titan", taken from the identifier.
!define TITAN_OLD_PRODUCTKEY "Software\titan.tf\${TITAN_OLD_NAME}"
!define TITAN_OLDEST_PRODUCTKEY "Software\titan\${TITAN_OLD_NAME}"

; Offers the folder the app is in instead of the new default folder. A folder
; given with /D= or picked before is not the default one, and stays.
!macro TITAN_KEEP_FOLDER
  Push $0
  ${If} $INSTDIR == "$LOCALAPPDATA\Titan Launcher"
  ${AndIfNot} ${FileExists} "$INSTDIR\${TITAN_OLD_EXE}"
    ReadRegStr $0 SHCTX "${TITAN_OLD_PRODUCTKEY}" ""
    ${If} $0 == ""
    ${OrIfNot} ${FileExists} "$0\${TITAN_OLD_EXE}"
      ReadRegStr $0 SHCTX "${TITAN_OLDEST_PRODUCTKEY}" ""
    ${EndIf}
    ${If} $0 != ""
    ${AndIf} ${FileExists} "$0\${TITAN_OLD_EXE}"
      StrCpy $INSTDIR $0
    ${EndIf}
  ${EndIf}
  Pop $0
!macroend

; Art on the right of the header, the side Windows wizards keep it on, so the
; page title starts at the left edge.
!define MUI_HEADERIMAGE_RIGHT

; The uninstaller's icon. Tauri's NSIS template sets only the installer's icon
; (MUI_ICON, from bundle.windows.nsis.installerIcon), so uninstall.exe would keep
; the stock NSIS icon. Both use the app icon with clear space round it.
!ifndef MUI_UNICON
  !define MUI_UNICON "${TITAN_ART_DIR}\installer-icon.ico"
!endif

; Swaps in the sidebar and header drawn at the window's scale. Modern UI's
; .onGUIInit has already unpacked the 1x sidebar to modern-wizard.bmp (the
; welcome page reads it when it is first shown) and loaded the 1x header into
; control 1046, so the header is reloaded here. Only the UI runs .onGUIInit, so
; silent (/S) installs skip it. 96 dpi is 100%; halfway points pick the nearest
; drawn scale.
!macro TITAN_ART_FOR_SCALE UN
  Push $0
  System::Call "user32::GetDpiForWindow(p $HWNDPARENT) i .r0"
  IntCmp $0 168 titan_${UN}art200 0 titan_${UN}art200
  IntCmp $0 132 titan_${UN}art150 0 titan_${UN}art150
  IntCmp $0 108 titan_${UN}art125 0 titan_${UN}art125
  Goto titan_${UN}art_done
  titan_${UN}art200:
    !insertmacro TITAN_ART_SWAP "${UN}" "-200"
    Goto titan_${UN}art_done
  titan_${UN}art150:
    !insertmacro TITAN_ART_SWAP "${UN}" "-150"
    Goto titan_${UN}art_done
  titan_${UN}art125:
    !insertmacro TITAN_ART_SWAP "${UN}" "-125"
  titan_${UN}art_done:
  Pop $0
!macroend

; The uninstaller has no welcome or finish page, so it swaps the header only.
!macro TITAN_ART_SWAP UN SCALE
  !if "${UN}" == ""
    File "/oname=$PLUGINSDIR\modern-wizard.bmp" "${TITAN_ART_DIR}\installer-sidebar${SCALE}.bmp"
  !endif
  File "/oname=$PLUGINSDIR\modern-header.bmp" "${TITAN_ART_DIR}\installer-header${SCALE}.bmp"
  SetBrandingImage /IMGID=1046 /RESIZETOFIT "$PLUGINSDIR\modern-header.bmp"
!macroend

Function TitanInstallerArtForScale
  !insertmacro TITAN_ART_FOR_SCALE ""
  ; Before the folder page, so it shows the folder the app is in.
  !insertmacro TITAN_KEEP_FOLDER
FunctionEnd
!define MUI_CUSTOMFUNCTION_GUIINIT TitanInstallerArtForScale

Function un.TitanInstallerArtForScale
  !insertmacro TITAN_ART_FOR_SCALE "un"
FunctionEnd
!define MUI_CUSTOMFUNCTION_UNGUIINIT un.TitanInstallerArtForScale

; The old MSI. Tauri's template removes an MSI of the same product name before
; it installs, and no longer finds the one called Titan Desktop. Same steps:
; Windows asks for an administrator, and without a yes nothing is installed.
; $WixUninstallKey tells the template to make the shortcuts the MSI took along.
!macro TITAN_REMOVE_OLD_MSI
  Push $0
  Push $1
  Push $2
  Push $3
  StrCpy $0 0
  ${Do}
    EnumRegKey $1 HKLM "${TITAN_UNINSTALL}" $0
    ${If} $1 == ""
      ${ExitDo}
    ${EndIf}
    IntOp $0 $0 + 1
    ReadRegStr $2 HKLM "${TITAN_UNINSTALL}\$1" "DisplayName"
    ReadRegStr $3 HKLM "${TITAN_UNINSTALL}\$1" "Publisher"
    ${If} $2 == "${TITAN_OLD_NAME}"
      ReadRegStr $2 HKLM "${TITAN_UNINSTALL}\$1" "UninstallString"
      StrCpy $2 $2 7
      StrCpy $3 $3 5
      ${If} $2 == "msiexec"
      ${AndIf} $3 == "titan"
        ClearErrors
        ExecWait '"$SYSDIR\msiexec.exe" /x$1 /passive /norestart' $2
        ${If} ${Errors}
          StrCpy $2 1
        ${EndIf}
        ; 1605: it is gone already. 3010: gone, and Windows wants a restart.
        ${If} $2 <> 0
        ${AndIf} $2 <> 1605
        ${AndIf} $2 <> 3010
          ; 1602: the player said no.
          ${If} $2 <> 1602
            MessageBox MB_ICONEXCLAMATION "$(unableToUninstall)"
          ${EndIf}
          Abort
        ${EndIf}
        StrCpy $WixUninstallKey "${TITAN_UNINSTALL}\$1"
        ${ExitDo}
      ${EndIf}
    ${EndIf}
  ${Loop}
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro NSIS_HOOK_PREINSTALL
  ${If} ${Silent}
    ; No window, so .onGUIInit above did not run.
    !insertmacro TITAN_KEEP_FOLDER
    SetOutPath $INSTDIR
  ${Else}
    !insertmacro TITAN_REMOVE_OLD_MSI
  ${EndIf}
  ; The install checks for the running app the same way: TITAN_WAIT_FOR_READERS.
  Push $R8
  !insertmacro TITAN_WAIT_FOR_READERS "$INSTDIR\${MAINBINARYNAME}.exe"
  ; The template's File then writes over the app, and fails when Explorer has
  ; just mapped it to draw its icon: the running-app check itself makes Explorer
  ; look, a few milliseconds before. A silent update then keeps the old app and
  ; exits 0, a passive one waits on an Abort, Retry, Ignore box (#737). A mapped
  ; file can still be renamed, so with no process on the app, the old one moves
  ; aside and File writes a new file; POSTINSTALL deletes the old one.
  ${If} $R8 = 0
  ${AndIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
    Delete "$INSTDIR\${MAINBINARYNAME}.old"
    Rename "$INSTDIR\${MAINBINARYNAME}.exe" "$INSTDIR\${MAINBINARYNAME}.old"
  ${EndIf}
  Pop $R8
!macroend

; The template writes no CompanyName into setup.exe and uninstall.exe, so their
; Details tab showed an empty Company while titan-desktop.exe said titan.tf.
; Keep it the same as bundle.publisher in tauri.conf.json.
VIAddVersionKey "CompanyName" "titan.tf"

; A shortcut of the old name becomes the new one, or goes when that is there.
; Pinned taskbar icons keep working: they open the same file.
!macro TITAN_RENAME_SHORTCUT DIR
  ${If} ${FileExists} "${DIR}\${TITAN_OLD_NAME}.lnk"
    ${If} ${FileExists} "${DIR}\${PRODUCTNAME}.lnk"
      Delete "${DIR}\${TITAN_OLD_NAME}.lnk"
    ${Else}
      Rename "${DIR}\${TITAN_OLD_NAME}.lnk" "${DIR}\${PRODUCTNAME}.lnk"
    ${EndIf}
  ${EndIf}
!macroend

; Right after an install Windows reads the new app: Explorer extracts its icon
; and the Application Experience inventory (compattelrunner.exe) its version.
; Each opens titan-desktop.exe and maps it for a moment, and a file loaded as
; an image cannot be deleted, so an uninstall then would keep the app without
; a word (#737). The file is tried again for up to 5 seconds; one still held
; after that goes at the next restart.
!macro TITAN_DELETE_APP FILE
  Push $R9
  StrCpy $R9 0
  ${DoWhile} ${FileExists} "${FILE}"
    ${If} $R9 >= 50
      Delete /REBOOTOK "${FILE}"
      ${ExitDo}
    ${EndIf}
    Sleep 100
    Delete "${FILE}"
    IntOp $R9 $R9 + 1
  ${Loop}
  Pop $R9
!macroend

; The template's check for a running app comes next: it asks the Restart
; Manager who has the app open and closes them. One it may not close, such as
; that inventory, which runs as SYSTEM, makes a silent run stop at once (exit
; code 2) with nothing removed or installed, and a run with a window asks the
; player to close the app. So wait up to 5 seconds for such a reader to let go.
; The app itself, run by the player, the check closes as before, without the
; wait. Sets $R8 to 0 when the last look found no process using the file at
; all, else to 1.
!macro TITAN_WAIT_FOR_READERS FILE
  Push $0
  Push $1
  Push $2
  Push $3
  Push $R9
  StrCpy $R9 0
  ${Do}
    StrCpy $3 0
    StrCpy $R8 1
    !insertmacro RestartManager_StartSession $RestartManagerSession
    ${If} $RestartManagerSession != ""
      !insertmacro RestartManager_RegisterFile $RestartManagerSession "${FILE}"
      ${If} $0 = 0
        ; `$3`: why the processes using the file cannot be closed, 0 if they can.
        System::Call 'RSTRTMGR::RmGetList(p $RestartManagerSession, *i .r1, *i .r2, p 0, *i .r3) i .r0'
        ${If} $0 = 0
          StrCpy $R8 0
        ${EndIf}
        ${If} $0 <> ${ERROR_MORE_DATA}
          StrCpy $3 0
        ${EndIf}
      ${EndIf}
      !insertmacro RestartManager_EndSession $RestartManagerSession
    ${EndIf}
    ${If} $3 = 0
    ${OrIf} $R9 >= 50
      ${ExitDo}
    ${EndIf}
    Sleep 100
    IntOp $R9 $R9 + 1
  ${Loop}
  Pop $R9
  Pop $3
  Pop $2
  Pop $1
  Pop $0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  Push $R8
  !insertmacro TITAN_WAIT_FOR_READERS "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $R8
!macroend

; The template has deleted the app by now, unless something held it. An old app
; an install could not delete yet (PREINSTALL) goes too.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.exe"
  ${OrIf} ${FileExists} "$INSTDIR\${MAINBINARYNAME}.old"
    !insertmacro TITAN_DELETE_APP "$INSTDIR\${MAINBINARYNAME}.exe"
    !insertmacro TITAN_DELETE_APP "$INSTDIR\${MAINBINARYNAME}.old"
    RMDir "$INSTDIR"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ; The old app PREINSTALL moved aside.
  !insertmacro TITAN_DELETE_APP "$INSTDIR\${MAINBINARYNAME}.old"
  Push $0
  Push $1
  ; The player picked another folder: the old app goes, with its shortcuts. Its
  ; uninstaller runs in place (_?=), so the last file and the folder go here.
  ReadRegStr $0 SHCTX "${TITAN_OLD_PRODUCTKEY}" ""
  ${If} $0 != ""
  ${AndIf} $0 != $INSTDIR
  ${AndIf} ${FileExists} "$0\${TITAN_OLD_EXE}"
  ${AndIf} ${FileExists} "$0\uninstall.exe"
    ExecWait '"$0\uninstall.exe" /S _?=$0' $1
    ${If} $1 = 0
      ; That uninstaller is of the old release, without the retry above.
      !insertmacro TITAN_DELETE_APP "$0\${TITAN_OLD_EXE}"
      Delete "$0\uninstall.exe"
      RMDir "$0"
    ${EndIf}
  ${EndIf}
  !insertmacro TITAN_RENAME_SHORTCUT "$SMPROGRAMS"
  !insertmacro TITAN_RENAME_SHORTCUT "$DESKTOP"
  DeleteRegKey SHCTX "${TITAN_UNINSTALL}\${TITAN_OLD_NAME}"
  DeleteRegKey SHCTX "${TITAN_OLD_PRODUCTKEY}"
  DeleteRegKey SHCTX "${TITAN_OLDEST_PRODUCTKEY}"
  DeleteRegKey /ifempty SHCTX "Software\titan"
  Pop $1
  Pop $0
  ; Windows caches icons by file path, so after an upgrade Explorer could go on
  ; drawing the old icons. Tell the shell to refresh them.
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0x0000, p 0, p 0)'
!macroend
