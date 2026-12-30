/**
 * Linear-time inline markdown tokenizer for legal documents.
 * Supports **bold**, `code`, and [label](url) without backtracking regexes.
 */
export function tokenizeInlineMarkdown(text: string): string[] {
  const tokens: string[] = []
  let i = 0
  let plainStart = 0

  const flushPlain = (end: number) => {
    if (end > plainStart) {
      tokens.push(text.slice(plainStart, end))
    }
  }

  while (i < text.length) {
    if (text[i] === '*' && text[i + 1] === '*') {
      const close = text.indexOf('**', i + 2)
      if (close !== -1) {
        flushPlain(i)
        tokens.push(text.slice(i, close + 2))
        i = close + 2
        plainStart = i
        continue
      }
    }

    if (text[i] === '`') {
      const close = text.indexOf('`', i + 1)
      if (close !== -1) {
        flushPlain(i)
        tokens.push(text.slice(i, close + 1))
        i = close + 1
        plainStart = i
        continue
      }
    }

    if (text[i] === '[') {
      const closeBracket = text.indexOf(']', i + 1)
      if (closeBracket !== -1 && text[closeBracket + 1] === '(') {
        const closeParen = text.indexOf(')', closeBracket + 2)
        if (closeParen !== -1) {
          flushPlain(i)
          tokens.push(text.slice(i, closeParen + 1))
          i = closeParen + 1
          plainStart = i
          continue
        }
      }
    }

    i += 1
  }

  flushPlain(text.length)
  return tokens
}

export function parseInlineLink(part: string): { label: string; href: string } | null {
  if (!part.startsWith('[') || !part.endsWith(')')) return null
  const sep = part.indexOf('](')
  if (sep <= 1) return null
  const label = part.slice(1, sep)
  const href = part.slice(sep + 2, -1)
  if (!label || !href) return null
  return { label, href }
}
