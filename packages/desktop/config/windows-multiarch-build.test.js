const test = require('node:test');
const assert = require('node:assert/strict');
const { URL } = require('node:url');
const desktopPkg = require('../package.json');
const {
  findFile,
  parseUpdateInfo,
  resolveFiles,
} = require('electron-updater/out/providers/Provider');

test('desktop package.json builds separate Windows x64 and arm64 NSIS and zip artifacts', () => {
  const winConfig = desktopPkg.build?.win;
  const nsisConfig = desktopPkg.build?.nsis;

  assert.ok(winConfig, 'build.win must be defined');
  assert.ok(winConfig.artifactName.includes('${arch}'), 'win.artifactName must include ${arch}');
  assert.deepEqual(winConfig.target, [
    { target: 'nsis', arch: ['x64', 'arm64'] },
    { target: 'zip', arch: ['x64', 'arm64'] },
  ]);
  assert.equal(
    nsisConfig?.buildUniversalInstaller,
    false,
    'nsis.buildUniversalInstaller must be false so separate arch installers and merged latest.yml entries are emitted',
  );
});

test('electron-updater resolves matching x64 and arm64 installers from a merged Windows latest.yml', () => {
  const sampleLatestYml = [
    'version: 2.18.0',
    'files:',
    '  - url: PromptOptimizer-2.18.0-win-x64.exe',
    '    sha512: AAAA',
    '    size: 137917808',
    '  - url: PromptOptimizer-2.18.0-win-arm64.exe',
    '    sha512: BBBB',
    '    size: 132458948',
    'path: PromptOptimizer-2.18.0-win-x64.exe',
    'sha512: AAAA',
    "releaseDate: '2026-12-02T10:34:52.857Z'",
  ].join('\n');

  const baseUrl = new URL('https://github.com/linshenkx/prompt-optimizer/releases/download/v2.18.0/');
  const updateInfo = parseUpdateInfo(sampleLatestYml, 'latest.yml', new URL('latest.yml', baseUrl));
  const resolved = resolveFiles(updateInfo, baseUrl);
  const originalDescriptor = Object.getOwnPropertyDescriptor(process, 'arch');

  try {
    for (const arch of ['x64', 'arm64']) {
      Object.defineProperty(process, 'arch', {
        value: arch,
        configurable: true,
      });
      const selected = findFile(resolved, 'exe');
      assert.equal(
        selected.info.url,
        `PromptOptimizer-2.18.0-win-${arch}.exe`,
        `process.arch=${arch} should pick its own architecture installer`,
      );
    }
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(process, 'arch', originalDescriptor);
    }
  }
});
