const ACTION_TARGET_KEY = 'promptOptimizer:actionDefaultTarget';
const PENDING_ACTION_KEY = 'promptOptimizer:pendingAction';

const MENU_SELECTION_ROOT = 'po-selection-root';
const MENU_OPTIMIZE_SELECTION = 'po-optimize-selection';
const MENU_SAVE_FAVORITE = 'po-save-favorite';
const MENU_OPEN_SIDEPANEL = 'po-open-sidepanel';
const MENU_OPEN_FULL_TAB = 'po-open-full-tab';

function getMessage(key, fallback) {
  try {
    return chrome.i18n?.getMessage?.(key) || fallback;
  } catch {
    return fallback;
  }
}

function createActionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `action-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function applyPanelBehavior(target) {
  const openPanelOnActionClick = target !== 'tab';
  if (!chrome.sidePanel?.setPanelBehavior) return;
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick }).catch((err) => {
    console.warn('[PromptOptimizer] Failed to set side panel behavior:', err);
  });
}

function syncPanelBehavior() {
  if (!chrome.storage?.local) {
    applyPanelBehavior('sidepanel');
    return;
  }
  chrome.storage.local.get(ACTION_TARGET_KEY, (result) => {
    const target = result?.[ACTION_TARGET_KEY] === 'tab' ? 'tab' : 'sidepanel';
    applyPanelBehavior(target);
  });
}

function setupContextMenus() {
  if (!chrome.contextMenus) return;
  chrome.contextMenus.removeAll(() => {
    const createMenu = (properties) => {
      chrome.contextMenus.create(properties, () => {
        if (chrome.runtime.lastError) {
          console.warn('[PromptOptimizer] Context menu creation warning:', chrome.runtime.lastError.message);
        }
      });
    };

    createMenu({
      id: MENU_SELECTION_ROOT,
      title: getMessage('extName', 'Prompt Optimizer'),
      contexts: ['selection'],
    });
    createMenu({
      id: MENU_OPTIMIZE_SELECTION,
      parentId: MENU_SELECTION_ROOT,
      title: getMessage('menuOptimizeSelection', 'Optimize selected text'),
      contexts: ['selection'],
    });
    createMenu({
      id: MENU_SAVE_FAVORITE,
      parentId: MENU_SELECTION_ROOT,
      title: getMessage('menuSaveFavorite', 'Save to prompt library'),
      contexts: ['selection'],
    });
    createMenu({
      id: MENU_OPEN_SIDEPANEL,
      title: getMessage('menuOpenSidePanel', 'Open in Side Panel'),
      contexts: ['action'],
    });
    createMenu({
      id: MENU_OPEN_FULL_TAB,
      title: getMessage('menuOpenFullTab', 'Open in full tab'),
      contexts: ['action'],
    });
  });
}

function openFullTab() {
  const url = chrome.runtime.getURL('index.html');
  chrome.tabs.create({ url });
}

function openSidePanelSync(tab) {
  if (chrome.sidePanel?.open && typeof tab?.windowId === 'number') {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch((err) => {
      console.warn('[PromptOptimizer] Failed to open side panel; falling back to tab:', err);
      openFullTab();
    });
    return;
  }
  openFullTab();
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
  syncPanelBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  syncPanelBehavior();
});

chrome.storage?.onChanged?.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[ACTION_TARGET_KEY]) return;
  applyPanelBehavior(changes[ACTION_TARGET_KEY].newValue);
});

chrome.action.onClicked.addListener(() => {
  openFullTab();
});

chrome.contextMenus?.onClicked?.addListener((info, tab) => {
  if (info.menuItemId === MENU_OPEN_FULL_TAB) {
    openFullTab();
    return;
  }

  if (info.menuItemId === MENU_OPEN_SIDEPANEL) {
    openSidePanelSync(tab);
    return;
  }

  if (info.menuItemId === MENU_OPTIMIZE_SELECTION || info.menuItemId === MENU_SAVE_FAVORITE) {
    // Call sidePanel.open synchronously inside the user-gesture callback before any async storage writes.
    openSidePanelSync(tab);
    const text = typeof info.selectionText === 'string' ? info.selectionText.trim() : '';
    if (!text || !chrome.storage?.session) return;
    const payload = {
      id: createActionId(),
      type: info.menuItemId === MENU_SAVE_FAVORITE ? 'save-favorite' : 'optimize',
      text,
      createdAt: Date.now(),
    };
    chrome.storage.session.set({ [PENDING_ACTION_KEY]: payload }).catch((err) => {
      console.warn('[PromptOptimizer] Failed to store pending selection action:', err);
    });
  }
});

// Keep panel behavior synchronized on initial service-worker boot as well.
syncPanelBehavior();
