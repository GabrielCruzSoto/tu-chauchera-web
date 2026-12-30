import React, { useState } from 'react'
import { useCreditCardStore } from '../store/creditCardSlice'
import { CreditCardAccountModal } from './CreditCardAccountModal'
import { CreditCardPurchaseModal } from './CreditCardPurchaseModal'
import { CreditCardPurchasesModal } from './CreditCardPurchasesModal'
import { StatementImportModal } from './StatementImportModal'
import { ThirdPartyReceivablesView } from './ThirdPartyReceivablesView'
import { formatCLP, toMoney } from '@/shared/types/money'
import { computeCreditCardDebtSummary } from '../utils/creditCardDebt'
import type { CreditCardAccount } from '@/shared/types/domain'

export const CreditCardsDashboard: React.FC = () => {
  const accounts = useCreditCardStore(s => s.accounts)
  const purchases = useCreditCardStore(s => s.purchases)
  const deleteAccount = useCreditCardStore(s => s.deleteAccount)

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState<CreditCardAccount | null>(null)
  const [isPurchaseModalOpen, setIsPurchaseModalOpen] = useState(false)
  const [isImportModalOpen, setIsImportModalOpen] = useState(false)
  const [selectedPurchasesAccount, setSelectedPurchasesAccount] =
    useState<CreditCardAccount | null>(null)
  const [isPurchasesModalOpen, setIsPurchasesModalOpen] = useState(false)
  const [activeTab, setActiveTab] = useState<'CARDS' | 'THIRD_PARTY'>('CARDS')

  const accountList = Object.values(accounts)
  const purchaseList = Object.values(purchases)

  return (
    <div className="space-y-6">
      {/* Header with Navigation and Action buttons */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-900/60 p-5 rounded-2xl border border-slate-800">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            💳 Tarjetas de Crédito y Cobranzas
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Administra tus cuentas, plásticos adicionales y conciliación de compras prestadas.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 rounded-xl text-xs font-semibold border border-emerald-500/40 transition-all cursor-pointer"
          >
            📄 Importar Cartola
          </button>
          <button
            type="button"
            onClick={() => setIsAccountModalOpen(true)}
            className="min-h-[44px] sm:min-h-[38px] px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold border border-slate-700 transition-all cursor-pointer"
          >
            + Nueva Tarjeta
          </button>
          <button
            type="button"
            onClick={() => setIsPurchaseModalOpen(true)}
            className="min-h-[44px] sm:min-h-[38px] px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-indigo-600/30 transition-all cursor-pointer"
          >
            + Cargar Compra
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Secciones de tarjetas de crédito"
        className="flex flex-wrap gap-2 border-b border-slate-800 pb-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'CARDS'}
          onClick={() => setActiveTab('CARDS')}
          className={`min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'CARDS'
              ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          💳 Mis Tarjetas y Plásticos ({accountList.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'THIRD_PARTY'}
          onClick={() => setActiveTab('THIRD_PARTY')}
          className={`min-h-[44px] sm:min-h-[38px] px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'THIRD_PARTY'
              ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          👥 Compras de Terceros
        </button>
      </div>

      {activeTab === 'THIRD_PARTY' ? (
        <ThirdPartyReceivablesView />
      ) : (
        <>
          {accountList.length === 0 ? (
            <div className="bg-slate-800/40 border border-slate-700/60 rounded-2xl p-8 text-center text-slate-400">
              <p className="text-base font-medium text-slate-300">
                No tienes tarjetas de crédito configuradas.
              </p>
              <p className="text-xs mt-1">
                Haz clic en "+ Nueva Tarjeta" para registrar tu primer plástico titular y
                adicionales.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {accountList.map(acc => {
                const debt = computeCreditCardDebtSummary(acc, purchaseList)
                const isLimitExceeded = debt.isAnyOverLimit

                return (
                  <div
                    key={acc.id}
                    className={`bg-slate-900 border rounded-2xl p-5 shadow-xl space-y-4 transition-all ${
                      isLimitExceeded
                        ? 'border-rose-500/80 ring-1 ring-rose-500/50 shadow-rose-950/20'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-indigo-400 font-bold uppercase">
                            {acc.institution}
                          </span>
                          {isLimitExceeded && (
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              ⚠️ Cupo Excedido
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-white">{acc.accountName}</h3>
                      </div>
                      <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-1 rounded-full border border-slate-700">
                        Cierre día {acc.closingDay}
                      </span>
                    </div>

                    <div className="bg-slate-800/60 p-3 rounded-xl space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">
                          {debt.hasInternationalLimit ? 'Cupo Nacional (CLP):' : 'Límite Total:'}
                        </span>
                        <span className="text-white font-medium">
                          {formatCLP(acc.creditLimitCents)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-400">Deuda Viva (CLP):</span>
                        <span
                          className={`font-medium ${
                            debt.isNationalOverLimit ? 'text-rose-400 font-bold' : 'text-amber-300'
                          }`}
                        >
                          {formatCLP(toMoney(debt.nationalActiveDebtCents))}
                          {acc.creditLimitCents > 0 && (
                            <span className="text-[10px] ml-1.5 opacity-80">
                              ({debt.nationalUtilizationPct}%)
                            </span>
                          )}
                        </span>
                      </div>
                      {acc.creditLimitCents > 0 && (
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Disponible (CLP):</span>
                          <span className="text-emerald-400 font-medium">
                            {formatCLP(toMoney(debt.nationalAvailableCents))}
                          </span>
                        </div>
                      )}
                      {debt.isNationalOverLimit && (
                        <div className="flex justify-between text-xs text-rose-400 font-semibold pt-1 border-t border-rose-900/40">
                          <span>Límite Excedido por:</span>
                          <span>+{formatCLP(toMoney(debt.nationalExcessCents))}</span>
                        </div>
                      )}

                      {debt.hasInternationalLimit && (
                        <div className="pt-2 mt-2 border-t border-slate-700/60 space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-sky-300 font-medium">
                              Cupo Internacional (USD):
                            </span>
                            <span className="text-white font-medium">
                              US$ {debt.internationalLimitUSD.toLocaleString('es-CL')}
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Deuda Viva (USD):</span>
                            <span
                              className={`font-medium ${
                                debt.isInternationalOverLimit
                                  ? 'text-rose-400 font-bold'
                                  : 'text-sky-300'
                              }`}
                            >
                              US$ {debt.internationalActiveDebtUSD.toLocaleString('es-CL')}
                              <span className="text-[10px] ml-1.5 opacity-80">
                                ({debt.internationalUtilizationPct}%)
                              </span>
                            </span>
                          </div>
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-400">Disponible (USD):</span>
                            <span className="text-emerald-400 font-medium">
                              US$ {debt.internationalAvailableUSD.toLocaleString('es-CL')}
                            </span>
                          </div>
                          {debt.isInternationalOverLimit && (
                            <div className="flex justify-between text-xs text-rose-400 font-semibold pt-1 border-t border-rose-900/40">
                              <span>Límite USD Excedido por:</span>
                              <span>+US$ {debt.internationalExcessUSD.toLocaleString('es-CL')}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex justify-between text-xs pt-1">
                        <span className="text-slate-400">Vence:</span>
                        <span className="text-white font-medium">Día {acc.dueDay} de cada mes</span>
                      </div>
                    </div>

                    {/* Plastics list */}
                    <div className="space-y-2">
                      <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                        Plásticos Habilitados ({acc.plastics.length}):
                      </div>
                      <div className="space-y-1.5">
                        {acc.plastics.map(plastic => (
                          <div
                            key={plastic.id}
                            className="flex justify-between items-center bg-slate-800/40 px-3 py-1.5 rounded-lg border border-slate-700/40 text-xs"
                          >
                            <span className="text-slate-200">
                              {plastic.holderName} (•••• {plastic.lastFourDigits})
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded ${
                                plastic.type === 'TITULAR'
                                  ? 'bg-indigo-500/20 text-indigo-300'
                                  : 'bg-emerald-500/20 text-emerald-300'
                              }`}
                            >
                              {plastic.type}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Card Actions */}
                    <div className="pt-2 border-t border-slate-800/80 flex justify-end items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPurchasesAccount(acc)
                          setIsPurchasesModalOpen(true)
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 hover:text-indigo-200 rounded-lg text-xs font-semibold border border-indigo-500/30 transition cursor-pointer flex items-center gap-1.5"
                      >
                        🛍️ Compras
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAccount(acc)
                          setIsAccountModalOpen(true)
                        }}
                        className="min-h-[40px] sm:min-h-[34px] px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-semibold border border-slate-700 transition cursor-pointer flex items-center gap-1.5"
                      >
                        ✏️ Modificar
                      </button>
                      <button
                        type="button"
                        aria-label={`Eliminar tarjeta ${acc.accountName}`}
                        onClick={() => {
                          if (
                            window.confirm(
                              `¿Estás seguro de eliminar la tarjeta "${acc.accountName}"? Se eliminarán también sus compras asociadas.`,
                            )
                          ) {
                            deleteAccount(acc.id)
                          }
                        }}
                        className="min-h-[40px] min-w-[40px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center px-2.5 py-1.5 bg-rose-950/40 hover:bg-rose-900/60 text-rose-400 hover:text-rose-300 rounded-lg text-xs font-semibold border border-rose-800/50 transition cursor-pointer"
                        title="Eliminar tarjeta"
                      >
                        <span aria-hidden="true">🗑️</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Modals */}
      {isPurchasesModalOpen && selectedPurchasesAccount && (
        <CreditCardPurchasesModal
          isOpen={isPurchasesModalOpen}
          account={selectedPurchasesAccount}
          purchases={purchaseList}
          onClose={() => {
            setIsPurchasesModalOpen(false)
            setSelectedPurchasesAccount(null)
          }}
        />
      )}
      <StatementImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />
      <CreditCardAccountModal
        isOpen={isAccountModalOpen}
        editingAccount={editingAccount}
        onClose={() => {
          setIsAccountModalOpen(false)
          setEditingAccount(null)
        }}
      />
      <CreditCardPurchaseModal
        isOpen={isPurchaseModalOpen}
        onClose={() => setIsPurchaseModalOpen(false)}
      />
    </div>
  )
}
