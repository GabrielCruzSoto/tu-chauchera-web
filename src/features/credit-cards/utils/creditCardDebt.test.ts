import { describe, it, expect } from 'vitest'
import { computeCreditCardDebtSummary } from './creditCardDebt'
import { toMoney } from '@/shared/types/money'
import type { CreditCardAccount, CreditCardPurchase } from '@/shared/types/domain'

function makeAccount(overrides: Partial<CreditCardAccount> = {}): CreditCardAccount {
  return {
    id: 'cc-1',
    institution: 'Banco Test',
    accountName: 'Visa Signature',
    creditLimitCents: toMoney(1000000),
    closingDay: 20,
    dueDay: 5,
    plastics: [],
    paidPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
    ...overrides,
  }
}

function makePurchase(overrides: Partial<CreditCardPurchase> = {}): CreditCardPurchase {
  return {
    id: 'p-1',
    accountId: 'cc-1',
    plasticId: 'pl-1',
    description: 'Compra Test',
    purchaseDate: '2026-05-10',
    totalAmountCents: toMoney(10000),
    totalInstallments: 3,
    firstInstallmentPeriod: '2026-06',
    payerType: 'PROPIO',
    createdAt: '2026-05-10',
    updatedAt: '2026-05-10',
    ...overrides,
  }
}

describe('computeCreditCardDebtSummary (FIN-02)', () => {
  it('discounts paid periods incrementally with exact integer rounding (10000 / 3 = 3333, 3333, 3334)', () => {
    const purchases = [makePurchase()]

    const nonePaid = computeCreditCardDebtSummary(makeAccount({ paidPeriods: [] }), purchases)
    expect(nonePaid.nationalActiveDebtCents).toBe(10000)

    const onePaid = computeCreditCardDebtSummary(
      makeAccount({ paidPeriods: ['2026-06'] }),
      purchases,
    )
    expect(onePaid.nationalActiveDebtCents).toBe(6667)

    const twoPaid = computeCreditCardDebtSummary(
      makeAccount({ paidPeriods: ['2026-06', '2026-07'] }),
      purchases,
    )
    expect(twoPaid.nationalActiveDebtCents).toBe(3334)

    const allPaid = computeCreditCardDebtSummary(
      makeAccount({ paidPeriods: ['2026-06', '2026-07', '2026-08'] }),
      purchases,
    )
    expect(allPaid.nationalActiveDebtCents).toBe(0)
    expect(allPaid.nationalUtilizationPct).toBe(0)
    expect(allPaid.nationalAvailableCents).toBe(1000000)
    expect(allPaid.isAnyOverLimit).toBe(false)
  })

  it('separates national (CLP) and international (USD) debt and limits independently', () => {
    const account = makeAccount({
      creditLimitCents: toMoney(500000),
      hasInternationalLimit: true,
      internationalCreditLimitUSD: 1000,
      paidPeriods: ['2026-06'],
    })

    const purchases: CreditCardPurchase[] = [
      makePurchase({
        id: 'p-clp',
        totalAmountCents: toMoney(600000),
        totalInstallments: 2,
        firstInstallmentPeriod: '2026-06', // 2026-06 paid -> 300k remaining
      }),
      makePurchase({
        id: 'p-usd',
        currency: 'USD',
        totalAmountCents: toMoney(0),
        internationalAmountUSD: 1200,
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-07', // unpaid -> 1200 USD > 1000 USD limit
      }),
      makePurchase({
        id: 'p-usd-paid',
        currency: 'USD',
        totalAmountCents: toMoney(0),
        internationalAmountUSD: 300,
        totalInstallments: 1,
        firstInstallmentPeriod: '2026-06', // paid -> excluded
      }),
      makePurchase({
        id: 'p-other-card',
        accountId: 'cc-other',
        totalAmountCents: toMoney(999999),
      }),
    ]

    const res = computeCreditCardDebtSummary(account, purchases)
    expect(res.nationalActiveDebtCents).toBe(300000)
    expect(res.nationalUtilizationPct).toBe(60)
    expect(res.isNationalOverLimit).toBe(false)
    expect(res.nationalAvailableCents).toBe(200000)

    expect(res.hasInternationalLimit).toBe(true)
    expect(res.internationalActiveDebtUSD).toBe(1200)
    expect(res.internationalUtilizationPct).toBe(120)
    expect(res.isInternationalOverLimit).toBe(true)
    expect(res.internationalExcessUSD).toBe(200)
    expect(res.internationalAvailableUSD).toBe(0)
    expect(res.isAnyOverLimit).toBe(true)
  })

  it('handles zero national limit, over-limit excess, and USD purchase without internationalAmountUSD', () => {
    const zeroLimit = makeAccount({ creditLimitCents: toMoney(0) })
    const resZero = computeCreditCardDebtSummary(zeroLimit, [
      makePurchase({ totalAmountCents: toMoney(50000), totalInstallments: 1 }),
    ])
    expect(resZero.isNationalOverLimit).toBe(false)
    expect(resZero.nationalUtilizationPct).toBe(0)
    expect(resZero.nationalAvailableCents).toBe(0)

    const overNational = makeAccount({ creditLimitCents: toMoney(100000) })
    const resOver = computeCreditCardDebtSummary(overNational, [
      makePurchase({ totalAmountCents: toMoney(150000), totalInstallments: 1 }),
    ])
    expect(resOver.isNationalOverLimit).toBe(true)
    expect(resOver.nationalExcessCents).toBe(50000)

    const intlFallback = makeAccount({
      hasInternationalLimit: true,
      internationalCreditLimitUSD: 500,
    })
    const resFallback = computeCreditCardDebtSummary(intlFallback, [
      makePurchase({
        currency: 'USD',
        totalAmountCents: toMoney(200),
        totalInstallments: 0,
      }),
    ])
    expect(resFallback.internationalActiveDebtUSD).toBe(200)
    expect(resFallback.internationalAvailableUSD).toBe(300)
    expect(resFallback.isInternationalOverLimit).toBe(false)
  })
})
