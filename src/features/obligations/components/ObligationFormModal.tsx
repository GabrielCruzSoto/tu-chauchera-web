import React, { useState } from 'react'
import { useObligationsStore } from '../store/obligationsSlice'
import { toMoney, formatCLP } from '@/shared/types/money'
import type {
  Obligation,
  ObligationType,
  P2PRole,
  P2PInstallmentScheduleMode,
  MaintenanceSplitMode,
  CommissionMode,
  CardFeeSurcharge,
} from '@/shared/types/domain'
import { computeDueDate } from '../utils/installmentGenerator'
import { computeP2PInstallmentCharge } from '../utils/surchargeCalculator'
import { isP2PReceivable, isP2PPayable, isP2PCardRole } from '../utils/p2pRoles'
import { findExactDuplicateContact, formatContactLabel } from '../utils/contactMatching'
import {
  buildEqualInstallmentSchedule,
  resizeInstallmentSchedule,
  rebalanceLastInstallment,
  sumInstallmentAmounts,
  validateVariableSchedule,
} from '../utils/variableSchedule'
import { getLocalISODate } from '@/shared/utils/date'
import { CategorySettingsModal } from './CategorySettingsModal'
import { ContactSettingsModal } from './ContactSettingsModal'

export type ExpenseCadence = 'INDEFINITE' | 'MOMENTARY' | 'FIXED_MONTHS'

interface ObligationFormProps {
  obligationToEdit?: Obligation | null
  obligationToClone?: Obligation | null
  onClose: () => void
}

export const ObligationFormModal: React.FC<ObligationFormProps> = ({
  obligationToEdit,
  obligationToClone,
  onClose,
}) => {
  const { categories, contacts, addObligation, updateObligation, addCategory } =
    useObligationsStore()

  const categoryList = Object.values(categories).sort((a, b) =>
    a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
  )
  const contactList = Object.values(contacts).sort((a, b) =>
    a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }),
  )

  const sourceObl = obligationToEdit ?? obligationToClone
  const isEditing = Boolean(obligationToEdit)
  const isCloning = Boolean(obligationToClone)

  // Primary Tab
  const [activeType, setActiveType] = useState<ObligationType>(() => {
    if (sourceObl?.type) return sourceObl.type
    if (sourceObl?.p2pMetadata) return 'P2P_DEBT'
    if (sourceObl?.isRecurringIndefinite) return 'EXPENSE'
    return 'DEBT'
  })

  const ensureThirdPartyCategoryId = (): string => {
    const currentCats = useObligationsStore.getState().categories
    const existing = Object.values(currentCats).find(
      c =>
        c.name.toLowerCase().includes('deudas con terceros') ||
        c.name.toLowerCase() === 'terceros' ||
        c.name.toLowerCase() === 'deudas terceros',
    )
    if (existing) {
      return existing.id
    }
    const newCat = addCategory({
      name: 'Deudas con terceros',
      color: 'amber',
    })
    return newCat.id
  }

  // Common Fields
  const [categoryId, setCategoryId] = useState(() => {
    if (sourceObl?.categoryId) return sourceObl.categoryId
    if (sourceObl?.type === 'P2P_DEBT') {
      const existing = Object.values(categories).find(
        c =>
          c.name.toLowerCase().includes('deudas con terceros') ||
          c.name.toLowerCase() === 'terceros' ||
          c.name.toLowerCase() === 'deudas terceros',
      )
      if (existing) return existing.id
    }
    return ''
  })

  const handleSelectTab = (type: ObligationType) => {
    setActiveType(type)
    if (type === 'P2P_DEBT') {
      const p2pCatId = ensureThirdPartyCategoryId()
      setCategoryId(p2pCatId)
    }
  }
  const [subcategory, setSubcategory] = useState(() => {
    if (obligationToClone) return `${obligationToClone.subcategory} (Copia)`
    return obligationToEdit?.subcategory ?? ''
  })
  const [detail, setDetail] = useState(sourceObl?.detail ?? '')
  const [startDate, setStartDate] = useState(
    sourceObl?.startDate ? sourceObl.startDate.slice(0, 10) : getLocalISODate(),
  )
  const [dueDay, setDueDay] = useState<number>(sourceObl?.dueDay ?? new Date().getDate())
  const [dueRuleKind, setDueRuleKind] = useState<'FIXED_DAY' | 'LAST_BUSINESS_DAY'>(() => {
    return sourceObl?.dueRule?.kind ?? 'FIXED_DAY'
  })
  const [dueRuleShift, setDueRuleShift] = useState<'NONE' | 'NEXT_BUSINESS' | 'PREV_BUSINESS'>(
    () => {
      if (sourceObl?.dueRule?.kind === 'FIXED_DAY') {
        return sourceObl.dueRule.shift ?? 'NONE'
      }
      return 'NONE'
    },
  )
  const [annualRate, setAnnualRate] = useState<number | ''>(() => {
    return sourceObl?.annualRatePercentage ?? ''
  })
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false)
  const [isContactModalOpen, setIsContactModalOpen] = useState(false)

  // Debt & Expense specific
  const [totalAmount, setTotalAmount] = useState<number>(sourceObl?.totalAmountCents ?? 0)
  const [totalInstallments, setTotalInstallments] = useState<number>(
    sourceObl?.totalInstallments ?? 12,
  )
  const [currentInstallment, setCurrentInstallment] = useState<number>(
    isCloning ? 1 : (obligationToEdit?.currentInstallment ?? 1),
  )
  const [installmentAmount, setInstallmentAmount] = useState<number>(
    sourceObl?.installmentAmountCents ?? 0,
  )
  const [expenseCadence, setExpenseCadence] = useState<ExpenseCadence>(() => {
    if (sourceObl) {
      if (sourceObl.isRecurringIndefinite) return 'INDEFINITE'
      if (sourceObl.totalInstallments === 1) return 'MOMENTARY'
      return 'FIXED_MONTHS'
    }
    return 'INDEFINITE'
  })
  const [fixedMonthsCount, setFixedMonthsCount] = useState<number>(() => {
    if (sourceObl && !sourceObl.isRecurringIndefinite && sourceObl.totalInstallments > 1) {
      return sourceObl.totalInstallments
    }
    return 12
  })

  // P2P Specific
  const p2pMeta = sourceObl?.p2pMetadata
  const [p2pRole, setP2pRole] = useState<P2PRole>(p2pMeta?.role ?? 'LENT_MY_CARD')
  const isP2PReceivableRole = isP2PReceivable(p2pRole)
  const isP2PPayableRole = isP2PPayable(p2pRole)
  const isP2PCard = isP2PCardRole(p2pRole)
  const legacyThirdPartyName = p2pMeta?.thirdPartyName ?? ''
  const [selectedContactId, setSelectedContactId] = useState<string>(() => {
    if (p2pMeta?.thirdPartyContactId && contacts[p2pMeta.thirdPartyContactId]) {
      return p2pMeta.thirdPartyContactId
    }
    if (p2pMeta?.thirdPartyName) {
      const matched = findExactDuplicateContact(contactList, p2pMeta.thirdPartyName)
      if (matched) return matched.id
      return '__LEGACY__'
    }
    return ''
  })
  const [thirdPartyName, setThirdPartyName] = useState(() => {
    if (p2pMeta?.thirdPartyContactId && contacts[p2pMeta.thirdPartyContactId]) {
      return contacts[p2pMeta.thirdPartyContactId]!.name
    }
    return p2pMeta?.thirdPartyName ?? ''
  })
  const [cardIssuer, setCardIssuer] = useState(p2pMeta?.cardIssuer ?? '')
  const [productDescription, setProductDescription] = useState(() => {
    if (obligationToClone && p2pMeta?.productDescription) {
      return `${p2pMeta.productDescription} (Copia)`
    }
    return p2pMeta?.productDescription ?? ''
  })
  const [baseInstallmentAmount, setBaseInstallmentAmount] = useState<number>(() => {
    if (p2pMeta?.baseInstallmentAmountCents) return p2pMeta.baseInstallmentAmountCents
    if (sourceObl?.installmentAmountCents) return sourceObl.installmentAmountCents
    return 0
  })
  const [principalAmount, setPrincipalAmount] = useState<number>(() => {
    if (p2pMeta?.principalAmountCents !== undefined) return p2pMeta.principalAmountCents
    if (p2pMeta && !isP2PCardRole(p2pMeta.role) && sourceObl?.totalAmountCents) {
      return sourceObl.totalAmountCents
    }
    return 0
  })
  const [interestAmount, setInterestAmount] = useState<number>(
    () => p2pMeta?.interestAmountCents ?? 0,
  )
  const [scheduleMode, setScheduleMode] = useState<P2PInstallmentScheduleMode>(
    () => p2pMeta?.installmentScheduleMode ?? 'FIXED',
  )
  const [customInstallmentAmounts, setCustomInstallmentAmounts] = useState<number[]>(() => {
    if (
      p2pMeta?.customInstallmentAmountsCents &&
      p2pMeta.customInstallmentAmountsCents.length > 0
    ) {
      return [...p2pMeta.customInstallmentAmountsCents]
    }
    return buildEqualInstallmentSchedule(
      sourceObl?.totalAmountCents ?? 0,
      sourceObl?.totalInstallments ?? 12,
    )
  })
  const [scheduleError, setScheduleError] = useState<string | null>(null)

  // Surcharges
  const surcharges = p2pMeta?.surcharges
  const [includeMaintenance, setIncludeMaintenance] = useState(
    surcharges?.includeMaintenanceFee ?? false,
  )
  const [maintenanceFee, setMaintenanceFee] = useState<number>(
    surcharges?.maintenanceFeeAmountCents ?? 3500,
  )
  const [maintenanceSplitMode, setMaintenanceSplitMode] = useState<MaintenanceSplitMode>(
    surcharges?.maintenanceSplitMode ?? 'FULL',
  )
  const [customMaintenance, setCustomMaintenance] = useState<number>(
    surcharges?.customMaintenanceCents ?? 0,
  )

  const [includeCommission, setIncludeCommission] = useState(
    surcharges?.includeOneTimeCommission ?? false,
  )
  const [commissionAmount, setCommissionAmount] = useState<number>(
    surcharges?.totalCommissionCents ?? 0,
  )
  const [commissionMode, setCommissionMode] = useState<CommissionMode>(
    surcharges?.commissionCollectionMode ?? 'SPREAD_ACROSS_INSTALLMENTS',
  )

  // Two-way sync for Cuotas Pagadas vs Cuota Actual
  const paidCount = Math.max(0, currentInstallment - 1)
  const pendingCount = Math.max(0, totalInstallments - currentInstallment + 1)

  const handlePaidInstallmentsChange = (paid: number) => {
    const cleanPaid = Math.max(0, Math.min(totalInstallments - 1, paid))
    setCurrentInstallment(cleanPaid + 1)
  }

  const handleCurrentInstallmentChange = (curr: number) => {
    const cleanCurr = Math.max(1, Math.min(totalInstallments, curr))
    setCurrentInstallment(cleanCurr)
  }

  // Auto-calculate for DEBT mode
  const handleTotalAmountChange = (val: number) => {
    setTotalAmount(val)
    if (totalInstallments > 0) {
      setInstallmentAmount(Math.round(val / totalInstallments))
    }
  }

  const handleTotalInstallmentsChange = (val: number) => {
    const cleanTotal = Math.max(1, val)
    setTotalInstallments(cleanTotal)
    if (currentInstallment > cleanTotal) {
      setCurrentInstallment(cleanTotal)
    }
    if (cleanTotal > 0 && totalAmount > 0) {
      setInstallmentAmount(Math.round(totalAmount / cleanTotal))
      setBaseInstallmentAmount(Math.round(totalAmount / cleanTotal))
    }
    setCustomInstallmentAmounts(prev =>
      scheduleMode === 'VARIABLE'
        ? resizeInstallmentSchedule(prev, cleanTotal, totalAmount)
        : buildEqualInstallmentSchedule(totalAmount, cleanTotal),
    )
    setScheduleError(null)
  }

  // Auto-calculate for EXPENSE mode
  const handleExpenseAmountChange = (val: number) => {
    setInstallmentAmount(val)
    const months =
      expenseCadence === 'INDEFINITE' ? 60 : expenseCadence === 'MOMENTARY' ? 1 : fixedMonthsCount
    setTotalAmount(val * months)
  }

  const handleExpenseCadenceChange = (cadence: ExpenseCadence) => {
    setExpenseCadence(cadence)
    const months = cadence === 'INDEFINITE' ? 60 : cadence === 'MOMENTARY' ? 1 : fixedMonthsCount
    setTotalAmount(installmentAmount * months)
  }

  const handleFixedMonthsCountChange = (val: number) => {
    const clean = Math.max(2, Math.min(val, 60))
    setFixedMonthsCount(clean)
    if (expenseCadence === 'FIXED_MONTHS') {
      setTotalAmount(installmentAmount * clean)
    }
  }

  // Auto-calculate for P2P mode
  const handleSelectP2PRole = (nextRole: P2PRole) => {
    setP2pRole(nextRole)
    if (isP2PCardRole(nextRole)) {
      setScheduleMode('FIXED')
      setScheduleError(null)
    }
  }

  const handlePrincipalAmountChange = (val: number) => {
    const cleanVal = Number.isFinite(val) && val > 0 ? Math.round(val) : 0
    setPrincipalAmount(cleanVal)
    const nextTotal = cleanVal + interestAmount
    setTotalAmount(nextTotal)
    if (totalInstallments > 0) {
      setBaseInstallmentAmount(Math.round(nextTotal / totalInstallments))
    }
    setScheduleError(null)
  }

  const handleInterestAmountChange = (val: number) => {
    const cleanInterest = Number.isFinite(val) && val > 0 ? Math.round(val) : 0
    const basePrincipal = principalAmount > 0 ? principalAmount : totalAmount
    setPrincipalAmount(basePrincipal)
    setInterestAmount(cleanInterest)
    const nextTotal = basePrincipal + cleanInterest
    setTotalAmount(nextTotal)
    if (totalInstallments > 0) {
      setBaseInstallmentAmount(Math.round(nextTotal / totalInstallments))
    }
    setScheduleError(null)
  }

  const handleP2PTotalAmountChange = (val: number) => {
    const cleanTotal = Number.isFinite(val) && val > 0 ? Math.round(val) : 0
    setTotalAmount(cleanTotal)
    setPrincipalAmount(Math.max(0, cleanTotal - interestAmount))
    if (totalInstallments > 0) {
      setBaseInstallmentAmount(Math.round(cleanTotal / totalInstallments))
    }
    setScheduleError(null)
  }

  const handleP2PBaseInstallmentChange = (val: number) => {
    setBaseInstallmentAmount(val)
    if (totalInstallments > 0) {
      const nextTotal = val * totalInstallments
      setTotalAmount(nextTotal)
      setPrincipalAmount(Math.max(0, nextTotal - interestAmount))
    }
  }

  const handleSelectScheduleMode = (nextMode: P2PInstallmentScheduleMode) => {
    setScheduleMode(nextMode)
    setScheduleError(null)
    if (nextMode === 'VARIABLE') {
      if (
        customInstallmentAmounts.length !== totalInstallments ||
        sumInstallmentAmounts(customInstallmentAmounts) === 0
      ) {
        setCustomInstallmentAmounts(buildEqualInstallmentSchedule(totalAmount, totalInstallments))
      }
    }
  }

  const handleCustomInstallmentChange = (index: number, val: number) => {
    const cleanVal = Number.isFinite(val) && val > 0 ? Math.round(val) : 0
    setCustomInstallmentAmounts(prev => {
      const next =
        prev.length === totalInstallments
          ? [...prev]
          : resizeInstallmentSchedule(prev, totalInstallments, totalAmount)
      next[index] = cleanVal
      return next
    })
    setScheduleError(null)
  }

  const handleSplitEqually = () => {
    setCustomInstallmentAmounts(buildEqualInstallmentSchedule(totalAmount, totalInstallments))
    setScheduleError(null)
  }

  const handleRebalanceLast = () => {
    setCustomInstallmentAmounts(prev => rebalanceLastInstallment(prev, totalAmount))
    setScheduleError(null)
  }

  const handleUseSumAsTotal = () => {
    const sum = sumInstallmentAmounts(customInstallmentAmounts)
    setTotalAmount(sum)
    if (principalAmount > 0) {
      setInterestAmount(Math.max(0, sum - principalAmount))
    } else {
      setPrincipalAmount(sum)
    }
    if (totalInstallments > 0) {
      setBaseInstallmentAmount(Math.round(sum / totalInstallments))
    }
    setScheduleError(null)
  }

  const handleCategorySelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value
    if (val === '__NEW_CATEGORY__') {
      setIsCategoryModalOpen(true)
    } else {
      setCategoryId(val)
    }
  }

  const handleContactSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value
    if (val === '__NEW_CONTACT__') {
      setIsContactModalOpen(true)
      return
    }
    setSelectedContactId(val)
    if (val === '__LEGACY__') {
      setThirdPartyName(legacyThirdPartyName)
      setSubcategory(legacyThirdPartyName)
    } else {
      const contact = contacts[val]
      const name = contact?.name ?? ''
      setThirdPartyName(name)
      setSubcategory(name)
    }
  }

  // Live P2P Surcharge calculation
  const currentSurcharges: CardFeeSurcharge | undefined =
    p2pRole === 'LENT_MY_CARD'
      ? {
          includeMaintenanceFee: includeMaintenance,
          maintenanceFeeAmountCents: toMoney(maintenanceFee),
          maintenanceSplitMode,
          customMaintenanceCents: toMoney(customMaintenance),
          includeOneTimeCommission: includeCommission,
          totalCommissionCents: toMoney(commissionAmount),
          commissionCollectionMode: commissionMode,
        }
      : undefined

  const p2pBreakdown = computeP2PInstallmentCharge(
    toMoney(baseInstallmentAmount),
    totalInstallments,
    currentSurcharges,
  )

  const isVariableDirectLoan = activeType === 'P2P_DEBT' && !isP2PCard && scheduleMode === 'VARIABLE'
  const variableValidation = validateVariableSchedule(
    customInstallmentAmounts,
    totalInstallments,
    totalAmount,
  )
  const prefixBeforeLastSum = sumInstallmentAmounts(customInstallmentAmounts.slice(0, -1))
  const canRebalanceLast =
    totalInstallments >= 2 &&
    variableValidation.differenceCents !== 0 &&
    prefixBeforeLastSum < totalAmount
  const variablePaidTotal = sumInstallmentAmounts(customInstallmentAmounts.slice(0, paidCount))
  const variablePendingTotal = sumInstallmentAmounts(customInstallmentAmounts.slice(paidCount))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!categoryId) return

    const cleanStartDate = startDate.trim() || getLocalISODate()
    const cleanDueDay =
      Number.isFinite(dueDay) && dueDay >= 1
        ? Math.min(Math.floor(dueDay), 31)
        : new Date().getDate()
    const resolvedDueRule =
      dueRuleKind === 'LAST_BUSINESS_DAY'
        ? { kind: 'LAST_BUSINESS_DAY' as const }
        : { kind: 'FIXED_DAY' as const, day: cleanDueDay, shift: dueRuleShift }

    if (activeType === 'EXPENSE') {
      if (!subcategory.trim()) return
      const finalMonths =
        expenseCadence === 'INDEFINITE'
          ? 60
          : expenseCadence === 'MOMENTARY'
            ? 1
            : Math.max(1, fixedMonthsCount)
      const isIndefinite = expenseCadence === 'INDEFINITE'
      const payload = {
        type: 'EXPENSE' as ObligationType,
        categoryId,
        subcategory: subcategory.trim(),
        detail: detail.trim(),
        totalAmountCents: toMoney(installmentAmount * finalMonths),
        totalInstallments: finalMonths,
        currentInstallment: 1,
        installmentAmountCents: toMoney(installmentAmount),
        isRecurringIndefinite: isIndefinite,
        startDate: cleanStartDate,
        dueDay: cleanDueDay,
        dueRule: resolvedDueRule,
        p2pMetadata: undefined,
      }

      if (isEditing && obligationToEdit) {
        updateObligation(obligationToEdit.id, payload)
      } else {
        addObligation(payload)
      }
    } else if (activeType === 'DEBT') {
      if (!subcategory.trim()) return
      const payload = {
        type: 'DEBT' as ObligationType,
        categoryId,
        subcategory: subcategory.trim(),
        detail: detail.trim(),
        totalAmountCents: toMoney(totalAmount),
        totalInstallments,
        currentInstallment,
        installmentAmountCents: toMoney(installmentAmount),
        isRecurringIndefinite: false,
        startDate: cleanStartDate,
        dueDay: cleanDueDay,
        dueRule: resolvedDueRule,
        annualRatePercentage:
          typeof annualRate === 'number' && !Number.isNaN(annualRate) ? annualRate : undefined,
        p2pMetadata: undefined,
      }

      if (isEditing && obligationToEdit) {
        updateObligation(obligationToEdit.id, payload)
      } else {
        addObligation(payload)
      }
    } else if (activeType === 'P2P_DEBT') {
      let resolvedContactId: string | undefined
      let finalThirdParty: string

      if (selectedContactId && selectedContactId !== '__LEGACY__') {
        const contact = contacts[selectedContactId]
        if (!contact) return
        resolvedContactId = contact.id
        finalThirdParty = contact.name
      } else if (selectedContactId === '__LEGACY__' && legacyThirdPartyName.trim()) {
        finalThirdParty = legacyThirdPartyName.trim()
        resolvedContactId = undefined
      } else if (thirdPartyName.trim()) {
        finalThirdParty = thirdPartyName.trim()
        resolvedContactId = undefined
      } else {
        return
      }

      const finalDetail = productDescription.trim() || detail.trim()
      const useVariableSchedule = !isP2PCard && scheduleMode === 'VARIABLE'

      if (useVariableSchedule) {
        const validation = validateVariableSchedule(
          customInstallmentAmounts,
          totalInstallments,
          totalAmount,
        )
        if (!validation.isValid) {
          setScheduleError(validation.errorMessage)
          return
        }
      }

      const normalizedCustom = useVariableSchedule
        ? customInstallmentAmounts.map(a => toMoney(Math.round(a)))
        : undefined
      const totalCharge = p2pBreakdown.totalMonthlyChargeCents
      const representativeInstallmentCents = normalizedCustom
        ? (normalizedCustom[
            Math.min(Math.max(0, currentInstallment - 1), normalizedCustom.length - 1)
          ] ??
          normalizedCustom[0] ??
          toMoney(0))
        : totalCharge
      const finalTotalAmountCents = normalizedCustom
        ? toMoney(sumInstallmentAmounts(normalizedCustom))
        : toMoney(totalCharge * totalInstallments)

      const payload = {
        type: 'P2P_DEBT' as ObligationType,
        categoryId,
        subcategory: finalThirdParty,
        detail: finalDetail,
        totalAmountCents: finalTotalAmountCents,
        totalInstallments,
        currentInstallment,
        installmentAmountCents: representativeInstallmentCents,
        isRecurringIndefinite: false,
        startDate: cleanStartDate,
        dueDay: cleanDueDay,
        p2pMetadata: {
          role: p2pRole,
          thirdPartyContactId: resolvedContactId,
          thirdPartyName: finalThirdParty,
          cardIssuer: cardIssuer.trim() || undefined,
          productDescription: finalDetail,
          baseInstallmentAmountCents: useVariableSchedule
            ? representativeInstallmentCents
            : toMoney(baseInstallmentAmount),
          principalAmountCents:
            !isP2PCard && principalAmount > 0 ? toMoney(principalAmount) : undefined,
          interestAmountCents:
            !isP2PCard && interestAmount > 0 ? toMoney(interestAmount) : undefined,
          installmentScheduleMode: !isP2PCard ? scheduleMode : undefined,
          customInstallmentAmountsCents: normalizedCustom,
          surcharges: currentSurcharges,
          totalMonthlyChargeCents: representativeInstallmentCents,
          linkedPaymentDueDay: cleanDueDay,
        },
      }

      if (isEditing && obligationToEdit) {
        updateObligation(obligationToEdit.id, payload)
      } else {
        addObligation(payload)
      }
    }

    onClose()
  }

  // Lock background scroll & handle Escape while modal is open
  React.useEffect(() => {
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isCategoryModalOpen && !isContactModalOpen) onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [onClose, isCategoryModalOpen, isContactModalOpen])

  // Consistent input styling classes across the entire modal
  const inputClass =
    'w-full h-11 px-3.5 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-text'
  const selectClass =
    'w-full h-11 px-3 py-2 bg-slate-950 border border-slate-700 rounded-xl text-white text-sm focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500/40 transition cursor-pointer'

  return (
    <>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="obligation-form-modal-title"
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-950/80 backdrop-blur-md"
      >
        <div className="w-full sm:max-w-2xl max-h-[92vh] sm:max-h-[88vh] rounded-t-2xl sm:rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl flex flex-col">
          {/* Header */}
          <div className="flex justify-between items-center px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-800 flex-shrink-0">
            <div>
              <h2
                id="obligation-form-modal-title"
                className="text-lg sm:text-xl font-bold text-white"
              >
                {isEditing
                  ? 'Editar Obligación Financiera'
                  : isCloning
                    ? 'Clonar Obligación Financiera'
                    : 'Nueva Obligación Financiera'}
              </h2>
              {isCloning && (
                <p className="text-xs text-slate-400 mt-0.5">
                  Crea una nueva obligación basada en una existente con sus datos prellenados.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar modal"
              className="min-h-[44px] min-w-[44px] text-slate-400 hover:text-white text-lg font-semibold cursor-pointer flex items-center justify-center rounded-xl hover:bg-slate-800 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          {/* Top Segmented Tabs */}
          <div className="px-5 sm:px-6 pt-4 pb-3 border-b border-slate-800/80 bg-slate-950/40">
            <p className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Tipo de Registro
            </p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSelectTab('EXPENSE')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                  activeType === 'EXPENSE'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 shadow-sm'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800/60'
                }`}
              >
                <span>💡</span> Gasto Recurrente & Puntual
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('DEBT')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                  activeType === 'DEBT'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800/60'
                }`}
              >
                <span>🏦</span> Deuda Financiera
              </button>
              <button
                type="button"
                onClick={() => handleSelectTab('P2P_DEBT')}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 border ${
                  activeType === 'P2P_DEBT'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800/60'
                }`}
              >
                <span>👥</span> Entre Personas
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
            <div className="overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 space-y-4 flex-1">
              {/* Category & Subcategory Row */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <div>
                  <div className="flex justify-between items-center h-6 mb-1.5">
                    <label
                      htmlFor="obligation-form-category"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Categoría
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsCategoryModalOpen(true)}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 hover:underline cursor-pointer flex items-center transition"
                    >
                      + Nueva categoría
                    </button>
                  </div>
                  <select
                    id="obligation-form-category"
                    aria-label="Categoría"
                    value={categoryId}
                    onChange={handleCategorySelectChange}
                    required
                    className={selectClass}
                  >
                    <option value="" disabled>
                      Selecciona una categoría...
                    </option>
                    {categoryList.map(cat => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                    <option value="__NEW_CATEGORY__" className="text-emerald-400 font-medium">
                      + Crear nueva categoría...
                    </option>
                  </select>
                </div>

                {activeType !== 'P2P_DEBT' && (
                  <div>
                    <div className="flex items-center h-6 mb-1.5">
                      <label
                        htmlFor="obligation-form-subcategory"
                        className="block text-xs font-medium text-slate-300"
                      >
                        {activeType === 'EXPENSE'
                          ? 'Servicio / Proveedor'
                          : 'Institución / Subcategoría'}
                      </label>
                    </div>
                    <input
                      id="obligation-form-subcategory"
                      type="text"
                      value={subcategory}
                      onChange={e => setSubcategory(e.target.value)}
                      required
                      placeholder={
                        activeType === 'EXPENSE'
                          ? 'Ej. Enel, VTR, Netflix, Arriendo'
                          : 'Ej. Banco Estado - Crédito Hipotecario'
                      }
                      className={inputClass}
                    />
                  </div>
                )}
              </div>

              {/* ─── TAB 1: GASTO RECURRENTE & PUNTUAL ─── */}
              {activeType === 'EXPENSE' && (
                <div className="space-y-4">
                  {/* Expense Cadence Selector */}
                  <div>
                    <p className="block text-xs font-medium text-slate-300 mb-1.5">
                      Modalidad del Gasto
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() => handleExpenseCadenceChange('INDEFINITE')}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                          expenseCadence === 'INDEFINITE'
                            ? 'bg-sky-500/15 border-sky-500/50 text-white shadow-sm ring-1 ring-sky-500/30'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs text-sky-300">
                          <span>🔄</span> Recurrente Continuo
                        </div>
                        <span className="text-[11px] text-slate-400 leading-tight">
                          Luz, agua, internet, arriendo, streaming (mes a mes)
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExpenseCadenceChange('MOMENTARY')}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                          expenseCadence === 'MOMENTARY'
                            ? 'bg-violet-500/15 border-violet-500/50 text-white shadow-sm ring-1 ring-violet-500/30'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs text-violet-300">
                          <span>⚡</span> Momentáneo / Puntual
                        </div>
                        <span className="text-[11px] text-slate-400 leading-tight">
                          Cuenta atrasada, deuda puntual, gasto de 1 solo mes
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleExpenseCadenceChange('FIXED_MONTHS')}
                        className={`p-3 rounded-xl border text-left transition cursor-pointer flex flex-col gap-1 ${
                          expenseCadence === 'FIXED_MONTHS'
                            ? 'bg-teal-500/15 border-teal-500/50 text-white shadow-sm ring-1 ring-teal-500/30'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-900'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-semibold text-xs text-teal-300">
                          <span>🗓️</span> Plazo Acotado
                        </div>
                        <span className="text-[11px] text-slate-400 leading-tight">
                          Duración definida por N meses (ej. 3, 6, 12 meses)
                        </span>
                      </button>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center h-6 mb-1.5">
                      <label
                        htmlFor="obl-exp-detail"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Detalle / Descripción
                      </label>
                    </div>
                    <input
                      id="obl-exp-detail"
                      type="text"
                      value={detail}
                      onChange={e => setDetail(e.target.value)}
                      placeholder={
                        expenseCadence === 'MOMENTARY'
                          ? 'Ej. Luz periodo agosto pendiente de pago'
                          : 'Ej. Plan hogar fibra óptica 500MB'
                      }
                      className={inputClass}
                    />
                  </div>

                  <div
                    className={`grid grid-cols-1 ${expenseCadence === 'FIXED_MONTHS' ? 'sm:grid-cols-2' : 'sm:grid-cols-1'} gap-4 items-start`}
                  >
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-exp-amount"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {expenseCadence === 'MOMENTARY'
                            ? 'Monto a Pagar (CLP)'
                            : 'Monto Mensual Estimado (CLP)'}
                        </label>
                      </div>
                      <input
                        id="obl-exp-amount"
                        type="number"
                        min={0}
                        value={installmentAmount || ''}
                        onChange={e => handleExpenseAmountChange(Number(e.target.value))}
                        required
                        placeholder="Ej. 29990"
                        className={inputClass}
                      />
                    </div>

                    {expenseCadence === 'FIXED_MONTHS' && (
                      <div>
                        <div className="flex items-center h-6 mb-1.5">
                          <label
                            htmlFor="obl-exp-months"
                            className="block text-xs font-medium text-teal-300"
                          >
                            Cantidad de Meses
                          </label>
                        </div>
                        <input
                          id="obl-exp-months"
                          type="number"
                          min={2}
                          max={60}
                          value={fixedMonthsCount}
                          onChange={e => handleFixedMonthsCountChange(Number(e.target.value) || 2)}
                          required
                          className={inputClass}
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div>
                      <div className="flex items-center justify-between h-6 mb-1.5">
                        <label
                          htmlFor="obl-exp-due-day"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {expenseCadence === 'MOMENTARY'
                            ? 'Día de Pago / Vencimiento'
                            : 'Día de Pago Mensual'}
                        </label>
                        <select
                          aria-label="Regla de día de pago"
                          value={dueRuleKind}
                          onChange={e =>
                            setDueRuleKind(e.target.value as 'FIXED_DAY' | 'LAST_BUSINESS_DAY')
                          }
                          className="text-[11px] bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-300 cursor-pointer"
                        >
                          <option value="FIXED_DAY">Día Fijo</option>
                          <option value="LAST_BUSINESS_DAY">Último Día Hábil</option>
                        </select>
                      </div>
                      {dueRuleKind === 'FIXED_DAY' ? (
                        <div className="space-y-2">
                          <input
                            id="obl-exp-due-day"
                            type="number"
                            min={1}
                            max={31}
                            value={dueDay}
                            onChange={e => setDueDay(Number(e.target.value))}
                            required
                            className={inputClass}
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400">
                              Si cae en fin de semana/feriado:
                            </span>
                            <select
                              aria-label="Ajuste por fin de semana o feriado"
                              value={dueRuleShift}
                              onChange={e =>
                                setDueRuleShift(
                                  e.target.value as 'NONE' | 'NEXT_BUSINESS' | 'PREV_BUSINESS',
                                )
                              }
                              className="text-[10px] bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-300 cursor-pointer"
                            >
                              <option value="NONE">Sin cambio</option>
                              <option value="NEXT_BUSINESS">Siguiente día hábil</option>
                              <option value="PREV_BUSINESS">Día hábil anterior</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="h-10 flex items-center px-3 rounded-xl border border-dashed border-teal-500/40 bg-teal-500/10 text-teal-300 text-xs">
                          💼 Último día hábil del mes (salta fines de semana y feriados)
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-exp-start-date"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {expenseCadence === 'MOMENTARY' ? 'Fecha del Compromiso' : 'Fecha Inicio'}
                        </label>
                      </div>
                      <input
                        id="obl-exp-start-date"
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="p-3.5 rounded-xl bg-sky-950/30 border border-sky-800/40 text-xs text-sky-300/90 space-y-1">
                    <div className="font-semibold text-sky-200">
                      {expenseCadence === 'MOMENTARY'
                        ? 'Compromiso Momentáneo:'
                        : 'Proyección de Gasto:'}
                    </div>
                    <div>
                      {expenseCadence === 'MOMENTARY' ? (
                        <>
                          Se registrará como un compromiso puntual de{' '}
                          <span className="font-bold text-white">
                            {formatCLP(toMoney(installmentAmount))}
                          </span>{' '}
                          para el período de{' '}
                          <span className="font-bold text-white">{startDate.slice(0, 7)}</span> (1
                          solo pago, no recurrente).
                        </>
                      ) : expenseCadence === 'FIXED_MONTHS' ? (
                        <>
                          Se proyectarán{' '}
                          <span className="font-bold text-white">{fixedMonthsCount} meses</span> de{' '}
                          <span className="font-bold text-white">
                            {formatCLP(toMoney(installmentAmount))}
                          </span>{' '}
                          cada uno el día <span className="font-bold text-white">{dueDay}</span>.
                          Total compromiso:{' '}
                          <span className="font-bold text-white">
                            {formatCLP(toMoney(installmentAmount * fixedMonthsCount))}
                          </span>
                          .
                        </>
                      ) : (
                        <>
                          Se proyectará mensualmente un cargo continuo de{' '}
                          <span className="font-bold text-white">
                            {formatCLP(toMoney(installmentAmount))}
                          </span>{' '}
                          el día <span className="font-bold text-white">{dueDay}</span> de cada mes.
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* ─── TAB 2: DEUDA FINANCIERA ─── */}
              {activeType === 'DEBT' && (
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center h-6 mb-1.5">
                      <label
                        htmlFor="obl-debt-detail"
                        className="block text-xs font-medium text-slate-300"
                      >
                        Detalle / Descripción
                      </label>
                    </div>
                    <input
                      id="obl-debt-detail"
                      type="text"
                      value={detail}
                      onChange={e => setDetail(e.target.value)}
                      placeholder="Ej. Cuota crédito de consumo"
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-total"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Monto Total Deuda (CLP)
                        </label>
                      </div>
                      <input
                        id="obl-debt-total"
                        type="number"
                        min={0}
                        value={totalAmount || ''}
                        onChange={e => handleTotalAmountChange(Number(e.target.value))}
                        required
                        placeholder="Ej. 12000000"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-installment"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Monto por Cuota (CLP)
                        </label>
                      </div>
                      <input
                        id="obl-debt-installment"
                        type="number"
                        min={0}
                        value={installmentAmount || ''}
                        onChange={e => setInstallmentAmount(Number(e.target.value))}
                        required
                        placeholder="Ej. 250000"
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-rate"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Tasa Anual / CAE %{' '}
                          <span className="text-[10px] text-slate-400 font-normal">(Opcional)</span>
                        </label>
                      </div>
                      <input
                        id="obl-debt-rate"
                        type="number"
                        step="0.01"
                        min={0}
                        max={100}
                        value={annualRate === '' ? '' : annualRate}
                        onChange={e =>
                          setAnnualRate(e.target.value === '' ? '' : Number(e.target.value))
                        }
                        placeholder="Ej. 18.5"
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Cuotas: Total, Pagadas y Próxima Cuota */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-total-inst"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Total Cuotas
                        </label>
                      </div>
                      <input
                        id="obl-debt-total-inst"
                        type="number"
                        min={1}
                        max={600}
                        value={totalInstallments}
                        onChange={e => handleTotalInstallmentsChange(Number(e.target.value))}
                        required
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-paid-inst"
                          className="block text-xs font-medium text-emerald-400"
                        >
                          Cuotas Pagadas
                        </label>
                      </div>
                      <input
                        id="obl-debt-paid-inst"
                        type="number"
                        min={0}
                        max={totalInstallments - 1}
                        value={paidCount}
                        onChange={e => handlePaidInstallmentsChange(Number(e.target.value))}
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-current-inst"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Próxima Cuota (Actual)
                        </label>
                      </div>
                      <input
                        id="obl-debt-current-inst"
                        type="number"
                        min={1}
                        max={totalInstallments}
                        value={currentInstallment}
                        onChange={e => handleCurrentInstallmentChange(Number(e.target.value))}
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Día de pago y Fecha de inicio */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <div className="flex items-center justify-between h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-due-day"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Día de Pago
                        </label>
                        <select
                          aria-label="Regla de día de pago"
                          value={dueRuleKind}
                          onChange={e =>
                            setDueRuleKind(e.target.value as 'FIXED_DAY' | 'LAST_BUSINESS_DAY')
                          }
                          className="text-[11px] bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-300 cursor-pointer"
                        >
                          <option value="FIXED_DAY">Día Fijo</option>
                          <option value="LAST_BUSINESS_DAY">Último Día Hábil</option>
                        </select>
                      </div>
                      {dueRuleKind === 'FIXED_DAY' ? (
                        <div className="space-y-2">
                          <input
                            id="obl-debt-due-day"
                            type="number"
                            min={1}
                            max={31}
                            value={dueDay}
                            onChange={e => setDueDay(Number(e.target.value))}
                            required
                            className={inputClass}
                          />
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] text-slate-400">
                              Si cae en fin de semana/feriado:
                            </span>
                            <select
                              aria-label="Ajuste por fin de semana o feriado"
                              value={dueRuleShift}
                              onChange={e =>
                                setDueRuleShift(
                                  e.target.value as 'NONE' | 'NEXT_BUSINESS' | 'PREV_BUSINESS',
                                )
                              }
                              className="text-[10px] bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-slate-300 cursor-pointer"
                            >
                              <option value="NONE">Sin cambio</option>
                              <option value="NEXT_BUSINESS">Siguiente día hábil</option>
                              <option value="PREV_BUSINESS">Día hábil anterior</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="h-10 flex items-center px-3 rounded-xl border border-dashed border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs">
                          💼 Último día hábil del mes (salta fines de semana y feriados)
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-debt-start-date"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Fecha Inicio (Cuota 1)
                        </label>
                      </div>
                      <input
                        id="obl-debt-start-date"
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Proyección Completa */}
                  <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 space-y-2">
                    <div className="font-semibold text-slate-200 flex justify-between items-center pb-1.5 border-b border-slate-800/80">
                      <span>Resumen de Cuotas y Amortización:</span>
                      <span className="text-emerald-400 font-bold">
                        {paidCount} pagadas / {pendingCount} pendientes ({totalInstallments} total)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        Monto ya pagado:{' '}
                        <span className="text-slate-200 font-medium">
                          {formatCLP(toMoney(paidCount * installmentAmount))}
                        </span>
                      </div>
                      <div>
                        Saldo restante por pagar:{' '}
                        <span className="text-amber-300 font-bold">
                          {formatCLP(toMoney(pendingCount * installmentAmount))}
                        </span>
                      </div>
                    </div>

                    <div className="pt-1.5 border-t border-slate-800/60 text-[11px] text-slate-400 flex flex-col sm:flex-row justify-between gap-1">
                      <div>
                        Próximo vencimiento (Cuota #{currentInstallment}):{' '}
                        <span className="text-white font-medium">
                          {computeDueDate(startDate, currentInstallment - 1, dueDay)}
                        </span>
                      </div>
                      <div>
                        Fin del crédito (Cuota #{totalInstallments}):{' '}
                        <span className="text-white font-medium">
                          {computeDueDate(startDate, totalInstallments - 1, dueDay)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── TAB 3: ENTRE PERSONAS (P2P) ─── */}
              {activeType === 'P2P_DEBT' && (
                <div className="space-y-4">
                  {/* P2P Sub-role Selector grouped by direction */}
                  <div className="space-y-2">
                    <div className="flex items-center h-6">
                      <p className="block text-xs font-medium text-slate-300">
                        Situación con la persona
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-xl bg-amber-950/20 border border-amber-500/20 space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 px-0.5">
                          Me deben (Por cobrar)
                        </div>
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            aria-pressed={p2pRole === 'LENT_MY_CARD'}
                            onClick={() => handleSelectP2PRole('LENT_MY_CARD')}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer text-left flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                              p2pRole === 'LENT_MY_CARD'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-500/60 shadow-sm ring-1 ring-amber-500/30'
                                : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:bg-slate-900'
                            }`}
                          >
                            <span aria-hidden="true" className="text-base">
                              💳
                            </span>
                            <span className="flex flex-col">
                              <span className="font-semibold leading-tight">
                                Presté mi tarjeta
                              </span>
                              <span className="text-[10px] text-slate-400 font-normal leading-tight">
                                Compraron con mi tarjeta
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={p2pRole === 'DIRECT_LOAN_GIVEN'}
                            onClick={() => handleSelectP2PRole('DIRECT_LOAN_GIVEN')}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer text-left flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                              p2pRole === 'DIRECT_LOAN_GIVEN'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-500/60 shadow-sm ring-1 ring-amber-500/30'
                                : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:bg-slate-900'
                            }`}
                          >
                            <span aria-hidden="true" className="text-base">
                              🤝
                            </span>
                            <span className="flex flex-col">
                              <span className="font-semibold leading-tight">Presté dinero</span>
                              <span className="text-[10px] text-slate-400 font-normal leading-tight">
                                Préstamo directo otorgado
                              </span>
                            </span>
                          </button>
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-rose-950/20 border border-rose-500/20 space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-rose-300 px-0.5">
                          A quién le debo (Por pagar)
                        </div>
                        <div className="space-y-1.5">
                          <button
                            type="button"
                            aria-pressed={p2pRole === 'USED_THEIR_CARD'}
                            onClick={() => handleSelectP2PRole('USED_THEIR_CARD')}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer text-left flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                              p2pRole === 'USED_THEIR_CARD'
                                ? 'bg-rose-500/20 text-rose-200 border-rose-500/60 shadow-sm ring-1 ring-rose-500/30'
                                : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:bg-slate-900'
                            }`}
                          >
                            <span aria-hidden="true" className="text-base">
                              🛍️
                            </span>
                            <span className="flex flex-col">
                              <span className="font-semibold leading-tight">
                                Usé tarjeta ajena
                              </span>
                              <span className="text-[10px] text-slate-400 font-normal leading-tight">
                                Compré con tarjeta de otro
                              </span>
                            </span>
                          </button>
                          <button
                            type="button"
                            aria-pressed={p2pRole === 'DIRECT_LOAN_TAKEN'}
                            onClick={() => handleSelectP2PRole('DIRECT_LOAN_TAKEN')}
                            className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-medium border transition cursor-pointer text-left flex items-center gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                              p2pRole === 'DIRECT_LOAN_TAKEN'
                                ? 'bg-rose-500/20 text-rose-200 border-rose-500/60 shadow-sm ring-1 ring-rose-500/30'
                                : 'bg-slate-950/80 text-slate-400 border-slate-800 hover:bg-slate-900'
                            }`}
                          >
                            <span aria-hidden="true" className="text-base">
                              💸
                            </span>
                            <span className="flex flex-col">
                              <span className="font-semibold leading-tight">
                                Me prestaron dinero
                              </span>
                              <span className="text-[10px] text-slate-400 font-normal leading-tight">
                                Préstamo directo recibido
                              </span>
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Person & Card Details */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                    <div>
                      <div className="flex justify-between items-center h-6 mb-1.5 gap-2">
                        <label
                          htmlFor="obl-p2p-third-party"
                          className={`block text-xs font-semibold truncate ${
                            isP2PPayableRole ? 'text-rose-300' : 'text-amber-300'
                          }`}
                        >
                          {isP2PPayableRole ? '¿A quién le debes?' : '¿Quién te debe?'}
                        </label>
                        <button
                          type="button"
                          onClick={() => setIsContactModalOpen(true)}
                          className="text-[11px] text-emerald-400 hover:text-emerald-300 hover:underline cursor-pointer flex items-center transition shrink-0"
                        >
                          + Nuevo acreedor / persona
                        </button>
                      </div>
                      <select
                        id="obl-p2p-third-party"
                        value={selectedContactId}
                        onChange={handleContactSelectChange}
                        required
                        className={selectClass}
                      >
                        <option value="" disabled>
                          {isP2PPayableRole
                            ? 'Selecciona a quién le debes...'
                            : 'Selecciona quién te debe...'}
                        </option>
                        {selectedContactId === '__LEGACY__' && legacyThirdPartyName && (
                          <option value="__LEGACY__">
                            {legacyThirdPartyName} (sin registrar)
                          </option>
                        )}
                        {contactList.map(contact => (
                          <option key={contact.id} value={contact.id}>
                            {formatContactLabel(contact)}
                          </option>
                        ))}
                        <option value="__NEW_CONTACT__" className="text-emerald-400 font-medium">
                          + Registrar nueva persona / acreedor...
                        </option>
                      </select>
                      {contactList.length === 0 && selectedContactId !== '__LEGACY__' && (
                        <div className="mt-1.5 text-[11px] text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>Aún no tienes personas registradas.</span>
                          <button
                            type="button"
                            onClick={() => setIsContactModalOpen(true)}
                            className="text-emerald-400 hover:text-emerald-300 underline font-medium cursor-pointer"
                          >
                            Registrar ahora
                          </button>
                        </div>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-card-issuer"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {p2pRole === 'LENT_MY_CARD'
                            ? 'Tarjeta de crédito utilizada'
                            : p2pRole === 'USED_THEIR_CARD'
                              ? 'Tarjeta de origen del titular'
                              : 'Medio / Cuenta (Opcional)'}
                        </label>
                      </div>
                      <input
                        id="obl-p2p-card-issuer"
                        type="text"
                        value={cardIssuer}
                        onChange={e => setCardIssuer(e.target.value)}
                        placeholder={
                          isP2PCard
                            ? 'Ej. CMR Falabella, Santander Visa'
                            : 'Ej. Transferencia, Efectivo, Cuenta RUT'
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center h-6 mb-1.5">
                      <label
                        htmlFor="obl-p2p-product"
                        className="block text-xs font-medium text-slate-300"
                      >
                        {isP2PCard
                          ? 'Producto / Descripción de la compra'
                          : 'Motivo / Concepto del préstamo'}
                      </label>
                    </div>
                    <input
                      id="obl-p2p-product"
                      type="text"
                      value={productDescription}
                      onChange={e => {
                        setProductDescription(e.target.value)
                        setDetail(e.target.value)
                      }}
                      required
                      placeholder={
                        isP2PCard
                          ? 'Ej. Smart TV Samsung 55 en 12 cuotas'
                          : 'Ej. Préstamo personal, arreglo de auto'
                      }
                      className={inputClass}
                    />
                  </div>

                  {/* Capital & Interest Breakdown for Direct Loans */}
                  {!isP2PCard && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                      <div>
                        <div className="flex items-center h-6 mb-1.5">
                          <label
                            htmlFor="obl-p2p-principal"
                            className="block text-xs font-medium text-slate-300"
                          >
                            Capital / Monto Prestado (CLP)
                          </label>
                        </div>
                        <input
                          id="obl-p2p-principal"
                          type="number"
                          min={0}
                          value={principalAmount || ''}
                          onChange={e => handlePrincipalAmountChange(Number(e.target.value))}
                          placeholder="Ej. 500000"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <div className="flex items-center h-6 mb-1.5">
                          <label
                            htmlFor="obl-p2p-interest"
                            className="block text-xs font-medium text-slate-300"
                          >
                            Intereses Acordados (CLP)
                          </label>
                        </div>
                        <input
                          id="obl-p2p-interest"
                          type="number"
                          min={0}
                          value={interestAmount || ''}
                          onChange={e => handleInterestAmountChange(Number(e.target.value))}
                          placeholder="Ej. 300000 (opcional)"
                          className={inputClass}
                        />
                      </div>
                    </div>
                  )}

                  {/* Two-Way Monto Total & Cuota Mensual Base */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-total"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {isP2PCard
                            ? 'Monto Total Producto / Compra (CLP)'
                            : 'Monto Total del Préstamo (CLP)'}
                        </label>
                      </div>
                      <input
                        id="obl-p2p-total"
                        type="number"
                        min={0}
                        value={totalAmount || ''}
                        onChange={e => handleP2PTotalAmountChange(Number(e.target.value))}
                        required
                        placeholder={isP2PCard ? 'Ej. 839990' : 'Ej. 500000'}
                        className={inputClass}
                      />
                    </div>

                    {isVariableDirectLoan ? (
                      <div>
                        <div className="flex items-center h-6 mb-1.5">
                          <span className="block text-xs font-medium text-slate-300">
                            Suma cuotas configuradas
                          </span>
                        </div>
                        <div
                          className={`h-11 px-3.5 rounded-xl border flex items-center justify-between text-xs font-mono ${
                            variableValidation.isValid
                              ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                              : variableValidation.differenceCents > 0
                                ? 'bg-amber-500/10 border-amber-500/40 text-amber-300'
                                : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
                          }`}
                        >
                          <span className="font-bold text-sm">
                            {formatCLP(toMoney(variableValidation.sumCents))}
                          </span>
                          <span className="text-[11px] font-sans font-semibold">
                            {variableValidation.isValid
                              ? '✓ Cuadradas'
                              : variableValidation.differenceCents > 0
                                ? `Faltan ${formatCLP(toMoney(variableValidation.differenceCents))}`
                                : `Excede ${formatCLP(toMoney(Math.abs(variableValidation.differenceCents)))}`}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="flex items-center h-6 mb-1.5">
                          <label
                            htmlFor="obl-p2p-base-installment"
                            className="block text-xs font-medium text-slate-300"
                          >
                            {isP2PCard ? 'Cuota Base Producto (CLP)' : 'Monto por Cuota (CLP)'}
                          </label>
                        </div>
                        <input
                          id="obl-p2p-base-installment"
                          type="number"
                          min={0}
                          value={baseInstallmentAmount || ''}
                          onChange={e => handleP2PBaseInstallmentChange(Number(e.target.value))}
                          required
                          placeholder={isP2PCard ? 'Ej. 209998' : 'Ej. 45000'}
                          className={inputClass}
                        />
                      </div>
                    )}
                  </div>

                  {/* Modalidad de Cuotas for Direct Loans */}
                  {!isP2PCard && (
                    <div className="space-y-2">
                      <span className="block text-xs font-medium text-slate-300">
                        Modalidad de Cuotas
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          aria-pressed={scheduleMode === 'FIXED'}
                          onClick={() => handleSelectScheduleMode('FIXED')}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            scheduleMode === 'FIXED'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 shadow-sm'
                              : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:bg-slate-900'
                          }`}
                        >
                          <span aria-hidden="true">📊</span> Cuotas Fijas
                        </button>
                        <button
                          type="button"
                          aria-pressed={scheduleMode === 'VARIABLE'}
                          onClick={() => handleSelectScheduleMode('VARIABLE')}
                          className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                            scheduleMode === 'VARIABLE'
                              ? isP2PPayableRole
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 shadow-sm'
                                : 'bg-amber-500/20 text-amber-300 border-amber-500/50 shadow-sm'
                              : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:bg-slate-900'
                          }`}
                        >
                          <span aria-hidden="true">🎚️</span> Cuotas Variables
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cuotas: Total, Pagadas/Cobradas y Próxima Cuota */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-total-inst"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Total Cuotas
                        </label>
                      </div>
                      <input
                        id="obl-p2p-total-inst"
                        type="number"
                        min={1}
                        max={600}
                        value={totalInstallments}
                        onChange={e => handleTotalInstallmentsChange(Number(e.target.value))}
                        required
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-paid-inst"
                          className={`block text-xs font-medium ${
                            isP2PPayableRole ? 'text-rose-400' : 'text-amber-400'
                          }`}
                        >
                          {isP2PReceivableRole ? 'Cuotas Cobradas' : 'Cuotas Pagadas'}
                        </label>
                      </div>
                      <input
                        id="obl-p2p-paid-inst"
                        type="number"
                        min={0}
                        max={totalInstallments - 1}
                        value={paidCount}
                        onChange={e => handlePaidInstallmentsChange(Number(e.target.value))}
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-current-inst"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Próxima Cuota (Actual)
                        </label>
                      </div>
                      <input
                        id="obl-p2p-current-inst"
                        type="number"
                        min={1}
                        max={totalInstallments}
                        value={currentInstallment}
                        onChange={e => handleCurrentInstallmentChange(Number(e.target.value))}
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Día de cobro/pago y Fecha de inicio */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-due-day"
                          className="block text-xs font-medium text-slate-300"
                        >
                          {isP2PReceivableRole ? 'Día de Cobro' : 'Día de Pago'}
                        </label>
                      </div>
                      <input
                        id="obl-p2p-due-day"
                        type="number"
                        min={1}
                        max={31}
                        value={dueDay}
                        onChange={e => setDueDay(Number(e.target.value))}
                        required
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <div className="flex items-center h-6 mb-1.5">
                        <label
                          htmlFor="obl-p2p-start-date"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Fecha Inicio (Cuota 1)
                        </label>
                      </div>
                      <input
                        id="obl-p2p-start-date"
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        required
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Variable Schedule Editor for Direct Loans */}
                  {isVariableDirectLoan && (
                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-slate-200">
                            Detalle de Cuotas Variables ({totalInstallments})
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Ingresa el monto exacto de cada cuota; la suma debe cuadrar con el total
                            del préstamo.
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleSplitEqually}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-medium border border-slate-700 cursor-pointer transition"
                          >
                            Repartir en partes iguales
                          </button>
                          {canRebalanceLast && (
                            <button
                              type="button"
                              onClick={handleRebalanceLast}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 text-[11px] font-semibold border border-amber-500/40 cursor-pointer transition"
                            >
                              Ajustar última cuota
                            </button>
                          )}
                          {variableValidation.differenceCents !== 0 &&
                            variableValidation.sumCents > 0 && (
                              <button
                                type="button"
                                onClick={handleUseSumAsTotal}
                                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 text-[11px] font-semibold border border-sky-500/40 cursor-pointer transition"
                              >
                                Usar suma como total
                              </button>
                            )}
                        </div>
                      </div>

                      {/* Reconciliation Banner */}
                      <div
                        className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
                          variableValidation.isValid
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                            : variableValidation.differenceCents > 0
                              ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                              : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                        }`}
                      >
                        <div className="space-y-0.5">
                          <div>
                            Total objetivo:{' '}
                            <strong className="font-mono text-white">
                              {formatCLP(toMoney(totalAmount))}
                            </strong>
                            {interestAmount > 0 && principalAmount > 0 && (
                              <span className="text-[11px] text-slate-300 ml-1.5">
                                (Cap. {formatCLP(toMoney(principalAmount))} + Int.{' '}
                                {formatCLP(toMoney(interestAmount))})
                              </span>
                            )}
                          </div>
                          <div>
                            Suma cuotas:{' '}
                            <strong className="font-mono text-white">
                              {formatCLP(toMoney(variableValidation.sumCents))}
                            </strong>
                          </div>
                        </div>
                        <span className="font-semibold text-xs px-2.5 py-1 rounded-full bg-slate-950/60 border border-current/20">
                          {variableValidation.isValid
                            ? '✓ Cuotas cuadradas'
                            : variableValidation.differenceCents > 0
                              ? `Faltan ${formatCLP(toMoney(variableValidation.differenceCents))}`
                              : variableValidation.differenceCents < 0
                                ? `Excede por ${formatCLP(toMoney(Math.abs(variableValidation.differenceCents)))}`
                                : 'Revisa montos de cuotas'}
                        </span>
                      </div>

                      {scheduleError && (
                        <div
                          role="alert"
                          className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs font-medium"
                        >
                          {scheduleError}
                        </div>
                      )}

                      <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                        {Array.from({ length: totalInstallments }, (_, idx) => {
                          const num = idx + 1
                          const amount = customInstallmentAmounts[idx] ?? 0
                          return (
                            <div
                              key={num}
                              className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80"
                            >
                              <div className="min-w-0">
                                <label
                                  htmlFor={`obl-p2p-custom-inst-${num}`}
                                  className="block text-xs font-semibold text-slate-200"
                                >
                                  Cuota #{num}
                                </label>
                                <span className="text-[10px] font-mono text-slate-400">
                                  Vence: {computeDueDate(startDate, idx, dueDay)}
                                </span>
                              </div>
                              <div className="w-40 sm:w-48 shrink-0">
                                <input
                                  id={`obl-p2p-custom-inst-${num}`}
                                  type="number"
                                  min={1}
                                  value={amount > 0 ? amount : ''}
                                  onChange={e =>
                                    handleCustomInstallmentChange(idx, Number(e.target.value))
                                  }
                                  placeholder="Monto CLP"
                                  className="w-full h-10 px-3 py-1.5 bg-slate-950 border border-slate-700 rounded-lg text-white text-sm font-mono text-right focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {/* Surcharges Section for LENT_MY_CARD */}
                  {p2pRole === 'LENT_MY_CARD' && (
                    <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                        <span>⚙️</span> Traspaso de Costos de Tarjeta (Opcional)
                      </div>

                      {/* Maintenance Fee */}
                      <div className="space-y-2">
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includeMaintenance}
                            onChange={e => setIncludeMaintenance(e.target.checked)}
                            className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="font-medium">
                            Traspasar Mantención / Administración Mensual
                          </span>
                        </label>

                        {includeMaintenance && (
                          <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                            <div>
                              <div className="flex items-center h-5 mb-1">
                                <label
                                  htmlFor="p2p-maintenance-fee"
                                  className="block text-[11px] text-slate-400"
                                >
                                  Monto Mantención
                                </label>
                              </div>
                              <input
                                id="p2p-maintenance-fee"
                                type="number"
                                min={0}
                                value={maintenanceFee || ''}
                                onChange={e => setMaintenanceFee(Number(e.target.value))}
                                className="w-full h-10 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs"
                              />
                            </div>
                            <div>
                              <div className="flex items-center h-5 mb-1">
                                <label
                                  htmlFor="p2p-maintenance-split-mode"
                                  className="block text-[11px] text-slate-400"
                                >
                                  Modo de cobro
                                </label>
                              </div>
                              <select
                                id="p2p-maintenance-split-mode"
                                value={maintenanceSplitMode}
                                onChange={e =>
                                  setMaintenanceSplitMode(e.target.value as MaintenanceSplitMode)
                                }
                                className="w-full h-10 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs cursor-pointer"
                              >
                                <option value="FULL">
                                  100% al tercero (+{formatCLP(toMoney(maintenanceFee))})
                                </option>
                                <option value="SPLIT_50_50">
                                  Dividir 50/50 (+
                                  {formatCLP(toMoney(Math.floor(maintenanceFee / 2)))})
                                </option>
                                <option value="CUSTOM_AMOUNT">Monto fijo personalizado</option>
                              </select>
                            </div>
                            {maintenanceSplitMode === 'CUSTOM_AMOUNT' && (
                              <div className="sm:col-span-2">
                                <div className="flex items-center h-5 mb-1">
                                  <label
                                    htmlFor="p2p-custom-maintenance"
                                    className="block text-[11px] text-slate-400"
                                  >
                                    Monto personalizado a traspasar (CLP)
                                  </label>
                                </div>
                                <input
                                  id="p2p-custom-maintenance"
                                  type="number"
                                  min={0}
                                  value={customMaintenance || ''}
                                  onChange={e => setCustomMaintenance(Number(e.target.value))}
                                  className="w-full h-10 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs"
                                />
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Commissions & ITE */}
                      <div className="space-y-2 pt-2 border-t border-slate-800/80">
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={includeCommission}
                            onChange={e => setIncludeCommission(e.target.checked)}
                            className="w-4 h-4 rounded text-amber-500 bg-slate-900 border-slate-700 focus:ring-amber-500 cursor-pointer"
                          />
                          <span className="font-medium">
                            Traspasar Impuestos / Comisiones del Banco (ITE, timbres)
                          </span>
                        </label>

                        {includeCommission && (
                          <div className="pl-6 grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                            <div>
                              <div className="flex items-center h-5 mb-1">
                                <label
                                  htmlFor="p2p-commission-amount"
                                  className="block text-[11px] text-slate-400"
                                >
                                  Total Comisión / Impuesto
                                </label>
                              </div>
                              <input
                                id="p2p-commission-amount"
                                type="number"
                                min={0}
                                value={commissionAmount || ''}
                                onChange={e => setCommissionAmount(Number(e.target.value))}
                                placeholder="Ej. 6000"
                                className="w-full h-10 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs"
                              />
                            </div>
                            <div>
                              <div className="flex items-center h-5 mb-1">
                                <label
                                  htmlFor="p2p-commission-mode"
                                  className="block text-[11px] text-slate-400"
                                >
                                  Cómo cobrarlo
                                </label>
                              </div>
                              <select
                                id="p2p-commission-mode"
                                value={commissionMode}
                                onChange={e => setCommissionMode(e.target.value as CommissionMode)}
                                className="w-full h-10 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-white text-xs cursor-pointer"
                              >
                                <option value="SPREAD_ACROSS_INSTALLMENTS">
                                  Prorrateado en las cuotas (+
                                  {formatCLP(
                                    toMoney(
                                      Math.floor(commissionAmount / Math.max(1, totalInstallments)),
                                    ),
                                  )}
                                  /mes)
                                </option>
                                <option value="FIRST_INSTALLMENT_ONLY">En la primera cuota</option>
                              </select>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Live Calculation Banner */}
                      <div className="mt-3 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs space-y-1">
                        <div className="text-amber-300 font-semibold flex justify-between items-center">
                          <span>Total mensual a cobrar al tercero:</span>
                          <span className="text-sm font-bold text-white">
                            {formatCLP(p2pBreakdown.totalMonthlyChargeCents)} / mes
                          </span>
                        </div>
                        <div className="text-slate-400 text-[11px]">
                          Cuota producto: {formatCLP(p2pBreakdown.baseAmountCents)}
                          {includeMaintenance &&
                            ` + Mantención: ${formatCLP(p2pBreakdown.maintenanceSurchargeCents)}`}
                          {includeCommission &&
                            ` + Comisión: ${formatCLP(p2pBreakdown.commissionSurchargeCents)}`}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Proyección Preview */}
                  <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 space-y-2">
                    <div className="font-semibold text-slate-200 flex justify-between items-center pb-1.5 border-b border-slate-800/80">
                      <span>
                        {isP2PPayableRole
                          ? 'Proyección de Deuda (A quién le debo):'
                          : 'Proyección por Cobrar (Me deben):'}
                      </span>
                      <span
                        className={`font-bold ${isP2PPayableRole ? 'text-rose-400' : 'text-amber-400'}`}
                      >
                        {paidCount} {isP2PReceivableRole ? 'cobradas' : 'pagadas'} / {pendingCount}{' '}
                        pendientes ({totalInstallments} total)
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div>
                        {isP2PReceivableRole ? 'Monto ya cobrado:' : 'Monto ya pagado:'}{' '}
                        <span className="text-slate-200 font-medium">
                          {formatCLP(
                            toMoney(
                              isVariableDirectLoan
                                ? variablePaidTotal
                                : paidCount * p2pBreakdown.totalMonthlyChargeCents,
                            ),
                          )}
                        </span>
                      </div>
                      <div>
                        {isP2PReceivableRole
                          ? 'Saldo restante por cobrar:'
                          : 'Saldo restante por pagar:'}{' '}
                        <span
                          className={`font-bold ${isP2PPayableRole ? 'text-rose-300' : 'text-amber-300'}`}
                        >
                          {formatCLP(
                            toMoney(
                              isVariableDirectLoan
                                ? variablePendingTotal
                                : pendingCount * p2pBreakdown.totalMonthlyChargeCents,
                            ),
                          )}
                        </span>
                      </div>
                    </div>
                    {!isP2PCard && interestAmount > 0 && (
                      <div className="text-[11px] text-slate-300">
                        Capital: <span className="font-mono">{formatCLP(toMoney(principalAmount))}</span>{' '}
                        + Intereses:{' '}
                        <span className="font-mono text-amber-300">
                          {formatCLP(toMoney(interestAmount))}
                        </span>{' '}
                        = Total:{' '}
                        <span className="font-mono font-semibold text-white">
                          {formatCLP(toMoney(totalAmount))}
                        </span>
                      </div>
                    )}

                    <div className="pt-1.5 border-t border-slate-800/60 text-[11px] text-slate-400 flex flex-col sm:flex-row justify-between gap-1">
                      <div>
                        Próximo vencimiento (Cuota #{currentInstallment}):{' '}
                        <span className="text-white font-medium">
                          {computeDueDate(startDate, currentInstallment - 1, dueDay)}
                        </span>
                      </div>
                      <div>
                        Fin (Cuota #{totalInstallments}):{' '}
                        <span className="text-white font-medium">
                          {computeDueDate(startDate, totalInstallments - 1, dueDay)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Buttons */}
            <div className="flex items-center justify-end gap-3 px-5 py-4 sm:px-6 sm:py-4 border-t border-slate-800 bg-slate-900/90 flex-shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-sm text-slate-300 cursor-pointer transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-semibold text-white cursor-pointer shadow-lg transition ${
                  activeType === 'EXPENSE'
                    ? 'bg-sky-600 hover:bg-sky-500'
                    : activeType === 'P2P_DEBT'
                      ? isP2PPayableRole
                        ? 'bg-rose-600 hover:bg-rose-500'
                        : 'bg-amber-600 hover:bg-amber-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                }`}
              >
                {isEditing
                  ? 'Guardar Cambios'
                  : isCloning
                    ? 'Clonar y Crear Obligación'
                    : 'Guardar Obligación'}
              </button>
            </div>
          </form>
        </div>
      </div>

      {isCategoryModalOpen && (
        <CategorySettingsModal
          onClose={() => setIsCategoryModalOpen(false)}
          onCategoryCreated={newCat => {
            setCategoryId(newCat.id)
            setIsCategoryModalOpen(false)
          }}
        />
      )}

      {isContactModalOpen && (
        <ContactSettingsModal
          onClose={() => setIsContactModalOpen(false)}
          onContactSelected={contact => {
            setSelectedContactId(contact.id)
            setThirdPartyName(contact.name)
            setSubcategory(contact.name)
            setIsContactModalOpen(false)
          }}
        />
      )}
    </>
  )
}
