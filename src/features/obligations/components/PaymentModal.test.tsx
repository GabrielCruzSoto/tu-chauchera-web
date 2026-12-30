import React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { PaymentModal } from './PaymentModal'
import { usePaymentsStore } from '../store/paymentsSlice'
import { useSettingsStore } from '@/features/settings/store/settingsSlice'
import { toMoney } from '@/shared/types/money'
import type { Installment, Obligation } from '@/shared/types/domain'

describe('PaymentModal Component', () => {
  const mockClose = vi.fn()

  const sampleObl: Obligation = {
    id: 'obl-1',
    categoryId: 'cat-1',
    subcategory: 'Crédito Banco',
    detail: 'Crédito consumo cuota',
    totalAmountCents: toMoney(600000),
    totalInstallments: 6,
    currentInstallment: 1,
    installmentAmountCents: toMoney(100000),
    startDate: '2024-05-10',
    dueDay: 10,
    status: 'PENDING',
    type: 'DEBT',
    createdAt: '',
    updatedAt: '',
  }

  const pendingInst: Installment = {
    id: 'inst-pending',
    obligationId: 'obl-1',
    installmentNumber: 1,
    dueDate: '2024-05-10',
    amountCents: toMoney(100000),
    status: 'PENDING',
  }

  const paidInst: Installment = {
    id: 'inst-paid',
    obligationId: 'obl-1',
    installmentNumber: 1,
    dueDate: '2024-05-10',
    amountCents: toMoney(100000),
    status: 'PAID',
    paidDate: '2024-05-09',
    period: '2024-05',
    notes: 'Comprobante #1234',
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders in registration mode for pending installment', () => {
    render(<PaymentModal installment={pendingInst} obligation={sampleObl} onClose={mockClose} />)

    expect(screen.getByRole('heading', { name: 'Registrar Pago de Cuota' })).toBeInTheDocument()
    expect(screen.queryByText('Pagado')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Confirmar Pago/i })).toBeInTheDocument()
  })

  it('renders in edit mode for paid installment', () => {
    render(<PaymentModal installment={paidInst} obligation={sampleObl} onClose={mockClose} />)

    expect(screen.getByRole('heading', { name: 'Modificar Pago de Cuota' })).toBeInTheDocument()
    expect(screen.getByText('Pagado')).toBeInTheDocument()
    expect(screen.getByText('Fecha de pago registrada:')).toBeInTheDocument()
    expect(screen.getByText('2024-05-09')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Guardar Cambios/i })).toBeInTheDocument()
  })

  it('submits modified payment with updated values and calls markPaid', () => {
    const markPaidSpy = vi.spyOn(usePaymentsStore.getState(), 'markPaid')

    render(<PaymentModal installment={paidInst} obligation={sampleObl} onClose={mockClose} />)

    const amountInput = screen.getByLabelText(/Monto Real Pagado/i)
    const dateInput = screen.getByLabelText(/Fecha de Pago Real/i)
    const notesInput = screen.getByLabelText(/Notas \/ Comprobante/i)

    // Modify amount to include surcharge
    fireEvent.change(amountInput, { target: { value: '105000' } })
    expect(screen.getByText(/recargo \/ mora/i)).toBeInTheDocument()

    // Modify date
    fireEvent.change(dateInput, { target: { value: '2024-05-15' } })

    // Modify notes
    fireEvent.change(notesInput, { target: { value: 'Transferencia actualizada con multa' } })

    // Submit
    const submitBtn = screen.getByRole('button', { name: /Guardar Cambios/i })
    fireEvent.click(submitBtn)

    expect(markPaidSpy).toHaveBeenCalledWith(
      paidInst.id,
      '2024-05-15',
      'Transferencia actualizada con multa',
      toMoney(105000),
    )
    expect(mockClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when clicking Cancel button or close icon', () => {
    render(<PaymentModal installment={paidInst} obligation={sampleObl} onClose={mockClose} />)

    fireEvent.click(screen.getByRole('button', { name: /Cancelar/i }))
    expect(mockClose).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: /Cerrar modal/i }))
    expect(mockClose).toHaveBeenCalledTimes(2)
  })

  it('uses the specific variable installment amount without showing a false surcharge warning', () => {
    const variableObl: Obligation = {
      ...sampleObl,
      id: 'obl-var',
      type: 'P2P_DEBT',
      subcategory: 'Jonathan',
      totalAmountCents: toMoney(800000),
      totalInstallments: 3,
      installmentAmountCents: toMoney(250000),
      p2pMetadata: {
        role: 'DIRECT_LOAN_TAKEN',
        thirdPartyName: 'Jonathan',
        productDescription: 'Préstamo variable',
        baseInstallmentAmountCents: toMoney(250000),
        principalAmountCents: toMoney(500000),
        interestAmountCents: toMoney(300000),
        installmentScheduleMode: 'VARIABLE',
        customInstallmentAmountsCents: [toMoney(250000), toMoney(250000), toMoney(300000)],
        totalMonthlyChargeCents: toMoney(250000),
      },
    }

    const thirdInstallment: Installment = {
      id: 'inst-var-3',
      obligationId: 'obl-var',
      installmentNumber: 3,
      dueDate: '2026-08-10',
      amountCents: toMoney(300000),
      status: 'PENDING',
    }

    render(
      <PaymentModal installment={thirdInstallment} obligation={variableObl} onClose={mockClose} />,
    )

    expect(screen.getByText('$300.000')).toBeInTheDocument()
    expect(screen.queryByText(/recargo \/ mora/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Pago con recargo detectado/i)).not.toBeInTheDocument()
  })

  it('renders P2P roles, cardIssuer, productDescription fallback, and lent headings', () => {
    const lentCardObl: Obligation = {
      ...sampleObl,
      id: 'obl-lent-card',
      type: 'P2P_DEBT',
      subcategory: 'María',
      detail: 'Notebook',
      installmentAmountCents: toMoney(0),
      p2pMetadata: {
        role: 'LENT_MY_CARD',
        thirdPartyName: 'María',
        cardIssuer: 'Visa Falabella',
        baseInstallmentAmountCents: toMoney(100000),
        totalMonthlyChargeCents: toMoney(100000),
      } as Obligation['p2pMetadata'],
    }

    const { rerender } = render(
      <PaymentModal installment={pendingInst} obligation={lentCardObl} onClose={mockClose} />,
    )
    expect(screen.getByRole('heading', { name: 'Registrar Cobro de Cuota' })).toBeInTheDocument()
    expect(screen.getByText(/Visa Falabella/)).toBeInTheDocument()
    expect(screen.getByText('Presté mi tarjeta (Por cobrar)')).toBeInTheDocument()
    expect(screen.getByText('Notebook')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Confirmar Cobro/i })).toBeInTheDocument()

    // Editing mode for lent obligation
    rerender(<PaymentModal installment={paidInst} obligation={lentCardObl} onClose={mockClose} />)
    expect(screen.getByRole('heading', { name: 'Modificar Cobro de Cuota' })).toBeInTheDocument()

    // USED_THEIR_CARD
    rerender(
      <PaymentModal
        installment={pendingInst}
        obligation={{
          ...lentCardObl,
          p2pMetadata: { ...lentCardObl.p2pMetadata!, role: 'USED_THEIR_CARD' },
        }}
        onClose={mockClose}
      />,
    )
    expect(screen.getByText('Usé tarjeta ajena (Por pagar)')).toBeInTheDocument()

    // DIRECT_LOAN_GIVEN
    rerender(
      <PaymentModal
        installment={pendingInst}
        obligation={{
          ...lentCardObl,
          p2pMetadata: { ...lentCardObl.p2pMetadata!, role: 'DIRECT_LOAN_GIVEN' },
        }}
        onClose={mockClose}
      />,
    )
    expect(screen.getByText('Préstamo otorgado (Por cobrar)')).toBeInTheDocument()

    // Missing/unknown role fallback
    rerender(
      <PaymentModal
        installment={pendingInst}
        obligation={{
          ...lentCardObl,
          p2pMetadata: undefined,
        }}
        onClose={mockClose}
      />,
    )
    expect(screen.getByText('Compromiso entre personas')).toBeInTheDocument()
  })

  it('shows overdue rollover alert, lower-than-scheduled difference, custom period range, and blocks invalid submit', () => {
    const prevPrefs = useSettingsStore.getState().preferences
    useSettingsStore.setState({
      preferences: {
        ...prevPrefs,
        budgetPeriod: { mode: 'CUSTOM_DAY', startDay: 10 },
      },
    })

    const markPaidSpy = vi.spyOn(usePaymentsStore.getState(), 'markPaid')

    const rolloverInst: Installment = {
      ...pendingInst,
      isOverdueRollover: true,
      originalDueDate: '2024-04-10',
    }

    const { container, rerender } = render(
      <PaymentModal installment={rolloverInst} obligation={sampleObl} onClose={mockClose} />,
    )

    expect(screen.getByText('Cuota no pagada en plazo original')).toBeInTheDocument()
    expect(screen.getByText(/Vencimiento original: 2024-04-10/)).toBeInTheDocument()
    // Custom period range label shown
    expect(screen.getByText(/\(.*–.*\)/)).toBeInTheDocument()

    // Lower amount than scheduled
    const amountInput = screen.getByLabelText(/Monto Real Pagado/i)
    fireEvent.change(amountInput, { target: { value: '80000' } })
    expect(screen.getByText(/menor al programado/i)).toBeInTheDocument()

    // Zero amount blocks submit
    fireEvent.change(amountInput, { target: { value: '0' } })
    const form = container.querySelector('form')!
    fireEvent.submit(form)
    expect(markPaidSpy).not.toHaveBeenCalled()

    // Rollover without originalDueDate falls back to dueDate
    rerender(
      <PaymentModal
        installment={{ ...pendingInst, isOverdueRollover: true, originalDueDate: undefined }}
        obligation={sampleObl}
        onClose={mockClose}
      />,
    )
    expect(screen.getByText(/Vencimiento original: 2024-05-10/)).toBeInTheDocument()

    useSettingsStore.setState({ preferences: prevPrefs })
  })
})
