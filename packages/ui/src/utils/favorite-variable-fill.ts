import { isValidVariableName, VARIABLE_VALIDATION } from '../types/variable'
import type { FavoriteReproducibility } from './favorite-reproducibility'

export interface FavoriteFillVariable {
  name: string
  defaultValue: string
  description: string
  required: boolean
  options: string[]
}

export const extractFavoriteFillVariables = (
  content: string,
  reproducibility?: FavoriteReproducibility,
): FavoriteFillVariable[] => {
  const byName = new Map<string, FavoriteFillVariable>()

  for (const variable of reproducibility?.variables || []) {
    const name = typeof variable.name === 'string' ? variable.name.trim() : ''
    if (!name || !isValidVariableName(name) || byName.has(name)) continue
    byName.set(name, {
      name,
      defaultValue: typeof variable.defaultValue === 'string' ? variable.defaultValue : '',
      description: typeof variable.description === 'string' ? variable.description : '',
      required: Boolean(variable.required),
      options: Array.isArray(variable.options) ? variable.options.filter(Boolean) : [],
    })
  }

  if (content) {
    const regex = new RegExp(VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN.source, 'gu')
    let match: RegExpExecArray | null
    while ((match = regex.exec(content)) !== null) {
      const name = match[1]?.trim()
      if (!name || !isValidVariableName(name) || byName.has(name)) continue
      byName.set(name, {
        name,
        defaultValue: '',
        description: '',
        required: false,
        options: [],
      })
    }
  }

  return Array.from(byName.values())
}

export const createInitialVariableFillValues = (
  variables: FavoriteFillVariable[],
): Record<string, string> => {
  const values: Record<string, string> = {}
  for (const variable of variables) {
    values[variable.name] = variable.defaultValue
  }
  return values
}

export const renderFavoriteWithVariables = (
  content: string,
  values: Record<string, string>,
): string => {
  if (!content) return ''
  const regex = new RegExp(VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN.source, 'gu')
  return content.replace(regex, (fullMatch, rawName: string) => {
    const name = rawName?.trim()
    if (!name || !Object.prototype.hasOwnProperty.call(values, name)) return fullMatch
    const replacement = values[name]
    return typeof replacement === 'string' && replacement.length > 0 ? replacement : fullMatch
  })
}
