import { computed, ref } from 'vue'
import type { ArenaContestant } from '@prompt-optimizer/core'
import { anonymousColumnLetter } from '../../utils/arena-export-shared'

const shuffleIds = (ids: string[], avoidSame = false): string[] => {
  const next = [...ids]
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  if (avoidSame && next.length >= 2 && next.every((id, index) => id === ids[index])) {
    ;[next[0], next[1]] = [next[1], next[0]]
  }
  return next
}

/**
 * Presentation-only blind mode state.
 * Never mutates persisted contestant order or saved session data.
 */
export function useArenaBlindMode() {
  const enabled = ref(false)
  const revealed = ref(false)
  const order = ref<string[]>([])

  const isMasked = computed(() => enabled.value && !revealed.value)

  const orderedContestants = (contestants: ArenaContestant[]): ArenaContestant[] => {
    if (!enabled.value || order.value.length === 0) return contestants
    const byId = new Map(contestants.map((item) => [item.id, item]))
    const ordered: ArenaContestant[] = []
    for (const id of order.value) {
      const match = byId.get(id)
      if (match) {
        ordered.push(match)
        byId.delete(id)
      }
    }
    for (const remaining of byId.values()) ordered.push(remaining)
    return ordered
  }

  const toggle = (contestants: ArenaContestant[]) => {
    if (enabled.value) {
      enabled.value = false
      revealed.value = false
      order.value = []
      return
    }
    enabled.value = true
    revealed.value = false
    order.value = shuffleIds(contestants.map((c) => c.id), false)
  }

  const reshuffle = (contestants: ArenaContestant[]) => {
    const ids = contestants.map((c) => c.id)
    const previous = order.value.length === ids.length ? order.value : ids
    enabled.value = true
    revealed.value = false
    order.value = shuffleIds(previous, true)
  }

  const reveal = () => {
    if (!enabled.value) return
    revealed.value = true
  }

  const letterAt = (displayIndex: number): string => anonymousColumnLetter(displayIndex)

  return {
    enabled,
    revealed,
    isMasked,
    order,
    orderedContestants,
    toggle,
    reshuffle,
    reveal,
    letterAt,
  }
}
