const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync, spawn, spawnSync } = require('node:child_process');

const desktopDir = path.resolve(__dirname, '..');
const desktopPkg = require('../package.json');
const installerNshPath = path.join(desktopDir, 'nsis', 'installer.nsh');
const overrideUninstallNshPath = path.join(desktopDir, 'nsis', 'overrideUninstallOldVersion.nsh');

test('desktop package.json wires custom NSIS installer hooks and avoids shell process probes', () => {
  assert.equal(
    desktopPkg.build?.nsis?.include,
    'nsis/installer.nsh',
    'build.nsis.include must point to nsis/installer.nsh',
  );
  assert.equal(fs.existsSync(installerNshPath), true, 'nsis/installer.nsh must exist');
  assert.equal(fs.existsSync(overrideUninstallNshPath), true, 'nsis/overrideUninstallOldVersion.nsh must exist');

  const installerNsh = fs.readFileSync(installerNshPath, 'utf8');
  const overrideNsh = fs.readFileSync(overrideUninstallNshPath, 'utf8');

  // Must provide customCheckAppRunning, customInit, customRemoveFiles, and silent-safe uninstall checks
  assert.match(installerNsh, /!macro\s+customCheckAppRunning\b/);
  assert.match(installerNsh, /!macro\s+customInit\b/);
  assert.match(installerNsh, /!macro\s+customRemoveFiles\b/);
  assert.match(installerNsh, /!macro\s+customUnInstallCheck\b/);
  assert.match(installerNsh, /!macro\s+customUnInstallCheckCurrentUser\b/);

  const stripComments = (src) =>
    src
      .split(/\r?\n/)
      .filter((line) => !/^\s*[#;]/.test(line))
      .join('\n');
  const executableNsh = `${stripComments(installerNsh)}\n${stripComments(overrideNsh)}`;

  // Must use Win32 Toolhelp + QueryFullProcessImageNameW rather than spawning PowerShell/cmd/tasklist
  assert.match(executableNsh, /CreateToolhelp32Snapshot/);
  assert.match(executableNsh, /QueryFullProcessImageNameW/);
  const verifiedProcess = executableNsh.match(/QueryFullProcessImageNameW\(i r5,[\s\S]*?TerminateProcess\(i r5,/);
  assert.ok(verifiedProcess, 'Query and termination must use the same process handle');
  assert.doesNotMatch(verifiedProcess[0], /(?:OpenProcess|CloseHandle)\(/);
  assert.doesNotMatch(executableNsh, /PO_NSIS_DIAG_FILE/);
  assert.doesNotMatch(executableNsh, /powershell\.exe/i);
  assert.doesNotMatch(executableNsh, /Get-CimInstance/i);
  assert.doesNotMatch(executableNsh, /\btasklist\b/i);
  assert.doesNotMatch(executableNsh, /\btaskkill\b/i);

  // Must exclude self PID / $EXEPATH and include process diagnostic details in appCannotBeClosed
  assert.match(installerNsh, /IntCmp\s+\$3\s+\$poSelfPid\b/);
  assert.match(installerNsh, /StrCmp\s+\$7\s+"\$EXEPATH"/);
  assert.match(installerNsh, /\$\(appCannotBeClosed\)\$\\r\$\\n\$\\r\$\\n\$poFirstMatchInfo/);

  // Every MessageBox in custom NSIS scripts must define a silent default (/SD) so /S never hangs
  const allMessageBoxLines = [...installerNsh.split(/\r?\n/), ...overrideNsh.split(/\r?\n/)]
    .map((line) => line.trim())
    .filter((line) => !line.startsWith('#') && /^MessageBox\b/i.test(line));
  assert.ok(allMessageBoxLines.length >= 3, 'Expected MessageBox statements in custom NSIS scripts');
  for (const line of allMessageBoxLines) {
    assert.match(line, /\/SD\s+ID(OK|CANCEL|RETRY)\b/, `MessageBox missing /SD silent default: ${line}`);
  }

  // Legacy uninstaller staging must happen in $PLUGINSDIR (temp), never overwriting $INSTDIR prematurely
  assert.match(overrideNsh, /File\s+"\/oname=\$PLUGINSDIR\\compat-uninstaller\.exe"\s+"\$\{UNINSTALLER_OUT_FILE\}"/);
});

test(
  'NSIS installer compiles with -WX and passes silent install, broken-2.16.2 upgrade, rollback, and uninstall',
  { skip: process.platform !== 'win32' },
  async () => {
    const cscCandidates = [
      path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'),
      path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework', 'v4.0.30319', 'csc.exe'),
    ];
    const csc = cscCandidates.find((candidate) => fs.existsSync(candidate));
    assert.ok(csc, 'Expected Windows .NET Framework csc.exe to build test helper executables');

    const ebPath = require.resolve('electron-builder', { paths: [desktopDir] });
    const ablPkg = require.resolve('app-builder-lib/package.json', { paths: [ebPath] });
    const ablDir = path.dirname(ablPkg);
    const nsisTemplatesDir = path.join(ablDir, 'templates', 'nsis');
    const { getMakeNsisPath, getNsisPluginsPath } = require(path.join(ablDir, 'out', 'toolsets', 'windows'));
    const { archive } = require(path.join(ablDir, 'out', 'targets', 'archive'));

    const makensisInfo = await getMakeNsisPath();
    const pluginsRoot = await getNsisPluginsPath();
    const pluginsDir = path.join(pluginsRoot, 'x86-unicode');

    const runId = crypto.randomBytes(4).toString('hex');
    const testGuid = `f0396000-0000-4000-8000-0000${runId}`;
    const productName = `PO396Test${runId}`;
    const updaterDirName = `po396test-${runId}-updater`;
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `po-nsis-${runId}-`));
    const instDir = path.join(workDir, 'Program Dir', productName);

    const sleepMs = (ms) => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    };
    const isPidAlive = (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    const buildHelperExe = (outPath, csSource, platform = 'x64') => {
      const csPath = `${outPath}.cs`;
      fs.writeFileSync(csPath, csSource, 'utf8');
      execFileSync(csc, ['/nologo', `/platform:${platform}`, '/target:winexe', `/out:${outPath}`, csPath], {
        stdio: 'pipe',
      });
    };

    const spawnedPids = [];
    const cleanup = () => {
      for (const pid of spawnedPids) {
        try {
          process.kill(pid);
        } catch {}
      }
      spawnSync('taskkill', ['/F', '/IM', `${productName}.exe`], { stdio: 'ignore' });
      spawnSync('reg', ['delete', `HKCU\\Software\\${testGuid}`, '/f'], { stdio: 'ignore' });
      spawnSync('reg', ['delete', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${testGuid}`, '/f'], {
        stdio: 'ignore',
      });
      if (process.env.LOCALAPPDATA) {
        fs.rmSync(path.join(process.env.LOCALAPPDATA, updaterDirName), { recursive: true, force: true });
      }
      fs.rmSync(workDir, { recursive: true, force: true });
    };

    try {
      // Exercise both install modes without modifying HKLM or closing any processes.
      const scopeKey = `Software\\${testGuid}\\ScopeProbe`;
      const machineHive = `Software\\${testGuid}\\MockHKLM`;
      const scopeExe = path.join(workDir, 'scope-probe.exe');
      const scopeScript = String.raw`
Unicode true
Name "Installer scope probe"
OutFile "${scopeExe}"
RequestExecutionLevel user
SilentInstall silent
!define APP_GUID "${testGuid}"
!define UNINSTALL_APP_KEY "${testGuid}"
!define INSTALL_REGISTRY_KEY "${scopeKey}"
Var installMode
!include "${installerNshPath}"
Section
  WriteRegStr HKCU "${scopeKey}" InstallLocation "$EXEDIR\user"
  WriteRegStr HKCU "${path.win32.join(machineHive, scopeKey)}" InstallLocation "$EXEDIR\machine"
  System::Call 'Advapi32::RegOpenKeyExW(p 0x80000001, w "${machineHive}", i 0, i 0x20019, *p .r0) i .r1'
  StrCmp $1 0 0 failed
  System::Call 'Advapi32::RegOverridePredefKey(p 0x80000002, p r0) i .r1'
  StrCmp $1 0 0 failed

  StrCpy $installMode all
  !insertmacro _PO_LOAD_PROCESS_PREFIXES ""
  StrCmp $poPrefixMachine "$EXEDIR\machine\" 0 failed
  StrCmp $poPrefixUser "$EXEDIR\user\" 0 failed

  StrCpy $installMode CurrentUser
  !insertmacro _PO_LOAD_PROCESS_PREFIXES ""
  StrCmp $poPrefixMachine "" 0 failed
  StrCmp $poPrefixUser "$EXEDIR\user\" 0 failed
  Goto done
failed:
  SetErrorLevel 1
done:
SectionEnd`;
      execFileSync(makensisInfo.path, ['-V1', '-INPUTCHARSET', 'UTF8', '-'], {
        input: scopeScript,
        cwd: workDir,
        env: { ...process.env, ...makensisInfo.env },
      });
      assert.equal(spawnSync(scopeExe, ['/S']).status, 0, 'Only all-users upgrades should scan the registered machine installation');

      const dummyAppExe = path.join(workDir, `${productName}.exe`);
      buildHelperExe(
        dummyAppExe,
        `
using System;
using System.Windows.Forms;
static class Program {
  [STAThread]
  static int Main(string[] args) {
    bool ignoreClose = args.Length > 0 && args[0] == "--ignore-close";
    var f = new Form { ShowInTaskbar = false, WindowState = FormWindowState.Minimized, Opacity = 0 };
    f.Load += (s, e) => { f.Visible = false; };
    if (ignoreClose) {
      f.FormClosing += (s, e) => { if (e.CloseReason == CloseReason.UserClosing) e.Cancel = true; };
    }
    Application.Run(f);
    return 0;
  }
}
`,
        'x64',
      );

      const stubZeroExe = path.join(workDir, 'stub-ps-zero.exe');
      buildHelperExe(stubZeroExe, 'class S { static int Main() { return 0; } }', 'x86');

      const lockHolderExe = path.join(workDir, 'lock-holder.exe');
      buildHelperExe(
        lockHolderExe,
        `
using System.IO;
using System.Threading;
class L {
  static int Main(string[] args) {
    using (var fs = new FileStream(args[0], FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None)) {
      Thread.Sleep(30000);
    }
    return 0;
  }
}
`,
        'x64',
      );

      const compileInstaller = async ({ version, includePath, outName, extraAppFiles = {} }) => {
        const buildDir = path.join(workDir, `build-${outName}`);
        const appOutDir = path.join(buildDir, 'app');
        fs.mkdirSync(appOutDir, { recursive: true });
        fs.copyFileSync(dummyAppExe, path.join(appOutDir, `${productName}.exe`));
        fs.writeFileSync(path.join(appOutDir, 'version.txt'), version, 'utf8');
        for (const [rel, content] of Object.entries(extraAppFiles)) {
          fs.writeFileSync(path.join(appOutDir, rel), content, 'utf8');
        }

        const app7z = path.join(buildDir, 'app-64.7z');
        await archive('7z', app7z, appOutDir, { withoutDir: true, installTimeDecodable: true });

        const messagesNsh = path.join(buildDir, 'messages.nsh');
        fs.writeFileSync(
          messagesNsh,
          [
            'LangString win7Required 1033 "Windows 7 required"',
            'LangString x64WinRequired 1033 "64-bit Windows required"',
            `LangString appRunning 1033 "${productName} is running."`,
            `LangString appCannotBeClosed 1033 "${productName} cannot be closed."`,
            'LangString installing 1033 "Installing..."',
            `LangString areYouSureToUninstall 1033 "Uninstall ${productName}?"`,
            'LangString decompressionFailed 1033 "Decompression failed"',
            'LangString uninstallFailed 1033 "Failed to uninstall old application files"',
            `LangString appClosing 1033 "Closing ${productName}..."`,
            'LangString chooseInstallationOptions 1033 "Choose Installation Options"',
            'LangString chooseUninstallationOptions 1033 "Choose Uninstallation Options"',
            'LangString whichInstallationShouldBeRemoved 1033 "Which installation?"',
            'LangString whoShouldThisApplicationBeInstalledFor 1033 "Who for?"',
            'LangString selectUserMode 1033 "Select user mode"',
            'LangString whichInstallationRemove 1033 "Which remove?"',
            'LangString freshInstallForAll 1033 "Fresh all"',
            'LangString freshInstallForCurrent 1033 "Fresh current"',
            'LangString onlyForMe 1033 "Only for me"',
            'LangString forAll 1033 "For all"',
            'LangString loginWithAdminAccount 1033 "Admin required"',
            'LangString perUserInstallExists 1033 "Per-user exists"',
            'LangString perUserInstall 1033 "Per-user"',
            'LangString perMachineInstallExists 1033 "Per-machine exists"',
            'LangString perMachineInstall 1033 "Per-machine"',
            'LangString reinstallUpgrade 1033 "Upgrade"',
            'LangString uninstall 1033 "Uninstall"',
          ].join('\n'),
          'utf8',
        );

        const headerLines = [
          `!include "${path.join(nsisTemplatesDir, 'include', 'StdUtils.nsh')}"`,
          `!addincludedir "${path.join(nsisTemplatesDir, 'include')}"`,
          `!addplugindir /x86-unicode "${pluginsDir}"`,
        ];
        for (const [flag, varName] of [
          ['updated', 'isUpdated'],
          ['force-run', 'isForceRun'],
          ['keep-shortcuts', 'isKeepShortcuts'],
          ['no-desktop-shortcut', 'isNoDesktopShortcut'],
          ['delete-app-data', 'isDeleteAppData'],
          ['allusers', 'isForAllUsers'],
          ['currentuser', 'isForCurrentUser'],
        ]) {
          headerLines.push(
            `!macro _${varName} _a _b _t _f`,
            `  \${StdUtils.TestParameter} $R9 "${flag}"`,
            `  StrCmp "$R9" "true" \`\${_t}\` \`\${_f}\``,
            `!macroend`,
            `!define ${varName} \`"" ${varName} ""\``,
          );
        }
        headerLines.push('!macro addLangs', '  !insertmacro MUI_LANGUAGE "English"', '!macroend');
        headerLines.push(`!include "${messagesNsh}"`);
        if (includePath) {
          headerLines.push(`!addincludedir "${path.dirname(includePath)}"`);
          headerLines.push(`!include "${includePath}"`);
        }

        const installerScriptRaw = fs.readFileSync(path.join(nsisTemplatesDir, 'installer.nsi'), 'utf8');
        const fullScript = `${headerLines.join('\n')}\n${installerScriptRaw}`;

        const baseDefines = [
          '-WX',
          '-INPUTCHARSET',
          'UTF8',
          `-DAPP_ID=com.promptoptimizer.test.${runId}`,
          `-DAPP_GUID=${testGuid}`,
          `-DUNINSTALL_APP_KEY=${testGuid}`,
          `-DPRODUCT_NAME=${productName}`,
          `-DPRODUCT_FILENAME=${productName}`,
          `-DAPP_FILENAME=${productName}`,
          `-DPROJECT_DIR=${desktopDir}`,
          '-DAPP_DESCRIPTION=Test',
          `-DVERSION=${version}`,
          `-DSHORTCUT_NAME=${productName}`,
          `-DUNINSTALL_DISPLAY_NAME=${productName} ${version}`,
          `-DAPP_64=${app7z}`,
          '-DAPP_64_NAME=app-64.7z',
          '-DAPP_64_HASH=00',
          '-DAPP_64_UNPACKED_SIZE=100',
          '-DESTIMATED_SIZE=100',
          '-DCOMPRESS=auto',
          '-DCOMPRESSION_METHOD=7z',
          `-DAPP_INSTALLER_STORE_FILE=${updaterDirName}\\installer.exe`,
          '-DMULTIUSER_INSTALLMODE_ALLOW_ELEVATION',
          '-DINSTALL_MODE_PER_ALL_USERS_REQUIRED',
          '-DallowToChangeInstallationDirectory',
          '-DDO_NOT_CREATE_DESKTOP_SHORTCUT',
          '-DDO_NOT_CREATE_START_MENU_SHORTCUT',
          '-DHIDE_RUN_AFTER_FINISH',
        ];

        const makensisEnv = { ...process.env, ...(makensisInfo.env || {}) };
        const runMakensisChecked = (args) => {
          try {
            execFileSync(makensisInfo.path, args, {
              input: fullScript,
              cwd: nsisTemplatesDir,
              env: makensisEnv,
              stdio: 'pipe',
            });
          } catch (err) {
            const out = err.stdout ? err.stdout.toString('utf8') : '';
            const stderr = err.stderr ? err.stderr.toString('utf8') : '';
            throw new Error(`makensis failed:\n${out}\n${stderr}`);
          }
        };

        const uninstGenExe = path.join(buildDir, 'uninst-gen.exe');
        const uninstOutExe = path.join(buildDir, 'uninstaller.exe');
        runMakensisChecked([
          ...baseDefines,
          '-DBUILD_UNINSTALLER',
          `-DUNINSTALLER_OUT_FILE=${uninstOutExe}`,
          `-XOutFile "${uninstGenExe}"`,
          '-XUnicode true',
          '-',
        ]);
        execFileSync(uninstGenExe, [], { stdio: 'pipe' });

        const finalExe = path.join(workDir, `${outName}.exe`);
        runMakensisChecked([
          ...baseDefines,
          `-DUNINSTALLER_OUT_FILE=${uninstOutExe}`,
          `-XOutFile "${finalExe}"`,
          '-XUnicode true',
          '-XSetCompressor zlib',
          '-',
        ]);
        return finalExe;
      };

      // Simulate a legacy <= 2.18.0 installation whose on-disk uninstaller reproduces the PS exit-0 bug (#396)
      const origAllow = fs.readFileSync(path.join(nsisTemplatesDir, 'include', 'allowOnlyOneInstallerInstance.nsh'), 'utf8');
      const brokenLegacyNsh = path.join(workDir, 'broken-legacy.nsh');
      fs.writeFileSync(
        brokenLegacyNsh,
        [
          '!ifdef BUILD_UNINSTALLER',
          '  !include "getProcessInfo.nsh"',
          '  Var pid',
          origAllow
            .slice(origAllow.indexOf('!macro IS_POWERSHELL_AVAILABLE'))
            .replace(/!macro /g, '!macro LEGACY_')
            .replace(/!insertmacro FIND_PROCESS/g, '!insertmacro LEGACY_FIND_PROCESS')
            .replace(/!insertmacro KILL_PROCESS/g, '!insertmacro LEGACY_KILL_PROCESS'),
          '!endif',
          '!macro customCheckAppRunning',
          '  !ifdef BUILD_UNINSTALLER',
          `    StrCpy $PowerShellPath "${stubZeroExe}"`,
          '    !insertmacro LEGACY_IS_POWERSHELL_AVAILABLE',
          '    !insertmacro LEGACY__CHECK_APP_RUNNING',
          '  !endif',
          '!macroend',
        ].join('\n'),
        'utf8',
      );

      const legacy2162 = await compileInstaller({
        version: '2.16.2',
        includePath: brokenLegacyNsh,
        outName: 'PO-2.16.2-broken',
        extraAppFiles: { 'legacy-only.txt': '2.16.2', 'locked.dll': 'dll-2.16.2' },
      });
      const fixed2181 = await compileInstaller({
        version: '2.18.1',
        includePath: installerNshPath,
        outName: 'PO-2.18.1-fixed',
        extraAppFiles: { 'locked.dll': 'dll-2.18.1' },
      });
      const fixed2182 = await compileInstaller({
        version: '2.18.2',
        includePath: installerNshPath,
        outName: 'PO-2.18.2-fixed',
        extraAppFiles: { 'locked.dll': 'dll-2.18.2', 'only-2182.txt': 'new payload' },
      });

      // 1. Fresh install of 2.16.2
      let res = spawnSync(legacy2162, ['/S', '/currentuser', `/D=${instDir}`], { stdio: 'pipe' });
      assert.equal(res.status, 0);
      assert.equal(fs.readFileSync(path.join(instDir, 'version.txt'), 'utf8'), '2.16.2');

      // Confirm that running 2.16.2's broken uninstaller directly indeed fails with exit code 2
      const brokenUninstProbe = path.join(workDir, 'probe-broken-uninst.exe');
      fs.copyFileSync(path.join(instDir, `Uninstall ${productName}.exe`), brokenUninstProbe);
      res = spawnSync(brokenUninstProbe, ['/S', '/currentuser', '--updated', `_?=${instDir}`], {
        stdio: 'pipe',
        windowsVerbatimArguments: true,
      });
      assert.equal(res.status, 2, 'Broken legacy uninstaller should reproduce exit code 2');

      // 2. Locked DLL inside 2.16.2 $INSTDIR must abort /S cleanly (exit 2, no hang), report exact busy file path, and roll back intact
      const origUninstSize = fs.statSync(path.join(instDir, `Uninstall ${productName}.exe`)).size;
      const lockedDllPath = path.join(instDir, 'locked.dll');
      const privateTemp = path.join(workDir, 'upgrade-temp');
      fs.mkdirSync(privateTemp);
      const sentinel = path.join(workDir, 'external-sentinel.txt');
      fs.writeFileSync(sentinel, 'must remain intact');
      const lockProc = spawn(lockHolderExe, [lockedDllPath], { detached: true, stdio: 'ignore' });
      lockProc.unref();
      spawnedPids.push(lockProc.pid);
      sleepMs(400);

      const lockedUpgrade = spawn(fixed2181, ['/S', '/currentuser'], {
        stdio: 'ignore',
        env: { ...process.env, TMP: privateTemp, TEMP: privateTemp, PO_NSIS_DIAG_FILE: sentinel },
      });
      let readBusyFile = '';
      const observeDiagnostic = () => {
        for (const entry of fs.readdirSync(privateTemp, { withFileTypes: true })) {
          if (!entry.isDirectory()) continue;
          const diagnostic = path.join(privateTemp, entry.name, 'po-upgrade-busy-file.txt');
          try {
            const busyFile = fs.readFileSync(diagnostic, 'utf16le');
            if (busyFile) readBusyFile = busyFile;
          } catch (err) {
            if (!['ENOENT', 'EBUSY', 'EACCES', 'EPERM'].includes(err.code)) throw err;
          }
        }
      };
      const observer = setInterval(observeDiagnostic, 100);
      try {
        const status = await new Promise((resolve, reject) => {
          lockedUpgrade.once('error', reject);
          lockedUpgrade.once('exit', resolve);
        });
        assert.equal(status, 2, 'Locked DLL upgrade should fail cleanly with exit 2');
      } finally {
        clearInterval(observer);
      }
      assert.equal(fs.readFileSync(path.join(instDir, 'version.txt'), 'utf8'), '2.16.2');
      assert.equal(fs.existsSync(path.join(instDir, 'legacy-only.txt')), true);
      assert.equal(fs.statSync(path.join(instDir, `Uninstall ${productName}.exe`)).size, origUninstSize);
      assert.equal(readBusyFile.toLowerCase(), lockedDllPath.toLowerCase());
      assert.equal(fs.readFileSync(sentinel, 'utf8'), 'must remain intact');
      try {
        process.kill(lockProc.pid);
      } catch {}
      sleepMs(300);

      // 3. Upgrade 2.16.2 -> 2.18.1 with corrupted quoted registry paths + running sibling & unrelated processes
      execFileSync('reg', ['add', `HKCU\\Software\\${testGuid}`, '/v', 'InstallLocation', '/d', `${instDir}/"`, '/f'], {
        stdio: 'pipe',
      });
      execFileSync(
        'reg',
        [
          'add',
          `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${testGuid}`,
          '/v',
          'UninstallString',
          '/d',
          `"${instDir}"\\Uninstall ${productName}.exe" /currentuser`,
          '/f',
        ],
        { stdio: 'pipe' },
      );

      const siblingDir = `${instDir}-sibling`;
      fs.mkdirSync(siblingDir, { recursive: true });
      const siblingExe = path.join(siblingDir, 'sibling-helper.exe');
      fs.copyFileSync(dummyAppExe, siblingExe);

      const unrelatedDir = path.join(workDir, 'unrelated');
      fs.mkdirSync(unrelatedDir, { recursive: true });
      const unrelatedExe = path.join(unrelatedDir, `${productName}.exe`);
      fs.copyFileSync(dummyAppExe, unrelatedExe);

      const pSibling = spawn(siblingExe, [], { detached: true, stdio: 'ignore' });
      const pUnrelated = spawn(unrelatedExe, [], { detached: true, stdio: 'ignore' });
      pSibling.unref();
      pUnrelated.unref();
      spawnedPids.push(pSibling.pid, pUnrelated.pid);
      sleepMs(400);

      res = spawnSync(fixed2181, ['/S', '/currentuser'], { stdio: 'pipe' });
      assert.equal(res.status, 0, 'Fixed 2.18.1 silent upgrade over broken 2.16.2 must succeed');
      assert.equal(fs.readFileSync(path.join(instDir, 'version.txt'), 'utf8'), '2.18.1');
      assert.equal(fs.existsSync(path.join(instDir, 'legacy-only.txt')), false);
      assert.equal(isPidAlive(pSibling.pid), true, 'Sibling directory process must remain untouched');
      assert.equal(isPidAlive(pUnrelated.pid), true, 'Unrelated same-named process must remain untouched');

      // Both ExecWait calls must fail for an unlaunchable installed uninstaller.
      const installedUninstaller = path.join(instDir, `Uninstall ${productName}.exe`);
      const originalUninstaller = fs.readFileSync(installedUninstaller);
      try {
        fs.writeFileSync(installedUninstaller, 'not an executable');
        res = spawnSync(fixed2182, ['/S', '/currentuser'], { stdio: 'pipe' });
        assert.equal(res.status, 2, 'An unlaunchable uninstaller must stop the upgrade');
        assert.equal(fs.readFileSync(path.join(instDir, 'version.txt'), 'utf8'), '2.18.1');
        assert.equal(fs.existsSync(path.join(instDir, 'only-2182.txt')), false);
        const registered = execFileSync('reg', [
          'query', `HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\${testGuid}`, '/v', 'DisplayVersion',
        ], { encoding: 'utf8' });
        assert.match(registered, /REG_SZ\s+2\.18\.1\b/);
      } finally {
        fs.writeFileSync(installedUninstaller, originalUninstaller);
      }

      // 4. Upgrade 2.18.1 -> 2.18.2 with a single stubborn running process inside $INSTDIR
      const pTarget = spawn(path.join(instDir, `${productName}.exe`), ['--ignore-close'], {
        detached: true,
        stdio: 'ignore',
      });
      pTarget.unref();
      spawnedPids.push(pTarget.pid);
      sleepMs(400);
      assert.equal(isPidAlive(pTarget.pid), true);

      res = spawnSync(fixed2182, ['/S', '/currentuser'], { stdio: 'pipe' });
      assert.equal(res.status, 0, 'Fixed 2.18.2 silent upgrade must terminate running $INSTDIR process');
      assert.equal(fs.readFileSync(path.join(instDir, 'version.txt'), 'utf8'), '2.18.2');
      assert.equal(isPidAlive(pTarget.pid), false, 'Target $INSTDIR process must be terminated');

      const regInstallLoc = execFileSync('reg', ['query', `HKCU\\Software\\${testGuid}`, '/v', 'InstallLocation'], {
        encoding: 'utf8',
      });
      assert.equal(regInstallLoc.includes('"'), false, 'InstallLocation in registry must be free of quotes');

      // 5. Silent uninstallation of 2.18.2
      const uninstCopy = path.join(workDir, 'run-uninst.exe');
      fs.copyFileSync(path.join(instDir, `Uninstall ${productName}.exe`), uninstCopy);
      res = spawnSync(uninstCopy, ['/S', '/currentuser', `_?=${instDir}`], {
        stdio: 'pipe',
        windowsVerbatimArguments: true,
      });
      assert.equal(res.status, 0, 'Silent uninstallation must exit 0');
      assert.equal(fs.existsSync(instDir), false, '$INSTDIR must be removed on uninstall');
    } finally {
      cleanup();
    }
  },
);
