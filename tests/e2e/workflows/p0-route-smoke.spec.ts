import { test, expect } from '../fixtures'

const ROUTES: Array<{ name: string; hashPath: string }> = [
  { name: 'basic-system', hashPath: '/#/basic/system' },
  { name: 'basic-user', hashPath: '/#/basic/user' },
  { name: 'pro-multi', hashPath: '/#/pro/multi' },
  { name: 'pro-variable', hashPath: '/#/pro/variable' },
  { name: 'image-text2image', hashPath: '/#/image/text2image' },
  { name: 'image-image2image', hashPath: '/#/image/image2image' },
  { name: 'image-multiimage', hashPath: '/#/image/multiimage' }
]

test.describe('P0 route smoke', () => {
  for (const route of ROUTES) {
    test(route.name, async ({ page }) => {
      await page.goto(route.hashPath)
      await expect(page.locator(`[data-testid="workspace"][data-mode="${route.name}"]`)).toBeVisible({
        timeout: 15000,
      })
    })
  }
})
