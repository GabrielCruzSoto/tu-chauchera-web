/**
 * Zustand Slice for Obligation and Category management with eager Installments.
 */
import { create } from 'zustand'
import type {
  Obligation,
  Installment,
  Category,
  ThirdPartyContact,
  CreateObligationDTO,
  CreateCategoryDTO,
  CreateThirdPartyContactDTO,
  ObligationsStore,
  CategoriesStore,
  UUID,
  Money,
  ISODate,
} from '@/shared/types/domain'
import {
  generateInstallments,
  INDEFINITE_INSTALLMENTS_HORIZON,
} from '../utils/installmentGenerator'
import { DEFAULT_CATEGORIES } from '../constants/categories'
import { findExactDuplicateContact, normalizeContactName } from '../utils/contactMatching'
import { getLocalISODate } from '@/shared/utils/date'
import { resolvePeriodForDate } from '@/shared/utils/budgetPeriod'
import { toMoney } from '@/shared/types/money'
import { useSyncStore } from '@/features/sync/store/syncSlice'
import { useSettingsStore } from '@/features/settings/store/settingsSlice'

export type QuickExpensePaymentMethod = 'DEBIT' | 'CASH' | 'TRANSFER'

export interface CreateQuickExpenseDTO {
  categoryId: UUID
  description: string
  amountCents: Money
  date?: ISODate | undefined
  paymentMethod?: QuickExpensePaymentMethod | undefined
  notes?: string | undefined
}

export interface ObligationsState {
  obligations: Record<UUID, Obligation>
  installments: Record<UUID, Installment>
  categories: Record<UUID, Category>
  contacts: Record<UUID, ThirdPartyContact>
  isLoaded: boolean

  // Domain setters from Drive
  setObligationsData: (data: ObligationsStore) => void
  setCategoriesData: (data: CategoriesStore) => void

  // Actions
  addCategory: (dto: CreateCategoryDTO) => Category
  updateCategory: (id: UUID, updates: Partial<Category>) => void
  deleteCategory: (id: UUID) => void

  addContact: (dto: CreateThirdPartyContactDTO) => ThirdPartyContact
  updateContact: (
    id: UUID,
    updates: Partial<Pick<ThirdPartyContact, 'name' | 'relationship' | 'notes'>>,
  ) => void
  deleteContact: (id: UUID) => void
  importLegacyContacts: () => ThirdPartyContact[]

  addObligation: (dto: CreateObligationDTO) => Obligation
  addQuickExpense: (dto: CreateQuickExpenseDTO) => Obligation
  cloneObligation: (id: UUID, overrides?: Partial<CreateObligationDTO>) => Obligation | null
  updateObligation: (id: UUID, updates: Partial<Obligation>) => void
  softDeleteObligation: (id: UUID) => void
  resetObligations: () => void
}

export const useObligationsStore = create<ObligationsState>((set, get) => ({
  obligations: {},
  installments: {},
  categories: { ...DEFAULT_CATEGORIES },
  contacts: {},
  isLoaded: false,

  resetObligations: () => {
    set({
      obligations: {},
      installments: {},
      categories: { ...DEFAULT_CATEGORIES },
      contacts: {},
      isLoaded: false,
    })
  },

  setObligationsData: data => {
    const currentCategories = get().categories
    const normalizedObligations: Record<UUID, Obligation> = {}

    for (const [id, obl] of Object.entries(data.obligations)) {
      let resolvedType = obl.type
      let resolvedRecurring = obl.isRecurringIndefinite

      if (!resolvedType) {
        if (obl.p2pMetadata) {
          resolvedType = 'P2P_DEBT'
        } else if (obl.isRecurringIndefinite) {
          resolvedType = 'EXPENSE'
        } else {
          const cat = currentCategories[obl.categoryId]
          const catName = cat?.name?.toLowerCase() ?? ''
          const isRecurringCat =
            obl.categoryId === 'cat-servicios' ||
            obl.categoryId === 'cat-suscrip' ||
            catName.includes('servicio') ||
            catName.includes('suscrip')

          if (
            isRecurringCat &&
            (obl.totalInstallments === 60 || obl.totalInstallments === 12) &&
            (obl.totalAmountCents === obl.installmentAmountCents * 60 ||
              obl.totalAmountCents === obl.installmentAmountCents * 12)
          ) {
            resolvedType = 'EXPENSE'
            resolvedRecurring = true
          } else {
            resolvedType = 'DEBT'
          }
        }
      }

      normalizedObligations[id] = {
        ...obl,
        type: resolvedType,
        isRecurringIndefinite: resolvedRecurring,
      }
    }

    set({
      obligations: normalizedObligations,
      installments: data.installments,
      contacts: data.contacts ?? {},
      isLoaded: true,
    })
  },

  setCategoriesData: data => {
    set(state => {
      const updatedObligations = { ...state.obligations }
      let hasChanges = false

      for (const [id, obl] of Object.entries(updatedObligations)) {
        if (!obl.type || obl.type === 'DEBT') {
          const cat = data.categories[obl.categoryId]
          const catName = cat?.name?.toLowerCase() ?? ''
          const isRecurringCat =
            obl.categoryId === 'cat-servicios' ||
            obl.categoryId === 'cat-suscrip' ||
            catName.includes('servicio') ||
            catName.includes('suscrip')

          if (
            isRecurringCat &&
            (obl.totalInstallments === 60 || obl.totalInstallments === 12) &&
            (obl.totalAmountCents === obl.installmentAmountCents * 60 ||
              obl.totalAmountCents === obl.installmentAmountCents * 12) &&
            !obl.p2pMetadata
          ) {
            updatedObligations[id] = {
              ...obl,
              type: 'EXPENSE',
              isRecurringIndefinite: true,
            }
            hasChanges = true
          }
        }
      }

      return {
        categories: data.categories,
        ...(hasChanges ? { obligations: updatedObligations } : {}),
      }
    })
  },

  addCategory: dto => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const newCategory: Category = {
      id,
      name: dto.name,
      color: dto.color,
      createdAt: now,
      updatedAt: now,
    }

    set(state => ({
      categories: {
        ...state.categories,
        [id]: newCategory,
      },
    }))

    useSyncStore.getState().queueSyncDomain('categories')
    return newCategory
  },

  updateCategory: (id, updates) => {
    set(state => {
      const existing = state.categories[id]
      if (!existing) return state

      return {
        categories: {
          ...state.categories,
          [id]: {
            ...existing,
            ...updates,
            updatedAt: new Date().toISOString(),
          },
        },
      }
    })

    useSyncStore.getState().queueSyncDomain('categories')
  },

  deleteCategory: id => {
    set(state => {
      const copy = { ...state.categories }
      delete copy[id]
      return { categories: copy }
    })

    useSyncStore.getState().queueSyncDomain('categories')
  },

  addContact: dto => {
    const trimmedName = dto.name.trim()
    if (!trimmedName) {
      throw new Error('El nombre de la persona o acreedor no puede estar vacío.')
    }

    const existing = findExactDuplicateContact(Object.values(get().contacts), trimmedName)
    if (existing) {
      return existing
    }

    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const rawRelationship = dto.relationship?.trim()
    const trimmedRelationship =
      rawRelationship !== undefined && rawRelationship.length > 0 ? rawRelationship : undefined
    const rawNotes = dto.notes?.trim()
    const trimmedNotes = rawNotes !== undefined && rawNotes.length > 0 ? rawNotes : undefined

    const newContact: ThirdPartyContact = {
      id,
      name: trimmedName,
      relationship: trimmedRelationship,
      notes: trimmedNotes,
      createdAt: now,
      updatedAt: now,
    }

    set(state => ({
      contacts: {
        ...state.contacts,
        [id]: newContact,
      },
    }))

    useSyncStore.getState().queueSyncDomain('obligations')
    return newContact
  },

  updateContact: (id, updates) => {
    const existing = get().contacts[id]
    if (!existing) return

    const now = new Date().toISOString()
    const nextName = updates.name !== undefined ? updates.name.trim() || existing.name : existing.name
    const nextRelationship =
      updates.relationship !== undefined
        ? updates.relationship.trim() || undefined
        : existing.relationship
    const nextNotes = updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes
    const nameChanged = nextName !== existing.name

    set(state => {
      const updatedContacts: Record<UUID, ThirdPartyContact> = {
        ...state.contacts,
        [id]: {
          ...existing,
          name: nextName,
          relationship: nextRelationship,
          notes: nextNotes,
          updatedAt: now,
        },
      }

      if (!nameChanged) {
        return { contacts: updatedContacts }
      }

      const updatedObligations = { ...state.obligations }
      for (const [oblId, obl] of Object.entries(updatedObligations)) {
        if (obl.p2pMetadata?.thirdPartyContactId === id) {
          updatedObligations[oblId] = {
            ...obl,
            subcategory: nextName,
            p2pMetadata: {
              ...obl.p2pMetadata,
              thirdPartyName: nextName,
            },
            updatedAt: now,
          }
        }
      }

      return {
        contacts: updatedContacts,
        obligations: updatedObligations,
      }
    })

    useSyncStore.getState().queueSyncDomain('obligations')
  },

  deleteContact: id => {
    if (!get().contacts[id]) return
    set(state => {
      const copy = { ...state.contacts }
      delete copy[id]
      return { contacts: copy }
    })

    useSyncStore.getState().queueSyncDomain('obligations')
  },

  importLegacyContacts: () => {
    const state = get()
    const now = new Date().toISOString()
    const nextContacts: Record<UUID, ThirdPartyContact> = { ...state.contacts }
    const nextObligations: Record<UUID, Obligation> = { ...state.obligations }
    const created: ThirdPartyContact[] = []
    let hasChanges = false

    for (const [oblId, obl] of Object.entries(state.obligations)) {
      if (obl.status === 'DELETED' || obl.type !== 'P2P_DEBT' || !obl.p2pMetadata) continue

      const currentLinkedId = obl.p2pMetadata.thirdPartyContactId
      if (currentLinkedId && nextContacts[currentLinkedId]) continue

      const rawName = (obl.p2pMetadata.thirdPartyName || obl.subcategory || '').trim()
      if (!rawName) continue

      const normName = normalizeContactName(rawName)
      let target = Object.values(nextContacts).find(
        c => normalizeContactName(c.name) === normName,
      )

      if (!target) {
        const newContact: ThirdPartyContact = {
          id: crypto.randomUUID(),
          name: rawName,
          createdAt: now,
          updatedAt: now,
        }
        nextContacts[newContact.id] = newContact
        created.push(newContact)
        target = newContact
        hasChanges = true
      }

      if (
        obl.p2pMetadata.thirdPartyContactId !== target.id ||
        obl.p2pMetadata.thirdPartyName !== target.name ||
        obl.subcategory !== target.name
      ) {
        nextObligations[oblId] = {
          ...obl,
          subcategory: target.name,
          p2pMetadata: {
            ...obl.p2pMetadata,
            thirdPartyContactId: target.id,
            thirdPartyName: target.name,
          },
          updatedAt: now,
        }
        hasChanges = true
      }
    }

    if (hasChanges) {
      set({
        contacts: nextContacts,
        obligations: nextObligations,
      })
      useSyncStore.getState().queueSyncDomain('obligations')
    }

    return created
  },

  addObligation: dto => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()

    const isRecurringIndefinite =
      dto.isRecurringIndefinite ?? (dto.type === 'EXPENSE' && dto.totalInstallments === 12)
    const effectiveTotalInstallments = isRecurringIndefinite
      ? Math.max(dto.totalInstallments, INDEFINITE_INSTALLMENTS_HORIZON)
      : dto.totalInstallments
    const effectiveTotalAmountCents = isRecurringIndefinite
      ? toMoney(dto.installmentAmountCents * effectiveTotalInstallments)
      : dto.totalAmountCents

    const newObligation: Obligation = {
      type: dto.type ?? 'DEBT',
      ...dto,
      totalInstallments: effectiveTotalInstallments,
      totalAmountCents: effectiveTotalAmountCents,
      isRecurringIndefinite,
      id,
      status: 'PENDING',
      createdAt: now,
      updatedAt: now,
    }

    const generatedInstallments = generateInstallments(newObligation)
    const installmentsMap: Record<UUID, Installment> = {}
    for (const inst of generatedInstallments) {
      installmentsMap[inst.id] = inst
    }

    set(state => ({
      obligations: {
        ...state.obligations,
        [id]: newObligation,
      },
      installments: {
        ...state.installments,
        ...installmentsMap,
      },
    }))

    useSyncStore.getState().queueSyncDomain('obligations')
    return newObligation
  },

  addQuickExpense: dto => {
    const id = crypto.randomUUID()
    const now = new Date().toISOString()
    const expenseDate = dto.date ?? getLocalISODate()
    const dueDay = Number.parseInt(expenseDate.slice(8, 10), 10) || 1
    const period = resolvePeriodForDate(
      expenseDate,
      useSettingsStore.getState().preferences.budgetPeriod,
    )
    const methodLabels: Record<QuickExpensePaymentMethod, string> = {
      DEBIT: 'Tarjeta de Débito',
      CASH: 'Efectivo',
      TRANSFER: 'Transferencia',
    }
    const paymentMethod = dto.paymentMethod ?? 'DEBIT'
    const paymentMethodLabel = methodLabels[paymentMethod] ?? 'Débito'

    const newObligation: Obligation = {
      id,
      type: 'EXPENSE',
      categoryId: dto.categoryId,
      subcategory: dto.description.trim(),
      detail: dto.notes ? `${paymentMethodLabel} — ${dto.notes.trim()}` : paymentMethodLabel,
      totalAmountCents: dto.amountCents,
      totalInstallments: 1,
      currentInstallment: 1,
      installmentAmountCents: dto.amountCents,
      isRecurringIndefinite: false,
      startDate: expenseDate,
      dueDay,
      status: 'PAID',
      createdAt: now,
      updatedAt: now,
    }

    const installmentId = crypto.randomUUID()
    const installment: Installment = {
      id: installmentId,
      obligationId: id,
      installmentNumber: 1,
      dueDate: expenseDate,
      amountCents: dto.amountCents,
      status: 'PAID',
      paidDate: expenseDate,
      period,
      notes: `Gasto puntual (${paymentMethodLabel})`,
    }

    set(state => ({
      obligations: {
        ...state.obligations,
        [id]: newObligation,
      },
      installments: {
        ...state.installments,
        [installmentId]: installment,
      },
    }))

    useSyncStore.getState().queueSyncDomain('obligations')
    return newObligation
  },

  cloneObligation: (id, overrides = {}) => {
    const state = get()
    const existing = state.obligations[id]
    if (!existing) return null

    const cloneDTO: CreateObligationDTO = {
      type: existing.type,
      categoryId: existing.categoryId,
      subcategory: `${existing.subcategory} (Copia)`,
      detail: existing.detail,
      totalAmountCents: existing.totalAmountCents,
      totalInstallments: existing.totalInstallments,
      currentInstallment: 1,
      installmentAmountCents: existing.installmentAmountCents,
      isRecurringIndefinite: existing.isRecurringIndefinite,
      startDate: getLocalISODate(),
      dueDay: existing.dueDay,
      p2pMetadata: existing.p2pMetadata
        ? {
            ...existing.p2pMetadata,
            customInstallmentAmountsCents: existing.p2pMetadata.customInstallmentAmountsCents
              ? [...existing.p2pMetadata.customInstallmentAmountsCents]
              : undefined,
          }
        : undefined,
      ...overrides,
    }

    return get().addObligation(cloneDTO)
  },

  updateObligation: (id, updates) => {
    set(state => {
      const existing = state.obligations[id]
      if (!existing) return state

      const isRecurringIndefinite = updates.isRecurringIndefinite ?? existing.isRecurringIndefinite
      let effectiveTotalInstallments = updates.totalInstallments ?? existing.totalInstallments
      let effectiveTotalAmountCents = updates.totalAmountCents ?? existing.totalAmountCents
      const effectiveInstallmentAmountCents =
        updates.installmentAmountCents ?? existing.installmentAmountCents

      if (isRecurringIndefinite) {
        effectiveTotalInstallments = Math.max(
          effectiveTotalInstallments,
          INDEFINITE_INSTALLMENTS_HORIZON,
        )
        effectiveTotalAmountCents = toMoney(
          effectiveInstallmentAmountCents * effectiveTotalInstallments,
        )
      }

      const updatedObligation: Obligation = {
        ...existing,
        ...updates,
        totalInstallments: effectiveTotalInstallments,
        totalAmountCents: effectiveTotalAmountCents,
        isRecurringIndefinite,
        updatedAt: new Date().toISOString(),
      }

      let newInstallmentsMap = { ...state.installments }

      // Collect existing installments for this obligation
      const currentObligationInstallments = Object.values(state.installments).filter(
        i => i.obligationId === id,
      )

      // Remove old PENDING installments for this obligation
      for (const inst of currentObligationInstallments) {
        if (inst.status === 'PENDING') {
          delete newInstallmentsMap[inst.id]
        }
      }

      // If currentInstallment was updated in updates, adjust previously generated PAID installments if needed
      let adjustedInstallments = currentObligationInstallments
      if (updates.currentInstallment !== undefined) {
        const newCurrent = updates.currentInstallment
        adjustedInstallments = currentObligationInstallments.map(inst => {
          if (
            inst.installmentNumber < newCurrent &&
            inst.status !== 'PAID' &&
            inst.status !== 'RENEGOTIATED'
          ) {
            const updatedInst: Installment = {
              ...inst,
              status: 'PAID',
              paidDate: inst.paidDate ?? inst.dueDate,
              period:
                inst.period ??
                (inst.dueDate !== '—'
                  ? resolvePeriodForDate(
                      inst.dueDate,
                      useSettingsStore.getState().preferences.budgetPeriod,
                    )
                  : undefined),
              notes: inst.notes ?? 'Amortización registrada',
            }
            newInstallmentsMap[inst.id] = updatedInst
            return updatedInst
          } else if (
            inst.installmentNumber >= newCurrent &&
            inst.status === 'PAID' &&
            inst.notes?.includes('Amortización')
          ) {
            // Revert auto-amortized installments back to PENDING if user decreased paid count
            const updatedInst: Installment = {
              ...inst,
              status: 'PENDING',
              paidDate: undefined,
              period: undefined,
              notes: undefined,
            }
            delete newInstallmentsMap[inst.id]
            return updatedInst
          }
          return inst
        })
      }

      // Regenerate pending installments and any missing historical paid installments
      const regenerated = generateInstallments(updatedObligation, adjustedInstallments)
      for (const inst of regenerated) {
        newInstallmentsMap[inst.id] = inst
      }

      return {
        obligations: {
          ...state.obligations,
          [id]: updatedObligation,
        },
        installments: newInstallmentsMap,
      }
    })

    useSyncStore.getState().queueSyncDomain('obligations')
  },

  softDeleteObligation: id => {
    set(state => {
      const existing = state.obligations[id]
      if (!existing) return state

      const updatedObligation: Obligation = {
        ...existing,
        status: 'DELETED',
        updatedAt: new Date().toISOString(),
      }

      const newInstallments = { ...state.installments }
      for (const [instId, inst] of Object.entries(newInstallments)) {
        if (inst.obligationId === id && inst.status === 'PENDING') {
          newInstallments[instId] = {
            ...inst,
            status: 'DELETED',
          }
        }
      }

      return {
        obligations: {
          ...state.obligations,
          [id]: updatedObligation,
        },
        installments: newInstallments,
      }
    })

    useSyncStore.getState().queueSyncDomain('obligations')
  },
}))
