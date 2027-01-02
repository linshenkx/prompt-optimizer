import { chromium, expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const test = base.extend<{ extensionContext: BrowserContext; extensionId: string }>({
  extensionContext: async ({}, use, info) => {
    const extension = resolve('packages/extension/dist')
    const context = await chromium.launchPersistentContext(info.outputPath('profile'), {
      channel: 'chromium',
      headless: true,
      timeout: 15000,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    })
    try {
      await use(context)
    } finally {
      await context.close()
    }
  },
  extensionId: async ({ extensionContext: context }, use) => {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 })
    await use(new URL(worker.url()).host)
  },
})

async function openExtensionSurface(context: BrowserContext, extensionId: string, path: string, viewport?: { width: number; height: number }): Promise<Page> {
  const page = await context.newPage()
  if (viewport) await page.setViewportSize(viewport)
  page.setDefaultTimeout(10000)
  await page.goto(`chrome-extension://${extensionId}/${path}`, { timeout: 15000 })
  return page
}

test('declares zero-warning sidePanel/contextMenus/storage permissions without host permissions', () => {
  const manifest = JSON.parse(readFileSync(resolve('packages/extension/dist/manifest.json'), 'utf8'))
  expect(manifest.permissions).toEqual(['sidePanel', 'contextMenus', 'storage'])
  expect(manifest.host_permissions).toBeUndefined()
  expect(manifest.side_panel?.default_path).toBe('index.html?surface=sidepanel')
  expect(Number(manifest.minimum_chrome_version)).toBeGreaterThanOrEqual(116)
})

test('supports desktop sidepanel shell, onboarding banner, 4 text modes, and non-destructive selection handoff', async ({ extensionContext: context, extensionId }) => {
  const page = await openExtensionSurface(context, extensionId, 'index.html?surface=sidepanel', { width: 380, height: 760 })
  await expect(page.getByTestId('sp-shell')).toBeVisible()
  await expect(page.getByTestId('sp-tab-optimize')).toBeVisible()
  await expect(page.getByTestId('sp-tab-favorites')).toBeVisible()
  await expect(page.getByTestId('sp-open-full-tab')).toBeVisible()
  await expect(page.getByTestId('sp-mode-user')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('sp-mode-system')).toBeVisible()
  await expect(page.getByTestId('sp-mode-text2image')).toBeVisible()
  await expect(page.getByTestId('sp-mode-video')).toBeVisible()

  // First-open onboarding banner appears once and lets returning users switch default back to Full Tab.
  await expect(page.getByTestId('sp-onboarding-banner')).toBeVisible()
  await expect(page.getByTestId('sp-onboarding-open-full')).toBeVisible()
  await page.getByTestId('sp-onboarding-switch-tab').click()
  await expect(page.getByTestId('sp-onboarding-banner')).toHaveCount(0)

  const storedAfterOnboarding = await page.evaluate(async () => {
    return (await chrome.storage.local.get([
      'promptOptimizer:actionDefaultTarget',
      'promptOptimizer:sidepanelOnboardingDismissed',
    ])) as Record<string, unknown>
  })
  expect(storedAfterOnboarding['promptOptimizer:actionDefaultTarget']).toBe('tab')
  expect(storedAfterOnboarding['promptOptimizer:sidepanelOnboardingDismissed']).toBe(true)

  // Settings popover reflects synced preference and can switch back to sidepanel.
  await page.getByTestId('sp-settings-trigger').click()
  await expect(page.getByTestId('extension-default-open-tab')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('extension-default-open-sidepanel').click()
  await expect(page.getByTestId('extension-default-open-sidepanel')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('sp-settings-trigger').click()
  // Banner stays dismissed even after switching back to sidepanel.
  await expect(page.getByTestId('sp-onboarding-banner')).toHaveCount(0)

  // Verify switching across text2image and video modes keeps separate drafts.
  const promptInput = page.locator('[data-testid="sp-prompt-input"] textarea')
  await page.getByTestId('sp-mode-text2image').click()
  await expect(page.getByTestId('sp-mode-text2image')).toHaveAttribute('aria-pressed', 'true')
  await promptInput.fill('Cyberpunk alley in rain, 35mm film grain')

  await page.getByTestId('sp-mode-video').click()
  await expect(page.getByTestId('sp-mode-video')).toHaveAttribute('aria-pressed', 'true')
  await expect(promptInput).toHaveValue('')
  await promptInput.fill('Slow dolly-in over misty pine forest at dawn')

  await page.getByTestId('sp-mode-text2image').click()
  await expect(promptInput).toHaveValue('Cyberpunk alley in rain, 35mm film grain')

  // 1. Right-click optimize explicitly enters User Prompt mode and fills empty input directly.
  await page.evaluate(async () => {
    await chrome.storage.session.set({
      'promptOptimizer:pendingAction': {
        id: 'sel-empty-1',
        type: 'optimize',
        text: 'Initial selected prompt',
        createdAt: Date.now(),
      },
    })
  })
  await expect(page.getByTestId('sp-mode-user')).toHaveAttribute('aria-pressed', 'true')
  await expect(promptInput).toHaveValue('Initial selected prompt')
  await expect(page.getByTestId('pending-selection-banner')).toHaveCount(0)

  // 2. Non-empty workspace shows Replace / Append / Dismiss banner instead of overwriting.
  await page.evaluate(async () => {
    await chrome.storage.session.set({
      'promptOptimizer:pendingAction': {
        id: 'sel-append-2',
        type: 'optimize',
        text: 'Second snippet',
        createdAt: Date.now(),
      },
    })
  })
  await expect(page.getByTestId('pending-selection-banner')).toBeVisible()
  await page.getByTestId('pending-selection-append').click()
  await expect(promptInput).toHaveValue('Initial selected prompt\n\nSecond snippet')
  await expect(page.getByTestId('pending-selection-banner')).toHaveCount(0)

  // 2b. Non-empty workspace Replace overwrites with new selection.
  await page.evaluate(async () => {
    await chrome.storage.session.set({
      'promptOptimizer:pendingAction': {
        id: 'sel-replace-2b',
        type: 'optimize',
        text: 'Fresh replaced prompt',
        createdAt: Date.now(),
      },
    })
  })
  await expect(page.getByTestId('pending-selection-banner')).toBeVisible()
  await page.getByTestId('pending-selection-replace').click()
  await expect(promptInput).toHaveValue('Fresh replaced prompt')
  await expect(page.getByTestId('pending-selection-banner')).toHaveCount(0)

  // 3. Save-favorite selection switches to Favorites tab and opens in-panel create form with 4 mode options.
  await page.evaluate(async () => {
    await chrome.storage.session.set({
      'promptOptimizer:pendingAction': {
        id: 'sel-fav-3',
        type: 'save-favorite',
        text: 'Write a {{style}} summary about {{topic}}.',
        createdAt: Date.now(),
      },
    })
  })
  await expect(page.getByTestId('sp-tab-favorites')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('sp-fav-create-form')).toBeVisible()
  await expect(page.getByTestId('sp-fav-form-mode-text2image')).toBeVisible()
  await expect(page.getByTestId('sp-fav-form-mode-video')).toBeVisible()
  await expect(page.getByTestId('sp-fav-form-title').locator('input')).toHaveValue('Write a {{style}} summary abo…')
  await expect(page.getByTestId('sp-fav-form-content').locator('textarea')).toHaveValue('Write a {{style}} summary about {{topic}}.')
})

test('exposes in-panel favorite detail, inline variable fill, 1-click list copy, and mode-aware send-to-optimize', async ({ extensionContext: context, extensionId }) => {
  const page = await openExtensionSurface(context, extensionId, 'index.html?surface=sidepanel', { width: 380, height: 760 })
  await expect(page.getByTestId('sp-shell')).toBeVisible()
  await page.getByTestId('sp-tab-favorites').click()
  await expect(page.getByTestId('sp-favorites-view')).toBeVisible()

  await page.getByTestId('sp-fav-add').click()
  await page.getByTestId('sp-fav-form-mode-text2image').click()
  await page.getByTestId('sp-fav-form-title').locator('input').fill('Image Variable Template')
  await page.getByTestId('sp-fav-form-content').locator('textarea').fill('Poster of {{topic}} in {{tone}} lighting.')
  await page.getByTestId('sp-fav-form-save').click()

  // Lands directly in in-panel detail view with variable quick-copy card.
  await expect(page.getByTestId('sp-fav-detail')).toBeVisible()
  await expect(page.getByTestId('sp-fav-detail-copy')).toBeVisible()
  await expect(page.getByTestId('favorite-variable-quick-copy')).toBeVisible()

  await page.getByTestId('favorite-variable-input-topic').locator('input').fill('WebAssembly')
  await page.getByTestId('favorite-variable-input-tone').locator('input').fill('neon')
  await page.evaluate(() => {
    ;(window as unknown as { __copiedText?: string }).__copiedText = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          ;(window as unknown as { __copiedText?: string }).__copiedText = text
        },
      },
    })
  })
  await page.getByTestId('favorite-variable-copy-filled').click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __copiedText?: string }).__copiedText)).toBe('Poster of WebAssembly in neon lighting.')

  // Send image favorite to optimize -> automatically switches Optimize view into text2image mode.
  await page.getByTestId('sp-fav-send-optimize').click()
  await expect(page.getByTestId('sp-tab-optimize')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('sp-mode-text2image')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('[data-testid="sp-prompt-input"] textarea')).toHaveValue('Poster of {{topic}} in {{tone}} lighting.')

  // Return to favorites list and verify direct 1-click copy icon on card.
  await page.getByTestId('sp-tab-favorites').click()
  await page.getByTestId('sp-fav-back').click()
  await expect(page.getByTestId('sp-fav-card-copy').first()).toBeVisible()
  await page.getByTestId('sp-fav-card-copy').first().click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { __copiedText?: string }).__copiedText)).toBe('Poster of {{topic}} in {{tone}} lighting.')
})

test('syncs clean windows and offers reload recovery on dirty dual-window conflict', async ({ extensionContext: context, extensionId }) => {
  const sidePanel = await openExtensionSurface(context, extensionId, 'index.html?surface=sidepanel', { width: 380, height: 760 })
  const fullTab = await openExtensionSurface(context, extensionId, 'index.html#/basic/user', { width: 1280, height: 800 })

  const sideInput = sidePanel.locator('[data-testid="sp-prompt-input"] textarea')
  const fullInput = fullTab.locator('[data-testid="basic-user-input"] textarea')
  await expect(sideInput).toBeVisible()
  await expect(fullInput).toBeVisible()

  // Wait for both surfaces to finish initial session hydration before editing so
  // restoreAllSessions cannot race with the first edit/flush on slower CI runners.
  for (const surface of [sidePanel, fullTab]) {
    await expect.poll(() => surface.evaluate(() => {
      const app = (document.querySelector('#app') as any)?.__vue_app__
      const manager = app?.config?.globalProperties?.$pinia?._s?.get('sessionManager')
      return Boolean(manager?.hasRestoredAllSessions)
    })).toBe(true)
  }

  // Edit in full tab and flush -> clean sidepanel auto-syncs via BroadcastChannel.
  await fullInput.fill('Synced from full tab')
  const flushedFirst = await fullTab.evaluate(async () => {
    const app = (document.querySelector('#app') as any).__vue_app__
    const manager = app.config.globalProperties.$pinia._s.get('sessionManager')
    return await manager.flushSubModeSession('basic-user')
  })
  expect(flushedFirst).toBe(true)
  await expect(sideInput).toHaveValue('Synced from full tab')

  // Dirty sidepanel + new save from full tab -> conflict banner with reload action.
  await sideInput.fill('Sidepanel local draft')
  await fullInput.fill('Newer full tab version')
  await fullTab.evaluate(async () => {
    const app = (document.querySelector('#app') as any).__vue_app__
    const manager = app.config.globalProperties.$pinia._s.get('sessionManager')
    await manager.flushSubModeSession('basic-user')
  })

  await expect(sidePanel.getByTestId('workspace-save-warning')).toBeVisible()
  await expect(sidePanel.getByTestId('workspace-conflict-copy')).toBeVisible()
  await expect(sidePanel.getByTestId('workspace-conflict-reload')).toBeVisible()
  await expect(sideInput).toHaveValue('Sidepanel local draft')

  await sidePanel.getByTestId('workspace-conflict-reload').click()
  await expect(sideInput).toHaveValue('Newer full tab version')
  await expect(sidePanel.getByTestId('workspace-save-warning')).toHaveCount(0)

  // Live model sync: enabling a model in storage + broadcasting models-updated immediately reveals selector in open sidepanel.
  await expect(sidePanel.getByTestId('sp-no-model-strip')).toBeVisible()
  await fullTab.evaluate(async () => {
    const req = indexedDB.open('PromptOptimizerDB')
    await new Promise<void>((resolve, reject) => {
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result
        const tx = db.transaction(['storage'], 'readwrite')
        const store = tx.objectStore('storage')
        const getReq = store.get('models')
        getReq.onsuccess = () => {
          const raw = getReq.result?.value
          const models = raw ? JSON.parse(raw) : {}
          models['e2e-live-model'] = {
            id: 'e2e-live-model',
            name: 'E2E Live Model',
            enabled: true,
            providerMeta: {
              id: 'openai',
              name: 'OpenAI',
              description: 'OpenAI',
              requiresApiKey: true,
              defaultBaseURL: 'https://api.openai.com/v1',
              supportsModelsEndpoint: false,
              connectionSchema: { required: ['apiKey'], optional: ['baseURL'], fieldTypes: { apiKey: 'string', baseURL: 'string' } },
            },
            modelMeta: {
              id: 'gpt-4o-mini',
              name: 'gpt-4o-mini',
              description: 'test',
              providerId: 'openai',
              capabilities: { supportsTools: true, supportsReasoning: false, maxContextLength: 128000 },
            },
            connectionConfig: { apiKey: 'e2e-dummy-key' },
            paramOverrides: {},
          }
          store.put({ key: 'models', value: JSON.stringify(models), timestamp: Date.now() })
        }
        tx.oncomplete = () => { db.close(); resolve() }
        tx.onerror = () => { db.close(); reject(tx.error) }
      }
    })
    const ch = new BroadcastChannel('prompt-optimizer:sync')
    ch.postMessage({ type: 'models-updated', kind: 'text', senderId: 'full-tab-e2e', timestamp: Date.now() })
    ch.close()
  })
  await expect(sidePanel.getByTestId('sp-model-select')).toBeVisible()
})
