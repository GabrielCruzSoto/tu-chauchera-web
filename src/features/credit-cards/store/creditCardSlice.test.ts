import { describe, it, expect, beforeEach } from 'vitest'
import { useCreditCardStore } from './creditCardSlice'
import { toMoney } from '@/shared/types/money'

describe('creditCardSlice', () => {
  beforeEach(() => {
    useCreditCardStore.setState({
      accounts: {},
      purchases: {},
      isLoaded: false,
    })
  })

  it('adds an account with primary plastic', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2500000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    expect(account.id).toBeDefined()
    expect(account.plastics).toHaveLength(1)
    expect(account.plastics[0]?.type).toBe('TITULAR')
    expect(account.plastics[0]?.lastFourDigits).toBe('1234')

    const state = useCreditCardStore.getState()
    expect(state.accounts[account.id]).toBeDefined()
  })

  it('adds an additional plastic to an account', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2500000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const plastic = store.addPlastic(account.id, 'Laura Soto', '5678')
    expect(plastic).toBeDefined()
    expect(plastic?.type).toBe('ADICIONAL')

    const updatedAccount = useCreditCardStore.getState().accounts[account.id]
    expect(updatedAccount?.plastics).toHaveLength(2)
  })

  it('adds a purchase for third party and records repayment', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2500000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const primaryPlastic = account.plastics[0]
    expect(primaryPlastic).toBeDefined()

    const purchase = store.addPurchase({
      accountId: account.id,
      plasticId: primaryPlastic!.id,
      description: 'Zapatillas para Juan',
      purchaseDate: '2026-05-15',
      totalAmountCents: 50000,
      totalInstallments: 1,
      payerType: 'TERCERO',
      thirdPartyName: 'Juan Pérez',
    })

    expect(purchase.thirdPartyReceivable).toBeDefined()
    expect(purchase.thirdPartyReceivable?.status).toBe('PENDIENTE')

    // Add partial repayment
    store.addRepayment(purchase.id, {
      amountCents: toMoney(25000),
      paymentDate: '2026-05-25',
      destinationAccount: 'Cuenta Corriente',
    })

    const afterRepayment = useCreditCardStore.getState().purchases[purchase.id]
    expect(afterRepayment?.thirdPartyReceivable?.status).toBe('COBRADO_PARCIAL')
    expect(afterRepayment?.thirdPartyReceivable?.amountCollectedCents).toBe(25000)

    // Complete repayment
    store.addRepayment(purchase.id, {
      amountCents: toMoney(25000),
      paymentDate: '2026-05-28',
    })

    const afterFullRepayment = useCreditCardStore.getState().purchases[purchase.id]
    expect(afterFullRepayment?.thirdPartyReceivable?.status).toBe('COBRADO_TOTAL')
  })

  it('updates an existing account and primary plastic', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const updated = store.updateAccount(account.id, {
      creditLimitCents: 3500000, // Aumento de cupo
      closingDay: 24, // Cambio de fecha de corte
      dueDay: 10, // Cambio de fecha de pago
      primaryHolderName: 'Gabriel Cruz Soto',
    })

    expect(updated).not.toBeNull()
    expect(updated?.creditLimitCents).toBe(3500000)
    expect(updated?.closingDay).toBe(24)
    expect(updated?.dueDay).toBe(10)
    expect(updated?.plastics[0]?.holderName).toBe('Gabriel Cruz Soto')
    expect(updated?.plastics[0]?.lastFourDigits).toBe('1234')
  })

  it('removes an additional plastic from an account', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const additional = store.addPlastic(account.id, 'Laura Soto', '5678')
    expect(useCreditCardStore.getState().accounts[account.id]?.plastics).toHaveLength(2)

    store.removePlastic(account.id, additional!.id)
    const afterRemoval = useCreditCardStore.getState().accounts[account.id]
    expect(afterRemoval?.plastics).toHaveLength(1)
    expect(afterRemoval?.plastics[0]?.type).toBe('TITULAR')
  })

  it('deletes an account and its purchases', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const purchase = store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Supermercado',
      purchaseDate: '2026-05-10',
      totalAmountCents: 30000,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })

    expect(useCreditCardStore.getState().accounts[account.id]).toBeDefined()
    expect(useCreditCardStore.getState().purchases[purchase.id]).toBeDefined()

    store.deleteAccount(account.id)
    expect(useCreditCardStore.getState().accounts[account.id]).toBeUndefined()
    expect(useCreditCardStore.getState().purchases[purchase.id]).toBeUndefined()
  })

  it('updates an existing purchase and recalculates third-party and installments', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const purchase = store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Zapatos',
      purchaseDate: '2026-05-10',
      totalAmountCents: 45000,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })

    const updated = store.updatePurchase(purchase.id, {
      description: 'Zapatos de cuero',
      totalAmountCents: 50000,
      totalInstallments: 3,
      payerType: 'TERCERO',
      thirdPartyName: 'Martín',
    })

    expect(updated).not.toBeNull()
    expect(updated?.description).toBe('Zapatos de cuero')
    expect(updated?.totalAmountCents).toBe(50000)
    expect(updated?.totalInstallments).toBe(3)
    expect(updated?.payerType).toBe('TERCERO')
    expect(updated?.thirdPartyReceivable?.thirdPartyName).toBe('Martín')
    expect(updated?.thirdPartyReceivable?.totalOwedCents).toBe(50000)

    const storedPurchase = useCreditCardStore.getState().purchases[purchase.id]
    expect(storedPurchase?.description).toBe('Zapatos de cuero')
  })

  it('deletes an individual purchase', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    const purchase = store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Cena familiar',
      purchaseDate: '2026-05-12',
      totalAmountCents: 80000,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })

    expect(useCreditCardStore.getState().purchases[purchase.id]).toBeDefined()

    store.deletePurchase(purchase.id)
    expect(useCreditCardStore.getState().purchases[purchase.id]).toBeUndefined()
  })

  describe('additional branches and guard clauses', () => {
    it('covers setCreditCardsData, maintenance fees, and missing account guards', () => {
      const store = useCreditCardStore.getState()
      store.setCreditCardsData({ accounts: {}, purchases: {} })
      expect(useCreditCardStore.getState().isLoaded).toBe(true)

      // Defensive fallbacks for missing maps
      store.setCreditCardsData({} as unknown as { accounts: {}; purchases: {} })
      expect(useCreditCardStore.getState().accounts).toEqual({})

      expect(store.updateAccount('missing', { institution: 'X' })).toBeNull()
      expect(store.addPlastic('missing', 'A', '1111')).toBeNull()
      store.removePlastic('missing', 'p-1')
      expect(store.updatePurchase('missing', { description: 'X' })).toBeNull()
      store.addRepayment('missing', { amountCents: toMoney(100), paymentDate: '2026-01-01' })
      store.togglePeriodPaid('missing', '2026-01')

      const acc = store.addAccount({
        institution: 'Banco Test',
        accountName: 'Black',
        creditLimitCents: 1000000,
        monthlyMaintenanceFeeCents: 3500,
        monthlyMaintenanceFeeCurrency: 'CLP',
        monthlyMaintenanceFeeAmount: 3500,
        closingDay: 15,
        dueDay: 5,
        primaryHolderName: 'Owner',
        primaryLastFour: '9999',
      })
      const extraPlastic = store.addPlastic(acc.id, 'Extra', '8888')!

      // Update account keeping extra plastic untouched and updating maintenance fee fields
      const updated = store.updateAccount(acc.id, {
        institution: 'Banco Nuevo',
        accountName: 'Signature',
        monthlyMaintenanceFeeCents: 4000,
        monthlyMaintenanceFeeCurrency: 'UF',
        monthlyMaintenanceFeeAmount: 0.1,
        primaryLastFour: '7777',
      })
      expect(updated?.institution).toBe('Banco Nuevo')
      expect(updated?.monthlyMaintenanceFeeCents).toBe(4000)
      expect(updated?.plastics[0]?.lastFourDigits).toBe('7777')
      expect(updated?.plastics[1]?.holderName).toBe('Extra')

      // Cannot remove TITULAR plastic
      store.removePlastic(acc.id, acc.plastics[0]!.id)
      expect(useCreditCardStore.getState().accounts[acc.id]?.plastics).toHaveLength(2)
      expect(extraPlastic.id).toBeDefined()

      // Toggle period paid on and off
      store.togglePeriodPaid(acc.id, '2026-06')
      expect(useCreditCardStore.getState().accounts[acc.id]?.paidPeriods).toEqual(['2026-06'])
      store.togglePeriodPaid(acc.id, '2026-06')
      expect(useCreditCardStore.getState().accounts[acc.id]?.paidPeriods).toEqual([])
    })

    it('covers deleteAccount keeping other account purchases and updatePurchase edge cases', () => {
      const store = useCreditCardStore.getState()
      const acc1 = store.addAccount({
        institution: 'A',
        accountName: 'A1',
        creditLimitCents: 500000,
        closingDay: 20,
        dueDay: 5,
        primaryHolderName: 'Owner',
        primaryLastFour: '1111',
      })
      const acc2 = store.addAccount({
        institution: 'B',
        accountName: 'B1',
        creditLimitCents: 500000,
        closingDay: 20,
        dueDay: 5,
        primaryHolderName: 'Owner',
        primaryLastFour: '2222',
      })

      // Purchase on unknown account falls back to (20, 5)
      const orphanPurchase = store.addPurchase({
        accountId: 'unknown-acc',
        plasticId: 'unknown-pl',
        description: 'Orphan',
        purchaseDate: '2026-05-10',
        totalAmountCents: 10000,
        totalInstallments: 1,
        payerType: 'PROPIO',
      })
      const acc2Purchase = store.addPurchase({
        accountId: acc2.id,
        plasticId: acc2.plastics[0]!.id,
        description: 'Keep me',
        purchaseDate: '2026-05-10',
        totalAmountCents: 20000,
        totalInstallments: 1,
        payerType: 'PROPIO',
      })

      // Switch PROPIO -> TERCERO with no name (defaults to 'Tercero') and explicit period
      const pTercero = store.updatePurchase(acc2Purchase.id, {
        payerType: 'TERCERO',
        firstInstallmentPeriod: '2026-07',
      })
      expect(pTercero?.thirdPartyReceivable?.thirdPartyName).toBe('Tercero')
      expect(pTercero?.firstInstallmentPeriod).toBe('2026-07')

      // Update existing TERCERO purchase with new date and amount
      store.addRepayment(acc2Purchase.id, {
        amountCents: toMoney(5000),
        paymentDate: '2026-06-01',
      })
      const pTerceroUpdated = store.updatePurchase(acc2Purchase.id, {
        purchaseDate: '2026-06-25',
        totalAmountCents: 30000,
        thirdPartyName: 'Sofía',
      })
      expect(pTerceroUpdated?.thirdPartyReceivable?.thirdPartyName).toBe('Sofía')
      expect(pTerceroUpdated?.thirdPartyReceivable?.status).toBe('COBRADO_PARCIAL')

      // Recalculate billing period on missing account
      const orphanUpdated = store.updatePurchase(orphanPurchase.id, {
        purchaseDate: '2026-06-25',
      })
      expect(orphanUpdated?.firstInstallmentPeriod).toBeDefined()

      // Switch TERCERO -> PROPIO clears thirdPartyReceivable
      const pPropio = store.updatePurchase(acc2Purchase.id, { payerType: 'PROPIO' })
      expect(pPropio?.thirdPartyReceivable).toBeUndefined()

      // addRepayment on PROPIO purchase is a no-op
      store.addRepayment(acc2Purchase.id, {
        amountCents: toMoney(1000),
        paymentDate: '2026-06-02',
      })

      // deleteAccount removes acc1 without deleting acc2Purchase
      store.deleteAccount(acc1.id)
      expect(useCreditCardStore.getState().purchases[acc2Purchase.id]).toBeDefined()
    })
  })
})
