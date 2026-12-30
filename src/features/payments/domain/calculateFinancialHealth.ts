import type { Income, Period } from '@/shared/types/domain'
import { toMoney } from '@/shared/types/money'
import type { FinancialHealthMetrics, FinancialBurdenLevel, PaymentItem } from './types'

function resolveBurdenLevel(pct: number): FinancialBurdenLevel {
  if (pct > 35) return 'CRITICAL'
  if (pct >= 30) return 'CAUTION'
  return 'HEALTHY'
}

/**
 * Calculates essential financial health metrics separating:
 * - Own Cash Flow (debts + recurring expenses) vs Third-Party Passthrough Receivables
 * - Structural DTI (debt / FIXED + REAL income only) vs Total DTI (debt / all income)
 *
 * Thresholds:
 * - < 30%: HEALTHY (Saludable)
 * - 30% - 35%: CAUTION (Alerta / Cerca del límite prudencial)
 * - > 35%: CRITICAL (Sobreendeudamiento / Riesgo financiero)
 */
export function calculateFinancialHealth(
  incomes: Income[],
  paymentItems: PaymentItem[],
  targetPeriod: Period,
): FinancialHealthMetrics {
  let totalMonthlyIncomeCents = 0
  let structuralMonthlyIncomeCents = 0

  for (const inc of incomes) {
    if (inc.period !== targetPeriod) continue
    totalMonthlyIncomeCents += inc.amountCents
    const status = inc.status ?? 'REAL'
    if (inc.type === 'FIXED' && status === 'REAL') {
      structuralMonthlyIncomeCents += inc.amountCents
    }
  }

  const extraordinaryMonthlyIncomeCents = totalMonthlyIncomeCents - structuralMonthlyIncomeCents

  let totalDebtInstallmentsCents = 0
  let totalRecurringExpensesCents = 0
  let totalThirdPartyReceivablesCents = 0

  for (const item of paymentItems) {
    if (item.isThirdPartyReceivable) {
      totalThirdPartyReceivablesCents += item.amountCents
      continue
    }
    if (item.isDebt) {
      totalDebtInstallmentsCents += item.amountCents
    } else {
      totalRecurringExpensesCents += item.amountCents
    }
  }

  const totalCommittedCents = totalDebtInstallmentsCents + totalRecurringExpensesCents
  const freeDisposableCents = totalMonthlyIncomeCents - totalCommittedCents

  const financialBurdenPercentage =
    totalMonthlyIncomeCents > 0
      ? Math.round((totalDebtInstallmentsCents / totalMonthlyIncomeCents) * 1000) / 10
      : 0
  const burdenLevel = resolveBurdenLevel(financialBurdenPercentage)

  const structuralBurdenPercentage =
    structuralMonthlyIncomeCents > 0
      ? Math.round((totalDebtInstallmentsCents / structuralMonthlyIncomeCents) * 1000) / 10
      : null

  let structuralBurdenLevel: FinancialBurdenLevel = 'HEALTHY'
  if (structuralBurdenPercentage !== null) {
    structuralBurdenLevel = resolveBurdenLevel(structuralBurdenPercentage)
  } else if (totalDebtInstallmentsCents > 0 && totalMonthlyIncomeCents > 0) {
    structuralBurdenLevel = 'CRITICAL'
  }

  const isStructuralAlert =
    (structuralBurdenPercentage !== null && structuralBurdenPercentage >= 30) ||
    (structuralBurdenPercentage === null &&
      totalDebtInstallmentsCents > 0 &&
      totalMonthlyIncomeCents > 0)

  return {
    totalMonthlyIncomeCents: toMoney(totalMonthlyIncomeCents),
    structuralMonthlyIncomeCents: toMoney(structuralMonthlyIncomeCents),
    extraordinaryMonthlyIncomeCents: toMoney(extraordinaryMonthlyIncomeCents),
    totalDebtInstallmentsCents: toMoney(totalDebtInstallmentsCents),
    totalRecurringExpensesCents: toMoney(totalRecurringExpensesCents),
    totalThirdPartyReceivablesCents: toMoney(totalThirdPartyReceivablesCents),
    totalCommittedCents: toMoney(totalCommittedCents),
    freeDisposableCents: toMoney(freeDisposableCents),
    financialBurdenPercentage,
    burdenLevel,
    structuralBurdenPercentage,
    structuralBurdenLevel,
    isStructuralAlert,
  }
}
