import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useObligationsStore } from './obligationsSlice'
import { toMoney } from '@/shared/types/money'
import { DEFAULT_CATEGORIES } from '../constants/categories'
import { useSyncStore } from '@/features/sync/store/syncSlice'

describe('obligationsSlice', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    useObligationsStore.setState({
      obligations: {},
      installments: {},
      categories: {
        'cat-1': {
          id: 'cat-1',
          name: 'Test Cat',
          color: 'blue',
          createdAt: '',
          updatedAt: '',
        },
      },
      contacts: {},
      isLoaded: true,
    })
  })

  it('seeds default Chilean categories by default', () => {
    // Reset to default initial state
    const defaultCategoriesKeys = Object.keys(DEFAULT_CATEGORIES)
    expect(defaultCategoriesKeys.length).toBeGreaterThanOrEqual(9)
    expect(DEFAULT_CATEGORIES['cat-bancos']?.name).toBe('Bancos & Créditos')
    expect(DEFAULT_CATEGORIES['cat-hipotecario']?.name).toBe('Hipotecario')
    expect(DEFAULT_CATEGORIES['cat-automotriz']?.name).toBe('Automotriz')
    expect(DEFAULT_CATEGORIES['cat-retail']?.name).toBe('Tarjetas & Retail')
    expect(DEFAULT_CATEGORIES['cat-educacion']?.name).toBe('Educación')
    expect(DEFAULT_CATEGORIES['cat-salud']?.name).toBe('Salud & Seguros')
    expect(DEFAULT_CATEGORIES['cat-servicios']?.name).toBe('Servicios Básicos')
    expect(DEFAULT_CATEGORIES['cat-suscrip']?.name).toBe('Suscripciones')
    expect(DEFAULT_CATEGORIES['cat-impuestos']?.name).toBe('Impuestos & Contribuciones')
  })

  it('adds category and triggers categories sync queue', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useObligationsStore.getState()

    const created = store.addCategory({
      name: 'Seguros Médicos',
      color: 'rose',
    })

    const state = useObligationsStore.getState()
    expect(state.categories[created.id]).toBeDefined()
    expect(state.categories[created.id]?.name).toBe('Seguros Médicos')
    expect(state.categories[created.id]?.color).toBe('rose')
    expect(queueSpy).toHaveBeenCalledWith('categories')
  })

  it('updates category and triggers categories sync queue', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useObligationsStore.getState()

    store.updateCategory('cat-1', {
      name: 'Cuentas del Hogar',
      color: 'amber',
    })

    const state = useObligationsStore.getState()
    expect(state.categories['cat-1']?.name).toBe('Cuentas del Hogar')
    expect(state.categories['cat-1']?.color).toBe('amber')
    expect(queueSpy).toHaveBeenCalledWith('categories')
  })

  it('deletes category and triggers categories sync queue', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useObligationsStore.getState()

    store.deleteCategory('cat-1')

    const state = useObligationsStore.getState()
    expect(state.categories['cat-1']).toBeUndefined()
    expect(queueSpy).toHaveBeenCalledWith('categories')
  })

  it('adds obligation and eagerly creates all installments', () => {
    const store = useObligationsStore.getState()
    const obl = store.addObligation({
      categoryId: 'cat-1',
      subcategory: 'Crédito Consumo',
      detail: '3 cuotas de prueba',
      totalAmountCents: toMoney(300000),
      totalInstallments: 3,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2024-05-10',
      dueDay: 10,
    })

    const state = useObligationsStore.getState()
    expect(state.obligations[obl.id]).toBeDefined()

    const relatedInstallments = Object.values(state.installments).filter(
      i => i.obligationId === obl.id,
    )
    expect(relatedInstallments).toHaveLength(3)
    expect(relatedInstallments.map(i => i.dueDate)).toEqual([
      '2024-05-10',
      '2024-06-10',
      '2024-07-10',
    ])
  })

  it('soft-deletes obligation and its PENDING installments', () => {
    const store = useObligationsStore.getState()
    const obl = store.addObligation({
      categoryId: 'cat-1',
      subcategory: 'Crédito',
      detail: 'Test',
      totalAmountCents: toMoney(200000),
      totalInstallments: 2,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2024-05-10',
      dueDay: 10,
    })

    store.softDeleteObligation(obl.id)
    const state = useObligationsStore.getState()

    expect(state.obligations[obl.id]?.status).toBe('DELETED')
    const installments = Object.values(state.installments).filter(i => i.obligationId === obl.id)
    expect(installments.every(i => i.status === 'DELETED')).toBe(true)
  })

  it('creates an EXPENSE obligation with recurring indefinite flag', () => {
    const store = useObligationsStore.getState()
    const exp = store.addObligation({
      type: 'EXPENSE',
      categoryId: 'cat-1',
      subcategory: 'Enel Luz',
      detail: 'Cuenta de luz mensual',
      totalAmountCents: toMoney(420000),
      totalInstallments: 12,
      currentInstallment: 1,
      installmentAmountCents: toMoney(35000),
      isRecurringIndefinite: true,
      startDate: '2024-05-10',
      dueDay: 10,
    })

    const state = useObligationsStore.getState()
    expect(state.obligations[exp.id]?.type).toBe('EXPENSE')
    expect(state.obligations[exp.id]?.isRecurringIndefinite).toBe(true)
  })

  it('creates a P2P_DEBT obligation with metadata and surcharges', () => {
    const store = useObligationsStore.getState()
    const p2p = store.addObligation({
      type: 'P2P_DEBT',
      categoryId: 'cat-1',
      subcategory: 'Juan Pérez',
      detail: 'Smart TV',
      totalAmountCents: toMoney(588000),
      totalInstallments: 12,
      currentInstallment: 1,
      installmentAmountCents: toMoney(49000),
      startDate: '2024-05-05',
      dueDay: 5,
      p2pMetadata: {
        role: 'LENT_MY_CARD',
        thirdPartyName: 'Juan Pérez',
        cardIssuer: 'CMR Falabella',
        productDescription: 'Smart TV 55',
        baseInstallmentAmountCents: toMoney(45000),
        totalMonthlyChargeCents: toMoney(49000),
        surcharges: {
          includeMaintenanceFee: true,
          maintenanceFeeAmountCents: toMoney(3500),
          maintenanceSplitMode: 'FULL',
          includeOneTimeCommission: true,
          totalCommissionCents: toMoney(6000),
          commissionCollectionMode: 'SPREAD_ACROSS_INSTALLMENTS',
        },
      },
    })

    const state = useObligationsStore.getState()
    expect(state.obligations[p2p.id]?.type).toBe('P2P_DEBT')
    expect(state.obligations[p2p.id]?.p2pMetadata?.thirdPartyName).toBe('Juan Pérez')
    expect(state.obligations[p2p.id]?.p2pMetadata?.role).toBe('LENT_MY_CARD')
  })

  it('clones an obligation creating a new obligation with suffix (Copia) and fresh installments', () => {
    const store = useObligationsStore.getState()
    const original = store.addObligation({
      categoryId: 'cat-1',
      subcategory: 'Crédito Automotriz',
      detail: 'Cuota auto',
      totalAmountCents: toMoney(4800000),
      totalInstallments: 24,
      currentInstallment: 5,
      installmentAmountCents: toMoney(200000),
      startDate: '2024-01-10',
      dueDay: 10,
    })

    const cloned = store.cloneObligation(original.id)
    expect(cloned).toBeDefined()
    expect(cloned?.id).not.toBe(original.id)
    expect(cloned?.subcategory).toBe('Crédito Automotriz (Copia)')
    expect(cloned?.detail).toBe('Cuota auto')
    expect(cloned?.totalAmountCents).toBe(toMoney(4800000))
    expect(cloned?.currentInstallment).toBe(1)
    expect(cloned?.totalInstallments).toBe(24)

    const state = useObligationsStore.getState()
    expect(state.obligations[cloned!.id]).toBeDefined()
    const clonedInstallments = Object.values(state.installments).filter(
      i => i.obligationId === cloned!.id,
    )
    expect(clonedInstallments).toHaveLength(24)
  })

  it('updates obligation currentInstallment and synchronizes paid and pending installments', () => {
    const store = useObligationsStore.getState()
    const obl = store.addObligation({
      categoryId: 'cat-1',
      subcategory: 'Arriendo Casa',
      detail: '12 meses',
      totalAmountCents: toMoney(8628000),
      totalInstallments: 12,
      currentInstallment: 1,
      installmentAmountCents: toMoney(719000),
      startDate: '2026-05-05',
      dueDay: 5,
    })

    // Initially 12 pending installments
    let related = Object.values(useObligationsStore.getState().installments).filter(
      i => i.obligationId === obl.id,
    )
    expect(related).toHaveLength(12)
    expect(related.filter(i => i.status === 'PENDING')).toHaveLength(12)
    expect(related.filter(i => i.status === 'PAID')).toHaveLength(0)

    // User updates obligation: 4 paid installments -> currentInstallment is 5
    store.updateObligation(obl.id, {
      currentInstallment: 5,
    })

    related = Object.values(useObligationsStore.getState().installments).filter(
      i => i.obligationId === obl.id,
    )
    expect(related).toHaveLength(12)
    const paid = related.filter(i => i.status === 'PAID')
    const pending = related.filter(i => i.status === 'PENDING')
    expect(paid).toHaveLength(4)
    expect(pending).toHaveLength(8)
    expect(paid.map(i => i.installmentNumber).sort((a, b) => a - b)).toEqual([1, 2, 3, 4])
    expect(pending.map(i => i.installmentNumber).sort((a, b) => a - b)).toEqual([
      5, 6, 7, 8, 9, 10, 11, 12,
    ])
  })

  it('creates a quick daily expense as a pre-paid one-installment obligation and queues sync', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useObligationsStore.getState()

    const quickExpense = store.addQuickExpense({
      categoryId: 'cat-1',
      description: 'Almuerzo Café Tavelli',
      amountCents: toMoney(14500),
      paymentMethod: 'DEBIT',
      date: '2026-09-30',
      notes: 'Menú ejecutivo',
    })

    const state = useObligationsStore.getState()
    expect(state.obligations[quickExpense.id]).toBeDefined()
    expect(quickExpense.type).toBe('EXPENSE')
    expect(quickExpense.status).toBe('PAID')
    expect(quickExpense.totalInstallments).toBe(1)
    expect(quickExpense.currentInstallment).toBe(1)
    expect(quickExpense.isRecurringIndefinite).toBe(false)
    expect(quickExpense.subcategory).toBe('Almuerzo Café Tavelli')
    expect(quickExpense.installmentAmountCents).toBe(14500)
    expect(quickExpense.detail).toContain('Tarjeta de Débito')
    expect(quickExpense.detail).toContain('Menú ejecutivo')

    // Check associated installment
    const installments = Object.values(state.installments).filter(
      i => i.obligationId === quickExpense.id,
    )
    expect(installments).toHaveLength(1)
    const inst = installments[0]!
    expect(inst.status).toBe('PAID')
    expect(inst.amountCents).toBe(14500)
    expect(inst.period).toBe('2026-09')
    expect(inst.paidDate).toBe('2026-09-30')

    expect(queueSpy).toHaveBeenCalledWith('obligations')
  })

  it('normalizes and preserves types when setting obligations data from Drive', () => {
    const store = useObligationsStore.getState()
    store.setObligationsData({
      obligations: {
        'exp-1': {
          id: 'exp-1',
          type: 'EXPENSE',
          categoryId: 'cat-suscrip',
          subcategory: 'Google One',
          detail: 'Google AI Pro',
          totalAmountCents: toMoney(1302000),
          totalInstallments: 60,
          currentInstallment: 1,
          installmentAmountCents: toMoney(21700),
          isRecurringIndefinite: true,
          startDate: '2026-09-01',
          dueDay: 30,
          status: 'PENDING',
          createdAt: '2026-09-01',
          updatedAt: '2026-09-01',
        },
        'legacy-enel': {
          id: 'legacy-enel',
          categoryId: 'cat-servicios',
          subcategory: 'ENEL',
          detail: 'Luz',
          totalAmountCents: toMoney(11991660),
          totalInstallments: 60,
          currentInstallment: 1,
          installmentAmountCents: toMoney(199861),
          startDate: '2026-09-01',
          dueDay: 15,
          status: 'PENDING',
          createdAt: '2026-09-01',
          updatedAt: '2026-09-01',
        },
        'real-debt': {
          id: 'real-debt',
          categoryId: 'cat-bancos',
          subcategory: 'Banco de Chile',
          detail: 'Crédito de Consumo',
          totalAmountCents: toMoney(15836460),
          totalInstallments: 60,
          currentInstallment: 15,
          installmentAmountCents: toMoney(287936),
          startDate: '2025-05-10',
          dueDay: 10,
          status: 'PENDING',
          createdAt: '2025-05-10',
          updatedAt: '2025-05-10',
        },
      },
      installments: {},
    })

    const state = useObligationsStore.getState()
    expect(state.obligations['exp-1']?.type).toBe('EXPENSE')
    expect(state.obligations['exp-1']?.isRecurringIndefinite).toBe(true)

    // Legacy ENEL without explicit type should be auto-healed to EXPENSE
    expect(state.obligations['legacy-enel']?.type).toBe('EXPENSE')
    expect(state.obligations['legacy-enel']?.isRecurringIndefinite).toBe(true)

    // Real bank loan without explicit type should default to DEBT
    expect(state.obligations['real-debt']?.type).toBe('DEBT')
  })

  it('manages contacts CRUD, prevents exact duplicates, propagates canonical name updates, and imports legacy contacts', () => {
    const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
    const store = useObligationsStore.getState()

    const c1 = store.addContact({
      name: '  Jonathan  ',
      relationship: 'Hermano',
      notes: 'Cuenta RUT',
    })
    expect(c1.name).toBe('Jonathan')
    expect(c1.relationship).toBe('Hermano')
    expect(queueSpy).toHaveBeenCalledWith('obligations')

    // Exact normalized duplicate returns existing record without creating a second one
    const dup = store.addContact({ name: 'jonáthan' })
    expect(dup.id).toBe(c1.id)
    expect(Object.keys(useObligationsStore.getState().contacts)).toHaveLength(1)

    // Linked P2P obligation
    const p2p = store.addObligation({
      type: 'P2P_DEBT',
      categoryId: 'cat-1',
      subcategory: c1.name,
      detail: 'Préstamo',
      totalAmountCents: toMoney(100000),
      totalInstallments: 1,
      currentInstallment: 1,
      installmentAmountCents: toMoney(100000),
      startDate: '2026-01-01',
      dueDay: 10,
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyContactId: c1.id,
        thirdPartyName: c1.name,
        productDescription: 'Préstamo',
        baseInstallmentAmountCents: toMoney(100000),
        totalMonthlyChargeCents: toMoney(100000),
      },
    })

    // Updating canonical name propagates to linked obligations
    store.updateContact(c1.id, { name: 'Jonathan Pérez' })
    expect(useObligationsStore.getState().obligations[p2p.id]?.subcategory).toBe('Jonathan Pérez')
    expect(useObligationsStore.getState().obligations[p2p.id]?.p2pMetadata?.thirdPartyName).toBe(
      'Jonathan Pérez',
    )

    // Legacy unlinked obligation gets linked on importLegacyContacts
    const legacy = store.addObligation({
      type: 'P2P_DEBT',
      categoryId: 'cat-1',
      subcategory: 'Camila',
      detail: 'Préstamo 2',
      totalAmountCents: toMoney(50000),
      totalInstallments: 1,
      currentInstallment: 1,
      installmentAmountCents: toMoney(50000),
      startDate: '2026-01-01',
      dueDay: 10,
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyName: 'Camila',
        productDescription: 'Préstamo 2',
        baseInstallmentAmountCents: toMoney(50000),
        totalMonthlyChargeCents: toMoney(50000),
      },
    })

    const createdLegacy = store.importLegacyContacts()
    expect(createdLegacy).toHaveLength(1)
    expect(createdLegacy[0]?.name).toBe('Camila')
    expect(useObligationsStore.getState().obligations[legacy.id]?.p2pMetadata?.thirdPartyContactId).toBe(
      createdLegacy[0]?.id,
    )

    store.deleteContact(createdLegacy[0]!.id)
    expect(useObligationsStore.getState().contacts[createdLegacy[0]!.id]).toBeUndefined()

    // setObligationsData hydrates contacts and defaults to {} when missing
    store.setObligationsData({
      obligations: {},
      installments: {},
      contacts: { [c1.id]: useObligationsStore.getState().contacts[c1.id]! },
    })
    expect(useObligationsStore.getState().contacts[c1.id]?.name).toBe('Jonathan Pérez')

    store.resetObligations()
    expect(useObligationsStore.getState().contacts).toEqual({})
  })
})
