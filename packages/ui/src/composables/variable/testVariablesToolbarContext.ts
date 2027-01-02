import type { InjectionKey, Ref } from 'vue'

export const TEST_VARIABLES_TOOLBAR_TARGET_KEY: InjectionKey<Ref<HTMLElement | null>> = Symbol(
  'testVariablesToolbarTarget',
)
