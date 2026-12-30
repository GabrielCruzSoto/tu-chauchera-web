import { describe, expect, it } from 'vitest'
import { parseInlineLink, tokenizeInlineMarkdown } from './inlineMarkdown'

describe('inlineMarkdown', () => {
  it('tokenizes bold, code, links, and unclosed markers in linear time', () => {
    expect(
      tokenizeInlineMarkdown('Hola **mundo** con `codigo` y [link](https://example.com)!'),
    ).toEqual([
      'Hola ',
      '**mundo**',
      ' con ',
      '`codigo`',
      ' y ',
      '[link](https://example.com)',
      '!',
    ])

    // Unclosed markers remain plain text
    expect(tokenizeInlineMarkdown('Sin cerrar **bold')).toEqual(['Sin cerrar **bold'])
    expect(tokenizeInlineMarkdown('Sin cerrar `code')).toEqual(['Sin cerrar `code'])
    expect(tokenizeInlineMarkdown('Corchete [sin paren')).toEqual(['Corchete [sin paren'])
    expect(tokenizeInlineMarkdown('Sin cierre [lbl](https://x')).toEqual([
      'Sin cierre [lbl](https://x',
    ])
  })

  it('parses valid links and rejects malformed ones', () => {
    expect(parseInlineLink('[Docs](https://example.com)')).toEqual({
      label: 'Docs',
      href: 'https://example.com',
    })
    expect(parseInlineLink('plain text')).toBeNull()
    expect(parseInlineLink('[](https://example.com)')).toBeNull()
    expect(parseInlineLink('[Docs]()')).toBeNull()
    expect(parseInlineLink('[Docs](no-sep')).toBeNull()
    expect(parseInlineLink('[no-sep)')).toBeNull()
  })
})
