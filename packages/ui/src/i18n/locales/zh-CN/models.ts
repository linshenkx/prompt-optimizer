const messages = {
  chatgptSubscription: {
    empty: '暂无可用文本模型',
    reauthorize: '重新授权',
    connect: '连接 ChatGPT 订阅',
    title: 'ChatGPT 订阅',
    description: '连接 ChatGPT 账号，自动添加套餐中可用的文本模型。',
    continue: '使用 ChatGPT 继续',
    models: '{count} 个文本模型',
    unsynced: '账号已连接，请刷新模型目录。',
    waiting: '请在浏览器中完成授权。',
    refresh: '刷新模型',
    switchAccount: '切换账号',
    usage: '管理用量',
    disconnect: '断开连接',
    welcome: '使用这些模型会消耗所选 ChatGPT 套餐的额度。你可以在 ChatGPT 中管理用量。',
    usingPlan: '使用 ChatGPT 套餐',
    sessionOnly: '系统凭据存储不可用，此连接仅在本次会话有效。',
    permissionRequired: '请授权使用 ChatGPT 套餐后再获取模型。',
    reconnect: '请重新连接 ChatGPT 账号。',
    authorizationFailed: '未能完成 ChatGPT 授权。',
    cancelled: '已取消授权或请求。',
    catalogFailed: '模型目录同步失败，请重试。',
    modelUnavailable: '该账号当前无法使用此模型。',
    usageLimit: '此应用已触及 ChatGPT 用量上限，可前往「管理用量」查看详情。',
    ineligible: '该账号或工作区目前无法在此应用中使用 ChatGPT 套餐。',
    usageUnavailable: 'ChatGPT 套餐用量暂时不可用，请稍后重试。',
    unsupported: '该模型不支持此次请求的能力。',
    incomplete: '回复未完成，连接已结束。',
    requestFailed: 'ChatGPT 请求失败，请重试。',
    revocationUnconfirmed: '已在本机断开连接，尚未确认远端撤销。',
  },
  localParameters: { scope: '参数仅对当前选择生效', reasoning: '思考强度', default: '默认', defaultWithValue: '默认（{value}）', effort: { none: '关闭', minimal: '极低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' }, title: '模型参数', thinking: '思考', more: '参数', moreOptions: '其他参数…', reset: '恢复默认', resetParameter: '恢复继承', inherit: '跟随配置（{value}）', automatic: '自动' },
  localDiscovery: {
    cliproxyapiApiKeyHint: '若 CLIProxyAPI 已启用认证，请填写客户端 API Key（非管理密钥）',
    apiKeyHint: '若 {name} 已启用认证，请填写 API 密钥',
    magpieApiKeyHint: '填写 Magpie 网关密钥后获取模型',
    downloadable: ' · 需下载',
    downloading: ' · 下载中',
    "found": "已发现：",
    "create": "快捷新建 {name} 提供商"
  },
  networkSettings: {
    title: '网络设置',
    description: '统一设置文本和图片模型的连接方式，包括获取模型、连接测试和生成。',
    mode: '连接方式', system: '跟随系统（默认）', direct: '全部直连', manual: '手动代理',
    proxyUrl: 'HTTP 代理地址',
    proxyHint: '例如 http://127.0.0.1:7890。首版支持 HTTP 代理，不支持代理账号密码。',
    advanced: '高级选项', bypassRules: '直连地址',
    bypassPlaceholder: 'llm.company.com\n*.company.com',
    bypassHint: '每行一个域名，支持 *.company.com 匹配子域名，最多 100 条。命中后直接连接；本地和私网 IP 默认直连。',
    activeMode: '当前生效：{mode}',
    localOnly: '仅此电脑的桌面端生效，不影响更新下载和云备份，不随模型备份导出。保存后重启生效。',
    pendingRestart: '设置已保存，重启应用后生效。当前连接仍使用原设置。',
    restartLater: '稍后重启', restartNow: '立即重启',
    restartConfirm: '重启应用以应用网络设置。请先完成当前编辑；正在进行模型调用时无法重启。',
    lastTest: '最近一次连接测试：{route}',
    routes: { direct: '直连', 'system-proxy': '系统代理', 'manual-proxy': '手动代理', none: '未发起网络请求' },
    errors: {
      invalidMode: '请选择有效的连接方式。',
      invalidProxy: '请输入有效的 HTTP 代理地址，不能包含账号、密码、路径或查询参数。',
      invalidRules: '直连地址应为域名或 *.域名，每行一条，最多 100 条。',
      loadFailed: '读取网络设置失败，请关闭后重试。', saveFailed: '保存网络设置失败，请重试。',
      restartFailed: '重启失败，请手动关闭并重新打开应用。',
      busy: '正在调用模型，请等待完成后再重启。', restarting: '应用正在重启，请稍后重试。',
      unsupportedSystemProxy: '系统返回了不支持的代理类型，请使用 HTTP 代理或检查系统代理设置。',
    },
  },
  "modelManager": {
    localProviderHelp: {
      serviceTitle: '{name} 连接说明',
      services: {
        cliproxyapi: {
          setup: '先在 CLIProxyAPI 配置上游账号或提供商；服务已启动不代表已有可调用模型。',
          auth: '填写 CLIProxyAPI 接受的客户端 API Key：新版配置为 access.api-keys，旧版为 api-keys。这里不使用管理密钥或上游账号密钥。未启用客户端认证时可留空。',
          web: '获取模型后选择返回的完整模型 ID，保留前缀。网页连接失败时，检查服务或反向代理的跨域设置；增加密钥不能解决跨域问题。',
        },
        litellm: {
          setup: '连接 LiteLLM Proxy 网关，使用网关配置的模型名称或别名。仅安装 LiteLLM 库不会启动网关。',
          auth: '网关启用认证时，填写管理员分配的 LiteLLM Virtual Key；上游模型厂商密钥应配置在网关中。未启用认证时可留空。',
          web: '模型能否调用取决于密钥权限和网关路由。网页连接失败时，检查网关及反向代理是否允许当前网页来源。',
        },
        llamacpp: {
          setup: '需要运行 llama-server 并加载可用于对话的模型；llama-cli 命令行程序本身不提供此 API。',
          auth: '默认无需 API Key。若服务通过 --api-key、--api-key-file 或环境变量设置了密钥，请填写对应值。',
          web: '模型加载完成后再获取列表。若网页跨域受限，检查 --cors-origins 是否允许当前来源；部分工具/Agent 模式会将默认来源限制为 localhost。',
        },
      },
      magpieHint: '连接本机 Magpie 网关。网页访问需要有效的网关密钥，可展开 API 密钥下方说明获取。',
      ollamaHint: '连接本机 Ollama，默认无需 API Key。先启动 Ollama 并下载模型，再获取模型列表。',
      magpieKeyPlaceholder: '填写 Magpie 网关密钥（仅密钥本身，不加 Bearer）',
      ollamaKeyPlaceholder: '本地 Ollama 默认无需填写',
      magpieTitle: '如何获取网关密钥？',
      ollamaTitle: 'API Key 与网页连接说明',
      system: '操作系统', powershell: '在 PowerShell 中执行：', terminal: '在终端中执行：',
      copyCommand: '复制命令', copyFailed: '复制失败，请选中命令手动复制。',
      magpieIntro: '以下命令会新建一个名为 Prompt Optimizer 的网关密钥，并显示完整密钥；不会读取已有密钥。',
      magpieAfter: '将输出的 sk-magpie-key-… 完整粘贴到 API 密钥输入框，再获取模型列表。不要添加 Bearer 前缀；magpie 占位值不能用于网页认证。',
      windowsPath: '命令使用 Windows 默认安装路径；若修改过安装位置，请替换为实际的 magpie-cli.exe 路径。',
      unixPath: '需要已安装 Magpie，并能在终端运行 magpie。若提示找不到命令，请使用实际的可执行文件路径。',
      magpieCors: '网页访问还需在 Magpie 的网页来源白名单中放行当前网页来源。本机访问无需开启局域网共享。',
      ollamaAuth: '本地 Ollama 默认不要求密钥，留空即可；若使用启用了认证的反向代理，请填写代理要求的密钥。',
      ollamaCors: 'Ollama 默认允许 localhost、127.0.0.1 等本机网页来源。线上网页跨域受限时，将网页来源加入 OLLAMA_ORIGINS，保留已有条目并重启 Ollama。来源包含协议、域名和端口，不含路径；填写 API Key 不能解决跨域问题。',
      currentOrigin: '当前网页来源：', docs: '查看官方说明',
    },
    "title": "模型连接",
    "noConnections": "暂无连接",
    "videoConnections": "视频",
    "defaultModelValue": "默认模型 · {model}",
    "textModels": "文本",
    "imageModels": "图像",
    "functionModels": "默认模型",
    "functions": "默认",
    "modelList": "连接列表",
    "testConnection": "测试连接",
    "editModel": "编辑连接",
    "deleteModel": "删除",
    "displayName": "连接名称",
    "enabled": "启用",
    "enabledStatus": "启用状态",
    "modelKey": "连接标识",
    "apiUrl": "API地址",
    "apiUrlHint": "示例：https://api.example.com/v1；多数提供商地址通常以 /v1 结尾",
    "apiUrlHintAriaLabel": "显示 API 地址说明",
    "defaultModel": "默认模型",
    "selectModel": "选择模型",
    "clickToFetchModels": "点击箭头获取模型列表",
    "apiKey": "API密钥",
    "getApiKey": "获取API密钥",
    "addModel": "添加连接",
    "addImageModel": "添加图像连接",
    "provider": {
      "section": "提供商配置",
      "label": "提供商",
      "placeholder": "选择提供商",
      "more": "更多",
      "openaiCompatibleCustomLabel": "OpenAI 兼容（自定义）",
      "openaiHint": "官方 OpenAI API 入口。如果你想接入自定义 Base URL、第三方兼容服务或本地模型，请选择“OpenAI 兼容（自定义）”。",
      "customApiHint": "用于接入自定义 OpenAI 兼容接口。你可以配置 Base URL、自定义模型名，并选择 Chat Completions 或 Responses 请求风格。",
      "dashscopeHint": "阿里百炼已支持 OpenAI 兼容的 Chat Completions 与 Responses 接口。当前可直接在这里切换请求风格进行使用。",
      "xiaomiMimoHint": "默认使用小米 MiMo Token Plan 中国区地址：https://token-plan-cn.xiaomimimo.com/v1。也可按订阅管理页改为新加坡 https://token-plan-sgp.xiaomimimo.com/v1 或阿姆斯特丹 https://token-plan-ams.xiaomimimo.com/v1。环境变量预置使用 VITE_MIMO_TOKEN_PLAN_*。",
      "minimaxHint": "默认地址是 MiniMax 海外 OpenAI 兼容接口。国内用户请将 API 地址改为 https://api.minimaxi.com/v1；这里不要使用 MiniMax 的 Anthropic 格式地址。",
      "chromeBuiltInHint": "使用当前浏览器的本地 Gemini Nano 模型，无需 API 地址或密钥。首次使用可能需要点击下载；可用语言和设备要求取决于 Chrome 版本。本项目目前默认按英语能力创建会话。"
    },
    "chromeBuiltIn": {
      "downloadAction": "下载/准备本地模型",
      "recheckAction": "重新检测",
      "preparing": "正在准备 Chrome 本地模型...",
      "ready": "Chrome 本地模型已可用",
      "prepareFailed": "准备 Chrome 本地模型失败：{error}",
      "statusWithError": "{status}（{error}）",
      "title": {
        "checking": "正在检测 Chrome 本地 AI",
        "available": "Chrome 本地 AI 已可用",
        "downloadable": "需要下载 Chrome 本地模型",
        "downloading": "Chrome 正在下载本地模型",
        "unavailable": "当前环境暂不支持",
        "api-missing": "当前浏览器没有 Chrome Prompt API"
      },
      "status": {
        "checking": "正在检查浏览器是否提供 Prompt API 以及本地模型是否已准备好。",
        "available": "可以直接使用，无需填写 API 地址或密钥。当前会按英语输出能力创建会话；可用语言以当前 Chrome 版本为准。",
        "downloadable": "你的 Chrome 支持该能力，但本地模型尚未下载。只有点击下方按钮后，才会请求 Chrome 下载模型。",
        "downloading": "Chrome 正在下载模型。下载可能需要一些时间，完成后可以直接测试或保存启用。",
        "unavailable": "当前浏览器、设备、用户配置或企业策略可能不支持该能力。你仍然可以配置其他文本模型提供商。",
        "api-missing": "请在支持 Prompt API 的桌面 Chrome 中，通过 HTTPS 或本机 localhost 地址打开 Web 版。桌面应用不会借用已安装 Chrome 的内置 AI；浏览器或设备不支持时，请选择其他模型。"
      }
    },
    "connection": {
      "accountId": "账户 ID",
      "requestStyle": "请求风格",
      "requestStyleOptions": {
        "chatCompletions": "Chat Completions",
        "responses": "Responses"
      }
    },
    "customHeaders": {
      "label": "自定义请求头",
      "namePlaceholder": "Header 名称，如 x-auth-token",
      "valuePlaceholder": "Header 值",
      "add": "添加请求头",
      "validationError": "自定义请求头配置无效：{details}",
      "validation": {
        "invalid-name": "Header 名称格式无效",
        "forbidden-name": "该 Header 由客户端或浏览器管理，不能覆盖",
        "missing-value": "Header 值不能为空",
        "invalid-value": "Header 值必须是文本、数字或布尔值"
      }
    },
    "model": {
      "section": "默认模型"
    },
    "advancedParameters": {
      "title": "默认参数",
      "configuredCount": "已设置 {count} 项",
      "noParamsConfigured": "未配置高级参数",
      "customParam": "自定义",
      "advancedTag": "高级",
      "add": "添加参数",
      "select": "选择参数",
      "selectTitle": "添加高级参数",
      "custom": "自定义参数",
      "customKeyPlaceholder": "输入参数名称",
      "customValuePlaceholder": "输入参数值",
      "stopSequencesPlaceholder": "输入停止序列（逗号分隔）",
      "unitLabel": "单位",
      "currentProvider": "当前提供商",
      "customProvider": "自定义",
      "availableParams": "个可选参数",
      "noAvailableParams": "无可选参数",
      "validation": {
        "unknownParam": "参数定义不存在",
        "customKeyRequired": "参数名称不能为空",
        "customValueRequired": "参数值不能为空",
        "duplicateParam": "参数已存在",
        "dangerousParam": "此参数名称包含潜在危险字符，不允许使用",
        "invalidNumber": "参数值必须是有效的{type}",
        "belowMin": "参数值不能小于 {min}",
        "aboveMax": "参数值不能大于 {max}",
        "mustBeInteger": "参数值必须是整数"
      },
      "formatJson": "JSON",
      "formatString": "字符串",
      "parsedAsObject": "已解析为 Object ✓",
      "invalidJson": "无效 JSON，将作为字符串发送"
    },
    "modelKeyPlaceholder": "请输入模型标识",
    "displayNamePlaceholder": "输入连接名称",
    "apiUrlPlaceholder": "https://api.example.com/v1",
    "defaultModelPlaceholder": "输入或选择模型名称",
    "apiKeyPlaceholder": "请输入API密钥（可选）",
    "modelKeyRequired": "模型标识不能为空",
    "modelKeyReserved": "连接标识“{id}”由提供商预设使用，请换一个标识。",
    "modelKeyAlreadyExists": "模型标识“{id}”已存在，请换一个标识",
    "modelIdGenerateFailed": "生成唯一的模型标识失败，请重试",
    "deleteConfirm": "删除此连接？",
    "testing": "正在测试连接...",
    "testSuccess": "{provider}连接测试成功",
    "testFailed": "{provider}连接测试失败：{error}",
    "updateSuccess": "更新成功",
    "updateFailed": "更新失败：{error}",
    "addSuccess": "添加成功",
    "addFailed": "添加失败：{error}",
    "createSuccess": "创建成功",
    "createFailed": "创建失败：{error}",
    "enableSuccess": "启用成功",
    "enableFailed": "启用失败：{error}",
    "disableSuccess": "禁用成功",
    "disableFailed": "禁用失败：{error}",
    "cloneModel": "复制",
    "cloneSuccess": "连接已复制",
    "cloneFailed": "复制连接失败",
    "deleteSuccess": "删除成功",
    "deleteFailed": "删除失败：{error}",
    "toggleFailed": "切换失败：{error}",
    "fetchModelsSuccess": "成功获取 {count} 个模型",
    "loadingModels": "正在加载模型选项...",
    "noModelsAvailable": "没有可用模型",
    "fetchModelsFailed": "获取模型列表失败：{error}",
    "fetchModelsFallback": "获取模型列表失败：{error}（已回退到默认的 {count} 个模型）",
    "needApiKeyAndBaseUrl": "请先填写API地址和密钥",
    "needBaseUrl": "请先填写API地址",
    "corsRestrictedTag": "CORS受限",
    "corsRestrictedConfirm": "{provider} 存在浏览器CORS跨域限制，Web端连接测试可能会失败。\n\n这不代表API Key有问题，而是浏览器安全策略阻止了请求。\n建议下载桌面版APP使用，或确保该提供商支持浏览器直连。\n\n是否继续测试？",
    "errors": {
      "crossOriginConnectionFailed": "跨域连接失败，请检查网络连接",
      "connectionFailed": "连接失败，请检查API地址和网络连接",
      "missingV1Suffix": "API地址格式错误，OpenAI兼容API需要包含\"/v1\"后缀",
      "invalidResponseFormat": "API返回格式不兼容，请检查API服务是否为OpenAI兼容格式",
      "emptyModelList": "API返回空的模型列表，该服务可能没有可用模型",
      "apiError": "API错误：{error}"
    },
    "disabled": "已禁用",
    "capabilities": {
      "tools": "工具调用",
      "reasoning": "推理模式",
      "vision": "视觉理解"
    },
    "testConnectionAriaLabel": "测试连接到{name}",
    "editModelAriaLabel": "编辑模型{name}",
    "enableModelAriaLabel": "启用模型{name}",
    "disableModelAriaLabel": "禁用模型{name}",
    "deleteModelAriaLabel": "删除模型{name}",
    "displayNameAriaLabel": "模型显示名称",
    "apiUrlAriaLabel": "模型API地址",
    "defaultModelAriaLabel": "默认模型名称",
    "apiKeyAriaLabel": "API密钥",
    "cancelEditAriaLabel": "取消编辑模型",
    "saveEditAriaLabel": "保存模型修改",
    "cancelAddAriaLabel": "取消添加模型",
    "confirmAddAriaLabel": "确认添加模型",
    "quickSetup": {
      "eyebrow": "快速开始 · 仅需 1 步",
      "title": "连接 AI 模型即可开始",
      "reasonLlmLabel": "用 AI 优化 AI",
      "reasonLlmText": "需要调用大模型重写提示词，并实测优化前后的回答",
      "reasonLocalLabel": "开源免费 · 本地直连",
      "reasonLocalText": "不收服务费，Key 仅存在你的浏览器并直连官方接口",
      "providerHint": "推荐新手，国内直连稳定",
      "apiKeyLabel": "DeepSeek API Key",
      "apiKeyPlaceholder": "粘贴你的 DeepSeek API Key（sk-...）",
      "getApiKey": "获取 Key",
      "verifyAndEnable": "验证并开始使用",
      "verifying": "正在验证连接...",
      "saveAnyway": "仍要保存并启用",
      "otherModels": "配置其他模型",
      "otherModelsHint": "OpenAI / Gemini / 本地 Ollama 等",
      "later": "稍后配置",
      "workflowTitle": "配置完成后，自动展开对比工作台",
      "step1Title": "1. 自动重写",
      "step1Desc": "输入一句想法，AI 补全结构与约束",
      "step2Title": "2. A/B 对比",
      "step2Desc": "同屏对比优化前后的真实回答",
      "step3Title": "3. 迭代精调",
      "step3Desc": "按反馈微调版本，持续打磨效果",
      "successMessage": "DeepSeek 已启用并自动选中，可以开始优化了",
      "apiKeyRequired": "请先输入 DeepSeek API Key",
      "verifyFailed": "连接验证失败：{error}",
      "localDetected": "检测到本机 {name}，点击直连"
    },
    "providerConnections": "服务商",
    "providerModels": {
      "addConnection": "添加服务商",
      "searchPlaceholder": "搜索服务商或模型...",
      "filterAll": "全部",
      "filterEnabled": "已启用",
      "filterDisabled": "已禁用",
      "filterModalityAll": "全部类型",
      "configuredSection": "已配置服务商",
      "localSection": "发现的本机服务",
      "emptyList": "尚未配置模型服务商，点击右上角添加连接。",
      "selectPrompt": "请在左侧选择一个服务商连接，或点击添加新连接。",
      "connectionName": "连接名称",
      "connectionNamePlaceholder": "例如：OpenAI 个人账号",
      "sharedCredentials": "共享连接凭据",
      "regionLabel": "服务区域",
      "regionCn": "中国大陆",
      "regionIntl": "国际 / Global",
      "apiKeyLabel": "API Key",
      "apiKeyRequiredPlaceholder": "粘贴你的 API Key",
      "apiKeyOptional": "API Key（可选）",
      "getApiKey": "获取 Key",
      "accountIdLabel": "Account ID",
      "accountIdPlaceholder": "输入 Cloudflare Account ID",
      "baseUrlLabel": "接口地址（Base URL）",
      "baseUrlOfficialPlaceholder": "留空即使用官方默认端点",
      "baseUrlHint": "留空时各模态自动使用对应官方端点；填写自定义地址将作为多模态共享基址。",
      "customHeaders": "自定义请求头",
      "customHeadersPlaceholder": "{'{'}\"X-Custom-Header\": \"value\"{'}'}",
      "capabilitiesTitle": "多模态能力挂载",
      "modalityText": "文本",
      "modalityImage": "图像",
      "modalityVideo": "视频",
      "modalityBadgeText": "文",
      "modalityBadgeImage": "图",
      "modalityBadgeVideo": "视",
      "effectiveEndpoint": "实际端点：{url}",
      "modelsHeading": "已挂载模型",
      "addModelPlaceholder": "选择模型，或输入多个模型 ID（逗号分隔）",
      "addModelButton": "添加模型",
      "fetchModels": "拉取模型",
      "defaultTag": "默认",
      "setDefault": "设为默认",
      "customWireModel": "接入点 / 实际模型 ID 覆写",
      "customWireModelPlaceholder": "可选自定义接入点 ID",
      "modalityOverride": "单模态端点/凭据覆写（可选）",
      "overrideBaseUrlPlaceholder": "默认继承连接 Base URL",
      "overrideApiKeyPlaceholder": "默认继承连接 API Key",
      "requestStyleLabel": "接口协议",
      "testConnection": "测试连接",
      "testingConnection": "测试中...",
      "testModality": "测试",
      "probeModelsSuccess": "连接成功（发现 {count} 个模型，{ms}ms）",
      "probeSuccess": "连接成功（{ms}ms）",
      "probeFailed": "测试失败：{error}",
      "saveConnection": "保存连接",
      "discardChanges": "取消改动",
      "unsavedChanges": "有未保存更改",
      "duplicate": "复制",
      "delete": "删除",
      "backToList": "返回列表",
      "pickerTitle": "添加模型服务商连接",
      "pickerMultiModal": "多模态云端服务商",
      "pickerTextCloud": "文本云端服务商",
      "pickerLocalCustom": "本机网关与自定义兼容接口",
      "extensionVideoReadonly": "Chrome 扩展暂不支持视频生成，原有视频配置已安全保留，保存时不会丢失。",
      "oauthManagedNotice": "由桌面端 ChatGPT OAuth 会话托管，授权令牌加密存放且不随备份导出。",
      "chromeBuiltInNotice": "通过浏览器内置 Chrome Prompt API 本地运行，无需 API Key。",
      "localConnect": "连接",
      "discoveredBadge": "已发现",
      "saveSuccess": "服务商连接已保存",
      "deleteSuccess": "服务商连接已删除",
      "cloneSuccess": "服务商连接已复制",
      "savedLegacyHint": "兼容 ID：{id}",
      "testModelAction": "实测",
      "paramsAction": "参数",
      "overrideAction": "端点覆写",
      "effectiveEndpointShort": "实际端点：",
      "overrideBaseUrlLabel": "单模态接口地址",
      "overrideApiKeyLabel": "单模态 API Key",
      "noModelsInModality": "当前模态下尚未添加模型。",
      "modalityNotEnabled": "当前服务商尚未开启此模态能力。",
      "enableModalityAction": "启用此模态",
      "probeModelsShort": "{count} 个模型 · {ms}ms",
      "probeOkShort": "连通 · {ms}ms",
      "invalidHeadersHint": "请先修正无效的自定义请求头后再保存",
      "savedStateHint": "已保存",
      "pickerSearchPlaceholder": "搜索服务商名称...",
      "pickerFilterLocal": "本机与自定义",
      "unsavedChangesTitle": "有未保存的更改",
      "unsavedChangesConfirm": "当前服务商连接有未保存的更改，是否放弃并继续？",
      "keepEditing": "继续编辑",
      "protocolLabel": "接口协议",
      "protocolOpenAIChat": "OpenAI 兼容",
      "protocolOpenAIResponses": "OpenAI Responses",
      "protocolAnthropic": "Anthropic 兼容",
      "protocolGemini": "Gemini 兼容",
      "detectProtocol": "检测协议",
      "detectingProtocol": "检测中...",
      "detectProbeModelPlaceholder": "试用模型（留空自动探测）",
      "detectSuccess": "已识别为 {protocol}（{ms}ms）",
      "detectSuccessFixedUrl": "已识别为 {protocol}，并自动修正地址为 {url}（{ms}ms）",
      "detectAuthRejected": "已识别为 {protocol} 并修正地址，但 API Key 验证未通过（401/403）。",
      "detectFailed": "未能识别兼容协议：{error}",
      "detectToastFixedUrl": "已识别接口协议并自动修正 Base URL",
      "testAllModelsAction": "逐个实测",
      "batchModelsAdded": "已批量添加 {count} 个模型",
      "batchTestSummary": "逐个实测完成：{passed}/{total} 个通过",
      "pickerCustomShortcut": "自定义服务商",
      "pickerSubscriptionGroup": "订阅账号",
      "pickerOfficialGroup": "官方服务商",
      "pickerAggregatorGroup": "聚合中转",
      "pickerAggregatorSubtitle": "一个密钥，多家模型",
      "modalityCustomEndpointToggle": "此模态单独配置地址 / 密钥",
      "advancedConnectionToggle": "高级"
    }
  },
  "functionModel": {
    "introHint": "未单独指定时，文本分析与评估默认复用当前优化模型；图像反推与视频理解需在此指定支持多模态的模型。",
    "currentModel": "当前模型：{model}",
    "changeModel": "切换",
    "evaluationModel": "评估模型",
    "evaluationModelPlaceholder": "默认：跟随全局优化模型",
    "evaluationModelUnavailable": "已设置的评估模型已停用或删除，将按默认顺序选择可用模型。",
    "saveFailed": "功能模型设置保存失败，请重试",
    "loadFailed": "功能模型设置加载失败，请重试",
    "evaluationModelHint": "用于提示词质量分析、结果评估及变量提取与生成。单独选择后优先使用此模型；未设置时跟随全局优化模型，没有全局优化模型时再使用测试模型。",
    "imageRecognitionModel": "图像识别模型",
    "videoUnderstandingModel": "视频理解模型",
    "videoUnderstandingModelHint": "选择用来从参考视频反推提示词的文本模型。视频输入能力取决于所选模型和接口。",
    "videoUnderstandingModelUnavailable": "已设置的视频理解模型已停用或删除，请重新启用或选择其他模型。",
    "noVideoUnderstandingModel": "请先在「模型连接 → 功能默认」中设置视频理解模型",
    "imageRecognitionModelHint": "用于从图片提取 JSON 提示词和变量初始值，需单独设置",
    "imageRecognitionModelUnavailable": "已设置的图片识别模型已停用或删除，请启用该模型或选择其他模型。",
    "noImageRecognitionModel": "请先在「模型连接 → 功能默认」中设置图像识别模型",
    "unsupportedImageRecognitionModel": "当前图像识别模型暂不支持图片提取：{provider}"
  },
  "model": {
    "selector": {
      "textGeneration": "文本生成",
      "imageGeneration": "图像生成",
      "videoGeneration": "视频生成",
      "clear": "清除选择",
      "useCustom": "使用“{model}”",
      "followDefault": "跟随默认优化模型",
      "choose": "选择连接和模型",
      "search": "搜索连接或模型",
      "configuration": "连接",
      "more": "更多模型（{count}）",
      "back": "返回全部连接",
      "loading": "正在获取模型…",
      "retry": "获取失败，点击重试",
      "empty": "没有匹配的模型",
      "manage": "管理连接"
    },
    "select": {
      "placeholder": "请选择模型",
      "configure": "配置模型",
      "noModels": "请添加连接",
      "noAvailableModels": "暂无可用模型"
    },
    "quickSwitch": {
      "title": "切换当前模型",
      "placeholder": "选择模型",
      "modelTagTitle": "点击切换当前配置的模型",
      "fetchFailed": "获取在线模型列表失败：{error}，可继续选择本地默认模型。",
      "updateSuccess": "已切换为 {model}",
      "updateFailed": "切换模型失败：{error}"
    },
    "manager": {
      "displayName": "例如: 自定义模型",
      "apiUrl": "API 地址",
      "defaultModel": "默认模型名称",
      "modelNamePlaceholder": "例如: gpt-3.5-turbo"
    }
  },
  "params": {
    "temperature": {
      "label": "温度 (Temperature)",
      "description": "控制随机性：较低的值（例如0.2）使输出更集中和确定，较高的值（例如0.8）使其更随机。"
    },
    "top_p": {
      "label": "Top P (核心采样)",
      "description": "核心采样。仅考虑累积概率达到Top P阈值的Token。例如，0.1表示仅考虑构成最高10%概率质量的Token。"
    },
    "max_tokens": {
      "label": "最大Token数",
      "description": "在补全中生成的最大Token数量。"
    },
    "presence_penalty": {
      "label": "存在惩罚 (Presence Penalty)",
      "description": "介于-2.0和2.0之间的数字。正值会根据新Token是否已在文本中出现来惩罚它们，增加模型谈论新主题的可能性。"
    },
    "frequency_penalty": {
      "label": "频率惩罚 (Frequency Penalty)",
      "description": "介于-2.0和2.0之间的数字。正值会根据新Token在文本中已出现的频率来惩罚它们，降低模型逐字重复相同行的可能性。"
    },
    "timeout": {
      "label": "超时时间 (毫秒)",
      "description_openai": "OpenAI客户端连接的请求超时时间（毫秒）。"
    },
    "maxOutputTokens": {
      "label": "最大输出Token数",
      "description": "模型在单个响应中可以输出的最大Token数。"
    },
    "top_k": {
      "label": "Top K (K选顶)",
      "description": "将下一个Token的选择范围限制为K个最可能的Token。有助于减少无意义Token的生成。"
    },
    "candidateCount": {
      "label": "候选数量",
      "description": "返回的生成响应数量。必须介于1和8之间。"
    },
    "stopSequences": {
      "label": "停止序列",
      "description": "遇到时将停止输出生成的自定义字符串。用逗号分隔多个序列。"
    },
    "thinkingBudget": {
      "label": "思考预算",
      "description": "分配给模型思考过程的最大令牌数(仅 Gemini 2.5+)。范围：1-8192 令牌。"
    },
    "includeThoughts": {
      "label": "包含思考过程",
      "description": "是否在响应中包含模型的思考过程(仅 Gemini 2.5+)。启用后可以看到模型的推理步骤。"
    },
    "reasoning_effort": {
      "label": "推理强度",
      "description": "控制支持思考模式的模型投入的推理强度。"
    },
    "deepseek": {
      "thinking_type": {
        "label": "思考模式",
        "description": "控制 DeepSeek 思考模式，会作为 thinking.type 发送到 API 请求中。",
        "disabled": "关闭",
        "enabled": "开启"
      }
    },
    "tokens": {
      "unit": "令牌"
    },
    "size": {
      "label": "图像尺寸",
      "description": "生成图像的分辨率/尺寸，如 1024x1024"
    },
    "quality": {
      "label": "图像质量",
      "description": "生成图像的质量等级：auto（自动）、high（高质量）、medium（中等）、low（低质量）"
    },
    "background": {
      "label": "背景透明度",
      "description": "设置图像背景：auto（自动）、transparent（透明）、opaque（不透明）"
    },
    "imageSize": {
      "label": "图像尺寸",
      "description": "生成图像的分辨率/尺寸，如 1024x1024"
    },
    "steps": {
      "label": "迭代步数",
      "description": "扩散/推理迭代次数，步数越多通常质量越高但更慢"
    },
    "guidance": {
      "label": "引导强度",
      "description": "提示词遵循强度，值越大越贴近提示"
    },
    "cfg": {
      "label": "CFG强度",
      "description": "无分类器引导强度，用于控制生成图像与提示词的匹配程度（仅Qwen-Image模型）"
    },
    "negativePrompt": {
      "label": "负向提示词",
      "description": "不希望图像出现的内容或风格"
    },
    "responseFormat": {
      "label": "响应格式",
      "description": "返回图片的格式（URL 或 Base64 编码）"
    },
    "outputFormat": {
      "label": "输出格式",
      "description": "指定生成图像的文件格式（如 PNG、JPEG 或 WebP）"
    },
    "watermark": {
      "label": "水印",
      "description": "是否在生成的图像上添加水印"
    },
    "sequentialGeneration": {
      "label": "序列生成",
      "description": "控制序列图像生成模式（支持的模型）"
    },
    "tools": {
      "label": "工具",
      "description": "5.0 系列扩展工具列表，每行一个工具名"
    },
    "seed": {
      "label": "随机种子",
      "description": "用于控制生成结果的随机数种子，相同种子产生相同结果"
    },
    "enable_thinking": {
      "label": "启用思考",
      "description": "启用思考模式，让模型进行推理（仅支持部分模型）"
    },
    "thinking_budget": {
      "label": "思考Token预算",
      "description": "分配给思考过程的最大Token数，用于限制推理长度"
    },
    "enable_search": {
      "label": "启用联网搜索",
      "description": "启用联网搜索功能，让模型获取实时信息（仅支持部分模型）"
    },
    "max_completion_tokens": {
      "label": "最大补全Token数",
      "description": "在补全中生成的最大Token数量（推荐使用，替代 max_tokens）。范围：1-1,000,000。"
    },
    "logprobs": {
      "label": "返回对数概率",
      "description": "是否在响应中返回输出Token的对数概率信息。启用后可以看到模型对每个Token的置信度。"
    },
    "top_logprobs": {
      "label": "Top对数概率数量",
      "description": "返回每个Token位置上概率最高的N个备选Token及其对数概率。范围：0-20。需要先启用 logprobs。"
    },
    "n": {
      "label": "生成数量",
      "description": "为每个输入生成多少个补全结果。范围：1-128。注意：生成多个结果会消耗更多Token配额。"
    }
  }
} as const;

export default messages;
