/**
 * Linear-time string cleanup helpers for credit card statement parsers.
 * Avoids backtracking regexes (Sonar S8786) and duplication across bank parsers.
 */

export function isDotNumberToken(token: string): boolean {
  if (token.length === 0) return false
  for (let i = 0; i < token.length; i += 1) {
    const c = token.charCodeAt(i)
    const isDigit = c >= 48 && c <= 57
    if (!isDigit && c !== 46) return false
  }
  return true
}

export function stripTrailingPlasticMarker(text: string): string {
  const trimmed = text.trimEnd()
  const lastSpace = Math.max(trimmed.lastIndexOf(' '), trimmed.lastIndexOf('\t'))
  if (lastSpace === -1) return trimmed
  const lastToken = trimmed.slice(lastSpace + 1)
  if (lastToken === 'T' || lastToken === 'A') {
    return trimmed.slice(0, lastSpace).trimEnd()
  }
  return trimmed
}

export function stripTrailingNumberTokens(text: string): string {
  const tokens = text.trim().split(/\s+/).filter(Boolean)
  while (tokens.length > 0 && isDotNumberToken(tokens[tokens.length - 1] ?? '')) {
    tokens.pop()
  }
  return tokens.join(' ')
}

export function extractTrailingAmounts(
  beforeInst: string,
): { description: string; num1: number; num2?: number } | null {
  const tokens = beforeInst.trim().split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return null
  const last = tokens[tokens.length - 1] ?? ''
  if (!isDotNumberToken(last)) return null
  tokens.pop()

  const lastVal = Number.parseInt(last.replace(/\./g, ''), 10)
  let num1 = lastVal
  let num2: number | undefined

  const prev = tokens[tokens.length - 1]
  if (prev && isDotNumberToken(prev)) {
    num1 = Number.parseInt(prev.replace(/\./g, ''), 10)
    num2 = lastVal
    tokens.pop()
  }

  const tail = tokens[tokens.length - 1]
  if (tail === 'T' || tail === 'A') {
    tokens.pop()
  }

  return {
    description: tokens.join(' ').trim(),
    num1,
    ...(num2 !== undefined ? { num2 } : {}),
  }
}

export function trimEdgeSymbols(text: string): string {
  const isEdge = (ch: string) => ch === '$' || ch === '-' || ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n'
  let start = 0
  let end = text.length
  while (start < end && isEdge(text[start] ?? '')) {
    start += 1
  }
  while (end > start && isEdge(text[end - 1] ?? '')) {
    end -= 1
  }
  return text.slice(start, end)
}

export function stripTrailingPercentTag(text: string): string {
  const trimmed = text.trimEnd()
  if (!trimmed.endsWith(')')) return trimmed
  const openIdx = trimmed.lastIndexOf('(')
  if (openIdx === -1) return trimmed
  const inner = trimmed.slice(openIdx + 1, -1)
  if (/^\d+,\d+%$/.test(inner)) {
    return trimmed.slice(0, openIdx).trimEnd()
  }
  return trimmed
}
