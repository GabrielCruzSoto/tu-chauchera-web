import { describe, expect, it } from 'vitest'
import {
  extractTrailingAmounts,
  isDotNumberToken,
  stripTrailingNumberTokens,
  stripTrailingPercentTag,
  stripTrailingPlasticMarker,
  trimEdgeSymbols,
} from './textSanitizers'

describe('textSanitizers', () => {
  it('validates dot-number tokens', () => {
    expect(isDotNumberToken('')).toBe(false)
    expect(isDotNumberToken('12.345')).toBe(true)
    expect(isDotNumberToken('12a')).toBe(false)
  })

  it('strips trailing plastic markers (T / A)', () => {
    expect(stripTrailingPlasticMarker('COMPRA')).toBe('COMPRA')
    expect(stripTrailingPlasticMarker('COMPRA T')).toBe('COMPRA')
    expect(stripTrailingPlasticMarker('COMPRA A  ')).toBe('COMPRA')
    expect(stripTrailingPlasticMarker('COMPRA X')).toBe('COMPRA X')
  })

  it('strips trailing number tokens', () => {
    expect(stripTrailingNumberTokens('DESC 10.000 20.000')).toBe('DESC')
    expect(stripTrailingNumberTokens('')).toBe('')
  })

  it('extracts one or two trailing amounts and optional plastic marker', () => {
    expect(extractTrailingAmounts('')).toBeNull()
    expect(extractTrailingAmounts('SOLO TEXTO')).toBeNull()
    expect(extractTrailingAmounts('COMPRA 15.000')).toEqual({
      description: 'COMPRA',
      num1: 15000,
    })
    expect(extractTrailingAmounts('COMPRA T 15.000 18.000')).toEqual({
      description: 'COMPRA',
      num1: 15000,
      num2: 18000,
    })
    expect(extractTrailingAmounts('COMPRA A 15.000')).toEqual({
      description: 'COMPRA',
      num1: 15000,
    })
  })

  it('trims edge symbols ($ - whitespace)', () => {
    expect(trimEdgeSymbols(' $- COMPRA -$ \t\n')).toBe('COMPRA')
    expect(trimEdgeSymbols('---')).toBe('')
  })

  it('strips trailing percentage tags safely', () => {
    expect(stripTrailingPercentTag('TIENDA (3,20%)')).toBe('TIENDA')
    expect(stripTrailingPercentTag('TIENDA (nota)')).toBe('TIENDA (nota)')
    expect(stripTrailingPercentTag('TIENDA sin paren)')).toBe('TIENDA sin paren)')
    expect(stripTrailingPercentTag('TIENDA NORMAL')).toBe('TIENDA NORMAL')
  })
})
