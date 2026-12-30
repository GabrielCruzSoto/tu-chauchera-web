/**
 * Zustand Slice for Patrimony management: Accounts, Savings Goals, and Patrimonial Transfers.
 */
import { create } from 'zustand'
import type {
  AccountsStore,
  FinancialAccount,
  FinancialAccountType,
  GoalStatus,
  ISODate,
  Money,
  PatrimonialTransfer,
  PatrimonialTransferType,
  Period,
  SavingsGoal,
  UUID,
} from '@/shared/types/domain'
import { toMoney } from '@/shared/types/money'
import { getLocalISODate } from '@/shared/utils/date'
import { useSyncStore } from '@/features/sync/store/syncSlice'
import { computeAccountBalances } from '../domain/patrimonyEngine'

export interface CreateFinancialAccountDTO {
  name: string
  institution?: string | undefined
  type: FinancialAccountType
  initialBalanceCents: Money
  reconciledAt?: ISODate | undefined
  currency?: 'CLP' | 'USD' | 'UF' | undefined
  notes?: string | undefined
}

export interface CreateSavingsGoalDTO {
  name: string
  targetAmountCents: Money
  currentAmountCents?: Money | undefined
  linkedAccountId?: UUID | undefined
  targetDate?: ISODate | undefined
  status?: GoalStatus | undefined
}

export interface CreatePatrimonialTransferDTO {
  fromAccountId?: UUID | undefined
  toAccountId?: UUID | undefined
  goalId?: UUID | undefined
  amountCents: Money
  transferDate: ISODate
  period?: Period | undefined
  type: PatrimonialTransferType
  description: string
}

export interface AccountsState {
  accounts: Record<UUID, FinancialAccount>
  goals: Record<UUID, SavingsGoal>
  transfers: Record<UUID, PatrimonialTransfer>
  isLoaded: boolean

  setAccountsData: (data: AccountsStore) => void
  resetAccounts: () => void

  addAccount: (dto: CreateFinancialAccountDTO) => FinancialAccount
  updateAccount: (id: UUID, updates: Partial<FinancialAccount>) => void
  deleteAccount: (id: UUID) => void
  reconcileAccountBalance: (id: UUID, actualBalanceCents: Money, reconciledAt?: ISODate) => void

  addGoal: (dto: CreateSavingsGoalDTO) => SavingsGoal
  updateGoal: (id: UUID, updates: Partial<SavingsGoal>) => void
  deleteGoal: (id: UUID) => void

  addTransfer: (dto: CreatePatrimonialTransferDTO) => PatrimonialTransfer
  deleteTransfer: (id: UUID) => void
}

function applyGoalDelta(
  goal: SavingsGoal,
  transferType: PatrimonialTransferType,
  amountCents: number,
  sign: 1 | -1,
  now: ISODate,
): SavingsGoal {
  const isWithdrawal = transferType === 'WITHDRAWAL'
  const delta = isWithdrawal ? -amountCents * sign : amountCents * sign
  const nextCurrent = Math.max(0, goal.currentAmountCents + delta)
  const nextStatus: GoalStatus =
    nextCurrent >= goal.targetAmountCents && goal.targetAmountCents > 0
      ? 'COMPLETED'
      : goal.status === 'COMPLETED'
        ? 'ACTIVE'
        : goal.status
  return {
    ...goal,
    currentAmountCents: toMoney(nextCurrent),
    status: nextStatus,
    updatedAt: now,
  }
}

export const useAccountsStore = create<AccountsState>((set, get) => ({
  accounts: {},
  goals: {},
  transfers: {},
  isLoaded: false,

  setAccountsData: data => {
    set({
      accounts: data.accounts ?? {},
      goals: data.goals ?? {},
      transfers: data.transfers ?? {},
      isLoaded: true,
    })
  },

  resetAccounts: () => {
    set({
      accounts: {},
      goals: {},
      transfers: {},
      isLoaded: false,
    })
  },

  addAccount: dto => {
    const id = crypto.randomUUID()
    const now = getLocalISODate()
    const trimmedInstitution = dto.institution?.trim()
    const trimmedNotes = dto.notes?.trim()
    const account: FinancialAccount = {
      id,
      name: dto.name.trim(),
      ...(trimmedInstitution ? { institution: trimmedInstitution } : {}),
      type: dto.type,
      initialBalanceCents: toMoney(Math.max(0, dto.initialBalanceCents)),
      reconciledAt: dto.reconciledAt ?? now,
      currency: dto.currency ?? 'CLP',
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      createdAt: now,
      updatedAt: now,
    }
    set(state => ({ accounts: { ...state.accounts, [id]: account } }))
    useSyncStore.getState().queueSyncDomain('accounts')
    return account
  },

  updateAccount: (id, updates) => {
    if (!get().accounts[id]) return
    const now = getLocalISODate()
    set(state => {
      const existing = state.accounts[id]
      if (!existing) return state
      return {
        accounts: {
          ...state.accounts,
          [id]: { ...existing, ...updates, updatedAt: now },
        },
      }
    })
    useSyncStore.getState().queueSyncDomain('accounts')
  },

  deleteAccount: id => {
    if (!get().accounts[id]) return
    set(state => {
      const next = { ...state.accounts }
      delete next[id]
      return { accounts: next }
    })
    useSyncStore.getState().queueSyncDomain('accounts')
  },

  reconcileAccountBalance: (id, actualBalanceCents, reconciledAt = getLocalISODate()) => {
    const account = get().accounts[id]
    if (!account) return

    const { balancesByAccountId } = computeAccountBalances(get().accounts, get().transfers)
    const currentComputed = balancesByAccountId[id] ?? account.initialBalanceCents
    const delta = actualBalanceCents - currentComputed
    const nextInitial = Math.max(0, account.initialBalanceCents + delta)

    set(state => ({
      accounts: {
        ...state.accounts,
        [id]: {
          ...account,
          initialBalanceCents: toMoney(nextInitial),
          reconciledAt,
          updatedAt: reconciledAt,
        },
      },
    }))
    useSyncStore.getState().queueSyncDomain('accounts')
  },

  addGoal: dto => {
    const id = crypto.randomUUID()
    const now = getLocalISODate()
    const currentAmount = toMoney(Math.max(0, dto.currentAmountCents ?? 0))
    const targetAmount = toMoney(Math.max(0, dto.targetAmountCents))
    const initialStatus: GoalStatus =
      dto.status ?? (currentAmount >= targetAmount && targetAmount > 0 ? 'COMPLETED' : 'ACTIVE')
    const goal: SavingsGoal = {
      id,
      name: dto.name.trim(),
      targetAmountCents: targetAmount,
      currentAmountCents: currentAmount,
      linkedAccountId: dto.linkedAccountId,
      targetDate: dto.targetDate,
      status: initialStatus,
      createdAt: now,
      updatedAt: now,
    }
    set(state => ({ goals: { ...state.goals, [id]: goal } }))
    useSyncStore.getState().queueSyncDomain('accounts')
    return goal
  },

  updateGoal: (id, updates) => {
    if (!get().goals[id]) return
    const now = getLocalISODate()
    set(state => {
      const existing = state.goals[id]
      if (!existing) return state
      return {
        goals: {
          ...state.goals,
          [id]: { ...existing, ...updates, updatedAt: now },
        },
      }
    })
    useSyncStore.getState().queueSyncDomain('accounts')
  },

  deleteGoal: id => {
    if (!get().goals[id]) return
    set(state => {
      const next = { ...state.goals }
      delete next[id]
      return { goals: next }
    })
    useSyncStore.getState().queueSyncDomain('accounts')
  },

  addTransfer: dto => {
    const id = crypto.randomUUID()
    const now = getLocalISODate()
    const transfer: PatrimonialTransfer = {
      id,
      fromAccountId: dto.fromAccountId,
      toAccountId: dto.toAccountId,
      goalId: dto.goalId,
      amountCents: toMoney(Math.max(0, dto.amountCents)),
      transferDate: dto.transferDate,
      period: dto.period ?? dto.transferDate.slice(0, 7),
      type: dto.type,
      description: dto.description.trim(),
      createdAt: now,
    }

    set(state => {
      const nextGoals = { ...state.goals }
      if (transfer.goalId && nextGoals[transfer.goalId]) {
        nextGoals[transfer.goalId] = applyGoalDelta(
          nextGoals[transfer.goalId]!,
          transfer.type,
          transfer.amountCents,
          1,
          now,
        )
      }
      return {
        transfers: { ...state.transfers, [id]: transfer },
        goals: nextGoals,
      }
    })

    useSyncStore.getState().queueSyncDomain('accounts')
    return transfer
  },

  deleteTransfer: id => {
    const existing = get().transfers[id]
    if (!existing) return
    const now = getLocalISODate()
    set(state => {
      const nextTransfers = { ...state.transfers }
      delete nextTransfers[id]
      const nextGoals = { ...state.goals }
      if (existing.goalId && nextGoals[existing.goalId]) {
        nextGoals[existing.goalId] = applyGoalDelta(
          nextGoals[existing.goalId]!,
          existing.type,
          existing.amountCents,
          -1,
          now,
        )
      }
      return { transfers: nextTransfers, goals: nextGoals }
    })
    useSyncStore.getState().queueSyncDomain('accounts')
  },
}))
