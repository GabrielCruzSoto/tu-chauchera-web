import { describe, it, expect } from 'vitest'
import { format, addDays } from 'date-fns'
import type { BudgetPeriodConfig } from '@/shared/types/settings'
import {
  DEFAULT_BUDGET_PERIOD,
  normalizeBudgetPeriod,
  isCustomBudgetPeriod,
  getNominalClosingDay,
  getStartDayFromClosingDay,
  getEffectiveStartDay,
  getPeriodDateRange,
  resolvePeriodForDate,
  getCurrentBudgetPeriod,
  resolveDueDateInPeriod,
  resolveCreditCardBudgetPeriod,
  formatPeriodRangeLabel,
} from './budgetPeriod'
import { addMonthsToPeriod } from './date'

function parseLocalISO(iso: string): Date {
  return new Date(
    parseInt(iso.slice(0, 4), 10),
    parseInt(iso.slice(5, 7), 10) - 1,
    parseInt(iso.slice(8, 10), 10),
  )
}

describe('budgetPeriod utilities', () => {
  it('defaults undefined, null, CALENDAR_MONTH and startDay 1 to standard calendar month', () => {
    expect(normalizeBudgetPeriod(undefined)).toEqual(DEFAULT_BUDGET_PERIOD)
    expect(normalizeBudgetPeriod(null)).toEqual(DEFAULT_BUDGET_PERIOD)
    expect(normalizeBudgetPeriod({ mode: 'CALENDAR_MONTH', startDay: 15 })).toEqual(
      DEFAULT_BUDGET_PERIOD,
    )
    expect(normalizeBudgetPeriod({ mode: 'CUSTOM_DAY', startDay: 1 })).toEqual(
      DEFAULT_BUDGET_PERIOD,
    )
    expect(isCustomBudgetPeriod(undefined)).toBe(false)
    expect(isCustomBudgetPeriod({ mode: 'CUSTOM_DAY', startDay: 1 })).toBe(false)
    expect(isCustomBudgetPeriod({ mode: 'CUSTOM_DAY', startDay: 10 })).toBe(true)

    expect(getPeriodDateRange('2026-12')).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    })
    expect(resolvePeriodForDate('2026-12-01')).toBe('2026-12')
    expect(resolvePeriodForDate('2026-12-31')).toBe('2026-12')
    expect(resolvePeriodForDate('2027-01-01')).toBe('2027-01')
  })

  it('implements opening day 10 / closing day 9 across year boundary (Dec 2026 salary scenario)', () => {
    const cfg: BudgetPeriodConfig = { mode: 'CUSTOM_DAY', startDay: 10 }

    expect(getPeriodDateRange('2026-12', cfg)).toEqual({
      startDate: '2026-12-10',
      endDate: '2027-01-09',
    })

    // Dates belonging to December 2026 period
    expect(resolvePeriodForDate('2026-12-10', cfg)).toBe('2026-12')
    expect(resolvePeriodForDate('2026-12-15', cfg)).toBe('2026-12')
    expect(resolvePeriodForDate('2026-12-31', cfg)).toBe('2026-12')
    expect(resolvePeriodForDate('2027-01-01', cfg)).toBe('2026-12')
    expect(resolvePeriodForDate('2027-01-05', cfg)).toBe('2026-12')
    expect(resolvePeriodForDate('2027-01-09', cfg)).toBe('2026-12')

    // Previous and next boundaries
    expect(resolvePeriodForDate('2026-12-09', cfg)).toBe('2026-11')
    expect(resolvePeriodForDate('2027-01-10', cfg)).toBe('2027-01')

    // Current budget period on Jan 5, 2027 is still December 2026
    expect(getCurrentBudgetPeriod(new Date(2027, 0, 5), cfg)).toBe('2026-12')
    expect(getCurrentBudgetPeriod(new Date(2027, 0, 10), cfg)).toBe('2027-01')
  })

  it('maintains contiguous bijection across full years including leap year 2028', () => {
    const testStartDays = [10, 25, 29, 30, 31]

    for (const startDay of testStartDays) {
      const cfg: BudgetPeriodConfig = { mode: 'CUSTOM_DAY', startDay }
      let period = '2027-01'

      for (let i = 0; i < 24; i++) {
        const range = getPeriodDateRange(period, cfg)
        const nextPeriod = addMonthsToPeriod(period, 1)
        const nextRange = getPeriodDateRange(nextPeriod, cfg)

        // End of period P + 1 day MUST equal start of period P + 1
        const dayAfterEnd = format(addDays(parseLocalISO(range.endDate), 1), 'yyyy-MM-dd')
        expect(dayAfterEnd).toBe(nextRange.startDate)

        // Every single day in [startDate, endDate] resolves back to period P
        let cursor = parseLocalISO(range.startDate)
        const end = parseLocalISO(range.endDate)
        while (cursor <= end) {
          const iso = format(cursor, 'yyyy-MM-dd')
          expect(resolvePeriodForDate(iso, cfg)).toBe(period)
          cursor = addDays(cursor, 1)
        }

        period = nextPeriod
      }
    }
  })

  it('maps nominal closing day and opening day symmetrically', () => {
    expect(getNominalClosingDay(1)).toBeNull()
    expect(getNominalClosingDay(10)).toBe(9)
    expect(getNominalClosingDay(25)).toBe(24)
    expect(getNominalClosingDay(31)).toBe(30)

    expect(getStartDayFromClosingDay(9)).toBe(10)
    expect(getStartDayFromClosingDay(24)).toBe(25)
    expect(getStartDayFromClosingDay(30)).toBe(31)
    expect(getStartDayFromClosingDay(1)).toBe(2)
  })

  it('clamps effective start day for February in non-leap and leap years', () => {
    expect(getEffectiveStartDay(2027, 2, 31)).toBe(28)
    expect(getEffectiveStartDay(2028, 2, 31)).toBe(29)
    expect(getEffectiveStartDay(2027, 2, 10)).toBe(10)
  })

  it('resolves due dates strictly inside the target period', () => {
    const cfg: BudgetPeriodConfig = { mode: 'CUSTOM_DAY', startDay: 10 }
    expect(resolveDueDateInPeriod('2026-12', 15, cfg)).toBe('2026-12-15')
    expect(resolveDueDateInPeriod('2026-12', 5, cfg)).toBe('2027-01-05')
    expect(resolveDueDateInPeriod('2026-12', 9, cfg)).toBe('2027-01-09')
    expect(resolveDueDateInPeriod('2026-12', 10, cfg)).toBe('2026-12-10')
    expect(resolveDueDateInPeriod('2026-12', 31, cfg)).toBe('2026-12-31')
    expect(resolveDueDateInPeriod('2027-02', 31, cfg)).toBe('2027-02-28')

    // Calendar month mode
    expect(resolveDueDateInPeriod('2027-02', 31, DEFAULT_BUDGET_PERIOD)).toBe('2027-02-28')
    expect(resolveDueDateInPeriod('2026-12', 5, DEFAULT_BUDGET_PERIOD)).toBe('2026-12-05')
  })

  it('maps credit card bank billing period + dueDay into budget period', () => {
    const cfg: BudgetPeriodConfig = { mode: 'CUSTOM_DAY', startDay: 10 }
    // Card due on 5th of January 2027 falls in December 2026 budget period (10 dic - 9 ene)
    expect(resolveCreditCardBudgetPeriod('2027-01', 5, cfg)).toBe('2026-12')
    // Card due on 15th of January 2027 falls in January 2027 budget period (10 ene - 9 feb)
    expect(resolveCreditCardBudgetPeriod('2027-01', 15, cfg)).toBe('2027-01')
    // Standard calendar mode keeps billing period unchanged
    expect(resolveCreditCardBudgetPeriod('2027-01', 5, DEFAULT_BUDGET_PERIOD)).toBe('2027-01')
  })

  it('formats Spanish compact period range labels with and without year', () => {
    const cfg: BudgetPeriodConfig = { mode: 'CUSTOM_DAY', startDay: 10 }
    expect(formatPeriodRangeLabel('2026-12', cfg)).toBe('10 dic – 9 ene')
    expect(formatPeriodRangeLabel('2026-12', cfg, { includeYear: true })).toBe(
      '10 dic 2026 – 9 ene 2027',
    )
    expect(formatPeriodRangeLabel('2026-12', DEFAULT_BUDGET_PERIOD)).toBe('1 dic – 31 dic')
  })

  it('handles malformed inputs and non-finite numbers gracefully', () => {
    expect(normalizeBudgetPeriod({ mode: 'CUSTOM_DAY', startDay: Number.NaN })).toEqual(
      DEFAULT_BUDGET_PERIOD,
    )
    expect(getNominalClosingDay(Number.NaN)).toBeNull()
    expect(getStartDayFromClosingDay(Number.NaN)).toBe(2)

    expect(getPeriodDateRange('bad')).toEqual({ startDate: 'bad-01', endDate: 'bad-28' })
    expect(getPeriodDateRange('2026-13')).toEqual({
      startDate: '2026-13-01',
      endDate: '2026-13-28',
    })

    expect(resolvePeriodForDate('')).toBe('')
    expect(resolvePeriodForDate('2026-05')).toBe('2026-05')
    expect(resolvePeriodForDate('2026-13-05', { mode: 'CUSTOM_DAY', startDay: 10 })).toBe(
      '2026-13',
    )

    expect(resolveDueDateInPeriod('invalid', 15)).toBe('invalid-15')
    expect(resolveCreditCardBudgetPeriod('invalid', 5)).toBe('invalid')
    expect(formatPeriodRangeLabel('2026-13')).toContain('13')
  })
})
