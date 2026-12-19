import { chromium, test as base, expect, type Page, type BrowserContext, type Locator } from '@playwright/test'
import { resolve } from 'node:path'

// Load the built extension in its own headless profile. A web-hosted copy cannot
// reproduce extension CSP, manifest sandboxing or packaged-resource failures.
const test = base.extend<{ extensionContext: BrowserContext; extensionPage: Page }>({
  extensionContext: async ({}, use, info) => {
    const extension = resolve('packages/extension/dist')
    const context = await chromium.launchPersistentContext(info.outputPath('profile'), {
      channel: 'chromium', headless: true, timeout: 15000,
      args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    })
    try { await use(context) } finally { await context.close() }
  },
  extensionPage: async ({ extensionContext: context }, use) => {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 10000 })
    const page = await context.newPage()
    page.setDefaultTimeout(10000)
    await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html#/basic/system`, { timeout: 15000 })
    await expect(page.getByTestId('workspace')).toBeVisible()
    await use(page)
  },
})

const counter = (id: string) => `<button id="${id}" onclick="this.textContent=Number(this.textContent)+1">0</button>`
const output = (page: Page, index = 0) => page.locator('.variant-result-card .output-display-core').nth(index)

async function waitForStableHost(host: Locator) {
  await host.evaluate(async (el) => {
    el.scrollIntoView({ block: 'start', inline: 'nearest' })
    const waitFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    const hasRunningAnimation = () => {
      for (let node: Element | null = el; node; node = node.parentElement) {
        if (node.getAnimations().some((anim) => anim.playState === 'running')) return true
      }
      return false
    }
    const snapshot = () => {
      const r = el.getBoundingClientRect()
      return `${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)},${Math.round(r.height)}`
    }
    let prev = ''
    let stableFrames = 0
    const deadline = performance.now() + 3000
    while (performance.now() < deadline) {
      await waitFrame()
      const rect = el.getBoundingClientRect()
      const cur = snapshot()
      if (!hasRunningAnimation() && cur === prev && rect.width > 0 && rect.height > 0) {
        stableFrames += 1
        if (stableFrames >= 2) return
      } else {
        stableFrames = 0
        prev = cur
      }
    }
  })
}

async function clickCounter(button: Locator, host: Locator) {
  // Wait for any modal/container transition and layout shift on the embedding frame
  // to finish before dispatching a real pointer click inside the nested sandboxed iframe.
  await waitForStableHost(host)
  await expect(button).toBeInViewport()
  await button.focus()
  await expect(button).toBeFocused()
  await button.click()
}

async function seed(page: Page, a: string, b = '') {
  await page.evaluate(({ a, b }) => {
    const store = (document.querySelector('#app') as any).__vue_app__.config.globalProperties.$pinia._s.get('basicSystemSession')
    store.testVariantResults = { a: { result: a, reasoning: '' }, b: { result: b, reasoning: '' } }
  }, { a, b })
}

test('shows packaged inline previews and keeps the other preview when switching to source', async ({ extensionPage: page }) => {
  const source = '# Result\n\n```html\n<h1>First preview</h1>\n```'
  await seed(page, source, '<h1>Second preview</h1>')
  const firstOutput = output(page)
  const first = firstOutput.frameLocator('[data-testid="html-preview-frame"]').frameLocator('iframe')
  const other = output(page, 1).frameLocator('[data-testid="html-preview-frame"]').frameLocator('iframe')
  await expect(first.getByRole('heading', { name: 'First preview' })).toBeVisible()
  const secondHeading = other.getByRole('heading', { name: 'Second preview' })
  await expect(secondHeading).toBeVisible()
  const secondDocument = await secondHeading.evaluateHandle(heading => heading.ownerDocument)
  await firstOutput.getByTestId(/-view-source$/).click()
  await expect(firstOutput.getByTestId('html-preview-frame')).toHaveCount(0)
  expect(await secondDocument.evaluate(document => document.querySelector('h1')?.textContent)).toBe('Second preview')
})

test('runs scripts and external requests without granting extension privileges', async ({ extensionPage: page }) => {
  await page.route('https://preview.example.test/**', route => {
    const url = route.request().url()
    return route.fulfill({
      contentType: url.endsWith('.js') ? 'application/javascript' : 'application/json',
      headers: { 'access-control-allow-origin': url.endsWith('/denied') ? 'https://elsewhere.test' : '*' },
      body: url.endsWith('/classic.js') ? 'window.externalLoaded=true'
        : url.endsWith('/module.js') ? 'export const answer=42' : '{"ok":true}',
    })
  })
  const html = `<!doctype html><html><head>
<script src="https://preview.example.test/classic.js"></script>
<script type="importmap">{"imports":{"demo":"https://preview.example.test/module.js"}}</script></head><body>
<h1>HTML preview</h1><pre id="result"></pre>
<script type="module">
import {answer} from 'demo';
const denied=(fn)=>{try{fn();return false}catch{return true}};
const result={external:window.externalLoaded,answer,
  parentBlocked:denied(()=>parent.document.body),topBlocked:denied(()=>top.document.body),
  storageBlocked:denied(()=>localStorage.length),cookiesBlocked:denied(()=>document.cookie),
  extensionAPI:typeof window.chrome?.runtime?.sendMessage,
  navigationBlocked:denied(()=>{top.location.href='https://unexpected-navigation.test/';})};
result.fetch=(await (await fetch('https://preview.example.test/allowed')).json()).ok;
result.corsBlocked=await fetch('https://preview.example.test/denied').then(()=>false,()=>true);
document.querySelector('#result').textContent=JSON.stringify(result);
parent.postMessage({type:'prompt-optimizer:render-html',html:'<h1>FORGED</h1>'},'*');
</script></body></html>`
  await seed(page, html)
  const frame = output(page).frameLocator('[data-testid="html-preview-frame"]').frameLocator('iframe')
  await expect(frame.locator('#result')).not.toBeEmpty()
  expect(JSON.parse(await frame.locator('#result').innerText())).toEqual({
    external: true, answer: 42, parentBlocked: true, topBlocked: true,
    storageBlocked: true, cookiesBlocked: true, extensionAPI: 'undefined',
    navigationBlocked: true, fetch: true, corsBlocked: true,
  })
  await expect(frame.locator('h1')).toHaveText('HTML preview')
  expect(page.url()).toContain('index.html#/basic/system')
})

test('opens an interactive fullscreen preview in the same tab', async ({ extensionPage: page }) => {
  await seed(page, counter('fullscreen-counter'))
  const pages = page.context().pages().length
  await output(page).getByRole('button', { name: /^(Expand|展开|展開)$/ }).click()
  const fullscreen = page.getByTestId('output-fullscreen')
  const host = fullscreen.getByTestId('html-preview-frame')
  const button = host.contentFrame().frameLocator('iframe').locator('#fullscreen-counter')
  await clickCounter(button, host)
  await expect(button).toHaveText('1')
  expect(page.context().pages()).toHaveLength(pages)
  await page.getByRole('dialog').getByRole('button', { name: 'close', exact: true }).click()
  await expect(fullscreen).toHaveCount(0)
})
