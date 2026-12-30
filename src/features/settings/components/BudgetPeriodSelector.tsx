import React from 'react'
import type { BudgetPeriodConfig } from '@/shared/types/settings'
import {
  DEFAULT_BUDGET_PERIOD,
  formatPeriodRangeLabel,
  getCurrentBudgetPeriod,
  getNominalClosingDay,
  getStartDayFromClosingDay,
  isCustomBudgetPeriod,
  normalizeBudgetPeriod,
} from '@/shared/utils/budgetPeriod'

export interface BudgetPeriodSelectorProps {
  value: BudgetPeriodConfig
  onChange: (next: BudgetPeriodConfig) => void
  variant?: 'onboarding' | 'settings'
  referenceDate?: Date
}

const START_DAY_OPTIONS = Array.from({ length: 30 }, (_, i) => i + 2) // 2..31
const CLOSING_DAY_OPTIONS = Array.from({ length: 30 }, (_, i) => i + 1) // 1..30
const PRESETS = [
  { label: '10 al 9', startDay: 10 },
  { label: '15 al 14', startDay: 15 },
  { label: '25 al 24', startDay: 25 },
  { label: '30 al 29', startDay: 30 },
] as const

const MONTH_NAMES_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const

function formatMonthLabel(period: string): string {
  const year = period.slice(0, 4)
  const monthIdx = Number.parseInt(period.slice(5, 7), 10) - 1
  const monthName = MONTH_NAMES_ES[monthIdx] ?? period
  return `${monthName} ${year}`
}

export const BudgetPeriodSelector: React.FC<BudgetPeriodSelectorProps> = ({
  value,
  onChange,
  variant = 'settings',
  referenceDate,
}) => {
  const normalized = normalizeBudgetPeriod(value)
  const isCustom = isCustomBudgetPeriod(normalized)
  const isOnboarding = variant === 'onboarding'
  const idPrefix = isOnboarding ? 'onboarding-budget-period' : 'settings-budget-period'

  const effectiveStartDay = isCustom ? normalized.startDay : 10
  const effectiveClosingDay = getNominalClosingDay(effectiveStartDay) ?? 9

  const previewPeriod = getCurrentBudgetPeriod(referenceDate ?? new Date(), {
    mode: 'CUSTOM_DAY',
    startDay: effectiveStartDay,
  })
  const previewRange = formatPeriodRangeLabel(
    previewPeriod,
    { mode: 'CUSTOM_DAY', startDay: effectiveStartDay },
    { includeYear: true },
  )

  const handleToggle = (checked: boolean) => {
    if (checked) {
      onChange({ mode: 'CUSTOM_DAY', startDay: 10 })
    } else {
      onChange(DEFAULT_BUDGET_PERIOD)
    }
  }

  const handleStartDayChange = (nextStartDay: number) => {
    onChange({
      mode: 'CUSTOM_DAY',
      startDay: Math.min(31, Math.max(2, nextStartDay)),
    })
  }

  const handleClosingDayChange = (nextClosingDay: number) => {
    onChange({
      mode: 'CUSTOM_DAY',
      startDay: getStartDayFromClosingDay(nextClosingDay),
    })
  }

  return (
    <div
      className={`rounded-2xl border transition ${
        isCustom
          ? 'bg-emerald-950/20 border-emerald-500/30'
          : 'bg-slate-950/50 border-slate-800'
      } ${isOnboarding ? 'p-3.5 space-y-3' : 'p-4 sm:p-5 space-y-4'}`}
    >
      <div className="flex items-start gap-3">
        <input
          id={`${idPrefix}-toggle`}
          type="checkbox"
          checked={isCustom}
          onChange={e => handleToggle(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500 focus:ring-offset-slate-950 cursor-pointer shrink-0"
        />
        <div className="space-y-0.5 flex-1">
          <label
            htmlFor={`${idPrefix}-toggle`}
            className="block text-xs font-semibold text-slate-200 cursor-pointer"
          >
            {isOnboarding
              ? 'Configurar ciclo de período personalizado (Opcional)'
              : 'Usar ciclo de período personalizado'}
          </label>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {isCustom
              ? 'Agrupa tus deudas y cuentas según la fecha en que recibes tu sueldo. La fecha de cierre se vincula automáticamente al día anterior del mes siguiente.'
              : isOnboarding
                ? 'Por defecto tus meses van del día 1 al último día del mes. Puedes configurarlo aquí o más adelante en Configuración.'
                : 'Actualmente tus períodos siguen el mes calendario natural (día 1 al último día del mes).'}
          </p>
        </div>
      </div>

      {isCustom && (
        <div className="space-y-3 pt-1">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 mr-1">Atajos:</span>
            {PRESETS.map(preset => {
              const isSelected = effectiveStartDay === preset.startDay
              return (
                <button
                  key={preset.startDay}
                  type="button"
                  onClick={() => handleStartDayChange(preset.startDay)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              )
            })}
          </div>

          {/* Mirrored Opening & Closing Day Selects */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor={`${idPrefix}-start-day`}
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Día de apertura del período
              </label>
              <select
                id={`${idPrefix}-start-day`}
                value={effectiveStartDay}
                onChange={e => handleStartDayChange(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
              >
                {START_DAY_OPTIONS.map(day => (
                  <option key={day} value={day}>
                    Día {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-closing-day`}
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Día de cierre (mes siguiente)
              </label>
              <select
                id={`${idPrefix}-closing-day`}
                value={effectiveClosingDay}
                onChange={e => handleClosingDayChange(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-xs sm:text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer"
              >
                {CLOSING_DAY_OPTIONS.map(day => (
                  <option key={day} value={day}>
                    Día {day} (mes sig.)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Live Preview */}
          <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 text-[11px] text-slate-300 leading-relaxed space-y-1">
            <div>
              <span className="font-semibold text-emerald-300">Vista previa:</span> Tu período{' '}
              <strong className="text-white">{formatMonthLabel(previewPeriod)}</strong> agrupará
              deudas y cuentas con vencimiento del{' '}
              <strong className="text-emerald-200">{previewRange}</strong> para pagarlas con tu
              ingreso de <strong className="text-white">{formatMonthLabel(previewPeriod)}</strong>.
            </div>
            {effectiveStartDay >= 29 && (
              <div className="text-amber-300/90">
                En meses más cortos (como febrero), la fecha de apertura se ajusta automáticamente
                al último día del mes para evitar vacíos.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
