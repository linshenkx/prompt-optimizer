const test = require('node:test');
const assert = require('node:assert/strict');

const {
  TITLE_BAR_OVERLAY_HEIGHT,
  TITLE_BAR_OVERLAY_COLOR,
  MAC_TRAFFIC_LIGHT_POSITION,
  THEME_WINDOW_CHROME_PALETTES,
  resolveInitialThemePreference,
  resolveThemeSyncPayload,
  buildMainWindowChromeOptions,
  applyWindowChromeTheme,
} = require('./window-chrome');

test('resolveInitialThemePreference handles auto, explicit themes, and invalid JSON', () => {
  const autoDark = resolveInitialThemePreference(null, true);
  assert.equal(autoDark.selectedThemeId, 'auto');
  assert.equal(autoDark.themeId, 'dark');
  assert.equal(autoDark.nativeThemeSource, 'system');
  assert.equal(autoDark.backgroundColor, THEME_WINDOW_CHROME_PALETTES.dark.backgroundColor);

  const explicitPurple = resolveInitialThemePreference(
    JSON.stringify({ selectedThemeId: 'purple' }),
    false,
  );
  assert.equal(explicitPurple.selectedThemeId, 'purple');
  assert.equal(explicitPurple.themeId, 'purple');
  assert.equal(explicitPurple.isDark, true);
  assert.equal(explicitPurple.nativeThemeSource, 'dark');
  assert.equal(explicitPurple.symbolColor, THEME_WINDOW_CHROME_PALETTES.purple.symbolColor);

  const invalid = resolveInitialThemePreference('{broken json', false);
  assert.equal(invalid.themeId, 'light');
  assert.equal(invalid.nativeThemeSource, 'system');
});

test('buildMainWindowChromeOptions configures hidden titleBarOverlay on Windows and traffic lights on macOS', () => {
  const winOptions = buildMainWindowChromeOptions({
    platform: 'win32',
    palette: THEME_WINDOW_CHROME_PALETTES.dark,
  });
  assert.equal(winOptions.autoHideMenuBar, true);
  assert.equal(winOptions.titleBarStyle, 'hidden');
  assert.equal(winOptions.backgroundColor, THEME_WINDOW_CHROME_PALETTES.dark.backgroundColor);
  assert.deepEqual(winOptions.titleBarOverlay, {
    color: TITLE_BAR_OVERLAY_COLOR,
    symbolColor: THEME_WINDOW_CHROME_PALETTES.dark.symbolColor,
    height: TITLE_BAR_OVERLAY_HEIGHT,
  });
  assert.equal('trafficLightPosition' in winOptions, false);

  const macOptions = buildMainWindowChromeOptions({
    platform: 'darwin',
    palette: THEME_WINDOW_CHROME_PALETTES.light,
  });
  assert.equal(macOptions.autoHideMenuBar, true);
  assert.equal(macOptions.titleBarStyle, 'hidden');
  assert.deepEqual(macOptions.trafficLightPosition, MAC_TRAFFIC_LIGHT_POSITION);
  assert.equal('titleBarOverlay' in macOptions, false);
});

test('resolveThemeSyncPayload preserves system themeSource for auto mode and sanitizes colors', () => {
  const autoSync = resolveThemeSyncPayload(
    {
      selectedThemeId: 'auto',
      themeId: 'dark',
      isDark: true,
      backgroundColor: '#0a0c11',
      symbolColor: 'not-a-hex',
    },
    true,
  );
  assert.equal(autoSync.nativeThemeSource, 'system');
  assert.equal(autoSync.backgroundColor, '#0a0c11');
  assert.equal(autoSync.symbolColor, THEME_WINDOW_CHROME_PALETTES.dark.symbolColor);

  const explicitLight = resolveThemeSyncPayload(
    {
      selectedThemeId: 'blue',
      themeId: 'blue',
      isDark: false,
      backgroundColor: '#e2ebf6',
      symbolColor: '#375072',
    },
    true,
  );
  assert.equal(explicitLight.nativeThemeSource, 'light');
  assert.equal(explicitLight.symbolColor, '#375072');
});

test('applyWindowChromeTheme updates nativeTheme, backgroundColor, and non-mac titleBarOverlay', () => {
  const calls = [];
  const fakeWin = {
    isDestroyed: () => false,
    setBackgroundColor: (color) => calls.push(['bg', color]),
    setTitleBarOverlay: (overlay) => calls.push(['overlay', overlay]),
  };
  const fakeNativeTheme = { themeSource: 'system' };

  const themeSync = resolveThemeSyncPayload({ selectedThemeId: 'green', themeId: 'green' }, false);
  applyWindowChromeTheme({
    win: fakeWin,
    nativeTheme: fakeNativeTheme,
    platform: 'win32',
    themeSync,
  });

  assert.equal(fakeNativeTheme.themeSource, 'dark');
  assert.deepEqual(calls, [
    ['bg', THEME_WINDOW_CHROME_PALETTES.green.backgroundColor],
    [
      'overlay',
      {
        color: TITLE_BAR_OVERLAY_COLOR,
        symbolColor: THEME_WINDOW_CHROME_PALETTES.green.symbolColor,
        height: TITLE_BAR_OVERLAY_HEIGHT,
      },
    ],
  ]);

  const macCalls = [];
  const macWin = {
    isDestroyed: () => false,
    setBackgroundColor: (color) => macCalls.push(['bg', color]),
    setTitleBarOverlay: () => macCalls.push(['overlay']),
  };
  applyWindowChromeTheme({
    win: macWin,
    nativeTheme: fakeNativeTheme,
    platform: 'darwin',
    themeSync,
  });
  assert.deepEqual(macCalls, [['bg', THEME_WINDOW_CHROME_PALETTES.green.backgroundColor]]);

  const throwingWin = {
    isDestroyed: () => false,
    setBackgroundColor: () => { throw new Error('bg unsupported'); },
    setTitleBarOverlay: () => { throw new Error('overlay unsupported'); },
  };
  assert.doesNotThrow(() => {
    applyWindowChromeTheme({
      win: throwingWin,
      nativeTheme: fakeNativeTheme,
      platform: 'linux',
      themeSync,
    });
  });
});
