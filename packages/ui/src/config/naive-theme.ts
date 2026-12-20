// Naive UI theme configuration - Precision Studio 6-theme stylized system
import { computed, ref, watch } from 'vue'

import { darkTheme, lightTheme, type GlobalThemeOverrides, type GlobalTheme } from 'naive-ui'
import { pinia } from '../plugins/pinia'
import { useGlobalSettings } from '../stores/settings/useGlobalSettings'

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
        bodyColor: '#f4f5f8',
        cardColor: '#ffffff',
        inputColor: '#f2f4f8',
        inputColorDisabled: '#eef0f5',
        modalColor: '#ffffff',
        popoverColor: '#ffffff',
        tableColor: '#ffffff',
        tableHeaderColor: '#f8f9fc',
        actionColor: '#f8f9fc',
        hoverColor: 'rgba(17, 20, 32, 0.045)',
        textColorBase: '#111420',
        textColor1: '#111420',
        textColor2: '#475065',
        textColor3: '#5d667b',
        placeholderColor: '#5f687a',
        borderColor: '#e3e6ef',
        dividerColor: '#eceff5',
        scrollbarColor: 'rgba(17, 20, 32, 0.16)',
        scrollbarColorHover: 'rgba(17, 20, 32, 0.30)',
        closeIconColor: '#768095',
        closeIconColorHover: '#111420',
        closeIconColorPressed: '#0b0d14',
        clearColor: 'rgba(17, 20, 32, 0.24)',
        clearColorHover: 'rgba(17, 20, 32, 0.42)',
        clearColorPressed: 'rgba(17, 20, 32, 0.56)',
        boxShadow1: '0 1px 2px rgba(15, 23, 42, 0.05)',
        boxShadow2: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
        boxShadow3: '0 20px 48px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(15, 23, 42, 0.06)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#3f35b8',
        textColorHoverPrimary: '#352ca3',
        textColorPressedPrimary: '#2b238c',
        textColorFocusPrimary: '#3f35b8',
        textColorDisabledPrimary: '#7d869b',
        colorPrimary: '#eef0fe',
        colorHoverPrimary: '#e2e6fd',
        colorPressedPrimary: '#d5dbfb',
        colorFocusPrimary: '#eef0fe',
        colorDisabledPrimary: '#eef0f6',
        borderPrimary: '1px solid #cbd1f8',
        borderHoverPrimary: '1px solid #b4bef4',
        borderPressedPrimary: '1px solid #9ba8f0',
        borderFocusPrimary: '1px solid #8a98ee',
        borderDisabledPrimary: '1px solid #dfe3ed',
        rippleColorPrimary: 'rgba(76, 64, 212, 0.18)',
        textColor: '#2d3446',
        textColorHover: '#111420',
        textColorPressed: '#0b0d14',
        textColorFocus: '#111420',
        color: '#ffffff',
        colorHover: '#f5f7fb',
        colorPressed: '#ebeff6',
        colorFocus: '#ffffff',
        border: '1px solid #dfe3ec',
        borderHover: '1px solid #c7cedd',
        borderPressed: '1px solid #b3bccf',
        borderFocus: '1px solid #8a98ee',
        colorSecondary: '#f1f3f8',
        colorSecondaryHover: '#e7eaf2',
        colorSecondaryPressed: '#dde1ec',
        colorTertiary: '#f4f6fa',
        colorTertiaryHover: '#e9ecf4',
        colorTertiaryPressed: '#dfe3ee',
        colorQuaternaryHover: 'rgba(17, 20, 32, 0.05)',
        colorQuaternaryPressed: 'rgba(17, 20, 32, 0.09)',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#f2f4f8',
        colorDisabled: '#eef0f5',
        colorFocus: '#ffffff',
        textColor: '#111420',
        textColorDisabled: 'rgba(17, 20, 32, 0.45)',
        placeholderColor: '#5f687a',
        placeholderColorDisabled: 'rgba(95, 104, 122, 0.6)',
        iconColor: '#7c8599',
        iconColorHover: '#475065',
        iconColorPressed: '#111420',
        iconColorDisabled: 'rgba(124, 133, 153, 0.45)',
        clearColor: 'rgba(17, 20, 32, 0.24)',
        clearColorHover: 'rgba(17, 20, 32, 0.42)',
        clearColorPressed: 'rgba(17, 20, 32, 0.56)',
        border: '1px solid #dfe3ec',
        borderDisabled: '1px solid #eceff5',
        borderHover: '1px solid #c6cddc',
        borderFocus: '1px solid #6366f1',
        boxShadowFocus: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        caretColor: '#4c40d4',
        suffixTextColor: '#6f788c',
        prefixTextColor: '#6f788c',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#ffffff',
        colorModal: '#ffffff',
        colorTarget: '#ffffff',
        colorEmbedded: '#f8f9fc',
        textColor: '#111420',
        titleTextColor: '#111420',
        borderColor: '#e3e6ef',
        actionColor: '#f8f9fc',
        closeIconColor: '#768095',
        closeIconColorHover: '#111420',
        closeIconColorPressed: '#0b0d14',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 4px 12px rgba(15, 23, 42, 0.025)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#eef0f6',
        tabColorSegment: '#ffffff',
        tabColor: '#eef0f6',
        tabColorActive: '#ffffff',
        tabBorderColor: '#e3e6ef',
        tabTextColorBar: '#5d667b',
        tabTextColorBarHover: '#111420',
        tabTextColorBarActive: '#3f35b8',
        tabTextColorSegment: '#5d667b',
        tabTextColorSegmentHover: '#111420',
        tabTextColorSegmentActive: '#111420',
        tabTextColorCard: '#5d667b',
        tabTextColorCardActive: '#111420',
        barColor: '#4c40d4',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorHover: 'transparent',
        buttonBorderColorActive: '#e3e6ef',
        buttonColor: 'transparent',
        buttonColorActive: '#ffffff',
        buttonTextColor: '#5d667b',
        buttonTextColorHover: '#111420',
        buttonTextColorActive: '#111420',
        buttonBoxShadowFocus: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#ffffff',
        optionTextColor: '#2d3446',
        optionTextColorHover: '#111420',
        optionTextColorActive: '#3f35b8',
        optionColorHover: '#f4f6fa',
        optionColorActive: '#eef0fe',
        borderColor: '#e3e6ef',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
      },
      Popover: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#ffffff',
        textColor: '#111420',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.09), 0 1px 3px rgba(15, 23, 42, 0.05)',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#374151',
        colorInfo: '#eff6ff',
        textColorInfo: '#1d4ed8',
        borderInfo: '1px solid #bfdbfe',
        colorSuccess: '#ecfdf3',
        textColorSuccess: '#046c4e',
        borderSuccess: '1px solid #a7f3d0',
        colorWarning: '#fffbeb',
        textColorWarning: '#92400e',
        borderWarning: '1px solid #fde68a',
        colorError: '#fef2f2',
        textColorError: '#b91c1c',
        borderError: '1px solid #fecaca',
      },
      Empty: {
        textColor: '#5d667b',
        iconColor: '#8d96a8',
      },
      Alert: {
        borderRadius: '8px',
      },
      ...createSelectionComponents({
        color: '#f2f4f8',
        colorActive: '#ffffff',
        border: '1px solid #dfe3ec',
        borderHover: '1px solid #c6cddc',
        borderActive: '1px solid #6366f1',
        boxShadowActive: '0 0 0 2px rgba(76, 64, 212, 0.14)',
        placeholderColor: '#5f687a',
        menuColor: '#ffffff',
        optionColorPending: '#f4f6fa',
        optionColorActive: '#eef0fe',
        optionTextColorActive: '#3f35b8',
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
        primaryColor: '#1e52d8',
        primaryColorHover: '#1744ba',
        primaryColorPressed: '#12379c',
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
        bodyColor: '#ebf1f9',
        cardColor: '#fafcff',
        modalColor: '#fafcff',
        popoverColor: '#fafcff',
        tableColor: '#fafcff',
        tableHeaderColor: '#f0f5fc',
        inputColor: '#e8f0fa',
        hoverColor: 'rgba(30, 82, 216, 0.055)',
        actionColor: '#f0f5fc',
        textColorBase: '#0d1d36',
        textColor1: '#0d1d36',
        textColor2: '#364f71',
        textColor3: '#4c6585',
        placeholderColor: '#4c6585',
        borderColor: '#cfe0f2',
        dividerColor: '#e3edf8',
        scrollbarColor: 'rgba(29, 95, 209, 0.20)',
        scrollbarColorHover: 'rgba(29, 95, 209, 0.36)',
        closeIconColor: '#617c9e',
        closeIconColorHover: '#1744ba',
        closeIconColorPressed: '#12379c',
        clearColor: 'rgba(30, 82, 216, 0.24)',
        clearColorHover: 'rgba(30, 82, 216, 0.38)',
        clearColorPressed: 'rgba(30, 82, 216, 0.50)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#1a49c4',
        textColorHoverPrimary: '#143ba3',
        textColorPressedPrimary: '#0f2f85',
        textColorFocusPrimary: '#1a49c4',
        textColorDisabledPrimary: '#6d86a8',
        colorPrimary: '#e3ecfe',
        colorHoverPrimary: '#d4e2fd',
        colorPressedPrimary: '#c2d6fc',
        colorFocusPrimary: '#e3ecfe',
        colorDisabledPrimary: '#e5edf9',
        borderPrimary: '1px solid #b8cff8',
        borderHoverPrimary: '1px solid #96baf4',
        borderPressedPrimary: '1px solid #75a5f0',
        borderFocusPrimary: '1px solid #75a5f0',
        borderDisabledPrimary: '1px solid #cfe0f2',
        rippleColorPrimary: 'rgba(30, 82, 216, 0.18)',
        textColor: '#233f63',
        textColorHover: '#0d1d36',
        textColorPressed: '#081426',
        color: '#fafcff',
        colorHover: '#eef4fd',
        colorPressed: '#e1ecfb',
        border: '1px solid #cbddf1',
        borderHover: '1px solid #aec8e8',
        borderPressed: '1px solid #94b5df',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#e8f0fa',
        colorDisabled: '#e4ecf7',
        colorFocus: '#fafcff',
        textColor: '#0d1d36',
        textColorDisabled: 'rgba(13, 29, 54, 0.45)',
        placeholderColor: '#4c6585',
        placeholderColorDisabled: 'rgba(76, 101, 133, 0.6)',
        border: '1px solid #cbddf1',
        borderDisabled: '1px solid rgba(203, 221, 241, 0.6)',
        borderHover: '1px solid #adc7e7',
        borderFocus: '1px solid #1e52d8',
        boxShadowFocus: '0 0 0 2px rgba(30, 82, 216, 0.15)',
        caretColor: '#1e52d8',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#fafcff',
        colorModal: '#fafcff',
        colorTarget: '#fafcff',
        colorEmbedded: '#f0f5fc',
        textColor: '#0d1d36',
        titleTextColor: '#0d1d36',
        borderColor: '#cfe0f2',
        actionColor: '#f0f5fc',
        boxShadow: '0 1px 2px rgba(15, 35, 70, 0.045), 0 4px 12px rgba(15, 35, 70, 0.03)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#e2ecf8',
        tabColorSegment: '#fafcff',
        tabColor: '#e2ecf8',
        tabColorActive: '#fafcff',
        tabBorderColor: '#cfe0f2',
        tabTextColorBar: '#486385',
        tabTextColorBarHover: '#1a49c4',
        tabTextColorBarActive: '#1a49c4',
        tabTextColorSegment: '#486385',
        tabTextColorSegmentActive: '#1a49c4',
        tabTextColorCard: '#486385',
        tabTextColorCardActive: '#0d1d36',
        barColor: '#1e52d8',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#cbddf1',
        buttonColor: 'transparent',
        buttonColorActive: '#fafcff',
        buttonTextColor: '#486385',
        buttonTextColorActive: '#1a49c4',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#fafcff',
        optionTextColor: '#233f63',
        optionTextColorHover: '#0d1d36',
        optionTextColorActive: '#1a49c4',
        optionColorHover: '#eef4fd',
        optionColorActive: '#e3ecfe',
        borderColor: '#cfe0f2',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#233f63',
        colorInfo: '#eff6ff',
        textColorInfo: '#1d4ed8',
        colorSuccess: '#ecfdf3',
        textColorSuccess: '#046c4e',
        colorWarning: '#fffbeb',
        textColorWarning: '#92400e',
        colorError: '#fef2f2',
        textColorError: '#b91c1c',
      },
      Empty: {
        textColor: '#4c6585',
        iconColor: '#7893b4',
      },
      ...createSelectionComponents({
        color: '#e8f0fa',
        colorActive: '#fafcff',
        border: '1px solid #cbddf1',
        borderHover: '1px solid #adc7e7',
        borderActive: '1px solid #1e52d8',
        boxShadowActive: '0 0 0 2px rgba(30, 82, 216, 0.15)',
        placeholderColor: '#4c6585',
        menuColor: '#fafcff',
        optionColorPending: '#eef4fd',
        optionColorActive: '#e3ecfe',
        optionTextColorActive: '#1a49c4',
        optionCheckColor: '#1e52d8',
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
        primaryColor: '#9c441f',
        primaryColorHover: '#843818',
        primaryColorPressed: '#6e2d12',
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
        bodyColor: '#f1ebe0',
        cardColor: '#fbf8f2',
        modalColor: '#fbf8f2',
        popoverColor: '#fbf8f2',
        tableColor: '#fbf8f2',
        tableHeaderColor: '#f5efe4',
        inputColor: '#efe8da',
        hoverColor: 'rgba(156, 68, 31, 0.055)',
        actionColor: '#f5efe4',
        textColorBase: '#2a2118',
        textColor1: '#2a2118',
        textColor2: '#584b3d',
        textColor3: '#6d5f4e',
        placeholderColor: '#6d5f4e',
        borderColor: '#dfd3bf',
        dividerColor: '#ebe2d3',
        scrollbarColor: 'rgba(93, 76, 58, 0.22)',
        scrollbarColorHover: 'rgba(93, 76, 58, 0.38)',
        closeIconColor: '#867867',
        closeIconColorHover: '#4a3d31',
        closeIconColorPressed: '#2a2118',
        clearColor: 'rgba(74, 61, 49, 0.24)',
        clearColorHover: 'rgba(74, 61, 49, 0.38)',
        clearColorPressed: 'rgba(74, 61, 49, 0.50)',
        boxShadow1: '0 1px 2px rgba(60, 42, 20, 0.05)',
        boxShadow2: '0 8px 24px rgba(60, 42, 20, 0.09)',
      },
      Button: {
        ...SHARED_BUTTON_GEOMETRY,
        textColorPrimary: '#8f3d1b',
        textColorHoverPrimary: '#783113',
        textColorPressedPrimary: '#63260d',
        textColorFocusPrimary: '#8f3d1b',
        textColorDisabledPrimary: '#948371',
        colorPrimary: '#f4e4d8',
        colorHoverPrimary: '#ecd5c4',
        colorPressedPrimary: '#e3c5af',
        colorFocusPrimary: '#f4e4d8',
        colorDisabledPrimary: '#ede4d6',
        borderPrimary: '1px solid #debba2',
        borderHoverPrimary: '1px solid #cfa384',
        borderPressedPrimary: '1px solid #be8d6c',
        borderFocusPrimary: '1px solid #c69676',
        borderDisabledPrimary: '1px solid #dfd3bf',
        rippleColorPrimary: 'rgba(156, 68, 31, 0.18)',
        textColor: '#44392e',
        textColorHover: '#2a2118',
        textColorPressed: '#1e1711',
        color: '#fbf8f2',
        colorHover: '#f3ece0',
        colorPressed: '#e9dfd0',
        border: '1px solid #ddd0bb',
        borderHover: '1px solid #cabaa0',
        borderPressed: '1px solid #b8a386',
      },
      Input: {
        ...SHARED_INPUT_GEOMETRY,
        color: '#efe8da',
        colorDisabled: '#eae2d4',
        colorFocus: '#fbf8f2',
        textColor: '#2a2118',
        textColorDisabled: 'rgba(42, 33, 24, 0.45)',
        placeholderColor: '#6d5f4e',
        border: '1px solid #ddd0bb',
        borderDisabled: '1px solid rgba(221, 208, 187, 0.6)',
        borderHover: '1px solid #c8b89d',
        borderFocus: '1px solid #9c441f',
        boxShadowFocus: '0 0 0 2px rgba(156, 68, 31, 0.14)',
        caretColor: '#9c441f',
      },
      Card: {
        ...SHARED_CARD_GEOMETRY,
        color: '#fbf8f2',
        colorModal: '#fbf8f2',
        colorTarget: '#fbf8f2',
        colorEmbedded: '#f5efe4',
        textColor: '#2a2118',
        titleTextColor: '#2a2118',
        borderColor: '#dfd3bf',
        actionColor: '#f5efe4',
        boxShadow: '0 1px 2px rgba(60, 42, 20, 0.045), 0 4px 12px rgba(60, 42, 20, 0.03)',
      },
      Tabs: {
        ...SHARED_TABS_GEOMETRY,
        colorSegment: '#ebe2d2',
        tabColorSegment: '#fbf8f2',
        tabColor: '#ebe2d2',
        tabColorActive: '#fbf8f2',
        tabBorderColor: '#dfd3bf',
        tabTextColorBar: '#6b5d4d',
        tabTextColorBarHover: '#2a2118',
        tabTextColorBarActive: '#8f3d1b',
        tabTextColorSegment: '#6b5d4d',
        tabTextColorSegmentActive: '#8f3d1b',
        tabTextColorCard: '#6b5d4d',
        tabTextColorCardActive: '#2a2118',
        barColor: '#9c441f',
      },
      Radio: {
        buttonBorderColor: 'transparent',
        buttonBorderColorActive: '#ddd0bb',
        buttonColor: 'transparent',
        buttonColorActive: '#fbf8f2',
        buttonTextColor: '#6b5d4d',
        buttonTextColorActive: '#8f3d1b',
        buttonBorderRadius: '6px',
      },
      Dropdown: {
        ...SHARED_OVERLAY_GEOMETRY,
        color: '#fbf8f2',
        optionTextColor: '#44392e',
        optionTextColorHover: '#2a2118',
        optionTextColorActive: '#8f3d1b',
        optionColorHover: '#f3ece0',
        optionColorActive: '#f4e4d8',
        borderColor: '#dfd3bf',
      },
      Tag: {
        ...SHARED_TAG_GEOMETRY,
        textColor: '#44392e',
        colorInfo: '#eff6ff',
        textColorInfo: '#1d4ed8',
        colorSuccess: '#ecfdf3',
        textColorSuccess: '#046c4e',
        colorWarning: '#fffbeb',
        textColorWarning: '#92400e',
        colorError: '#fef2f2',
        textColorError: '#b91c1c',
      },
      Empty: {
        textColor: '#6d5f4e',
        iconColor: '#948371',
      },
      ...createSelectionComponents({
        color: '#efe8da',
        colorActive: '#fbf8f2',
        border: '1px solid #ddd0bb',
        borderHover: '1px solid #c8b89d',
        borderActive: '1px solid #9c441f',
        boxShadowActive: '0 0 0 2px rgba(156, 68, 31, 0.14)',
        placeholderColor: '#6d5f4e',
        menuColor: '#fbf8f2',
        optionColorPending: '#f3ece0',
        optionColorActive: '#f4e4d8',
        optionTextColorActive: '#8f3d1b',
        optionCheckColor: '#9c441f',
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

const syncDesktopWindowTheme = (
  selectedThemeId: string,
  appliedThemeId: string,
  isDark: boolean
): void => {
  if (typeof window === 'undefined') return
  const setTheme = window.electronAPI?.app?.setTheme
  if (typeof setTheme !== 'function') return

  const common = naiveThemeConfigs[appliedThemeId]?.themeOverrides?.common
  void setTheme({
    selectedThemeId,
    themeId: appliedThemeId,
    isDark,
    backgroundColor: common?.bodyColor,
    surfaceColor: common?.cardColor,
    symbolColor: common?.textColor2,
  }).catch((error) => {
    console.warn('[Theme] Failed to sync desktop window chrome theme:', error)
  })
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

  syncDesktopWindowTheme(selectedThemeId, applied, Boolean(isDark))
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
