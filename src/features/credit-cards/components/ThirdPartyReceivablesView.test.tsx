import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { ThirdPartyReceivablesView } from './ThirdPartyReceivablesView'
import { useCreditCardStore } from '../store/creditCardSlice'
import { toMoney } from '@/shared/types/money'
import type { CreditCardAccount, CreditCardPurchase } from '@/shared/types/domain'

describe('ThirdPartyReceivablesView', () => {
  const account: CreditCardAccount = {
    id: 'acc-1',
    institution: 'Banco Falabella',
    accountName: 'CMR Visa',
    creditLimitCents: toMoney(2000000),
    hasInternationalLimit: false,
    closingDay: 20,
    dueDay: 5,
    plastics: [
      {
        id: 'p-1',
        accountId: 'acc-1',
        holderName: 'Gabriel',
        lastFourDigits: '1234',
        type: 'TITULAR',
        createdAt: '2026-01-01',
        updatedAt: '2026-01-01',
      },
    ],
    paidPeriods: [],
    createdAt: '2026-01-01',
    updatedAt: '2026-01-01',
  }

  const pendingPurchase: CreditCardPurchase = {
    id: 'tp-pending',
    accountId: 'acc-1',
    plasticId: 'p-1',
    description: 'Zapatillas Deportivas',
    purchaseDate: '2026-05-01',
    firstInstallmentPeriod: '2026-06',
    totalAmountCents: toMoney(80000),
    totalInstallments: 4,
    payerType: 'TERCERO',
    thirdPartyReceivable: {
      id: 'rec-pending',
      purchaseId: 'tp-pending',
      thirdPartyName: 'Carlos Pérez',
      totalOwedCents: toMoney(80000),
      amountCollectedCents: toMoney(0),
      status: 'PENDIENTE',
      repayments: [],
    },
    createdAt: '2026-05-01',
    updatedAt: '2026-05-01',
  }

  const partialPurchase: CreditCardPurchase = {
    id: 'tp-partial',
    accountId: 'missing-acc',
    plasticId: 'p-1',
    description: 'Audífonos Bluetooth',
    purchaseDate: '2026-05-02',
    firstInstallmentPeriod: '2026-06',
    totalAmountCents: toMoney(50000),
    totalInstallments: 2,
    payerType: 'TERCERO',
    thirdPartyReceivable: {
      id: 'rec-partial',
      purchaseId: 'tp-partial',
      thirdPartyName: 'Ana Gómez',
      totalOwedCents: toMoney(50000),
      amountCollectedCents: toMoney(20000),
      status: 'COBRADO_PARCIAL',
      repayments: [],
    },
    createdAt: '2026-05-02',
    updatedAt: '2026-05-02',
  }

  const paidPurchase: CreditCardPurchase = {
    id: 'tp-paid',
    accountId: 'acc-1',
    plasticId: 'p-1',
    description: 'Entrada Concierto',
    purchaseDate: '2026-04-15',
    firstInstallmentPeriod: '2026-05',
    totalAmountCents: toMoney(40000),
    totalInstallments: 1,
    payerType: 'TERCERO',
    thirdPartyReceivable: {
      id: 'rec-paid',
      purchaseId: 'tp-paid',
      thirdPartyName: 'Pedro Ruiz',
      totalOwedCents: toMoney(40000),
      amountCollectedCents: toMoney(40000),
      status: 'COBRADO_TOTAL',
      repayments: [],
    },
    createdAt: '2026-04-15',
    updatedAt: '2026-04-15',
  }

  const ownPurchase: CreditCardPurchase = {
    id: 'own-1',
    accountId: 'acc-1',
    plasticId: 'p-1',
    description: 'Supermercado Propio',
    purchaseDate: '2026-05-03',
    firstInstallmentPeriod: '2026-06',
    totalAmountCents: toMoney(30000),
    totalInstallments: 1,
    payerType: 'PROPIO',
    createdAt: '2026-05-03',
    updatedAt: '2026-05-03',
  }

  beforeEach(() => {
    useCreditCardStore.setState({
      accounts: { [account.id]: account },
      purchases: {},
      isLoaded: true,
    })
  })

  it('renders empty state when there are no third-party purchases', () => {
    useCreditCardStore.setState({
      accounts: { [account.id]: account },
      purchases: { [ownPurchase.id]: ownPurchase },
      isLoaded: true,
    })

    render(<ThirdPartyReceivablesView />)
    expect(
      screen.getByText(/No hay compras prestadas a terceros registradas/i),
    ).toBeInTheDocument()
  })

  it('renders pending, partial, and paid third-party purchases with appropriate badges and actions', () => {
    useCreditCardStore.setState({
      accounts: { [account.id]: account },
      purchases: {
        [pendingPurchase.id]: pendingPurchase,
        [partialPurchase.id]: partialPurchase,
        [paidPurchase.id]: paidPurchase,
        [ownPurchase.id]: ownPurchase,
      },
      isLoaded: true,
    })

    render(<ThirdPartyReceivablesView />)

    expect(screen.getByText('Zapatillas Deportivas')).toBeInTheDocument()
    expect(screen.getByText('PENDIENTE')).toBeInTheDocument()
    expect(screen.getAllByText('Banco Falabella (CMR Visa)')).toHaveLength(2)

    expect(screen.getByText('Audífonos Bluetooth')).toBeInTheDocument()
    expect(screen.getByText('PARCIAL')).toBeInTheDocument()
    expect(screen.getByText('Tarjeta')).toBeInTheDocument()

    expect(screen.getByText('Entrada Concierto')).toBeInTheDocument()
    expect(screen.getByText('PAGADO TOTAL')).toBeInTheDocument()

    // Own purchase excluded
    expect(screen.queryByText('Supermercado Propio')).not.toBeInTheDocument()

    // Only pending & partial show + Registrar Pago button
    expect(screen.getAllByRole('button', { name: /\+ Registrar Pago/i })).toHaveLength(2)
  })

  it('opens repayment modal, submits a repayment, handles empty amount guard, and supports cancel', () => {
    useCreditCardStore.setState({
      accounts: { [account.id]: account },
      purchases: { [pendingPurchase.id]: pendingPurchase },
      isLoaded: true,
    })

    render(<ThirdPartyReceivablesView />)

    // Open modal and cancel
    fireEvent.click(screen.getByRole('button', { name: /\+ Registrar Pago/i }))
    expect(screen.getByText(/Registrar Abono \/ Pago de Tercero/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByText(/Registrar Abono \/ Pago de Tercero/i)).not.toBeInTheDocument()

    // Open modal again
    fireEvent.click(screen.getByRole('button', { name: /\+ Registrar Pago/i }))

    // Guard when amount is empty
    const form = screen.getByRole('button', { name: 'Guardar Pago' }).closest('form')!
    fireEvent.submit(form)
    expect(
      useCreditCardStore.getState().purchases[pendingPurchase.id]?.thirdPartyReceivable
        ?.amountCollectedCents,
    ).toBe(0)

    // Fill fields and submit repayment
    fireEvent.change(screen.getByLabelText(/Monto Recibido/i), { target: { value: '30000' } })
    fireEvent.change(screen.getByLabelText(/Fecha de Recepción/i), {
      target: { value: '2026-05-15' },
    })
    fireEvent.change(screen.getByLabelText(/Cuenta de Destino/i), {
      target: { value: 'Cuenta Vista' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Pago' }))

    expect(screen.queryByText(/Registrar Abono \/ Pago de Tercero/i)).not.toBeInTheDocument()
    const updated = useCreditCardStore.getState().purchases[pendingPurchase.id]
    expect(updated?.thirdPartyReceivable?.amountCollectedCents).toBe(30000)
    expect(updated?.thirdPartyReceivable?.status).toBe('COBRADO_PARCIAL')
    expect(screen.getByText('PARCIAL')).toBeInTheDocument()
  })
})
