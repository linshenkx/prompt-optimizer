const messages = {
  "history": {
    "title": "History",
    "iterationNote": "Iteration Note",
    "optimizedPrompt": "Optimized Prompt",
    "searchPlaceholder": "Search history...",
    "confirmClear": "Are you sure you want to clear all history records? This action cannot be undone.",
    "confirmDeleteChain": "Are you sure you want to delete this history record? This action cannot be undone.",
    "cleared": "History cleared",
    "chainDeleted": "History record deleted",
    "useThisVersion": "Use This Version",
    "noHistory": "No history records"
  },
  "test": {
    "config": {
      "target": "Target",
      "unassigned": "Unassigned"
    },
    "title": "Test",
    "areaTitle": "Test Area",
    "content": "Sample User Input",
    "placeholder": "Enter a sample user message or material to run with the system prompt on the left (e.g., Translate this paragraph into English…)",
    "modes": {
      "simple": "Simple Mode",
      "conversation": "Conversation Mode"
    },
    "simpleMode": {
      "label": "Sample User Input",
      "placeholder": "Enter a sample user message or material to run with the system prompt on the left (e.g., Translate this paragraph into English…)",
      "help": "Simulates a real user message to verify the system prompt on the left. To optimize and run a standalone task prompt directly, switch to User Prompt."
    },
    "image": {
      "attach": "Attach test image",
      "replace": "Replace test image",
      "remove": "Remove test image",
      "previewAlt": "Attached test image",
      "unsupportedFormat": "Only PNG or JPEG images are supported",
      "tooLarge": "Image must not exceed 5 MiB",
      "readFailed": "Could not read the selected image",
      "visionHint": "The selected model must support image input",
      "evaluationLabel": "Test image"
    },
    "model": "Test Model",
    "columnOverrides": {
      "action": "Overrides",
      "actionAria": "Override variables for column {column}",
      "badgeAria": "Column {column} overrides {count} variable(s)",
      "title": "Column {column} variable overrides",
      "hint": "Applies only to this column. Leave empty to inherit the shared value.",
      "reset": "Reset",
      "inherited": "Inherited",
      "overridden": "Overridden",
      "inheritPlaceholder": "Inherit: {value}",
      "emptyPlaceholder": "Value for this column"
    },
    "startTest": "Test",
    "startCompare": "Test",
    "testing": "Testing...",
    "toggleCompare": {
      "enable": "Enable Compare",
      "disable": "Disable Compare"
    },
    "compareMode": "Compare Mode",
    "layout": {
      "columns": "Columns",
      "workspace": "Workspace",
      "previous": "Previous",
      "original": "Original",
      "previousHelp": {
        "dynamic": "",
        "currentBase": "The workspace has unsaved edits, so this uses the current saved version.",
        "earlierSaved": "The workspace is already saved, so this uses the version before it.",
        "originalFallback": "There is no earlier version yet, so this uses the original prompt.",
        "sameAsWorkspace": "It currently matches the workspace, so compare will treat it like a retest."
      },
      "latest": "Latest",
      "runAll": "Run All",
      "runThisColumn": "Run This Column",
      "stale": "Config Changed"
    },
    "originalResult": "Result A",
    "optimizedResult": "Result B",
    "compareResultA": "Result A",
    "compareResultB": "Result B",
    "testResult": "Test Result",
    "emptyHint": {
      "basicUser": "Click Run All (or run a column) above to compare real responses from your Original and Optimized prompts",
      "basicSystem": "Enter a Sample User Input above first, then click Run All to compare how each system prompt version responds",
      "proVariable": "Fill in variable values above and click Run All to compare real outputs across template versions",
      "proMulti": "Click Run All to execute the full conversation and compare responses or tool calls across message versions",
      "arena": "Enter a prompt above and choose a model for this column to view its real output here"
    },
    "userPromptTest": "User Prompt Test",
    "advanced": {
      "startTest": "Test",
      "result": "Test Result",
      "messageCount": "{count} messages",
      "missingVariables": "{count} missing variables"
    },
    "error": {
      "failed": "Test Failed",
      "noModel": "Please select a test model first",
      "noTestContent": "Please enter test content",
      "noWorkspacePrompt": "Workspace is empty. Please enter or generate a prompt in the workspace first",
      "noOriginalPrompt": "Please enter the original prompt first",
      "noOptimizedPrompt": "Please generate the optimized prompt first",
      "missingVariables": "Missing or empty variables: {vars}",
      "forbiddenTemplateSyntax": "Unescaped Mustache syntax (e.g. triple braces or ampersand tags) is not supported. Please use normal variable placeholders.",
      "originalTestFailed": "Original prompt test failed",
      "optimizedTestFailed": "Optimized prompt test failed",
      "saveToGlobalFailed": "Failed to save variable {name} to global"
    },
    "enableMarkdown": "Enable Markdown rendering",
    "disableMarkdown": "Disable Markdown rendering",
    "thinking": "Thinking Process",
    "tokenUsage": {
      "summary": "{count} tokens",
      "input": "Input",
      "output": "Output",
      "cached": "Cached",
      "total": "Total"
    },
    "variables": {
      "detected": "Variables Detected",
      "manageVariables": "Manage Variables",
      "viewPreview": "View Preview",
      "title": "Variables",
      "formTitle": "Temporary Variables",
      "variablesCount": "variables",
      "clearAll": "Clear All",
      "inputPlaceholder": "Enter variable value",
      "overridesGlobal": "Overrides global",
      "noVariables": "No variables detected",
      "previewTitle": "Preview Result",
      "firstRound": "First Round (Builtin Variables)",
      "secondRound": "Second Round (Custom Variables)",
      "builtinVars": "Builtin Variables",
      "customVars": "Custom Variables",
      "finalPreview": "Final Preview",
      "missingVars": "Missing Variables",
      "saveToGlobal": "Save to Global Variables",
      "savedToGlobal": "Saved to Global Variables",
      "emptyValueWarning": "Empty value, cannot save",
      "tempCount": "{count} temporary variables",
      "addVariable": "Add Variable",
      "nameRequired": "Variable name is required",
      "addSuccess": "Variable added successfully",
      "clearAllConfirm": "Clear all temporary variables ({count})?",
      "renameSuccess": "Variable name changed from {oldName} to {newName}",
      "renameNotSupported": "Renaming variables isn't supported in this view",
      "deleteSuccess": "Variable {name} deleted",
      "clearSuccess": "All temporary variables cleared",
      "delete": "Delete this variable",
      "fullscreenEdit": "Edit value in fullscreen",
      "countBadge": "Variables ({count})",
      "pinnedBadge": "Variables ({count}) · Pinned",
      "pin": "Pin",
      "unpin": "Unpin"
    },
    "variableValueGeneration": {
      "generateButton": "Smart Fill Variable Values",
      "generating": "Generating intelligently...",
      "dialogTitle": "Preview Generated Variable Values",
      "variableName": "Variable Name",
      "generatedValue": "Generated Value",
      "valuePlaceholder": "Enter variable value",
      "reason": "Generation Reason",
      "confidence": "Confidence",
      "selected": "Selected",
      "batchApply": "Batch Apply ({count})",
      "noVariablesToGenerate": "No variables need values",
      "generateFailed": "Variable value generation failed",
      "applySuccess": "Successfully applied {count} variable values",
      "noPrompt": "Please enter or generate an optimized prompt first",
      "noMissingVariables": "All variables are already filled",
      "serviceNotReady": "Variable value generation service not ready",
      "noValues": "No variable values generated"
    },
    "invalidVariables": "Invalid variable data",
    "getVariablesFailed": "Failed to get variables"
  },
  "evaluation": {
    "button": "Evaluate",
    "evaluate": "Evaluate",
    "evaluateTooltip": "Score this test output and generate improvement suggestions for the prompt",
    "reEvaluate": "Re-evaluate",
    "compareEvaluate": "Compare",
    "loading": "Evaluating...",
    "analyzing": "Analyzing...",
    "overallScore": "Overall",
    "dimensions": "Dimension Scores",
    "issues": "Issues",
    "improvements": "Improvements",
    "applyToIterate": "Iterate",
    "rewriteFromEvaluation": "Rewrite",
    "rewriteSkipped": "The evaluation recommends keeping the current prompt unchanged, so rewrite was skipped.",
    "applySuccess": "Applying improvement...",
    "noResult": "No evaluation result yet. Click the evaluate button to start.",
    "viewDetails": "View Details",
    "feedbackAnalyze": "Focus",
    "feedbackTitle": "Focus",
    "optional": "Optional",
    "feedbackPlaceholder": "Describe what to focus on. Analysis will prioritize your notes.",
    "feedbackHint": "Esc to cancel · Ctrl/⌘+Enter to submit",
    "feedbackSubmit": "Submit & Analyze",
    "focus": "Focus",
    "focusTooltip": "Specify optional focus areas for this analysis or evaluation",
    "focusTitle": "Focus",
    "focusPlaceholder": "Optional: what should the evaluation focus on? (e.g. output structure, missing constraints, example length)",
    "focusHint": "Leave blank to run the default smart evaluation.",
    "stale": {
      "default": "This result is based on older content. Re-run the evaluation if needed.",
      "promptOnly": "The prompt has changed. Re-run the analysis if needed.",
      "promptIterate": "The prompt or iterate request has changed. Re-run the analysis if needed.",
      "result": "The test setup or workspace has changed. Re-run the evaluation if needed.",
      "compare": "The test setup or workspace has changed. Re-run the comparison if needed."
    },
    "title": {
      "default": "Evaluation Result",
      "result": "Result Evaluation",
      "compare": "Comparison Evaluation",
      "promptOnly": "Prompt Quality Analysis",
      "promptIterate": "Iteration Analysis"
    },
    "type": {
      "result": "Evaluate This Result",
      "compare": "Compare Evaluation"
    },
    "compareConfig": {
      "button": "Comparison Settings",
      "dialogTitle": "Comparison Settings",
      "helper": "Confirm what role each test column plays. If the system suggestion looks right, you can confirm directly.",
      "helperSummary": "Pick the optimization target first. The previous version follows the current workspace automatically.",
      "summaryTitle": "This Comparison Plan",
      "currentTargetLabel": "Current Optimization Target",
      "currentTargetMissing": "Not selected yet",
      "summaryUnassigned": "Not assigned",
      "summaryUnused": "Not used in this round",
      "summaryNeedTarget": "Optimization target is required",
      "summaryAssigned": "Ready",
      "summaryRequired": "Required",
      "summaryOptional": "Optional",
      "summaryStructured": "Smart compare will judge whether the optimization target improved, how close it is to the reference benchmark, and whether the conclusion looks stable.",
      "summaryGeneric": "This setup is better suited for standard comparison and will not enter pair-by-pair smart compare.",
      "summaryPairs": "Main comparison groups: {pairs}",
      "summaryHints": {
        "target": "Pick the column you are actually trying to improve in this round.",
        "baseline": "Usually the version right before the current workspace, used to verify real progress.",
        "reference": "Usually a stronger or more stable column used as the reference benchmark to learn from.",
        "replica": "Run again to verify whether the conclusion is stable. If previous matches the workspace, it appears here.",
        "referenceBaseline": "Use only when you also want to inspect whether the benchmark column changed."
      },
      "assignedHints": {
        "baselineDynamic": "Resolved automatically from the current workspace.",
        "replicaFromPrevious": "It matches the current workspace content, so it is treated as a repeat check."
      },
      "requireTarget": "Multiple workspace tests were detected. Please choose which one is the optimization target.",
      "targetRequired": "Please choose an optimization target first.",
      "targetNeededShort": "Choose optimization target",
      "reviewNeededShort": "Please reconfirm",
      "autoDetected": "System Suggestion",
      "manualAssigned": "Manual",
      "selectRolePlaceholder": "Choose a role",
      "restoreSuggested": "Restore suggestion",
      "suggestedRoleTag": "System suggestion: {role}",
      "unassignedTag": "Not Clear Yet",
      "unresolvedHint": "This column is not clearly assigned yet, so it will not enter the core smart compare flow.",
      "unresolvedFallbackSummary": "Columns {entries} are not clearly assigned, so this run will fall back to standard comparison.",
      "expiredManualTag": "Needs reconfirmation",
      "expiredManualSummary": "{count} older manual settings are no longer valid, so the system fell back to the current suggestion.",
      "workspaceChangedTag": "Needs reconfirmation",
      "workspaceChangedSummary": "{count} workspace role settings need review because the workspace prompt changed.",
      "keepAuto": "Keep system suggestion",
      "keepAutoWithRole": "Keep system suggestion (current: {role})",
      "useInferred": "Use System Suggestion",
      "clearManual": "Remove Manual Overrides",
      "slotSectionTitle": "Per-Column Setup",
      "slotSectionSummary": "The system already filled in a suggestion for each column. Only change it when it looks wrong.",
      "currentRoleLabel": "Current Role",
      "rolePickerLabel": "Role for this column",
      "suggestedRoleLabel": "System Suggestion",
      "workspaceChangedInline": "The workspace prompt behind this column changed. Please confirm the role again.",
      "planStructuredSummaryDynamic": "This run will center on the current optimization target and focus on whether {focuses}.",
      "planGenericSummary": "The current test columns cannot yet form a stable smart compare setup, so this run will fall back to standard comparison.",
      "structuredFocusJoiner": ", ",
      "structuredFocusFinalJoiner": ", and ",
      "structuredFocus": {
        "targetBaseline": "it improved over the baseline",
        "targetReference": "there is still a gap to the reference benchmark",
        "referenceBaseline": "the same kind of change also holds on the benchmark column",
        "targetReplica": "the current conclusion looks stable"
      },
      "previewModeLabel": "Comparison Mode",
      "previewPairsLabel": "Pair-by-pair groups",
      "previewReasonsLabel": "System Notes",
      "previewModeStructured": "Smart Compare",
      "previewModeGeneric": "Standard Compare",
      "genericFallbackSummary": "This setup will use standard comparison instead of pair-by-pair smart compare.",
      "confirmDisabled": "Resolve the conflicts before confirming",
      "noVersionLabel": "No version selected",
      "noModel": "No model selected",
      "blockingSummary": "The current role setup has conflicts. Please fix them before confirming.",
      "advancedSectionTitle": "Advanced Details",
      "advancedSectionSummary": "This section explains how the system will compare the columns and why.",
      "showAdvancedRoles": "Show Advanced Roles",
      "hideAdvancedRoles": "Hide Advanced Roles",
      "showAdvancedDetails": "View Advanced Details",
      "hideAdvancedDetails": "Hide Advanced Details",
      "advancedConflictTitle": "Issues That Need Resolution",
      "pairValues": {
        "targetBaseline": "Optimization Target vs Baseline (Previous)",
        "targetReference": "Optimization Target vs Reference Benchmark",
        "referenceBaseline": "Reference Benchmark vs Benchmark Baseline",
        "targetReplica": "Optimization Target vs Repeat Check"
      },
      "reasonValues": {
        "duplicateTarget": "There are multiple optimization targets, so the system cannot tell which column you are truly optimizing.",
        "duplicateBaseline": "There are multiple baselines, so the system cannot tell which one should be used as the baseline.",
        "duplicateReference": "There are multiple reference benchmarks, so the system cannot tell which column should be learned from.",
        "duplicateReferenceBaseline": "There are multiple benchmark baselines, so the system cannot tell which one belongs to the benchmark column.",
        "hasAuxiliarySnapshot": "Some selected tests are not meaningful pairwise comparisons, so this run falls back to standard comparison.",
        "missingTarget": "There is no usable optimization target, so smart compare cannot start.",
        "missingStructuredCompanion": "The optimization target is missing a key companion (baseline, reference benchmark, or repeat check), so core pairwise judging cannot run yet.",
        "referenceBaselineWithoutReference": "A benchmark baseline exists without a matching reference benchmark, so that evidence will not participate in smart compare."
      },
      "roleValues": {
        "target": "Optimization Target",
        "baseline": "Baseline (Previous)",
        "reference": "Reference Benchmark",
        "referenceBaseline": "Benchmark Baseline",
        "replica": "Repeat Check",
        "auxiliary": "Other Test"
      },
      "suggestionReasons": {
        "default": "The system inferred this suggestion from the current versions, models, and prompt relationships.",
        "target": {
          "uniqueWorkspace": "This is the only workspace column, so it is suggested as the optimization target.",
          "workspace": "This is the current workspace column, so it is suggested as the optimization target."
        },
        "baseline": {
          "dynamicPrevious": "This is the previous version of the current workspace, so it is suggested as the baseline.",
          "sameModelDifferentPrompt": "It uses the same model as the optimization target but a different prompt, so it is suggested as the baseline."
        },
        "reference": {
          "samePromptDifferentModel": "This is a workspace result from a different model, so it is suggested as the reference benchmark.",
          "differentModel": "It uses a different model from the optimization target, so it is suggested as the reference benchmark."
        },
        "referenceBaseline": {
          "sameModelDifferentPrompt": "It uses the same model as the reference benchmark but a different prompt, so it is suggested as the benchmark baseline."
        },
        "replica": {
          "previousMatchesWorkspace": "It matches the current workspace content, so it is suggested as a repeat check.",
          "samePromptAsTarget": "It uses the same prompt as the optimization target, so it is suggested as a repeat check."
        },
        "auxiliary": {
          "default": "This column will not enter the core pairwise smart compare, so it stays as another test."
        }
      }
    },
    "compareShared": {
      "status": {
        "needTarget": "Please choose the optimization target first.",
        "needReview": "Settings changed. Please confirm again."
      },
      "roleValues": {
        "target": "Optimization Target",
        "baseline": "Baseline (Previous)",
        "reference": "Reference Benchmark",
        "referenceBaseline": "Benchmark Baseline",
        "replica": "Repeat Check",
        "auxiliary": "Other Test"
      },
      "roleDescriptions": {
        "target": "This is the column you are actively optimizing and trying to improve in this round.",
        "baseline": "The comparison baseline can be the original input or another prompt version; it is used to judge whether the target improved.",
        "reference": "This is the reference benchmark worth learning from, usually from a stronger or more stable model.",
        "referenceBaseline": "The benchmark baseline helps judge whether the same prompt change also improves the benchmark column.",
        "replica": "This is a repeat check used to verify whether the conclusion is stable. If previous matches the workspace, it appears here.",
        "auxiliary": "This test can still appear in standard comparison, but it will not become a core smart-compare pair."
      },
      "roleSource": {
        "manual": "You manually confirmed this role.",
        "auto": "This role is suggested automatically by the system."
      },
      "unresolved": {
        "label": "Not Clear Yet",
        "description": "This column is not clearly mapped to a core compare role yet.",
        "source": "The system cannot currently classify it as optimization target, baseline, reference benchmark, or repeat check."
      },
      "review": {
        "workspaceChanged": "The linked workspace prompt changed, so this role should be reviewed again.",
        "staleManual": "The older manual role no longer matches the current comparison setup."
      },
      "roleAction": "Click this tag to update the comparison role.",
      "assignment": {
        "unassigned": "No role has been assigned yet.",
        "manual": "You selected: {role}",
        "auto": "System suggestion: {role}"
      },
      "modeValues": {
        "structured": "Smart Compare",
        "generic": "Standard Compare"
      },
      "recommendationValues": {
        "continue": "Keep Iterating",
        "stop": "Stop for Now",
        "review": "Needs Review"
      }
    },
    "compareHelp": {
      "title": "Compare Evaluation Guide",
      "tooltip": "What is compare evaluation?"
    },
    "compareUnavailable": {
      "missingWorkspace": "Compare evaluation requires at least one workspace test result because the system needs to produce guidance for the current workspace prompt. Run the workspace column first, then compare again."
    },
    "compareSummary": {
      "decision": {
        "title": "Iteration Advice"
      },
      "reusableImprovements": "Reusable Improvements",
      "rewriteButton": "Rewrite from This Evaluation",
      "rewriteSkipHint": "The current guidance says to keep the prompt as-is unless you already confirmed there is still clear, reusable improvement headroom.",
      "rewriteMinorHint": "A smaller correction is recommended here instead of another large rewrite.",
      "compactSignals": {
        "targetVsBaseline": "Previous",
        "targetVsReferenceGap": "Benchmark Gap",
        "improvementHeadroom": "Headroom",
        "overfitRisk": "Sample Bias"
      },
      "reasonTitles": {
        "progress": "Previous",
        "reference": "Benchmark",
        "stability": "Stability"
      },
      "reasonBodies": {
        "progress": {
          "improved": "The optimization target improved over the previous version; verify that these gains hold on other inputs too.",
          "flat": "The optimization target is close to the previous version; check the benchmark and stability evidence before deciding.",
          "regressed": "The optimization target regressed relative to the previous version, so inspect what went backward first."
        },
        "reference": {
          "none": "The optimization target is already close to the reference benchmark, so another major rewrite may have limited payoff.",
          "minor": "There are still a few helpful structural moves to borrow from the reference benchmark.",
          "major": "There is still a clear gap to the reference benchmark; focus the next round on adopting its stronger structure."
        },
        "stability": {
          "high": "This edit may be tailored too narrowly to the current test input; remove rigid sample-specific rules before rewriting again.",
          "medium": "There is some risk of tailoring too closely to this sample; keep only general rules in the next round.",
          "low": "Results look stable already; confirm there is real room to improve before adding more rules.",
          "default": "Try another test input to confirm whether this conclusion holds consistently."
        }
      },
      "advanced": {
        "show": "View Advanced Details",
        "hide": "Hide Advanced Details",
        "title": "Comparison Details",
        "mode": "Comparison Mode",
        "roles": "Compared Columns",
        "stopSignals": "Risk and Stability Signals",
        "insights": "Key Findings",
        "focusSummaries": "Focused Findings",
        "pairHighlights": "Pair Highlights",
        "evidence": "Raw Evidence Highlights",
        "learnableSignals": "Helpful Patterns",
        "overfit": "Single-Sample Bias Risk",
        "conflicts": "Needs Manual Review",
        "judgements": "Pair-by-pair Comparisons"
      }
    },
    "compareMetadata": {
      "title": "Advanced Compare Metadata",
      "insights": "Key Findings",
      "decision": {
        "title": "Compare Decision",
        "keyEvidence": "Key Evidence",
        "nextActions": "Next Actions",
        "headlines": {
          "continue": "The optimization target is moving in the right direction, with clear room to improve.",
          "stop": "Results look stable already; further automatic rewrites are unlikely to add much value.",
          "review": "The current compare result needs manual review before accepting another rewrite.",
          "regressed": "The optimization target appears to have regressed relative to the previous version; do not accept this rewrite directly."
        },
        "actions": {
          "inspectRegression": "Inspect what the new version removed or weakened before attempting another rewrite.",
          "reviewBeforeRewrite": "Review the conflicting evidence first, then decide whether to rewrite or keep the current version.",
          "reviewPromptValidity": "Check whether the prompt change generalizes to other inputs, since the benchmark column did not improve similarly.",
          "learnFromReference": "Adopt the stronger structure from the reference benchmark before the next rewrite.",
          "filterOverfit": "Remove rules tailored only to the current test sample and keep general constraints.",
          "continueTargetedRewrite": "If you continue rewriting, focus only on the biggest gap instead of broad changes.",
          "acceptCurrent": "Results are already stable; avoid adding more rules unless a new test input reveals an issue.",
          "verifyStability": "Test with another input if the current judgement still looks borderline."
        }
      },
      "focusSummaries": "Focused Findings",
      "mode": "Comparison Mode",
      "roles": "Compared Columns",
      "judgements": "Pair-by-pair Comparisons",
      "pairHighlights": "Pair Highlights",
      "progressSummary": "Versus Previous Version",
      "referenceGapSummary": "Versus Reference Benchmark",
      "promptChangeSummary": "Prompt Change Validity",
      "stabilitySummary": "Stability",
      "stopSignals": "Risk and Stability Signals",
      "evidence": "Evidence",
      "evidenceHighlights": "Evidence Highlights",
      "learnableSignals": "Helpful Patterns",
      "overfitWarnings": "Generalization Notes",
      "conflictSignals": "Needs Manual Review",
      "targetVsBaseline": "Optimization Target vs Baseline (Previous)",
      "targetVsReferenceGap": "Optimization Target vs Benchmark Gap",
      "improvementHeadroom": "Improvement Headroom",
      "overfitRisk": "Single-Sample Bias Risk",
      "stopRecommendation": "Recommendation",
      "stopReasons": "Reasoning Signals",
      "modeValues": {
        "structured": "Smart Compare",
        "generic": "Standard Compare"
      },
      "roleValues": {
        "target": "Optimization Target",
        "baseline": "Baseline (Previous)",
        "reference": "Reference Benchmark",
        "referenceBaseline": "Benchmark Baseline",
        "replica": "Repeat Check",
        "auxiliary": "Other Test"
      },
      "verdictValues": {
        "left-better": "Left Better",
        "right-better": "Right Better",
        "mixed": "Mixed",
        "similar": "Similar"
      },
      "confidenceValues": {
        "low": "Low Confidence",
        "medium": "Medium Confidence",
        "high": "High Confidence"
      },
      "conflictSignalValues": {
        "improvementNotSupportedOnReference": "The optimization target improved over the previous version, but the same prompt change did not improve the benchmark column.",
        "improvementUnstableAcrossReplicas": "The target improved, but repeat-check evidence suggests the gain may be unstable.",
        "regressionOutweighsCosmeticGains": "Regression against the previous version should outweigh cosmetic improvements elsewhere.",
        "sampleOverfitRiskVisible": "This change works on the current sample but may not generalize broadly; review carefully."
      },
      "signalValues": {
        "targetVsBaseline": {
          "improved": "Improved",
          "flat": "Mostly Flat",
          "regressed": "Regressed"
        },
        "targetVsReferenceGap": {
          "none": "Very Small Gap",
          "minor": "Some Gap Remains",
          "major": "Clear Gap"
        },
        "improvementHeadroom": {
          "none": "Almost None",
          "low": "Low",
          "medium": "Moderate",
          "high": "High"
        },
        "overfitRisk": {
          "low": "Low",
          "medium": "Medium",
          "high": "High"
        },
        "stopRecommendation": {
          "continue": "Keep Iterating",
          "stop": "Stop for Now",
          "review": "Needs Review"
        }
      }
    },
    "level": {
      "excellent": "Excellent",
      "good": "Good",
      "acceptable": "Acceptable",
      "poor": "Poor",
      "veryPoor": "Very Poor"
    },
    "dimension": {
      "goalAchievement": "Goal Achievement",
      "outputQuality": "Output Quality",
      "formatCompliance": "Format Compliance",
      "relevance": "Relevance"
    },
    "optimizedBetter": "Optimized version is better",
    "originalBetter": "Original version is better",
    "syntheticInput": {
      "noExplicitText": "No extra test input was provided; the output is generated directly from the current prompt.",
      "noExplicitVariables": "No extra variable input."
    },
    "error": {
      "title": "Evaluation Failed",
      "serviceNotReady": "Evaluation service not ready, please try again later",
      "failed": "Evaluation failed: {error}",
      "noOptimizedPrompt": "No prompt to optimize"
    },
    "designContext": {
      "basic": "Design Context",
      "advanced": "Design Context"
    },
    "variableExtraction": {
      "extractButton": "Auto Extract Variables",
      "extracting": "Extracting...",
      "dialogTitle": "Auto Extraction Results",
      "variableName": "Variable Name",
      "variableValue": "Variable Value",
      "reason": "Reason",
      "category": "Category",
      "selected": "Selected",
      "batchCreate": "Batch Create",
      "noVariables": "No extractable variables identified",
      "extractFailed": "Auto extraction failed",
      "staleResult": "The prompt or variables have changed. Please extract again.",
      "createSuccess": "Successfully created {count} variables",
      "summary": "Summary",
      "workspaceNotReady": "Unable to access workspace state",
      "noPromptContent": "Please enter prompt content first",
      "noEvaluationModel": "Please select an evaluation model first",
      "serviceNotReady": "Variable extraction service not ready",
      "invalidVariableNames": "Invalid variable names (cannot start with number or # / ^ ! > &; no whitespace/braces; max {max} chars): {names}"
    },
    "diagnose": {
      "title": "Diagnosis Analysis",
      "confidence": "Confidence",
      "findings": "Findings",
      "patchPlan": "Patch Plan",
      "noFindings": "No issues found",
      "noPatchPlan": "No patch plan",
      "applyFix": "Apply Fix",
      "replaceNow": "Replace Now",
      "invariantsWarning": "Constrained by invariants",
      "changeBudgetWarning": "Constrained by change budget",
      "status": {
        "ok": "Diagnosis OK",
        "degraded": "Partially Degraded",
        "failed": "Diagnosis Failed"
      },
      "severity": {
        "critical": "Critical",
        "major": "Major",
        "minor": "Minor",
        "suggestion": "Suggestion",
        "unknown": "Unknown"
      },
      "anchorType": {
        "text": "Text",
        "section": "Section",
        "pattern": "Pattern"
      },
      "operation": {
        "insert": "Insert",
        "replace": "Replace",
        "delete": "Delete"
      },
      "anchorPosition": {
        "before": "Before",
        "after": "After",
        "replace": "Replace"
      },
      "invariantsRisks": "Invariant Risks"
    }
  }
} as const;

export default messages;
