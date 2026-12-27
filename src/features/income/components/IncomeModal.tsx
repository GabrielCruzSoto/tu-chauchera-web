import React, { useState, useEffect } from 'react'
import { useIncomeStore } from '../store/incomeSlice'
import { toMoney } from '@/shared/types/money'
import type { Income, IncomeStatus, IncomeType } from '@/shared/types/domain'

interface IncomeModalProps {
  initialPeriod: string
  incomeToEdit?: Income | null
  onClose: () => void
}

export const IncomeModal: React.FC<IncomeModalProps> = ({
  initialPeriod,
  incomeToEdit,
  onClose,
}) => {
  const { addIncome, addRecurringIncome, updateIncome } = useIncomeStore()

  const [description, setDescription] = useState(incomeToEdit?.description ?? '')
  const [amount, setAmount] = useState<number>(incomeToEdit ? incomeToEdit.amountCents : 0)
  const [type, setType] = useState<IncomeType>(incomeToEdit?.type ?? 'FIXED')
  const [status, setStatus] = useState<IncomeStatus>(incomeToEdit?.status ?? 'REAL')
  const [period, setPeriod] = useState(incomeToEdit?.period ?? initialPeriod)
  const [payRuleKind, setPayRuleKind] = useState<'FIXED_DAY' | 'LAST_BUSINESS_DAY'>(() => {
    return incomeToEdit?.payRule?.kind ?? 'LAST_BUSINESS_DAY'
  })
  const [payDay, setPayDay] = useState<number>(() => {
    if (incomeToEdit?.payRule?.kind === 'FIXED_DAY') {
      return incomeToEdit.payRule.day
    }
    return 30
  })
  const [isRecurring, setIsRecurring] = useState(false)
  const [recurringMonths, setRecurringMonths] = useState<number>(12)

  useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim() || amount <= 0) return

    const resolvedPayRule =
      type === 'FIXED'
        ? payRuleKind === 'LAST_BUSINESS_DAY'
          ? ({
              kind: 'LAST_BUSINESS_DAY' as const,
            } satisfies import('@/shared/types/domain').DueRule)
          : ({
              kind: 'FIXED_DAY' as const,
              day: Math.min(Math.max(1, payDay), 31),
            } satisfies import('@/shared/types/domain').DueRule)
        : undefined

    if (incomeToEdit) {
      updateIncome(incomeToEdit.id, {
        description: description.trim(),
        amountCents: toMoney(amount),
        type,
        status,
        period,
        payRule: resolvedPayRule,
      })
    } else {
      const dto = {
        description: description.trim(),
        amountCents: toMoney(amount),
        type,
        status,
        period,
        payRule: resolvedPayRule,
      }

      if (isRecurring && type === 'FIXED') {
        addRecurringIncome(dto, recurringMonths)
      } else {
        addIncome(dto)
      }
    }

    onClose()
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-income-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md"
    >
      <div className="w-full sm:max-w-md max-h-[90vh] sm:max-h-[85vh] rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl flex flex-col">
        <div className="flex justify-between items-center px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-800 flex-shrink-0">
          <h3 id="modal-income-title" className="text-base sm:text-lg font-bold text-white">
            {incomeToEdit ? 'Editar Ingreso' : 'Registrar Ingreso'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal"
            className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-white flex items-center justify-center rounded-xl hover:bg-slate-800 cursor-pointer text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 transition"
          >
            <span aria-hidden="true">✕</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <div className="overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4 flex-1">
            <div>
              <label
                htmlFor="income-form-description"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Descripción
              </label>
              <input
                id="income-form-description"
                type="text"
                value={description}
                onChange={e => setDescription(e.target.value)}
                required
                placeholder="Ej. Sueldo Principal, Arriendo, Freelance"
                className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="income-form-amount"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Monto (CLP)
                </label>
                <input
                  id="income-form-amount"
                  type="number"
                  min={1}
                  value={amount || ''}
                  onChange={e => setAmount(Number(e.target.value))}
                  required
                  placeholder="Ej. 1500000"
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition font-mono"
                />
              </div>

              <div>
                <label
                  htmlFor="income-form-type"
                  className="block text-xs font-medium text-slate-300 mb-1"
                >
                  Tipo de Ingreso
                </label>
                <select
                  id="income-form-type"
                  value={type}
                  onChange={e => setType(e.target.value as IncomeType)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
                >
                  <option value="FIXED">Fijo (Mensual)</option>
                  <option value="VARIABLE">Variable (Esporádico)</option>
                </select>
              </div>
            </div>

            {/* Programación de Cobro / Fecha de Pago (Sueldo) */}
            {type === 'FIXED' && (
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label
                    htmlFor="income-form-pay-rule"
                    className="block text-xs font-medium text-slate-300"
                  >
                    🗓️ Día en que Cobras
                  </label>
                  <select
                    id="income-form-pay-rule"
                    value={payRuleKind}
                    onChange={e =>
                      setPayRuleKind(e.target.value as 'FIXED_DAY' | 'LAST_BUSINESS_DAY')
                    }
                    className="min-h-[36px] text-xs bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 cursor-pointer"
                  >
                    <option value="LAST_BUSINESS_DAY">Último Día Hábil (Recomendado Chile)</option>
                    <option value="FIXED_DAY">Día Fijo del Mes</option>
                  </select>
                </div>
                {payRuleKind === 'FIXED_DAY' ? (
                  <div className="flex items-center gap-2">
                    <label htmlFor="income-form-pay-day" className="text-xs text-slate-400">
                      Día del mes:
                    </label>
                    <input
                      id="income-form-pay-day"
                      type="number"
                      min={1}
                      max={31}
                      value={payDay}
                      onChange={e => setPayDay(Number(e.target.value))}
                      className="w-20 min-h-[36px] px-2 py-1 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs font-mono text-center"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-emerald-400/90 leading-snug">
                    💼 Se ancla automáticamente al último día hábil bancario del mes (omite fines de
                    semana y feriados).
                  </p>
                )}
              </div>
            )}

            {/* Estado del Ingreso: Real vs Estimado */}
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Estado del Ingreso
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setStatus('REAL')}
                  className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    status === 'REAL'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                  <span>Ingreso Real</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStatus('ESTIMATED')}
                  className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    status === 'ESTIMATED'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                  <span>Estimado / Proyectado</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400 mt-1.5">
                {status === 'REAL'
                  ? 'Dinero efectivamente recibido o con fecha cierta de depósito.'
                  : "Monto proyectado no confirmado. Podrás actualizarlo a 'Real' cuando se deposite."}
              </p>
            </div>

            <div>
              <label
                htmlFor="income-form-period"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Período / Mes
              </label>
              <input
                id="income-form-period"
                type="month"
                value={period}
                onChange={e => setPeriod(e.target.value)}
                required
                className="w-full min-h-[44px] px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 font-mono transition"
              />
            </div>

            {!incomeToEdit && type === 'FIXED' && (
              <div className="p-3.5 rounded-xl bg-slate-950/60 border border-slate-800 space-y-3">
                <label className="flex items-center gap-3 cursor-pointer text-xs text-slate-300 min-h-[44px]">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={e => setIsRecurring(e.target.checked)}
                    className="w-6 h-6 rounded bg-slate-900 border-slate-700 text-emerald-500 focus:ring-2 focus:ring-emerald-500 cursor-pointer shrink-0"
                  />
                  <span>Repetir automáticamente en meses sucesivos</span>
                </label>

                {isRecurring && (
                  <div>
                    <label
                      htmlFor="income-form-recurring-months"
                      className="block text-xs text-slate-300 mb-1"
                    >
                      Cantidad de meses a proyectar (máx 24):
                    </label>
                    <input
                      id="income-form-recurring-months"
                      type="number"
                      min={2}
                      max={24}
                      value={recurringMonths}
                      onChange={e => setRecurringMonths(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3 py-2 bg-slate-900 border border-slate-700 rounded-xl text-white text-xs focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition"
                    />
                    <p className="text-xs text-slate-400 mt-1">
                      Se crearán {recurringMonths} registros individuales editables
                      independientemente.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 px-5 py-4 sm:px-6 sm:py-4 border-t border-slate-800 bg-slate-900/90 flex-shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm text-slate-300 cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-xs sm:text-sm font-semibold text-white shadow-lg cursor-pointer transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              {incomeToEdit ? 'Guardar Cambios' : 'Guardar Ingreso'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
