import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref } from 'vue'

import DataManager from '../../../src/components/DataManager.vue'
import {
  DATA_BACKUP_STATUS_EVENT,
  DATA_BACKUP_STATUS_KEY,
  computeDurableAssetFingerprint,
  isDataBackupReminderDue,
  loadDataBackupStatus,
  recordDataBackupCompleted,
} from '../../../src/utils/data-backup-reminder'
import { REMOTE_BACKUP_SETTINGS_KEY, saveRemoteBackupSettings } from '../../../src/utils/remote-backup'

vi.mock('../../../src/stores/session/useSessionManager', () => ({
  useSessionManager: () => ({
    saveAllSessions: vi.fn(async () => true),
    beginSessionRestore: vi.fn(() => vi.fn()),
  }),
}))

vi.mock('../../../src/composables/ui/useNaiveTheme', () => ({
  useNaiveTheme: () => ({ isCurrentThemeDark: ref(false) }),
}))

vi.mock('../../../src/composables/ui/useWorkspaceLayout', () => ({
  useWorkspaceLayout: () => ({ isCompact: ref(false) }),
}))

vi.mock('@prompt-optimizer/core', () => ({
  isRunningInElectron: () => false,
  getEnvVar: () => '',
}))

const createServices = (options?: { favoriteTitle?: string; favoriteUseCount?: number }) => ({
  dataManager: {
    exportAllData: vi.fn(async () => JSON.stringify({ version: 1, data: {} })),
    importAllData: vi.fn(async () => undefined),
  },
  favoriteManager: {
    exportFavorites: vi.fn(async () =>
      JSON.stringify({
        version: '1.0',
        exportDate: new Date().toISOString(),
        favorites: [
          {
            id: 'fav-1',
            title: options?.favoriteTitle ?? 'Prompt A',
            content: 'Hello',
            useCount: options?.favoriteUseCount ?? 1,
          },
        ],
        categories: [],
        tags: [],
      }),
    ),
  },
  templateManager: {
    exportData: vi.fn(async () => [{ id: 'tpl-1', name: 'My Template', content: 'Body' }]),
  },
  modelManager: {
    exportData: vi.fn(async () => [{ id: 'model-1', name: 'OpenAI', enabled: true }]),
  },
  imageModelManager: {
    exportData: vi.fn(async () => []),
  },
  imageStorageService: {
    listAllMetadata: vi.fn(async () => []),
  },
  favoriteImageStorageService: {
    listAllMetadata: vi.fn(async () => []),
  },
})

const mountDataManager = (servicesValue: ReturnType<typeof createServices>, show = true) =>
  mount(DataManager, {
    props: { show },
    global: {
      provide: {
        services: ref(servicesValue),
      },
      mocks: {
        $t: (key: string, values?: Record<string, unknown>) =>
          values ? `${key}:${JSON.stringify(values)}` : key,
      },
      stubs: {
        ManagementModalShell: defineComponent({
          props: ['show'],
          template: '<div v-if="show" class="modal-shell-stub"><slot /></div>',
        }),
        NModal: defineComponent({
          props: ['show'],
          template: '<div v-if="show"><slot /></div>',
        }),
        NAlert: defineComponent({
          props: ['type'],
          template: '<div class="n-alert-stub" :data-type="type"><slot /></div>',
        }),
        NCollapse: { template: '<div><slot /></div>' },
        NCollapseItem: { template: '<div><slot /></div>' },
        DocHelpButton: true,
        LocalFilesPanel: true,
        CloudBackupsPanel: true,
      },
    },
  })

describe('DataManager backup reminder integration', () => {
  beforeEach(() => {
    window.localStorage.removeItem(DATA_BACKUP_STATUS_KEY)
    window.localStorage.removeItem(REMOTE_BACKUP_SETTINGS_KEY)
  })

  afterEach(() => {
    window.localStorage.removeItem(DATA_BACKUP_STATUS_KEY)
    window.localStorage.removeItem(REMOTE_BACKUP_SETTINGS_KEY)
  })

  it('shows the reminder banner on open, clears the dot automatically, and stays silent on reopen', async () => {
    saveRemoteBackupSettings({
      provider: {
        kind: 'webdav',
        endpoint: 'https://dav.example.com/backup',
        username: 'u',
        password: 'p',
        directory: '',
      },
    })
    const initialServices = createServices({ favoriteTitle: 'Original' })
    const oldFingerprint = await computeDurableAssetFingerprint(initialServices as any)
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
    recordDataBackupCompleted({
      now: fortyDaysAgo,
      kind: 'cloud',
      assetFingerprint: oldFingerprint,
    })

    const updatedServices = createServices({ favoriteTitle: 'Edited Favorite' })
    const wrapper = mountDataManager(updatedServices, true)
    await flushPromises()

    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(true)
    expect(loadDataBackupStatus().lastReminderSeenAt).toBeTruthy()
    expect(isDataBackupReminderDue()).toBe(false)

    // Closing and reopening should not re-display the banner during the new 30-day window.
    await wrapper.setProps({ show: false })
    await flushPromises()
    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(false)

    await wrapper.setProps({ show: true })
    await flushPromises()
    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('hides the banner immediately when a backup completes while open', async () => {
    saveRemoteBackupSettings({
      provider: {
        kind: 'webdav',
        endpoint: 'https://dav.example.com/backup',
        username: 'u',
        password: 'p',
        directory: '',
      },
    })
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
    recordDataBackupCompleted({ now: fortyDaysAgo, kind: 'cloud' })

    const wrapper = mountDataManager(createServices(), true)
    await flushPromises()
    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(true)

    recordDataBackupCompleted({ now: new Date(), kind: 'cloud', assetFingerprint: 'fresh-fp' })
    await flushPromises()
    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('does not show the banner when durable assets did not change despite usage count increments', async () => {
    saveRemoteBackupSettings({
      provider: {
        kind: 'webdav',
        endpoint: 'https://dav.example.com/backup',
        username: 'u',
        password: 'p',
        directory: '',
      },
    })
    const servicesAtBackup = createServices({ favoriteUseCount: 1 })
    const fingerprint = await computeDurableAssetFingerprint(servicesAtBackup as any)
    const fortyDaysAgo = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
    recordDataBackupCompleted({
      now: fortyDaysAgo,
      kind: 'cloud',
      assetFingerprint: fingerprint,
    })

    const servicesAfterUse = createServices({ favoriteUseCount: 42 })
    const wrapper = mountDataManager(servicesAfterUse, true)
    await flushPromises()

    expect(wrapper.find('[data-testid="backup-reminder-banner"]').exists()).toBe(false)
    expect(loadDataBackupStatus().lastReminderSeenAt).toBeUndefined()
    wrapper.unmount()
  })

  it('renders last backup status and persists reminder toggle changes from DeviceOverview', async () => {
    const listener = vi.fn()
    window.addEventListener(DATA_BACKUP_STATUS_EVENT, listener)

    recordDataBackupCompleted({
      now: new Date('2026-11-15T12:00:00.000Z'),
      kind: 'local',
    })

    const wrapper = mountDataManager(createServices(), true)
    await flushPromises()

    const statusRow = wrapper.get('[data-testid="backup-status-row"]')
    expect(statusRow.text()).toContain('2026-11-15')

    const toggle = wrapper.get('[data-testid="backup-reminder-toggle"]')
    expect(toggle.attributes('aria-checked')).toBe('false')

    await toggle.trigger('click')
    await flushPromises()
    expect(loadDataBackupStatus().reminderEnabled).toBe(true)
    expect(toggle.attributes('aria-checked')).toBe('true')
    expect(listener).toHaveBeenCalled()

    window.removeEventListener(DATA_BACKUP_STATUS_EVENT, listener)
    wrapper.unmount()
  })
})
