export interface VariableScheduleValidation {
  isValid: boolean
  sumCents: number
  differenceCents: number
  hasInvalidInstallment: boolean
  errorMessage: string | null
}

export interface InstallmentRange {
  min: number
  max: number
  isUniform: boolean
}

function toSafeNonNegativeInt(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0
  return Math.round(value)
}

/**
 * Sums finite non-negative installment amounts.
 */
export function sumInstallmentAmounts(amounts: number[]): number {
  return amounts.reduce((sum, val) => sum + toSafeNonNegativeInt(val), 0)
}

/**
 * Splits a total integer amount into `count` installments whose sum equals `totalCents` exactly.
 * Any rounding remainder is placed on the last installment.
 */
export function buildEqualInstallmentSchedule(totalCents: number, count: number): number[] {
  const cleanCount = Number.isFinite(count) ? Math.max(1, Math.floor(count)) : 1
  const cleanTotal = toSafeNonNegativeInt(totalCents)
  if (cleanCount === 1) return [cleanTotal]

  const base = Math.floor(cleanTotal / cleanCount)
  const remainder = cleanTotal - base * (cleanCount - 1)
  return Array.from({ length: cleanCount }, (_, idx) => (idx === cleanCount - 1 ? remainder : base))
}

/**
 * Resizes an existing variable installment list to `newCount`, preserving existing values
 * and distributing any remaining target amount equally across newly appended slots.
 */
export function resizeInstallmentSchedule(
  current: number[],
  newCount: number,
  targetTotalCents: number,
): number[] {
  const cleanCount = Number.isFinite(newCount) ? Math.max(1, Math.floor(newCount)) : 1
  if (cleanCount <= current.length) {
    return current.slice(0, cleanCount).map(v => toSafeNonNegativeInt(v))
  }

  const preserved = current.map(v => toSafeNonNegativeInt(v))
  const currentSum = sumInstallmentAmounts(preserved)
  const remaining = Math.max(0, toSafeNonNegativeInt(targetTotalCents) - currentSum)
  const addedSlots = cleanCount - preserved.length
  const extra = buildEqualInstallmentSchedule(remaining, addedSlots)
  return [...preserved, ...extra]
}

/**
 * Keeps all installments except the last one and sets the last installment so the total matches.
 */
export function rebalanceLastInstallment(amounts: number[], targetTotalCents: number): number[] {
  if (amounts.length === 0) return []
  const cleanTarget = toSafeNonNegativeInt(targetTotalCents)
  if (amounts.length === 1) return [cleanTarget]

  const prefix = amounts.slice(0, -1).map(v => toSafeNonNegativeInt(v))
  const prefixSum = sumInstallmentAmounts(prefix)
  const last = Math.max(0, cleanTarget - prefixSum)
  return [...prefix, last]
}

/**
 * Validates that a variable installment schedule matches the expected total and installment count.
 */
export function validateVariableSchedule(
  amounts: number[],
  totalInstallments: number,
  expectedTotalCents: number,
): VariableScheduleValidation {
  const cleanTarget = toSafeNonNegativeInt(expectedTotalCents)
  const cleanCount = Number.isFinite(totalInstallments) ? Math.max(1, Math.floor(totalInstallments)) : 1
  const sumCents = sumInstallmentAmounts(amounts)
  const differenceCents = cleanTarget - sumCents
  const hasInvalidInstallment =
    amounts.length !== cleanCount ||
    amounts.some(val => !Number.isFinite(val) || Math.round(val) <= 0)

  if (cleanTarget <= 0) {
    return {
      isValid: false,
      sumCents,
      differenceCents,
      hasInvalidInstallment,
      errorMessage: 'El monto total del préstamo debe ser mayor a $0.',
    }
  }

  if (amounts.length !== cleanCount) {
    return {
      isValid: false,
      sumCents,
      differenceCents,
      hasInvalidInstallment: true,
      errorMessage: `Debes definir exactamente ${cleanCount} cuotas.`,
    }
  }

  if (hasInvalidInstallment) {
    return {
      isValid: false,
      sumCents,
      differenceCents,
      hasInvalidInstallment: true,
      errorMessage: 'Todas las cuotas deben tener un monto mayor a $0.',
    }
  }

  if (differenceCents !== 0) {
    return {
      isValid: false,
      sumCents,
      differenceCents,
      hasInvalidInstallment: false,
      errorMessage:
        differenceCents > 0
          ? 'La suma de las cuotas es menor al total del préstamo.'
          : 'La suma de las cuotas excede el total del préstamo.',
    }
  }

  return {
    isValid: true,
    sumCents,
    differenceCents: 0,
    hasInvalidInstallment: false,
    errorMessage: null,
  }
}

/**
 * Computes min/max range for displaying variable installment schedules.
 */
export function getVariableInstallmentRange(amounts?: number[]): InstallmentRange | null {
  if (!amounts || amounts.length === 0) return null
  const normalized = amounts.map(v => toSafeNonNegativeInt(v))
  const min = Math.min(...normalized)
  const max = Math.max(...normalized)
  return {
    min,
    max,
    isUniform: min === max,
  }
}
