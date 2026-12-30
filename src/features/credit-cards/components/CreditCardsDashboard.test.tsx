import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { CreditCardsDashboard } from './CreditCardsDashboard'
import { useCreditCardStore } from '../store/creditCardSlice'
import { getLocalISODate, getLocalPeriod } from '@/shared/utils/date'

describe('CreditCardsDashboard', () => {
  beforeEach(() => {
    useCreditCardStore.setState({
      accounts: {},
      purchases: {},
      isLoaded: true,
    })
  })

  it('renders empty state when no credit cards exist', () => {
    render(<CreditCardsDashboard />)
    expect(screen.getByText(/No tienes tarjetas de crédito configuradas/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /\+ Nueva Tarjeta/i })).toBeInTheDocument()
  })

  it('switches between Cards tab and Third Party tab', () => {
    render(<CreditCardsDashboard />)
    const thirdPartyTab = screen.getByText(/👥 Compras de Terceros/i)
    fireEvent.click(thirdPartyTab)
    expect(screen.getByText(/Compras de Terceros y Cobranzas Pendientes/i)).toBeInTheDocument()
  })

  it('renders configured card with primary and additional plastics', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco de Chile',
      accountName: 'Visa Infinite',
      creditLimitCents: 5000000,
      closingDay: 24,
      dueDay: 10,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '9988',
    })

    store.addPlastic(account.id, 'Laura Soto', '4433')

    render(<CreditCardsDashboard />)
    expect(screen.getByText(/Visa Infinite/i)).toBeInTheDocument()
    expect(screen.getByText(/Gabriel Cruz \(•••• 9988\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Laura Soto \(•••• 4433\)/i)).toBeInTheDocument()
  })

  it('opens edit modal and updates card limit and closing day', () => {
    const store = useCreditCardStore.getState()
    store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Signature',
      creditLimitCents: 2000000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '1234',
    })

    render(<CreditCardsDashboard />)
    const editButton = screen.getByRole('button', { name: /✏️ Modificar/i })
    fireEvent.click(editButton)

    expect(screen.getByText(/Modificar Tarjeta de Crédito/i)).toBeInTheDocument()

    const limitInput = screen.getByPlaceholderText(/ej\. 2000000/i)
    fireEvent.change(limitInput, { target: { value: '4500000' } })

    const saveButton = screen.getByRole('button', { name: /Guardar Tarjeta/i })
    fireEvent.click(saveButton)

    const updated = Object.values(useCreditCardStore.getState().accounts)[0]
    expect(updated?.creditLimitCents).toBe(4500000)
  })

  it('opens purchases modal when clicking Compras button and shows card summary and purchases list', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Falabella',
      accountName: 'CMR Mastercard',
      creditLimitCents: 1500000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '4321',
    })

    const today = getLocalISODate()
    const currentPeriod = getLocalPeriod()
    store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Supermercado Lider',
      purchaseDate: today,
      firstInstallmentPeriod: currentPeriod,
      totalAmountCents: 90000,
      totalInstallments: 3,
      payerType: 'PROPIO',
    })

    render(<CreditCardsDashboard />)

    const purchasesButton = screen.getByRole('button', { name: /🛍️ Compras/i })
    fireEvent.click(purchasesButton)

    // Modal title & card summary
    expect(screen.getByText(/Matriz de Compras y Cuotas — CMR Mastercard/i)).toBeInTheDocument()
    expect(screen.getByText(/Cupo Total Autorizado/i)).toBeInTheDocument()
    expect(screen.getByText(/Total Compras Registradas/i)).toBeInTheDocument()
    expect(screen.getByText(/Cupo Disponible Estimado/i)).toBeInTheDocument()

    // Default 3-month headers: Mes anterior, Mes actual y Próximo mes
    expect(screen.getByText('Mes Anterior')).toBeInTheDocument()
    expect(screen.getByText('Mes Actual')).toBeInTheDocument()
    expect(screen.getByText('Próximo Mes')).toBeInTheDocument()

    // Period selector buttons and filter controls
    expect(screen.getByRole('button', { name: '3M' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '6M' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '12M' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '24M' })).toBeInTheDocument()
    expect(screen.getByLabelText(/Indicar cantidad de períodos a mostrar/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/Indicar período inicial/i)).toBeInTheDocument()

    // Table columns and purchase data
    expect(screen.getByText('Movimiento')).toBeInTheDocument()
    expect(screen.getByText('Monto Total')).toBeInTheDocument()
    expect(screen.getByText('Cuotas')).toBeInTheDocument()
    expect(screen.getByText('Supermercado Lider')).toBeInTheDocument()
    expect(screen.getByText('3 ctas')).toBeInTheDocument()
    expect(screen.getByText('Cuota 1/3')).toBeInTheDocument()

    // Toggle card period payment
    const markPaymentBtn = screen.getAllByRole('button', { name: /Marcar Pago/i })[0]
    expect(markPaymentBtn).toBeDefined()
    if (markPaymentBtn) {
      fireEvent.click(markPaymentBtn)
      expect(screen.getByRole('button', { name: /✓ Tarjeta Pagada/i })).toBeInTheDocument()
    }

    // Close modal
    const closeButton = screen.getByRole('button', { name: /Cerrar modal de compras/i })
    fireEvent.click(closeButton)
    expect(
      screen.queryByText(/Matriz de Compras y Cuotas — CMR Mastercard/i),
    ).not.toBeInTheDocument()
  })

  it('displays overdrive/exceeded warning badge when registered debt exceeds credit limit', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Santander',
      accountName: 'Visa Gold',
      creditLimitCents: 500000,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '7788',
    })

    store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Notebook Gamer',
      purchaseDate: '2026-08-10',
      firstInstallmentPeriod: '2026-09',
      totalAmountCents: 650000,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })

    render(<CreditCardsDashboard />)

    expect(screen.getByText(/⚠️ Cupo Excedido/i)).toBeInTheDocument()
    expect(screen.getByText(/Límite Excedido por:/i)).toBeInTheDocument()
    expect(screen.getByText(/\+?\$150\.000/i)).toBeInTheDocument()
    expect(screen.getByText(/\(130%\)/i)).toBeInTheDocument()
  })

  it('opens and closes Import, New Card, and New Purchase modals and switches tabs back', () => {
    render(<CreditCardsDashboard />)

    // Switch to Third Party tab and back to Cards tab
    fireEvent.click(screen.getByRole('tab', { name: /Compras de Terceros/i }))
    expect(screen.getByText(/Compras de Terceros y Cobranzas Pendientes/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: /Mis Tarjetas y Plásticos/i }))
    expect(screen.getByText(/No tienes tarjetas de crédito configuradas/i)).toBeInTheDocument()

    // Open and close StatementImportModal
    fireEvent.click(screen.getByRole('button', { name: /Importar Cartola/i }))
    expect(screen.getByText(/Importador de Estado de Cuenta/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar importador de estado de cuenta/i }))
    expect(screen.queryByText(/Importador de Estado de Cuenta/i)).not.toBeInTheDocument()

    // Open and close CreditCardAccountModal
    fireEvent.click(screen.getByRole('button', { name: /\+ Nueva Tarjeta/i }))
    expect(screen.getByText(/Nueva Tarjeta de Crédito/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal de tarjeta/i }))
    expect(screen.queryByText(/Nueva Tarjeta de Crédito/i)).not.toBeInTheDocument()

    // Open and close CreditCardPurchaseModal
    fireEvent.click(screen.getByRole('button', { name: /\+ Cargar Compra/i }))
    expect(screen.getByText(/Cargar Compra con Tarjeta/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal de carga de compra/i }))
    expect(screen.queryByText(/Cargar Compra con Tarjeta/i)).not.toBeInTheDocument()
  })

  it('handles deleting a card (cancel and confirm) and zero credit limit display', () => {
    const store = useCreditCardStore.getState()
    store.addAccount({
      institution: 'Tenpo',
      accountName: 'Tenpo Zero',
      creditLimitCents: 0,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '0000',
    })

    const confirmSpy = vi.spyOn(window, 'confirm')
    render(<CreditCardsDashboard />)

    expect(screen.getByText('Tenpo Zero')).toBeInTheDocument()
    expect(screen.queryByText(/\(0%\)/i)).not.toBeInTheDocument()

    // Cancel deletion
    confirmSpy.mockReturnValueOnce(false)
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar tarjeta Tenpo Zero' }))
    expect(screen.getByText('Tenpo Zero')).toBeInTheDocument()

    // Confirm deletion
    confirmSpy.mockReturnValueOnce(true)
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar tarjeta Tenpo Zero' }))
    expect(screen.queryByText('Tenpo Zero')).not.toBeInTheDocument()

    confirmSpy.mockRestore()
  })

  it('excludes paid periods from active debt and shows separate CLP/USD limits (FIN-02)', () => {
    const store = useCreditCardStore.getState()
    const account = store.addAccount({
      institution: 'Banco Internacional',
      accountName: 'Black Dual',
      creditLimitCents: 1000000,
      hasInternationalLimit: true,
      internationalCreditLimitUSD: 500,
      closingDay: 20,
      dueDay: 5,
      primaryHolderName: 'Gabriel Cruz',
      primaryLastFour: '8888',
    })

    store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Compra pagada histórica',
      purchaseDate: '2026-01-10',
      firstInstallmentPeriod: '2026-02',
      totalAmountCents: 2000000,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })
    store.togglePeriodPaid(account.id, '2026-02')

    store.addPurchase({
      accountId: account.id,
      plasticId: account.plastics[0]!.id,
      description: 'Vuelo USD',
      purchaseDate: '2026-10-10',
      firstInstallmentPeriod: '2026-11',
      totalAmountCents: 0,
      currency: 'USD',
      internationalAmountUSD: 650,
      totalInstallments: 1,
      payerType: 'PROPIO',
    })

    render(<CreditCardsDashboard />)
    // National debt is 0 (2026-02 was paid), but international USD exceeds limit (650 > 500)
    expect(screen.getByText(/Cupo Nacional \(CLP\):/i)).toBeInTheDocument()
    expect(screen.getByText(/\(0%\)/i)).toBeInTheDocument()
    expect(screen.getByText(/Cupo Internacional \(USD\):/i)).toBeInTheDocument()
    expect(screen.getByText(/Límite USD Excedido por:/i)).toBeInTheDocument()
  })
})
