// Naive UI theme configuration - Precision Studio 6-theme stylized system
import { computed, ref, watch } from 'vue'

import { darkTheme, lightTheme, type GlobalThemeOverrides, type GlobalTheme } from 'naive-ui'
import { pinia } from '../plugins/pinia'
import { useGlobalSettings } from '../stores/settings/useGlobalSettings'
import { syncDesktopWindowTheme } from '../utils/desktop-window-chrome'

export const currentThemeId = ref<string>('light')

export interface ThemeConfig {
  id: string
  labelKey: string
  naiveTheme: GlobalTheme | null
  themeOverrides: GlobalThemeOverrides
}

const SHARED_FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
const SHARED_FONT_MONO =
  '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'

const SHARED_GEOMETRY_COMMON = {
  fontFamily: SHARED_FONT_SANS,
  fontFamilyMono: SHARED_FONT_MONO,
  borderRadius: '8px',
  borderRadiusSmall: '6px',
  fontSize: '14px',
  fontSizeMedium: '14px',
  fontSizeSmall: '13px',
  fontSizeTiny: '12px',
  heightMedium: '34px',
  heightSmall: '28px',
  heightTiny: '24px',
} as const

const SHARED_BUTTON_GEOMETRY = {
  borderRadiusMedium: '8px',
  borderRadiusSmall: '7px',
  borderRadiusTiny: '6px',
  fontWeight: '500',
  fontWeightStrong: '600',
} as const

const SHARED_CARD_GEOMETRY = {
  borderRadius: '10px',
  paddingSmall: '12px 14px',
  paddingMedium: '16px 18px',
  titleFontSizeSmall: '15px',
  titleFontSizeMedium: '16px',
  titleFontWeight: '600',
} as const

const SHARED_INPUT_GEOMETRY = {
  borderRadius: '8px',
} as const

const SHARED_TABS_GEOMETRY = {
  tabBorderRadius: '7px',
  tabFontWeight: '500',
  tabFontWeightActive: '600',
} as const

const SHARED_TAG_GEOMETRY = {
  borderRadius: '6px',
} as const

const SHARED_OVERLAY_GEOMETRY = {
  borderRadius: '10px',
} as const

interface SelectionPalette {
  color: string
  colorActive: string
  border: string
  borderHover: string
  borderActive: string
  boxShadowActive: string
  placeholderColor: string
  menuColor: string
  optionColorPending: string
  optionColorActive: string
  optionTextColorActive: string
  optionCheckColor: string
}

const createSelectionComponents = (p: SelectionPalette): Pick<GlobalThemeOverrides, 'Select' | 'TreeSelect' | 'Cascader'> => {
  const internalSelection = {
    borderRadius: '8px',
    color: p.color,
    colorActive: p.colorActive,
    border: p.border,
    borderHover: p.borderHover,
    borderActive: p.borderActive,
    borderFocus: p.borderActive,
    boxShadowActive: p.boxShadowActive,
    boxShadowFocus: p.boxShadowActive,
    placeholderColor: p.placeholderColor,
  }
  return {
    Select: {
      peers: {
        InternalSelection: internalSelection,
        InternalSelectMenu: {
          borderRadius: '10px',
          color: p.menuColor,
          optionColorPending: p.optionColorPending,
          optionColorActive: p.optionColorActive,
          optionTextColorActive: p.optionTextColorActive,
          optionCheckColor: p.optionCheckColor,
        },
      },
    },
    TreeSelect: {
      menuBorderRadius: '10px',
      menuColor: p.menuColor,
      peers: {
        InternalSelection: internalSelection,
      },
    },
    Cascader: {
      menuBorderRadius: '10px',
      menuColor: p.menuColor,
      optionColorHover: p.optionColorPending,
      optionTextColorActive: p.optionTextColorActive,
      peers: {
        InternalSelection: internalSelection,
      },
    },
  }
}

export const naiveThemeConfigs: Record<string, ThemeConfig> = {
  light: {
    id: 'light',
    labelKey: 'theme.light',
    naiveTheme: lightTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#4c40d4',
        primaryColorHover: '#3f35b8',
        primaryColorPressed: '#342b9c',
        primaryColorSuppl: '#6366f1',
        infoColor: '#1d4ed8',
        infoColorHover: '#1e40af',
        infoColorPressed: '#1e3a8a',
        infoColorSuppl: '#2563eb',
        successColor: '#045d43',
        successColorHover: '#034a35',
        successColorPressed: '#023b2a',
        successColorSuppl: '#045d43',
        warningColor: '#a15407',
        warningColorHover: '#874405',
        warningColorPressed: '#703704',
        warningColorSuppl: '#b45309',
        errorColor: '#a31616',
        errorColorHover: '#8a1212',
        errorColorPressed: '#730e0e',
        errorColorSuppl: '#dc2626',
        bodyColor: '#eaecef',
        cardColor: '#f5f6f9',
        inputColor: '#e9ecf2',
        inputColorDisabled: '#e4e7ee',
        modalColor: '#f5f6f9',
        popoverColor: '#f5f6f9',
        tableColor: '#f5f6f9',
        tableHeaderColor: '#eff1f6',
        actionColor: '#eff1f6',
        hoverColor: 'rgba(29, 35, 49, 0.045)',
        textColorBase: '#1d2331',
        textColor1: '#1d2331',
        textColor2: '#475065',
        textColor3: '#586176',
        placeholderColor: '#5c657a',
        borderColor: '#d6dbe6',
        dividerColor: '#e2e6ef',
        scrollbarColor: 'rgba(29, 35, 49, 0.16)',
        scrollbarColorHover: 'rgba(29, 35, 49, 0.30)',
        closeIconColor: '#727c91',
        closeIconColorHover: '#1d2331',
        closeIconColorPressed: '#121621',
        clearColor: 'rgba(29, 35, 49, 0.24)',
        clearColorHover: 'rgba(29, 35, 49, 0.42)',
        clearColorPressed: 'rgba(29, 35, 49, 0.56)',
        boxShadow1: '0 1px 2px rgba(15, 23, 42, 0.05)',
        boxShadow2: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
        boxShadow3: '0 20px 48px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(15, 23, 42, 0.06)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#3b31b0',
        textColorHoverPrimary: '#31289b',
        textColorPressedPrimary: '#282085',
        textColorFocusPrimary: '#3b31b0',
        textColorDisabledPrimary: '#798298',
        colorPrimary: '#e4e7fb',
        colorHoverPrimary: '#d7dcf9',
        colorPressedPrimary: '#c9d0f7',
        colorFocusPrimary: '#e4e7fb',
        colorDisabledPrimary: '#e4e7f0',
        borderPrimary: '1px solid #bcc5f3',
        borderHoverPrimary: '1px solid #a4b1ee',
        borderPressedPrimary: '1px solid #8c9de9',
        borderFocusPrimary: '1px solid #7d8fe6',
        borderDisabledPrimary: '1px solid #d4d9e6',
        rippleColorPrimary: 'rgba(76, 64, 212, 0.18)',
        textColor: '#2f3648',
        textColorHover: '#1d2331',
        textColorPressed: '#121621',
        textColorFocus: '#1d2331',
        color: '#f0f2f7',
        colorHover: '#e6e9f2',
        colorPressed: '#dce1ec',
        colorFocus: '#f0f2f7',
        border: '1px solid #d3d8e4',
        borderHover: '1px solid #bcc4d6',
        borderPressed: '1px solid #a7b1c7',
        borderFocus: '1px solid #7d8fe6',
        colorSecondary: '#e7eaf2',
        colorSecondaryHover: '#dde1ec',
        colorSecondaryPressed: '#d3d8e6',
        colorTertiary: '#ebedf5',
        colorTertiaryHover: '#e0e4ef',
        colorTertiaryPressed: '#d6dbe8',
        colorQuaternaryHover: 'rgba(29, 35, 49, 0.05)',
        colorQuaternaryPressed: 'rgba(29, 35, 49, 0.09)',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#e9ecf2',
        colorDisabled: '#e4e7ee',
        colorFocus: '#f5f6f9',
        textColor: '#1d2331',
        textColorDisabled: 'rgba(29, 35, 49, 0.45)',
        placeholderColor: '#5c657a',
        placeholderColorDisabled: 'rgba(92, 101, 122, 0.6)',
        iconColor: '#768095',
        iconColorHover: '#475065',
        iconColorPressed: '#1d2331',
        iconColorDisabled: 'rgba(118, 128, 149, 0.45)',
        clearColor: 'rgba(29, 35, 49, 0.24)',
        clearColorHover: 'rgba(29, 35, 49, 0.42)',
        clearColorPressed: 'rgba(29, 35, 49, 0.56)',
        border: '1px solid #d3d8e4',
        borderDisabled: '1px solid #e2e6ef',
        borderHover: '1px solid #bcc4d6',
        borderFocus: '1px solid #6366f1',
        boxShadowFocus: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        caretColor: '#4c40d4',
        suffixTextColor: '#6b7488',
        prefixTextColor: '#6b7488',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#f5f6f9',
        colorModal: '#f5f6f9',
        colorTarget: '#f5f6f9',
        colorEmbedded: '#eff1f6',
        textColor: '#1d2331',
        titleTextColor: '#1d2331',
        borderColor: '#d6dbe6',
        actionColor: '#eff1f6',
        closeIconColor: '#727c91',
        closeIconColorHover: '#1d2331',
        closeIconColorPressed: '#121621',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.045), 0 4px 12px rgba(15, 23, 42, 0.03)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#e3e6ee',
        tabColorSegment: '#f5f6f9',
        tabColor: '#e3e6ee',
        tabColorActive: '#f5f6f9',
        tabBorderColor: '#d6dbe6',
        tabTextColorBar: '#586176',
        tabTextColorBarHover: '#1d2331',
        tabTextColorBarActive: '#3b31b0',
        tabTextColorSegment: '#586176',
        tabTextColorSegmentHover: '#1d2331',
        tabTextColorSegmentActive: '#1d2331',
        tabTextColorCard: '#586176',
        tabTextColorCardActive: '#1d2331',
        barColor: '#4c40d4',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorHover: 'transparent',
        buttonBorderColorActive: '#d6dbe6',
        buttonColor: 'transparent',
        buttonColorActive: '#f5f6f9',
        buttonTextColor: '#586176',
        buttonTextColorHover: '#1d2331',
        buttonTextColorActive: '#1d2331',
        buttonBoxShadowFocus: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#f5f6f9',
        optionTextColor: '#2f3648',
        optionTextColorHover: '#1d2331',
        optionTextColorActive: '#3b31b0',
        optionColorHover: '#eaecef',
        optionColorActive: '#e4e7fb',
        borderColor: '#d6dbe6',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
      },
      Popover: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#f5f6f9',
        textColor: '#1d2331',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#374151',
        colorInfo: '#e8f1fe',
        textColorInfo: '#1d4ed8',
        borderInfo: '1px solid #b5d4fc',
        colorSuccess: '#e4f7ee',
        textColorSuccess: '#046c4e',
        borderSuccess: '1px solid #9be8c7',
        colorWarning: '#fcf3db',
        textColorWarning: '#92400e',
        borderWarning: '1px solid #f5d87e',
        colorError: '#fceaea',
        textColorError: '#b91c1c',
        borderError: '1px solid #f8bcbc',
      },
      Empty: {
        textColor: '#586176',
        iconColor: '#868fa3',
      },
      Alert: {
        borderRadius: '8px',
      },
      ...createSelectionComponents({
        color: '#e9ecf2',
        colorActive: '#f5f6f9',
        border: '1px solid #d3d8e4',
        borderHover: '1px solid #bcc4d6',
        borderActive: '1px solid #6366f1',
        boxShadowActive: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        placeholderColor: '#5c657a',
        menuColor: '#f5f6f9',
        optionColorPending: '#eaecef',
        optionColorActive: '#e4e7fb',
        optionTextColorActive: '#3b31b0',
        optionCheckColor: '#4c40d4',
      }),
    },
  },

  dark: {
    id: 'dark',
    labelKey: 'theme.dark',
    naiveTheme: darkTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#9aa7ff',
        primaryColorHover: '#b4beff',
        primaryColorPressed: '#7f8ff8',
        primaryColorSuppl: '#818cf8',
        infoColor: '#60a5fa',
        infoColorHover: '#93c5fd',
        infoColorPressed: '#3b82f6',
        infoColorSuppl: '#60a5fa',
        successColor: '#34d399',
        successColorHover: '#6ee7b7',
        successColorPressed: '#10b981',
        successColorSuppl: '#34d399',
        warningColor: '#fbbf24',
        warningColorHover: '#fcd34d',
        warningColorPressed: '#f59e0b',
        warningColorSuppl: '#fbbf24',
        errorColor: '#f87171',
        errorColorHover: '#fca5a5',
        errorColorPressed: '#ef4444',
        errorColorSuppl: '#f87171',
        bodyColor: '#0a0c11',
        cardColor: '#12151e',
        modalColor: '#12151e',
        popoverColor: '#171b27',
        tableColor: '#12151e',
        tableHeaderColor: '#171b27',
        inputColor: '#0e1118',
        inputColorDisabled: '#0c0f15',
        codeColor: '#171b27',
        tabColor: '#171b27',
        actionColor: '#1d2230',
        hoverColor: 'rgba(255, 255, 255, 0.055)',
        textColorBase: '#eef1f7',
        textColor1: '#eef1f7',
        textColor2: '#b2bac9',
        textColor3: '#8e98ad',
        textColorDisabled: '#5e677a',
        placeholderColor: '#848fa4',
        placeholderColorDisabled: '#4a5263',
        iconColor: '#8d97ab',
        iconColorHover: '#d7dce8',
        iconColorPressed: '#eef1f7',
        iconColorDisabled: '#4e5668',
        borderColor: '#232836',
        dividerColor: '#1d222e',
        scrollbarColor: 'rgba(255, 255, 255, 0.16)',
        scrollbarColorHover: 'rgba(255, 255, 255, 0.30)',
        closeIconColor: '#8d97ab',
        closeIconColorHover: '#eef1f7',
        closeIconColorPressed: '#ffffff',
        clearColor: 'rgba(238, 241, 247, 0.32)',
        clearColorHover: 'rgba(238, 241, 247, 0.56)',
        clearColorPressed: 'rgba(238, 241, 247, 0.72)',
        boxShadow1: '0 1px 2px rgba(0, 0, 0, 0.26)',
        boxShadow2: '0 10px 28px rgba(0, 0, 0, 0.46)',
        boxShadow3: '0 24px 56px rgba(0, 0, 0, 0.58)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#ced7ff',
        textColorHoverPrimary: '#dde4ff',
        textColorPressedPrimary: '#eef2ff',
        textColorFocusPrimary: '#ced7ff',
        textColorDisabledPrimary: '#768096',
        colorPrimary: 'rgba(129, 140, 248, 0.17)',
        colorHoverPrimary: 'rgba(129, 140, 248, 0.25)',
        colorPressedPrimary: 'rgba(129, 140, 248, 0.32)',
        colorFocusPrimary: 'rgba(129, 140, 248, 0.21)',
        colorDisabledPrimary: '#1b202d',
        borderPrimary: '1px solid rgba(129, 140, 248, 0.36)',
        borderHoverPrimary: '1px solid rgba(129, 140, 248, 0.50)',
        borderPressedPrimary: '1px solid rgba(129, 140, 248, 0.62)',
        borderFocusPrimary: '1px solid rgba(129, 140, 248, 0.56)',
        borderDisabledPrimary: '1px solid #262c3c',
        rippleColorPrimary: 'rgba(129, 140, 248, 0.28)',
        textColor: '#d5dbe8',
        textColorHover: '#eef1f7',
        textColorPressed: '#ffffff',
        textColorFocus: '#eef1f7',
        textColorGhost: '#d5dbe8',
        textColorGhostHover: '#ffffff',
        textColorGhostPressed: '#ffffff',
        textColorTextHover: '#eef1f7',
        textColorTextPressed: '#ffffff',
        color: '#171b27',
        colorHover: '#1f2535',
        colorPressed: '#262d40',
        colorFocus: '#171b27',
        border: '1px solid #293042',
        borderHover: '1px solid #394259',
        borderPressed: '1px solid #485370',
        borderFocus: '1px solid rgba(129, 140, 248, 0.5)',
        colorSecondary: '#1b202e',
        colorSecondaryHover: '#23293b',
        colorSecondaryPressed: '#2b3248',
        colorTertiary: '#171b27',
        colorTertiaryHover: '#202636',
        colorTertiaryPressed: '#283044',
        colorQuaternaryHover: 'rgba(255, 255, 255, 0.065)',
        colorQuaternaryPressed: 'rgba(255, 255, 255, 0.11)',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#0e1118',
        colorDisabled: '#0c0f15',
        colorFocus: '#12151e',
        textColor: '#eef1f7',
        textColorDisabled: 'rgba(238, 241, 247, 0.42)',
        placeholderColor: '#848fa4',
        placeholderColorDisabled: '#566073',
        iconColor: '#7d879b',
        iconColorHover: '#c7cedd',
        iconColorPressed: '#eef1f7',
        iconColorDisabled: '#4e5668',
        clearColor: 'rgba(238, 241, 247, 0.32)',
        clearColorHover: 'rgba(238, 241, 247, 0.56)',
        clearColorPressed: 'rgba(238, 241, 247, 0.72)',
        border: '1px solid #262c3b',
        borderDisabled: '1px solid #1d222e',
        borderHover: '1px solid #384157',
        borderFocus: '1px solid #818cf8',
        boxShadowFocus: '0 0 0 2px rgba(129, 140, 248, 0.22)',
        caretColor: '#9aa7ff',
        suffixTextColor: '#8d97ab',
        prefixTextColor: '#8d97ab',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#12151e',
        colorModal: '#12151e',
        colorTarget: '#12151e',
        colorEmbedded: '#171b27',
        textColor: '#eef1f7',
        titleTextColor: '#f4f6fb',
        borderColor: '#232836',
        actionColor: '#1d2230',
        closeIconColor: '#8d97ab',
        closeIconColorHover: '#eef1f7',
        closeIconColorPressed: '#ffffff',
        boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.045), 0 2px 8px rgba(0, 0, 0, 0.28)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#171b27',
        tabColorSegment: '#242a3b',
        tabColor: '#171b27',
        tabColorActive: '#242a3b',
        tabBorderColor: '#232836',
        tabTextColorBar: '#8d97ab',
        tabTextColorBarHover: '#d7dce8',
        tabTextColorBarActive: '#ced7ff',
        tabTextColorSegment: '#9ba5b8',
        tabTextColorSegmentHover: '#e5e9f2',
        tabTextColorSegmentActive: '#ffffff',
        tabTextColorCard: '#8d97ab',
        tabTextColorCardActive: '#eef1f7',
        barColor: '#9aa7ff',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorHover: 'transparent',
        buttonBorderColorActive: '#31394d',
        buttonColor: 'transparent',
        buttonColorActive: '#242a3b',
        buttonTextColor: '#9ba5b8',
        buttonTextColorHover: '#e5e9f2',
        buttonTextColorActive: '#ffffff',
        buttonBoxShadowFocus: '0 0 0 2px rgba(129, 140, 248, 0.24)',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#171b27',
        optionTextColor: '#d5dbe8',
        optionTextColorHover: '#ffffff',
        optionTextColorActive: '#ced7ff',
        optionColorHover: '#222838',
        optionColorActive: 'rgba(129, 140, 248, 0.18)',
        borderColor: '#2a3142',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.46)',
      },
      Popover: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#171b27',
        textColor: '#eef1f7',
        boxShadow: '0 10px 28px rgba(0, 0, 0, 0.46)',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#d5dbe8',
        textColorInfo: '#93c5fd',
        textColorSuccess: '#6ee7b7',
        textColorWarning: '#fcd34d',
        textColorError: '#fca5a5',
      },
      Empty: {
        textColor: '#8e98ad',
        iconColor: '#697489',
      },
      Alert: {
        borderRadius: '8px',
      },
      ...createSelectionComponents({
        color: '#0e1118',
        colorActive: '#12151e',
        border: '1px solid #282f40',
        borderHover: '1px solid #3a435a',
        borderActive: '1px solid #818cf8',
        boxShadowActive: '0 0 0 2px rgba(129, 140, 248, 0.22)',
        placeholderColor: '#848fa4',
        menuColor: '#171b27',
        optionColorPending: '#222838',
        optionColorActive: 'rgba(129, 140, 248, 0.18)',
        optionTextColorActive: '#ced7ff',
        optionCheckColor: '#9aa7ff',
      }),
    },
  },

  blue: {
    id: 'blue',
    labelKey: 'theme.blue',
    naiveTheme: lightTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#1d4ed8',
        primaryColorHover: '#1642b5',
        primaryColorPressed: '#113698',
        primaryColorSuppl: '#60a5fa',
        infoColor: '#1d4ed8',
        infoColorHover: '#1e40af',
        infoColorPressed: '#1e3a8a',
        infoColorSuppl: '#2563eb',
        successColor: '#045d43',
        successColorHover: '#034a35',
        successColorPressed: '#023b2a',
        successColorSuppl: '#045d43',
        warningColor: '#a15407',
        warningColorHover: '#874405',
        warningColorPressed: '#703704',
        warningColorSuppl: '#b45309',
        errorColor: '#a31616',
        errorColorHover: '#8a1212',
        errorColorPressed: '#730e0e',
        errorColorSuppl: '#dc2626',
        bodyColor: '#e2ebf6',
        cardColor: '#eff4fb',
        modalColor: '#eff4fb',
        popoverColor: '#eff4fb',
        tableColor: '#eff4fb',
        tableHeaderColor: '#e7eef8',
        inputColor: '#dfe9f5',
        hoverColor: 'rgba(29, 78, 216, 0.055)',
        actionColor: '#e7eef8',
        textColorBase: '#162742',
        textColor1: '#162742',
        textColor2: '#375072',
        textColor3: '#476081',
        placeholderColor: '#4a6384',
        borderColor: '#c2d5eb',
        dividerColor: '#d7e4f3',
        scrollbarColor: 'rgba(29, 95, 209, 0.20)',
        scrollbarColorHover: 'rgba(29, 95, 209, 0.36)',
        closeIconColor: '#5c7799',
        closeIconColorHover: '#1642b5',
        closeIconColorPressed: '#103494',
        clearColor: 'rgba(29, 78, 216, 0.24)',
        clearColorHover: 'rgba(29, 78, 216, 0.38)',
        clearColorPressed: 'rgba(29, 78, 216, 0.50)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#1642b5',
        textColorHoverPrimary: '#113698',
        textColorPressedPrimary: '#0d2b7d',
        textColorFocusPrimary: '#1642b5',
        textColorDisabledPrimary: '#6881a3',
        colorPrimary: '#d7e4fc',
        colorHoverPrimary: '#c7d9fb',
        colorPressedPrimary: '#b6cdf9',
        colorFocusPrimary: '#d7e4fc',
        colorDisabledPrimary: '#dbe6f5',
        borderPrimary: '1px solid #a4c0f5',
        borderHoverPrimary: '1px solid #84abef',
        borderPressedPrimary: '1px solid #6596ea',
        borderFocusPrimary: '1px solid #6596ea',
        borderDisabledPrimary: '1px solid #c2d5eb',
        rippleColorPrimary: 'rgba(29, 78, 216, 0.18)',
        textColor: '#254165',
        textColorHover: '#162742',
        textColorPressed: '#0d1b31',
        color: '#e9f0f9',
        colorHover: '#dee8f6',
        colorPressed: '#d2dff2',
        border: '1px solid #bfd3ea',
        borderHover: '1px solid #a1bee0',
        borderPressed: '1px solid #88abd6',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#dfe9f5',
        colorDisabled: '#dae4f1',
        colorFocus: '#eff4fb',
        textColor: '#162742',
        textColorDisabled: 'rgba(22, 39, 66, 0.45)',
        placeholderColor: '#4a6384',
        placeholderColorDisabled: 'rgba(74, 99, 132, 0.6)',
        border: '1px solid #bfd3ea',
        borderDisabled: '1px solid rgba(191, 211, 234, 0.6)',
        borderHover: '1px solid #a1bee0',
        borderFocus: '1px solid #1d4ed8',
        boxShadowFocus: '0 0 0 2px rgba(29, 78, 216, 0.15)',
        caretColor: '#1d4ed8',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#eff4fb',
        colorModal: '#eff4fb',
        colorTarget: '#eff4fb',
        colorEmbedded: '#e7eef8',
        textColor: '#162742',
        titleTextColor: '#162742',
        borderColor: '#c2d5eb',
        actionColor: '#e7eef8',
        boxShadow: '0 1px 2px rgba(15, 35, 70, 0.05), 0 4px 12px rgba(15, 35, 70, 0.035)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#d7e3f2',
        tabColorSegment: '#eff4fb',
        tabColor: '#d7e3f2',
        tabColorActive: '#eff4fb',
        tabBorderColor: '#c2d5eb',
        tabTextColorBar: '#476081',
        tabTextColorBarHover: '#1642b5',
        tabTextColorBarActive: '#1642b5',
        tabTextColorSegment: '#476081',
        tabTextColorSegmentActive: '#1642b5',
        tabTextColorCard: '#476081',
        tabTextColorCardActive: '#162742',
        barColor: '#1d4ed8',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#bfd3ea',
        buttonColor: 'transparent',
        buttonColorActive: '#eff4fb',
        buttonTextColor: '#476081',
        buttonTextColorActive: '#1642b5',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#eff4fb',
        optionTextColor: '#254165',
        optionTextColorHover: '#162742',
        optionTextColorActive: '#1642b5',
        optionColorHover: '#e2ebf6',
        optionColorActive: '#d7e4fc',
        borderColor: '#c2d5eb',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#254165',
        colorInfo: '#e4eefc',
        textColorInfo: '#1d4ed8',
        colorSuccess: '#e2f5ec',
        textColorSuccess: '#046c4e',
        colorWarning: '#faf1d8',
        textColorWarning: '#92400e',
        colorError: '#fae8e8',
        textColorError: '#b91c1c',
      },
      Empty: {
        textColor: '#476081',
        iconColor: '#728dad',
      },
      ...createSelectionComponents({
        color: '#dfe9f5',
        colorActive: '#eff4fb',
        border: '1px solid #bfd3ea',
        borderHover: '1px solid #a1bee0',
        borderActive: '1px solid #1d4ed8',
        boxShadowActive: '0 0 0 2px rgba(29, 78, 216, 0.15)',
        placeholderColor: '#4a6384',
        menuColor: '#eff4fb',
        optionColorPending: '#e2ebf6',
        optionColorActive: '#d7e4fc',
        optionTextColorActive: '#1642b5',
        optionCheckColor: '#1d4ed8',
      }),
    },
  },

  classic: {
    id: 'classic',
    labelKey: 'theme.classic',
    naiveTheme: lightTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#94401c',
        primaryColorHover: '#7d3415',
        primaryColorPressed: '#67290f',
        primaryColorSuppl: '#c2623a',
        infoColor: '#1e4ea8',
        infoColorHover: '#193f8a',
        infoColorPressed: '#14326e',
        infoColorSuppl: '#1e4ea8',
        successColor: '#045d43',
        successColorHover: '#034a35',
        successColorPressed: '#023b2a',
        successColorSuppl: '#045d43',
        warningColor: '#9a4f06',
        warningColorHover: '#804104',
        warningColorPressed: '#693403',
        warningColorSuppl: '#9a4f06',
        errorColor: '#a31616',
        errorColorHover: '#8a1212',
        errorColorPressed: '#730e0e',
        errorColorSuppl: '#dc2626',
        bodyColor: '#ebe3d5',
        cardColor: '#f4eee3',
        modalColor: '#f4eee3',
        popoverColor: '#f4eee3',
        tableColor: '#f4eee3',
        tableHeaderColor: '#ede6d9',
        inputColor: '#e8dfd0',
        hoverColor: 'rgba(148, 64, 28, 0.055)',
        actionColor: '#ede6d9',
        textColorBase: '#352b21',
        textColor1: '#352b21',
        textColor2: '#584b3c',
        textColor3: '#665847',
        placeholderColor: '#695b4a',
        borderColor: '#d6c9b4',
        dividerColor: '#e3d9c8',
        scrollbarColor: 'rgba(93, 76, 58, 0.22)',
        scrollbarColorHover: 'rgba(93, 76, 58, 0.38)',
        closeIconColor: '#807160',
        closeIconColorHover: '#4d4033',
        closeIconColorPressed: '#352b21',
        clearColor: 'rgba(74, 61, 49, 0.24)',
        clearColorHover: 'rgba(74, 61, 49, 0.38)',
        clearColorPressed: 'rgba(74, 61, 49, 0.50)',
        boxShadow1: '0 1px 2px rgba(60, 42, 20, 0.05)',
        boxShadow2: '0 8px 24px rgba(60, 42, 20, 0.09)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#833616',
        textColorHoverPrimary: '#6d2b10',
        textColorPressedPrimary: '#5a220c',
        textColorFocusPrimary: '#833616',
        textColorDisabledPrimary: '#8e7d6c',
        colorPrimary: '#ecdac9',
        colorHoverPrimary: '#e3cbb5',
        colorPressedPrimary: '#d9bba0',
        colorFocusPrimary: '#ecdac9',
        colorDisabledPrimary: '#e6dccd',
        borderPrimary: '1px solid #d2ad8e',
        borderHoverPrimary: '1px solid #c29674',
        borderPressedPrimary: '1px solid #b1815d',
        borderFocusPrimary: '1px solid #b88966',
        borderDisabledPrimary: '1px solid #d6c9b4',
        rippleColorPrimary: 'rgba(148, 64, 28, 0.18)',
        textColor: '#463b2f',
        textColorHover: '#352b21',
        textColorPressed: '#251d16',
        color: '#efe8dc',
        colorHover: '#e5dccb',
        colorPressed: '#dbd0bc',
        border: '1px solid #d3c5ae',
        borderHover: '1px solid #bfa98e',
        borderPressed: '1px solid #ac9477',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#e8dfd0',
        colorDisabled: '#e2d8c7',
        colorFocus: '#f4eee3',
        textColor: '#352b21',
        textColorDisabled: 'rgba(53, 43, 33, 0.45)',
        placeholderColor: '#695b4a',
        border: '1px solid #d3c5ae',
        borderDisabled: '1px solid rgba(211, 197, 174, 0.6)',
        borderHover: '1px solid #c0af95',
        borderFocus: '1px solid #94401c',
        boxShadowFocus: '0 0 0 2px rgba(148, 64, 28, 0.14)',
        caretColor: '#94401c',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#f4eee3',
        colorModal: '#f4eee3',
        colorTarget: '#f4eee3',
        colorEmbedded: '#ede6d9',
        textColor: '#352b21',
        titleTextColor: '#352b21',
        borderColor: '#d6c9b4',
        actionColor: '#ede6d9',
        boxShadow: '0 1px 2px rgba(60, 42, 20, 0.05), 0 4px 12px rgba(60, 42, 20, 0.035)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#e2d8c7',
        tabColorSegment: '#f4eee3',
        tabColor: '#e2d8c7',
        tabColorActive: '#f4eee3',
        tabBorderColor: '#d6c9b4',
        tabTextColorBar: '#665847',
        tabTextColorBarHover: '#352b21',
        tabTextColorBarActive: '#833616',
        tabTextColorSegment: '#665847',
        tabTextColorSegmentActive: '#833616',
        tabTextColorCard: '#665847',
        tabTextColorCardActive: '#352b21',
        barColor: '#94401c',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#d3c5ae',
        buttonColor: 'transparent',
        buttonColorActive: '#f4eee3',
        buttonTextColor: '#665847',
        buttonTextColorActive: '#833616',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#f4eee3',
        optionTextColor: '#463b2f',
        optionTextColorHover: '#352b21',
        optionTextColorActive: '#833616',
        optionColorHover: '#eae1d2',
        optionColorActive: '#ecdac9',
        borderColor: '#d6c9b4',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#463b2f',
        colorInfo: '#e7effa',
        textColorInfo: '#1d4ed8',
        colorSuccess: '#e2f3ea',
        textColorSuccess: '#046c4e',
        colorWarning: '#f8edd4',
        textColorWarning: '#92400e',
        colorError: '#f9e6e6',
        textColorError: '#b91c1c',
      },
      Empty: {
        textColor: '#665847',
        iconColor: '#8e7d6c',
      },
      ...createSelectionComponents({
        color: '#e8dfd0',
        colorActive: '#f4eee3',
        border: '1px solid #d3c5ae',
        borderHover: '1px solid #c0af95',
        borderActive: '1px solid #94401c',
        boxShadowActive: '0 0 0 2px rgba(148, 64, 28, 0.14)',
        placeholderColor: '#695b4a',
        menuColor: '#f4eee3',
        optionColorPending: '#eae1d2',
        optionColorActive: '#ecdac9',
        optionTextColorActive: '#833616',
        optionCheckColor: '#94401c',
      }),
    },
  },

  green: {
    id: 'green',
    labelKey: 'theme.green',
    naiveTheme: darkTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#52e0ad',
        primaryColorHover: '#7cf0c2',
        primaryColorPressed: '#2dd4a0',
        primaryColorSuppl: '#5eead4',
        bodyColor: '#07120e',
        cardColor: '#0e1d18',
        modalColor: '#0e1d18',
        popoverColor: '#132620',
        tableColor: '#0e1d18',
        tableHeaderColor: '#132620',
        inputColor: '#0a1612',
        codeColor: '#132620',
        tabColor: '#132620',
        actionColor: '#183028',
        hoverColor: 'rgba(168, 240, 214, 0.065)',
        textColorBase: '#e6f5ee',
        textColor1: '#e6f5ee',
        textColor2: '#a5ccbd',
        textColor3: '#83b5a3',
        textColorDisabled: 'rgba(230, 245, 238, 0.38)',
        placeholderColor: '#76a896',
        borderColor: '#1d3b31',
        dividerColor: '#162e26',
        scrollbarColor: 'rgba(168, 212, 197, 0.22)',
        scrollbarColorHover: 'rgba(168, 212, 197, 0.38)',
        successColor: '#34d399',
        successColorHover: '#52e0ad',
        successColorPressed: '#10b981',
        successColorSuppl: '#34d399',
        errorColor: '#f87171',
        errorColorHover: '#fca5a5',
        errorColorPressed: '#ef4444',
        errorColorSuppl: '#f87171',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#7cf0c2',
        textColorHoverPrimary: '#9ef7d4',
        textColorPressedPrimary: '#bbfae2',
        textColorFocusPrimary: '#7cf0c2',
        textColorDisabledPrimary: '#5d8b7b',
        colorPrimary: 'rgba(52, 211, 153, 0.16)',
        colorHoverPrimary: 'rgba(52, 211, 153, 0.24)',
        colorPressedPrimary: 'rgba(52, 211, 153, 0.31)',
        colorFocusPrimary: 'rgba(52, 211, 153, 0.20)',
        colorDisabledPrimary: '#132821',
        borderPrimary: '1px solid rgba(52, 211, 153, 0.34)',
        borderHoverPrimary: '1px solid rgba(52, 211, 153, 0.48)',
        borderPressedPrimary: '1px solid rgba(52, 211, 153, 0.60)',
        borderFocusPrimary: '1px solid rgba(52, 211, 153, 0.54)',
        borderDisabledPrimary: '1px solid #1e3b31',
        rippleColorPrimary: 'rgba(52, 211, 153, 0.24)',
        textColor: '#cdece0',
        textColorHover: '#e6f5ee',
        textColorPressed: '#ffffff',
        color: '#132620',
        colorHover: '#19332a',
        colorPressed: '#204035',
        border: '1px solid #224539',
        borderHover: '1px solid #2f5e4e',
        borderPressed: '1px solid #3c7763',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#0a1612',
        colorDisabled: '#08130f',
        colorFocus: '#0e1d18',
        textColor: '#e6f5ee',
        placeholderColor: '#76a896',
        border: '1px solid #214237',
        borderHover: '1px solid #2e5c4c',
        borderFocus: '1px solid #34d399',
        boxShadowFocus: '0 0 0 2px rgba(52, 211, 153, 0.20)',
        caretColor: '#52e0ad',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#0e1d18',
        colorModal: '#0e1d18',
        colorTarget: '#0e1d18',
        colorEmbedded: '#132620',
        textColor: '#e6f5ee',
        titleTextColor: '#e6f5ee',
        borderColor: '#1d3b31',
        actionColor: '#183028',
        boxShadow: 'inset 0 1px 0 rgba(168, 240, 214, 0.05), 0 2px 10px rgba(0, 0, 0, 0.34)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#132620',
        tabColorSegment: '#1d3a30',
        tabColor: '#132620',
        tabColorActive: '#1d3a30',
        tabBorderColor: '#1d3b31',
        tabTextColorSegment: '#8fbda9',
        tabTextColorSegmentActive: '#e6f5ee',
        barColor: '#52e0ad',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#2c5749',
        buttonColor: 'transparent',
        buttonColorActive: '#1d3a30',
        buttonTextColor: '#8fbda9',
        buttonTextColorActive: '#e6f5ee',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#132620',
        optionTextColor: '#cdece0',
        optionTextColorHover: '#e6f5ee',
        optionTextColorActive: '#7cf0c2',
        optionColorHover: '#1b362d',
        optionColorActive: 'rgba(52, 211, 153, 0.16)',
        borderColor: '#224539',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColorInfo: '#93c5fd',
        textColorSuccess: '#6ee7b7',
        textColorWarning: '#fcd34d',
        textColorError: '#fca5a5',
      },
      Empty: {
        textColor: '#83b5a3',
        iconColor: '#568c79',
      },
      ...createSelectionComponents({
        color: '#0a1612',
        colorActive: '#0e1d18',
        border: '1px solid #214237',
        borderHover: '1px solid #2e5c4c',
        borderActive: '1px solid #34d399',
        boxShadowActive: '0 0 0 2px rgba(52, 211, 153, 0.20)',
        placeholderColor: '#76a896',
        menuColor: '#132620',
        optionColorPending: '#1b362d',
        optionColorActive: 'rgba(52, 211, 153, 0.16)',
        optionTextColorActive: '#7cf0c2',
        optionCheckColor: '#52e0ad',
      }),
    },
  },

  purple: {
    id: 'purple',
    labelKey: 'theme.purple',
    naiveTheme: darkTheme,
    themeOverrides: {
      common: {
        ...SHARED_GEOMETRY_COMMON,
        primaryColor: '#b89eff',
        primaryColorHover: '#cbb8ff',
        primaryColorPressed: '#9f7ef8',
        primaryColorSuppl: '#d8c2ff',
        bodyColor: '#0c0916',
        cardColor: '#141024',
        modalColor: '#141024',
        popoverColor: '#1c1632',
        tableColor: '#141024',
        tableHeaderColor: '#1c1632',
        inputColor: '#0f0b1c',
        codeColor: '#1c1632',
        tabColor: '#1c1632',
        actionColor: '#241d3f',
        hoverColor: 'rgba(210, 190, 255, 0.065)',
        textColorBase: '#f2ecff',
        textColor1: '#f2ecff',
        textColor2: '#c4b7e3',
        textColor3: '#a495c9',
        textColorDisabled: 'rgba(242, 236, 255, 0.38)',
        placeholderColor: '#9485ba',
        borderColor: '#2c224a',
        dividerColor: '#221a3b',
        scrollbarColor: 'rgba(196, 160, 255, 0.22)',
        scrollbarColorHover: 'rgba(196, 160, 255, 0.38)',
        successColor: '#34d399',
        successColorHover: '#52e0ad',
        successColorPressed: '#10b981',
        successColorSuppl: '#34d399',
        errorColor: '#fb7185',
        errorColorHover: '#fda4af',
        errorColorPressed: '#f43f5e',
        errorColorSuppl: '#fb7185',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#dfd7ff',
        textColorHoverPrimary: '#ece6ff',
        textColorPressedPrimary: '#f7f4ff',
        textColorFocusPrimary: '#dfd7ff',
        textColorDisabledPrimary: '#7d6fa3',
        colorPrimary: 'rgba(167, 139, 250, 0.18)',
        colorHoverPrimary: 'rgba(167, 139, 250, 0.26)',
        colorPressedPrimary: 'rgba(167, 139, 250, 0.33)',
        colorFocusPrimary: 'rgba(167, 139, 250, 0.22)',
        colorDisabledPrimary: '#1d1733',
        borderPrimary: '1px solid rgba(167, 139, 250, 0.36)',
        borderHoverPrimary: '1px solid rgba(167, 139, 250, 0.50)',
        borderPressedPrimary: '1px solid rgba(167, 139, 250, 0.62)',
        borderFocusPrimary: '1px solid rgba(167, 139, 250, 0.56)',
        borderDisabledPrimary: '1px solid #2e244d',
        rippleColorPrimary: 'rgba(167, 139, 250, 0.26)',
        textColor: '#ded4f7',
        textColorHover: '#f2ecff',
        textColorPressed: '#ffffff',
        color: '#1c1632',
        colorHover: '#251d42',
        colorPressed: '#2e2452',
        border: '1px solid #342957',
        borderHover: '1px solid #463873',
        borderPressed: '1px solid #58468f',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#0f0b1c',
        colorDisabled: '#0d0a18',
        colorFocus: '#141024',
        textColor: '#f2ecff',
        placeholderColor: '#9485ba',
        border: '1px solid #312652',
        borderHover: '1px solid #453670',
        borderFocus: '1px solid #a78bfa',
        boxShadowFocus: '0 0 0 2px rgba(167, 139, 250, 0.22)',
        caretColor: '#b89eff',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#141024',
        colorModal: '#141024',
        colorTarget: '#141024',
        colorEmbedded: '#1c1632',
        textColor: '#f2ecff',
        titleTextColor: '#f2ecff',
        borderColor: '#2c224a',
        actionColor: '#241d3f',
        boxShadow: 'inset 0 1px 0 rgba(210, 190, 255, 0.055), 0 2px 10px rgba(0, 0, 0, 0.38)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#1c1632',
        tabColorSegment: '#2c234c',
        tabColor: '#1c1632',
        tabColorActive: '#2c234c',
        tabBorderColor: '#2c224a',
        tabTextColorSegment: '#b0a2d4',
        tabTextColorSegmentActive: '#f2ecff',
        barColor: '#b89eff',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#41326d',
        buttonColor: 'transparent',
        buttonColorActive: '#2c234c',
        buttonTextColor: '#b0a2d4',
        buttonTextColorActive: '#f2ecff',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#1c1632',
        optionTextColor: '#ded4f7',
        optionTextColorHover: '#f2ecff',
        optionTextColorActive: '#dfd7ff',
        optionColorHover: '#282047',
        optionColorActive: 'rgba(167, 139, 250, 0.18)',
        borderColor: '#342957',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColorInfo: '#93c5fd',
        textColorSuccess: '#6ee7b7',
        textColorWarning: '#fcd34d',
        textColorError: '#fca5a5',
      },
      Empty: {
        textColor: '#a495c9',
        iconColor: '#76669e',
      },
      ...createSelectionComponents({
        color: '#0f0b1c',
        colorActive: '#141024',
        border: '1px solid #312652',
        borderHover: '1px solid #453670',
        borderActive: '1px solid #a78bfa',
        boxShadowActive: '0 0 0 2px rgba(167, 139, 250, 0.22)',
        placeholderColor: '#9485ba',
        menuColor: '#1c1632',
        optionColorPending: '#282047',
        optionColorActive: 'rgba(167, 139, 250, 0.18)',
        optionTextColorActive: '#dfd7ff',
        optionCheckColor: '#b89eff',
      }),
    },
  },
}

export const availableThemes = Object.values(naiveThemeConfigs)

export const currentThemeConfig = computed(
  () => naiveThemeConfigs[currentThemeId.value] || naiveThemeConfigs.light
)

export const currentNaiveTheme = computed<GlobalTheme | null>(
  () => currentThemeConfig.value.naiveTheme
)

export const currentThemeOverrides = computed<GlobalThemeOverrides>(
  () => currentThemeConfig.value.themeOverrides || {}
)

const resolveAppliedThemeId = (selectedThemeId: string): string => {
  if (selectedThemeId === 'auto') {
    try {
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches
      return prefersDark ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  }
  return selectedThemeId
}

const applyThemeId = (selectedThemeId: string): boolean => {
  const applied = resolveAppliedThemeId(selectedThemeId)
  if (!naiveThemeConfigs[applied]) {
    console.warn(`Theme '${applied}' not found`)
    return false
  }
  currentThemeId.value = applied

  const isDark = naiveThemeConfigs[applied]?.naiveTheme === darkTheme
  try {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.classList.toggle('dark', Boolean(isDark))
      document.documentElement.dataset.uiTheme = applied
    }
  } catch (error) {
    console.warn('[Theme] Failed to sync DOM theme attributes:', error)
  }

  const common = naiveThemeConfigs[applied]?.themeOverrides?.common
  syncDesktopWindowTheme({
    selectedThemeId,
    themeId: applied,
    isDark: Boolean(isDark),
    backgroundColor: common?.bodyColor,
    surfaceColor: common?.cardColor,
    symbolColor: common?.textColor2,
  })
  return true
}

type MediaQueryListCompat = MediaQueryList & {
  addListener?: (listener: (e: MediaQueryListEvent) => void) => void
  removeListener?: (listener: (e: MediaQueryListEvent) => void) => void
}

let __autoColorSchemeWatchInitialized = false
let __autoColorSchemeQuery: MediaQueryListCompat | null = null
let __autoColorSchemeListener: ((e: MediaQueryListEvent) => void) | null = null

const cleanupAutoColorSchemeWatch = (): void => {
  try {
    const query = __autoColorSchemeQuery
    const listener = __autoColorSchemeListener
    if (!query || !listener) return

    if (typeof query.removeEventListener === 'function') {
      query.removeEventListener('change', listener)
    } else if (typeof query.removeListener === 'function') {
      query.removeListener(listener)
    }
  } catch (error) {
    console.warn('[Theme] Failed to cleanup prefers-color-scheme watcher:', error)
  } finally {
    __autoColorSchemeQuery = null
    __autoColorSchemeListener = null
    __autoColorSchemeWatchInitialized = false
  }
}

const ensureAutoColorSchemeWatch = (settings: ReturnType<typeof useGlobalSettings>): void => {
  if (__autoColorSchemeWatchInitialized) return
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

  try {
    const query = window.matchMedia('(prefers-color-scheme: dark)') as MediaQueryListCompat
    const listener = (_e: MediaQueryListEvent) => {
      if (settings.state.selectedThemeId !== 'auto') return
      applyThemeId('auto')
    }

    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', listener)
    } else if (typeof query.addListener === 'function') {
      query.addListener(listener)
    }

    __autoColorSchemeQuery = query
    __autoColorSchemeListener = listener

    if (import.meta.hot) {
      import.meta.hot.dispose(() => {
        cleanupAutoColorSchemeWatch()
      })
    }

    __autoColorSchemeWatchInitialized = true
  } catch (error) {
    console.warn('[Theme] Failed to init prefers-color-scheme watcher:', error)
  }
}

export const switchTheme = (themeId: string): boolean => {
  const settings = useGlobalSettings(pinia)
  settings.updateThemeId(themeId)

  const ok = applyThemeId(themeId)
  if (ok) {
    console.log(`Pure Naive UI theme switched to: ${themeId}`)
  }
  return ok
}

export const getCurrentThemeId = (): string => currentThemeId.value

export const getThemeConfig = (themeId: string): ThemeConfig | null => {
  return naiveThemeConfigs[themeId] || null
}

let __themeWatchInitialized = false

export const initializeNaiveTheme = (): void => {
  const settings = useGlobalSettings(pinia)

  try {
    const legacy = localStorage.getItem('naive-theme-id')
    if (legacy && settings.state.selectedThemeId === 'auto' && !settings.hasRestored) {
      settings.updateThemeId(legacy)
    }
  } catch (error) {
    console.warn('Failed to load legacy theme preference:', error)
  }

  ensureAutoColorSchemeWatch(settings)

  if (!__themeWatchInitialized) {
    __themeWatchInitialized = true
    watch(
      () => settings.state.selectedThemeId,
      (selectedId) => {
        if (!selectedId) return
        applyThemeId(selectedId)
      },
      { immediate: true }
    )
  } else {
    applyThemeId(settings.state.selectedThemeId)
  }
}

export const isDarkTheme = computed(() => {
  const config = currentThemeConfig.value
  return config.naiveTheme === darkTheme
})

export const naiveTheme = currentNaiveTheme
export const themeOverrides = currentThemeOverrides
