import React, { useState, useEffect } from 'react'
import { useCreditCardStore } from '../store/creditCardSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { getLocalISODate } from '@/shared/utils/date'
import type { CreditCardPurchase, UUID } from '@/shared/types/domain'

interface CreditCardPurchaseModalProps {
  isOpen: boolean
  onClose: () => void
  editingPurchase?: CreditCardPurchase | null
  defaultAccountId?: UUID
}

export const CreditCardPurchaseModal: React.FC<CreditCardPurchaseModalProps> = ({
  isOpen,
  onClose,
  editingPurchase = null,
  defaultAccountId,
}) => {
  const accounts = useCreditCardStore(s => s.accounts)
  const addPurchase = useCreditCardStore(s => s.addPurchase)
  const updatePurchase = useCreditCardStore(s => s.updatePurchase)
  const categories = useObligationsStore(s => s.categories)
  const categoryList = Object.values(categories)

  const accountList = Object.values(accounts)
  const [selectedAccountId, setSelectedAccountId] = useState<UUID>(
    editingPurchase?.accountId ?? defaultAccountId ?? accountList[0]?.id ?? '',
  )
  const [selectedPlasticId, setSelectedPlasticId] = useState<UUID>(editingPurchase?.plasticId ?? '')
  const [description, setDescription] = useState(editingPurchase?.description ?? '')
  const [purchaseDate, setPurchaseDate] = useState(
    editingPurchase?.purchaseDate ?? getLocalISODate(),
  )
  const [totalAmount, setTotalAmount] = useState(
    editingPurchase ? String(editingPurchase.totalAmountCents) : '',
  )
  const [currency, setCurrency] = useState<'CLP' | 'USD'>(editingPurchase?.currency ?? 'CLP')
  const [internationalAmountUSD, setInternationalAmountUSD] = useState(
    editingPurchase?.internationalAmountUSD !== undefined
      ? String(editingPurchase.internationalAmountUSD)
      : '',
  )
  const [categoryId, setCategoryId] = useState<string>(editingPurchase?.categoryId ?? '')
  const [totalInstallments, setTotalInstallments] = useState(
    editingPurchase?.totalInstallments ?? 1,
  )
  const [firstInstallmentPeriod, setFirstInstallmentPeriod] = useState(
    editingPurchase?.firstInstallmentPeriod ?? '',
  )
  const [payerType, setPayerType] = useState<'PROPIO' | 'TERCERO'>(
    editingPurchase?.payerType ?? 'PROPIO',
  )
  const [thirdPartyName, setThirdPartyName] = useState(
    editingPurchase?.thirdPartyReceivable?.thirdPartyName ?? '',
  )

  const isEditing = Boolean(editingPurchase)

  useEffect(() => {
    if (!isOpen) return

    if (editingPurchase) {
      setSelectedAccountId(editingPurchase.accountId)
      setSelectedPlasticId(editingPurchase.plasticId)
      setDescription(editingPurchase.description)
      setPurchaseDate(editingPurchase.purchaseDate)
      setTotalAmount(String(editingPurchase.totalAmountCents))
      setCurrency(editingPurchase.currency ?? 'CLP')
      setInternationalAmountUSD(
        editingPurchase.internationalAmountUSD !== undefined
          ? String(editingPurchase.internationalAmountUSD)
          : '',
      )
      setCategoryId(editingPurchase.categoryId ?? '')
      setTotalInstallments(editingPurchase.totalInstallments)
      setFirstInstallmentPeriod(editingPurchase.firstInstallmentPeriod ?? '')
      setPayerType(editingPurchase.payerType)
      setThirdPartyName(editingPurchase.thirdPartyReceivable?.thirdPartyName ?? '')
    } else {
      setSelectedAccountId(defaultAccountId ?? accountList[0]?.id ?? '')
      setSelectedPlasticId('')
      setDescription('')
      setPurchaseDate(getLocalISODate())
      setTotalAmount('')
      setCurrency('CLP')
      setInternationalAmountUSD('')
      setCategoryId('')
      setTotalInstallments(1)
      setFirstInstallmentPeriod('')
      setPayerType('PROPIO')
      setThirdPartyName('')
    }
  }, [isOpen, editingPurchase, defaultAccountId])

  if (!isOpen) return null

  const activeAccountId =
    selectedAccountId && accounts[selectedAccountId]
      ? selectedAccountId
      : (accountList[0]?.id ?? '')

  const currentAccount = accounts[activeAccountId]
  const availablePlastics = currentAccount?.plastics ?? []

  // Ensure selected plastic matches current account
  const activePlasticId =
    selectedPlasticId && availablePlastics.some(p => p.id === selectedPlasticId)
      ? selectedPlasticId
      : (availablePlastics[0]?.id ?? '')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const isUSD = currency === 'USD'
    const numericAmount = isUSD ? Number(totalAmount || 0) : Number(totalAmount)
    const numericUSD = isUSD ? Number(internationalAmountUSD) : undefined
    if (
      !activeAccountId ||
      !activePlasticId ||
      !description ||
      (isUSD ? !internationalAmountUSD : !totalAmount)
    ) {
      return
    }

    const resolvedCategoryId = categoryId.trim() || undefined

    if (editingPurchase) {
      updatePurchase(editingPurchase.id, {
        accountId: activeAccountId,
        plasticId: activePlasticId,
        description,
        purchaseDate,
        totalAmountCents: numericAmount,
        currency,
        internationalAmountUSD: numericUSD,
        categoryId: resolvedCategoryId,
        totalInstallments: Number(totalInstallments),
        firstInstallmentPeriod: firstInstallmentPeriod.trim() || undefined,
        payerType,
        thirdPartyName: payerType === 'TERCERO' ? thirdPartyName : undefined,
      })
    } else {
      addPurchase({
        accountId: activeAccountId,
        plasticId: activePlasticId,
        description,
        purchaseDate,
        totalAmountCents: numericAmount,
        currency,
        internationalAmountUSD: numericUSD,
        categoryId: resolvedCategoryId,
        totalInstallments: Number(totalInstallments),
        firstInstallmentPeriod: firstInstallmentPeriod.trim() || undefined,
        payerType,
        thirdPartyName: payerType === 'TERCERO' ? thirdPartyName : undefined,
      })
    }

    setDescription('')
    setTotalAmount('')
    setCurrency('CLP')
    setInternationalAmountUSD('')
    setCategoryId('')
    setTotalInstallments(1)
    setFirstInstallmentPeriod('')
    setPayerType('PROPIO')
    setThirdPartyName('')
    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-purchase-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    >
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="p-5 sm:p-6 border-b border-slate-800 flex justify-between items-center">
          <h3
            id="cc-purchase-modal-title"
            className="text-lg sm:text-xl font-bold text-white flex items-center gap-2"
          >
            {isEditing ? '✏️ Modificar Compra con Tarjeta' : '🛍️ Cargar Compra con Tarjeta'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label={
              isEditing
                ? 'Cerrar modal de modificación de compra'
                : 'Cerrar modal de carga de compra'
            }
            className="min-h-[44px] min-w-[44px] p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer flex items-center justify-center text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {accountList.length === 0 ? (
            <div className="text-amber-400 text-sm p-4 bg-amber-950/40 rounded-xl border border-amber-800/60">
              No tienes tarjetas de crédito registradas. Crea una primero para poder cargar compras.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="purchase-account-select"
                    className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                  >
                    Tarjeta / Cuenta
                  </label>
                  <select
                    id="purchase-account-select"
                    value={activeAccountId}
                    onChange={e => {
                      setSelectedAccountId(e.target.value)
                      setSelectedPlasticId('')
                    }}
                    className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
                  >
                    {accountList.map(acc => (
                      <option key={acc.id} value={acc.id}>
                        {acc.institution} - {acc.accountName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="purchase-plastic-select"
                    className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                  >
                    Plástico Emisor
                  </label>
                  <select
                    id="purchase-plastic-select"
                    value={activePlasticId}
                    onChange={e => setSelectedPlasticId(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
                  >
                    {availablePlastics.map(plastic => (
                      <option key={plastic.id} value={plastic.id}>
                        {plastic.holderName} (•••• {plastic.lastFourDigits}) - {plastic.type}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="purchase-description"
                  className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                >
                  Comercio / Detalle
                </label>
                <input
                  id="purchase-description"
                  type="text"
                  placeholder="ej. Falabella, Supermercado Lider"
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  required
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition"
                />
              </div>

              {currentAccount?.hasInternationalLimit && (
                <div>
                  <span className="block text-xs font-semibold text-slate-400 uppercase mb-1">
                    Moneda de la Compra
                  </span>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
                    <button
                      type="button"
                      aria-pressed={currency === 'CLP'}
                      onClick={() => setCurrency('CLP')}
                      className={`min-h-[38px] text-xs font-semibold rounded-lg transition cursor-pointer ${
                        currency === 'CLP'
                          ? 'bg-indigo-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      CLP (Nacional)
                    </button>
                    <button
                      type="button"
                      aria-pressed={currency === 'USD'}
                      onClick={() => setCurrency('USD')}
                      className={`min-h-[38px] text-xs font-semibold rounded-lg transition cursor-pointer ${
                        currency === 'USD'
                          ? 'bg-sky-600 text-white shadow'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      USD (Internacional)
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-4">
                <div className="col-span-1">
                  <label
                    htmlFor="purchase-date"
                    className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                  >
                    Fecha Compra
                  </label>
                  <input
                    id="purchase-date"
                    type="date"
                    value={purchaseDate}
                    onChange={e => setPurchaseDate(e.target.value)}
                    required
                    className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-2 text-white text-xs focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition font-mono"
                  />
                </div>
                <div className="col-span-1">
                  {currency === 'USD' ? (
                    <>
                      <label
                        htmlFor="purchase-amount-usd"
                        className="block text-xs font-semibold text-sky-300 uppercase mb-1"
                      >
                        Monto Total (USD)
                      </label>
                      <input
                        id="purchase-amount-usd"
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="49.99"
                        value={internationalAmountUSD}
                        onChange={e => setInternationalAmountUSD(e.target.value)}
                        required
                        className="w-full min-h-[44px] bg-slate-800 border border-sky-700 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-sky-400 focus-visible:ring-2 focus-visible:ring-sky-500/40 transition font-mono"
                      />
                    </>
                  ) : (
                    <>
                      <label
                        htmlFor="purchase-amount"
                        className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                      >
                        Monto Total (CLP)
                      </label>
                      <input
                        id="purchase-amount"
                        type="number"
                        placeholder="50000"
                        value={totalAmount}
                        onChange={e => setTotalAmount(e.target.value)}
                        required
                        className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition font-mono"
                      />
                    </>
                  )}
                </div>
                <div className="col-span-1">
                  <label
                    htmlFor="purchase-installments"
                    className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                  >
                    Cuotas
                  </label>
                  <input
                    id="purchase-installments"
                    type="number"
                    min="1"
                    max="60"
                    value={totalInstallments}
                    onChange={e => setTotalInstallments(Number(e.target.value))}
                    required
                    className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition font-mono"
                  />
                </div>
              </div>

              {categoryList.length > 0 && (
                <div>
                  <label
                    htmlFor="purchase-category-select"
                    className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                  >
                    Categoría de consumo{' '}
                    <span className="text-slate-500 font-normal lowercase">(opcional)</span>
                  </label>
                  <select
                    id="purchase-category-select"
                    value={categoryId}
                    onChange={e => setCategoryId(e.target.value)}
                    className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
                  >
                    <option value="">Sin categoría (Tarjetas de Crédito)</option>
                    {categoryList.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Primer Período Facturado (Opcional) */}
              <div>
                <label
                  htmlFor="purchase-first-period"
                  className="block text-xs font-semibold text-slate-400 uppercase mb-1"
                >
                  Primer Período Facturado / Pago (YYYY-MM){' '}
                  <span className="text-slate-500 font-normal lowercase">(opcional)</span>
                </label>
                <input
                  id="purchase-first-period"
                  type="month"
                  value={firstInstallmentPeriod}
                  onChange={e => setFirstInstallmentPeriod(e.target.value)}
                  placeholder="2026-08"
                  className="w-full min-h-[44px] bg-slate-800 border border-slate-700 rounded-xl px-3.5 py-2 text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition font-mono"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Si se deja vacío, se calculará según la fecha de compra y el día de cierre (
                  {currentAccount?.closingDay ?? 20}) de la tarjeta.
                </p>
              </div>

              {/* Payer Selection Segmented Control */}
              <div className="p-4 bg-slate-800/50 rounded-xl border border-slate-700 space-y-3">
                <p className="block text-xs font-semibold text-slate-300 uppercase">
                  ¿De quién es el gasto?
                </p>
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-900 rounded-lg border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setPayerType('PROPIO')}
                    className={`py-2 text-xs font-semibold rounded-md transition-all ${
                      payerType === 'PROPIO'
                        ? 'bg-indigo-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    🙋‍♂️ Gasto Propio
                  </button>
                  <button
                    type="button"
                    onClick={() => setPayerType('TERCERO')}
                    className={`py-2 text-xs font-semibold rounded-md transition-all ${
                      payerType === 'TERCERO'
                        ? 'bg-emerald-600 text-white shadow-md'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    👥 Presté la Tarjeta (Tercero)
                  </button>
                </div>

                {payerType === 'TERCERO' && (
                  <div className="pt-2">
                    <label
                      htmlFor="third-party-name"
                      className="block text-xs font-semibold text-emerald-400 mb-1"
                    >
                      Nombre de la Persona que debe reintegrar:
                    </label>
                    <input
                      id="third-party-name"
                      type="text"
                      placeholder="ej. Juan Pérez, Hermano"
                      value={thirdPartyName}
                      onChange={e => setThirdPartyName(e.target.value)}
                      required={payerType === 'TERCERO'}
                      className="w-full bg-slate-850 border border-emerald-600/50 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-emerald-400"
                    />
                    <p className="text-[11px] text-slate-400 mt-1">
                      ✨ Esta compra se registrará como cuenta por cobrar y no ensuciará tus
                      gráficos de gastos personales.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="pt-4 flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-800 text-slate-300 hover:bg-slate-700 rounded-xl text-sm font-medium"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={accountList.length === 0}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl text-sm font-semibold shadow-lg shadow-indigo-600/30 transition cursor-pointer"
            >
              {isEditing ? 'Guardar Cambios' : 'Cargar Compra'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
