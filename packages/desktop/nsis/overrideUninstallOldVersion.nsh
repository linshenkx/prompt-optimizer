# Included from customCheckAppRunning inside Section "install" (after installUtil.nsh is loaded).
!ifmacrodef uninstallOldVersion
  !macroundef uninstallOldVersion
!endif

!macro uninstallOldVersion ROOT_KEY
  !define _PO_UOV_ID ${__LINE__}

  ClearErrors
  StrCpy $R0 0
  ReadRegStr $poOldUninstallStr ${ROOT_KEY} "${UNINSTALL_REGISTRY_KEY}" UninstallString
  ReadRegStr $poOldDisplayVersion ${ROOT_KEY} "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
  ReadRegStr $poOldInstallDir ${ROOT_KEY} "${INSTALL_REGISTRY_KEY}" InstallLocation
  ReadRegStr $poKeepShortcutsReg ${ROOT_KEY} "${INSTALL_REGISTRY_KEY}" KeepShortcuts

  ${if} $poOldUninstallStr == ""
    ClearErrors
    Goto _po_uov_end_${_PO_UOV_ID}
  ${endIf}

  Push "$poOldUninstallStr"
  Call _poRepairUninstallString
  Pop $poOldUninstallStr

  !insertmacro GetInQuotes $poOldUninstallerFile "$poOldUninstallStr"
  ${if} $poOldUninstallerFile == ""
    Push "$poOldUninstallStr"
    Call _poStripQuotes
    Pop $poOldUninstallerFile
  ${endIf}

  Push "$poOldInstallDir"
  Call _poStripQuotes
  Pop $poOldInstallDir

  ${if} $poOldInstallDir == ""
  ${andIf} $poOldUninstallerFile != ""
    Push $poOldUninstallerFile
    Call GetFileParent
    Pop $poOldInstallDir
  ${endIf}

  ${if} $poOldInstallDir == ""
  ${andIf} $poOldUninstallerFile == ""
    ClearErrors
    Goto _po_uov_end_${_PO_UOV_ID}
  ${endIf}

  ${ifNot} ${FileExists} "$poOldInstallDir\*.*"
    ClearErrors
    Goto _po_uov_end_${_PO_UOV_ID}
  ${endIf}

  ${if} $installMode == "CurrentUser"
  ${orIf} "${ROOT_KEY}" == "HKEY_CURRENT_USER"
    StrCpy $poUninstallFlags "/currentuser"
  ${else}
    StrCpy $poUninstallFlags "/allusers"
  ${endIf}

  !insertmacro setIsTryToKeepShortcuts
  ${if} $isTryToKeepShortcuts == "true"
    ${if} $poKeepShortcutsReg == "true"
    ${andIf} ${FileExists} "$appExe"
      StrCpy $poUninstallFlags "$poUninstallFlags --keep-shortcuts"
    ${endIf}
  ${endIf}

  ${if} ${isDeleteAppData}
    StrCpy $poUninstallFlags "$poUninstallFlags --delete-app-data"
  ${else}
    StrCpy $poUninstallFlags "$poUninstallFlags --updated"
  ${endIf}

  Push "$poOldDisplayVersion"
  Call _poCheckIsLegacyVersion
  Pop $poIsLegacyUninstaller

  # Stage uninstaller in $PLUGINSDIR (temp dir only; $INSTDIR is never touched prematurely)
  StrCpy $poOldUninstallerTemp "$PLUGINSDIR\old-uninstaller.exe"
  ${if} $poIsLegacyUninstaller == "1"
  ${orIfNot} ${FileExists} "$poOldUninstallerFile"
    File "/oname=$PLUGINSDIR\compat-uninstaller.exe" "${UNINSTALLER_OUT_FILE}"
    StrCpy $poOldUninstallerTemp "$PLUGINSDIR\compat-uninstaller.exe"
  ${else}
    !insertmacro copyFile "$poOldUninstallerFile" "$poOldUninstallerTemp"
  ${endIf}

  StrCpy $poRetryCount 0

  _po_uov_loop_${_PO_UOV_ID}:
    IntOp $poRetryCount $poRetryCount + 1

    ${if} $poRetryCount > 5
      StrCpy $poDiagBusyFile ""
      ClearErrors
      FileOpen $poDiagHandle "$PLUGINSDIR\${PO_UPGRADE_DIAGNOSTIC}" r
      ${ifNot} ${Errors}
        FileReadUTF16LE $poDiagHandle $poDiagBusyFile
        FileClose $poDiagHandle
      ${endIf}
      ${if} $poDiagBusyFile != ""
        StrCpy $poDiagMessage "$(uninstallFailed) (code $R0)$\r$\n$\r$\n$poDiagBusyFile"
      ${else}
        StrCpy $poDiagMessage "$(uninstallFailed) (code $R0)$\r$\n$\r$\n$poOldInstallDir"
      ${endIf}
      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$poDiagMessage" /SD IDCANCEL IDRETRY _po_uov_attempt_${_PO_UOV_ID}
      SetErrorLevel 2
      Quit
    ${endIf}

  _po_uov_attempt_${_PO_UOV_ID}:
    ClearErrors
    FileOpen $poDiagHandle "$PLUGINSDIR\${PO_UPGRADE_DIAGNOSTIC}" w
    ${ifNot} ${Errors}
      FileClose $poDiagHandle
    ${endIf}
    ClearErrors
    ExecWait '"$poOldUninstallerTemp" /S /KEEP_APP_DATA $poUninstallFlags --po-staged-upgrade _?=$poOldInstallDir' $R0
    IfErrors _po_uov_inplace_${_PO_UOV_ID} _po_uov_check_${_PO_UOV_ID}

  _po_uov_inplace_${_PO_UOV_ID}:
    ${if} $poIsLegacyUninstaller != "1"
    ${andIf} ${FileExists} "$poOldUninstallerFile"
      ClearErrors
      ExecWait '"$poOldUninstallerFile" /S /KEEP_APP_DATA $poUninstallFlags _?=$poOldInstallDir' $R0
      IfErrors _po_uov_missing_${_PO_UOV_ID}
    ${else}
      Goto _po_uov_missing_${_PO_UOV_ID}
    ${endIf}

  _po_uov_check_${_PO_UOV_ID}:
    ${if} $R0 == 0
      Goto _po_uov_end_${_PO_UOV_ID}
    ${endIf}

    Sleep 1000
    Goto _po_uov_loop_${_PO_UOV_ID}

  _po_uov_missing_${_PO_UOV_ID}:
    MessageBox MB_OK|MB_ICONEXCLAMATION "$(uninstallFailed)$\r$\n$poOldInstallDir" /SD IDOK
    SetErrorLevel 2
    Quit

  # Keep stock installUtil.nsh uninstallOldVersion referenced so makensis -WX emits zero warnings
  Call uninstallOldVersion

  _po_uov_end_${_PO_UOV_ID}:
  !undef _PO_UOV_ID
!macroend
