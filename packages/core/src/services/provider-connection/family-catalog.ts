import type { LocalServiceKind } from '../llm/local-discovery'
import type {
  ConnectionRegion,
  ModelModality,
  ProviderConnection,
  ProviderFamilyId,
  ProviderFamilySpec,
  ResolvedEffectiveEndpoint,
} from './types'

export const PROVIDER_FAMILY_CATALOG: Readonly<Record<ProviderFamilyId, ProviderFamilySpec>> = {
  openai: {
    id: 'openai',
    name: 'OpenAI',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://platform.openai.com/api-keys',
    adapterIds: { text: 'openai', image: 'openai' },
    defaultBaseURLs: {
      default: {
        text: 'https://api.openai.com/v1',
        image: 'https://api.openai.com/v1',
      },
    },
    supportsDynamicModels: { text: true, image: true },
    supportsRequestStyle: true,
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://console.anthropic.com/settings/keys',
    adapterIds: { text: 'anthropic' },
    defaultBaseURLs: {
      default: { text: 'https://api.anthropic.com' },
    },
    acceptedOfficialBaseURLs: {
      default: { text: ['https://api.anthropic.com', 'https://api.anthropic.com/v1'] },
    },
    supportsDynamicModels: { text: true },
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    supportedModalities: ['text', 'image', 'video'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://aistudio.google.com/apikey',
    adapterIds: { text: 'gemini', image: 'gemini', video: 'gemini' },
    defaultBaseURLs: {
      default: {
        text: 'https://generativelanguage.googleapis.com',
        image: 'https://generativelanguage.googleapis.com',
        video: 'https://generativelanguage.googleapis.com',
      },
    },
    supportsDynamicModels: { text: true, image: true, video: true },
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://platform.deepseek.com/api_keys',
    adapterIds: { text: 'deepseek' },
    defaultBaseURLs: {
      default: { text: 'https://api.deepseek.com' },
    },
    acceptedOfficialBaseURLs: {
      default: { text: ['https://api.deepseek.com', 'https://api.deepseek.com/v1'] },
    },
    supportsDynamicModels: { text: true },
  },
  zhipu: {
    id: 'zhipu',
    name: 'Zhipu AI',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    adapterIds: { text: 'zhipu' },
    defaultBaseURLs: {
      default: { text: 'https://open.bigmodel.cn/api/paas/v4' },
    },
    supportsDynamicModels: { text: true },
  },
  grok: {
    id: 'grok',
    name: 'Grok',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://console.x.ai/team/default/api-keys',
    adapterIds: { text: 'grok', image: 'grok' },
    defaultBaseURLs: {
      default: {
        text: 'https://api.x.ai/v1',
        image: 'https://api.x.ai/v1',
      },
    },
    supportsDynamicModels: { text: true, image: true },
  },
  dashscope: {
    id: 'dashscope',
    name: 'DashScope',
    supportedModalities: ['text', 'image', 'video'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://bailian.console.aliyun.com/#/api-key',
    corsRestricted: { image: true, video: true },
    adapterIds: { text: 'dashscope', image: 'dashscope', video: 'dashscope' },
    defaultBaseURLs: {
      default: {
        text: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        image: 'https://dashscope.aliyuncs.com',
        video: 'https://dashscope.aliyuncs.com',
      },
    },
    acceptedOfficialBaseURLs: {
      default: {
        text: ['https://dashscope.aliyuncs.com/compatible-mode/v1', 'https://dashscope.aliyuncs.com'],
        image: ['https://dashscope.aliyuncs.com'],
        video: ['https://dashscope.aliyuncs.com', 'https://dashscope-intl.aliyuncs.com'],
      },
    },
    supportsDynamicModels: { text: true, image: false, video: false },
    supportsRequestStyle: true,
  },
  siliconflow: {
    id: 'siliconflow',
    name: 'SiliconFlow',
    supportedModalities: ['text', 'image', 'video'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://cloud.siliconflow.cn/account/ak',
    corsRestricted: { video: true },
    adapterIds: { text: 'siliconflow', image: 'siliconflow', video: 'siliconflow' },
    defaultBaseURLs: {
      default: {
        text: 'https://api.siliconflow.cn/v1',
        image: 'https://api.siliconflow.cn/v1',
        video: 'https://api.siliconflow.cn/v1',
      },
    },
    acceptedOfficialBaseURLs: {
      default: {
        video: ['https://api.siliconflow.cn/v1', 'https://api.siliconflow.com/v1'],
      },
    },
    supportsDynamicModels: { text: true, image: true, video: true },
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://openrouter.ai/settings/keys',
    adapterIds: { text: 'openrouter', image: 'openrouter' },
    defaultBaseURLs: {
      default: {
        text: 'https://openrouter.ai/api/v1',
        image: 'https://openrouter.ai/api/v1',
      },
    },
    supportsDynamicModels: { text: true, image: true },
  },
  fal: {
    id: 'fal',
    name: 'fal.ai',
    supportedModalities: ['image', 'video'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://fal.ai/dashboard/keys',
    adapterIds: { image: 'fal', video: 'fal' },
    defaultBaseURLs: {
      default: {
        image: 'https://queue.fal.run',
        video: 'https://queue.fal.run',
      },
    },
    supportsDynamicModels: { image: false, video: false },
  },
  cloudflare: {
    id: 'cloudflare',
    name: 'Cloudflare',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey', 'accountId'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://dash.cloudflare.com/profile/api-tokens',
    corsRestricted: { text: true, image: true },
    adapterIds: { text: 'cloudflare', image: 'cloudflare' },
    defaultBaseURLs: {
      default: {
        text: 'https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1',
        image: 'https://api.cloudflare.com/client/v4',
      },
    },
    acceptedOfficialBaseURLs: {
      default: {
        text: [
          'https://api.cloudflare.com/client/v4/accounts/{accountId}/ai/v1',
          'https://api.cloudflare.com/client/v4',
        ],
        image: ['https://api.cloudflare.com/client/v4'],
      },
    },
    supportsDynamicModels: { text: true, image: false },
  },
  modelscope: {
    id: 'modelscope',
    name: 'ModelScope',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://modelscope.cn/my/myaccesstoken',
    corsRestricted: { image: true },
    adapterIds: { text: 'modelscope', image: 'modelscope' },
    defaultBaseURLs: {
      default: {
        text: 'https://api-inference.modelscope.cn/v1',
        image: 'https://api-inference.modelscope.cn/v1',
      },
    },
    supportsDynamicModels: { text: true, image: false },
  },
  'volcengine-ark': {
    id: 'volcengine-ark',
    name: 'Volcengine Ark',
    supportedModalities: ['text', 'image', 'video'],
    regions: ['cn'],
    defaultRegion: 'cn',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
    adapterIds: { text: 'volcengine-ark', image: 'seedream', video: 'ark' },
    defaultBaseURLs: {
      cn: {
        text: 'https://ark.cn-beijing.volces.com/api/v3',
        image: 'https://ark.cn-beijing.volces.com/api/v3',
        video: 'https://ark.cn-beijing.volces.com/api/v3',
      },
    },
    supportsDynamicModels: { text: true, image: false, video: false },
    supportsRequestStyle: true,
  },
  byteplus: {
    id: 'byteplus',
    name: 'BytePlus ModelArk',
    supportedModalities: ['video'],
    regions: ['intl'],
    defaultRegion: 'intl',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://console.byteplus.com/ark/region:ark+ap-southeast-1/apiKey',
    adapterIds: { video: 'byteplus' },
    defaultBaseURLs: {
      intl: {
        video: 'https://ark.ap-southeast.bytepluses.com/api/v3',
      },
    },
    supportsDynamicModels: { video: false },
  },
  minimax: {
    id: 'minimax',
    name: 'MiniMax',
    supportedModalities: ['text', 'video'],
    regions: ['cn', 'intl'],
    defaultRegion: 'intl',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: {
      cn: 'https://platform.minimax.cn/console/keys',
      intl: 'https://platform.minimax.io/user-center/basic-information/interface-key',
    },
    adapterIds: { text: 'minimax', video: 'minimax' },
    defaultBaseURLs: {
      cn: {
        text: 'https://api.minimaxi.com/v1',
        video: 'https://api.minimax.cn',
      },
      intl: {
        text: 'https://api.minimax.io/v1',
        video: 'https://api.minimax.io',
      },
    },
    acceptedOfficialBaseURLs: {
      cn: {
        text: ['https://api.minimaxi.com/v1', 'https://api.minimaxi.com', 'https://api.minimax.cn/v1', 'https://api.minimax.cn'],
        video: ['https://api.minimax.cn', 'https://api.minimaxi.com'],
      },
      intl: {
        text: ['https://api.minimax.io/v1', 'https://api.minimax.io'],
        video: ['https://api.minimax.io'],
      },
    },
    supportsDynamicModels: { text: true, video: false },
  },
  'xiaomi-mimo-token-plan': {
    id: 'xiaomi-mimo-token-plan',
    name: 'Xiaomi MiMo Token Plan',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: true,
    requiredAuthFields: ['apiKey'],
    optionalAuthFields: ['baseURL'],
    apiKeyUrl: 'https://platform.xiaomimimo.com',
    adapterIds: { text: 'xiaomi-mimo-token-plan' },
    defaultBaseURLs: {
      default: { text: 'https://token-plan-cn.xiaomimimo.com/v1' },
    },
    supportsDynamicModels: { text: true },
  },
  ollama: {
    id: 'ollama',
    name: 'Ollama',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'none',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: ['baseURL', 'apiKey'],
    corsRestricted: { text: false, image: false },
    adapterIds: { text: 'ollama', image: 'ollama' },
    defaultBaseURLs: {
      default: {
        text: 'http://localhost:11434/v1',
        image: 'http://localhost:11434/v1',
      },
    },
    acceptedOfficialBaseURLs: {
      default: {
        text: ['http://localhost:11434/v1', 'http://localhost:11434', 'http://127.0.0.1:11434/v1', 'http://127.0.0.1:11434'],
        image: ['http://localhost:11434/v1', 'http://localhost:11434', 'http://127.0.0.1:11434/v1', 'http://127.0.0.1:11434'],
      },
    },
    supportsDynamicModels: { text: true, image: true },
  },
  magpie: {
    id: 'magpie',
    name: 'Magpie',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'none',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: ['baseURL', 'apiKey'],
    adapterIds: { text: 'magpie', image: 'openai-compatible' },
    defaultBaseURLs: {
      default: {
        text: 'http://127.0.0.1:3425/v1',
        image: 'http://127.0.0.1:3425/v1',
      },
    },
    supportsDynamicModels: { text: true, image: true },
  },
  'local-gateway': {
    id: 'local-gateway',
    name: 'Local Gateway',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'none',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: ['baseURL', 'apiKey'],
    adapterIds: { text: 'openai-compatible', image: 'openai-compatible' },
    defaultBaseURLs: {
      default: {
        text: 'http://127.0.0.1:4000/v1',
        image: 'http://127.0.0.1:4000/v1',
      },
    },
    supportsCustomHeaders: true,
    supportsDynamicModels: { text: true, image: true },
    supportsRequestStyle: true,
  },
  'chrome-built-in': {
    id: 'chrome-built-in',
    name: 'Chrome Built-in AI',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'browser-builtin',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: [],
    corsRestricted: { text: false },
    adapterIds: { text: 'chrome-built-in' },
    defaultBaseURLs: {
      default: { text: '' },
    },
    supportsDynamicModels: { text: false },
    singleton: true,
  },
  'chatgpt-subscription': {
    id: 'chatgpt-subscription',
    name: 'ChatGPT',
    supportedModalities: ['text'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'oauth-subscription',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: [],
    adapterIds: { text: 'chatgpt-subscription' },
    defaultBaseURLs: {
      default: { text: 'https://api.openai.com/v1' },
    },
    supportsDynamicModels: { text: true },
    desktopOnly: true,
  },
  'openai-compatible': {
    id: 'openai-compatible',
    name: 'OpenAI Compatible',
    supportedModalities: ['text', 'image'],
    regions: ['default'],
    defaultRegion: 'default',
    authKind: 'api-key',
    requiresApiKey: false,
    requiredAuthFields: [],
    optionalAuthFields: ['baseURL', 'apiKey'],
    adapterIds: { text: 'openai-compatible', image: 'openai-compatible' },
    defaultBaseURLs: {
      default: {
        text: 'http://localhost:11434/v1',
        image: 'http://localhost:11434/v1',
      },
    },
    supportsCustomHeaders: true,
    supportsDynamicModels: { text: true, image: true },
    supportsRequestStyle: true,
  },
}

export function getProviderFamilySpec(familyId: ProviderFamilyId): ProviderFamilySpec {
  return PROVIDER_FAMILY_CATALOG[familyId]
}

export function getAdapterIdForFamily(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  modality: ModelModality,
): string | undefined {
  if (familyId === 'minimax' && modality === 'video') {
    return region === 'intl' ? 'minimax-intl' : 'minimax'
  }
  return PROVIDER_FAMILY_CATALOG[familyId].adapterIds[modality]
}

export function normalizeUrlString(raw?: string): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    const host = parsed.hostname.toLowerCase()
    const normalizedHost = (host === '127.0.0.1' || host === '[::1]' || host === '::1') ? 'localhost' : host
    const port = parsed.port ? `:${parsed.port}` : ''
    const pathname = parsed.pathname.replace(/\/+$/, '')
    return `${parsed.protocol.toLowerCase()}//${normalizedHost}${port}${pathname}`
  } catch {
    return trimmed.replace(/\/+$/, '')
  }
}

export function getDefaultBaseURLForFamily(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  modality: ModelModality,
): string {
  const spec = PROVIDER_FAMILY_CATALOG[familyId]
  const effectiveRegion = spec.regions.includes(region) ? region : spec.defaultRegion
  return spec.defaultBaseURLs[effectiveRegion]?.[modality] ?? spec.defaultBaseURLs.default?.[modality] ?? ''
}

export function isOfficialBaseURLForFamily(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  modality: ModelModality,
  baseURL?: string,
): boolean {
  const trimmed = (baseURL ?? '').trim()
  if (!trimmed) return true
  if (familyId === 'openai-compatible' || familyId === 'local-gateway') return false

  const spec = PROVIDER_FAMILY_CATALOG[familyId]
  const effectiveRegion = spec.regions.includes(region) ? region : spec.defaultRegion
  const defaultUrl = getDefaultBaseURLForFamily(familyId, effectiveRegion, modality)
  const accepted = spec.acceptedOfficialBaseURLs?.[effectiveRegion]?.[modality] ?? (defaultUrl ? [defaultUrl] : [])

  const normalizedInput = normalizeUrlString(trimmed)
  if (accepted.some((candidate) => normalizeUrlString(candidate) === normalizedInput)) {
    return true
  }
  // Cloudflare text URL may contain substituted accountId
  if (familyId === 'cloudflare' && modality === 'text') {
    return /^https:\/\/api\.cloudflare\.com\/client\/v4\/accounts\/[^/]+\/ai\/v1$/i.test(trimmed.replace(/\/+$/, ''))
  }
  return false
}

export function normalizeBaseURLForFamily(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  modality: ModelModality,
  baseURL?: string,
): string {
  if (familyId === 'ollama' || familyId === 'magpie') {
    const trimmed = (baseURL ?? '').trim()
    const fallback = getDefaultBaseURLForFamily(familyId, region, modality)
    const norm = normalizeUrlString(trimmed || fallback)
    return norm.replace(/\/v1$/i, '')
  }
  if (isOfficialBaseURLForFamily(familyId, region, modality, baseURL)) {
    return '@official'
  }
  return normalizeUrlString(baseURL)
}

export function mapLegacyProviderToFamily(
  modality: ModelModality,
  legacyProviderId: string,
  baseURL?: string,
  localServiceKind?: LocalServiceKind,
): { familyId: ProviderFamilyId; region: ConnectionRegion; adapterId: string } {
  const id = (legacyProviderId || '').trim()

  if (modality === 'image' && id === 'seedream') {
    return { familyId: 'volcengine-ark', region: 'cn', adapterId: 'seedream' }
  }
  if (modality === 'video') {
    if (id === 'ark') {
      return { familyId: 'volcengine-ark', region: 'cn', adapterId: 'ark' }
    }
    if (id === 'byteplus') {
      return { familyId: 'byteplus', region: 'intl', adapterId: 'byteplus' }
    }
    if (id === 'minimax-intl') {
      return { familyId: 'minimax', region: 'intl', adapterId: 'minimax-intl' }
    }
    if (id === 'minimax') {
      const normalized = normalizeUrlString(baseURL)
      if (normalized === 'https://api.minimax.io') {
        return { familyId: 'minimax', region: 'intl', adapterId: 'minimax-intl' }
      }
      return { familyId: 'minimax', region: 'cn', adapterId: 'minimax' }
    }
  }

  if (id === 'minimax') {
    const normalized = normalizeUrlString(baseURL)
    const isCn = normalized.includes('minimaxi.com') || normalized.includes('minimax.cn')
    return {
      familyId: 'minimax',
      region: isCn ? 'cn' : 'intl',
      adapterId: 'minimax',
    }
  }

  if (id === 'openai-compatible' || id === 'custom') {
    if (localServiceKind && localServiceKind !== 'ollama' && localServiceKind !== 'magpie') {
      return { familyId: 'local-gateway', region: 'default', adapterId: 'openai-compatible' }
    }
    return { familyId: 'openai-compatible', region: 'default', adapterId: 'openai-compatible' }
  }

  if (id in PROVIDER_FAMILY_CATALOG) {
    const familyId = id as ProviderFamilyId
    const spec = PROVIDER_FAMILY_CATALOG[familyId]
    const adapterId = getAdapterIdForFamily(familyId, spec.defaultRegion, modality) ?? id
    return { familyId, region: spec.defaultRegion, adapterId }
  }

  return {
    familyId: 'openai-compatible',
    region: 'default',
    adapterId: modality === 'text' ? 'openai-compatible' : id,
  }
}

export function resolveEffectiveEndpoint(
  connection: ProviderConnection,
  modality: ModelModality,
): ResolvedEffectiveEndpoint {
  const capability = connection.capabilities[modality]
  const override = capability?.override
  const apiKey = (override?.apiKey !== undefined ? override.apiKey : connection.auth.apiKey) ?? ''
  const accountId = override?.accountId !== undefined ? override.accountId : connection.auth.accountId
  const customHeaders = override?.customHeaders ?? connection.auth.customHeaders
  const requestStyle = override?.requestStyle ?? capability?.meta?.requestStyle
  const subscriptionRef = connection.auth.subscriptionRef

  const defaultOfficial = getDefaultBaseURLForFamily(connection.familyId, connection.region, modality)
  const rawBaseURL =
    override?.baseURL !== undefined && override.baseURL.trim() !== ''
      ? override.baseURL.trim()
      : connection.baseURL !== undefined && connection.baseURL.trim() !== ''
        ? connection.baseURL.trim()
        : defaultOfficial

  // Resolve official baseURL when connection-level baseURL is left blank or matches official root
  let baseURL = rawBaseURL
  if (
    (!override?.baseURL || !override.baseURL.trim()) &&
    isOfficialBaseURLForFamily(connection.familyId, connection.region, modality, connection.baseURL)
  ) {
    baseURL = defaultOfficial
  }

  const isOfficialBaseURL = isOfficialBaseURLForFamily(
    connection.familyId,
    connection.region,
    modality,
    baseURL,
  )

  const extraConnectionFields: Record<string, unknown> = {}
  const reservedKeys = new Set(['apiKey', 'accountId', 'customHeaders', 'subscriptionRef', 'baseURL', 'requestStyle'])
  for (const [key, value] of Object.entries(connection.auth ?? {})) {
    if (!reservedKeys.has(key) && value !== undefined) {
      extraConnectionFields[key] = value
    }
  }
  for (const [key, value] of Object.entries(override ?? {})) {
    if (!reservedKeys.has(key) && value !== undefined) {
      extraConnectionFields[key] = value
    }
  }

  return {
    baseURL,
    apiKey,
    ...(accountId !== undefined ? { accountId } : {}),
    ...(requestStyle !== undefined ? { requestStyle } : {}),
    ...(customHeaders !== undefined ? { customHeaders } : {}),
    ...(subscriptionRef !== undefined ? { subscriptionRef } : {}),
    isOfficialBaseURL,
    ...(Object.keys(extraConnectionFields).length > 0 ? { extraConnectionFields } : {}),
  }
}
