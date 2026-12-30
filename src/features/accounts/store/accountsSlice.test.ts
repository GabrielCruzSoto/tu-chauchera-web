import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useAccountsStore } from './accountsSlice'
import { useSyncStore } from '@/features/sync/store/syncSlice'
import { toMoney } from '@/shared/types/money'

describe('accountsSlice (FIN-06)', () => {
  beforeEach(() => {
    useAccountsStore.getState().resetAccounts()
  })

  it('handles account CRUD, reconciliation, and sync queueing', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useAccountsStore.getState()

    const acc = store.addAccount({
      name: 'Cuenta Corriente',
      institution: 'Banco Estado',
      type: 'BANK_CHECKING',
      initialBalanceCents: toMoney(500000),
      notes: 'Principal',
    })
    expect(queueSpy).toHaveBeenCalledWith('accounts')
    expect(useAccountsStore.getState().accounts[acc.id]?.name).toBe('Cuenta Corriente')

    store.updateAccount(acc.id, { name: 'Cuenta Corriente CLP' })
    expect(useAccountsStore.getState().accounts[acc.id]?.name).toBe('Cuenta Corriente CLP')

    store.updateAccount('nonexistent', { name: 'X' })
    store.reconcileAccountBalance('nonexistent', toMoney(100))

    // Add outgoing transfer of 100k -> computed balance 400k; reconcile to 450k -> initial becomes 550k
    store.addTransfer({
      fromAccountId: acc.id,
      amountCents: toMoney(100000),
      transferDate: '2026-12-05',
      type: 'SAVINGS_CONTRIBUTION',
      description: 'Ahorro',
    })
    store.reconcileAccountBalance(acc.id, toMoney(450000), '2026-12-10')
    expect(useAccountsStore.getState().accounts[acc.id]?.initialBalanceCents).toBe(550000)
    expect(useAccountsStore.getState().accounts[acc.id]?.reconciledAt).toBe('2026-12-10')

    store.deleteAccount('nonexistent')
    store.deleteAccount(acc.id)
    expect(useAccountsStore.getState().accounts[acc.id]).toBeUndefined()
    queueSpy.mockRestore()
  })

  it('handles goals and transfers with automatic goal completion and revert on delete', () => {
    const store = useAccountsStore.getState()

    const goal = store.addGoal({
      name: 'Fondo Emergencia',
      targetAmountCents: toMoney(300000),
      currentAmountCents: toMoney(100000),
    })
    expect(goal.status).toBe('ACTIVE')

    store.updateGoal('nonexistent', { name: 'X' })
    store.updateGoal(goal.id, { name: 'Fondo Emergencia 2026' })
    expect(useAccountsStore.getState().goals[goal.id]?.name).toBe('Fondo Emergencia 2026')

    // Contribution reaches target -> COMPLETED
    const tr = store.addTransfer({
      goalId: goal.id,
      amountCents: toMoney(200000),
      transferDate: '2026-12-05',
      type: 'SAVINGS_CONTRIBUTION',
      description: 'Aporte final',
    })
    expect(useAccountsStore.getState().goals[goal.id]?.currentAmountCents).toBe(300000)
    expect(useAccountsStore.getState().goals[goal.id]?.status).toBe('COMPLETED')

    // Delete contribution -> reverts to 100k and ACTIVE
    store.deleteTransfer('nonexistent')
    store.deleteTransfer(tr.id)
    expect(useAccountsStore.getState().goals[goal.id]?.currentAmountCents).toBe(100000)
    expect(useAccountsStore.getState().goals[goal.id]?.status).toBe('ACTIVE')

    // Withdrawal clamps at 0
    store.addTransfer({
      goalId: goal.id,
      amountCents: toMoney(500000),
      transferDate: '2026-12-06',
      type: 'WITHDRAWAL',
      description: 'Retiro total',
    })
    expect(useAccountsStore.getState().goals[goal.id]?.currentAmountCents).toBe(0)

    store.deleteGoal('nonexistent')
    store.deleteGoal(goal.id)
    expect(useAccountsStore.getState().goals[goal.id]).toBeUndefined()

    // setAccountsData with partial/empty defaults
    store.setAccountsData({ accounts: {}, goals: {}, transfers: {} })
    expect(useAccountsStore.getState().isLoaded).toBe(true)

    // Account without optional institution/notes & explicit currency/reconciledAt
    const plain = store.addAccount({
      name: 'Efectivo',
      type: 'CASH',
      initialBalanceCents: toMoney(-50),
      currency: 'USD',
      reconciledAt: '2026-12-01',
    })
    expect(plain.institution).toBeUndefined()
    expect(plain.notes).toBeUndefined()
    expect(plain.initialBalanceCents).toBe(0)
    expect(plain.currency).toBe('USD')

    // Goal created already COMPLETED (current >= target) and with explicit status
    const doneGoal = store.addGoal({
      name: 'Meta lista',
      targetAmountCents: toMoney(1000),
      currentAmountCents: toMoney(1500),
    })
    expect(doneGoal.status).toBe('COMPLETED')
    const pausedGoal = store.addGoal({
      name: 'Meta pausada',
      targetAmountCents: toMoney(5000),
      status: 'PAUSED',
    })
    expect(pausedGoal.status).toBe('PAUSED')

    // Withdrawal from COMPLETED goal transitions back to ACTIVE
    const wd = store.addTransfer({
      goalId: doneGoal.id,
      amountCents: toMoney(800),
      transferDate: '2026-12-12',
      period: '2026-12',
      type: 'WITHDRAWAL',
      description: 'Retiro parcial',
    })
    expect(useAccountsStore.getState().goals[doneGoal.id]?.status).toBe('ACTIVE')
    store.deleteTransfer(wd.id)
    expect(useAccountsStore.getState().goals[doneGoal.id]?.status).toBe('COMPLETED')

    // setAccountsData gracefully defaults undefined buckets
    store.setAccountsData({} as never)
    expect(useAccountsStore.getState().accounts).toEqual({})
  })
})
