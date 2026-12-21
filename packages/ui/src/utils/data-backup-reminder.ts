import { isRunningInElectron } from '@prompt-optimizer/core'
import type { AppServices } from '../types/services'
import {
  isGoogleDriveRemoteBackupAuthorized,
  loadRemoteBackupSettings,
  type RemoteBackupProviderConfig,
  type RemoteBackupRuntime,
  type RemoteBackupSettings,
} from './remote-backup'

export const DATA_BACKUP_STATUS_KEY = 'prompt-optimizer:data-backup-status'
export const DATA_BACKUP_STATUS_EVENT = 'prompt-optimizer:data-backup-status-changed'
export const DATA_BACKUP_REMINDER_THRESHOLD_DAYS = 30

export type DataBackupKind = 'local' | 'cloud'

export type DataBackupStatus = {
  lastBackupAt?: string
  lastBackupKind?: DataBackupKind
  lastBackupAssetFingerprint?: string
  lastReminderSeenAt?: string
  reminderEnabled?: boolean
}

export type DataBackupReminderEvalOptions = {
  hasCloudBackup?: boolean
  currentAssetFingerprint?: string | null
}

export type RecordDataBackupCompletedOptions = {
  now?: Date
  kind?: DataBackupKind
  assetFingerprint?: string | null
}

type DurableAssetServices = Partial<
  Pick<
    AppServices,
    'favoriteManager' | 'templateManager' | 'modelManager' | 'imageModelManager'
  >
> & {
  videoModelManager?: { exportData?: () => Promise<unknown> }
}

const DAY_MS = 24 * 60 * 60 * 1000

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const hasNonEmptyString = (value: unknown): boolean =>
  typeof value === 'string' && value.trim().length > 0

const isRemoteProviderConfigured = (provider: RemoteBackupProviderConfig | undefined): boolean => {
  if (!provider) return false
  if (provider.kind === 'webdav') {
    return hasNonEmptyString(provider.endpoint)
  }
  if (provider.kind === 'cloudflare-r2') {
    return (
      hasNonEmptyString(provider.accountId) &&
      hasNonEmptyString(provider.bucket) &&
      hasNonEmptyString(provider.accessKeyId)
    )
  }
  if (provider.kind === 's3-compatible') {
    return (
      hasNonEmptyString(provider.endpoint) &&
      hasNonEmptyString(provider.bucket) &&
      hasNonEmptyString(provider.accessKeyId)
    )
  }
  if (provider.kind === 'google-drive') {
    return isGoogleDriveRemoteBackupAuthorized()
  }
  return false
}

const resolveRemoteBackupRuntime = (): RemoteBackupRuntime =>
  isRunningInElectron() ? 'desktop' : 'web'

export const hasConfiguredRemoteBackup = (
  settings: RemoteBackupSettings = loadRemoteBackupSettings(resolveRemoteBackupRuntime()),
): boolean => {
  if (isRemoteProviderConfigured(settings.provider)) return true
  if (!settings.providers) return false
  return Object.values(settings.providers).some((provider) =>
    isRemoteProviderConfigured(provider),
  )
}

export const isDataBackupReminderEnabled = (
  status: DataBackupStatus = loadDataBackupStatus(),
  hasCloudBackup: boolean = hasConfiguredRemoteBackup(),
): boolean => {
  if (typeof status.reminderEnabled === 'boolean') {
    return status.reminderEnabled
  }
  return hasCloudBackup
}

export const normalizeDataBackupStatus = (input: unknown): DataBackupStatus => {
  if (!isRecord(input)) return {}
  const status: DataBackupStatus = {}
  if (typeof input.lastBackupAt === 'string' && input.lastBackupAt.trim()) {
    status.lastBackupAt = input.lastBackupAt
  }
  if (input.lastBackupKind === 'local' || input.lastBackupKind === 'cloud') {
    status.lastBackupKind = input.lastBackupKind
  }
  if (
    typeof input.lastBackupAssetFingerprint === 'string' &&
    input.lastBackupAssetFingerprint.trim()
  ) {
    status.lastBackupAssetFingerprint = input.lastBackupAssetFingerprint
  }
  if (typeof input.lastReminderSeenAt === 'string' && input.lastReminderSeenAt.trim()) {
    status.lastReminderSeenAt = input.lastReminderSeenAt
  }
  if (typeof input.reminderEnabled === 'boolean') {
    status.reminderEnabled = input.reminderEnabled
  }
  return status
}

export const loadDataBackupStatus = (): DataBackupStatus => {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(DATA_BACKUP_STATUS_KEY)
    return normalizeDataBackupStatus(raw ? JSON.parse(raw) : null)
  } catch {
    return {}
  }
}

const persistDataBackupStatus = (status: DataBackupStatus): DataBackupStatus => {
  const normalized = normalizeDataBackupStatus(status)
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(DATA_BACKUP_STATUS_KEY, JSON.stringify(normalized))
    window.dispatchEvent(new CustomEvent(DATA_BACKUP_STATUS_EVENT, { detail: normalized }))
  }
  return normalized
}

export const getDaysSinceLastBackup = (
  status: DataBackupStatus = loadDataBackupStatus(),
  now: Date = new Date(),
): number | null => {
  if (!status.lastBackupAt) return null
  const lastBackup = new Date(status.lastBackupAt).getTime()
  if (!Number.isFinite(lastBackup)) return null
  return Math.max(0, Math.floor((now.getTime() - lastBackup) / DAY_MS))
}

export const isDataBackupReminderDue = (
  status: DataBackupStatus = loadDataBackupStatus(),
  now: Date = new Date(),
  options: DataBackupReminderEvalOptions = {},
): boolean => {
  const hasCloudBackup = options.hasCloudBackup ?? hasConfiguredRemoteBackup()
  if (!isDataBackupReminderEnabled(status, hasCloudBackup)) return false
  if (!status.lastBackupAt) return false

  const lastBackup = new Date(status.lastBackupAt).getTime()
  if (!Number.isFinite(lastBackup)) return false

  let referenceTime = lastBackup
  if (status.lastReminderSeenAt) {
    const seenAt = new Date(status.lastReminderSeenAt).getTime()
    if (Number.isFinite(seenAt) && seenAt > referenceTime) {
      referenceTime = seenAt
    }
  }

  if (now.getTime() - referenceTime < DATA_BACKUP_REMINDER_THRESHOLD_DAYS * DAY_MS) {
    return false
  }

  if (
    status.lastBackupAssetFingerprint &&
    options.currentAssetFingerprint &&
    status.lastBackupAssetFingerprint === options.currentAssetFingerprint
  ) {
    return false
  }

  return true
}

const canonicalizeValue = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue)
  }
  if (!isRecord(value)) return value
  const sorted: Record<string, unknown> = {}
  for (const key of Object.keys(value).sort()) {
    const child = value[key]
    if (child !== undefined) {
      sorted[key] = canonicalizeValue(child)
    }
  }
  return sorted
}

const hashDeterministicString = (input: string): string => {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= code + ((i + 1) & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

const normalizeFavoritesForFingerprint = (rawExport: string): unknown => {
  const parsed = JSON.parse(rawExport)
  if (!isRecord(parsed)) return parsed
  const favorites = Array.isArray(parsed.favorites)
    ? parsed.favorites
        .map((item) => {
          if (!isRecord(item)) return item
          const { useCount: _ignoredUseCount, ...rest } = item
          return rest
        })
        .sort((a, b) => String(isRecord(a) ? a.id ?? '' : '').localeCompare(String(isRecord(b) ? b.id ?? '' : '')))
    : []
  const categories = Array.isArray(parsed.categories)
    ? [...parsed.categories].sort((a, b) =>
        String(isRecord(a) ? a.id ?? '' : '').localeCompare(String(isRecord(b) ? b.id ?? '' : '')),
      )
    : []
  const tags = Array.isArray(parsed.tags)
    ? [...parsed.tags].sort((a, b) => String(a ?? '').localeCompare(String(b ?? '')))
    : []
  return { favorites, categories, tags }
}

const sortById = (items: unknown): unknown => {
  if (!Array.isArray(items)) return items ?? []
  return [...items].sort((a, b) =>
    String(isRecord(a) ? a.id ?? '' : '').localeCompare(String(isRecord(b) ? b.id ?? '' : '')),
  )
}

export const computeDurableAssetFingerprint = async (
  services: DurableAssetServices | null | undefined,
): Promise<string | null> => {
  if (!services) return null
  try {
    const [favoritesRaw, userTemplates, textModels, imageModels, videoModels] = await Promise.all([
      services.favoriteManager?.exportFavorites?.() ?? Promise.resolve(null),
      services.templateManager?.exportData?.() ?? Promise.resolve([]),
      services.modelManager?.exportData?.() ?? Promise.resolve([]),
      services.imageModelManager?.exportData?.() ?? Promise.resolve([]),
      services.videoModelManager?.exportData?.() ?? Promise.resolve([]),
    ])

    const snapshot = {
      favorites: favoritesRaw ? normalizeFavoritesForFingerprint(favoritesRaw) : null,
      userTemplates: sortById(userTemplates),
      textModels: sortById(textModels),
      imageModels: sortById(imageModels),
      videoModels: sortById(videoModels ?? []),
    }
    return hashDeterministicString(JSON.stringify(canonicalizeValue(snapshot)))
  } catch {
    return null
  }
}

export const evaluateDataBackupReminderForServices = async (
  services: DurableAssetServices | null | undefined,
  now: Date = new Date(),
  options: Omit<DataBackupReminderEvalOptions, 'currentAssetFingerprint'> = {},
): Promise<boolean> => {
  const status = loadDataBackupStatus()
  if (!isDataBackupReminderDue(status, now, options)) {
    return false
  }
  if (!status.lastBackupAssetFingerprint || !services) {
    return true
  }
  const currentAssetFingerprint = await computeDurableAssetFingerprint(services)
  return isDataBackupReminderDue(status, now, {
    ...options,
    currentAssetFingerprint,
  })
}

export const recordDataBackupCompleted = (
  input: Date | RecordDataBackupCompletedOptions = new Date(),
): DataBackupStatus => {
  const options: RecordDataBackupCompletedOptions =
    input instanceof Date ? { now: input } : input
  const now = options.now ?? new Date()
  const existing = loadDataBackupStatus()
  const nextStatus: DataBackupStatus = {
    ...existing,
    lastBackupAt: now.toISOString(),
  }
  delete nextStatus.lastReminderSeenAt
  if (options.kind) {
    nextStatus.lastBackupKind = options.kind
  }
  if (options.assetFingerprint) {
    nextStatus.lastBackupAssetFingerprint = options.assetFingerprint
  } else if (options.assetFingerprint === null) {
    delete nextStatus.lastBackupAssetFingerprint
  }
  return persistDataBackupStatus(nextStatus)
}

export const recordDataBackupReminderSeen = (now: Date = new Date()): DataBackupStatus => {
  const existing = loadDataBackupStatus()
  return persistDataBackupStatus({
    ...existing,
    lastReminderSeenAt: now.toISOString(),
  })
}

export const setDataBackupReminderEnabled = (enabled: boolean): DataBackupStatus => {
  const existing = loadDataBackupStatus()
  return persistDataBackupStatus({
    ...existing,
    reminderEnabled: enabled,
  })
}
