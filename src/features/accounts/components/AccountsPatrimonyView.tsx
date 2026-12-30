import React, { useMemo, useState } from 'react'
import { useAccountsStore } from '../store/accountsSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { useCreditCardStore } from '@/features/credit-cards/store/creditCardSlice'
import { computeNetWorth } from '../domain/patrimonyEngine'
import { formatCLP, toMoney } from '@/shared/types/money'
import { getLocalISODate } from '@/shared/utils/date'
import type { FinancialAccountType, PatrimonialTransferType } from '@/shared/types/domain'

const ACCOUNT_TYPE_LABELS: Record<FinancialAccountType, string> = {
  BANK_CHECKING: 'Cuenta Corriente / Vista',
  CASH: 'Efectivo',
  SAVINGS: 'Ahorro',
  INVESTMENT: 'Inversión',
}

const TRANSFER_TYPE_LABELS: Record<PatrimonialTransferType, string> = {
  SAVINGS_CONTRIBUTION: 'Aporte a Ahorro',
  INVESTMENT_CONTRIBUTION: 'Aporte a Inversión',
  WITHDRAWAL: 'Retiro a Caja',
  INTERNAL_TRANSFER: 'Transferencia Interna',
  BALANCE_ADJUSTMENT: 'Ajuste de Saldo',
}

type PatrimonyTab = 'ACCOUNTS' | 'GOALS' | 'TRANSFERS'

export const AccountsPatrimonyView: React.FC = () => {
  const {
    accounts,
    goals,
    transfers,
    addAccount,
    deleteAccount,
    reconcileAccountBalance,
    addGoal,
    deleteGoal,
    addTransfer,
    deleteTransfer,
  } = useAccountsStore()
  const { obligations, installments } = useObligationsStore()
  const { accounts: creditCardAccounts, purchases: creditCardPurchases } = useCreditCardStore()

  const [activeTab, setActiveTab] = useState<PatrimonyTab>('ACCOUNTS')

  // Account form state
  const [accName, setAccName] = useState('')
  const [accInstitution, setAccInstitution] = useState('')
  const [accType, setAccType] = useState<FinancialAccountType>('BANK_CHECKING')
  const [accBalance, setAccBalance] = useState('')

  // Reconciliation inline state
  const [reconcilingAccountId, setReconcilingAccountId] = useState<string | null>(null)
  const [reconcileValue, setReconcileValue] = useState('')

  // Goal form state
  const [goalName, setGoalName] = useState('')
  const [goalTarget, setGoalTarget] = useState('')
  const [goalDate, setGoalDate] = useState('')
  const [goalAccountId, setGoalAccountId] = useState('')

  // Transfer form state
  const [trType, setTrType] = useState<PatrimonialTransferType>('SAVINGS_CONTRIBUTION')
  const [trFromId, setTrFromId] = useState('')
  const [trToId, setTrToId] = useState('')
  const [trGoalId, setTrGoalId] = useState('')
  const [trAmount, setTrAmount] = useState('')
  const [trDate, setTrDate] = useState(getLocalISODate())
  const [trDescription, setTrDescription] = useState('')

  const netWorth = useMemo(
    () =>
      computeNetWorth({
        accounts,
        transfers,
        obligations,
        installments,
        creditCardAccounts,
        creditCardPurchases,
      }),
    [accounts, transfers, obligations, installments, creditCardAccounts, creditCardPurchases],
  )

  const accountList = Object.values(accounts).filter(a => !a.isArchived)
  const goalList = Object.values(goals)
  const transferList = Object.values(transfers).sort((a, b) =>
    b.transferDate.localeCompare(a.transferDate),
  )

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault()
    if (!accName.trim()) return
    const balanceNum = Number(accBalance || 0)
    addAccount({
      name: accName,
      institution: accInstitution || undefined,
      type: accType,
      initialBalanceCents: toMoney(Number.isFinite(balanceNum) ? Math.max(0, balanceNum) : 0),
    })
    setAccName('')
    setAccInstitution('')
    setAccType('BANK_CHECKING')
    setAccBalance('')
  }

  const handleConfirmReconcile = (accountId: string) => {
    const val = Number(reconcileValue)
    if (!Number.isFinite(val) || val < 0) return
    reconcileAccountBalance(accountId, toMoney(val))
    setReconcilingAccountId(null)
    setReconcileValue('')
  }

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault()
    const target = Number(goalTarget)
    if (!goalName.trim() || !Number.isFinite(target) || target <= 0) return
    addGoal({
      name: goalName,
      targetAmountCents: toMoney(target),
      targetDate: goalDate || undefined,
      linkedAccountId: goalAccountId || undefined,
    })
    setGoalName('')
    setGoalTarget('')
    setGoalDate('')
    setGoalAccountId('')
  }

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault()
    const amount = Number(trAmount)
    if (!Number.isFinite(amount) || amount <= 0 || !trDescription.trim()) return
    addTransfer({
      type: trType,
      fromAccountId: trFromId || undefined,
      toAccountId: trToId || undefined,
      goalId: trGoalId || undefined,
      amountCents: toMoney(amount),
      transferDate: trDate,
      description: trDescription,
    })
    setTrAmount('')
    setTrDescription('')
    setTrGoalId('')
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-slate-900/60 p-5 rounded-2xl border border-slate-800">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2">
          🏛️ Patrimonio, Activos y Metas
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Controla tus cuentas líquidas, ahorros e inversiones. Ahorrar o invertir es una
          transferencia patrimonial (reduce caja líquida y aumenta activos), no un gasto consumido.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Patrimonio Neto
          </div>
          <div
            data-testid="net-worth-value"
            className={`text-xl sm:text-2xl font-bold font-mono mt-2 ${
              netWorth.netWorthCents >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatCLP(toMoney(netWorth.netWorthCents))}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Activos − Pasivos personales</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-sky-300">
            Caja Líquida
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-sky-300 mt-2">
            {formatCLP(toMoney(netWorth.totalLiquidAssetsCents))}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Cuentas corrientes, vista y efectivo</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
            Ahorro e Inversión
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-indigo-300 mt-2">
            {formatCLP(toMoney(netWorth.totalSavingsAndInvestmentsCents))}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">DAP, fondos, APV y acciones</div>
        </div>

        <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
          <div className="text-xs font-semibold uppercase tracking-wider text-rose-300">
            Pasivos Totales
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono text-rose-300 mt-2">
            {formatCLP(toMoney(netWorth.totalLiabilitiesCents))}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">Deudas pendientes y tarjetas CLP</div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div
        role="tablist"
        aria-label="Secciones de patrimonio"
        className="flex flex-wrap gap-2 border-b border-slate-800 pb-2"
      >
        {(
          [
            { id: 'ACCOUNTS', label: `Cuentas y Activos (${accountList.length})` },
            { id: 'GOALS', label: `Metas de Ahorro (${goalList.length})` },
            { id: 'TRANSFERS', label: `Transferencias (${transferList.length})` },
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
              activeTab === tab.id
                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ACCOUNTS TAB */}
      {activeTab === 'ACCOUNTS' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateAccount}
            className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label htmlFor="acc-name" className="block text-xs text-slate-300 mb-1">
                Nombre cuenta
              </label>
              <input
                id="acc-name"
                type="text"
                required
                value={accName}
                onChange={e => setAccName(e.target.value)}
                placeholder="Ej. Cuenta Corriente"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="acc-institution" className="block text-xs text-slate-300 mb-1">
                Institución (opcional)
              </label>
              <input
                id="acc-institution"
                type="text"
                value={accInstitution}
                onChange={e => setAccInstitution(e.target.value)}
                placeholder="Ej. Banco Estado"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="acc-type" className="block text-xs text-slate-300 mb-1">
                Tipo
              </label>
              <select
                id="acc-type"
                value={accType}
                onChange={e => setAccType(e.target.value as FinancialAccountType)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="BANK_CHECKING">Cuenta Corriente / Vista</option>
                <option value="CASH">Efectivo</option>
                <option value="SAVINGS">Ahorro</option>
                <option value="INVESTMENT">Inversión</option>
              </select>
            </div>
            <div>
              <label htmlFor="acc-balance" className="block text-xs text-slate-300 mb-1">
                Saldo inicial (CLP)
              </label>
              <input
                id="acc-balance"
                type="number"
                min="0"
                value={accBalance}
                onChange={e => setAccBalance(e.target.value)}
                placeholder="0"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              + Agregar Cuenta
            </button>
          </form>

          {accountList.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-400 text-sm">
              No tienes cuentas registradas aún. Agrega tu primera cuenta líquida o de ahorro.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {accountList.map(acc => {
                const currentBalance = netWorth.balancesByAccountId[acc.id] ?? acc.initialBalanceCents
                const isReconciling = reconcilingAccountId === acc.id
                return (
                  <div
                    key={acc.id}
                    className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-indigo-300">
                          {ACCOUNT_TYPE_LABELS[acc.type]}
                        </span>
                        <h3 className="text-base font-bold text-white">{acc.name}</h3>
                        {acc.institution && (
                          <p className="text-xs text-slate-400">{acc.institution}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Eliminar cuenta ${acc.name}`}
                        onClick={() => deleteAccount(acc.id)}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="bg-slate-950/60 p-3 rounded-xl flex justify-between items-center">
                      <span className="text-xs text-slate-400">Saldo actual:</span>
                      <span className="font-mono font-bold text-white">
                        {formatCLP(toMoney(currentBalance))}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Conciliado: {acc.reconciledAt}</span>
                      {!isReconciling && (
                        <button
                          type="button"
                          onClick={() => {
                            setReconcilingAccountId(acc.id)
                            setReconcileValue(String(currentBalance))
                          }}
                          className="text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer"
                        >
                          Conciliar saldo
                        </button>
                      )}
                    </div>

                    {isReconciling && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="number"
                          min="0"
                          aria-label={`Nuevo saldo real para ${acc.name}`}
                          value={reconcileValue}
                          onChange={e => setReconcileValue(e.target.value)}
                          className="flex-1 min-h-[36px] px-2.5 py-1 bg-slate-950 border border-slate-700 rounded-lg text-xs text-white font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleConfirmReconcile(acc.id)}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Guardar
                        </button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* GOALS TAB */}
      {activeTab === 'GOALS' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateGoal}
            className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label htmlFor="goal-name" className="block text-xs text-slate-300 mb-1">
                Nombre meta
              </label>
              <input
                id="goal-name"
                type="text"
                required
                value={goalName}
                onChange={e => setGoalName(e.target.value)}
                placeholder="Ej. Fondo de Emergencia"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="goal-target" className="block text-xs text-slate-300 mb-1">
                Objetivo (CLP)
              </label>
              <input
                id="goal-target"
                type="number"
                min="1"
                required
                value={goalTarget}
                onChange={e => setGoalTarget(e.target.value)}
                placeholder="3000000"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="goal-date" className="block text-xs text-slate-300 mb-1">
                Fecha meta (opcional)
              </label>
              <input
                id="goal-date"
                type="date"
                value={goalDate}
                onChange={e => setGoalDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="goal-account" className="block text-xs text-slate-300 mb-1">
                Cuenta vinculada
              </label>
              <select
                id="goal-account"
                value={goalAccountId}
                onChange={e => setGoalAccountId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white cursor-pointer"
              >
                <option value="">Ninguna</option>
                {accountList.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              + Crear Meta
            </button>
          </form>

          {goalList.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-400 text-sm">
              No tienes metas de ahorro definidas.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {goalList.map(goal => {
                const pct =
                  goal.targetAmountCents > 0
                    ? Math.min(100, Math.round((goal.currentAmountCents / goal.targetAmountCents) * 100))
                    : 0
                return (
                  <div
                    key={goal.id}
                    className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <h3 className="text-base font-bold text-white">{goal.name}</h3>
                        <span className="text-xs text-emerald-300 font-semibold">{pct}% completado</span>
                      </div>
                      <button
                        type="button"
                        aria-label={`Eliminar meta ${goal.name}`}
                        onClick={() => deleteGoal(goal.id)}
                        className="min-h-[36px] min-w-[36px] px-2 rounded-lg bg-rose-950/40 hover:bg-rose-900/60 text-rose-300 text-xs cursor-pointer"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-xs text-slate-300 font-mono">
                      <span>{formatCLP(goal.currentAmountCents)}</span>
                      <span>Meta: {formatCLP(goal.targetAmountCents)}</span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TRANSFERS TAB */}
      {activeTab === 'TRANSFERS' && (
        <div className="space-y-5">
          <form
            onSubmit={handleCreateTransfer}
            className="bg-slate-900/60 border border-slate-800 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end"
          >
            <div>
              <label htmlFor="tr-type" className="block text-xs text-slate-300 mb-1">
                Tipo de movimiento
              </label>
              <select
                id="tr-type"
                value={trType}
                onChange={e => setTrType(e.target.value as PatrimonialTransferType)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white cursor-pointer"
              >
                <option value="SAVINGS_CONTRIBUTION">Aporte a Ahorro</option>
                <option value="INVESTMENT_CONTRIBUTION">Aporte a Inversión</option>
                <option value="WITHDRAWAL">Retiro a Caja</option>
                <option value="INTERNAL_TRANSFER">Transferencia Interna</option>
                <option value="BALANCE_ADJUSTMENT">Ajuste de Saldo</option>
              </select>
            </div>
            <div>
              <label htmlFor="tr-from" className="block text-xs text-slate-300 mb-1">
                Cuenta origen
              </label>
              <select
                id="tr-from"
                value={trFromId}
                onChange={e => setTrFromId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white cursor-pointer"
              >
                <option value="">Sin especificar</option>
                {accountList.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-to" className="block text-xs text-slate-300 mb-1">
                Cuenta destino
              </label>
              <select
                id="tr-to"
                value={trToId}
                onChange={e => setTrToId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white cursor-pointer"
              >
                <option value="">Sin especificar</option>
                {accountList.map(acc => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="tr-amount" className="block text-xs text-slate-300 mb-1">
                Monto (CLP)
              </label>
              <input
                id="tr-amount"
                type="number"
                min="1"
                required
                value={trAmount}
                onChange={e => setTrAmount(e.target.value)}
                placeholder="200000"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="tr-date" className="block text-xs text-slate-300 mb-1">
                Fecha
              </label>
              <input
                id="tr-date"
                type="date"
                required
                value={trDate}
                onChange={e => setTrDate(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white font-mono"
              />
            </div>
            <div>
              <label htmlFor="tr-goal" className="block text-xs text-slate-300 mb-1">
                Meta vinculada (opcional)
              </label>
              <select
                id="tr-goal"
                value={trGoalId}
                onChange={e => setTrGoalId(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white cursor-pointer"
              >
                <option value="">Ninguna</option>
                {goalList.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="tr-description" className="block text-xs text-slate-300 mb-1">
                Descripción
              </label>
              <input
                id="tr-description"
                type="text"
                required
                value={trDescription}
                onChange={e => setTrDescription(e.target.value)}
                placeholder="Ej. Aporte mensual DAP"
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold cursor-pointer"
            >
              + Registrar Transferencia
            </button>
          </form>

          {transferList.length === 0 ? (
            <div className="p-8 text-center rounded-2xl bg-slate-900/40 border border-slate-800 text-slate-400 text-sm">
              No hay transferencias patrimoniales registradas.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-slate-800 bg-slate-900/60">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="bg-slate-950/80 text-slate-400 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Fecha</th>
                    <th className="px-4 py-3">Tipo</th>
                    <th className="px-4 py-3">Descripción</th>
                    <th className="px-4 py-3 text-right">Monto</th>
                    <th className="px-4 py-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {transferList.map(tr => (
                    <tr key={tr.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono">{tr.transferDate}</td>
                      <td className="px-4 py-3">{TRANSFER_TYPE_LABELS[tr.type]}</td>
                      <td className="px-4 py-3 text-white font-medium">{tr.description}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-indigo-300">
                        {formatCLP(tr.amountCents)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label={`Eliminar transferencia ${tr.description}`}
                          onClick={() => deleteTransfer(tr.id)}
                          className="text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          Eliminar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
