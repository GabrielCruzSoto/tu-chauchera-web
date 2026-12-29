import { describe, it, expect } from 'vitest'
import {
  buildEqualInstallmentSchedule,
  resizeInstallmentSchedule,
  rebalanceLastInstallment,
  sumInstallmentAmounts,
  validateVariableSchedule,
  getVariableInstallmentRange,
} from './variableSchedule'

describe('variableSchedule utilities', () => {
  it('builds equal installment schedules placing rounding remainder on the last installment', () => {
    expect(buildEqualInstallmentSchedule(800000, 3)).toEqual([266666, 266666, 266668])
    expect(sumInstallmentAmounts(buildEqualInstallmentSchedule(800000, 3))).toBe(800000)
    expect(buildEqualInstallmentSchedule(900000, 3)).toEqual([300000, 300000, 300000])
    expect(buildEqualInstallmentSchedule(500000, 1)).toEqual([500000])
  })

  it('resizes schedules preserving existing values when shrinking or growing', () => {
    expect(resizeInstallmentSchedule([250000, 250000, 300000], 2, 800000)).toEqual([
      250000, 250000,
    ])
    expect(resizeInstallmentSchedule([250000, 250000], 3, 800000)).toEqual([
      250000, 250000, 300000,
    ])
    expect(resizeInstallmentSchedule([200000], 3, 800000)).toEqual([200000, 300000, 300000])
  })

  it('rebalances the last installment to match the user example (500k + 300k = 800k)', () => {
    expect(rebalanceLastInstallment([250000, 250000, 0], 800000)).toEqual([
      250000, 250000, 300000,
    ])
    expect(rebalanceLastInstallment([250000], 800000)).toEqual([800000])
    expect(rebalanceLastInstallment([], 800000)).toEqual([])
  })

  it('validates exact match, shortfall, excess, and zero/invalid installments', () => {
    const valid = validateVariableSchedule([250000, 250000, 300000], 3, 800000)
    expect(valid).toEqual({
      isValid: true,
      sumCents: 800000,
      differenceCents: 0,
      hasInvalidInstallment: false,
      errorMessage: null,
    })

    const shortfall = validateVariableSchedule([250000, 250000, 200000], 3, 800000)
    expect(shortfall.isValid).toBe(false)
    expect(shortfall.differenceCents).toBe(100000)
    expect(shortfall.errorMessage).toMatch(/menor/i)

    const excess = validateVariableSchedule([300000, 300000, 300000], 3, 800000)
    expect(excess.isValid).toBe(false)
    expect(excess.differenceCents).toBe(-100000)
    expect(excess.errorMessage).toMatch(/excede/i)

    const withZero = validateVariableSchedule([400000, 400000, 0], 3, 800000)
    expect(withZero.isValid).toBe(false)
    expect(withZero.hasInvalidInstallment).toBe(true)
    expect(withZero.errorMessage).toMatch(/mayor a \$0/i)
  })

  it('computes min/max ranges accurately', () => {
    expect(getVariableInstallmentRange([250000, 250000, 300000])).toEqual({
      min: 250000,
      max: 300000,
      isUniform: false,
    })
    expect(getVariableInstallmentRange([250000, 250000])).toEqual({
      min: 250000,
      max: 250000,
      isUniform: true,
    })
    expect(getVariableInstallmentRange([])).toBeNull()
    expect(getVariableInstallmentRange(undefined)).toBeNull()
  })
})
