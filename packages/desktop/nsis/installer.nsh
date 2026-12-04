# Custom NSIS hooks for PromptOptimizer Windows installer & uninstaller.
#
# Replaces electron-builder 26.16.1's shell-based CHECK_APP_RUNNING macro
# (which spawns 32-bit SysWOW64 powershell.exe / cmd.exe + tasklist) with
# an in-process Win32 implementation via NSIS's built-in System plugin, and
# safely upgrades pre-fix (<= 2.18.0) installations via a temporary-directory
# compatible uninstaller without modifying $INSTDIR prematurely.

!include "LogicLib.nsh"

!define /ifndef INSTALL_REGISTRY_KEY "Software\${APP_GUID}"
!define /ifndef UNINSTALL_REGISTRY_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\${UNINSTALL_APP_KEY}"

Var poSelfPid
Var poActionMode
Var poMatchCount
Var poFirstMatchInfo
Var poPrefixPrimary
Var poPrefixUser
Var poPrefixMachine

!ifndef BUILD_UNINSTALLER
  Var poOldUninstallStr
  Var poOldUninstallerFile
  Var poOldUninstallerTemp
  Var poOldInstallDir
  Var poOldDisplayVersion
  Var poRootKey
  Var poIsLegacyUninstaller
  Var poUninstallFlags
  Var poKeepShortcutsReg
  Var poRetryCount
  Var poDiagFile
  Var poDiagBusyFile
  Var poDiagMessage
!endif

# Strip all double-quote characters from stack top string.
# Stack: [input] -> [sanitized]
!macro _PO_STRIP_QUOTES_BODY
  Exch $R0
  Push $R1
  Push $R2
  Push $R3
  Push $R4

  StrCpy $R1 ""
  StrLen $R2 $R0
  StrCpy $R3 0

  _po_sq_loop:
    IntCmp $R3 $R2 _po_sq_done 0 _po_sq_done
    StrCpy $R4 $R0 1 $R3
    StrCmp $R4 '"' _po_sq_next
    StrCpy $R1 "$R1$R4"
  _po_sq_next:
    IntOp $R3 $R3 + 1
    Goto _po_sq_loop

  _po_sq_done:
    StrCpy $R0 $R1
    Pop $R4
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
!macroend

# Normalize a directory path into a safe prefix ending with "\" (e.g. "C:\Dir\App\").
# Rejects empty/root paths (like "" or "C:\") by returning "" so we never match system processes.
# Stack: [rawDir] -> [normalizedPrefixOrEmpty]
!macro _PO_NORMALIZE_PREFIX_BODY UN_PREFIX
  Exch $R0
  Push $R1
  Push $R2
  Push $R3

  Push $R0
  Call ${UN_PREFIX}_poStripQuotes
  Pop $R0

  # Normalize any forward slashes "/" to Windows "\" so /D=C:/path matches QueryFullProcessImageNameW
  StrCpy $R1 ""
  StrLen $R2 $R0
  StrCpy $R3 0
  _po_np_slash_loop:
    IntCmp $R3 $R2 _po_np_slash_done 0 _po_np_slash_done
    StrCpy $R0 $R0 "" 0
    Push $R4
    StrCpy $R4 $R0 1 $R3
    StrCmp $R4 "/" 0 +2
      StrCpy $R4 "\"
    StrCpy $R1 "$R1$R4"
    Pop $R4
    IntOp $R3 $R3 + 1
    Goto _po_np_slash_loop
  _po_np_slash_done:
    StrCpy $R0 $R1

  _po_np_trim:
    StrLen $R1 $R0
    IntCmp $R1 0 _po_np_invalid _po_np_invalid 0
    StrCpy $R2 $R0 1 -1
    StrCmp $R2 "\" _po_np_chop
    StrCmp $R2 "/" _po_np_chop
    StrCmp $R2 " " _po_np_chop
    Goto _po_np_check

  _po_np_chop:
    StrCpy $R0 $R0 -1
    Goto _po_np_trim

  _po_np_check:
    # Require at least 4 chars (e.g. "C:\x", not bare drive "C:") and at least one "\"
    StrLen $R1 $R0
    IntCmp $R1 4 0 _po_np_invalid 0

    StrCpy $R3 0
  _po_np_find_sep:
    IntCmp $R3 $R1 _po_np_invalid 0 _po_np_invalid
    StrCpy $R2 $R0 1 $R3
    StrCmp $R2 "\" _po_np_valid
    IntOp $R3 $R3 + 1
    Goto _po_np_find_sep

  _po_np_valid:
    StrCpy $R0 "$R0\"
    Goto _po_np_out

  _po_np_invalid:
    StrCpy $R0 ""

  _po_np_out:
    Pop $R3
    Pop $R2
    Pop $R1
    Exch $R0
!macroend

# Send WM_CLOSE (0x0010) to top-level windows belonging to PID on stack top.
# Stack: [targetPid] -> []
!macro _PO_CLOSE_WINDOWS_FOR_PID_BODY
  Exch $R0
  Push $R1
  Push $R2

  StrCpy $R1 0
  _po_cw_loop:
    FindWindow $R1 "" "" 0 $R1
    IntCmp $R1 0 _po_cw_done
    StrCpy $R2 0
    System::Call "User32::GetWindowThreadProcessId(p R1, *i .R2) i"
    IntCmp $R2 $R0 0 _po_cw_loop _po_cw_loop
    SendMessage $R1 0x0010 0 0 /TIMEOUT=500
    Goto _po_cw_loop

  _po_cw_done:
    Pop $R2
    Pop $R1
    Pop $R0
!macroend

# Scan or close processes running inside $poPrefixPrimary / $poPrefixUser / $poPrefixMachine.
# Uses $poActionMode: 0 = scan, 1 = graceful WM_CLOSE, 2 = TerminateProcess + wait.
# Updates $poMatchCount and $poFirstMatchInfo.
!macro _PO_PROCESS_PASS_BODY UN_PREFIX
  Push $0
  Push $1
  Push $2
  Push $3
  Push $4
  Push $5
  Push $6
  Push $7
  Push $8
  Push $9
  Push $R9

  StrCpy $poMatchCount 0
  StrCpy $poFirstMatchInfo ""

  System::Call "Kernel32::GetCurrentProcessId() i .r0"
  StrCpy $poSelfPid $0

  # TH32CS_SNAPPROCESS = 2
  System::Call "Kernel32::CreateToolhelp32Snapshot(i 2, i 0) i .r1"
  IntCmp $1 -1 _po_pp_end
  IntCmp $1 0 _po_pp_end

  # sizeof(PROCESSENTRY32W) in x86 Unicode = 556 bytes
  System::Alloc 556
  Pop $R9
  IntCmp $R9 0 _po_pp_close_snap

  System::Call "*$R9(i 556)"
  System::Call "Kernel32::Process32FirstW(i r1, p R9) i .r2"
  IntCmp $2 0 _po_pp_free

  _po_pp_loop:
    System::Call "*$R9(i, i, i .r3, i, i, i, i, i, i, &w260 .r4)"

    # Skip Idle (0), System (4), and our own installer/uninstaller PID
    IntCmp $3 0 _po_pp_next
    IntCmp $3 4 _po_pp_next
    IntCmp $3 $poSelfPid _po_pp_next

    # PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    System::Call "Kernel32::OpenProcess(i 0x1000, i 0, i r3) i .r5"
    IntCmp $5 0 _po_pp_next

    StrCpy $6 1024
    StrCpy $7 ""
    System::Call "Kernel32::QueryFullProcessImageNameW(i r5, i 0, w .r7, *i r6r6) i .r8"
    System::Call "Kernel32::CloseHandle(i r5)"
    IntCmp $8 0 _po_pp_next
    StrCmp $7 "" _po_pp_next

    # Never treat the currently executing installer/uninstaller file itself as target
    StrCmp $7 "$EXEPATH" _po_pp_next

    # Check against normalized target directory prefixes
    StrCpy $9 0
    StrCmp $poPrefixPrimary "" _po_pp_chk_user
    StrLen $6 $poPrefixPrimary
    StrCpy $8 $7 $6
    StrCmp $8 $poPrefixPrimary 0 _po_pp_chk_user
    StrCpy $9 1
    Goto _po_pp_matched_check

  _po_pp_chk_user:
    StrCmp $poPrefixUser "" _po_pp_chk_machine
    StrLen $6 $poPrefixUser
    StrCpy $8 $7 $6
    StrCmp $8 $poPrefixUser 0 _po_pp_chk_machine
    StrCpy $9 1
    Goto _po_pp_matched_check

  _po_pp_chk_machine:
    StrCmp $poPrefixMachine "" _po_pp_matched_check
    StrLen $6 $poPrefixMachine
    StrCpy $8 $7 $6
    StrCmp $8 $poPrefixMachine 0 _po_pp_matched_check
    StrCpy $9 1

  _po_pp_matched_check:
    IntCmp $9 0 _po_pp_next

    IntOp $poMatchCount $poMatchCount + 1
    StrCmp $poFirstMatchInfo "" 0 +2
    StrCpy $poFirstMatchInfo "$4 (PID $3)$\r$\n$7"

    IntCmp $poActionMode 0 _po_pp_next
    IntCmp $poActionMode 1 _po_pp_graceful _po_pp_next _po_pp_force

  _po_pp_graceful:
    Push $3
    Call ${UN_PREFIX}_poCloseWindowsForPid
    Goto _po_pp_next

  _po_pp_force:
    # SYNCHRONIZE (0x00100000) | PROCESS_TERMINATE (0x0001) = 0x00100001
    System::Call "Kernel32::OpenProcess(i 0x00100001, i 0, i r3) i .r5"
    IntCmp $5 0 _po_pp_next
    System::Call "Kernel32::TerminateProcess(i r5, i 1) i"
    System::Call "Kernel32::WaitForSingleObject(i r5, i 2000) i"
    System::Call "Kernel32::CloseHandle(i r5)"

  _po_pp_next:
    System::Call "*$R9(i 556)"
    System::Call "Kernel32::Process32NextW(i r1, p R9) i .r2"
    IntCmp $2 0 _po_pp_free _po_pp_free _po_pp_loop

  _po_pp_free:
    System::Free $R9

  _po_pp_close_snap:
    System::Call "Kernel32::CloseHandle(i r1)"

  _po_pp_end:
    Pop $R9
    Pop $9
    Pop $8
    Pop $7
    Pop $6
    Pop $5
    Pop $4
    Pop $3
    Pop $2
    Pop $1
    Pop $0
!macroend

!macro _PO_RUN_CHECK_APP_RUNNING UN_PREFIX
  Push $R0
  Push $R1

  Push "$INSTDIR"
  Call ${UN_PREFIX}_poNormalizePrefix
  Pop $poPrefixPrimary

  StrCpy $poPrefixUser ""
  StrCpy $poPrefixMachine ""

  !ifndef BUILD_UNINSTALLER
    ReadRegStr $R0 HKCU "${INSTALL_REGISTRY_KEY}" InstallLocation
    Push "$R0"
    Call ${UN_PREFIX}_poNormalizePrefix
    Pop $poPrefixUser

    ReadRegStr $R0 HKLM "${INSTALL_REGISTRY_KEY}" InstallLocation
    Push "$R0"
    Call ${UN_PREFIX}_poNormalizePrefix
    Pop $poPrefixMachine
  !endif

  StrCpy $poActionMode 0
  Call ${UN_PREFIX}_poProcessPass
  ${if} $poMatchCount > 0
    ${if} ${isUpdated}
      StrCpy $R1 0
      _po_wait_updated_${UN_PREFIX}:
        Sleep 300
        StrCpy $poActionMode 0
        Call ${UN_PREFIX}_poProcessPass
        ${if} $poMatchCount == 0
          Goto _po_not_running_${UN_PREFIX}
        ${endIf}
        IntOp $R1 $R1 + 1
        ${if} $R1 < 4
          Goto _po_wait_updated_${UN_PREFIX}
        ${endIf}
      Goto _po_do_stop_${UN_PREFIX}
    ${endIf}

    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "$(appRunning)" /SD IDOK IDOK _po_do_stop_${UN_PREFIX}
    SetErrorLevel 2
    Quit

    _po_do_stop_${UN_PREFIX}:
      DetailPrint "$(appClosing)"
      StrCpy $poActionMode 1
      Call ${UN_PREFIX}_poProcessPass

      StrCpy $R1 0
      _po_grace_poll_${UN_PREFIX}:
        Sleep 200
        StrCpy $poActionMode 0
        Call ${UN_PREFIX}_poProcessPass
        ${if} $poMatchCount == 0
          Goto _po_not_running_${UN_PREFIX}
        ${endIf}
        IntOp $R1 $R1 + 1
        ${if} $R1 < 5
          Goto _po_grace_poll_${UN_PREFIX}
        ${endIf}

    _po_force_loop_${UN_PREFIX}:
      StrCpy $poActionMode 2
      Call ${UN_PREFIX}_poProcessPass
      Sleep 200
      StrCpy $poActionMode 0
      Call ${UN_PREFIX}_poProcessPass
      ${if} $poMatchCount == 0
        Goto _po_not_running_${UN_PREFIX}
      ${endIf}

      MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "$(appCannotBeClosed)$\r$\n$\r$\n$poFirstMatchInfo" /SD IDCANCEL IDRETRY _po_force_loop_${UN_PREFIX}
      SetErrorLevel 2
      Quit

    _po_not_running_${UN_PREFIX}:
  ${endIf}

  Pop $R1
  Pop $R0
!macroend

!ifndef BUILD_UNINSTALLER
  Function _poStripQuotes
    !insertmacro _PO_STRIP_QUOTES_BODY
  FunctionEnd

  Function _poNormalizePrefix
    !insertmacro _PO_NORMALIZE_PREFIX_BODY ""
  FunctionEnd

  Function _poCloseWindowsForPid
    !insertmacro _PO_CLOSE_WINDOWS_FOR_PID_BODY
  FunctionEnd

  Function _poProcessPass
    !insertmacro _PO_PROCESS_PASS_BODY ""
  FunctionEnd

  # Check whether DisplayVersion string on stack top is <= 2.18.0 (legacy NSIS uninstaller).
  # Stack: [versionStr] -> ["1" if legacy <= 2.18.0, "0" otherwise]
  Function _poCheckIsLegacyVersion
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5
    Push $R6
    Push $R7

    StrCmp $R0 "" _po_lv_legacy

    StrLen $R1 $R0
    StrCpy $R2 0
    StrCpy $R3 0
    StrCpy $R5 ""
    StrCpy $R6 ""
    StrCpy $R7 ""

    _po_lv_loop:
      IntCmp $R2 $R1 _po_lv_eval 0 _po_lv_eval
      StrCpy $R4 $R0 1 $R2
      StrCmp $R4 "." _po_lv_dot

      StrCmp $R4 "0" _po_lv_digit
      StrCmp $R4 "1" _po_lv_digit
      StrCmp $R4 "2" _po_lv_digit
      StrCmp $R4 "3" _po_lv_digit
      StrCmp $R4 "4" _po_lv_digit
      StrCmp $R4 "5" _po_lv_digit
      StrCmp $R4 "6" _po_lv_digit
      StrCmp $R4 "7" _po_lv_digit
      StrCmp $R4 "8" _po_lv_digit
      StrCmp $R4 "9" _po_lv_digit
      Goto _po_lv_eval

    _po_lv_dot:
      IntOp $R3 $R3 + 1
      IntCmp $R3 3 _po_lv_eval 0 _po_lv_eval
      IntOp $R2 $R2 + 1
      Goto _po_lv_loop

    _po_lv_digit:
      IntCmp $R3 0 0 +3 +3
        StrCpy $R5 "$R5$R4"
        Goto _po_lv_next
      IntCmp $R3 1 0 +3 +3
        StrCpy $R6 "$R6$R4"
        Goto _po_lv_next
      StrCpy $R7 "$R7$R4"

    _po_lv_next:
      IntOp $R2 $R2 + 1
      Goto _po_lv_loop

    _po_lv_eval:
      StrCmp $R5 "" _po_lv_not_legacy
      StrCmp $R6 "" 0 +2
        StrCpy $R6 "0"
      StrCmp $R7 "" 0 +2
        StrCpy $R7 "0"

      IntCmp $R5 2 0 _po_lv_legacy _po_lv_not_legacy
      IntCmp $R6 18 0 _po_lv_legacy _po_lv_not_legacy
      IntCmp $R7 0 _po_lv_legacy _po_lv_legacy _po_lv_not_legacy

    _po_lv_legacy:
      StrCpy $R0 "1"
      Goto _po_lv_done

    _po_lv_not_legacy:
      StrCpy $R0 "0"

    _po_lv_done:
      Pop $R7
      Pop $R6
      Pop $R5
      Pop $R4
      Pop $R3
      Pop $R2
      Pop $R1
      Exch $R0
  FunctionEnd

  # Replace `"\` with `\` after the leading quote in an UninstallString damaged by a quoted /D= (#10527).
  # Stack: [uninstallStr] -> [repairedUninstallStr]
  Function _poRepairUninstallString
    Exch $R0
    Push $R1
    Push $R2
    Push $R3
    Push $R4
    Push $R5

    StrLen $R2 $R0
    IntCmp $R2 2 _po_ru_done _po_ru_done 0

    StrCpy $R1 $R0 1 0
    StrCpy $R3 1
    _po_ru_loop:
      IntCmp $R3 $R2 _po_ru_finish 0 _po_ru_finish
      StrCpy $R4 $R0 2 $R3
      StrCmp $R4 '"\' 0 _po_ru_keep
      StrCpy $R1 "$R1\"
      IntOp $R3 $R3 + 2
      Goto _po_ru_loop

    _po_ru_keep:
      StrCpy $R5 $R0 1 $R3
      StrCpy $R1 "$R1$R5"
      IntOp $R3 $R3 + 1
      Goto _po_ru_loop

    _po_ru_finish:
      StrCpy $R0 $R1

    _po_ru_done:
      Pop $R5
      Pop $R4
      Pop $R3
      Pop $R2
      Pop $R1
      Exch $R0
  FunctionEnd

  !macro customInit
    Push "$INSTDIR"
    Call _poStripQuotes
    Pop $INSTDIR

    !ifndef ONE_CLICK
      !ifndef INSTALL_MODE_PER_ALL_USERS
        Push "$perUserInstallationFolder"
        Call _poStripQuotes
        Pop $perUserInstallationFolder

        Push "$perMachineInstallationFolder"
        Call _poStripQuotes
        Pop $perMachineInstallationFolder
      !endif
    !endif
  !macroend

  !macro _PO_HANDLE_UNINSTALL_RESULT_BODY
    IfErrors 0 +3
    DetailPrint `Uninstall was not successful. Not able to launch uninstaller!`
    Return

    ${if} $R0 != 0
      StrCpy $poDiagBusyFile ""
      ${if} $poDiagFile != ""
        ReadINIStr $poDiagBusyFile "$poDiagFile" "uninstall" "busyFile"
      ${endIf}
      ${if} $poDiagBusyFile != ""
        StrCpy $poDiagMessage "$(uninstallFailed) (code $R0)$\r$\n$\r$\n$poDiagBusyFile"
      ${elseif} $poOldInstallDir != ""
        StrCpy $poDiagMessage "$(uninstallFailed) (code $R0)$\r$\n$\r$\n$poOldInstallDir"
      ${else}
        StrCpy $poDiagMessage "$(uninstallFailed): $R0"
      ${endIf}
      MessageBox MB_OK|MB_ICONEXCLAMATION "$poDiagMessage" /SD IDOK
      DetailPrint `Uninstall was not successful. Uninstaller error code: $R0.`
      SetErrorLevel 2
      Quit
    ${endIf}
  !macroend

  !macro customUnInstallCheck
    !insertmacro _PO_HANDLE_UNINSTALL_RESULT_BODY
  !macroend

  !macro customUnInstallCheckCurrentUser
    !insertmacro _PO_HANDLE_UNINSTALL_RESULT_BODY
  !macroend
!endif

!ifdef BUILD_UNINSTALLER
  Var poBusyFilePath
  Var poDiagEnvPath

  Function un._poStripQuotes
    !insertmacro _PO_STRIP_QUOTES_BODY
  FunctionEnd

  Function un._poNormalizePrefix
    !insertmacro _PO_NORMALIZE_PREFIX_BODY "un."
  FunctionEnd

  Function un._poCloseWindowsForPid
    !insertmacro _PO_CLOSE_WINDOWS_FOR_PID_BODY
  FunctionEnd

  Function un._poProcessPass
    !insertmacro _PO_PROCESS_PASS_BODY "un."
  FunctionEnd

  Function un._poAtomicRMDir
    Exch $R0
    Push $R1
    Push $R2
    Push $R3

    StrCpy $R3 "$INSTDIR$R0\*.*"
    FindFirst $R1 $R2 $R3

    _po_arm_loop:
      StrCmp $R2 "" _po_arm_break
      StrCmp $R2 "." _po_arm_continue
      StrCmp $R2 ".." _po_arm_continue

      IfFileExists "$INSTDIR$R0\$R2\*.*" _po_arm_isdir _po_arm_isfile

    _po_arm_isdir:
      CreateDirectory "$PLUGINSDIR\old-install$R0\$R2"
      Push "$R0\$R2"
      Call un._poAtomicRMDir
      Pop $R3
      ${if} $R3 != 0
        Goto _po_arm_done
      ${endIf}
      Goto _po_arm_continue

    _po_arm_isfile:
      ClearErrors
      Rename "$INSTDIR$R0\$R2" "$PLUGINSDIR\old-install$R0\$R2"

      # Ignore errors when renaming ourselves (both "\Uninstall ..." at root and "Uninstall ...")
      StrCmp "$R0\$R2" "\Uninstall ${PRODUCT_FILENAME}.exe" 0 +2
      ClearErrors
      StrCmp "$R0\$R2" "Uninstall ${PRODUCT_FILENAME}.exe" 0 +2
      ClearErrors

      IfErrors 0 +3
      StrCpy $R3 "$INSTDIR$R0\$R2"
      Goto _po_arm_done

    _po_arm_continue:
      FindNext $R1 $R2
      Goto _po_arm_loop

    _po_arm_break:
      StrCpy $R3 0

    _po_arm_done:
      FindClose $R1
      StrCpy $R0 $R3
      Pop $R3
      Pop $R2
      Pop $R1
      Exch $R0
  FunctionEnd

  !macro customRemoveFiles
    ${if} ${isUpdated}
      CreateDirectory "$PLUGINSDIR\old-install"

      Push ""
      Call un._poAtomicRMDir
      Pop $poBusyFilePath

      ${if} $poBusyFilePath != 0
        DetailPrint "File is busy, aborting: $poBusyFilePath"

        ReadEnvStr $poDiagEnvPath "PO_NSIS_DIAG_FILE"
        ${if} $poDiagEnvPath != ""
          WriteINIStr "$poDiagEnvPath" "uninstall" "stage" "atomicRMDir"
          WriteINIStr "$poDiagEnvPath" "uninstall" "busyFile" "$poBusyFilePath"
        ${endIf}

        Push ""
        Call un.restoreFiles
        Pop $R0

        Abort `Can't rename "$poBusyFilePath" to "$PLUGINSDIR\old-install".`
      ${endIf}
    ${endIf}

    SetOutPath $TEMP
    RMDir /r $INSTDIR
    Goto _po_crf_end

    # Keep stock un.atomicRMDir / un.restoreFiles referenced so makensis -WX emits zero warnings
    Call un.atomicRMDir
    Call un.restoreFiles
    _po_crf_end:
  !macroend
!endif

!macro customCheckAppRunning
  !ifdef BUILD_UNINSTALLER
    !insertmacro _PO_RUN_CHECK_APP_RUNNING "un."
  !else
    !insertmacro _PO_RUN_CHECK_APP_RUNNING ""
    !include "${PROJECT_DIR}\nsis\overrideUninstallOldVersion.nsh"
  !endif
!macroend
