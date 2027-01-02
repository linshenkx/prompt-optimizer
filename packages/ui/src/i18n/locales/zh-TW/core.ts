const messages = {
  "common": {
    "loading": "載入中...",
    "save": "儲存",
    "cancel": "取消",
    "confirm": "確認",
    "retry": "重試",
    "delete": "刪除",
    "edit": "編輯",
    "create": "建立",
    "update": "更新",
    "search": "搜尋",
    "settings": "設定",
    "language": "語言",
    "templates": "優化範本",
    "history": "歷史紀錄",
    "close": "關閉",
    "test": "測試",
    "enable": "啟用",
    "disable": "停用",
    "all": "全部",
    "enabled": "已啟用",
    "disabled": "已停用",
    "add": "新增",
    "remove": "移除",
    "title": "標題",
    "description": "描述",
    "lastModified": "最後修改",
    "noDescription": "暫無描述",
    "builtin": "內建",
    "custom": "自訂",
    "currentTemplate": "目前範本",
    "use": "使用",
    "expand": "展開",
    "collapse": "收合",
    "hide": "隱藏",
    "clear": "清空",
    "workspaceTools": "工作區工具",
    "promptGarden": {
      "title": "Prompt Garden",
      "discover": "發現花園提示詞",
      "importPrompt": "匯入花園提示詞",
      "importFavorite": "匯入為收藏",
      "importTitle": "匯入 Prompt Garden 提示詞",
      "importHint": "貼上從 Prompt Garden 複製的匯入碼，也可以貼上包含 importCode 的連結。",
      "importFavoriteTitle": "從 Prompt Garden 匯入收藏",
      "importFavoriteHint": "貼上 Prompt Garden 匯入碼或連結，匯入後會開啟收藏儲存確認。",
      "importPlaceholder": "輸入匯入碼",
      "text2ImageGuideTitle": "從 Prompt Garden 發現文生圖提示詞",
      "text2ImageGuideHint": "沒有靈感時，可以先去花園挑一個提示詞，或貼上匯入碼直接帶入目前工作區。",
      "image2ImageGuideTitle": "從 Prompt Garden 發現圖生圖提示詞",
      "image2ImageGuideHint": "沒有改圖思路時，可以先去花園挑一個圖生圖提示詞，或貼上匯入碼帶入目前工作區。",
      "noExampleImage": "暫無範例圖",
      "imageLoadFailed": "圖片載入失敗",
      "recommended": "推薦",
      "all": "全部",
      "searchPrompts": "搜尋標題、提示詞或分類",
      "loadMore": "載入更多",
      "loadFailed": "載入失敗",
      "noResults": "找不到提示詞",
      "itemCount": "{count} 則",
      "openGarden": "在 Garden 瀏覽",
      "inspirationTrigger": "靈感",
      "inspirationStartTitle": "從靈感開始",
      "inspirationTitle": "找點靈感",
      "loadingSuggestions": "正在載入靈感...",
      "refreshSuggestions": "換一批",
      "browseMore": "瀏覽更多",
      "noSuggestions": "暫時沒有推薦，可以去花園瀏覽或貼上匯入碼。",
      "useShort": "使用",
      "replaceImportShort": "替換匯入",
      "discoverShort": "去發現",
      "importShort": "貼上匯入碼",
      "importingStatus": "正在從 Prompt Garden 取得提示詞和圖片資源..."
    },
    "clearContent": "清理內容",
    "clearShort": "清空",
    "clearContentWillLabel": "清理內容：",
    "clearContentWill": "提示詞、衍生結果、測試結果、臨時變數",
    "clearContentKeepLabel": "不會清理內容：",
    "clearContentKeep": "模型、模板、版面配置選擇",
    "createdAt": "建立於",
    "version": "V{version}",
    "actions": "操作",
    "optimize": "優化",
    "iterate": "迭代",
    "system": "系統",
    "user": "使用者",
    "basic": "基礎",
    "context": "上下文",
    "copySuccess": "複製成功",
    "copyFailed": "複製失敗",
    "appName": "提示詞優化器",
    "selectFile": "選擇檔案",
    "exporting": "匯出中...",
    "importing": "匯入中...",
    "number": "數字",
    "integer": "整數",
    "optional": "選填",
    "copy": "複製",
    "fullscreen": "全螢幕",
    "content": "內容",
    "focus": "聚焦",
    "noContent": "暫無內容",
    "clickToEdit": "點選編輯",
    "generating": "生成中...",
    "generatingReasoning": "思考中...",
    "copyContent": "複製內容",
    "copyAll": "複製全部",
    "expandReasoning": "展開思考過程",
    "collapseReasoning": "收合思考過程",
    "success": "成功",
    "error": "錯誤",
    "warning": "警告",
    "info": "資訊",
    "download": "下載",
    "deleteConfirmation": "你確定要刪除嗎？",
    "editingDisabledDuringStream": "內容生成期間無法編輯",
    "markdown": "渲染",
    "text": "文字",
    "switchToTextView": "切換到純文字檢視",
    "switchToMarkdownView": "切換到Markdown渲染檢視",
    "copied": "已複製",
    "render": "渲染",
    "htmlPreview": "網頁預覽",
    "previewFailed": "預覽執行失敗",
    "outputStop": "停止產生",
    "outputCancelled": "產生已停止，已接收內容已保留。",
    "outputFailed": "產生未完成，已接收內容已保留。",
    "outputCapacity": "輸出達到本機容量上限，已接收內容已保留。",
    "outputSourceFallback": "為保持頁面流暢，已切換為完整原始碼檢視。",
    "source": "原文",
    "reasoning": "思考過程",
    "compare": "對比",
    "moveUp": "上移",
    "moveDown": "下移",
    "preview": "預覽",
    "import": "匯入",
    "export": "匯出",
    "next": "下一步"
  },
  "actions": {
    "copy": "複製",
    "fullscreen": "全螢幕"
  },
  "copyOpen": {
    "copyOnly": "僅複製",
    "copyAndOpen": "複製並開啟 {platform}",
    "selectAction": "選擇複製動作",
    "openFailed": "已複製，但開啟平台失敗",
    "platforms": {
      "chatgpt": "ChatGPT",
      "claude": "Claude",
      "gemini": "Gemini",
      "deepseek": "DeepSeek"
    }
  },
  "nav": {
    "home": "首頁",
    "dashboard": "儀表板",
    "promptOptimizer": "提示詞優化器",
    "modelManager": "模型連線",
    "history": "歷史紀錄",
    "templates": "優化範本",
    "dataManager": "資料管理",
    "favorites": "收藏",
    "advancedMode": "進階模式",
    "variableManager": "變數管理",
    "tools": "設定",
    "about": "關於",
    "basicMode": "基礎",
    "contextMode": "情境",
    "imageMode": "圖像",
    "videoMode": "影片",
    "modeTooltips": {
      "basic": "快速優化與測試單條使用者/系統提示詞",
      "context": "使用 {'{{'}變數{'}}'} 範本或在多輪對話情境中定向優化",
      "image": "編寫與優化文生圖、圖生圖及多圖參考提示詞並出圖對比",
      "video": "編寫、反推參考影片並優化影片生成提示詞，多欄對比出片效果",
      "arena": "固定同一條提示詞與輸入，橫向對比多個模型或參數的真實輸出"
    }
  },
  "about": {
    "title": "提示詞優化器",
    "website": "官網",
    "websiteLabel": "always200.com",
    "documentation": "文件站",
    "documentationLabel": "docs.always200.com"
  },
  "docHelp": {
    "openInDocs": "在文件站檢視",
    "expandDetails": "展開詳細說明",
    "collapseDetails": "收起詳細說明",
    "topics": {
      "chooseWorkspace": {
        "title": "如何選擇工作區",
        "tooltip": "查看各工作區差異（使用者提示詞 / 系統提示詞 / 變數 / 多訊息等）"
      },
      "testingEvaluation": {
        "title": "測試與評估說明",
        "tooltip": "了解左側優化與右側測試、分析與評估的差異"
      },
      "models": {
        "title": "模型連線說明",
        "tooltip": "了解文字、圖像、影片連線與功能預設的設定方式"
      },
      "templates": {
        "title": "優化範本說明",
        "tooltip": "了解內建/自訂優化範本與迭代範本的用法"
      },
      "variables": {
        "title": "變數管理說明",
        "tooltip": "了解全域變數、臨時變數與預定義變數的差異與語法"
      },
      "context": {
        "title": "多訊息與情境說明",
        "tooltip": "了解如何在多輪對話中管理訊息、情境變數與工具"
      },
      "arena": {
        "title": "競技場說明",
        "tooltip": "了解如何用同一提示詞橫向對比多個模型或參數"
      },
      "data": {
        "title": "資料管理與備份說明",
        "tooltip": "了解本機匯入匯出、雲端備份與匯入碼的使用方式"
      },
      "text2imageWorkspace": {
        "title": "文生圖工作區說明",
        "tooltip": "了解文生圖提示詞優化、參考圖復刻與多欄出圖對比"
      },
      "image2imageWorkspace": {
        "title": "圖生圖工作區說明",
        "tooltip": "了解基於單張輸入圖的改圖提示詞優化與多欄對比"
      },
      "multiimageWorkspace": {
        "title": "多圖生圖工作區說明",
        "tooltip": "了解圖1/圖2順序語意與多圖組合生成對比"
      },
      "videoWorkspace": {
        "title": "影片工作區說明",
        "tooltip": "了解影片提示詞編寫、參考影片復刻與多欄出片對比"
      }
    }
  },
  "settings": {
    "title": "設定",
    "advancedMode": "啟用進階功能",
    "advancedModeTooltip": "啟用自訂變數和進階對話管理功能",
    "advancedModeActive": "進階功能已啟用",
    "language": "語言設定",
    "languageSwitcher": {
      "label": "切換語言",
      "ariaLabel": "切換語言（目前：{language}）",
      "languages": {
        "zh-CN": "简体中文",
        "zh-TW": "繁體中文",
        "en-US": "English"
      }
    },
    "theme": "主題設定",
    "apiSettings": "API設定",
    "about": "關於"
  },
  "theme": {
    "title": "主題設定",
    "light": "日間",
    "dark": "夜間",
    "blue": "藍色",
    "classic": "米杏",
    "green": "綠色",
    "purple": "紫色"
  },
  "toast": {
    "error": {
      "serviceInit": "服務未初始化，請稍後重試",
      "optimizeFailed": "優化失敗",
      "iterateFailed": "迭代失敗",
      "compareFailed": "對比分析失敗",
      "noVersionsToCompare": "沒有足夠的版本進行對比",
      "noPreviousVersion": "沒有前一版本可供對比",
      "invalidVersion": "無效的版本",
      "testFailed": "測試失敗",
      "testError": "測試過程中發生錯誤",
      "loadChainFailed": "載入優化歷史失敗",
      "loadTemplatesFailed": "載入範本失敗",
      "initFailed": "初始化失敗：{error}",
      "loadModelsFailed": "載入模型清單失敗",
      "initModelSelectFailed": "初始化模型選擇失敗",
      "initTemplateSelectFailed": "初始化範本選擇失敗",
      "loadHistoryFailed": "載入歷史紀錄失敗",
      "clearHistoryFailed": "清空歷史紀錄失敗",
      "historyChainDeleteFailed": "刪除歷史紀錄失敗",
      "historyRestoreFailed": "歷史紀錄恢復失敗：{error}",
      "selectTemplateFailed": "選擇範本失敗：{error}",
      "noOptimizeTemplate": "請先選擇優化範本",
      "noOptimizeModel": "請先選擇優化模型",
      "noIterateTemplate": "請先選擇迭代範本",
      "incompleteTestInfo": "請填寫完整的測試資訊",
      "favoriteNotInitialized": "收藏功能未初始化",
      "noContentToSave": "沒有可儲存的內容",
      "noDefaultTemplate": "無法載入預設範本",
      "optimizeProcessFailed": "優化過程出錯",
      "promptServiceUnavailable": "優化服務暫時不可用",
      "testProcessError": "測試過程中發生錯誤",
      "initTemplateFailed": "初始化範本選擇失敗",
      "appInitFailed": "應用程式初始化失敗，請重新整理或聯絡支援",
      "historyUnavailable": "歷史紀錄服務暫時不可用",
      "loadRecordFailed": "載入版本內容失敗",
      "promptGardenImportFailed": "從 Prompt Garden 匯入失敗"
    },
    "success": {
      "optimizeSuccess": "優化成功",
      "iterateComplete": "迭代優化完成",
      "iterateSuccess": "迭代優化成功",
      "modelSelected": "已選擇模型: {name}",
      "templateSelected": "已選擇{type}範本: {name}",
      "historyClear": "歷史紀錄已清空",
      "historyChainDeleted": "歷史紀錄已刪除",
      "historyLoaded": "歷史紀錄已載入",
      "exitCompare": "已退出對比模式",
      "compareEnabled": "對比模式已啟用",
      "optimizeAndApply": "已優化並套用 ({version})",
      "versionApplied": "已套用到對話",
      "chainAutoRestored": "已從歷史紀錄自動恢復優化鏈",
      "imageHistoryRestored": "圖像歷史紀錄已恢復",
      "conversationRestored": "已從歷史紀錄恢復完整對話",
      "imageFavoriteLoaded": "收藏的圖像提示詞已載入",
      "favoriteLoaded": "已將提示詞載入到輸入框",
      "promptGardenImportSuccess": "已從 Prompt Garden 匯入",
      "localEditSaved": "已儲存為新版本",
      "testComplete": "測試完成",
      "optimizeCompleteNoHistory": "提示詞優化完成（歷史紀錄服務不可用）",
      "iterateCompleteNoHistory": "迭代完成（歷史紀錄服務不可用）"
    },
    "warn": {
      "loadOptimizeTemplateFailed": "載入已儲存的優化範本失敗",
      "loadIterateTemplateFailed": "載入已儲存的迭代範本失敗"
    },
    "warning": {
      "cannotOptimizeRole": "無法優化 {role} 角色的訊息",
      "saveHistoryFailed": "儲存歷史紀錄失敗",
      "patchApplyFailed": "未能自動套用修復，請手動編輯",
      "messageNotFound": "找不到訊息",
      "noVersionSelected": "請先選擇要套用的版本",
      "noContentToApply": "沒有可套用的內容",
      "messageNotFoundInSnapshot": "歷史紀錄恢復成功，但找不到被優化的訊息",
      "restoredFromLegacyHistory": "從舊版本歷史紀錄恢復（僅恢復被優化的訊息）",
      "messageNotFoundInCurrentConversation": "目前對話中找不到被優化的訊息，無法恢復",
      "optimizeCompleteButHistoryFailed": "優化完成，但歷史紀錄儲存失敗，版本管理暫時不可用",
      "iterateCompleteButHistoryFailed": "迭代完成，但歷史紀錄儲存失敗，版本管理暫時不可用",
      "promptGardenExampleInputImageLoadFailed": "範例輸入圖載入失敗，請檢查 Prompt Garden /prompt-assets 的 CORS 設定。",
      "promptGardenExampleInputImagesPartialLoadFailed": "部分範例輸入圖載入失敗，請檢查 Prompt Garden /prompt-assets 的 CORS 設定。",
      "promptGardenFavoriteSaveFailed": "Prompt Garden 匯入成功，但收藏未儲存。",
      "startupRepair": "啟動時已自動修復 {count} 項本地儲存異常。",
      "chunkLoadRefreshConfirm": "偵測到應用已更新。為繼續使用，請重新整理頁面（不會清除歷史紀錄和設定）。現在重新整理嗎？",
      "chunkLoadRefreshDeclined": "已取消重新整理；部分功能可能無法正常使用。"
    },
    "info": {
      "modelUpdated": "模型已更新",
      "templateSelected": "選擇範本",
      "optimizationModeAutoSwitched": "已自動切換到{mode}提示詞優化模式",
      "switchedToImageMode": "已自動切換到圖片模式",
      "switchedToFunctionMode": "已自動切換到{mode}模式",
      "multiTurnOptimizationPrompt": "多輪對話優化（{count}條訊息）"
    }
  },
  "log": {
    "info": {
      "initializing": "正在初始化...",
      "initBaseServicesStart": "開始初始化基礎服務...",
      "templateList": "範本清單",
      "createPromptService": "建立提示詞服務...",
      "initComplete": "初始化完成",
      "templateSelected": "已選擇範本"
    },
    "error": {
      "initBaseServicesFailed": "初始化基礎服務失敗"
    }
  },
  "accessibility": {
    "labels": {
      "contextEditor": "情境編輯器",
      "statisticsToolbar": "統計工具列",
      "editorMain": "編輯器主區域",
      "editorTabs": "編輯器標籤頁",
      "messageCount": "訊息數量",
      "variableCount": "變數數量",
      "messagesTab": "訊息標籤頁",
      "messagesPanel": "訊息面板",
      "messagesList": "訊息清單",
      "conversationMessages": "對話訊息",
      "messageItem": "訊息項目",
      "templatesPanel": "範本面板",
      "templateCard": "範本卡片",
      "toolCount": "工具數量",
      "variablesPanel": "變數面板",
      "emptyMessages": "空訊息狀態",
      "messageIcon": "訊息圖示",
      "addFirstMessage": "新增第一則訊息按鈕",
      "emptyTemplates": "空範本狀態",
      "emptyVariables": "空變數狀態"
    },
    "descriptions": {
      "contextEditor": "編輯和管理對話情境和工具",
      "messagesTab": "用於管理對話訊息的標籤頁"
    },
    "liveRegion": {
      "modalClosed": "模式對話框已關閉",
      "modalOpened": "模態框已開啟",
      "tabChanged": "標籤頁已切換",
      "focusMoved": "已聚焦到 {label}",
      "focusTrapped": "焦點已限制在目前區域內",
      "focusReleased": "焦點限制已解除"
    }
  }
} as const;

export default messages;
