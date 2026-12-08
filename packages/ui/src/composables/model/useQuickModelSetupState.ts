import { ref } from 'vue'

/**
 * Session-scoped dismissal flag for the zero-model quick setup card.
 * Shared across workspaces so clicking "Later" once stays quiet across tab switches.
 */
export const quickModelSetupDismissed = ref(false)

export function dismissQuickModelSetup(): void {
  quickModelSetupDismissed.value = true
}

export function resetQuickModelSetupDismissed(): void {
  quickModelSetupDismissed.value = false
}
