/**
 * Zustand Slice for Income management and Cash Flow computations.
 */
import { create } from 'zustand'
import type {
  Income,
  CreateIncomeDTO,
  IncomesStore,
  UUID,
  Period,
  IncomeStatus,
  DueRule,
  ISODate,
} from '@/shared/types/domain'
import { addMonthsToPeriod } from '@/shared/utils/date'
import { resolveDueDate } from '@/features/payments/domain/resolveDueDate'
import { useSyncStore } from '@/features/sync/store/syncSlice'

function resolveIncomeDateForPeriod(
  period: Period,
  payRule?: DueRule,
  explicitDate?: ISODate,
  monthIndex = 0,
): ISODate | undefined {
  if (payRule) {
    if (monthIndex === 0 && explicitDate) return explicitDate
    return resolveDueDate(payRule, period)
  }

  if (explicitDate) {
    if (monthIndex === 0) return explicitDate
    const dayPart = Number.parseInt(explicitDate.slice(8, 10), 10)
    const year = Number.parseInt(period.slice(0, 4), 10)
    const month = Number.parseInt(period.slice(5, 7), 10)
    if (!Number.isNaN(dayPart) && !Number.isNaN(year) && !Number.isNaN(month)) {
      const daysInMonth = new Date(year, month, 0).getDate()
      const clampedDay = Math.min(Math.max(1, dayPart), daysInMonth)
      return `${period}-${String(clampedDay).padStart(2, '0')}`
    }
    return explicitDate
  }

  return undefined
}

export interface IncomeState {
  incomes: Record<UUID, Income>
  isLoaded: boolean

  // Domain setters from Drive
  setIncomesData: (data: IncomesStore) => void

  // Actions
  addIncome: (dto: CreateIncomeDTO) => Income
  addRecurringIncome: (dto: CreateIncomeDTO, monthsCount: number) => Income[]
  updateIncome: (id: UUID, updates: Partial<Income>) => void
  removeIncome: (id: UUID) => void
  resetIncomes: () => void
}

export const useIncomeStore = create<IncomeState>(set => ({
  incomes: {},
  isLoaded: false,

  resetIncomes: () => {
    set({
      incomes: {},
      isLoaded: false,
    })
  },

  setIncomesData: data => {
    set({
      incomes: data.incomes,
      isLoaded: true,
    })
  },

  addIncome: dto => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const newIncome: Income = {
      id,
      description: dto.description,
      amountCents: dto.amountCents,
      type: dto.type,
      status: dto.status ?? 'REAL',
      period: dto.period,
      receivedDate: resolveIncomeDateForPeriod(dto.period, dto.payRule, dto.receivedDate, 0),
      categoryId: dto.categoryId,
      payRule: dto.payRule,
      createdAt: now,
    }

    set(state => ({
      incomes: {
        ...state.incomes,
        [id]: newIncome,
      },
    }))

    useSyncStore.getState().queueSyncDomain('incomes')
    return newIncome
  },

  addRecurringIncome: (dto, monthsCount = 12) => {
    const maxMonths = Math.min(Math.max(1, monthsCount), 24)
    const createdIncomes: Income[] = []
    const newIncomesMap: Record<UUID, Income> = {}
    const now = new Date().toISOString()

    for (let i = 0; i < maxMonths; i++) {
      const period = addMonthsToPeriod(dto.period, i)
      const id = crypto.randomUUID()

      const inc: Income = {
        id,
        description: `${dto.description} (${period})`,
        amountCents: dto.amountCents,
        type: dto.type,
        status: dto.status ?? 'REAL',
        period,
        receivedDate: resolveIncomeDateForPeriod(period, dto.payRule, dto.receivedDate, i),
        categoryId: dto.categoryId,
        payRule: dto.payRule,
        createdAt: now,
      }

      createdIncomes.push(inc)
      newIncomesMap[id] = inc
    }

    set(state => ({
      incomes: {
        ...state.incomes,
        ...newIncomesMap,
      },
    }))

    useSyncStore.getState().queueSyncDomain('incomes')
    return createdIncomes
  },

  updateIncome: (id, updates) => {
    set(state => {
      const existing = state.incomes[id]
      if (!existing) return state

      const nextPayRule = 'payRule' in updates ? updates.payRule : existing.payRule
      const nextPeriod = updates.period ?? existing.period
      const shouldRecomputeDate =
        ('payRule' in updates || 'period' in updates) && !('receivedDate' in updates)
      const nextReceivedDate =
        shouldRecomputeDate && nextPayRule
          ? resolveDueDate(nextPayRule, nextPeriod)
          : 'receivedDate' in updates
            ? updates.receivedDate
            : existing.receivedDate

      return {
        incomes: {
          ...state.incomes,
          [id]: {
            ...existing,
            ...updates,
            receivedDate: nextReceivedDate,
          },
        },
      }
    })

    useSyncStore.getState().queueSyncDomain('incomes')
  },

  removeIncome: id => {
    set(state => {
      const copy = { ...state.incomes }
      delete copy[id]
      return { incomes: copy }
    })

    useSyncStore.getState().queueSyncDomain('incomes')
  },
}))

/**
 * Computes the total income for a specific period ("YYYY-MM").
 * Optionally filters by status ("REAL" | "ESTIMATED"). If not specified, sums all.
 */
export function getTotalIncomeForPeriod(
  incomes: Record<UUID, Income>,
  period: Period,
  statusFilter?: IncomeStatus,
): number {
  return Object.values(incomes)
    .filter(inc => {
      if (inc.period !== period) return false
      if (!statusFilter) return true
      const itemStatus: IncomeStatus = inc.status ?? 'REAL'
      return itemStatus === statusFilter
    })
    .reduce((sum, inc) => sum + inc.amountCents, 0)
}

/**
 * Computes separate real, estimated, and combined totals for a period.
 */
export function getIncomeBreakdownForPeriod(
  incomes: Record<UUID, Income>,
  period: Period,
): { real: number; estimated: number; total: number } {
  let real = 0
  let estimated = 0

  for (const inc of Object.values(incomes)) {
    if (inc.period === period) {
      if (inc.status === 'ESTIMATED') {
        estimated += inc.amountCents
      } else {
        real += inc.amountCents
      }
    }
  }

  return {
    real,
    estimated,
    total: real + estimated,
  }
}
