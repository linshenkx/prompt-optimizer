import { test, expect } from '../fixtures'

test.describe('Model configuration smoke', () => {
  test('first-use model selector opens provider-centric workbench with provider and function tabs', async ({ page }) => {
    await page.goto('/')
    await expect(page.locator('[data-testid="workspace"][data-mode="basic-user"]')).toBeVisible({
      timeout: 45000,
    })

    const modelSelect = page.getByTestId('basic-user-model-select')
    await modelSelect.click()

    const menu = page.locator('.text-model-menu:visible')
    await expect(menu.locator('[data-model-choice]')).toHaveCount(0)
    await menu.locator('[data-action]').getByRole('button').click()

    const dialog = page.getByTestId('model-manager-dialog')
    await expect(dialog).toBeVisible()

    // Picker opens for adding a provider connection
    const picker = page.getByTestId('add-provider-picker')
    await expect(picker).toBeVisible()
    await page.getByTestId('pick-family-openai').click()

    // Editor opens with shared credentials + multi-modal capability segments (text + image)
    await expect(page.getByTestId('provider-connection-editor')).toBeVisible()
    await expect(page.getByTestId('modality-card-text')).toBeVisible()
    await page.getByTestId('modality-tab-image').click()
    await expect(page.getByTestId('modality-card-image')).toBeVisible()

    const tabs = page.getByTestId('model-manager-tabs')
    await tabs.locator('[data-name="function"]').click()
    await expect(dialog.getByTestId('function-imageRecognitionModel')).toBeVisible()

    await tabs.locator('[data-name="providers"]').click()
    await expect(dialog.getByTestId('provider-connections-workbench')).toBeVisible()
  })
})
