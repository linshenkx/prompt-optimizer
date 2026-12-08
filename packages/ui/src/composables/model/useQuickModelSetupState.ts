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

type VariantOutputLike = {
  result?: string
  reasoning?: string
  status?: string
  requestPrompt?: string
}

/**
 * Returns true once any test variant has output, reasoning, a prompt snapshot, or is running.
 * Keeps QuickModelSetupCard from competing with active or restored test results.
 */
export function hasTestVariantOutput(
  results: Record<string, VariantOutputLike | undefined> | null | undefined,
): boolean {
  if (!results) return false
  return Object.values(results).some(
    (entry) =>
      Boolean(
        entry &&
          (entry.result?.trim() ||
            entry.reasoning?.trim() ||
            entry.requestPrompt !== undefined ||
            entry.status === 'running'),
      ),
  )
}
