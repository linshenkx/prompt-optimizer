const messages = {
  "common": {
    "loading": "加载中...",
    "save": "保存",
    "cancel": "取消",
    "confirm": "确认",
    "retry": "重试",
    "delete": "删除",
    "edit": "编辑",
    "create": "创建",
    "update": "更新",
    "search": "搜索",
    "settings": "设置",
    "language": "语言",
    "templates": "优化模板",
    "history": "历史记录",
    "close": "关闭",
    "test": "测试",
    "enable": "启用",
    "disable": "禁用",
    "all": "全部",
    "enabled": "已启用",
    "disabled": "已禁用",
    "add": "添加",
    "remove": "移除",
    "title": "标题",
    "description": "描述",
    "lastModified": "最后修改",
    "noDescription": "暂无描述",
    "builtin": "内置",
    "custom": "自定义",
    "currentTemplate": "当前模板",
    "use": "使用",
    "expand": "展开",
    "collapse": "收起",
    "hide": "隐藏",
    "clear": "清空",
    "workspaceTools": "工作区工具",
    "promptGarden": {
      "title": "Prompt Garden",
      "discover": "发现花园提示词",
      "importPrompt": "导入花园提示词",
      "importFavorite": "导入为收藏",
      "importTitle": "导入 Prompt Garden 提示词",
      "importHint": "粘贴从 Prompt Garden 复制的导入码，也可以粘贴包含 importCode 的链接。",
      "importFavoriteTitle": "从 Prompt Garden 导入收藏",
      "importFavoriteHint": "粘贴 Prompt Garden 导入码或链接，导入后会打开收藏保存确认。",
      "importPlaceholder": "输入导入码",
      "text2ImageGuideTitle": "从 Prompt Garden 发现文生图提示词",
      "text2ImageGuideHint": "没有灵感时，可以先去花园挑一个提示词，或粘贴导入码直接带入当前工作区。",
      "image2ImageGuideTitle": "从 Prompt Garden 发现图生图提示词",
      "image2ImageGuideHint": "没有改图思路时，可以先去花园挑一个图生图提示词，或粘贴导入码带入当前工作区。",
      "noExampleImage": "暂无示例图",
      "imageLoadFailed": "图片加载失败",
      "recommended": "推荐",
      "all": "全部",
      "searchPrompts": "搜索标题、提示词或分类",
      "loadMore": "加载更多",
      "loadFailed": "加载失败",
      "noResults": "没有找到提示词",
      "itemCount": "{count} 条",
      "openGarden": "在 Garden 浏览",
      "inspirationTrigger": "灵感",
      "inspirationStartTitle": "从灵感开始",
      "inspirationTitle": "找点灵感",
      "loadingSuggestions": "正在加载灵感...",
      "refreshSuggestions": "换一批",
      "browseMore": "浏览更多",
      "noSuggestions": "暂时没有推荐，可以去花园浏览或粘贴导入码。",
      "useShort": "使用",
      "replaceImportShort": "替换导入",
      "discoverShort": "去发现",
      "importShort": "粘贴导入码",
      "importingStatus": "正在从 Prompt Garden 获取提示词和图片资源..."
    },
    "clearContent": "清理内容",
    "clearShort": "清空",
    "clearContentWillLabel": "清理内容：",
    "clearContentWill": "提示词、派生结果、测试结果、临时变量",
    "clearContentKeepLabel": "不会清理内容：",
    "clearContentKeep": "模型、模板、布局选择",
    "createdAt": "创建于",
    "version": "V{version}",
    "actions": "操作",
    "optimize": "优化",
    "iterate": "迭代",
    "system": "系统",
    "user": "用户",
    "basic": "基础",
    "context": "上下文",
    "copySuccess": "复制成功",
    "copyFailed": "复制失败",
    "appName": "提示词优化器",
    "selectFile": "选择文件",
    "exporting": "导出中...",
    "importing": "导入中...",
    "number": "数字",
    "integer": "整数",
    "optional": "可选",
    "copy": "复制",
    "fullscreen": "全屏",
    "content": "内容",
    "focus": "聚焦",
    "noContent": "暂无内容",
    "clickToEdit": "点击编辑",
    "generating": "生成中...",
    "generatingReasoning": "思考中...",
    "copyContent": "复制内容",
    "copyAll": "复制全部",
    "expandReasoning": "展开思考过程",
    "collapseReasoning": "收起思考过程",
    "success": "成功",
    "error": "错误",
    "warning": "警告",
    "info": "信息",
    "download": "下载",
    "deleteConfirmation": "你确定要删除吗？",
    "editingDisabledDuringStream": "内容生成期间无法编辑",
    "markdown": "渲染",
    "text": "文本",
    "switchToTextView": "切换到纯文本视图",
    "switchToMarkdownView": "切换到Markdown渲染视图",
    "copied": "已复制",
    "render": "渲染",
    "htmlPreview": "网页预览",
    "previewFailed": "预览运行失败",
    "outputStop": "停止生成",
    "outputCancelled": "生成已停止，已接收内容已保留。",
    "outputFailed": "生成未完成，已接收内容已保留。",
    "outputCapacity": "输出达到本地容量上限，已接收内容已保留。",
    "outputSourceFallback": "为保持页面流畅，已切换为完整源码视图。",
    "source": "原文",
    "reasoning": "思考过程",
    "compare": "对比",
    "moveUp": "上移",
    "moveDown": "下移",
    "preview": "预览",
    "import": "导入",
    "export": "导出",
    "next": "下一步"
  },
  "actions": {
    "copy": "复制",
    "fullscreen": "全屏"
  },
  "copyOpen": {
    "copyOnly": "仅复制",
    "copyAndOpen": "复制并打开 {platform}",
    "selectAction": "选择复制动作",
    "openFailed": "已复制，但打开平台失败",
    "platforms": {
      "chatgpt": "ChatGPT",
      "claude": "Claude",
      "gemini": "Gemini",
      "deepseek": "DeepSeek"
    }
  },
  "nav": {
    "home": "首页",
    "dashboard": "仪表盘",
    "promptOptimizer": "提示词优化器",
    "modelManager": "模型连接",
    "history": "历史记录",
    "templates": "优化模板",
    "dataManager": "数据管理",
    "favorites": "收藏夹",
    "advancedMode": "高级模式",
    "variableManager": "变量管理",
    "tools": "配置",
    "about": "关于",
    "basicMode": "基础",
    "contextMode": "上下文",
    "imageMode": "图像",
    "videoMode": "视频",
    "modeTooltips": {
      "basic": "快速优化与测试单条用户/系统提示词",
      "context": "使用 {'{{'}变量{'}}'} 模板或在多轮对话上下文中定向优化",
      "image": "编写与优化文生图、图生图及多图参考提示词并出图对比",
      "video": "编写、反推参考视频并优化视频生成提示词，多列对比出片效果",
      "arena": "固定同一条提示词与输入，横向对比多个模型或参数的真实输出"
    }
  },
  "about": {
    "title": "提示词优化器",
    "website": "官网",
    "websiteLabel": "always200.com",
    "documentation": "文档站",
    "documentationLabel": "docs.always200.com"
  },
  "docHelp": {
    "openInDocs": "在文档站查看",
    "expandDetails": "展开详细说明",
    "collapseDetails": "收起详细说明",
    "topics": {
      "chooseWorkspace": {
        "title": "如何选择工作区",
        "tooltip": "查看各工作区区别（用户提示词 / 系统提示词 / 变量 / 多消息等）"
      },
      "testingEvaluation": {
        "title": "测试与评估说明",
        "tooltip": "了解左侧优化与右侧测试、分析与评估的区别"
      },
      "models": {
        "title": "模型连接说明",
        "tooltip": "了解文本、图像、视频连接与功能默认的配置方式"
      },
      "templates": {
        "title": "优化模板说明",
        "tooltip": "了解内置/自定义优化模板与迭代模板的用法"
      },
      "variables": {
        "title": "变量管理说明",
        "tooltip": "了解全局变量、临时变量与预定义变量的区别和语法"
      },
      "context": {
        "title": "多消息与上下文说明",
        "tooltip": "了解如何在多轮对话中管理消息、上下文变量与工具"
      },
      "arena": {
        "title": "竞技场说明",
        "tooltip": "了解如何用同一提示词横向对比多个模型或参数"
      },
      "data": {
        "title": "数据管理与备份说明",
        "tooltip": "了解本地导入导出、云端备份与导入码的使用方式"
      },
      "text2imageWorkspace": {
        "title": "文生图工作区说明",
        "tooltip": "了解文生图提示词优化、参考图复刻与多列出图对比"
      },
      "image2imageWorkspace": {
        "title": "图生图工作区说明",
        "tooltip": "了解基于单张输入图的改图提示词优化与多列对比"
      },
      "multiimageWorkspace": {
        "title": "多图生图工作区说明",
        "tooltip": "了解图1/图2顺序语义与多图组合生成对比"
      },
      "videoWorkspace": {
        "title": "视频工作区说明",
        "tooltip": "了解视频提示词编写、参考视频复刻与多列出片对比"
      }
    }
  },
  "settings": {
    "title": "设置",
    "advancedMode": "启用高级功能",
    "advancedModeTooltip": "启用自定义变量和高级会话管理功能",
    "advancedModeActive": "高级功能已启用",
    "language": "语言设置",
    "languageSwitcher": {
      "label": "切换语言",
      "ariaLabel": "切换语言（当前：{language}）",
      "languages": {
        "zh-CN": "简体中文",
        "zh-TW": "繁體中文",
        "en-US": "English"
      }
    },
    "theme": "主题设置",
    "apiSettings": "API设置",
    "about": "关于"
  },
  "theme": {
    "title": "主题设置",
    "light": "日间",
    "dark": "夜间",
    "blue": "蓝色",
    "classic": "米杏",
    "green": "绿色",
    "purple": "紫色"
  },
  "toast": {
    "error": {
      "serviceInit": "服务未初始化，请稍后重试",
      "optimizeFailed": "优化失败",
      "iterateFailed": "迭代失败",
      "compareFailed": "对比分析失败",
      "noVersionsToCompare": "没有足够的版本进行对比",
      "noPreviousVersion": "没有前一版本可供对比",
      "loadChainFailed": "加载优化历史失败",
      "historyUnavailable": "历史记录服务暂不可用",
      "invalidVersion": "无效的版本",
      "testFailed": "测试失败",
      "testError": "测试过程中发生错误",
      "loadTemplatesFailed": "加载模板失败",
      "initFailed": "初始化失败：{error}",
      "loadModelsFailed": "加载模型列表失败",
      "initModelSelectFailed": "初始化模型选择失败",
      "initTemplateSelectFailed": "初始化模板选择失败",
      "loadHistoryFailed": "加载历史记录失败",
      "clearHistoryFailed": "清空历史记录失败",
      "historyChainDeleteFailed": "删除历史记录失败",
      "historyRestoreFailed": "历史记录恢复失败：{error}",
      "selectTemplateFailed": "选择模板失败：{error}",
      "noOptimizeTemplate": "请先选择优化模板",
      "noOptimizeModel": "请先选择优化模型",
      "noIterateTemplate": "请先选择迭代模板",
      "incompleteTestInfo": "请填写完整的测试信息",
      "favoriteNotInitialized": "收藏功能未初始化",
      "noContentToSave": "没有可保存的内容",
      "noDefaultTemplate": "无法加载默认模板",
      "optimizeProcessFailed": "优化过程出错",
      "promptServiceUnavailable": "优化服务暂不可用",
      "testProcessError": "测试过程中发生错误",
      "initTemplateFailed": "初始化模板选择失败",
      "appInitFailed": "应用初始化失败，请刷新或联系支持",
      "loadRecordFailed": "加载版本内容失败",
      "promptGardenImportFailed": "从 Prompt Garden 导入失败"
    },
    "success": {
      "optimizeSuccess": "优化成功",
      "iterateComplete": "迭代优化完成",
      "iterateSuccess": "迭代优化成功",
      "modelSelected": "已选择模型: {name}",
      "templateSelected": "已选择{type}模板: {name}",
      "historyClear": "历史记录已清空",
      "historyChainDeleted": "历史记录已删除",
      "historyLoaded": "历史记录已加载",
      "exitCompare": "已退出对比模式",
      "compareEnabled": "对比模式已启用",
      "optimizeAndApply": "已优化并应用 ({version})",
      "versionApplied": "已应用到会话",
      "chainAutoRestored": "已从历史记录自动恢复优化链",
      "imageHistoryRestored": "图像历史记录已恢复",
      "conversationRestored": "已从历史记录恢复完整会话",
      "imageFavoriteLoaded": "收藏的图像提示词已加载",
      "favoriteLoaded": "已将提示词加载到输入框",
      "promptGardenImportSuccess": "已从 Prompt Garden 导入",
      "localEditSaved": "已保存为新版本",
      "testComplete": "测试完成",
      "optimizeCompleteNoHistory": "提示词优化完成（历史记录服务不可用）",
      "iterateCompleteNoHistory": "迭代完成（历史记录服务不可用）"
    },
    "warn": {
      "loadOptimizeTemplateFailed": "加载已保存的优化模板失败",
      "loadIterateTemplateFailed": "加载已保存的迭代模板失败"
    },
    "warning": {
      "cannotOptimizeRole": "无法优化 {role} 角色的消息",
      "saveHistoryFailed": "保存历史记录失败",
      "patchApplyFailed": "未能自动应用修复，请手动编辑",
      "messageNotFound": "未找到消息",
      "noVersionSelected": "请先选择要应用的版本",
      "noContentToApply": "没有可应用的内容",
      "messageNotFoundInSnapshot": "历史记录恢复成功，但未找到被优化的消息",
      "restoredFromLegacyHistory": "从旧版本历史记录恢复（仅恢复被优化的消息）",
      "messageNotFoundInCurrentConversation": "当前会话中未找到被优化的消息，无法恢复",
      "optimizeCompleteButHistoryFailed": "优化完成，但历史记录保存失败，版本管理暂时不可用",
      "iterateCompleteButHistoryFailed": "迭代完成，但历史记录保存失败，版本管理暂时不可用",
      "promptGardenExampleInputImageLoadFailed": "示例输入图加载失败，请检查 Prompt Garden /prompt-assets 的 CORS 配置。",
      "promptGardenExampleInputImagesPartialLoadFailed": "部分示例输入图加载失败，请检查 Prompt Garden /prompt-assets 的 CORS 配置。",
      "promptGardenFavoriteSaveFailed": "Prompt Garden 导入成功，但收藏未保存。",
      "startupRepair": "启动时已自动修复 {count} 项本地存储异常。",
      "chunkLoadRefreshConfirm": "检测到应用已更新。为继续使用，请刷新页面（不会清除历史记录和设置）。现在刷新吗？",
      "chunkLoadRefreshDeclined": "已取消刷新；部分功能可能无法正常使用。"
    },
    "info": {
      "modelUpdated": "模型已更新",
      "templateSelected": "选择模板",
      "optimizationModeAutoSwitched": "已自动切换到{mode}提示词优化模式",
      "switchedToImageMode": "已自动切换到图像模式",
      "switchedToFunctionMode": "已自动切换到{mode}模式",
      "multiTurnOptimizationPrompt": "多轮对话优化（{count}条消息）"
    }
  },
  "log": {
    "info": {
      "initializing": "正在初始化...",
      "initBaseServicesStart": "开始初始化基础服务...",
      "templateList": "模板列表",
      "createPromptService": "创建提示词服务...",
      "initComplete": "初始化完成",
      "templateSelected": "已选择模板"
    },
    "error": {
      "initBaseServicesFailed": "初始化基础服务失败"
    }
  },
  "accessibility": {
    "labels": {
      "contextEditor": "上下文编辑器",
      "statisticsToolbar": "统计工具栏",
      "editorMain": "编辑器主区域",
      "editorTabs": "编辑器标签页",
      "messageCount": "消息数量",
      "variableCount": "变量数量",
      "messagesTab": "消息标签页",
      "messagesPanel": "消息面板",
      "messagesList": "消息列表",
      "conversationMessages": "对话消息",
      "messageItem": "消息项",
      "templatesPanel": "模板面板",
      "templateCard": "模板卡片",
      "toolCount": "工具数量",
      "variablesPanel": "变量面板",
      "emptyMessages": "空消息状态",
      "messageIcon": "消息图标",
      "addFirstMessage": "添加第一条消息按钮",
      "emptyTemplates": "空模板状态",
      "emptyVariables": "空变量状态"
    },
    "descriptions": {
      "contextEditor": "编辑和管理对话上下文和工具",
      "messagesTab": "用于管理对话消息的标签页"
    },
    "liveRegion": {
      "modalClosed": "模式对话框已关闭",
      "modalOpened": "模态框已打开",
      "tabChanged": "标签页已切换",
      "focusMoved": "已聚焦到 {label}",
      "focusTrapped": "焦点已限制在当前区域内",
      "focusReleased": "焦点限制已解除"
    }
  }
} as const;

export default messages;
