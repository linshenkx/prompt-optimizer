<template>
    <div class="page-destination-group" data-testid="header-page-destinations">
        <ActionButtonUI
            :text="$t('nav.favorites')"
            @click="emit('open-favorites')"
            :type="favoritesActive ? 'primary' : 'default'"
            data-testid="header-favorites-page-action"
            size="small"
            :ghost="false"
            :round="false"
            :secondary="favoritesActive"
            :quaternary="!favoritesActive"
            :title="$t('favorites.page.title')"
            :aria-current="favoritesActive ? 'page' : undefined"
            :class="{ 'page-destination-active': favoritesActive }"
        >
            <template #icon><Star :size="15" aria-hidden="true" /></template>
        </ActionButtonUI>
    </div>

    <div class="modal-action-group" data-testid="header-modal-actions">
        <ActionButtonUI
            :text="$t('nav.history')"
            @click="emit('open-history')"
            type="default"
            size="small"
            :ghost="false"
            :round="false"
            :quaternary="true"
        >
            <template #icon><History :size="15" aria-hidden="true" /></template>
        </ActionButtonUI>
        <ActionButtonUI
            class="nav-config-action"
            :text="$t('nav.modelManager')"
            @click="emit('open-model-manager')"
            type="default"
            size="small"
            :ghost="false"
            :round="false"
            :quaternary="true"
        >
            <template #icon><SlidersHorizontal :size="15" aria-hidden="true" /></template>
        </ActionButtonUI>
        <NPopover
            v-model:show="showToolsPopover"
            trigger="click"
            placement="bottom-end"
            :show-arrow="false"
        >
            <template #trigger>
                <NBadge :show="backupReminderDue" dot type="warning">
                    <NButton
                        quaternary
                        size="small"
                        class="header-tools-trigger"
                        data-testid="header-tools-menu-trigger"
                        :title="backupReminderDue ? $t('dataManager.backupReminder.tooltip') : $t('nav.tools')"
                        :aria-expanded="showToolsPopover"
                    >
                        <template #icon>
                            <LayoutGrid :size="15" aria-hidden="true" />
                        </template>
                        <span class="header-tools-label">{{ $t('nav.tools') }}</span>
                        <ChevronDown :size="13" class="header-tools-chevron" aria-hidden="true" />
                    </NButton>
                </NBadge>
            </template>

            <div class="header-tools-panel" data-testid="header-tools-panel">
                <NButton
                    quaternary
                    block
                    size="small"
                    class="header-tools-item"
                    data-testid="header-tools-templates"
                    @click="handleOpenTemplates"
                >
                    <template #icon><FileText :size="15" aria-hidden="true" /></template>
                    <span class="header-tools-item-label">{{ $t('nav.templates') }}</span>
                </NButton>
                <NButton
                    quaternary
                    block
                    size="small"
                    class="header-tools-item"
                    data-testid="header-tools-variables"
                    @click="handleOpenVariables"
                >
                    <template #icon><Braces :size="15" aria-hidden="true" /></template>
                    <span class="header-tools-item-label">{{ $t('nav.variableManager') }}</span>
                </NButton>
                <NButton
                    quaternary
                    block
                    size="small"
                    class="header-tools-item"
                    data-testid="header-tools-data"
                    :title="backupReminderDue ? $t('dataManager.backupReminder.tooltip') : $t('nav.dataManager')"
                    @click="handleOpenDataManager"
                >
                    <template #icon><Database :size="15" aria-hidden="true" /></template>
                    <span class="header-tools-item-label">{{ $t('nav.dataManager') }}</span>
                    <NBadge
                        v-if="backupReminderDue"
                        :show="true"
                        dot
                        type="warning"
                        class="header-tools-item-dot"
                        data-testid="header-tools-data-dot"
                    />
                </NButton>
            </div>
        </NPopover>
    </div>

    <div class="aux-icon-group">
        <ThemeToggleUI />
        <LanguageSwitchDropdown />
        <NPopover
            v-model:show="showAboutPopover"
            trigger="click"
            placement="bottom-end"
            :show-arrow="false"
        >
            <template #trigger>
                <NButton
                    quaternary
                    size="small"
                    class="aux-icon-button"
                    :title="$t('nav.about')"
                >
                    <template #icon>
                        <UiInfo :size="16" aria-hidden="true" />
                    </template>
                </NButton>
            </template>

            <div class="about-panel">
                <div class="about-panel-header">
                    <NTag round size="small" class="about-version-tag">{{ appVersion }}</NTag>
                </div>

                <NButton quaternary block class="about-link-button" @click="handleOpenWebsite">
                    <span class="about-link-copy">
                        <span class="about-link-label">{{ $t('about.website') }}</span>
                        <span class="about-link-value">{{ $t('about.websiteLabel') }}</span>
                    </span>
                    <UiArrowUpRight class="about-link-icon" aria-hidden="true" />
                </NButton>

                <NButton quaternary block class="about-link-button" @click="handleOpenDocs">
                    <span class="about-link-copy">
                        <span class="about-link-label">{{ $t('about.documentation') }}</span>
                        <span class="about-link-value">{{ $t('about.documentationLabel') }}</span>
                    </span>
                    <UiArrowUpRight class="about-link-icon" aria-hidden="true" />
                </NButton>

                <NButton quaternary block class="about-link-button" @click="handleOpenGithub">
                    <span class="about-link-copy">
                        <span class="about-link-label">GitHub</span>
                        <span class="about-link-value">{{ $t('updater.viewOnGitHub') }}</span>
                    </span>
                    <GitHubIcon class="about-link-icon" size="13" />
                </NButton>
            </div>
        </NPopover>
        <UpdaterIcon />
    </div>
</template>

<script setup lang="ts">
import { ArrowUpRight as UiArrowUpRight, Braces, ChevronDown, Database, FileText, History, Info as UiInfo, LayoutGrid, SlidersHorizontal, Star } from '@lucide/vue'
import GitHubIcon from '../icons/GitHubIcon.vue'
import { ref } from 'vue'

import ActionButtonUI from '../ActionButton.vue'
import ThemeToggleUI from '../ThemeToggleUI.vue'
import LanguageSwitchDropdown from '../LanguageSwitchDropdown.vue'
import UpdaterIcon from '../UpdaterIcon.vue'
import { NBadge, NButton, NPopover, NTag } from 'naive-ui'

interface Props {
    appVersion: string
    favoritesActive?: boolean
    backupReminderDue?: boolean
}

withDefaults(defineProps<Props>(), {
    favoritesActive: false,
    backupReminderDue: false,
})

const emit = defineEmits<{
    'open-templates': []
    'open-history': []
    'open-model-manager': []
    'open-favorites': []
    'open-data-manager': []
    'open-variables': []
    'open-website': []
    'open-docs': []
    'open-github': []
}>()

const showToolsPopover = ref(false)
const showAboutPopover = ref(false)

const handleOpenTemplates = () => {
    showToolsPopover.value = false
    emit('open-templates')
}

const handleOpenVariables = () => {
    showToolsPopover.value = false
    emit('open-variables')
}

const handleOpenDataManager = () => {
    showToolsPopover.value = false
    emit('open-data-manager')
}

const handleOpenWebsite = () => {
    showAboutPopover.value = false
    emit('open-website')
}

const handleOpenDocs = () => {
    showAboutPopover.value = false
    emit('open-docs')
}

const handleOpenGithub = () => {
    showAboutPopover.value = false
    emit('open-github')
}
</script>

<style scoped>
.aux-icon-button {
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: var(--ui-radius-sm);
}

.aux-icon-group,
.page-destination-group,
.modal-action-group {
    display: inline-flex;
    align-items: center;
    gap: var(--ui-space-1);
}

.page-destination-group {
    padding-right: var(--ui-space-2);
    border-right: 1px solid var(--ui-border);
}

.aux-icon-group {
    padding-left: var(--ui-space-2);
    border-left: 1px solid var(--ui-border);
}

.page-destination-active {
    font-weight: 600;
}

.header-tools-trigger {
    padding-inline: 7px;
    border-radius: var(--ui-radius-sm);
}

.header-tools-label {
    font-size: var(--ui-text-sm);
}

.header-tools-chevron {
    margin-left: 2px;
    opacity: 0.7;
}

.header-tools-panel {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 164px;
}

.header-tools-item {
    justify-content: flex-start;
    border-radius: var(--ui-radius-sm);
}

.header-tools-item :deep(.n-button__content) {
    width: 100%;
    display: flex;
    align-items: center;
}

.header-tools-item-label {
    font-size: var(--ui-text-sm);
}

.header-tools-item-dot {
    margin-left: auto;
    flex-shrink: 0;
}

.about-panel {
    display: flex;
    flex-direction: column;
    gap: var(--ui-space-1);
    min-width: 220px;
    max-width: 260px;
}

.about-panel-header {
    display: flex;
    justify-content: flex-end;
    margin-bottom: var(--ui-space-1);
}

.about-version-tag {
    max-width: 100%;
}

.about-link-button {
    width: 100%;
    justify-content: space-between;
    gap: var(--ui-space-3);
}

.about-link-copy {
    display: inline-flex;
    align-items: baseline;
    gap: var(--ui-space-2);
    min-width: 0;
    text-align: left;
}

.about-link-label {
    flex-shrink: 0;
    font-size: var(--ui-text-xs);
    color: var(--ui-text-2);
}

.about-link-value {
    min-width: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    color: var(--ui-text-1);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.about-link-icon {
    width: 12px;
    height: 12px;
    flex-shrink: 0;
    color: var(--ui-text-2);
}
</style>
