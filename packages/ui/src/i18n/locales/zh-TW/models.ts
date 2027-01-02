const messages = {
  chatgptSubscription: {
    empty: '暫無可用文字模型',
    reauthorize: '重新授權',
    connect: '連接 ChatGPT 訂閱',
    title: 'ChatGPT 訂閱',
    description: '連接 ChatGPT 帳號，自動加入方案中可用的文字模型。',
    continue: '使用 ChatGPT 繼續',
    models: '{count} 個文字模型',
    unsynced: '帳號已連接，請重新整理模型清單。',
    waiting: '請在瀏覽器中完成授權。',
    refresh: '重新整理模型',
    switchAccount: '切換帳號',
    usage: '管理用量',
    disconnect: '中斷連線',
    welcome: '使用這些模型會消耗所選 ChatGPT 方案的額度。你可以在 ChatGPT 中管理用量。',
    usingPlan: '使用 ChatGPT 方案',
    sessionOnly: '系統憑證儲存空間無法使用，此連線僅在本次工作階段有效。',
    permissionRequired: '請授權使用 ChatGPT 方案後再取得模型。',
    reconnect: '請重新連接 ChatGPT 帳號。',
    authorizationFailed: '未能完成 ChatGPT 授權。',
    cancelled: '已取消授權或請求。',
    catalogFailed: '模型清單同步失敗，請重試。',
    modelUnavailable: '該帳號目前無法使用此模型。',
    usageLimit: '此應用程式已達 ChatGPT 用量上限，可前往「管理用量」查看詳情。',
    ineligible: '該帳號或工作區目前無法在此應用程式中使用 ChatGPT 方案。',
    usageUnavailable: '暫時無法使用 ChatGPT 方案用量，請稍後重試。',
    unsupported: '該模型不支援此次請求的功能。',
    incomplete: '回覆尚未完成，連線已結束。',
    requestFailed: 'ChatGPT 請求失敗，請重試。',
    revocationUnconfirmed: '已在本機中斷連線，尚未確認遠端撤銷。',
  },
  localParameters: { scope: '參數僅對目前選擇生效', reasoning: '思考強度', default: '預設', defaultWithValue: '預設（{value}）', effort: { none: '關閉', minimal: '極低', low: '低', medium: '中', high: '高', xhigh: '很高', max: '最高' }, title: '模型參數', thinking: '思考', more: '參數', moreOptions: '其他參數…', reset: '恢復預設', resetParameter: '恢復繼承', inherit: '跟隨設定（{value}）', automatic: '自動' },
  localDiscovery: {
    cliproxyapiApiKeyHint: '若 CLIProxyAPI 已啟用驗證，請填寫用戶端 API Key（非管理金鑰）',
    apiKeyHint: '若 {name} 已啟用驗證，請填寫 API 金鑰',
    magpieApiKeyHint: '填寫 Magpie 閘道金鑰後取得模型',
    downloadable: ' · 需下載',
    downloading: ' · 下載中',
    "found": "已發現：",
    "create": "快速新增 {name} 供應商"
  },
  networkSettings: {
    title: '網路設定',
    description: '統一設定文字和圖片模型的連線方式，包括取得模型、連線測試和生成。',
    mode: '連線方式', system: '跟隨系統（預設）', direct: '全部直連', manual: '手動代理',
    proxyUrl: 'HTTP 代理位址',
    proxyHint: '例如 http://127.0.0.1:7890。首版支援 HTTP 代理，不支援代理帳號密碼。',
    advanced: '進階選項', bypassRules: '直連位址',
    bypassPlaceholder: 'llm.company.com\n*.company.com',
    bypassHint: '每行一個網域，支援 *.company.com 比對子網域，最多 100 條。符合後直接連線；本機和私網 IP 預設直連。',
    activeMode: '目前生效：{mode}',
    localOnly: '僅此電腦的桌面端生效，不影響更新下載和雲端備份，不隨模型備份匯出。儲存後重新啟動生效。',
    pendingRestart: '設定已儲存，重新啟動應用程式後生效。目前連線仍使用原設定。',
    restartLater: '稍後重新啟動', restartNow: '立即重新啟動',
    restartConfirm: '重新啟動應用程式以套用網路設定。請先完成目前編輯；進行模型呼叫時無法重新啟動。',
    lastTest: '最近一次連線測試：{route}',
    routes: { direct: '直連', 'system-proxy': '系統代理', 'manual-proxy': '手動代理', none: '未發起網路請求' },
    errors: {
      invalidMode: '請選擇有效的連線方式。',
      invalidProxy: '請輸入有效的 HTTP 代理位址，不能包含帳號、密碼、路徑或查詢參數。',
      invalidRules: '直連位址應為網域或 *.網域，每行一條，最多 100 條。',
      loadFailed: '讀取網路設定失敗，請關閉後重試。', saveFailed: '儲存網路設定失敗，請重試。',
      restartFailed: '重新啟動失敗，請手動關閉並重新開啟應用程式。',
      busy: '正在呼叫模型，請等待完成後再重新啟動。', restarting: '應用程式正在重新啟動，請稍後重試。',
      unsupportedSystemProxy: '系統傳回了不支援的代理類型，請使用 HTTP 代理或檢查系統代理設定。',
    },
  },
  "modelManager": {
    localProviderHelp: {
      serviceTitle: '{name} 連線說明',
      services: {
        cliproxyapi: {
          setup: '先在 CLIProxyAPI 設定上游帳號或提供商；服務已啟動不代表已有可呼叫的模型。',
          auth: '填寫 CLIProxyAPI 接受的用戶端 API Key：新版設定為 access.api-keys，舊版為 api-keys。這裡不使用管理金鑰或上游帳號金鑰。未啟用用戶端認證時可留空。',
          web: '取得模型後選擇回傳的完整模型 ID，保留前綴。網頁連線失敗時，檢查服務或反向代理的跨域設定；增加金鑰不能解決跨域問題。',
        },
        litellm: {
          setup: '連接 LiteLLM Proxy 閘道，使用閘道設定的模型名稱或別名。僅安裝 LiteLLM 程式庫不會啟動閘道。',
          auth: '閘道啟用認證時，填寫管理員分配的 LiteLLM Virtual Key；上游模型廠商金鑰應設定在閘道中。未啟用認證時可留空。',
          web: '模型能否呼叫取決於金鑰權限與閘道路由。網頁連線失敗時，檢查閘道及反向代理是否允許目前網頁來源。',
        },
        llamacpp: {
          setup: '需要執行 llama-server 並載入可用於對話的模型；llama-cli 命令列程式本身不提供此 API。',
          auth: '預設無需 API Key。若服務透過 --api-key、--api-key-file 或環境變數設定金鑰，請填寫對應值。',
          web: '模型載入完成後再取得清單。若網頁跨域受限，檢查 --cors-origins 是否允許目前來源；部分工具／Agent 模式會將預設來源限制為 localhost。',
        },
      },
      magpieHint: '連接本機 Magpie 閘道。網頁存取需要有效的閘道金鑰，可展開 API 金鑰下方說明取得。',
      ollamaHint: '連接本機 Ollama，預設無需 API Key。先啟動 Ollama 並下載模型，再取得模型清單。',
      magpieKeyPlaceholder: '填寫 Magpie 閘道金鑰（僅金鑰本身，不加 Bearer）',
      ollamaKeyPlaceholder: '本機 Ollama 預設無需填寫',
      magpieTitle: '如何取得閘道金鑰？', ollamaTitle: 'API Key 與網頁連線說明',
      system: '作業系統', powershell: '在 PowerShell 中執行：', terminal: '在終端機中執行：',
      copyCommand: '複製命令', copyFailed: '複製失敗，請選取命令手動複製。',
      magpieIntro: '以下命令會新增名為 Prompt Optimizer 的閘道金鑰，並顯示完整金鑰；不會讀取現有金鑰。',
      magpieAfter: '將輸出的 sk-magpie-key-… 完整貼到 API 金鑰欄位，再取得模型清單。不要加上 Bearer 前綴；magpie 佔位值不能用於網頁認證。',
      windowsPath: '命令使用 Windows 預設安裝路徑；若修改過安裝位置，請替換為實際的 magpie-cli.exe 路徑。',
      unixPath: '需要已安裝 Magpie，並能在終端機執行 magpie。若提示找不到命令，請使用實際的執行檔路徑。',
      magpieCors: '網頁存取還需在 Magpie 的網頁來源允許清單中加入目前網頁來源。本機存取無需開啟區域網路共用。',
      ollamaAuth: '本機 Ollama 預設不要求金鑰，留空即可；若使用啟用認證的反向代理，請填寫代理要求的金鑰。',
      ollamaCors: 'Ollama 預設允許 localhost、127.0.0.1 等本機網頁來源。線上網頁跨域受限時，將網頁來源加入 OLLAMA_ORIGINS，保留現有項目並重新啟動 Ollama。來源包含協定、網域及連接埠，不含路徑；填寫 API Key 不能解決跨域問題。',
      currentOrigin: '目前網頁來源：', docs: '查看官方說明',
    },
    "title": "模型連線",
    "noConnections": "暫無連線",
    "videoConnections": "影片",
    "defaultModelValue": "預設模型 · {model}",
    "textModels": "文字",
    "imageModels": "圖像",
    "functionModels": "預設模型",
    "functions": "預設",
    "modelList": "連線清單",
    "testConnection": "測試連線",
    "editModel": "編輯連線",
    "deleteModel": "刪除",
    "displayName": "連線名稱",
    "enabled": "啟用",
    "enabledStatus": "啟用狀態",
    "modelKey": "連線識別碼",
    "apiUrl": "API位址",
    "apiUrlHint": "範例：https://api.example.com/v1；多數提供商位址通常以 /v1 結尾",
    "apiUrlHintAriaLabel": "顯示 API 位址說明",
    "defaultModel": "預設模型",
    "clickToFetchModels": "點選箭頭取得模型清單",
    "apiKey": "API金鑰",
    "getApiKey": "獲取API金鑰",
    "addModel": "新增連線",
    "addImageModel": "新增圖像連線",
    "provider": {
      "section": "提供商配置",
      "label": "提供商",
      "placeholder": "選擇提供商",
      "more": "更多",
      "openaiCompatibleCustomLabel": "OpenAI 相容（自訂）",
      "openaiHint": "這是官方 OpenAI API 入口。如果你想接入自訂 Base URL、第三方相容服務或本地模型，請選擇「OpenAI 相容（自訂）」。",
      "customApiHint": "用於接入自訂 OpenAI 相容接口。你可以配置 Base URL、自訂模型名稱，並選擇 Chat Completions 或 Responses 請求風格。",
      "dashscopeHint": "阿里百鍊已支援 OpenAI 相容的 Chat Completions 與 Responses 接口，目前可直接在這裡切換請求風格使用。",
      "xiaomiMimoHint": "預設使用小米 MiMo Token Plan 中國區位址：https://token-plan-cn.xiaomimimo.com/v1。也可依訂閱管理頁改為新加坡 https://token-plan-sgp.xiaomimimo.com/v1 或阿姆斯特丹 https://token-plan-ams.xiaomimimo.com/v1。環境變數預置使用 VITE_MIMO_TOKEN_PLAN_*。",
      "minimaxHint": "預設位址是 MiniMax 海外 OpenAI 相容接口。中國大陸用戶請將 API 位址改為 https://api.minimaxi.com/v1；這裡不要使用 MiniMax 的 Anthropic 格式位址。",
      "chromeBuiltInHint": "使用目前瀏覽器的本地 Gemini Nano 模型，無需 API 位址或金鑰。首次使用可能需要點選下載；可用語言與裝置要求取決於 Chrome 版本。本專案目前預設按英文能力建立會話。"
    },
    "chromeBuiltIn": {
      "downloadAction": "下載/準備本地模型",
      "recheckAction": "重新檢測",
      "preparing": "正在準備 Chrome 本地模型...",
      "ready": "Chrome 本地模型已可用",
      "prepareFailed": "準備 Chrome 本地模型失敗：{error}",
      "statusWithError": "{status}（{error}）",
      "title": {
        "checking": "正在檢測 Chrome 本地 AI",
        "available": "Chrome 本地 AI 已可用",
        "downloadable": "需要下載 Chrome 本地模型",
        "downloading": "Chrome 正在下載本地模型",
        "unavailable": "目前環境暫不支援",
        "api-missing": "目前瀏覽器沒有 Chrome Prompt API"
      },
      "status": {
        "checking": "正在檢查瀏覽器是否提供 Prompt API，以及本地模型是否已準備好。",
        "available": "可以直接使用，無需填寫 API 位址或金鑰。目前會按英文輸出能力建立會話；可用語言以目前 Chrome 版本為準。",
        "downloadable": "你的 Chrome 支援該能力，但本地模型尚未下載。只有點擊下方按鈕後，才會請求 Chrome 下載模型。",
        "downloading": "Chrome 正在下載模型。下載可能需要一些時間，完成後可以直接測試或儲存啟用。",
        "unavailable": "目前瀏覽器、設備、使用者設定或企業政策可能不支援該能力。你仍然可以配置其他文字模型提供商。",
        "api-missing": "請在支援 Prompt API 的桌面 Chrome 中，透過 HTTPS 或本機 localhost 位址開啟 Web 版。桌面應用程式不會借用已安裝 Chrome 的內建 AI；瀏覽器或裝置不支援時，請選擇其他模型。"
      }
    },
    "connection": {
      "accountId": "帳戶 ID",
      "requestStyle": "請求風格",
      "requestStyleOptions": {
        "chatCompletions": "Chat Completions",
        "responses": "Responses"
      }
    },
    "customHeaders": {
      "label": "自訂請求頭",
      "namePlaceholder": "Header 名稱，如 x-auth-token",
      "valuePlaceholder": "Header 值",
      "add": "新增請求頭",
      "validationError": "自訂請求頭配置無效：{details}",
      "validation": {
        "invalid-name": "Header 名稱格式無效",
        "forbidden-name": "該 Header 由客戶端或瀏覽器管理，不能覆蓋",
        "missing-value": "Header 值不能為空",
        "invalid-value": "Header 值必須是文字、數字或布林值"
      }
    },
    "model": {
      "section": "預設模型"
    },
    "advancedParameters": {
      "title": "預設參數",
      "configuredCount": "已設定 {count} 項",
      "noParamsConfigured": "未配置進階參數",
      "customParam": "自訂",
      "advancedTag": "進階",
      "add": "新增參數",
      "select": "選擇參數",
      "selectTitle": "新增進階參數",
      "custom": "自訂參數",
      "customKeyPlaceholder": "輸入參數名稱",
      "customValuePlaceholder": "輸入參數值",
      "stopSequencesPlaceholder": "輸入停止序列（逗號分隔）",
      "unitLabel": "單位",
      "currentProvider": "目前提供商",
      "customProvider": "自訂",
      "availableParams": "個可選參數",
      "noAvailableParams": "無可選參數",
      "validation": {
        "unknownParam": "參數定義不存在",
        "customKeyRequired": "參數名稱不能為空",
        "customValueRequired": "參數值不能為空",
        "duplicateParam": "參數已存在",
        "dangerousParam": "此參數名稱包含潛在危險字元，不允許使用",
        "invalidNumber": "參數值必須是有效的{type}",
        "belowMin": "參數值不能小於 {min}",
        "aboveMax": "參數值不能大於 {max}",
        "mustBeInteger": "參數值必須是整數"
      },
      "formatJson": "JSON",
      "formatString": "字串",
      "parsedAsObject": "已解析為 Object ✓",
      "invalidJson": "無效 JSON，將作為字串發送"
    },
    "modelKeyPlaceholder": "請輸入模型標識",
    "displayNamePlaceholder": "輸入連線名稱",
    "apiUrlPlaceholder": "https://api.example.com/v1",
    "defaultModelPlaceholder": "輸入或選擇模型名稱",
    "apiKeyPlaceholder": "請輸入API金鑰（選填）",
    "modelKeyRequired": "模型標識不能為空",
    "modelKeyReserved": "連線識別碼「{id}」由提供商預設使用，請換一個識別碼。",
    "modelKeyAlreadyExists": "模型標識「{id}」已存在，請更換標識",
    "modelIdGenerateFailed": "生成唯一的模型標識失敗，請重試",
    "deleteConfirm": "刪除此連線？",
    "testing": "正在測試連線...",
    "testSuccess": "{provider}連線測試成功",
    "testFailed": "{provider}連線測試失敗：{error}",
    "updateSuccess": "更新成功",
    "updateFailed": "更新失敗：{error}",
    "addSuccess": "新增成功",
    "addFailed": "新增失敗：{error}",
    "createSuccess": "建立成功",
    "createFailed": "建立失敗：{error}",
    "enableSuccess": "啟用成功",
    "enableFailed": "啟用失敗：{error}",
    "disableSuccess": "停用成功",
    "disableFailed": "停用失敗：{error}",
    "cloneModel": "複製",
    "cloneSuccess": "已複製連線",
    "cloneFailed": "複製連線失敗",
    "deleteSuccess": "刪除成功",
    "deleteFailed": "刪除失敗：{error}",
    "toggleFailed": "切換失敗：{error}",
    "fetchModelsSuccess": "成功取得 {count} 個模型",
    "loadingModels": "正在載入模型選項...",
    "noModelsAvailable": "沒有可用模型",
    "selectModel": "選擇一個模型",
    "fetchModelsFailed": "取得模型清單失敗：{error}",
    "fetchModelsFallback": "取得模型清單失敗：{error}（已回退到預設的 {count} 個模型）",
    "needApiKeyAndBaseUrl": "請先填寫API位址和金鑰",
    "needBaseUrl": "請先填寫API位址",
    "corsRestrictedTag": "CORS受限",
    "corsRestrictedConfirm": "{provider} 存在瀏覽器CORS跨域限制，Web端連線測試可能會失敗。\n\n這不代表API Key有問題，而是瀏覽器安全策略阻止了請求。\n建議下載桌面版APP使用，或確保該提供商支援瀏覽器直連。\n\n是否繼續測試？",
    "errors": {
      "crossOriginConnectionFailed": "跨域連線失敗，請檢查網路連線",
      "connectionFailed": "連線失敗，請檢查API位址和網路連線",
      "missingV1Suffix": "API位址格式錯誤，OpenAI相容API需要包含\"/v1\"後綴",
      "invalidResponseFormat": "API回應格式不相容，請檢查API服務是否為OpenAI相容格式",
      "emptyModelList": "API回應空的模型清單，該服務可能沒有可用模型",
      "apiError": "API錯誤：{error}"
    },
    "capabilities": {
      "tools": "工具呼叫",
      "reasoning": "推理模式",
      "vision": "視覺理解"
    },
    "disabled": "已停用",
    "testConnectionAriaLabel": "測試連線到{name}",
    "editModelAriaLabel": "編輯模型{name}",
    "enableModelAriaLabel": "啟用模型{name}",
    "disableModelAriaLabel": "停用模型{name}",
    "deleteModelAriaLabel": "刪除模型{name}",
    "displayNameAriaLabel": "模型顯示名稱",
    "apiUrlAriaLabel": "模型API位址",
    "defaultModelAriaLabel": "預設模型名稱",
    "apiKeyAriaLabel": "API金鑰",
    "cancelEditAriaLabel": "取消編輯模型",
    "saveEditAriaLabel": "儲存模型修改",
    "cancelAddAriaLabel": "取消新增模型",
    "confirmAddAriaLabel": "確認新增模型",
    "quickSetup": {
      "eyebrow": "快速開始 · 僅需 1 步",
      "title": "連接 AI 模型即可開始",
      "reasonLlmLabel": "用 AI 優化 AI",
      "reasonLlmText": "需要呼叫大模型重寫提示詞，並實測優化前後的回答",
      "reasonLocalLabel": "開源免費 · 本機直連",
      "reasonLocalText": "不收服務費，Key 僅存在你的瀏覽器並直連官方介面",
      "providerHint": "推薦新手，直連穩定",
      "apiKeyLabel": "DeepSeek API Key",
      "apiKeyPlaceholder": "貼上你的 DeepSeek API Key（sk-...）",
      "getApiKey": "取得 Key",
      "verifyAndEnable": "驗證並開始使用",
      "verifying": "正在驗證連線...",
      "saveAnyway": "仍要儲存並啟用",
      "otherModels": "設定其他模型",
      "otherModelsHint": "OpenAI / Gemini / 本機 Ollama 等",
      "later": "稍後設定",
      "workflowTitle": "設定完成後，自動展開對比工作台",
      "step1Title": "1. 自動重寫",
      "step1Desc": "輸入一句想法，AI 補全結構與約束",
      "step2Title": "2. A/B 對比",
      "step2Desc": "同屏對比優化前後的真實回答",
      "step3Title": "3. 迭代精調",
      "step3Desc": "依回饋微調版本，持續打磨效果",
      "successMessage": "DeepSeek 已啟用並自動選取，可以開始優化了",
      "apiKeyRequired": "請先輸入 DeepSeek API Key",
      "verifyFailed": "連線驗證失敗：{error}",
      "localDetected": "偵測到本機 {name}，點擊直連"
    },
    "providerConnections": "服務商",
    "providerModels": {
      "addConnection": "新增服務商",
      "searchPlaceholder": "搜尋服務商或模型...",
      "filterAll": "全部",
      "filterEnabled": "已啟用",
      "filterDisabled": "已停用",
      "filterModalityAll": "全部類型",
      "configuredSection": "已設定服務商",
      "localSection": "偵測到的本機服務",
      "emptyList": "尚未設定模型服務商，請點擊右上角新增連線。",
      "selectPrompt": "請在左側選擇一個服務商連線，或點擊新增連線。",
      "connectionName": "連線名稱",
      "connectionNamePlaceholder": "例如：OpenAI 個人帳號",
      "sharedCredentials": "共享連線憑證",
      "regionLabel": "服務區域",
      "regionCn": "中國大陸",
      "regionIntl": "國際 / Global",
      "apiKeyLabel": "API Key",
      "apiKeyRequiredPlaceholder": "貼上你的 API Key",
      "apiKeyOptional": "API Key（選填）",
      "getApiKey": "取得 Key",
      "accountIdLabel": "Account ID",
      "accountIdPlaceholder": "輸入 Cloudflare Account ID",
      "baseUrlLabel": "介面位址（Base URL）",
      "baseUrlOfficialPlaceholder": "留空即使用官方預設端點",
      "baseUrlHint": "留空時各模態自動使用對應官方端點；填寫自訂位址將作為多模態共享基址。",
      "customHeaders": "自訂請求標頭",
      "customHeadersPlaceholder": "{'{'}\"X-Custom-Header\": \"value\"{'}'}",
      "capabilitiesTitle": "多模態能力掛載",
      "modalityText": "文字",
      "modalityImage": "圖像",
      "modalityVideo": "影片",
      "modalityBadgeText": "文",
      "modalityBadgeImage": "圖",
      "modalityBadgeVideo": "影",
      "effectiveEndpoint": "實際端點：{url}",
      "modelsHeading": "已掛載模型",
      "addModelPlaceholder": "選擇模型，或輸入多個模型 ID（逗號分隔）",
      "addModelButton": "新增模型",
      "fetchModels": "拉取模型",
      "defaultTag": "預設",
      "setDefault": "設為預設",
      "customWireModel": "接入點 / 實際模型 ID 覆寫",
      "customWireModelPlaceholder": "選填自訂接入點 ID",
      "modalityOverride": "單模態端點/憑證覆寫（選填）",
      "overrideBaseUrlPlaceholder": "預設繼承連線 Base URL",
      "overrideApiKeyPlaceholder": "預設繼承連線 API Key",
      "requestStyleLabel": "介面協定",
      "testConnection": "測試連線",
      "testingConnection": "測試中...",
      "testModality": "測試",
      "probeModelsSuccess": "連線成功（找到 {count} 個模型，{ms}ms）",
      "probeSuccess": "連線成功（{ms}ms）",
      "probeFailed": "測試失敗：{error}",
      "saveConnection": "儲存連線",
      "discardChanges": "取消變更",
      "unsavedChanges": "有未儲存變更",
      "duplicate": "複製",
      "delete": "刪除",
      "backToList": "返回清單",
      "pickerTitle": "新增模型服務商連線",
      "pickerMultiModal": "多模態雲端服務商",
      "pickerTextCloud": "文字雲端服務商",
      "pickerLocalCustom": "本機閘道與自訂相容介面",
      "extensionVideoReadonly": "Chrome 擴充功能暫不支援影片生成，原有影片設定已安全保留，儲存時不會遺失。",
      "oauthManagedNotice": "由桌面端 ChatGPT OAuth 工作階段託管，授權權杖加密存放且不隨備份匯出。",
      "chromeBuiltInNotice": "透過瀏覽器內建 Chrome Prompt API 本機執行，無需 API Key。",
      "localConnect": "連線",
      "discoveredBadge": "已偵測",
      "saveSuccess": "服務商連線已儲存",
      "deleteSuccess": "服務商連線已刪除",
      "cloneSuccess": "服務商連線已複製",
      "savedLegacyHint": "相容 ID：{id}",
      "testModelAction": "實測",
      "paramsAction": "參數",
      "overrideAction": "端點覆寫",
      "effectiveEndpointShort": "實際端點：",
      "overrideBaseUrlLabel": "單模態介面位址",
      "overrideApiKeyLabel": "單模態 API Key",
      "noModelsInModality": "目前模態下尚未新增模型。",
      "modalityNotEnabled": "目前服務商尚未開啟此模態能力。",
      "enableModalityAction": "啟用此模態",
      "probeModelsShort": "{count} 個模型 · {ms}ms",
      "probeOkShort": "連通 · {ms}ms",
      "invalidHeadersHint": "請先修正無效的自訂請求標頭後再儲存",
      "savedStateHint": "已儲存",
      "pickerSearchPlaceholder": "搜尋服務商名稱...",
      "pickerFilterLocal": "本機與自訂",
      "unsavedChangesTitle": "有未儲存的變更",
      "unsavedChangesConfirm": "目前服務商連線有未儲存的變更，是否放棄並繼續？",
      "keepEditing": "繼續編輯",
      "protocolLabel": "介面協定",
      "protocolOpenAIChat": "OpenAI 相容",
      "protocolOpenAIResponses": "OpenAI Responses",
      "protocolAnthropic": "Anthropic 相容",
      "protocolGemini": "Gemini 相容",
      "detectProtocol": "偵測協定",
      "detectingProtocol": "偵測中...",
      "detectProbeModelPlaceholder": "試用模型（留空自動探測）",
      "detectSuccess": "已識別為 {protocol}（{ms}ms）",
      "detectSuccessFixedUrl": "已識別為 {protocol}，並自動修正位址為 {url}（{ms}ms）",
      "detectAuthRejected": "已識別為 {protocol} 並修正位址，但 API Key 驗證未通過（401/403）。",
      "detectFailed": "未能識別相容協定：{error}",
      "detectToastFixedUrl": "已識別介面協定並自動修正 Base URL",
      "testAllModelsAction": "逐一實測",
      "batchModelsAdded": "已批次新增 {count} 個模型",
      "batchTestSummary": "逐一實測完成：{passed}/{total} 個通過",
      "pickerCustomShortcut": "自訂服務商",
      "pickerSubscriptionGroup": "訂閱帳號",
      "pickerOfficialGroup": "官方服務商",
      "pickerAggregatorGroup": "聚合中轉",
      "pickerAggregatorSubtitle": "一個金鑰，多家模型",
      "modalityCustomEndpointToggle": "此模態單獨設定位址 / 金鑰",
      "advancedConnectionToggle": "進階"
    }
  },
  "functionModel": {
    "introHint": "未單獨指定時，文字分析與評估預設複用目前優化模型；圖像反推與影片理解需在此指定支援多模態的模型。",
    "currentModel": "目前模型：{model}",
    "changeModel": "切換",
    "evaluationModel": "評估模型",
    "evaluationModelPlaceholder": "預設：跟隨全域優化模型",
    "evaluationModelUnavailable": "已設定的評估模型已停用或刪除，將按預設順序選擇可用模型。",
    "saveFailed": "功能模型設定儲存失敗，請重試",
    "loadFailed": "功能模型設定載入失敗，請重試",
    "evaluationModelHint": "用於提示詞品質分析、結果評估及變數擷取與生成。單獨選擇後優先使用此模型；未設定時跟隨全域優化模型，沒有全域優化模型時再使用測試模型。",
    "imageRecognitionModel": "圖像識別模型",
    "videoUnderstandingModel": "影片理解模型",
    "videoUnderstandingModelHint": "選擇用來從參考影片反推提示詞的文字模型。影片輸入能力取決於所選模型和介面。",
    "videoUnderstandingModelUnavailable": "已設定的影片理解模型已停用或刪除，請重新啟用或選擇其他模型。",
    "noVideoUnderstandingModel": "請先在「模型連線 → 功能預設」中設定影片理解模型",
    "imageRecognitionModelHint": "用於從圖片提取 JSON 提示詞和變數初始值，需單獨設定",
    "imageRecognitionModelUnavailable": "已設定的圖片識別模型已停用或刪除，請啟用該模型或選擇其他模型。",
    "noImageRecognitionModel": "請先在「模型連線 → 功能預設」中設定圖像識別模型",
    "unsupportedImageRecognitionModel": "目前圖像識別模型暫不支援圖片提取：{provider}"
  },
  "model": {
    "selector": {
      "textGeneration": "文字生成",
      "imageGeneration": "圖像生成",
      "videoGeneration": "影片生成",
      "clear": "清除選擇",
      "useCustom": "使用「{model}」",
      "followDefault": "跟隨預設最佳化模型",
      "choose": "選擇連線和模型",
      "search": "搜尋連線或模型",
      "configuration": "連線",
      "more": "更多模型（{count}）",
      "back": "返回全部連線",
      "loading": "正在取得模型…",
      "retry": "取得失敗，點擊重試",
      "empty": "沒有符合的模型",
      "manage": "管理連線"
    },
    "select": {
      "placeholder": "請選擇模型",
      "configure": "配置模型",
      "noModels": "請新增連線",
      "noAvailableModels": "暫無可用模型"
    },
    "quickSwitch": {
      "title": "切換目前模型",
      "placeholder": "選擇模型",
      "modelTagTitle": "點擊切換目前配置的模型",
      "fetchFailed": "取得線上模型列表失敗：{error}，可繼續選擇本地預設模型。",
      "updateSuccess": "已切換為 {model}",
      "updateFailed": "切換模型失敗：{error}"
    },
    "manager": {
      "displayName": "例如: 自訂模型",
      "apiUrl": "API 位址",
      "defaultModel": "預設模型名稱",
      "modelNamePlaceholder": "例如: gpt-3.5-turbo"
    }
  },
  "params": {
    "temperature": {
      "label": "溫度 (Temperature)",
      "description": "控制隨機性：較低的值（例如0.2）使輸出更集中和確定，較高的值（例如0.8）使其更隨機。"
    },
    "top_p": {
      "label": "Top P (核心取樣)",
      "description": "核心取樣。僅考慮累積機率達到Top P閾值的Token。例如，0.1表示僅考慮構成最高10%機率質量的Token。"
    },
    "max_tokens": {
      "label": "最大Token數",
      "description": "在補全中生成的最大Token數量。"
    },
    "presence_penalty": {
      "label": "存在懲罰 (Presence Penalty)",
      "description": "介於-2.0和2.0之間的數字。正值會根據新Token是否已在文字中出現來懲罰它們，增加模型談論新主題的可能性。"
    },
    "frequency_penalty": {
      "label": "頻率懲罰 (Frequency Penalty)",
      "description": "介於-2.0和2.0之間的數字。正值會根據新Token在文字中已出現的頻率來懲罰它們，降低模型逐字重複相同行的可能性。"
    },
    "timeout": {
      "label": "逾時時間 (毫秒)",
      "description_openai": "OpenAI用戶端連線的請求逾時時間（毫秒）。"
    },
    "maxOutputTokens": {
      "label": "最大輸出Token數",
      "description": "模型在單個回應中可以輸出的最大Token數。"
    },
    "top_k": {
      "label": "Top K (K選頂)",
      "description": "將下一個Token的選擇範圍限制為K個最可能的Token。有助於減少無意義Token的生成。"
    },
    "candidateCount": {
      "label": "候選數量",
      "description": "回應的生成回應數量。必須介於1和8之間。"
    },
    "stopSequences": {
      "label": "停止序列",
      "description": "遇到時將停止輸出生成的自訂字串。用逗號分隔多個序列。"
    },
    "thinkingBudget": {
      "label": "思考預算",
      "description": "分配給模型思考過程的最大令牌數（僅 Gemini 2.5+）。範圍：1-8192 令牌。"
    },
    "includeThoughts": {
      "label": "包含思考過程",
      "description": "是否在回應中包含模型的思考過程（僅 Gemini 2.5+）。啟用後可以看到模型的推理步驟。"
    },
    "reasoning_effort": {
      "label": "推理強度",
      "description": "控制支援思考模式的模型投入的推理強度。"
    },
    "deepseek": {
      "thinking_type": {
        "label": "思考模式",
        "description": "控制 DeepSeek 思考模式，會作為 thinking.type 傳送到 API 請求中。",
        "disabled": "關閉",
        "enabled": "開啟"
      }
    },
    "tokens": {
      "unit": "令牌"
    },
    "size": {
      "label": "圖像尺寸",
      "description": "生成圖像的解析度/尺寸，如 1024x1024"
    },
    "quality": {
      "label": "圖像品質",
      "description": "生成圖像的品質等級：auto（自動）、high（高品質）、medium（中等）、low（低品質）"
    },
    "background": {
      "label": "背景透明度",
      "description": "設定圖像背景：auto（自動）、transparent（透明）、opaque（不透明）"
    },
    "imageSize": {
      "label": "圖像尺寸",
      "description": "生成圖像的解析度/尺寸，如 1024x1024"
    },
    "steps": {
      "label": "迭代步數",
      "description": "擴散/推理迭代次數，步數越多通常品質越高但更慢"
    },
    "guidance": {
      "label": "引導強度",
      "description": "提示詞遵循強度，值越大越貼近提示"
    },
    "cfg": {
      "label": "CFG強度",
      "description": "無分類器引導強度，用於控制生成圖像與提示詞的匹配程度（僅Qwen-Image模型）"
    },
    "negativePrompt": {
      "label": "負向提示詞",
      "description": "不希望圖像出現的內容或風格"
    },
    "responseFormat": {
      "label": "回應格式",
      "description": "回應圖片的格式（URL 或 Base64 編碼）"
    },
    "outputFormat": {
      "label": "輸出格式",
      "description": "指定生成圖像的檔案格式（如 PNG、JPEG 或 WebP）"
    },
    "watermark": {
      "label": "浮水印",
      "description": "是否在生成的圖像上新增浮水印"
    },
    "sequentialGeneration": {
      "label": "序列生成",
      "description": "控制序列圖像生成模式（支援的模型）"
    },
    "tools": {
      "label": "工具",
      "description": "5.0 系列擴充工具列表，每行一個工具名稱"
    },
    "seed": {
      "label": "隨機種子",
      "description": "用於控制生成結果的隨機數種子，相同種子產生相同結果"
    },
    "enable_thinking": {
      "label": "啟用思考",
      "description": "啟用思考模式，讓模型進行推理（僅支援部分模型）"
    },
    "thinking_budget": {
      "label": "思考Token預算",
      "description": "分配給思考過程的最大Token數，用於限制推理長度"
    },
    "enable_search": {
      "label": "啟用聯網搜尋",
      "description": "啟用聯網搜尋功能，讓模型獲取即時資訊（僅支援部分模型）"
    },
    "max_completion_tokens": {
      "label": "最大補全Token數",
      "description": "在補全中生成的最大Token數量（推薦使用，替代 max_tokens）。範圍：1-1,000,000。"
    },
    "logprobs": {
      "label": "返回對數概率",
      "description": "是否在回應中返回輸出Token的對數概率資訊。啟用後可以看到模型對每個Token的置信度。"
    },
    "top_logprobs": {
      "label": "Top對數概率數量",
      "description": "返回每個Token位置上概率最高的N個備選Token及其對數概率。範圍：0-20。需要先啟用 logprobs。"
    },
    "n": {
      "label": "生成數量",
      "description": "為每個輸入生成多少個補全結果。範圍：1-128。注意：生成多個結果會消耗更多Token配額。"
    }
  }
} as const;

export default messages;
