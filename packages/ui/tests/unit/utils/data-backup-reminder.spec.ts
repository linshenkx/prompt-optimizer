import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  DATA_BACKUP_REMINDER_THRESHOLD_DAYS,
  DATA_BACKUP_STATUS_EVENT,
  DATA_BACKUP_STATUS_KEY,
  computeDurableAssetFingerprint,
  evaluateDataBackupReminderForServices,
  getDaysSinceLastBackup,
  hasConfiguredRemoteBackup,
  isDataBackupReminderDue,
  loadDataBackupStatus,
  recordDataBackupCompleted,
  recordDataBackupReminderSeen,
  setDataBackupReminderEnabled,
} from '../../../src/utils/data-backup-reminder'
import { REMOTE_BACKUP_SETTINGS_KEY } from '../../../src/utils/remote-backup'

const createMockServices = (overrides?: {
  favoriteUseCount?: number
  favoriteTitle?: string
  templateName?: string
  modelName?: string
}) => ({
  favoriteManager: {
    exportFavorites: vi.fn(async () =>
      JSON.stringify({
        version: '1.0',
        exportDate: new Date(Date.now() + Math.random() * 10000).toISOString(),
        favorites: [
          {
            id: 'fav-1',
            title: overrides?.favoriteTitle ?? 'Prompt A',
            content: 'Hello',
            useCount: overrides?.favoriteUseCount ?? 1,
          },
        ],
        categories: [{ id: 'cat-1', name: 'Work' }],
        tags: ['alpha'],
      }),
    ),
  },
  templateManager: {
    exportData: vi.fn(async () => [
      { id: 'tpl-1', name: overrides?.templateName ?? 'Custom Template', content: '...' },
    ]),
  },
  modelManager: {
    exportData: vi.fn(async () => [
      { id: 'model-1', name: overrides?.modelName ?? 'OpenAI', enabled: true },
    ]),
  },
  imageModelManager: {
    exportData: vi.fn(async () => []),
  },
  videoModelManager: {
    exportData: vi.fn(async () => []),
  },
})

describe('data backup reminder', () => {
  afterEach(() => {
    window.localStorage.removeItem(DATA_BACKUP_STATUS_KEY)
    window.localStorage.removeItem(REMOTE_BACKUP_SETTINGS_KEY)
  })

  it('does not trigger when no cloud backup is configured unless explicitly enabled', () => {
    const staleStatus = { lastBackupAt: '2026-03-01T00:00:00.000Z' }
    const now = new Date('2026-05-06T00:00:00.000Z')

    expect(hasConfiguredRemoteBackup()).toBe(false)
    expect(isDataBackupReminderDue(staleStatus, now)).toBe(false)
    expect(isDataBackupReminderDue({ ...staleStatus, reminderEnabled: true }, now)).toBe(true)
  })

  it('is not due when no backup has been recorded or timestamp is invalid', () => {
    const now = new Date('2026-05-06T00:00:00.000Z')

    expect(isDataBackupReminderDue({}, now, { hasCloudBackup: true })).toBe(false)
    expect(isDataBackupReminderDue({ lastBackupAt: 'invalid-date' }, now, { hasCloudBackup: true })).toBe(false)
  })

  it('is due only after 30 days since the last backup when cloud backup is configured', () => {
    expect(DATA_BACKUP_REMINDER_THRESHOLD_DAYS).toBe(30)

    expect(
      isDataBackupReminderDue(
        { lastBackupAt: '2026-04-06T00:00:00.000Z' },
        new Date('2026-05-06T00:00:00.000Z'),
        { hasCloudBackup: true },
      ),
    ).toBe(true)

    expect(
      isDataBackupReminderDue(
        { lastBackupAt: '2026-04-07T00:00:01.000Z' },
        new Date('2026-05-06T00:00:00.000Z'),
        { hasCloudBackup: true },
      ),
    ).toBe(false)
  })

  it('clears the reminder for the next 30-day cycle as soon as Data Manager is opened', () => {
    const now = new Date('2026-05-06T00:00:00.000Z')
    recordDataBackupCompleted({ now: new Date('2026-03-01T00:00:00.000Z'), kind: 'cloud' })

    expect(isDataBackupReminderDue(loadDataBackupStatus(), now, { hasCloudBackup: true })).toBe(true)

    recordDataBackupReminderSeen(now)
    expect(isDataBackupReminderDue(loadDataBackupStatus(), now, { hasCloudBackup: true })).toBe(false)
    expect(
      isDataBackupReminderDue(loadDataBackupStatus(), new Date('2026-06-04T23:59:59.000Z'), {
        hasCloudBackup: true,
      }),
    ).toBe(false)
    expect(
      isDataBackupReminderDue(loadDataBackupStatus(), new Date('2026-06-05T00:00:00.000Z'), {
        hasCloudBackup: true,
      }),
    ).toBe(true)
  })

  it('respects explicit reminder disable toggle and computes elapsed days', () => {
    recordDataBackupCompleted({ now: new Date('2026-03-01T00:00:00.000Z'), kind: 'cloud' })
    setDataBackupReminderEnabled(false)

    expect(
      isDataBackupReminderDue(loadDataBackupStatus(), new Date('2026-05-06T00:00:00.000Z'), {
        hasCloudBackup: true,
      }),
    ).toBe(false)
    expect(getDaysSinceLastBackup(loadDataBackupStatus(), new Date('2026-03-31T00:00:00.000Z'))).toBe(30)
  })

  it('ignores favorite exportDate and useCount when computing durable asset fingerprints', async () => {
    const fp1 = await computeDurableAssetFingerprint(createMockServices({ favoriteUseCount: 1 }) as any)
    const fp2 = await computeDurableAssetFingerprint(createMockServices({ favoriteUseCount: 99 }) as any)
    const fpChangedFavorite = await computeDurableAssetFingerprint(
      createMockServices({ favoriteTitle: 'Prompt B' }) as any,
    )
    const fpChangedModel = await computeDurableAssetFingerprint(
      createMockServices({ modelName: 'DeepSeek' }) as any,
    )

    expect(fp1).toBeTruthy()
    expect(fp1).toBe(fp2)
    expect(fpChangedFavorite).not.toBe(fp1)
    expect(fpChangedModel).not.toBe(fp1)
  })

  it('does not trigger when 30+ days passed but durable assets did not change', async () => {
    const services = createMockServices() as any
    const fingerprint = await computeDurableAssetFingerprint(services)
    recordDataBackupCompleted({
      now: new Date('2026-03-01T00:00:00.000Z'),
      kind: 'cloud',
      assetFingerprint: fingerprint,
    })

    const dueUnchanged = await evaluateDataBackupReminderForServices(
      services,
      new Date('2026-05-06T00:00:00.000Z'),
      { hasCloudBackup: true },
    )
    expect(dueUnchanged).toBe(false)

    const dueChanged = await evaluateDataBackupReminderForServices(
      createMockServices({ templateName: 'Updated Template' }) as any,
      new Date('2026-05-06T00:00:00.000Z'),
      { hasCloudBackup: true },
    )
    expect(dueChanged).toBe(true)
  })

  it('records a completed backup and notifies the current tab', () => {
    const listener = vi.fn()
    window.addEventListener(DATA_BACKUP_STATUS_EVENT, listener)

    const status = recordDataBackupCompleted({
      now: new Date('2026-05-06T01:02:03.000Z'),
      kind: 'local',
      assetFingerprint: 'abcdef0123456789',
    })

    expect(status).toEqual({
      lastBackupAt: '2026-05-06T01:02:03.000Z',
      lastBackupKind: 'local',
      lastBackupAssetFingerprint: 'abcdef0123456789',
    })
    expect(loadDataBackupStatus()).toEqual(status)
    expect(listener).toHaveBeenCalledTimes(1)

    window.removeEventListener(DATA_BACKUP_STATUS_EVENT, listener)
  })
})
