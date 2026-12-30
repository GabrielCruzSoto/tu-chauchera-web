import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useIncomeStore, getTotalIncomeForPeriod } from './incomeSlice'
import { toMoney } from '@/shared/types/money'
import { useSyncStore } from '@/features/sync/store/syncSlice'

describe('incomeSlice', () => {
  beforeEach(() => {
    useIncomeStore.setState({
      incomes: {},
      isLoaded: true,
    })
  })

  it('adds single income entry', () => {
    const store = useIncomeStore.getState()
    const inc = store.addIncome({
      description: 'Sueldo',
      amountCents: toMoney(1500000),
      type: 'FIXED',
      period: '2024-05',
    })

    const state = useIncomeStore.getState()
    expect(state.incomes[inc.id]).toBeDefined()
    expect(state.incomes[inc.id]?.amountCents).toBe(toMoney(1500000))
  })

  it('adds recurring income up to N individual records (e.g. 12 months)', () => {
    const store = useIncomeStore.getState()
    const incomes = store.addRecurringIncome(
      {
        description: 'Salario Base',
        amountCents: toMoney(2000000),
        type: 'FIXED',
        period: '2024-01',
      },
      12,
    )

    expect(incomes).toHaveLength(12)
    expect(incomes[0]?.period).toBe('2024-01')
    expect(incomes[11]?.period).toBe('2024-12')

    const state = useIncomeStore.getState()
    expect(Object.keys(state.incomes)).toHaveLength(12)

    // Calculate total income for period 2024-06
    const totalJune = getTotalIncomeForPeriod(state.incomes, '2024-06')
    expect(totalJune).toBe(2000000)
  })

  it('allows removing individual income entry without affecting others', () => {
    const store = useIncomeStore.getState()
    const incomes = store.addRecurringIncome(
      {
        description: 'Bono',
        amountCents: toMoney(500000),
        type: 'VARIABLE',
        period: '2024-01',
      },
      3,
    )

    expect(Object.keys(useIncomeStore.getState().incomes)).toHaveLength(3)

    store.removeIncome(incomes[0]!.id)
    const state = useIncomeStore.getState()
    expect(Object.keys(state.incomes)).toHaveLength(2)
    expect(state.incomes[incomes[0]!.id]).toBeUndefined()
    expect(state.incomes[incomes[1]!.id]).toBeDefined()
    expect(state.incomes[incomes[2]!.id]).toBeDefined()
  })

  it('triggers queueSyncDomain for incomes on all mutations', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useIncomeStore.getState()

    const inc = store.addIncome({
      description: 'Freelance',
      amountCents: toMoney(300000),
      type: 'VARIABLE',
      period: '2024-05',
    })
    expect(queueSpy).toHaveBeenCalledWith('incomes')

    store.updateIncome(inc.id, { description: 'Freelance Pro' })
    expect(queueSpy).toHaveBeenCalledWith('incomes')

    store.removeIncome(inc.id)
    expect(queueSpy).toHaveBeenCalledWith('incomes')
  })

  it('handles REAL and ESTIMATED income statuses and calculates breakdown', () => {
    const store = useIncomeStore.getState()

    // Default status is REAL
    const inc1 = store.addIncome({
      description: 'Sueldo Base',
      amountCents: toMoney(1000000),
      type: 'FIXED',
      period: '2024-05',
    })
    expect(inc1.status).toBe('REAL')

    // Explicit ESTIMATED
    const inc2 = store.addIncome({
      description: 'Bono Estimado',
      amountCents: toMoney(400000),
      type: 'VARIABLE',
      status: 'ESTIMATED',
      period: '2024-05',
    })
    expect(inc2.status).toBe('ESTIMATED')

    const state = useIncomeStore.getState()
    expect(getTotalIncomeForPeriod(state.incomes, '2024-05')).toBe(1400000)
    expect(getTotalIncomeForPeriod(state.incomes, '2024-05', 'REAL')).toBe(1000000)
    expect(getTotalIncomeForPeriod(state.incomes, '2024-05', 'ESTIMATED')).toBe(400000)

    const breakdown = {
      real: getTotalIncomeForPeriod(state.incomes, '2024-05', 'REAL'),
      estimated: getTotalIncomeForPeriod(state.incomes, '2024-05', 'ESTIMATED'),
      total: getTotalIncomeForPeriod(state.incomes, '2024-05'),
    }
    expect(breakdown.real).toBe(1000000)
    expect(breakdown.estimated).toBe(400000)
    expect(breakdown.total).toBe(1400000)
  })

  it('persists payRule and computes monthly receivedDate for single, recurring, and updated incomes (FIN-05)', () => {
    const store = useIncomeStore.getState()

    const single = store.addIncome({
      description: 'Sueldo Hábil',
      amountCents: toMoney(1500000),
      type: 'FIXED',
      period: '2026-02',
      payRule: { kind: 'LAST_BUSINESS_DAY' },
    })
    expect(single.payRule).toEqual({ kind: 'LAST_BUSINESS_DAY' })
    // 2026-02-28 is Saturday -> last business day is Friday 2026-02-27
    expect(single.receivedDate).toBe('2026-02-27')

    const recurring = store.addRecurringIncome(
      {
        description: 'Sueldo Día 31',
        amountCents: toMoney(1200000),
        type: 'FIXED',
        period: '2026-01',
        payRule: { kind: 'FIXED_DAY', day: 31 },
      },
      3,
    )
    expect(recurring).toHaveLength(3)
    expect(recurring[0]?.payRule).toEqual({ kind: 'FIXED_DAY', day: 31 })
    expect(recurring[0]?.receivedDate).toBe('2026-01-31')
    expect(recurring[1]?.receivedDate).toBe('2026-02-28')
    expect(recurring[2]?.receivedDate).toBe('2026-03-31')

    // Recurring without payRule but with explicit receivedDate advances months and clamps day
    const recurringExplicit = store.addRecurringIncome(
      {
        description: 'Arriendo recibido',
        amountCents: toMoney(400000),
        type: 'FIXED',
        period: '2026-01',
        receivedDate: '2026-01-31',
      },
      2,
    )
    expect(recurringExplicit[0]?.receivedDate).toBe('2026-01-31')
    expect(recurringExplicit[1]?.receivedDate).toBe('2026-02-28')

    // Updating payRule or period recomputes receivedDate when receivedDate is omitted
    store.updateIncome(single.id, { payRule: { kind: 'FIXED_DAY', day: 15 } })
    expect(useIncomeStore.getState().incomes[single.id]?.receivedDate).toBe('2026-02-15')

    store.updateIncome(single.id, { period: '2026-03' })
    expect(useIncomeStore.getState().incomes[single.id]?.receivedDate).toBe('2026-03-15')
  })
})
