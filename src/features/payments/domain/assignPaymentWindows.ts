import { toMoney } from '@/shared/types/money'
import {
  getNominalClosingDay,
  isCustomBudgetPeriod,
  normalizeBudgetPeriod,
} from '@/shared/utils/budgetPeriod'
import type { BudgetPeriodConfig } from '@/shared/types/settings'
import type { PaymentItem, PaymentWindow } from './types'

/**
 * Partitions calendar payment items into intuitive payment windows (Ventanas de Pago).
 *
 * When a custom budget period is configured (opening day `startDay`, closing day `startDay - 1`),
 * items are split into two halves relative to the period's opening day:
 * - Window 1: First 15 days from opening day (`offset < 15`)
 * - Window 2: Remaining days through closing day of the next month (`offset >= 15`)
 *
 * Otherwise uses the Chilean/LatAm Personal Finance Standard Archetype:
 * - Window 1: "Ventana Fin/Inicio de Mes (Cobro Sueldo)" -> Días 25 al 5.
 * - Window 2: "Ventana Quincena" -> Días 6 al 24.
 */
export function assignPaymentWindows(
  items: PaymentItem[],
  budgetPeriod?: BudgetPeriodConfig,
): PaymentWindow[] {
  // Calculate aggregations helper
  const summarizeWindow = (
    id: string,
    name: string,
    description: string,
    startDay: number,
    endDay: number,
    windowItems: PaymentItem[],
    sortFn: (a: PaymentItem, b: PaymentItem) => number,
  ): PaymentWindow => {
    let totalAmountCents = 0
    let totalPendingCents = 0
    let totalPaidCents = 0

    for (const item of windowItems) {
      totalAmountCents += item.amountCents
      if (item.isPaid) {
        totalPaidCents += item.amountCents
      } else {
        totalPendingCents += item.amountCents
      }
    }

    return {
      id,
      name,
      description,
      startDay,
      endDay,
      items: [...windowItems].sort(sortFn),
      totalAmountCents: toMoney(totalAmountCents),
      totalPendingCents: toMoney(totalPendingCents),
      totalPaidCents: toMoney(totalPaidCents),
    }
  }

  if (isCustomBudgetPeriod(budgetPeriod)) {
    const norm = normalizeBudgetPeriod(budgetPeriod)
    const startDay = norm.startDay
    const closingDay = getNominalClosingDay(startDay) ?? 31
    const firstHalfEndDay = ((startDay - 1 + 14) % 31) + 1
    const secondHalfStartDay = (firstHalfEndDay % 31) + 1

    const firstHalfItems: PaymentItem[] = []
    const secondHalfItems: PaymentItem[] = []

    for (const item of items) {
      const offset = item.dueDay >= startDay ? item.dueDay - startDay : 31 - startDay + item.dueDay
      if (offset < 15) {
        firstHalfItems.push(item)
      } else {
        secondHalfItems.push(item)
      }
    }

    const byDueDate = (a: PaymentItem, b: PaymentItem) => a.dueDate.localeCompare(b.dueDate)

    return [
      summarizeWindow(
        'window-cycle-first-half',
        'Primera Quincena del Período',
        `Primeros 15 días desde la apertura (día ${startDay}). Compromisos prioritarios al recibir tu ingreso.`,
        startDay,
        firstHalfEndDay,
        firstHalfItems,
        byDueDate,
      ),
      summarizeWindow(
        'window-cycle-second-half',
        'Segunda Quincena / Cierre del Período',
        `Días restantes hasta el cierre del período (día ${closingDay} del mes siguiente).`,
        secondHalfStartDay,
        closingDay,
        secondHalfItems,
        byDueDate,
      ),
    ]
  }

  const window1Items: PaymentItem[] = []
  const window2Items: PaymentItem[] = []

  for (const item of items) {
    // If due day is 25-31 or 1-5, belongs to Month-End/Start Salary Window
    if (item.dueDay >= 25 || item.dueDay <= 5) {
      window1Items.push(item)
    } else {
      window2Items.push(item)
    }
  }

  const byCalendarWindowOrder = (a: PaymentItem, b: PaymentItem) => {
    // Sort items so end-of-month (25-31) come first if in window 1, then 1-5
    const normA = a.dueDay >= 25 ? a.dueDay - 32 : a.dueDay
    const normB = b.dueDay >= 25 ? b.dueDay - 32 : b.dueDay
    return normA - normB
  }

  return [
    summarizeWindow(
      'window-salary-month-end',
      'Ventana Sueldo / Fin e Inicio de Mes',
      'Vencimientos entre el día 25 y el 5. Se pagan o reservan inmediatamente al recibir el sueldo.',
      25,
      5,
      window1Items,
      byCalendarWindowOrder,
    ),
    summarizeWindow(
      'window-mid-month',
      'Ventana Quincenal / Mitad de Mes',
      'Vencimientos entre el día 6 y el 24. Fondos que deben separarse el día de cobro para evitar gastarlos.',
      6,
      24,
      window2Items,
      byCalendarWindowOrder,
    ),
  ]
}
