import { test, expect } from '../fixtures'

test.describe('Model configuration smoke', () => {
  test('first-use model selector opens connections with switchable text, image, video, and function tabs', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-testid="workspace"][data-mode="basic-system"]')).toBeVisible({
      timeout: 45000,
    })

    const modelSelect = page.getByTestId('basic-system-model-select')
    await modelSelect.click()

    const menu = page.locator('.text-model-menu:visible')
    await expect(menu.locator('[data-model-choice]')).toHaveCount(0)
    await menu.locator('[data-action]').getByRole('button').click()

    const dialog = page.getByTestId('model-manager-dialog')
    await expect(dialog).toBeVisible()

    const connectionName = page.getByTestId('text-model-name')
    await expect(connectionName).toBeVisible()
    await page.getByRole('button', { name: /^(取消|Cancel)$/i }).click()
    await expect(connectionName).toBeHidden()

    const tabs = page.getByTestId('model-manager-tabs')
    const panels = {
      image: dialog.locator('.image-model-list'),
      video: page.getByTestId('add-video-model'),
      function: dialog.getByTestId('function-imageRecognitionModel'),
      text: dialog.locator('.text-model-manager'),
    }
    for (const [name, panel] of Object.entries(panels)) {
      await tabs.locator(`[data-name="${name}"]`).click()
      await expect(panel).toBeVisible()
    }
  })
})
