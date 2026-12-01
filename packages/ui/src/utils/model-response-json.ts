export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseModelJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim()
  // Backticks may be part of the scene text inside a JSON string.
  const candidate = trimmed.startsWith('{') && trimmed.endsWith('}')
    ? trimmed
    : trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i)?.[1]?.trim() || trimmed
  const start = candidate.indexOf('{')
  const end = start >= 0 ? findObjectEnd(candidate, start) : -1
  const jsonText = end >= 0 ? candidate.slice(start, end + 1) : candidate

  let parsed: unknown
  try {
    parsed = JSON.parse(jsonText)
  } catch (cause) {
    throw new Error('Model response is not valid JSON', { cause })
  }
  if (!isRecord(parsed)) throw new Error('Model response is not a valid JSON object')
  return parsed
}

function findObjectEnd(text: string, start: number): number {
  let depth = 0
  let inString = false
  for (let i = start; i < text.length; i++) {
    const char = text[i]
    if (inString) {
      if (char === '\\') i++
      else if (char === '"') inString = false
    } else if (char === '"') {
      inString = true
    } else if (char === '{') {
      depth++
    } else if (char === '}' && --depth === 0) {
      return i
    }
  }
  return text.lastIndexOf('}')
}
