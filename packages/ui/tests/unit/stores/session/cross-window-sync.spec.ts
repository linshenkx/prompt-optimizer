import { afterEach, describe, expect, it, vi } from 'vitest'
import { MemoryStorageProvider, PreferenceService, type IImageStorageService } from '@prompt-optimizer/core'
import { createTestPinia } from '../../../utils/pinia-test-helpers'
import { setPiniaServices } from '../../../../src/plugins/pinia'
import { useBasicUserSession } from '../../../../src/stores/session/useBasicUserSession'
import { useSessionManager } from '../../../../src/stores/session/useSessionManager'

afterEach(() => vi.restoreAllMocks())

const createEmptyImageStorage = () => ({
  getImage: vi.fn(async () => null),
  getMetadata: vi.fn(async () => null),
  listAllMetadata: vi.fn(async () => []),
  deleteImages: vi.fn(async () => {}),
}) as unknown as IImageStorageService

describe('cross-window session sync and conflict reload', () => {
  it('auto-syncs clean windows and marks dirty windows as conflicted until reloaded', async () => {
    const storage = new MemoryStorageProvider()
    const firstPreferences = new PreferenceService(storage)
    const secondPreferences = new PreferenceService(storage)
    const imageStorageService = createEmptyImageStorage()

    const first = createTestPinia({ preferenceService: firstPreferences, imageStorageService })
    const firstManager = useSessionManager(first.pinia)
    const firstStore = useBasicUserSession(first.pinia)
    await firstManager.restoreAllSessions()
    firstStore.updatePrompt('initial prompt')
    expect(await firstStore.saveSession()).toBe(true)

    const second = createTestPinia({ preferenceService: secondPreferences, imageStorageService })
    const secondManager = useSessionManager(second.pinia)
    const secondStore = useBasicUserSession(second.pinia)
    await secondManager.restoreAllSessions()
    expect(secondStore.prompt).toBe('initial prompt')

    // Window 1 saves a new version; clean Window 2 syncs silently.
    setPiniaServices(first.services)
    firstStore.updatePrompt('updated from window 1')
    expect(await firstStore.saveSession()).toBe(true)

    setPiniaServices(second.services)
    expect(await secondManager.syncSubModeSessionFromOtherWindow('basic-user', false)).toBe('synced')
    expect(secondStore.prompt).toBe('updated from window 1')
    expect(secondManager.saveFailures.get('basic-user')).toBeUndefined()

    // Window 2 makes a local draft; Window 1 updates again -> Window 2 proactively flags conflict without losing draft.
    secondStore.updatePrompt('local unsaved draft')
    setPiniaServices(first.services)
    firstStore.updatePrompt('third version from window 1')
    expect(await firstStore.saveSession()).toBe(true)

    setPiniaServices(second.services)
    expect(await secondManager.syncSubModeSessionFromOtherWindow('basic-user', false)).toBe('conflict')
    expect(secondManager.saveFailures.get('basic-user')).toBe('conflict')
    expect(secondManager.getSessionDraftText('basic-user')).toBe('local unsaved draft')

    // Clicking "Load latest version" reloads Window 1's state and clears conflict.
    expect(await secondManager.reloadConflictedSession('basic-user')).toBe(true)
    expect(secondStore.prompt).toBe('third version from window 1')
    expect(secondManager.saveFailures.get('basic-user')).toBeUndefined()
  })
})
