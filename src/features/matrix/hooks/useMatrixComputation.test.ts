import { describe, it, expect } from 'vitest'
import { renderHook } from '@testing-library/react'
import {
  computeFinancialMatrix,
  generatePeriodsRange,
  useMatrixComputation,
  CREDIT_CARDS_CATEGORY_ID,
} from './useMatrixComputation'
import { toMoney } from '@/shared/types/money'
import type {
  Category,
  Obligation,
  Installment,
  ThirdPartyContact,
  CreditCardPurchase,
} from '@/shared/types/domain'

describe('Financial Matrix Computation', () => {
  it('generates correct range of periods', () => {
    const baseDate = new Date('2024-01-15T00:00:00Z')
    const periods = generatePeriodsRange(baseDate, 3)
    expect(periods).toEqual(['2024-01', '2024-02', '2024-03'])
  })

  it('aggregates categories by period correctly with totals', () => {
    const categories: Record<string, Category> = {
      'cat-banco': {
        id: 'cat-banco',
        name: 'Bancos',
        color: 'emerald',
        createdAt: '',
        updatedAt: '',
      },
      'cat-servicios': {
        id: 'cat-servicios',
        name: 'Servicios',
        color: 'sky',
        createdAt: '',
        updatedAt: '',
      },
    }

    const obligations: Record<string, Obligation> = {
      'obl-1': {
        id: 'obl-1',
        categoryId: 'cat-banco',
        subcategory: 'Crédito Hipotecario',
        detail: '',
        totalAmountCents: toMoney(1000000),
        totalInstallments: 10,
        currentInstallment: 1,
        installmentAmountCents: toMoney(100000),
        startDate: '2024-01-10',
        dueDay: 10,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'obl-2': {
        id: 'obl-2',
        categoryId: 'cat-servicios',
        subcategory: 'Luz',
        detail: '',
        totalAmountCents: toMoney(60000),
        totalInstallments: 2,
        currentInstallment: 1,
        installmentAmountCents: toMoney(30000),
        startDate: '2024-01-20',
        dueDay: 20,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
    }

    const installments: Record<string, Installment> = {
      'i-1': {
        id: 'i-1',
        obligationId: 'obl-1',
        installmentNumber: 1,
        dueDate: '2024-01-10',
        amountCents: toMoney(100000),
        status: 'PENDING',
      },
      'i-2': {
        id: 'i-2',
        obligationId: 'obl-1',
        installmentNumber: 2,
        dueDate: '2024-02-10',
        amountCents: toMoney(100000),
        status: 'PENDING',
      },
      'i-3': {
        id: 'i-3',
        obligationId: 'obl-2',
        installmentNumber: 1,
        dueDate: '2024-01-20',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
    }

    const periods = ['2024-01', '2024-02']
    const matrix = computeFinancialMatrix(categories, obligations, installments, periods)

    // Cell values
    expect(matrix.cells['cat-banco']?.['2024-01']).toBe(100000)
    expect(matrix.cells['cat-banco']?.['2024-02']).toBe(100000)
    expect(matrix.cells['cat-servicios']?.['2024-01']).toBe(30000)
    expect(matrix.cells['cat-servicios']?.['2024-02']).toBe(0)

    // Column totals
    expect(matrix.columnTotals['2024-01']).toBe(130000)
    expect(matrix.columnTotals['2024-02']).toBe(100000)

    // Row totals
    expect(matrix.rowTotals['cat-banco']).toBe(200000)
    expect(matrix.rowTotals['cat-servicios']).toBe(30000)

    // Subcategories breakdown
    expect(matrix.subcategoriesByCategory['cat-banco']).toHaveLength(1)
    expect(matrix.subcategoriesByCategory['cat-banco']![0]!.name).toBe('Crédito Hipotecario')
    expect(matrix.subcategoriesByCategory['cat-banco']![0]!.cells['2024-01']).toBe(100000)
    expect(matrix.subcategoriesByCategory['cat-banco']![0]!.cells['2024-02']).toBe(100000)
    expect(matrix.subcategoriesByCategory['cat-banco']![0]!.total).toBe(200000)

    expect(matrix.subcategoriesByCategory['cat-servicios']).toHaveLength(1)
    expect(matrix.subcategoriesByCategory['cat-servicios']![0]!.name).toBe('Luz')
    expect(matrix.subcategoriesByCategory['cat-servicios']![0]!.cells['2024-01']).toBe(30000)
    expect(matrix.subcategoriesByCategory['cat-servicios']![0]!.cells['2024-02']).toBe(0)
    expect(matrix.subcategoriesByCategory['cat-servicios']![0]!.total).toBe(30000)
  })

  it('integrates credit card accounts and purchases into matrix as Tarjetas de Crédito', () => {
    const categories: Record<string, Category> = {}
    const obligations: Record<string, Obligation> = {}
    const installments: Record<string, Installment> = {}
    const periods = ['2026-06', '2026-07', '2026-08']

    const creditCards = {
      'card-1': {
        id: 'card-1',
        institution: 'Banco Falabella',
        accountName: 'CMR Mastercard',
        creditLimitCents: toMoney(500000),
        closingDay: 19,
        dueDay: 5,
        plastics: [],
        createdAt: '',
        updatedAt: '',
      },
    }

    const purchases = {
      'pur-1': {
        id: 'pur-1',
        accountId: 'card-1',
        plasticId: 'plas-1',
        description: 'Lider Santa Amalia',
        purchaseDate: '2026-05-15',
        totalAmountCents: toMoney(189300),
        totalInstallments: 6,
        firstInstallmentPeriod: '2026-07',
        payerType: 'PROPIO' as const,
        createdAt: '',
        updatedAt: '',
      },
      'pur-2': {
        id: 'pur-2',
        accountId: 'card-1',
        plasticId: 'plas-1',
        description: 'Celular para Amigo',
        purchaseDate: '2026-05-14',
        totalAmountCents: toMoney(60000),
        totalInstallments: 2,
        firstInstallmentPeriod: '2026-06',
        payerType: 'TERCERO' as const,
        thirdPartyReceivable: {
          id: 'rec-1',
          thirdPartyName: 'Pedro',
          purchaseId: 'pur-2',
          totalOwedCents: toMoney(60000),
          amountCollectedCents: toMoney(0),
          status: 'PENDIENTE' as const,
          repayments: [],
        },
        createdAt: '',
        updatedAt: '',
      },
    }

    const matrix = computeFinancialMatrix(
      categories,
      obligations,
      installments,
      periods,
      creditCards,
      purchases,
    )

    // Verify system category exists
    const cardCat = matrix.categories.find(c => c.name === 'Tarjetas de Crédito')
    expect(cardCat).toBeDefined()

    // Monthly installment for pur-1: 189300 / 6 = 31550 (starts 2026-07)
    // Monthly installment for pur-2: 60000 / 2 = 30000 (starts 2026-06, spans 2026-06 and 2026-07)
    // June: pur-2 (30000)
    // July: pur-1 (31550) + pur-2 (30000) = 61550
    // August: pur-1 (31550)
    expect(matrix.cells[cardCat!.id]?.['2026-06']).toBe(30000)
    expect(matrix.cells[cardCat!.id]?.['2026-07']).toBe(61550)
    expect(matrix.cells[cardCat!.id]?.['2026-08']).toBe(31550)

    // Third party / P2P tracking
    expect(matrix.totalThirdPartyReceivables).toBe(60000) // pur-2 total in range
    expect(matrix.p2pGroups.find(g => g.personName === 'Pedro')).toBeDefined()

    // Subcategories should be grouped into a single summarized card row rather than 30 separate purchases
    const cardSubcats = matrix.subcategoriesByCategory[cardCat!.id]
    expect(cardSubcats).toBeDefined()
    expect(cardSubcats).toHaveLength(1)
    expect(cardSubcats![0]!.name).toBe('Banco Falabella - CMR Mastercard')
    expect(cardSubcats![0]!.cells['2026-06']).toBe(30000)
    expect(cardSubcats![0]!.cells['2026-07']).toBe(61550)
    expect(cardSubcats![0]!.cells['2026-08']).toBe(31550)
    expect(cardSubcats![0]!.total).toBe(123100)
  })

  it('assigns accurate financial statuses to matrix cells (PAID, OVERDUE, DUE_SOON, SCHEDULED)', () => {
    const categories: Record<string, Category> = {
      'cat-1': { id: 'cat-1', name: 'Servicios', color: 'sky', createdAt: '', updatedAt: '' },
    }
    const obligations: Record<string, Obligation> = {
      'obl-1': {
        id: 'obl-1',
        categoryId: 'cat-1',
        subcategory: 'Luz',
        detail: 'Enel',
        totalAmountCents: toMoney(120000),
        totalInstallments: 4,
        currentInstallment: 1,
        installmentAmountCents: toMoney(30000),
        startDate: '2026-08-05',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
    }
    const installments: Record<string, Installment> = {
      'i-aug': {
        id: 'i-aug',
        obligationId: 'obl-1',
        installmentNumber: 1,
        dueDate: '2026-08-05',
        amountCents: toMoney(30000),
        status: 'PAID',
        paidDate: '2026-08-04',
        period: '2026-08',
      },
      'i-sep': {
        id: 'i-sep',
        obligationId: 'obl-1',
        installmentNumber: 2,
        dueDate: '2026-09-05',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
      'i-oct': {
        id: 'i-oct',
        obligationId: 'obl-1',
        installmentNumber: 3,
        dueDate: '2026-10-25',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
      'i-nov': {
        id: 'i-nov',
        obligationId: 'obl-1',
        installmentNumber: 4,
        dueDate: '2026-11-25',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
    }

    const periods = ['2026-08', '2026-09', '2026-10', '2026-11']
    // Simulate reference date as 2026-10-10 (October 10, 2026)
    const referenceDate = new Date('2026-10-10T12:00:00Z')

    const matrix = computeFinancialMatrix(
      categories,
      obligations,
      installments,
      periods,
      {},
      {},
      referenceDate,
    )

    // In August (past): paid -> PAID
    expect(matrix.categoryCellStatuses['cat-1']?.['2026-08']).toBe('PAID')
    // In September (past): unpaid -> OVERDUE
    expect(matrix.categoryCellStatuses['cat-1']?.['2026-09']).toBe('OVERDUE')
    // In October (current month): due on 25th, reference is 10th -> DUE_SOON
    expect(matrix.categoryCellStatuses['cat-1']?.['2026-10']).toBe('DUE_SOON')
    // In November (future): -> SCHEDULED
    expect(matrix.categoryCellStatuses['cat-1']?.['2026-11']).toBe('SCHEDULED')

    // Subcategory matches as well
    const subcat = matrix.subcategoriesByCategory['cat-1']![0]!
    expect(subcat.cellStatuses?.['2026-08']).toBe('PAID')
    expect(subcat.cellStatuses?.['2026-09']).toBe('OVERDUE')
    expect(subcat.cellStatuses?.['2026-10']).toBe('DUE_SOON')
    expect(subcat.cellStatuses?.['2026-11']).toBe('SCHEDULED')
  })

  it('projects indefinite recurring obligations beyond materialized installments without dropping to zero', () => {
    const categories: Record<string, Category> = {
      'cat-suscrip': {
        id: 'cat-suscrip',
        name: 'Suscripciones',
        color: 'indigo',
        createdAt: '',
        updatedAt: '',
      },
    }
    const obligations: Record<string, Obligation> = {
      'obl-spotify': {
        id: 'obl-spotify',
        categoryId: 'cat-suscrip',
        subcategory: 'Spotify',
        detail: 'Premium',
        totalAmountCents: toMoney(120000),
        totalInstallments: 12,
        currentInstallment: 1,
        installmentAmountCents: toMoney(10000),
        isRecurringIndefinite: true,
        startDate: '2026-01-01',
        dueDay: 5,
        status: 'PENDING',
        type: 'EXPENSE',
        createdAt: '',
        updatedAt: '',
      },
    }
    // Only 1 installment materialized (e.g. 2026-01)
    const installments: Record<string, Installment> = {
      'inst-1': {
        id: 'inst-1',
        obligationId: 'obl-spotify',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(10000),
        status: 'PENDING',
      },
    }

    // We check month 14 and 15 (2027-02 and 2027-03)
    const periods = ['2026-01', '2027-02', '2027-03']
    const matrix = computeFinancialMatrix(categories, obligations, installments, periods)

    expect(matrix.cells['cat-suscrip']?.['2026-01']).toBe(10000)
    expect(matrix.cells['cat-suscrip']?.['2027-02']).toBe(10000)
    expect(matrix.cells['cat-suscrip']?.['2027-03']).toBe(10000)
    expect(matrix.columnTotals['2027-02']).toBe(10000)
    expect(matrix.columnTotals['2027-03']).toBe(10000)
  })

  it('aggregates all four P2P roles accurately into receivables, payables, and personal expenses', () => {
    const categories: Record<string, Category> = {
      'cat-p2p': {
        id: 'cat-p2p',
        name: 'Deudas con terceros',
        color: 'amber',
        createdAt: '',
        updatedAt: '',
      },
    }

    const baseObl = (
      id: string,
      role: 'LENT_MY_CARD' | 'DIRECT_LOAN_GIVEN' | 'USED_THEIR_CARD' | 'DIRECT_LOAN_TAKEN',
      name: string,
      amount: number,
    ): Obligation => ({
      id,
      categoryId: 'cat-p2p',
      subcategory: name,
      detail: `${role} detail`,
      totalAmountCents: toMoney(amount),
      totalInstallments: 1,
      currentInstallment: 1,
      installmentAmountCents: toMoney(amount),
      startDate: '2026-06-10',
      dueDay: 10,
      status: 'PENDING',
      type: 'P2P_DEBT',
      p2pMetadata: {
        role,
        thirdPartyName: name,
        productDescription: `${role} product`,
        baseInstallmentAmountCents: toMoney(amount),
        totalMonthlyChargeCents: toMoney(amount),
      },
      createdAt: '',
      updatedAt: '',
    })

    const obligations: Record<string, Obligation> = {
      'o-lent-card': baseObl('o-lent-card', 'LENT_MY_CARD', 'A', 10000),
      'o-loan-given': baseObl('o-loan-given', 'DIRECT_LOAN_GIVEN', 'B', 20000),
      'o-used-card': baseObl('o-used-card', 'USED_THEIR_CARD', 'C', 30000),
      'o-loan-taken': baseObl('o-loan-taken', 'DIRECT_LOAN_TAKEN', 'D', 40000),
    }

    const installments: Record<string, Installment> = {
      'i-1': {
        id: 'i-1',
        obligationId: 'o-lent-card',
        installmentNumber: 1,
        dueDate: '2026-06-10',
        amountCents: toMoney(10000),
        status: 'PENDING',
      },
      'i-2': {
        id: 'i-2',
        obligationId: 'o-loan-given',
        installmentNumber: 1,
        dueDate: '2026-06-10',
        amountCents: toMoney(20000),
        status: 'PENDING',
      },
      'i-3': {
        id: 'i-3',
        obligationId: 'o-used-card',
        installmentNumber: 1,
        dueDate: '2026-06-10',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
      'i-4': {
        id: 'i-4',
        obligationId: 'o-loan-taken',
        installmentNumber: 1,
        dueDate: '2026-06-10',
        amountCents: toMoney(40000),
        status: 'PENDING',
      },
    }

    const matrix = computeFinancialMatrix(categories, obligations, installments, ['2026-06'])

    // Receivables: LENT_MY_CARD (10k) + DIRECT_LOAN_GIVEN (20k) = 30k
    expect(matrix.totalThirdPartyReceivables).toBe(30000)
    // Payables: USED_THEIR_CARD (30k) + DIRECT_LOAN_TAKEN (40k) = 70k
    expect(matrix.totalThirdPartyPayables).toBe(70000)
    // Personal expenses include only payables (70k), not receivables
    expect(matrix.totalPersonalExpenses).toBe(70000)
    expect(matrix.p2pGroups).toHaveLength(4)
  })

  it('groups installments, recurring obligations and credit card bills using custom budgetPeriod (day 10 to 9)', () => {
    const budgetPeriod = { mode: 'CUSTOM_DAY' as const, startDay: 10 }
    const categories: Record<string, Category> = {
      'cat-1': {
        id: 'cat-1',
        name: 'Servicios',
        color: 'cyan',
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    }
    const obligations: Record<string, Obligation> = {
      'o-rent': {
        id: 'o-rent',
        type: 'EXPENSE',
        categoryId: 'cat-1',
        subcategory: 'Arriendo',
        detail: 'Mensual',
        totalAmountCents: toMoney(500000),
        totalInstallments: 2,
        currentInstallment: 1,
        installmentAmountCents: toMoney(500000),
        startDate: '2026-12-15',
        dueDay: 15,
        status: 'PENDING',
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
      'o-sub': {
        id: 'o-sub',
        type: 'EXPENSE',
        categoryId: 'cat-1',
        subcategory: 'Internet',
        detail: 'Recurrente',
        totalAmountCents: toMoney(30000),
        totalInstallments: 12,
        currentInstallment: 1,
        installmentAmountCents: toMoney(30000),
        isRecurringIndefinite: true,
        startDate: '2026-12-10',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    }
    const installments: Record<string, Installment> = {
      'i-dec-15': {
        id: 'i-dec-15',
        obligationId: 'o-rent',
        installmentNumber: 1,
        dueDate: '2026-12-15', // >= 10 -> 2026-12
        amountCents: toMoney(500000),
        status: 'PENDING',
      },
      'i-jan-05': {
        id: 'i-jan-05',
        obligationId: 'o-rent',
        installmentNumber: 2,
        dueDate: '2027-01-05', // < 10 -> 2026-12
        amountCents: toMoney(500000),
        status: 'PENDING',
      },
    }
    const ccAccounts = {
      'cc-1': {
        id: 'cc-1',
        institution: 'Banco Test',
        accountName: 'Visa',
        creditLimitCents: toMoney(1000000),
        closingDay: 20,
        dueDay: 5,
        plastics: [],
        createdAt: '2026-12-01',
        updatedAt: '2026-12-01',
      },
    }
    const ccPurchases = {
      'p-1': {
        id: 'p-1',
        accountId: 'cc-1',
        plasticId: 'pl-1',
        description: 'Supermercado',
        purchaseDate: '2026-12-12',
        totalAmountCents: toMoney(120000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2027-01', // Bank due date 2027-01-05 -> budget period 2026-12
        payerType: 'PROPIO' as const,
        createdAt: '2026-12-12',
        updatedAt: '2026-12-12',
      },
    }

    const matrix = computeFinancialMatrix(
      categories,
      obligations,
      installments,
      ['2026-12', '2027-01'],
      ccAccounts,
      ccPurchases,
      new Date(2027, 0, 5), // Jan 5, 2027 -> still in 2026-12 budget period
      {},
      budgetPeriod,
    )

    // Both Dec 15 and Jan 5 installments (1,000,000) + virtual recurring due 2027-01-05 (30,000) fall in 2026-12
    expect(matrix.cells['cat-1']?.['2026-12']).toBe(1030000)
    // Next period 2027-01 gets virtual recurring due 2027-02-05 (30,000)
    expect(matrix.cells['cat-1']?.['2027-01']).toBe(30000)
    // Credit card due 2027-01-05 falls in 2026-12 budget period
    expect(matrix.cells['system-credit-cards']?.['2026-12']).toBe(120000)
    expect(matrix.cells['system-credit-cards']?.['2027-01']).toBe(0)
    expect(matrix.columnTotals['2026-12']).toBe(1150000)
  })

  it('handles duplicate subcategories, missing categories, deleted items, contacts, and orphan credit card purchases', () => {
    const categories: Record<string, Category> = {
      'cat-1': { id: 'cat-1', name: 'General', color: 'slate', createdAt: '', updatedAt: '' },
    }
    const contacts: Record<string, ThirdPartyContact> = {
      'c-1': { id: 'c-1', name: 'Carlos Canonical', createdAt: '', updatedAt: '' },
    }
    const obligations: Record<string, Obligation> = {
      'o-del': {
        id: 'o-del',
        categoryId: 'cat-1',
        subcategory: 'Deleted',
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
      'o-dup-a': {
        id: 'o-dup-a',
        categoryId: 'cat-1',
        subcategory: '   ',
        detail: 'First empty subcat',
        totalAmountCents: toMoney(5000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(5000),
        startDate: '2026-01-05',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'o-dup-b': {
        id: 'o-dup-b',
        categoryId: 'cat-1',
        subcategory: '',
        detail: 'Second empty subcat',
        totalAmountCents: toMoney(7000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(7000),
        startDate: '2026-01-05',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'o-orphan-cat': {
        id: 'o-orphan-cat',
        categoryId: 'cat-missing',
        subcategory: 'Orphan',
        detail: 'No cat',
        totalAmountCents: toMoney(8000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(8000),
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'o-orphan-rec-only': {
        id: 'o-orphan-rec-only',
        categoryId: 'cat-missing-2',
        subcategory: '',
        detail: 'Virtual only',
        totalAmountCents: toMoney(4000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(4000),
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 0,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'o-future-rec': {
        id: 'o-future-rec',
        categoryId: 'cat-1',
        subcategory: 'Future Rec',
        detail: 'Starts later',
        totalAmountCents: toMoney(2000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(2000),
        isRecurringIndefinite: true,
        startDate: '2029-01-05',
        dueDay: 5,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'o-p2p-contact': {
        id: 'o-p2p-contact',
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Fallback Name',
        detail: 'Loan',
        totalAmountCents: toMoney(10000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(10000),
        startDate: '2026-01-10',
        dueDay: 10,
        status: 'PENDING',
        p2pMetadata: {
          role: 'DIRECT_LOAN_GIVEN',
          thirdPartyContactId: 'c-1',
          thirdPartyName: 'Old Name',
          productDescription: '',
          baseInstallmentAmountCents: toMoney(10000),
          totalMonthlyChargeCents: toMoney(10000),
        },
        createdAt: '',
        updatedAt: '',
      },
      'o-p2p-fallback': {
        id: 'o-p2p-fallback',
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Subcat Fallback',
        detail: 'Detail',
        totalAmountCents: toMoney(5000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(5000),
        startDate: '2026-01-10',
        dueDay: 10,
        status: 'PENDING',
        p2pMetadata: {
          role: 'USED_THEIR_CARD',
          thirdPartyName: '',
          productDescription: 'Prod',
          baseInstallmentAmountCents: toMoney(5000),
          totalMonthlyChargeCents: toMoney(5000),
        },
        createdAt: '',
        updatedAt: '',
      },
    }
    const installments: Record<string, Installment> = {
      'i-del': {
        id: 'i-del',
        obligationId: 'o-dup-a',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(5000),
        status: 'DELETED',
      },
      'i-no-obl': {
        id: 'i-no-obl',
        obligationId: 'o-nonexistent',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(5000),
        status: 'PENDING',
      },
      'i-dup-a': {
        id: 'i-dup-a',
        obligationId: 'o-dup-a',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(5000),
        status: 'PENDING',
      },
      'i-dup-b': {
        id: 'i-dup-b',
        obligationId: 'o-dup-b',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(7000),
        status: 'PENDING',
      },
      'i-orphan': {
        id: 'i-orphan',
        obligationId: 'o-orphan-cat',
        installmentNumber: 1,
        dueDate: '2026-01-05',
        amountCents: toMoney(8000),
        status: 'PENDING',
      },
      'i-outside': {
        id: 'i-outside',
        obligationId: 'o-dup-a',
        installmentNumber: 2,
        dueDate: '2029-01-05',
        amountCents: toMoney(1000),
        status: 'PENDING',
      },
      'i-p2p-c': {
        id: 'i-p2p-c',
        obligationId: 'o-p2p-contact',
        installmentNumber: 1,
        dueDate: '2026-01-10',
        amountCents: toMoney(10000),
        status: 'PENDING',
      },
    }
    const purchases: Record<string, CreditCardPurchase> = {
      'p-orphan': {
        id: 'p-orphan',
        accountId: '',
        plasticId: 'pl-x',
        description: 'Orphan card purchase',
        purchaseDate: '2026-01-02',
        totalAmountCents: toMoney(20000),
        totalInstallments: 0,
        firstInstallmentPeriod: '2026-01',
        payerType: 'TERCERO',
        createdAt: '',
        updatedAt: '',
      },
      'p-out': {
        id: 'p-out',
        accountId: 'acc-missing',
        plasticId: 'pl-x',
        description: 'Outside range purchase',
        purchaseDate: '2029-01-02',
        totalAmountCents: toMoney(15000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2029-01',
        payerType: 'PROPIO',
        createdAt: '',
        updatedAt: '',
      },
    }

    const matrix = computeFinancialMatrix(
      categories,
      obligations,
      installments,
      ['2026-01', '2026-02'],
      {},
      purchases,
      new Date(2026, 2, 15), // Mar 15 2026 -> virtual recurring obligations are OVERDUE
      contacts,
    )

    expect(matrix.cells['cat-missing']?.['2026-01']).toBe(8000)
    expect(matrix.cells['cat-missing']?.['2026-02']).toBe(8000)
    expect(matrix.cells['cat-missing-2']?.['2026-01']).toBe(4000)
    expect(matrix.cells['cat-1']?.['2026-01']).toBe(22000)
    const emptySubcat = matrix.subcategoriesByCategory['cat-1']?.find(
      s => s.name === 'Sin subcategoría',
    )
    expect(emptySubcat?.obligationIds).toEqual(['o-dup-a', 'o-dup-b'])
    expect(matrix.p2pGroups.some(g => g.personName === 'Carlos Canonical')).toBe(true)
    expect(matrix.p2pGroups.some(g => g.personName === 'Subcat Fallback')).toBe(true)
    expect(matrix.p2pGroups.some(g => g.personName === 'Tercero')).toBe(true)
    expect(matrix.cells[CREDIT_CARDS_CATEGORY_ID]?.['2026-01']).toBe(20000)
    expect(matrix.totalThirdPartyReceivables).toBe(30000)
  })

  it('useMatrixComputation hook returns computed matrix data', () => {
    const { result } = renderHook(() => useMatrixComputation(new Date(2026, 0, 1), 3))
    expect(result.current.periods).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(result.current.grandTotal).toBeTypeOf('number')
  })

  it('includes monthly maintenance fee with waiver, exact rounding, and strict personal vs passthrough split (FIN-03/FIN-04)', () => {
    const categories: Record<string, Category> = {
      'cat-food': { id: 'cat-food', name: 'Supermercado', color: 'emerald', createdAt: '', updatedAt: '' },
    }
    const ccAccounts = {
      'cc-fee': {
        id: 'cc-fee',
        institution: 'Banco Test',
        accountName: 'Visa Fee',
        creditLimitCents: toMoney(1000000),
        monthlyMaintenanceFeeCents: toMoney(3500),
        maintenanceFeeWaiverThresholdCents: toMoney(50000),
        closingDay: 20,
        dueDay: 5,
        plastics: [],
        createdAt: '',
        updatedAt: '',
      },
    }
    const ccPurchases: Record<string, CreditCardPurchase> = {
      'p-split': {
        id: 'p-split',
        accountId: 'cc-fee',
        plasticId: 'pl-1',
        description: 'Compra 3 cuotas',
        purchaseDate: '2026-05-10',
        totalAmountCents: toMoney(10000), // 3333, 3333, 3334
        totalInstallments: 3,
        firstInstallmentPeriod: '2026-06',
        categoryId: 'cat-food',
        payerType: 'PROPIO',
        createdAt: '',
        updatedAt: '',
      },
      'p-waive': {
        id: 'p-waive',
        accountId: 'cc-fee',
        plasticId: 'pl-1',
        description: 'Compra grande agosto',
        purchaseDate: '2026-07-10',
        totalAmountCents: toMoney(60000), // >= 50k threshold in 2026-08 -> fee waived!
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-08',
        payerType: 'PROPIO',
        createdAt: '',
        updatedAt: '',
      },
      'p-third': {
        id: 'p-third',
        accountId: 'cc-fee',
        plasticId: 'pl-1',
        description: 'Compra tercero',
        purchaseDate: '2026-05-10',
        totalAmountCents: toMoney(20000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-06',
        payerType: 'TERCERO',
        thirdPartyReceivable: {
          id: 'r-1',
          thirdPartyName: 'Carlos',
          purchaseId: 'p-third',
          totalOwedCents: toMoney(20000),
          amountCollectedCents: toMoney(0),
          status: 'PENDIENTE',
          repayments: [],
        },
        createdAt: '',
        updatedAt: '',
      },
    }

    const byCard = computeFinancialMatrix(
      categories,
      {},
      {},
      ['2026-06', '2026-07', '2026-08'],
      ccAccounts,
      ccPurchases,
      new Date(2026, 5, 1),
      {},
      undefined,
      'payment_method',
    )

    // 2026-06: 3333 (own) + 20000 (third) + 3500 (fee since 23333 < 50000) = 26833
    expect(byCard.personalColumnTotals['2026-06']).toBe(6833)
    expect(byCard.receivableColumnTotals['2026-06']).toBe(20000)
    expect(byCard.columnTotals['2026-06']).toBe(26833)

    // 2026-07: 3333 (own) + 3500 (fee) = 6833
    expect(byCard.personalColumnTotals['2026-07']).toBe(6833)

    // 2026-08: 3334 (exact remainder!) + 60000 (own) + 0 (fee waived!) = 63334
    expect(byCard.personalColumnTotals['2026-08']).toBe(63334)

    // Now compute by consumption_category (FIN-07): totals must be identical!
    const byCategory = computeFinancialMatrix(
      categories,
      {},
      {},
      ['2026-06', '2026-07', '2026-08'],
      ccAccounts,
      ccPurchases,
      new Date(2026, 5, 1),
      {},
      undefined,
      'consumption_category',
    )

    expect(byCategory.cells['cat-food']?.['2026-06']).toBe(3333)
    expect(byCategory.cells['cat-food']?.['2026-07']).toBe(3333)
    expect(byCategory.cells['cat-food']?.['2026-08']).toBe(3334)
    expect(byCategory.totalPersonalExpenses).toBe(byCard.totalPersonalExpenses)
    expect(byCategory.totalThirdPartyReceivables).toBe(byCard.totalThirdPartyReceivables)
    expect(byCategory.grandTotal).toBe(byCard.grandTotal)
    expect(byCategory.personalColumnTotals).toEqual(byCard.personalColumnTotals)
    expect(byCategory.receivableColumnTotals).toEqual(byCard.receivableColumnTotals)
  })

  it('skips zero-CLP USD purchases, handles custom budget period maintenance fees and fallback labels', () => {
    const budgetPeriod = { mode: 'CUSTOM_DAY' as const, startDay: 10 }
    const ccAccounts = {
      'cc-only-fee': {
        id: 'cc-only-fee',
        institution: 'Banco Fee',
        accountName: 'Mastercard',
        creditLimitCents: toMoney(500000),
        monthlyMaintenanceFeeCents: toMoney(4000),
        closingDay: 20,
        dueDay: 0, // fallback to 5
        plastics: [],
        createdAt: '',
        updatedAt: '',
      },
    }
    const ccPurchases: Record<string, CreditCardPurchase> = {
      'p-usd-only': {
        id: 'p-usd-only',
        accountId: 'cc-only-fee',
        plasticId: 'pl-1',
        description: 'USD only',
        purchaseDate: '2026-06-05',
        totalAmountCents: toMoney(0),
        currency: 'USD',
        internationalAmountUSD: 25,
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-06',
        payerType: 'PROPIO',
        createdAt: '',
        updatedAt: '',
      },
      'p-orphan-cat': {
        id: 'p-orphan-cat',
        accountId: 'unknown-acc',
        plasticId: 'pl-1',
        description: 'Compra sin tarjeta',
        purchaseDate: '2026-06-15',
        totalAmountCents: toMoney(15000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-07', // dueDay fallback 5 < 10 -> budgetPeriod 2026-06
        categoryId: 'cat-valid',
        payerType: 'TERCERO',
        createdAt: '',
        updatedAt: '',
      },
    }
    const categories: Record<string, Category> = {
      'cat-valid': { id: 'cat-valid', name: 'Viajes', color: 'sky', createdAt: '', updatedAt: '' },
    }

    const matrix = computeFinancialMatrix(
      categories,
      {},
      {},
      ['2026-06', '2026-07'],
      ccAccounts,
      ccPurchases,
      new Date(2026, 5, 1),
      {},
      budgetPeriod,
      'consumption_category',
    )

    // USD 0 CLP skipped; cc-only-fee contributes 4000 fee in 2026-06 & 2026-07; orphan purchase is 15000 receivable in 2026-06
    expect(matrix.cells[CREDIT_CARDS_CATEGORY_ID]?.['2026-06']).toBe(4000)
    expect(matrix.cells['cat-valid']?.['2026-06']).toBe(15000)
    expect(matrix.receivableColumnTotals['2026-06']).toBe(15000)
    expect(matrix.personalColumnTotals['2026-06']).toBe(4000)
    expect(matrix.p2pGroups.some(g => g.personName === 'Tercero')).toBe(true)
  })
})
