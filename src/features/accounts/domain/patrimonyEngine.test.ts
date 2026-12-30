import { describe, it, expect } from 'vitest'
import {
  computeAccountBalances,
  computeMonthlyCashRollover,
  computeNetWorth,
  computeTotalLiabilities,
  isLiquidAccount,
  isSavingsOrInvestmentAccount,
} from './patrimonyEngine'
import { toMoney } from '@/shared/types/money'
import type {
  CreditCardAccount,
  CreditCardPurchase,
  FinancialAccount,
  Installment,
  Obligation,
  PatrimonialTransfer,
} from '@/shared/types/domain'

describe('patrimonyEngine (FIN-06)', () => {
  const accounts: Record<string, FinancialAccount> = {
    'acc-checking': {
      id: 'acc-checking',
      name: 'Cuenta Corriente',
      type: 'BANK_CHECKING',
      initialBalanceCents: toMoney(1000000),
      reconciledAt: '2026-12-01',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    'acc-cash': {
      id: 'acc-cash',
      name: 'Efectivo',
      type: 'CASH',
      initialBalanceCents: toMoney(100000),
      reconciledAt: '2026-12-01',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    'acc-savings': {
      id: 'acc-savings',
      name: 'DAP',
      type: 'SAVINGS',
      initialBalanceCents: toMoney(500000),
      reconciledAt: '2026-12-01',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-01',
    },
    'acc-archived': {
      id: 'acc-archived',
      name: 'Cerrada',
      type: 'BANK_CHECKING',
      initialBalanceCents: toMoney(999999),
      isArchived: true,
      reconciledAt: '2026-01-01',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  }

  it('classifies liquid vs savings/investment account types', () => {
    expect(isLiquidAccount('BANK_CHECKING')).toBe(true)
    expect(isLiquidAccount('CASH')).toBe(true)
    expect(isLiquidAccount('SAVINGS')).toBe(false)
    expect(isSavingsOrInvestmentAccount('SAVINGS')).toBe(true)
    expect(isSavingsOrInvestmentAccount('INVESTMENT')).toBe(true)
    expect(isSavingsOrInvestmentAccount('CASH')).toBe(false)
  })

  it('keeps net worth unchanged when transferring 200,000 from checking to savings', () => {
    const baseNW = computeNetWorth({
      accounts,
      transfers: {},
      obligations: {},
      installments: {},
      creditCardAccounts: {},
      creditCardPurchases: {},
    })
    expect(baseNW.totalLiquidAssetsCents).toBe(1100000)
    expect(baseNW.totalSavingsAndInvestmentsCents).toBe(500000)
    expect(baseNW.totalAssetsCents).toBe(1600000)
    expect(baseNW.netWorthCents).toBe(1600000)

    const transfers: Record<string, PatrimonialTransfer> = {
      'tr-1': {
        id: 'tr-1',
        fromAccountId: 'acc-checking',
        toAccountId: 'acc-savings',
        amountCents: toMoney(200000),
        transferDate: '2026-12-05',
        period: '2026-12',
        type: 'SAVINGS_CONTRIBUTION',
        description: 'Ahorro mensual',
        createdAt: '2026-12-05',
      },
      'tr-future': {
        id: 'tr-future',
        fromAccountId: 'acc-checking',
        toAccountId: 'acc-savings',
        amountCents: toMoney(50000),
        transferDate: '2027-02-05',
        period: '2027-02',
        type: 'SAVINGS_CONTRIBUTION',
        description: 'Futuro',
        createdAt: '2026-12-05',
      },
    }

    const decBalances = computeAccountBalances(accounts, transfers, '2026-12')
    expect(decBalances.balancesByAccountId['acc-checking']).toBe(800000)
    expect(decBalances.balancesByAccountId['acc-savings']).toBe(700000)
    expect(decBalances.totalLiquidAssetsCents).toBe(900000)
    expect(decBalances.totalSavingsAndInvestmentsCents).toBe(700000)
    expect(decBalances.totalAssetsCents).toBe(1600000)

    const nwAfter = computeNetWorth({
      accounts,
      transfers,
      obligations: {},
      installments: {},
      creditCardAccounts: {},
      creditCardPurchases: {},
    })
    expect(nwAfter.netWorthCents).toBe(1600000)
  })

  it('computes total liabilities excluding P2P receivables, deleted/renegotiated, and paid CC periods', () => {
    const obligations: Record<string, Obligation> = {
      'obl-debt': {
        id: 'obl-debt',
        type: 'DEBT',
        categoryId: 'cat-1',
        subcategory: 'Auto',
        detail: '',
        totalAmountCents: toMoney(300000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(300000),
        startDate: '2026-12-10',
        dueDay: 10,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'obl-p2p-pay': {
        id: 'obl-p2p-pay',
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Me prestaron',
        detail: '',
        totalAmountCents: toMoney(50000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(50000),
        p2pMetadata: {
          role: 'DIRECT_LOAN_TAKEN',
          thirdPartyName: 'Luis',
          productDescription: 'Préstamo',
          baseInstallmentAmountCents: toMoney(50000),
          totalMonthlyChargeCents: toMoney(50000),
        },
        startDate: '2026-12-10',
        dueDay: 10,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'obl-p2p-rec': {
        id: 'obl-p2p-rec',
        type: 'P2P_DEBT',
        categoryId: 'cat-1',
        subcategory: 'Presté',
        detail: '',
        totalAmountCents: toMoney(100000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(100000),
        p2pMetadata: {
          role: 'LENT_MY_CARD',
          thirdPartyName: 'Ana',
          productDescription: 'TV',
          baseInstallmentAmountCents: toMoney(100000),
          totalMonthlyChargeCents: toMoney(100000),
        },
        startDate: '2026-12-10',
        dueDay: 10,
        status: 'PENDING',
        createdAt: '',
        updatedAt: '',
      },
      'obl-del': {
        id: 'obl-del',
        type: 'DEBT',
        categoryId: 'cat-1',
        subcategory: 'Del',
        detail: '',
        totalAmountCents: toMoney(10000),
        totalInstallments: 1,
        currentInstallment: 1,
        installmentAmountCents: toMoney(10000),
        startDate: '2026-12-10',
        dueDay: 10,
        status: 'DELETED',
        createdAt: '',
        updatedAt: '',
      },
    }
    const installments: Record<string, Installment> = {
      'i-debt': { id: 'i-debt', obligationId: 'obl-debt', installmentNumber: 1, dueDate: '2026-12-10', amountCents: toMoney(300000), status: 'PENDING' },
      'i-paid': { id: 'i-paid', obligationId: 'obl-debt', installmentNumber: 2, dueDate: '2026-11-10', amountCents: toMoney(300000), status: 'PAID' },
      'i-p2p-pay': { id: 'i-p2p-pay', obligationId: 'obl-p2p-pay', installmentNumber: 1, dueDate: '2026-12-10', amountCents: toMoney(50000), status: 'PENDING' },
      'i-p2p-rec': { id: 'i-p2p-rec', obligationId: 'obl-p2p-rec', installmentNumber: 1, dueDate: '2026-12-10', amountCents: toMoney(100000), status: 'PENDING' },
      'i-del': { id: 'i-del', obligationId: 'obl-del', installmentNumber: 1, dueDate: '2026-12-10', amountCents: toMoney(10000), status: 'PENDING' },
    }
    const ccAccounts: Record<string, CreditCardAccount> = {
      'cc-1': {
        id: 'cc-1',
        institution: 'Banco',
        accountName: 'Visa',
        creditLimitCents: toMoney(1000000),
        closingDay: 20,
        dueDay: 5,
        plastics: [],
        paidPeriods: ['2026-12'],
        createdAt: '',
        updatedAt: '',
      },
    }
    const ccPurchases: Record<string, CreditCardPurchase> = {
      'p-1': {
        id: 'p-1',
        accountId: 'cc-1',
        plasticId: 'pl-1',
        description: 'Laptop',
        purchaseDate: '2026-11-10',
        totalAmountCents: toMoney(200000),
        totalInstallments: 2,
        firstInstallmentPeriod: '2026-12', // 2026-12 paid, 2027-01 unpaid (100k)
        payerType: 'PROPIO',
        createdAt: '',
        updatedAt: '',
      },
    }

    const liabilities = computeTotalLiabilities(obligations, installments, ccAccounts, ccPurchases)
    expect(liabilities).toBe(450000) // 300k debt + 50k p2p payable + 100k active CC
  })

  it('computes monthly cash rollover accurately across periods including prior transfers and withdrawals', () => {
    expect(computeMonthlyCashRollover([], accounts, {}, {}, {})).toEqual([])

    const transfers: Record<string, PatrimonialTransfer> = {
      'tr-prev': {
        id: 'tr-prev',
        fromAccountId: 'acc-checking',
        toAccountId: 'acc-savings',
        amountCents: toMoney(100000),
        transferDate: '2026-11-10',
        period: '2026-11',
        type: 'SAVINGS_CONTRIBUTION',
        description: 'Previo',
        createdAt: '2026-11-10',
      },
      'tr-dec-save': {
        id: 'tr-dec-save',
        amountCents: toMoney(200000),
        transferDate: '2026-12-10',
        period: '2026-12',
        type: 'INVESTMENT_CONTRIBUTION',
        description: 'Aporte sin cuenta origen',
        createdAt: '2026-12-10',
      },
      'tr-jan-wd': {
        id: 'tr-jan-wd',
        fromAccountId: 'acc-savings',
        toAccountId: 'acc-checking',
        amountCents: toMoney(50000),
        transferDate: '2027-01-10',
        period: '2027-01',
        type: 'WITHDRAWAL',
        description: 'Retiro',
        createdAt: '2027-01-10',
      },
      'tr-internal': {
        id: 'tr-internal',
        fromAccountId: 'acc-checking',
        toAccountId: 'acc-cash',
        amountCents: toMoney(30000),
        transferDate: '2026-12-12',
        period: '2026-12',
        type: 'INTERNAL_TRANSFER',
        description: 'Giro cajero',
        createdAt: '2026-12-12',
      },
    }

    const rollover = computeMonthlyCashRollover(
      ['2026-12', '2027-01'],
      accounts,
      transfers,
      { '2026-12': 1000000, '2027-01': 1000000 },
      { '2026-12': 600000, '2027-01': 700000 },
    )

    // Initial liquid = 1.100.000 - 100.000 (tr-prev) = 1.000.000
    // Dec: 1.000.000 + 1.000.000 - 600.000 - 200.000 = 1.200.000
    expect(rollover[0]?.openingBalanceCents).toBe(1000000)
    expect(rollover[0]?.closingBalanceCents).toBe(1200000)
    // Jan: 1.200.000 + 1.000.000 - 700.000 + 50.000 = 1.550.000
    expect(rollover[1]?.openingBalanceCents).toBe(1200000)
    expect(rollover[1]?.closingBalanceCents).toBe(1550000)

    // Missing period income/outflow defaults to 0 and withdrawal without toAccountId counts as withdrawal
    const sparseRollover = computeMonthlyCashRollover(
      ['2026-12'],
      accounts,
      {
        'tr-wd-ext': {
          id: 'tr-wd-ext',
          fromAccountId: 'acc-savings',
          amountCents: toMoney(40000),
          transferDate: '2026-12-15',
          period: '2026-12',
          type: 'WITHDRAWAL',
          description: 'Rescate',
          createdAt: '2026-12-15',
        },
        'tr-noop': {
          id: 'tr-noop',
          amountCents: toMoney(10000),
          transferDate: '2026-12-16',
          period: '2026-12',
          type: 'BALANCE_ADJUSTMENT',
          description: 'Ajuste',
          createdAt: '2026-12-16',
        },
      },
      {},
      {},
    )
    expect(sparseRollover[0]?.incomesCents).toBe(0)
    expect(sparseRollover[0]?.personalOutflowsCents).toBe(0)
    expect(sparseRollover[0]?.savingsWithdrawalsCents).toBe(40000)
  })
})
