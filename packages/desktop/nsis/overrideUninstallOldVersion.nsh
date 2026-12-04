# Included from customCheckAppRunning inside Section "install" (after installUtil.nsh is loaded).
!ifmacrodef uninstallOldVersion
  !macroundef uninstallOldVersion
!endif

!macro uninstallOldVersion ROOT_KEY
  !define _PO_UOV_ID ${__LINE__}

  ClearErrors
  StrCpy $poRootKey "${ROOT_KEY}"
  StrCpy $R0 0
  StrCpy $poOldUninstallStr ""
  StrCpy $poOldDisplayVersion ""
  StrCpy $poOldInstallDir ""
  StrCpy $poKeepShortcutsReg ""

  ${if} "$poRootKey" == "SHELL_CONTEXT"
    ReadRegStr $poOldUninstallStr SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" UninstallString
    ReadRegStr $poOldDisplayVersion SHELL_CONTEXT "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ReadRegStr $poOldInstallDir SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" InstallLocation
    ReadRegStr $poKeepShortcutsReg SHELL_CONTEXT "${INSTALL_REGISTRY_KEY}" KeepShortcuts
  ${elseif} "$poRootKey" == "HKEY_CURRENT_USER"
    ReadRegStr $poOldUninstallStr HKEY_CURRENT_USER "${UNINSTALL_REGISTRY_KEY}" UninstallString
    ReadRegStr $poOldDisplayVersion HKEY_CURRENT_USER "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ReadRegStr $poOldInstallDir HKEY_CURRENT_USER "${INSTALL_REGISTRY_KEY}" InstallLocation
    ReadRegStr $poKeepShortcutsReg HKEY_CURRENT_USER "${INSTALL_REGISTRY_KEY}" KeepShortcuts
  ${elseif} "$poRootKey" == "HKEY_LOCAL_MACHINE"
    ReadRegStr $poOldUninstallStr HKEY_LOCAL_MACHINE "${UNINSTALL_REGISTRY_KEY}" UninstallString
    ReadRegStr $poOldDisplayVersion HKEY_LOCAL_MACHINE "${UNINSTALL_REGISTRY_KEY}" DisplayVersion
    ReadRegStr $poOldInstallDir HKEY_LOCAL_MACHINE "${INSTALL_REGISTRY_KEY}" InstallLocation
    ReadRegStr $poKeepShortcutsReg HKEY_LOCAL_MACHINE "${INSTALL_REGISTRY_KEY}" KeepShortcuts
  ${endIf}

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
  ${orIf} $poRootKey == "HKEY_CURRENT_USER"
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

  # Configure diagnostic INI file so child uninstaller can report the exact locked file path on failure
  ReadEnvStr $poDiagFile "PO_NSIS_DIAG_FILE"
  ${if} $poDiagFile == ""
    StrCpy $poDiagFile "$PLUGINSDIR\po-uninst-diag.ini"
    System::Call 'Kernel32::SetEnvironmentVariableW(w "PO_NSIS_DIAG_FILE", w "$poDiagFile")'
  ${endIf}

  StrCpy $poRetryCount 0

  _po_uov_loop_${_PO_UOV_ID}:
    IntOp $poRetryCount $poRetryCount + 1

    ${if} $poRetryCount > 5
      StrCpy $poDiagBusyFile ""
      ReadINIStr $poDiagBusyFile "$poDiagFile" "uninstall" "busyFile"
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
    Delete "$poDiagFile"
    ClearErrors
    ExecWait '"$poOldUninstallerTemp" /S /KEEP_APP_DATA $poUninstallFlags _?=$poOldInstallDir' $R0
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
    SetErrors
    Goto _po_uov_end_${_PO_UOV_ID}

  # Keep stock installUtil.nsh uninstallOldVersion referenced so makensis -WX emits zero warnings
  Call uninstallOldVersion

  _po_uov_end_${_PO_UOV_ID}:
  !undef _PO_UOV_ID
!macroend
