import type { CreditCardAccount, CreditCardPurchase } from '@/shared/types/domain'
import {
  buildCreditCardInstallmentSchedule,
  calculateInstallmentPeriods,
} from './cycleCalculators'

export interface CreditCardDebtSummary {
  /** Sum of unpaid CLP installments (excluding periods in account.paidPeriods). */
  nationalActiveDebtCents: number
  /** Configured CLP credit limit. */
  nationalLimitCents: number
  /** Remaining available CLP limit (clamped >= 0). */
  nationalAvailableCents: number
  /** Percentage of national credit limit used (integer, rounded). */
  nationalUtilizationPct: number
  /** True when nationalLimitCents > 0 and active debt exceeds national limit. */
  isNationalOverLimit: boolean
  /** Amount exceeding national limit in CLP (0 if within limit). */
  nationalExcessCents: number

  /** True when account has a separate international USD limit enabled. */
  hasInternationalLimit: boolean
  /** Sum of unpaid USD installments (excluding periods in account.paidPeriods). */
  internationalActiveDebtUSD: number
  /** Configured USD credit limit. */
  internationalLimitUSD: number
  /** Remaining available USD limit (clamped >= 0). */
  internationalAvailableUSD: number
  /** Percentage of international credit limit used (integer, rounded). */
  internationalUtilizationPct: number
  /** True when internationalLimitUSD > 0 and active USD debt exceeds international limit. */
  isInternationalOverLimit: boolean
  /** Amount exceeding international limit in USD (0 if within limit). */
  internationalExcessUSD: number

  /** True when either national or international credit limit is exceeded. */
  isAnyOverLimit: boolean
}

function roundUSD(value: number): number {
  return Math.round(value * 100) / 100
}

/**
 * Pure helper computing active (unpaid) credit card debt and utilization,
 * discounting all installments belonging to periods listed in `account.paidPeriods`
 * and separating national (CLP) from international (USD) balances.
 */
export function computeCreditCardDebtSummary(
  account: CreditCardAccount,
  purchases: CreditCardPurchase[],
): CreditCardDebtSummary {
  const paidSet = new Set(account.paidPeriods ?? [])
  const accPurchases = purchases.filter(p => p.accountId === account.id)

  let nationalActiveDebtCents = 0
  let internationalActiveDebtUSD = 0

  for (const purchase of accPurchases) {
    if (purchase.currency === 'USD') {
      const count = Math.max(1, Math.floor(purchase.totalInstallments || 1))
      const periods = calculateInstallmentPeriods(purchase.firstInstallmentPeriod, count)
      const unpaidCount = periods.filter(bp => !paidSet.has(bp)).length
      if (unpaidCount > 0) {
        const baseUSD = purchase.internationalAmountUSD ?? purchase.totalAmountCents
        internationalActiveDebtUSD += (baseUSD * unpaidCount) / count
      }
      continue
    }

    const schedule = buildCreditCardInstallmentSchedule(purchase)
    for (const entry of schedule) {
      if (!paidSet.has(entry.period)) {
        nationalActiveDebtCents += entry.amountCents
      }
    }
  }

  internationalActiveDebtUSD = roundUSD(internationalActiveDebtUSD)

  const nationalLimitCents = account.creditLimitCents
  const isNationalOverLimit =
    nationalLimitCents > 0 && nationalActiveDebtCents > nationalLimitCents
  const nationalExcessCents = isNationalOverLimit
    ? nationalActiveDebtCents - nationalLimitCents
    : 0
  const nationalAvailableCents = Math.max(0, nationalLimitCents - nationalActiveDebtCents)
  const nationalUtilizationPct =
    nationalLimitCents > 0 ? Math.round((nationalActiveDebtCents / nationalLimitCents) * 100) : 0

  const internationalLimitUSD = account.internationalCreditLimitUSD ?? 0
  const hasInternationalLimit = Boolean(account.hasInternationalLimit && internationalLimitUSD > 0)
  const isInternationalOverLimit =
    hasInternationalLimit && internationalActiveDebtUSD > internationalLimitUSD
  const internationalExcessUSD = isInternationalOverLimit
    ? roundUSD(internationalActiveDebtUSD - internationalLimitUSD)
    : 0
  const internationalAvailableUSD = hasInternationalLimit
    ? roundUSD(Math.max(0, internationalLimitUSD - internationalActiveDebtUSD))
    : 0
  const internationalUtilizationPct = hasInternationalLimit
    ? Math.round((internationalActiveDebtUSD / internationalLimitUSD) * 100)
    : 0

  return {
    nationalActiveDebtCents,
    nationalLimitCents,
    nationalAvailableCents,
    nationalUtilizationPct,
    isNationalOverLimit,
    nationalExcessCents,
    hasInternationalLimit,
    internationalActiveDebtUSD,
    internationalLimitUSD,
    internationalAvailableUSD,
    internationalUtilizationPct,
    isInternationalOverLimit,
    internationalExcessUSD,
    isAnyOverLimit: isNationalOverLimit || isInternationalOverLimit,
  }
}
