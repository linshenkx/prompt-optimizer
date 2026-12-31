const { createStreamRegistry } = require('./stream-runtime');
const streamRegistry = createStreamRegistry();
/*
 * Prompt Optimizer - AI提示词优化工具
 * Copyright (C) 2025 linshenkx
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, version 3 of the License.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

// 在所有其他模块之前初始化日志系统
const ConsoleLogger = require('./config/console-logger');
const consoleLogger = new ConsoleLogger();

// 立即设置全局错误处理器，确保任何异常都能被记录
consoleLogger.setupGlobalErrorHandlers();

console.info('[prompt-optimizer/runtime]', {
  node: process.versions.node,
  electron: process.versions.electron,
});

const { app, BrowserWindow, ipcMain, shell, session, Menu, nativeImage, nativeTheme, dialog, safeStorage } = require('electron');
const { ChatGPTSubscription } = require('./config/chatgpt-subscription');
const { ChatGPTSessionStore } = require('./config/chatgpt-session-store');
const { autoUpdater } = require('electron-updater');
const { createShutdownController, createWillQuitStorageCloser, requestWorkspaceSave } = require('./config/shutdown');
const {
  buildReleaseUrl,
  resolveUpdateRepositoryConfig,
  validateVersion,
  IPC_EVENTS,
  PREFERENCE_KEYS,
  DEFAULT_CONFIG
} = require('./config/update-config');
const {
  createManualUpdateRequiredError,
  getUpdateDeliveryPolicy,
  isManualReleaseDelivery,
} = require('./config/update-delivery-policy');
const { createGlobalDispatcherFromProxyDecision } = require('./config/proxy-dispatcher');
const { NetworkSettingsStore } = require('./config/network-settings');
const { ModelNetworkDispatcher } = require('./config/model-network');
const { discoverDesktopLocalServices, fetchDesktopLocalServiceModels } = require('./config/local-discovery');
const {
  buildAppMenuTemplate,
  getPageZoomShortcutAction,
} = require('./config/app-menu');
const {
  resolveInitialThemePreference,
  resolveThemeSyncPayload,
  buildMainWindowChromeOptions,
  applyWindowChromeTheme,
} = require('./config/window-chrome');
const {
  DEFAULT_PAGE_ZOOM_LEVEL,
  VISUAL_ZOOM_LIMITS,
  applyPageZoomAction,
  getPageZoomActionFromDirection,
} = require('./config/page-zoom');
const { showStorageStartupErrorDialog } = require('./config/storage-startup-error');
const { setupRemoteStorageHandlers } = require('./remote-storage');
const path = require('path');
const { pathToFileURL } = require('node:url');
const desktopDevUrl = 'http://localhost:18181/';
const webDistPath = path.join(__dirname, 'web-dist/index.html');

// 确定正确的配置文件路径
// 在生产环境中，优先从exe所在目录查找.env.local文件
let envLocalPath;
if (app.isPackaged) {
  // 生产环境：exe所在目录
  envLocalPath = path.join(process.resourcesPath, '..', '.env.local');
} else {
  // 开发环境：项目根目录
  envLocalPath = path.resolve(__dirname, '../../.env.local');
}

const envPath = path.join(__dirname, '.env');

// 加载环境变量
require('dotenv').config({ path: envLocalPath });
require('dotenv').config({ path: envPath });


const {
  PreferenceService,
  createModelManager,
  TextAdapterRegistry,
  createVideoService,
  createTemplateManager,
  createHistoryManager,
  createLLMService,
  createPromptService,
  createImageUnderstandingService,
  createImageModelManager,
  createImageAdapterRegistry,
  createImageService,
  createTemplateLanguageService,
  createDataManager,
  createContextRepo,
  createProviderConnectionManager,
  createConnectionProbeService,
  FavoriteManager,
  safeSerializeForIPC,
  runStorageStartupSafetyCheck,
  writeStartupRepairReport,
  // 导入共享的环境变量扫描常量
  CUSTOM_API_PATTERN,
  SUFFIX_PATTERN,
  MAX_SUFFIX_LENGTH,
  GLOBAL_SETTINGS_STORAGE_KEY,
} = require('@prompt-optimizer/core');
const {
  openDesktopStorage,
  DESKTOP_DATABASE_FILENAME,
  DESKTOP_STORAGE_WAL_UNSUPPORTED_REASON,
} = require('@prompt-optimizer/core/node');
const { createElectronImageInputConverter } = require('./config/image-input-normalizer');
const convertImageInputWithElectronNativeImage = createElectronImageInputConverter(nativeImage);

/**
 * 安全序列化函数，用于清理Vue响应式对象
 * 确保所有通过IPC传递的对象都是纯净的JavaScript对象
 *
 * 这个函数解决的是IPC序列化问题，与存储层的数据一致性问题是不同的：
 * - IPC问题：Vue响应式对象无法被Electron序列化传递
 * - 存储问题：SQLite事务的数据一致性和恢复机制
 */
const safeSerialize = safeSerializeForIPC;

let mainWindow;
let chatgptSubscription;
let networkSettingsStore;
let modelNetwork;
let networkRestarting = false;
let modelManager, templateManager, historyManager, llmService, promptService, templateLanguageService, preferenceService, dataManager, contextRepo, favoriteManager;
let imageModelManager, imageService, imageUnderstandingService;
let videoService, providerConnectionManager, connectionProbeService;
let imageAdapterRegistry; // 全局引用以供 IPC 处理器使用
let storageProvider; // 全局存储提供器引用，用于退出时保存数据

// UI 当前语言（由渲染进程 i18n 选择决定）。
// 说明：Electron 默认不会为输入框提供浏览器那种右键编辑菜单，
// 我们在主进程中自行弹出菜单，并用该 locale 来决定菜单文案。
let uiLocale = null;
let currentWindowThemeSync = null;
let nativeThemeSyncBound = false;

const SUPPORTED_UI_LOCALES = new Set(['zh-CN', 'zh-TW', 'en-US']);

function normalizeUiLocale(locale) {
  if (typeof locale !== 'string' || !locale) return null;
  if (SUPPORTED_UI_LOCALES.has(locale)) return locale;

  const lower = locale.toLowerCase();
  if (lower.startsWith('zh')) {
    // Covers: zh-TW / zh-HK / zh-Hant, etc.
    if (lower.includes('tw') || lower.includes('hk') || lower.includes('hant')) return 'zh-TW';
    return 'zh-CN';
  }
  if (lower.startsWith('en')) return 'en-US';
  return null;
}

function getCurrentUiLocale() {
  const fromUi = normalizeUiLocale(uiLocale);
  if (fromUi) return fromUi;

  try {
    const fromSystem = typeof app.getLocale === 'function' ? app.getLocale() : null;
    return normalizeUiLocale(fromSystem) || 'en-US';
  } catch (_e) {
    return 'en-US';
  }
}

const CONTEXT_MENU_LABELS = {
  'zh-CN': {
    undo: '撤销',
    redo: '重做',
    cut: '剪切',
    copy: '复制',
    paste: '粘贴',
    selectAll: '全选',
  },
  'zh-TW': {
    undo: '復原',
    redo: '重做',
    cut: '剪下',
    copy: '複製',
    paste: '貼上',
    selectAll: '全選',
  },
  'en-US': {
    undo: 'Undo',
    redo: 'Redo',
    cut: 'Cut',
    copy: 'Copy',
    paste: 'Paste',
    selectAll: 'Select All',
  },
};

function getContextMenuLabels(locale) {
  const normalized = normalizeUiLocale(locale) || 'en-US';
  return CONTEXT_MENU_LABELS[normalized] || CONTEXT_MENU_LABELS['en-US'];
}
let isUpdaterQuitting = false;

const UNSAVED_WORKSPACE_DIALOG = {
  'en-US': {
    message: 'Workspace or application data could not be saved.',
    buttons: ['Keep open', 'Exit anyway'],
  },
  'zh-CN': {
    message: '工作区或应用数据保存失败。',
    buttons: ['保持打开', '仍然退出'],
  },
  'zh-TW': {
    message: '工作區或應用程式資料儲存失敗。',
    buttons: ['保持開啟', '仍然結束'],
  },
};

async function saveBeforeExit(win) {
  try {
    await requestWorkspaceSave(ipcMain, win, 5000);
  } finally {
    await storageProvider?.flush();
  }
}

const shutdown = createShutdownController({
  app,
  getWindow: () => mainWindow,
  isInstallingUpdate: () => isUpdaterQuitting,
  save: saveBeforeExit,
  confirmDiscard: async (win) => {
    const options = {
      type: 'warning', defaultId: 0, cancelId: 0,
      ...UNSAVED_WORKSPACE_DIALOG[getCurrentUiLocale()],
    };
    const result = win && !win.isDestroyed()
      ? await dialog.showMessageBox(win, options)
      : await dialog.showMessageBox(options);
    return result.response === 1;
  },
});

// === System Proxy → Undici Global Dispatcher (A1 方案) ===
// 说明：在主进程中尽量早地设置 undici 全局代理分发器，使 Node/SDK 请求复用系统代理。
// 安全：任意步骤失败将优雅跳过，绝不影响启动流程。
async function setupGlobalProxyDispatcherFromSystem() {
  // 动态加载 undici，兼容不同 Node/Electron 版本
  let undici;
  try {
    try {
      undici = require('undici');
    } catch (_) {
      undici = require('node:undici');
    }
  } catch (e) {
    console.log('[Proxy] undici 不可用，跳过全局代理设置');
    return; // 无 undici 时直接跳过，不影响启动
  }

  const { setGlobalDispatcher, ProxyAgent, Agent } = undici || {};
  if (!setGlobalDispatcher || !ProxyAgent) {
    console.log('[Proxy] undici 不支持 setGlobalDispatcher/ProxyAgent，跳过');
    return;
  }

  // 解析 Electron 系统代理（包含 PAC/WPAD）
  // 选择常见外网目标进行解析；解析失败则回退为直连。
  let proxyDecision = 'DIRECT';
  let rawResolve = 'DIRECT';
  try {
    // 确保 session 可用（需在 app ready 之后调用）
    const targetUrl = 'https://www.example.com';
    const result = await session.defaultSession.resolveProxy(targetUrl);
    // result 形如："PROXY host:port; SOCKS5 host:port; DIRECT"
    rawResolve = result || 'DIRECT';
    proxyDecision = rawResolve.split(';')[0].trim();
  } catch (e) {
    console.log('[Proxy] 解析系统代理失败，使用直连:', e && e.message);
    proxyDecision = 'DIRECT';
  }

  // 将代理决策映射为 undici 的代理 URL
  // 支持：PROXY/HTTPS/SOCKS/SOCKS5/DIRECT
  let mappedProxyUrl = 'DIRECT';
  try {
    const { dispatcher, mappedProxyUrl: resolvedProxyUrl } = createGlobalDispatcherFromProxyDecision({
      Agent,
      ProxyAgent,
      proxyDecision
    });
    mappedProxyUrl = resolvedProxyUrl;
    setGlobalDispatcher(dispatcher);
    // 基础日志（始终输出）
    console.log('[Proxy] 系统代理解析结果(raw):', rawResolve);
    console.log('[Proxy] 选用决策(decision):', proxyDecision);
    console.log('[Proxy] undici 全局代理:', mappedProxyUrl);
    if (mappedProxyUrl !== 'DIRECT') {
      console.log('[Proxy] localhost / 局域网 / 私网地址将绕过代理直连');
    }

    // 诊断信息（仅在环境变量开启时输出）
    const debug = process.env.DEBUG_PROXY === '1' || process.env.PROXY_DEBUG === '1';
    if (debug) {
      console.log('[Proxy][DEBUG] 环境变量: HTTPS_PROXY=', process.env.HTTPS_PROXY || '');
      console.log('[Proxy][DEBUG] 环境变量: HTTP_PROXY =', process.env.HTTP_PROXY || '');
      console.log('[Proxy][DEBUG] 环境变量: NO_PROXY   =', process.env.NO_PROXY || '');
      console.log('[Proxy][DEBUG] Node/Electron 版本:', {
        node: process.versions.node,
        electron: process.versions.electron,
        chrome: process.versions.chrome
      });
    }
  } catch (e) {
    console.log('[Proxy] 设置全局代理分发器失败，使用直连:', e && e.message);
    try {
      const { Agent } = undici;
      if (Agent) setGlobalDispatcher(new Agent());
    } catch (_) { /* no-op */ }
  }
}

async function initializePreferenceService(storageProvider) {
  console.log('[DESKTOP] Initializing PreferenceService with the provided storage provider...');
  preferenceService = new PreferenceService(storageProvider);
  console.log('[DESKTOP] PreferenceService initialized.');
}

function setupPreferenceHandlers() {
  ipcMain.handle('preference-get', async (event, key, defaultValue) => {
    try {
      const value = await preferenceService.get(key, defaultValue);
      return createSuccessResponse(value);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-set', async (event, key, value) => {
    try {
      await preferenceService.set(key, value);
      if (key.startsWith('session/')) await storageProvider.flush();
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-delete', async (event, key) => {
    try {
      await preferenceService.delete(key);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-keys', async () => {
    try {
      const result = await preferenceService.keys();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-clear', async () => {
    try {
      await preferenceService.clear();
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-getAll', async (event) => {
    try {
      const result = await preferenceService.getAll();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Preference Import/Export Data handlers (for bulk operations)
  ipcMain.handle('preference-exportData', async (event) => {
    try {
      const result = await preferenceService.exportData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-importData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      await preferenceService.importData(safeData);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-getDataType', async (event) => {
    try {
      const result = await preferenceService.getDataType();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('preference-validateData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      const result = await preferenceService.validateData(safeData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });
}

async function resolveStartupWindowTheme() {
  if (currentWindowThemeSync) {
    return currentWindowThemeSync;
  }

  let rawGlobalSettings = null;
  if (preferenceService && typeof preferenceService.get === 'function') {
    try {
      rawGlobalSettings = await preferenceService.get(GLOBAL_SETTINGS_STORAGE_KEY, null);
    } catch (error) {
      console.warn('[Main Process] Failed to read saved theme preference for startup chrome:', error);
    }
  }

  currentWindowThemeSync = resolveInitialThemePreference(
    rawGlobalSettings,
    Boolean(nativeTheme?.shouldUseDarkColors),
  );
  return currentWindowThemeSync;
}

function bindNativeThemeAutoSync() {
  if (nativeThemeSyncBound || !nativeTheme || typeof nativeTheme.on !== 'function') return;
  nativeThemeSyncBound = true;
  nativeTheme.on('updated', () => {
    if (!currentWindowThemeSync || currentWindowThemeSync.selectedThemeId !== 'auto') return;
    currentWindowThemeSync = resolveThemeSyncPayload(
      { selectedThemeId: 'auto' },
      Boolean(nativeTheme.shouldUseDarkColors),
    );
    applyWindowChromeTheme({
      win: mainWindow,
      nativeTheme,
      platform: process.platform,
      themeSync: currentWindowThemeSync,
    });
  });
}

async function createWindow() {
  // Create the browser window.
  // 根据平台选择合适的图标文件
  let iconPath;
  if (process.platform === 'win32') {
    iconPath = path.join(__dirname, 'icons', 'app-icon.ico');
  } else if (process.platform === 'darwin') {
    iconPath = path.join(__dirname, 'icons', 'app-icon.icns');
  } else {
    // Linux 和其他平台，优先使用高分辨率 PNG
    const linuxIcons = [
      path.join(__dirname, 'icons', '512x512.png'),
      path.join(__dirname, 'icons', '256x256.png'),
      path.join(__dirname, 'icons', 'app-icon.png')
    ];
    iconPath = linuxIcons.find(icon => require('fs').existsSync(icon)) || linuxIcons[2];
  }

  // 检查图标文件是否存在
  if (require('fs').existsSync(iconPath)) {
    console.log('[Main Process] Using icon:', iconPath);
  } else {
    console.warn('[Main Process] Icon file not found:', iconPath);
  }

  const initialTheme = await resolveStartupWindowTheme();
  if (nativeTheme && typeof initialTheme.nativeThemeSource === 'string') {
    nativeTheme.themeSource = initialTheme.nativeThemeSource;
  }
  bindNativeThemeAutoSync();

  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: iconPath, // 设置窗口图标
    ...buildMainWindowChromeOptions({
      platform: process.platform,
      palette: initialTheme,
    }),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  if (process.platform !== 'darwin' && typeof mainWindow.setMenuBarVisibility === 'function') {
    mainWindow.setMenuBarVisibility(false);
  }

  const notifyFullscreenChange = (isFullscreen) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    mainWindow.webContents.send('window-fullscreen-changed', Boolean(isFullscreen));
  };
  mainWindow.on('enter-full-screen', () => notifyFullscreenChange(true));
  mainWindow.on('leave-full-screen', () => notifyFullscreenChange(false));

  const handlePageZoomAction = (action, targetWebContents = mainWindow?.webContents) => {
    applyPageZoomAction(targetWebContents, action);
  };

  Menu.setApplicationMenu(
    Menu.buildFromTemplate(
      buildAppMenuTemplate({
        isMac: process.platform === 'darwin',
        onPageZoomAction: handlePageZoomAction,
      })
    )
  );
  mainWindow.webContents.setZoomLevel(DEFAULT_PAGE_ZOOM_LEVEL);
  void mainWindow.webContents
    .setVisualZoomLevelLimits(VISUAL_ZOOM_LIMITS.minimum, VISUAL_ZOOM_LIMITS.maximum)
    .catch((error) => {
      console.warn('[Main Process] Failed to keep visual zoom locked:', error);
    });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    const action = getPageZoomShortcutAction(input);
    if (!action) return;

    event.preventDefault();
    handlePageZoomAction(action);
  });

  // Keep pinch zoom disabled so keyboard/menu reset stays authoritative.
  // Wheel-based page zoom still arrives through Electron's zoom-changed event.
  mainWindow.webContents.on('zoom-changed', (_event, zoomDirection) => {
    const action = getPageZoomActionFromDirection(zoomDirection);
    if (!action) return;
    handlePageZoomAction(action);
  });

  // Enable native-like context menu for text inputs (cut/copy/paste/selectAll).
  // Electron doesn't provide this by default, which makes right-click paste
  // unavailable on Windows.
  mainWindow.webContents.on('context-menu', (_event, params) => {
    if (!mainWindow || mainWindow.isDestroyed()) return;

    const isEditable = Boolean(params.isEditable);
    const selectionText = typeof params.selectionText === 'string' ? params.selectionText : '';
    const hasSelection = selectionText.trim().length > 0;

    const labels = getContextMenuLabels(getCurrentUiLocale());

    // Avoid showing an empty menu on right-click.
    if (!isEditable && !hasSelection) return;

    const editFlags = params.editFlags || {};

    const template = isEditable
      ? [
          { label: labels.undo, role: 'undo', enabled: Boolean(editFlags.canUndo) },
          { label: labels.redo, role: 'redo', enabled: Boolean(editFlags.canRedo) },
          { type: 'separator' },
          { label: labels.cut, role: 'cut', enabled: Boolean(editFlags.canCut) },
          { label: labels.copy, role: 'copy', enabled: Boolean(editFlags.canCopy) },
          { label: labels.paste, role: 'paste', enabled: Boolean(editFlags.canPaste) },
          { type: 'separator' },
          { label: labels.selectAll, role: 'selectAll', enabled: Boolean(editFlags.canSelectAll) },
        ]
      : [
          { label: labels.copy, role: 'copy', enabled: hasSelection },
          { type: 'separator' },
          { label: labels.selectAll, role: 'selectAll' },
        ];

    const menu = Menu.buildFromTemplate(template);
    menu.popup({ window: mainWindow, x: params.x, y: params.y });
  });

  // In development, we can point to the vite dev server
  if (process.env.NODE_ENV === 'development') {
    console.log('[Main Process] Running in development mode, loading from Vite dev server');
    mainWindow.loadURL(desktopDevUrl);
    mainWindow.webContents.openDevTools();
  } else {
    // In production, load the built file from the web package
    console.log('[Main Process] Loading web app from:', webDistPath);
    if (require('fs').existsSync(webDistPath)) {
      mainWindow.loadFile(webDistPath);
    } else {
      console.error('[Main Process] Web dist not found at:', webDistPath);
      console.error('[Main Process] Please run: pnpm run build:web and ensure it is copied to the desktop package.');
    }
  }

  shutdown.resetApproval();
  mainWindow.on('close', shutdown.onClose);
  mainWindow.webContents.on('will-prevent-unload', () => {
    shutdown.resetApproval();
    isUpdaterQuitting = false;
  });

  // Emitted when the window is closed.
  mainWindow.on('closed', function () {
    // Dereference the window object
    mainWindow = null;
  });
}

async function initializeServices() {
  let startupStage = 'storage';
  try {
    console.log('[Main Process] Initializing core services...');
    
    // 设置环境变量，确保主进程能访问API密钥
    // 这些环境变量应该在启动桌面应用之前设置
    console.log('[Main Process] Checking environment variables...');

    // 静态环境变量
    const staticEnvVars = [
      'VITE_OPENAI_API_KEY',
      'VITE_GEMINI_API_KEY',
      'VITE_ANTHROPIC_API_KEY',
      'VITE_DEEPSEEK_API_KEY',
      'VITE_SILICONFLOW_API_KEY',
      'VITE_ZHIPU_API_KEY',
      'VITE_DASHSCOPE_API_KEY',
      'VITE_OPENROUTER_API_KEY',
      'VITE_MODELSCOPE_API_KEY',
      'VITE_CUSTOM_API_KEY',
      'VITE_CUSTOM_API_BASE_URL',
      'VITE_CUSTOM_API_MODEL',
      'VITE_CUSTOM_API_PARAMS',
      'VITE_CUSTOM_API_HEADERS'
    ];

    // 扫描动态自定义模型环境变量
    // 使用统一的正则表达式模式和验证规则

    const dynamicEnvVars = Object.keys(process.env).filter(key => {
      const match = key.match(CUSTOM_API_PATTERN);
      if (!match) return false;

      const [, , suffix] = match;
      return suffix && suffix.length <= MAX_SUFFIX_LENGTH && SUFFIX_PATTERN.test(suffix);
    });

    const allEnvVars = [...staticEnvVars, ...dynamicEnvVars];

    let hasApiKeys = false;
    allEnvVars.forEach(envVar => {
      const value = process.env[envVar];
      if (value) {
        console.log(`[Main Process] Found ${envVar}: [CONFIGURED]`);
        hasApiKeys = true;
      } else {
        console.log(`[Main Process] Missing ${envVar}`);
      }
    });

    if (dynamicEnvVars.length > 0) {
      console.log(`[Main Process] Found ${dynamicEnvVars.length} dynamic custom model environment variables`);
    }
    
    if (!hasApiKeys) {
      console.warn('[Main Process] No API keys found in environment variables.');
      console.warn('[Main Process] Please set environment variables before starting the desktop app.');
      console.warn('[Main Process] Examples:');
      console.warn('[Main Process]   VITE_OPENAI_API_KEY=your_key_here npm start');
      console.warn('[Main Process]   VITE_CUSTOM_API_KEY_qwen3=your_qwen_key npm start');
      console.warn('[Main Process]   VITE_CUSTOM_API_KEY_claude=your_claude_key npm start');
    }
    
    console.log('[DESKTOP] Opening SQLite storage for desktop environment');

    // 使用标准用户数据目录，支持自动更新
    const userDataPath = app.getPath('userData');
    console.log('[DESKTOP] Using standard user data directory for auto-update compatibility:', userDataPath);
    // Do not expose services until the copy, verification and migration marker commit together.
    const openedStorage = await openDesktopStorage(userDataPath);
    storageProvider = openedStorage.provider;
    startupStage = 'services';
    console.log('[DESKTOP] Storage ready:', openedStorage.migration);
    const startupRepairReport = await runStorageStartupSafetyCheck(storageProvider);
    await writeStartupRepairReport(storageProvider, startupRepairReport);
    
    await initializePreferenceService(storageProvider);
    
    console.log('[DESKTOP] Creating model manager...');
    chatgptSubscription = new ChatGPTSubscription({
      store: new ChatGPTSessionStore(userDataPath, safeStorage),
      openBrowser: url => shell.openExternal(url),
      syncModels: async (ref, models) => {
        await modelManager.syncSubscriptionModels(ref, models);
        if (providerConnectionManager) {
          await providerConnectionManager.syncSubscriptionConnection(ref, models);
        }
      },
    });
    const textRegistry = new TextAdapterRegistry(chatgptSubscription);
    modelManager = createModelManager(storageProvider, textRegistry);
    
    console.log('[DESKTOP] Creating template language service...');
    templateLanguageService = createTemplateLanguageService(preferenceService);

    console.log('[DESKTOP] Initializing template language service...');
    await templateLanguageService.initialize();

    console.log('[DESKTOP] Creating template manager...');
    templateManager = createTemplateManager(storageProvider, templateLanguageService);
    
    console.log('[DESKTOP] Creating history manager...');
    historyManager = createHistoryManager(storageProvider, modelManager);
    
    console.log('[DESKTOP] Initializing model manager...');
    await modelManager.ensureInitialized();
    try {
      await chatgptSubscription.restore();
    } catch {
      console.warn('[Desktop] ChatGPT subscription could not be restored.');
    }
    // 图像模型管理器
    console.log('[DESKTOP] Creating image model manager...');
    imageAdapterRegistry = createImageAdapterRegistry();
    imageModelManager = createImageModelManager(storageProvider, imageAdapterRegistry);
    await imageModelManager.ensureInitialized();

    console.log('[DESKTOP] Creating provider connection manager...');
    providerConnectionManager = createProviderConnectionManager(storageProvider, {
      textRegistry,
      imageRegistry: imageAdapterRegistry,
    });
    await providerConnectionManager.ensureInitialized();
    videoService = createVideoService(preferenceService);
    
    // 在创建任何网络相关服务前，先根据系统代理设置 undici 全局分发器
    await setupGlobalProxyDispatcherFromSystem();
    networkSettingsStore = new NetworkSettingsStore(userDataPath);
    await networkSettingsStore.load();
    const undici = require('undici');
    modelNetwork = new ModelNetworkDispatcher({
      settings: networkSettingsStore.snapshot().active,
      fallbackDispatcher: undici.getGlobalDispatcher(),
      Agent: undici.Agent,
      ProxyAgent: undici.ProxyAgent,
      Socks5ProxyAgent: undici.Socks5ProxyAgent,
      resolveProxy: url => session.defaultSession.resolveProxy(url),
    });
    undici.setGlobalDispatcher(modelNetwork);

    console.log('[DESKTOP] Creating LLM service...');
    llmService = createLLMService(modelManager, textRegistry);

    console.log('[DESKTOP] Creating image understanding service...');
    imageUnderstandingService = createImageUnderstandingService({
      registry: textRegistry,
      imageInputConverter: convertImageInputWithElectronNativeImage,
    });

    console.log('[DESKTOP] Creating Prompt service...');
    promptService = createPromptService(
      modelManager,
      llmService,
      templateManager,
      historyManager,
      imageUnderstandingService,
    );
    console.log('[DESKTOP] Creating Image service...');
    imageService = createImageService(imageModelManager, imageAdapterRegistry, {
      imageInputConverter: convertImageInputWithElectronNativeImage,
    });
    connectionProbeService = createConnectionProbeService({
      llmService,
      imageService,
      videoService,
      textRegistry,
      imageRegistry: imageAdapterRegistry,
    });
    
    console.log('[DESKTOP] Creating Context repository...');
    contextRepo = createContextRepo(storageProvider);

    console.log('[DESKTOP] Creating Data manager...');
    dataManager = createDataManager(
      modelManager,
      templateManager,
      historyManager,
      preferenceService,
      contextRepo,
      imageModelManager,
      providerConnectionManager,
    );

    console.log('[DESKTOP] Creating Favorite manager...');
    favoriteManager = new FavoriteManager(storageProvider);
    
    console.log('[Main Process] Core services initialized successfully.');
    
    return true;
  } catch (error) {
    console.error('[Main Process] Failed to initialize core services:', error);
    console.error('[Main Process] Error details:', error.stack);
    try {
      let userDataPath = '';
      try {
        userDataPath = app.getPath('userData');
      } catch (_) {}
      await showStorageStartupErrorDialog({
        dialog,
        shell,
        error,
        locale: getCurrentUiLocale(),
        userDataPath,
        stage: startupStage,
        walUnsupportedReason: DESKTOP_STORAGE_WAL_UNSUPPORTED_REASON,
      });
    } catch (dialogError) {
      console.error('[Main Process] Failed to display startup error dialog:', dialogError);
    }
    return false;
  }
}

// --- IPC Response Helpers ---
// The renderer waits for this ordered event before releasing its per-stream listeners.
function endModelStream(sender, streamId, reply) {
  if (sender.isDestroyed()) return reply;
  sender.send(`stream-end-${streamId}`);
  return { ...reply, streamEnded: true };
}

function createSuccessResponse(data) {
  return { success: true, data };
}

function createErrorResponse(error) {
  console.error('[Main Process IPC Error]', error);
  // Always return a structured error payload so renderer can translate via `code + params`.
  // This is safe even for legacy callers because preload normalizes both string/object.
  return { success: false, error: normalizeIpcError(error) };
}

// Structured error payload for renderer-side i18n (code + params).
function normalizeIpcError(error) {
  const message = error instanceof Error ? error.message : String(error);

  const payload = { message };

  if (error && typeof error === 'object') {
    if (typeof error.code === 'string') {
      payload.code = error.code;
    }

    if (error.params && typeof error.params === 'object') {
      try {
        payload.params = safeSerialize(error.params);
      } catch (_) {
        // Best-effort only; omit params if serialization fails.
      }
    }
  }

  return payload;
}

function createStructuredErrorResponse(error) {
  // Backward-compat: keep the helper name used by newer handlers.
  return createErrorResponse(error)
}

// 创建详细的错误响应，确保100%信息保真
function createDetailedErrorResponse(error) {
  const timestamp = new Date().toISOString();
  let detailedMessage = `[${timestamp}] Error Details:\n\n`;

  // 详细序列化错误信息
  if (error instanceof Error) {
    detailedMessage += `Message: ${error.message}\n`;

    if (error.name && error.name !== 'Error') {
      detailedMessage += `Type: ${error.name}\n`;
    }

    if (error.code) {
      detailedMessage += `Code: ${error.code}\n`;
    }

    if (error.statusCode) {
      detailedMessage += `HTTP Status: ${error.statusCode}\n`;
    }

    if (error.url) {
      detailedMessage += `URL: ${error.url}\n`;
    }

    if (error.stack) {
      detailedMessage += `\nStack Trace:\n${error.stack}\n`;
    }

    // 捕获其他可能的属性
    const otherProps = {};
    for (const key in error) {
      if (!['message', 'name', 'code', 'statusCode', 'url', 'stack'].includes(key)) {
        try {
          otherProps[key] = error[key];
        } catch (e) {
          otherProps[key] = `[Cannot serialize: ${e.message}]`;
        }
      }
    }

    if (Object.keys(otherProps).length > 0) {
      detailedMessage += `\nAdditional Properties:\n${JSON.stringify(otherProps, null, 2)}\n`;
    }
  } else {
    // 非 Error 对象的处理
    detailedMessage += `Value: ${String(error)}\n`;
    detailedMessage += `Type: ${typeof error}\n`;
  }

  // 兜底：完整的 JSON 序列化
  try {
    const jsonError = JSON.stringify(error, Object.getOwnPropertyNames(error), 2);
    if (jsonError && jsonError !== '{}' && jsonError !== 'null') {
      detailedMessage += `\nComplete Object Dump:\n${jsonError}`;
    }
  } catch (jsonError) {
    detailedMessage += `\nJSON Serialization Failed: ${jsonError.message}`;
  }

  // 同时在控制台输出详细信息
  console.error('[Detailed Error Info]', detailedMessage);

  return { success: false, error: detailedMessage };
}

function formatFavoriteError(error) {
  if (!error || typeof error !== 'object') {
    return { message: String(error || 'Unknown error'), code: 'UNKNOWN_ERROR' };
  }

  const formatted = {
    message: error.message || 'Unknown error',
    code: error.code || 'UNKNOWN_ERROR',
    name: error.name || 'Error'
  };

  if (error.details) {
    formatted.details = error.details;
  }

  if (error.cause) {
    formatted.cause = {
      message: error.cause.message || String(error.cause),
      code: error.cause.code,
      name: error.cause.name
    };
  }

  return formatted;
}

function createFavoriteErrorResponse(error) {
  console.error('[Favorite IPC Error]', error);
  return { success: false, error: formatFavoriteError(error) };
}

// --- High-Level IPC Service Handlers ---
function withModelNetwork(callback, connectionTest = false) {
  return async (event, ...args) => {
    if (networkRestarting) return createErrorResponse(new Error('networkSettings.errors.restarting'));
    return modelNetwork.run(() => callback(event, ...args), {
      connectionTest,
      onConnectionTest: result => {
        if (!event.sender.isDestroyed()) event.sender.send('model-network-test', result);
      },
    });
  };
}

function getNetworkSettingsState() {
  return { ...networkSettingsStore.snapshot(), busy: modelNetwork.activeRequests > 0,
    lastConnection: modelNetwork.lastConnection };
}

function setupIPC() {
  console.log('[Main Process] Setting up high-level service IPC handlers...');
  setupPreferenceHandlers();
  setupRemoteStorageHandlers(ipcMain, {
    createSuccessResponse,
    createErrorResponse,
  });

  ipcMain.handle('network-settings-get', async () => createSuccessResponse(getNetworkSettingsState()));
  ipcMain.handle('network-settings-save', async (_event, settings) => {
    try {
      await networkSettingsStore.save(settings);
      return createSuccessResponse(getNetworkSettingsState());
    } catch (error) {
      return createErrorResponse(error);
    }
  });
  ipcMain.handle('network-settings-restart', async () => {
    if (modelNetwork.activeRequests > 0 || networkRestarting) {
      return createErrorResponse(new Error('networkSettings.errors.busy'));
    }
    networkRestarting = true;
    try {
      await storageProvider.flush();
      setTimeout(() => { app.relaunch(); app.quit(); }, 100);
      return createSuccessResponse(null);
    } catch (error) {
      networkRestarting = false;
      return createErrorResponse(error);
    }
  });
  
  // LLM Service handlers
  ipcMain.handle('chatgpt-subscription', withModelNetwork(async (event, action, newAccount) => {
    if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== event.sender.mainFrame) {
      return createErrorResponse(new Error('chatgptSubscription.authorizationFailed'));
    }
    try {
      let result;
      switch (action) {
        case 'status': result = await chatgptSubscription.status(); break;
        case 'connect': result = await chatgptSubscription.connect(newAccount === true); break;
        case 'cancel': chatgptSubscription.cancel(); break;
        case 'refresh': result = await chatgptSubscription.refresh(); break;
        case 'disconnect': result = await chatgptSubscription.disconnect(); break;
        case 'acknowledge': result = await chatgptSubscription.acknowledge(); break;
        case 'manageUsage': await shell.openExternal('https://chatgpt.com/settings/usage'); break;
        default: throw new Error('chatgptSubscription.authorizationFailed');
      }
      return createSuccessResponse(result);
    } catch (error) {
      const code = /^chatgptSubscription\.[A-Za-z]+$/.test(error?.message) ? error.message : 'chatgptSubscription.authorizationFailed';
      return createErrorResponse(Object.assign(new Error(code), { code }));
    }
  }));

  ipcMain.handle('llm-testConnection', withModelNetwork(async (event, provider, draft) => {
    try {
      await llmService.testConnection(provider, draft);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  }, true));

  ipcMain.handle('llm-sendMessage', withModelNetwork(async (event, messages, provider) => {
    try {
      const result = await llmService.sendMessage(messages, provider);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('llm-sendMessageStructured', withModelNetwork(async (event, messages, provider) => {
    try {
      const result = await llmService.sendMessageStructured(messages, provider);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('llm-sendVideoUnderstanding', withModelNetwork(async (_event, request, modelKey) => {
    try {
      return createSuccessResponse(await llmService.sendVideoUnderstanding(request, modelKey));
    } catch (error) {
      // A provider may include submitted media in the SDK error object.
      return { success: false, error: normalizeIpcError(error) };
    }
  }));

  ipcMain.handle('local-services-discover', async (_event, ports) => {
    try {
      return createSuccessResponse(await discoverDesktopLocalServices(ports));
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('local-services-fetch-models', async (_event, input) => {
    try {
      return createSuccessResponse(await fetchDesktopLocalServiceModels(input));
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('llm-fetchModelList', withModelNetwork(async (event, provider, customConfig) => {
    try {
      const result = await llmService.fetchModelList(provider, customConfig);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('image-understanding-understand', withModelNetwork(async (event, request) => {
    try {
      const result = await imageUnderstandingService.understand(safeSerialize(request));
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  // Streaming handler - more complex due to callbacks
  ipcMain.handle('llm-sendMessageStream', withModelNetwork(async (event, messages, provider, streamId, selection) => {
    const lease = streamRegistry.begin(event.sender, streamId);
    try {
      // 使用符合 StreamHandlers 接口的回调名称
      const callbacks = {
        signal: lease.signal,
        onToken: (token) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-content-${streamId}`, token);
          }
        },
        onReasoningToken: (thinking) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-thinking-${streamId}`, thinking);
          }
        },
        onComplete: (response) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-finish-${streamId}`, response !== undefined ? safeSerialize(response) : undefined);
          }
        },
        onError: (error) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-error-${streamId}`, error.message);
          }
        }
      };

      await llmService.sendMessageStream(messages, provider, callbacks, selection);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    } finally { lease.release(); }
  }));

  // Streaming handler with tools - supports tool-call events
  ipcMain.handle('llm-sendMessageStreamWithTools', withModelNetwork(async (event, messages, provider, tools, streamId) => {
    const lease = streamRegistry.begin(event.sender, streamId);
    try {
      const callbacks = {
        signal: lease.signal,
        onToken: (token) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-content-${streamId}`, token);
          }
        },
        onReasoningToken: (thinking) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-thinking-${streamId}`, thinking);
          }
        },
        onToolCall: (toolCall) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-tool-call-${streamId}`, toolCall);
          }
        },
        onComplete: (response) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-finish-${streamId}`, response !== undefined ? safeSerialize(response) : undefined);
          }
        },
        onError: (error) => {
          if (!event.sender.isDestroyed()) {
            event.sender.send(`stream-error-${streamId}`, error.message);
          }
        }
      };

      await llmService.sendMessageStreamWithTools(messages, provider, tools, callbacks);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    } finally { lease.release(); }
  }));

  // Prompt Service handlers
  ipcMain.handle('prompt-optimizePrompt', withModelNetwork(async (event, request) => {
    try {
      const result = await promptService.optimizePrompt(request);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('prompt-optimizeMessage', withModelNetwork(async (event, request) => {
    try {
      const result = await promptService.optimizeMessage(request);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('prompt-iteratePrompt', withModelNetwork(async (event, originalPrompt, lastOptimizedPrompt, iterateInput, modelKey, templateId, contextData) => {
    try {
      const result = await promptService.iteratePrompt(originalPrompt, lastOptimizedPrompt, iterateInput, modelKey, templateId, contextData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('prompt-testPrompt', withModelNetwork(async (event, systemPrompt, userPrompt, modelKey, inputImages) => {
    try {
      const result = await promptService.testPrompt(systemPrompt, userPrompt, modelKey, inputImages);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  }));

  ipcMain.handle('prompt-getHistory', async () => {
    try {
      const result = await historyManager.getHistory();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('prompt-getIterationChain', async (event, recordId) => {
    try {
      const result = await historyManager.getIterationChain(recordId);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('stream-cancel', (event, streamId) => streamRegistry.cancel(event.sender, streamId));

  // Helper for creating stream handlers that send data to the renderer process
  const createIpcStreamHandlers = (sender, streamId) => {
    const lease = streamRegistry.begin(sender, streamId);
    return {
    signal: lease.signal,
    onToken: (token) => {
      lease.signal.throwIfAborted();
      if (!sender.isDestroyed()) {
        sender.send(`stream-token-${streamId}`, token);
      }
    },
    onReasoningToken: (token) => {
      lease.signal.throwIfAborted();
      if (!sender.isDestroyed()) {
        sender.send(`stream-reasoning-token-${streamId}`, token);
      }
    },
    onToolCall: (toolCall) => {
      // 工具调用事件单独通道
      lease.signal.throwIfAborted();
      if (!sender.isDestroyed()) {
        sender.send(`stream-tool-call-${streamId}`, toolCall);
      }
    },
    onComplete: (response) => {
      lease.release();
      lease.signal.throwIfAborted();
      if (!sender.isDestroyed()) {
        sender.send(`stream-finish-${streamId}`, response !== undefined ? safeSerialize(response) : undefined);
      }
    },
    onError: (error) => {
      lease.release();
      if (!sender.isDestroyed()) {
        sender.send(`stream-error-${streamId}`, error.message);
      }
    },
  };
  };

  ipcMain.handle('prompt-optimizePromptStream', withModelNetwork(async (event, request, streamId) => {
    const streamHandlers = createIpcStreamHandlers(event.sender, streamId);
    try {
      await promptService.optimizePromptStream(request, streamHandlers);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      streamHandlers.onError(error);
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    }
  }));

  ipcMain.handle('prompt-optimizeMessageStream', withModelNetwork(async (event, request, streamId) => {
    const streamHandlers = createIpcStreamHandlers(event.sender, streamId);
    try {
      await promptService.optimizeMessageStream(request, streamHandlers);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      streamHandlers.onError(error);
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    }
  }));

  ipcMain.handle('prompt-iteratePromptStream', withModelNetwork(async (event, originalPrompt, lastOptimizedPrompt, iterateInput, modelKey, templateId, streamId, contextData) => {
    const streamHandlers = createIpcStreamHandlers(event.sender, streamId);
    try {
      await promptService.iteratePromptStream(originalPrompt, lastOptimizedPrompt, iterateInput, modelKey, streamHandlers, templateId, contextData);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      streamHandlers.onError(error);
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    }
  }));

  ipcMain.handle('prompt-testPromptStream', withModelNetwork(async (event, systemPrompt, userPrompt, modelKey, streamId, inputImages) => {
    const streamHandlers = createIpcStreamHandlers(event.sender, streamId);
    try {
      await promptService.testPromptStream(systemPrompt, userPrompt, modelKey, streamHandlers, inputImages);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      streamHandlers.onError(error);
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    }
  }));

  // 自定义会话测试（支持工具、变量、对话消息）
  ipcMain.handle('prompt-testCustomConversationStream', withModelNetwork(async (event, request, streamId) => {
    const streamHandlers = createIpcStreamHandlers(event.sender, streamId);
    try {
      await promptService.testCustomConversationStream(request, streamHandlers);
      return endModelStream(event.sender, streamId, createSuccessResponse(null));
    } catch (error) {
      streamHandlers.onError(error);
      return endModelStream(event.sender, streamId, createErrorResponse(error));
    }
  }));

  // Model Manager handlers
  ipcMain.handle('model-getModels', async (event) => {
    try {
      const result = await modelManager.getAllModels();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-addModel', async (event, model) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeModel = safeSerialize(model);
      // model应该包含key和config，需要分离
      const { key, ...config } = safeModel;
      await modelManager.addModel(key, config);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-updateModel', async (event, id, updates) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeUpdates = safeSerialize(updates);
      await modelManager.updateModel(id, safeUpdates);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-deleteModel', async (event, id) => {
    try {
      await modelManager.deleteModel(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-ensureInitialized', async () => {
    try {
      await modelManager.ensureInitialized();
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-isInitialized', async () => {
    try {
      const result = await modelManager.isInitialized();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-getAllModels', async () => {
    try {
      const result = await modelManager.getAllModels();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-getEnabledModels', async (event) => {
    try {
      const result = await modelManager.getEnabledModels();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Model Import/Export Data handlers (for bulk operations)
  ipcMain.handle('model-exportData', async (event) => {
    try {
      const result = await modelManager.exportData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // ===== Image Model handlers (Config-centric) =====
  ipcMain.handle('image-model-ensureInitialized', async () => {
    try { await imageModelManager.ensureInitialized(); return createSuccessResponse(null) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-isInitialized', async () => {
    try { const r = await imageModelManager.isInitialized(); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-getAllConfigs', async () => {
    try { const r = await imageModelManager.getAllConfigs(); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-getConfig', async (e, id) => {
    try { const r = await imageModelManager.getConfig(id); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-addConfig', async (e, config) => {
    try { const safeCfg = safeSerialize(config); await imageModelManager.addConfig(safeCfg); return createSuccessResponse(null) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-updateConfig', async (e, id, updates) => {
    try { const safe = safeSerialize(updates); await imageModelManager.updateConfig(id, safe); return createSuccessResponse(null) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-deleteConfig', async (e, id) => {
    try { await imageModelManager.deleteConfig(id); return createSuccessResponse(null) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-getEnabledConfigs', async () => {
    try { const r = await imageModelManager.getEnabledConfigs(); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-exportData', async () => {
    try { const r = await imageModelManager.exportData(); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-importData', async (e, data) => {
    try { const safe = safeSerialize(data); await imageModelManager.importData(safe); return createSuccessResponse(null) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-getDataType', async () => {
    try { const r = await imageModelManager.getDataType(); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })
  ipcMain.handle('image-model-validateData', async (e, data) => {
    try { const safe = safeSerialize(data); const r = await imageModelManager.validateData(safe); return createSuccessResponse(r) }
    catch (error) { return createErrorResponse(error) }
  })

  const activeVideoService = (typeof videoService !== 'undefined' && videoService) ? videoService : createVideoService(preferenceService);
  for (const method of ['model', 'listModels', 'getConfig', 'saveConfig', 'setEnabled', 'removeConfig', 'testConnection', 'testConnectionDraft', 'create', 'query', 'cancel']) {
    const handle = async (_event, ...args) => {
      try {
        return createSuccessResponse(await activeVideoService[method](...args));
      } catch (error) {
        return createStructuredErrorResponse(error);
      }
    };
    const isTest = method === 'testConnection' || method === 'testConnectionDraft';
    const usesNetwork = isTest || ['create', 'query', 'cancel'].includes(method);
    ipcMain.handle('video-' + method, usesNetwork ? withModelNetwork(handle, isTest) : handle);
  }

  // Provider Connection Manager & Draft Probe IPC handlers
  ipcMain.handle('provider-conn-ensureInitialized', async () => {
    try {
      await providerConnectionManager.ensureInitialized();
      return createSuccessResponse(null);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-isInitialized', async () => {
    try { return createSuccessResponse(await providerConnectionManager.isInitialized()); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-list', async () => {
    try { return createSuccessResponse(await providerConnectionManager.listConnections()); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-get', async (_e, id) => {
    try { return createSuccessResponse(await providerConnectionManager.getConnection(id)); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-save', async (_e, connection) => {
    try {
      const saved = await providerConnectionManager.saveConnection(safeSerialize(connection));
      return createSuccessResponse(saved);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-delete', async (_e, id) => {
    try {
      await providerConnectionManager.deleteConnection(id);
      return createSuccessResponse(null);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-setEnabled', async (_e, id, enabled) => {
    try {
      await providerConnectionManager.setConnectionEnabled(id, enabled);
      return createSuccessResponse(null);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-clone', async (_e, id, nextName) => {
    try {
      const cloned = await providerConnectionManager.cloneConnection(id, nextName);
      return createSuccessResponse(cloned);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-reconcile', async () => {
    try { return createSuccessResponse(await providerConnectionManager.reconcileFromLegacyStorage()); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-exportSnapshot', async () => {
    try { return createSuccessResponse(await providerConnectionManager.exportStoreSnapshot()); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-importSnapshot', async (_e, snapshot) => {
    try {
      await providerConnectionManager.importStoreSnapshot(safeSerialize(snapshot));
      if (storageProvider && typeof storageProvider.flush === 'function') {
        await storageProvider.flush();
      }
      return createSuccessResponse(null);
    } catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-validateData', async (_e, data) => {
    try { return createSuccessResponse(await providerConnectionManager.validateData(safeSerialize(data))); }
    catch (error) { return createStructuredErrorResponse(error); }
  });
  ipcMain.handle('provider-conn-testDraft', withModelNetwork(async (_e, draft) => {
    try { return createSuccessResponse(await connectionProbeService.testConnectionDraft(safeSerialize(draft))); }
    catch (error) { return createStructuredErrorResponse(error); }
  }, true));
  ipcMain.handle('provider-conn-testModalityDraft', withModelNetwork(async (_e, draft, modality, modelId) => {
    try { return createSuccessResponse(await connectionProbeService.testModalityDraft(safeSerialize(draft), modality, modelId)); }
    catch (error) { return createStructuredErrorResponse(error); }
  }, true));
  ipcMain.handle('video-downloadResult', (event, url) => {
    try {
      if (!mainWindow || event.sender !== mainWindow.webContents || !event.senderFrame ||
          event.senderFrame !== event.sender.mainFrame || typeof url !== 'string') throw new Error();
      const destination = new URL(url);
      if (destination.protocol !== 'https:' || destination.username || destination.password) throw new Error();
      event.sender.downloadURL(url);
      return createSuccessResponse(null);
    } catch {
      return createErrorResponse(new Error('Could not start video download'));
    }
  });
  const isPrivateReferenceHost = (hostname) => {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    if (!host || host === 'localhost' || host === '::1' || host === '0.0.0.0' || host.endsWith('.local')) return true;
    if (/^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)) return true;
    if (/^(?:fc|fd|fe80:)/i.test(host)) return true;
    return false;
  };
  const parseAllowedRemoteVideoUrl = (rawUrl) => {
    const parsed = new URL(rawUrl);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.username || parsed.password) {
      throw new Error('video.reverse.invalidUrl');
    }
    if (isPrivateReferenceHost(parsed.hostname)) {
      throw new Error('video.reverse.urlFetchFailed');
    }
    return parsed;
  };
  ipcMain.handle('video-fetchReference', withModelNetwork(async (event, url) => {
    const MAX_REMOTE_VIDEO_BYTES = 100 * 1024 * 1024;
    try {
      if (!mainWindow || event.sender !== mainWindow.webContents || !event.senderFrame ||
          event.senderFrame !== event.sender.mainFrame || typeof url !== 'string') {
        throw new Error('video.reverse.urlFetchFailed');
      }
      const destination = parseAllowedRemoteVideoUrl(url);
      const response = await fetch(destination.toString(), {
        signal: AbortSignal.timeout(45_000),
        redirect: 'follow',
      });
      if (response.url) parseAllowedRemoteVideoUrl(response.url);
      if (!response.ok) throw new Error('video.reverse.urlFetchFailed');
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (contentType.includes('text/html')) throw new Error('video.reverse.urlNotVideo');
      const declaredLength = Number(response.headers.get('content-length') || 0);
      if (Number.isFinite(declaredLength) && declaredLength > MAX_REMOTE_VIDEO_BYTES) {
        throw new Error('video.reverse.urlTooLarge');
      }
      const chunks = [];
      let totalBytes = 0;
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (!value) continue;
            totalBytes += value.byteLength;
            if (totalBytes > MAX_REMOTE_VIDEO_BYTES) {
              await reader.cancel().catch(() => {});
              throw new Error('video.reverse.urlTooLarge');
            }
            chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
          }
        } finally {
          reader.releaseLock();
        }
      } else {
        const buffer = Buffer.from(await response.arrayBuffer());
        totalBytes = buffer.byteLength;
        if (totalBytes > MAX_REMOTE_VIDEO_BYTES) throw new Error('video.reverse.urlTooLarge');
        if (totalBytes > 0) chunks.push(buffer);
      }
      if (totalBytes === 0) throw new Error('video.reverse.urlFetchFailed');
      const mimeType = contentType.split(';')[0].trim() || 'video/mp4';
      return createSuccessResponse({ bytes: new Uint8Array(Buffer.concat(chunks, totalBytes)), mimeType });
    } catch (error) {
      return createErrorResponse(error instanceof Error ? error : new Error('video.reverse.urlFetchFailed'));
    }
  }));

  // ===== Image Service handlers =====
  ipcMain.handle('image-generate', withModelNetwork(async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.generate(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }));

  // 显式模式：避免根据 inputImage 是否存在隐式推断
  ipcMain.handle('image-generateText2Image', withModelNetwork(async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.generateText2Image(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }));

  ipcMain.handle('image-generateImage2Image', withModelNetwork(async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.generateImage2Image(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }));

  ipcMain.handle('image-generateMultiImage', withModelNetwork(async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.generateMultiImage(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }));

  ipcMain.handle('image-validateRequest', async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.validateRequest(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  })

  ipcMain.handle('image-validateText2ImageRequest', async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.validateText2ImageRequest(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  })

  ipcMain.handle('image-validateImage2ImageRequest', async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.validateImage2ImageRequest(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  })

  ipcMain.handle('image-validateMultiImageRequest', async (e, request) => {
    try {
      const safeReq = safeSerialize(request)
      const res = await imageService.validateMultiImageRequest(safeReq)
      return createSuccessResponse(res)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  })

  // 新增：连接测试（在主进程执行，避免渲染端网络请求）
  ipcMain.handle('image-testConnection', withModelNetwork(async (e, config) => {
    try {
      const safeCfg = safeSerialize(config)
      // Reuse ImageService.testConnection to keep behavior consistent with Web:
      // - merges param overrides
      // - enforces base64-only input for image2image tests
      const result = await imageService.testConnection(safeCfg)
      return createSuccessResponse(result)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }, true));

  // 新增：动态模型拉取（在主进程执行）
  ipcMain.handle('image-getDynamicModels', withModelNetwork(async (e, providerId, connectionConfig) => {
    try {
      const safeConn = safeSerialize(connectionConfig)
      const models = await imageAdapterRegistry.getDynamicModels(providerId, safeConn)
      return createSuccessResponse(models)
    } catch (error) {
      return createStructuredErrorResponse(error)
    }
  }));

  ipcMain.handle('model-importData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      await modelManager.importData(safeData);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-getDataType', async (event) => {
    try {
      const result = await modelManager.getDataType();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('model-validateData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      const result = await modelManager.validateData(safeData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Template Manager handlers
  ipcMain.handle('template-getTemplates', async (event) => {
    try {
      const result = await templateManager.listTemplates();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-getTemplate', async (event, id) => {
    try {
      const result = await templateManager.getTemplate(id);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-createTemplate', async (event, template) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeTemplate = safeSerialize(template);
      await templateManager.saveTemplate(safeTemplate);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-updateTemplate', async (event, id, updates) => {
    try {
      // Get existing template and merge with updates
      const existingTemplate = await templateManager.getTemplate(id);
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeUpdates = safeSerialize(updates);
      const updatedTemplate = { ...existingTemplate, ...safeUpdates, id };
      await templateManager.saveTemplate(updatedTemplate);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-deleteTemplate', async (event, id) => {
    try {
      await templateManager.deleteTemplate(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-listTemplatesByType', async (event, type) => {
    try {
      const result = await templateManager.listTemplatesByType(type);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Template Import/Export handlers
  ipcMain.handle('template-exportTemplate', async (event, id) => {
    try {
      const result = await templateManager.exportTemplate(id);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-importTemplate', async (event, jsonString) => {
    try {
      await templateManager.importTemplate(jsonString);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Template Import/Export Data handlers (for bulk operations)
  ipcMain.handle('template-exportData', async (event) => {
    try {
      const result = await templateManager.exportData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-importData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      await templateManager.importData(safeData);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-getDataType', async (event) => {
    try {
      const result = await templateManager.getDataType();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-validateData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      const result = await templateManager.validateData(safeData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Template language handlers
  ipcMain.handle('template-changeBuiltinTemplateLanguage', async (event, language) => {
    try {
      await templateManager.changeBuiltinTemplateLanguage(language);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-getCurrentBuiltinTemplateLanguage', async (event) => {
    try {
      const result = await templateManager.getCurrentBuiltinTemplateLanguage();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-getSupportedBuiltinTemplateLanguages', async (event) => {
    try {
      const result = await templateManager.getSupportedBuiltinTemplateLanguages();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('template-getSupportedLanguages', async (event, template) => {
    try {
      const result = await templateManager.getSupportedLanguages(template);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // History Manager handlers
  ipcMain.handle('history-getHistory', async (event) => {
    try {
      const result = await historyManager.getRecords();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-addRecord', async (event, record) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeRecord = safeSerialize(record);
      const result = await historyManager.addRecord(safeRecord);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-deleteRecord', async (event, id) => {
    try {
      await historyManager.deleteRecord(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-clearHistory', async (event) => {
    try {
      await historyManager.clearHistory();
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // 添加缺失的历史记录链功能
  ipcMain.handle('history-getIterationChain', async (event, recordId) => {
    try {
      const result = await historyManager.getIterationChain(recordId);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-getAllChains', async (event) => {
    try {
      const result = await historyManager.getAllChains();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-getChain', async (event, chainId) => {
    try {
      const result = await historyManager.getChain(chainId);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-createNewChain', async (event, record) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeRecord = safeSerialize(record);
      const result = await historyManager.createNewChain(safeRecord);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-addIteration', async (event, params) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeParams = safeSerialize(params);
      const result = await historyManager.addIteration(safeParams);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-deleteChain', async (event, chainId) => {
    try {
      await historyManager.deleteChain(chainId);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // History Import/Export Data handlers (for bulk operations)
  ipcMain.handle('history-exportData', async (event) => {
    try {
      const result = await historyManager.exportData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-importData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      await historyManager.importData(safeData);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-getDataType', async (event) => {
    try {
      const result = await historyManager.getDataType();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('history-validateData', async (event, data) => {
    try {
      // 清理Vue响应式对象，防止IPC序列化错误
      const safeData = safeSerialize(data);
      const result = await historyManager.validateData(safeData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Context Repository handlers
  ipcMain.handle('context-list', async (event) => {
    try {
      const result = await contextRepo.list();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-getCurrentId', async (event) => {
    try {
      const result = await contextRepo.getCurrentId();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-setCurrentId', async (event, id) => {
    try {
      await contextRepo.setCurrentId(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-get', async (event, id) => {
    try {
      const result = await contextRepo.get(id);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-create', async (event, meta) => {
    try {
      const safeMeta = meta ? safeSerialize(meta) : undefined;
      const result = await contextRepo.create(safeMeta);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-duplicate', async (event, id, options) => {
    try {
      const safeOptions = options ? safeSerialize(options) : undefined;
      const result = await contextRepo.duplicate(id, safeOptions);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-rename', async (event, id, title) => {
    try {
      await contextRepo.rename(id, title);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-save', async (event, ctx) => {
    try {
      const safeCtx = safeSerialize(ctx);
      await contextRepo.save(safeCtx);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-update', async (event, id, patch) => {
    try {
      const safePatch = safeSerialize(patch);
      await contextRepo.update(id, safePatch);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-remove', async (event, id) => {
    try {
      await contextRepo.remove(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-exportAll', async (event) => {
    try {
      const result = await contextRepo.exportAll();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-importAll', async (event, bundle, mode) => {
    try {
      const safeBundle = safeSerialize(bundle);
      const result = await contextRepo.importAll(safeBundle, mode);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-exportData', async (event) => {
    try {
      const result = await contextRepo.exportData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-importData', async (event, data) => {
    try {
      const safeData = safeSerialize(data);
      await contextRepo.importData(safeData);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-getDataType', async (event) => {
    try {
      const result = await contextRepo.getDataType();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('context-validateData', async (event, data) => {
    try {
      const safeData = safeSerialize(data);
      const result = await contextRepo.validateData(safeData);
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Favorite Manager handlers
  ipcMain.handle('favorite-addFavorite', async (event, favorite) => {
    try {
      const safeFavorite = safeSerialize(favorite);
      const result = await favoriteManager.addFavorite(safeFavorite);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getFavorites', async (event, options) => {
    try {
      const safeOptions = safeSerialize(options);
      const result = await favoriteManager.getFavorites(safeOptions || undefined);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getFavorite', async (event, id) => {
    try {
      const result = await favoriteManager.getFavorite(id);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-updateFavorite', async (event, id, updates) => {
    try {
      const safeUpdates = safeSerialize(updates);
      await favoriteManager.updateFavorite(id, safeUpdates);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-setFavoritePromptAssetCurrentVersion', async (event, id, versionId) => {
    try {
      await favoriteManager.setFavoritePromptAssetCurrentVersion(id, versionId);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-deleteFavoritePromptAssetVersion', async (event, id, versionId) => {
    try {
      await favoriteManager.deleteFavoritePromptAssetVersion(id, versionId);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-deleteFavorite', async (event, id) => {
    try {
      await favoriteManager.deleteFavorite(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-deleteFavorites', async (event, ids) => {
    try {
      const safeIds = safeSerialize(ids);
      await favoriteManager.deleteFavorites(safeIds);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-incrementUseCount', async (event, id) => {
    try {
      await favoriteManager.incrementUseCount(id);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getCategories', async () => {
    try {
      const result = await favoriteManager.getCategories();
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-addCategory', async (event, category) => {
    try {
      const safeCategory = safeSerialize(category);
      const result = await favoriteManager.addCategory(safeCategory);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-updateCategory', async (event, id, updates) => {
    try {
      const safeUpdates = safeSerialize(updates);
      await favoriteManager.updateCategory(id, safeUpdates);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-deleteCategory', async (event, id) => {
    try {
      const result = await favoriteManager.deleteCategory(id);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getStats', async () => {
    try {
      const result = await favoriteManager.getStats();
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-searchFavorites', async (event, keyword, options) => {
    try {
      const safeOptions = safeSerialize(options);
      const result = await favoriteManager.searchFavorites(keyword, safeOptions || undefined);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-exportFavorites', async (event, ids) => {
    try {
      const safeIds = safeSerialize(ids);
      const result = await favoriteManager.exportFavorites(safeIds || undefined);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-importFavorites', async (event, data, options) => {
    try {
      const safeData = typeof data === 'string' ? data : safeSerialize(data);
      const safeOptions = safeSerialize(options);
      const result = await favoriteManager.importFavorites(safeData, safeOptions || undefined);
      await storageProvider.flush();
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-validateImportData', async (event, data, options) => {
    try {
      await favoriteManager.validateImportData(data, safeSerialize(options) || undefined);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getAllTags', async () => {
    try {
      const result = await favoriteManager.getAllTags();
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-addTag', async (event, tag) => {
    try {
      await favoriteManager.addTag(tag);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-renameTag', async (event, oldTag, newTag) => {
    try {
      const result = await favoriteManager.renameTag(oldTag, newTag);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-mergeTags', async (event, sourceTags, targetTag) => {
    try {
      const safeSourceTags = safeSerialize(sourceTags);
      const result = await favoriteManager.mergeTags(safeSourceTags, targetTag);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-deleteTag', async (event, tag) => {
    try {
      const result = await favoriteManager.deleteTag(tag);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-reorderCategories', async (event, categoryIds) => {
    try {
      const safeCategoryIds = safeSerialize(categoryIds);
      await favoriteManager.reorderCategories(safeCategoryIds);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-getCategoryUsage', async (event, categoryId) => {
    try {
      const result = await favoriteManager.getCategoryUsage(categoryId);
      return createSuccessResponse(result);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  ipcMain.handle('favorite-ensureDefaultCategories', async (event, defaultCategories) => {
    try {
      const safeCategories = safeSerialize(defaultCategories);
      await favoriteManager.ensureDefaultCategories(safeCategories);
      return createSuccessResponse(null);
    } catch (error) {
      return createFavoriteErrorResponse(error);
    }
  });

  // Data Manager handlers
  ipcMain.handle('data-exportAllData', async (event) => {
    try {
      const result = await dataManager.exportAllData();
      return createSuccessResponse(result);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('data-importAllData', async (event, dataString) => {
    try {
      await dataManager.importAllData(dataString);
      await storageProvider.flush();
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('data-validateImportData', async (event, dataString) => {
    try {
      await dataManager.validateImportData(dataString);
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // Desktop: storage helpers for Data Manager UI
  ipcMain.handle('data-getStorageInfo', async () => {
    try {
      const userDataPath = app.getPath('userData');
      const mainFilePath = path.join(userDataPath, DESKTOP_DATABASE_FILENAME);
      const legacyFilePath = path.join(userDataPath, 'prompt-optimizer-data.json');
      const backupFilePath = path.join(userDataPath, 'prompt-optimizer-data.json.backup');

      const statSafe = async (p) => {
        try {
          const s = await require('fs').promises.stat(p);
          return typeof s?.size === 'number' ? s.size : 0;
        } catch {
          return 0;
        }
      };

      const mainSizeBytes = await statSafe(mainFilePath) +
        await statSafe(`${mainFilePath}-wal`) + await statSafe(`${mainFilePath}-shm`);
      const backupSizeBytes = await statSafe(backupFilePath);
      const legacySizeBytes = await statSafe(legacyFilePath);

      return createSuccessResponse({
        userDataPath,
        mainFilePath,
        mainSizeBytes,
        backupFilePath,
        backupSizeBytes,
        legacyFilePath,
        legacySizeBytes,
        totalBytes: mainSizeBytes + backupSizeBytes + legacySizeBytes,
      });
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('data-openStorageDirectory', async () => {
    try {
      const userDataPath = app.getPath('userData');
      await shell.openPath(userDataPath);
      return createSuccessResponse(true);
    } catch (error) {
      return createErrorResponse(error);
    }
  });



  // 环境配置同步 - 主进程作为唯一配置源
  ipcMain.handle('config-getEnvironmentVariables', async (event) => {
    try {
      const entry = process.env.NODE_ENV === 'development' ? desktopDevUrl : pathToFileURL(webDistPath).href;
      const frame = event.senderFrame;
      if (event.sender !== mainWindow?.webContents || !frame || frame !== event.sender.mainFrame
          || frame.url.split(/[?#]/, 1)[0] !== entry) {
        throw new Error('Runtime configuration requires the desktop app window');
      }
      // 自动透传所有 VITE_* 变量并附加无前缀副本
      const viteEnv = Object.fromEntries(
        Object.entries(process.env)
          .filter(([k, v]) => k.startsWith('VITE_') && v !== undefined)
          .map(([k, v]) => [k, String(v)])
      );

      const noPrefixEnv = Object.fromEntries(
        Object.entries(viteEnv).map(([k, v]) => [k.replace(/^VITE_/, ''), v])
      );

      const allEnvVars = { ...viteEnv, ...noPrefixEnv };

      console.log('[Main Process] Environment variables requested by UI process');
      console.log(`[Main Process] Returning ${Object.keys(viteEnv).length} VITE_* variables (with no-prefix duplicates)`);

      return createSuccessResponse(allEnvVars);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // 外部链接处理器
  ipcMain.handle('shell-openExternal', async (event, url) => {
    try {
      console.log('[Main Process] Opening external URL:', url);
      // 安全性检查：仅允许 http/https 协议
      const urlObj = new URL(url);
      if (!['http:', 'https:'].includes(urlObj.protocol)) {
        throw new Error(`Unsupported protocol: ${urlObj.protocol}`);
      }
      await shell.openExternal(url);
      return createSuccessResponse(true);
    } catch (error) {
      console.error('[Main Process] Failed to open external URL:', error);
      return createErrorResponse(error);
    }
  });

  // 应用信息处理器
  ipcMain.handle('app-get-version', () => {
    try {
      const packageJson = require('./package.json');
      return createSuccessResponse(packageJson.version);
    } catch (error) {
      console.error('[Main Process] Failed to get app version:', error);
      return createErrorResponse(error);
    }
  });

  // UI locale sync (renderer -> main)
  // Used to localize Electron-only UI like context menus.
  ipcMain.handle('app-set-locale', (_event, locale) => {
    try {
      uiLocale = normalizeUiLocale(locale) || 'en-US';
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // UI theme sync (renderer -> main)
  // Keeps nativeTheme, window backgroundColor, and titleBarOverlay symbols aligned with app theme.
  ipcMain.handle('app-set-theme', (_event, payload) => {
    try {
      currentWindowThemeSync = resolveThemeSyncPayload(
        payload,
        Boolean(nativeTheme?.shouldUseDarkColors),
      );
      applyWindowChromeTheme({
        win: mainWindow,
        nativeTheme,
        platform: process.platform,
        themeSync: currentWindowThemeSync,
      });
      return createSuccessResponse(null);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // 日志相关处理器
  ipcMain.handle('logs-get-paths', () => {
    try {
      const paths = consoleLogger.getLogPaths();
      return createSuccessResponse(paths);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  ipcMain.handle('logs-open-directory', async () => {
    try {
      const { logDir } = consoleLogger.getLogPaths();
      await shell.openPath(logDir);
      return createSuccessResponse(true);
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // 自动更新相关处理器
  setupUpdateHandlers();

  console.log('[Main Process] High-level service IPC handlers ready.');
}

// This method is called when Electron has finished initialization.
const willQuitStorageCloser = createWillQuitStorageCloser({
  app,
  getStorage: () => storageProvider,
  onError: error => console.error('[DESKTOP] Failed to close storage:', error),
});

app.whenReady().then(async () => {
  const servicesInitialized = await initializeServices();
  if (!servicesInitialized) {
    console.error('[Main Process] Failed to start application due to service initialization failure.');
    willQuitStorageCloser.markClosed();
    if (storageProvider && typeof storageProvider.close === 'function') {
      try {
        await storageProvider.close();
      } catch (closeError) {
        console.error('[DESKTOP] Failed to close storage after startup failure:', closeError);
      }
    }
    app.exit(1);
    return;
  }

  // 必须先设置IPC监听器，再创建窗口
  // 以防止窗口中的代码在监听器准备好之前就发送IPC消息
  setupIPC();
  require('./config/desktop-resources').installDesktopResources(ipcMain, storageProvider);
  await createWindow();

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

// 进程信号处理器 - 最后的保障
process.on('SIGINT', () => {
  console.log('[DESKTOP] Received SIGINT, forcing exit...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('[DESKTOP] Received SIGTERM, forcing exit...');
  process.exit(0);
});

// 全局异常处理已在 console-logger 中设置

app.on('before-quit', shutdown.onQuit);
app.on('will-quit', () => { chatgptSubscription?.cancel(); chatgptSubscription?.invalidate(); });

// Quit when all windows are closed, except on macOS.
app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// Also runs for updater quits and macOS quits after the last window was closed.
app.on('will-quit', willQuitStorageCloser.onWillQuit);

// 忽略版本管理辅助函数（全局作用域）
const getIgnoredVersions = async () => {
  try {
    const ignoredVersions = await preferenceService.get(PREFERENCE_KEYS.IGNORED_VERSIONS, null);
    if (ignoredVersions && typeof ignoredVersions === 'object') {
      return ignoredVersions;
    }
    return { stable: null, prerelease: null };
  } catch (error) {
    console.warn('[Updater] Failed to read ignored versions, using defaults:', error);
    return { stable: null, prerelease: null };
  }
};

const isVersionIgnored = async (version) => {
  const ignoredVersions = await getIgnoredVersions();
  const versionType = version.includes('-') ? 'prerelease' : 'stable';

  // 检查对应类型的忽略版本
  if (versionType === 'stable' && ignoredVersions.stable === version) {
    return true;
  }
  if (versionType === 'prerelease' && ignoredVersions.prerelease === version) {
    return true;
  }

  return false;
};

// 自动更新处理器设置
async function setupUpdateHandlers() {
  console.log('[Main Process] Setting up auto-update handlers...');



  // 更新操作状态锁，防止并发调用
  let isCheckingForUpdate = false;
  let isDownloadingUpdate = false;
  let isInstallingUpdate = false;

  // 配置更新器基本设置
  autoUpdater.autoDownload = DEFAULT_CONFIG.autoDownload;
  autoUpdater.allowPrerelease = DEFAULT_CONFIG.allowPrerelease;
  autoUpdater.allowDowngrade = false; // 默认不允许降级，只在渠道切换时临时启用

  // Resolve the repository once so the feed, delivery policy, and Release URLs
  // cannot diverge when development repository overrides are enabled.
  const {
    packagedRepositoryInfo,
    repositoryInfo: resolvedRepositoryInfo,
    packagedRepositorySlug: defaultRepo,
    repositorySlug: currentRepo,
    shouldOverrideFeed,
  } = resolveUpdateRepositoryConfig();
  let repositoryInfo = resolvedRepositoryInfo;

  // 如果环境变量中的仓库与默认仓库不同，使用setFeedURL动态配置
  if (shouldOverrideFeed) {
    try {
      const { owner, repo } = repositoryInfo;

      const feedConfig = {
        provider: 'github',
        owner,
        repo,
        private: false // 只支持公开仓库
      };

      console.log('[Updater] Using custom repository configuration:', {
        owner,
        repo,
        private: false,
        source: 'environment variables'
      });

      autoUpdater.setFeedURL(feedConfig);
    } catch (configError) {
      console.error('[Updater] Failed to configure custom repository:', configError);
      console.log('[Updater] Falling back to default configuration');
      repositoryInfo = packagedRepositoryInfo;
    }
  } else {
    console.log('[Updater] Using default repository configuration:', defaultRepo || 'unknown');
  }

  // Main-process source of truth for how this effective repository can deliver updates.
  // macOS remains check-only until release artifacts are Developer ID signed.
  const updateDelivery = getUpdateDeliveryPolicy({ repositoryInfo });

  // 开发模式下的更新检查配置
  if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
    console.log('[Updater] Development mode detected');
    
    // 设置开发环境专用的日志器（官方推荐）
    const log = require('electron-log');
    autoUpdater.logger = log;
    autoUpdater.logger.transports.file.level = 'debug';
    autoUpdater.logger.transports.console.level = 'debug';
    
    // 为更新器创建专门的日志文件
    const userDataPath = app.getPath('userData');
    autoUpdater.logger.transports.file.resolvePathFn = () => 
      path.join(userDataPath, 'logs', 'auto-updater.log');
    
    // 强制启用开发模式更新检查
    autoUpdater.forceDevUpdateConfig = true;
    
    console.log('[Updater] Development mode configuration:');
    console.log('[Updater] - forceDevUpdateConfig: true');
    console.log('[Updater] - Looking for dev-app-update.yml in:', path.join(__dirname, 'dev-app-update.yml'));
    console.log('[Updater] - dev-app-update.yml exists:', require('fs').existsSync(path.join(__dirname, 'dev-app-update.yml')));
    
    console.log('[Updater] Development mode update testing enabled');
    console.log('[Updater] Auto-updater logs will be saved to:', path.join(userDataPath, 'logs', 'auto-updater.log'));
  }

  // 设置更新事件处理 - 仅在应用启动时设置一次
  autoUpdater.on('update-available', async (info) => {
    console.log('[Updater] Update available:', info);

    try {
      // 验证版本号格式
      if (!validateVersion(info.version)) {
        console.error('[Updater] Invalid version format:', info.version);
        return;
      }

      // 检查版本是否被忽略
      try {
        const isIgnored = await isVersionIgnored(info.version);
        if (isIgnored) {
          console.log('[Updater] Ignoring version:', info.version);
          return;
        }
      } catch (prefError) {
        console.warn('[Updater] Failed to check ignored versions, continuing with update check:', prefError);
        // 继续执行，不阻断更新流程
      }

      // 构建安全的GitHub Release页面链接
      let releaseUrl;
      try {
        releaseUrl = buildReleaseUrl(info.version, repositoryInfo);
      } catch (urlError) {
        console.error('[Updater] Failed to build release URL:', urlError);
        // 使用fallback URL或跳过URL
        releaseUrl = null;
      }

      // 发送更新可用通知到UI
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_EVENTS.UPDATE_AVAILABLE_INFO, {
          version: info.version,
          releaseDate: info.releaseDate,
          releaseNotes: info.releaseNotes,
          releaseUrl: releaseUrl
        });
      }
    } catch (error) {
      console.error('[Updater] Critical error in update-available handler:', error);
      // 即使出错也要通知用户有更新可用，但不包含详细信息
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send(IPC_EVENTS.UPDATE_AVAILABLE_INFO, {
          version: info.version || 'Unknown',
          releaseDate: info.releaseDate || null,
          releaseNotes: null,
          releaseUrl: null,
          error: 'Failed to process update information'
        });
      }
    }
  });

  autoUpdater.on('update-not-available', (info) => {
    console.log('[Updater] No update available:', info);
    // 注意：现在这个事件监听器主要用于日志记录
    // 实际的UI更新逻辑已经移到前端的请求-响应模式中
    // 这样避免了竞争条件和全局状态的问题
  });

  autoUpdater.on('error', (error) => {
    console.error('[Updater] Update error:', error);
    if (isUpdaterQuitting) {
      isUpdaterQuitting = false;
    }

    // 如果是 403 错误，提供基本的调试信息
    if (error.code === 'HTTP_ERROR_403' || (error.message && error.message.includes('403'))) {
      console.log('[Updater Debug] ===== 403 ERROR DEBUGGING =====');
      console.log('[Updater Debug] This is a 403 Forbidden error, likely repository access issue');

      console.log('[Updater Debug] Common 403 causes:');
      console.log('[Updater Debug] 1. Repository is private (not supported)');
      console.log('[Updater Debug] 2. Repository does not exist');
      console.log('[Updater Debug] 3. Network/firewall blocking GitHub API');
      console.log('[Updater Debug] 4. GitHub API rate limiting');

      console.log('[Updater Debug] Error details:', {
        code: error.code,
        message: error.message,
        stack: error.stack
      });
      console.log('[Updater Debug] =====================================');
    }

    // Operation handlers and download callbacks own their respective locks.
    // A global updater error must not unlock an unrelated in-flight operation.

    // 创建详细的错误信息
    const detailedErrorResponse = createDetailedErrorResponse(error);

    // 发送详细错误事件到UI
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_EVENTS.UPDATE_ERROR, {
        message: detailedErrorResponse.error,
        code: error.code || 'UNKNOWN_ERROR',
        timestamp: new Date().toISOString()
      });
    }
  });

  autoUpdater.on('download-progress', (progress) => {
    console.log('[Updater] Download progress:', progress);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send(IPC_EVENTS.UPDATE_DOWNLOAD_PROGRESS, progress);
    }
  });

  autoUpdater.on('update-downloaded', (info) => {
    console.log('[Updater] Update downloaded:', info);
    console.log('[Updater] ===== UPDATE READY FOR INSTALLATION =====');
    console.log('[Updater] Downloaded version:', info.version);
    console.log('[Updater] Release date:', info.releaseDate);
    console.log('[Updater] Next step: User needs to click "Install and Restart" to complete the update');
    console.log('[Updater] The application will automatically restart after installation');
    console.log('[Updater] =============================================');
    
    // 下载完成，重置下载状态
    isDownloadingUpdate = false;
    
    if (mainWindow && !mainWindow.isDestroyed()) {
      // 发送更详细的信息给前端，包含安装提示
      mainWindow.webContents.send(IPC_EVENTS.UPDATE_DOWNLOADED, {
        ...info,
        message: 'Update downloaded successfully. Click "Install and Restart" to complete the installation.',
        needsRestart: true,
        canInstallNow: true,
        installAction: 'Click the install button to restart and apply the update'
      });
    }
  });

  // 检查更新 - 直接返回完整结果，避免全局状态
  ipcMain.handle(IPC_EVENTS.UPDATE_CHECK, async () => {
    // 检查是否已有更新检查在进行中
    if (isCheckingForUpdate) {
      console.log('[Updater] Update check already in progress, ignoring request');
      return createSuccessResponse({
        message: 'Update check already in progress',
        inProgress: true
      });
    }

    // 设置检查状态锁
    isCheckingForUpdate = true;

    try {
      // 读取用户偏好设置，使用错误边界处理和明确的备用方案
      let allowPrerelease = DEFAULT_CONFIG.allowPrerelease;
      try {
        allowPrerelease = await preferenceService.get(PREFERENCE_KEYS.ALLOW_PRERELEASE, DEFAULT_CONFIG.allowPrerelease);
        console.log('[Updater] Successfully read prerelease preference:', allowPrerelease);
      } catch (prefError) {
        console.warn('[Updater] PreferenceService unavailable, using safe default (stable releases only):', prefError);
        allowPrerelease = false; // 明确的安全默认值

        // 可选：通知用户偏好设置不可用
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('preference-service-warning', {
            message: 'Settings temporarily unavailable, using default configuration',
            timestamp: new Date().toISOString()
          });
        }
      }

      console.log('[Updater] Checking for updates with settings:', { allowPrerelease });

      // 配置更新器
      autoUpdater.allowPrerelease = allowPrerelease;

      // 执行更新检查
      console.log('[Updater] Starting update check...');
      
      // 在实际调用 checkForUpdates 前检查配置
      console.log('[Updater Debug] ===== PRE-CHECK CONFIGURATION =====');
      console.log('[Updater Debug] autoUpdater.allowPrerelease:', autoUpdater.allowPrerelease);
      console.log('[Updater Debug] autoUpdater.autoDownload:', autoUpdater.autoDownload);
      console.log('[Updater Debug] ===============================================');
      
      const result = await autoUpdater.checkForUpdates();

      console.log('[DEBUG] ===== BACKEND UPDATE CHECK RESULT =====');
      console.log('[DEBUG] autoUpdater.checkForUpdates() returned:', result);
      console.log('[DEBUG] Result type:', typeof result);
      console.log('[DEBUG] Result is null:', result === null);
      console.log('[DEBUG] Result is undefined:', result === undefined);
      if (result) {
        console.log('[DEBUG] Result.updateInfo:', result.updateInfo);
        console.log('[DEBUG] Result.updateInfo type:', typeof result.updateInfo);
      }
      console.log('[DEBUG] ==========================================');

      // 构建完整的响应数据，包含所有必要信息
      const currentVersion = require('./package.json').version;
      let responseData = {
        checkResult: result,
        currentVersion: currentVersion,
        hasUpdate: false,
        remoteVersion: null,
        remoteReleaseUrl: null,
        message: 'Update check completed'
      };

      if (result && result.updateInfo) {
        const updateInfo = result.updateInfo;
        responseData.remoteVersion = updateInfo.version;
        responseData.hasUpdate = updateInfo.version !== currentVersion;

        // 构建发布页面URL
        try {
          responseData.remoteReleaseUrl = buildReleaseUrl(updateInfo.version, repositoryInfo);
        } catch (urlError) {
          console.warn('[Updater] Failed to build release URL:', urlError);
        }

        if (responseData.hasUpdate) {
          responseData.message = `New version ${updateInfo.version} is available`;
        } else {
          responseData.message = `You are already using the latest version (${updateInfo.version})`;
        }

        console.log('[Updater] Successfully retrieved update info:', {
          remoteVersion: updateInfo.version,
          hasUpdate: responseData.hasUpdate,
          releaseUrl: responseData.remoteReleaseUrl
        });
      } else {
        // 没有获取到远程版本信息，这可能是配置或网络问题
        console.log('[Updater] No update info received - checking possible causes...');

        // 生产环境或配置了开发环境但仍然没有获取到信息
        console.warn('[Updater] No update info received - this may indicate a configuration or network issue');
        console.warn('[Updater] Possible causes:');
        console.warn('  - app-update.yml missing or misconfigured');
        console.warn('  - Network connectivity issues');
        console.warn('  - GitHub repository access issues');
        console.warn('  - Invalid repository configuration');

        responseData.message = 'Unable to check for updates - configuration or network issue';
        responseData.checkResult = null;
      }

      return createSuccessResponse(responseData);
    } catch (error) {
      console.error('[Updater] Check update failed:', error);
      const detailedResponse = createDetailedErrorResponse(error);
      console.error('[DEBUG] Detailed error response being sent:', detailedResponse);
      return detailedResponse;
    } finally {
      // 无论成功还是失败，都要释放锁
      isCheckingForUpdate = false;
      console.log('[Updater] Update check completed, lock released');
    }
  });

  // 统一检查所有版本（解决并发冲突问题）
  ipcMain.handle(IPC_EVENTS.UPDATE_CHECK_ALL_VERSIONS, async () => {
    console.log('[Updater] Starting unified version check for all versions');
    const currentVersion = require('./package.json').version;
    
    // 检查是否已有更新检查在进行中
    if (isCheckingForUpdate) {
      console.log('[Updater] Update check already in progress, ignoring request');
      return createSuccessResponse({
        currentVersion,
        updateDelivery,
        stable: null,
        prerelease: null,
        message: 'Update check already in progress',
        inProgress: true
      });
    }

    // 设置检查状态锁
    isCheckingForUpdate = true;

    try {
      const results = {
        currentVersion,
        updateDelivery,
        stable: null,
        prerelease: null
      };

      // 辅助函数：处理单个版本检查结果
      const processResult = (result, versionType) => {
        if (!result || !result.updateInfo) {
          console.log(`[Updater] No ${versionType} update available`);
          return {
            hasUpdate: false,
            remoteVersion: null,
            remoteReleaseUrl: null,
            message: `No ${versionType} update available`,
            versionType,
            noVersionFound: true
          };
        }

        const updateInfo = result.updateInfo;
        const remoteVersion = updateInfo.version;

        // 预览版检查时，过滤掉正式版
        if (versionType === 'prerelease') {
          const isPrerelease = remoteVersion.includes('-');
          if (!isPrerelease) {
            return {
              hasUpdate: false,
              remoteVersion: null,
              remoteReleaseUrl: null,
              message: 'No newer prerelease available (latest release is stable)',
              versionType,
              noVersionFound: true,
              latestStableVersion: remoteVersion
            };
          }
        }

        // 简单但有效的版本比较：让前端处理复杂的语义化版本比较
        // 这里只需要确保返回远程版本信息，前端会进行准确的版本比较
        const hasUpdate = remoteVersion !== currentVersion;

        console.log(`[Updater] Version check for ${versionType}:`, {
          currentVersion,
          remoteVersion,
          hasUpdate: hasUpdate ? 'possible (will be verified by frontend)' : 'no'
        });
        let remoteReleaseUrl = null;

        // 构建发布页面URL
        try {
          remoteReleaseUrl = buildReleaseUrl(updateInfo.version, repositoryInfo);
        } catch (urlError) {
          console.warn(`[Updater] Failed to build ${versionType} release URL:`, urlError);
        }

        console.log(`[Updater] ${versionType} version check result:`, {
          remoteVersion,
          hasUpdate,
          releaseUrl: remoteReleaseUrl
        });

        return {
          hasUpdate,
          remoteVersion,
          remoteReleaseUrl,
          message: hasUpdate ?
            `New ${versionType} version ${remoteVersion} is available` :
            `You are already using the latest ${versionType} version`,
          versionType,
          releaseDate: updateInfo.releaseDate,
          releaseNotes: updateInfo.releaseNotes
        };
      };

      // 1. 检查正式版
      console.log('[Updater] Checking stable version...');
      autoUpdater.allowPrerelease = false;
      
      try {
        const stableResult = await autoUpdater.checkForUpdates();
        results.stable = processResult(stableResult, 'stable');
      } catch (error) {
        console.error('[Updater] Stable version check failed:', error);
        results.stable = {
          hasUpdate: false,
          remoteVersion: null,
          remoteReleaseUrl: null,
          message: `Stable version check failed: ${error.message}`,
          versionType: 'stable',
          error: error.message
        };
      }

      // 2. 延迟后检查预览版（避免状态冲突）
      console.log('[Updater] Waiting before checking prerelease version...');
      await new Promise(resolve => setTimeout(resolve, 1000));

      console.log('[Updater] Checking prerelease version...');
      autoUpdater.allowPrerelease = true;
      
      try {
        const prereleaseResult = await autoUpdater.checkForUpdates();
        results.prerelease = processResult(prereleaseResult, 'prerelease');
      } catch (error) {
        console.error('[Updater] Prerelease version check failed:', error);
        results.prerelease = {
          hasUpdate: false,
          remoteVersion: null,
          remoteReleaseUrl: null,
          message: `Prerelease version check failed: ${error.message}`,
          versionType: 'prerelease',
          error: error.message
        };
      }

      // 3. 恢复用户偏好设置
      try {
        const userPreference = await preferenceService.get(PREFERENCE_KEYS.ALLOW_PRERELEASE, DEFAULT_CONFIG.allowPrerelease);
        autoUpdater.allowPrerelease = userPreference;
        autoUpdater.allowDowngrade = false; // 总是恢复为 false
        console.log('[Updater] Restored user preference:', { allowPrerelease: userPreference, allowDowngrade: false });
      } catch (prefError) {
        console.warn('[Updater] Failed to restore user preference, using default:', prefError);
        autoUpdater.allowPrerelease = DEFAULT_CONFIG.allowPrerelease;
        autoUpdater.allowDowngrade = false; // 确保在错误情况下也恢复
      }

      console.log('[Updater] Unified version check completed:', {
        stable: results.stable?.hasUpdate ? results.stable.remoteVersion : 'no update',
        prerelease: results.prerelease?.hasUpdate ? results.prerelease.remoteVersion : 'no update'
      });

      return createSuccessResponse(results);
    } catch (error) {
      console.error('[Updater] Unified version check failed:', error);
      return createDetailedErrorResponse(error);
    } finally {
      // 无论成功还是失败，都要释放锁
      isCheckingForUpdate = false;
      console.log('[Updater] Unified version check completed, lock released');
    }
  });

  // Open only a main-process constructed URL for an updater release page.
  ipcMain.handle(IPC_EVENTS.UPDATE_OPEN_RELEASE_PAGE, async (event, version) => {
    try {
      const releaseUrl = version
        ? buildReleaseUrl(version, repositoryInfo)
        : updateDelivery.fallbackReleaseUrl;

      if (!releaseUrl) {
        const error = new Error('Release page URL is unavailable');
        error.code = 'UPDATER_RELEASE_URL_UNAVAILABLE';
        throw error;
      }

      await shell.openExternal(releaseUrl);
      return createSuccessResponse({ url: releaseUrl });
    } catch (error) {
      return createErrorResponse(error);
    }
  });

  // 开始下载更新
  ipcMain.handle(IPC_EVENTS.UPDATE_START_DOWNLOAD, async () => {
    if (isManualReleaseDelivery(updateDelivery)) {
      return createErrorResponse(
        createManualUpdateRequiredError('start-download', updateDelivery)
      );
    }

    // 检查是否已有下载在进行中
    if (isDownloadingUpdate) {
      console.log('[Updater] Download already in progress, ignoring request');
      return createSuccessResponse({
        message: 'Download already in progress',
        inProgress: true
      });
    }

    // 设置下载状态锁
    isDownloadingUpdate = true;

    try {
      console.log('[Updater] Starting update download...');
      await autoUpdater.downloadUpdate();
      return createSuccessResponse(null);
    } catch (error) {
      console.error('[Updater] Download failed:', error);
      isDownloadingUpdate = false; // 失败时重置状态
      return createDetailedErrorResponse(error);
    }
  });

  // 安装更新
  ipcMain.handle(IPC_EVENTS.UPDATE_INSTALL, async () => {
    if (isManualReleaseDelivery(updateDelivery)) {
      return createErrorResponse(
        createManualUpdateRequiredError('install', updateDelivery)
      );
    }

    // 检查是否已有安装在进行中
    if (isInstallingUpdate) {
      console.log('[Updater] Install already in progress, ignoring request');
      return createSuccessResponse({
        message: 'Install already in progress',
        inProgress: true
      });
    }

    // 设置安装状态锁
    isInstallingUpdate = true;

    try {
      console.log('[Updater] ===== STARTING UPDATE INSTALLATION =====');
      console.log('[Updater] User clicked "Install and Restart"');
      console.log('[Updater] The application will now close and restart with the new version');
      console.log('[Updater] If the application does not restart automatically, please launch it manually');
      console.log('[Updater] ==========================================');
      
      await saveBeforeExit(mainWindow);
      // The updater closes windows before before-quit. The checkpoint is complete.
      isUpdaterQuitting = true;
      console.log('[Updater] Set updater quit flag to skip data save');
      
      // 注意：quitAndInstall会立即退出应用，所以不会执行到finally
      // 这个方法会：
      // 1. 关闭当前应用
      // 2. 安装新版本
      // 3. 启动新版本的应用
      autoUpdater.quitAndInstall();
      
      // 这行代码通常不会执行到，因为 quitAndInstall() 会立即退出应用
      return createSuccessResponse({
        message: 'Installation started, application will restart'
      });
    } catch (error) {
      isUpdaterQuitting = false;
      console.error('[Updater] Install failed:', error);
      console.error('[Updater] ===== INSTALLATION ERROR =====');
      console.error('[Updater] Error details:', error.message);
      console.error('[Updater] This may indicate:');
      console.error('[Updater] 1. Update file was corrupted during download');
      console.error('[Updater] 2. Insufficient permissions to install');
      console.error('[Updater] 3. Antivirus software blocked the installation');
      console.error('[Updater] 4. The update file was not properly downloaded');
      console.error('[Updater] Please try downloading the update again');
      console.error('[Updater] ===============================');
      
      return createDetailedErrorResponse(error);
    } finally {
      // 确保锁总是被释放（虽然quitAndInstall成功时不会执行到这里）
      isInstallingUpdate = false;
    }
  });

  // 获取忽略版本状态
  ipcMain.handle(IPC_EVENTS.UPDATE_GET_IGNORED_VERSIONS, async () => {
    try {
      const ignoredVersions = await getIgnoredVersions();
      console.log('[Updater] Retrieved ignored versions:', ignoredVersions);
      return createSuccessResponse(ignoredVersions);
    } catch (error) {
      console.error('[Updater] Failed to get ignored versions:', error);
      return createDetailedErrorResponse(error);
    }
  });

  // 忽略版本
  ipcMain.handle(IPC_EVENTS.UPDATE_IGNORE_VERSION, async (event, version, versionType) => {
    try {
      // 验证版本号格式
      if (!validateVersion(version)) {
        throw new Error(`Invalid version format: ${version}`);
      }

      // 如果没有指定类型，根据版本号自动判断
      if (!versionType) {
        versionType = version.includes('-') ? 'prerelease' : 'stable';
      }

      console.log('[Updater] Ignoring version:', version, 'type:', versionType);

      // 获取当前忽略版本数据
      const ignoredVersions = await getIgnoredVersions();

      // 更新对应类型的忽略版本
      ignoredVersions[versionType] = version;

      // 保存更新后的数据
      await preferenceService.set(PREFERENCE_KEYS.IGNORED_VERSIONS, ignoredVersions);

      return createSuccessResponse(null);
    } catch (error) {
      console.error('[Updater] Failed to ignore version:', error);
      return createDetailedErrorResponse(error);
    }
  });

  // 取消忽略版本
  ipcMain.handle(IPC_EVENTS.UPDATE_UNIGNORE_VERSION, async (event, versionType) => {
    try {
      // 验证版本类型
      if (!['stable', 'prerelease'].includes(versionType)) {
        throw new Error(`Invalid version type: ${versionType}`);
      }

      console.log('[Updater] Unignoring version type:', versionType);

      // 获取当前忽略版本数据
      const ignoredVersions = await getIgnoredVersions();

      // 清除对应类型的忽略版本
      ignoredVersions[versionType] = null;

      // 保存更新后的数据
      await preferenceService.set(PREFERENCE_KEYS.IGNORED_VERSIONS, ignoredVersions);

      return createSuccessResponse(null);
    } catch (error) {
      console.error('[Updater] Failed to unignore version:', error);
      return createDetailedErrorResponse(error);
    }
  });

  // 下载特定版本（原子操作）
  ipcMain.handle(IPC_EVENTS.UPDATE_DOWNLOAD_SPECIFIC_VERSION, async (event, versionType) => {
    if (isManualReleaseDelivery(updateDelivery)) {
      return createErrorResponse(
        createManualUpdateRequiredError('download-specific-version', updateDelivery, {
          versionType,
        })
      );
    }

    try {
      console.log('[Updater] Starting atomic download for version type:', versionType);

      // 验证版本类型
      if (!['stable', 'prerelease'].includes(versionType)) {
        throw new Error(`Invalid version type: ${versionType}`);
      }

      // 防止并发下载 - 立即设置状态锁
      if (isDownloadingUpdate) {
        console.log('[Updater] Download already in progress');
        return createErrorResponse('Download already in progress');
      }

      // 立即设置下载状态，防止竞态条件
      isDownloadingUpdate = true;

      // 1. 保存当前配置（包括偏好设置和autoUpdater实例配置）
      const originalPreference = await preferenceService.get(PREFERENCE_KEYS.ALLOW_PRERELEASE, false);
      const originalAutoUpdaterConfig = {
        allowPrerelease: autoUpdater.allowPrerelease,
        allowDowngrade: autoUpdater.allowDowngrade
      };
      console.log('[Updater] Original preference:', originalPreference);
      console.log('[Updater] Original autoUpdater config:', originalAutoUpdaterConfig);

      try {
        // 2. 设置目标通道（同时修改偏好设置和autoUpdater实例）
        const targetPreference = versionType === 'prerelease';
        await preferenceService.set(PREFERENCE_KEYS.ALLOW_PRERELEASE, targetPreference);

        // 直接配置autoUpdater实例，确保本次操作使用正确配置
        autoUpdater.allowPrerelease = targetPreference;
        autoUpdater.allowDowngrade = true; // 允许降级，支持从预览版切换到正式版

        console.log('[Updater] Set preference to:', targetPreference);
        console.log('[Updater] Set autoUpdater config:', {
          allowPrerelease: autoUpdater.allowPrerelease,
          allowDowngrade: autoUpdater.allowDowngrade
        });

        // 3. 检查更新
        console.log('[Updater] Checking for updates...');
        const checkResult = await autoUpdater.checkForUpdates();

        if (!checkResult || !checkResult.updateInfo) {
          console.log('[Updater] No update available for', versionType);
          isDownloadingUpdate = false; // 重置状态
          return createSuccessResponse({
            hasUpdate: false,
            message: `No ${versionType} update available`,
            versionType,
            version: null,
            reason: 'no-update'
          });
        }

        // 检查版本是否被忽略
        const isIgnored = await isVersionIgnored(checkResult.updateInfo.version);
        if (isIgnored) {
          console.log('[Updater] Version is ignored:', checkResult.updateInfo.version);
          isDownloadingUpdate = false; // 重置状态
          return createSuccessResponse({
            hasUpdate: false,
            message: `Version ${checkResult.updateInfo.version} is ignored`,
            versionType,
            version: checkResult.updateInfo.version,
            reason: 'ignored'
          });
        }

        // 4. 立即开始下载
        console.log('[Updater] Starting download for version:', checkResult.updateInfo.version);
        // 注意：isDownloadingUpdate 已在函数开始时设置

        // 由于 autoDownload = false，必须手动调用 downloadUpdate()
        // 注意：不要 await downloadUpdate()，因为它会等到下载完成
        // 我们只需要启动下载，然后立即返回，避免超时问题
        try {
          // 启动下载（不等待完成）
          autoUpdater.downloadUpdate().catch(downloadError => {
            console.error('[Updater] Download failed:', downloadError);
            isDownloadingUpdate = false;
            // 发送错误事件到前端
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.send(IPC_EVENTS.UPDATE_ERROR, {
                message: downloadError.message || 'Download failed',
                error: downloadError,
                timestamp: new Date().toISOString()
              });
            }
          });
          console.log('[Updater] Download started successfully');

          // 立即发送下载开始事件到前端，确保UI状态同步
          if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send(IPC_EVENTS.UPDATE_DOWNLOAD_STARTED, {
              versionType,
              version: checkResult.updateInfo.version,
              timestamp: new Date().toISOString()
            });
          }
        } catch (downloadError) {
          console.error('[Updater] Failed to start download:', downloadError);
          isDownloadingUpdate = false;
          throw downloadError;
        }

        return createSuccessResponse({
          hasUpdate: true,
          updateInfo: checkResult.updateInfo,
          versionType,
          message: `Started downloading ${versionType} version ${checkResult.updateInfo.version}`
        });

      } finally {
        // 5. 确保恢复原始配置（偏好设置和autoUpdater实例）
        try {
          // 恢复偏好设置
          await preferenceService.set(PREFERENCE_KEYS.ALLOW_PRERELEASE, originalPreference);
          console.log('[Updater] Restored preference to:', originalPreference);

          // 恢复autoUpdater实例配置
          autoUpdater.allowPrerelease = originalAutoUpdaterConfig.allowPrerelease;
          autoUpdater.allowDowngrade = originalAutoUpdaterConfig.allowDowngrade;
          console.log('[Updater] Restored autoUpdater config to:', originalAutoUpdaterConfig);
        } catch (restoreError) {
          console.error('[Updater] Failed to restore configuration:', restoreError);
        }
      }

    } catch (error) {
      console.error('[Updater] Atomic download failed:', error);
      // 确保下载状态被重置
      if (isDownloadingUpdate) {
        isDownloadingUpdate = false;
      }
      return createDetailedErrorResponse(error);
    }
  });

  console.log('[Main Process] Auto-update handlers ready.');
}
