const messages = {
  "common": {
    "loading": "Loading...",
    "save": "Save",
    "cancel": "Cancel",
    "confirm": "Confirm",
    "retry": "Retry",
    "delete": "Delete",
    "edit": "Edit",
    "copy": "Copy",
    "fullscreen": "Fullscreen",
    "create": "Create",
    "update": "Update",
    "search": "Search",
    "settings": "Settings",
    "language": "Language",
    "templates": "Templates",
    "history": "History",
    "close": "Close",
    "test": "Test",
    "enable": "Enable",
    "disable": "Disable",
    "all": "All",
    "enabled": "Enabled",
    "disabled": "Disabled",
    "add": "Add",
    "remove": "Remove",
    "title": "Title",
    "description": "Description",
    "lastModified": "Last Modified",
    "noDescription": "No description",
    "builtin": "Built-in",
    "custom": "Custom",
    "currentTemplate": "Current Template",
    "use": "Use",
    "expand": "Expand",
    "collapse": "Collapse",
    "hide": "Hide",
    "clear": "Clear",
    "workspaceTools": "Workspace Tools",
    "promptGarden": {
      "title": "Prompt Garden",
      "discover": "Discover Garden Prompts",
      "importPrompt": "Import Garden Prompt",
      "importFavorite": "Import as Favorite",
      "importTitle": "Import Prompt Garden Prompt",
      "importHint": "Paste the import code copied from Prompt Garden, or paste a link that contains importCode.",
      "importFavoriteTitle": "Import Prompt Garden Favorite",
      "importFavoriteHint": "Paste a Prompt Garden import code or link. A save-favorite confirmation will open after import.",
      "importPlaceholder": "Enter import code",
      "text2ImageGuideTitle": "Discover text-to-image prompts in Prompt Garden",
      "text2ImageGuideHint": "When you need a starting point, browse Garden prompts or paste an import code into this workspace.",
      "image2ImageGuideTitle": "Discover image-to-image prompts in Prompt Garden",
      "image2ImageGuideHint": "When you need an editing direction, browse Garden prompts or paste an import code into this workspace.",
      "noExampleImage": "No example image",
      "imageLoadFailed": "Image could not load",
      "recommended": "Recommended",
      "all": "All",
      "searchPrompts": "Search titles, prompts or categories",
      "loadMore": "Load more",
      "loadFailed": "Could not load prompts",
      "noResults": "No prompts found",
      "itemCount": "{count} prompts",
      "openGarden": "Browse Garden",
      "inspirationTrigger": "Inspiration",
      "inspirationStartTitle": "Start with inspiration",
      "inspirationTitle": "Find inspiration",
      "loadingSuggestions": "Loading inspiration...",
      "refreshSuggestions": "Refresh suggestions",
      "browseMore": "Browse more",
      "noSuggestions": "No suggestions right now. Browse Garden or paste an import code.",
      "useShort": "Use",
      "replaceImportShort": "Replace import",
      "discoverShort": "Discover",
      "importShort": "Paste code",
      "importingStatus": "Importing prompt and image resources from Prompt Garden..."
    },
    "clearContent": "Clear Content",
    "clearShort": "Clear",
    "clearContentWillLabel": "Clears:",
    "clearContentWill": "prompts, derived results, test outputs, temporary variables",
    "clearContentKeepLabel": "Keeps:",
    "clearContentKeep": "model, template, and layout selections",
    "createdAt": "Created at",
    "version": "V{version}",
    "actions": "Actions",
    "optimize": "Optimize",
    "iterate": "Iterate",
    "system": "System",
    "user": "User",
    "basic": "Basic",
    "context": "Context",
    "copySuccess": "Copied to clipboard",
    "copyFailed": "Copy Failed",
    "appName": "Prompt Optimizer",
    "selectFile": "Select File",
    "exporting": "Exporting...",
    "importing": "Importing...",
    "number": "Number",
    "integer": "Integer",
    "optional": "Optional",
    "content": "Content",
    "noContent": "No content",
    "clickToEdit": "Click to edit",
    "generating": "Generating...",
    "generatingReasoning": "Thinking...",
    "copyContent": "Copy Content",
    "copyAll": "Copy All",
    "focus": "Focus",
    "expandReasoning": "Expand reasoning",
    "collapseReasoning": "Collapse reasoning",
    "success": "Success",
    "error": "Error",
    "warning": "Warning",
    "info": "Info",
    "download": "Download",
    "deleteConfirmation": "Are you sure you want to delete this?",
    "editingDisabledDuringStream": "Editing is disabled while content is being generated",
    "markdown": "Render",
    "text": "Text",
    "switchToTextView": "Switch to Plain Text View",
    "switchToMarkdownView": "Switch to Markdown Render View",
    "copied": "Copied",
    "render": "Render",
    "htmlPreview": "HTML preview",
    "previewFailed": "Preview failed",
    "outputStop": "Stop",
    "outputCancelled": "Generation stopped. Received content is retained.",
    "outputFailed": "Generation did not complete. Received content is retained.",
    "outputCapacity": "Local output capacity reached. Received content is retained.",
    "outputSourceFallback": "Showing the complete source within the display resource budget.",
    "source": "Source",
    "reasoning": "Reasoning",
    "compare": "Compare",
    "moveUp": "Move Up",
    "moveDown": "Move Down",
    "preview": "Preview",
    "import": "Import",
    "export": "Export",
    "next": "Next"
  },
  "actions": {
    "copy": "Copy",
    "fullscreen": "Fullscreen"
  },
  "copyOpen": {
    "copyOnly": "Copy only",
    "copyAndOpen": "Copy and open {platform}",
    "selectAction": "Choose copy action",
    "openFailed": "Copied, but failed to open the platform",
    "platforms": {
      "chatgpt": "ChatGPT",
      "claude": "Claude",
      "gemini": "Gemini",
      "deepseek": "DeepSeek"
    }
  },
  "nav": {
    "home": "Home",
    "dashboard": "Dashboard",
    "promptOptimizer": "Prompt Optimizer",
    "modelManager": "Model Connections",
    "history": "History",
    "templates": "Templates",
    "dataManager": "Data Manager",
    "favorites": "Favorite Library",
    "advancedMode": "Advanced Mode",
    "variableManager": "Variable Manager",
    "tools": "Tools",
    "about": "About",
    "basicMode": "Basic",
    "contextMode": "Context",
    "imageMode": "Image",
    "videoMode": "Video",
    "modeTooltips": {
      "basic": "Quickly optimize and test a standalone user or system prompt",
      "context": "Build reusable {'{{'}variable{'}}'} templates or optimize messages inside multi-turn conversations",
      "image": "Author, optimize, and compare text-to-image, image-to-image, and multi-image prompts",
      "video": "Write, reverse-engineer, and optimize video prompts with side-by-side generation comparison",
      "arena": "Compare real outputs across models or parameter settings using the same prompt and input"
    }
  },
  "about": {
    "title": "Prompt Optimizer",
    "website": "Website",
    "websiteLabel": "always200.com",
    "documentation": "Docs",
    "documentationLabel": "docs.always200.com"
  },
  "docHelp": {
    "openInDocs": "Open in Docs",
    "expandDetails": "Show Full Guide",
    "collapseDetails": "Show Quick Summary",
    "topics": {
      "chooseWorkspace": {
        "title": "Choose Workspace",
        "tooltip": "Compare workspaces (User Prompt, System Prompt, Variable, Context, etc.)"
      },
      "testingEvaluation": {
        "title": "Testing & Evaluation",
        "tooltip": "Understand left-side editing vs right-side testing and evaluation"
      },
      "models": {
        "title": "Model Connections",
        "tooltip": "Learn how to configure text, image, video connections and function defaults"
      },
      "templates": {
        "title": "Optimization Templates",
        "tooltip": "Learn how built-in/custom optimization and iteration templates work"
      },
      "variables": {
        "title": "Variable Management",
        "tooltip": "Learn the differences and syntax for global, temporary, and predefined variables"
      },
      "context": {
        "title": "Context & Multi-Message",
        "tooltip": "Learn how to manage multi-turn messages, context variables, and tools"
      },
      "arena": {
        "title": "Arena",
        "tooltip": "Learn how to compare models or parameters side by side on the same prompt"
      },
      "data": {
        "title": "Data Management & Backup",
        "tooltip": "Learn about local import/export, cloud backups, and import codes"
      },
      "text2imageWorkspace": {
        "title": "Text-to-Image Workspace",
        "tooltip": "Learn how to optimize text-to-image prompts, replicate reference images, and compare outputs"
      },
      "image2imageWorkspace": {
        "title": "Image-to-Image Workspace",
        "tooltip": "Learn how to optimize image-editing prompts and compare results on the same input image"
      },
      "multiimageWorkspace": {
        "title": "Multi-Image Workspace",
        "tooltip": "Learn Image 1/Image 2 ordering semantics and multi-image generation comparison"
      },
      "videoWorkspace": {
        "title": "Video Workspace",
        "tooltip": "Learn how to write video prompts, replicate reference clips, and compare renders"
      }
    }
  },
  "settings": {
    "title": "Settings",
    "advancedMode": "Enable Advanced Features",
    "advancedModeTooltip": "Enable custom variables and advanced conversation management",
    "advancedModeActive": "Advanced features are enabled",
    "language": "Language Settings",
    "languageSwitcher": {
      "label": "Switch language",
      "ariaLabel": "Switch language ({language})",
      "languages": {
        "zh-CN": "简体中文",
        "zh-TW": "繁體中文",
        "en-US": "English"
      }
    },
    "theme": "Theme Settings",
    "apiSettings": "API Settings",
    "about": "About"
  },
  "theme": {
    "title": "Theme Settings",
    "light": "Light",
    "dark": "Dark",
    "blue": "Blue",
    "classic": "Beige",
    "green": "Green",
    "purple": "Purple"
  },
  "toast": {
    "error": {
      "serviceInit": "Service not initialized, please try again later",
      "optimizeFailed": "Optimization failed",
      "iterateFailed": "Iteration failed",
      "compareFailed": "Comparison analysis failed",
      "noVersionsToCompare": "Not enough versions to compare",
      "noPreviousVersion": "No previous version available for comparison",
      "loadChainFailed": "Failed to load optimization history",
      "historyUnavailable": "History service is currently unavailable",
      "invalidVersion": "Invalid version",
      "testFailed": "Test failed",
      "testError": "Error occurred during test",
      "loadTemplatesFailed": "Failed to load templates",
      "initFailed": "Initialization failed: {error}",
      "loadModelsFailed": "Failed to load model list",
      "initModelSelectFailed": "Failed to initialize model selection",
      "initTemplateSelectFailed": "Failed to initialize template selection",
      "loadHistoryFailed": "Failed to load history",
      "clearHistoryFailed": "Failed to clear history",
      "historyChainDeleteFailed": "Failed to delete history record",
      "historyRestoreFailed": "History restore failed: {error}",
      "selectTemplateFailed": "Failed to select template: {error}",
      "noOptimizeTemplate": "Please select an optimization template first",
      "noOptimizeModel": "Please select an optimization model first",
      "noIterateTemplate": "Please select an iteration template first",
      "incompleteTestInfo": "Please fill in complete test information",
      "favoriteNotInitialized": "Favorite feature not initialized",
      "noContentToSave": "No content to save",
      "noDefaultTemplate": "Failed to load default template",
      "optimizeProcessFailed": "Error in optimization process",
      "promptServiceUnavailable": "Optimization service is currently unavailable",
      "testProcessError": "Error occurred during test process",
      "initTemplateFailed": "Failed to initialize template selection",
      "appInitFailed": "Application initialization failed, please refresh or contact support",
      "loadRecordFailed": "Failed to load version content",
      "promptGardenImportFailed": "Failed to import from Prompt Garden"
    },
    "success": {
      "optimizeSuccess": "Optimization successful",
      "iterateComplete": "Iteration optimization completed",
      "iterateSuccess": "Iteration optimization successful",
      "modelSelected": "Model selected: {name}",
      "templateSelected": "{type} template selected: {name}",
      "historyClear": "History cleared",
      "historyChainDeleted": "History record deleted",
      "historyLoaded": "History loaded successfully",
      "exitCompare": "Exited compare mode",
      "compareEnabled": "Compare mode enabled",
      "optimizeAndApply": "Optimized and applied ({version})",
      "versionApplied": "Applied to conversation",
      "chainAutoRestored": "Optimization chain automatically restored from history",
      "imageHistoryRestored": "Image history restored",
      "conversationRestored": "Complete conversation restored from history",
      "imageFavoriteLoaded": "Favorite image prompt loaded",
      "favoriteLoaded": "Prompt loaded to input",
      "promptGardenImportSuccess": "Imported from Prompt Garden",
      "localEditSaved": "Saved as a new version",
      "testComplete": "Test complete",
      "optimizeCompleteNoHistory": "Prompt optimization complete (history service unavailable)",
      "iterateCompleteNoHistory": "Iteration complete (history service unavailable)"
    },
    "warn": {
      "loadOptimizeTemplateFailed": "Failed to load saved optimization template",
      "loadIterateTemplateFailed": "Failed to load saved iteration template"
    },
    "warning": {
      "cannotOptimizeRole": "Cannot optimize {role} role messages",
      "saveHistoryFailed": "Failed to save history",
      "patchApplyFailed": "Couldn't apply the fix automatically. Please edit manually.",
      "messageNotFound": "Message not found",
      "noVersionSelected": "Please select a version to apply",
      "noContentToApply": "No content to apply",
      "messageNotFoundInSnapshot": "History restored successfully, but optimized message not found",
      "restoredFromLegacyHistory": "Restored from legacy history (only optimized message restored)",
      "messageNotFoundInCurrentConversation": "Optimized message not found in current conversation, cannot restore",
      "optimizeCompleteButHistoryFailed": "Optimization complete, but history save failed. Version management temporarily unavailable",
      "iterateCompleteButHistoryFailed": "Iteration complete, but history save failed. Version management temporarily unavailable",
      "promptGardenExampleInputImageLoadFailed": "Failed to load the example input image. Check the Prompt Garden /prompt-assets CORS configuration.",
      "promptGardenExampleInputImagesPartialLoadFailed": "Some example input images could not be loaded. Check the Prompt Garden /prompt-assets CORS configuration.",
      "promptGardenFavoriteSaveFailed": "Prompt Garden import succeeded, but saving the favorite failed.",
      "startupRepair": "Automatically repaired {count} local storage issue(s) during startup.",
      "chunkLoadRefreshConfirm": "A new version is available. Please refresh the page to continue (this won't clear your history or settings). Refresh now?",
      "chunkLoadRefreshDeclined": "Refresh cancelled; some features may not work properly."
    },
    "info": {
      "modelUpdated": "Model updated",
      "templateSelected": "Template selected",
      "optimizationModeAutoSwitched": "Automatically switched to {mode} prompt optimization mode",
      "switchedToImageMode": "Automatically switched to image mode",
      "switchedToFunctionMode": "Automatically switched to {mode} mode",
      "multiTurnOptimizationPrompt": "Multi-turn conversation optimization ({count} messages)"
    }
  },
  "log": {
    "info": {
      "initializing": "Initializing...",
      "initBaseServicesStart": "Starting to initialize base services...",
      "templateList": "Template list",
      "createPromptService": "Creating prompt service...",
      "initComplete": "Initialization complete",
      "templateSelected": "Template selected"
    },
    "error": {
      "initBaseServicesFailed": "Failed to initialize base services"
    }
  },
  "accessibility": {
    "labels": {
      "contextEditor": "Context Editor",
      "statisticsToolbar": "Statistics Toolbar",
      "editorMain": "Editor Main Area",
      "editorTabs": "Editor Tabs",
      "messageCount": "Message Count",
      "variableCount": "Variable Count",
      "messagesTab": "Messages Tab",
      "messagesPanel": "Messages Panel",
      "messagesList": "Messages List",
      "conversationMessages": "Conversation Messages",
      "messageItem": "Message Item",
      "templatesPanel": "Templates panel",
      "templateCard": "Template card",
      "toolCount": "Tool Count",
      "variablesPanel": "Variables Panel",
      "emptyMessages": "Empty messages state",
      "messageIcon": "Message icon",
      "addFirstMessage": "Add first message button",
      "emptyTemplates": "Empty templates state",
      "emptyVariables": "Empty variables state"
    },
    "descriptions": {
      "contextEditor": "Edit and manage conversation context and tools",
      "messagesTab": "Tab for managing conversation messages"
    },
    "liveRegion": {
      "modalOpened": "Modal dialog opened",
      "modalClosed": "Modal dialog closed",
      "tabChanged": "Tab changed",
      "focusMoved": "Focused on {label}",
      "focusTrapped": "Focus is now trapped within the current region",
      "focusReleased": "Focus trap released"
    }
  }
} as const;

export default messages;
