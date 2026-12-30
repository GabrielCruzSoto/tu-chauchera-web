/**
 * Pure, side-effect-free budget period utilities.
 *
 * Supports:
 * - CALENDAR_MONTH (default): day 1 to last day of the same month.
 * - CUSTOM_DAY: opening day `startDay` (2..31) through the day before the next
 *   period's opening day (closing day automatically mirrored).
 *
 * Period labels always follow the opening month (START_MONTH anchor):
 * e.g. startDay = 10 -> period "2026-12" covers 2026-12-10..2027-01-09.
 */
import { format } from 'date-fns'
import type { ISODate, Period } from '@/shared/types/domain'
import type { BudgetPeriodConfig } from '@/shared/types/settings'
import { addMonthsToPeriod, getLocalISODate } from './date'

export const DEFAULT_BUDGET_PERIOD: BudgetPeriodConfig = {
  mode: 'CALENDAR_MONTH',
  startDay: 1,
}

const MONTH_SHORT_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(year, month1Based, 0).getDate()
}

function parsePeriod(period: Period): { year: number; month: number } | null {
  const parts = period.split('-')
  const yearPart = parts[0]
  const monthPart = parts[1]
  if (!yearPart || !monthPart) return null
  const year = Number.parseInt(yearPart, 10)
  const month = Number.parseInt(monthPart, 10)
  if (Number.isNaN(year) || Number.isNaN(month) || month < 1 || month > 12) return null
  return { year, month }
}

/**
 * Normalizes any optional/partial config to a valid BudgetPeriodConfig.
 * Day 1 or CALENDAR_MONTH always normalizes to `{ mode: 'CALENDAR_MONTH', startDay: 1 }`.
 */
export function normalizeBudgetPeriod(config?: BudgetPeriodConfig | null): BudgetPeriodConfig {
  if (!config || config.mode === 'CALENDAR_MONTH') {
    return DEFAULT_BUDGET_PERIOD
  }
  const rawDay = Number.isFinite(config.startDay) ? Math.floor(config.startDay) : 1
  const clamped = Math.min(31, Math.max(1, rawDay))
  if (clamped <= 1) {
    return DEFAULT_BUDGET_PERIOD
  }
  return {
    mode: 'CUSTOM_DAY',
    startDay: clamped,
  }
}

/**
 * Returns true when a custom opening day (> 1) is active.
 */
export function isCustomBudgetPeriod(config?: BudgetPeriodConfig | null): boolean {
  return normalizeBudgetPeriod(config).mode === 'CUSTOM_DAY'
}

/**
 * Returns the nominal closing day in the following month for a given opening day,
 * or `null` when the period is a standard calendar month (startDay <= 1).
 */
export function getNominalClosingDay(startDay: number): number | null {
  const normalized = Number.isFinite(startDay) ? Math.floor(startDay) : 1
  if (normalized <= 1) return null
  return Math.min(30, normalized - 1)
}

/**
 * Maps a nominal closing day (1..30) in the following month back to its opening day (2..31).
 */
export function getStartDayFromClosingDay(closingDay: number): number {
  const normalized = Number.isFinite(closingDay) ? Math.floor(closingDay) : 1
  return Math.min(31, Math.max(2, normalized + 1))
}

/**
 * Returns the effective opening day clamped to the length of the given month (1-based).
 */
export function getEffectiveStartDay(year: number, month1Based: number, startDay: number): number {
  const maxDay = getDaysInMonth(year, month1Based)
  return Math.min(Math.max(1, Math.floor(startDay)), maxDay)
}

/**
 * Computes the inclusive `{ startDate, endDate }` ISO range covered by `period`.
 * Guarantees `endDate(P) + 1 day === startDate(P + 1)` across year and leap boundaries.
 */
export function getPeriodDateRange(
  period: Period,
  config?: BudgetPeriodConfig | null,
): { startDate: ISODate; endDate: ISODate } {
  const parsed = parsePeriod(period)
  if (!parsed) {
    return { startDate: `${period}-01`, endDate: `${period}-28` }
  }

  const { year, month } = parsed
  const norm = normalizeBudgetPeriod(config)

  if (norm.mode === 'CALENDAR_MONTH') {
    const lastDay = getDaysInMonth(year, month)
    return {
      startDate: `${year}-${pad2(month)}-01`,
      endDate: `${year}-${pad2(month)}-${pad2(lastDay)}`,
    }
  }

  const effStartDay = getEffectiveStartDay(year, month, norm.startDay)
  const startDate: ISODate = `${year}-${pad2(month)}-${pad2(effStartDay)}`

  const nextPeriod = addMonthsToPeriod(period, 1)
  const parsedNext = parsePeriod(nextPeriod)!
  const nextEffStartDay = getEffectiveStartDay(parsedNext.year, parsedNext.month, norm.startDay)
  const endDate = format(
    new Date(parsedNext.year, parsedNext.month - 1, nextEffStartDay - 1),
    'yyyy-MM-dd',
  )

  return { startDate, endDate }
}

/**
 * Resolves the budget period ("YYYY-MM") to which an ISO date belongs.
 */
export function resolvePeriodForDate(
  isoDate: ISODate,
  config?: BudgetPeriodConfig | null,
): Period {
  if (!isoDate || isoDate.length < 10) {
    return isoDate ? isoDate.slice(0, 7) : ''
  }

  const norm = normalizeBudgetPeriod(config)
  if (norm.mode === 'CALENDAR_MONTH') {
    return isoDate.slice(0, 7)
  }

  const year = Number.parseInt(isoDate.slice(0, 4), 10)
  const month = Number.parseInt(isoDate.slice(5, 7), 10)
  const day = Number.parseInt(isoDate.slice(8, 10), 10)
  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day) || month < 1 || month > 12) {
    return isoDate.slice(0, 7)
  }

  const effStart = getEffectiveStartDay(year, month, norm.startDay)
  const currentMonthPeriod: Period = `${year}-${pad2(month)}`
  if (day >= effStart) {
    return currentMonthPeriod
  }
  return addMonthsToPeriod(currentMonthPeriod, -1)
}

/**
 * Returns the active budget period for a given reference Date (local timezone).
 */
export function getCurrentBudgetPeriod(
  referenceDate: Date = new Date(),
  config?: BudgetPeriodConfig | null,
): Period {
  return resolvePeriodForDate(getLocalISODate(referenceDate), config)
}

/**
 * Resolves the real calendar ISO due date inside `targetPeriod` for a recurring `dueDay`.
 * Always returns a date inside `getPeriodDateRange(targetPeriod, config)`.
 */
export function resolveDueDateInPeriod(
  targetPeriod: Period,
  dueDay: number,
  config?: BudgetPeriodConfig | null,
): ISODate {
  const parsed = parsePeriod(targetPeriod)
  if (!parsed) {
    return `${targetPeriod}-${pad2(Math.min(28, Math.max(1, Math.floor(dueDay))))}`
  }

  const { year, month } = parsed
  const safeDueDay = Math.min(31, Math.max(1, Math.floor(dueDay)))
  const norm = normalizeBudgetPeriod(config)

  if (norm.mode === 'CALENDAR_MONTH') {
    const clamped = Math.min(safeDueDay, getDaysInMonth(year, month))
    return `${year}-${pad2(month)}-${pad2(clamped)}`
  }

  const { endDate } = getPeriodDateRange(targetPeriod, norm)
  const effStart = getEffectiveStartDay(year, month, norm.startDay)

  if (safeDueDay >= effStart) {
    const clamped = Math.min(safeDueDay, getDaysInMonth(year, month))
    const candidate: ISODate = `${year}-${pad2(month)}-${pad2(clamped)}`
    return candidate > endDate ? endDate : candidate
  }

  const nextPeriod = addMonthsToPeriod(targetPeriod, 1)
  const parsedNext = parsePeriod(nextPeriod)!
  const endYear = Number.parseInt(endDate.slice(0, 4), 10)
  const endMonth = Number.parseInt(endDate.slice(5, 7), 10)
  const endDay = Number.parseInt(endDate.slice(8, 10), 10)

  if (endYear === parsedNext.year && endMonth === parsedNext.month) {
    const clamped = Math.min(safeDueDay, endDay)
    return `${parsedNext.year}-${pad2(parsedNext.month)}-${pad2(clamped)}`
  }

  return endDate
}

/**
 * Maps a credit card bank billing period ("YYYY-MM") and payment `dueDay`
 * to the budget period containing its actual calendar due date.
 */
export function resolveCreditCardBudgetPeriod(
  billingPeriod: Period,
  dueDay: number,
  config?: BudgetPeriodConfig | null,
): Period {
  const parsed = parsePeriod(billingPeriod)
  if (!parsed) return billingPeriod

  const clampedDay = Math.min(Math.max(1, Math.floor(dueDay)), getDaysInMonth(parsed.year, parsed.month))
  const billDueDate: ISODate = `${parsed.year}-${pad2(parsed.month)}-${pad2(clampedDay)}`
  return resolvePeriodForDate(billDueDate, config)
}

/**
 * Formats a compact Spanish label for a period date range, e.g. "10 dic – 9 ene"
 * or "10 dic 2026 – 9 ene 2027" when `includeYear` is true.
 */
export function formatPeriodRangeLabel(
  period: Period,
  config?: BudgetPeriodConfig | null,
  options?: { includeYear?: boolean },
): string {
  const { startDate, endDate } = getPeriodDateRange(period, config)
  const sYear = startDate.slice(0, 4)
  const sMonth = Number.parseInt(startDate.slice(5, 7), 10)
  const sDay = Number.parseInt(startDate.slice(8, 10), 10)

  const eYear = endDate.slice(0, 4)
  const eMonth = Number.parseInt(endDate.slice(5, 7), 10)
  const eDay = Number.parseInt(endDate.slice(8, 10), 10)

  const sMonthLabel = MONTH_SHORT_ES[sMonth - 1] ?? startDate.slice(5, 7)
  const eMonthLabel = MONTH_SHORT_ES[eMonth - 1] ?? endDate.slice(5, 7)

  if (options?.includeYear) {
    return `${sDay} ${sMonthLabel} ${sYear} – ${eDay} ${eMonthLabel} ${eYear}`
  }
  return `${sDay} ${sMonthLabel} – ${eDay} ${eMonthLabel}`
}
