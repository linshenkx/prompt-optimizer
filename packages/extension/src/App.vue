<template>
    <!--
        Extension App 入口组件

        - 侧边栏形态（?surface=sidepanel）：渲染轻量桌面 SidePanelApp 助手壳（快捷优化 + 提示词库）
        - 完整标签页形态：渲染完整 PromptOptimizerApp 工作台
    -->
    <SidePanelApp v-if="isSidePanel" />
    <PromptOptimizerApp v-else />
</template>

<script setup lang="ts">
import { isExtensionSidePanelSurface, PromptOptimizerApp } from "@prompt-optimizer/ui";
import SidePanelApp from "./sidepanel/SidePanelApp.vue";

const isSidePanel = isExtensionSidePanelSurface();
</script>
