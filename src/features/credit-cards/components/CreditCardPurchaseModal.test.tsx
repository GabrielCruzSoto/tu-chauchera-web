import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { CreditCardPurchaseModal } from './CreditCardPurchaseModal'
import { useCreditCardStore } from '../store/creditCardSlice'
import { useObligationsStore } from '@/features/obligations/store/obligationsSlice'
import { toMoney } from '@/shared/types/money'
import type { CreditCardAccount, CreditCardPurchase } from '@/shared/types/domain'

describe('CreditCardPurchaseModal', () => {
  const mockAccount: CreditCardAccount = {
    id: 'account-1',
    institution: 'Banco de Chile',
    accountName: 'Visa Signature',
    creditLimitCents: toMoney(3000000),
    hasInternationalLimit: false,
    closingDay: 20,
    dueDay: 5,
    plastics: [
      {
        id: 'plastic-1',
        accountId: 'account-1',
        holderName: 'Gabriel Cruz',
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

  const mockPurchase: CreditCardPurchase = {
    id: 'purch-1',
    accountId: 'account-1',
    plasticId: 'plastic-1',
    description: 'Suscripción Streaming',
    purchaseDate: '2026-05-10',
    firstInstallmentPeriod: '2026-06',
    totalAmountCents: toMoney(15000),
    totalInstallments: 1,
    payerType: 'PROPIO',
    createdAt: '2026-05-10',
    updatedAt: '2026-05-10',
  }

  beforeEach(() => {
    useCreditCardStore.setState({
      accounts: { [mockAccount.id]: mockAccount },
      purchases: { [mockPurchase.id]: mockPurchase },
      isLoaded: true,
    })
  })

  it('renders creation mode when editingPurchase is not provided', () => {
    render(<CreditCardPurchaseModal isOpen={true} onClose={vi.fn()} />)

    expect(screen.getByText('🛍️ Cargar Compra con Tarjeta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cargar Compra' })).toBeInTheDocument()
  })

  it('renders modification mode when editingPurchase is provided and updates purchase', () => {
    const onClose = vi.fn()
    render(
      <CreditCardPurchaseModal isOpen={true} editingPurchase={mockPurchase} onClose={onClose} />,
    )

    expect(screen.getByText('✏️ Modificar Compra con Tarjeta')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Guardar Cambios' })).toBeInTheDocument()

    const descInput = screen.getByPlaceholderText(/ej. Falabella/i)
    expect(descInput).toHaveValue('Suscripción Streaming')

    fireEvent.change(descInput, { target: { value: 'Suscripción Anual Streaming' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    expect(useCreditCardStore.getState().purchases['purch-1']?.description).toBe(
      'Suscripción Anual Streaming',
    )
    expect(onClose).toHaveBeenCalled()
  })

  it('switches between Gasto Propio and Tercero in edit mode', () => {
    render(
      <CreditCardPurchaseModal isOpen={true} editingPurchase={mockPurchase} onClose={vi.fn()} />,
    )

    const thirdPartyBtn = screen.getByRole('button', { name: /Presté la Tarjeta/i })
    fireEvent.click(thirdPartyBtn)

    const personInput = screen.getByPlaceholderText(/ej. Juan Pérez/i)
    expect(personInput).toBeInTheDocument()

    fireEvent.change(personInput, { target: { value: 'Camila' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }))

    const updated = useCreditCardStore.getState().purchases['purch-1']
    expect(updated?.payerType).toBe('TERCERO')
    expect(updated?.thirdPartyReceivable?.thirdPartyName).toBe('Camila')
  })

  it('returns null when closed and shows warning when no accounts exist', () => {
    const { container, rerender } = render(
      <CreditCardPurchaseModal isOpen={false} onClose={vi.fn()} />,
    )
    expect(container.firstChild).toBeNull()

    useCreditCardStore.setState({ accounts: {}, purchases: {}, isLoaded: true })
    rerender(<CreditCardPurchaseModal isOpen={true} onClose={vi.fn()} />)
    expect(
      screen.getByText(/No tienes tarjetas de crédito registradas/i),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cargar Compra' })).toBeDisabled()
  })

  it('creates a purchase with account/plastic switch, date, amount, installments, period, and payer toggle', () => {
    const secondAccount: CreditCardAccount = {
      ...mockAccount,
      id: 'account-2',
      institution: 'Tenpo',
      accountName: 'Tenpo Card',
      plastics: [
        {
          id: 'plastic-2a',
          accountId: 'account-2',
          holderName: 'Gabriel Tenpo',
          lastFourDigits: '5678',
          type: 'TITULAR',
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
        {
          id: 'plastic-2b',
          accountId: 'account-2',
          holderName: 'Laura Tenpo',
          lastFourDigits: '9999',
          type: 'ADICIONAL',
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      ],
    }

    useCreditCardStore.setState({
      accounts: {
        [mockAccount.id]: mockAccount,
        [secondAccount.id]: secondAccount,
      },
      purchases: {},
      isLoaded: true,
    })

    const onClose = vi.fn()
    render(
      <CreditCardPurchaseModal
        isOpen={true}
        defaultAccountId="non-existent"
        onClose={onClose}
      />,
    )

    // Switch account and plastic
    fireEvent.change(screen.getByLabelText(/Tarjeta \/ Cuenta/i), {
      target: { value: 'account-2' },
    })
    fireEvent.change(screen.getByLabelText(/Plástico Emisor/i), {
      target: { value: 'plastic-2b' },
    })

    // Fill purchase details
    fireEvent.change(screen.getByLabelText(/Comercio \/ Detalle/i), {
      target: { value: 'Compra Nueva' },
    })
    fireEvent.change(screen.getByLabelText(/Fecha Compra/i), {
      target: { value: '2026-05-20' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total/i), {
      target: { value: '90000' },
    })
    fireEvent.change(screen.getByLabelText(/Cuotas/i), {
      target: { value: '3' },
    })
    fireEvent.change(screen.getByLabelText(/Primer Período Facturado/i), {
      target: { value: '2026-07' },
    })

    // Toggle to TERCERO and back to PROPIO
    fireEvent.click(screen.getByRole('button', { name: /Presté la Tarjeta/i }))
    fireEvent.click(screen.getByRole('button', { name: /Gasto Propio/i }))

    fireEvent.click(screen.getByRole('button', { name: 'Cargar Compra' }))
    expect(onClose).toHaveBeenCalledTimes(1)

    const created = Object.values(useCreditCardStore.getState().purchases)[0]
    expect(created?.accountId).toBe('account-2')
    expect(created?.plasticId).toBe('plastic-2b')
    expect(created?.description).toBe('Compra Nueva')
    expect(created?.purchaseDate).toBe('2026-05-20')
    expect(created?.totalAmountCents).toBe(90000)
    expect(created?.totalInstallments).toBe(3)
    expect(created?.firstInstallmentPeriod).toBe('2026-07')
    expect(created?.payerType).toBe('PROPIO')
  })

  it('creates a third-party purchase without explicit firstInstallmentPeriod and guards empty submit', () => {
    const onClose = vi.fn()
    render(<CreditCardPurchaseModal isOpen={true} onClose={onClose} />)

    // Empty submit guard
    const form = screen.getByRole('button', { name: 'Cargar Compra' }).closest('form')!
    fireEvent.submit(form)
    expect(onClose).not.toHaveBeenCalled()

    // Create third-party purchase without firstInstallmentPeriod
    fireEvent.change(screen.getByLabelText(/Comercio \/ Detalle/i), {
      target: { value: 'Regalo Amigo' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total/i), {
      target: { value: '25000' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Presté la Tarjeta/i }))
    fireEvent.change(screen.getByPlaceholderText(/ej. Juan Pérez/i), {
      target: { value: 'Diego' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cargar Compra' }))

    expect(onClose).toHaveBeenCalledTimes(1)
    const created = Object.values(useCreditCardStore.getState().purchases).find(
      p => p.description === 'Regalo Amigo',
    )
    expect(created?.payerType).toBe('TERCERO')
    expect(created?.thirdPartyReceivable?.thirdPartyName).toBe('Diego')
  })

  it('handles edit mode clearing firstInstallmentPeriod and closing via close/cancel buttons', () => {
    const onClose = vi.fn()
    render(
      <CreditCardPurchaseModal isOpen={true} editingPurchase={mockPurchase} onClose={onClose} />,
    )

    fireEvent.change(screen.getByLabelText(/Primer Período Facturado/i), {
      target: { value: '' },
    })
    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal de modificación/i }))
    expect(onClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('supports USD currency purchases on dual-limit cards and optional consumption category (FIN-02/FIN-07)', () => {
    useObligationsStore.setState({
      categories: {
        'cat-food': { id: 'cat-food', name: 'Supermercado', color: 'emerald', createdAt: '', updatedAt: '' },
      },
      obligations: {},
      installments: {},
      isLoaded: true,
    })
    const dualAccount: CreditCardAccount = {
      ...mockAccount,
      id: 'account-dual',
      hasInternationalLimit: true,
      internationalCreditLimitUSD: 1500,
    }
    useCreditCardStore.setState({
      accounts: { [dualAccount.id]: dualAccount },
      purchases: {},
      isLoaded: true,
    })

    const onClose = vi.fn()
    render(<CreditCardPurchaseModal isOpen={true} onClose={onClose} />)

    fireEvent.click(screen.getByRole('button', { name: /USD \(Internacional\)/i }))
    fireEvent.change(screen.getByLabelText(/Comercio \/ Detalle/i), {
      target: { value: 'Cloud Hosting' },
    })
    fireEvent.change(screen.getByLabelText(/Monto Total \(USD\)/i), {
      target: { value: '49.99' },
    })
    fireEvent.change(screen.getByLabelText(/Categoría de consumo/i), {
      target: { value: 'cat-food' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Cargar Compra' }))

    const created = Object.values(useCreditCardStore.getState().purchases)[0]
    expect(created?.currency).toBe('USD')
    expect(created?.internationalAmountUSD).toBe(49.99)
    expect(created?.categoryId).toBe('cat-food')
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
