import { describe, it, expect } from 'vitest'
import type {
  Obligation,
  Installment,
  CreditCardAccount,
  CreditCardPurchase,
  Category,
  Income,
} from '@/shared/types/domain'
import { toMoney } from '@/shared/types/money'
import { buildPaymentCalendar } from '../buildPaymentCalendar'
import { assignPaymentWindows } from '../assignPaymentWindows'
import { calculateFinancialHealth } from '../calculateFinancialHealth'
import { prioritizeDebts } from '../prioritizeDebts'

describe('Payments Domain Logic', () => {
  const categories: Record<string, Category> = {
    'cat-1': {
      id: 'cat-1',
      name: 'Servicios',
      color: 'blue',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    'cat-2': {
      id: 'cat-2',
      name: 'Créditos',
      color: 'red',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  }

  const obligations: Record<string, Obligation> = {
    'obl-rent': {
      id: 'obl-rent',
      type: 'EXPENSE',
      categoryId: 'cat-1',
      subcategory: 'Arriendo',
      detail: 'Arriendo departamento',
      totalAmountCents: toMoney(450000),
      totalInstallments: 12,
      currentInstallment: 1,
      installmentAmountCents: toMoney(450000),
      startDate: '2026-10-01',
      dueDay: 1,
      status: 'PENDING',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    'obl-car': {
      id: 'obl-car',
      type: 'DEBT',
      categoryId: 'cat-2',
      subcategory: 'Crédito Auto',
      detail: 'Cuota 10/36',
      totalAmountCents: toMoney(7200000),
      totalInstallments: 36,
      currentInstallment: 10,
      installmentAmountCents: toMoney(200000),
      startDate: '2026-10-15',
      dueDay: 15,
      status: 'PENDING',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
    'obl-loan': {
      id: 'obl-loan',
      type: 'DEBT',
      categoryId: 'cat-2',
      subcategory: 'Crédito Consumo Banco',
      detail: 'Crédito fin de mes',
      totalAmountCents: toMoney(3000000),
      totalInstallments: 24,
      currentInstallment: 5,
      installmentAmountCents: toMoney(150000),
      startDate: '2026-10-30',
      dueDay: 30,
      status: 'PENDING',
      createdAt: '2026-10-01',
      updatedAt: '2026-10-01',
    },
  }

  const installments: Record<string, Installment> = {
    'inst-rent-oct': {
      id: 'inst-rent-oct',
      obligationId: 'obl-rent',
      installmentNumber: 1,
      dueDate: '2026-10-01',
      amountCents: toMoney(450000),
      status: 'PENDING',
      period: '2026-10',
    },
    'inst-car-oct': {
      id: 'inst-car-oct',
      obligationId: 'obl-car',
      installmentNumber: 10,
      dueDate: '2026-10-15',
      amountCents: toMoney(200000),
      status: 'PENDING',
      period: '2026-10',
    },
    'inst-loan-oct': {
      id: 'inst-loan-oct',
      obligationId: 'obl-loan',
      installmentNumber: 5,
      dueDate: '2026-10-30',
      amountCents: toMoney(150000),
      status: 'PENDING',
      period: '2026-10',
    },
    // Future installment for remaining calculation
    'inst-loan-nov': {
      id: 'inst-loan-nov',
      obligationId: 'obl-loan',
      installmentNumber: 6,
      dueDate: '2026-11-30',
      amountCents: toMoney(150000),
      status: 'PENDING',
      period: '2026-11',
    },
  }

  const creditCardAccounts: Record<string, CreditCardAccount> = {
    'cc-santander': {
      id: 'cc-santander',
      institution: 'Banco Santander',
      accountName: 'Visa Gold',
      creditLimitCents: toMoney(2000000),
      closingDay: 20,
      dueDay: 5,
      monthlyMaintenanceFeeCents: toMoney(3500),
      plastics: [],
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  }

  const creditCardPurchases: Record<string, CreditCardPurchase> = {
    'purchase-1': {
      id: 'purchase-1',
      accountId: 'cc-santander',
      plasticId: 'plastic-1',
      description: 'Supermercado en 3 cuotas',
      purchaseDate: '2026-09-10',
      totalAmountCents: toMoney(90000),
      totalInstallments: 3,
      firstInstallmentPeriod: '2026-10',
      payerType: 'PROPIO',
      createdAt: '2026-09-10',
      updatedAt: '2026-09-10',
    },
  }

  it('buildPaymentCalendar should aggregate installments and credit card balances', () => {
    const items = buildPaymentCalendar(
      {
        obligations,
        installments,
        creditCardAccounts,
        creditCardPurchases,
        categories,
      },
      '2026-10',
    )

    // Should contain: Arriendo (day 1), CC Santander (day 5), Crédito Auto (day 15), Crédito Consumo (day 30)
    expect(items).toHaveLength(4)
    expect(items[0]!.title).toBe('Arriendo')
    expect(items[0]!.dueDay).toBe(1)
    expect(items[0]!.isDebt).toBe(false)

    // Credit Card has 30.000 (1/3 of 90.000) + 3.500 mantención = 33.500 CLP
    const ccItem = items.find(i => i.sourceType === 'CREDIT_CARD')
    expect(ccItem).toBeDefined()
    expect(ccItem?.amountCents).toBe(33500)
    expect(ccItem?.dueDay).toBe(5)
    expect(ccItem?.isDebt).toBe(true)
  })

  it('assignPaymentWindows should correctly partition month-end vs mid-month obligations', () => {
    const calendarItems = buildPaymentCalendar(
      {
        obligations,
        installments,
        creditCardAccounts,
        creditCardPurchases,
        categories,
      },
      '2026-10',
    )

    const windows = assignPaymentWindows(calendarItems)
    expect(windows).toHaveLength(2)

    const salaryWindow = windows[0]! // Day 25 to 5
    const midMonthWindow = windows[1]! // Day 6 to 24

    expect(salaryWindow.id).toBe('window-salary-month-end')
    // Day 1 (Arriendo), Day 5 (CC), Day 30 (Consumo)
    expect(salaryWindow.items).toHaveLength(3)
    expect(salaryWindow.totalAmountCents).toBe(450000 + 33500 + 150000)

    // Mid-month: Day 15 (Crédito Auto)
    expect(midMonthWindow.id).toBe('window-mid-month')
    expect(midMonthWindow.items).toHaveLength(1)
    expect(midMonthWindow.items[0]!.title).toBe('Crédito Auto')
    expect(midMonthWindow.totalAmountCents).toBe(200000)
  })

  it('calculateFinancialHealth should compute correct burden percentage and alerts', () => {
    const calendarItems = buildPaymentCalendar(
      {
        obligations,
        installments,
        creditCardAccounts,
        creditCardPurchases,
        categories,
      },
      '2026-10',
    )

    const incomes: Income[] = [
      {
        id: 'inc-1',
        description: 'Sueldo Líquido',
        amountCents: toMoney(1200000), // $1.200.000 CLP
        type: 'FIXED',
        period: '2026-10',
        createdAt: '2026-10-01',
      },
    ]

    const metrics = calculateFinancialHealth(incomes, calendarItems, '2026-10')

    // Debt payments = CC (33.500) + Car (200.000) + Loan (150.000) = 383.500 CLP
    // Income = $1.200.000 CLP
    // Burden = (383.500 / 1.200.000) * 100 = ~31.95% -> 32.0%
    expect(metrics.totalMonthlyIncomeCents).toBe(1200000)
    expect(metrics.totalDebtInstallmentsCents).toBe(383500)
    expect(metrics.totalRecurringExpensesCents).toBe(450000) // Rent
    expect(metrics.financialBurdenPercentage).toBe(32)
    expect(metrics.burdenLevel).toBe('CAUTION')
    expect(metrics.freeDisposableCents).toBe(1200000 - 383500 - 450000)
  })

  it('prioritizeDebts should sort debts by Snowball (lowest balance first)', () => {
    const prioritized = prioritizeDebts({ obligations, installments, categories }, 'SNOWBALL')

    expect(prioritized).toHaveLength(2)
    // Loan has 2 pending installments ($300.000) vs Car has 1 pending ($200.000 in test mock)
    // Expect Car ($200.000) before Loan ($300.000)
    expect(prioritized[0]!.title).toBe('Crédito Auto')
    expect(prioritized[1]!.title).toBe('Crédito Consumo Banco')
    expect(prioritized[0]!.order).toBe(1)
    expect(prioritized[1]!.order).toBe(2)
  })

  it('prioritizeDebts should sort debts by Avalanche (highest interest rate first)', () => {
    const debtsWithRates: Record<string, Obligation> = {
      ...obligations,
      'obl-car': {
        ...obligations['obl-car']!,
        annualRatePercentage: 12.5, // 12.5%
      },
      'obl-loan': {
        ...obligations['obl-loan']!,
        annualRatePercentage: 28.9, // 28.9% -> Higher rate
      },
    }

    const prioritized = prioritizeDebts(
      { obligations: debtsWithRates, installments, categories },
      'AVALANCHE',
    )

    expect(prioritized).toHaveLength(2)
    // Loan has 28.9% rate vs Car has 12.5% rate -> Loan must be #1
    expect(prioritized[0]!.title).toBe('Crédito Consumo Banco')
    expect(prioritized[0]!.interestRatePercentage).toBe(28.9)
    expect(prioritized[0]!.order).toBe(1)

    expect(prioritized[1]!.title).toBe('Crédito Auto')
    expect(prioritized[1]!.interestRatePercentage).toBe(12.5)
    expect(prioritized[1]!.order).toBe(2)
  })

  it('groups cross-month calendar items chronologically and splits custom payment windows (day 10 to 9)', () => {
    const budgetPeriod = { mode: 'CUSTOM_DAY' as const, startDay: 10 }
    const decObligations: Record<string, Obligation> = {
      'obl-1': {
        ...obligations['obl-rent']!,
        id: 'obl-1',
        subcategory: 'Luz',
        dueDay: 15,
        startDate: '2026-12-15',
      },
      'obl-2': {
        ...obligations['obl-car']!,
        id: 'obl-2',
        subcategory: 'Arriendo Enero',
        dueDay: 5,
        startDate: '2027-01-05',
      },
    }
    const decInstallments: Record<string, Installment> = {
      'i-dec': {
        id: 'i-dec',
        obligationId: 'obl-1',
        installmentNumber: 1,
        dueDate: '2026-12-15',
        amountCents: toMoney(40000),
        status: 'PENDING',
      },
      'i-jan': {
        id: 'i-jan',
        obligationId: 'obl-2',
        installmentNumber: 1,
        dueDate: '2027-01-05',
        amountCents: toMoney(450000),
        status: 'PENDING',
      },
    }
    const decCCAccounts: Record<string, CreditCardAccount> = {
      'cc-santander': {
        ...creditCardAccounts['cc-santander']!,
        id: 'cc-santander',
        dueDay: 8,
        monthlyMaintenanceFeeCents: toMoney(0),
        paidPeriods: ['2027-01'],
      },
    }
    const decCCPurchases: Record<string, CreditCardPurchase> = {
      'purchase-1': {
        ...creditCardPurchases['purchase-1']!,
        accountId: 'cc-santander',
        totalAmountCents: toMoney(100000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2027-01', // Bank due 2027-01-08 -> 2026-12 budget period
      },
    }

    const calendar = buildPaymentCalendar(
      {
        obligations: decObligations,
        installments: decInstallments,
        creditCardAccounts: decCCAccounts,
        creditCardPurchases: decCCPurchases,
        categories,
      },
      '2026-12',
      budgetPeriod,
    )

    // Sorted chronologically: 2026-12-15, then 2027-01-05, then 2027-01-08
    expect(calendar.map(i => i.dueDate)).toEqual(['2026-12-15', '2027-01-05', '2027-01-08'])
    expect(calendar[2]!.isPaid).toBe(true)

    const windows = assignPaymentWindows(calendar, budgetPeriod)
    expect(windows).toHaveLength(2)
    expect(windows[0]!.id).toBe('window-cycle-first-half')
    expect(windows[0]!.items.map(i => i.dueDate)).toEqual(['2026-12-15'])
    expect(windows[1]!.id).toBe('window-cycle-second-half')
    expect(windows[1]!.items.map(i => i.dueDate)).toEqual(['2027-01-05', '2027-01-08'])
  })

  it('covers virtual recurring obligations, deleted/paid installments, and fallback labels in buildPaymentCalendar', () => {
    const extraObls: Record<string, Obligation> = {
      'obl-paid-sub': {
        ...obligations['obl-rent']!,
        id: 'obl-paid-sub',
        subcategory: 'Same',
        detail: 'Same',
        isRecurringIndefinite: false,
      },
      'obl-empty-title': {
        ...obligations['obl-car']!,
        id: 'obl-empty-title',
        subcategory: '',
        detail: '',
        dueDay: 0,
      },
      'obl-rec-virtual': {
        ...obligations['obl-rent']!,
        id: 'obl-rec-virtual',
        subcategory: '',
        detail: '',
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 0,
      },
      'obl-rec-virtual-sub': {
        ...obligations['obl-rent']!,
        id: 'obl-rec-virtual-sub',
        categoryId: 'cat-1',
        subcategory: 'Spotify',
        detail: 'Plan Duo',
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 12,
      },
      'obl-rec-materialized': {
        ...obligations['obl-rent']!,
        id: 'obl-rec-materialized',
        categoryId: 'cat-1',
        subcategory: 'Agua',
        detail: 'Agua',
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 15,
      },
      'obl-rec-future': {
        ...obligations['obl-rent']!,
        id: 'obl-rec-future',
        subcategory: 'Future Sub',
        isRecurringIndefinite: true,
        startDate: '2027-01-05',
      },
      'obl-rec-deleted': {
        ...obligations['obl-rent']!,
        id: 'obl-rec-deleted',
        isRecurringIndefinite: true,
        status: 'DELETED',
      },
    }
    const extraInsts: Record<string, Installment> = {
      'i-deleted': {
        id: 'i-deleted',
        obligationId: 'obl-paid-sub',
        installmentNumber: 1,
        dueDate: '2026-10-02',
        amountCents: toMoney(1000),
        status: 'DELETED',
      },
      'i-missing-obl': {
        id: 'i-missing-obl',
        obligationId: 'nonexistent',
        installmentNumber: 1,
        dueDate: '2026-10-02',
        amountCents: toMoney(1000),
        status: 'PENDING',
      },
      'i-paid': {
        id: 'i-paid',
        obligationId: 'obl-paid-sub',
        installmentNumber: 1,
        dueDate: '2026-10-03',
        amountCents: toMoney(12000),
        status: 'PAID',
        period: '2026-10',
        paidDate: '2026-10-02',
      },
      'i-empty': {
        id: 'i-empty',
        obligationId: 'obl-empty-title',
        installmentNumber: 1,
        dueDate: '',
        amountCents: toMoney(5000),
        status: 'PENDING',
      },
      'i-empty-2': {
        id: 'i-empty-2',
        obligationId: 'obl-empty-title',
        installmentNumber: 2,
        dueDate: '2026-10-04',
        amountCents: toMoney(5000),
        status: 'PENDING',
      },
      'i-rec-mat': {
        id: 'i-rec-mat',
        obligationId: 'obl-rec-materialized',
        installmentNumber: 1,
        dueDate: '2026-10-15',
        amountCents: toMoney(9000),
        status: 'PENDING',
      },
    }
    const extraCC: Record<string, CreditCardAccount> = {
      'cc-zero': {
        ...creditCardAccounts['cc-santander']!,
        id: 'cc-zero',
        dueDay: 0,
        monthlyMaintenanceFeeCents: toMoney(0),
      },
    }
    const otherPurchases: Record<string, CreditCardPurchase> = {
      'p-other': {
        ...creditCardPurchases['purchase-1']!,
        accountId: 'another-card',
      },
      'p-other-period': {
        ...creditCardPurchases['purchase-1']!,
        id: 'p-other-period',
        accountId: 'cc-zero',
        firstInstallmentPeriod: '2029-01',
        totalInstallments: 1,
      },
    }

    const items = buildPaymentCalendar(
      {
        obligations: extraObls,
        installments: extraInsts,
        creditCardAccounts: extraCC,
        creditCardPurchases: otherPurchases,
        categories,
      },
      '2026-10',
    )

    const paidItem = items.find(i => i.sourceId === 'i-paid')
    expect(paidItem?.isPaid).toBe(true)
    expect(paidItem?.paidDate).toBe('2026-10-02')
    expect(paidItem?.subtitle).toBeUndefined()

    const emptyItem = items.find(i => i.sourceId === 'i-empty-2')
    expect(emptyItem?.title).toBe('Obligación')

    const virtualItem = items.find(i => i.sourceId === 'obl-rec-virtual')
    expect(virtualItem?.title).toBe('Gasto Recurrente')
    expect(virtualItem?.isPaid).toBe(false)
    expect(virtualItem?.dueDate).toBe('2026-10-01')

    expect(items.find(i => i.sourceId === 'obl-rec-future')).toBeUndefined()
    expect(items.find(i => i.sourceType === 'CREDIT_CARD')).toBeUndefined()
  })

  it('covers HEALTHY, zero-income, and CRITICAL levels in calculateFinancialHealth', () => {
    const items = buildPaymentCalendar(
      {
        obligations,
        installments,
        creditCardAccounts,
        creditCardPurchases,
        categories,
      },
      '2026-10',
    )

    // Zero income (only another period present)
    const zeroIncomeMetrics = calculateFinancialHealth(
      [
        {
          id: 'inc-other',
          description: 'Otro mes',
          amountCents: toMoney(1000000),
          type: 'FIXED',
          period: '2026-09',
          createdAt: '2026-09-01',
        },
      ],
      items,
      '2026-10',
    )
    expect(zeroIncomeMetrics.financialBurdenPercentage).toBe(0)
    expect(zeroIncomeMetrics.burdenLevel).toBe('HEALTHY')

    // Low income -> >35% CRITICAL
    const criticalMetrics = calculateFinancialHealth(
      [
        {
          id: 'inc-low',
          description: 'Bajo ingreso',
          amountCents: toMoney(500000),
          type: 'FIXED',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      ],
      items,
      '2026-10',
    )
    expect(criticalMetrics.burdenLevel).toBe('CRITICAL')
  })

  it('covers avalanche tie-breaking, skipping non-pending/non-debt, and fallback titles in prioritizeDebts', () => {
    const obls: Record<string, Obligation> = {
      'd-del': { ...obligations['obl-car']!, id: 'd-del', status: 'DELETED' },
      'd-paid': { ...obligations['obl-car']!, id: 'd-paid', status: 'PAID' },
      'd-exp': { ...obligations['obl-rent']!, id: 'd-exp' },
      'd-no-pending': { ...obligations['obl-car']!, id: 'd-no-pending' },
      'd-tie-big': {
        ...obligations['obl-car']!,
        id: 'd-tie-big',
        subcategory: '',
        detail: '',
        annualRatePercentage: 10,
      },
      'd-tie-small': {
        ...obligations['obl-loan']!,
        id: 'd-tie-small',
        subcategory: 'Small',
        annualRatePercentage: 10,
      },
      'd-no-rate': {
        ...obligations['obl-loan']!,
        id: 'd-no-rate',
        subcategory: 'No Rate',
      },
    }
    const insts: Record<string, Installment> = {
      'i-big': {
        id: 'i-big',
        obligationId: 'd-tie-big',
        installmentNumber: 1,
        dueDate: '2026-10-10',
        amountCents: toMoney(200000),
        status: 'PENDING',
      },
      'i-small': {
        id: 'i-small',
        obligationId: 'd-tie-small',
        installmentNumber: 1,
        dueDate: '2026-10-10',
        amountCents: toMoney(50000),
        status: 'PENDING',
      },
      'i-norate': {
        id: 'i-norate',
        obligationId: 'd-no-rate',
        installmentNumber: 1,
        dueDate: '2026-10-10',
        amountCents: toMoney(30000),
        status: 'PENDING',
      },
      'i-paid-skip': {
        id: 'i-paid-skip',
        obligationId: 'd-no-rate',
        installmentNumber: 2,
        dueDate: '2026-09-10',
        amountCents: toMoney(30000),
        status: 'PAID',
      },
    }

    const res = prioritizeDebts({ obligations: obls, installments: insts })
    expect(res.map(d => d.id)).toEqual(['d-tie-small', 'd-tie-big', 'd-no-rate'])
    expect(res[1]?.title).toBe('Deuda')

    const resTwoNoRate = prioritizeDebts({
      obligations: {
        'd-a': { ...obligations['obl-loan']!, id: 'd-a', subcategory: 'A' },
        'd-b': { ...obligations['obl-loan']!, id: 'd-b', subcategory: 'B' },
      },
      installments: {
        'i-a': {
          id: 'i-a',
          obligationId: 'd-a',
          installmentNumber: 1,
          dueDate: '2026-10-10',
          amountCents: toMoney(5000),
          status: 'PENDING',
        },
        'i-b': {
          id: 'i-b',
          obligationId: 'd-b',
          installmentNumber: 1,
          dueDate: '2026-10-10',
          amountCents: toMoney(2000),
          status: 'PENDING',
        },
      },
    })
    expect(resTwoNoRate.map(d => d.id)).toEqual(['d-b', 'd-a'])
  })

  it('excludes P2P receivables and TERCERO credit card purchases from DTI and debt prioritization (FIN-03)', () => {
    const p2pObls: Record<string, Obligation> = {
      'o-own-debt': {
        ...obligations['obl-car']!,
        id: 'o-own-debt',
        subcategory: 'Deuda Propia',
      },
      'o-p2p-rec': {
        ...obligations['obl-car']!,
        id: 'o-p2p-rec',
        type: 'P2P_DEBT',
        subcategory: 'Presté Tarjeta',
        p2pMetadata: {
          role: 'LENT_MY_CARD',
          thirdPartyName: 'Ana',
          productDescription: 'TV',
          baseInstallmentAmountCents: toMoney(500000),
          totalMonthlyChargeCents: toMoney(500000),
        },
      },
      'o-p2p-pay': {
        ...obligations['obl-car']!,
        id: 'o-p2p-pay',
        type: 'P2P_DEBT',
        subcategory: 'Me Prestaron',
        p2pMetadata: {
          role: 'DIRECT_LOAN_TAKEN',
          thirdPartyName: 'Luis',
          productDescription: 'Préstamo',
          baseInstallmentAmountCents: toMoney(50000),
          totalMonthlyChargeCents: toMoney(50000),
        },
      },
    }
    const p2pInsts: Record<string, Installment> = {
      'i-own': {
        id: 'i-own',
        obligationId: 'o-own-debt',
        installmentNumber: 1,
        dueDate: '2026-10-10',
        amountCents: toMoney(200000),
        status: 'PENDING',
      },
      'i-rec': {
        id: 'i-rec',
        obligationId: 'o-p2p-rec',
        installmentNumber: 1,
        dueDate: '2026-10-12',
        amountCents: toMoney(500000),
        status: 'PENDING',
      },
      'i-pay': {
        id: 'i-pay',
        obligationId: 'o-p2p-pay',
        installmentNumber: 1,
        dueDate: '2026-10-14',
        amountCents: toMoney(50000),
        status: 'PENDING',
      },
    }
    const ccAccs: Record<string, CreditCardAccount> = {
      'cc-1': {
        ...creditCardAccounts['cc-santander']!,
        id: 'cc-1',
        monthlyMaintenanceFeeCents: toMoney(0),
      },
    }
    const ccPurchs: Record<string, CreditCardPurchase> = {
      'p-own': {
        ...creditCardPurchases['purchase-1']!,
        id: 'p-own',
        accountId: 'cc-1',
        totalAmountCents: toMoney(10000),
        totalInstallments: 3,
        firstInstallmentPeriod: '2026-08', // 2026-10 is 3rd installment -> 3334 exact!
        payerType: 'PROPIO',
      },
      'p-third': {
        ...creditCardPurchases['purchase-1']!,
        id: 'p-third',
        accountId: 'cc-1',
        totalAmountCents: toMoney(300000),
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-10',
        payerType: 'TERCERO',
      },
    }

    const calendar = buildPaymentCalendar(
      {
        obligations: p2pObls,
        installments: p2pInsts,
        creditCardAccounts: ccAccs,
        creditCardPurchases: ccPurchs,
        categories,
      },
      '2026-10',
    )

    const metrics = calculateFinancialHealth(
      [
        {
          id: 'inc-fixed',
          description: 'Sueldo',
          amountCents: toMoney(1000000),
          type: 'FIXED',
          status: 'REAL',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
        {
          id: 'inc-var',
          description: 'Bono',
          amountCents: toMoney(1000000),
          type: 'VARIABLE',
          status: 'REAL',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      ],
      calendar,
      '2026-10',
    )

    // Own debt = 200k + 50k + 3334 = 253334 (excludes 500k P2P receivable & 300k TERCERO card)
    expect(metrics.totalDebtInstallmentsCents).toBe(253334)
    expect(metrics.totalThirdPartyReceivablesCents).toBe(800000)
    expect(metrics.structuralMonthlyIncomeCents).toBe(1000000)
    expect(metrics.extraordinaryMonthlyIncomeCents).toBe(1000000)
    expect(metrics.structuralBurdenPercentage).toBe(25.3)
    expect(metrics.isStructuralAlert).toBe(false)

    // PrioritizeDebts must exclude LENT_MY_CARD
    const prioritized = prioritizeDebts({ obligations: p2pObls, installments: p2pInsts })
    expect(prioritized.map(d => d.id)).not.toContain('o-p2p-rec')
    expect(prioritized.map(d => d.id)).toContain('o-own-debt')
    expect(prioritized.map(d => d.id)).toContain('o-p2p-pay')
  })

  it('triggers structural alert when only variable/estimated income exists with debt (FIN-07)', () => {
    const calendar = buildPaymentCalendar(
      { obligations, installments, creditCardAccounts, creditCardPurchases, categories },
      '2026-10',
    )
    const metrics = calculateFinancialHealth(
      [
        {
          id: 'inc-est',
          description: 'Freelance estimado',
          amountCents: toMoney(2000000),
          type: 'VARIABLE',
          status: 'ESTIMATED',
          period: '2026-10',
          createdAt: '2026-10-01',
        },
      ],
      calendar,
      '2026-10',
    )
    expect(metrics.structuralMonthlyIncomeCents).toBe(0)
    expect(metrics.structuralBurdenPercentage).toBeNull()
    expect(metrics.structuralBurdenLevel).toBe('CRITICAL')
    expect(metrics.isStructuralAlert).toBe(true)
  })

  it('skips zero-CLP USD card purchases and marks recurring P2P receivables out of debt in buildPaymentCalendar', () => {
    const recObls: Record<string, Obligation> = {
      'obl-p2p-rec-indef': {
        ...obligations['obl-rent']!,
        id: 'obl-p2p-rec-indef',
        type: 'P2P_DEBT',
        subcategory: 'Préstamo Recurrente',
        isRecurringIndefinite: true,
        startDate: '2026-01-05',
        dueDay: 10,
        p2pMetadata: {
          role: 'DIRECT_LOAN_GIVEN',
          thirdPartyName: 'Sofía',
          productDescription: 'Aporte',
          baseInstallmentAmountCents: toMoney(30000),
          totalMonthlyChargeCents: toMoney(30000),
        },
        installmentAmountCents: toMoney(30000),
      },
    }
    const ccAccs: Record<string, CreditCardAccount> = {
      'cc-usd': {
        ...creditCardAccounts['cc-santander']!,
        id: 'cc-usd',
        monthlyMaintenanceFeeCents: toMoney(5000),
        maintenanceFeeWaiverThresholdCents: toMoney(100000),
      },
    }
    const ccPurchs: Record<string, CreditCardPurchase> = {
      'p-usd-zero': {
        ...creditCardPurchases['purchase-1']!,
        id: 'p-usd-zero',
        accountId: 'cc-usd',
        currency: 'USD',
        internationalAmountUSD: 40,
        totalAmountCents: toMoney(0),
        firstInstallmentPeriod: '2026-10',
        totalInstallments: 1,
      },
    }

    const calendar = buildPaymentCalendar(
      {
        obligations: recObls,
        installments: {},
        creditCardAccounts: ccAccs,
        creditCardPurchases: ccPurchs,
        categories,
      },
      '2026-10',
    )

    const recItem = calendar.find(i => i.sourceId === 'obl-p2p-rec-indef')
    expect(recItem?.isDebt).toBe(false)
    expect(recItem?.isThirdPartyReceivable).toBe(true)

    const cardItem = calendar.find(i => i.sourceId === 'cc-usd')
    expect(cardItem?.amountCents).toBe(5000) // only maintenance fee, zero-CLP USD skipped
  })
})
