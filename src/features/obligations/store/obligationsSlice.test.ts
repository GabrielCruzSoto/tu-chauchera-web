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

  describe('additional edge cases and branches', () => {
    it('normalizes legacy obligations with p2pMetadata, isRecurringIndefinite, and category name matching', () => {
      const store = useObligationsStore.getState()
      store.setCategoriesData({
        categories: {
          'custom-srv': {
            id: 'custom-srv',
            name: 'Mis Servicios',
            color: 'teal',
            createdAt: '',
            updatedAt: '',
          },
        },
      })

      store.setObligationsData({
        obligations: {
          'p2p-legacy': {
            id: 'p2p-legacy',
            categoryId: 'custom-srv',
            subcategory: 'Ana',
            detail: 'Préstamo',
            totalAmountCents: toMoney(50000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(50000),
            startDate: '2026-01-01',
            dueDay: 10,
            status: 'PENDING',
            p2pMetadata: {
              role: 'DIRECT_LOAN_GIVEN',
              thirdPartyName: 'Ana',
              productDescription: 'Préstamo',
              baseInstallmentAmountCents: toMoney(50000),
              totalMonthlyChargeCents: toMoney(50000),
            },
            createdAt: '',
            updatedAt: '',
          },
          'rec-flag': {
            id: 'rec-flag',
            categoryId: 'missing-cat',
            subcategory: 'Gym',
            detail: 'Mensual',
            totalAmountCents: toMoney(30000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(30000),
            isRecurringIndefinite: true,
            startDate: '2026-01-01',
            dueDay: 5,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
          'srv-12': {
            id: 'srv-12',
            categoryId: 'custom-srv',
            subcategory: 'Agua',
            detail: 'Mensual',
            totalAmountCents: toMoney(120000),
            totalInstallments: 12,
            currentInstallment: 1,
            installmentAmountCents: toMoney(10000),
            startDate: '2026-01-01',
            dueDay: 15,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
        },
        installments: {},
      })

      const obls = useObligationsStore.getState().obligations
      expect(obls['p2p-legacy']?.type).toBe('P2P_DEBT')
      expect(obls['rec-flag']?.type).toBe('EXPENSE')
      expect(obls['srv-12']?.type).toBe('EXPENSE')
      expect(obls['srv-12']?.isRecurringIndefinite).toBe(true)
    })

    it('setCategoriesData heals existing DEBT obligations into recurring EXPENSE when category matches', () => {
      useObligationsStore.setState({
        obligations: {
          'obl-heal': {
            id: 'obl-heal',
            type: 'DEBT',
            categoryId: 'cat-sub-new',
            subcategory: 'Streaming',
            detail: 'Plan',
            totalAmountCents: toMoney(120000),
            totalInstallments: 12,
            currentInstallment: 1,
            installmentAmountCents: toMoney(10000),
            startDate: '2026-01-01',
            dueDay: 10,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
          'obl-no-match': {
            id: 'obl-no-match',
            type: 'EXPENSE',
            categoryId: 'cat-sub-new',
            subcategory: 'Ya es gasto',
            detail: 'Plan',
            totalAmountCents: toMoney(10000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(10000),
            startDate: '2026-01-01',
            dueDay: 10,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
        },
      })

      useObligationsStore.getState().setCategoriesData({
        categories: {
          'cat-sub-new': {
            id: 'cat-sub-new',
            name: 'Suscripciones Digitales',
            color: 'indigo',
            createdAt: '',
            updatedAt: '',
          },
        },
      })

      expect(useObligationsStore.getState().obligations['obl-heal']?.type).toBe('EXPENSE')
      expect(useObligationsStore.getState().obligations['obl-heal']?.isRecurringIndefinite).toBe(
        true,
      )

      // No matching category in data.categories & non-matching total/installments stays DEBT
      useObligationsStore.setState({
        obligations: {
          'obl-missing-cat': {
            id: 'obl-missing-cat',
            type: 'DEBT',
            categoryId: 'does-not-exist',
            subcategory: 'X',
            detail: '',
            totalAmountCents: toMoney(50000),
            totalInstallments: 5,
            currentInstallment: 1,
            installmentAmountCents: toMoney(10000),
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            createdAt: '',
            updatedAt: '',
          },
        },
      })
      useObligationsStore.getState().setCategoriesData({ categories: {} })
      expect(useObligationsStore.getState().obligations['obl-missing-cat']?.type).toBe('DEBT')
    })

    it('handles missing IDs and blank fields in category/contact/obligation mutations', () => {
      const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
      const store = useObligationsStore.getState()

      // Missing category update leaves state unchanged
      store.updateCategory('missing-cat', { name: 'Nope' })
      expect(useObligationsStore.getState().categories['missing-cat']).toBeUndefined()

      // Empty contact name throws
      expect(() => store.addContact({ name: '   ' })).toThrow()

      // Contact with whitespace-only optional fields stores undefined
      const c = store.addContact({ name: 'Luis', relationship: '   ', notes: '' })
      expect(c.relationship).toBeUndefined()
      expect(c.notes).toBeUndefined()

      // Missing contact update/delete return early
      queueSpy.mockClear()
      store.updateContact('non-existent', { name: 'X' })
      store.deleteContact('non-existent')
      expect(queueSpy).not.toHaveBeenCalled()

      // Update contact without changing name (also blank name keeps existing)
      store.updateContact(c.id, { name: '   ', relationship: '   ', notes: '  nota  ' })
      const updatedC = useObligationsStore.getState().contacts[c.id]
      expect(updatedC?.name).toBe('Luis')
      expect(updatedC?.relationship).toBeUndefined()
      expect(updatedC?.notes).toBe('nota')

      // Preserve existing fields when updates omit them
      store.updateContact(c.id, {})
      expect(useObligationsStore.getState().contacts[c.id]?.notes).toBe('nota')

      // Blank notes clears to undefined
      store.updateContact(c.id, { notes: '   ' })
      expect(useObligationsStore.getState().contacts[c.id]?.notes).toBeUndefined()

      // Update contact name leaves unrelated obligations untouched
      const unrelated = store.addObligation({
        type: 'DEBT',
        categoryId: 'cat-1',
        subcategory: 'Banco',
        detail: 'Cuota',
        totalAmountCents: toMoney(10000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(10000),
        startDate: '2026-01-01',
        dueDay: 10,
      })
      store.updateContact(c.id, { name: 'Luis Soto' })
      expect(useObligationsStore.getState().obligations[unrelated.id]?.subcategory).toBe('Banco')

      // Missing clone/update/softDelete return early gracefully
      expect(store.cloneObligation('non-existent')).toBeNull()
      store.updateObligation('non-existent', { detail: 'x' })
      store.softDeleteObligation('non-existent')
    })

    it('covers importLegacyContacts skip branches and reuses existing matching contact', () => {
      const store = useObligationsStore.getState()
      const existing = store.addContact({ name: 'María' })

      useObligationsStore.setState({
        obligations: {
          deleted: {
            id: 'deleted',
            type: 'P2P_DEBT',
            categoryId: 'cat-1',
            subcategory: 'Ghost',
            detail: '',
            totalAmountCents: toMoney(1000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(1000),
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'DELETED',
            createdAt: '',
            updatedAt: '',
          },
          alreadyLinked: {
            id: 'alreadyLinked',
            type: 'P2P_DEBT',
            categoryId: 'cat-1',
            subcategory: 'María',
            detail: '',
            totalAmountCents: toMoney(1000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(1000),
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            p2pMetadata: {
              role: 'DIRECT_LOAN_TAKEN',
              thirdPartyContactId: existing.id,
              thirdPartyName: 'María',
              productDescription: '',
              baseInstallmentAmountCents: toMoney(1000),
              totalMonthlyChargeCents: toMoney(1000),
            },
            createdAt: '',
            updatedAt: '',
          },
          blankName: {
            id: 'blankName',
            type: 'P2P_DEBT',
            categoryId: 'cat-1',
            subcategory: '   ',
            detail: '',
            totalAmountCents: toMoney(1000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(1000),
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            p2pMetadata: {
              role: 'DIRECT_LOAN_TAKEN',
              thirdPartyName: '',
              productDescription: '',
              baseInstallmentAmountCents: toMoney(1000),
              totalMonthlyChargeCents: toMoney(1000),
            },
            createdAt: '',
            updatedAt: '',
          },
          reuseMatch: {
            id: 'reuseMatch',
            type: 'P2P_DEBT',
            categoryId: 'cat-1',
            subcategory: 'maria',
            detail: '',
            totalAmountCents: toMoney(1000),
            totalInstallments: 1,
            currentInstallment: 1,
            installmentAmountCents: toMoney(1000),
            startDate: '2026-01-01',
            dueDay: 1,
            status: 'PENDING',
            p2pMetadata: {
              role: 'DIRECT_LOAN_TAKEN',
              thirdPartyName: '',
              productDescription: '',
              baseInstallmentAmountCents: toMoney(1000),
              totalMonthlyChargeCents: toMoney(1000),
            },
            createdAt: '',
            updatedAt: '',
          },
        },
      })

      const created = store.importLegacyContacts()
      expect(created).toHaveLength(0)
      expect(
        useObligationsStore.getState().obligations['reuseMatch']?.p2pMetadata?.thirdPartyContactId,
      ).toBe(existing.id)

      // Calling a second time yields no changes
      const queueSpy = vi.spyOn(useSyncStore.getState(), 'queueSyncDomain')
      expect(store.importLegacyContacts()).toHaveLength(0)
      expect(queueSpy).not.toHaveBeenCalled()
    })

    it('covers addObligation auto-indefinite, addQuickExpense defaults, clone with customSchedule, and updateObligation revert', () => {
      const store = useObligationsStore.getState()

      // EXPENSE with 12 installments defaults isRecurringIndefinite to true
      const autoExp = store.addObligation({
        type: 'EXPENSE',
        categoryId: 'cat-1',
        subcategory: 'Internet',
        detail: 'Fibra',
        totalAmountCents: toMoney(360000),
        totalInstallments: 12,
        currentInstallment: 1,
        installmentAmountCents: toMoney(30000),
        startDate: '2026-01-10',
        dueDay: 10,
      })
      expect(autoExp.isRecurringIndefinite).toBe(true)

      // Quick expense defaults (no date, no paymentMethod, no notes) and invalid date day fallback
      const q = store.addQuickExpense({
        categoryId: 'cat-1',
        description: 'Café',
        amountCents: toMoney(3500),
      })
      expect(q.detail).toBe('Tarjeta de Débito')

      const qInvalidDate = store.addQuickExpense({
        categoryId: 'cat-1',
        description: 'Te',
        amountCents: toMoney(1500),
        date: '2026-01-XX',
      })
      expect(qInvalidDate.dueDay).toBe(1)

      // Clone P2P obligation without customInstallmentAmountsCents
      const p2pNoCustom = store.addObligation({
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Sofia',
        detail: 'Simple',
        totalAmountCents: toMoney(10000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(10000),
        startDate: '2026-01-10',
        dueDay: 10,
        p2pMetadata: {
          role: 'DIRECT_LOAN_GIVEN',
          thirdPartyName: 'Sofia',
          productDescription: 'Simple',
          baseInstallmentAmountCents: toMoney(10000),
          totalMonthlyChargeCents: toMoney(10000),
        },
      })
      expect(store.cloneObligation(p2pNoCustom.id)?.p2pMetadata?.customInstallmentAmountsCents).toBeUndefined()

      // Clone P2P obligation with customInstallmentAmountsCents
      const p2p = store.addObligation({
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Pablo',
        detail: 'Préstamo',
        totalAmountCents: toMoney(30000),
        totalInstallments: 2,
        currentInstallment: 1,
        installmentAmountCents: toMoney(15000),
        startDate: '2026-01-10',
        dueDay: 10,
        p2pMetadata: {
          role: 'DIRECT_LOAN_GIVEN',
          thirdPartyName: 'Pablo',
          productDescription: 'Préstamo',
          baseInstallmentAmountCents: toMoney(15000),
          totalMonthlyChargeCents: toMoney(15000),
          customInstallmentAmountsCents: [toMoney(10000), toMoney(20000)],
        },
      })
      const clonedP2p = store.cloneObligation(p2p.id)
      expect(clonedP2p?.p2pMetadata?.customInstallmentAmountsCents).toEqual([10000, 20000])

      // Update obligation: increase currentInstallment to auto-amortize, then decrease to revert
      const debt = store.addObligation({
        categoryId: 'cat-1',
        subcategory: 'Crédito',
        detail: 'Test',
        totalAmountCents: toMoney(400000),
        totalInstallments: 4,
        currentInstallment: 1,
        installmentAmountCents: toMoney(100000),
        startDate: '2026-01-10',
        dueDay: 10,
      })
      store.updateObligation(debt.id, { detail: 'Sin cambio de cuota' })
      // Auto-amortize an installment whose dueDate is '—'
      useObligationsStore.setState(state => ({
        installments: {
          ...state.installments,
          'dash-inst': {
            id: 'dash-inst',
            obligationId: debt.id,
            installmentNumber: 1,
            dueDate: '—',
            amountCents: toMoney(100000),
            status: 'RENEGOTIATED',
          },
          'dash-pending': {
            id: 'dash-pending',
            obligationId: debt.id,
            installmentNumber: 1,
            dueDate: '—',
            amountCents: toMoney(100000),
            status: 'PENDING',
          },
        },
      }))
      store.updateObligation(debt.id, { currentInstallment: 3 })
      let insts = Object.values(useObligationsStore.getState().installments).filter(
        i => i.obligationId === debt.id,
      )
      expect(insts.filter(i => i.status === 'PAID').length).toBeGreaterThanOrEqual(2)

      // Mark one installment as PAID without Amortización note, and revert currentInstallment to 1
      store.updateObligation(debt.id, {
        currentInstallment: 1,
        isRecurringIndefinite: true,
      })
      insts = Object.values(useObligationsStore.getState().installments).filter(
        i => i.obligationId === debt.id,
      )
      expect(useObligationsStore.getState().obligations[debt.id]?.isRecurringIndefinite).toBe(true)
      expect(insts.filter(i => i.status === 'PENDING').length).toBeGreaterThanOrEqual(4)
    })

    it('softDeleteObligation keeps already PAID installments as PAID', () => {
      const store = useObligationsStore.getState()
      const debt = store.addObligation({
        categoryId: 'cat-1',
        subcategory: 'Crédito',
        detail: 'Mix',
        totalAmountCents: toMoney(200000),
        totalInstallments: 2,
        currentInstallment: 2,
        installmentAmountCents: toMoney(100000),
        startDate: '2026-01-10',
        dueDay: 10,
      })
      store.softDeleteObligation(debt.id)
      const insts = Object.values(useObligationsStore.getState().installments).filter(
        i => i.obligationId === debt.id,
      )
      expect(insts.some(i => i.status === 'PAID')).toBe(true)
      expect(insts.some(i => i.status === 'DELETED')).toBe(true)
    })
  })
})
