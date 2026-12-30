import type {
  Obligation,
  Installment,
  CreditCardAccount,
  CreditCardPurchase,
  Category,
  Period,
  UUID,
} from '@/shared/types/domain'
import {
  buildCreditCardInstallmentSchedule,
  resolveEffectiveMaintenanceFeeCents,
} from '@/features/credit-cards/utils/cycleCalculators'
import { isP2PReceivable } from '@/features/obligations/utils/p2pRoles'
import { toMoney } from '@/shared/types/money'
import { addMonthsToPeriod } from '@/shared/utils/date'
import {
  isCustomBudgetPeriod,
  resolveCreditCardBudgetPeriod,
  resolveDueDateInPeriod,
  resolvePeriodForDate,
} from '@/shared/utils/budgetPeriod'
import type { BudgetPeriodConfig } from '@/shared/types/settings'
import type { PaymentItem } from './types'

export interface CalendarSources {
  obligations: Record<UUID, Obligation>
  installments: Record<UUID, Installment>
  creditCardAccounts: Record<UUID, CreditCardAccount>
  creditCardPurchases: Record<UUID, CreditCardPurchase>
  categories?: Record<UUID, Category>
}

/**
 * Builds a unified list of due payment items for a specific target period (YYYY-MM).
 * Aggregates:
 * 1. Active Installments (from obligations: loans, recurring expenses, etc.)
 * 2. Credit Card monthly statements (total purchases due in target period + maintenance fees)
 */
export function buildPaymentCalendar(
  sources: CalendarSources,
  targetPeriod: Period,
  budgetPeriod?: BudgetPeriodConfig,
): PaymentItem[] {
  const {
    obligations,
    installments,
    creditCardAccounts,
    creditCardPurchases,
    categories = {},
  } = sources
  const items: PaymentItem[] = []

  // 1. Process Installments
  const materializedObligations = new Set<string>()

  for (const installment of Object.values(installments)) {
    if (installment.status === 'DELETED') continue

    // Determine period: paid installments keep their stored period; pending resolve from dueDate
    const instPeriod =
      installment.status === 'PAID' && installment.period
        ? installment.period
        : resolvePeriodForDate(installment.dueDate || '', budgetPeriod)
    if (instPeriod !== targetPeriod) continue

    const obligation = obligations[installment.obligationId]
    if (!obligation || obligation.status === 'DELETED') continue

    materializedObligations.add(obligation.id)

    const category = categories[obligation.categoryId]
    const dueDay = Number.parseInt(installment.dueDate.slice(8, 10), 10) || obligation.dueDay || 1
    const isReceivable =
      obligation.type === 'P2P_DEBT' && isP2PReceivable(obligation.p2pMetadata?.role)
    const isDebt = !isReceivable && (obligation.type === 'DEBT' || obligation.type === 'P2P_DEBT')

    const isPaid = installment.status === 'PAID'
    const subtitle = obligation.detail !== obligation.subcategory ? obligation.detail : undefined

    items.push({
      id: `inst-${installment.id}`,
      title: obligation.subcategory || obligation.detail || 'Obligación',
      ...(subtitle !== undefined ? { subtitle } : {}),
      amountCents: installment.amountCents,
      dueDate: installment.dueDate,
      dueDay,
      period: targetPeriod,
      sourceType: 'INSTALLMENT',
      sourceId: installment.id,
      isPaid,
      ...(installment.paidDate !== undefined ? { paidDate: installment.paidDate } : {}),
      ...(category?.name !== undefined ? { categoryName: category.name } : {}),
      ...(category?.color !== undefined ? { categoryColor: category.color } : {}),
      isDebt,
      ...(isReceivable ? { isThirdPartyReceivable: true } : {}),
    })
  }

  // 1.1 Process Indefinite Recurring Obligations if beyond materialized installments
  for (const obligation of Object.values(obligations)) {
    if (obligation.status === 'DELETED' || !obligation.isRecurringIndefinite) continue
    if (materializedObligations.has(obligation.id)) continue

    const oblStartPeriod = resolvePeriodForDate(obligation.startDate, budgetPeriod)
    if (targetPeriod < oblStartPeriod) continue

    const category = categories[obligation.categoryId]
    const rawDueDay = obligation.dueDay || 1
    const dueDate = resolveDueDateInPeriod(targetPeriod, rawDueDay, budgetPeriod)
    const dueDay = Number.parseInt(dueDate.slice(8, 10), 10) || rawDueDay
    const isReceivable =
      obligation.type === 'P2P_DEBT' && isP2PReceivable(obligation.p2pMetadata?.role)
    const isDebt = !isReceivable && (obligation.type === 'DEBT' || obligation.type === 'P2P_DEBT')
    const subtitle = obligation.detail !== obligation.subcategory ? obligation.detail : undefined

    items.push({
      id: `obl-virtual-${obligation.id}-${targetPeriod}`,
      title: obligation.subcategory || obligation.detail || 'Gasto Recurrente',
      ...(subtitle !== undefined ? { subtitle } : {}),
      amountCents: obligation.installmentAmountCents,
      dueDate,
      dueDay,
      period: targetPeriod,
      sourceType: 'INSTALLMENT',
      sourceId: obligation.id,
      isPaid: false,
      ...(category?.name !== undefined ? { categoryName: category.name } : {}),
      ...(category?.color !== undefined ? { categoryColor: category.color } : {}),
      isDebt,
      ...(isReceivable ? { isThirdPartyReceivable: true } : {}),
    })
  }

  // 2. Process Credit Cards
  const candidateBillingPeriods = isCustomBudgetPeriod(budgetPeriod)
    ? [targetPeriod, addMonthsToPeriod(targetPeriod, 1)]
    : [targetPeriod]

  for (const account of Object.values(creditCardAccounts)) {
    const dueDay = account.dueDay || 5

    for (const billingPeriod of candidateBillingPeriods) {
      if (resolveCreditCardBudgetPeriod(billingPeriod, dueDay, budgetPeriod) !== targetPeriod) {
        continue
      }

      let ownCardPurchasesCents = 0
      let thirdPartyCardPurchasesCents = 0

      // Sum exact integer installments belonging to this bank billing period, separating PROPIO vs TERCERO
      for (const purchase of Object.values(creditCardPurchases)) {
        if (purchase.accountId !== account.id) continue
        if (purchase.currency === 'USD' && purchase.totalAmountCents === 0) continue

        const schedule = buildCreditCardInstallmentSchedule(purchase)
        const entry = schedule.find(s => s.period === billingPeriod)
        if (!entry) continue

        if (purchase.payerType === 'TERCERO') {
          thirdPartyCardPurchasesCents += entry.amountCents
        } else {
          ownCardPurchasesCents += entry.amountCents
        }
      }

      const maintenanceFeeCents = resolveEffectiveMaintenanceFeeCents(
        account,
        ownCardPurchasesCents + thirdPartyCardPurchasesCents,
      )
      const ownCardTotalDueCents = ownCardPurchasesCents + maintenanceFeeCents

      if (ownCardTotalDueCents > 0 || thirdPartyCardPurchasesCents > 0) {
        const year = Number.parseInt(billingPeriod.slice(0, 4), 10)
        const month = Number.parseInt(billingPeriod.slice(5, 7), 10)
        const maxDay =
          !Number.isNaN(year) && !Number.isNaN(month) ? new Date(year, month, 0).getDate() : 28
        const clampedDueDay = Math.min(Math.max(1, dueDay), maxDay)
        const dueDate = `${billingPeriod}-${String(clampedDueDay).padStart(2, '0')}`
        const isPaid = account.paidPeriods?.includes(billingPeriod) ?? false

        if (ownCardTotalDueCents > 0) {
          items.push({
            id: `cc-${account.id}-${billingPeriod}`,
            title: `${account.institution} (${account.accountName})`,
            subtitle: 'Estado de cuenta tarjeta de crédito',
            amountCents: toMoney(ownCardTotalDueCents),
            dueDate,
            dueDay: clampedDueDay,
            period: targetPeriod,
            sourceType: 'CREDIT_CARD',
            sourceId: account.id,
            isPaid,
            categoryName: 'Tarjeta de Crédito',
            categoryColor: 'bg-purple-500',
            isDebt: true,
          })
        }

        if (thirdPartyCardPurchasesCents > 0) {
          items.push({
            id: `cc-third-party-${account.id}-${billingPeriod}`,
            title: `${account.institution} (${account.accountName}) — Terceros`,
            subtitle: 'Flujo de terceros / Por cobrar',
            amountCents: toMoney(thirdPartyCardPurchasesCents),
            dueDate,
            dueDay: clampedDueDay,
            period: targetPeriod,
            sourceType: 'CREDIT_CARD',
            sourceId: account.id,
            isPaid,
            categoryName: 'Flujo de Terceros',
            categoryColor: 'bg-amber-500',
            isDebt: false,
            isThirdPartyReceivable: true,
          })
        }
      }
    }
  }

  // Sort chronologically by full dueDate (handles cross-month custom periods properly)
  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}
