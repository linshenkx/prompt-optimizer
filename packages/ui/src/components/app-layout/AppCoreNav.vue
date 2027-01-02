<template>
    <div class="app-core-nav" :class="{ 'app-core-nav--inactive': allowWorkspaceReselect }" data-testid="core-nav">
        <FunctionModeSelector
            key="function-mode"
            :modelValue="functionMode"
            :allow-reselect="allowWorkspaceReselect"
            @change="handleFunctionModeChange"
        />

        <OptimizationModeSelectorUI
            v-if="functionMode === 'basic'"
            key="sub-mode-basic"
            :modelValue="basicSubMode"
            functionMode="basic"
            :allow-reselect="allowWorkspaceReselect"
            @change="handleBasicSubModeChange"
        />

        <OptimizationModeSelectorUI
            v-if="functionMode === 'pro'"
            key="sub-mode-pro"
            :modelValue="proSubMode"
            functionMode="pro"
            :allow-reselect="allowWorkspaceReselect"
            @change="handleProSubModeChange"
        />

        <ImageModeSelector
            v-if="functionMode === 'image'"
            key="sub-mode-image"
            :modelValue="imageSubMode"
            :allow-reselect="allowWorkspaceReselect"
            @change="handleImageSubModeChange"
        />

        <DocHelpButton key="workspace-help" topic="choose-workspace" test-id="workspace-mode-help-button" />
        <div
            v-if="!allowWorkspaceReselect"
            id="desktop-workspace-tools"
            class="desktop-workspace-tools"
            data-testid="desktop-workspace-tools"
        />
    </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { router as routerInstance } from '../../router'
import FunctionModeSelector from '../FunctionModeSelector.vue'
import OptimizationModeSelectorUI from '../OptimizationModeSelector.vue'
import ImageModeSelector from '../image-mode/ImageModeSelector.vue'
import DocHelpButton from '../common/DocHelpButton.vue'
import type { FunctionMode, BasicSubMode, ProSubMode, ImageSubMode } from '@prompt-optimizer/core'

type SubMode = BasicSubMode | ProSubMode

interface Props {
    workspacePath?: string
    allowWorkspaceReselect?: boolean
}

const props = withDefaults(defineProps<Props>(), {
    allowWorkspaceReselect: false,
})

const activeWorkspacePath = computed(() => props.workspacePath || routerInstance.currentRoute.value.path)

const functionMode = computed<FunctionMode>(() => {
    const path = activeWorkspacePath.value
    if (path === '/arena') return 'arena'
    if (path.startsWith('/basic')) return 'basic'
    if (path.startsWith('/pro')) return 'pro'
    if (path.startsWith('/image')) return 'image'
    if (path.startsWith('/video')) return 'video'
    return 'basic'
})

const basicSubMode = computed<BasicSubMode>(() => {
    const rawSubMode = activeWorkspacePath.value.split('/')[2]

    if (rawSubMode === 'system' || rawSubMode === 'user') {
        return rawSubMode as BasicSubMode
    }

    return 'user'
})

const proSubMode = computed<ProSubMode>(() => {
    const rawSubMode = activeWorkspacePath.value.split('/')[2]

    if (rawSubMode === 'multi' || rawSubMode === 'variable') {
        return rawSubMode as ProSubMode
    }

    // Preserve older Pro workspace URLs.
    if (rawSubMode === 'system') return 'multi'
    if (rawSubMode === 'user') return 'variable'

    return 'variable'
})

const imageSubMode = computed<ImageSubMode>(() => {
    const rawSubMode = activeWorkspacePath.value.split('/')[2]

    if (rawSubMode === 'text2image' || rawSubMode === 'image2image' || rawSubMode === 'multiimage') {
        return rawSubMode as ImageSubMode
    }

    return 'text2image'
})

const DEFAULT_SUB_MODES = {
    basic: 'user',
    pro: 'variable',
    image: 'text2image',
    video: 'create'
} as const

const navigateToWorkspacePath = (path: string) => {
    if (routerInstance.currentRoute.value.path === path) return
    routerInstance.push(path)
}

const handleFunctionModeChange = (mode: FunctionMode) => {
    if (mode === functionMode.value) {
        navigateToWorkspacePath(activeWorkspacePath.value)
        return
    }

    if (mode === 'arena') { navigateToWorkspacePath('/arena'); return }
    const defaultSubMode = DEFAULT_SUB_MODES[mode]
    navigateToWorkspacePath(`/${mode}/${defaultSubMode}`)
}

const handleBasicSubModeChange = (mode: SubMode) => {
    if (mode === 'system' || mode === 'user') {
        navigateToWorkspacePath(`/basic/${mode}`)
    }
}

const handleProSubModeChange = (mode: SubMode) => {
    if (mode === 'multi' || mode === 'variable') {
        navigateToWorkspacePath(`/pro/${mode}`)
    }
}

const handleImageSubModeChange = (mode: ImageSubMode) => {
    navigateToWorkspacePath(`/image/${mode}`)
}
</script>

<style scoped>
.app-core-nav {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
    min-width: 0;
}

.app-core-nav :deep(.nav-mode-selector.n-radio-group--button-group) {
    display: inline-flex;
    align-items: center;
    box-sizing: border-box;
}

.desktop-workspace-tools {
    display: inline-flex;
    align-items: center;
    gap: var(--ui-space-1);
    padding-left: var(--ui-space-2);
    margin-left: 2px;
    border-left: 1px solid var(--ui-border);
}

.desktop-workspace-tools:empty {
    display: none;
}

.app-core-nav :deep(.nav-mode-selector .n-radio-button) {
    display: inline-flex;
    align-items: center;
    height: 100%;
    padding-inline: var(--ui-space-2);
    line-height: 1;
}

.app-core-nav :deep(.nav-mode-selector .n-radio-button:has(input:focus-visible)) {
    box-shadow: var(--ui-focus-ring);
}

.app-core-nav--inactive :deep(.nav-mode-selector.n-radio-group--button-group .n-radio-button.n-radio-button--checked) {
    background-color: transparent !important;
    border-color: transparent !important;
    box-shadow: none !important;
    color: var(--ui-text-2) !important;
    font-weight: 500;
}

.app-core-nav--inactive :deep(.nav-mode-selector.n-radio-group--button-group .n-radio-button.n-radio-button--checked:hover) {
    background-color: var(--ui-surface-hover) !important;
    color: var(--ui-text-1) !important;
}

@media (max-width: 1180px) {
    .app-core-nav {
        gap: 4px;
    }

    .app-core-nav :deep(.nav-mode-selector .n-radio-button) {
        padding-inline: 5px;
        font-size: 12px;
    }
}
</style>
