const TITLE_BAR_OVERLAY_HEIGHT = 55;
const TITLE_BAR_OVERLAY_COLOR = '#00000000';
const MAC_TRAFFIC_LIGHT_POSITION = Object.freeze({ x: 14, y: 20 });

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const THEME_WINDOW_CHROME_PALETTES = Object.freeze({
  light: Object.freeze({
    isDark: false,
    backgroundColor: '#eaecef',
    surfaceColor: '#f5f6f9',
    symbolColor: '#475065',
  }),
  dark: Object.freeze({
    isDark: true,
    backgroundColor: '#0a0c11',
    surfaceColor: '#12151e',
    symbolColor: '#b2bac9',
  }),
  classic: Object.freeze({
    isDark: false,
    backgroundColor: '#ebe3d5',
    surfaceColor: '#f4eee3',
    symbolColor: '#584b3c',
  }),
  blue: Object.freeze({
    isDark: false,
    backgroundColor: '#e2ebf6',
    surfaceColor: '#eff4fb',
    symbolColor: '#375072',
  }),
  green: Object.freeze({
    isDark: true,
    backgroundColor: '#07120e',
    surfaceColor: '#0e1d18',
    symbolColor: '#a5ccbd',
  }),
  purple: Object.freeze({
    isDark: true,
    backgroundColor: '#0c0916',
    surfaceColor: '#141024',
    symbolColor: '#c4b7e3',
  }),
});

function sanitizeHexColor(value, fallback) {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function getPaletteForThemeId(themeId, systemPrefersDark = false) {
  if (typeof themeId === 'string' && Object.prototype.hasOwnProperty.call(THEME_WINDOW_CHROME_PALETTES, themeId)) {
    return THEME_WINDOW_CHROME_PALETTES[themeId];
  }
  return systemPrefersDark ? THEME_WINDOW_CHROME_PALETTES.dark : THEME_WINDOW_CHROME_PALETTES.light;
}

function parseStoredGlobalSettings(rawValue) {
  if (!rawValue) return null;
  if (typeof rawValue === 'object') return rawValue;
  if (typeof rawValue !== 'string') return null;
  try {
    const parsed = JSON.parse(rawValue);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function resolveInitialThemePreference(rawGlobalSettings, systemPrefersDark = false) {
  const parsed = parseStoredGlobalSettings(rawGlobalSettings);
  const selectedThemeId =
    typeof parsed?.selectedThemeId === 'string' && parsed.selectedThemeId.trim()
      ? parsed.selectedThemeId.trim()
      : 'auto';

  const resolvedThemeId =
    selectedThemeId === 'auto'
      ? (systemPrefersDark ? 'dark' : 'light')
      : (Object.prototype.hasOwnProperty.call(THEME_WINDOW_CHROME_PALETTES, selectedThemeId)
          ? selectedThemeId
          : (systemPrefersDark ? 'dark' : 'light'));

  const palette = getPaletteForThemeId(resolvedThemeId, systemPrefersDark);
  const nativeThemeSource =
    selectedThemeId === 'auto'
      ? 'system'
      : (palette.isDark ? 'dark' : 'light');

  return {
    selectedThemeId,
    themeId: resolvedThemeId,
    isDark: palette.isDark,
    backgroundColor: palette.backgroundColor,
    surfaceColor: palette.surfaceColor,
    symbolColor: palette.symbolColor,
    nativeThemeSource,
  };
}

function resolveThemeSyncPayload(payload, systemPrefersDark = false) {
  const input = payload && typeof payload === 'object' ? payload : {};
  const selectedThemeId =
    typeof input.selectedThemeId === 'string' && input.selectedThemeId.trim()
      ? input.selectedThemeId.trim()
      : (typeof input.themeId === 'string' && input.themeId.trim() ? input.themeId.trim() : 'auto');

  const fallbackThemeId =
    typeof input.themeId === 'string' && Object.prototype.hasOwnProperty.call(THEME_WINDOW_CHROME_PALETTES, input.themeId)
      ? input.themeId
      : (selectedThemeId === 'auto'
          ? (systemPrefersDark ? 'dark' : 'light')
          : selectedThemeId);

  const fallbackPalette = getPaletteForThemeId(fallbackThemeId, systemPrefersDark);
  const isDark = typeof input.isDark === 'boolean' ? input.isDark : fallbackPalette.isDark;
  const nativeThemeSource = selectedThemeId === 'auto' ? 'system' : (isDark ? 'dark' : 'light');

  return {
    selectedThemeId,
    themeId: fallbackThemeId,
    isDark,
    backgroundColor: sanitizeHexColor(input.backgroundColor, fallbackPalette.backgroundColor),
    surfaceColor: sanitizeHexColor(input.surfaceColor, fallbackPalette.surfaceColor),
    symbolColor: sanitizeHexColor(input.symbolColor, fallbackPalette.symbolColor),
    nativeThemeSource,
  };
}

function buildTitleBarOverlayConfig({ symbolColor, height = TITLE_BAR_OVERLAY_HEIGHT } = {}) {
  return {
    color: TITLE_BAR_OVERLAY_COLOR,
    symbolColor: sanitizeHexColor(symbolColor, THEME_WINDOW_CHROME_PALETTES.light.symbolColor),
    height,
  };
}

function buildMainWindowChromeOptions({ platform = process.platform, palette } = {}) {
  const resolvedPalette = palette || THEME_WINDOW_CHROME_PALETTES.light;
  const options = {
    backgroundColor: sanitizeHexColor(resolvedPalette.backgroundColor, THEME_WINDOW_CHROME_PALETTES.light.backgroundColor),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
  };

  if (platform === 'darwin') {
    options.trafficLightPosition = { ...MAC_TRAFFIC_LIGHT_POSITION };
  } else {
    options.titleBarOverlay = buildTitleBarOverlayConfig({
      symbolColor: resolvedPalette.symbolColor,
    });
  }

  return options;
}

function applyWindowChromeTheme({ win, nativeTheme, platform = process.platform, themeSync } = {}) {
  if (!themeSync) return;

  if (nativeTheme && typeof themeSync.nativeThemeSource === 'string') {
    nativeTheme.themeSource = themeSync.nativeThemeSource;
  }

  if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) {
    return;
  }

  if (typeof win.setBackgroundColor === 'function') {
    try {
      win.setBackgroundColor(themeSync.backgroundColor);
    } catch (error) {
      console.warn('[WindowChrome] Failed to update window backgroundColor:', error);
    }
  }

  if (platform !== 'darwin' && typeof win.setTitleBarOverlay === 'function') {
    try {
      win.setTitleBarOverlay(
        buildTitleBarOverlayConfig({
          symbolColor: themeSync.symbolColor,
        }),
      );
    } catch (error) {
      console.warn('[WindowChrome] Failed to update titleBarOverlay:', error);
    }
  }
}

module.exports = {
  TITLE_BAR_OVERLAY_HEIGHT,
  TITLE_BAR_OVERLAY_COLOR,
  MAC_TRAFFIC_LIGHT_POSITION,
  THEME_WINDOW_CHROME_PALETTES,
  getPaletteForThemeId,
  resolveInitialThemePreference,
  resolveThemeSyncPayload,
  buildTitleBarOverlayConfig,
  buildMainWindowChromeOptions,
  applyWindowChromeTheme,
};
