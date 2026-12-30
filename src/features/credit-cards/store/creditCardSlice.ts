import { create } from 'zustand'
import type {
  CreditCardAccount,
  CreditCardPlastic,
  CreditCardPurchase,
  CreditCardsStore,
  ThirdPartyRepayment,
  UUID,
  ISODate,
} from '@/shared/types/domain'
import { toMoney, addMoney } from '@/shared/types/money'
import { calculateBillingPeriod, calculateRepaymentStatus } from '../utils/cycleCalculators'
import { useSyncStore } from '@/features/sync/store/syncSlice'
import { getLocalISODate } from '@/shared/utils/date'

export interface CreateAccountDTO {
  institution: string
  accountName: string
  creditLimitCents: number
  hasInternationalLimit?: boolean | undefined
  internationalCreditLimitUSD?: number | undefined
  monthlyMaintenanceFeeCents?: number | undefined
  monthlyMaintenanceFeeCurrency?: 'CLP' | 'UF' | undefined
  monthlyMaintenanceFeeAmount?: number | undefined
  maintenanceFeeWaiverThresholdCents?: number | undefined
  closingDay: number
  dueDay: number
  primaryHolderName: string
  primaryLastFour: string
}

export interface UpdateAccountDTO {
  institution?: string | undefined
  accountName?: string | undefined
  creditLimitCents?: number | undefined
  hasInternationalLimit?: boolean | undefined
  internationalCreditLimitUSD?: number | undefined
  monthlyMaintenanceFeeCents?: number | undefined
  monthlyMaintenanceFeeCurrency?: 'CLP' | 'UF' | undefined
  monthlyMaintenanceFeeAmount?: number | undefined
  maintenanceFeeWaiverThresholdCents?: number | undefined
  closingDay?: number | undefined
  dueDay?: number | undefined
  primaryHolderName?: string | undefined
  primaryLastFour?: string | undefined
}

export interface CreatePurchaseDTO {
  accountId: UUID
  plasticId: UUID
  description: string
  purchaseDate: ISODate
  totalAmountCents: number
  currency?: 'CLP' | 'USD' | undefined
  internationalAmountUSD?: number | undefined
  categoryId?: UUID | undefined
  totalInstallments: number
  firstInstallmentPeriod?: string | undefined
  payerType: 'PROPIO' | 'TERCERO'
  thirdPartyName?: string | undefined
}

export interface UpdatePurchaseDTO {
  accountId?: UUID | undefined
  plasticId?: UUID | undefined
  description?: string | undefined
  purchaseDate?: ISODate | undefined
  totalAmountCents?: number | undefined
  currency?: 'CLP' | 'USD' | undefined
  internationalAmountUSD?: number | undefined
  categoryId?: UUID | undefined
  totalInstallments?: number | undefined
  firstInstallmentPeriod?: string | undefined
  payerType?: 'PROPIO' | 'TERCERO' | undefined
  thirdPartyName?: string | undefined
}

export interface CreditCardState {
  accounts: Record<UUID, CreditCardAccount>
  purchases: Record<UUID, CreditCardPurchase>
  isLoaded: boolean

  setCreditCardsData: (data: CreditCardsStore) => void
  addAccount: (dto: CreateAccountDTO) => CreditCardAccount
  updateAccount: (accountId: UUID, dto: UpdateAccountDTO) => CreditCardAccount | null
  deleteAccount: (accountId: UUID) => void
  addPlastic: (
    accountId: UUID,
    holderName: string,
    lastFourDigits: string,
  ) => CreditCardPlastic | null
  removePlastic: (accountId: UUID, plasticId: UUID) => void
  addPurchase: (dto: CreatePurchaseDTO) => CreditCardPurchase
  updatePurchase: (purchaseId: UUID, dto: UpdatePurchaseDTO) => CreditCardPurchase | null
  deletePurchase: (purchaseId: UUID) => void
  addRepayment: (purchaseId: UUID, repayment: Omit<ThirdPartyRepayment, 'id'>) => void
  togglePeriodPaid: (accountId: UUID, period: string) => void
  resetCreditCards: () => void
}

export const useCreditCardStore = create<CreditCardState>((set, get) => ({
  accounts: {},
  purchases: {},
  isLoaded: false,

  resetCreditCards: () => {
    set({
      accounts: {},
      purchases: {},
      isLoaded: false,
    })
  },

  setCreditCardsData: data => {
    set({
      accounts: data.accounts || {},
      purchases: data.purchases || {},
      isLoaded: true,
    })
  },

  addAccount: dto => {
    const accountId = crypto.randomUUID()
    const plasticId = crypto.randomUUID()
    const now = getLocalISODate()

    const primaryPlastic: CreditCardPlastic = {
      id: plasticId,
      accountId,
      holderName: dto.primaryHolderName,
      lastFourDigits: dto.primaryLastFour,
      type: 'TITULAR',
      createdAt: now,
      updatedAt: now,
    }

    const newAccount: CreditCardAccount = {
      id: accountId,
      institution: dto.institution,
      accountName: dto.accountName,
      creditLimitCents: toMoney(dto.creditLimitCents),
      hasInternationalLimit: dto.hasInternationalLimit,
      internationalCreditLimitUSD: dto.internationalCreditLimitUSD,
      monthlyMaintenanceFeeCents:
        dto.monthlyMaintenanceFeeCents !== undefined
          ? toMoney(dto.monthlyMaintenanceFeeCents)
          : undefined,
      monthlyMaintenanceFeeCurrency: dto.monthlyMaintenanceFeeCurrency,
      monthlyMaintenanceFeeAmount: dto.monthlyMaintenanceFeeAmount,
      maintenanceFeeWaiverThresholdCents:
        dto.maintenanceFeeWaiverThresholdCents !== undefined
          ? toMoney(dto.maintenanceFeeWaiverThresholdCents)
          : undefined,
      closingDay: dto.closingDay,
      dueDay: dto.dueDay,
      plastics: [primaryPlastic],
      createdAt: now,
      updatedAt: now,
    }

    set(state => ({
      accounts: { ...state.accounts, [accountId]: newAccount },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')

    return newAccount
  },

  updateAccount: (accountId, dto) => {
    const account = get().accounts[accountId]
    if (!account) return null

    const now = getLocalISODate()

    let updatedPlastics = account.plastics
    if (dto.primaryHolderName !== undefined || dto.primaryLastFour !== undefined) {
      updatedPlastics = account.plastics.map(p => {
        if (p.type === 'TITULAR') {
          return {
            ...p,
            holderName: dto.primaryHolderName ?? p.holderName,
            lastFourDigits: dto.primaryLastFour ?? p.lastFourDigits,
            updatedAt: now,
          }
        }
        return p
      })
    }

    const updatedAccount: CreditCardAccount = {
      ...account,
      institution: dto.institution ?? account.institution,
      accountName: dto.accountName ?? account.accountName,
      creditLimitCents:
        dto.creditLimitCents !== undefined
          ? toMoney(dto.creditLimitCents)
          : account.creditLimitCents,
      hasInternationalLimit: dto.hasInternationalLimit ?? account.hasInternationalLimit,
      internationalCreditLimitUSD:
        dto.internationalCreditLimitUSD ?? account.internationalCreditLimitUSD,
      monthlyMaintenanceFeeCents:
        dto.monthlyMaintenanceFeeCents !== undefined
          ? toMoney(dto.monthlyMaintenanceFeeCents)
          : account.monthlyMaintenanceFeeCents,
      monthlyMaintenanceFeeCurrency:
        dto.monthlyMaintenanceFeeCurrency ?? account.monthlyMaintenanceFeeCurrency,
      monthlyMaintenanceFeeAmount:
        dto.monthlyMaintenanceFeeAmount ?? account.monthlyMaintenanceFeeAmount,
      maintenanceFeeWaiverThresholdCents:
        dto.maintenanceFeeWaiverThresholdCents !== undefined
          ? toMoney(dto.maintenanceFeeWaiverThresholdCents)
          : account.maintenanceFeeWaiverThresholdCents,
      closingDay: dto.closingDay ?? account.closingDay,
      dueDay: dto.dueDay ?? account.dueDay,
      plastics: updatedPlastics,
      updatedAt: now,
    }

    set(state => ({
      accounts: { ...state.accounts, [accountId]: updatedAccount },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')

    return updatedAccount
  },

  deleteAccount: accountId => {
    set(state => {
      const nextAccounts = { ...state.accounts }
      delete nextAccounts[accountId]

      // Also remove associated purchases
      const nextPurchases = { ...state.purchases }
      for (const [id, purchase] of Object.entries(nextPurchases)) {
        if (purchase.accountId === accountId) {
          delete nextPurchases[id]
        }
      }

      return {
        accounts: nextAccounts,
        purchases: nextPurchases,
      }
    })

    useSyncStore.getState().queueSyncDomain('credit_cards')
  },

  addPlastic: (accountId, holderName, lastFourDigits) => {
    const account = get().accounts[accountId]
    if (!account) return null

    const now = getLocalISODate()
    const newPlastic: CreditCardPlastic = {
      id: crypto.randomUUID(),
      accountId,
      holderName,
      lastFourDigits,
      type: 'ADICIONAL',
      createdAt: now,
      updatedAt: now,
    }

    const updatedAccount: CreditCardAccount = {
      ...account,
      plastics: [...account.plastics, newPlastic],
      updatedAt: now,
    }

    set(state => ({
      accounts: { ...state.accounts, [accountId]: updatedAccount },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')

    return newPlastic
  },

  removePlastic: (accountId, plasticId) => {
    const account = get().accounts[accountId]
    if (!account) return

    const now = getLocalISODate()
    // Only allow removing additional plastics (not primary TITULAR)
    const updatedPlastics = account.plastics.filter(p => p.id !== plasticId || p.type === 'TITULAR')

    const updatedAccount: CreditCardAccount = {
      ...account,
      plastics: updatedPlastics,
      updatedAt: now,
    }

    set(state => ({
      accounts: { ...state.accounts, [accountId]: updatedAccount },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')
  },

  addPurchase: dto => {
    const account = get().accounts[dto.accountId]
    const now = getLocalISODate()
    const purchaseId = crypto.randomUUID()

    const firstInstallmentPeriod =
      dto.firstInstallmentPeriod ??
      (account
        ? calculateBillingPeriod(dto.purchaseDate, account.closingDay, account.dueDay)
        : calculateBillingPeriod(dto.purchaseDate, 20, 5))

    let thirdPartyReceivable = undefined
    if (dto.payerType === 'TERCERO' && dto.thirdPartyName) {
      thirdPartyReceivable = {
        id: crypto.randomUUID(),
        thirdPartyName: dto.thirdPartyName,
        purchaseId,
        totalOwedCents: toMoney(dto.totalAmountCents),
        amountCollectedCents: toMoney(0),
        status: 'PENDIENTE' as const,
        repayments: [],
      }
    }

    const newPurchase: CreditCardPurchase = {
      id: purchaseId,
      accountId: dto.accountId,
      plasticId: dto.plasticId,
      description: dto.description,
      purchaseDate: dto.purchaseDate,
      totalAmountCents: toMoney(dto.totalAmountCents),
      currency: dto.currency ?? 'CLP',
      internationalAmountUSD: dto.internationalAmountUSD,
      categoryId: dto.categoryId,
      totalInstallments: dto.totalInstallments,
      firstInstallmentPeriod,
      payerType: dto.payerType,
      thirdPartyReceivable,
      createdAt: now,
      updatedAt: now,
    }

    set(state => ({
      purchases: { ...state.purchases, [purchaseId]: newPurchase },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')

    return newPurchase
  },

  updatePurchase: (purchaseId, dto) => {
    const purchase = get().purchases[purchaseId]
    if (!purchase) return null

    const targetAccountId = dto.accountId ?? purchase.accountId
    const account = get().accounts[targetAccountId]
    const now = getLocalISODate()

    const newPurchaseDate = dto.purchaseDate ?? purchase.purchaseDate
    const newTotalAmountCents =
      dto.totalAmountCents !== undefined ? toMoney(dto.totalAmountCents) : purchase.totalAmountCents
    const newPayerType = dto.payerType ?? purchase.payerType

    // Recalculate firstInstallmentPeriod if firstInstallmentPeriod is given,
    // OR if purchaseDate or accountId changed and firstInstallmentPeriod was not explicitly specified.
    let firstInstallmentPeriod = purchase.firstInstallmentPeriod
    if (dto.firstInstallmentPeriod !== undefined) {
      firstInstallmentPeriod = dto.firstInstallmentPeriod
    } else if (dto.purchaseDate !== undefined || dto.accountId !== undefined) {
      firstInstallmentPeriod = account
        ? calculateBillingPeriod(newPurchaseDate, account.closingDay, account.dueDay)
        : calculateBillingPeriod(newPurchaseDate, 20, 5)
    }

    // Third party handling
    let thirdPartyReceivable = purchase.thirdPartyReceivable
    if (newPayerType === 'TERCERO') {
      if (thirdPartyReceivable) {
        const updatedCollected = thirdPartyReceivable.amountCollectedCents
        const updatedStatus = calculateRepaymentStatus(newTotalAmountCents, updatedCollected)
        thirdPartyReceivable = {
          ...thirdPartyReceivable,
          thirdPartyName: dto.thirdPartyName ?? thirdPartyReceivable.thirdPartyName,
          totalOwedCents: newTotalAmountCents,
          status: updatedStatus,
        }
      } else {
        thirdPartyReceivable = {
          id: crypto.randomUUID(),
          thirdPartyName: (dto.thirdPartyName ?? '') || 'Tercero',
          purchaseId,
          totalOwedCents: newTotalAmountCents,
          amountCollectedCents: toMoney(0),
          status: 'PENDIENTE' as const,
          repayments: [],
        }
      }
    } else {
      thirdPartyReceivable = undefined
    }

    const updatedPurchase: CreditCardPurchase = {
      ...purchase,
      accountId: targetAccountId,
      plasticId: dto.plasticId ?? purchase.plasticId,
      description: dto.description ?? purchase.description,
      purchaseDate: newPurchaseDate,
      totalAmountCents: newTotalAmountCents,
      currency: dto.currency ?? purchase.currency,
      internationalAmountUSD: dto.internationalAmountUSD ?? purchase.internationalAmountUSD,
      categoryId: 'categoryId' in dto ? dto.categoryId : purchase.categoryId,
      totalInstallments: dto.totalInstallments ?? purchase.totalInstallments,
      firstInstallmentPeriod,
      payerType: newPayerType,
      thirdPartyReceivable,
      updatedAt: now,
    }

    set(state => ({
      purchases: { ...state.purchases, [purchaseId]: updatedPurchase },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')

    return updatedPurchase
  },

  deletePurchase: purchaseId => {
    set(state => {
      const nextPurchases = { ...state.purchases }
      delete nextPurchases[purchaseId]
      return {
        purchases: nextPurchases,
      }
    })

    useSyncStore.getState().queueSyncDomain('credit_cards')
  },

  addRepayment: (purchaseId, repaymentDto) => {
    const purchase = get().purchases[purchaseId]
    if (!purchase?.thirdPartyReceivable) return

    const receivable = purchase.thirdPartyReceivable
    const newRepayment: ThirdPartyRepayment = {
      ...repaymentDto,
      id: crypto.randomUUID(),
    }

    const updatedRepayments = [...receivable.repayments, newRepayment]
    const updatedCollected = updatedRepayments.reduce(
      (acc, curr) => addMoney(acc, curr.amountCents),
      toMoney(0),
    )

    const updatedStatus = calculateRepaymentStatus(receivable.totalOwedCents, updatedCollected)

    const updatedPurchase: CreditCardPurchase = {
      ...purchase,
      thirdPartyReceivable: {
        ...receivable,
        amountCollectedCents: updatedCollected,
        status: updatedStatus,
        repayments: updatedRepayments,
      },
      updatedAt: getLocalISODate(),
    }

    set(state => ({
      purchases: { ...state.purchases, [purchaseId]: updatedPurchase },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')
  },

  togglePeriodPaid: (accountId, period) => {
    const account = get().accounts[accountId]
    if (!account) return

    const currentPaid = account.paidPeriods ?? []
    const isPaid = currentPaid.includes(period)
    const nextPaid = isPaid ? currentPaid.filter(p => p !== period) : [...currentPaid, period]

    const updatedAccount: CreditCardAccount = {
      ...account,
      paidPeriods: nextPaid,
      updatedAt: getLocalISODate(),
    }

    set(state => ({
      accounts: { ...state.accounts, [accountId]: updatedAccount },
    }))

    useSyncStore.getState().queueSyncDomain('credit_cards')
  },
}))
